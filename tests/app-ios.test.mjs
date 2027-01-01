// La copia de la web que se empaqueta en la app de iOS (scripts/ios/) y el adaptador que habla con el teléfono
// (dist/app-ios.js). Sin navegador, sin internet y sin «npm install»: three.js y Capacitor son de mentira.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {conLetra} from '../scripts/ios/simulador/letra.mjs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {COMPARTIDOS,FUERA,PLUS,PROPIOS,WEB,conPlus,niegaCompras,preparar,servidorDeLaApi,sinSoloWeb,transformarIndex,transformarJs} from '../scripts/ios/preparar-web.mjs';
import {PERMITIDAS,cadenas,diccionarioDe,revisarArmario,revisarArchivo,revisarDiccionario,revisarTextos,visibleDe} from '../scripts/ios/textos.mjs';
import {datosDe,faltan,huellas,traer} from '../scripts/ios/legales.mjs';
import {rellenarLegales} from '../lib/titular.mjs';
import {passBox,passView} from '../lib/pase.mjs';
import {crearTelefono,leerCookie,próxima} from '../scripts/ios/simulador/telefono.mjs';
import {appleFalso,CORREO,OCULTO} from '../scripts/ios/simulador/apple.mjs';
import {servirCuentas} from '../scripts/ios/simulador/cuentas.mjs';
import {conDedo,conZonas} from '../scripts/ios/simulador.mjs';

