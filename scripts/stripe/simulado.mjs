// Un Stripe de mentira, en memoria, con lo que usan el servidor (lib/stripe.mjs) y scripts/stripe-preparar.mjs. Imita la
// versión STRIPE_VERSION de la API y rechaza lo que Stripe rechazaría: parámetros que no existen, valores que no valen,
// identificadores de otro o cambios que no permite. No es Stripe: lo que no está aquí responde 404.
//   const falso=createSimulado({now});  createStripe({secret:falso.clave, fetch:falso.fetch, now:falso.ahora, …})
//   falso.pagar(sesion) · renovar(sub) · fallarCobro(sub) · cancelar(sub,{alFinal}) · devolver(factura) · disputar(factura)
//   falso.adelantar(ms): mueve el reloj y hace lo que tocara en ese tiempo (renovar, reintentar, dar de baja, caducar).
//   falso.entregar(enviar): entrega los avisos pendientes, firmados, a cada destino. falso.firmar(aviso, secreto): uno suelto.
//   falso.devoluciones='pending'|'failed': cómo acaban las devoluciones (al momento, si no se dice nada). falso.fallarDevolucion(id): una pendiente falla.
//   falso.servidor(puerto): lo mismo por HTTP.
// invoice.upcoming sale 30 días antes de renovar, si caben en el periodo, y no si está de baja: lo segundo es una suposición.
// Como en Stripe, la suscripción nace «incomplete» y pasa a activa al pagarse, la página abierta no dice el correo en customer_details y
// la búsqueda tarda un minuto en ver los cambios. Que un fallo deje el cobro como no devuelto es una suposición.
// Diferencias a propósito: la factura de una renovación se cobra al momento (Stripe espera cerca de una hora) y los
// reintentos de un cobro fallido son fijos, a los 3, 5 y 7 días; al último fallo, la suscripción se cancela.
import http from 'node:http';
import {createHmac,randomBytes} from 'node:crypto';
import {STRIPE_VERSION} from '../../lib/stripe.mjs';

const DAY=86400,RETRIES=[3*DAY,2*DAY,2*DAY];
const EVENTS=new Set(['*','charge.dispute.created','charge.dispute.funds_withdrawn','charge.refunded','charge.succeeded','checkout.session.completed','checkout.session.expired','customer.created','customer.deleted','customer.updated','customer.subscription.created','customer.subscription.deleted','customer.subscription.updated','invoice.created','invoice.finalized','invoice.paid','invoice.payment_action_required','invoice.payment_failed','invoice.payment_succeeded','invoice.upcoming','invoice.updated','invoice.voided','payment_intent.payment_failed','payment_intent.succeeded','price.created','price.updated','product.created','product.updated','refund.created','refund.failed','refund.updated']);

class Fallo extends Error{
  constructor(status,message,{code,param,type='invalid_request_error'}={}){super(message);this.status=status;this.body={error:{type,message,...(code?{code}:{}),...(param?{param}:{})}}}
}
const bad=(message,extra)=>{throw new Fallo(400,message,extra)};

// --- Parámetros: cada ruta dice cuáles admite; cualquier otro se rechaza ---
const text=(max=5000)=>(value,at)=>{if(typeof value!=='string')bad(`Invalid string: ${at}`,{param:at});if(!value)bad(`You passed an empty string for '${at}'. We assume empty values are an attempt to unset a parameter; however '${at}' cannot be unset.`,{code:'parameter_invalid_empty',param:at});if(value.length>max)bad(`Invalid string: ${at} must be at most ${max} characters`,{param:at});return value};
const clearable=(max=5000)=>(value,at)=>value===''?null:text(max)(value,at);
const S=text(),SC=clearable();
const B=(value,at)=>value==='true'||value==='false'?value==='true':bad(`Invalid boolean: ${value}`,{param:at});
const I=(value,at)=>/^-?\d+$/.test(value)?Number(value):bad(`Invalid integer: ${value}`,{code:'parameter_invalid_integer',param:at});
const ONE=(...options)=>(value,at)=>options.includes(value)?value:bad(`Invalid ${at}: must be one of ${options.join(', ')}`,{param:at});
const URL_=(value,at)=>{let url;try{url=new URL(value)}catch{}return url&&/^https?:$/.test(url.protocol)?value:bad('Not a valid URL',{code:'url_invalid',param:at})};
const LIST=item=>(value,at)=>{if(value===null||typeof value!=='object')bad('Invalid array',{param:at});return Object.keys(value).map(key=>item(value[key],`${at}[${key}]`))};
const META=(value,at)=>{
  if(value==='')return null;
  if(typeof value!=='object')bad('Invalid object',{param:at});
  for(const [key,entry] of Object.entries(value)){if(key.length>40||typeof entry!=='string'||entry.length>500)bad(`Metadata values can have up to 500 characters and keys up to 40: ${key}`,{param:`${at}[${key}]`})}
  return value;
};
const RANGE=(value,at)=>typeof value==='string'?{gte:I(value,at),lte:I(value,at)}:OBJ({gt:I,gte:I,lt:I,lte:I})(value,at);
// required: los nombres obligatorios.
const OBJ=(shape,required=[])=>(value,at='')=>{
  if(value===null||typeof value!=='object')bad('Invalid object',{param:at});
  const name=key=>at?`${at}[${key}]`:key,out={};
  for(const key of Object.keys(value)){if(!Object.hasOwn(shape,key))bad(`Received unknown parameter: ${name(key)}`,{code:'parameter_unknown',param:name(key)});out[key]=shape[key](value[key],name(key))}
  for(const key of required)if(out[key]===undefined)bad(`Missing required param: ${name(key)}.`,{code:'parameter_missing',param:name(key)});
  return out;
};
const E=LIST(S),PAGE={limit:I,starting_after:S,ending_before:S,expand:E},LISTED={...PAGE,created:RANGE};
const TEXT=OBJ({message:text(1200)},['message']),FEATURE=OBJ({enabled:B},['enabled']);
const FEATURES={customer_update:OBJ({enabled:B,allowed_updates:LIST(ONE('address','email','name','phone','shipping','tax_id'))}),invoice_history:FEATURE,payment_method_update:FEATURE,
  subscription_cancel:OBJ({enabled:B,mode:ONE('at_period_end','immediately'),proration_behavior:ONE('always_invoice','create_prorations','none')}),
  subscription_update:OBJ({enabled:B,default_allowed_updates:LIST(ONE('price','promotion_code','quantity')),products:LIST(OBJ({product:S,prices:LIST(S)},['product','prices'])),proration_behavior:ONE('always_invoice','create_prorations','none')})};
