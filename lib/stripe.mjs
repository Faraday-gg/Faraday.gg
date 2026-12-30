// El cobro de la suscripción con Stripe (decisión 0077, fase 5 de la decisión 0055). Sin dependencias: habla con la API
// de Stripe por HTTPS y comprueba a mano la firma de sus avisos. Aquí no se guarda nada: quién tiene la suscripción
// sigue en el almacén (lib/suscripcion.mjs, tabla `subscriptions`), que es lo único que mira el juego.
//   createStripe: las llamadas a Stripe (página de pago, portal del cliente, leer una suscripción, comprobar un aviso).
//   createBilling: las acciones del jugador («suscribirse», «gestionar-suscripcion»), el desistimiento en 14 días (decisión 0164)
//     y el aviso de pago (/api/stripe).
// Variables de entorno (ARQUITECTURA.md): STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_ID y STRIPE_PRICE_ID_YEAR, el
// mismo plan cobrado una vez al año, mucho más barato (decisión 0139). No hay prueba gratis.
// Atender y vender son cosas distintas: con la clave se atiende a quien ya paga (portal, avisos, borrar la cuenta). Vender pide
// además todo lo demás, los datos del titular (lib/titular.mjs) y el correo (lib/correo.mjs). Quitar uno solo cierra las altas.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {CORREO_VALIDO} from './titular.mjs';
import {correoAlta,correoDesistimiento,correoRenovacion,enPlazo,últimoDía} from './correo.mjs';

// La versión de la API que usan el servidor, scripts/stripe-preparar.mjs y el destino de avisos. Al subirla, mira en
// https://docs.stripe.com/changelog si cambian los campos de subscription() y subscriptionId().
export const STRIPE_VERSION='2026-12-16.endive';
// Los avisos que atiende el servidor. El guion crea el destino con esta misma lista.
export const STRIPE_EVENTS=Object.freeze(['checkout.session.completed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','invoice.paid','invoice.payment_failed','invoice.upcoming','charge.refunded','charge.dispute.funds_withdrawn']);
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
const ENDED=['canceled','incomplete_expired'];

// Precios de referencia de Plus (decisión 0139), en céntimos con IVA: los que se enseñan mientras Stripe no está
// configurado. Con Stripe, mandan los precios de Stripe; estos deben coincidir con los que se creen allí.
export const PLUS_PRICES=Object.freeze({month:Object.freeze({amount:199,currency:'eur',interval:'month'}),year:Object.freeze({amount:999,currency:'eur',interval:'year'})});

const RENEWAL={month:'Faraday Plus se renueva automáticamente cada mes por el mismo importe hasta que lo canceles desde tu perfil. Tienes 14 días para arrepentirte y te devolvemos todo.',
  year:'Faraday Plus se renueva automáticamente cada año por el mismo importe hasta que lo canceles desde tu perfil. Tienes 14 días para arrepentirte y te devolvemos todo.'};

