// Prueba Plus con la compra de Apple (lib/apple-compras.mjs, docs/plus-iphone.md) con una tienda de mentira que firma como
// Apple: su raíz, su autoridad intermedia y su certificado, hechos aquí mismo. A través de la API, con cuentas falsas; sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID,createHash,createHmac} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore,supabaseStore} from '../lib/stores.mjs';
import {createStripe,BILLING} from '../lib/stripe.mjs';
import {titularFromEnv} from '../lib/titular.mjs';
import {createCorreo} from '../lib/correo.mjs';
import {APPLE,APPLE_ROOTS,createApple,appleFromEnv,tokenOf,verifyJws} from '../lib/apple-compras.mjs';
import {tiendaFalsa} from '../scripts/ios/simulador/tienda.mjs';

const DAY=86400000,MES=APPLE.products.month,AÑO=APPLE.products.year;
let clock=Date.parse('2026-12-29T09:00:00Z');
const hashOf=player=>createHash('sha256').update(player).digest('hex'),ahora=()=>clock;
const tienda=tiendaFalsa({ahora,entorno:'Production'}),otra=tiendaFalsa({ahora,entorno:'Production'});

// ---------- La firma ----------
{
  const dato={hola:1,signedDate:clock},bueno=tienda.firmar(dato),con={roots:[tienda.raíz],now:clock};
  assert.deepEqual(verifyJws(bueno,con),dato,'Con su raíz, vale');
  assert.equal(verifyJws(bueno,{now:clock}),null,'Sin decir nada, la única raíz es la de Apple');
  assert.deepEqual(APPLE_ROOTS,['63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179'],'Apple Root CA - G3');
  const [cabeza,cuerpo,firma]=bueno.split('.'),cambiado=Buffer.from(JSON.stringify({...dato,hola:2})).toString('base64url');
  assert.equal(verifyJws([cabeza,cambiado,firma].join('.'),con),null,'Contenido cambiado');
  assert.equal(verifyJws([cabeza,cuerpo,Buffer.alloc(64,7).toString('base64url')].join('.'),con),null,'Firma inventada');
  assert.equal(verifyJws(otra.firmar(dato),con),null,'Cadena de otra raíz');
  assert.equal(verifyJws(tienda.firmar(dato,{clave:otra.claves.hoja}),con),null,'Certificados buenos, pero firmado con otra clave');
  assert.equal(verifyJws(tienda.firmar(dato,{certificados:[otra.cadena[0],tienda.cadena[1],tienda.cadena[2]],clave:otra.claves.hoja}),con),null,'El certificado que firma no sale de esa autoridad');
  assert.equal(verifyJws(tienda.firmar(dato,{certificados:tienda.cadena.slice(0,2)}),con),null,'Faltan certificados');
  assert.equal(verifyJws(tienda.firmar({...dato,signedDate:clock+DAY}),con),null,'Firmado en el futuro');
  assert.equal(verifyJws(tienda.firmar({hola:1}),con),null,'Sin fecha de firma');
  // La autoridad de verdad no firma con su clave lo que no es de la tienda: un certificado suyo sin la marca no vale.
  const sinMarca=tiendaFalsa({ahora,sinMarca:true});assert.equal(verifyJws(sinMarca.firmar(dato),{roots:[sinMarca.raíz],now:clock}),null,'Sin la marca de la tienda');
  // El certificado tiene que valer el día de la firma, no hoy: una compra de hace meses sigue siendo comprobable.
  const vieja=tiendaFalsa({ahora,caducado:true});
  assert.equal(verifyJws(vieja.firmar(dato),{roots:[vieja.raíz],now:clock}),null,'Certificado caducado el día de la firma');
  assert.deepEqual(verifyJws(vieja.firmar({...dato,signedDate:clock-400*DAY}),{roots:[vieja.raíz],now:clock}),{...dato,signedDate:clock-400*DAY},'Valía cuando se firmó');
  const sinFirma=Buffer.from(JSON.stringify({alg:'none',x5c:tienda.cadena.map(uno=>uno.toString('base64'))})).toString('base64url')+'.'+cuerpo+'.';
  for(const malo of [null,undefined,'',42,'a.b','a.b.c',sinFirma,bueno+'.x','x'.repeat(70000)])assert.equal(verifyJws(malo,con),null,String(malo).slice(0,30));
}

