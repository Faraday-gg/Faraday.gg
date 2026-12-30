// Prueba el cobro de Plus en este ordenador, sin tocar producción (guía: docs/plus-web.md). El juego de verdad, con cuentas
// de mentira y los datos en una carpeta temporal que se borra al cerrar.
//   node scripts/probar-cobro.mjs                 con un Stripe de mentira: no hace falta cuenta ni internet
//   node scripts/probar-cobro.mjs --stripe        con tu Stripe en modo de pruebas: pide la clave, oculta
//   node scripts/probar-cobro.mjs --cerrada       con la venta cerrada: lo que se ve sin PLUS_VENTA=abierta
//   Con STRIPE_SECRET_KEY puesta usa Stripe sin preguntar. --puerto 4451 si el 4450 está ocupado.
// El correo no sale a ningún sitio: se ve en /prueba. Los datos del titular también son de mentira.
// Una clave real se rechaza antes de hacer nada. De Supabase no usa ninguna variable.
// Los avisos de Stripe no llegan a este ordenador: se leen con GET /v1/events y se entregan firmados al servidor local.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHmac,randomBytes} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createStripe,STRIPE_EVENTS} from '../lib/stripe.mjs';
import {createCorreo} from '../lib/correo.mjs';
import {titularFromEnv} from '../lib/titular.mjs';
import {servirCuentas,CÓDIGO} from './ios/simulador/cuentas.mjs';
import {createSimulado} from './stripe/simulado.mjs';
import {Aviso,askHidden,cliente,modeOf,preparar} from './stripe-preparar.mjs';

