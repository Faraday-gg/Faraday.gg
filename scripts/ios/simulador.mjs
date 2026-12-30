// La app de iOS en el navegador del ordenador, sin Mac ni iPhone: sirve ios-app/www como lo hace Capacitor, con su puente de
// verdad y un teléfono de mentira detrás (peticiones, cookies, avisos, compartir, conexión…). Sin dependencias.
//
//   node scripts/ios/simulador.mjs --marco --cuentas --abrir      la app dentro de un iPhone dibujado, y se abre sola
//
//   --puerto <n>       dónde se abre (4420). En el siguiente (4421) quedan la API local y la web normal: sirve de segundo jugador.
//   --iphone 15|se     tamaño y zonas seguras (15). En el marco también se cambia con un botón.
//   --letra 1.2        el tamaño de letra del iPhone (1 es el normal; de 0.8 a 3). La app lo sigue hasta ×1,2: «Tamaño del texto» de Ajustes.
//   --marco            al abrir la dirección sale el iPhone dibujado. Sin esto sale la app sola, como la quieren las pruebas.
//   --cuentas          inicio de sesión de mentira: cualquier correo y el código 000000. Sin esto no se puede entrar.
//   --dias-reales      con --cuentas: cuentan los días jugados de verdad (sin esto, 200). Para probar lo que guarda una cuenta nueva.
//   --plus             con --cuentas: enciende Plus con la compra de Apple, con una tienda de mentira. Sin esto, la app va como hoy.
//                      La copia tiene que llevar Plus: si no lo lleva, se rehace.
//   --apple            con --cuentas: enciende «Continuar con Apple», con la hoja y el servidor de Apple de mentira. Sin esto, solo el correo.
//   --sin-red          empieza sin conexión. Con Alt+Mayús+S se corta y se devuelve.
//   --datos <carpeta>  respuestas, cuentas y memoria del teléfono (runtime/ios-simulador, que Git ignora). --limpio la vacía antes.
//   --preparar         rehace antes la copia de la web (ios-app/www), aunque ya esté. --www <carpeta> usa otra copia.
//   --api <dirección>  usa la API local de otro simulador, para jugar un duelo entre dos teléfonos.
//   --abrir            abre el navegador al terminar de arrancar. --ayuda enseña esto y no arranca nada.
//
// Nada de lo que se juega aquí sale del ordenador: lo que la app pide a la web publicada lo contesta la API local.
//
// Para las pruebas, en /__simulador/ (y en la página, window.__simulador):
//   GET  llamadas                    todo lo que la app ha pedido al teléfono: [{complemento, metodo, opciones, resultado|error}]
//   POST llamadas?borrar=1           vacía esa lista
//   POST red?estado=si|no|cambiar    corta o devuelve la conexión
//   POST evento?tipo=enlace&url=…    llega un enlace · tipo=fondo y tipo=vuelta: segundo plano · tipo=aviso[&id=]: se toca un aviso
//        evento?tipo=entregar[&id=]  salta ya un aviso programado · tipo=teclado[&alto=] y tipo=teclado-fuera
//   POST ajustes?compartir=si|no&permiso=si|no&iphone=15|se    qué contesta la persona a la hoja de compartir y al permiso
//        ajustes?comprar=si|no       qué contesta la persona a la hoja de compra de Apple (con --plus) · evento?tipo=devolucion: Apple devuelve la compra
//        ajustes?apple=si|oculto|no|error&revocar=si|no    con --apple: comparte su correo, lo oculta, cierra la hoja o falla · si Apple deja revocar
//        ajustes?letra=1.2           solo si se arrancó con --letra: cambia el tamaño de letra (se nota al volver a la app o al recargar)
//   POST cerrar                      la app se cierra del todo (se van las cookies sin fecha) · borrar: como recién instalada
//        El teléfono es uno solo aunque se abra desde varios navegadores: una prueba que empieza de cero pide antes «borrar».
//   GET  estado                      con «plan»: los avisos programados, qué dicen y cuándo tocan (el marco los enseña en una lista)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {opciones,PLUS,preparar,WEB} from './preparar-web.mjs';
import {IPHONES,crearTelefono,leerComplementos,leerTienda} from './simulador/telefono.mjs';
import {BASE,conLetra} from './simulador/letra.mjs';

