// Prueba los datos del titular (lib/titular.mjs) en las páginas legales: que no quede ningún hueco, qué se ve
// de Plus según se venda o no, que las inglesas (legal/en/) dicen lo mismo y tienen los mismos apartados, que van escapados, el guion del despliegue, el servidor local y la copia de la app. Sin red, y sin tocar dist/.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {titularFromEnv,rellenarLegales,escapar} from '../lib/titular.mjs';
import {bloques,createStripe,PLUS_PRICES} from '../lib/stripe.mjs';
import {sinSoloWeb} from '../scripts/ios/preparar-web.mjs';
import {escribirTitular} from '../scripts/escribir-titular.mjs';

const ENV={LEGAL_NOMBRE:'Nombre <b>de</b> "Mentira" & Cía $& $1',LEGAL_NIF:'00000000-FALSO',LEGAL_DOMICILIO:"Calle D'Inventada 0,\n 00000 Ningún Sitio",LEGAL_CORREO:'contacto@example.test',LEGAL_TELEFONO:'000 000 000'};
const LEGAL='dist/legal',ESPAÑOLAS=fs.readdirSync(LEGAL).filter(uno=>uno.endsWith('.html')),INGLESAS=ESPAÑOLAS.map(uno=>'en/'+uno),PÁGINAS=[...ESPAÑOLAS,...INGLESAS],leer=(carpeta,uno)=>fs.readFileSync(path.join(carpeta,uno),'utf8').replace(/\r\n/g,'\n');
const sin=(...quita)=>Object.fromEntries(Object.entries(ENV).filter(([uno])=>!quita.includes(uno)));

const TODO={clientes:true,venta:true},CERRADA={clientes:true},llano=html=>html.replace(/<[^>]+>/g,'').replace(/\s+/g,' ');
// Ni corchetes, ni llaves, ni comentarios, ni datos vacíos en medio de una frase.
const limpia=(html,caso)=>{assert.doesNotMatch(html,/<!--|-->|legal-pending|\{[a-z]+\}/,caso);const texto=llano(html);assert.doesNotMatch(texto,/\[[a-zñáéíóú ]+\]|undefined|null| ,|,,| \.|: \.| a (?:para|indicando)\b/i,caso);return texto};

// Cada variable que falta se dice por su nombre, y lo que no vale es como si faltara.
assert.deepEqual(titularFromEnv(ENV).missing,[]);assert.equal(titularFromEnv({}).missing.length,5);
for(const una of Object.keys(ENV))for(const env of [sin(una),{...ENV,[una]:'  '}])assert.deepEqual(titularFromEnv(env).missing,[una]);
assert.deepEqual(titularFromEnv({...ENV,LEGAL_CORREO:'sin arroba',LEGAL_TELEFONO:'luego'}).missing,['LEGAL_CORREO','LEGAL_TELEFONO']);

