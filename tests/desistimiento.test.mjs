// Prueba el desistimiento de Plus en 14 días (decisión 0164): el plazo, los dos toques, los fallos a medias, el enlace firmado sin
// cuenta, las devoluciones y disputas en Stripe, la compra de Apple y que el correo y los términos digan lo mismo. Con el Stripe
// simulado y un Brevo de mentira; sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createCorreo,condiciones,enPlazo,últimoDía,vuelveDesde,enEspera} from '../lib/correo.mjs';
import {titularFromEnv,rellenarLegales} from '../lib/titular.mjs';
import {createBilling,createStripe,TERMS} from '../lib/stripe.mjs';
import {conIdioma} from '../lib/idioma.mjs';
import {createApi} from '../lib/api.mjs';
import {fileStore,supabaseStore} from '../lib/stores.mjs';
import {preparar} from '../scripts/stripe-preparar.mjs';
import {createSimulado} from '../scripts/stripe/simulado.mjs';

const DAY=86400000,WEB='https://juego.example.test',PLAYER='a'.repeat(64),OTRO='b'.repeat(64),YO='jugador@example.test',QUIEN={nombre:'Nombre de Mentira',correo:YO};
const titular=titularFromEnv({LEGAL_NOMBRE:'Nombre de Mentira',LEGAL_NIF:'00000000-FALSO',LEGAL_DOMICILIO:'Calle Inventada 0',LEGAL_CORREO:'contacto@example.test',LEGAL_TELEFONO:'000 000 000'});
const llano=texto=>texto.replace(/\u00a0/g,' ');

// corta(método, ruta) = 'antes' (Stripe no llega a hacerlo) o 'después' (lo hace y se pierde la respuesta).
async function mundo({desde='2027-03-20T22:30:00Z'}={}){
  let extra=0;const falso=createSimulado({now:()=>Date.parse(desde)+extra}),filas=new Map(),enviados=[],registro=[],vistos=new Set();
  const {precios,secreto}=await preparar({clave:falso.clave,web:WEB,fetch:falso.fetch,fetchWeb:async()=>new Response('',{status:405}),decir(){}});
  const yo={falso,filas,enviados,registro,corta:()=>null,cae:false,precios,secreto,clave:falso.clave};
  const red=async(url,init={})=>{
    const cuándo=yo.corta(init.method,new URL(url).pathname.replace('/v1',''));if(cuándo==='antes')return Response.json({error:{message:'caído'}},{status:500});
    const respuesta=await falso.fetch(url,init);if(cuándo==='después')throw Error('se perdió la respuesta');return respuesta;
  };
  const community={subscriptionOf:async uno=>filas.get(uno)||null,subscriptionRef:async uno=>filas.get(uno)?.ref,setSubscription:async(uno,until,source,ref,customer)=>{filas.set(uno,{until,source,ref,customer})}};
  const correo=createCorreo({clave:'de-mentira',remitente:'no-responder@example.test',fetch:async(url,{body})=>{
    if(yo.cae)return Response.json({code:'x'},{status:500});
    const dato=JSON.parse(body),clave=dato.headers.idempotencyKey;if(vistos.has(clave))return Response.json({code:'duplicate_parameter'},{status:400});vistos.add(clave);enviados.push(dato);return Response.json({},{status:201});
  }});
  const montar=(más={},otros={})=>createBilling({stripe:createStripe({secret:falso.clave,webhookSecret:secreto,price:precios.month,priceYear:precios.year,fetch:red,now:falso.ahora,...más}),community,titular,correo,venta:'abierta',now:falso.ahora,log:(...uno)=>registro.push(uno.join(' ')),...otros});
  return Object.assign(yo,{montar,stripe:createStripe({secret:falso.clave,price:precios.month,priceYear:precios.year,fetch:falso.fetch,now:falso.ahora}),billing:montar(),plus:()=>filas.get(PLAYER)?.until>falso.ahora(),
    entregar:()=>falso.entregar((url,{raw,headers})=>yo.billing.webhook(raw,headers['Stripe-Signature'],WEB)),
    ver:(más={},player=PLAYER)=>yo.billing.withdraw({action:'desistir-ver',...más},{player}),desistir:(más={},player=PLAYER)=>yo.billing.withdraw({action:'desistir',...QUIEN,...más},{player}),
    async comprar(plan='year'){
      const {status}=await yo.billing.action({action:'suscribirse',plan,acepto:true},{player:PLAYER,account:{email:YO},origin:WEB});assert.equal(status,200);
      const hecho=falso.pagar(falso.ver('checkout.session')[0].id);await yo.entregar();return hecho;
    },
    enlace:()=>/#t=(\S+)/.exec(enviados.filter(uno=>/^Ya tienes/.test(uno.subject)).at(-1).textContent)[1],
    acuses:()=>enviados.filter(uno=>/desistimiento/.test(uno.subject)),devuelto:()=>falso.ver('refund').reduce((suma,uno)=>suma+uno.amount,0)});
}

// El plazo: 14 días naturales, hasta que acaba el último en Madrid, también con el cambio de hora de por medio.
{
  const alta=Date.parse('2027-03-20T22:30:00Z'); // Las 23:30 del 20 de marzo; el 28 cambia la hora.
  assert.equal(new Date(últimoDía(alta)).toISOString().slice(0,10),'2027-04-03');
  assert.equal(enPlazo(alta,alta),true);assert.equal(enPlazo(alta,Date.parse('2027-04-03T21:59:59.999Z')),true);assert.equal(enPlazo(alta,Date.parse('2027-04-03T22:00:00Z')),false);
}

// Dentro del plazo: dice la compra, pide los dos datos y al confirmar devuelve todo, quita Plus y manda el acuse una vez.
for(const plan of ['month','year']){
  const uno=await mundo(),{subscription}=await uno.comprar(plan),importe=plan==='year'?999:199,meta=uno.falso.ver('subscription',subscription).metadata;
  assert.deepEqual([meta.plan,meta.terminos,meta.empezar_hoy.slice(0,10)],[plan,TERMS,'2027-03-20'],'La casilla queda en Stripe');
  assert.deepEqual((await uno.billing.info(PLAYER)).desistir,{hasta:últimoDía(uno.falso.ahora())});
  const {body}=await uno.ver();assert.deepEqual([body.estado,body.plan,body.importe,body.correo],['abierto',plan,importe,YO]);assert.equal(uno.devuelto(),0);
  assert.equal((await uno.desistir({nombre:'  '})).body.code,'nombre');assert.equal((await uno.desistir({correo:'sin arroba'})).body.code,'correo');assert.ok(uno.plus());
  uno.falso.adelantar(3*DAY);
  // Lo que mande el navegador sobre fechas o importes no cuenta.
  const hecho=(await uno.desistir({comprado:0,hasta:0,importe:1,nombre:'Yo <b> https://malo.test'})).body;
  assert.deepEqual([hecho.estado,hecho.importe,hecho.terminado,hecho.enviado,hecho.recibido],['hecho',importe,true,true,Math.floor(uno.falso.ahora()/1000)*1000]);
  assert.ok(!uno.plus());assert.equal(uno.falso.ver('subscription',subscription).status,'canceled');assert.equal(uno.devuelto(),importe);
  await uno.entregar();assert.equal(uno.falso.pendientes.length,0);const [acuse]=uno.acuses();assert.equal(uno.acuses().length,1);
  assert.equal(acuse.to[0].email,YO);assert.match(llano(acuse.textContent),new RegExp(`Te devolvemos ${plan==='year'?'9,99':'1,99'} €`));assert.match(acuse.textContent,/el 23 de marzo de 2027 a las 23:30:\d\d \(hora de Madrid\)/);assert.doesNotMatch(acuse.textContent,/https?:|</);
  // Verlo o repetirlo después enseña el mismo acuse y no hace nada más.
  uno.falso.adelantar(40*DAY);assert.deepEqual((await uno.desistir({nombre:'Otro'})).body,hecho);assert.equal((await uno.ver()).body.estado,'hecho');assert.equal(uno.devuelto(),importe);assert.equal(uno.acuses().length,1);
  assert.equal((await uno.billing.info(PLAYER)).desistir,undefined);
  // Pasado el año, un contrato nuevo abre otro plazo.
  uno.falso.adelantar(330*DAY);
  const otra=await uno.comprar(plan);assert.notEqual(otra.subscription,subscription);assert.equal((await uno.ver()).body.estado,'abierto');assert.equal((await uno.desistir()).body.terminado,true);assert.equal(uno.devuelto(),importe*2);assert.equal(uno.acuses().length,2);
}