const raiz=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),dist=path.join(raiz,'dist'),carpeta=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-ios-'));
const todos=donde=>fs.readdirSync(donde,{recursive:true,withFileTypes:true}).filter(uno=>uno.isFile()).map(uno=>path.relative(donde,path.join(uno.parentPath,uno.name)).replaceAll('\\','/')).sort();
const huella=()=>{const uno=createHash('sha256');for(const nombre of todos(dist))uno.update(nombre+'\0').update(fs.readFileSync(path.join(dist,nombre)));return uno.digest('hex')};
const three=path.join(carpeta,'three.js');fs.writeFileSync(three,'export const REVISION="de mentira";\n');
const hacer=(nombre,más={})=>preparar({raiz,destino:path.join(carpeta,nombre,'www'),three,sinRed:true,api:WEB,plus:false,...más}),VAN=PROPIOS.filter(uno=>uno!==PLUS);
const vivosDe=lista=>lista.filter(uno=>/^[\w-]+\.js$/.test(uno)&&uno!=='questions.js'&&uno!=='daily-content.js');
const guiones=html=>[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(uno=>uno[1]);

try{
  // ---------- Qué viaja en la app ----------
  const antes=huella(),hecho=await hacer('app'),leer=nombre=>fs.readFileSync(path.join(hecho.destino,nombre),'utf8'),viajan=todos(hecho.destino);
  assert.equal(huella(),antes,'Preparar la app no toca dist/');
  for(const uno of FUERA){assert.ok(!viajan.includes(uno),`${uno} no viaja`);assert.ok(!leer('index.html').includes(`"${uno}"`),`la portada de la app no pide ${uno}`)}
  for(const uno of ['voice.js','voice.css','bets.js','casino.js','ads.js','side-ads.js','plus-page.js','chat-dock.js','chat-dock.css'])assert.ok(FUERA.includes(uno),`${uno} está en la lista de lo que no va en la app`);
  for(const uno of [...VAN,'app.js','avatar.js','moderacion.js','moderacion.css','duel-chat.js','duel-chat.css','legal/ayuda.html','legal/privacidad.html','legal/terminos.html','legal/cookies.html','vendor/three.module.min.js'])assert.ok(viajan.includes(uno),`${uno} tiene que viajar`);
  assert.ok(!viajan.some(uno=>uno.startsWith('.well-known')),'Lo que demuestra que la web es nuestra no va en la app');
  assert.ok(viajan.some(uno=>uno.startsWith('assets/archivo-vivo/')));assert.ok(!viajan.some(uno=>uno.startsWith('assets/')&&!uno.startsWith('assets/archivo-vivo')),'Las fotos de las preguntas las da la API');
  assert.equal(leer('vendor/three.module.min.js'),fs.readFileSync(three,'utf8'));
  assert.ok(!viajan.some(uno=>/^lobby/.test(uno)),'Lo que la portada no pide tampoco viaja');
  for(const uno of vivosDe(viajan))assert.doesNotMatch(leer(uno),/\bLobby\.(?:say|join)|id="lobby-chat-slot"/,`${uno}: sin la plaza, su chat no hace falta`);

  // Plus solo viaja si se pide (norma 2.5.19: nada dormido que se encienda desde el servidor). Lo demás no cambia.
  assert.ok(!viajan.includes(PLUS));assert.equal(hecho.plus,false);assert.doesNotMatch(leer('index.html'),/app-ios-plus/);
  for(const uno of vivosDe(viajan))assert.doesNotMatch(leer(uno),/apple-compra|Plugins\??\.Compras|\bPlusApp\b/,`${uno}: sin ${PLUS}, nadie habla con la tienda`);
  const conÉl=await hacer('plus',{plus:true,probar:true}),suyo=nombre=>fs.readFileSync(path.join(conÉl.destino,nombre),'utf8');
  assert.deepEqual(todos(conÉl.destino).filter(uno=>!viajan.includes(uno)),[PLUS]);assert.deepEqual(conÉl.textos,[]);assert.deepEqual(guiones(suyo('index.html')).slice(-2),[PLUS,'app-ios-pantallas.js']);
  assert.deepEqual(viajan.filter(uno=>!fs.readFileSync(path.join(conÉl.destino,uno)).equals(fs.readFileSync(path.join(hecho.destino,uno)))),['i18n/en.js','index.html'],'Con Plus cambian la portada y el diccionario, que gana sus frases');
  for(const uno of [hecho,conÉl])assert.ok(!uno.avisos.some(aviso=>aviso.includes(PLUS)),'La excepción de sus textos no sobra porque no viaje');
  assert.deepEqual([undefined,'','0','1'].map(conPlus),[false,false,false,true]);for(const uno of ['true','si','2'])assert.throws(()=>conPlus(uno),/FARADAY_PLUS/);

  // Con Plus dentro, los textos legales no pueden decir que no hay compras: se para y dice qué cambiar. Con ellos cambiados, sigue.
  await assert.rejects(hacer('niega',{plus:true}),/legal\/privacidad\.html y .*legal\/en\/terminos\.html.* dicen que la app|legal\/en\/.*legal\/terminos\.html dicen que la app no incluye compras.*docs\/plus-iphone\.md/);
  assert.deepEqual(['No incluye <b>compras</b>.','no hay\n compras','No tiene ninguna compra'].map(niegaCompras),[true,true,true]);assert.ok(!niegaCompras('Incluye compras. No incluye anuncios.'));
  assert.deepEqual(["doesn't include <b>purchases</b>",'It has no in-app purchases','does not offer any purchases','Purchases are optional. No ads.'].map(niegaCompras),[true,true,true,false]);
  const copia=path.join(carpeta,'copia');fs.cpSync(dist,path.join(copia,'dist'),{recursive:true,filter:uno=>!/^assets/.test(path.relative(dist,uno))});fs.cpSync(path.join(raiz,'idiomas'),path.join(copia,'idiomas'),{recursive:true});
  for(const uno of ['privacidad','terminos','en/privacidad','en/terminos']){const archivo=path.join(copia,'dist/legal',uno+'.html');fs.writeFileSync(archivo,fs.readFileSync(archivo,'utf8').replace('no incluye compras','incluye una suscripción opcional').replace("doesn't include purchases",'includes an optional subscription'))}
  assert.equal((await hacer('admite',{raiz:copia,plus:true})).plus,true);

  // ---------- El inglés ----------
  // Viaja el diccionario, sin las pantallas que se quedan fuera, y se puede elegir idioma. dist/ no se toca.
  const inglés=diccionarioDe(leer('i18n/en.js'));
  for(const uno of ['app','index','progress','duel','app-ios-pantallas'])assert.ok(Object.keys(inglés[uno]||{}).length,uno+': su inglés viaja');
  for(const uno of ['ads','side-ads','bets','bets-rules','casino','chat-dock','voice','plus-page','plus-offers','app-ios-plus'])assert.ok(!inglés[uno],uno+': su inglés no viaja');
  assert.ok(diccionarioDe(suyo('i18n/en.js'))['app-ios-plus']);assert.equal(leer('i18n.js'),fs.readFileSync(path.join(dist,'i18n.js'),'utf8').replace(/\r\n/g,'\n'),'El idioma se decide igual que en la web');
  assert.match(leer('index.html'),/data-idioma="en"/,'El selector de idioma está en la app');
  for(const uno of ['ayuda','privacidad','terminos','cookies'])assert.ok(viajan.includes('legal/en/'+uno+'.html'));assert.ok(!viajan.includes('legal/en/desistir.html'));
  // La lista de palabras vale también para la traducción; la excepción del texto español cubre la suya.
  const enInglés=(es,en,código)=>revisarDiccionario('I18n.cargar("en",'+JSON.stringify({prueba:{[es]:en}})+');',{'prueba.js':"const t=I18n.de('prueba');"+código}).length;
  assert.equal(enInglés('Sigue jugando','Watch an ad','x=t`Sigue jugando`'),1);assert.equal(enInglés('Sigue jugando','Keep playing','x=t`Sigue jugando`'),0);
  assert.equal(enInglés('Sigue jugando',"<i title='Watch an ad'>OK</i>","x=t('Sigue jugando')"),1,'También se leen los atributos con comillas simples');
  assert.equal(enInglés('un anuncio','an ad',"x=window.FaradayApp?.anuncios===false?t('una recarga'):t('un anuncio')"),0,'Con su guarda al lado, es el texto de la web');
  assert.equal(enInglés('un anuncio','an ad',"x=window.FaradayApp?.anuncios===false?t('una recarga'):t('un anuncio');\ny=t('un anuncio')"),1,'La guarda tiene que estar en todos sus sitios');

  // ---------- La portada ----------
  const portada=leer('index.html'),orden=guiones(portada),web=fs.readFileSync(path.join(dist,'index.html'),'utf8');
  assert.equal(orden[0],'app-ios.js','El adaptador va antes que ningún otro');assert.equal(orden.at(-1),'app-ios-pantallas.js','Las pantallas de la app van las últimas');
  assert.doesNotMatch(portada.match(/<script[^>]*app-ios\.js[^>]*>/)[0],/defer|async/);assert.match(portada.match(/<script[^>]*app-ios-pantallas\.js[^>]*>/)[0],/defer/);
  assert.equal([...portada.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)].at(-1)[1],'app-ios.css');
  assert.ok(orden.indexOf('daily-content.js')>0);assert.match(leer('daily-content.js'),/^window\.DAILY_CALENDAR=FaradayCalendario\(null\)/);
  assert.match(portada,/viewport-fit=cover/);assert.doesNotMatch(portada,/github\.com|data-privacy-choices|mode-casino|class="casino|\/api\/auth\/google/);
  assert.match(portada,/legal\/privacidad\.html/,'Apple pide la política de privacidad dentro de la app');
  for(const uno of PROPIOS)if(!COMPARTIDOS.includes(uno))assert.ok(!web.includes(uno),`La web no carga ${uno}`);
  assert.deepEqual(orden.filter(uno=>!PROPIOS.includes(uno)),guiones(web).filter(uno=>!FUERA.includes(uno)&&!PROPIOS.includes(uno)),'Los demás guiones, en el orden de la web');
  for(const uno of viajan.filter(uno=>/^legal\/.*\.html$/.test(uno)))assert.ok(leer(uno).includes(`href="${uno.startsWith('legal/en/')?'../../':'../'}app-ios.css"`),uno);

  // De los botones de otras cuentas solo viaja el de Apple, y ya no es un enlace. Con el servidor apagado no se ve nada nuevo.
  assert.deepEqual([...portada.matchAll(/data-provider="(\w+)"/g)].map(([,uno])=>uno),['apple']);assert.match(portada,/<button type="button" class="auth-provider auth-apple" id="auth-apple" data-provider="apple" hidden><svg[\s\S]*?<span data-i18n>Continuar con Apple<\/span><\/button>/);
  assert.match(portada,/id="auth-providers" hidden>/);assert.match(portada,/id="auth-apple-note" hidden data-i18n>/);assert.match(portada,/id="auth-step-borrada" hidden>/);assert.doesNotMatch(portada,/\/api\/auth\//);
  assert.match(web,/<a class="auth-provider auth-apple" id="auth-apple" data-provider="apple" href="\/api\/auth\/apple" hidden>/,'En la web sigue siendo un enlace');
  assert.throws(()=>transformarIndex(web.replace('data-provider="google"','data-provider="otro"')),/preparar-web/);assert.throws(()=>transformarIndex(web.replace('<a class="auth-provider" id="auth-google"','<a class="auth-provider" data-provider="nuevo" href="#">Nuevo</a>\n<a class="auth-provider" id="auth-google"')),/nuevo/);
  assert.throws(()=>transformarIndex(web.replace('<p class="auth-apple-note"','<a href="/api/auth/apple">x</a><p class="auth-apple-note"')),/api\/auth\/apple/);

  // ---------- Los programas ----------
  const vivos=viajan.filter(uno=>/\.js$/.test(uno)&&!uno.startsWith('vendor/')&&!PROPIOS.includes(uno));
  for(const uno of vivos){const texto=leer(uno);assert.ok(!texto.includes('location.origin'),`${uno}: los enlaces que se comparten llevan a la web`);assert.ok(!texto.includes('cdn.jsdelivr.net'),`${uno}: nada se baja de fuera`)}
  assert.ok(vivos.some(uno=>leer(uno).includes('FaradayApp.web')));assert.match(leer('avatar3d.js'),/\.\/vendor\/three\.module\.min\.js/);
  // El armario viaja tal cual: es el mismo que el de la web (decisión 0165).
  for(const uno of ['avatar-logos.js','avatar-skins.js'])assert.equal(leer(uno),fs.readFileSync(new URL('../dist/'+uno,import.meta.url),'utf8').replace(/\r\n/g,'\n'));

  // ---------- Los textos legales ----------
  const páginas=viajan.filter(uno=>/^legal\/.*\.html$/.test(uno)),origen=nombre=>fs.readFileSync(path.join(dist,nombre),'utf8').replace(/\r\n/g,'\n');
  assert.match(leer('legal/ayuda.html'),/Aquí tienes cómo resolver lo más habitual/);assert.doesNotMatch(leer('legal/ayuda.html'),/Escríbenos a/,'Sin correo todavía, la ayuda no promete ninguno');
  assert.match(origen('legal/desistir.html'),/<a href="ayuda\.html">Ayuda<\/a>/);
  for(const uno of ['index.html','legal/ayuda.html','legal/privacidad.html','legal/terminos.html','legal/cookies.html'])for(const [dónde,texto] of [['web',origen(uno)],['app',leer(uno)]])assert.match(texto,/<a href="(?:legal\/)?ayuda\.html"[^>]*>Ayuda<\/a>/,`${uno} (${dónde}): enlace a la ayuda`);
  assert.match(portada,/Enviarme un código<\/button>\s*<p class="auth-fine" data-i18n>Para crear una cuenta necesitas 14 años o el permiso de tu madre, padre o tutor\.<\/p>/);
  assert.match(leer('legal/cookies.html'),/faraday_apple/);assert.doesNotMatch(leer('legal/cookies.html'),/faraday_pkce/);assert.match(origen('legal/cookies.html'),/<tr data-solo-web><td><code>faraday_pkce/);
  // Al subir, los datos del titular vienen de la web publicada, y solo de una página que diga lo mismo que la del repositorio.
  const nuestras=path.join(carpeta,'nuestras'),publicadas=path.join(carpeta,'publicadas'),nombresLegales=páginas.map(uno=>uno.slice(6));
  const poner=(donde,cambiar=uno=>uno)=>{fs.rmSync(donde,{recursive:true,force:true});fs.mkdirSync(path.join(donde,'en'),{recursive:true});for(const uno of nombresLegales)fs.writeFileSync(path.join(donde,uno),cambiar(origen('legal/'+uno),uno))};
  const DATOS={nombre:'Nombre <de> "Mentira" & Cía. $&',nif:'00000000-FALSO',domicilio:'Calle Inventada, 0, 1.º, Ningún Sitio',correo:'contacto@example.test',telefono:'000 000 000'},VARIABLES=['LEGAL_NOMBRE','LEGAL_NIF','LEGAL_DOMICILIO','LEGAL_CORREO'];
  const publica=(datos=DATOS,plus={},estropear=texto=>texto)=>{poner(nuestras);poner(publicadas,(texto,uno)=>estropear(rellenarLegales(texto,datos,plus),uno))},copiada=uno=>fs.readFileSync(path.join(nuestras,uno),'utf8');
  // Con cualquier combinación de datos y de Plus, lo publicado se reconoce, se copia tal cual y se dice qué falta.
  for(const plus of [{},{clientes:true},{clientes:true,venta:true}])for(let bits=0;bits<16;bits++){
    const datos={...DATOS};['nombre','nif','domicilio','correo'].forEach((uno,i)=>{if(bits&1<<i)datos[uno]=''});publica(datos,plus);
    assert.deepEqual(traer({publicadas,legal:nuestras}),nombresLegales);assert.deepEqual(faltan(nuestras),VARIABLES.filter((_,i)=>bits&1<<i));
    for(const uno of nombresLegales)assert.equal(copiada(uno),fs.readFileSync(path.join(publicadas,uno),'utf8'));
  }
  publica();traer({publicadas,legal:nuestras});assert.match(copiada('ayuda.html'),/Escríbenos a contacto@example\.test\. Respondemos en 15 días como máximo/);
  // Con esos textos se prepara la app de la tienda: salen los datos y nada de Plus, aunque la web lo venda.
  publica(DATOS,{clientes:true,venta:true});traer({publicadas,legal:nuestras});for(const uno of nombresLegales){const texto=sinSoloWeb(rellenarLegales(copiada(uno)),uno);assert.doesNotMatch(texto,/Plus|desist/i,uno);assert.doesNotMatch(texto,/<!--/)}
  for(const estropear of [texto=>texto.replace('30 de diciembre','29 de diciembre').replace('December 30','December 29'),(texto,uno)=>uno==='ayuda.html'?'No encontrado':texto,texto=>texto.replace('00000000-FALSO','<script>x</script>'),texto=>texto+'<p>más</p>',(texto,uno)=>uno==='ayuda.html'?texto.replace('contacto@','otro@'):texto,texto=>texto.replaceAll('00000000-FALSO','a'.repeat(301))]){
    publica(DATOS,{},estropear);assert.throws(()=>traer({publicadas,legal:nuestras}),/no tiene los mismos textos/);
    for(const uno of nombresLegales)assert.equal(copiada(uno),origen('legal/'+uno),'Si una no vale, no se copia ninguna');
  }
  fs.rmSync(path.join(publicadas,'ayuda.html'));assert.throws(()=>traer({publicadas,legal:nuestras}),/ayuda\.html/);
  const inicio=Date.now();datosDe({privacidad:'El responsable del tratamiento es '+', con NIF '.repeat(200000),terminos:', llama al '.repeat(200000)});assert.ok(Date.now()-inicio<5000,'Un texto adverso no cuelga la comprobación');

  // Justo antes de firmar, el flujo compara las ocho páginas del archivo con las publicadas, ya preparadas para la app. Se ejecuta
  // el mismo guion de Python que va en testflight.yml.
  publica(DATOS,{clientes:true,venta:true},texto=>texto.replace(/\n/g,'\r\n'));traer({publicadas,legal:nuestras});const esperadas=huellas(nuestras,null);assert.deepEqual(Object.keys(esperadas),nombresLegales);
  const flujo=fs.readFileSync(path.join(raiz,'.github/workflows/testflight.yml'),'utf8').replace(/\r\n/g,'\n'),recibido=path.join(carpeta,'recibido.py');
  fs.writeFileSync(recibido,/recibido\.py" <<'PY'\n([^]*?)\n {10}PY\n/.exec(flujo)[1].replace(/^ {10}/gm,''));
  const python=['python3','python'].find(uno=>spawnSync(uno,['-c','print(1)'],{encoding:'utf8'}).stdout?.trim()==='1');
  if(!python)console.log('app-ios: sin Python, no se ha probado la comprobación de antes de firmar');
  else{
    fs.cpSync(dist,path.join(copia,'dist'),{recursive:true,force:true,filter:uno=>!/^assets/.test(path.relative(dist,uno))});for(const uno of nombresLegales)fs.copyFileSync(path.join(nuestras,uno),path.join(copia,'dist/legal',uno));
    const productos=path.join(carpeta,'Products'),app=path.join(productos,'Applications/App.app'),legal=path.join(app,'public/legal'),plist=dentro=>`<?xml version="1.0"?><plist version="1.0"><dict>${dentro}</dict></plist>`,permisos=path.join(carpeta,'permisos.plist');
    await hacer('firma',{raiz:copia,titular:null});fs.cpSync(path.join(carpeta,'firma/www'),path.join(app,'public'),{recursive:true});
    fs.writeFileSync(path.join(app,'capacitor.config.json'),'{}');fs.writeFileSync(path.join(app,'Info.plist'),plist(''));fs.writeFileSync(permisos,plist('<key>com.apple.developer.applesignin</key><array><string>Default</string></array>'));
    const mira=(LEGALES=JSON.stringify(esperadas))=>{const r=spawnSync(python,['-I','-X','utf8',recibido,productos,permisos],{encoding:'utf8',env:{...process.env,WEB_PUBLICADA:WEB,CON_PLUS:'false',LEGALES}});return [r.status,r.stdout]};
    const bien=mira();assert.equal(bien[0],0,bien[1]);
    for(const uno of nombresLegales){
      const archivo=path.join(legal,uno),texto=fs.readFileSync(archivo);
      for(const estropea of [()=>fs.appendFileSync(archivo,' '),()=>fs.writeFileSync(archivo,''),()=>fs.rmSync(archivo)]){estropea();const [estado,dice]=mira();assert.equal(estado,1);assert.ok(dice.includes('no son las de la web publicada: '+uno+'.'),dice);fs.writeFileSync(archivo,texto)}
    }
    for(const nada of ['','{}'])assert.equal(mira(nada)[0],1,'Sin saber cómo tienen que ser, tampoco se firma');assert.equal(mira()[0],0);
  }

  // ---------- FARADAY_API ----------
  const local=await hacer('local',{api:servidorDeLaApi('http://localhost:4173/')}),suyos=todos(local.destino);assert.deepEqual(suyos,viajan);
  assert.deepEqual(suyos.filter(uno=>!fs.readFileSync(path.join(local.destino,uno)).equals(fs.readFileSync(path.join(hecho.destino,uno)))),['app-ios.js'],'Solo cambia el adaptador');
  const [aquí,allí]=[hecho,local].map(uno=>fs.readFileSync(path.join(uno.destino,'app-ios.js'),'utf8').split('\n')),cambian=allí.filter((línea,i)=>línea!==aquí[i]);
  assert.equal(cambian.length,1);assert.match(cambian[0],/const API='http:\/\/localhost:4173';/);assert.ok(allí.some(línea=>línea.includes(`const WEB='${WEB}'`)),'Los enlaces siguen llevando a la web publicada');
  assert.equal(servidorDeLaApi(''),WEB);assert.equal(servidorDeLaApi('https://otra.example'),'https://otra.example');
  for(const uno of ['http://faraday.example','localhost:4173','http://localhost:4173/api','ftp://localhost'])assert.throws(()=>servidorDeLaApi(uno),/FARADAY_API/,uno);

  // ---------- Si algo no está como se espera, se para ----------
  await assert.rejects(hacer('sin-three',{three:path.join(carpeta,'no.js')}),/falta three\.js/);await assert.rejects(preparar({raiz,destino:path.join(carpeta,'otra'),three,sinRed:true}),/www/);
  assert.throws(()=>transformarIndex(web.replace('<meta charset="utf-8">','')),/preparar-web/);assert.throws(()=>transformarIndex(web.replace('</head>','<script src="app-ios.js"></script></head>')),/solo de la app/);
  assert.throws(()=>transformarJs('sin la dirección','app-ios.js'),/preparar-web/);
  assert.equal(sinSoloWeb('<p>uno <span data-solo-web>dos <span>tres</span></span>cuatro</p>\n  <li data-solo-web>x</li>\nfin','prueba'),'<p>uno cuatro</p>\nfin');assert.throws(()=>sinSoloWeb('<p data-solo-web>x','prueba'),/no se cierra/);
  assert.equal(sinSoloWeb('<h2 data-solo-app>Uno</h2><p class="a" data-solo-app id="b">Dos</p>','prueba'),'<h2>Uno</h2><p class="a" id="b">Dos</p>');for(const uno of viajan.filter(uno=>uno.endsWith('.html')))assert.doesNotMatch(leer(uno),/data-solo-(web|app)/,uno);

  // Pedir ayuda o equivocarse en una opción no toca la carpeta: antes se borraba y se rehacía.
  const testigo=path.join(carpeta,'testigo','www');fs.mkdirSync(testigo,{recursive:true});fs.writeFileSync(path.join(testigo,'uno.txt'),'sigo aquí');
  for(const [más,sale,dice] of [[['--help'],0,/--sin-red/],[['--ayuda'],0,/--destino/],[['-h'],0,/--destino/],[['--sinred'],1,/no conozco «--sinred»/],[['www'],1,/no conozco «www»/],[['--three'],1,/le falta su valor/],[['--three','--sin-red'],1,/le falta su valor/]]){
    const {status,stdout,stderr}=spawnSync(process.execPath,[path.join(raiz,'scripts/ios/preparar-web.mjs'),'--destino',testigo,...más],{encoding:'utf8'});
    assert.equal(status,sale,más.join(' '));assert.match(stdout+stderr,dice);assert.deepEqual(todos(testigo),['uno.txt'],más.join(' '));
  }
  const ayuda=spawnSync(process.execPath,[path.join(raiz,'scripts/ios/simulador.mjs'),'--help'],{encoding:'utf8'});assert.equal(ayuda.status,0);assert.match(ayuda.stdout,/--puerto <n>/);

  // ---------- Volver a cargar sola ----------
  // Todo botón «Reintentar» lleva data-reintentar: app-ios.js los pulsa al volver la red. Los de continuations.js y ascension.js
  // tienen su propia escucha, que también repasa lo que ya se ve.
  for(const uno of vivos.filter(uno=>uno!=='continuations.js'))for(const [botón] of leer(uno).matchAll(/<button[^>]*>Reintentar/g))assert.match(botón,/ data-reintentar[ >]/,`${uno}: ${botón}`);
  assert.match(portada,/id="auth-erase-what" hidden>[\s\S]*id="auth-erase-now"[\s\S]*id="auth-erase-retry"[^>]* data-reintentar hidden data-i18n>/,'Hasta saber qué se borra no hay ni lista ni botón de borrar');

  // ---------- Palabras que en la app no pueden leerse ----------
  assert.deepEqual(hecho.textos,[],'Quedan textos que en la app no pueden salir. Cámbialos, o explica en scripts/ios/textos.mjs por qué valen');
  const quejas=(código,nombre='prueba.js')=>revisarArchivo(nombre,código).length;
  assert.equal(quejas("showToast('Ver un anuncio')"),1);assert.equal(quejas('x=`<p title="Pago con Stripe">${y}</p>`'),1);assert.equal(quejas('// un anuncio\nx=1/2;y=/anuncio/;'),0,'Ni comentarios ni expresiones regulares');
  assert.equal(quejas("ask('/api/publicidad');$('.casino-hud');act('comprar-anuncio')"),0,'Ni direcciones, ni selectores, ni identificadores');
  assert.equal(quejas("x=window.FaradayApp?.anuncios===false?'una recarga':'un anuncio'"),0,'Con su guarda al lado, es el texto de la web');
  assert.equal(quejas("x=window.FaradayApp?.anuncios===false?'Lobby':'Salón'"),1,'Cada guarda vale para lo suyo');
  assert.equal(quejas("const gratis=()=>window.FaradayApp?.plus===false;\nx=gratis()?'':'Pase Plus'"),0);assert.equal(quejas('window.adsbygoogle'),1);assert.equal(quejas('<p>Anuncio simulado</p>','prueba.html'),1);
  assert.deepEqual(cadenas('a="uno";b=`dos ${c("tres")} cuatro`;// "no"\n/"no"/.test(d)/2;e=\'cinco\'').map(uno=>uno.texto),['uno','tres','dos … cuatro','cinco']);
  assert.deepEqual(visibleDe('<b class="anuncio" aria-label="Hola">Adiós</b>'),['Adiós','Hola']);
  for(const [archivo,señal,motivo] of PERMITIDAS)assert.ok((viajan.includes(archivo)||archivo===PLUS)&&señal instanceof RegExp&&motivo.length>20,`Excepción sin explicar: ${archivo} ${señal}`);
  // Una excepción vale mientras siga la guarda que esconde el texto en la app.
  const [archivo,,,guarda]=PERMITIDAS.find(una=>una[3]);assert.deepEqual(revisarArchivo(archivo,suyo(archivo)),[]);assert.ok(revisarArchivo(archivo,suyo(archivo).replaceAll(guarda,'')).length>0);
  assert.deepEqual(revisarArmario(leer('avatar.js')),[],'Ninguna pieza lleva el nombre de una marca o de un personaje ajeno');
  fs.appendFileSync(path.join(local.destino,'app.js'),"\nshowToast('Próximamente: el Salón');\n".replace('P','p'));assert.equal(revisarTextos(local.destino).quejas.length,2);

  // ---------- La temporada 2, sin Plus ----------
  // La copia de la app con lo que manda el servidor de verdad (lib/pase.mjs), en cada momento: nada que se lea nombra Plus.
  {
    const visto=html=>visibleDe(html).join(' '),NADA=/\bplus\b|suscri|👑|undefined|NaN/i;
    const cargar=app=>{const página={FaradayApp:app&&{ios:true,plus:false,conectada:true},localStorage:{getItem:()=>null,setItem(){}},document:{addEventListener(tipo,hacer){(página.oyentes[tipo]??=[]).push(hacer)},getElementById:id=>id==='profile-main'?{contains:()=>true}:null,querySelector:()=>null},oyentes:{},Intl,Date,setTimeout,showToast(texto){página.dichos.push(texto)},dichos:[]};
      página.window=página;vm.createContext(página);vm.runInContext(leer('avatar.js'),página);return página};
    const ver=(stats,today,plus)=>{const suyo=structuredClone(stats);passBox(suyo,today);return passView(suyo,{today,plus})}; // Como el servidor: al cambiar de día se cierra la temporada acabada.
    const pase=async(app,stats,today,plus)=>{
      const página=cargar(app);página.Progress={cloud:async()=>({account:true,...ver(stats,today,plus)}),redraw(){},look:()=>({body:'mujer'}),planOffer:()=>({enabled:true,price:'1,99 €/mes'})};
      vm.runInContext(leer('pase.js'),página);await página.Pase.load(true);const tocar=dataset=>{for(const hacer of página.oyentes.click||[])hacer({target:{closest:()=>({dataset})}})};
      let texto=página.Pase.header()+página.Pase.tabs()+página.Pase.plusMissions();for(const paseSub of ['misiones','hitos','premios']){tocar({paseSub});texto+=página.Pase.body()}
      for(const {level:paseLevel,...pistas} of ver(stats,today,plus).track||[])for(const track of ['free','plus'])if(pistas[track]?.state!=='ready')tocar({paseLevel:String(paseLevel),track});
      return {html:texto,lee:visto(texto),dichos:página.dichos.join(' ')};
    };
    const nada={},todo={};passBox(nada,'2027-02-10');passBox(todo,'2027-02-10');Object.assign(todo.pass,{pp:85*30});for(const cuenta of ['answers','near125','today','duels','wins','archive','near2'])todo.pass.c[cuenta]=500;
    for(const stats of [nada,todo])for(const plus of [false,true])for(const today of ['2027-02-10','2027-03-29']){
      const {html,lee,dichos}=await pase(true,stats,today,plus);assert.doesNotMatch(lee,NADA,today);assert.doesNotMatch(dichos,NADA);assert.doesNotMatch(lee,/pregoner|caramelos|Globo de la feria/i,'Lo que solo da Plus no se anuncia');
      if(today==='2027-02-10')assert.match(lee,/La feria del buen ojo[^]*Doble noria/);else assert.equal(/data-pase-old/.test(html),stats===todo,'Los premios pendientes se avisan aunque no haya temporada');
    }
    const [deApp,deWeb]=[await pase(true,todo,'2027-03-29',true),await pase(false,todo,'2027-03-29',true)].map(({lee})=>Number(/quedan\s*(\d+)/.exec(lee)?.[1]));assert.ok(deApp>0&&deWeb>deApp,'La app cuenta solo lo gratis');
    assert.match((await pase(false,todo,'2027-02-10',false)).lee,/Pregonera de la feria/,'En la web sí se enseña');

    // La Fundición y el armario, con las líneas de progress.js que viajan.
    const progreso=leer('progress.js'),línea=busca=>progreso.split('\n').find(una=>una.includes(busca))??assert.fail('progress.js ya no lleva «'+busca+'»');
    for(const [app,dice] of [[true,'Premio de temporada: es para siempre'],[false,'Ganada con Plus: es para siempre']]){
      const página=cargar(app),{Avatar}=página,piezas=[...Avatar.CATALOG].filter(una=>una.pase==='t2');assert.equal(piezas.length,6);
      const carta=vm.runInContext('(look=>{const t=uno=>uno;'+línea('const keptTile=')+';return keptTile})(()=>({body:"hombre"}))',página);
      for(const una of piezas){const texto=visto(carta(una));assert.ok(texto.includes(una.name)&&texto.includes(dice));if(app)assert.doesNotMatch(texto,NADA)}
      const hueco=(una,tiene)=>vm.runInContext('((owns,extra,part,body)=>{'+línea('Avatar.pieces(part,body).filter(').trim()+'})',página)(()=>tiene,[],una.slot,una.for);
      Avatar.PASES.t2.from='2000-01-01';Avatar.PASES.t2.to='2999-01-01'; // Con la temporada en marcha, sea el día que sea.
      for(const una of piezas)assert.deepEqual([false,true].map(tiene=>hueco(una,tiene).includes(una)),[!(app&&una.soloPlus),true],una.id);
    }
  }

  // ---------- El adaptador, con un Capacitor de mentira ----------
  // responder(petición) hace de servidor: lo que devuelve es lo que da CapacitorHttp, o un Error si no hay red.
  // hay = lo que se ve en la página ({trozo de selector: elemento}). cambia() avisa de que algo se ha abierto o cerrado.
  function abrir({guion=leer('app-ios.js'),responder=()=>({status:200,data:{}}),nativa=true,permiso='granted',almacén={},hay={},botones=[],letra={px:17},entrar=null,webkit,I18n,cookie=''}={}){
    const estilo={};letra.puesto=estilo;
    let cambia=()=>{};const dichos=[],oyentes={},documento={},visitas=[],pedido=[],fuera=[],avisos=[],llamadas=[];
    const complemento=(nombre,métodos)=>({addListener(evento,hacer){(oyentes[nombre+'.'+evento]??=[]).push(hacer);return {remove(){}}},...Object.fromEntries(Object.entries(métodos).map(([uno,hacer])=>[uno,async opciones=>{llamadas.push([nombre+'.'+uno,opciones]);return hacer(opciones)}]))});
    const Plugins={CapacitorHttp:complemento('CapacitorHttp',{async request(uno){pedido.push(uno);const dicho=await responder(uno);if(dicho instanceof Error)throw dicho;return {headers:{'content-type':'application/json','set-cookie':'secreto=1'},url:uno.url,...dicho}}}),
      App:complemento('App',{}),Network:complemento('Network',{getStatus:()=>({connected:true})}),Haptics:complemento('Haptics',{impact(){},notification(){}}),Browser:complemento('Browser',{open(){}}),Keyboard:complemento('Keyboard',{setAccessoryBarVisible(){}}),
      SplashScreen:complemento('SplashScreen',{hide(){}}),Filesystem:complemento('Filesystem',{writeFile:()=>({uri:'file:///x.png'})}),Share:complemento('Share',{share(uno){if(uno.text==='cerrar')throw Error('Share canceled');return {}}}),
      LocalNotifications:complemento('LocalNotifications',{checkPermissions:()=>({display:permiso}),requestPermissions:()=>({display:permiso}),getPending:()=>({notifications:avisos}),removeAllDeliveredNotifications(){},
        schedule({notifications}){avisos.splice(0,avisos.length,...notifications);return {notifications}},cancel({notifications}){for(const {id} of notifications){const i=avisos.findIndex(uno=>uno.id===id);if(i>=0)avisos.splice(i,1)}}})};
    if(entrar)Plugins.AccesoApple=complemento('AccesoApple',{entrar});
    const lugar={href:'capacitor://localhost/',protocol:'capacitor:',host:'localhost',origin:'null',search:'',hash:'',replace(url){visitas.push(url)}};
    const página={Capacitor:nativa?{isNativePlatform:()=>true,Plugins}:undefined,location:lugar,navigator:{onLine:true},localStorage:{getItem:uno=>almacén[uno]??null,setItem(uno,valor){almacén[uno]=valor}},
      document:{documentElement:{classList:{add(){}},append(){},style:{getPropertyValue:uno=>estilo[uno]??'',setProperty(uno,valor){estilo[uno]=String(valor)}}},createElement:()=>({setAttribute(){},remove(){}}),addEventListener(evento,hacer){(documento[evento]??=[]).push(hacer)},dispatchEvent(evento){for(const uno of documento[evento.type]||[])uno(evento)},querySelector:uno=>Object.entries(hay).find(([trozo])=>uno.includes(trozo))?.[1]??null,querySelectorAll:uno=>uno==='[data-reintentar]'?botones:[],body:{}},showToast(uno){dichos.push(uno)},
      getComputedStyle:()=>({fontSize:letra.px+'px'}),dispatchEvent(){},Event,addEventListener(){},fetch:async uno=>{fuera.push(uno);return new Response('de la web')},CustomEvent:class{constructor(type,{detail}={}){Object.assign(this,{type,detail})}},MutationObserver:class{constructor(hacer){cambia=hacer}observe(){}},
      Headers,Response,URL,AbortSignal,AbortController,DOMException,TypeError,Promise,setTimeout,clearTimeout,requestAnimationFrame:setTimeout,console,webkit,I18n};
    página.document.cookie=cookie;página.window=página;vm.runInNewContext(guion,página);
    return {página,app:página.FaradayApp,cambia:()=>cambia(),dichos,visitas,pedido,fuera,avisos,llamadas,almacén,emitir:(evento,datos)=>{for(const uno of oyentes[evento]||[])uno(datos)},oír:(evento,hacer)=>página.document.addEventListener(evento,hacer)};
  }
  assert.equal(abrir({nativa:false}).app,undefined,'Fuera del teléfono no hace nada');

  // El tamaño de letra del iPhone: se sigue hasta ×1,2, nunca por debajo del normal, y se vuelve a mirar al volver a la app.
  for(const [px,veces] of [[14,undefined],[17,undefined],[19,'1.12'],[21,'1.2'],[53,'1.2'],[NaN,undefined]]){const letra={px};abrir({letra});assert.equal(letra.puesto['--letra'],veces,`letra de ${px} px`)}
  const letra={px:23},grande=abrir({letra});assert.equal(letra.puesto['-webkit-text-size-adjust'],'120%');letra.px=17;grande.emitir('App.appStateChange',{isActive:true});assert.equal(letra.puesto['--letra'],'1');assert.equal(letra.puesto['-webkit-text-size-adjust'],'100%');
  assert.equal(conLetra('a{font:800 12px/1.2 var(--font);line-height:18px}b{font-size:.5em}c{font-size:min(12px,3vw)!important}'),'a{font:800 calc((12px) * var(--letra,1))/1.2 var(--font);line-height:calc((18px) * var(--letra,1))}b{font-size:.5em}c{font-size:calc((min(12px,3vw)) * var(--letra,1)) !important}');

  // El contrato que miran las pantallas.
  const uno=abrir({responder:({url})=>url.endsWith('/api/mal')?{status:400,data:{error:'No puedes'}}:url.endsWith('/api/nada')?{status:204}:url.endsWith('/api/texto')?{status:200,data:'hola',headers:{'content-type':'text/plain'}}:url.endsWith('/api/roto')?{status:200,data:'The data couldn’t be read'}
    :url.endsWith('/api/auth/estado')?{status:200,data:{providers:{email:true,google:true}}}:{status:200,data:{url,foto:'assets/reto.jpg',escena:'assets/archivo-vivo/uno.jpg'}}});
  assert.deepEqual({...uno.app,entrar:[...uno.app.entrar],vibrar:0,compartir:0,recordatorio:0,abrirWeb:0,apple:0},{ios:true,web:WEB,anuncios:false,plus:false,salon:false,apuestas:false,voz:false,textoLibre:false,entrar:['email'],conectada:true,vibrar:0,compartir:0,recordatorio:0,abrirWeb:0,apple:0});
  assert.throws(()=>{'use strict';uno.app.plus=true});

  // Todo lo que va a la API sale por el teléfono, con su cabecera; lo demás, como siempre.
  const {fetch}=uno.página,respuesta=await fetch('/api/duelo?x=1',{method:'post',headers:{'Content-Type':'application/json'},body:'{"action":"crear"}'}),dicho=uno.pedido.at(-1);
  assert.equal(dicho.url,WEB+'/api/duelo?x=1');assert.equal(dicho.method,'POST');assert.equal(dicho.data,'{"action":"crear"}');assert.equal(dicho.headers['x-faraday-app'],'ios');assert.equal(dicho.headers['content-type'],'application/json');
  assert.equal(respuesta.status,200);assert.equal(respuesta.headers.get('set-cookie'),null,'La página no ve las cookies');
  assert.deepEqual(await respuesta.json(),{url:WEB+'/api/duelo?x=1',foto:WEB+'/assets/reto.jpg',escena:'assets/archivo-vivo/uno.jpg'},'Las fotos que no viajan se piden a la web');
  await fetch('/api/voto',{method:'POST',body:'a'});assert.match(uno.pedido.at(-1).headers['content-type'],/^text\/plain/,'Sin tipo, Capacitor tiraría el cuerpo');
  const mal=await fetch('/api/mal');assert.equal(mal.ok,false);assert.equal(mal.status,400);assert.deepEqual(await mal.json(),{error:'No puedes'});
  assert.equal((await fetch('/api/nada')).status,204);assert.equal(await (await fetch('/api/texto')).text(),'hola');await assert.rejects((await fetch('/api/roto')).json(),SyntaxError);
  assert.deepEqual((await (await fetch('/api/auth/estado')).json()).providers,{email:true},'En la app solo se entra con el correo');
  // Apple: hace falta que el servidor lo encienda (apple_app, que no es lo mismo que tenerlo en la web) y que esta app sepa hacerlo.
  for(const [datos,entrar,sale] of [[{apple_app:true},()=>({}),['email','apple']],[{apple_app:true},null,['email']],[{},()=>({}),['email']]]){
    const otra=abrir({entrar,responder:()=>({status:200,data:{providers:{email:true,google:true,apple:true},...datos}})}),{providers}=await (await otra.página.fetch('/api/auth/estado')).json();
    assert.deepEqual(Object.keys(providers),sale);assert.deepEqual([...otra.app.entrar],sale);
  }
  const cuántos=uno.pedido.length;await fetch('home.css');await fetch('https://otra.example/api/x');assert.deepEqual(uno.fuera,['home.css','https://otra.example/api/x']);assert.equal(uno.pedido.length,cuántos);
  const otra=abrir({guion:allí.join('\n')});await otra.página.fetch('/api/duelo');assert.equal(otra.pedido.at(-1).url,'http://localhost:4173/api/duelo');assert.equal(otra.app.web,WEB);

  // Fallos y cancelación.
  const cortada=abrir({responder:()=>Error('The Internet connection appears to be offline.')});
  await assert.rejects(cortada.página.fetch('/api/duelo'),error=>error instanceof TypeError&&error.message==='Load failed','El mismo fallo que da Safari');
  const lenta=abrir({responder:()=>new Promise(()=>{})}),mando=new AbortController(),espera=lenta.página.fetch('/api/duelo',{signal:mando.signal});mando.abort();
  await assert.rejects(espera,{name:'AbortError'});const despierto=setTimeout(()=>{},5000);await assert.rejects(lenta.página.fetch('/api/duelo',{signal:AbortSignal.timeout(5)}),{name:'TimeoutError'});clearTimeout(despierto); // El plazo de AbortSignal no mantiene vivo a Node.
  await assert.rejects(lenta.página.fetch('/api/duelo',{signal:AbortSignal.abort()}),{name:'AbortError'});

  // Conexión: la pantalla se entera una vez por cambio.
  const cambios=[];uno.oír('faraday:red',({detail})=>cambios.push(detail.conectada));uno.emitir('Network.networkStatusChange',{connected:false});uno.emitir('Network.networkStatusChange',{connected:false});assert.equal(uno.app.conectada,false);
  uno.emitir('Network.networkStatusChange',{connected:true});assert.deepEqual(cambios,[false,true]);
  // Al volver la red se pulsan los «Reintentar» que se ven, y solo esos.
  const pulsados=[],botón=(nombre,seVe)=>({getClientRects:()=>seVe?[1]:[],click(){pulsados.push(nombre)}}),vuelve=abrir({botones:[botón('ligas',true),botón('circuito',false)]});
  vuelve.emitir('Network.networkStatusChange',{connected:false});assert.deepEqual(pulsados,[]);vuelve.emitir('Network.networkStatusChange',{connected:true});vuelve.emitir('Network.networkStatusChange',{connected:true});assert.deepEqual(pulsados,['ligas']);

  // Calendario: vale el más nuevo entre el que viaja y el último recibido, y el día es siempre el de Madrid.
  const hoy=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}).format(new Date()),guardado={'faraday:app:calendario':JSON.stringify({date:'2026-12-20',days:[{id:'b'}]})};
  const días=página=>empaquetado=>JSON.parse(JSON.stringify(página.FaradayCalendario(empaquetado))),con=días(abrir({almacén:guardado}).página);
  assert.deepEqual(con({date:'2026-12-01',days:[{id:'a'}]}),{date:hoy,days:[{id:'b'}]});assert.deepEqual(con({date:'2026-12-25',days:[{id:'c'}]}),{date:hoy,days:[{id:'c'}]});assert.equal(abrir().página.FaradayCalendario(null),null);
  const nuevo=abrir({responder:()=>({status:200,data:{date:'2026-12-29',days:[{id:'d'}]}})});await (await nuevo.página.fetch('/api/calendar')).json();
  assert.equal(nuevo.pedido.filter(una=>una.url.endsWith('/api/calendar')).length,1,'El calendario se adelanta y no se pide dos veces');assert.match(nuevo.almacén['faraday:app:calendario'],/"id":"d"/);

  // El idioma: lo guardado manda desde el primer guion. Va en cada petición y se le dice al Swift; el calendario se guarda aparte.
  {
    const dichos=[],webkit={messageHandlers:{idioma:{postMessage:uno=>dichos.push(uno)}}},hoyEn={date:hoy,days:[{id:hoy,title:'Today',questions:[{id:'p',text:'How many?'}]}]};
    for(const [almacén,sale] of [[{},'es'],[{'faraday-idioma':'en'},'en'],[{'faraday-idioma':'fr'},'es']]){const suya=abrir({almacén,webkit});await suya.página.fetch('/api/duelo');assert.equal(suya.pedido.at(-1).headers['x-faraday-idioma'],sale);assert.equal(dichos.at(-1),sale)}
    const eligió=abrir({I18n:{idioma:'en',de:()=>s=>s}});await eligió.página.fetch('/api/duelo');assert.equal(eligió.pedido.at(-1).headers['x-faraday-idioma'],'en','Manda el de la pantalla');
    const sinPreferencia=abrir({cookie:'otra=x; faraday_idioma=en',webkit,responder:()=>({status:200,data:hoyEn})});
    await sinPreferencia.página.fetch('/api/calendar');
    assert.deepEqual([sinPreferencia.pedido[0].headers['x-faraday-idioma'],dichos.at(-1)],['en','en'],'Si queda solo la cookie, el adelanto y Swift coinciden con i18n.js');
    assert.ok(sinPreferencia.almacén['faraday:app:calendario:en']);assert.equal(sinPreferencia.almacén['faraday:app:calendario'],undefined);
    // La caché inglesa anterior al selector no conoce la unidad original. No debe usarse al arrancar ni recuperarse si falla la lectura de un día.
    const viejo={date:hoy,days:[{id:hoy,questions:[{id:'p',unit:'meters'}]}]},reserva={date:hoy,days:[{id:hoy,questions:[{id:'p',unit:'metros'}]}]};
    const antigua=abrir({almacén:{'faraday-idioma':'en','faraday:app:calendario:en':JSON.stringify(viejo)},responder:()=>({status:200,data:{date:hoy,days:[{id:'2026-01-01'}],unread:[hoy]}})});
    assert.deepEqual(días(antigua.página)(reserva),reserva);
    await antigua.página.fetch('/api/calendar');
    assert.deepEqual(JSON.parse(antigua.almacén['faraday:app:calendario:en']).days,[{id:'2026-01-01'}]);
    // Con el calendario que viaja, que está en español, los textos se cambian al llegar los ingleses.
    const suya=abrir({almacén:{'faraday-idioma':'en'},responder:()=>({status:200,data:hoyEn})}),viaja={date:hoy,days:[{id:hoy,title:'Hoy',questions:[{id:'p',text:'¿Cuántos?'}]}]};
    suya.página.DAILY_CALENDAR=suya.página.FaradayCalendario(viaja);const pregunta=viaja.days[0].questions[0];await (await suya.página.fetch('/api/calendar')).json();
    assert.equal(pregunta.text,'How many?');assert.equal(viaja.days[0].title,'Today');assert.ok(suya.almacén['faraday:app:calendario:en']);assert.equal(suya.almacén['faraday:app:calendario'],undefined);
    assert.equal(días(abrir({almacén:suya.almacén}).página)({date:'2099-01-01',days:[{id:'c'}]}).days[0].title,'Today','En inglés, el guardado con el día de hoy vale más que el que viaja');
    const parcial={date:hoy,days:[{id:'2026-01-01'}],unread:[hoy]},respuestas=[parcial,hoyEn];
    const reintento=abrir({almacén:{'faraday-idioma':'en'},responder:()=>({status:200,data:respuestas.shift()})}).página;
    const pendiente={id:'p',text:'¿Cuántos?'};
    reintento.DAILY_CALENDAR=reintento.FaradayCalendario({date:hoy,days:[{id:hoy,questions:[pendiente]}]});
    await reintento.fetch('/api/calendar');assert.equal(pendiente.text,'¿Cuántos?');
    await reintento.fetch('/api/calendar');assert.equal(pendiente.text,'How many?','Si el día faltaba en la primera lectura, se traduce al reintentar');
    const anterior={id:'p',revision:1,answer:10},corregida={...anterior,revision:2,answer:17};
    const cambio=abrir({almacén:{'faraday-idioma':'en'},responder:()=>({status:200,data:{date:hoy,days:[{id:hoy,questions:[corregida]}]}})}).página;
    cambio.DAILY_CALENDAR=cambio.FaradayCalendario({date:hoy,days:[{id:hoy,questions:[anterior]}]});
    await cambio.fetch('/api/calendar');assert.equal(anterior.answer,10,'Una revisión distinta no puede cambiar la respuesta de la pregunta abierta');
  }

  // Un día que el servidor no ha podido leer no borra del teléfono el que ya se tenía; los anteriores al primero que viene, sí.
  const sinLeer=abrir({almacén:{'faraday:app:calendario':JSON.stringify({date:'2027-01-04',days:[{id:'2027-01-02'},{id:'2027-01-03'},{id:'2027-01-04'}]})},responder:()=>({status:200,data:{date:'2027-01-04',days:[{id:'2027-01-03'}],unread:['2027-01-04']}})});
  await (await sinLeer.página.fetch('/api/calendar')).json();
  assert.deepEqual(JSON.parse(sinLeer.almacén['faraday:app:calendario']).days,[{id:'2027-01-03'},{id:'2027-01-04'}]);
  // Enlaces que abren la app: solo los de la portada de la web.
  const enlaces=abrir();for(const url of ['https://otra.example/?duelo=ABC','http://faraday-gg-two.vercel.app/?duelo=ABC',WEB+'/legal/privacidad.html?x=1','nada'])enlaces.emitir('App.appUrlOpen',{url});assert.deepEqual(enlaces.visitas,[]);
  enlaces.emitir('App.appUrlOpen',{url:WEB+'/?duelo=ABC123'});assert.deepEqual(enlaces.visitas,['/?duelo=ABC123']);enlaces.emitir('App.appUrlOpen',{url:WEB+'/#amigos'});assert.equal(enlaces.visitas.at(-1),'/#amigos');
  enlaces.emitir('App.appUrlOpen',{url:WEB+'/'});assert.equal(enlaces.visitas.length,2,'La portada a secas no quita lo que se esté viendo');
  // Con una partida en marcha el enlace espera a que se cierre su pantalla, y vale el último. Un aviso tampoco la quita.
  const hay={'#game-shell':{},'.round-timer':{}},partida=abrir({hay});partida.página.document.dispatchEvent({type:'DOMContentLoaded'});
  partida.emitir('App.appUrlOpen',{url:WEB+'/?duelo=ABC123'});partida.emitir('App.appUrlOpen',{url:WEB+'/?liga=XYZ789'});partida.emitir('LocalNotifications.localNotificationActionPerformed',{});partida.cambia();
  assert.deepEqual(partida.visitas,[]);assert.match(partida.dichos.at(-1),/se abrirá cuando termines/);
  delete hay['.round-timer'];partida.cambia();assert.deepEqual(partida.visitas,[],'Con el resultado a la vista, todavía no');
  delete hay['#game-shell'];partida.cambia();partida.cambia();assert.deepEqual(partida.visitas,['/?liga=XYZ789']);
  // El enlace del duelo que ya se ve no recarga nada; el de otro espera.
  const dentro=abrir({hay:{'#duel-shell':{dataset:{code:'ABC234'}}}});dentro.emitir('App.appUrlOpen',{url:WEB+'/?duelo=abc234'});assert.deepEqual([dentro.visitas,dentro.dichos],[[],[]]);
  dentro.emitir('App.appUrlOpen',{url:WEB+'/?duelo=ZZZ234'});assert.deepEqual([dentro.visitas.length,dentro.dichos.length],[0,1]);

  // Compartir, vibrar y recordatorio.
  assert.equal(await uno.app.compartir({texto:'cerrar'}),false);assert.equal(await uno.app.compartir({titulo:'Faraday',texto:'¿Me ganas?',url:'/?de=ABC'}),true);
  assert.deepEqual({...uno.llamadas.findLast(([qué])=>qué==='Share.share')[1]},{title:'Faraday',text:'¿Me ganas?',url:WEB+'/?de=ABC'});await assert.rejects(uno.página.navigator.share({text:'cerrar'}),{name:'AbortError'});
  for(const [tipo,qué] of [['suave',{style:'LIGHT'}],['fuerte',{style:'HEAVY'}],['bien',{type:'SUCCESS'}],['mal',{type:'ERROR'}]]){uno.app.vibrar(tipo);assert.deepEqual({...uno.llamadas.at(-1)[1]},qué)}
  // Los avisos son de avisos.js (tests/avisos.test.mjs): aquí, que borrar la cuenta los quite y qué pasa al tocar uno.
  let olvidado=0;uno.página.Avisos={olvidar(){olvidado++;return true}};assert.equal(await uno.app.recordatorio.quitar(),true);assert.equal(olvidado,1);assert.equal(await abrir().app.recordatorio.quitar(),undefined);
  const tocar=(uno,tipo)=>uno.emitir('LocalNotifications.localNotificationActionPerformed',{notification:{extra:{tipo}}}),idos=[],libre=abrir();libre.página.Avisos={ir:tipo=>idos.push(tipo)};
  tocar(libre,'liga');assert.deepEqual([idos,libre.visitas],[['liga'],[]],'En la portada se abre sin recargar');
  const otraPantalla=abrir({hay:{'body.modal-open':{}}});otraPantalla.página.Avisos={};tocar(otraPantalla,'premio');assert.deepEqual(otraPantalla.visitas,['/?aviso=premio']);
  const jugando={'#game-shell':{},'.round-timer':{},'body.modal-open':{}},ocupado=abrir({hay:jugando});ocupado.página.Avisos={};ocupado.página.document.dispatchEvent({type:'DOMContentLoaded'});
  tocar(ocupado,'reto');assert.deepEqual([ocupado.visitas,ocupado.dichos],[[],[]],'Ya está jugando');tocar(ocupado,'liga');assert.deepEqual(ocupado.visitas,[]);
  delete jugando['.round-timer'];delete jugando['#game-shell'];ocupado.cambia();assert.deepEqual(ocupado.visitas,['/?aviso=liga'],'Espera a que acabe la partida');
  const cerrada=abrir(),direcciones=[];cerrada.página.history={replaceState:(a,b,url)=>direcciones.push(url)};tocar(cerrada,'ascension');assert.deepEqual([direcciones,cerrada.visitas],[['/?aviso=ascension'],[]],'Si el aviso abre la app, no se carga dos veces');

  // ---------- El simulador (scripts/ios/simulador.mjs) ----------
  assert.equal(conZonas('a{top:env(safe-area-inset-top,0px);bottom:calc(8px + env( safe-area-inset-bottom ))}'),'a{top:var(--simulador-top,0px);bottom:calc(8px + var(--simulador-bottom,0px))}');
  assert.equal(conDedo('@media (hover: hover) and (min-width:700px){a:hover{color:red}}'),'@media (min-width:99999px) and (min-width:700px){a:hover{color:red}}');
  assert.deepEqual(leerCookie('faraday_sesion=a=b; Path=/; Max-Age=60; HttpOnly',1000),{nombre:'faraday_sesion',valor:'a=b',ruta:'/',caduca:61000});
  const martes=new Date(2026,11,29,21);assert.equal(próxima({on:{weekday:3,hour:20,minute:0}},martes).getDate(),5);assert.equal(próxima({on:{weekday:4,hour:8,minute:30}},martes).getDate(),30);
  assert.equal(próxima({on:{year:2027,month:1,day:12,hour:20,minute:15}},martes).getTime(),new Date(2027,0,12,20,15).getTime());assert.equal(próxima({on:{year:2026,month:12,day:29,hour:20,minute:0}},martes),null,'Con su fecha, suena una vez');
  const servidor=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'application/json','Set-Cookie':'sesion=1; Path=/; Max-Age=60; HttpOnly'});res.end(JSON.stringify({z:1,a:req.headers.cookie||'',origen:req.headers.origin||''}))});
  await new Promise(listo=>servidor.listen(0,'127.0.0.1',listo));
  try{
    const teléfono=crearTelefono({datos:path.join(carpeta,'teléfono'),web:WEB,destino:`http://127.0.0.1:${servidor.address().port}`}),pedir=opciones=>teléfono.llamar({complemento:'CapacitorHttp',metodo:'request',opciones});
    await pedir({url:WEB+'/api/x'});const {ok}=await pedir({url:WEB+'/api/x'});assert.deepEqual(ok.data,{a:'sesion=1',origen:'',z:1},'Guarda la cookie, no manda Origin y entrega el JSON ya leído');
    for(const url of ['https://otra.example/api/x','https://example.com/'])assert.match((await pedir({url,method:'POST'})).error.message,/solo contesta por/,'Nada sale a internet');
    teléfono.conectar(false);assert.equal((await pedir({url:WEB+'/api/x'})).error.code,'NSURLErrorDomain');
    assert.deepEqual(teléfono.llamadas.map(una=>una.complemento+(una.error?' mal':'')),['CapacitorHttp','CapacitorHttp','CapacitorHttp mal','CapacitorHttp mal','Sistema','CapacitorHttp mal']);
  }finally{servidor.closeAllConnections();servidor.close()}

  // El texto libre de un rival de la web no se lee en la app ni al denunciarlo; la denuncia sigue llevando el número del mensaje.
  const trozo=/function suspects\(\)\{[\s\S]*?\n  \}/.exec(fs.readFileSync(path.join(dist,'duel-chat.js'),'utf8'))[0];
  const denunciado=(soloFrases,size)=>new Function('last','soloFrases','duelId','free','t',trozo+';return suspects()')({you:0,size,players:[{name:'Ana'},{name:'Beto'}],chat:[{n:7,from:'rival',seat:1,kind:'text',value:'texto del rival'}]},soloFrases,'d1',()=>true,s=>s)[0];
  for(const size of [undefined,3]){
    const enApp=denunciado(true,size),enWeb=denunciado(false,size);
    assert.equal(enApp.n,7);assert.ok(enApp.text&&!enApp.text.includes('texto del rival'));assert.equal(enWeb.n,7);assert.equal(enWeb.text,'texto del rival');
  }
  // «Iniciar sesión con Apple» de punta a punta: el adaptador, el teléfono de mentira y la API de verdad con Apple y Supabase falsos (--apple).
  const registro=console.error,dichos=[];console.error=(...todo)=>dichos.push(todo.join(' ')); // Antes de crear la API, que se lo queda.
  const apple=appleFalso(),api=await servirCuentas({raiz,datos:path.join(carpeta,'cuentas'),puerto:0,acceso:apple.acceso});
  try{
    const teléfono=crearTelefono({datos:path.join(carpeta,'con-apple'),web:WEB,destino:`http://127.0.0.1:${api.address().port}`,apple}),nativo=(complemento,metodo)=>async opciones=>{const {ok,error}=await teléfono.llamar({complemento,metodo,opciones:{...opciones,headers:{...opciones.headers}}});if(error)throw Object.assign(Error(error.message),{code:error.code});return ok};
    const {página,app}=abrir({responder:nativo('CapacitorHttp','request'),entrar:nativo('AccesoApple','entrar')});
    const pide=async(ruta,cuerpo={})=>{const dicho=await página.fetch('/api/auth/'+ruta,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cuerpo)});return {status:dicho.status,...await dicho.json()}};
    const valor=async()=>(await pide('apple-inicio')).nonce,entra=({token,codigo})=>pide('apple-app',{token,code:codigo,player:'11111111-1111-4111-8111-111111111111'});
    assert.deepEqual((await pide('estado')).providers,{email:true,apple:true});
    const hoja=await app.apple(await valor());assert.equal(hoja.estado,'dentro');assert.equal((await entra(hoja)).account.email,CORREO);assert.ok(teléfono.cookies.some(({nombre})=>nombre==='faraday_sesion'));
    assert.equal((await entra(hoja)).status,400,'El valor sirve una vez');
    // Compartiendo el correo se llega a la cuenta que ya había con él; ocultándolo, a otra.
    teléfono.ajustes.apple='oculto';assert.equal((await entra(await app.apple(await valor()))).account.email,OCULTO);
    teléfono.ajustes.apple='no';assert.deepEqual({...await app.apple(await valor())},{estado:'cancelada'});
    teléfono.ajustes.apple='error';await assert.rejects(app.apple(await valor()),{code:'APPLE_1000'});await assert.rejects(app.apple(''),{code:'DATOS'});
    // Al borrar la cuenta se retira el permiso; si Apple no contesta, se borra igual y se avisa.
    teléfono.ajustes.apple='si';for(const vale of [true,false]){
      apple.revoca=vale;apple.revocadas.length=0;await entra(await app.apple(await valor()));const borrada=await pide('borrar',{confirm:'BORRAR'});
      assert.equal(borrada.erased,true);assert.equal(borrada.apple,vale?undefined:true);assert.equal(apple.revocadas.length,vale?1:0);
    }
  }finally{console.error=registro;api.closeAllConnections();api.close()}
  assert.ok(dichos.length&&dichos.every(uno=>!/codigo-|ficha-/.test(uno)),'En el registro no sale ningún código ni ninguna ficha');
  const sinHoja=crearTelefono({datos:path.join(carpeta,'sin-apple'),web:WEB,destino:'http://127.0.0.1:1'});assert.equal((await sinHoja.llamar({complemento:'AccesoApple',metodo:'entrar',opciones:{nonce:'x'}})).error.code,'APPLE_1000','Sin --apple, el teléfono no tiene hoja');
}finally{fs.rmSync(carpeta,{recursive:true,force:true})}
console.log('app-ios: lo que viaja en la app, FARADAY_API, los textos, el adaptador y el simulador correctos');