// El archivo del repositorio, sin preparar, ya es la página de no vender: lo demás está en comentarios. Con cualquier combinación de
// datos no queda ningún hueco, salen todos los que hay y ninguno más.
for(const página of PÁGINAS){
  const crudo=leer(LEGAL,página);assert.equal(crudo.replace(/<!--[^]*?-->/g,''),rellenarLegales(crudo),página);limpia(rellenarLegales(crudo),página);
}
const claves=Object.keys(ENV),AQUÍ={'terminos.html':['LEGAL_NOMBRE','LEGAL_NIF','LEGAL_DOMICILIO','LEGAL_CORREO'],'privacidad.html':['LEGAL_NOMBRE','LEGAL_NIF','LEGAL_DOMICILIO','LEGAL_CORREO'],'ayuda.html':['LEGAL_CORREO']};
for(let bits=0;bits<32;bits++){
  const quita=claves.filter((_,at)=>bits&1<<at),t=titularFromEnv(sin(...quita));
  for(const página of PÁGINAS){
    const hecha=rellenarLegales(leer(LEGAL,página),t),caso=página+' sin '+quita;limpia(hecha,caso);
    for(const una of claves)assert.equal(hecha.includes(escapar(ENV[una].replace(/\s+/g,' '))),!quita.includes(una)&&!!AQUÍ[página.replace('en/','')]?.includes(una),caso+': '+una);
  }
}
// Las mismas con cada combinación, y las frases del titular en su idioma. Un «lang» en otra etiqueta no cambia el de la página.
{
  const t=titularFromEnv(ENV),es=uno=>limpia(rellenarLegales(leer(LEGAL,uno),t)),en=uno=>limpia(rellenarLegales(leer(LEGAL,'en/'+uno),t));
  assert.match(es('terminos.html'),/En cumplimiento de la Ley 34\/2002 .*, con NIF 00000000-FALSO y domicilio en Calle.*\. Contacto: contacto@example\.test\./);
  assert.match(en('terminos.html'),/In compliance with Ley 34\/2002 de Servicios de la Sociedad de la Información \(LSSI\), .*, with Tax ID \(NIF\) 00000000-FALSO and address at Calle.*\. Contact: contacto@example\.test\./);
  assert.match(en('privacidad.html'),/The data controller is Nombre .* You can write to us at contacto@example\.test about any privacy matter\..*Write to us at contacto@example\.test and include your nickname/);assert.match(en('ayuda.html'),/Write to us at contacto@example\.test\. We'll reply within 15 days/);
  const suelto=limpia(rellenarLegales(leer(LEGAL,'en/terminos.html'),titularFromEnv(sin('LEGAL_NOMBRE'))));assert.match(suelto,/in the iPhone app\. Owner's Tax ID \(NIF\): 00000000-FALSO\. Owner's address: Calle/);
  for(const uno of INGLESAS)for(const más of [{},TODO,CERRADA])assert.doesNotMatch(limpia(rellenarLegales(leer(LEGAL,uno),t,más)).replace(/Español|Agencia Española de Protección de Datos|(?:Ley 34\/2002|Ley) de Servicios de la Sociedad de la Información|Nombre .{0,70}? \$1|Calle D.{0,60}?Ningún Sitio/g,''),/[ñ¿¡«»áéíóú]|\b(?:los|las|para|con|del|titular|correo)\b/i,uno);
  assert.doesNotMatch(rellenarLegales('<html lang="es"><a lang="en"></a><!--titular:aviso-->x<!--/titular-->',t),/compliance/);
}
// Cada página española tiene su inglesa y ninguna sobra: mismos títulos, id, celdas, puntos, marcas y direcciones, y un enlace de una a otra.
{
  assert.deepEqual(fs.readdirSync(path.join(LEGAL,'en')).sort(),[...ESPAÑOLAS].sort());
  const saca=(html,patrón)=>[...html.matchAll(patrón)].map(uno=>uno[1]);
  for(const página of ESPAÑOLAS){
    const es=leer(LEGAL,página),en=leer(LEGAL,'en/'+página),nota=/ *<p class="legal-cortesia">.*<\/p>\n/,cuerpo=en.replace(nota,'');
    assert.match(es,/<html lang="es">/);assert.match(en,/<html lang="en">/);assert.equal(nota.test(en),página!=='ayuda.html',página);
    if(página!=='ayuda.html')assert.ok(nota.exec(en)[0].includes(`<a href="../${página}" hreflang="es">Spanish version</a> prevails`),página);
    for(const patrón of [/<(h[1-6])\b/g,/\sid="([^"]+)"/g,/<(p|li|tr|t[dh]|ul|ol|table|section|strong)\b/g,/(data-solo-(?:web|app))/g,/(<!--\/?[a-z]+:?[a-z]*)/g,/<code>([^<]*)/g,/\{([a-z]+)\}/g,/<h[23][^>]*>(\d+)\./g])assert.deepEqual(saca(cuerpo,patrón),saca(es,patrón),página+' '+patrón);
    // Los enlaces, los mismos: los de Google piden la página en inglés, y el de idioma va a la otra.
    const enlaces=html=>saca(html.replace(/ *<a class="legal-back legal-idioma".*\n/,''),/<a\b[^>]*\shref="([^"]+)"/g);assert.deepEqual(enlaces(cuerpo),enlaces(es).map(uno=>uno.replace('?hl=es','?hl=en')),página);
    const soloWeb=página==='desistir.html'?' data-solo-web':''; // Las demás también viajan en la app, en los dos idiomas.
    assert.ok(es.includes(`<a class="legal-back legal-idioma" href="en/${página}" hreflang="en" lang="en"${soloWeb}>English</a>`)&&en.includes(`<a class="legal-back legal-idioma" href="../${página}" hreflang="es" lang="es"${soloWeb}>Español</a>`),página);
    for(const [html,carpeta] of [[es,LEGAL],[en,LEGAL+'/en']])for(const url of saca(html,/(?:src|href)="([^"]+)"/g))if(!/^(?:https:|\/$)/.test(url))assert.ok(fs.existsSync(path.join(carpeta,url.split('#')[0])),`${página}: ${url}`);
  }
  // La fecha, la misma en las dos.
  const MESES='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
  for(const página of ESPAÑOLAS.filter(uno=>uno!=='desistir.html')){const [,día,mes,año]=/Última actualización: (\d+) de (\p{L}+) de (\d+)/u.exec(leer(LEGAL,página)),fecha=new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'UTC'}).format(Date.UTC(año,MESES.indexOf(mes),día));assert.ok(leer(LEGAL,'en/'+página).includes('Last updated: '+fecha),página)}
}
// Solo el correo, lo previsto para enero: sale como forma de contacto en las dos páginas, y nada más cambia.
{
  const t=titularFromEnv({LEGAL_CORREO:ENV.LEGAL_CORREO}),términos=limpia(rellenarLegales(leer(LEGAL,'terminos.html'),t)),privacidad=limpia(rellenarLegales(leer(LEGAL,'privacidad.html'),t));
  assert.match(términos,/Contacto: contacto@example\.test\./);assert.match(privacidad,/Puedes escribirnos a contacto@example\.test para cualquier asunto de privacidad/);assert.match(privacidad,/Escríbenos a contacto@example\.test indicando tu apodo/);
  assert.doesNotMatch(términos+privacidad,/NIF|domicilio en/);assert.match(términos,/aún no se vende/);
}