export const CORREO='prueba@example.com';
export const TITULAR=titularFromEnv({LEGAL_NOMBRE:'Nombre de Mentira',LEGAL_NIF:'00000000-FALSO',LEGAL_DOMICILIO:'Calle Inventada 0, 00000 Ningún Sitio',LEGAL_CORREO:'contacto@example.com',LEGAL_TELEFONO:'000 000 000'});
const RAÍZ=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),DÍA=86400000,INTENTOS=5;
const esc=texto=>String(texto??'').replace(/[&<>"']/g,uno=>`&#${uno.charCodeAt(0)};`);
const euros=céntimos=>(céntimos/100).toFixed(2).replace('.',',')+' €';
const fecha=ms=>new Date(ms).toLocaleString('es-ES',{timeZone:'Europe/Madrid',dateStyle:'long',timeStyle:'short'});
const ESTADOS={active:'activa',past_due:'cobro fallido, reintentando',canceled:'terminada',unpaid:'sin pagar',incomplete:'primer pago sin terminar',incomplete_expired:'primer pago caducado',trialing:'de prueba',paused:'en pausa'};

// clave vacía = Stripe de mentira. venta = PLUS_VENTA. fetch: solo para las pruebas. cada = cada cuánto se miran los avisos de Stripe.
export async function arrancar({clave='',puerto=4450,venta='abierta',fetch:pedir=globalThis.fetch,cada=3000,decir=console.log}={}){
  if(clave&&modeOf(clave)==='real')throw new Aviso('Esa clave es REAL: mueve dinero de verdad. Aquí solo valen las de pruebas, que empiezan por sk_test_. No se ha hecho nada.');
  // Aunque haya variables de producción puestas, aquí no se usan.
  for(const una of Object.keys(process.env))if(/^(SUPABASE|STRIPE|APPLE|OPENAI|ADSENSE|ADS|REVIEW|CRON|MODERATION|VERCEL|LEGAL|BREVO|CORREO|PLUS)(_|$)/.test(una))delete process.env[una];
  const falso=clave?null:createSimulado(),llave=clave||falso.clave,red=falso?falso.fetch:pedir,ahora=falso?falso.ahora:Date.now,stripe=cliente(llave,red);
  const secreto='whsec_'+randomBytes(24).toString('hex'),desde=Math.floor(ahora()/1000)-300;
  const {precios}=await preparar({clave:llave,web:`http://127.0.0.1:${puerto}`,fetch:red,decir:línea=>{if(!falso&&/^(Hecho|OJO: El precio)/.test(línea))decir(línea)}});
  let origen='',suscripción=null,últimoMensaje='',quejado=false,cerrado=false,reloj;
  // Brevo de mentira: guarda los correos, sin mandarlos, y no repite uno con la misma clave.
  const correos=[],correo=createCorreo({clave:'de-mentira',remitente:'no-responder@example.com',fetch:async(url,{body})=>{
    const dato=JSON.parse(body);if(correos.some(uno=>uno.headers.idempotencyKey===dato.headers.idempotencyKey))return Response.json({code:'duplicate_parameter'},{status:400});
    correos.push({...dato,cuándo:ahora()});return Response.json({messageId:'<de-mentira>'},{status:201});
  }});
  const sesiones=new Set(),entregados=new Set(),fallos=new Map();

  // Lo que pide el servidor a Stripe. Se apuntan las páginas de pago de esta prueba, y las de mentira se abren aquí.
  async function puente(url,opciones){
    const respuesta=await red(url,opciones),ruta=new URL(url).pathname;
    if(opciones?.method!=='POST'||!respuesta.ok||!/\/(checkout|billing_portal)\/sessions$/.test(ruta))return respuesta;
    const dato=await respuesta.json();if(ruta.includes('checkout'))sesiones.add(dato.id);
    if(falso)dato.url=`${origen}/simulado/${ruta.includes('checkout')?'pago':'portal'}/${dato.id}`;
    return Response.json(dato);
  }

  // Lee los avisos nuevos y los entrega, del más viejo al más nuevo. Uno que falla se repite en la siguiente vuelta.
  async function entregar(){
    const nuevos=(await stripe.all('/events',{types:STRIPE_EVENTS,created:{gte:desde}})).filter(uno=>!entregados.has(uno.id)).reverse().sort((a,b)=>a.created-b.created);
    for(const aviso of nuevos){
      const raw=JSON.stringify(aviso),t=Math.floor(ahora()/1000),objeto=aviso.data.object;
      if(aviso.type==='checkout.session.completed'&&sesiones.has(objeto.id))suscripción=objeto.subscription;
      const {status}=await fetch(origen+'/api/stripe',{method:'POST',headers:{'Content-Type':'application/json','Stripe-Signature':`t=${t},v1=${createHmac('sha256',secreto).update(`${t}.${raw}`).digest('hex')}`},body:raw});
      const veces=(fallos.get(aviso.id)||0)+1;
      if(status===200){entregados.add(aviso.id);decir(`Aviso entregado al juego: ${aviso.type}`)}
      else{fallos.set(aviso.id,veces);if(veces>=INTENTOS)entregados.add(aviso.id);decir(`El juego no ha aceptado el aviso ${aviso.type} (${status})${veces>=INTENTOS?'. No se insiste más':'. Se repetirá'}`)}
    }
  }
  let cola=Promise.resolve();
  const leer=()=>{const una=cola.then(entregar);cola=una.catch(()=>{});return una};
  const vigilar=()=>{reloj=setTimeout(async()=>{
    try{await leer();quejado=false}catch(error){if(!quejado&&!cerrado)decir('No se han podido leer los avisos de Stripe; se sigue intentando. '+stripe.clean(error?.message));quejado=true}
    if(!cerrado)vigilar();
  },cada)};

  // --- Lo que se puede hacer desde el panel ---
  async function viva(){
    const sub=suscripción&&await stripe.call('GET','/subscriptions/'+suscripción);
    if(!sub||!['active','past_due','trialing'].includes(sub.status))throw new Aviso('No hay ninguna suscripción en marcha. Contrata Plus antes en el juego.');
    return sub;
  }
  const final=sub=>Math.max(...sub.items.data.map(uno=>uno.current_period_end))*1000;
  // Antes del final se para 20 días antes, para que llegue el correo de renovación con su fecha.
  const acercar=async sub=>{const falta=final(sub)-20*DÍA-ahora();if(falta>0){falso.adelantar(falta);await leer()}};
  const pasar=días=>()=>{falso.adelantar(días*DÍA);return `Han pasado ${días} días.`};
  const TIEMPO={
    periodo:['Adelantar al final del periodo','Se renueva o, si estaba de baja, termina.',async()=>{const sub=await viva();await acercar(sub);falso.adelantar(Math.max(0,final(sub)-ahora()));return sub.cancel_at_period_end?'Ha terminado el periodo pagado: ya no debe tener Plus.':'Ha terminado el periodo y ha tocado renovar.'}],
    fallo:['Adelantar y que falle el cobro','El juego deja Plus tres días más mientras Stripe reintenta.',async()=>{const sub=await viva();if(sub.cancel_at_period_end)throw new Aviso('Está de baja: ya no hay cobro que pueda fallar.');await acercar(sub);falso.fallarCobro(sub.id);return 'El cobro de la renovación ha fallado. Sigue con Plus unos días. Se arregla en «Gestionar mi suscripción».'}],
    dias3:['Pasan 3 días','',pasar(3)],mes:['Pasan 30 días','',pasar(30)]
  };
  const ACCIONES={
    baja:['Baja al final del periodo','Sigue con Plus hasta la fecha pagada.',async()=>{const sub=await viva();await stripe.call('POST','/subscriptions/'+sub.id,{cancel_at_period_end:true});return `Dada de baja. Debe seguir con Plus hasta el ${fecha(final(sub))}.`}],
    ya:['Baja inmediata','Pierde Plus ahora. No devuelve el dinero.',async()=>{await stripe.call('DELETE','/subscriptions/'+(await viva()).id);return 'Cancelada: ya no debe tener Plus.'}],
    devolver:['Devolver el último cobro','Quita Plus y cancela la suscripción: no se vuelve a cobrar.',async()=>{
      if(!suscripción)throw new Aviso('Todavía no hay ningún cobro que devolver.');
      const factura=(await stripe.all('/invoices',{subscription:suscripción,status:'paid'}))[0],pago=factura&&(await stripe.all('/invoice_payments',{invoice:factura.id,status:'paid'}))[0]?.payment.payment_intent;
      if(!pago)throw new Aviso('No hay ningún cobro que devolver.');
      await stripe.call('POST','/refunds',{payment_intent:pago});return `Devueltos ${euros(factura.amount_paid)}. Ya no debe tener Plus y la suscripción se cancela.`}],
    ...(falso?TIEMPO:{})
  };

  // --- Páginas ---
  const página=(título,cuerpo)=>`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(título)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#f3f4f6;color:#16181d;font:16px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}.cinta{background:#ffd43b;padding:12px 16px;text-align:center;font-weight:700}
main{max-width:520px;margin:0 auto;padding:20px 16px}h1{font-size:24px;line-height:1.2}form{margin:0 0 12px}button{width:100%;min-height:48px;border:0;border-radius:10px;background:#1f3fd1;color:#fff;font:inherit;font-weight:600;padding:10px}
iframe{width:100%;height:320px;border:1px solid #d5d8de;border-radius:10px;background:#fff}small{display:block;color:#555b66;margin-top:4px}.nota{background:#fff;border-radius:10px;padding:12px 16px;margin-bottom:20px}.nota p{margin:4px 0}a{color:#1f3fd1}</style>
<div class="cinta">${falso?'DE MENTIRA · Esto no es Stripe y nadie cobra nada':'PRUEBAS · Dinero de mentira'}</div><main><h1>${esc(título)}</h1>${cuerpo}</main></html>`;
  const botón=(ruta,texto,nota='')=>`<form method="post" action="${esc(ruta)}"><button>${esc(texto)}</button>${nota?`<small>${esc(nota)}</small>`:''}</form>`;
  const cuadro=(...líneas)=>`<div class="nota">${líneas.filter(Boolean).map(una=>`<p>${esc(una)}</p>`).join('')}</div>`;
  async function panel(){
    const sub=suscripción?await stripe.call('GET','/subscriptions/'+suscripción):null,fila=sub&&await servidor.almacén.community.subscriptionOf(sub.metadata?.player),precio=sub?.items.data[0].price;
    return página('Panel de la prueba',(últimoMensaje?cuadro(últimoMensaje):'')+cuadro(`Fecha de la prueba: ${fecha(ahora())}`,
      sub?`Suscripción: ${ESTADOS[sub.status]||sub.status}, ${euros(precio.unit_amount)} al ${precio.recurring.interval==='year'?'año':'mes'}`:'Todavía no hay suscripción. Contrata Plus en el juego.',
      sub?.cancel_at_period_end&&sub.status!=='canceled'&&'De baja: no se vuelve a cobrar',
      sub&&(fila?.until>ahora()?`En el juego: tiene Plus hasta el ${fecha(fila.until)}`:'En el juego: no tiene Plus'))+
      Object.entries(ACCIONES).map(([nombre,[texto,nota]])=>botón('/prueba/'+nombre,texto,nota)).join('')+
      `<h2>Correos</h2>${correos.length?correos.map(uno=>cuadro(`${fecha(uno.cuándo)} · Para ${uno.to[0].email}`,uno.subject)+`<iframe sandbox title="${esc(uno.subject)}" srcdoc="${esc(uno.htmlContent)}"></iframe>`).reverse().join(''):cuadro('Todavía no se ha mandado ninguno.')}`+
      `<p>Después de cada botón, vuelve al juego y recarga la página.${falso?'':' Los avisos tardan unos segundos. Renovar, fallar un cobro y adelantar el tiempo solo se puede con el Stripe de mentira.'}</p><p><a href="/">Volver al juego</a></p>`);
  }
  function pago(id,paso){
    const sesión=falso.ver('checkout.session',id),ruta='/simulado/pago/'+id;
    if(sesión.status!=='open')return página('Página de pago',cuadro('Esta página de pago ya está cerrada.')+'<p><a href="/">Volver al juego</a></p>');
    if(paso==='autenticar')return página('Tu banco pregunta si eres tú',botón(ruta+'/buena','Sí, confirmar el pago')+botón(ruta+'/rechazada','No confirmar'));
    return página('Página de pago',(paso==='rechazada'?cuadro('Pago rechazado. No se ha cobrado nada: puedes probar otra tarjeta.'):'')+cuadro('Faraday Plus: '+euros(sesión.amount_total),'Correo: '+(sesión.customer_email||falso.ver('customer').find(uno=>uno.id===sesión.customer)?.email||''),sesión.custom_text?.submit?.message)+
      botón(ruta+'/buena','Pagar con una tarjeta buena')+botón(ruta+'/rechazada','Pagar con una tarjeta rechazada')+botón(ruta+'/autenticar','Pagar con una que pide confirmación')+`<p><a href="${esc(sesión.cancel_url)}">Volver sin pagar</a></p>`);
  }
  // La última suscripción del cliente que ha abierto el portal.
  const delPortal=id=>falso.ver('subscription').find(una=>una.customer===falso.ver('billing_portal.session',id).customer);
  function portal(id){
    const sub=delPortal(id),ruta='/simulado/portal/'+id,facturas=falso.ver('invoice').filter(una=>una.customer===sub.customer),viva=sub.status!=='canceled',debe=viva&&facturas[0]?.status==='open';
    return página('Gestionar la suscripción',cuadro(`Suscripción: ${ESTADOS[sub.status]}`,viva&&(sub.cancel_at_period_end?`De baja: termina el ${fecha(final(sub))}`:`Se renueva el ${fecha(final(sub))}`),...facturas.map(una=>`Recibo ${una.number}: ${euros(una.total)}, ${una.status==='paid'?'pagado':'sin pagar'}`))+
      (debe?botón(ruta+'/tarjeta','Cambiar la tarjeta y pagar'):'')+(!viva?'':sub.cancel_at_period_end?botón(ruta+'/seguir','No cancelar'):botón(ruta+'/baja','Cancelar la suscripción','Al final del periodo pagado.'))+`<p><a href="${esc(falso.ver('billing_portal.session',id).return_url)}">Volver al juego</a></p>`);
  }

  async function extra(req,res,url){
    const [zona,clase,id,paso]=url.pathname.slice(1).split('/'),suya=zona==='simulado'&&falso&&['pago','portal'].includes(clase);
    if(!suya&&!(zona==='prueba'&&(!clase||Object.hasOwn(ACCIONES,clase))))return false;
    const html=(status,texto)=>{res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(texto)},ir=a=>{res.writeHead(303,{Location:a});res.end()};
    // Solo desde este ordenador y, los botones, solo desde estas páginas.
    if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host||'')||req.method==='POST'&&req.headers.origin&&req.headers.origin!=='http://'+req.headers.host){html(403,página('No permitido',''));return true}
    try{
      if(req.method==='GET'){html(200,zona==='prueba'?await panel():clase==='pago'?pago(id,url.searchParams.get('paso')):portal(id));return true}
      if(req.method!=='POST'){html(405,página('No permitido',''));return true}
      req.resume();
      if(zona==='prueba'){
        if(clase){try{últimoMensaje=await ACCIONES[clase][2]();if(falso)await leer()}catch(error){if(!(error instanceof Aviso))throw error;últimoMensaje=error.message}}
        ir('/prueba');
      }else if(clase==='pago'){
        if(paso==='autenticar'||paso==='rechazada'){falso.ver('checkout.session',id);ir(`/simulado/pago/${id}?paso=${paso}`)}
        else if(paso==='buena'){const {session}=falso.pagar(id);await leer();ir(session.success_url)}
        else html(404,página('No existe',''));
      }else{
        const sub=delPortal(id);
        if(paso==='tarjeta'){falso.tarjeta(sub.customer,true);falso.cobrar(sub.id)}
        else if(paso==='baja'||paso==='seguir')await stripe.call('POST','/subscriptions/'+sub.id,{cancel_at_period_end:paso==='baja'});
        else{html(404,página('No existe',''));return true}
        await leer();ir('/simulado/portal/'+id);
      }
    }catch(error){html(error?.status===404?404:400,página('No se ha podido hacer',cuadro(stripe.clean(error?.message))+'<p><a href="/prueba">Volver al panel</a></p>'))}
    return true;
  }

  const datos=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-cobro-')),borrar=()=>fs.rmSync(datos,{recursive:true,force:true,maxRetries:3});
  process.env.DAYS_DIRECTORY=path.join(datos,'days');
  let servidor;
  try{servidor=await servirCuentas({raiz:RAÍZ,datos,puerto,ahora,extra,titular:TITULAR,correo,venta,stripe:createStripe({secret:llave,webhookSecret:secreto,price:precios.month,priceYear:precios.year,fetch:puente,now:ahora})})}
  catch(error){borrar();if(error?.code==='EADDRINUSE')throw new Aviso(`El puerto ${puerto} está ocupado. Cierra la otra prueba o añade --puerto ${puerto+1}.`);throw error}
  origen=`http://127.0.0.1:${servidor.address().port}`;
  // El Stripe de mentira avisa al momento; al de verdad hay que preguntarle.
  if(falso)await leer();else vigilar();
  return {origen,datos,falso,correos,leer,async cerrar(){cerrado=true;clearTimeout(reloj);await cola;servidor.closeAllConnections();await new Promise(listo=>servidor.close(listo));borrar()}};
}