const aquí=path.dirname(fileURLToPath(import.meta.url)),raiz=path.resolve(aquí,'../..'),PIEZAS=path.join(aquí,'simulador'),IOS=path.join(raiz,'ios-app');
const TIPOS={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.mp3':'audio/mpeg'};
// Lo que distingue una carpeta del simulador: --limpio no borra ninguna otra.
const MARCA='SIMULADOR.txt';
// Se toca con el dedo: las consultas de estilo del ratón no se cumplen nunca y las del dedo, siempre.
const DEDO=['hover:hover','any-hover:hover','pointer:fine','any-pointer:fine'].map(uno=>[`(${uno})`,'(min-width:99999px)']).concat(['hover:none','any-hover:none','pointer:coarse','any-pointer:coarse'].map(uno=>[`(${uno})`,'(min-width:0px)']));
// Las zonas seguras (la isla y la barra de abajo) solo existen en el teléfono: aquí son píxeles, que pone el puente.
export const conZonas=texto=>texto.replace(/env\(\s*safe-area-inset-(top|right|bottom|left)\s*(?:,[^()]*)?\)/g,'var(--simulador-$1,0px)');
export const conDedo=texto=>texto.replace(/@media[^{]+/g,consulta=>DEDO.reduce((una,[busca,pone])=>una.replaceAll(busca,pone),consulta.replace(/\(\s*([\w-]+)\s*:\s*/g,'($1:')));

export async function arrancar({puerto=4420,iphone='15',letra=0,marco=false,cuentas=false,díasReales=false,plus=false,apple:conApple=false,red=true,datos=path.join(raiz,'runtime/ios-simulador'),www=path.join(IOS,'www'),api:otra=null,decir=console.log}={}){
  if(!IPHONES[iphone])throw Error(`--iphone solo puede ser ${Object.keys(IPHONES).join(' o ')}`);
  if(letra&&!(letra>=.8&&letra<=3))throw Error('--letra tiene que ser un número entre 0.8 y 3, como 1.2');
  const hoja=letra?texto=>conLetra(conDedo(conZonas(texto))):texto=>conDedo(conZonas(texto));
  const {complementos,config}=leerComplementos(IOS),guion=fs.readFileSync(path.join(www,'app-ios.js'),'utf8'),web=/const API='([^']+)'/.exec(guion)?.[1];
  if(!web)throw Error(`no encuentro a qué API llama ${path.join(www,'app-ios.js')}. Rehaz la copia con --preparar`);
  const local=otra||`http://127.0.0.1:${puerto+1}`,apagar=[];
  if(plus&&(!cuentas||otra))throw Error('--plus necesita --cuentas (para comprar hay que entrar) y no vale con --api');
  if(plus&&!fs.existsSync(path.join(www,PLUS)))throw Error(`la copia de ${www} va sin Plus. Rehazla con --preparar --plus`);
  // La tienda de mentira firma las compras y la API local se fía de su raíz. Fuera de aquí no vale nada.
  let tienda=null,apple=null;
  if(plus){
    const [{tiendaFalsa},{createApple}]=await Promise.all([import('./simulador/tienda.mjs'),import('../../lib/apple-compras.mjs')]);
    tienda=tiendaFalsa({entorno:'Sandbox'});apple=createApple({enabled:true,roots:[tienda.raíz],environments:['Sandbox']});
  }
  if(conApple&&(!cuentas||otra))throw Error('--apple necesita --cuentas y no vale con --api');
  const hojaApple=conApple?(await import('./simulador/apple.mjs')).appleFalso():null;
  if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(local))throw Error('--api solo puede ser un servidor de este ordenador, como http://localhost:4421');
  for(const uno of otra?[puerto]:[puerto,puerto+1])if(!await libre(uno))throw Error(`el puerto ${uno} está ocupado: cierra lo que haya abierto en él o elige otro con --puerto`);
  fs.mkdirSync(datos,{recursive:true});fs.writeFileSync(path.join(datos,MARCA),'Datos de scripts/ios/simulador.mjs. Se pueden borrar: --limpio lo hace.\n');
  if(!otra)apagar.push(await arrancarApi({puerto:puerto+1,datos,cuentas,díasReales,apple,acceso:hojaApple?.acceso}));
  // Con --api, si se puede entrar o no lo decide el otro servidor: /prueba/rico solo existe con --cuentas.
  else cuentas=await fetch(local+'/prueba/rico').then(dicho=>dicho.status!==404,()=>{throw Error(`en ${local} no responde nadie: arranca antes el otro simulador`)});

  const canales=new Set(),mandar=(canal,mensaje)=>canal.socket.write(trama(JSON.stringify(mensaje))),hay=quien=>[...canales].some(uno=>uno.quien===quien);
  const teléfono=crearTelefono({datos,web,destino:local,config,iphone,red,tienda,productos:plus?leerTienda(IOS):[],apple:hojaApple,hayMarco:()=>hay('marco'),hayApp:()=>hay('app'),avisar:mensaje=>{for(const uno of canales)mandar(uno,mensaje)}});
  // El puente: lo que mete Capacitor al principio de cada página, en el mismo orden (JSExport.swift).
  const PUENTE=fs.readFileSync(path.join(IOS,'node_modules/@capacitor/ios/Sources/Capacitor/assets/native-bridge.js'),'utf8'),EXPORTA=Object.entries(complementos).map(([nombre,métodos])=>
    `(w=>{const t=w.Capacitor.Plugins.${nombre}={};t.addListener=(e,c)=>w.Capacitor.addListener('${nombre}',e,c);t.removeAllListeners=()=>w.Capacitor.nativePromise('${nombre}','removeAllListeners');`
    +Object.entries(métodos).map(([uno,cómo])=>cómo==='callback'?`t.${uno}=(o,c)=>w.Capacitor.nativeCallback('${nombre}','${uno}',o,c);`:`t.${uno}=o=>w.Capacitor.${cómo==='none'?'nativeCallback':'nativePromise'}('${nombre}','${uno}',o);`).join('')
    +`(w.Capacitor.PluginHeaders??=[]).push(${JSON.stringify({name:nombre,methods:Object.entries(métodos).map(([name,rtype])=>({name,rtype}))})})})(window);`).join('\n');
  const puente=()=>fs.readFileSync(path.join(PIEZAS,'puente.js'),'utf8').replace('__AJUSTES__',()=>JSON.stringify({estado:teléfono.estado(),letra,complementos,dedo:DEDO}))+'\n'+PUENTE+'\n'+EXPORTA;

  const servidor=http.createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),ruta=decodeURIComponent(url.pathname);
    const mandarTexto=(cuerpo,tipo,más={})=>{res.writeHead(200,{'Content-Type':tipo+'; charset=utf-8','Cache-Control':'no-store',...más});res.end(cuerpo)};
    const json=(dato,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(dato))};
    const archivo=nombre=>{res.writeHead(200,{'Content-Type':TIPOS[path.extname(nombre).toLowerCase()]||'application/octet-stream','Cache-Control':'no-cache'});fs.createReadStream(nombre).pipe(res)};
    try{
      if(!deCasa(req)){json({error:'solo desde este ordenador'},403);return}
      if(ruta.startsWith('/__simulador/')){await mando(ruta.slice(13),url.searchParams,{req,res,json,archivo,mandarTexto});return}
      if(marco&&ruta==='/'&&req.headers['sec-fetch-dest']==='document'){res.writeHead(302,{Location:'/__simulador/marco'+url.search,'Cache-Control':'no-store'});res.end();return}
      // Como WebViewAssetHandler.swift: una ruta sin extensión es la portada, y un archivo que falta no es un 404, es un fallo.
      const nombre=path.join(www,path.extname(ruta)?ruta:'index.html');
      if(!nombre.startsWith(www+path.sep)||!fs.existsSync(nombre)||!fs.statSync(nombre).isFile()){req.socket.destroy();return}
      const tipo=path.extname(nombre);
      if(tipo==='.html')mandarTexto(conDedo(conZonas(fs.readFileSync(nombre,'utf8'))).replace(/<head[^>]*>/,todo=>todo+(letra?BASE:'')+'<script src="/__simulador/puente.js"></script>'),'text/html');
      else if(tipo==='.css')mandarTexto(hoja(fs.readFileSync(nombre,'utf8')),'text/css');
      else archivo(nombre);
    }catch(error){console.error(error);if(!res.headersSent)json({error:error.message},500)}
  });
  async function mando(cuál,datosUrl,{req,res,json,archivo,mandarTexto}){
    const valor=nombre=>datosUrl.get(nombre)??undefined,leer=async()=>{const trozos=[];for await(const uno of req)trozos.push(uno);return JSON.parse(Buffer.concat(trozos).toString('utf8'))};
    if(req.method==='POST'){
      if(cuál==='nativo'){const mensaje=await leer();json(await teléfono.llamar({...mensaje,opciones:desembalar(mensaje.opciones)}));return}
      if(cuál==='apuntar'){const {metodo,opciones}=await leer();teléfono.apuntar(metodo,opciones);json({ok:true});return}
      if(cuál==='llamadas'){teléfono.llamadas.length=0;json({ok:true});return}
      if(cuál==='red'){teléfono.conectar(valor('estado')==='cambiar'?!teléfono.red:valor('estado')!=='no');json(teléfono.estado());return}
      if(cuál==='respuesta'){json({ok:teléfono.responder(valor('id'),valor('vale')==='oculto'?'oculto':valor('vale')==='si')});return}
      if(cuál==='ajustes'){
        for(const uno of ['compartir','permiso','comprar'])if(/^(si|no|preguntar)$/.test(valor(uno)||''))teléfono.ajustes[uno]=valor(uno);
        if(/^(si|oculto|no|error|preguntar)$/.test(valor('apple')||''))teléfono.ajustes.apple=valor('apple');
        if(hojaApple&&valor('revocar'))hojaApple.revoca=valor('revocar')!=='no';
        if(letra&&valor('letra')>=.8&&valor('letra')<=3){letra=Number(valor('letra'));for(const uno of canales)mandar(uno,{tipo:'letra',letra})}
        if(IPHONES[valor('iphone')])teléfono.iphone=valor('iphone');teléfono.contar();json(teléfono.estado());return;
      }
      if(cuál==='cerrar'){teléfono.cerrarApp();json({ok:true});return}
      if(cuál==='borrar'){teléfono.borrarApp();json({ok:true});return}
      if(cuál==='rico'){const dicho=await fetch(local+'/prueba/rico',{headers:{cookie:teléfono.cookie()}});json(dicho.ok?await dicho.json():{error:dicho.status===401?'Entra antes con una cuenta en la app':'Solo con --cuentas'},dicho.ok?200:409);return}
      if(cuál==='evento'){
        const teclado=puesto=>{for(const uno of canales)mandar(uno,{tipo:'teclado',puesto,alto:Number(valor('alto'))||undefined})};
        if(valor('tipo')==='devolucion'){const hecha=await teléfono.devolver();json(hecha?{ok:true,resultado:hecha}:{error:'no hay ninguna compra en marcha'},hecha?200:409);return}
        const hacer={enlace:()=>teléfono.enlace(valor('url')||'/',local),fondo:()=>teléfono.activar(false),vuelta:()=>teléfono.activar(true),aviso:()=>teléfono.tocarAviso(valor('id')),entregar:()=>teléfono.entregarYa(valor('id')),
          teclado:()=>teclado(true),'teclado-fuera':()=>teclado(false)}[valor('tipo')];
        if(!hacer){json({error:'tipo tiene que ser enlace, fondo, vuelta, aviso, entregar, teclado o teclado-fuera'},400);return}
        const dicho=hacer();json(dicho===null?{error:'no hay ningún aviso programado'}:{ok:true,resultado:dicho},dicho===null?409:200);return;
      }
    }else{
      if(cuál==='puente.js'){mandarTexto(puente(),'text/javascript');return}
      if(cuál==='fuera.js'){mandarTexto(fs.readFileSync(path.join(PIEZAS,'fuera.js'),'utf8'),'text/javascript',{'Service-Worker-Allowed':'/'});return}
      if(cuál==='marco'){mandarTexto(fs.readFileSync(path.join(PIEZAS,'marco.html'),'utf8').replace('__AJUSTES__',()=>JSON.stringify({iphones:IPHONES,cuentas,web:WEB,local:local.replace('127.0.0.1','localhost'),espera:config.plugins?.SplashScreen?.launchShowDuration??500})),'text/html');return}
      if(cuál==='estado'){json(teléfono.estado());return}
      if(cuál==='llamadas'){json(teléfono.llamadas);return}
      if(cuál==='arranque.svg'||cuál==='icono.svg'){const suyo=path.join(IOS,'arte',cuál);archivo(fs.existsSync(suyo)?suyo:path.join(raiz,'dist/favicon.svg'));return}
      if(cuál.startsWith('cache/')){const uno=path.resolve(teléfono.caché,cuál.slice(6));if(uno.startsWith(teléfono.caché+path.sep)&&fs.existsSync(uno)){archivo(uno);return}}
      if(cuál==='fuera'){ // Lo pide fuera.js: 421, no es de la web; 503, sin conexión.
        const url=new URL(valor('url'));if(!teléfono.red){res.writeHead(503);res.end();return}if(url.origin!==WEB){res.writeHead(421);res.end();return}
        const uno=path.join(raiz,'dist',decodeURIComponent(url.pathname));if(uno.startsWith(path.join(raiz,'dist')+path.sep)&&fs.existsSync(uno)&&fs.statSync(uno).isFile()){archivo(uno);return}
      }
    }
    json({error:'no existe'},404);
  }
  // WebSocket de una sola dirección: del simulador a las páginas. Lo que llega solo interesa para saber que se han ido.
  servidor.on('upgrade',(req,socket)=>{
    const url=new URL(req.url,'http://localhost');if(url.pathname!=='/__simulador/eventos'||!deCasa(req)){socket.destroy();return}
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');
    const canal={socket,quien:url.searchParams.get('quien')},irse=()=>{canales.delete(canal);socket.destroy()};canales.add(canal);
    socket.on('error',irse);socket.on('close',irse);socket.on('data',trozo=>{if((trozo[0]&15)===8)irse()});
    if(canal.quien==='app')for(const uno of teléfono.sacarRetenidos())mandar(canal,{tipo:'evento',...uno});else mandar(canal,{tipo:'estado',estado:teléfono.estado()});
  });
  await new Promise((sí,no)=>{servidor.once('error',no);servidor.listen(puerto,'127.0.0.1',sí)});
  apagar.push(()=>{for(const uno of canales)uno.socket.destroy();servidor.closeAllConnections();return new Promise(listo=>servidor.close(listo))});
  return {teléfono,cuentas,url:`http://localhost:${puerto}/`,marco:`http://localhost:${puerto}/__simulador/marco`,local,cerrar:async()=>{for(const uno of apagar.reverse())await uno()}};
}

