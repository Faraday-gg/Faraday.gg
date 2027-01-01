// Prueba el correo de Plus (lib/correo.mjs) y que el cobro no se enciende a medias (lib/stripe.mjs): cada variable que falta, la
// confirmación una sola vez, el aviso de renovación y las altas cerradas con clientes. Con el Stripe simulado y un Brevo de
// mentira; sin red.
import assert from 'node:assert/strict';
import {createCorreo,correoFromEnv,correoAlta,correoDesistimiento,correoRenovacion,correoDenuncias,fecha,últimoDía,uuidDe} from '../lib/correo.mjs';
import {titularFromEnv} from '../lib/titular.mjs';
import {conIdioma} from '../lib/idioma.mjs';
import {createBilling,createStripe,BILLING,PLUS_PRICES} from '../lib/stripe.mjs';
import {preparar} from '../scripts/stripe-preparar.mjs';
import {createSimulado} from '../scripts/stripe/simulado.mjs';

const DAY=86400000,WEB='https://juego.example.test',PLAYER='a'.repeat(64),YO='jugador@example.test',CLAVE='xkeysib-de-mentira';
const LEGAL={LEGAL_NOMBRE:'Nombre de <Mentira>',LEGAL_NIF:'00000000-FALSO',LEGAL_DOMICILIO:'Calle Inventada 0',LEGAL_CORREO:'contacto@example.test',LEGAL_TELEFONO:'000 000 000'},titular=titularFromEnv(LEGAL);
const llano=texto=>texto.replace(/\u00a0/g,' ');

// Un Brevo de mentira: guarda lo que se manda y, como el de verdad, recuerda cada clave 30 minutos. cae = [estado, código], o 'red'.
function brevo(ahora=Date.now){
  const enviados=[],vistos=new Map(),yo={enviados,peticiones:[],cae:null};
  yo.fetch=async(url,init)=>{
    const dato=JSON.parse(init.body),clave=dato.headers.idempotencyKey;yo.peticiones.push({url,init,dato});
    if(yo.cae==='red')throw Error('fallo con '+dato.to[0].email);
    if(yo.cae)return Response.json({code:yo.cae[1],message:'no vale '+dato.to[0].email},{status:yo.cae[0]});
    if(ahora()-(vistos.get(clave)??-Infinity)<30*60000)return Response.json({code:'duplicate_parameter',message:'x'},{status:400});
    vistos.set(clave,ahora());enviados.push(dato);return Response.json({messageId:'<1>'},{status:201});
  };
  return yo;
}

// El envío.
{
  assert.deepEqual([correoFromEnv({}).enabled,correoFromEnv({}).missing],[false,['BREVO_API_KEY','CORREO_REMITENTE']]);
  assert.deepEqual(correoFromEnv({BREVO_API_KEY:CLAVE,CORREO_REMITENTE:'sin arroba'}).missing,['CORREO_REMITENTE']);
  const falso=brevo(),correo=createCorreo({clave:CLAVE,remitente:'no-responder@example.test',fetch:falso.fetch}),carta={para:YO,responder:titular.correo,asunto:'Hola',texto:'t',html:'<p>h</p>',unico:'alta:sub_1'};
  await assert.rejects(createCorreo().enviar(carta),/no está configurado/);
  assert.deepEqual(await correo.enviar(carta),{enviado:true,repetido:false});
  const {url,init,dato}=falso.peticiones[0];assert.equal(url,'https://api.brevo.com/v3/smtp/email');assert.equal(init.headers['api-key'],CLAVE);
  assert.deepEqual(dato,{sender:{name:'Faraday.gg',email:'no-responder@example.test'},to:[{email:YO}],replyTo:{email:titular.correo},subject:'Hola',htmlContent:'<p>h</p>',textContent:'t',headers:{idempotencyKey:uuidDe('alta:sub_1')}});
  assert.match(uuidDe('a'),/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);assert.notEqual(uuidDe('a'),uuidDe('b'));
  assert.deepEqual(await correo.enviar(carta),{enviado:true,repetido:true},'duplicate_parameter es «ya enviado»');assert.equal(falso.enviados.length,1);
  for(const cae of ['red',[500,'x'],[401,'unauthorized'],[400,'invalid_parameter']]){falso.cae=cae;await assert.rejects(correo.enviar({...carta,unico:'otro'}),error=>!/jugador|xkeysib/.test(error.message)&&(cae==='red'||error.message.includes(String(cae[0]))))}
  falso.cae=null;await assert.rejects(correo.enviar({...carta,para:null}),/dirección/);
}