// deVerdad: en Vercel solo vale una clave real. La base de datos es la de producción y un pago de mentira daría Plus de verdad.
export function createStripe({secret='',webhookSecret='',price='',priceYear='',deVerdad=false,fetch:request=globalThis.fetch,now=Date.now}={}){
  const fake=!!secret&&deVerdad&&!/^(sk|rk)_live_/.test(secret);if(fake)secret='';
  const enabled=!!secret,ids={...(price?{month:price}:{}),...(priceYear?{year:priceYear}:{})};
  async function call(method,path,params=null){
    const query=params?new URLSearchParams(Object.entries(params).filter(([,value])=>value!=null).map(([key,value])=>[key,String(value)])).toString():'';
    const response=await request(API+path+(method==='GET'&&query?'?'+query:''),{method,headers:{Authorization:'Bearer '+secret,'Stripe-Version':STRIPE_VERSION,...(method==='POST'?{'Content-Type':'application/x-www-form-urlencoded'}:{})},body:method==='POST'?query:undefined,signal:AbortSignal.timeout(10000)});
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw Object.assign(Error(`Stripe respondió ${response.status}: ${String(data?.error?.message||'').slice(0,160)}`),{code:data?.error?.code});
    return data;
  }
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
        'custom_text[submit][message]':RENEWAL[plan]||RENEWAL.month,
        success_url:`${origin}/?suscripcion=ok`,cancel_url:`${origin}/?suscripcion=cancelada`,client_reference_id:player,
        ...(customer?{customer}:{customer_email:email}),'metadata[player]':player,'subscription_data[metadata][player]':player,
        'subscription_data[metadata][empezar_hoy]':new Date(accepted).toISOString(),'subscription_data[metadata][plan]':plan,'subscription_data[metadata][terminos]':TERMS});
      return session.url;
    },
    // El portal de Stripe, donde el cliente cambia la tarjeta o cancela.
    async portal({customer,origin}){return (await call('POST','/billing_portal/sessions',{customer,configuration:await portalConfiguration(),return_url:`${origin}/`})).url},
    // Una suscripción de Stripe, con lo que hace falta. Las fechas, en milisegundos. plan = «month» o «year»; amount, en céntimos;
    // ending = está de baja y acaba al final del periodo; sent = los correos que ya se han mandado; asked = pidió empezar sin
    // esperar; invoice = su última factura; withdrawn = si ha desistido, {at, name, email}.
    // El final del periodo va en cada artículo de la suscripción (en versiones antiguas de la API, en la suscripción misma).
    async subscription(id){
      const sub=await call('GET','/subscriptions/'+encodeURIComponent(id)),ends=[sub.current_period_end,...(sub.items?.data||[]).map(item=>item.current_period_end)].filter(Number.isFinite),price=sub.items?.data?.[0]?.price;
      return {id:sub.id,player:sub.metadata?.player||null,customer:typeof sub.customer==='string'?sub.customer:sub.customer?.id||null,status:sub.status,periodEnd:ends.length?Math.max(...ends)*1000:0,
        plan:price?.recurring?.interval==='year'?'year':'month',amount:price?.unit_amount??null,currency:price?.currency||'eur',start:(sub.start_date||0)*1000,ending:!!(sub.cancel_at_period_end||sub.cancel_at),asked:!!sub.metadata?.empezar_hoy,
        invoice:typeof sub.latest_invoice==='string'?sub.latest_invoice:sub.latest_invoice?.id||null,
        withdrawn:sub.metadata?.desistimiento?{at:Number(sub.metadata.desistimiento)*1000,name:sub.metadata.desistimiento_nombre||'',email:sub.metadata.desistimiento_correo||''}:null,
        sent:Object.fromEntries(Object.entries(SENT).map(([name,key])=>[name,sub.metadata?.[key]||null]))};
    },
    // Apunta en la suscripción que un correo («alta» o «renovacion») ya ha salido.
    async markSent(id,name,value){await call('POST','/subscriptions/'+encodeURIComponent(id),{[`metadata[${SENT[name]}]`]:value})},
    // --- Desistir (decisión 0164) ---
    // Apunta el desistimiento antes de mover dinero: si algo falla después, se sabe que se pidió, cuándo y qué falta por hacer.
    async markWithdrawn(id,{at,name,email}){await call('POST','/subscriptions/'+encodeURIComponent(id),{'metadata[desistimiento]':Math.floor(at/1000),'metadata[desistimiento_nombre]':name,'metadata[desistimiento_correo]':email})},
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
    // es «ya está». Por eso no lleva clave de idempotencia, que repetiría también un fallo durante un día.
    async refund(intent){
      try{const done=await call('POST','/refunds',{payment_intent:intent,reason:'requested_by_customer'});if(done.status==='failed'||done.status==='canceled')throw Error('Stripe no ha podido hacer la devolución')}
      catch(error){if(error.code!=='charge_already_refunded'&&error.code!=='charge_disputed')throw error} // Con una disputa, el dinero lo devuelve el banco.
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
    // Al borrar una cuenta (lib/borrado.mjs): cancela ya todas las suscripciones de un cliente, sin devolución. Antes se
    // les quita el jugador: el aviso de la cancelación llega después y, con él, volvería a apuntar la fila borrada.
    async cancelAll(customer){
      const {data=[]}=await call('GET','/subscriptions',{customer,status:'all',limit:100});let cancelled=0;
      for(const sub of data){
        const path='/subscriptions/'+encodeURIComponent(sub.id);
        if(sub.metadata?.player)await call('POST',path,{'metadata[player]':''});
        if(!ENDED.includes(sub.status)){await call('DELETE',path);cancelled++}
      }
      return cancelled;
    },
    // Cierra las páginas de pago que ese jugador tenga abiertas: pagada después de borrar la cuenta, dejaría una suscripción
    // de nadie. Quien aún no es cliente solo se encuentra por su correo.
    async closeCheckouts({player,email,customer}){
      const closed=new Set();
      for(const who of [customer&&{customer},email&&{'customer_details[email]':email}].filter(Boolean)){
        const {data=[]}=await call('GET','/checkout/sessions',{...who,status:'open',limit:100});
        for(const session of data)if(session.client_reference_id===player&&!closed.has(session.id)){
          await call('POST',`/checkout/sessions/${encodeURIComponent(session.id)}/expire`);closed.add(session.id);
        }
      }
      return closed.size;
    },
    // El precio, para enseñarlo: {amount (en céntimos), currency, interval} o null si no se puede leer. plan = «month» o «year».
    async priceInfo(plan='month'){
      if(!enabled||!ids[plan])return null;
      cached??={};
      if(cached[plan]===undefined){try{const data=await call('GET','/prices/'+encodeURIComponent(ids[plan]));cached[plan]={amount:data.unit_amount,currency:data.currency,interval:data.recurring?.interval||null}}catch{return null}}
      return cached[plan];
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

// De qué suscripción habla un aviso de Stripe, o null si no interesa.
function subscriptionId(event){
  const object=event?.data?.object;if(!object||!STRIPE_EVENTS.includes(event.type))return null;
  if(event.type==='checkout.session.completed')return typeof object.subscription==='string'?object.subscription:null;
  if(event.type.startsWith('customer.subscription.'))return typeof object.id==='string'?object.id:null;
  if(event.type.startsWith('invoice.')){const id=object.parent?.subscription_details?.subscription??object.subscription;return typeof id==='string'?id:null}
  return null;
}

// Qué variables faltan para poder vender Plus. Vacío = se puede contratar.
export const missingToSell=({stripe,titular,correo})=>[...(stripe?.missing||['STRIPE_SECRET_KEY']),...(titular?.missing||['LEGAL_*']),...(correo?.missing||['BREVO_API_KEY'])];

export function createBilling({stripe,community,titular=null,correo=null,now=Date.now,log=console.error}){
  const missing=missingToSell({stripe,titular,correo}),selling=!missing.length,starts=new Map();
  // Solo si se ha empezado a configurar: sin nada de Stripe, está apagado a propósito.
  if(!selling&&stripe?.started)log('Plus no se puede contratar. Falta: '+missing.join(', '));
  const off={status:503,body:{error:'La suscripción todavía no se puede contratar.',code:'cobro'}};
  // Los precios de cada plan: {month: {...}, year: {...}}; un plan cuyo precio no se puede leer no se ofrece.
  async function prices(){
    const out={};for(const plan of stripe.plans?.()||['month']){const info=await stripe.priceInfo(plan);if(info)out[plan]=info}
    return out;
  }
  // Quién vende, para decirlo antes de pagar.
  const seller=()=>({nombre:titular.nombre,nif:titular.nif,domicilio:titular.domicilio,telefono:titular.telefono,correo:titular.correo});
  // Si ese jugador todavía puede desistir: {hasta}, el último día. null = no. Si Stripe no contesta pronto, hasta = null: el
  // botón se enseña igual y la página lo aclara. La fecha de alta no cambia y se recuerda.
  async function withdrawal(player,row){
    if(row?.source!=='stripe'||!row.customer||!(row.until>now()))return null;
    try{
      const ref=await community.subscriptionRef(player);if(!ref)return null;
      if(!starts.has(ref)){
        let timer;const late=new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('tarda')),3000)});
        const sub=await Promise.race([stripe.subscription(ref),late]).finally(()=>clearTimeout(timer));if(starts.size>5000)starts.clear();starts.set(ref,sub.start);
      }
      const start=starts.get(ref);return enPlazo(start,now())?{hasta:últimoDía(start)}:null;
    }catch{return {hasta:null}}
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
    const data={titular,plan:sub.plan,importe:sub.amount,moneda:sub.currency,empieza:sub.start,renueva:sub.periodEnd,web,pidióEmpezar:sub.asked,desistir:`${web}/legal/desistir.html#t=${stripe.link(sub.id)}`},letter=signup?correoAlta(data):correoRenovacion(data);
    await correo.enviar({...letter,para:invoice.customer_email,responder:titular.correo,unico:`${name}:${sub.id}:${mark}`});
    await stripe.markSent(sub.id,name,mark);
  }
  // Apunta en el almacén hasta cuándo vale una suscripción.
  async function record(sub){
    const at=now(),until=sub.status==='active'||sub.status==='trialing'?sub.periodEnd+BILLING.grace:sub.status==='past_due'?Math.min(sub.periodEnd,at+BILLING.overdue):Math.min(sub.periodEnd||at,at);
    // Lo que llega tarde de una suscripción vieja (su baja, sus cobros fallidos) no le quita a nadie el Plus que tiene ahora:
    // ni el de otra suscripción de Stripe más nueva ni, si es una baja, el comprado en la app de iPhone.
    const current=await community.subscriptionOf(sub.player);
    if(current?.until>at&&until<current.until){
      if(current.source==='apple'&&until<=at)return;
      if(current.source==='stripe'){const ref=await community.subscriptionRef(sub.player);if(ref&&ref!==sub.id)return}
    }
    await community.setSubscription(sub.player,until,'stripe',sub.id,sub.customer);
  }
  // Lleva un desistimiento apuntado hasta el final: devuelve todo, cancela y quita Plus, en ese orden, para que nadie se quede sin
  // dinero y sin Plus. Cada paso mira antes si ya está hecho: se puede repetir. Devuelve la suscripción y lo devuelto.
  async function settle(sub){
    const paid=await stripe.payments(sub.id);
    for(const one of paid)if(!one.refunded)await stripe.refund(one.intent);
    if(!ENDED.includes(sub.status)){await stripe.cancelNow(sub.id);sub={...sub,status:'canceled'}}
    if(HASH.test(sub.player||''))await record(sub);
    return {sub,amount:paid.reduce((sum,one)=>sum+one.amount,0)};
  }
  // El acuse por correo, una sola vez. Devuelve si ha salido.
  async function receipt(sub,amount){
    if(sub.sent.desistimiento)return true;
    if(!correo?.enabled||titular?.missing.length!==0){log(`Suscripción ${sub.id}: no se manda el acuse del desistimiento. Falta: ${[...(titular?.missing||['LEGAL_*']),...(correo?.missing||['BREVO_API_KEY'])].join(', ')}`);return false}
    const {at,name,email}=sub.withdrawn;
    await correo.enviar({...correoDesistimiento({titular,nombre:name,plan:sub.plan,importe:amount,moneda:sub.currency,comprado:sub.start,recibido:at}),para:email,responder:titular.correo,unico:'desistimiento:'+sub.id});
    await stripe.markSent(sub.id,'desistimiento','si');return true;
  }
  return {
    // Si se puede contratar, y qué variables faltan.
    selling,missing,
    // Lo que se enseña sin cuenta en la página de Plus (decisión 0139): si se puede contratar y los precios. Si no se
    // vende, los de referencia, para que la página enseñe los dos planes aunque todavía no se puedan contratar.
    async offer(){
      if(!selling)return {enabled:false,prices:{...PLUS_PRICES}};
      return {enabled:true,prices:await prices(),vende:seller()};
    },
    // Lo que el navegador necesita para enseñar el plan: si se puede contratar, el precio y si el jugador ya es cliente.
    // price = el mensual (como antes); prices = todos los planes. Con las altas cerradas, un cliente lo sigue siendo (managed).
    // desistir = todavía puede desistir; apple = su Plus es de la app de iPhone y se gestiona allí; vende = quién vende.
    async info(player){
      const row=await community.subscriptionOf(player).catch(()=>null),mine=row?.source==='apple'&&row.until>now()?{apple:true}:{};
      if(!stripe?.enabled)return {enabled:false,price:null,prices:{...PLUS_PRICES},managed:false,...mine};
      const desistir=await withdrawal(player,row);if(desistir)mine.desistir=desistir;
      if(!selling)return {enabled:false,price:null,prices:{...PLUS_PRICES},managed:!!row?.customer,...mine};
      const all=await prices();
      return {enabled:true,price:all.month||null,prices:all,managed:!!row?.customer,vende:seller(),...mine};
    },
    // Cancela en Stripe antes de borrar la cuenta. Sin Stripe configurado pero con cliente, falla: mejor no borrar que seguir cobrando.
    async cancel(row){
      if(!row?.customer)return 0;
      if(!stripe?.enabled)throw Error('Stripe no está configurado y el jugador tiene un cliente');
      return await stripe.cancelAll(row.customer);
    },
    async closeCheckouts(who){return stripe?.enabled?await stripe.closeCheckouts(who):0},
    // «suscribirse» devuelve la dirección de la página de pago; «gestionar-suscripcion», la del portal de Stripe.
    async action(data,{player,account,origin}){
      if(!stripe?.enabled)return off;
      try{
        const row=await community.subscriptionOf(player);
        if(data.action==='gestionar-suscripcion'){
          if(!row?.customer)return {status:409,body:{error:'No tienes una suscripción que gestionar.',code:'sin-suscripcion'}};
          return {status:200,body:{url:await stripe.portal({customer:row.customer,origin})}};
        }
        if(!selling)return off;
        if(!account?.email)return {status:403,body:{error:'Para suscribirte hace falta una cuenta con el correo comprobado.',code:'cuenta'}};
        if(row&&row.source==='stripe'&&row.until>now())return {status:409,body:{error:'Ya tienes la suscripción activa.',code:'activa'}};
        if(row&&row.source==='apple'&&row.until>now())return {status:409,body:{error:'Ya tienes Plus con la compra hecha en la app de iPhone. Se gestiona en los ajustes del iPhone.',code:'activa'}};
        // La casilla de antes de pagar: empezar hoy, mayor de edad o con permiso, y los términos.
        if(data.acepto!==true)return {status:400,body:{error:'Marca la casilla para continuar.',code:'casilla'}};
        const plan=data.plan==='year'&&stripe.plans?.().includes('year')?'year':'month';
        return {status:200,body:{url:await stripe.checkout({player,email:account.email,customer:row?.customer||null,origin,plan})}};
      }catch(error){log('Suscripción (Stripe):',error?.message||error);return off}
    },
    // «desistir-ver» dice qué compra es y si está a tiempo; «desistir» lo confirma. player = el de la cuenta, o null; data.enlace = el
    // enlace firmado del correo, que sirve sin cuenta. El plazo sale de la fecha de alta que dice Stripe. Con las altas cerradas
    // sigue funcionando.
    async withdraw(data,{player}){
      const no=(status,code,error)=>({status,body:{error,code}});
      if(!stripe?.enabled)return no(503,'cobro','Ahora mismo no podemos atenderlo aquí. Escríbenos y lo hacemos nosotros.');
      try{
        let id=null;
        if(data.enlace!=null){id=stripe.openLink(data.enlace);if(!id)return no(404,'enlace','Este enlace no vale. Ábrelo otra vez desde el correo, entero.')}
        else{
          if(!player)return no(401,'cuenta','Entra en tu cuenta o abre el enlace del correo de confirmación.');
          const row=await community.subscriptionOf(player);
          if(row?.source==='apple'&&row.until>now())return no(409,'apple','Tu Plus es una compra de la app de iPhone. La devolución se pide a Apple.');
          if(row?.source==='stripe')id=await community.subscriptionRef(player);
          if(!id)return no(404,'nada','En esta cuenta no hay ninguna compra de Plus.');
        }
        let sub=await stripe.subscription(id);
        if(data.enlace==null&&sub.player!==player)return no(404,'nada','En esta cuenta no hay ninguna compra de Plus.');
        const buy={plan:sub.plan,importe:sub.amount,moneda:sub.currency,comprado:sub.start,hasta:últimoDía(sub.start)};
        if(!sub.withdrawn){
          const paid=ENDED.includes(sub.status)?await stripe.payments(id):[];
          if(paid.length&&paid.every(one=>one.refunded))return {status:200,body:{estado:'devuelta',...buy}};
          if(!enPlazo(sub.start,now()))return {status:200,body:{estado:'fuera',...buy}};
          if(data.action!=='desistir')return {status:200,body:{estado:'abierto',...buy,...await stripe.customer(sub.customer).then(({name,email})=>({nombre:name,correo:email}))}};
          // Sin direcciones de páginas: el nombre va en un correo.
          const name=String(data.nombre||'').replace(/[\p{C}<>]|\w+:\/\//gu,' ').replace(/\s+/g,' ').trim().slice(0,100),email=String(data.correo||'').trim();
          if(!name)return no(400,'nombre','Escribe tu nombre.');
          if(email.length>200||!CORREO_VALIDO.test(email))return no(400,'correo','Revisa el correo.');
          const at=Math.floor(now()/1000)*1000;await stripe.markWithdrawn(id,{at,name,email});sub.withdrawn={at,name,email};
        }
        // Desde aquí está pedido. Si algo falla, los avisos de Stripe lo terminan (webhook), y repetir la petición también.
        let amount=sub.amount,done=false,mailed=!!sub.sent.desistimiento;
        try{({sub,amount}=await settle(sub));done=true}catch(error){log(`Suscripción ${id} (desistimiento sin terminar):`,error?.message||error)}
        if(done)try{mailed=await receipt(sub,amount)}catch(error){log(`Suscripción ${id} (acuse):`,error?.message||error)}
        return {status:200,body:{estado:'hecho',...buy,importe:amount,recibido:sub.withdrawn.at,nombre:sub.withdrawn.name,correo:sub.withdrawn.email,terminado:done,enviado:mailed}};
      }catch(error){log('Desistir (Stripe):',error?.message||error);return no(503,'cobro','No hemos podido confirmarlo ahora mismo. Inténtalo de nuevo, que no se hace dos veces, o escríbenos.')}
    },
    // El aviso de pago de Stripe (POST /api/stripe). raw = el cuerpo tal cual llegó; signature = la cabecera
    // Stripe-Signature. Sea cual sea el aviso, se lee la suscripción en Stripe y se apunta hasta cuándo vale: así da
    // igual el orden en que lleguen los avisos y que alguno se repita. web = la dirección a la que llegó, para los enlaces del correo.
    async webhook(raw,signature,web=''){
      if(!stripe?.enabled)return off;
      const event=stripe.verify(raw,signature);
      if(!event)return {status:400,body:{error:'Firma no válida'}};
      const ignored={status:200,body:{received:true,ignored:true}},object=event.data?.object;
      // Una devolución entera o el dinero que se lleva una disputa. Una devolución parcial no cambia nada.
      const returned=event.type==='charge.dispute.funds_withdrawn'||event.type==='charge.refunded'&&object?.refunded;
      let id=subscriptionId(event),sub,amount;
      if(!id&&!(returned&&object?.payment_intent))return ignored;
      try{
        const invoice=id?null:await stripe.invoiceOf(object.payment_intent);id??=invoice?.subscription;if(!id)return ignored;
        sub=await stripe.subscription(id);
        // Un desistimiento a medias se termina aquí, también el de quien ya ha borrado su cuenta.
        if(sub.withdrawn&&!(sub.sent.desistimiento&&ENDED.includes(sub.status)))({sub,amount}=await settle(sub));
        else if(!HASH.test(sub.player||''))return ignored;
        else{
          // Devuelto el periodo en curso, no se debe Plus ni hay que volver a cobrar: se cancela. Un cobro anterior no lo toca.
          if(invoice&&!ENDED.includes(sub.status)){
            if(invoice.id!==sub.invoice){log(`Suscripción ${id}: devolución o disputa de un cobro anterior. Sigue en marcha: decide si la cancelas en Stripe.`);return ignored}
            await stripe.cancelNow(id);sub={...sub,status:'canceled'};
          }
          await record(sub);
        }
      }catch(error){
        // Con un 500, Stripe lo vuelve a intentar más tarde.
        log('Suscripción (aviso de Stripe):',error?.message||error);return {status:500,body:{error:'No se pudo apuntar la suscripción'}};
      }
      // Plus ya está apuntado. Si el correo falla, también se responde 500: Stripe repite el aviso durante unos tres días.
      try{if(sub.withdrawn){if(amount!==undefined)await receipt(sub,amount)}else await mail(event,sub,web)}
      catch(error){log(`Suscripción ${sub.id} (correo):`,error?.message||error);return {status:500,body:{error:'No se pudo mandar el correo'}}}
      return {status:200,body:{received:true}};
    }
  };
}
