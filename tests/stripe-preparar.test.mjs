// Prueba scripts/stripe-preparar.mjs y el Stripe simulado (scripts/stripe/simulado.mjs): preparar, repetir sin duplicar,
// arreglar, no tocar nada en real sin confirmar, no enseñar la clave y comprobar. Sin red.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createStripe,PLUS_PRICES,STRIPE_EVENTS,STRIPE_VERSION} from '../lib/stripe.mjs';
import {preparar,comprobar,opciones,modeOf,webOf,cliente,LOOKUP} from '../scripts/stripe-preparar.mjs';
import {createSimulado} from '../scripts/stripe/simulado.mjs';

const WEB='https://juego.example.test',HOOK=WEB+'/api/stripe',DAY=86400000,TEST='sk_test_ClaveDePrueba123',LIVE='rk_live_ClaveDeMentira456';
const web405=async()=>new Response('',{status:405}),writes=falso=>falso.llamadas.filter(call=>call.method!=='GET').length;
function mundo(clave=TEST,extra={}){
  const falso=createSimulado({clave,now:()=>Date.parse('2026-12-30T10:00:00Z'),...extra}),lines=[];
  const base={clave,web:WEB,fetch:falso.fetch,fetchWeb:web405,decir:line=>lines.push(line)};
  return {falso,lines,said:()=>lines.join('\n'),run:more=>preparar({...base,...more}),check:more=>comprobar({...base,...more})};
}
const post=async(falso,path,params,method='POST')=>{const response=await falso.fetch('https://api.stripe.com/v1'+path,{method,headers:{Authorization:'Bearer '+falso.clave,'Content-Type':'application/x-www-form-urlencoded'},body:method==='POST'?new URLSearchParams(params).toString():undefined});return {status:response.status,data:await response.json()}};

// Primera pasada: lo crea todo, con la versión fijada y los avisos que atiende el servidor.
{
  const {falso,said,run,check}=mundo(),first=await run();
  assert.deepEqual([first.hecho,first.creados],[true,5]);assert.match(said(),/PRUEBAS/);assert.match(said(),/No los pongas en Vercel/);
  assert.ok(falso.llamadas.every(call=>call.version===STRIPE_VERSION));
  const prices=falso.ver('price');assert.equal(prices.length,2);
  for(const plan of ['month','year']){
    const price=falso.ver('price',first.precios[plan]);
    assert.deepEqual([price.unit_amount,price.currency,price.recurring.interval,price.tax_behavior,price.lookup_key],[PLUS_PRICES[plan].amount,'eur',plan,'inclusive',LOOKUP[plan]]);
  }
  const [hook]=falso.ver('webhook_endpoint');assert.deepEqual([hook.url,hook.enabled_events,hook.api_version],[HOOK,[...STRIPE_EVENTS],STRIPE_VERSION]);
  assert.equal(first.secreto,falso.secreto(hook.id));for(const value of [first.precios.month,first.precios.year,first.secreto])assert.ok(said().includes(value));
  assert.ok(!said().includes(TEST),'La clave no se enseña');

  // Segunda pasada: ni una escritura. El secreto ya no se puede enseñar y se dice cómo rehacerlo.
  const before=writes(falso),again=await run();
  assert.deepEqual([writes(falso)-before,again.creados,again.cambios,again.secreto],[0,0,0,null]);assert.deepEqual(again.precios,first.precios);assert.match(said(),/--rehacer-avisos/);

  // Todo bien: nada impide cobrar y lo que no da la API se dice. Solo lee.
  const seen=writes(falso),list=await check();assert.equal(writes(falso),seen);
  assert.deepEqual(list.filter(item=>item.estado==='mal'),[]);assert.ok(list.some(item=>item.estado==='no se sabe'&&/renovación/.test(item.texto)));

  // El servidor encuentra ese portal, no el predeterminado, y manda la versión fijada.
  const server=createStripe({secret:TEST,webhookSecret:first.secreto,price:first.precios.month,priceYear:first.precios.year,fetch:falso.fetch,now:falso.ahora});
  assert.deepEqual([await server.priceInfo('month'),await server.priceInfo('year')],[{...PLUS_PRICES.month},{...PLUS_PRICES.year}]);
  const player='a'.repeat(64);await server.checkout({player,email:'jugador@example.test',origin:WEB,plan:'year'});
  const paid=falso.pagar(falso.ver('checkout.session')[0].id);
  await server.portal({customer:paid.customer,origin:WEB});await server.portal({customer:paid.customer,origin:WEB});
  assert.equal(falso.ver('billing_portal.session')[0].configuration,falso.ver('billing_portal.configuration').find(item=>item.metadata.faraday).id);
  assert.equal(falso.llamadas.at(-1).version,STRIPE_VERSION);
  // Los campos de esta versión: el final del periodo va en el artículo, y la suscripción de la factura, en `parent`.
  const sub=falso.ver('subscription',paid.subscription);assert.equal(sub.current_period_end,undefined);
  assert.deepEqual(await server.subscription(paid.subscription),{id:sub.id,player,customer:paid.customer,status:'active',periodEnd:Date.parse('2027-12-30T10:00:00Z'),
    plan:'year',amount:999,currency:'eur',start:falso.ahora(),ending:false,asked:true,invoice:falso.ver('subscription')[0].latest_invoice,withdrawn:null,pending:false,returned:null,sent:{alta:null,renovacion:null,desistimiento:null}});
  assert.equal(falso.ver('invoice',paid.invoice).subscription,undefined);
  const sent=[];await falso.entregar(async(url,{raw,headers})=>{const event=server.verify(raw,headers['Stripe-Signature']);assert.ok(event,'Firma buena');sent.push([url,event.type]);return {status:200}});
  assert.deepEqual(sent,[[HOOK,'customer.subscription.created'],[HOOK,'invoice.paid'],[HOOK,'customer.subscription.updated'],[HOOK,'checkout.session.completed']]);

  // Cambio de dominio: se edita el mismo destino y conserva el secreto.
  const moved=await run({web:'https://nuevo.example.test'}),hooks=falso.ver('webhook_endpoint');
  assert.deepEqual([moved.creados,moved.secreto,hooks.length,hooks[0].id,hooks[0].url],[0,null,1,hook.id,'https://nuevo.example.test/api/stripe']);
  assert.equal(falso.ver('billing_portal.configuration').find(item=>item.metadata.faraday).default_return_url,'https://nuevo.example.test/');

  // Secreto perdido: destino nuevo, uno solo, con otro secreto.
  const redone=await run({web:'https://nuevo.example.test',rehacer:true}),now=falso.ver('webhook_endpoint');
  assert.deepEqual([now.length,redone.secreto===first.secreto,redone.secreto],[1,false,falso.secreto(now[0].id)]);
}