const BUSINESS=OBJ({headline:clearable(60),privacy_policy_url:URL_,terms_of_service_url:URL_});
const PORTAL={name:SC,active:B,business_profile:BUSINESS,default_return_url:URL_,features:OBJ(FEATURES),login_page:FEATURE,metadata:META,expand:E};
const PRODUCT={name:S,active:B,description:SC,metadata:META,tax_code:SC,statement_descriptor:text(22),unit_label:SC,url:URL_,expand:E};
const TAX=ONE('exclusive','inclusive','unspecified'),PRICE={active:B,nickname:SC,metadata:META,lookup_key:clearable(200),transfer_lookup_key:B,tax_behavior:TAX,expand:E};
const EVENT=(value,at)=>EVENTS.has(value)?value:bad(`Invalid enabled_events: ${value}`,{param:at});
const HOOK={url:URL_,enabled_events:LIST(EVENT),description:SC,metadata:META,expand:E};
const CUSTOMER={email:clearable(512),name:clearable(256),description:SC,phone:SC,metadata:META,preferred_locales:LIST(S),expand:E};
const CHECKOUT={mode:ONE('payment','setup','subscription'),line_items:LIST(OBJ({price:S,quantity:I},['price'])),success_url:URL_,cancel_url:URL_,client_reference_id:text(200),customer:S,customer_email:S,
  custom_text:OBJ({submit:TEXT,after_submit:TEXT,terms_of_service_acceptance:TEXT}),metadata:META,subscription_data:OBJ({metadata:META,description:text(500),trial_period_days:I}),
  submit_type:ONE('auto','book','donate','pay','subscribe'),consent_collection:OBJ({terms_of_service:ONE('none','required')}),locale:S,expires_at:I,allow_promotion_codes:B,billing_address_collection:ONE('auto','required'),adaptive_pricing:OBJ({enabled:B}),expand:E};
const STATUS=['active','all','canceled','ended','incomplete','incomplete_expired','past_due','paused','trialing','unpaid'];
const REASONS=ONE('customer_service','low_quality','missing_features','other','switched_service','too_complex','too_expensive','unused');

// «a[b][0]=c» → {a:{b:{0:'c'}}}
function nest(search){
  const out=Object.create(null);
  for(const [key,value] of search){
    const parts=[key.split('[')[0],...[...key.matchAll(/\[([^\]]*)\]/g)].map(match=>match[1])];let node=out;
    parts.forEach((part,index)=>{
      if(['__proto__','constructor','prototype'].includes(part))bad('Invalid parameter');
      const slot=part===''?String(Object.keys(node).length):part;
      if(index===parts.length-1)node[slot]=value;else{node[slot]??=Object.create(null);node=node[slot];if(typeof node!=='object')bad('Invalid object',{param:key})}
    });
  }
  return out;
}