// El último segundo vale; el siguiente, no. Tampoco después de renovar.
{
  const uno=await mundo();await uno.comprar();uno.falso.adelantar(Date.parse('2027-04-03T21:59:59Z')-uno.falso.ahora());assert.equal((await uno.ver()).body.estado,'abierto');
  const dos=await mundo();await dos.comprar('month');dos.falso.adelantar(Date.parse('2027-04-03T22:00:00Z')-dos.falso.ahora());
  for(const pide of [dos.ver,dos.desistir])assert.equal((await pide()).body.estado,'fuera');assert.equal((await dos.billing.info(PLAYER)).desistir,undefined);
  const enlace=dos.enlace(),{body}=await dos.ver({enlace},null);assert.equal(body.estado,'fuera');assert.equal(body.correo,undefined,'Un enlace caducado no dice de quién es');
  dos.falso.adelantar(20*DAY);await dos.entregar();assert.equal(dos.falso.ver('invoice').length,2);assert.equal((await dos.desistir()).body.estado,'fuera');assert.equal(dos.devuelto(),0);assert.ok(dos.plus());
  assert.equal((await uno.desistir()).body.terminado,true);
}

// Dos toques a la vez, y con los avisos de Stripe por medio: una devolución y un acuse.
{
  const uno=await mundo();await uno.comprar();const todos=await Promise.all([uno.desistir(),uno.desistir(),uno.desistir({enlace:uno.enlace()},null)]);await uno.entregar();
  assert.deepEqual([...new Set(todos.map(({body})=>body.estado+body.terminado))],['hechotrue']);assert.equal(uno.falso.ver('refund').length,1);assert.equal(uno.acuses().length,1);assert.ok(!uno.plus());assert.equal(uno.falso.pendientes.length,0);
}