// Lo parecido pero distinto.
{
  const {falso,said,run}=mundo(),first=await run(),old=first.precios.month,[hook]=falso.ver('webhook_endpoint');
  // Un precio con otro importe: otro nuevo con el mismo nombre fijo. El viejo sigue activo para quien ya paga.
  await post(falso,'/prices/'+old,{lookup_key:''});
  const wrong=(await post(falso,'/prices',{product:falso.ver('product')[0].id,currency:'eur',unit_amount:'299','recurring[interval]':'month',tax_behavior:'inclusive',lookup_key:LOOKUP.month})).data;
  await post(falso,'/webhook_endpoints/'+hook.id,{'enabled_events[0]':'invoice.paid','enabled_events[1]':'charge.refunded',disabled:'true'});
  const portal=falso.ver('billing_portal.configuration').find(item=>item.metadata.faraday);await post(falso,'/billing_portal/configurations/'+portal.id,{'features[subscription_cancel][enabled]':'false'});
  const second=await run();
  assert.equal(second.creados,1);assert.notEqual(second.precios.month,wrong.id);assert.equal(second.precios.year,first.precios.year);
  assert.deepEqual([falso.ver('price',wrong.id).active,falso.ver('price',wrong.id).lookup_key,falso.ver('price',second.precios.month).unit_amount],[true,null,199]);assert.match(said(),/2,99 EUR y debe costar 1,99 €/);
  const fixed=falso.ver('webhook_endpoint')[0];assert.deepEqual([fixed.id,fixed.status,fixed.enabled_events],[hook.id,'enabled',[...STRIPE_EVENTS]]);
  assert.equal(falso.ver('billing_portal.configuration',portal.id).features.subscription_cancel.enabled,true);
  const count=writes(falso);await run();assert.equal(writes(falso),count,'Arreglado, no se vuelve a tocar');
}
{
  // Hecho a mano en el panel: se aprovecha el producto y el precio que vale, sin duplicar.
  const {falso,run}=mundo(),product=(await post(falso,'/products',{name:'Faraday Plus'})).data,price=(await post(falso,'/prices',{product:product.id,currency:'eur',unit_amount:'199','recurring[interval]':'month',tax_behavior:'inclusive'})).data;
  const loose=(await post(falso,'/prices',{product:product.id,currency:'eur',unit_amount:'999','recurring[interval]':'year',lookup_key:LOOKUP.year})).data;
  const done=await run();assert.deepEqual([falso.ver('product').length,done.precios],[1,{month:price.id,year:loose.id}]);assert.equal(falso.ver('price',loose.id).tax_behavior,'inclusive','Sin decidir se puede arreglar');
}
{
  // Un destino que no es nuestro no se toca: se para antes de escribir nada.
  const {falso,run}=mundo();await post(falso,'/webhook_endpoints',{url:'https://otra.example.test/api/stripe','enabled_events[0]':'invoice.paid'});
  const before=writes(falso);await assert.rejects(run(),/no creó este guion/);assert.equal(writes(falso),before);
  assert.equal((await run({nuevo:true})).creados,5);assert.equal(falso.ver('webhook_endpoint').length,2);
  // Si la web redirige, tampoco.
  const count=writes(falso);
  await assert.rejects(run({fetchWeb:async()=>new Response(null,{status:308,headers:{location:'https://www.example.test/api/stripe'}})}),/redirige a https:\/\/www\.example\.test/);assert.equal(writes(falso),count);
}
{
  // Web de este ordenador, en pruebas: producto, precios y portal, sin destino de avisos.
  const {falso,run}=mundo(),done=await run({web:'http://localhost:4450',fetchWeb:()=>assert.fail('No se visita')});
  assert.deepEqual([done.creados,done.secreto,falso.ver('webhook_endpoint').length],[4,null,0]);
}