// Los textos.
{
  const datos={titular,plan:'year',importe:999,empieza:Date.parse('2026-10-20T22:30:00Z'),renueva:Date.parse('2027-10-20T22:30:00Z'),web:WEB},alta=correoAlta(datos),texto=llano(alta.texto);
  for(const trozo of ['9,99 € al año, IVA incluido','Empieza: 21 de octubre de 2026','Se renueva: 21 de octubre de 2027','tienes hasta el 4 de noviembre de 2026','NIF 00000000-FALSO','000 000 000','contacto@example.test','garantía legal','15 días antes','desisto de mi contrato','Firma (solo en papel)',WEB+'/legal/terminos.html'])assert.ok(texto.includes(trozo),trozo);
  assert.ok(alta.html.includes('Nombre de &#60;Mentira&#62;')&&!alta.html.includes('<Mentira>'),'HTML escapado');assert.ok(alta.html.includes(`<a href="${WEB}/">${WEB}/</a>`));
  assert.ok(!/faradio|≈/i.test(texto),'De los faradios no se dice nada');assert.ok(!texto.includes('Nos pediste empezar hoy'));
  assert.ok(correoAlta({...datos,pidióEmpezar:true,desistir:WEB+'/?desistir=x'}).texto.includes('Nos pediste empezar hoy'));
  const mes=llano(correoAlta({...datos,plan:'month',importe:199}).texto);assert.ok(mes.includes('1,99 € al mes')&&mes.includes('No tiene plazo fijo')&&!mes.includes('15 días antes'));
  assert.equal(fecha(últimoDía(Date.parse('2026-10-10T22:15:00Z'))),'25 de octubre de 2026','El cambio de hora no quita un día');
  const acuse=llano(correoDesistimiento({titular,nombre:'<i>Yo</i>',plan:'year',devuelto:999,comprado:datos.empieza,recibido:Date.parse('2026-10-25T10:05:09Z')}).texto);
  assert.match(acuse,/plan anual, compra del 21 de octubre de 2026\) el 25 de octubre de 2026 a las 11:05:09 \(hora de Madrid\)/);assert.ok(acuse.includes('Te devolvemos 9,99 €'));
  assert.ok(!correoDesistimiento({titular,nombre:'<i>Yo</i>',plan:'year',devuelto:999,comprado:0,recibido:0}).html.includes('<i>'));
  assert.match(llano(correoRenovacion({titular,importe:999,renueva:datos.renueva,web:WEB}).texto),/se renueva el 21 de octubre de 2027 por 9,99 €[\s\S]*Si no haces nada, se cobrará y tendrás Plus un año más/);
}