// Un fallo en cada paso, antes o después de que Stripe lo haga: nunca se queda sin dinero y sin Plus, y se termina solo con los
// avisos o repitiendo, sin devolver dos veces.
for(const [nombre,método,ruta] of [['devolver','POST',/^\/refunds$/],['cancelar','DELETE',/^\/subscriptions\//],['leer los cobros','GET',/^\/invoices$/]])for(const cuándo of ['antes','después'])for(const cómo of ['avisos','repetir']){
  const uno=await mundo(),caso=`${nombre}, ${cuándo}, ${cómo}`,{subscription}=await uno.comprar();uno.corta=(m,r)=>m===método&&ruta.test(r)?cuándo:null;
  const {status,body}=await uno.desistir();assert.deepEqual([status,body.estado],[200,'hecho'],caso);
  if(!uno.plus())assert.equal(uno.devuelto(),999,caso);if(!body.terminado)assert.equal(body.enviado,false,caso);
  await uno.entregar();if(!uno.plus())assert.equal(uno.devuelto(),999,caso);
  uno.corta=()=>null;uno.falso.adelantar(2*DAY);if(cómo==='avisos')await uno.entregar();else assert.equal((await uno.desistir()).body.terminado,true,caso);
  assert.deepEqual([uno.devuelto(),uno.falso.ver('refund').length,uno.plus(),uno.falso.ver('subscription',subscription).status],[999,1,false,'canceled'],caso);
  await uno.entregar();assert.equal(uno.acuses().length,1,caso);assert.equal(uno.falso.pendientes.length,0,caso);assert.ok(!uno.registro.join().includes(YO));
  // La hora del acuse es la de cuando se pidió, no la de cuando se terminó.
  assert.match(uno.acuses()[0].textContent,/el 20 de marzo de 2027 a las/,caso);
}
// Si no llega a apuntarse, se dice y no se toca nada. Si falla el correo, se repite solo.
{
  const uno=await mundo();await uno.comprar();uno.corta=m=>m==='POST'?'antes':null;assert.equal((await uno.desistir()).status,503);assert.ok(uno.plus());assert.equal(uno.devuelto(),0);uno.corta=()=>null;
  uno.cae=true;const {body}=await uno.desistir();assert.deepEqual([body.terminado,body.enviado],[true,false]);await uno.entregar();assert.equal(uno.acuses().length,0);assert.ok(uno.falso.pendientes.length);
  uno.cae=false;await uno.entregar();assert.equal(uno.acuses().length,1);assert.equal(uno.devuelto(),999);
}

// Sin cuenta: el enlace del correo sirve aunque se haya borrado la cuenta; alterado, no dice nada; y nadie desiste por otro.
{
  const uno=await mundo(),{customer}=await uno.comprar(),enlace=uno.enlace(),[id,firma]=enlace.split('.');
  for(const malo of [id,`${id}x.${firma}`,`${id}.${firma.slice(0,-2)}AA`,`${id}.`,'',null===0,{},'x'.repeat(5000)]){const {status,body}=await uno.desistir({enlace:malo},null);assert.deepEqual([status,body.code,Object.keys(body).length],[404,'enlace',2],String(malo).slice(0,60))}
  assert.equal(createStripe({secret:'sk_test_otra'}).openLink(enlace),null);assert.equal(createStripe().openLink(enlace),null);
  assert.deepEqual([(await uno.ver({},null)).body.code,(await uno.ver({},OTRO)).body.code],['cuenta','nada']);
  uno.filas.set(OTRO,{...uno.filas.get(PLAYER)});assert.equal((await uno.desistir({},OTRO)).body.code,'nada','La suscripción es de otro jugador');uno.filas.delete(OTRO);
  // Borra la cuenta: se cancela sin devolver, pero conserva el derecho.
  await uno.billing.cancel({customer});uno.filas.delete(PLAYER);await uno.entregar();assert.equal(uno.devuelto(),0);
  assert.equal((await uno.ver({enlace},null)).body.estado,'abierto');uno.corta=(m,r)=>r==='/refunds'?'antes':null;assert.equal((await uno.desistir({enlace},null)).body.terminado,false);
  uno.corta=()=>null;await uno.entregar();assert.equal(uno.devuelto(),999,'También lo terminan los avisos');assert.equal(uno.acuses().length,1);assert.equal(uno.filas.size,0,'La cuenta borrada no vuelve');
}

// Quien compró en el iPhone va a Apple. Con las altas cerradas se puede desistir igual. Sin Stripe, se dice.
{
  const uno=await mundo();uno.filas.set(PLAYER,{until:uno.falso.ahora()+DAY,source:'apple',ref:'1',customer:null});
  assert.deepEqual([(await uno.desistir()).body.code,(await uno.billing.info(PLAYER)).apple,(await uno.billing.info(PLAYER)).desistir],['apple',true,undefined]);
  const dos=await mundo();await dos.comprar();dos.billing=dos.montar({},{venta:''});assert.equal(dos.billing.selling,false);assert.ok((await dos.billing.info(PLAYER)).desistir);assert.equal((await dos.desistir()).body.terminado,true);
  dos.billing=dos.montar({secret:''});assert.equal((await dos.ver()).status,503);assert.equal((await dos.ver({enlace:'x.y'},null)).status,503);
  // Sin Stripe y sin compra ni enlace no es un error: Plus no se vende.
  for(const quién of [null,OTRO])assert.deepEqual([(await dos.ver({},quién)).status,(await dos.ver({},quién)).body.code],[404,'sin-venta']);
  // Si Stripe no contesta, el botón se enseña igual, sin fecha.
  const tres=await mundo();await tres.comprar();tres.corta=()=>'antes';assert.deepEqual((await tres.billing.info(PLAYER)).desistir,{hasta:null});
}

// Devolver a mano en Stripe, o una disputa que se lleva el dinero: sin Plus y sin más cobros. En parte o de un cobro anterior, nada.
{
  const uno=await mundo(),{subscription}=await uno.comprar();uno.falso.devolver(subscription,100);await uno.entregar();assert.ok(uno.plus());
  uno.corta=m=>m==='DELETE'?'antes':null;uno.falso.devolver(subscription);await uno.entregar();assert.ok(uno.plus());assert.ok(uno.falso.pendientes.length);
  uno.corta=()=>null;await uno.entregar();assert.ok(!uno.plus());assert.equal(uno.falso.ver('subscription',subscription).status,'canceled');assert.equal((await uno.ver()).body.estado,'devuelta');assert.equal(uno.acuses().length,0);
  const dos=await mundo(),suya=await dos.comprar('month');dos.falso.adelantar(32*DAY);await dos.entregar();dos.falso.devolver(suya.invoice);await dos.entregar();assert.ok(dos.plus());assert.match(dos.registro.join(),/cobro anterior/);
  dos.falso.disputar(suya.subscription);await dos.entregar();await dos.entregar();assert.ok(!dos.plus());assert.equal(dos.falso.ver('subscription',suya.subscription).status,'canceled');assert.equal(dos.falso.pendientes.length,0);
  // Quien disputa y después desiste: el dinero lo lleva el banco y no se devuelve otra vez.
  const tres=await mundo(),otra=await tres.comprar();tres.falso.disputar(otra.subscription);await tres.entregar();assert.equal((await tres.desistir()).body.terminado,true);assert.equal(tres.devuelto(),0);
}

// Por la API: sin sesión, con el enlace, y nunca desde otra web.
{
  const uno=await mundo(),{subscription}=await uno.comprar(),stripe=createStripe({secret:uno.falso.clave,fetch:uno.falso.fetch,now:uno.falso.ahora}),carpeta=fs.mkdtempSync('.desistir-'),api=createApi({store:fileStore(carpeta+'/a.json'),persistDays:false,now:uno.falso.ahora,stripe,log(){}});
  const pide=async(body,origin='https://juego.example.test')=>{const r=await api.handle(new Request('http://interno/api/progreso',{method:'POST',headers:{'Content-Type':'application/json',host:'juego.example.test',origin},body:JSON.stringify(body)}));return [r.status,await r.json()]};
  try{
    assert.equal((await pide({action:'desistir-ver'}))[1].code,'cuenta');assert.equal((await pide({action:'desistir',enlace:stripe.link(subscription),...QUIEN},'https://otra.example.test'))[0],403);assert.equal(uno.devuelto(),0);
    const [status,dato]=await pide({action:'desistir',enlace:stripe.link(subscription),...QUIEN});assert.deepEqual([status,dato.terminado,dato.enviado],[200,true,false]);assert.equal(uno.devuelto(),999);
  }finally{fs.rmSync(carpeta,{recursive:true,force:true})}
}

// Los términos: la versión que se guarda es su fecha, y el apartado 7 dice lo mismo que las condiciones del correo.
{
  const html=fs.readFileSync('dist/legal/terminos.html','utf8'),[,día,mes,año]=/Última actualización: (\d+) de (\p{L}+) de (\d+)/u.exec(html);
  assert.equal(TERMS,`${año}-${String(['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'].indexOf(mes)+1).padStart(2,'0')}-${día.padStart(2,'0')}`);
  const web=llano(rellenarLegales(html,titular,{clientes:true,venta:true}).replace(/<[^>]+>/g,'')).toLowerCase();
  for(const plan of ['month','year'])for(const una of condiciones({titular,plan,importe:plan==='year'?999:199,moneda:'eur'}))for(const frase of (typeof una==='string'?una:Array.isArray(una)?una[1]:una.título==='Condiciones de Faraday Plus'?'':una.título).split(/(?<=\p{L}\.) /u))
    assert.ok(web.includes(llano(frase).toLowerCase().replace(/, iva incluido\.$/,'')),'Falta en los términos: '+frase);
  // La página inglesa, igual: las frases del correo en inglés están en su apartado 7.
  const inglesa=fs.readFileSync('dist/legal/en/terminos.html','utf8'),webEn=llano(rellenarLegales(inglesa,titular,{clientes:true,venta:true}).replace(/<[^>]+>/g,'')).toLowerCase();
  for(const plan of ['month','year'])for(const una of conIdioma('en',()=>condiciones({titular,plan,importe:plan==='year'?999:199,moneda:'eur'})))for(const frase of (typeof una==='string'?una:Array.isArray(una)?una.join('. '):una.título==='Faraday Plus terms'?'':una.título).split(/(?<=\p{L}\.) /u))
    assert.ok(webEn.includes(llano(frase).toLowerCase().replace(/, vat included\.$/,'')),'Falta en los términos en inglés: '+frase);
  assert.match(inglesa,/<p id="desistir">/);assert.match(inglesa,/href="desistir\.html">Withdraw from the contract here</);
  assert.ok(html.includes('href="desistir.html"'));const plus=html.slice(html.indexOf('7. Suscripción Plus'));assert.doesNotMatch(plus,/retirar los premios/i);
  // Pagar no da faradios, y se dice (decisión de Luis del 30-12-2026).
  assert.equal(plus.match(/faradio/gi).length,2);assert.match(plus,/puntos del pase, no faradios/);assert.match(plus,/No se pueden reciclar ni fundir, ni cambiar por faradios/);
  // Sin nadie que lo haya contratado, las condiciones no se ven, y esa frase tampoco.
  assert.doesNotMatch(rellenarLegales(html,titular,{clientes:false,venta:false}),/reciclar ni fundir/);assert.match(rellenarLegales(html,titular,{clientes:true,venta:false}),/reciclar ni fundir/);
}

// ---------- Que nadie pague dos veces, ni sin cuenta, ni sin Plus (encargo del repaso del cobro) ----------
// Entrega también los avisos que provocan los propios avisos.
const entrega=async uno=>{for(let vez=0;vez<8&&uno.falso.pendientes.length;vez++)await uno.entregar()};
const paga=(uno,plan='month',billing=uno.billing)=>billing.action({action:'suscribirse',plan,acepto:true},{player:PLAYER,account:{email:YO},origin:WEB});
const vivas=uno=>uno.falso.ver('subscription').filter(sub=>sub.status!=='canceled').map(sub=>sub.id),sesión=(uno,url)=>uno.falso.ver('checkout.session').find(una=>una.url===url).id;

// Dos páginas a la vez y las dos pagadas: se queda una, la otra se devuelve entera y se cancela, aunque los avisos se repitan.
for(const cuándo of [null,'antes','después']){
  const uno=await mundo(),[a,b]=await Promise.all([paga(uno,'month'),paga(uno,'year')]);assert.deepEqual([a.status,b.status],[200,200]);
  const primera=uno.falso.pagar(sesión(uno,a.body.url));uno.falso.adelantar(5000);const segunda=uno.falso.pagar(sesión(uno,b.body.url));
  if(cuándo){uno.corta=(m,r)=>r==='/refunds'&&m==='POST'?cuándo:null;await entrega(uno);uno.corta=()=>null;uno.falso.adelantar(3600000)}
  await entrega(uno);for(const {event} of uno.falso.ver('event').map(event=>({event}))){const {raw,headers}=uno.falso.firmar(event,uno.secreto);await uno.billing.webhook(raw,headers['Stripe-Signature'],WEB)}
  assert.deepEqual([vivas(uno),uno.devuelto(),uno.falso.ver('refund').length,uno.plus(),uno.filas.get(PLAYER).ref],[[primera.subscription],999,1,true,primera.subscription],String(cuándo));
  assert.equal(uno.falso.pendientes.length,0);assert.match(uno.registro.join(),new RegExp(segunda.subscription+'.*segunda del mismo jugador'));assert.ok(!uno.registro.join().includes(YO));
  // Desistir de la que queda y el repaso no vuelven a tocar la otra.
  assert.equal((await uno.desistir()).body.terminado,true);assert.equal(uno.devuelto(),999+199);
}
// Pedir otra página cierra la anterior. Con una pagada sin avisar, sin confirmar o con el cobro fallido, no se vende otra; si no se puede mirar, tampoco.
{
  const uno=await mundo(),a=await paga(uno),b=await paga(uno);assert.equal(uno.falso.ver('checkout.session').find(una=>una.url===b.body.url).status,'open');assert.equal(uno.falso.ver('checkout.session').filter(una=>una.status==='open').length,1);assert.notEqual(a.body.url,b.body.url);
  for(const ruta of [/^\/checkout\/sessions$/,/^\/subscriptions$/,/^\/subscriptions\/search$/]){uno.corta=(m,r)=>m==='GET'&&ruta.test(r)?'antes':null;assert.equal((await paga(uno)).status,503,String(ruta))}uno.corta=()=>null;
  const c=await paga(uno),{subscription}=uno.falso.pagar(sesión(uno,c.body.url)),{status,body}=await paga(uno);assert.deepEqual([status,body.code],[409,'activa']);assert.ok(uno.plus(),'Y queda apuntado sin esperar al aviso');
  await entrega(uno);uno.falso.fallarCobro(subscription);await entrega(uno);uno.filas.get(PLAYER).until=0; // Se le ha acabado el margen.
  assert.deepEqual([(await paga(uno)).status,(await paga(uno)).body.code],[409,'pendiente']);
}
// El cobro fallido no cuenta como pagada: si a la vez se paga otra, la vieja se cancela sin devolver nada y Stripe deja de cobrarla.
{
  const uno=await mundo(),vieja=await uno.comprar('month');uno.falso.fallarCobro(vieja.subscription);await entrega(uno);
  const página=await uno.stripe.checkout({player:PLAYER,email:YO,customer:vieja.customer,origin:WEB,plan:'year'}),nueva=uno.falso.pagar(sesión(uno,página));await entrega(uno);
  assert.deepEqual([vivas(uno),uno.devuelto(),uno.plus(),uno.filas.get(PLAYER).ref],[[nueva.subscription],0,true,nueva.subscription]);
}

// Pagada por una cuenta que ya no existe: se devuelve y se cancela. Solo si es seguro: si no se sabe, no; si falla la base, Stripe lo repite.
for(const [existe,viva,devuelto,repite] of [[async()=>false,0,199,false],[async()=>true,1,0,false],[async()=>null,1,0,false],[async()=>{throw Error('base caída')},1,0,true]]){
  const uno=await mundo();uno.billing=uno.montar({},{exists:existe});const {subscription}=await uno.comprar('month');await entrega(uno);
  assert.deepEqual([vivas(uno).length,uno.devuelto(),uno.falso.pendientes.length>0,uno.plus()],[viva,devuelto,repite,!!viva],String(existe));
  if(!viva){assert.match(uno.registro.join(),/su cuenta ya no existe/);assert.equal(uno.filas.size,0,'No vuelve la fila de una cuenta borrada')}
  if(repite){uno.billing=uno.montar({},{exists:async()=>true});uno.falso.adelantar(3600000);await entrega(uno);assert.deepEqual([vivas(uno),uno.falso.pendientes.length,uno.devuelto()],[[subscription],0,0])}
}
// Pagó, borró la cuenta y el aviso no llegó nunca: lo encuentra el repaso diario, también a los 40 días. Con la duda no toca nada.
for(const [existe,viva,devuelto,estado] of [[async()=>false,0,999,200],[async()=>true,1,0,200],[async()=>null,1,0,200],[async()=>{throw Error('base caída')},1,0,502]]){
  const uno=await mundo();uno.entregar=async()=>{};uno.billing=uno.montar({},{exists:existe});await uno.comprar('year');uno.falso.adelantar(40*86400000);
  const hecho=await uno.billing.review();assert.deepEqual([hecho.status,hecho.body.sinCuenta,vivas(uno).length,uno.devuelto()],[estado,viva?undefined:1,viva,devuelto],String(existe));
  if(!viva){uno.falso.adelantar(120000);assert.equal((await uno.billing.review()).body.sinCuenta,undefined);assert.equal(uno.devuelto(),999)}
}
// Dos pagadas de cuentas borradas: que falle una no deja a la otra para otro día, y los fallos no descuadran el recuento.
for(const todas of [false,true]){
  const uno=await mundo();uno.entregar=async()=>{};const compras=[];
  for(const player of [PLAYER,OTRO]){const pagada=uno.falso.pagar(sesión(uno,await uno.stripe.checkout({player,email:YO,origin:WEB,plan:'year'})));compras.push(pagada.subscription)}
  uno.billing=uno.montar({},{exists:async()=>false});uno.falso.adelantar(DAY);let cortes=0;uno.corta=(m,r)=>r==='/refunds'&&m==='POST'&&(todas||!cortes++)?'antes':null;
  assert.deepEqual(await uno.billing.review(),{status:502,body:{status:'pendiente',terminadas:0,pendientes:todas?2:1,...(todas?{}:{sinCuenta:1})}});
  assert.deepEqual([vivas(uno).length,uno.devuelto()],todas?[2,0]:[1,999]);
  uno.corta=()=>null;uno.falso.adelantar(120000);assert.deepEqual(await uno.billing.review(),{status:200,body:{status:'ok',terminadas:todas?2:1,pendientes:0}});
  assert.deepEqual([vivas(uno).length,uno.devuelto()],[0,1998],'Cada una, una sola vez');
}
// Las devoluciones pendientes van antes que mirar las cuentas, que es lo lento.
{
  const uno=await mundo();await uno.comprar('year');uno.corta=(m,r)=>r==='/refunds'?'antes':null;await uno.desistir();uno.corta=()=>null;uno.falso.pendientes.length=0;
  uno.falso.pagar(sesión(uno,await uno.stripe.checkout({player:OTRO,email:YO,origin:WEB,plan:'year'})));uno.falso.adelantar(DAY);
  let antes=null;uno.billing=uno.montar({},{exists:async()=>{antes??=uno.devuelto();return true}});await uno.billing.review();assert.equal(antes,999);
}
// «No existe» solo lo dice la función de borrar en modo ensayo. Una cuenta sin progreso es con-cuenta; lo demás es no saber.
{
  const di=(cuerpo,status=200)=>supabaseStore({url:'https://ejemplo.supabase.co',key:'k',fetch:async(url,init)=>{assert.match(String(url),/rpc\/account_erase$/);assert.deepEqual([JSON.parse(init.body).p_dry,JSON.parse(init.body).p_guest],[true,true],'Solo mira');return Response.json(cuerpo,{status})}}).owned(PLAYER);
  assert.equal(await di({error:'con-cuenta'}),true);assert.equal(await di({coins:0}),false);for(const raro of [{},null,{error:'otra'}])await assert.rejects(di(raro));await assert.rejects(di({message:'no existe la función'},404));
}

// Borrar la cuenta con el pago hecho y el aviso sin llegar: se cancela en Stripe y no se vuelve a cobrar.
{
  const uno=await mundo(),{body}=await paga(uno),{subscription}=uno.falso.pagar(sesión(uno,body.url));
  for(const ruta of [/^\/subscriptions$/,/^\/subscriptions\/search$/,/^\/checkout\/sessions$/]){uno.corta=(m,r)=>m==='GET'&&ruta.test(r)?'antes':null;await assert.rejects(uno.billing.cancel({player:PLAYER}),String(ruta))}
  // Si falla la cancelación, la suscripción sigue siendo de su jugador y se puede repetir.
  uno.corta=m=>m==='DELETE'?'antes':null;await assert.rejects(uno.billing.cancel({player:PLAYER}));assert.equal(uno.falso.ver('subscription',subscription).metadata.player,PLAYER);
  // Cancelada pero sin quitar el jugador: repetir lo termina.
  uno.corta=(m,r)=>m==='POST'&&/^\/subscriptions\//.test(r)?'antes':null;await assert.rejects(uno.billing.cancel({player:PLAYER}));assert.equal(uno.falso.ver('subscription',subscription).status,'canceled');
  uno.corta=()=>null;await uno.billing.cancel({player:PLAYER});assert.ok(!uno.falso.ver('subscription',subscription).metadata.player);
  await entrega(uno);uno.falso.adelantar(65*DAY);await entrega(uno);assert.deepEqual([uno.filas.size,uno.falso.ver('invoice').length,uno.falso.pendientes.length],[0,1,0]);
  // Pasada la hora de las listas, la encuentra la búsqueda.
  const dos=await mundo(),vieja=await dos.comprar();dos.filas.clear();dos.falso.adelantar(5*DAY);await dos.billing.cancel({player:PLAYER});assert.equal(dos.falso.ver('subscription',vieja.subscription).status,'canceled');
}

// Stripe colgado: la primera visita espera unos dos segundos y las demás, durante un minuto, nada.
{
  const uno=await mundo();await uno.comprar();let llamadas=0,extra=0;
  uno.billing=uno.montar({now:()=>uno.falso.ahora()+extra,fetch:(url,{signal})=>{llamadas++;return new Promise((_,mal)=>signal.addEventListener('abort',()=>mal(signal.reason)))}},{now:()=>uno.falso.ahora()+extra});
  const viva=setInterval(()=>{},1000);
  let antes=Date.now();const {desistir,prices,managed}=await uno.billing.info(PLAYER);assert.ok(Date.now()-antes<3000,`${Date.now()-antes} ms`);assert.deepEqual([desistir,prices,managed],[{hasta:null},{},true]);assert.equal(llamadas,3);
  antes=Date.now();extra=59000;await uno.billing.info(PLAYER);await uno.billing.offer();assert.ok(Date.now()-antes<500);assert.equal(llamadas,3);
  extra=61000;await uno.billing.info(PLAYER);assert.equal(llamadas,6,'Al minuto se vuelve a preguntar');clearInterval(viva);
}

// Una devolución pendiente vale como hecha; si falla después, el registro lo grita y no se repite sola.
{
  const uno=await mundo();await uno.comprar();uno.falso.devoluciones='pending';const {body}=await uno.desistir();assert.deepEqual([body.terminado,body.devuelto,uno.plus()],[true,999,false]);await entrega(uno);
  uno.falso.fallarDevolucion(uno.falso.ver('refund')[0].id);await entrega(uno);assert.equal(uno.registro.filter(una=>/LA DEVOLUCIÓN re_\w+ HA FALLADO.*docs\/plus-web\.md/.test(una)).length,1);assert.ok(!uno.registro.join().includes(YO));
  await uno.desistir();await entrega(uno);assert.equal(uno.falso.ver('refund').length,1);assert.ok(fs.readFileSync('docs/plus-web.md','utf8').includes('Si falla una devolución'));
  // Si falla al momento, no se cancela ni se da por hecha.
  const dos=await mundo();await dos.comprar();dos.falso.devoluciones='failed';assert.equal((await dos.desistir()).body.terminado,false);assert.ok(dos.plus());
}

// Un salto de línea o un espacio en cualquiera de las cuatro variables no rompe nada. Una firma que no vale se dice, una vez por minuto.
{
  const uno=await mundo(),{precios,clave}=uno;uno.billing=uno.montar({secret:clave.slice(0,9)+'\n'+clave.slice(9)+'\r\n',webhookSecret:` ${uno.secreto}\n`,price:precios.month+'\n',priceYear:'\t'+precios.year});
  assert.deepEqual(Object.keys((await uno.billing.offer()).prices),['month','year']);await uno.comprar();assert.ok(uno.plus());
  uno.billing=uno.montar({webhookSecret:'whsec_otro'});const {raw,headers}=uno.falso.firmar(uno.falso.ver('event')[0],uno.secreto);
  for(let vez=0;vez<3;vez++)assert.equal((await uno.billing.webhook(raw,headers['Stripe-Signature'],WEB)).status,400);assert.equal(uno.registro.filter(una=>/firma no válida/.test(una)).length,1);assert.ok(!/whsec_/.test(uno.registro.join()));
}
// En el registro no salen claves ni correos, diga lo que diga la red o Stripe.
for(const fetch of [async()=>{throw TypeError('Bearer sk_live_secreta no vale en una cabecera')},async()=>Response.json({error:{message:`Invalid API Key: sk_live_***eta de ${YO}, whsec_abc`}},{status:401})]){
  const uno=await mundo();uno.filas.set(PLAYER,{until:0,source:'stripe',ref:'sub_1',customer:'cus_1'});uno.billing=uno.montar({fetch});await paga(uno);await uno.billing.action({action:'gestionar-suscripcion'},{player:PLAYER,origin:WEB});await uno.billing.review();
  assert.ok(uno.registro.length>=3);assert.doesNotMatch(uno.registro.join(),/sk_live|whsec|@|Bearer/);
}

// El repaso diario termina lo que Stripe ya no repite, también lo que solo sobraba, y manda el acuse una vez.
{
  const uno=await mundo();await uno.comprar();uno.corta=(m,r)=>r==='/refunds'?'antes':null;await uno.desistir();uno.falso.pendientes.length=0;uno.falso.adelantar(4*DAY);
  assert.deepEqual(await uno.billing.review(),{status:502,body:{status:'pendiente',terminadas:0,pendientes:1}});assert.match(uno.registro.at(-1),/pedida hace 4 días \(hay 14\)/);assert.ok(!uno.registro.join().includes(YO));
  uno.corta=()=>null;uno.cae=true;assert.deepEqual(await uno.billing.review(),{status:200,body:{status:'ok',terminadas:0,pendientes:0,sinAcuse:1}},'El dinero está devuelto; falta el acuse');assert.match(uno.registro.at(-1),/no sale el acuse/);uno.cae=false;
  uno.falso.adelantar(120000);assert.deepEqual(await uno.billing.review(),{status:200,body:{status:'ok',terminadas:1,pendientes:0}});uno.falso.adelantar(120000);assert.equal((await uno.billing.review()).body.terminadas,0);assert.deepEqual([uno.devuelto(),uno.acuses().length,uno.plus()],[999,1,false]);
  uno.corta=()=>'antes';assert.equal((await uno.billing.review()).status,502);assert.deepEqual(await uno.montar({secret:''}).review(),{status:200,body:{status:'apagado'}});
  // La ruta: apagada sin secreto, cerrada sin él, y solo lectura por fuera.
  const carpeta=fs.mkdtempSync('.desistir-'),llama=(api,cabeceras={},method='GET')=>api.handle(new Request('https://juego.example.test/api/repasar-devoluciones',{method,headers:cabeceras})),base={store:fileStore(carpeta+'/a.json'),persistDays:false,log(){}};
  try{
    assert.equal((await llama(createApi(base))).status,503);const api=createApi({...base,cronSecret:'s'}),bien={Authorization:'Bearer s'};
    assert.deepEqual([(await llama(api)).status,(await llama(api,{Authorization:'Bearer otro'})).status,(await llama(api,bien,'DELETE')).status],[401,401,405]);
    const apagado=await llama(api,bien);assert.deepEqual([apagado.status,await apagado.json()],[200,{status:'apagado'}]);
  }finally{fs.rmSync(carpeta,{recursive:true,force:true})}
  assert.ok(JSON.parse(fs.readFileSync('vercel.json','utf8')).crons.some(uno=>uno.path==='/api/repasar-devoluciones'));
}

// El acuse dice lo que se devuelve de verdad: lo que falte si ya había una parte devuelta, y nada si lo tiene el banco.
{
  const uno=await mundo(),{subscription}=await uno.comprar();uno.falso.devolver(subscription,400);await entrega(uno);const {body}=await uno.desistir();assert.deepEqual([body.devuelto,body.antes,body.disputa],[599,400,0]);
  assert.match(llano(uno.acuses()[0].textContent),/5,99 €/);assert.doesNotMatch(llano(uno.acuses()[0].textContent),/Te devolvemos 9,99/);assert.deepEqual((await uno.desistir()).body,body);
  const dos=await mundo(),otra=await dos.comprar();dos.falso.disputar(otra.subscription);await entrega(dos);const banco=(await dos.desistir()).body;assert.deepEqual([banco.devuelto,banco.disputa],[0,999]);assert.match(dos.acuses()[0].textContent,/banco/);
}

// El enlace: a tiempo, el correo tapado; ya desistido, ni nombre ni correo. El acuse va también a la dirección de la compra, aparte.
{
  const uno=await mundo();await uno.comprar();const enlace=uno.enlace(),abierto=(await uno.ver({enlace},null)).body;assert.deepEqual([abierto.nombre,abierto.correo,abierto.pista],['','','j•••@e•••.test']);assert.ok(!JSON.stringify(abierto).includes(YO));
  const tercero='tercera@example.test';assert.equal((await uno.desistir({enlace,nombre:'Tercera Persona',correo:tercero},null)).body.enviado,true);
  assert.deepEqual(uno.acuses().map(uno=>uno.to.map(({email})=>email)),[[YO],[tercero]]);
  uno.falso.adelantar(900*DAY);const luego=(await uno.ver({enlace},null)).body;assert.equal(luego.estado,'hecho');assert.doesNotMatch(JSON.stringify(luego),/@|Tercera|•/);
  // Si el segundo envío falla, al repetir no se manda otra vez el primero.
  const dos=await mundo();await dos.comprar();const envía=dos.enviados.push.bind(dos.enviados);dos.enviados.push=uno=>{const cuántos=envía(uno);if(/desistimiento/.test(uno.subject))dos.cae=true;return cuántos};
  assert.equal((await dos.desistir({correo:tercero})).body.enviado,false);dos.cae=false;await entrega(dos);dos.cae=false;await entrega(dos);assert.equal(dos.acuses().length,2);
}

// Un aviso que leyó la suscripción antes de desistir y la apunta después no devuelve Plus.
{
  const uno=await mundo(),{subscription}=await uno.comprar(),vieja=uno.falso.ver('subscription',subscription),{raw,headers}=uno.falso.firmar(uno.falso.ver('event').find(una=>una.type==='customer.subscription.created'),uno.secreto);await uno.desistir();await entrega(uno);assert.ok(!uno.plus());
  let primera=true;uno.billing=uno.montar({fetch:async(url,init)=>primera&&url.includes('/subscriptions/'+subscription)?(primera=false,Response.json(vieja)):uno.falso.fetch(url,init)});
  assert.equal((await uno.billing.webhook(raw,headers['Stripe-Signature'],WEB)).status,200);assert.equal(primera,false);assert.ok(!uno.plus());
}

// Con Plus de Apple y una suscripción de la web, las dos pantallas dejan gestionarla. El botón del perfil abre el plan que anuncia.
{
  const lee=nombre=>fs.readFileSync('dist/'+nombre,'utf8'),página=lee('plus-page.js'),perfil=lee('progress.js'),etiqueta="t=(s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v)"; // La etiqueta de los idiomas, en español.
  const texto=página.slice(página.indexOf('  function checkout(data,where){')).split(/\r?\n  }\r?\n/)[0]+'\n}',con=vm.runInNewContext(`(()=>{const ${etiqueta},legal=ruta=>ruta;return (${texto.trim()})})()`,{});
  assert.match(con({plus:true,apple:true,managed:true}),/data-plus-manage/);assert.doesNotMatch(con({plus:true,apple:true}),/data-plus-manage/);
  const botón=vm.runInNewContext(`(linked,plus,billing,price)=>{const escapeHtml=x=>x,${etiqueta};`+/^ *const action=.*$/m.exec(perfil)[0]+'return action}');
  assert.match(botón(true,true,{apple:true,managed:true}),/data-manage-plan>Gestionar mi suscripción de la web/);assert.equal(botón(true,true,{apple:true}),'');assert.match(botón(true,true,{managed:true}),/Gestionar mi suscripción/);
  // Con la venta cerrada: los planes, el botón apagado y ni casilla ni desistir. En el año de espera, su mensaje en vez del botón.
  const lógica=vm.runInNewContext(`data=>{const ${etiqueta},legal=ruta=>ruta,dayText=x=>new Intl.DateTimeFormat('es-ES',{dateStyle:'long',timeZone:'Europe/Madrid'}).format(x),chosen='year',esc=x=>x,lock='',agreed=false,nagged=false,money=x=>(x/100).toFixed(2).replace('.',',')+' €';${página.slice(página.indexOf('  function waiting(data){')).split(/\r?\n  }\r?\n/)[0]}\n}${texto};return [waiting(data),checkout(data,'panel'),checkout(data,'dock')]}`,{Intl,Date});
  const espera={pedido:Date.parse('2027-03-20T12:00:00Z'),desde:Date.parse('2028-03-20T12:00:00Z')},precios={month:{amount:199,currency:'eur'},year:{amount:999,currency:'eur'}};
  for(const linked of [false,true]){const [aviso,panel,barra]=lógica({enabled:false,linked,prices:precios});assert.equal(aviso,'');for(const uno of [panel,barra])assert.match(uno,/data-plus-buy disabled><span>Disponible muy pronto<\/span>[^]*9,99 €/);
    assert.match(panel,/Todavía no se puede contratar\. Estos son los precios con IVA incluido que tendrá cuando abra\./);assert.doesNotMatch(panel+barra,/plus-agree|desisti|Hoy pagas|Vende/)}
  assert.deepEqual([...lógica({enabled:true,linked:true,prices:precios,espera})],['Pediste la devolución de Plus el 20 de marzo de 2027. Podrás volver a contratarlo a partir del 20 de marzo de 2028.','','']);assert.match(lógica({enabled:true,linked:true,prices:precios})[1],/plus-agree[^]*data-plus-buy><span>Continuar al pago/);
  assert.match(lógica({plus:true,managed:true,desistir:{hasta:espera.pedido}})[1],/data-plus-manage[^]*desistir\.html/);
  const ficha=vm.runInNewContext(`(linked,plus,billing)=>{const ${etiqueta};`+'const window={},plusUntil=null,escapeHtml=x=>x,madrid=x=>x.toISOString().slice(0,10),dateText=x=>x,planPrice=()=>billing?.price?"1,99 €":"";'+perfil.slice(perfil.indexOf('  function planCard(){')).split(/\r?\n  }\r?\n/)[0]+'\n}return planCard()}',{Date});
  const fuera=ficha(false,false,null),apagada=ficha(true,false,{enabled:false,price:null,managed:false}),aEspera=ficha(true,false,{enabled:true,price:{},espera});
  assert.match(fuera,/data-plan-login>Entrar y descubrir Plus/);assert.match(apagada,/Ver planes: mensual o anual[^]*Todavía no se puede contratar\. Aquí verás el precio/);assert.match(aEspera,/Ver qué incluye/);for(const una of [fuera,apagada,aEspera])assert.doesNotMatch(una,/data-subscribe|desistir\.html/);
  assert.match(ficha(true,false,{enabled:true,price:{},espera}),/Pediste la devolución el 2027-03-20\. Podrás volver a contratarlo a partir del 2028-03-20/);assert.match(ficha(true,false,{enabled:true,price:{}}),/data-subscribe>Activar Plus · 1,99 €/);
  assert.match(ficha(true,true,{managed:true,desistir:{hasta:espera.pedido}}),/data-manage-plan[^]*desistir\.html/,'Quien ya paga lo conserva todo');
  assert.match(perfil,/PlusPage\?\.prefer\?\.\('month'\);openPlan\(\{mode:'perfil'\}\)/);
}