// En real: enseña lo que hará y no escribe nada sin la palabra.
{
  const {falso,said,run,check}=mundo(LIVE);let asked=0;
  const no=await run({confirmar:async()=>{asked++;return false}});assert.deepEqual([no.hecho,asked,writes(falso)],[false,1,0]);assert.match(said(),/REAL: DINERO DE VERDAD/);assert.match(said(),/Crear el producto/);
  assert.equal((await run()).hecho,false,'Sin quien confirme, no');assert.equal(writes(falso),0);
  const yes=await run({confirmar:async()=>true});assert.deepEqual([yes.hecho,falso.ver('product')[0].livemode],[true,true]);
  await run({confirmar:async()=>assert.fail('Sin cambios no se pregunta')});
  for(const web of ['http://juego.example.test','https://localhost','https://127.0.0.1','https://192.168.1.4'])await assert.rejects(run({web}),/clave REAL/);
  assert.deepEqual((await check()).filter(item=>item.estado==='mal'),[]);
}

// La clave no se filtra: ni en los errores de Stripe, ni en los de la red, ni por la línea de órdenes.
{
  const {lines,run}=mundo();
  for(const request of [async()=>{throw Error('fallo con '+TEST)},async()=>Response.json({error:{message:`Invalid API Key provided: ${TEST}`}},{status:401}),async()=>Response.json({error:{message:`algo con ${TEST} y sk_test_****a123`}},{status:400})])
    await assert.rejects(run({fetch:request}),error=>!/ClaveDePrueba|sk_test/.test(error.message+error.stack+lines.join()));
  assert.throws(()=>modeOf('pk_test_abc'),error=>!error.message.includes('pk_test_abc'));
  assert.throws(()=>opciones(['--clave='+TEST]),error=>/historial/.test(error.message)&&!error.message.includes(TEST));assert.throws(()=>opciones(['--web',WEB,'--raro']),/No entiendo/);
  assert.deepEqual(opciones(['--web',WEB,'--comprobar']),{web:WEB,comprobar:true,rehacer:false,nuevo:false,ayuda:false});assert.throws(()=>webOf(WEB+'/otra','pruebas'));
  const script=new URL('../scripts/stripe-preparar.mjs',import.meta.url),done=spawnSync(process.execPath,[script.pathname.replace(/^\/(?=[A-Za-z]:)/,''),'--web',WEB,TEST],{encoding:'utf8',env:{...process.env,STRIPE_SECRET_KEY:''}});
  assert.equal(done.status,1);assert.ok(!(done.stdout+done.stderr).includes(TEST));
  // Sin permiso se dice cuál hace falta.
  const poor=mundo(TEST,{negar:['GET /products']});await assert.rejects(poor.run(),/falta permiso para «products»/);
}
{
  // Si algo falla después de crear el destino, el secreto se enseña igual.
  const {falso,said,run}=mundo();await run();let blocked=false;
  const redone=await run({rehacer:true,fetch:(url,init)=>{if(init.method==='DELETE'){blocked=true;return Response.json({error:{message:'no'}},{status:400})}return falso.fetch(url,init)}});
  assert.ok(blocked&&redone.secreto&&said().includes(redone.secreto));assert.match(said(),/No se ha podido borrar/);
  await run({rehacer:true});assert.equal(falso.ver('webhook_endpoint').length,1,'La siguiente vez se limpia');
  // Una red que se corta repite con la misma clave de idempotencia y no duplica.
  let cut=true;const api=cliente(TEST,async(url,init)=>{const answer=await falso.fetch(url,init);if(cut){cut=false;throw Error('corte')}return answer}),count=falso.ver('product').length;
  await api.call('POST','/products',{name:'Otro'});assert.equal(falso.ver('product').length,count+1);
}

