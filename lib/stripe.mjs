// El cobro de la suscripción con Stripe (decisión 0077, fase 5 de la decisión 0055). Sin dependencias: habla con la API
// de Stripe por HTTPS y comprueba a mano la firma de sus avisos. Aquí no se guarda nada: quién tiene la suscripción
// sigue en el almacén (lib/suscripcion.mjs, tabla `subscriptions`), que es lo único que mira el juego.
//   createStripe: las llamadas a Stripe (página de pago, portal del cliente, leer una suscripción, comprobar un aviso).
//   createBilling: las acciones del jugador («suscribirse», «gestionar-suscripcion»), el desistimiento en 14 días (decisión 0164),
//     el aviso de pago (/api/stripe) y el repaso diario de devoluciones (/api/repasar-devoluciones).
// Variables de entorno (ARQUITECTURA.md): STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_ID y STRIPE_PRICE_ID_YEAR, el
// mismo plan cobrado una vez al año, mucho más barato (decisión 0139). No hay prueba gratis.
// Atender y vender son cosas distintas: con la clave se atiende a quien ya paga (portal, avisos, borrar la cuenta). Vender pide
// además todo lo demás, los datos del titular (lib/titular.mjs), el correo (lib/correo.mjs) y PLUS_VENTA=abierta, el interruptor
// de la venta: sin él no se contrata aunque esté todo lo demás. Quitarlo solo cierra las altas.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {CORREO_VALIDO} from './titular.mjs';
import {conIdioma,de,marca,traducir} from './idioma.mjs';
import {correoAlta,correoDesistimiento,correoRenovacion,enPlazo,últimoDía,enEspera,vuelveDesde,avisoEspera,legal} from './correo.mjs';

const t=de('srv-stripe'),m=marca('srv-stripe');

// La versión de la API que usan el servidor, scripts/stripe-preparar.mjs y el destino de avisos. Al subirla, mira en
// https://docs.stripe.com/changelog si cambian los campos de subscription() y subscriptionId().
export const STRIPE_VERSION='2026-12-16.endive';
// Los avisos que atiende el servidor. El guion crea el destino con esta misma lista.
export const STRIPE_EVENTS=Object.freeze(['checkout.session.completed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','invoice.paid','invoice.payment_failed','invoice.upcoming','charge.refunded','charge.dispute.funds_withdrawn','refund.failed']);
// La marca (en los metadatos) de lo que crea el guion. Con ella encuentra el servidor su configuración del portal.
export const STRIPE_MARK=Object.freeze({key:'faraday',value:'plus'});

const API='https://api.stripe.com/v1',TOLERANCE=300,HASH=/^[0-9a-f]{64}$/;
// grace = margen tras el final del periodo pagado, para que una renovación que tarda no corte el acceso.
// overdue = acceso que se da mientras Stripe reintenta un cobro fallido.
// notice = con cuánto tiempo hay que avisar, por ley, de que se renueva el plan anual.
export const BILLING={grace:86400000,overdue:3*86400000,notice:15*86400000};
// Lo que ya se ha mandado por correo se apunta en los metadatos de la suscripción, en Stripe.
const SENT={alta:'correo_alta',renovacion:'correo_renovacion',desistimiento:'correo_desistimiento'};
// La versión de los términos que se acepta al contratar: la fecha de «Última actualización» de dist/legal/terminos.html.
export const TERMS='2026-12-30';
const ENDED=['canceled','incomplete_expired'],PAID=['active','trialing'];
// La búsqueda de Stripe tarda en ver lo recién creado: menos de un minuto y, con averías, hasta una hora. Las listas no tardan, así
// que lo de estas dos últimas horas se mira en ellas (https://docs.stripe.com/search).
const RECENT=2*3600;
// Con los avisos que pueden cambiar cuántas suscripciones pagadas tiene alguien se comprueba que solo haya una.
const COUNTED=['checkout.session.completed','customer.subscription.created','customer.subscription.deleted','invoice.paid'];
// Lo que se espera a Stripe para enseñar la página, y cuánto se recuerda que no ha contestado.
const PATIENCE=2000,REST=60000;

// Los precios de Plus decididos (decisión 0139), en céntimos con IVA: los que crea scripts/stripe-preparar.mjs. Con la venta cerrada
// se enseñan estos, sin llamar a Stripe; abierta, los de Stripe.
export const PLUS_PRICES=Object.freeze({month:Object.freeze({amount:199,currency:'eur',interval:'month'}),year:Object.freeze({amount:999,currency:'eur',interval:'year'})});

const RENEWAL={month:m('Faraday Plus se renueva automáticamente cada mes por el mismo importe hasta que lo canceles desde tu perfil. Tienes 14 días para arrepentirte y te devolvemos todo.'),
  year:m('Faraday Plus se renueva automáticamente cada año por el mismo importe hasta que lo canceles desde tu perfil. Tienes 14 días para arrepentirte y te devolvemos todo.')};