// clave: la única que se acepta (la real empieza por sk_live_ o rk_live_). cuenta: cambios sobre la cuenta simulada.
// negar: rutas sin permiso para una clave restringida, como 'GET /account'. portal: con la configuración predeterminada ya guardada.
export function createSimulado({clave='sk_test_simulada',now=Date.now,cuenta={},negar=[],portal=true}={}){
  const livemode=/^(sk|rk)_live_/.test(clave),all=new Map(),calls=[],replies=new Map(),pending=[],secrets=new Map(),declined=new Set();
  let shift=0,sequence=0,step=null,devoluciones='succeeded';const history=new Map(); // history: cómo estaba cada suscripción en cada momento.
  const ahora=()=>step??now()+shift,seconds=()=>Math.floor(ahora()/1000);
  const id=prefix=>`${prefix}_sim${String(++sequence).padStart(6,'0')}`;
  const of=type=>[...all.values()].filter(item=>item.object===type).reverse();
  const save=item=>{all.set(item.id,item);return item};
  const need=(type,key,param,status=404)=>{const item=all.get(key);if(item?.object!==type)throw new Fallo(status,`No such ${type.split('.').pop()}: '${key}'`,{code:'resource_missing',param});return item};
  const merge=(target,meta)=>{if(meta===null)return {};const out={...target};for(const [key,value] of Object.entries(meta||{}))if(value==='')delete out[key];else out[key]=value;return out};
  const account={id:'acct_simulada',object:'account',country:'ES',default_currency:'eur',charges_enabled:true,payouts_enabled:true,details_submitted:true,requirements:{currently_due:[],past_due:[],disabled_reason:null},...cuenta};
  const config=(data={})=>({id:id('bpc'),object:'billing_portal.configuration',active:true,is_default:false,name:data.name??null,created:seconds(),updated:seconds(),livemode,default_return_url:data.default_return_url??null,metadata:merge({},data.metadata),
    business_profile:{headline:null,privacy_policy_url:null,terms_of_service_url:null,...data.business_profile},login_page:{enabled:false,url:null},
    features:{customer_update:{enabled:false,allowed_updates:[],...data.features?.customer_update},invoice_history:{enabled:false,...data.features?.invoice_history},payment_method_update:{enabled:false,...data.features?.payment_method_update},
      subscription_cancel:{enabled:false,mode:'at_period_end',proration_behavior:'none',...data.features?.subscription_cancel},subscription_update:{enabled:false,default_allowed_updates:[],products:[],proration_behavior:'none',...data.features?.subscription_update}}});
  if(portal)save({...config(),is_default:true});

  // --- Avisos ---
  function emit(type,object,previous){
    if(type.startsWith('customer.subscription.'))history.set(object.id,[...history.get(object.id)||[],{at:ahora(),sub:structuredClone(object)}]);
    const event=save({id:id('evt'),object:'event',api_version:STRIPE_VERSION,created:seconds(),livemode,pending_webhooks:0,request:{id:null,idempotency_key:null},type,data:{object:structuredClone(object),...(previous?{previous_attributes:previous}:{})}});
    for(const hook of of('webhook_endpoint'))if(hook.status==='enabled'&&(hook.enabled_events.includes('*')||hook.enabled_events.includes(type))){pending.push({hook:hook.id,event});event.pending_webhooks++}
    return event;
  }
  function firmar(event,secret){
    const raw=JSON.stringify(event),t=seconds();
    return {raw,headers:{'Content-Type':'application/json; charset=utf-8','Stripe-Signature':`t=${t},v1=${createHmac('sha256',secret).update(`${t}.${raw}`).digest('hex')}`}};
  }
  // Entrega lo pendiente. enviar(url, {raw, headers}) devuelve la respuesta; si no es 2xx (también una redirección), queda pendiente.
  async function entregar(enviar=(url,{raw,headers})=>fetch(url,{method:'POST',headers,body:raw,redirect:'manual'})){
    const out=[];
    for(const item of pending.splice(0)){
      const hook=all.get(item.hook);if(hook?.status!=='enabled')continue;
      let status=0;try{status=(await enviar(hook.url,firmar(item.event,secrets.get(hook.id)))).status}catch{}
      if(status>=200&&status<300)item.event.pending_webhooks--;else pending.push(item);
      out.push({type:item.event.type,url:hook.url,status});
    }
    return out;
  }

  // --- Clientes, cobros y suscripciones ---
  const customer=data=>{const item=save({id:id('cus'),object:'customer',created:seconds(),livemode,email:data.email??null,name:data.name??null,description:data.description??null,phone:data.phone??null,preferred_locales:data.preferred_locales??[],metadata:merge({},data.metadata)});emit('customer.created',item);return item};
  // El final del periodo n contado desde el alta: así el día 31 no se va corriendo.
  function periodEnd(anchor,recurring,count){
    const date=new Date(anchor*1000),day=date.getUTCDate(),amount=recurring.interval_count*count;
    if(recurring.interval==='day'||recurring.interval==='week')return anchor+amount*DAY*(recurring.interval==='week'?7:1);
    date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+amount*(recurring.interval==='year'?12:1));
    date.setUTCDate(Math.min(day,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()));
    return Math.floor(date.getTime()/1000);
  }
  function invoiceFor(sub,reason){
    const item=sub.items.data[0],total=item.price.unit_amount*item.quantity;
    const invoice=save({id:id('in'),object:'invoice',created:seconds(),livemode,customer:sub.customer,customer_email:all.get(sub.customer)?.email??null,currency:sub.currency,status:'open',billing_reason:reason,collection_method:'charge_automatically',
      number:`SIM-${String(sequence).padStart(4,'0')}`,amount_due:total,amount_paid:0,amount_remaining:total,subtotal:total,total,attempt_count:0,attempted:false,next_payment_attempt:null,metadata:{},period_start:item.current_period_start,period_end:item.current_period_end,
      hosted_invoice_url:'https://invoice.stripe.test/'+sequence,invoice_pdf:'https://invoice.stripe.test/'+sequence+'.pdf',status_transitions:{finalized_at:seconds(),paid_at:null,marked_uncollectible_at:null,voided_at:null},
      parent:{type:'subscription_details',quote_details:null,subscription_details:{subscription:sub.id,metadata:{...sub.metadata}}},
      lines:{object:'list',has_more:false,url:'/v1/invoices/lines',data:[{id:id('il'),object:'line_item',amount:total,currency:sub.currency,quantity:item.quantity,period:{start:item.current_period_start,end:item.current_period_end},pricing:{type:'price_details',price_details:{price:item.price.id,product:item.price.product},unit_amount_decimal:item.price.unit_amount_decimal}}]}});
    sub.latest_invoice=invoice.id;emit('invoice.created',invoice);emit('invoice.finalized',invoice);return invoice;
  }
  function charge(invoice){
    const sub=all.get(invoice.parent.subscription_details.subscription);
    let intent=of('payment_intent').find(item=>of('invoice_payment').some(link=>link.invoice===invoice.id&&link.payment.payment_intent===item.id));
    if(!intent){
      intent=save({id:id('pi'),object:'payment_intent',created:seconds(),livemode,amount:invoice.total,amount_received:0,currency:invoice.currency,customer:invoice.customer,status:'requires_payment_method',latest_charge:null,metadata:{}});
      save({id:id('inpay'),object:'invoice_payment',created:seconds(),livemode,invoice:invoice.id,is_default:true,status:'open',amount_requested:invoice.total,amount_paid:null,currency:invoice.currency,payment:{type:'payment_intent',payment_intent:intent.id},status_transitions:{paid_at:null,canceled_at:null}});
    }
    const ok=!declined.has(invoice.customer),paid=save({id:id('ch'),object:'charge',created:seconds(),livemode,amount:invoice.total,amount_captured:ok?invoice.total:0,amount_refunded:0,currency:invoice.currency,customer:invoice.customer,payment_intent:intent.id,paid:ok,captured:ok,refunded:false,disputed:false,status:ok?'succeeded':'failed',failure_code:ok?null:'card_declined',metadata:{}});
    intent.latest_charge=paid.id;invoice.attempted=true;invoice.attempt_count++;
    if(ok){
      Object.assign(intent,{status:'succeeded',amount_received:invoice.total});Object.assign(of('invoice_payment').find(link=>link.invoice===invoice.id),{status:'paid',amount_paid:invoice.total,status_transitions:{paid_at:seconds(),canceled_at:null}});
      Object.assign(invoice,{status:'paid',amount_paid:invoice.total,amount_remaining:0,next_payment_attempt:null});invoice.status_transitions.paid_at=seconds();
      emit('charge.succeeded',paid);emit('payment_intent.succeeded',intent);emit('invoice.paid',invoice);emit('invoice.payment_succeeded',invoice);
      if(sub.status==='past_due'||sub.status==='incomplete'){const before=sub.status;sub.status='active';emit('customer.subscription.updated',sub,{status:before})}
    }else{
      const wait=RETRIES[invoice.attempt_count-1];invoice.next_payment_attempt=wait?seconds()+wait:null;
      emit('payment_intent.payment_failed',intent);emit('invoice.payment_failed',invoice);
      if(!wait)finish(sub,'payment_failed');else if(sub.status!=='past_due'){sub.status='past_due';emit('customer.subscription.updated',sub,{status:'active'})}
    }
    return ok;
  }
  function finish(sub,reason='cancellation_requested'){
    Object.assign(sub,{status:'canceled',ended_at:seconds(),canceled_at:sub.canceled_at??seconds(),cancellation_details:{...sub.cancellation_details,reason}});
    // Al acabar, Stripe deja de intentar cobrar las facturas abiertas.
    for(const invoice of of('invoice'))if(invoice.status==='open'&&invoice.parent.subscription_details.subscription===sub.id)invoice.next_payment_attempt=null;
    emit('customer.subscription.deleted',sub);return sub;
  }
  function renew(sub){
    const item=sub.items.data[0],previous={items:structuredClone(sub.items)};
    item.current_period_start=item.current_period_end;item.current_period_end=periodEnd(sub.billing_cycle_anchor,item.price.recurring,++sub.cycles);
    emit('customer.subscription.updated',sub,previous);charge(invoiceFor(sub,'subscription_cycle'));return sub;
  }
  // El aviso de que se acerca una renovación. Su factura todavía no existe: no lleva identificador.
  function upcoming(sub){
    const item=sub.items.data[0],total=item.price.unit_amount*item.quantity;sub.warned=item.current_period_end;
    emit('invoice.upcoming',{object:'invoice',livemode,customer:sub.customer,customer_email:all.get(sub.customer)?.email??null,currency:sub.currency,status:'draft',billing_reason:'upcoming',amount_due:total,total,next_payment_attempt:item.current_period_end,
      parent:{type:'subscription_details',quote_details:null,subscription_details:{subscription:sub.id,metadata:{...sub.metadata}}}});
  }
  const live=key=>{const sub=need('subscription',key);if(!['active','past_due','trialing'].includes(sub.status))bad(`This subscription cannot be updated because it is ${sub.status}.`);return sub};
  // La factura por su identificador, o la última de una suscripción.
  const bill=key=>all.get(key)?.object==='subscription'?need('invoice',all.get(key).latest_invoice):need('invoice',key);
  const intentOf=invoice=>of('invoice_payment').find(link=>link.invoice===invoice.id)?.payment.payment_intent;

  // --- Lo que haría el cliente o el paso del tiempo ---
  // Paga una página de pago. tarjeta: 'buena' o 'rechazada' (la página sigue abierta y no se crea nada).
  function pagar(key,{tarjeta='buena',email}={}){
    const session=need('checkout.session',key);if(session.status!=='open')bad(`This Checkout Session is ${session.status}.`);
    if(tarjeta!=='buena')return {pagada:false,session:structuredClone(session)};
    const owner=session.customer?all.get(session.customer):customer({email:session.customer_email??email??'cliente@example.test'});declined.delete(owner.id);
    const {items,data}=session.hidden,price=all.get(items[0].price),start=seconds(),subId=id('sub');
    const sub=save({id:subId,object:'subscription',created:start,start_date:start,livemode,customer:owner.id,currency:price.currency,status:'incomplete',collection_method:'charge_automatically',billing_cycle_anchor:start,billing_mode:{type:'flexible'},cancel_at:null,cancel_at_period_end:false,canceled_at:null,ended_at:null,cancellation_details:{comment:null,feedback:null,reason:null},description:data?.description??null,latest_invoice:null,metadata:merge({},data?.metadata),trial_start:null,trial_end:null,
      items:{object:'list',has_more:false,url:'/v1/subscription_items?subscription='+subId,data:[{id:id('si'),object:'subscription_item',created:start,metadata:{},quantity:items[0].quantity,subscription:subId,price:structuredClone(price),current_period_start:start,current_period_end:periodEnd(start,price.recurring,1)}]}});
    Object.defineProperty(sub,'cycles',{value:1,writable:true});Object.defineProperty(sub,'warned',{value:0,writable:true});
    emit('customer.subscription.created',sub);const invoice=invoiceFor(sub,'subscription_create');charge(invoice);
    Object.assign(session,{status:'complete',payment_status:'paid',customer:owner.id,customer_details:{...session.customer_details,email:owner.email},subscription:sub.id,invoice:invoice.id,url:null});
    emit('checkout.session.completed',session);
    return {pagada:true,session:structuredClone(session),subscription:sub.id,invoice:invoice.id,customer:owner.id};
  }
  function devolver(key,amount){const invoice=bill(key);return api('POST','/refunds',{payment_intent:intentOf(invoice),...(amount?{amount:String(amount)}:{})})}
  function disputar(key){
    const paid=need('charge',all.get(intentOf(bill(key))).latest_charge);paid.disputed=true;
    const dispute=save({id:id('du'),object:'dispute',created:seconds(),livemode,amount:paid.amount,currency:paid.currency,charge:paid.id,payment_intent:paid.payment_intent,reason:'fraudulent',status:'needs_response',metadata:{}});
    emit('charge.dispute.created',dispute);emit('charge.dispute.funds_withdrawn',dispute);return structuredClone(dispute);
  }
  // Lo siguiente que tiene que pasar: {at, run} o null.
  function nextStep(){
    const steps=[];
    for(const session of of('checkout.session'))if(session.status==='open')steps.push({at:session.expires_at,run:()=>expire(session)});
    for(const sub of of('subscription'))if(['active','past_due','trialing'].includes(sub.status)){
      const end=sub.items.data[0].current_period_end;steps.push({at:sub.cancel_at?Math.min(sub.cancel_at,end):end,run:()=>sub.cancel_at_period_end||sub.cancel_at&&sub.cancel_at<=seconds()?finish(sub):renew(sub)});
      const notice=end-30*DAY;if(notice>sub.items.data[0].current_period_start&&sub.warned!==end&&!sub.cancel_at)steps.push({at:notice,run:()=>upcoming(sub)});
      const open=of('invoice').find(invoice=>invoice.id===sub.latest_invoice&&invoice.status==='open'&&invoice.next_payment_attempt);if(open)steps.push({at:open.next_payment_attempt,run:()=>charge(open)});
    }
    return steps.sort((a,b)=>a.at-b.at)[0]||null;
  }
  function adelantar(ms){
    const target=ahora()+ms;
    for(let next=nextStep();next&&next.at*1000<=target;next=nextStep()){step=Math.max(next.at*1000,ahora());next.run()}
    step=null;shift+=ms;
  }
  const expire=session=>{Object.assign(session,{status:'expired',url:null});emit('checkout.session.expired',session);return session};

  // --- Rutas ---
  function list(items,query,url){
    const limit=query.limit??10;if(limit<1||limit>100)bad('Invalid integer: limit must be between 1 and 100',{param:'limit'});
    if(query.created)items=items.filter(({created})=>(query.created.gt===undefined||created>query.created.gt)&&(query.created.gte===undefined||created>=query.created.gte)&&(query.created.lt===undefined||created<query.created.lt)&&(query.created.lte===undefined||created<=query.created.lte));
    const place=key=>{const at=items.findIndex(item=>item.id===key);if(at<0)bad(`No such object: '${key}'`,{code:'resource_missing'});return at};
    if(query.starting_after)items=items.slice(place(query.starting_after)+1);
    const more=items.length>limit;
    if(query.ending_before){const before=items.slice(0,place(query.ending_before));return {object:'list',url,has_more:before.length>limit,data:before.slice(-limit)}}
    return {object:'list',url,has_more:more,data:items.slice(0,limit)};
  }
  const same=(query,...keys)=>item=>keys.every(key=>query[key]===undefined||item[key]===query[key]);
  const claimKey=(key,transfer,mine)=>{
    const holder=key&&of('price').find(item=>item.lookup_key===key&&item.id!==mine);if(!holder)return;
    if(!transfer)bad(`A price (${holder.id}) already uses that lookup key.`,{param:'lookup_key'});holder.lookup_key=null;
  };
  const portalChecks=features=>{
    if(features?.subscription_update?.enabled&&!(features.subscription_update.products?.length&&features.subscription_update.default_allowed_updates?.length))bad('Missing required param: features[subscription_update][products].',{code:'parameter_missing',param:'features[subscription_update][products]'});
    if(features?.customer_update?.enabled&&!features.customer_update.allowed_updates?.length)bad('Missing required param: features[customer_update][allowed_updates].',{code:'parameter_missing',param:'features[customer_update][allowed_updates]'});
    for(const [name,value] of Object.entries(features||{}))if(value.enabled===undefined)bad(`Missing required param: features[${name}][enabled].`,{code:'parameter_missing',param:`features[${name}][enabled]`});
  };
  const publicUrl=url=>{const {hostname,protocol}=new URL(url);if(/^(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.)/.test(hostname)||hostname.endsWith('.localhost'))bad('Invalid URL: URL must be publicly accessible.',{code:'url_invalid',param:'url'});if(livemode&&protocol!=='https:')bad('Invalid URL: An HTTPS URL is required in live mode.',{code:'url_invalid',param:'url'})};
  const X={expand:E};
  const patch=(type,shape,key,change=()=>{},event)=>[OBJ(shape),(data,item=need(type,key))=>{change(data,item);const {metadata,expand,...rest}=data;Object.assign(item,rest,metadata!==undefined?{metadata:merge(item.metadata,metadata)}:{});if(item.updated)item.updated=seconds();if(event)emit(event,item);return item}];
  // Devuelve [comprobar parámetros, responder] o null si la ruta no existe.
  function route(method,path){
    const [root,a,b]=path.replace(/^\//,'').split('/').map(decodeURIComponent),get=method==='GET',post=method==='POST';
    if(root==='account'&&!a&&get)return [OBJ(X),()=>account];
    if(root==='billing_portal'&&a==='configurations'){
      if(!b&&get)return [OBJ({...PAGE,active:B,is_default:B}),query=>list(of('billing_portal.configuration').filter(same(query,'active','is_default')),query,'/v1/billing_portal/configurations')];
      if(!b&&post)return [OBJ((({active,...rest})=>rest)(PORTAL),['features']),data=>{portalChecks(data.features);return save(config(data))}];
      if(b&&get)return [OBJ(X),()=>need('billing_portal.configuration',b)];
      if(b&&post)return [OBJ(PORTAL),data=>{
        const item=need('billing_portal.configuration',b),{features={},business_profile={},metadata,expand,...rest}=data;if(data.active===false&&item.is_default)bad('You cannot deactivate the default configuration.',{param:'active'});
        const next=structuredClone(item.features);for(const [name,value] of Object.entries(features))Object.assign(next[name],value);portalChecks(next);
        Object.assign(item,rest,{features:next,updated:seconds()});Object.assign(item.business_profile,business_profile);if(metadata!==undefined)item.metadata=merge(item.metadata,metadata);return item;
      }];
    }
    if(root==='billing_portal'&&a==='sessions'&&!b&&post)return [OBJ({customer:S,configuration:S,return_url:URL_,locale:S,expand:E},['customer']),data=>{
      need('customer',data.customer,'customer',400);const chosen=data.configuration?need('billing_portal.configuration',data.configuration,'configuration',400):of('billing_portal.configuration').find(item=>item.is_default);
      if(!chosen)bad(`No configuration provided and your ${livemode?'live':'test'} mode default configuration has not been created.`);if(!chosen.active)bad('This configuration is inactive.',{param:'configuration'});
      const item=save({id:id('bps'),object:'billing_portal.session',created:seconds(),livemode,configuration:chosen.id,customer:data.customer,locale:data.locale??null,return_url:data.return_url??chosen.default_return_url});item.url='https://billing.stripe.test/'+item.id;return item;
    }];
    if(root==='checkout'&&a==='sessions')return checkout(method,b,path.split('/')[4]);
    if(path.split('/').length>3)return null;
    if(root==='products'){
      if(!a&&get)return [OBJ({...LISTED,active:B,ids:E,url:S}),query=>list(of('product').filter(item=>same(query,'active','url')(item)&&(!query.ids||query.ids.includes(item.id))),query,'/v1/products')];
      if(!a&&post)return [OBJ({...PRODUCT,id:S},['name']),data=>{if(data.id&&all.has(data.id))bad('Product already exists.',{code:'resource_already_exists',param:'id'});const item=save({id:data.id??id('prod'),object:'product',active:data.active??true,created:seconds(),updated:seconds(),livemode,name:data.name,description:data.description??null,tax_code:data.tax_code??null,statement_descriptor:data.statement_descriptor??null,unit_label:data.unit_label??null,url:data.url??null,default_price:null,images:[],marketing_features:[],metadata:merge({},data.metadata)});emit('product.created',item);return item}];
      if(get)return [OBJ(X),()=>need('product',a)];if(post)return patch('product',PRODUCT,a,undefined,'product.updated');
    }
    if(root==='prices'){
      if(!a&&get)return [OBJ({...LISTED,active:B,currency:S,product:S,lookup_keys:LIST(S),type:ONE('one_time','recurring')}),query=>{if(query.lookup_keys?.length>10)bad('You can specify up to 10 lookup_keys.',{param:'lookup_keys'});return list(of('price').filter(item=>same(query,'active','currency','product','type')(item)&&(!query.lookup_keys||query.lookup_keys.includes(item.lookup_key))),query,'/v1/prices')}];
      if(!a&&post)return [OBJ({...PRICE,currency:S,product:S,unit_amount:I,recurring:OBJ({interval:ONE('day','week','month','year'),interval_count:I,usage_type:ONE('licensed','metered')},['interval'])},['currency']),data=>{
        if(!data.product)bad('You must specify either `product` or `product_data` when creating a price.',{code:'parameter_missing',param:'product'});if(!need('product',data.product,'product',400).active)bad('This product is not active.',{param:'product'});
        if(!/^[a-z]{3}$/.test(data.currency))bad(`Invalid currency: ${data.currency}`,{param:'currency'});if(!(data.unit_amount>=0))bad('Missing required param: unit_amount.',{code:'parameter_missing',param:'unit_amount'});
        claimKey(data.lookup_key,data.transfer_lookup_key);
        const item=save({id:id('price'),object:'price',active:data.active??true,billing_scheme:'per_unit',created:seconds(),livemode,currency:data.currency,product:data.product,unit_amount:data.unit_amount,unit_amount_decimal:String(data.unit_amount),nickname:data.nickname??null,lookup_key:data.lookup_key??null,metadata:merge({},data.metadata),tax_behavior:data.tax_behavior??'unspecified',type:data.recurring?'recurring':'one_time',recurring:data.recurring?{interval:data.recurring.interval,interval_count:data.recurring.interval_count??1,usage_type:data.recurring.usage_type??'licensed',meter:null,trial_period_days:null}:null,custom_unit_amount:null,tiers_mode:null,transform_quantity:null});
        emit('price.created',item);return item;
      }];
      if(get)return [OBJ(X),()=>need('price',a)];
      if(post)return patch('price',PRICE,a,(data,item)=>{if(data.tax_behavior&&item.tax_behavior!=='unspecified'&&data.tax_behavior!==item.tax_behavior)bad('You cannot change the tax behavior once it is set to exclusive or inclusive.',{param:'tax_behavior'});claimKey(data.lookup_key,data.transfer_lookup_key,item.id);delete data.transfer_lookup_key},'price.updated');
    }
    if(root==='webhook_endpoints'){
      if(!a&&get)return [OBJ(PAGE),query=>list(of('webhook_endpoint'),query,'/v1/webhook_endpoints')];
      if(!a&&post)return [OBJ({...HOOK,api_version:ONE(STRIPE_VERSION),connect:B},['url','enabled_events']),data=>{
        publicUrl(data.url);if(of('webhook_endpoint').length>=16)bad('You have reached the maximum of 16 webhook endpoints.');
        const item=save({id:id('we'),object:'webhook_endpoint',api_version:data.api_version??null,application:null,created:seconds(),description:data.description??null,enabled_events:data.enabled_events,livemode,metadata:merge({},data.metadata),status:'enabled',url:data.url}),secret='whsec_'+randomBytes(24).toString('hex');
        secrets.set(item.id,secret);return {...item,secret};
      }];
      if(a&&get)return [OBJ(X),()=>need('webhook_endpoint',a)];
      if(a&&post)return patch('webhook_endpoint',{...HOOK,disabled:B},a,(data,item)=>{if(data.url)publicUrl(data.url);if(data.disabled!==undefined){item.status=data.disabled?'disabled':'enabled';delete data.disabled}});
      if(a&&method==='DELETE')return [OBJ({}),()=>{need('webhook_endpoint',a);all.delete(a);return {id:a,object:'webhook_endpoint',deleted:true}}];
    }
    if(root==='customers'){
      if(!a&&get)return [OBJ({...LISTED,email:S}),query=>list(of('customer').filter(same(query,'email')),query,'/v1/customers')];if(!a&&post)return [OBJ(CUSTOMER),customer];
      if(get)return [OBJ(X),()=>need('customer',a)];if(post)return patch('customer',CUSTOMER,a,undefined,'customer.updated');
      if(method==='DELETE')return [OBJ({}),()=>{const item=need('customer',a);for(const sub of of('subscription'))if(sub.customer===a&&!['canceled','incomplete_expired'].includes(sub.status))finish(sub);emit('customer.deleted',item);all.delete(a);return {id:a,object:'customer',deleted:true}}];
    }
    if(root==='subscriptions'&&a==='search'&&!b&&get)return [OBJ({query:S,limit:I,page:S,expand:E},['query']),({query,limit=10,page='0'})=>{
      const [,key,value]=/^metadata\['(\w+)'\]:'([^']*)'$/.exec(query)||bad('El Stripe simulado solo busca por un dato de metadata.',{param:'query'});
      const seen=[...history.values()].map(all=>all.filter(({at})=>at<=ahora()-60000).at(-1)?.sub).filter(sub=>sub?.metadata[key]===value).reverse(),from=Number(page);
      return {object:'search_result',url:'/v1/subscriptions/search',has_more:seen.length>from+limit,next_page:seen.length>from+limit?String(from+limit):null,data:seen.slice(from,from+limit)};
    }];
    if(root==='subscriptions'){
      if(!a&&get)return [OBJ({...LISTED,customer:S,price:S,status:ONE(...STATUS)}),query=>list(of('subscription').filter(item=>same(query,'customer')(item)&&(!query.price||item.items.data[0].price.id===query.price)&&(query.status==='all'||(query.status==='ended'?['canceled','incomplete_expired'].includes(item.status):query.status?item.status===query.status:item.status!=='canceled'))),query,'/v1/subscriptions')];
      if(a&&get)return [OBJ(X),()=>need('subscription',a)];
      if(a&&post)return patch('subscription',{metadata:META,cancel_at_period_end:B,description:clearable(500),cancellation_details:OBJ({comment:SC,feedback:REASONS}),expand:E},a,(data,item)=>{
        if(item.status==='canceled'&&('cancel_at_period_end' in data||'description' in data))bad('A canceled subscription can only update its cancellation_details and metadata.');
        if(data.cancel_at_period_end!==undefined)Object.assign(item,data.cancel_at_period_end?{cancel_at:item.items.data[0].current_period_end,canceled_at:seconds()}:{cancel_at:null,canceled_at:null});
        if(data.cancellation_details)data.cancellation_details={...item.cancellation_details,...data.cancellation_details};
      },'customer.subscription.updated');
      if(a&&method==='DELETE')return [OBJ({invoice_now:B,prorate:B,cancellation_details:OBJ({comment:SC,feedback:REASONS}),expand:E}),data=>{const item=need('subscription',a);if(['canceled','incomplete_expired'].includes(item.status))throw new Fallo(404,`No such subscription: '${a}'`,{code:'resource_missing',param:'id'});Object.assign(item.cancellation_details,data.cancellation_details);return finish(item)}];
    }
    if(root==='invoices'){
      if(!a&&get)return [OBJ({...LISTED,customer:S,subscription:S,status:ONE('draft','open','paid','uncollectible','void')}),query=>list(of('invoice').filter(item=>same(query,'customer','status')(item)&&(!query.subscription||item.parent.subscription_details.subscription===query.subscription)),query,'/v1/invoices')];
      if(a&&get)return [OBJ(X),()=>need('invoice',a)];if(a&&post)return patch('invoice',{metadata:META,expand:E},a,undefined,'invoice.updated');
    }
    if(root==='invoice_payments'&&!a&&get)return [OBJ({...LISTED,invoice:S,status:ONE('canceled','open','paid'),payment:OBJ({type:ONE('payment_intent','payment_record'),payment_intent:S},['type'])}),query=>list(of('invoice_payment').filter(item=>same(query,'invoice','status')(item)&&(!query.payment?.payment_intent||item.payment.payment_intent===query.payment.payment_intent)),query,'/v1/invoice_payments')];
    if(root==='payment_intents'){if(!a&&get)return [OBJ({...LISTED,customer:S}),query=>list(of('payment_intent').filter(same(query,'customer')),query,'/v1/payment_intents')];if(get)return [OBJ(X),()=>need('payment_intent',a)]}
    if(root==='charges'){if(!a&&get)return [OBJ({...LISTED,customer:S,payment_intent:S}),query=>list(of('charge').filter(same(query,'customer','payment_intent')),query,'/v1/charges')];if(get)return [OBJ(X),()=>need('charge',a)]}
    if(root==='disputes'){if(!a&&get)return [OBJ({...LISTED,charge:S,payment_intent:S}),query=>list(of('dispute').filter(same(query,'charge','payment_intent')),query,'/v1/disputes')];if(get)return [OBJ(X),()=>need('dispute',a)]}
    if(root==='refunds'){
      if(!a&&get)return [OBJ({...LISTED,charge:S,payment_intent:S}),query=>list(of('refund').filter(same(query,'charge','payment_intent')),query,'/v1/refunds')];
      if(!a&&post)return [OBJ({charge:S,payment_intent:S,amount:I,reason:ONE('duplicate','fraudulent','requested_by_customer'),metadata:META,expand:E}),refund];if(get)return [OBJ(X),()=>need('refund',a)];
    }
    if(root==='events'){if(!a&&get)return [OBJ({...LISTED,type:S,types:LIST(S),delivery_success:B}),query=>{if(query.type&&query.types)bad('You may only specify one of these parameters: type, types.');return list(of('event').filter(item=>same(query,'type')(item)&&(!query.types||query.types.includes(item.type))&&(query.delivery_success===undefined||(item.pending_webhooks===0)===query.delivery_success)),query,'/v1/events')}];if(get)return [OBJ(X),()=>need('event',a)]}
    return null;
  }
  function refund(data){
    if(!data.charge===!data.payment_intent)bad('You must provide exactly one of these parameters: charge, payment_intent.',{param:'charge'});
    const paid=data.charge?need('charge',data.charge,'charge'):need('charge',need('payment_intent',data.payment_intent,'payment_intent').latest_charge,'payment_intent',400);
    if(!paid.captured)bad('This charge has not been captured.');if(paid.refunded)bad(`Charge ${paid.id} has already been refunded.`,{code:'charge_already_refunded'});if(paid.disputed)bad(`Charge ${paid.id} has been charged back; cannot issue a refund.`,{code:'charge_disputed'});
    const left=paid.amount-paid.amount_refunded,amount=data.amount??left;if(amount<1)bad('Invalid positive integer',{param:'amount'});if(amount>left)bad(`Refund amount (${amount}) is greater than unrefunded amount on charge (${left})`,{param:'amount'});
    paid.amount_refunded+=amount;paid.refunded=paid.amount_refunded===paid.amount;
    const item=save({id:id('re'),object:'refund',created:seconds(),amount,currency:paid.currency,charge:paid.id,payment_intent:paid.payment_intent,reason:data.reason??null,status:devoluciones,metadata:merge({},data.metadata)});
    // Devolver no cancela la suscripción: eso se pide aparte.
    emit('refund.created',item);if(item.status==='failed')undo(item);else emit('charge.refunded',paid);return item;
  }
  // El dinero vuelve al saldo de la cuenta: el cliente se queda sin él.
  function undo(item){
    const paid=all.get(item.charge);paid.amount_refunded-=item.amount;paid.refunded=false;Object.assign(item,{status:'failed',failure_reason:'insufficient_funds'});
    emit('refund.updated',item);emit('refund.failed',item);return structuredClone(item);
  }
  function checkout(method,key,action){
    if(!key&&method==='GET')return [OBJ({...LISTED,customer:S,customer_details:OBJ({email:S},['email']),payment_intent:S,subscription:S,status:ONE('complete','expired','open')}),query=>list(of('checkout.session').filter(item=>same(query,'customer','subscription','status')(item)&&(!query.customer_details||item.customer_details?.email===query.customer_details.email)),query,'/v1/checkout/sessions')];
    if(!key&&method==='POST')return [OBJ(CHECKOUT,['success_url']),data=>{
      if(data.mode!=='subscription')bad('El Stripe simulado solo hace páginas de pago de suscripción (mode=subscription).',{param:'mode'});
      if(data.customer&&data.customer_email)bad('You may only specify one of these parameters: customer, customer_email.',{param:'customer'});
      if(data.customer)need('customer',data.customer,'customer',400);if(data.customer_email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.customer_email))bad(`Invalid email address: ${data.customer_email}`,{code:'email_invalid',param:'customer_email'});
      if(data.line_items?.length!==1)bad('El Stripe simulado espera un solo artículo en line_items.',{param:'line_items'});
      const line=data.line_items[0],price=need('price',line.price,'line_items[0][price]',400);if(!price.active||!all.get(price.product).active)bad('The price specified is inactive. This field only accepts active prices.',{param:'line_items[0][price]'});
      if(price.type!=='recurring')bad('You must provide at least one recurring price in `subscription` mode when using prices.',{param:'line_items'});if(!(line.quantity>=1))bad('Quantity is required. Add `quantity` to `line_items[0]`',{param:'line_items[0][quantity]'});
      if(data.subscription_data?.trial_period_days!==undefined)bad('El Stripe simulado no hace pruebas gratis.',{param:'subscription_data[trial_period_days]'});
      const expires=data.expires_at??seconds()+DAY;if(expires<seconds()+1800-5||expires>seconds()+DAY+5)bad('The `expires_at` timestamp must be between 30 minutes and 24 hours from Checkout Session creation.',{param:'expires_at'});
      const {line_items,subscription_data,expand,...rest}=data;
      const session=save({id:id('cs_'+(livemode?'live':'test')),object:'checkout.session',created:seconds(),livemode,client_reference_id:null,customer:null,customer_email:null,cancel_url:null,submit_type:null,locale:null,consent:null,...rest,metadata:merge({},data.metadata),expires_at:expires,customer_details:null,currency:price.currency,amount_subtotal:price.unit_amount*line.quantity,amount_total:price.unit_amount*line.quantity,status:'open',payment_status:'unpaid',payment_method_types:['card'],subscription:null,invoice:null,payment_intent:null,ui_mode:'hosted_page'});
      Object.defineProperty(session,'hidden',{value:{items:line_items,data:subscription_data}});session.url='https://checkout.stripe.test/'+session.id;return session;
    }];
    if(key&&!action&&method==='GET')return [OBJ(X),()=>need('checkout.session',key)];
    if(key&&action==='expire'&&method==='POST')return [OBJ(X),()=>{const session=need('checkout.session',key);if(session.status!=='open')bad('Only Checkout Sessions with a status in ["open"] can be expired.');return expire(session)}];
    return null;
  }
  // expand[]=latest_invoice.payments: cambia el identificador por el objeto.
  function expanded(value,paths=[]){
    const out=structuredClone(value);
    for(const path of paths){
      let nodes=[out];
      for(const part of path.split('.'))nodes=nodes.flatMap(node=>{
        if(part==='data'&&Array.isArray(node.data))return node.data;
        if(node.object==='invoice'&&part==='payments')node.payments={object:'list',has_more:false,url:'/v1/invoice_payments',data:structuredClone(of('invoice_payment').filter(link=>link.invoice===node.id))};
        else if(typeof node[part]==='string'&&all.has(node[part]))node[part]=structuredClone(all.get(node[part]));
        else if(node[part]===undefined||typeof node[part]==='string')bad(`This property cannot be expanded (${part}).`,{param:'expand'});
        return node[part]&&typeof node[part]==='object'?[node[part]]:[];
      });
    }
    return out;
  }
  function api(method,path,params){
    const found=route(method,path);if(!found)throw new Fallo(404,`Unrecognized request URL (${method}: /v1${path}).`);
    const data=found[0](params);return expanded(found[1](data),data.expand);
  }
  async function pedir(url,init={}){
    const target=new URL(url),method=(init.method||'GET').toUpperCase(),headers=new Headers(init.headers),path=target.pathname.replace(/^\/v1(?=\/)/,'').replace(/\/$/,'');
    const body=init.body?String(init.body):'',call={method,path,version:headers.get('stripe-version'),params:method==='POST'?body:target.search.slice(1),status:0};calls.push(call);
    try{
      const given=/^Bearer (.+)$/.exec(headers.get('authorization')||'')?.[1];
      if(!given)throw new Fallo(401,'You did not provide an API key.');if(given!==clave)throw new Fallo(401,`Invalid API Key provided: ${given.slice(0,8)}*********${given.slice(-4)}`);
      if(call.version&&call.version!==STRIPE_VERSION)bad(`Invalid Stripe API version: ${call.version}`);
      if(negar.some(rule=>rule===`${method} ${path}`||rule===`${method} ${path.replace(/\/[^/]+$/,'/*')}`))throw new Fallo(403,`The provided key '${given.slice(0,8)}*********${given.slice(-4)}' does not have the required permissions for this endpoint.`);
      if(method==='POST'&&body&&!/^application\/x-www-form-urlencoded/.test(headers.get('content-type')||''))bad('Invalid request: use application/x-www-form-urlencoded.');
      const key=method==='POST'?headers.get('idempotency-key'):null,print=path+'?'+body,before=key&&replies.get(key);
      if(before){if(before.print!==print)throw new Fallo(400,'Keys for idempotent requests can only be used with the same parameters they were first used with.',{type:'idempotency_error'});call.status=200;return Response.json(before.data,{headers:{'Idempotent-Replayed':'true'}})}
      const data=api(method,path,nest(new URLSearchParams(method==='POST'?body:target.search)));if(key)replies.set(key,{print,data});
      call.status=200;return Response.json(data);
    }catch(error){if(!(error instanceof Fallo))throw error;call.status=error.status;return Response.json(error.body,{status:error.status})}
  }
  return {
    clave,fetch:pedir,ahora,llamadas:calls,pendientes:pending,cuenta:account,
    // Copias de lo guardado: ver('subscription') o ver('subscription','sub_…').
    ver:(type,key)=>structuredClone(key?need(type,key):of(type)),
    secreto:key=>secrets.get(key),
    set devoluciones(cómo){devoluciones=cómo},fallarDevolucion:key=>undo(need('refund',key)),
    pagar,devolver,disputar,adelantar,entregar,firmar,
    // De aquí en adelante, la tarjeta de ese cliente falla o vuelve a valer.
    tarjeta(key,vale){need('customer',key);if(vale)declined.delete(key);else declined.add(key)},
    // Adelanta el reloj hasta el final del periodo y renueva.
    renovar(key){const sub=live(key);if(sub.cancel_at_period_end)bad('The subscription is set to cancel at period end.');adelantar(sub.items.data[0].current_period_end*1000-ahora());return structuredClone(all.get(key))},
    // Como renovar, pero la tarjeta falla. Se queda fallando hasta tarjeta(cliente,true) y cobrar(sub).
    fallarCobro(key){const sub=live(key);declined.add(sub.customer);return this.renovar(key)},
    // El cliente arregla la tarjeta y paga la factura pendiente. Devuelve si se cobró.
    cobrar(key){const invoice=bill(key);if(invoice.status!=='open')bad('Invoice is already paid');return charge(invoice)},
    cancelar(key,{alFinal=true}={}){live(key);return alFinal?api('POST','/subscriptions/'+key,{cancel_at_period_end:'true'}):api('DELETE','/subscriptions/'+key,{})},
    async servidor(puerto=0){
      const server=http.createServer(async(request,response)=>{
        try{const chunks=[];for await(const chunk of request)chunks.push(chunk);const answer=await pedir('http://simulado'+request.url,{method:request.method,headers:request.headers,body:chunks.length?Buffer.concat(chunks).toString():undefined});response.writeHead(answer.status,{'Content-Type':'application/json'});response.end(await answer.text())}
        catch{response.writeHead(500,{'Content-Type':'application/json'});response.end('{"error":{"type":"api_error","message":"Fallo del Stripe simulado"}}')}
      });
      await new Promise((ready,fail)=>{server.once('error',fail);server.listen(puerto,'127.0.0.1',ready)});
      return {url:`http://127.0.0.1:${server.address().port}/v1`,cerrar:()=>new Promise(done=>server.close(done))};
    }
  };
}
