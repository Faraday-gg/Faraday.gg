// Copia la web (dist/) a la carpeta que se empaqueta en la app de iOS, con lo poco que allí tiene que cambiar.
// dist/ no se toca: si algo de lo que se busca ya no está como se espera, el guion se para y no se compila nada.
//
//   node scripts/ios/preparar-web.mjs [--destino ios-app/www] [--three <three.module.min.js>] [--sin-red] [--solo-avisar]
//
// --sin-red: no pide el calendario a la web publicada (la app lo pedirá al arrancar). Solo para probar.
// --solo-avisar: si queda algún texto que en la app no puede salir (textos.mjs), lo dice pero no se para. Solo para probar.
// FARADAY_API (variable de entorno): a qué servidor llama la app, por ejemplo http://localhost:4173 en las pruebas de
//   GitHub. Solo cambia esa dirección en la copia: los enlaces que se comparten llevan siempre a la web publicada.
// FARADAY_PLUS=1 (variable de entorno): mete Plus con la compra de Apple (app-ios-plus.js). Sin ella no viaja, y el servidor no
//   puede encenderlo: Apple no admite nada dormido dentro de la app (norma 2.5.19). Si los textos legales dicen que la app no
//   incluye compras, se para.
// LEGAL_NOMBRE y las demás (lib/titular.mjs): los datos del titular en los textos legales. Sin ellas, los textos salen sin nombrarlo.
// --ayuda: enseña esto y no toca nada.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {rellenarLegales,titularFromEnv} from '../../lib/titular.mjs';
import {analizarHtml,paqueteWeb} from '../idiomas.mjs';
import {cadenas,diccionarioDe,espaciosDe,revisarTextos} from './textos.mjs';

export const WEB='https://faraday-gg-two.vercel.app';
const CDN='https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',VENDOR='vendor/three.module.min.js';
// Lo que en la app no existe no viaja dentro de ella (Apple no admite funciones ocultas, directriz 2.3.1).
export const FUERA=['ads.js','side-ads.js','side-ads.css','plus-page.js','plus-page.css','plus-offers.css','bets.js','bets-rules.js','bets.css','voice.js','voice.css','casino.css',
  'casino.js','casino-rules.js','casino-chat.js','casino-friends.js','casino-slots.js','casino-sound.js','casino-tables.js','casino-world.js','sw.js','legal/desistir.html','legal/en/desistir.html','legal/desistir.js',
  'chat-dock.js','chat-dock.css']; // El chat de la plaza, que ya no se carga: sin ella no tiene con quién hablar.
// Solo existen en la app: la web no los pide nunca y aquí tienen un sitio fijo. Los de COMPARTIDOS puede pedirlos también la web.
export const PROPIOS=['app-ios.js','app-ios-valorar.js','app-ios-plus.js','app-ios-pantallas.js','app-ios.css','avisos.js','avisos.css'],COMPARTIDOS=['avisos.js','avisos.css'];
// De los propios, el único que solo va si se pide.
export const PLUS='app-ios-plus.js';
// De assets/ solo viajan las fotos y escenas de Archivo Vivo (10 MB). Las de las preguntas las da la API (app-ios.js).
const IMAGENES=/^assets\/archivo-vivo(\/|$)/;