// deVerdad: en Vercel solo vale una clave real. La base de datos es la de producción y un pago de mentira daría Plus de verdad.
export function createStripe({secret='',webhookSecret='',price='',priceYear='',deVerdad=false,fetch:request=globalThis.fetch,now=Date.now}={}){
  // Un salto de línea al copiar las variables no puede estropear nada.
  [secret,webhookSecret,price,priceYear]=[secret,webhookSecret,price,priceYear].map(one=>String(one||'').replace(/\s+/g,''));
  const fake=!!secret&&deVerdad&&!/^(sk|rk)_live_/.test(secret);if(fake)secret='';
  const enabled=!!secret,ids={...(price?{month:price}:{}),...(priceYear?{year:priceYear}:{})};
  // Los errores acaban en el registro: ni claves, ni correos, ni lo que diga la red, que puede llevar la clave dentro.
  const clean=text=>String(text||'').replace(/\b(sk|rk|pk|whsec)_[\w*]+/g,'[clave]').replace(/[^\s@'"]+@[^\s@'"]+/g,'[correo]').slice(0,160);
  async function call(method,path,params=null,wait=10000){
    const query=params?new URLSearchParams(Object.entries(params).filter(([,value])=>value!=null).map(([key,value])=>[key,String(value)])).toString():'';
    let response;
    try{response=await request(API+path+(method==='GET'&&query?'?'+query:''),{method,headers:{Authorization:'Bearer '+secret,'Stripe-Version':STRIPE_VERSION,...(method==='POST'?{'Content-Type':'application/x-www-form-urlencoded'}:{})},body:method==='POST'?query:undefined,signal:AbortSignal.timeout(wait)})}
    catch(error){throw Error(`No se pudo hablar con Stripe (${error?.name||'Error'})`)}
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw Object.assign(Error(`Stripe respondió ${response.status}: ${clean(data?.error?.message)}`),{code:data?.error?.code});
    return data;
  }
  // Todas las páginas de una lista o de una búsqueda.
  async function all(path,params){
    const out=[],search=path.endsWith('/search');let next={};
    for(;;){
      const page=await call('GET',path,{...params,limit:100,...next});out.push(...page.data||[]);
      if(!page.has_more||!page.data?.length)return out;
      next=search?{page:page.next_page}:{starting_after:out.at(-1).id};
    }
  }
  // Una suscripción de Stripe, con lo que hace falta. Las fechas, en milisegundos. plan = «month» o «year»; amount, en céntimos;
  // ending = está de baja y acaba al final del periodo; sent = los correos que ya se han mandado; asked = pidió empezar sin
  // esperar; invoice = su última factura; withdrawn = si ha desistido, {at, name, email}; pending = hay que devolverla entera y
  // cancelarla; returned = lo que se devolvió al hacerlo, {devuelto, antes, disputa}.
  // El final del periodo va en cada artículo de la suscripción (en versiones antiguas de la API, en la suscripción misma).
  function read(sub){
    const ends=[sub.current_period_end,...(sub.items?.data||[]).map(item=>item.current_period_end)].filter(Number.isFinite),price=sub.items?.data?.[0]?.price,meta=sub.metadata||{},[devuelto,antes,disputa]=String(meta.devuelto||'').split(',').map(Number);
    return {id:sub.id,player:meta.player||null,customer:typeof sub.customer==='string'?sub.customer:sub.customer?.id||null,status:sub.status,periodEnd:ends.length?Math.max(...ends)*1000:0,
      plan:price?.recurring?.interval==='year'?'year':'month',amount:price?.unit_amount??null,currency:price?.currency||'eur',start:(sub.start_date||0)*1000,ending:!!(sub.cancel_at_period_end||sub.cancel_at),asked:!!meta.empezar_hoy,
      invoice:typeof sub.latest_invoice==='string'?sub.latest_invoice:sub.latest_invoice?.id||null,
      withdrawn:meta.desistimiento?{at:Number(meta.desistimiento)*1000,name:meta.desistimiento_nombre||'',email:meta.desistimiento_correo||''}:null,
      pending:!!meta.por_devolver,returned:meta.devuelto?{devuelto,antes:antes||0,disputa:disputa||0}:null,
      sent:Object.fromEntries(Object.entries(SENT).map(([name,key])=>[name,meta[key]||null]))};
  }
  const one=async id=>read(await call('GET','/subscriptions/'+encodeURIComponent(id)));
  // Lo que encuentra la búsqueda puede estar atrasado: se vuelve a leer.
  const search=async(key,value,skip=new Set())=>Promise.all((await all('/subscriptions/search',{query:`metadata['${key}']:'${value}'`})).filter(sub=>!skip.has(sub.id)).map(sub=>one(sub.id)));
  // La firma del enlace para desistir. Si se cambia la clave de Stripe, los enlaces ya enviados dejan de valer.
  const seal=id=>createHmac('sha256',createHmac('sha256',secret).update('faraday:desistir').digest()).update(id).digest('base64url');
  let cached,portalId;
  // La configuración del portal que dejó el guion. Por la API no se puede hacer predeterminada: hay que nombrarla. Si no
  // se encuentra, vale la predeterminada de Stripe.
  async function portalConfiguration(){
    if(portalId)return portalId;
    try{const {data=[]}=await call('GET','/billing_portal/configurations',{active:true,limit:100});portalId=data.find(item=>item.metadata?.[STRIPE_MARK.key]===STRIPE_MARK.value)?.id}catch{}
    return portalId||null;
  }
  return {
    enabled,
    // Las variables que faltan para vender, y si hay alguna puesta.
    missing:[...(secret?[]:[fake?'STRIPE_SECRET_KEY (la que hay no es una clave real)':'STRIPE_SECRET_KEY']),...(webhookSecret?[]:['STRIPE_WEBHOOK_SECRET']),...(price?[]:['STRIPE_PRICE_ID']),...(priceYear?[]:['STRIPE_PRICE_ID_YEAR'])],
    started:!!(secret||fake||webhookSecret||price||priceYear),
    // Los planes que tienen precio: «month» y «year».
    plans:()=>enabled?Object.keys(ids):[],
    // La página de pago de Stripe para suscribirse. player = el jugador de la cuenta: vuelve en el aviso de pago.
    // customer = su cliente de Stripe si ya tuvo suscripción (así no se crea otro); si no, se le propone su correo.
    // plan = «month» o «year». accepted = cuándo ha marcado la casilla (ms): queda en la suscripción, con el plan y los términos.
    async checkout({player,email,customer,origin,plan='month',accepted=now()}){
      const session=await call('POST','/checkout/sessions',{mode:'subscription',submit_type:'pay','line_items[0][price]':ids[plan]||price,'line_items[0][quantity]':1,
        // Junto al botón de pago de Stripe, que es el que obliga a pagar: la renovación y cómo cancelar (decisión 0139).
        'custom_text[submit][message]':traducir('srv-stripe',RENEWAL[plan]||RENEWAL.month),
        success_url:`${origin}/?suscripcion=ok`,cancel_url:`${origin}/?suscripcion=cancelada`,client_reference_id:player,
        ...(customer?{customer}:{customer_email:email}),'metadata[player]':player,'subscription_data[metadata][player]':player,
        'subscription_data[metadata][empezar_hoy]':new Date(accepted).toISOString(),'subscription_data[metadata][plan]':plan,'subscription_data[metadata][terminos]':TERMS});
      return session.url;
    },
    // El portal de Stripe, donde el cliente cambia la tarjeta o cancela.
    async portal({customer,origin}){return (await call('POST','/billing_portal/sessions',{customer,configuration:await portalConfiguration(),return_url:`${origin}/`})).url},
    subscription:one,
    // Todas las suscripciones de un jugador, también las acabadas y las que aún no han avisado. customer = su cliente, si se sabe.
    async subscriptionsOf({player,customer}){
      const lists=await Promise.all([player&&all('/subscriptions',{status:'all','created[gte]':Math.floor(now()/1000)-RECENT}),customer&&all('/subscriptions',{status:'all',customer})].filter(Boolean));
      const found=new Map(lists.flat().map(sub=>[sub.id,read(sub)]));
      if(player)for(const sub of await search('player',player,new Set(found.keys())))found.set(sub.id,sub);
      return [...found.values()].filter(sub=>player&&sub.player===player||customer&&sub.customer===customer);
    },
    // Las que se quedaron a medio devolver.
    unfinished:()=>search('por_devolver','si'),
    // Las pagadas que se contrataron en los últimos `days` días.
    async recentPaid(days){return (await all('/subscriptions',{status:'active','created[gte]':Math.floor(now()/1000)-days*86400})).map(read)},
    // Apunta en la suscripción que un correo («alta» o «renovacion») ya ha salido.
    async markSent(id,name,value){await call('POST','/subscriptions/'+encodeURIComponent(id),{[`metadata[${SENT[name]}]`]:value,...(name==='desistimiento'&&value==='si'?{'metadata[por_devolver]':''}:{})})},
    // --- Desistir (decisión 0164) ---
    // Apunta el desistimiento antes de mover dinero: si algo falla después, se sabe que se pidió, cuándo y qué falta por hacer.
    async markWithdrawn(id,{at,name,email}){await call('POST','/subscriptions/'+encodeURIComponent(id),{'metadata[por_devolver]':'si','metadata[desistimiento]':Math.floor(at/1000),'metadata[desistimiento_nombre]':name,'metadata[desistimiento_correo]':email})},
    // Lo mismo para una suscripción que sobra: se apunta que hay que devolverla y, al acabar, lo devuelto.
    async markPending(id){await call('POST','/subscriptions/'+encodeURIComponent(id),{'metadata[por_devolver]':'si'})},
    async markReturned(id,{devuelto,antes,disputa},done){await call('POST','/subscriptions/'+encodeURIComponent(id),{'metadata[devuelto]':[devuelto,antes,disputa].join(),...(done?{'metadata[por_devolver]':''}:{})})},
    async customer(id){const data=await call('GET','/customers/'+encodeURIComponent(id));return {name:data.name||'',email:data.email||''}},
    // Lo cobrado por una suscripción: [{intent, amount, refunded}].
    async payments(id){
      const out=[],{data:invoices=[]}=await call('GET','/invoices',{subscription:id,status:'paid',limit:100});
      for(const invoice of invoices)if(invoice.amount_paid>0){
        const {data=[]}=await call('GET','/invoice_payments',{invoice:invoice.id,status:'paid'}),intent=data[0]?.payment?.payment_intent;
        if(!intent)throw Error(`La factura ${invoice.id} no tiene un pago que devolver`);
        const paid=await call('GET','/payment_intents/'+encodeURIComponent(intent),{'expand[]':'latest_charge'});
        out.push({intent,amount:invoice.amount_paid,refunded:!!paid.latest_charge?.refunded});
      }
      return out;
    },
    // Devuelve lo que quede de un pago. Sin importe, Stripe no devuelve nunca más de lo cobrado: repetirlo da un error, que aquí
    // es «ya está». Por eso no lleva clave de idempotencia, que repetiría también un fallo durante un día. Devuelve true si el
    // pago está en disputa: entonces el dinero lo devuelve el banco. Una devolución pendiente vale; si luego falla, avisa refund.failed.
    async refund(intent){
      try{const done=await call('POST','/refunds',{payment_intent:intent,reason:'requested_by_customer',[`metadata[${STRIPE_MARK.key}]`]:STRIPE_MARK.value});if(done.status==='failed'||done.status==='canceled')throw Error('Stripe no ha podido hacer la devolución')}
      catch(error){if(error.code==='charge_disputed')return true;if(error.code!=='charge_already_refunded')throw error}
      return false;
    },
    // Lo devuelto de un pago: ours = por el servidor; others = a mano, en Stripe. Las que han fallado no cuentan.
    async refunded(intent){
      const out={ours:0,others:0};
      for(const item of await all('/refunds',{payment_intent:intent}))if(item.status!=='failed'&&item.status!=='canceled')out[item.metadata?.[STRIPE_MARK.key]===STRIPE_MARK.value?'ours':'others']+=item.amount;
      return out;
    },
    // Cancela ya una suscripción. Si otro la ha cancelado a la vez, vale.
    async cancelNow(id){
      const path='/subscriptions/'+encodeURIComponent(id);
      try{await call('DELETE',path)}catch(error){if(!ENDED.includes((await call('GET',path)).status))throw error}
    },
    // De qué factura y suscripción es un pago, o null.
    async invoiceOf(intent){
      const {data=[]}=await call('GET','/invoice_payments',{'payment[type]':'payment_intent','payment[payment_intent]':intent}),id=data[0]?.invoice;if(!id)return null;
      const invoice=await call('GET','/invoices/'+encodeURIComponent(id));return {id,subscription:subscriptionId({type:'invoice.paid',data:{object:invoice}})};
    },
    // El enlace del correo de confirmación para desistir sin entrar en la cuenta: la suscripción y su firma. openLink devuelve la
    // suscripción, o null si no vale. Hasta cuándo sirve lo dice la fecha de alta.
    link:id=>`${id}.${seal(id)}`,
    openLink(token){
      const [,id,given]=/^(sub_\w{1,100})\.([\w-]{43})$/.exec(typeof token==='string'?token:'')||[];if(!enabled||!id)return null;
      return timingSafeEqual(Buffer.from(given),Buffer.from(seal(id)))?id:null;
    },
    // Al borrar una cuenta (lib/borrado.mjs): cancela ya todas sus suscripciones, sin devolución, y después les quita el jugador.
    // En ese orden: al revés, si falla la cancelación, alguien paga una suscripción que no es de nadie. Se puede repetir. Las que lleven
    // apuntado a otro jugador no se tocan, y que no se deje cambiar una que ya había acabado no impide seguir.
    async cancelAll({player,customer}){
      const subs=(await this.subscriptionsOf({player,customer})).filter(sub=>!player||!sub.player||sub.player===player);let cancelled=0;
      for(const sub of subs)if(!ENDED.includes(sub.status)){await this.cancelNow(sub.id);cancelled++}
      for(const sub of subs)if(sub.player)try{await call('POST','/subscriptions/'+encodeURIComponent(sub.id),{'metadata[player]':''})}catch(error){if(!ENDED.includes(sub.status))throw error}
      return cancelled;
    },
    // Cierra las páginas de pago que ese jugador tenga abiertas. Se miran todas las abiertas (caducan en un día): mientras no se
    // paga, Stripe no dice en ellas el correo de quien aún no es cliente. Si una se acaba de pagar, ya no hay que cerrarla.
    async closeCheckouts({player}){
      let closed=0;
      for(const session of await all('/checkout/sessions',{status:'open'}))if(session.client_reference_id===player){
        const path='/checkout/sessions/'+encodeURIComponent(session.id);
        try{await call('POST',path+'/expire');closed++}catch(error){if((await call('GET',path)).status==='open')throw error}
      }
      return closed;
    },
    // El precio, para enseñarlo: {amount (en céntimos), currency, interval} o null si no se puede leer. plan = «month» o «year». Se
    // pide con cada visita: se espera poco y, si no contesta, no se vuelve a preguntar en un minuto.
    async priceInfo(plan='month'){
      if(!enabled||!ids[plan])return null;
      cached??={};const known=cached[plan];
      if(known&&!(known.retry<=now()))return known.info;
      let info=null;
      try{const data=await call('GET','/prices/'+encodeURIComponent(ids[plan]),null,PATIENCE);info={amount:data.unit_amount,currency:data.currency,interval:data.recurring?.interval||null}}catch{}
      cached[plan]=info?{info}:{info,retry:now()+REST};return info;
    },
    // Comprueba que un aviso viene de Stripe: la cabecera Stripe-Signature lleva la hora (t) y una o varias firmas (v1),
    // que son el HMAC-SHA256 de «hora.cuerpo» con el secreto del aviso. Devuelve el aviso, o null si no vale.
    verify(raw,header){
      if(!webhookSecret||typeof header!=='string'||typeof raw!=='string')return null;
      const parts=header.split(',').map(part=>part.trim().split('=')),stamp=parts.find(([key])=>key==='t')?.[1],signatures=parts.filter(([key])=>key==='v1').map(([,value])=>value);
      if(!/^\d+$/.test(stamp||'')||Math.abs(now()/1000-Number(stamp))>TOLERANCE)return null;
      const expected=Buffer.from(createHmac('sha256',webhookSecret).update(`${stamp}.${raw}`).digest('hex'));
      if(!signatures.some(value=>{const given=Buffer.from(String(value));return given.length===expected.length&&timingSafeEqual(given,expected)}))return null;
      try{return JSON.parse(raw)}catch{return null}
    }
  };
}

// Un correo tapado en parte: j•••@e•••.com.
const masked=email=>String(email||'').replace(/^(.)[^@]*@(.).*(\.[^.]+)$/u,'$1•••@$2•••$3');

// De qué suscripción habla un aviso de Stripe, o null si no interesa.
function subscriptionId(event){
  const object=event?.data?.object;if(!object||!STRIPE_EVENTS.includes(event.type))return null;
  if(event.type==='checkout.session.completed')return typeof object.subscription==='string'?object.subscription:null;
  if(event.type.startsWith('customer.subscription.'))return typeof object.id==='string'?object.id:null;
  if(event.type.startsWith('invoice.')){const id=object.parent?.subscription_details?.subscription??object.subscription;return typeof id==='string'?id:null}
  return null;
}

// Qué variables faltan para poder vender Plus, además del interruptor (PLUS_VENTA=abierta).
export const missingToSell=({stripe,titular,correo})=>[...(stripe?.missing||['STRIPE_SECRET_KEY']),...(titular?.missing||['LEGAL_*']),...(correo?.missing||['BREVO_API_KEY'])];
// Si se puede contratar. venta = lo que valga PLUS_VENTA: solo cuenta «abierta».
const vende=({venta,...lo})=>String(venta||'').trim()==='abierta'&&!missingToSell(lo).length;
// Qué bloques de las páginas legales se enseñan (lib/titular.mjs). clientes = se puede atender a quien ya compró, se venda o no.
export const bloques=({venta,stripe,titular,correo})=>({clientes:!!stripe?.enabled&&titular?.missing.length===0,venta:vende({venta,stripe,titular,correo})});

// idiomaDeJugador(jugador) = en qué idioma van sus correos.
// exists(jugador) = si alguna cuenta es de ese jugador: true, false o null (no se sabe). Con null no se cancela nada.
export function createBilling({stripe,community,idiomaDeJugador=async()=>'es',titular=null,correo=null,venta='',now=Date.now,exists=async()=>null,log=console.error}){
  const missing=missingToSell({stripe,titular,correo}),selling=vende({venta,stripe,titular,correo}),starts=new Map(),waits=new Map();let complained=0;
  // Sin el interruptor está apagado a propósito. Con él, se dice qué falta.
  if(!selling&&String(venta||'').trim())log('Plus no se puede contratar. '+(missing.length?'Falta: '+missing.join(', '):'PLUS_VENTA solo abre la venta con el valor «abierta».'));
  const off=()=>({status:503,body:{error:t('La suscripción todavía no se puede contratar.'),code:'cobro'}});
  // Los precios de cada plan: {month: {...}, year: {...}}; un plan cuyo precio no se puede leer no se ofrece.
  async function prices(){
    const plans=stripe.plans?.()||['month'],infos=await Promise.all(plans.map(plan=>stripe.priceInfo(plan)));
    return Object.fromEntries(plans.map((plan,at)=>[plan,infos[at]]).filter(([,info])=>info));
  }
  // Quién vende, para decirlo antes de pagar.
  const seller=()=>({nombre:titular.nombre,nif:titular.nif,domicilio:titular.domicilio,telefono:titular.telefono,correo:titular.correo});
  // Si ese jugador todavía puede desistir: {hasta}, el último día. null = no. Si Stripe no contesta pronto, hasta = null: el
  // botón se enseña igual y la página lo aclara. La fecha de alta no cambia y se recuerda.
  async function withdrawal(player,row){
    if(row?.source!=='stripe'||!row.customer||!(row.until>now()))return null;
    let ref;
    try{
      ref=await community.subscriptionRef(player);if(!ref)return null;
      if(!(starts.get(ref)?.retry>now())&&!starts.get(ref)?.start){
        let timer;const late=new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('tarda')),PATIENCE)});
        const sub=await Promise.race([stripe.subscription(ref),late]).finally(()=>clearTimeout(timer));if(starts.size>5000)starts.clear();starts.set(ref,{start:sub.start});
      }
      const {start}=starts.get(ref);return !start?{hasta:null}:enPlazo(start,now())?{hasta:últimoDía(start)}:null;
    }catch{if(ref)starts.set(ref,{retry:now()+REST});return {hasta:null}}
  }
  // Quien desistió no puede contratar durante un año: el desistimiento más reciente que aún cuenta, o null. Una compra devuelta por
  // nosotros o a mano no lleva la marca y no cuenta.
  const lastWithdrawal=subs=>Math.max(0,...subs.filter(sub=>sub.withdrawn&&enEspera(sub.withdrawn.at,now())).map(sub=>sub.withdrawn.at))||null;
  const espera=at=>({pedido:at,desde:vuelveDesde(at)});
  // Lo mismo, para decirlo antes de que intente contratar. Solo se pregunta por quien ya fue cliente; si Stripe no contesta pronto, no
  // se dice nada y lo para «suscribirse».
  async function waiting(player,row){
    if(!row?.customer||row.until>now())return null;
    const known=waits.get(row.customer);let at=null;
    if(known?.at&&enEspera(known.at,now()))return espera(known.at);
    if(known&&known.retry>now())return null;
    try{
      let timer;const late=new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('tarda')),PATIENCE)});
      const subs=await Promise.race([stripe.subscriptionsOf({customer:row.customer}),late]).finally(()=>clearTimeout(timer));
      at=lastWithdrawal(subs.filter(sub=>sub.player===player));
    }catch{}
    if(waits.size>5000)waits.clear();waits.set(row.customer,{at,retry:now()+REST});return at?espera(at):null;
  }
  // El correo que toca con un aviso: la confirmación, con el primer pago, y el aviso de renovación del plan anual. Cada uno sale
  // una vez aunque el aviso se repita: queda apuntado en la suscripción y, si dos llegan a la vez, Brevo solo manda uno.
  async function mail(event,sub,web){
    const invoice=event.data.object,signup=event.type==='invoice.paid'&&invoice.billing_reason==='subscription_create',renewal=event.type==='invoice.upcoming';
    if(!signup&&!renewal||sub.status==='canceled')return;
    // Un aviso que llega cuando ya se ha renovado hablaría del año siguiente: no vale.
    if(renewal&&(sub.plan!=='year'||sub.ending||sub.periodEnd-now()>90*86400000))return;
    const name=signup?'alta':'renovacion',mark=signup?'si':String(sub.periodEnd/1000);if(sub.sent[name]===mark)return;
    // Sin el correo o el titular no hay nada que reintentar: se dice y Plus sigue su curso.
    if(!correo?.enabled||titular?.missing.length!==0){log(`Suscripción ${sub.id}: no se manda el correo de ${name}. Falta: ${[...(titular?.missing||['LEGAL_*']),...(correo?.missing||['BREVO_API_KEY'])].join(', ')}`);return}
    if(renewal&&sub.periodEnd-now()<BILLING.notice)log(`Suscripción ${sub.id}: el aviso de renovación sale con menos de 15 días. Sube los días de «Upcoming renewal events» en Stripe.`);
    const data=()=>({titular,plan:sub.plan,importe:sub.amount,moneda:sub.currency,empieza:sub.start,renueva:sub.periodEnd,web,pidióEmpezar:sub.asked,desistir:`${legal(web,'desistir.html')}#t=${stripe.link(sub.id)}`}),letter=conIdioma(await idiomaDeJugador(sub.player),()=>signup?correoAlta(data()):correoRenovacion(data()));
    await correo.enviar({...letter,para:invoice.customer_email,responder:titular.correo,unico:`${name}:${sub.id}:${mark}`});
    await stripe.markSent(sub.id,name,mark);
  }
  // Apunta en el almacén hasta cuándo vale una suscripción.
  async function record(sub){
    if(sub.status==='incomplete')return; // Todavía no ha pagado.
    const at=now(),until=sub.status==='active'||sub.status==='trialing'?sub.periodEnd+BILLING.grace:sub.status==='past_due'?Math.min(sub.periodEnd,at+BILLING.overdue):Math.min(sub.periodEnd||at,at);
    // Lo que llega tarde de una suscripción vieja (su baja, sus cobros fallidos) no le quita a nadie el Plus que tiene ahora:
    // ni el de otra suscripción de Stripe más nueva ni, si es una baja, el comprado en la app de iPhone.
    const current=await community.subscriptionOf(sub.player);
    if(!current&&until<=at)return; // Lo que ya ha acabado no crea la fila de nadie: puede ser una cuenta borrada.
    if(current?.until>at&&until<current.until){
      if(current.source==='apple'&&until<=at)return;
      if(current.source==='stripe'){const ref=await community.subscriptionRef(sub.player);if(ref&&ref!==sub.id)return}
    }
    await community.setSubscription(sub.player,until,'stripe',sub.id,sub.customer);
  }
  // Lleva una devolución apuntada hasta el final: devuelve todo, cancela y quita Plus, en ese orden, para que nadie se quede sin
  // dinero y sin Plus. Cada paso mira antes si ya está hecho: se puede repetir. Devuelve la suscripción y lo devuelto. Lo que ya se
  // terminó no se toca otra vez, aunque la devolución falle días después: puede que se haya pagado de otra forma.
  async function settle(sub){
    if(sub.returned&&ENDED.includes(sub.status)){if(HASH.test(sub.player||''))await record(sub);return {sub,back:sub.returned}}
    const back={devuelto:0,antes:0,disputa:0};
    for(const one of await stripe.payments(sub.id)){
      const disputed=!one.refunded&&await stripe.refund(one.intent),{ours,others}=await stripe.refunded(one.intent),left=one.amount-ours-others;
      if(left>0&&!disputed)throw Error('hay una devolución que Stripe no ha podido hacer');
      back.devuelto+=ours;back.antes+=others;back.disputa+=Math.max(0,left);
    }
    if(!ENDED.includes(sub.status)){await stripe.cancelNow(sub.id);sub={...sub,status:'canceled'}}
    if(HASH.test(sub.player||''))await record(sub);
    await stripe.markReturned(sub.id,back,!sub.withdrawn);return {sub:{...sub,returned:back},back};
  }
  // Una suscripción pagada que no debería existir: se apunta, se devuelve entera y se cancela.
  async function drop(sub,why){
    log(`Suscripción ${sub.id}: ${why}. Se devuelve y se cancela.`);
    await stripe.markPending(sub.id);return (await settle(sub)).sub;
  }
  // Nadie paga dos veces: de las suscripciones pagadas de un jugador se queda la primera y las demás se devuelven. Una con el cobro
  // fallido no cuenta como pagada: si hay otra que sí, es esa la que se cancela, sin devolver nada, para que Stripe deje de cobrarla.
  async function onlyOne(player){
    const row=await community.subscriptionOf(player),open=(await stripe.subscriptionsOf({player,customer:row?.customer})).filter(sub=>sub.player===player&&!ENDED.includes(sub.status)&&!sub.withdrawn&&!sub.pending);
    const [first,...rest]=open.filter(sub=>PAID.includes(sub.status)).sort((a,b)=>a.start-b.start||(a.id<b.id?-1:1));if(!first)return;
    for(const sub of rest)await drop(sub,`es la segunda del mismo jugador, que ya paga la ${first.id}`);
    for(const sub of open)if(!PAID.includes(sub.status)&&sub.status!=='incomplete'){log(`Suscripción ${sub.id}: tenía un cobro pendiente y su jugador ya paga la ${first.id}. Se cancela.`);await stripe.cancelNow(sub.id)}
    await record(first);
  }
  // El acuse, una sola vez, a la dirección que ha escrito y también a la de la compra: quien tenga el enlace no puede desistir a
  // escondidas. Son dos envíos, para que ninguna vea la otra. Devuelve si ha salido.
  async function receipt(sub,back){
    if(sub.sent.desistimiento==='si')return true;
    if(!correo?.enabled||titular?.missing.length!==0){log(`Suscripción ${sub.id}: no se manda el acuse del desistimiento. Falta: ${[...(titular?.missing||['LEGAL_*']),...(correo?.missing||['BREVO_API_KEY'])].join(', ')}`);return false}
    const {at,name,email}=sub.withdrawn,letter={...conIdioma(await idiomaDeJugador(sub.player),()=>correoDesistimiento({titular,nombre:name,plan:sub.plan,...back,moneda:sub.currency,comprado:sub.start,recibido:at})),responder:titular.correo};
    if(sub.sent.desistimiento!=='compra'){
      const bought=sub.customer?(await stripe.customer(sub.customer)).email:'';
      if(CORREO_VALIDO.test(bought)&&bought.toLowerCase()!==email.toLowerCase()){await correo.enviar({...letter,para:bought,unico:'desistimiento-compra:'+sub.id});await stripe.markSent(sub.id,'desistimiento','compra')}
    }
    await correo.enviar({...letter,para:email,unico:'desistimiento:'+sub.id});
    await stripe.markSent(sub.id,'desistimiento','si');return true;
  }
  return {
    // Si se puede contratar, y qué variables faltan.
    selling,missing,
    // Lo que se enseña sin cuenta en la página de Plus (decisión 0139): si se puede contratar, los precios y quién vende. Con la venta
    // cerrada, los precios de referencia y nada más.
    async offer(){
      if(!selling)return {enabled:false,prices:{...PLUS_PRICES}};
      return {enabled:true,prices:await prices(),vende:seller()};
    },
    // Lo que el navegador necesita para enseñar el plan: si se puede contratar, el precio y si el jugador ya es cliente.
    // price = el mensual (como antes); prices = todos los planes. Con las altas cerradas, un cliente lo sigue siendo (managed).
    // desistir = todavía puede desistir; espera = desistió hace menos de un año, {pedido, desde}; apple = su Plus es de la app de iPhone y se gestiona allí; vende = quién vende.
    async info(player){
      const row=await community.subscriptionOf(player).catch(()=>null),mine=row?.source==='apple'&&row.until>now()?{apple:true}:{};
      const closed={enabled:false,price:null,prices:{...PLUS_PRICES}};
      if(!stripe?.enabled)return {...closed,managed:false,...mine};
      const [desistir,all,wait]=await Promise.all([withdrawal(player,row),selling?prices():{},selling?waiting(player,row):null]);if(desistir)mine.desistir=desistir;if(wait)mine.espera=wait;
      if(!selling)return {...closed,managed:!!row?.customer,...mine};
      return {enabled:true,price:all.month||null,prices:all,managed:!!row?.customer,vende:seller(),...mine};
    },
    // Antes de borrar la cuenta: cierra sus páginas de pago y cancela todo lo suyo, aunque el aviso de la compra no haya llegado. Si
    // no se puede mirar, falla: mejor no borrar que seguir cobrando.
    async cancel({player=null,customer=null}={}){
      if(!stripe?.enabled){if(customer)throw Error('Stripe no está configurado y el jugador tiene un cliente');return 0}
      if(player)await stripe.closeCheckouts({player});
      return player||customer?await stripe.cancelAll({player,customer}):0;
    },
    async closeCheckouts(who){return stripe?.enabled?await stripe.closeCheckouts(who):0},
    // «suscribirse» devuelve la dirección de la página de pago; «gestionar-suscripcion», la del portal de Stripe.
    async action(data,{player,account,origin}){
      if(!stripe?.enabled)return off();
      try{
        const row=await community.subscriptionOf(player);
        if(data.action==='gestionar-suscripcion'){
          if(!row?.customer)return {status:409,body:{error:t('No tienes una suscripción que gestionar.'),code:'sin-suscripcion'}};
          return {status:200,body:{url:await stripe.portal({customer:row.customer,origin})}};
        }
        if(!selling)return off();
        if(!account?.email)return {status:403,body:{error:t('Para suscribirte hace falta una cuenta con el correo comprobado.'),code:'cuenta'}};
        if(row&&row.source==='stripe'&&row.until>now())return {status:409,body:{error:t('Ya tienes la suscripción activa.'),code:'activa'}};
        if(row&&row.source==='apple'&&row.until>now())return {status:409,body:{error:t('Ya tienes Plus con la compra hecha en la app de iPhone. Se gestiona en los ajustes del iPhone.'),code:'activa'}};
        // La casilla de antes de pagar: empezar hoy, mayor de edad o con permiso, y los términos.
        if(data.acepto!==true)return {status:400,body:{error:t('Marca la casilla para continuar.'),code:'casilla'}};
        // Una sola suscripción: se cierran las páginas abiertas y se mira en Stripe lo que ya tenga, por si el aviso no ha llegado. Si
        // no se puede mirar, no se vende.
        await stripe.closeCheckouts({player});
        const all=(await stripe.subscriptionsOf({player,customer:row?.customer})).filter(sub=>sub.player===player),open=all.filter(sub=>!ENDED.includes(sub.status)),paid=open.find(sub=>PAID.includes(sub.status)&&!sub.withdrawn&&!sub.pending);
        if(paid){await record(paid);return {status:409,body:{error:t('Ya has pagado Plus. Recarga la página para verlo.'),code:'activa'}}}
        const left=lastWithdrawal(all);if(left)return {status:409,body:{error:avisoEspera(left),code:'espera',espera:espera(left)}};
        if(open.some(sub=>sub.withdrawn||sub.pending))return {status:409,body:{error:t('Estamos terminando de devolverte la compra anterior. Inténtalo de nuevo en unos minutos.'),code:'pendiente'}};
        if(open.some(sub=>sub.status==='incomplete'))return {status:409,body:{error:t('Hay un pago tuyo sin confirmar. Espera un poco y recarga la página.'),code:'pendiente'}};
        // Una «unpaid» no se arregla cambiando la tarjeta: se deja contratar y onlyOne cancela la vieja al pagarse la nueva.
        if(open.some(sub=>sub.status!=='unpaid'))return {status:409,body:{error:t('Ya tienes una suscripción con un cobro pendiente. Cambia la tarjeta en tu perfil, «Gestionar mi suscripción», y Plus vuelve.'),code:'pendiente'}};
        const plan=data.plan==='year'&&stripe.plans?.().includes('year')?'year':'month';
        return {status:200,body:{url:await stripe.checkout({player,email:account.email,customer:row?.customer||null,origin,plan})}};
      }catch(error){log('Suscripción (Stripe):',error?.message||error);return off()}
    },
    // «desistir-ver» dice qué compra es y si está a tiempo; «desistir» lo confirma. player = el de la cuenta, o null; data.enlace = el
    // enlace firmado del correo, que sirve sin cuenta. El plazo sale de la fecha de alta que dice Stripe. Con las altas cerradas
    // sigue funcionando.
    async withdraw(data,{player}){
      const no=(status,code,error)=>({status,body:{error,code}});
      if(!stripe?.enabled){
        const row=player&&data.enlace==null?await community.subscriptionOf(player).catch(()=>({source:'stripe'})):null;
        if(row?.source==='apple'&&row.until>now())return no(409,'apple',t('Tu Plus es una compra de la app de iPhone. La devolución se pide a Apple.'));
        // Sin compra ni enlace, y sin haberse vendido nunca, no es un error.
        if(data.enlace==null&&row?.source!=='stripe')return no(404,'sin-venta',t('Plus aún no se vende: no hay ninguna compra que devolver.'));
        return no(503,'cobro',t('Ahora mismo no podemos atenderlo aquí. Escríbenos y lo hacemos nosotros.'));
      }
      try{
        let id=null;
        if(data.enlace!=null){id=stripe.openLink(data.enlace);if(!id)return no(404,'enlace',t('Este enlace no vale. Ábrelo otra vez desde el correo, entero.'))}
        else{
          if(!player)return no(401,'cuenta',t('Entra en tu cuenta o abre el enlace del correo de confirmación.'));
          const row=await community.subscriptionOf(player);
          if(row?.source==='apple'&&row.until>now())return no(409,'apple',t('Tu Plus es una compra de la app de iPhone. La devolución se pide a Apple.'));
          if(row?.source==='stripe')id=await community.subscriptionRef(player);
          if(!id)return no(404,'nada',t('En esta cuenta no hay ninguna compra de Plus.'));
        }
        let sub=await stripe.subscription(id);const again=!!sub.withdrawn;
        if(data.enlace==null&&sub.player!==player)return no(404,'nada',t('En esta cuenta no hay ninguna compra de Plus.'));
        const buy={plan:sub.plan,importe:sub.amount,moneda:sub.currency,comprado:sub.start,hasta:últimoDía(sub.start)};
        if(!sub.withdrawn){
          const paid=ENDED.includes(sub.status)?await stripe.payments(id):[];
          if(paid.length&&paid.every(one=>one.refunded))return {status:200,body:{estado:'devuelta',...buy}};
          if(!enPlazo(sub.start,now()))return {status:200,body:{estado:'fuera',...buy}};
          if(data.action!=='desistir')return {status:200,body:{estado:'abierto',...buy,vuelve:vuelveDesde(now()),...await stripe.customer(sub.customer).then(({name,email})=>data.enlace==null?{nombre:name,correo:email}:{nombre:'',correo:'',pista:masked(email)})}};
          // Sin direcciones de páginas: el nombre va en un correo.
          const name=String(data.nombre||'').replace(/[\p{C}<>]|\w+:\/\//gu,' ').replace(/\s+/g,' ').trim().slice(0,100),email=String(data.correo||'').trim();
          if(!name)return no(400,'nombre',t('Escribe tu nombre.'));
          if(email.length>200||!CORREO_VALIDO.test(email))return no(400,'correo',t('Revisa el correo.'));
          const at=Math.floor(now()/1000)*1000;await stripe.markWithdrawn(id,{at,name,email});sub.withdrawn={at,name,email};
          // Una página de pago que tuviera abierta en otra pestaña ya no se puede pagar.
          if(sub.player)await stripe.closeCheckouts({player:sub.player}).catch(error=>log(`Suscripción ${id} (páginas de pago):`,error?.message||error));
        }
        // Desde aquí está pedido. Si algo falla, los avisos de Stripe lo terminan (webhook), y repetir la petición también.
        let back={devuelto:sub.amount,antes:0,disputa:0},done=false,mailed=sub.sent.desistimiento==='si';
        try{({sub,back}=await settle(sub));done=true}catch(error){log(`Suscripción ${id} (desistimiento sin terminar):`,error?.message||error)}
        if(done)try{mailed=await receipt(sub,back)}catch(error){log(`Suscripción ${id} (acuse):`,error?.message||error)}
        // Con el enlace, de quien ya había desistido no se dice nada.
        return {status:200,body:{estado:'hecho',...buy,...back,recibido:sub.withdrawn.at,vuelve:vuelveDesde(sub.withdrawn.at),...(again&&data.enlace!=null?{}:{nombre:sub.withdrawn.name,correo:sub.withdrawn.email}),terminado:done,enviado:mailed}};
      }catch(error){log('Desistir (Stripe):',error?.message||error);return no(503,'cobro',t('No hemos podido confirmarlo ahora mismo. Inténtalo de nuevo, que no se hace dos veces, o escríbenos.'))}
    },
    // Una vez al día (/api/repasar-devoluciones): termina lo que se quedó a medio devolver cuando Stripe ya no repite los avisos.
    async review(){
      if(!stripe?.enabled)return {status:200,body:{status:'apagado'}};
      let subs;try{subs=await stripe.unfinished()}catch(error){log('Repaso de devoluciones:',error?.message||error);return {status:502,body:{error:'No se pudo mirar en Stripe'}}}
      let left=0,unsent=0,orphans=0,lost=0;
      for(const sub of subs){
        let done;
        try{done=await settle(sub)}
        catch(error){left++;log(`Suscripción ${sub.id}: devolución sin terminar${sub.withdrawn?`, pedida hace ${Math.floor((now()-sub.withdrawn.at)/86400000)} días (hay 14)`:''}. Mira docs/plus-web.md:`,error?.message||error);continue}
        // El dinero ya está devuelto: que falte el correo se dice aparte y mañana se vuelve a intentar.
        if(sub.withdrawn)try{if(!await receipt(done.sub,done.back))unsent++}catch(error){unsent++;log(`Suscripción ${sub.id}: ya devuelta y cancelada, pero no sale el acuse:`,error?.message||error)}
      }
      // Quien pagó y borró la cuenta sin que llegara el aviso ni se pudiera mirar en Stripe: nadie más lo encontraría hasta renovar. Solo
      // las recientes: si el aviso llegó, borrar ya no deja seguir con una suscripción en vigor. Van al final porque preguntan de una en
      // una a la base de datos. Si una falla, se sigue con las demás.
      let paid=[];try{paid=await stripe.recentPaid(60)}catch(error){lost++;log('Repaso de suscripciones sin cuenta:',error?.message||error)}
      for(const sub of paid)try{
        if(!HASH.test(sub.player||'')||sub.withdrawn||sub.pending||await exists(sub.player)!==false)continue;
        await drop(sub,'su cuenta ya no existe');orphans++;
      }catch(error){lost++;log(`Suscripción ${sub.id} (repaso de cuentas borradas):`,error?.message||error)}
      // lost = fallos con las cuentas borradas: están pendientes, pero no son de `subs`.
      return {status:left+lost?502:200,body:{status:left+lost?'pendiente':'ok',terminadas:subs.length-left-unsent,pendientes:left+lost,...(unsent?{sinAcuse:unsent}:{}),...(orphans?{sinCuenta:orphans}:{})}};
    },
    // El aviso de pago de Stripe (POST /api/stripe). raw = el cuerpo tal cual llegó; signature = la cabecera
    // Stripe-Signature. Sea cual sea el aviso, se lee la suscripción en Stripe y se apunta hasta cuándo vale: así da
    // igual el orden en que lleguen los avisos y que alguno se repita. web = la dirección a la que llegó, para los enlaces del correo.
    async webhook(raw,signature,web=''){
      if(!stripe?.enabled)return off();
      const event=stripe.verify(raw,signature);
      if(!event){
        // Una vez por minuto como mucho: cualquiera puede llamar aquí.
        if(now()-complained>REST){complained=now();log('Aviso de Stripe rechazado: firma no válida. Si los manda Stripe, STRIPE_WEBHOOK_SECRET no es el de ese destino y nadie recibe Plus.')}
        return {status:400,body:{error:'Firma no válida'}};
      }
      const ignored={status:200,body:{received:true,ignored:true}},object=event.data?.object;
      // Una devolución entera o el dinero que se lleva una disputa. Una devolución parcial no cambia nada.
      const returned=event.type==='charge.dispute.funds_withdrawn'||event.type==='charge.refunded'&&object?.refunded,failed=event.type==='refund.failed';
      let id=subscriptionId(event),sub,back,doubt=false;
      if(!id&&!((returned||failed)&&object?.payment_intent))return ignored;
      try{
        const invoice=id?null:await stripe.invoiceOf(object.payment_intent);id??=invoice?.subscription;if(!id)return ignored;
        // Stripe no vuelve a intentar una devolución que falla: hay que pagarla de otra forma.
        if(failed){log(`Suscripción ${id}: LA DEVOLUCIÓN ${object.id} HA FALLADO (${String(object.failure_reason||'sin motivo').replace(/\W/g,'')}) y el cliente no tiene su dinero. Qué hacer: docs/plus-web.md, «Si falla una devolución».`);return {status:200,body:{received:true}}}
        sub=await stripe.subscription(id);
        // Un desistimiento a medias se termina aquí, también el de quien ya ha borrado su cuenta.
        if(sub.withdrawn&&!(sub.sent.desistimiento==='si'&&ENDED.includes(sub.status)))({sub,back}=await settle(sub));
        else if(sub.pending&&!sub.withdrawn)({sub}=await settle(sub));
        else if(!HASH.test(sub.player||''))return ignored;
        else{
          // Devuelto el periodo en curso, no se debe Plus ni hay que volver a cobrar: se cancela. Un cobro anterior no lo toca.
          if(invoice&&!ENDED.includes(sub.status)){
            if(invoice.id!==sub.invoice){log(`Suscripción ${id}: devolución o disputa de un cobro anterior. Sigue en marcha: decide si la cancelas en Stripe.`);return ignored}
            await stripe.cancelNow(id);sub={...sub,status:'canceled'};
          }
          // Pagada por alguien que ya ha borrado su cuenta. Solo si es seguro: con la duda se apunta igual y Stripe repite el aviso.
          const open=!ENDED.includes(sub.status),counted=COUNTED.includes(event.type);let gone=false;
          if(open&&counted)try{gone=await exists(sub.player)===false}catch(error){doubt=true;log(`Suscripción ${id} (¿existe la cuenta?):`,error?.message||error)}
          if(gone)sub=await drop(sub,'su cuenta ya no existe');
          else{
            await record(sub);
            if(counted)await onlyOne(sub.player);
            // Si ha cambiado mientras se apuntaba (un desistimiento a la vez), manda lo último.
            if(open){const last=await stripe.subscription(id);if(last.status!==sub.status)await record(last);sub=last}
          }
        }
      }catch(error){
        // Con un 500, Stripe lo vuelve a intentar más tarde.
        log('Suscripción (aviso de Stripe):',error?.message||error);return {status:500,body:{error:'No se pudo apuntar la suscripción'}};
      }
      // Plus ya está apuntado. Si el correo falla, también se responde 500: Stripe repite el aviso durante unos tres días.
      try{if(sub.withdrawn){if(back)await receipt(sub,back)}else await mail(event,sub,web)}
      catch(error){log(`Suscripción ${sub.id} (correo):`,error?.message||error);return {status:500,body:{error:'No se pudo mandar el correo'}}}
      return doubt?{status:500,body:{error:'No se pudo comprobar la cuenta'}}:{status:200,body:{received:true}};
    }
  };
}