// Comprobar, con cada cosa mal. rompe(falso, ids) estropea algo; debe salir ese aviso e impedir cobrar (o no).
const CASES=[
  ['cobros',/no deja cobrar/,true,falso=>{falso.cuenta.charges_enabled=false}],['datos',/Faltan datos/,true,falso=>{falso.cuenta.details_submitted=false}],['banco',/no ingresa/,false,falso=>{falso.cuenta.payouts_enabled=false}],
  ['producto',/producto .* archivado/,true,(falso,ids)=>post(falso,'/products/'+ids.product,{active:'false'})],['precio',/anual .*está archivado/,true,(falso,ids)=>post(falso,'/prices/'+ids.year,{active:'false'})],
  ['sin precio',/mensual: no existe/,true,(falso,ids)=>post(falso,'/prices/'+ids.month,{lookup_key:'',active:'false'})],
  ['moneda',/USD/,true,(falso,ids)=>post(falso,'/prices',{product:ids.product,currency:'usd',unit_amount:'199','recurring[interval]':'month',tax_behavior:'inclusive',lookup_key:LOOKUP.month,transfer_lookup_key:'true'})],
  ['impuestos',/impuestos van incluidos/,true,(falso,ids)=>post(falso,'/prices',{product:ids.product,currency:'eur',unit_amount:'199','recurring[interval]':'month',tax_behavior:'exclusive',lookup_key:LOOKUP.month,transfer_lookup_key:'true'})],
  ['periodo',/una vez al mes/,true,(falso,ids)=>post(falso,'/prices',{product:ids.product,currency:'eur',unit_amount:'199','recurring[interval]':'week',tax_behavior:'inclusive',lookup_key:LOOKUP.month,transfer_lookup_key:'true'})],
  ['portal',/No existe el portal/,true,(falso,ids)=>post(falso,'/billing_portal/configurations/'+ids.portal,{active:'false'})],['baja',/darse de baja/,true,(falso,ids)=>post(falso,'/billing_portal/configurations/'+ids.portal,{'features[subscription_cancel][mode]':'immediately'})],
  ['sin destino',/No existe el destino/,true,(falso,ids)=>post(falso,'/webhook_endpoints/'+ids.hook,{},'DELETE')],['apagado',/apagado/,true,(falso,ids)=>post(falso,'/webhook_endpoints/'+ids.hook,{disabled:'true'})],
  ['otra web',/apunta a/,true,(falso,ids)=>post(falso,'/webhook_endpoints/'+ids.hook,{url:'https://vieja.example.test/api/stripe'})],['faltan',/faltan avisos: checkout/,true,(falso,ids)=>post(falso,'/webhook_endpoints/'+ids.hook,{'enabled_events[]':'invoice.paid'})],
  ['de más',/de más/,false,falso=>post(falso,'/webhook_endpoints',{url:HOOK,'enabled_events[]':'invoice.paid'})]
];
for(const [name,text,blocks,rompe] of CASES){
  const {falso,run,check}=mundo(LIVE),done=await run({confirmar:async()=>true});
  await rompe(falso,{product:falso.ver('product')[0].id,...done.precios,portal:falso.ver('billing_portal.configuration').find(item=>item.metadata.faraday).id,hook:falso.ver('webhook_endpoint')[0].id});
  const bad=(await check()).filter(item=>item.estado==='mal');assert.ok(bad.some(item=>text.test(item.texto)&&item.impide===blocks),`${name}: ${JSON.stringify(bad)}`);assert.equal(bad.some(item=>item.impide),blocks,name);
}
{
  const {run,check}=mundo(LIVE);await run({confirmar:async()=>true});
  const web=status=>async()=>new Response(null,{status,headers:status===308?{location:'https://www.example.test/'}:{}});
  assert.ok((await check({fetchWeb:web(308)})).some(item=>item.impide&&/redirige/.test(item.texto)));assert.ok((await check({fetchWeb:web(404)})).some(item=>item.impide));
  const blind=mundo(LIVE,{negar:['GET /account']});await blind.run({confirmar:async()=>true});const list=await blind.check();
  assert.ok(list.some(item=>item.estado==='no se sabe'&&/Cuenta: la clave no tiene permiso/.test(item.texto)));assert.ok(!list.some(item=>item.impide));
}