// Escapado y tal cual (los «$&» no son nada especial).
const hecho=rellenarLegales(leer(LEGAL,'terminos.html'),titularFromEnv(ENV));
assert.ok(hecho.includes('Nombre &#60;b&#62;de&#60;/b&#62; &#34;Mentira&#34; &#38; Cía $&#38; $1'));assert.ok(hecho.includes('Calle D&#39;Inventada 0, 00000 Ningún Sitio'));

// El apartado de Plus: sin vender, vendiendo y con las altas cerradas. Desistir y reclamar no dependen del interruptor.
{
  const plus=(página,más)=>limpia(rellenarLegales(leer(LEGAL,página),titularFromEnv(ENV),más),página),apagado=plus('terminos.html',{}),abierto=plus('terminos.html',TODO),cerrado=plus('terminos.html',CERRADA);
  assert.match(apagado,/aún no se vende: hoy no se puede contratar/);assert.doesNotMatch(apagado,/pronto|enero|Desistir|14 días naturales|Formulario de desistimiento|1,99|000 000 000/);
  for(const uno of [abierto,cerrado]){assert.match(uno,/Formulario de desistimiento/);assert.match(uno,/Reclamaciones\. Escríbenos a contacto@example\.test, llama al 000 000 000 o usa Calle/);assert.match(uno,/volver a contratarlo pasado un año/);assert.doesNotMatch(uno,/aún no se vende/)}
  assert.match(cerrado,/Ahora mismo Plus no se vende/);assert.doesNotMatch(abierto,/no se vende: no se puede/);
  for(const página of ['desistir.html','en/desistir.html']){const desistir=más=>rellenarLegales(leer(LEGAL,página),null,más);assert.ok(desistir(CERRADA).includes('hay-formulario')&&desistir(CERRADA).includes('terminos.html#desistir'));assert.doesNotMatch(desistir({}),/hay-formulario|#desistir"/)}
  // En inglés, lo mismo.
  const off=plus('en/terminos.html',{}),on=plus('en/terminos.html',TODO),closed=plus('en/terminos.html',CERRADA);
  assert.match(off,/isn't on sale yet: today you can't subscribe/);assert.doesNotMatch(off,/Withdraw|14 calendar days|1\.99|000 000 000/);assert.match(closed,/Right now Plus isn't on sale/);assert.doesNotMatch(on,/isn't on sale/);
  for(const uno of [on,closed]){assert.match(uno,/Withdrawal form/);assert.match(uno,/€1\.99 per month or €9\.99 per year, VAT included/);assert.match(uno,/Complaints\. Write to us at contacto@example\.test, call 000 000 000 or send a letter to Calle/)}
}
// Qué bloques tocan: atender pide la clave de Stripe y el titular completo; vender, además, todo lo demás y el interruptor.
{
  const stripe=(más={})=>createStripe({secret:'sk_test_x',webhookSecret:'whsec_x',price:'a',priceYear:'b',...más}),correo={missing:[]},titular=titularFromEnv(ENV),mira=más=>{const {clientes,venta}=bloques({venta:'abierta',stripe:stripe(),titular,correo,...más});return [clientes,venta]};
  assert.deepEqual([mira({}),mira({venta:''}),mira({venta:undefined}),mira({venta:'sí'}),mira({correo:{missing:['BREVO_API_KEY']}}),mira({stripe:stripe({price:''})})],[[true,true],...Array(5).fill([true,false])]);
  assert.deepEqual([mira({stripe:stripe({secret:''})}),mira({titular:titularFromEnv(sin('LEGAL_TELEFONO'))}),mira({titular:null}),mira({stripe:null})],Array(4).fill([false,false]));
}
// Un archivo con finales de línea de Windows da la misma página, letra a letra, con cualquier estado de Plus.
for(const página of PÁGINAS)for(const más of [{},{clientes:true},{clientes:true,venta:true}]){const crudo=leer(LEGAL,página);assert.equal(rellenarLegales(crudo.replace(/\n/g,'\r\n'),titularFromEnv(ENV),más),rellenarLegales(crudo,titularFromEnv(ENV),más),página)}
// Una marca desconocida o sin cerrar es un error, no una página rota.
for(const mala of ['<!--titular:otra-->x<!--/titular-->','<!--no:otra-->x<!--/no-->','<!--si:otra x-->','<!--si:venta {otro}-->','<!--titular:aviso-->x','<!-- suelto -->'])assert.throws(()=>rellenarLegales(mala,titularFromEnv(ENV),TODO),undefined,mala);
// La copia de la app no lleva nada de Plus ni huecos, haya los datos que haya.
for(const env of [{},{LEGAL_CORREO:ENV.LEGAL_CORREO},ENV])for(const página of ['terminos.html','privacidad.html','cookies.html','ayuda.html']){
  const app=limpia(sinSoloWeb(rellenarLegales(leer(LEGAL,página),titularFromEnv(env)),página),'app, '+página);assert.doesNotMatch(app,/Plus|desist/i,página);
}

const carpeta=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-titular-'));
try{
  // El guion escribe siempre, con lo que haya. Si una página tiene una marca que no conoce, no escribe ninguna.
  fs.mkdirSync(path.join(carpeta,'en'));const copiar=()=>PÁGINAS.forEach(uno=>fs.copyFileSync(path.join(LEGAL,uno),path.join(carpeta,uno)));copiar();
  assert.deepEqual(escribirTitular({carpeta,titular:titularFromEnv({})}),['ayuda.html','desistir.html','en/ayuda.html','en/desistir.html','en/privacidad.html','en/terminos.html','privacidad.html','terminos.html']);assert.equal(leer(carpeta,'terminos.html'),rellenarLegales(leer(LEGAL,'terminos.html')));
  assert.throws(()=>escribirTitular({carpeta,titular:titularFromEnv(ENV)}),/ninguna marca/);
  copiar();escribirTitular({carpeta,titular:titularFromEnv(ENV),...TODO});assert.equal(leer(carpeta,'terminos.html'),rellenarLegales(leer(LEGAL,'terminos.html'),titularFromEnv(ENV),TODO));assert.equal(leer(carpeta,'en/terminos.html'),rellenarLegales(leer(LEGAL,'en/terminos.html'),titularFromEnv(ENV),TODO));
  copiar();fs.appendFileSync(path.join(carpeta,'terminos.html'),'<!--si:raro x-->');
  assert.throws(()=>escribirTitular({carpeta,titular:titularFromEnv(ENV)}),/raro/);assert.equal(leer(carpeta,'privacidad.html'),leer(LEGAL,'privacidad.html'));
}finally{fs.rmSync(carpeta,{recursive:true,force:true})}

// En el despliegue va antes que el contenido. Fuera de Vercel no toca el repositorio; en Vercel dice qué falta, sin valores.
assert.match(JSON.parse(fs.readFileSync('vercel.json','utf8')).buildCommand,/^node scripts\/escribir-titular\.mjs && node scripts\/publicar-contenido\.mjs --vercel$/);
const antes=PÁGINAS.map(uno=>leer(LEGAL,uno)),limpio=Object.fromEntries(Object.entries(process.env).filter(([uno])=>!/^(LEGAL_|VERCEL|SUPABASE|STRIPE|BREVO|CORREO_|PLUS_)/.test(uno)));
const guion=env=>spawnSync(process.execPath,['scripts/escribir-titular.mjs'],{encoding:'utf8',env:{...limpio,...env}});
assert.match(guion(ENV).stdout,/No se ha tocado nada/);
assert.deepEqual(PÁGINAS.map(uno=>leer(LEGAL,uno)),antes);
// El guion de verdad, en una copia aparte: con un dato que falta lo dice, sin valores, y sigue. Dice también si Plus se vende.
{
  const copia=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-despliegue-'));
  try{
    const despliega=env=>{for(const uno of ['lib','scripts','dist/legal'])fs.cpSync(uno,path.join(copia,uno),{recursive:true,filter:de=>!/node_modules/.test(de)});fs.writeFileSync(path.join(copia,'package.json'),'{"type":"module"}');return spawnSync(process.execPath,[path.join(copia,'scripts/escribir-titular.mjs')],{encoding:'utf8',env:{...limpio,VERCEL_ENV:'production',...env}})};
    const PLUS={STRIPE_SECRET_KEY:'sk_live_mentira',STRIPE_WEBHOOK_SECRET:'whsec_mentira',STRIPE_PRICE_ID:'a',STRIPE_PRICE_ID_YEAR:'b',BREVO_API_KEY:'mentira',CORREO_REMITENTE:'no-responder@example.test'};
    for(const [env,dice,faltan] of [[{},/no se vende/,5],[{LEGAL_CORREO:ENV.LEGAL_CORREO},/no se vende/,4],[{...ENV,...PLUS},/venta cerrada/,0],[{...ENV,...PLUS,PLUS_VENTA:'abierta'},/se vende/,0],[{...sin('LEGAL_NIF'),...PLUS,PLUS_VENTA:'abierta'},/no se vende/,1]]){
      const r=despliega(env);assert.equal(r.status,0,r.stderr);assert.match(r.stdout,dice);assert.equal((r.stderr.match(/LEGAL_\w+/g)||[]).length,faltan);assert.doesNotMatch(r.stdout+r.stderr,/Inventada|@|mentira/i);
    }
    assert.match(despliega({...ENV,...PLUS,PLUS_VENTA:'abierta',VERCEL_ENV:'preview'}).stdout,/venta cerrada/,'Una Preview no vende');despliega({...sin('LEGAL_NIF'),...PLUS,PLUS_VENTA:'abierta'});
    for(const [uno,formulario] of [['terminos.html','Formulario de desistimiento'],['en/terminos.html','Withdrawal form']])assert.deepEqual([leer(copia+'/dist/legal',uno).includes(formulario),leer(copia+'/dist/legal',uno).includes('Ningún Sitio')],[false,true]);
  }finally{fs.rmSync(copia,{recursive:true,force:true})}
}

// La función de Vercel, sin ninguna variable y con las once pero sin el interruptor, y con él en una Preview: precios de referencia, sin vendedor, alta ni llamadas a Stripe.
{
  const código=`const fuera=[];globalThis.fetch=async url=>{fuera.push(String(url));return Response.json([])};const {default:api}=await import('./api/index.mjs');const pide=async action=>{const r=await api.fetch(new Request('https://juego.example.test/api/progreso',{method:'POST',headers:{'Content-Type':'application/json',host:'juego.example.test'},body:JSON.stringify({action,plan:'year',acepto:true})}));return [r.status,await r.text()]};console.log('SALE'+JSON.stringify([await pide('plan-precios'),await pide('suscribirse'),fuera.filter(uno=>uno.includes('stripe'))]))`;
  const once={...ENV,STRIPE_SECRET_KEY:'sk_live_mentira',STRIPE_WEBHOOK_SECRET:'whsec_mentira',STRIPE_PRICE_ID:'a',STRIPE_PRICE_ID_YEAR:'b',BREVO_API_KEY:'mentira',CORREO_REMITENTE:'no-responder@example.test',SUPABASE_URL:'https://base.example.test',SUPABASE_SECRET_KEY:'mentira'};
  for(const env of [{},once,{...once,PLUS_VENTA:'abierta',VERCEL_ENV:'preview'}]){
    const r=spawnSync(process.execPath,['--input-type=module','-e',código],{encoding:'utf8',env:{...limpio,...env}}),[precios,alta,stripe]=JSON.parse(/SALE(.*)/.exec(r.stdout)?.[1]??assert.fail(r.stderr));
    assert.deepEqual([precios,stripe],[[200,JSON.stringify({enabled:false,prices:{...PLUS_PRICES}})],[]]);assert.ok(alta[0]>=400);assert.doesNotMatch(alta[1],/Mentira|prices|enabled|url/);assert.doesNotMatch(r.stderr,/no se puede contratar/);
  }
}

// En local los pone el servidor al vuelo.
{
  const puerto=4454,servidor=spawn(process.execPath,['preview-server.mjs'],{env:{...limpio,...ENV,PORT:String(puerto),ANSWERS_FILE:path.join(os.tmpdir(),`faraday-titular-${process.pid}.json`)},stdio:['ignore','pipe','pipe']});
  try{
    await new Promise((sí,no)=>{servidor.stdout.once('data',sí);servidor.once('exit',()=>no(Error('El servidor no arranca')))});
    const página=await (await fetch(`http://127.0.0.1:${puerto}/legal/terminos.html`)).text();assert.equal(página,hecho);
    assert.equal(await (await fetch(`http://127.0.0.1:${puerto}/legal/en/terminos.html`)).text(),rellenarLegales(leer(LEGAL,'en/terminos.html'),titularFromEnv(ENV)));
    assert.equal(await (await fetch(`http://127.0.0.1:${puerto}/legal/legal.css`)).text().then(uno=>uno.replace(/\r\n/g,'\n')),leer(LEGAL,'legal.css'));
  }finally{servidor.removeAllListeners('exit');servidor.kill()}
  assert.deepEqual(PÁGINAS.map(uno=>leer(LEGAL,uno)),antes,'Sin tocar los archivos');
}
console.log('titular: OK');