// Un mensaje de texto de WebSocket, sin partir.
function trama(texto){
  const cuerpo=Buffer.from(texto),n=cuerpo.length,cabeza=n<126?Buffer.from([129,n]):n<65536?Buffer.from([129,126,n>>8,n&255]):Buffer.concat([Buffer.from([129,127]),(b=>(b.writeBigUInt64BE(BigInt(n)),b))(Buffer.alloc(8))]);
  return Buffer.concat([cabeza,cuerpo]);
}
const desembalar=dato=>Array.isArray(dato)?dato.map(desembalar):dato&&typeof dato==='object'?'$fecha' in dato?new Date(dato.$fecha):Object.fromEntries(Object.entries(dato).map(([clave,valor])=>[clave,desembalar(valor)])):dato;
// Solo este ordenador y solo estas páginas: que otra web abierta en el navegador no pueda manejar el simulador.
const deCasa=req=>/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host||'')&&(!req.headers.origin||req.headers.origin==='http://'+req.headers.host);
const libre=puerto=>new Promise(resolver=>{const uno=http.createServer();uno.once('error',()=>resolver(false));uno.listen(puerto,'127.0.0.1',()=>uno.close(()=>resolver(true)))});

// La API local. Sin cuentas es preview-server.mjs tal cual; con ellas, el mismo código con un Supabase de mentira.
async function arrancarApi({puerto,datos,cuentas,díasReales,apple=null,acceso=null}){
  // Aunque el .env de quien lo arranca tenga claves de verdad, aquí no se usan: ni base de datos, ni pagos, ni avisos.
  for(const uno of Object.keys(process.env))if(/^(SUPABASE|STRIPE|APPLE|OPENAI|ADSENSE|ADS|REVIEW|CRON|MODERATION|VERCEL)(_|$)/.test(uno))delete process.env[uno];
  Object.assign(process.env,{DAYS_DIRECTORY:path.join(datos,'days'),ANSWERS_FILE:path.join(datos,'respuestas.json'),PORT:String(puerto),HOST:'127.0.0.1'});
  if(cuentas){const {servirCuentas}=await import('./simulador/cuentas.mjs'),uno=await servirCuentas({raiz,datos,puerto,díasReales,apple,acceso});return ()=>{uno.closeAllConnections();return new Promise(listo=>uno.close(listo))}}
  // preview-server.mjs busca dist/ desde la carpeta en la que se está, y se apaga con el proceso.
  process.chdir(raiz);await import('../../preview-server.mjs');
  for(let i=0;i<100;i++){try{await fetch(`http://127.0.0.1:${puerto}/api/calendar`);return ()=>{}}catch{await new Promise(listo=>setTimeout(listo,100))}}
  throw Error('la API local no arranca');
}

