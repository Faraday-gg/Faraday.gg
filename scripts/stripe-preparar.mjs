// Deja la cuenta de Stripe lista para cobrar Faraday Plus (decisiones 0077 y 0139): el producto, los dos precios, el portal
// del cliente y el destino de los avisos. Se puede repetir: lo que ya está bien no se toca ni se duplica.
//   node scripts/stripe-preparar.mjs --web https://…                    lo prepara (o cambia de dominio)
//   node scripts/stripe-preparar.mjs --web https://… --comprobar        solo mira; sale con código 1 si algo impide cobrar
//   node scripts/stripe-preparar.mjs --web https://… --rehacer-avisos   destino nuevo, si se perdió su secreto
//   Con --destino-nuevo crea el destino aunque haya otro parecido de otro proyecto, que no se toca.
// La clave se escribe cuando la pide, oculta, o se pone en STRIPE_SECRET_KEY. Ni se guarda ni se enseña.
import {randomUUID} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import {pathToFileURL} from 'node:url';
import {PLUS_PRICES,STRIPE_EVENTS,STRIPE_MARK,STRIPE_VERSION} from '../lib/stripe.mjs';

const API='https://api.stripe.com/v1',PRODUCT='Faraday Plus',PLANS={month:'Mensual',year:'Anual'},MARK={[STRIPE_MARK.key]:STRIPE_MARK.value};
export const LOOKUP=Object.freeze({month:'faraday_plus_month',year:'faraday_plus_year'}),PALABRA='COBRAR';
// Lo que puede hacer el cliente en el portal. Sin cambio de plan: para pasar de uno a otro, se da de baja y contrata el otro.
const PORTAL={customer_update:{enabled:false},invoice_history:{enabled:true},payment_method_update:{enabled:true},subscription_cancel:{enabled:true,mode:'at_period_end',proration_behavior:'none'},subscription_update:{enabled:false}};
export const PERMISOS=`Permisos mínimos de una clave restringida (rk_…):
  Para este guion:  Products, Prices, Customer portal y Webhook Endpoints, con escritura. Para --comprobar basta con lectura.
  Para el servidor: Checkout Sessions, Customer portal, Subscriptions y Refunds, con escritura; Prices, Customers, Invoices, PaymentIntents y Charges, con lectura.`;