const parar=mensaje=>{throw Error('preparar-web: '+mensaje)};
// Las opciones de un guion, leídas antes de tocar nada. Con --ayuda (o --help, o -h) enseña los comentarios con los que empieza
// y acaba ahí; con una que no conoce, o a la que le falta su valor, se para.
export function opciones(guion,conValor,sueltas){
  const quedan=process.argv.slice(2),dichas={};
  if(quedan.some(uno=>['--ayuda','--help','-h'].includes(uno))){fs.writeSync(1,/^(?:\/\/.*\r?\n)+/.exec(fs.readFileSync(guion,'utf8'))[0].replace(/^\/\/ ?/gm,''));process.exit()}
  while(quedan.length){
    const una=quedan.shift(),nombre=una.replace(/^--/,'');
    if(nombre===una||![...conValor,...sueltas].includes(nombre))throw Error(`no conozco «${una}». Con --ayuda salen las opciones.`);
    if(sueltas.includes(nombre))dichas[nombre]=true;
    else if(!quedan.length||quedan[0].startsWith('--'))throw Error(`a --${nombre} le falta su valor. Con --ayuda salen las opciones.`);
    else dichas[nombre]=quedan.shift();
  }
  return dichas;
}
// Cambia un trozo que tiene que estar exactamente «veces» veces.
function cambiar(texto,busca,pone,donde,veces=1){
  const trozos=texto.split(busca).length-1;
  if(trozos!==veces)parar(`${donde}: se esperaba ${veces} vez y hay ${trozos} de «${String(busca).slice(0,80)}»`);
  return texto.split(busca).join(pone);
}
function quitar(texto,patrón,donde,pone=''){
  const trozos=texto.match(patrón)||[];
  if(trozos.length!==1)parar(`${donde}: se esperaba 1 trozo como ${patrón} y hay ${trozos.length}`);
  return texto.replace(patrón,()=>pone);
}
const escapar=texto=>texto.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// Textos distintos en la web y en la app. Lo marcado con data-solo-web no viaja: el elemento entero, con todo lo que lleva dentro.
// Lo marcado con data-solo-app está escondido en la web por su hoja de estilos: aquí pierde la marca y se ve.
export function sinSoloWeb(html,donde){
  for(let abre;(abre=/(?:(?<![^\n])[ \t]*)?<([a-z][\w-]*)\b[^<>]*\sdata-solo-web\b[^<>]*>/.exec(html));){
    const etiqueta=new RegExp(`<(/?)${abre[1]}\\b[^<>]*>`,'g');let dentro=0,uno;etiqueta.lastIndex=abre.index;
    while((uno=etiqueta.exec(html))&&(dentro+=uno[1]?-1:1));
    if(!uno)parar(`${donde}: no se cierra un <${abre[1]}> con data-solo-web`);
    const fin=etiqueta.lastIndex;html=html.slice(0,abre.index)+html.slice(html[fin]==='\n'&&/(^|\n)$/.test(html.slice(0,abre.index))?fin+1:fin);
  }
  return html.replace(/(<[a-z][^<>]*?)\sdata-solo-app(?=[\s>])/g,'$1');
}
export function transformarIndex(html,{plus=false}={}){
  html=sinSoloWeb(html.replace(/\r\n/g,'\n'),'index.html');
  html=html.replace(new RegExp(`^ *<(?:script|link)[^\\n]*"(?:${COMPARTIDOS.map(escapar).join('|')})"[^\\n]*\\n`,'gm'),'');
  for(const uno of PROPIOS)if(html.includes(`"${uno}"`))parar(`index.html: la web no debe cargar ${uno}, que es solo de la app`);
  for(const nombre of FUERA.filter(uno=>html.includes(`"${uno}"`)))html=quitar(html,new RegExp(`^ *<(?:script|link)[^\\n]*"${escapar(nombre)}"[^\\n]*\\n`,'gm'),'index.html');
  html=quitar(html,/ *<button class="portal-mode mode-casino"[\s\S]*?<\/button>\n/g,'index.html');
  html=quitar(html,/ *<dialog class="casino[\s\S]*?<\/dialog>\n/g,'index.html');
  // Del pie quedan los textos legales, que Apple pide tener a mano dentro de la app. Fuera el enlace al repositorio y el
  // de las preferencias de anuncios, que escondía side-ads.css.
  html=quitar(html,/ *<a href="https:\/\/github\.com\/[^>]*>(?:(?!<\/a>)[\s\S])*<\/a>\n/g,'index.html');
  html=quitar(html,/ *<a [^>]*data-privacy-choices[^>]*>[^<]*<\/a>\n/g,'index.html');
  html=cambiar(html,'Se guarda en este navegador.','Se guarda en este iPhone.','index.html');
  // Se entra con el correo o con Apple. Los botones de otras cuentas no viajan, y el de Apple deja de ser un enlace a la web: abre
  // la hoja del iPhone. Va escondido hasta que el servidor lo enciende (app-ios.js y auth.js).
  for(const uno of ['google','discord','twitch'])html=quitar(html,new RegExp(` *<a class="auth-provider"[^>]* data-provider="${uno}"[^>]*>(?:(?!</a>)[\\s\\S])*</a>\\n`,'g'),'index.html');
  const apple=/<a (class="auth-provider auth-apple" id="auth-apple" data-provider="apple") href="\/api\/auth\/apple" hidden>((?:(?!<\/a>)[\s\S])*)<\/a>/.exec(html);if(!apple)parar('index.html: no encuentro el botón de Apple');
  html=cambiar(html,apple[0],`<button type="button" ${apple[1]} hidden>${apple[2]}</button>`,'index.html');
  const otra=/data-provider="(?!apple")[^"]*"/.exec(html);if(otra)parar(`index.html: queda un botón con «${otra[0]}», que en la app no existe`);
  // Que no quede ninguna otra puerta a lo que no viaja (un botón nuevo en el menú, por ejemplo).
  const puerta=/data-open-(?:casino|plus)|id="casino|github\.com|\/api\/auth\/(?:google|apple|discord|twitch)/.exec(html);if(puerta)parar(`index.html: queda «${puerta[0]}», que en la app no existe. Márcalo con data-solo-web`);
  // app-ios.js va el primero, antes que cualquier otro script, y sin «defer»: envuelve fetch antes de que nadie lo use.
  html=cambiar(html,'<meta charset="utf-8">','<meta charset="utf-8">\n  <script src="app-ios.js"></script>','index.html');
  // app-ios-pantallas.js va el último: con «defer», corre cuando ya lo han hecho todos los demás.
  html=cambiar(html,'</head>','  <link rel="stylesheet" href="avisos.css">\n  <script src="avisos.js" defer></script>\n  <script src="app-ios-valorar.js" defer></script>\n  <script src="app-ios-plus.js" defer></script>\n  <script src="app-ios-pantallas.js" defer></script>\n</head>','index.html');
  if(!plus)html=cambiar(html,`  <script src="${PLUS}" defer></script>\n`,'','index.html');
  return cabecera(html,'index.html','');
}
// La pantalla llega hasta los bordes (viewport-fit=cover) y no se amplía sola al tocar un campo de letra pequeña.
export function cabecera(html,donde,base){
  html=cambiar(html,'content="width=device-width, initial-scale=1"','content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover"',donde);
  return cambiar(html,'</head>',`  <link rel="stylesheet" href="${base}app-ios.css">\n</head>`,donde);
}
// Plus no existe en la app. Queda la forma del módulo, para quien lo llama, sin ninguno de sus textos.
function sinOfertas(texto){
  cambiar(texto,'window.PlusOffers={register,render,refresh,copy};','','plus-offers.js');
  return "window.PlusOffers={register(){},render:()=>'',refresh(){},copy:()=>({title:'',description:''})};\n";
}
export function transformarJs(texto,nombre,api=WEB){
  texto=texto.replace(/\r\n/g,'\n');
  // La API de las pruebas. Es la única dirección que cambia: los enlaces (WEB) siguen siendo los de verdad.
  if(nombre==='app-ios.js')return cambiar(texto,`const API='${WEB}';`,`const API='${api}';`,nombre);
  if(PROPIOS.includes(nombre))return texto;
  if(nombre==='plus-offers.js')return sinOfertas(texto);
  // i18n.js nació cuando la app iba solo en español, y dentro de ella no dejaba cambiar de idioma.
  if(nombre==='i18n.js')return cambiar(texto,'soloEspañol=!!window.FaradayApp;','soloEspañol=false;',nombre);
  // Todos los «location.origin» de la web son enlaces para compartir: en la app llevan a la web pública.
  texto=texto.replaceAll('location.origin','FaradayApp.web').replaceAll(CDN,'./'+VENDOR);
  if(/cdn\.jsdelivr\.net/.test(texto))parar(nombre+': queda una dirección de jsDelivr sin cambiar');
  return texto;
}
// A qué servidor llama la app. Sin cifrar solo vale uno de la red de casa: el de la web publicada va siempre por https.
export function servidorDeLaApi(valor){
  if(!valor)return WEB;
  let url;try{url=new URL(valor)}catch{parar(`FARADAY_API no es una dirección: «${valor}»`)}
  if(url.origin!==valor.replace(/\/$/,''))parar(`FARADAY_API lleva solo protocolo, servidor y puerto (por ejemplo http://localhost:4173), y es «${valor}»`);
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[\w-]+\.local$)/.test(url.hostname)))parar('FARADAY_API sin https solo puede ser un servidor local, y es '+valor);
  return url.origin;
}
// Plus solo viaja si se pide con un 1. Otro valor es una errata, y callarla subiría una app distinta de la que se quería.
export function conPlus(valor){
  if(valor&&!['0','1'].includes(valor))parar(`FARADAY_PLUS solo puede ser 1 (con Plus) o 0 (sin él), y es «${valor}»`);
  return valor==='1';
}
// JSON dentro de un script: sin «<» y sin los dos saltos de línea raros de Unicode.
const enScript=dato=>JSON.stringify(dato).replace(/[<\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));