// La fecha del archivo más nuevo de dist/ (sin las fotos): si es posterior a la copia, la copia está vieja.
const reciente=carpeta=>Math.max(...fs.readdirSync(carpeta,{withFileTypes:true}).filter(uno=>uno.isFile()).map(uno=>fs.statSync(path.join(carpeta,uno.name)).mtimeMs));

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const dichas=opciones(fileURLToPath(import.meta.url),['puerto','iphone','letra','datos','www','api'],['marco','cuentas','dias-reales','plus','apple','sin-red','limpio','preparar','abrir']),tiene=nombre=>!!dichas[nombre],opción=(nombre,otra)=>dichas[nombre]??otra;
    const puerto=Number(opción('puerto',4420)),datos=path.resolve(opción('datos',path.join(raiz,'runtime/ios-simulador'))),www=path.resolve(opción('www',path.join(IOS,'www')));
    if(!Number.isInteger(puerto)||puerto<1024||puerto>65534)throw Error('--puerto tiene que ser un número entre 1024 y 65534');
    if(tiene('limpio')){
      if(fs.existsSync(datos)&&fs.readdirSync(datos).length&&!fs.existsSync(path.join(datos,MARCA)))throw Error(`--limpio no borra ${datos}: no parece una carpeta del simulador`);
      fs.rmSync(datos,{recursive:true,force:true});
    }
    if(tiene('preparar')||!fs.existsSync(path.join(www,'index.html'))||tiene('plus')&&!fs.existsSync(path.join(www,PLUS))){
      const cosas={raiz,destino:www,three:path.join(IOS,'node_modules/three/build/three.module.min.js'),...(tiene('plus')&&{plus:true,probar:true})};
      const hecho=await preparar(cosas).catch(error=>{if(/^preparar-web/.test(error.message))throw error;console.log('Sin internet: la copia va sin el calendario del día.');return preparar({...cosas,sinRed:true})});
      if(hecho.textos.length)console.log(`Aviso: ${hecho.textos.length} textos no podrían salir en la app. Míralos con «node scripts/ios/preparar-web.mjs».`);
      console.log(`Copia de la web preparada en ${www}`);
    }else if(reciente(path.join(raiz,'dist'))>fs.statSync(path.join(www,'index.html')).mtimeMs)console.log('Aviso: dist/ ha cambiado después de preparar la copia. Con --preparar se rehace.');
    const uno=await arrancar({puerto,iphone:opción('iphone','15'),letra:Number(opción('letra',0)),marco:tiene('marco'),cuentas:tiene('cuentas'),díasReales:tiene('dias-reales'),plus:tiene('plus'),apple:tiene('apple'),red:!tiene('sin-red'),datos,www,api:opción('api')?.replace(/\/$/,'')});
    console.log(`\nLa app de iOS: ${tiene('marco')?uno.marco:uno.url}${tiene('marco')?'':`\n  dentro de un iPhone dibujado: ${uno.marco}`}\n  segundo jugador, con la web normal: ${uno.local.replace('127.0.0.1','localhost')}/${uno.cuentas?'\n  para entrar vale cualquier correo, con el código 000000':'\n  sin inicio de sesión (con --cuentas se puede entrar)'}\n  datos en ${datos}\nCtrl+C para cerrar.`);
    if(tiene('abrir')){const [orden,...resto]=process.platform==='win32'?['cmd','/c','start','""']:[process.platform==='darwin'?'open':'xdg-open'];spawn(orden,[...resto,uno.marco],{detached:true,stdio:'ignore',windowsVerbatimArguments:true}).on('error',()=>{}).unref()}
  }catch(error){console.error('simulador: '+error.message);process.exit(1)}
}