export function opciones(args){
  const out={stripe:false,puerto:4450,venta:'abierta',ayuda:false};
  if(args.some(uno=>/(sk|rk|pk|whsec)_/.test(uno)))throw new Aviso('No escribas la clave en la orden: queda guardada en el historial. Usa --stripe y pégala cuando la pida.');
  for(let i=0;i<args.length;i++){
    if(args[i]==='--stripe')out.stripe=true;else if(args[i]==='--cerrada')out.venta='';else if(args[i]==='--ayuda'||args[i]==='--help')out.ayuda=true;
    else if(args[i]==='--puerto'){out.puerto=Number(args[++i]);if(!Number.isInteger(out.puerto)||out.puerto<1024||out.puerto>65535)throw new Aviso('El puerto es un número entre 1024 y 65535, por ejemplo: --puerto 4451')}
    else throw new Aviso('No entiendo una de las opciones. Mira --ayuda.');
  }
  return out;
}

export const instrucciones=(origen,mentira)=>`
${mentira?'STRIPE DE MENTIRA: no hay cuenta, ni internet, ni dinero.':'TU STRIPE EN MODO DE PRUEBAS: dinero de mentira.'}

1. Abre una ventana de incógnito del navegador en  ${origen}
2. Entra con el correo  ${CORREO}  y el código  ${CÓDIGO}  (no llega ningún correo)
3. Abre Faraday Plus, elige el plan anual, marca la casilla y pulsa el botón de contratar.
4. Paga ${mentira?'con los botones de la página de pago:':'con una de estas tarjetas (caducidad futura; CVC y nombre, los que quieras):'}
     ${mentira?'Tarjeta buena           ':'4242 4242 4242 4242     '}  vuelves al juego y en unos segundos ya eres Plus
     ${mentira?'Tarjeta rechazada       ':'4000 0000 0000 0002     '}  sale el rechazo, no se cobra y puedes probar otra
     ${mentira?'La que pide confirmación':'4000 0027 6000 3184     '}  pregunta antes: si confirmas, Plus; si no, nada
5. En tu perfil, «Gestionar mi suscripción» y cancela: debes seguir con Plus hasta la fecha pagada.
6. Para desistir en los primeros 14 días: «Desistir del contrato aquí», en la página de Plus o en tu perfil. Plus acaba al momento.
7. ${mentira?'Renovar, cobro fallido, devolución y adelantar el tiempo':'Baja y devolución'}, y los correos:  ${origen}/prueba

Para acabar, pulsa Ctrl+C. Se borra todo lo de la prueba en este ordenador.${mentira?'':'\nEn Stripe, en pruebas, se quedan el producto, los precios y los clientes de mentira.'}
`;

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const elegido=opciones(process.argv.slice(2));
    if(elegido.ayuda)console.log('node scripts/probar-cobro.mjs [--stripe] [--cerrada] [--puerto 4450]\n\nSin nada, con un Stripe de mentira. Con --stripe, pide tu clave de pruebas (sk_test_…). Con --cerrada, sin poder contratar.');
    else{
      const clave=(process.env.STRIPE_SECRET_KEY||'').trim()||(elegido.stripe?await askHidden('Pega la clave de PRUEBAS de Stripe, sk_test_… (no se verá) y pulsa Intro: '):'');
      if(elegido.stripe&&!clave)throw new Aviso('Falta la clave de pruebas.');
      const prueba=await arrancar({clave,puerto:elegido.puerto,venta:elegido.venta});console.log((elegido.venta?'':'\nVENTA CERRADA: no se puede contratar (pasos 3 y 4). Es lo que se ve sin PLUS_VENTA=abierta.\n')+instrucciones(prueba.origen,!clave));
      let saliendo=false;const salir=async()=>{if(saliendo)return;saliendo=true;try{await prueba.cerrar();console.log('Cerrado y borrado.')}catch{console.log(`Cerrado. Puedes borrar a mano ${prueba.datos}`)}process.exit(0)};
      for(const señal of ['SIGINT','SIGTERM','SIGHUP'])process.on(señal,salir);
    }
  }catch(error){
    // Un fallo inesperado podría llevar la clave dentro: solo se dice qué tipo de fallo es.
    console.error('\n'+(error instanceof Aviso?error.message:`Fallo inesperado (${error?.name||'Error'}). Repite; si sigue, avisa.`));process.exitCode=1;
  }
}