// El identificador de la cuenta para la compra: un UUID, siempre el mismo para la misma cuenta.
{
  const uno=tokenOf('a'.repeat(64));
  assert.match(uno,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(uno,tokenOf('a'.repeat(64)));assert.notEqual(uno,tokenOf('b'.repeat(64)));
}

// Las variables de entorno: apagado si no se dice 1, y solo los dos entornos de Apple.
{
  assert.equal(appleFromEnv({}).enabled,false);assert.equal(appleFromEnv({APPLE_IAP:'true'}).enabled,false);
  const uno=appleFromEnv({APPLE_IAP:'1',APPLE_IAP_ENTORNOS:'Production, Sandbox,Xcode',APPLE_APP_ID:'6700000001'});
  assert.deepEqual([uno.enabled,uno.environments,uno.appId,uno.bundle],[true,['Production','Sandbox'],'6700000001','gg.faraday.app']);
  assert.deepEqual(appleFromEnv({APPLE_IAP:'1',APPLE_IAP_ENTORNOS:'Xcode'}).environments,['Production'],'Las compras locales de Xcode no valen nunca');
}

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-apple-'));
const auth={async current(request,read){const id=read(request,'faraday_sesion');return id?{account:{id:'u-'+id,email:id.slice(0,8)+'@example.test',player:id},cookies:[]}:null}};
const store=fileStore(path.join(directory,'answers.json'));
// Lo demás que hace falta para vender en la web: titular y correo de mentira.
const venta={titular:titularFromEnv({LEGAL_NOMBRE:'Nombre de Mentira',LEGAL_NIF:'00000000-FALSO',LEGAL_DOMICILIO:'Calle Inventada 0',LEGAL_CORREO:'contacto@example.test',LEGAL_TELEFONO:'000 000 000'}),
  correo:createCorreo({clave:'de-mentira',remitente:'no-responder@example.test',fetch:async()=>Response.json({},{status:201})}),venta:'abierta'};
// Stripe de mentira, para ver que una suscripción de la web y una compra de Apple no se pisan.
const SECRET='sk_test_prueba',WHSEC='whsec_prueba',subs=new Map();
const stripe=createStripe({secret:SECRET,webhookSecret:WHSEC,price:'price_prueba',priceYear:'price_anual',now:ahora,fetch:async url=>{
  const target=new URL(url);if(target.pathname.startsWith('/v1/prices/'))return Response.json({unit_amount:199,currency:'eur',recurring:{interval:'month'}});
  if(target.pathname==='/v1/checkout/sessions')return Response.json({url:'https://checkout.stripe.test/pagar'});
  if(['/v1/subscriptions','/v1/subscriptions/search'].includes(target.pathname))return Response.json({data:[]});
  const sub=subs.get(target.pathname.split('/').pop());return sub?Response.json(sub):Response.json({error:{message:'No existe'}},{status:404});
}});
const apple=createApple({enabled:true,roots:[tienda.raíz],now:ahora,appId:'6700000001'});
const api=createApi({playedDays:async()=>200,store,persistDays:false,now:ahora,auth,stripe,...venta,apple,log:()=>{}});
const apagada=createApi({playedDays:async()=>200,store:fileStore(path.join(directory,'apagada','answers.json')),persistDays:false,now:ahora,auth,stripe,...venta,log:()=>{}});
async function post(body,session,on=api){
  const headers={'Content-Type':'application/json',host:'juego.faraday.test','x-faraday-app':'ios'};if(session)headers.cookie='faraday_sesion='+session;
  const response=await on.handle(new Request('http://interno/api/progreso',{method:'POST',headers,body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
// Un aviso de Apple a /api/apple. Llega desde fuera: con otro origen y sin cookies.
async function hook(raw,on=api){
  const response=await on.handle(new Request('http://interno/api/apple',{method:'POST',headers:{'Content-Type':'application/json',origin:'https://apple.com'},body:raw}));
  return {status:response.status,data:await response.json()};
}
const stripeHook=async (event,on=api)=>{
  const raw=JSON.stringify(event),t=Math.floor(clock/1000),signature=`t=${t},v1=${createHmac('sha256',WHSEC).update(`${t}.${raw}`).digest('hex')}`;
  return (await on.handle(new Request('http://interno/api/stripe',{method:'POST',headers:{'stripe-signature':signature},body:raw}))).status;
};
const comprar=(tx,session,on=api)=>post({action:'apple-compra',jws:tienda.firmar(tx)},session,on);
const plus=async player=>(await post({action:'estado'},player)).data.plus,fila=player=>store.community.subscriptionOf(hashOf(player));

try{
  const luis=randomUUID(),ana=randomUUID(),eva=randomUUID(),leo=randomUUID(),noa=randomUUID(),cuenta=player=>tokenOf(hashOf(player));
  for(const player of [luis,ana,eva,leo,noa])await post({action:'guardar',state:{v:1,xp:0},delta:0},player);
  const precios=(await post({action:'plan-precios'},null,apagada)).data;

  // ---------- Apagado: la app no se entera de nada y no se puede comprar ----------
  assert.equal('apple' in precios,false,'Sin el interruptor, la respuesta es la de siempre');
  assert.deepEqual([(await comprar(tienda.transacción({producto:MES,cuenta:cuenta(luis)}),luis,apagada)).status,(await hook(tienda.aviso({tipo:'TEST'}),apagada)).status],[503,503]);

  // ---------- Encendido: lo que la app necesita ----------
  let r=await post({action:'plan-precios'},null);
  assert.deepEqual(r.data.apple,{enabled:true,products:{month:MES,year:AÑO},manage:'https://apps.apple.com/account/subscriptions'},'Sin cuenta: los productos y dónde se gestiona');
  assert.deepEqual(r.data.prices,precios.prices,'Lo de la web no cambia');
  r=await post({action:'plan-precios'},luis);
  assert.deepEqual([r.data.apple.account,r.data.apple.plus,r.data.apple.source],[cuenta(luis),false,null],'Con cuenta: su identificador para la compra y si ya tiene Plus');
  assert.equal((await api.handle(new Request('http://interno/api/apple'))).status,405);

  // ---------- Comprar ----------
  const caduca=clock+30*DAY,compra=tienda.transacción({producto:MES,cuenta:cuenta(luis),caduca}),id=compra.originalTransactionId;
  assert.deepEqual([(await comprar(compra,null)).status,(await comprar(compra,null)).data.code],[401,'cuenta'],'Sin haber entrado no se apunta');
  r=await post({action:'apple-compra',jws:otra.firmar(compra)},luis);assert.deepEqual([r.status,r.data.code],[400,'firma'],'Firmada por otra raíz');
  r=await post({action:'apple-compra',jws:tienda.firmar(compra).slice(0,-6)+'AAAAAA'},luis);assert.deepEqual([r.status,r.data.code],[400,'firma'],'Firma mala');
  r=await post({action:'apple-compra'},luis);assert.equal(r.data.code,'firma','Sin nada');
  // Bien firmadas por la tienda, pero no son Plus de Faraday.
  for(const [cambio,code] of [[{bundleId:'com.otra.app'},'app'],[{productId:'gg.faraday.app.cofres'},'producto'],[{environment:'Sandbox'},'entorno'],[{environment:'Xcode'},'entorno'],
    [{inAppOwnershipType:'FAMILY_SHARED'},'tipo'],[{type:'Consumable'},'tipo'],[{expiresDate:undefined},'tipo'],[{originalTransactionId:'../x'},'tipo']]){
    r=await comprar(tienda.transacción({producto:MES,cuenta:cuenta(luis),...cambio}),luis);assert.deepEqual([r.status,r.data.code],[400,code],JSON.stringify(cambio));
  }
  assert.equal(await plus(luis),false);assert.equal(await fila(luis),null,'Nada de lo anterior ha apuntado nada');

  r=await comprar(compra,luis);
  assert.deepEqual([r.status,r.data],[200,{plus:true,until:caduca+BILLING.grace,source:'apple',state:'activa',product:MES}],'Plus hasta el final del periodo, con el mismo margen que en la web');
  assert.deepEqual(await fila(luis),{until:caduca+BILLING.grace,source:'apple',customer:null});assert.equal(await plus(luis),true);
  assert.deepEqual(await store.community.applePurchase(id),{id,player:hashOf(luis),product:MES,environment:'Production',until:caduca+BILLING.grace,signedAt:clock,purchasedAt:clock,expiresAt:caduca,version:1,released:false,notified:false,state:'activa',renews:true});
  assert.deepEqual([(await post({action:'plan-precios'},luis)).data.apple.plus,(await post({action:'plan-precios'},luis)).data.apple.source],[true,'apple']);
  // La web no le vende otra a quien ya la tiene por el iPhone.
  r=await post({action:'suscribirse'},luis);assert.deepEqual([r.status,r.data.code],[409,'activa']);

  // Repetida: la misma compra otra vez no cambia nada, y no sirve para otra cuenta.
  r=await comprar(compra,luis);assert.deepEqual([r.status,r.data.until],[200,caduca+BILLING.grace]);
  r=await comprar(compra,ana);assert.deepEqual([r.status,r.data.code],[409,'otra-cuenta'],'Una compra no da Plus a dos cuentas');
  assert.equal(await plus(ana),false);assert.equal(await fila(ana),null);
  // Cuenta distinta: una compra hecha con el identificador de otra cuenta no se mueve sola, aunque aún no esté apuntada.
  r=await comprar(tienda.transacción({producto:AÑO,cuenta:cuenta(luis)}),ana);assert.deepEqual([r.status,r.data.code],[409,'otra-cuenta']);
  // Sin identificador (comprada desde los ajustes del iPhone): es de la primera cuenta que la trae.
  const suelta=tienda.transacción({producto:AÑO,caduca:clock+365*DAY});
  const dos=await Promise.all([comprar(suelta,eva),comprar(suelta,leo)]);
  assert.deepEqual(dos.map(uno=>uno.status).sort(),[200,409],'Dos a la vez: solo una se la queda');
  assert.equal(await plus(eva)!==await plus(leo),true);
  // Caducada: bien firmada y suya, pero ya no da Plus.
  r=await comprar(tienda.transacción({producto:MES,cuenta:cuenta(noa),compra:clock-40*DAY,caduca:clock-10*DAY}),noa);
  assert.deepEqual([r.status,r.data.plus,r.data.state],[200,false,'caducada']);assert.equal(await plus(noa),false);

  // ---------- Avisos de Apple ----------
  const avisoConId=({tipo,transacción,renovación,...resto})=>{
    const {signedPayload}=JSON.parse(tienda.aviso({tipo,transacción,renovación,...resto}));
    const nota=apple.verify(signedPayload);
    nota.data.appAppleId=6700000001;
    return JSON.stringify({signedPayload:tienda.firmar(nota)});
  };
  const avisar=datos=>hook(avisoConId(datos));
  r=await hook(otra.aviso({tipo:'DID_RENEW',transacción:compra}));assert.equal(r.status,400,'Aviso firmado por otra raíz');
  r=await hook('no es json');assert.equal(r.status,400);r=await hook(JSON.stringify({signedPayload:tienda.firmar({signedDate:clock})}));assert.equal(r.status,400,'Firmado, pero no es un aviso');
  r=await hook(tiendaFalsa({ahora,bundle:'com.otra.app'}).aviso({tipo:'TEST'}));assert.equal(r.status,400);
  r=await hook(JSON.stringify({signedPayload:tienda.firmar({notificationType:'DID_RENEW',signedDate:clock,data:{bundleId:'com.otra.app',environment:'Production',signedTransactionInfo:tienda.firmar(compra)}})}));
  assert.equal(r.status,400,'Aviso de otra aplicación');
  r=await hook(JSON.stringify({signedPayload:tienda.firmar({notificationType:'DID_RENEW',signedDate:clock,data:{bundleId:APPLE.bundle,appAppleId:123,environment:'Production',signedTransactionInfo:tienda.firmar(compra)}})}));
  assert.equal(r.status,400,'Con otro número de app');
  assert.deepEqual((await avisar({tipo:'TEST'})).data,{received:true,ignored:true},'El aviso de prueba de App Store Connect');
  assert.deepEqual((await avisar({tipo:'SUBSCRIBED',transacción:tienda.transacción({producto:MES})})).data,{received:true,ignored:true},'Una compra que nadie ha traído desde la app');
  assert.deepEqual((await avisar({tipo:'REFUND',transacción:{...compra,environment:'Sandbox',revocationDate:clock}})).data,{received:true,ignored:true},'Un aviso del entorno de pruebas no toca producción');
  assert.equal(await plus(luis),true);

  // Renovación: otra transacción de la misma suscripción, con la fecha nueva.
  clock+=29*DAY;
  const renovada=tienda.transacción({producto:MES,cuenta:cuenta(luis),original:id,compra:caduca,caduca:caduca+30*DAY});
  r=await avisar({tipo:'DID_RENEW',transacción:renovada,renovación:{}});assert.deepEqual(r.data,{received:true});
  assert.equal((await fila(luis)).until,caduca+30*DAY+BILLING.grace);
  // Repetido: Apple reintenta si no recibe el 200. No cambia nada.
  const repetido=avisoConId({tipo:'DID_RENEW',transacción:renovada,renovación:{}});
  assert.equal((await hook(repetido)).status,200);assert.equal((await hook(repetido)).status,200);assert.equal((await fila(luis)).until,caduca+30*DAY+BILLING.grace);
  // Cancela la renovación: Plus sigue hasta la fecha pagada, ya sin margen.
  clock+=DAY;
  await avisar({tipo:'DID_CHANGE_RENEWAL_STATUS',subtipo:'AUTO_RENEW_DISABLED',transacción:{...renovada,signedDate:clock},renovación:{autoRenewStatus:0}});
  assert.equal((await fila(luis)).until,caduca+30*DAY);assert.equal(await plus(luis),true);
  assert.equal((await store.community.applePurchase(id)).renews,false);
  // Lo que trae después el teléfono, firmado antes que ese aviso, no deshace lo apuntado.
  r=await comprar(renovada,luis);assert.deepEqual([r.status,r.data.until],[200,caduca+30*DAY]);
  // Se arrepiente y la vuelve a activar.
  clock+=DAY;
  await avisar({tipo:'DID_CHANGE_RENEWAL_STATUS',subtipo:'AUTO_RENEW_ENABLED',transacción:{...renovada,signedDate:clock},renovación:{autoRenewStatus:1}});
  assert.equal((await fila(luis)).until,caduca+30*DAY+BILLING.grace);
  // Falla el cobro. Con periodo de gracia, Plus se mantiene hasta que acabe; sin él, hasta la fecha pagada.
  clock=caduca+30*DAY-3600000;
  await avisar({tipo:'DID_FAIL_TO_RENEW',transacción:{...renovada,signedDate:clock},renovación:{isInBillingRetryPeriod:true}});
  assert.equal((await fila(luis)).until,caduca+30*DAY,'Sin periodo de gracia no hay margen');
  clock+=60000;
  await avisar({tipo:'DID_FAIL_TO_RENEW',subtipo:'GRACE_PERIOD',transacción:{...renovada,signedDate:clock},renovación:{isInBillingRetryPeriod:true,gracePeriodExpiresDate:caduca+46*DAY}});
  assert.equal((await fila(luis)).until,caduca+46*DAY);assert.equal((await store.community.applePurchase(id)).state,'gracia');
  clock=caduca+40*DAY;assert.equal(await plus(luis),true,'En el periodo de gracia sigue teniendo Plus');
  // Se acaba el periodo de gracia sin cobrar: fuera.
  await avisar({tipo:'GRACE_PERIOD_EXPIRED',transacción:{...renovada,signedDate:clock},renovación:{isInBillingRetryPeriod:true}});
  assert.equal(await plus(luis),false);assert.equal((await store.community.applePurchase(id)).state,'caducada');
  // Paga por fin: vuelve.
  clock+=DAY;
  const otraVez=tienda.transacción({producto:AÑO,cuenta:cuenta(luis),original:id,compra:clock,caduca:clock+365*DAY});
  await avisar({tipo:'DID_RENEW',subtipo:'BILLING_RECOVERY',transacción:otraVez,renovación:{}});
  assert.equal(await plus(luis),true);assert.equal((await store.community.applePurchase(id)).product,AÑO,'Y queda apuntado el plan nuevo');
  // Devolución: Plus se quita en el momento.
  clock+=DAY;const devuelta={...otraVez,signedDate:clock,revocationDate:clock,revocationReason:0};
  const viejo=avisoConId({tipo:'DID_RENEW',transacción:otraVez,renovación:{}}); // Firmado antes de la devolución.
  clock+=1000;
  await avisar({tipo:'REFUND',transacción:{...devuelta,signedDate:clock}});
  assert.equal(await plus(luis),false);assert.deepEqual([(await fila(luis)).source,(await store.community.applePurchase(id)).state],['apple','devuelta']);
  // Un aviso anterior que llega tarde no lo devuelve.
  assert.deepEqual((await hook(viejo)).data,{received:true,old:true});assert.equal(await plus(luis),false);
  // Tampoco la transacción devuelta que aún guarda el teléfono.
  clock+=1000;r=await comprar({...devuelta,signedDate:clock},luis);assert.deepEqual([r.data.plus,r.data.state],[false,'devuelta']);
  // Apple deshace la devolución: vuelve.
  clock+=1000;await avisar({tipo:'REFUND_REVERSED',transacción:{...otraVez,signedDate:clock},renovación:{}});assert.equal(await plus(luis),true);
  // Caduca del todo.
  clock+=1000;await avisar({tipo:'EXPIRED',subtipo:'VOLUNTARY',transacción:{...otraVez,signedDate:clock},renovación:{autoRenewStatus:0}});assert.equal(await plus(luis),false);

  // ---------- Con una suscripción de la web ----------
  // Ana paga por la web. Si además llega una compra de Apple, la fila de la web no se pisa: guarda su cliente de Stripe.
  const fin=clock+20*DAY,segundos=ms=>Math.floor(ms/1000),deAna={id:'sub_ana',status:'active',customer:'cus_ana',metadata:{player:hashOf(ana)},items:{data:[{current_period_end:segundos(fin)}]}};
  subs.set('sub_ana',deAna);assert.equal(await stripeHook({type:'customer.subscription.updated',data:{object:{id:'sub_ana'}}}),200);
  assert.deepEqual(await fila(ana),{until:segundos(fin)*1000+BILLING.grace,source:'stripe',customer:'cus_ana'});
  r=await post({action:'plan-precios'},ana);assert.deepEqual([r.data.apple.plus,r.data.apple.source],[true,'stripe'],'La app sabe que ya tiene Plus y que viene de la web');
  const deApple=tienda.transacción({producto:AÑO,cuenta:cuenta(ana),caduca:clock+365*DAY});
  r=await comprar(deApple,ana);assert.deepEqual([r.status,r.data.plus,r.data.source],[200,true,'stripe']);
  assert.deepEqual(await fila(ana),{until:segundos(fin)*1000+BILLING.grace,source:'stripe',customer:'cus_ana'},'La de Stripe sigue como estaba');
  assert.equal((await store.community.applePurchase(deApple.originalTransactionId)).player,hashOf(ana),'Pero la compra queda apuntada');
  // Cancela la de la web: manda la de Apple, y el cliente de Stripe no se pierde.
  subs.set('sub_ana',{...deAna,status:'canceled'});assert.equal(await stripeHook({type:'customer.subscription.deleted',data:{object:{id:'sub_ana'}}}),200);
  r=await post({action:'plan-precios'},ana);assert.deepEqual([r.data.apple.plus,r.data.apple.until,r.data.apple.source],[true,clock+365*DAY+BILLING.grace,'apple']);
  assert.equal((await fila(ana)).customer,'cus_ana');assert.equal(await plus(ana),true);assert.equal((await post({action:'suscribirse'},ana)).status,409);
  // Y al revés: con Plus de Apple en vigor, un aviso viejo de Stripe de una suscripción acabada no lo quita.
  assert.equal(await stripeHook({type:'customer.subscription.deleted',data:{object:{id:'sub_ana'}}}),200);assert.equal(await plus(ana),true);
  // Un regalo a mano en vigor tampoco se pisa.
  await store.community.setSubscription(hashOf(noa),clock+90*DAY,'manual');
  await comprar(tienda.transacción({producto:MES,cuenta:cuenta(noa)}),noa);assert.equal((await fila(noa)).source,'manual');

  // ---------- Cuenta borrada ----------
  // Quien borra la cuenta sin cancelar en el iPhone sigue pagando: puede usar la compra con su cuenta nueva.
  const dueña=await plus(eva)?eva:leo,nueva=randomUUID();await post({action:'guardar',state:{v:1,xp:0},delta:0},nueva);
  r=await comprar(suelta,nueva);assert.equal(r.data.code,'otra-cuenta','Mientras la otra cuenta exista, no');
  await store.community.erase(hashOf(dueña),'f'.repeat(64));assert.equal(await fila(dueña),null);
  r=await comprar(suelta,nueva);assert.deepEqual([r.status,r.data.plus,r.data.source],[200,true,'apple']);
  assert.equal((await store.community.applePurchase(suelta.originalTransactionId)).player,hashOf(nueva));

  // ---------- Si el almacén falla (la migración sin aplicar), no se rompe nada más ----------
  const roto=createApi({playedDays:async()=>200,store:{...store,community:{...store.community,async applePurchase(){throw Error('42P01: no existe apple_purchases')}}},persistDays:false,now:ahora,auth,apple,log:()=>{}});
  r=await comprar(tienda.transacción({producto:MES,cuenta:cuenta(luis)}),luis,roto);assert.deepEqual([r.status,r.data.code],[503,'cobro']);
  assert.equal((await hook(avisoConId({tipo:'DID_RENEW',transacción:renovada,renovación:{}}),roto)).status,500,'Con un 500, Apple lo reintenta');
  assert.equal((await post({action:'estado'},luis,roto)).status,200);
  // Casos que mezclan el teléfono, los avisos y la web. Cada caso tiene su propia cuenta.
  const casos=[];
  async function caso(nombre,prueba){
    try{await prueba()}catch(error){casos.push(nombre+': '+error.message)}
  }
  await caso('Apagado conserva el límite anterior de caracteres de progreso',async()=>{
    const result=await post({action:'plan-precios',nota:'ñ'.repeat(61000)},null,apagada);
    assert.equal(result.status,200);
  });
  await caso('No se admiten certificados con bytes sobrantes',()=>{
    const cola=tienda.cadena.map(der=>Buffer.concat([der,Buffer.from([0])]));
    assert.equal(!!apple.verify(tienda.firmar(compra,{certificados:cola})),false);
  });
  await caso('Firma con codificación inválida',()=>assert.equal(!!apple.verify(tienda.firmar(compra)+'!'),false));
  await caso('No se acepta una CA como firmante final',()=>{
    const hoja=tienda.certificado({cn:'Tienda',emisor:'Autoridad de mentira',clave:tienda.claves.hoja,firma:tienda.claves.media,desde:compra.signedDate-DAY,hasta:clock+DAY,ca:true,marca:tienda.MARCA_TIENDA});
    assert.equal(!!apple.verify(tienda.firmar(compra,{certificados:[hoja,...tienda.cadena.slice(1)]})),false);
  });
  await caso('Algoritmo distinto de ES256',()=>{
    const [,body,sig]=tienda.firmar(compra).split('.');
    const head=Buffer.from(JSON.stringify({alg:'ES384',x5c:tienda.cadena.map(cert=>cert.toString('base64'))})).toString('base64url');
    assert.equal(apple.verify([head,body,sig].join('.')),null);
  });
  await caso('Aviso sin número de app en producción',async()=>{
    assert.equal((await hook(tienda.aviso({tipo:'DID_RENEW',transacción:compra}))).status,400);
  });
  await caso('Cuerpo de Apple enorme',async()=>assert.equal((await hook('x'.repeat(70000))).status,413));
  await caso('Sin migración no se ofrece comprar',async()=>assert.equal(!!(await post({action:'plan-precios'},luis,roto)).data.apple,false));
  await caso('Sandbox de revisión reservado a la cuenta de revisión',async()=>{
    const config=appleFromEnv({APPLE_IAP:'1',APPLE_IAP_ENTORNOS:'Production,Sandbox',REVIEW_EMAIL:'revision@example.test',VERCEL_ENV:'production'});
    const review=createApi({store,now:ahora,auth,apple:{...config,verify:apple.verify}});
    const uno=randomUUID();
    assert.equal((await comprar(tienda.transacción({producto:MES,cuenta:cuenta(uno),environment:'Sandbox'}),uno,review)).status,400);
  });
  await caso('Devolución anterior a la primera entrega',async()=>{
    const uno=randomUUID(),tx=tienda.transacción({producto:MES,cuenta:cuenta(uno)});
    clock+=1000;await avisar({tipo:'REFUND',transacción:{...tx,revocationDate:clock,signedDate:clock}});
    assert.equal((await comprar(tx,ana)).status,409);
    assert.equal((await comprar(tx,uno)).data.plus,false);
  });
  await caso('Gracia y reenvío desde el teléfono',async()=>{
    const uno=randomUUID(),tx=tienda.transacción({producto:MES,cuenta:cuenta(uno),compra:clock-30*DAY,caduca:clock});
    await comprar(tx,uno);const hasta=clock+4*DAY;
    await avisar({tipo:'DID_FAIL_TO_RENEW',transacción:tx,renovación:{gracePeriodExpiresDate:hasta,isInBillingRetryPeriod:true}});
    clock+=1000;assert.equal((await comprar({...tx,signedDate:clock},uno)).data.until,hasta);
  });
  await caso('Cambio de plan y devolución del mes anterior',async()=>{
    const uno=randomUUID(),tx=tienda.transacción({producto:MES,cuenta:cuenta(uno)});
    await comprar(tx,uno);clock+=DAY;
    const año=tienda.transacción({producto:AÑO,original:tx.originalTransactionId,caduca:clock+180*DAY});
    await avisar({tipo:'DID_RENEW',transacción:año,renovación:{}});
    clock+=1000;await avisar({tipo:'REFUND',transacción:{...tx,revocationDate:clock,signedDate:clock}});
    assert.equal((await fila(uno)).until,año.expiresDate+BILLING.grace);
  });
  await caso('Aviso con renovación de otra compra',async()=>{
    const uno=randomUUID(),tx=tienda.transacción({producto:MES,cuenta:cuenta(uno)});
    await comprar(tx,uno);
    const mal=await avisar({tipo:'DID_FAIL_TO_RENEW',transacción:tx,renovación:{originalTransactionId:'999',gracePeriodExpiresDate:clock+100*DAY}});
    assert.equal(mal.status,400);
  });
  await caso('Reenvío de la misma compra durante el margen de renovación',async()=>{
    const uno=randomUUID(),tx=tienda.transacción({producto:MES,cuenta:cuenta(uno),caduca:clock+1000});
    await comprar(tx,uno);clock+=2000;
    assert.equal((await comprar(tx,uno)).data.plus,true);
  });
  await caso('Caducidad natural de Stripe sin otro aviso',async()=>{
    const uno=randomUUID();await post({action:'guardar',state:{v:1,xp:0},delta:0},uno);
    await store.community.setSubscription(hashOf(uno),clock+1000,'stripe','sub','cliente');
    await comprar(tienda.transacción({producto:MES,cuenta:cuenta(uno)}),uno);clock+=2000;
    assert.equal(await plus(uno),true);
    assert.equal((await post({action:'suscribirse'},uno)).status,409);
  });
  await caso('Aviso Stripe con Apple apagado',async()=>{
    const uno=randomUUID(),tx=tienda.transacción({producto:MES,cuenta:cuenta(uno)});
    await comprar(tx,uno);
    subs.set('sub_vieja',{...deAna,id:'sub_vieja',status:'canceled',metadata:{player:hashOf(uno)}});
    const sinApple=createApi({store,auth,now:ahora,stripe});
    await stripeHook({type:'customer.subscription.deleted',data:{object:{id:'sub_vieja'}}},sinApple);
    assert.equal((await fila(uno)).source,'apple');
  });
  await caso('Página de pago abierta al iniciar una compra de Apple',async()=>{
    const uno=randomUUID(),expiradas=[];
    const pasarela=createStripe({secret:SECRET,webhookSecret:WHSEC,price:'price_prueba',priceYear:'price_anual',fetch:async (url,init)=>{
      const ruta=new URL(url).pathname;
      if(ruta==='/v1/checkout/sessions'&&init.method==='GET')return Response.json({data:[{id:'cs_test',client_reference_id:hashOf(uno)},{id:'cs_ajena',client_reference_id:hashOf(ana)}]});
      if(ruta.endsWith('/expire'))expiradas.push(ruta);
      return Response.json(init.method==='GET'?{data:[]}:{url:'https://checkout.stripe.test/pagar'});
    }});
    const otraApi=createApi({store,auth,now:ahora,stripe:pasarela,...venta,apple});
    // Preguntar los precios no cierra nada. Preparar la compra cierra solo las páginas de pago de esa cuenta, y se puede repetir.
    await post({action:'plan-precios'},uno,otraApi);assert.deepEqual(expiradas,[]);
    for(let vez=0;vez<2;vez++)assert.equal((await post({action:'plan-precios',prepararApple:cuenta(uno)},uno,otraApi)).status,200);
    assert.deepEqual([...new Set(expiradas)],['/v1/checkout/sessions/cs_test/expire']);
    // Volver atrás en la página de Stripe y elegir otro plan enseguida también se puede.
    for(let vez=0;vez<2;vez++)assert.equal((await post({action:'suscribirse',acepto:true},uno,otraApi)).status,200);
    const caída=createStripe({secret:SECRET,price:'price_prueba',fetch:async url=>url.includes('/prices/')?Response.json({unit_amount:199,currency:'eur'}):Response.json({},{status:500})});
    assert.equal((await post({action:'plan-precios',prepararApple:cuenta(uno)},uno,createApi({store,auth,now:ahora,stripe:caída,apple,log(){}}))).status,503,'Sin poder cerrarlas, la app no cobra');
  });
  await caso('Borrar la cuenta avisa de Apple aunque mande la suscripción de la web',async()=>{
    const uno=randomUUID();
    await store.community.setSubscription(hashOf(uno),clock+DAY,'stripe','sub','cus_doble');
    await comprar(tienda.transacción({producto:MES,cuenta:cuenta(uno)}),uno);
    const ver=async()=>(await(await api.handle(new Request('http://interno/api/auth/borrar',{method:'POST',headers:{'Content-Type':'application/json',cookie:'faraday_sesion='+uno},body:'{"preview":true}'}))).json()).subscription;
    assert.equal((await ver())?.manage,APPLE.manage,'Con las dos en vigor');
    await store.community.setSubscription(hashOf(uno),clock-1,'stripe','sub','cus_doble');
    assert.equal((await ver())?.manage,APPLE.manage,'Con la de la web caducada');
  });
  await caso('Aviso de Stripe antiguo tras una renovación web',async()=>{
    const uno=randomUUID();
    await store.community.setSubscription(hashOf(uno),clock+DAY,'stripe','sub_actual','cliente');
    subs.set('sub_previa',{...deAna,id:'sub_previa',status:'canceled',metadata:{player:hashOf(uno)}});
    await stripeHook({type:'customer.subscription.deleted',data:{object:{id:'sub_previa'}}});
    assert.equal((await fila(uno)).until,clock+DAY);
  });
  await caso('Aviso repetido tras caducar durante el margen',async()=>{
    const uno=randomUUID(),tx=tienda.transacción({producto:MES,cuenta:cuenta(uno),caduca:clock+1000});
    await comprar(tx,uno);
    const aviso=avisoConId({tipo:'DID_RENEW',transacción:tx,renovación:{}});
    await hook(aviso);clock+=2000;await hook(aviso);
    assert.equal((await fila(uno)).until,tx.expiresDate+BILLING.grace);
  });
  await caso('Restaurar antes de recibir una gracia firmada antes',async()=>{
    const uno=randomUUID(),tx=tienda.transacción({producto:MES,cuenta:cuenta(uno),compra:clock-30*DAY,caduca:clock});
    const hasta=clock+2*DAY,aviso=avisoConId({tipo:'DID_FAIL_TO_RENEW',transacción:tx,renovación:{gracePeriodExpiresDate:hasta,isInBillingRetryPeriod:true}});
    clock+=1000;await comprar({...tx,signedDate:clock},uno);await hook(aviso);
    assert.equal((await fila(uno)).until,hasta);
  });
  await caso('Solo la cuenta de revisión puede usar Sandbox y sin día extra',async()=>{
    const uno=randomUUID(),email=uno.slice(0,8)+'@example.test';
    const config=appleFromEnv({APPLE_IAP:'1',APPLE_IAP_ENTORNOS:'Production,Sandbox',REVIEW_EMAIL:email});
    const review=createApi({store,now:ahora,auth,apple:{...config,verify:apple.verify}});
    const tx=tienda.transacción({producto:MES,cuenta:cuenta(uno),environment:'Sandbox',caduca:clock+300000});
    assert.equal((await comprar(tx,uno,review)).data.until,tx.expiresDate);
    assert.equal((await comprar({...tx,environment:'Production'},uno,review)).status,400);
  });
  assert.deepEqual(casos,[]);
}finally{fs.rmSync(directory,{recursive:true,force:true})}

// ---------- Supabase: lo que se pide a la tabla ----------
{
  const calls=[];let answer=()=>Response.json([]);
  const supabase=supabaseStore({url:'https://ejemplo.supabase.co',key:'sb_secret_prueba',fetch:async(url,init={})=>{
    const target=new URL(url);calls.push({method:init.method||'GET',path:target.pathname,query:Object.fromEntries(target.searchParams),body:init.body?JSON.parse(init.body):null,prefer:init.headers?.Prefer});return answer()}}).community;
  const row={id:'2000000000000001',player:'a'.repeat(64),product:MES,environment:'Production',until:clock,signedAt:clock-1000,purchasedAt:clock-2000,expiresAt:clock,version:2,released:false,notified:false,state:'activa',renews:true},enTabla={original_id:row.id,player_hash:row.player,product:MES,environment:'Production',until:new Date(clock).toISOString(),signed_at:new Date(clock-1000).toISOString(),purchased_at:new Date(clock-2000).toISOString(),expires_at:new Date(clock).toISOString(),version:2,released:false,notified:false,state:'activa',renews:true};
  assert.equal(await supabase.applePurchase(row.id),null);assert.deepEqual([calls.at(-1).path,calls.at(-1).query.original_id],['/rest/v1/apple_purchases','eq.'+row.id]);
  answer=()=>Response.json([enTabla]);assert.deepEqual(await supabase.applePurchase(row.id),row);assert.deepEqual(await supabase.applePurchasesOf(row.player),[row]);assert.equal(calls.at(-1).query.player_hash,'eq.'+row.player);
  answer=()=>new Response(null,{status:201});assert.equal(await supabase.applePurchaseAdd(row),true);assert.deepEqual([calls.at(-1).method,calls.at(-1).body],['POST',enTabla]);
  answer=()=>Response.json({code:'23505'},{status:409});assert.equal(await supabase.applePurchaseAdd(row),false,'Ya apuntada: la clave primaria la rechaza');
  answer=()=>Response.json({message:'no existe'},{status:404});await assert.rejects(supabase.applePurchaseAdd(row),/Supabase respondió 404/);
  // Cambiar: solo si sigue siendo de quien era y lo apuntado no es más nuevo. Lo decide el filtro, en una sola petición.
  answer=()=>Response.json([enTabla]);assert.equal(await supabase.applePurchaseSet(row),true);
  assert.deepEqual([calls.at(-1).method,calls.at(-1).query,calls.at(-1).prefer],['PATCH',{original_id:'eq.'+row.id,player_hash:'eq.'+row.player,version:'eq.1'},'return=representation']);
  answer=()=>Response.json([]);assert.equal(await supabase.applePurchaseSet(row,{owner:null}),false);assert.equal(calls.at(-1).query.player_hash,'is.null','Una compra sin dueño');
}

// ---------- Apagado y sin la migración: pagar, gestionar, renovar, cancelar y borrar la cuenta van como antes ----------
// Una base de datos que solo conoce lo que ya hay hoy: pedirle la tabla, una columna o una función nuevas da error, como Supabase.
{
  const COLUMNAS=['player_hash','until','source','ref','customer','created_at','updated_at'],filas=new Map(),errores=[],pasarela=new Map(),quitadas=[];
  const base=async(url,init={})=>{
    const target=new URL(url),tabla=target.pathname.split('/rest/v1/')[1],body=init.body?JSON.parse(init.body):null;
    if(/apple/i.test(tabla)||tabla.startsWith('rpc/')&&!['rpc/account_erase','rpc/player_taken'].includes(tabla)){errores.push(tabla);return Response.json({code:'PGRST205'},{status:404})}
    if(tabla==='rpc/account_erase'){
      const uno=filas.get(body.p_player),resumen={coins:0,units:0,listings:0,leagues:0,friends:0,subscription:uno?{source:uno.source,until:uno.until,customer:uno.customer,ref:uno.ref}:null};
      if(!body.p_dry)filas.delete(body.p_player);return Response.json({...resumen,...(!body.p_dry&&{erased:true})});
    }
    if(tabla!=='subscriptions')return Response.json([]);
    for(const columna of [...(target.searchParams.get('select')||'').split(',').filter(Boolean),...Object.keys(body||{})])if(!COLUMNAS.includes(columna)){errores.push(columna);return Response.json({code:'42703'},{status:400})}
    if(init.method==='POST'){filas.set(body.player_hash,{...body});return new Response(null,{status:201})}
    const uno=filas.get(target.searchParams.get('player_hash').slice(3));return Response.json(uno?[uno]:[]);
  };
  const web=createStripe({secret:SECRET,webhookSecret:WHSEC,price:'price_prueba',priceYear:'price_anual',now:ahora,fetch:async(url,init)=>{
    const ruta=new URL(url).pathname,id=ruta.split('/').pop();
    if(ruta.includes('/prices/'))return Response.json({unit_amount:199,currency:'eur',recurring:{interval:'month'}});
    if(ruta.endsWith('/sessions')&&init.method==='POST')return Response.json({url:'https://stripe.test/'+(ruta.includes('portal')?'portal':'pagar')});
    if(['/v1/subscriptions','/v1/subscriptions/search'].includes(ruta))return Response.json({data:[...pasarela.values()]});
    if(!pasarela.has(id))return Response.json({data:[]});
    if(init.method==='DELETE'){pasarela.get(id).status='canceled';quitadas.push(id)}
    return Response.json(pasarela.get(id));
  }});
  const uno=randomUUID(),yo=hashOf(uno),hoy=createApi({store:supabaseStore({url:'https://ejemplo.supabase.co',key:'k',fetch:base}),persistDays:false,playedDays:async()=>0,now:ahora,auth:{...auth,async remove(){}},stripe:web,...venta,apple:appleFromEnv({}),log(){}});
  const avisa=async(status,fin)=>{pasarela.set('sub_hoy',{id:'sub_hoy',status,customer:'cus_hoy',metadata:{player:yo},items:{data:[{current_period_end:Math.floor(fin/1000)}]}});assert.equal(await stripeHook({type:'customer.subscription.updated',data:{object:{id:'sub_hoy'}}},hoy),200)};
  const pide=async action=>{const r=await post({action,acepto:true},uno,hoy);return [r.status,r.data.url||r.data.code]},hasta=()=>Date.parse(filas.get(yo).until);
  assert.deepEqual(await pide('gestionar-suscripcion'),[409,'sin-suscripcion']);
  for(let vez=0;vez<2;vez++)assert.deepEqual(await pide('suscribirse'),[200,'https://stripe.test/pagar'],'Se puede abrir la página de pago las veces que haga falta');
  const segundo=ms=>Math.floor(ms/1000)*1000;
  await avisa('active',clock+30*DAY);assert.equal(hasta(),segundo(clock+30*DAY)+BILLING.grace);assert.deepEqual(await pide('suscribirse'),[409,'activa']);
  assert.deepEqual(await pide('gestionar-suscripcion'),[200,'https://stripe.test/portal']);
  await avisa('active',clock+60*DAY);assert.equal(hasta(),segundo(clock+60*DAY)+BILLING.grace,'Renovada');
  await avisa('canceled',clock+60*DAY);assert.equal(hasta(),clock,'Cancelada o devuelta: deja de valer');assert.equal(filas.get(yo).source,'stripe');
  assert.deepEqual(await pide('suscribirse'),[200,'https://stripe.test/pagar']);
  await avisa('active',clock+30*DAY);
  const borrar=async cuerpo=>(await(await hoy.handle(new Request('http://interno/api/auth/borrar',{method:'POST',headers:{'Content-Type':'application/json',cookie:'faraday_sesion='+uno},body:JSON.stringify(cuerpo)}))).json());
  assert.deepEqual((await borrar({preview:true})).subscription,{source:'stripe',until:filas.get(yo).until,manage:null});
  assert.equal((await borrar({confirm:'BORRAR'})).erased,true);assert.deepEqual([quitadas,filas.size],[['sub_hoy'],0]);
  assert.equal('apple' in (await post({action:'plan-precios'},uno,hoy)).data,false);assert.equal((await hook('{}',hoy)).status,503);
  assert.deepEqual(errores,[],'No se ha pedido nada de la migración de Apple');
}

// ---------- La migración: una tabla sin permisos públicos, con los del servidor ----------
{
  const sql=fs.readFileSync(new URL('../supabase/migrations/20261231100000_compras_de_apple.sql',import.meta.url),'utf8');
  for(const trozo of ['create table public.apple_purchases','original_id text primary key','alter table public.apple_purchases enable row level security',
    'revoke all on table public.apple_purchases from public, anon, authenticated','grant select, insert, update on table public.apple_purchases to service_role','after delete on public.subscriptions'])assert.ok(sql.includes(trozo),trozo);
  // Lo que hace Stripe no pasa por nada de Apple: ni columnas nuevas en subscriptions ni disparadores al escribir en ella.
  assert.ok(!/alter table public\.subscriptions|(?:insert|update)[a-z ]* on public\.subscriptions\b/i.test(sql));
}

// ---------- La pantalla de la app (dist/app-ios-plus.js): viaja solo en la app y no hace nada hasta que el servidor enciende ----------
{
  const {PROPIOS}=await import('../scripts/ios/preparar-web.mjs'),preparar=fs.readFileSync(new URL('../scripts/ios/preparar-web.mjs',import.meta.url),'utf8');
  const guion=fs.readFileSync(new URL('../dist/app-ios-plus.js',import.meta.url),'utf8');
  assert.ok(PROPIOS.includes('app-ios-plus.js'));
  assert.ok(preparar.indexOf('app-ios-plus.js" defer')<preparar.indexOf('app-ios-pantallas.js" defer'),'app-ios-pantallas.js sigue siendo el último');
  assert.ok(!fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8').includes('app-ios-plus'),'la web no lo carga');
  assert.ok(guion.includes('if(!oferta?.enabled)return apagar();'),'el interruptor que vigila scripts/ios/textos.mjs');
  assert.ok(!/env\(safe-area|tarjeta|paypal|bizum/i.test(guion),'ni zonas sin --sat/--sab ni otras formas de pago');
  // La carga de verdad, con una página y un teléfono de pega: qué pide y qué toca.
  const vm=await import('node:vm');
  async function cargar(apple){
    const hecho={productos:[],vigentes:0,registrado:[],estilo:0,escucha:[]};
    const página={readyState:'complete',head:{append:()=>{hecho.estilo++}},body:{append(){}},addEventListener(){},dispatchEvent(){},getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],createElement:()=>({})};
    const mundo={document:página,AbortSignal,FaradayApp:{ios:true},Momentos:{registrar:(nombre,uno)=>hecho.registrado.push([nombre,uno.familia,typeof uno.limite])},
      Capacitor:{Plugins:{Compras:{productos:async({ids})=>{hecho.productos.push([...ids]);return {productos:ids.map(id=>({id,nombre:id,precio:'1,99 €',importe:1.99,moneda:'EUR',cada:1,unidad:'mes'}))}},
        vigentes:async()=>{hecho.vigentes++;return {transacciones:[]}},addListener:nombre=>hecho.escucha.push(nombre)}}},
      fetch:async(ruta,{body})=>{assert.equal(ruta,'/api/progreso');assert.equal(JSON.parse(body).action,'plan-precios');return {status:200,json:async()=>({enabled:true,...(apple&&{apple})})}}};
    mundo.window=mundo;vm.runInNewContext(guion,mundo);
    for(let i=0;i<20;i++)await new Promise(setImmediate);
    return {hecho,app:mundo.PlusApp};
  }
  // Puente de StoreKit y diálogos. Simula peticiones fallidas y cambios de sesión mientras la hoja está visible.
  const pausa=async()=>{for(let n=0;n<12;n++)await new Promise(setImmediate)};
  async function teléfono(unidadAnual='anio'){
    const eventos={},diálogos=[],hecho={compras:0,fin:[],envíos:0,estado:200,plan:200,cuenta:'cuenta',plus:false};
    const doc={readyState:'complete',head:{append(){}},body:{append:uno=>diálogos.push(uno)},addEventListener:(k,f)=>eventos[k]=f,
      dispatchEvent(){},querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>null,createElement:()=>({
        eventos:{},setAttribute(){},removeAttribute(){},querySelector:()=>({focus(){}}),addEventListener(k,f){this.eventos[k]=f},
        showModal(){this.open=true},close(){this.open=false;this.eventos.close?.()}
      })};
    const tienda={addListener:(k,f)=>eventos[k]=f,vigentes:async()=>({transacciones:hecho.vigentes||[]}),
      productos:async()=>({productos:[{id:MES,precio:'1,99 €',cada:1,unidad:'mes'},{id:AÑO,precio:'9,99 €',cada:1,unidad:unidadAnual}]}),
      terminar:async ({id})=>hecho.fin.push(id),comprar:async()=>{hecho.compras++;return {estado:'comprada',transaccion:{id:'1',jws:'uno'}}}};
    const mundo={document:doc,AbortSignal,CustomEvent:class{},FaradayApp:{ios:true},Progress:{plus:()=>!!hecho.actualizado,syncItems:async()=>{hecho.actualizado=true}},Capacitor:{Plugins:{Compras:tienda}},
      Momentos:{registrar:(k,obj)=>hecho.momento=obj,libre:()=>true,estado:()=>({ultimos:{},anuncios7:{veces:4,segundos:65}})},
      fetch:async(ruta,{body})=>{
        if(JSON.parse(body).action==='apple-compra'){
          hecho.envíos++;return {status:hecho.estado,json:async()=>({plus:true,source:'apple'})};
        }
        return {status:hecho.plan,json:async()=>({apple:{enabled:true,products:APPLE.products,account:hecho.cuenta,plus:hecho.plus,source:hecho.plus?'stripe':null}})};
      }};
    mundo.window=mundo;vm.runInNewContext(guion,mundo);await pausa();
    return Object.assign(hecho,{eventos,diálogos,async abrir(){mundo.PlusApp.abrir();await pausa()},
      async pulsar(){diálogos[0].eventos.click({target:{closest:()=>({dataset:{plusApp:'comprar'}})}});await pausa()}});
  }
  const errores=[];
  for(const status of [400,409,503]){
    const t=await teléfono();t.estado=status;await t.eventos.cambio({id:'1',jws:'uno'});
    if(t.fin.length)errores.push('termina con '+status);
    if(status===503){
      t.estado=200;t.vigentes=[{id:'1',jws:'uno'}];t.eventos['faraday:red']({detail:{conectada:true}});await pausa();
      if(t.fin.length!==1)errores.push('no recupera al volver la conexión');
    }
  }
  for(const cambio of [{plan:503},{cuenta:'otra'},{cuenta:null},{plus:true}]){
    const t=await teléfono();await t.abrir();Object.assign(t,cambio);await t.pulsar();
    if(t.compras)errores.push('cobra con '+JSON.stringify(cambio));
  }
  {
    const t=await teléfono();await t.abrir();await t.pulsar();
    assert.deepEqual([t.compras,t.envíos,t.fin],[1,1,['1']]);
    const html=t.diálogos[0].innerHTML;assert.match(html,/Gestionar la suscripción/);
  }
  {
    const t=await teléfono();const resultado=t.momento.mostrar({modo:'daily'}),hoja=t.diálogos[0];
    const clic=detail=>hoja.eventos.click({detail,target:{closest:()=>({dataset:{hoja:'gratis'}})},preventDefault(){},stopPropagation(){}});
    clic(1);if(!hoja.open)errores.push('doble toque');
    clic(0);assert.equal(hoja.open,false);assert.equal(await resultado,'no');
    const otra=t.momento.mostrar({modo:'daily'});clic(1);assert.equal(hoja.open,true);
    await new Promise(listo=>setTimeout(listo,450));clic(1);assert.equal(hoja.open,false,'Pasados 0,4 s el dedo ya cuenta');assert.equal(await otra,'no');
  }
  {
    const t=await teléfono();const resultado=t.momento.mostrar({modo:'daily'});t.diálogos[0].close();
    if(await resultado!=='no')errores.push('atrás no cuenta para el descanso');
  }
  {
    const t=await teléfono();await t.abrir();t.vigentes=[{id:'10',producto:MES,jws:'otra'}];t.estado=409;await t.pulsar();
    if(t.compras)errores.push('permite otro cobro sobre la suscripción activa en el mismo Apple ID');
  }
  {
    const t=await teléfono();t.estado=503;await t.eventos.cambio({id:'11',jws:'devuelta',devuelta:true});
    t.estado=200;t.eventos['faraday:red']({detail:{conectada:true}});await pausa();
    if(t.fin.length!==1)errores.push('pierde una devolución recibida sin red');
  }
  {
    const t=await teléfono('mes');await t.abrir();
    if(t.diálogos[0].innerHTML.includes('9,99 €'))errores.push('muestra como anual una renovación mensual');
  }
  {
    const t=await teléfono();t.estado=503;await t.eventos.cambio({id:'12',jws:'pago'});
    t.estado=200;t.plus=true;t.eventos['faraday:red']({detail:{conectada:true}});await pausa();
    if(!t.actualizado)errores.push('tras perder la respuesta del pago el juego conserva el plan gratis');
  }
  assert.deepEqual(errores,[]);
  const apagada=await cargar(null);
  assert.deepEqual([apagada.app.encendido,apagada.hecho],[false,{productos:[],vigentes:0,registrado:[],estilo:0,escucha:[]}]);
  assert.equal(apagada.app.abrir(),undefined);
  const encendida=await cargar({enabled:true,products:{...APPLE.products},manage:APPLE.manage});
  assert.deepEqual([encendida.app.encendido,encendida.hecho],[true,{productos:[[MES,AÑO]],vigentes:1,registrado:[['plus','plus','function']],estilo:1,escucha:['cambio']}]);
  // Fuera de la app (sin FaradayApp) el archivo no deja ni rastro.
  const web={document:{},fetch:()=>assert.fail('no pide nada')};web.window=web;vm.runInNewContext(guion,web);assert.equal(web.PlusApp,undefined);
}

console.log('OK: compras de Apple: firma y cadena de certificados, interruptor, compra, repetida, otra cuenta, otra app, entorno de pruebas, caducada, avisos (renovación, cancelación, periodo de gracia, devolución, desorden), convivencia con Stripe, cuenta borrada, almacén y pantalla de la app apagada y encendida.');