export class Aviso extends Error{}
const mine=item=>item.metadata?.[STRIPE_MARK.key]===STRIPE_MARK.value;
const money=({amount,currency,interval})=>`${(amount/100).toFixed(2).replace('.',',')} ${currency==='eur'?'€':currency.toUpperCase()} al ${interval==='year'?'año':'mes'}`;
const isLocal=host=>/^(localhost|127\.|0\.0\.0\.0$|\[|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)||/\.(localhost|local)$/.test(host);

// 'pruebas' o 'real', según la clave.
export function modeOf(key){
  const mode=/^(?:sk|rk)_(test|live)_[A-Za-z0-9_]+$/.exec(key||'')?.[1];
  if(!mode)throw new Aviso('Eso no es una clave secreta de Stripe. Empieza por sk_test_, sk_live_, rk_test_ o rk_live_.');
  return mode==='live'?'real':'pruebas';
}
export function webOf(value,mode){
  let url;try{url=new URL(value)}catch{throw new Aviso('Falta la dirección de la web, por ejemplo: --web https://midominio.com')}
  if(!/^https?:$/.test(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Aviso('La dirección de la web va sin nada detrás, por ejemplo: --web https://midominio.com');
  const local=isLocal(url.hostname);
  if(mode==='real'&&(url.protocol!=='https:'||local))throw new Aviso('Con una clave REAL, la dirección tiene que empezar por https:// y ser la de la web publicada.');
  return {origin:url.origin,local,hook:url.origin+'/api/stripe'};
}

// Las llamadas a Stripe. Ningún error lleva la clave: se borra de todo lo que diga Stripe o la red.
export function cliente(key,request=globalThis.fetch){
  const clean=value=>String(value||'').replaceAll(key,'[clave]').replace(/\b(sk|rk|pk|whsec)_[\w*]+/g,'[clave]').slice(0,300);
  const flat=(value,name,out)=>{if(value&&typeof value==='object')for(const [part,entry] of Object.entries(value))flat(entry,name?`${name}[${part}]`:part,out);else if(value!==undefined)out.append(name,String(value));return out};
  async function call(method,path,params={}){
    const body=flat(params,'',new URLSearchParams()).toString(),headers={Authorization:'Bearer '+key,'Stripe-Version':STRIPE_VERSION};
    // Con la misma Idempotency-Key se puede repetir un alta que se cortó sin crear dos.
    if(method==='POST')Object.assign(headers,{'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':randomUUID()});
    let response,failure;
    for(let attempt=0;attempt<2&&!response;attempt++){try{response=await request(API+path+(method!=='POST'&&body?'?'+body:''),{method,headers,body:method==='POST'?body:undefined,signal:AbortSignal.timeout(20000)})}catch(error){failure=error}}
    if(!response)throw new Aviso(`No se ha podido hablar con Stripe (${clean(failure?.message)}). Comprueba la conexión y repite.`);
    const data=await response.json().catch(()=>null);if(response.ok&&data)return data;
    const error=new Aviso(response.status===401?'Stripe no acepta esa clave. Cópiala otra vez entera.':response.status===403?`A la clave le falta permiso para «${path.split('/')[1]}».\n${PERMISOS}`:`Stripe respondió ${response.status} en ${method} ${path}: ${clean(data?.error?.message)}`);
    error.status=response.status;throw error;
  }
  // Todas las páginas de una lista.
  async function all(path,params={}){
    const out=[];let page;
    do{page=await call('GET',path,{...params,limit:100,starting_after:out.at(-1)?.id});out.push(...page.data)}while(page.has_more&&page.data.length);
    return out;
  }
  return {call,all,clean};
}

// Lo que hay hoy en Stripe de lo nuestro.
async function findProduct({all}){
  const products=await all('/products'),named=products.filter(item=>item.name===PRODUCT);
  return {product:products.find(mine)||named.find(item=>item.active)||named[0]||null,others:named.length-1};
}
const findPrices=async ({all},product)=>{
  const keyed=await all('/prices',{lookup_keys:Object.values(LOOKUP)}),loose=product?await all('/prices',{product:product.id,active:true}):[];
  return Object.fromEntries(Object.keys(PLANS).map(plan=>[plan,keyed.find(item=>item.lookup_key===LOOKUP[plan])||loose.find(item=>!item.lookup_key&&priceFaults(item,plan,product).length===0)||null]));
};
// En qué se diferencia un precio del que debe ser. fixable = se puede cambiar sin hacer otro.
function priceFaults(price,plan,product){
  const want=PLUS_PRICES[plan],out=[],add=(text,fixable=false)=>out.push({text,fixable});
  if(price.unit_amount!==want.amount||price.currency!==want.currency)add(`cuesta ${price.unit_amount==null?'un importe variable':(price.unit_amount/100).toFixed(2).replace('.',',')+' '+price.currency.toUpperCase()} y debe costar ${money(want)}`);
  if(price.recurring?.interval!==want.interval||price.recurring?.interval_count!==1||price.recurring?.usage_type==='metered')add(`no se cobra una vez al ${want.interval==='year'?'año':'mes'}`);
  if(product&&(price.product?.id??price.product)!==product.id)add('es de otro producto');
  if(price.tax_behavior!=='inclusive')add('no dice que los impuestos van incluidos',price.tax_behavior!=='exclusive');
  if(!price.active)add('está archivado',true);
  return out;
}
const portalOf=async({all})=>(await all('/billing_portal/configurations',{active:true})).find(mine)||null;
const portalFaults=config=>Object.entries(PORTAL).filter(([name,want])=>Object.entries(want).some(([key,value])=>config.features?.[name]?.[key]!==value)).map(([name])=>({customer_update:'cambiar sus datos',invoice_history:'ver los recibos',payment_method_update:'cambiar la tarjeta',subscription_cancel:'darse de baja al final del periodo',subscription_update:'cambiar de plan'})[name]);
async function findHooks({all},url){
  const hooks=await all('/webhook_endpoints'),path=hook=>{try{return new URL(hook.url).pathname.replace(/\/$/,'')}catch{return ''}};
  // Stripe los da del más nuevo al más viejo. alike = parecidos que no creó este guion y apuntan a otra dirección.
  const own=hooks.filter(mine),exact=hooks.filter(hook=>!mine(hook)&&hook.url===url);
  return {ours:[...own,...exact],alike:hooks.filter(hook=>!mine(hook)&&hook.url!==url&&path(hook)==='/api/stripe')};
}
const eventFaults=hook=>({missing:STRIPE_EVENTS.filter(type=>!hook.enabled_events.includes(type)&&!hook.enabled_events.includes('*')),extra:hook.enabled_events.filter(type=>!STRIPE_EVENTS.includes(type))});

// Cómo responde la web en la dirección de los avisos. El servidor contesta 405 a quien solo la visita.
async function probe(url,request){
  try{
    const response=await request(url,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(15000)}),status=response.status;
    if(status>=300&&status<400){let to='';try{to=new URL(response.headers.get('location'),url).origin}catch{}return {kind:'redirige',text:`${url} redirige${to?' a '+to:''}, y Stripe da por fallido un aviso redirigido. Usa la dirección final en --web.`}}
    return status===405?{kind:'bien',text:`${url} responde sin redirigir`}:{kind:status>=500?'duda':'mal',text:`${url} responde ${status} y debía responder 405${status===401||status===403?': está protegida con contraseña':': ahí no está la web publicada'}`};
  }catch{return {kind:'duda',text:`No se ha podido abrir ${url}`}}
}

const banner=mode=>mode==='real'?'\n################################\n#   REAL: DINERO DE VERDAD     #\n################################\n':'\n================================\n=   PRUEBAS: dinero de mentira =\n================================\n';

// Prepara Stripe. confirmar() devuelve si se sigue adelante (solo se pregunta en real y si hay algo que cambiar).
// Devuelve {hecho, cambios, creados, precios:{month,year}, secreto}; secreto es null si el destino ya existía o la web es local.
export async function preparar({clave,web,rehacer=false,nuevo=false,fetch:request,fetchWeb=globalThis.fetch,confirmar=async()=>false,decir=console.log}){
  const mode=modeOf(clave),site=webOf(web,mode),api=cliente(clave,request),steps=[],notes=[];
  const step=(text,run,creates=false)=>steps.push({text,run,creates}),mark=item=>mine(item)?{}:{metadata:MARK};
  decir(banner(mode));
  if(rehacer&&site.local)throw new Aviso('Con una dirección de este ordenador no hay destino de avisos que rehacer.');
  if(!site.local){
    const seen=await probe(site.hook,fetchWeb);
    if(seen.kind==='redirige')throw new Aviso(seen.text+' No se ha cambiado nada.');
    if(seen.kind!=='bien')notes.push(seen.text+'. Los avisos fallarán hasta que lo haga.');
  }

  // Primero se mira todo y se apunta qué falta; no se escribe nada hasta el final.
  let {product,others}=await findProduct(api);if(others>0)notes.push(`Hay ${others+1} productos llamados «${PRODUCT}». Se usa ${product.id}; los demás no se tocan.`);
  if(!product)step(`Crear el producto «${PRODUCT}»`,async()=>{product=await api.call('POST','/products',{name:PRODUCT,metadata:MARK})},true);
  else if(!product.active||!mine(product))step(`${product.active?'Marcar':'Reactivar'} el producto «${PRODUCT}» que ya existe`,()=>api.call('POST','/products/'+product.id,{active:true,...mark(product)}));

  const prices=await findPrices(api,product),precios={};
  for(const plan of Object.keys(PLANS)){
    const old=prices[plan],want=PLUS_PRICES[plan],name=`precio ${PLANS[plan].toLowerCase()} de ${money(want)}`,faults=old?priceFaults(old,plan,product):[];
    if(old&&faults.every(fault=>fault.fixable)){
      precios[plan]=old.id;const change={...(old.active?{}:{active:true}),...(old.tax_behavior==='inclusive'?{}:{tax_behavior:'inclusive'}),...(old.lookup_key===LOOKUP[plan]?{}:{lookup_key:LOOKUP[plan]})};
      if(Object.keys(change).length)step(`Arreglar el ${name} (${faults.map(fault=>fault.text).join('; ')||'ponerle su nombre fijo'})`,()=>api.call('POST','/prices/'+old.id,change));
      continue;
    }
    if(old)notes.push(`El precio ${PLANS[plan].toLowerCase()} que hay (${old.id}) ${faults.map(fault=>fault.text).join('; ')}. Stripe no deja cambiarlo, así que se crea otro. El viejo sigue activo: quien ya paga, sigue igual, y la web lo cobra hasta que cambies el valor en Vercel y vuelvas a desplegar.`);
    step(`Crear el ${name}, impuestos incluidos`,async()=>{precios[plan]=(await api.call('POST','/prices',{product:product.id,currency:want.currency,unit_amount:want.amount,recurring:{interval:want.interval},tax_behavior:'inclusive',nickname:PLANS[plan],lookup_key:LOOKUP[plan],...(old?{transfer_lookup_key:true}:{}),metadata:MARK})).id},true);
  }

  const portal=await portalOf(api),pages=site.local?{}:{default_return_url:site.origin+'/',business_profile:{privacy_policy_url:site.origin+'/legal/privacidad.html',terms_of_service_url:site.origin+'/legal/terminos.html'}};
  if(!portal)step('Crear el portal del cliente: baja al final del periodo, cambiar la tarjeta y ver recibos',()=>api.call('POST','/billing_portal/configurations',{name:PRODUCT,features:PORTAL,...pages,metadata:MARK}),true);
  else{
    const wrong=portalFaults(portal),moved=!site.local&&(portal.default_return_url!==pages.default_return_url||Object.entries(pages.business_profile).some(([key,value])=>portal.business_profile?.[key]!==value));
    if(wrong.length||moved)step(`Arreglar el portal del cliente (${[...wrong,...(moved?['dirección de la web']:[])].join(', ')})`,()=>api.call('POST','/billing_portal/configurations/'+portal.id,{features:PORTAL,...pages}));
  }

  let secreto=null,kept=false;
  if(site.local)notes.push('Los avisos de Stripe no llegan a este ordenador: no se crea su destino.');
  else{
    const {ours,alike}=await findHooks(api,site.hook),[hook,...extra]=ours;
    const create=async()=>{secreto=(await api.call('POST','/webhook_endpoints',{url:site.hook,enabled_events:STRIPE_EVENTS,api_version:STRIPE_VERSION,description:PRODUCT,metadata:MARK})).secret};
    if(!hook&&alike.length&&!nuevo)throw new Aviso(`Ya hay un destino de avisos que no creó este guion: ${alike.map(item=>item.url).join(', ')}. Si es el de Faraday, cámbiale la dirección en Stripe a ${site.hook} y repite: así conserva su secreto. Si es de otro proyecto, repite con --destino-nuevo y no se tocará. No se ha cambiado nada.`);
    if(!hook)step(`Crear el destino de avisos ${site.hook}`,create,true);
    else if(rehacer){
      step(`Crear otro destino de avisos ${site.hook}`,create,true);
      // El viejo se borra después: si algo falla en medio, el secreto nuevo se enseña igual y la siguiente vez se termina.
      for(const item of ours)step(`Borrar el destino viejo (${item.url})`,async()=>{try{await api.call('DELETE','/webhook_endpoints/'+item.id)}catch(error){notes.push(`No se ha podido borrar el destino viejo ${item.id}: ${error.message} Bórralo en Stripe.`)}});
    }else{
      kept=true;const {missing,extra:more}=eventFaults(hook),change={...(hook.url===site.hook?{}:{url:site.hook}),...(missing.length||more.length?{enabled_events:STRIPE_EVENTS}:{}),...(hook.status==='enabled'?{}:{disabled:false}),...mark(hook)};
      const why=[change.url&&`pasa de ${hook.url} a ${site.hook}, con el mismo secreto`,missing.length&&'faltaban avisos: '+missing.join(', '),more.length&&'sobraban avisos: '+more.join(', '),'disabled' in change&&'estaba apagado',change.metadata&&'marcarlo como nuestro'].filter(Boolean);
      if(why.length)step(`Arreglar el destino de avisos (${why.join('; ')})`,()=>api.call('POST','/webhook_endpoints/'+hook.id,change));
      if(extra.length)notes.push(`Hay ${extra.length} destino${extra.length>1?'s':''} de avisos de más (${extra.map(item=>item.id).join(', ')}). El servidor solo admite un secreto: comprueba en Stripe cuál es el bueno y borra el resto.`);
      if(hook.api_version!==STRIPE_VERSION)notes.push(`El destino de avisos usa la versión ${hook.api_version||'de la cuenta'} de Stripe y el servidor, la ${STRIPE_VERSION}. Funciona, pero solo se puede igualar con --rehacer-avisos.`);
    }
  }

  const result=hecho=>({hecho,cambios:hecho?steps.length:0,creados:hecho?steps.filter(item=>item.creates).length:0,precios,secreto});
  decir(steps.length?'Qué se va a hacer:\n'+steps.map(item=>'  - '+item.text).join('\n'):'Todo estaba ya preparado: no hay nada que cambiar.');
  for(const note of notes.splice(0))decir('OJO: '+note);
  if(steps.length&&mode==='real'&&!await confirmar(`\nEsto cambia tu cuenta REAL. Para seguir, escribe ${PALABRA} y pulsa Intro: `)){decir('No se ha cambiado nada.');return result(false)}
  let failed=null;
  for(const item of steps){try{await item.run();decir('Hecho: '+item.text)}catch(error){failed=error;break}}
  for(const note of notes)decir('OJO: '+note);
  // Aunque algo falle, el secreto recién creado se enseña: Stripe no lo repite.
  if(failed&&!secreto)throw failed;
  decir(mode==='real'?'\nPara Vercel (Settings > Environment Variables), solo en Production. Después, vuelve a desplegar:\n':'\nValores de PRUEBAS. No los pongas en Vercel: la base de datos es la de verdad y un pago de mentira daría Plus.\n');
  decir('STRIPE_SECRET_KEY = la clave para el servidor (no se enseña aquí)');
  if(precios.month)decir('STRIPE_PRICE_ID = '+precios.month);if(precios.year)decir('STRIPE_PRICE_ID_YEAR = '+precios.year);
  if(secreto)decir(`STRIPE_WEBHOOK_SECRET = ${secreto}\n\nCopia ahora STRIPE_WEBHOOK_SECRET: Stripe no lo vuelve a enseñar por aquí.`+(rehacer?'\nHasta que lo cambies en Vercel y vuelvas a desplegar, los avisos fallan. Stripe los reintenta durante tres días.\nMira también en Stripe los avisos fallidos del destino viejo de los últimos tres días: esos ya no se reintentan.':''));
  else if(kept)decir('STRIPE_WEBHOOK_SECRET = el que ya tienes (Stripe solo lo da al crear el destino). Si se perdió, repite con --rehacer-avisos.');
  if(failed)throw failed;
  return result(true);
}

// Solo lee. Devuelve [{estado:'bien'|'mal'|'no se sabe', texto, impide}]; impide = no se puede cobrar así.
export async function comprobar({clave,web,fetch:request,fetchWeb=globalThis.fetch,decir=console.log}){
  const mode=modeOf(clave),site=web?webOf(web,mode):null,api=cliente(clave,request),out=[];
  const say=(estado,texto,impide=estado==='mal')=>out.push({estado,texto,impide}),check=(ok,good,wrong,impide=true)=>ok?say('bien',good):say('mal',wrong,impide);
  // Sin permiso para mirar algo, se dice; cualquier otro fallo corta.
  const section=async(name,run)=>{try{await run()}catch(error){if(error.status!==403)throw error;say('no se sabe',`${name}: la clave no tiene permiso para mirarlo`)}};
  decir(banner(mode));
  await section('Cuenta',async()=>{
    const account=await api.call('GET','/account');
    if(mode==='pruebas')return say('no se sabe','Cuenta activada y cobros permitidos: solo se ve con la clave real. En pruebas se puede pagar sin activarla');
    check(account.details_submitted,'Datos de la cuenta enviados','Faltan datos por enviar para activar la cuenta');
    check(account.charges_enabled,'Cobros permitidos','Stripe no deja cobrar todavía a esta cuenta');
    check(account.payouts_enabled,'Ingresos en tu banco permitidos','Stripe todavía no ingresa el dinero en tu banco (se puede cobrar, pero no sale de Stripe)',false);
    const due=[...(account.requirements?.past_due||[]),...(account.requirements?.currently_due||[])].length;if(due)say('mal','Stripe pide más datos: míralo en el panel',false);
  });
  await section('Producto y precios',async()=>{
    const {product,others}=await findProduct(api);if(!product)return say('mal',`No existe el producto «${PRODUCT}»`);
    check(product.active,`Producto «${PRODUCT}»`,`El producto «${PRODUCT}» está archivado`);if(others>0)say('mal',`Hay ${others+1} productos llamados «${PRODUCT}»`,false);
    const prices=await findPrices(api,product);
    for(const plan of Object.keys(PLANS)){
      const price=prices[plan],name=`Precio ${PLANS[plan].toLowerCase()}`;if(!price){say('mal',`${name}: no existe`);continue}
      const faults=priceFaults(price,plan,product);if(faults.length)say('mal',`${name} (${price.id}): ${faults.map(fault=>fault.text).join('; ')}`);else say('bien',`${name}: ${money(PLUS_PRICES[plan])}, en euros e impuestos incluidos (${price.id})`);
    }
  });
  await section('Portal del cliente',async()=>{
    const portal=await portalOf(api);if(!portal)return say('mal','No existe el portal del cliente de Faraday');
    const wrong=portalFaults(portal);check(!wrong.length,'Portal: baja al final del periodo, tarjeta y recibos; sin cambio de plan','Portal mal puesto: '+wrong.join(', '));
  });
  await section('Destino de avisos',async()=>{
    const {ours:[hook,...extra],alike}=await findHooks(api,site?.hook);
    if(site?.local)return say('no se sabe','Destino de avisos: Stripe no llega a este ordenador');
    if(!hook)return say('mal','No existe el destino de avisos'+(alike.length?`, pero hay uno parecido: ${alike.map(item=>item.url).join(', ')}`:''));
    check(!site||hook.url===site.hook,`Destino de avisos: ${hook.url}`,`El destino de avisos apunta a ${hook.url} y debe ser ${site?.hook}`);
    check(hook.status==='enabled','Destino encendido','El destino de avisos está apagado');
    const {missing,extra:more}=eventFaults(hook);check(!missing.length,'Recibe todos los avisos que hacen falta','Al destino le faltan avisos: '+missing.join(', '));if(more.length)say('mal','Al destino le sobran avisos: '+more.join(', '),false);
    if(hook.api_version!==STRIPE_VERSION)say('mal',`El destino usa la versión ${hook.api_version||'de la cuenta'} de Stripe y el servidor, la ${STRIPE_VERSION}`,false);
    if(extra.length)say('mal',`Hay ${extra.length} destinos de avisos de más`,false);
    const seen=await probe(site?.hook||hook.url,fetchWeb);say(seen.kind==='bien'?'bien':seen.kind==='duda'?'no se sabe':'mal',seen.text);
  });
  for(const text of ['Que los cuatro valores de Vercel (Production) sean los de esta cuenta, que estén también los del titular (LEGAL_…) y los del correo (BREVO_API_KEY y CORREO_REMITENTE) y, para abrir la venta, PLUS_VENTA=abierta, y que se haya vuelto a desplegar',
    'Aviso de renovación del plan anual: «Upcoming renewal events» en 30 días (nunca menos de 15) y «Send emails about upcoming renewals» apagado, porque el correo lo manda la web, en https://dashboard.stripe.com/settings/billing/automatic',
    'Recibos: correos al cliente por pagos y devoluciones, en https://dashboard.stripe.com/settings/emails','Datos públicos del negocio y texto que sale en el extracto del banco'])say('no se sabe',text+' (se mira a mano)');
  const icon={bien:'BIEN       ',mal:'MAL        ','no se sabe':'NO SE SABE '};for(const item of out)decir(icon[item.estado]+item.texto);
  decir(out.some(item=>item.impide)?'\nAsí no se puede cobrar. Repite sin --comprobar para arreglar lo que se pueda.':'\nNada de lo que se ha podido mirar impide cobrar. Revisa a mano lo que pone NO SE SABE.');
  return out;
}

// Lee la clave sin enseñarla.
export function askHidden(question){
  const {stdin,stdout}=process;if(!stdin.isTTY)throw new Aviso('Falta la clave. Ejecuta esto en una ventana de terminal o pon la clave en STRIPE_SECRET_KEY.');
  return new Promise((done,fail)=>{
    let value='';stdout.write(question);stdin.setRawMode(true);stdin.setEncoding('utf8');stdin.resume();
    const end=()=>{stdin.setRawMode(false);stdin.pause();stdin.off('data',read);stdout.write('\n')};
    const read=chunk=>{
      // Fuera los códigos que añaden algunas terminales al pegar.
      for(const char of chunk.replace(/\x1b\[[\d;]*[~A-Za-z]/g,'')){
        if(char==='\r'||char==='\n'){end();return done(value.trim())}
        if(char==='\x03'){end();return fail(new Aviso('Cancelado. No se ha cambiado nada.'))}
        if(char==='\b'||char==='\x7f')value=value.slice(0,-1);else if(char>' ')value+=char;
      }
    };
    stdin.on('data',read);
  });
}
async function askWord(question){
  if(!process.stdin.isTTY)return false;
  const line=createInterface({input:process.stdin,output:process.stdout});try{return (await line.question(question)).trim()===PALABRA}finally{line.close()}
}

// Las opciones de la línea de órdenes. Una clave escrita ahí quedaría en el historial: se rechaza sin repetirla.
export function opciones(args){
  const out={web:'',comprobar:false,rehacer:false,nuevo:false,ayuda:false};
  if(args.some(arg=>/(sk|rk|pk|whsec)_/.test(arg)))throw new Aviso('No escribas la clave en la orden: queda guardada en el historial. Bórrala en Stripe, crea otra y escríbela cuando la pida.');
  for(let index=0;index<args.length;index++){
    const arg=args[index];
    if(arg==='--web')out.web=args[++index]||'';else if(arg.startsWith('--web='))out.web=arg.slice(6);
    else if(arg==='--comprobar')out.comprobar=true;else if(arg==='--rehacer-avisos')out.rehacer=true;else if(arg==='--destino-nuevo')out.nuevo=true;else if(arg==='--ayuda'||arg==='--help')out.ayuda=true;
    else throw new Aviso('No entiendo una de las opciones. Mira --ayuda.');
  }
  if(out.comprobar&&out.rehacer)throw new Aviso('--comprobar solo mira: no se puede usar con --rehacer-avisos.');
  return out;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const options=opciones(process.argv.slice(2));
    if(options.ayuda)console.log(`node scripts/stripe-preparar.mjs --web https://midominio.com [--comprobar | --rehacer-avisos | --destino-nuevo]\n\n${PERMISOS}`);
    else{
      if(!options.comprobar||options.web)webOf(options.web,'pruebas');
      const clave=(process.env.STRIPE_SECRET_KEY||'').trim()||await askHidden('Pega la clave secreta de Stripe (no se verá) y pulsa Intro: ');
      if(options.comprobar){if((await comprobar({clave,web:options.web})).some(item=>item.impide))process.exitCode=1}
      else if(!(await preparar({clave,web:options.web,rehacer:options.rehacer,nuevo:options.nuevo,confirmar:askWord})).hecho)process.exitCode=1;
    }
  }catch(error){
    // Un fallo inesperado podría llevar la clave dentro: solo se dice qué tipo de fallo es.
    console.error('\n'+(error instanceof Aviso?error.message:`Fallo inesperado (${error?.name||'Error'}). Repite; si sigue, avisa.`));process.exitCode=1;
  }
}