// Un cobro entero con el Stripe simulado. cambia = opciones de createStripe; t y c, otro titular u otro correo.
async function mundo({cambia={},t=titular,c}={}){
  let extra=0;const falso=createSimulado({now:()=>Date.parse('2026-12-30T10:00:00Z')+extra}),registro=[],filas=new Map(),post=brevo(falso.ahora);
  const {precios,secreto}=await preparar({clave:falso.clave,web:WEB,fetch:falso.fetch,fetchWeb:async()=>new Response('',{status:405}),decir(){}});
  const community={subscriptionOf:async uno=>filas.get(uno)||null,subscriptionRef:async uno=>filas.get(uno)?.ref,setSubscription:async(uno,until,source,ref,customer)=>{filas.set(uno,{until,source,ref,customer})}};
  const correo=c||createCorreo({clave:CLAVE,remitente:'no-responder@example.test',fetch:post.fetch});
  const montar=(más={},otros={})=>createBilling({stripe:createStripe({secret:falso.clave,webhookSecret:secreto,price:precios.month,priceYear:precios.year,fetch:falso.fetch,now:falso.ahora,...más}),community,titular:t,correo,venta:'abierta',now:falso.ahora,log:(...uno)=>registro.push(uno.join(' ')),...otros});
  const yo={falso,registro,filas,post,montar,billing:montar(cambia),pasa:ms=>{extra+=ms},plus:()=>filas.get(PLAYER)?.until>falso.ahora(),
    entregar:()=>falso.entregar((url,{raw,headers})=>yo.billing.webhook(raw,headers['Stripe-Signature'],WEB)),
    aviso:(evento)=>{const {raw,headers}=falso.firmar(evento,secreto);return yo.billing.webhook(raw,headers['Stripe-Signature'],WEB)},
    pedir:(action,más={})=>yo.billing.action({action,acepto:true,...más},{player:PLAYER,account:{email:YO},origin:WEB}),
    async comprar(plan='year'){const {status}=await yo.pedir('suscribirse',{plan});assert.equal(status,200);const hecho=falso.pagar(falso.ver('checkout.session')[0].id);await yo.entregar();return hecho}};
  return yo;
}

// No se enciende a medias: con todo, sí; sin cualquiera de las once cosas, no, y el registro dice cuál, sin valores.
{
  const todo=await mundo();assert.deepEqual([todo.billing.selling,todo.billing.missing,todo.registro],[true,[],[]]);assert.equal((await todo.billing.offer()).enabled,true);
  const casos=[...[['secret','STRIPE_SECRET_KEY'],['webhookSecret','STRIPE_WEBHOOK_SECRET'],['price','STRIPE_PRICE_ID'],['priceYear','STRIPE_PRICE_ID_YEAR']].map(([uno,nombre])=>[nombre,{cambia:{[uno]:''}}]),
    ...Object.keys(LEGAL).map(nombre=>[nombre,{t:titularFromEnv({...LEGAL,[nombre]:''})}]),
    ['BREVO_API_KEY',{c:createCorreo({remitente:'no-responder@example.test'})}],['CORREO_REMITENTE',{c:createCorreo({clave:CLAVE})}]];
  assert.equal(casos.length,11);
  for(const [nombre,opciones] of casos){
    const uno=await mundo(opciones),llamadas=uno.falso.llamadas.length;assert.deepEqual([uno.billing.selling,uno.billing.missing],[false,[nombre]],nombre);
    assert.deepEqual([await uno.billing.offer(),await uno.billing.info(PLAYER)],[{enabled:false,prices:{...PLUS_PRICES}},{enabled:false,price:null,prices:{...PLUS_PRICES},managed:false}]);
    assert.deepEqual([(await uno.pedir('suscribirse',{plan:'year'})).body.code,uno.falso.llamadas.length],['cobro',llamadas],'Ni se llama a Stripe');
    assert.equal(uno.registro.length,1);assert.ok(uno.registro[0].endsWith('Falta: '+nombre));assert.ok(!/sk_|whsec|price_|xkeysib|Inventada|@/.test(uno.registro[0]));
  }
  const nada=[];createBilling({stripe:createStripe(),community:{},log:una=>nada.push(una)});todo.montar({},{venta:'',log:una=>nada.push(una)});assert.deepEqual(nada,[],'Sin el interruptor está apagado a propósito: no se queja');
  // Con el interruptor puesto y nada más, o con otro valor, lo dice sin repetirlo.
  createBilling({stripe:createStripe(),community:{},titular:titularFromEnv({}),correo:createCorreo({}),venta:'abierta',log:una=>nada.push(una)});assert.equal(nada[0].match(/STRIPE_\w+|LEGAL_\w+|BREVO_API_KEY|CORREO_REMITENTE/g).length,11);
  assert.equal(todo.montar({},{venta:'si-1234',log:una=>nada.push(una)}).selling,false);assert.match(nada[1],/«abierta»/);assert.ok(!nada[1].includes('1234'));
  // En Vercel, una clave de pruebas es como no tener clave: ni vende ni atiende avisos.
  const pruebas=await mundo({cambia:{deVerdad:true}});assert.equal(pruebas.billing.selling,false);assert.match(pruebas.registro[0],/STRIPE_SECRET_KEY \(la que hay no es una clave real\)/);
  assert.equal((await pruebas.aviso({type:'invoice.paid',data:{object:{}}})).status,503);
  for(const clave of ['sk_live_mentira','rk_live_mentira'])assert.equal(createStripe({secret:clave,deVerdad:true}).enabled,true);
}

