// Prueba el desistimiento de Plus en 14 días (decisión 0164): el plazo, los dos toques, los fallos a medias, el enlace firmado sin
// cuenta, las devoluciones y disputas en Stripe, la compra de Apple y que el correo y los términos digan lo mismo. Con el Stripe
// simulado y un Brevo de mentira; sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createCorreo,condiciones,enPlazo,últimoDía} from '../lib/correo.mjs';
import {titularFromEnv,rellenarLegales} from '../lib/titular.mjs';
import {createBilling,createStripe,TERMS} from '../lib/stripe.mjs';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {preparar} from '../scripts/stripe-preparar.mjs';
import {createSimulado} from '../scripts/stripe/simulado.mjs';

const DAY=86400000,WEB='https://juego.example.test',PLAYER='a'.repeat(64),OTRO='b'.repeat(64),YO='jugador@example.test',QUIEN={nombre:'Nombre de Mentira',correo:YO};
const titular=titularFromEnv({LEGAL_NOMBRE:'Nombre de Mentira',LEGAL_NIF:'00000000-FALSO',LEGAL_DOMICILIO:'Calle Inventada 0',LEGAL_CORREO:'contacto@example.test',LEGAL_TELEFONO:'000 000 000'});
const llano=texto=>texto.replace(/\u00a0/g,' ');

// corta(método, ruta) = 'antes' (Stripe no llega a hacerlo) o 'después' (lo hace y se pierde la respuesta).
async function mundo({desde='2027-03-20T22:30:00Z'}={}){
  let extra=0;const falso=createSimulado({now:()=>Date.parse(desde)+extra}),filas=new Map(),enviados=[],registro=[],vistos=new Set();
  const {precios,secreto}=await preparar({clave:falso.clave,web:WEB,fetch:falso.fetch,fetchWeb:async()=>new Response('',{status:405}),decir(){}});
  const yo={falso,filas,enviados,registro,corta:()=>null,cae:false};
  const red=async(url,init={})=>{
    const cuándo=yo.corta(init.method,new URL(url).pathname.replace('/v1',''));if(cuándo==='antes')return Response.json({error:{message:'caído'}},{status:500});
    const respuesta=await falso.fetch(url,init);if(cuándo==='después')throw Error('se perdió la respuesta');return respuesta;
  };
  const community={subscriptionOf:async uno=>filas.get(uno)||null,subscriptionRef:async uno=>filas.get(uno)?.ref,setSubscription:async(uno,until,source,ref,customer)=>{filas.set(uno,{until,source,ref,customer})}};
  const correo=createCorreo({clave:'de-mentira',remitente:'no-responder@example.test',fetch:async(url,{body})=>{
    if(yo.cae)return Response.json({code:'x'},{status:500});
    const dato=JSON.parse(body),clave=dato.headers.idempotencyKey;if(vistos.has(clave))return Response.json({code:'duplicate_parameter'},{status:400});vistos.add(clave);enviados.push(dato);return Response.json({},{status:201});
  }});
  const montar=(más={},otros={})=>createBilling({stripe:createStripe({secret:falso.clave,webhookSecret:secreto,price:precios.month,priceYear:precios.year,fetch:red,now:falso.ahora,...más}),community,titular,correo,now:falso.ahora,log:(...uno)=>registro.push(uno.join(' ')),...otros});
  return Object.assign(yo,{montar,billing:montar(),plus:()=>filas.get(PLAYER)?.until>falso.ahora(),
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
  // Un contrato nuevo abre otro plazo.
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
  const dos=await mundo();await dos.comprar();dos.billing=dos.montar({price:''});assert.equal(dos.billing.selling,false);assert.ok((await dos.billing.info(PLAYER)).desistir);assert.equal((await dos.desistir()).body.terminado,true);
  dos.billing=dos.montar({secret:''});assert.equal((await dos.ver()).status,503);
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
  const web=llano(rellenarLegales(html,titular).replace(/<[^>]+>/g,'')).toLowerCase();
  for(const plan of ['month','year'])for(const una of condiciones({titular,plan,importe:plan==='year'?999:199,moneda:'eur'}))for(const frase of (typeof una==='string'?una:Array.isArray(una)?una[1]:una.título==='Condiciones de Faraday Plus'?'':una.título).split(/(?<=\p{L}\.) /u))
    assert.ok(web.includes(llano(frase).toLowerCase().replace(/, iva incluido\.$/,'')),'Falta en los términos: '+frase);
  assert.ok(html.includes('href="desistir.html"'));assert.doesNotMatch(html.slice(html.indexOf('7. Suscripción Plus')),/faradio|retirar los premios/i);
}

// La página: enseña lo que dice el servidor, pide confirmar en un segundo paso y escapa lo que escribe la gente.
{
  const pedidos=[],caja={innerHTML:'',querySelector:uno=>uno==='h2'?{focus(){}}:{addEventListener:(cuándo,hace)=>{toca[uno]=hace}}},toca={};
  const dato={estado:'abierto',plan:'year',importe:999,moneda:'eur',comprado:Date.parse('2027-03-20T12:00:00Z'),hasta:Date.parse('2027-04-03T12:00:00Z'),nombre:'<i>Yo</i>',correo:YO};let contesta=dato;
  const ctx=vm.createContext({document:{getElementById:()=>caja},location:{hash:'#t=sub_1.firma',pathname:'/legal/desistir.html'},history:{state:null,replaceState:(a,b,url)=>{ctx.url=url}},URLSearchParams,Intl,AbortSignal,Error,Object,JSON,fetch:async(url,{body})=>{pedidos.push(JSON.parse(body));return Response.json(contesta)}});
  const tic=()=>new Promise(listo=>setTimeout(listo,5));vm.runInContext(fs.readFileSync('dist/legal/desistir.js','utf8'),ctx);await tic();
  assert.equal(ctx.url,'/legal/desistir.html','El enlace no se queda en la barra');assert.deepEqual(pedidos,[{action:'desistir-ver',enlace:'sub_1.firma'}]);
  assert.match(caja.innerHTML,/3 de abril de 2027/);assert.ok(!caja.innerHTML.includes('<i>')&&!/motivo/i.test(caja.innerHTML));
  toca.form({preventDefault(){},target:{elements:{nombre:{value:'Yo'},correo:{value:YO,validity:{valid:true}}}}});assert.match(caja.innerHTML,/>Confirmar desistimiento</);assert.equal(pedidos.length,1,'Hasta confirmar no se manda nada');
  contesta={...dato,estado:'hecho',recibido:Date.parse('2027-03-23T10:05:09Z'),terminado:true,enviado:true};const botón={disabled:false};toca['[data-confirmar]']({target:botón});toca['[data-confirmar]']({target:botón});await tic();
  assert.deepEqual(pedidos.slice(1),[{action:'desistir',enlace:'sub_1.firma',nombre:'Yo',correo:YO}]);assert.match(caja.innerHTML,/23 de marzo de 2027, a las 11:05:09 \(hora de Madrid\)/);assert.match(llano(caja.innerHTML),/Te devolvemos <strong>9,99 €/);
}
console.log('desistimiento: OK');