async function calendario(web){
  const respuesta=await fetch(web+'/api/calendar',{signal:AbortSignal.timeout(30000)});
  if(!respuesta.ok)parar('GET /api/calendar → '+respuesta.status);
  const datos=await respuesta.json();
  if(!/^\d{4}-\d\d-\d\d$/.test(datos.date)||!(datos.days?.length>=20)||!datos.archive?.length)parar('el calendario publicado no viene completo');
  return datos;
}
// Los .js y .css que se piden desde la portada o las páginas legales, seguidos de uno en uno. Mira las etiquetas de los HTML
// y las cadenas del código (import, import() y rutas sueltas), no los comentarios. armario/ se carga por nombre: va siempre.
// Lo que pide un HTML se busca desde su carpeta («legal.css» en legal/ es legal/legal.css) y, si falta, se para.
const desde=(nombre,url)=>path.posix.join(path.posix.dirname(nombre),url.split(/[?#]/)[0]);
function pedidos(destino,archivos){
  const leer=nombre=>fs.readFileSync(path.join(destino,nombre),'utf8'),vistos=new Set(),cola=archivos.filter(uno=>uno.endsWith('.html')||uno.startsWith('armario/'));
  while(cola.length){
    const nombre=cola.pop();if(vistos.has(nombre))continue;vistos.add(nombre);
    let trozos=[];
    if(nombre.endsWith('.html'))trozos=[...leer(nombre).matchAll(/(?:src|href)="([^"]+)"/g)].filter(([,url])=>!/^[a-z]+:|^#/i.test(url)).map(([,url])=>desde(nombre,url));
    else if(nombre.endsWith('.js'))trozos=cadenas(leer(nombre)).map(uno=>uno.texto);
    for(const otro of archivos)if(!vistos.has(otro)&&trozos.some(uno=>uno===otro||uno.endsWith('/'+path.posix.basename(otro))))cola.push(otro);
  }
  return vistos;
}

// El diccionario inglés de la app: solo los espacios que pide algún archivo de los que viajan (así, lo de FUERA se queda sin el suyo)
// y, de la portada, solo las frases que quedan en ella. Si a una de esas le falta el inglés, se para: se habría cambiado aquí
// una frase («…iPhone.») sin escribir su traducción en idiomas/en/index.json.
export function diccionarioDeLaApp({raiz,portada,programas}){
  const pide=new Set(['index',...programas.flatMap(espaciosDe)]),sin=Object.keys(diccionarioDe(paqueteWeb({raíz:raiz}))).filter(uno=>!pide.has(uno));
  const dice=diccionarioDe(paqueteWeb({raíz:raiz,sin})),claves=[...new Set(analizarHtml(portada).claves.map(una=>una.clave))],faltan=claves.filter(una=>!dice.index?.[una]);
  if(faltan.length)parar('index.html: en idiomas/en/index.json falta el inglés de «'+faltan.join('», «')+'»');
  dice.index=Object.fromEntries(claves.map(una=>[una,dice.index[una]]));
  return `I18n.cargar('en',${enScript(dice)});\nI18n.pagina();\n`;
}

// Una página de dist/legal/ o dist/legal/en/ tal como viaja en la app. legales.mjs la usa también para saber qué tiene que llevar el archivo antes de firmarlo.
export const páginaLegal=(html,nombre,titular)=>cabecera(sinSoloWeb(rellenarLegales(html,titular),nombre),nombre,'../'.repeat(nombre.split('/').length-1));
// ¿Dice esa página, en español o en inglés, que en la app no se compra nada? Con Plus dentro sería mentira.
export const niegaCompras=html=>/\bno\s+(?:incluye|tiene|lleva|hay)\s+(?:ninguna\s+)?compras?\b|(?:n['’]t|\bnot)\s+(?:include|have|offer|contain)\s+(?:any\s+)?(?:in-app\s+)?purchases?\b|\bno\s+(?:in-app\s+)?purchases?\b/i.test(html.replace(/<[^>]*>/g,''));

// probar: deja preparar Plus aunque los textos legales digan que no hay compras. Solo para el simulador y las pruebas.
export async function preparar({raiz,destino,three,sinRed=false,web=WEB,api=servidorDeLaApi(process.env.FARADAY_API),calendarioDe=calendario,plus=conPlus(process.env.FARADAY_PLUS),titular=titularFromEnv(),probar=false}){
  const origen=path.join(raiz,'dist');
  if(path.basename(destino)!=='www')parar('la carpeta de destino tiene que llamarse «www» (se borra entera)');
  if(!fs.existsSync(three))parar('falta three.js en '+three+' (npm ci en ios-app/)');
  for(const uno of PROPIOS)if(!fs.existsSync(path.join(origen,uno)))parar('falta dist/'+uno);
  fs.rmSync(destino,{recursive:true,force:true});
  fs.cpSync(origen,destino,{recursive:true,filter:archivo=>{
    const ruta=path.relative(origen,archivo).replaceAll('\\','/');
    return !(FUERA.includes(ruta)||ruta==='i18n/en.js'||!plus&&ruta===PLUS||ruta.startsWith('.well-known')||ruta.startsWith('assets/')&&!IMAGENES.test(ruta));
  }});
  const leer=nombre=>fs.readFileSync(path.join(destino,nombre),'utf8'),guardar=(nombre,texto)=>fs.writeFileSync(path.join(destino,nombre),texto);
  const nombres=carpeta=>fs.readdirSync(path.join(destino,carpeta)).map(uno=>carpeta?carpeta+'/'+uno:uno),legales=()=>[...nombres('legal'),...nombres('legal/en')].filter(uno=>uno.endsWith('.html'));

  guardar('index.html',transformarIndex(leer('index.html'),{plus}));
  for(const nombre of legales())guardar(nombre,páginaLegal(leer(nombre),nombre,titular));
  const niegan=plus&&!probar?legales().filter(uno=>niegaCompras(leer(uno))):[];
  if(niegan.length)parar(`se ha pedido incluir Plus, pero ${niegan.join(' y ')} dice${niegan.length>1?'n':''} que la app no incluye compras. Cambia antes los textos como explica docs/plus-iphone.md («Textos legales antes de encender») o prepara la app sin Plus`);

  // Los que nadie pide tampoco viajan: hoy, el lobby en 3D (la portada no lo carga) y questions.json (es del servidor).
  const código=[...nombres(''),...nombres('legal'),...nombres('legal/en'),...nombres('armario')].filter(uno=>/\.(js|css|json|html)$/.test(uno)),quedan=pedidos(destino,código),sobran=código.filter(uno=>!quedan.has(uno));
  for(const uno of sobran)fs.rmSync(path.join(destino,uno));

  let enlaces=0,motores=0;
  for(const nombre of [...nombres(''),...nombres('armario')].filter(uno=>uno.endsWith('.js'))){
    const antes=leer(nombre),después=transformarJs(antes,nombre,api);
    if(!PROPIOS.includes(nombre)){enlaces+=antes.split('location.origin').length-1;motores+=antes.split(CDN).length-1}
    if(después!==antes)guardar(nombre,después);
  }
  if(!enlaces)parar('no hay ningún «location.origin»: ¿ha cambiado la forma de compartir enlaces?');
  if(!motores)parar('nadie carga three.js: ¿ha cambiado la dirección en avatar3d.js?');
  guardar('i18n/en.js',diccionarioDeLaApp({raiz,portada:leer('index.html'),programas:[...nombres(''),...nombres('armario')].filter(uno=>uno.endsWith('.js')).map(leer)}));
  fs.mkdirSync(path.join(destino,'vendor'));
  fs.copyFileSync(three,path.join(destino,VENDOR));

  // En la web, daily-content.js lo escribe el servidor. Aquí va el calendario del día en que se compila, para el primer
  // arranque; FaradayCalendario (app-ios.js) lo cambia por el último que haya recibido la app.
  const datos=sinRed?null:await calendarioDe(web);
  guardar('daily-content.js',`window.DAILY_CALENDAR=FaradayCalendario(${datos?enScript(datos):'null'});if(window.DAILY_CALENDAR)window.PILOT_DAYS=window.DAILY_CALENDAR.days;\n`);

  // Últimas comprobaciones. 1: todo lo que piden la portada y las páginas legales está en la carpeta, nada se carga de fuera y los dos guiones de
  // la app van en su sitio.
  const guiones=[...leer('index.html').matchAll(/<script[^>]+src="([^"]+)"/g)].map(uno=>uno[1]);
  for(const nombre of ['index.html',...legales()])for(const [,url] of leer(nombre).matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)){
    if(/^https?:/.test(url))parar(nombre+' carga algo de fuera: '+url);
    if(!fs.existsSync(path.join(destino,desde(nombre,url))))parar(`${nombre} pide un archivo que no está: ${url}`);
  }
  if(guiones[0]!=='app-ios.js'||guiones.at(-1)!=='app-ios-pantallas.js')parar(`el primer guion tiene que ser app-ios.js y el último app-ios-pantallas.js, y son ${guiones[0]} y ${guiones.at(-1)}`);
  // 2: qué textos hablan de lo que en la app no existe (anuncios, Plus, pagos, Salón, marcas ajenas…). Tiene que salir vacío.
  const {quejas:textos,avisos}=revisarTextos(destino);
  const archivos=fs.readdirSync(destino,{recursive:true,withFileTypes:true}).filter(uno=>uno.isFile());
  const pesa=archivos.reduce((suma,uno)=>suma+fs.statSync(path.join(uno.parentPath,uno.name)).size,0);
  return {destino,archivos:archivos.length,megas:+(pesa/1048576).toFixed(1),enlaces,calendario:datos?.date||null,api,plus,sobran,textos,avisos};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let dichas;try{dichas=opciones(fileURLToPath(import.meta.url),['destino','three'],['sin-red','solo-avisar'])}catch(error){console.error('preparar-web: '+error.message);process.exit(1)}
  const raiz=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
  const hecho=await preparar({raiz,destino:path.resolve(dichas.destino||path.join(raiz,'ios-app/www')),
    three:path.resolve(dichas.three||path.join(raiz,'ios-app/node_modules/three/build/three.module.min.js')),sinRed:!!dichas['sin-red']});
  if(hecho.textos.length){
    console.error(`Quedan ${hecho.textos.length} textos que en la app no pueden salir. Cámbialos, o explica en scripts/ios/textos.mjs por qué valen:\n`+hecho.textos.map(uno=>'  '+uno).join('\n'));
    if(!dichas['solo-avisar']){fs.rmSync(hecho.destino,{recursive:true,force:true});console.error('No se empaqueta nada.');process.exit(1)}
  }
  for(const uno of hecho.avisos)console.log('Aviso: '+uno);
  console.log(`Web lista para la app: ${hecho.archivos} archivos, ${hecho.megas} MB, ${hecho.enlaces} enlaces a la web pública, calendario ${hecho.calendario||'sin incluir'}, ${hecho.plus?'CON':'sin'} Plus. Llama a ${hecho.api}.`);
  if(hecho.api!==WEB)console.log('OJO: esta copia es solo para probar. No habla con la web publicada.');
}