// El Stripe simulado: rechaza lo que no vale.
{
  const {falso,run}=mundo(),{precios}=await run(),good={mode:'subscription','line_items[0][price]':precios.month,'line_items[0][quantity]':'1',success_url:WEB,customer_email:'jugador@example.test'};
  const refuse=async(params,text,path='/checkout/sessions')=>{const {status,data}=await post(falso,path,params);assert.equal(status,400,JSON.stringify(params));assert.match(data.error.message,text)};
  await refuse({...good,payment_method_collecton:'x'},/unknown parameter: payment_method_collecton/);await refuse({...good,'payment_method_types[0]':'card'},/unknown parameter/);await refuse({...good,'line_items[0][price]':'price_no'},/No such price/);
  await refuse({...good,customer:'cus_no'},/only specify one/);await refuse({...good,success_url:'ajuste'},/valid URL/);await refuse({...good,submit_type:'comprar'},/must be one of/);await refuse({...good,'custom_text[submit][message]':'x'.repeat(1201)},/1200/);
  await refuse({url:'http://localhost/api/stripe','enabled_events[0]':'invoice.paid'},/publicly accessible/,'/webhook_endpoints');await refuse({url:HOOK,'enabled_events[0]':'factura.pagada'},/enabled_events/,'/webhook_endpoints');await refuse({tax_behavior:'exclusive'},/tax behavior/,'/prices/'+precios.month);
  assert.equal((await falso.fetch('https://api.stripe.com/v1/prices',{headers:{Authorization:'Bearer sk_test_otra'}})).status,401);assert.equal((await falso.fetch('https://api.stripe.com/v1/prices',{headers:{Authorization:'Bearer '+TEST,'Stripe-Version':'2020-01-01'}})).status,400);

  // El paso del tiempo: renovar, fallar y recuperarse, fallar del todo, darse de baja y devolver.
  const buy=async()=>falso.pagar((await post(falso,'/checkout/sessions',good)).data.id),end=key=>falso.ver('subscription',key).items.data[0].current_period_end*1000;
  assert.equal(falso.pagar((await post(falso,'/checkout/sessions',good)).data.id,{tarjeta:'rechazada'}).pagada,false);assert.equal(falso.ver('subscription').length,0);
  const one=await buy(),first=end(one.subscription);falso.renovar(one.subscription);assert.ok(end(one.subscription)>first+27*DAY);assert.equal(falso.ver('invoice').filter(item=>item.status==='paid').length,2);
  assert.equal(falso.fallarCobro(one.subscription).status,'past_due');falso.tarjeta(one.customer,true);assert.equal(falso.cobrar(one.subscription),true);assert.equal(falso.ver('subscription',one.subscription).status,'active');
  falso.fallarCobro(one.subscription);falso.adelantar(8*DAY);assert.equal(falso.ver('subscription',one.subscription).status,'canceled');
  const two=await buy();falso.cancelar(two.subscription);assert.equal(falso.ver('subscription',two.subscription).status,'active');falso.adelantar(32*DAY);assert.equal(falso.ver('subscription',two.subscription).status,'canceled');
  const three=await buy();falso.devolver(three.subscription);assert.equal(falso.ver('subscription',three.subscription).status,'active','Devolver no da de baja');assert.throws(()=>falso.devolver(three.subscription),/already been refunded/);
  assert.equal(falso.cancelar(three.subscription,{alFinal:false}).status,'canceled');
  // Lo que ya usaba el servidor al borrar una cuenta.
  const server=createStripe({secret:TEST,price:precios.month,fetch:falso.fetch}),four=await buy();await post(falso,'/checkout/sessions',{...good,client_reference_id:'jugador'});
  assert.equal(await server.closeCheckouts({player:'jugador',email:'jugador@example.test'}),1);assert.equal(await server.cancelAll({customer:four.customer}),1);
  // Un aviso que falla o redirige se queda pendiente. Por HTTP responde lo mismo.
  const waiting=falso.pendientes.length;await falso.entregar(async()=>({status:308}));assert.equal(falso.pendientes.length,waiting);await falso.entregar(async()=>({status:200}));assert.equal(falso.pendientes.length,0);
  const http=await falso.servidor();try{assert.equal((await (await fetch(http.url+'/prices?limit=1',{headers:{Authorization:'Bearer '+TEST}})).json()).data.length,1)}finally{await http.cerrar()}
}

console.log('stripe-preparar: OK');