// La confirmación: una por contrato, aunque los avisos se repitan, lleguen a la vez o pasen más de 30 minutos.
{
  const uno=await mundo(),{subscription}=await uno.comprar(),{enviados}=uno.post;
  assert.ok(uno.plus());assert.equal(enviados.length,1);assert.equal(enviados[0].to[0].email,YO);assert.equal(enviados[0].replyTo.email,titular.correo);assert.match(enviados[0].textContent,/Nos pediste empezar hoy/);assert.match(enviados[0].textContent,/https:\/\/juego\.example\.test\/legal\/desistir\.html#t=sub_\w+\.[\w-]{43}/);assert.match(llano(enviados[0].textContent),/anual, 9,99 € al año/);
  assert.equal(uno.falso.ver('subscription',subscription).metadata.correo_alta,'si');assert.equal(uno.falso.ver('subscription',subscription).metadata.player,PLAYER,'No se pierde el jugador');
  const pagado=uno.falso.ver('event').find(evento=>evento.type==='invoice.paid');
  assert.equal((await uno.aviso(pagado)).status,200);uno.falso.adelantar(3*DAY);assert.equal((await uno.aviso(pagado)).status,200);assert.equal(uno.post.peticiones.length,1,'Ni se vuelve a pedir');
  // Dos avisos iguales a la vez, antes de apuntarlo: Brevo solo manda uno.
  const dos=await mundo();await dos.pedir('suscribirse',{plan:'month'});dos.falso.pagar(dos.falso.ver('checkout.session')[0].id);
  const evento=dos.falso.ver('event').find(una=>una.type==='invoice.paid');assert.deepEqual((await Promise.all([dos.aviso(evento),dos.aviso(evento)])).map(una=>una.status),[200,200]);assert.equal(dos.post.enviados.length,1);
  // Se renueva: otra factura pagada, pero no es otro contrato.
  await dos.entregar();dos.falso.adelantar(32*DAY);await dos.entregar();assert.equal(dos.falso.ver('invoice').length,2);assert.equal(dos.post.enviados.length,1);
  // Contratar otra vez, sí.
  dos.falso.cancelar(dos.falso.ver('subscription')[0].id,{alFinal:false});await dos.entregar();await dos.comprar('month');assert.equal(dos.post.enviados.length,2);
}
// Si el correo falla, Plus se activa igual, Stripe repite el aviso y entonces sale. En el registro no hay direcciones.
{
  const uno=await mundo();uno.post.cae=[500,'x'];const {subscription}=await uno.comprar();
  assert.ok(uno.plus());assert.equal(uno.falso.pendientes.length,1);assert.equal(uno.post.enviados.length,0);assert.match(uno.registro.join(),/sub_\w+ \(correo\): Brevo respondió 500/);
  uno.post.cae='red';await uno.entregar();assert.equal(uno.falso.pendientes.length,1);
  uno.post.cae=null;uno.falso.adelantar(DAY);await uno.entregar();await uno.entregar();assert.deepEqual([uno.falso.pendientes.length,uno.post.enviados.length],[0,1]);assert.ok(!/@/.test(uno.registro.join()));
  assert.equal(uno.falso.ver('subscription',subscription).metadata.correo_alta,'si');
}

// El aviso de renovación: solo el anual, con más de 15 días, una vez por periodo y nunca a quien está de baja.
{
  const uno=await mundo(),{subscription}=await uno.comprar(),{enviados}=uno.post,fin=uno.falso.ver('subscription',subscription).items.data[0].current_period_end*1000;
  uno.falso.adelantar(fin-31*DAY-uno.falso.ahora());await uno.entregar();assert.equal(enviados.length,1);
  uno.falso.adelantar(2*DAY);await uno.entregar();assert.equal(enviados.length,2);assert.match(llano(enviados[1].subject),/se renueva el 30 de diciembre de 2027/);assert.equal(uno.registro.length,0);
  const evento=uno.falso.ver('event').find(una=>una.type==='invoice.upcoming');assert.equal(evento.data.object.id,undefined);
  uno.falso.adelantar(DAY);await uno.aviso(evento);assert.equal(uno.post.peticiones.length,2);
  uno.falso.adelantar(365*DAY);await uno.entregar();assert.equal(enviados.length,3,'El año siguiente, otro');
  // Con menos de 15 días sale igual, pero se dice.
  const tarde=await mundo();await tarde.comprar();tarde.falso.adelantar(355*DAY);await tarde.entregar();assert.match(tarde.registro.join(),/menos de 15 días/);assert.equal(tarde.post.enviados.length,2);
  const baja=await mundo(),hecho=await baja.comprar();baja.falso.cancelar(hecho.subscription);await baja.aviso({...evento,data:{object:{...evento.data.object,parent:{subscription_details:{subscription:hecho.subscription}}}}});assert.equal(baja.post.enviados.length,1);
  const mensual=await mundo(),suyo=await mensual.comprar('month');await mensual.aviso({...evento,data:{object:{...evento.data.object,parent:{subscription_details:{subscription:suyo.subscription}}}}});assert.equal(mensual.post.enviados.length,1);
}

// Dejar de vender es quitar una sola cosa, y quien ya paga no lo nota: portal, renovación, avisos, baja y borrar la cuenta.
for(const [quita,más,otros] of [['STRIPE_PRICE_ID',{price:''},{}],['STRIPE_PRICE_ID_YEAR',{priceYear:''},{}],['LEGAL_TELEFONO',{},{titular:titularFromEnv({...LEGAL,LEGAL_TELEFONO:''})}],['BREVO_API_KEY',{},{correo:createCorreo()}]]){
  const uno=await mundo(),{subscription,customer}=await uno.comprar('month');uno.billing=uno.montar(más,otros);assert.deepEqual(uno.billing.missing.slice(0,1),[quita]);
  assert.equal((await uno.billing.info(PLAYER)).managed,true);assert.equal((await uno.billing.info(PLAYER)).enabled,false);
  assert.equal((await uno.pedir('gestionar-suscripcion')).status,200);assert.equal((await uno.pedir('suscribirse')).body.code,'cobro');
  const antes=uno.filas.get(PLAYER).until;uno.falso.adelantar(32*DAY);await uno.entregar();assert.ok(uno.plus()&&uno.filas.get(PLAYER).until>antes,'La renovación se apunta');assert.equal(uno.falso.pendientes.length,0);
  uno.falso.cancelar(subscription);await uno.entregar();assert.ok(uno.plus());uno.falso.adelantar(32*DAY);await uno.entregar();assert.ok(!uno.plus());
  // Contrata justo antes de cerrar y borra la cuenta después.
  uno.billing=uno.montar();const otra=await uno.comprar('month');uno.billing=uno.montar(más,otros);assert.equal(await uno.billing.cancel({customer}),1);assert.equal(uno.falso.ver('subscription',otra.subscription).status,'canceled');
  assert.equal(await uno.billing.closeCheckouts({player:PLAYER,email:YO,customer}),0);
}
// Pagó con la página ya abierta y el correo apagado: tiene Plus, se dice y no se insiste.
{
  const uno=await mundo();await uno.pedir('suscribirse',{plan:'year'});uno.falso.pagar(uno.falso.ver('checkout.session')[0].id);uno.billing=uno.montar({}, {correo:createCorreo()});
  await uno.entregar();assert.ok(uno.plus());assert.equal(uno.falso.pendientes.length,0);assert.match(uno.registro.join('\n'),/no se manda el correo de alta\. Falta: BREVO_API_KEY/);
}

// Cada correo va en el idioma de quien lo recibe, no en el de quien hace la petición. Si no se sabe, en español.
{
  const recibe=async(idiomaDeJugador,pide)=>{
    const uno=await mundo();uno.billing=uno.montar({},idiomaDeJugador?{idiomaDeJugador}:{});
    return conIdioma(pide,async()=>{
      const {subscription}=await uno.comprar(),fin=uno.falso.ver('subscription',subscription).items.data[0].current_period_end*1000;
      uno.falso.adelantar(2*DAY);const {status,body}=await uno.billing.withdraw({action:'desistir',nombre:'Ana',correo:YO},{player:PLAYER});assert.deepEqual([status,body.enviado],[200,true]);
      const otro=await mundo();otro.billing=otro.montar({},idiomaDeJugador?{idiomaDeJugador}:{});await otro.comprar();otro.falso.adelantar(fin-29*DAY-otro.falso.ahora());await otro.entregar();
      const cartas=[...uno.post.enviados,otro.post.enviados[1]].map(({subject,textContent,htmlContent})=>[subject,textContent,htmlContent].map(texto=>llano(texto).replace(/sub_\w+\.[\w-]{43}/g,'sub')));assert.equal(cartas.length,3);return cartas;
    });
  };
  const nadie=await recibe(null,'es'),español=await recibe(async()=>'es','en'),raro=await recibe(async()=>undefined,'en'),inglés=await recibe(async uno=>uno===PLAYER?'en':'es','es');
  assert.deepEqual(español,nadie);assert.deepEqual(raro,nadie);
  assert.deepEqual(nadie.map(([asunto])=>asunto),['Ya tienes Faraday Plus','Hemos recibido tu desistimiento de Faraday Plus','Tu Plus anual se renueva el 30 de diciembre de 2027']);
  assert.deepEqual(inglés.map(([asunto])=>asunto),['You now have Faraday Plus',"We've received your withdrawal from Faraday Plus",'Your yearly Plus renews on December 30, 2027']);
  // Ningún resto en español, ni en el texto ni en el HTML (los nombres de archivo y los datos del titular no cuentan).
  for(const carta of inglés)for(const parte of carta){
    const suyo=[...Object.values(LEGAL),'Nombre de &#60;Mentira&#62;','terminos.html','desistir.html','juego.example.test'].reduce((texto,uno)=>texto.replaceAll(uno,''),parte);
    assert.doesNotMatch(suyo,/[áéíóúñ¿¡«»]|\b(?:el|la|los|las|de|del|tu|que|para|con|por|hasta|correo|hora|lang="es")\b/i);
  }
  const [alta,acuse,renueva]=inglés.map(([,texto])=>texto);
  assert.match(alta,/yearly, €9\.99 per year, VAT included/);assert.match(alta,/14 calendar days/);assert.match(alta,/within 14 days at most/);assert.match(alta,/you have through January 13, 2027/);assert.match(alta,/\/legal\/en\/desistir\.html#t=sub/);assert.match(alta,/\/legal\/en\/terminos\.html/);
  assert.match(acuse,/on January 1, 2027 at 11:00:00 AM \(Madrid time\)/);assert.match(acuse,/We'll refund €9\.99/);assert.match(renueva,/on December 30, 2027 for €9\.99, VAT included/);
  assert.match(inglés[0][2],/<html lang="en">/);assert.match(nadie[0][2],/<html lang="es">/);
  // El del equipo, siempre en español, aunque la denuncia la ponga quien juega en inglés.
  const denuncia={modo:'una',panel:WEB,denuncias:[{id:1,kind:'amigo',reason:'spam',at:0}]};assert.deepEqual(conIdioma('en',()=>correoDenuncias(denuncia)),correoDenuncias(denuncia));
}
assert.equal(BILLING.notice,15*DAY);
console.log('correo: OK');