// La página: enseña lo que dice el servidor, pide confirmar en un segundo paso y escapa lo que escribe la gente.
{
  const pedidos=[],caja={innerHTML:'',querySelector:uno=>uno==='h2'?{focus(){}}:{addEventListener:(cuándo,hace)=>{toca[uno]=hace}}},toca={};
  const dato={estado:'abierto',plan:'year',importe:999,moneda:'eur',comprado:Date.parse('2027-03-20T12:00:00Z'),hasta:Date.parse('2027-04-03T12:00:00Z'),nombre:'<i>Yo</i>',correo:YO};let contesta=dato;
  const ctx=vm.createContext({document:{getElementById:()=>caja,documentElement:{lang:'es'},querySelectorAll:()=>[]},location:{hash:'#t=sub_1.firma',pathname:'/legal/desistir.html'},history:{state:null,replaceState:(a,b,url)=>{ctx.url=url}},URLSearchParams,encodeURIComponent,Intl,AbortSignal,Error,Object,JSON,fetch:async(url,{body})=>{pedidos.push(JSON.parse(body));return Response.json(contesta)}});
  const tic=()=>new Promise(listo=>setTimeout(listo,5));vm.runInContext(fs.readFileSync('dist/legal/desistir.js','utf8'),ctx);await tic();
  assert.equal(ctx.url,'/legal/desistir.html','El enlace no se queda en la barra');assert.deepEqual(pedidos,[{action:'desistir-ver',enlace:'sub_1.firma'}]);
  assert.match(caja.innerHTML,/3 de abril de 2027/);assert.ok(!caja.innerHTML.includes('<i>')&&!/motivo/i.test(caja.innerHTML));
  toca.form({preventDefault(){},target:{elements:{nombre:{value:'Yo'},correo:{value:YO,validity:{valid:true}}}}});assert.match(caja.innerHTML,/>Confirmar desistimiento</);assert.equal(pedidos.length,1,'Hasta confirmar no se manda nada');
  contesta={...dato,estado:'hecho',recibido:Date.parse('2027-03-23T10:05:09Z'),terminado:true,enviado:true};const botón={disabled:false};toca['[data-confirmar]']({target:botón});toca['[data-confirmar]']({target:botón});await tic();
  assert.deepEqual(pedidos.slice(1),[{action:'desistir',enlace:'sub_1.firma',nombre:'Yo',correo:YO}]);assert.match(caja.innerHTML,/23 de marzo de 2027, a las 11:05:09 \(hora de Madrid\)/);assert.match(llano(caja.innerHTML),/Te devolvemos <strong>9,99 €/);
  // Con el enlace: el correo tapado, a dónde va el acuse, y lo ya devuelto. Quien ya desistió no sale.
  const abre=async cuerpo=>{contesta=cuerpo;vm.runInContext(fs.readFileSync('dist/legal/desistir.js','utf8'),ctx);await tic();return llano(caja.innerHTML)};
  assert.match(await abre({...dato,nombre:'',correo:'',pista:'j•••@e•••.test'}),/También la mandaremos al correo de la compra, j•••@e•••\.test/);
  const hecho={...dato,nombre:undefined,correo:undefined,estado:'hecho',recibido:dato.comprado,terminado:true,enviado:true},parte=await abre({...hecho,devuelto:599,antes:400,disputa:0});
  assert.match(parte,/<strong>5,99 €<\/strong>.*Además, ya te habíamos devuelto 4,00 €/);assert.match(parte,/la confirmación por correo/);assert.doesNotMatch(parte,/undefined|Nombre/);
  // El año, avisado antes de confirmar y en el acuse. Sin nada que devolver porque no se vende, un mensaje corto.
  const vuelve=Date.parse('2028-03-23T12:00:00Z');await abre({...dato,vuelve});toca.form({preventDefault(){},target:{elements:{nombre:{value:'Yo'},correo:{value:YO,validity:{valid:true}}}}});
  assert.match(llano(caja.innerHTML),/23 de marzo de 2028/);assert.doesNotMatch(caja.innerHTML,/motivo|seguro que/i);assert.match(await abre({...hecho,vuelve}),/23 de marzo de 2028/);
  const banco=await abre({...hecho,devuelto:0,antes:0,disputa:999});assert.match(banco,/te lo devuelve el banco/);assert.doesNotMatch(banco,/Te devolvemos/);
}
// La misma página en inglés: todos sus estados sin una palabra en español, y el servidor contesta en inglés.
{
  const caja={innerHTML:'',querySelector:uno=>uno==='h2'?{focus(){}}:{addEventListener:(cuándo,hace)=>{toca[uno]=hace}}},toca={},cabeceras=[],otra={href:'https://juego.example.test/legal/desistir.html'};let contesta,estado=200,formulario=caja;
  const ctx=vm.createContext({document:{getElementById:uno=>uno==='desistir'?caja:formulario,documentElement:{lang:'en'},querySelectorAll:()=>[otra]},location:{hash:'#t=sub_1.firma',pathname:'/legal/en/desistir.html'},history:{state:null,replaceState(){}},URLSearchParams,Intl,AbortSignal,Error,Object,JSON,encodeURIComponent,fetch:async(url,{headers})=>{cabeceras.push(headers['X-Faraday-Idioma']);return Response.json(contesta,{status:estado})}});
  const mira=()=>{const texto=llano(caja.innerHTML);assert.doesNotMatch(texto.replace(/<[^>]+>/g,' '),/[ñ¿¡«»áéíóú]|undefined|\b(?:de|el|la|los|para|con|compra|nombre|correo|escríbenos|volver)\b/i);return texto};
  const abre=async(cuerpo,código=200)=>{contesta=cuerpo;estado=código;otra.href='https://juego.example.test/legal/desistir.html';vm.runInContext(fs.readFileSync('dist/legal/desistir.js','utf8'),ctx);await new Promise(listo=>setTimeout(listo,5));return mira()};
  const dato={estado:'abierto',plan:'year',importe:999,moneda:'eur',comprado:Date.parse('2027-03-20T12:00:00Z'),hasta:Date.parse('2027-04-03T12:00:00Z'),vuelve:Date.parse('2028-03-23T12:00:00Z'),nombre:'Me',correo:'',pista:'j•••@e•••.test'};
  assert.match(await abre(dato),/You have through <strong>April 3, 2027<\/strong>[^]*yearly plan, €9\.99, purchased on March 20, 2027[^]*We'll also send it to the email used for the purchase, j•••/);assert.equal(cabeceras[0],'en');
  assert.equal(otra.href,'https://juego.example.test/legal/desistir.html#t=sub_1.firma','Al cambiar de idioma no se pierde el enlace firmado');
  toca.form({preventDefault(){},target:{elements:{nombre:{value:'Me'},correo:{value:YO,validity:{valid:true}}}}});assert.match(mira(),/withdrawing from this contract[^]*subscribe to Plus again starting March 23, 2028[^]*>Confirm withdrawal</);
  const hecho={...dato,nombre:'Me',correo:YO,estado:'hecho',recibido:Date.parse('2027-03-23T10:05:09Z'),terminado:true,enviado:true,devuelto:599,antes:400,disputa:0};
  assert.match(await abre(hecho),/March 23, 2027, at 11:05:09.AM \(Madrid time\)[^]*We'll refund <strong>€5\.99<\/strong>[^]*We had also already refunded you €4\.00\.[^]*We've sent the confirmation to jugador@/);
  assert.match(await abre({...hecho,devuelto:0,antes:400,disputa:599,terminado:false,enviado:false,correo:undefined}),/We had already refunded you €4\.00\. You disputed €5\.99 with your bank[^]*finishing the refund[^]*We'll send the confirmation by email\./);
  assert.match(await abre({...dato,estado:'devuelta'}),/already been refunded/);assert.match(await abre({...dato,estado:'fuera'}),/withdraw through April 3, 2027\. .*“Manage my subscription”/);
  for(const [code,dice] of [['cuenta',/Which purchase is it\?[^]*“You now have Faraday Plus”[^]*Or use the <a href="terminos\.html#desistir">form in the terms/],['nada',/don't see any purchase/],['sin-venta',/isn't on sale yet/],['apple',/Subscriptions/],['enlace',/isn't valid/],['otro',/couldn't load your purchase/]])assert.match(await abre({error:'x',code},400),dice,code);
  formulario=null;assert.match(await abre({error:'x',code:'enlace'},400),/or write to us\./);
}

// ---------- Un año sin volver a contratar tras desistir (decisión de Luis del 30-12-2026) ----------
// El límite es el día, en Madrid. Quien desiste un 29 de febrero vuelve el 1 de marzo.
{
  const día=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(ms);
  for(const [pedido,vuelve] of [['2027-03-20T22:59:00Z','2028-03-20'],['2027-03-20T23:30:00Z','2028-03-21'],['2027-07-01T21:59:59Z','2028-07-01'],['2028-02-29T12:00:00Z','2029-03-01'],['2027-12-31T23:30:00Z','2029-01-01']]){
    const at=Date.parse(pedido);assert.equal(día(vuelveDesde(at)),vuelve,pedido);
    let ms=Date.parse(vuelve+'T00:00:00Z')-3*3600000;while(día(ms)<vuelve)ms+=60000; // El primer minuto de ese día en Madrid.
    assert.deepEqual([enEspera(at,at),enEspera(at,ms-1),enEspera(at,ms)],[true,true,false],pedido);
  }
}
// ---------- Del segundo repaso ----------
// Una «unpaid» no se arregla con otra tarjeta: deja contratar, y al pagarse la nueva se cancela la vieja sin devolver nada.
{
  const uno=await mundo(),{subscription}=await uno.comprar('month');uno.filas.get(PLAYER).until=0;
  const finge=sub=>sub.id===subscription&&sub.status==='active'?{...sub,status:'unpaid'}:sub;
  uno.billing=uno.montar({fetch:async(url,init)=>{const r=await uno.falso.fetch(url,init),dato=await r.json();return Response.json(dato.object==='subscription'?finge(dato):Array.isArray(dato.data)?{...dato,data:dato.data.map(finge)}:dato,{status:r.status})}});
  const {status,body}=await paga(uno);assert.equal(status,200);const nueva=uno.falso.pagar(sesión(uno,body.url));await entrega(uno);
  assert.deepEqual([vivas(uno),uno.devuelto(),uno.plus()],[[nueva.subscription],0,true]);
}
// Al borrar la cuenta, lo de otro jugador que comparta cliente no se toca, y que Stripe no deje cambiar una ya acabada no lo impide.
{
  const uno=await mundo(),{customer}=await uno.comprar('month'),página=await uno.stripe.checkout({player:OTRO,email:YO,customer,origin:WEB}),{subscription}=uno.falso.pagar(sesión(uno,página));
  await uno.billing.cancel({player:PLAYER,customer});assert.deepEqual([vivas(uno),uno.falso.ver('subscription',subscription).metadata.player],[[subscription],OTRO]);
  const dos=await mundo(),suya=await dos.comprar('month');await dos.stripe.cancelNow(suya.subscription);dos.corta=(m,r)=>m==='POST'&&/^\/subscriptions\//.test(r)?'antes':null;assert.equal(await dos.billing.cancel({player:PLAYER,customer:suya.customer}),0);
}
// La página lo sabe antes, el servidor no vende, el acuse lo dice y al año se puede.
{
  const uno=await mundo();await uno.comprar();assert.equal((await uno.billing.info(PLAYER)).espera,undefined);
  const visto=(await uno.ver()).body;assert.equal(visto.vuelve,vuelveDesde(uno.falso.ahora()));
  // Una página de pago abierta en otra pestaña se cierra al desistir.
  const otra=sesión(uno,await uno.stripe.checkout({player:PLAYER,email:YO,origin:WEB,plan:'month'}));
  const {body}=await uno.desistir();await entrega(uno);assert.equal(uno.falso.ver('checkout.session').find(una=>una.id===otra).status,'expired');
  assert.match(llano(uno.acuses()[0].textContent),/Podrás volver a contratar Plus a partir del 20 de marzo de 2028\./);
  const espera={pedido:body.recibido,desde:body.vuelve};assert.deepEqual((await uno.billing.info(PLAYER)).espera,espera);
  for(const días of [0,30,300]){uno.falso.adelantar(días*DAY);for(const plan of ['month','year']){const {status,body}=await paga(uno,plan);assert.deepEqual([status,body.code,body.espera],[409,'espera',espera]);assert.equal(body.error,'Pediste la devolución de Plus el 20 de marzo de 2027. Podrás volver a contratarlo a partir del 20 de marzo de 2028.')}}
  assert.equal(uno.falso.ver('checkout.session').filter(una=>una.status==='open').length,0);
  // Con la venta cerrada no se cuenta. Si no se puede mirar, no se dice nada, pero tampoco se vende.
  assert.equal((await uno.montar({},{venta:''}).info(PLAYER)).espera,undefined);
  const nuevo=uno.montar();uno.corta=()=>'antes';assert.equal((await nuevo.info(PLAYER)).espera,undefined);assert.equal((await paga(uno,'month',nuevo)).status,503);uno.corta=()=>null;
  uno.falso.adelantar(Date.parse('2028-03-19T22:59:59Z')-uno.falso.ahora());assert.equal((await paga(uno)).status,409);uno.falso.adelantar(1000);
  assert.equal((await uno.billing.info(PLAYER)).espera,undefined);assert.equal((await paga(uno)).status,200);
}
// No cuentan la compra que devolvimos por duplicada, ni una devolución a mano, ni darse de baja, ni lo de otro jugador.
{
  const uno=await mundo(),[a,b]=await Promise.all([paga(uno,'month'),paga(uno,'year')]);uno.falso.pagar(sesión(uno,a.body.url));uno.falso.adelantar(5000);uno.falso.pagar(sesión(uno,b.body.url));await entrega(uno);assert.equal(uno.devuelto(),999);
  uno.falso.devolver(uno.filas.get(PLAYER).ref);await entrega(uno);assert.ok(!uno.plus());assert.equal((await uno.billing.info(PLAYER)).espera,undefined);assert.equal((await paga(uno)).status,200);
  const dos=await mundo(),{subscription,customer}=await dos.comprar('month');await dos.stripe.cancelNow(subscription);await entrega(dos);assert.ok(!dos.plus());assert.equal((await dos.billing.info(PLAYER)).espera,undefined);assert.equal((await paga(dos)).status,200);
  const tres=await mundo();await tres.comprar();await tres.desistir();await entrega(tres);tres.filas.set(OTRO,{...tres.filas.get(PLAYER)});
  assert.equal((await tres.billing.info(OTRO)).espera,undefined);assert.equal((await tres.billing.action({action:'suscribirse',plan:'month',acepto:true},{player:OTRO,account:{email:YO},origin:WEB})).status,200);
}
console.log('desistimiento: OK');
