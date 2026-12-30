// El iPhone de mentira del simulador: lo que en la app hace la parte nativa de Capacitor 9.2.1 (peticiones, cookies, avisos,
// hoja de compartir…), con sus mismas reglas y sus mismos mensajes de error. Dura más que la página: las cookies, el permiso y
// los avisos programados siguen ahí al cerrar y volver a abrir la app, y se guardan en <datos>/nativo.json.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

export const IPHONES={
  15:{nombre:'iPhone 15',ancho:393,alto:852,arriba:59,abajo:34,teclado:336},
  se:{nombre:'iPhone SE',ancho:375,alto:667,arriba:20,abajo:0,teclado:260},
};
// ---------- Qué complementos hay ----------
// Se leen del Swift que se instala en ios-app/node_modules y del propio de la app: así el simulador nunca ofrece un método que la app no tiene.
export function leerComplementos(ios){
  const {dependencies}=JSON.parse(fs.readFileSync(path.join(ios,'package.json'),'utf8')),config=JSON.parse(fs.readFileSync(path.join(ios,'capacitor.config.json'),'utf8')),salida={};
  const paquetes=Object.keys(dependencies).filter(uno=>uno.startsWith('@capacitor/')).map(uno=>['ios/Sources','Sources'].map(otra=>path.join(ios,'node_modules',uno,otra)));
  for(const carpetas of [...paquetes,[path.join(ios,'ios/App/App')]]){
    const fuente=carpetas.find(uno=>fs.existsSync(uno));if(!fuente)continue; // @capacitor/core no tiene parte nativa.
    for(const archivo of fs.readdirSync(fuente,{recursive:true,withFileTypes:true}).filter(uno=>uno.isFile()&&/\.(swift|m)$/.test(uno.name))){
      const texto=fs.readFileSync(path.join(archivo.parentPath,archivo.name),'utf8'),nombre=(/let jsName = "(\w+)"/.exec(texto)||/^CAP_PLUGIN\(\w+, "(\w+)"/m.exec(texto))?.[1];
      if(!nombre||nombre.startsWith('__')||config.plugins?.[nombre]?.disabled)continue;
      const métodos=[...texto.matchAll(/CAPPluginMethod\((?:name: "|#selector\()?(\w+)"?\)?,.*?returnType: (\w+)\)|CAP_PLUGIN_METHOD\((\w+), (\w+)\)/g)].map(uno=>[uno[1]||uno[3],(uno[2]||uno[4]).replace('CAPPluginReturn','').toLowerCase()]);
      if(métodos.length)salida[nombre]=Object.fromEntries(métodos);
    }
  }
  for(const nombre of ['CapacitorHttp','App','Share'])if(!salida[nombre])throw Error(`no encuentro el complemento ${nombre} en ios-app/node_modules (npm ci en ios-app/)`);
  return {complementos:salida,config};
}

// Los productos de la tienda, del archivo de StoreKit con el que se prueba en Xcode: los mismos nombres y precios.
export function leerTienda(ios){
  const dato=JSON.parse(fs.readFileSync(path.join(ios,'ios/App/Faraday.storekit'),'utf8')),euros=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
  return dato.subscriptionGroups.flatMap(grupo=>grupo.subscriptions).map(uno=>({id:uno.productID,nombre:uno.localizations[0]?.displayName||uno.referenceName,precio:euros.format(Number(uno.displayPrice)),
    importe:Number(uno.displayPrice),moneda:'EUR',cada:1,unidad:uno.recurringSubscriptionPeriod==='P1Y'?'anio':'mes'}));
}

// ---------- Cookies ----------
// Como HTTPCookieStorage: las guarda el teléfono, la página no las ve, y las que no tienen fecha se pierden al cerrar la app.
export function leerCookie(texto,ahora=Date.now()){
  const [par,...resto]=texto.split(';'),i=par.indexOf('='),atributos=Object.fromEntries(resto.map(uno=>{const [clave,...valor]=uno.trim().split('=');return [clave.toLowerCase(),valor.join('=')]}));
  const dura=atributos['max-age']!==undefined?ahora+Number(atributos['max-age'])*1000:atributos.expires?Date.parse(atributos.expires):null;
  return {nombre:par.slice(0,i).trim(),valor:par.slice(i+1).trim(),ruta:atributos.path||'/',caduca:dura};
}
// Un diccionario de Swift no conserva el orden de las claves: aquí llegan siempre en orden alfabético, para que se note.
const sinOrden=dato=>Array.isArray(dato)?dato.map(sinOrden):dato&&typeof dato==='object'?Object.fromEntries(Object.keys(dato).sort().map(clave=>[clave,sinOrden(dato[clave])])):dato;
const fallo=(message,code)=>({error:{message,...(code&&{code})}}),SIN_RED='The Internet connection appears to be offline.',NS='NSURLErrorDomain';

// ---------- Avisos ----------
// Cuándo toca un aviso: {at} una vez, {on:{year,month,day,hour,minute}} ese día por el reloj del teléfono, {on:{weekday,hour,minute}}
// cada vez que coincide (1 = domingo), sin nada, ya.
export function próxima(horario,desde=new Date()){
  if(horario?.at instanceof Date)return horario.at<desde?desde:horario.at;
  const on=horario?.on;if(!on)return horario?.every?null:desde; // «every» no lo usa el juego y no se imita.
  if(on.year!==undefined){const uno=new Date(on.year,on.month-1,on.day,on.hour??0,on.minute??0);return uno>desde?uno:null}
  for(let día=0;día<=8;día++){
    const uno=new Date(desde);uno.setDate(uno.getDate()+día);uno.setHours(on.hour??0,on.minute??0,on.second??0,0);
    if(uno>desde&&(on.weekday===undefined||uno.getDay()+1===on.weekday))return uno;
  }
  return null; // Un mes o un día del mes sin año: el juego no los usa.
}

// web y api: la dirección a la que llama la app y el servidor local que contesta por ella. avisar(mensaje): a las páginas abiertas.
// tienda y productos: la tienda de mentira (tienda.mjs) y lo que vende. Sin ella, el teléfono no tiene nada que comprar.
// apple: la hoja de «Iniciar sesión con Apple» de mentira (apple.mjs). Sin ella, el teléfono no tiene cuenta de Apple.
export function crearTelefono({datos,web,destino,config={},iphone='15',red=true,avisar=()=>{},hayMarco=()=>false,hayApp=()=>false,tienda=null,productos=[],apple=null}){
  const archivo=path.join(datos,'nativo.json'),caché=path.join(datos,'cache');
  let guardado={};try{guardado=JSON.parse(fs.readFileSync(archivo,'utf8'))}catch{}
  const t={iphone,red,activa:true,barra:config.plugins?.SystemBars?.style||'DEFAULT',ajustes:{compartir:'preguntar',permiso:'preguntar',comprar:'preguntar',apple:'preguntar'},
    permiso:guardado.permiso||'prompt',cookies:guardado.cookies||[],compras:guardado.compras||[],entregados:[],llamadas:[],
    pendientes:(guardado.pendientes||[]).map(uno=>({...uno,...(uno.schedule?.at&&{schedule:{...uno.schedule,at:new Date(uno.schedule.at)}}),toca:uno.toca&&new Date(uno.toca)}))};
  const retenidos=[],enCurso=new Set(),preguntas=new Map();let número=0,compartiendo=false,entrando=false;
  const guardar=()=>{fs.mkdirSync(datos,{recursive:true});fs.writeFileSync(archivo,JSON.stringify({permiso:t.permiso,cookies:t.cookies.filter(uno=>uno.caduca),pendientes:t.pendientes,compras:t.compras},null,1))};
  const estado=()=>({iphone:t.iphone,...IPHONES[t.iphone],red:t.red,activa:t.activa,barra:t.barra,permiso:t.permiso,ajustes:t.ajustes,pendientes:t.pendientes.length,tienda:!!tienda,comprado:!!comprada(),
    plan:t.pendientes.filter(uno=>uno.toca).sort((a,b)=>a.toca-b.toca).map(({id,title,body,extra,toca})=>({id,tipo:extra?.tipo,title,body,toca}))});
  const contar=()=>avisar({tipo:'estado',estado:estado()});

  // Un evento nativo. Los que Capacitor guarda (retainUntilConsumed) esperan a que haya una página escuchando.
  function emitir(complemento,evento,datos={},retener=false){
    if(!hayApp()){if(retener)retenidos.push({complemento,evento,datos,retener});return}
    avisar({tipo:'evento',complemento,evento,datos,retener});
  }
  // Quien pregunta es el teléfono (compartir, permiso): contesta el marco o, si no hay nadie mirando, se dice que sí.
  function preguntar(qué,contenido){
    if(t.ajustes[qué]!=='preguntar'||!hayMarco())return Promise.resolve({no:false,oculto:'oculto'}[t.ajustes[qué]]??true);
    const id=++número;avisar({tipo:'pregunta',id,qué,contenido});
    return new Promise(resolver=>preguntas.set(id,{resolver,qué,contenido}));
  }
  function responder(id,vale){const una=preguntas.get(Number(id));preguntas.delete(Number(id));una?.resolver(vale);return !!una}

  // ---------- HTTP (CapacitorHttp) ----------
  function pedir({url,method='GET',headers={},data,connectTimeout,readTimeout},saltos=0){
    let destinoReal;try{destinoReal=new URL(url)}catch{return Promise.resolve(fallo('Invalid URL'))}
    // Una sola puerta: lo que la app pide a su API lo contesta el servidor local. Nada sale a internet.
    if(destinoReal.origin!==web)return Promise.resolve(fallo(`El simulador solo contesta por ${web}, y la app ha pedido ${destinoReal.origin}`,'SIMULADOR'));
    if(!t.red)return Promise.resolve(fallo(SIN_RED,NS));
    const metodo=method.toUpperCase(),conTipo=Object.keys(headers).some(uno=>uno.toLowerCase()==='content-type');
    // Sin Content-Type el cuerpo se pierde, y URLSession no admite un GET con cuerpo.
    const cuerpo=data===undefined||data===null||!conTipo?null:Buffer.from(typeof data==='string'?data:JSON.stringify(data));
    if(cuerpo&&metodo==='GET')return Promise.resolve(fallo('The operation couldn’t be completed.',NS));
    const ahora=Date.now(),galletas=t.cookies.filter(uno=>(!uno.caduca||uno.caduca>ahora)&&destinoReal.pathname.startsWith(uno.ruta));
    return new Promise(resolver=>{
      const petición=http.request(destino+destinoReal.pathname+destinoReal.search,{method:metodo,agent:false,headers:{'accept':'*/*','accept-language':'es-ES,es;q=0.9','user-agent':'Faraday/1 CFNetwork/3826 Darwin/24.0.0',
        ...headers,...(galletas.length&&{cookie:galletas.map(uno=>uno.nombre+'='+uno.valor).join('; ')}),...(cuerpo&&{'content-length':cuerpo.length})}});
      const acabar=dicho=>{clearTimeout(plazo);enCurso.delete(petición);resolver(dicho)};
      const plazo=setTimeout(()=>{acabar(fallo('The request timed out.',NS));petición.destroy()},connectTimeout??readTimeout??600000);
      enCurso.add(petición);petición.on('error',()=>acabar(fallo('The network connection was lost.',NS)));
      petición.on('response',respuesta=>{
        const trozos=[];respuesta.on('data',uno=>trozos.push(uno));respuesta.on('error',()=>acabar(fallo('The network connection was lost.',NS)));
        respuesta.on('end',()=>{
          for(const una of respuesta.headers['set-cookie']||[]){
            const cookie=leerCookie(una);t.cookies=t.cookies.filter(uno=>uno.nombre!==cookie.nombre||uno.ruta!==cookie.ruta);
            if(!cookie.caduca||cookie.caduca>Date.now())t.cookies.push(cookie);
          }
          if(respuesta.headers['set-cookie'])guardar();
          if([301,302,303,307,308].includes(respuesta.statusCode)&&respuesta.headers.location&&saltos<10){
            const sigue=new URL(respuesta.headers.location,url).href,cambia=respuesta.statusCode===303||respuesta.statusCode<303&&metodo==='POST';
            clearTimeout(plazo);enCurso.delete(petición);pedir({url:sigue,method:cambia?'GET':metodo,headers,data:cambia?undefined:data,connectTimeout,readTimeout},saltos+1).then(resolver);return;
          }
          const texto=Buffer.concat(trozos).toString('utf8'),cabeceras=Object.fromEntries(Object.entries(respuesta.headers).map(([nombre,valor])=>[nombre,Array.isArray(valor)?valor.join(', '):valor]));
          let leído=texto; // Con application/json llega ya leído; si está roto, un texto con el error.
          if(texto&&/application\/json/.test(cabeceras['content-type']||''))try{leído=sinOrden(JSON.parse(texto))}catch{leído='The data couldn’t be read because it isn’t in the correct format.'}
          acabar({ok:{status:respuesta.statusCode,headers:cabeceras,url,data:leído}});
        });
      });
      petición.end(cuerpo||undefined);
    });
  }

  // ---------- La tienda (Compras) ----------
  // Lo comprado se guarda sin firmar y se firma cada vez que se entrega, como hace StoreKit: {original, producto, cuenta, compra, caduca, renueva, devuelta}.
  const comprada=()=>t.compras.find(una=>una.caduca>Date.now()&&!una.devuelta);
  function firmada(una){
    const tx=tienda.transacción({producto:una.producto,cuenta:una.cuenta,original:una.original,compra:una.compra,caduca:una.caduca,...(una.devuelta&&{revocationDate:una.devuelta,revocationReason:0})});
    una.original??=tx.originalTransactionId;
    return {tx,dato:{id:tx.transactionId,original:tx.originalTransactionId,producto:tx.productId,caduca:tx.expiresDate,...(una.devuelta&&{devuelta:true}),jws:tienda.firmar(tx)}};
  }
  const tengo=()=>({ok:{transacciones:tienda?t.compras.filter(una=>una.caduca>Date.now()&&!una.devuelta).map(una=>firmada(una).dato):[]}});
  // El aviso que el servidor de Apple mandaría al de Faraday.
  const alServidor=(tipo,una,renovación,subtipo)=>fetch(destino+'/api/apple',{method:'POST',headers:{'content-type':'application/json'},body:tienda.aviso({tipo,subtipo,transacción:firmada(una).tx,renovación})}).catch(()=>{});
  // Apple devuelve el dinero: avisa al servidor y, a la app, con la transacción ya anulada.
  async function devolver(){
    const una=tienda&&comprada();if(!una)return null;
    una.devuelta=Date.now();guardar();apuntar('devolución',{producto:una.producto});await alServidor('REFUND',una);
    emitir('Compras','cambio',firmada(una).dato,true);contar();return {producto:una.producto};
  }

  // ---------- Los demás complementos ----------
  const aviso=({id,title,body,extra,schedule})=>({id,title,body,...(extra!==undefined&&{extra}),...(schedule&&{schedule:{...schedule,...(schedule.at instanceof Date&&{at:schedule.at.toISOString()})}})});
  const entero=uno=>({...aviso(uno),sound:uno.sound||'',actionTypeId:'',attachments:[],...(uno.foreground!==undefined&&{foreground:uno.foreground})});
  async function pedirPermiso(){if(t.permiso==='prompt'){t.permiso=await preguntar('permiso')?'granted':'denied';guardar();contar()}return {display:t.permiso}}
  const AVISOS=['OS-PLUG-LNOT-0001','Must provide a notifications array as the notifications option.'];
  const hacer={
    CapacitorHttp:{request:pedir,...Object.fromEntries(['get','post','put','patch','delete'].map(uno=>[uno,opciones=>pedir({...opciones,method:uno.toUpperCase()})]))},
    App:{getState:()=>({ok:{isActive:t.activa}}),getInfo:()=>({ok:{name:config.appName,id:config.appId,build:'1',version:'1.0.0'}}),getLaunchUrl:()=>({ok:{}}),getAppLanguage:()=>({ok:{value:'es'}})},
    Browser:{open:({url})=>/^https?:/.test(url||'')?{ok:{}}:fallo('Unable to display URL'),close:()=>({ok:{}})},
    Network:{getStatus:()=>({ok:{connected:t.red,connectionType:t.red?'wifi':'none'}})},
    Haptics:Object.fromEntries(['impact','notification','vibrate','selectionStart','selectionChanged','selectionEnd'].map(uno=>[uno,()=>({ok:{}})])),
    SplashScreen:{hide:()=>{avisar({tipo:'arranque',puesto:false});return {ok:{}}},show:()=>{avisar({tipo:'arranque',puesto:true});return {ok:{}}}},
    SystemBars:{setStyle:({style='DEFAULT'})=>{t.barra=style;contar();return {ok:{}}},getStyle:()=>({ok:{style:t.barra}}),hide:()=>({ok:{}}),show:()=>({ok:{}}),setAnimation:()=>({ok:{}})},
    Keyboard:{hide:()=>{avisar({tipo:'teclado',puesto:false});return {ok:{}}},show:()=>fallo('not implemented','UNIMPLEMENTED'),setAccessoryBarVisible:()=>({ok:{}}),setStyle:()=>({ok:{}}),setScroll:()=>({ok:{}}),setResizeMode:()=>({ok:{}}),getResizeMode:()=>({ok:{mode:config.plugins?.Keyboard?.resize||'native'}})},
    Filesystem:{
      writeFile({path:ruta,data,directory,encoding}){
        const limpia=path.resolve(caché,String(ruta||''));if(!ruta||typeof data!=='string'||!limpia.startsWith(caché+path.sep))return fallo('The \'writeFile\' input parameters aren\'t valid.','OS-PLUG-FILE-0005');
        if(directory!=='CACHE')return fallo('El simulador solo imita la carpeta CACHE','SIMULADOR');
        if(!encoding&&!/^[A-Za-z0-9+/]*={0,2}$/.test(data))return fallo('The \'writeFile\' input parameters aren\'t valid.','OS-PLUG-FILE-0005');
        fs.mkdirSync(path.dirname(limpia),{recursive:true});fs.writeFileSync(limpia,encoding?data:Buffer.from(data,'base64'));
        return {ok:{uri:'file:///var/mobile/Containers/Data/Application/SIMULADOR/Library/Caches/'+ruta}};
      },
      checkPermissions:()=>({ok:{publicStorage:'granted'}}),requestPermissions:()=>({ok:{publicStorage:'granted'}}),
    },
    Share:{
      canShare:()=>({ok:{value:true}}),
      async share({title,text,url,files}){
        if(compartiendo)return fallo('Can\'t share while sharing is in progress');
        if(!text&&!url&&!files?.length)return fallo('Must provide at least url, text or files');
        const imágenes=(files||[]).map(uno=>String(uno).split('/Library/Caches/')[1]);
        if(imágenes.some(uno=>!uno||!fs.existsSync(path.join(caché,uno))))return fallo('Must be a file url');
        compartiendo=true;try{return await preguntar('compartir',{title,text,url,imágenes})?{ok:{activityType:'com.apple.UIKit.activity.CopyToPasteboard'}}:fallo('Share canceled')}finally{compartiendo=false}
      },
    },
    LocalNotifications:{
      checkPermissions:()=>({ok:{display:t.permiso}}),requestPermissions:async()=>({ok:await pedirPermiso()}),areEnabled:()=>({ok:{value:t.permiso==='granted'}}),
      async schedule({notifications}){
        if(!Array.isArray(notifications))return fallo(AVISOS[1],AVISOS[0]);
        await pedirPermiso(); // Programar también pregunta, si nadie lo había hecho.
        const nuevos=[];
        for(const uno of notifications){
          if(!Number.isInteger(uno.id))return fallo('Notification is missing an identifier.','OS-PLUG-LNOT-0002');
          if(typeof uno.title!=='string'||typeof uno.body!=='string')return fallo('Unable to build the notification content.','OS-PLUG-LNOT-0003');
          // Una fecha en texto no vale: el complemento la quiere como fecha y, si no lo es, avisa en el acto.
          const at=uno.schedule?.at instanceof Date?uno.schedule.at:undefined;nuevos.push({...uno,schedule:uno.schedule&&{...uno.schedule,at},toca:próxima({...uno.schedule,at})});
        }
        t.pendientes=[...t.pendientes.filter(uno=>!nuevos.some(otro=>otro.id===uno.id)),...nuevos].slice(0,64); // iOS guarda 64 como mucho.
        guardar();contar();return {ok:{notifications:nuevos.map(({id})=>({id}))}};
      },
      cancel({notifications}){if(!notifications?.length)return fallo(AVISOS[1],AVISOS[0]);const fuera=notifications.map(({id})=>Number(id));t.pendientes=t.pendientes.filter(({id})=>!fuera.includes(id));guardar();contar();return {ok:{}}},
      cancelAll(){t.pendientes=[];guardar();contar();return {ok:{}}},
      getPending:()=>({ok:{notifications:t.pendientes.map(aviso)}}),
      getDeliveredNotifications:()=>({ok:{notifications:t.entregados.map(aviso)}}),removeAllDeliveredNotifications(){t.entregados=[];return {ok:{}}},
    },
    // La ventana de Apple: el marco la dibuja. Como en el iPhone, contesta al pedirla, sin saber qué hace la persona.
    Valorar:{pedir(){if(t.activa)avisar({tipo:'valorar'});return {ok:{pedida:t.activa}}}},
    // La compra de Apple: el marco dibuja su hoja. Los productos salen del archivo .storekit y la firma, de la tienda de mentira.
    Compras:{
      productos:({ids=[]})=>({ok:{productos:tienda?productos.filter(uno=>ids.includes(uno.id)):[]}}),
      async comprar({id,cuenta}){
        const uno=productos.find(otro=>otro.id===id);if(!tienda||!uno)return fallo('Ese producto no está en la tienda','PRODUCTO');
        if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(cuenta||''))return fallo('Falta el producto o la cuenta','DATOS');
        if(!await preguntar('comprar',uno))return {ok:{estado:'cancelada'}};
        // Con una suscripción en marcha es un cambio de plan: la misma suscripción, con otro producto.
        const ahora=Date.now(),antes=comprada(),una={original:antes?.original||null,producto:id,cuenta:cuenta.toLowerCase(),compra:ahora,caduca:ahora+(uno.unidad==='anio'?365:30)*86400000,renueva:true};
        const {dato}=firmada(una);t.compras=[...t.compras.filter(otra=>otra!==antes),una];guardar();contar();
        return {ok:{estado:'comprada',transaccion:dato}};
      },
      vigentes:tengo,restaurar:tengo,terminar:()=>({ok:{}}),
      // La hoja de Apple para cancelar o volver a activar la renovación. Sin nadie mirando, se cierra sin tocar nada.
      async gestionar(){
        const una=tienda&&comprada();if(!una||!hayMarco())return {ok:{}};
        const id=++número;avisar({tipo:'pregunta',id,qué:'gestionar',contenido:{nombre:productos.find(uno=>uno.id===una.producto)?.nombre,caduca:una.caduca,renueva:una.renueva}});
        if(await new Promise(resolver=>preguntas.set(id,{resolver}))){una.renueva=!una.renueva;guardar();await alServidor('DID_CHANGE_RENEWAL_STATUS',una,{autoRenewStatus:una.renueva?1:0},una.renueva?'AUTO_RENEW_ENABLED':'AUTO_RENEW_DISABLED')}
        return {ok:{}};
      },
    },
    // La hoja de «Iniciar sesión con Apple» (AccesoApplePlugin.swift): el marco la dibuja. Con el ajuste «error» falla como un
    // iPhone sin cuenta de Apple.
    AccesoApple:{
      async entrar({nonce}){
        if(!nonce)return fallo('Falta el valor de un solo uso','DATOS');
        if(entrando)return fallo('La hoja de Apple ya está abierta','ABIERTA');
        if(!apple||t.ajustes.apple==='error')return fallo('No se ha podido entrar con Apple','APPLE_1000');
        entrando=true;try{const vale=await preguntar('apple',{app:config.appName});return {ok:vale?{estado:'dentro',...apple.entrar(nonce,vale==='oculto')}:{estado:'cancelada'}}}finally{entrando=false}
      },
    },
    Console:{log:()=>({ok:{}})},
  };
  const corto=dato=>JSON.parse(JSON.stringify(dato??null,(_,valor)=>typeof valor==='string'&&valor.length>2000?valor.slice(0,200)+`… (${valor.length} letras)`:valor));
  // Una llamada de la página. Todo queda apuntado: lo leen las pruebas en /__simulador/llamadas y el marco lo va enseñando.
  async function llamar({complemento,metodo,opciones={}}){
    const una={n:++número,hora:new Date().toISOString(),complemento,metodo,opciones:corto(opciones)},desde=performance.now();
    t.llamadas.push(una);if(t.llamadas.length>2000)t.llamadas.shift();
    const función=hacer[complemento]?.[metodo];
    const dicho=función?await función(opciones):fallo(`El simulador no imita ${complemento}.${metodo}`,'SIMULADOR');
    una.ms=Math.round(performance.now()-desde);if(dicho.error)una.error=dicho.error.message;else una.resultado=complemento==='CapacitorHttp'?{status:dicho.ok.status}:corto(dicho.ok);
    avisar({tipo:'llamada',llamada:una});return dicho;
  }
  function apuntar(metodo,opciones){const una={n:++número,hora:new Date().toISOString(),complemento:'Sistema',metodo,opciones};t.llamadas.push(una);avisar({tipo:'llamada',llamada:una})}

  // ---------- Lo que hace la persona o el teléfono ----------
  function conectar(hay){
    if(hay===t.red)return;t.red=hay;
    if(!hay)for(const una of enCurso)una.destroy();
    apuntar('red',{conectada:hay});avisar({tipo:'red',conectada:hay});emitir('Network','networkStatusChange',{connected:hay,connectionType:hay?'wifi':'none'});contar();
  }
  function activar(activa){
    if(activa===t.activa)return;t.activa=activa;apuntar(activa?'volver':'segundo plano',{});
    avisar({tipo:'visible',visible:activa});emitir('App','appStateChange',{isActive:activa});emitir('App',activa?'resume':'pause');contar();
  }
  // Un enlace abre la app solo si es de la web publicada. También vale el de la web local, para probar con dos jugadores.
  function enlace(url,local){
    const uno=new URL(url,web);if(uno.origin===local||/^(localhost|127\.0\.0\.1)$/.test(uno.hostname))uno.href=web+uno.pathname+uno.search+uno.hash;
    apuntar('enlace',{url:uno.href});emitir('App','appUrlOpen',{url:uno.href,iosSourceApplication:'',iosOpenInPlace:false},true);activar(true);return uno.href;
  }
  function entregar(uno){
    uno.toca=uno.schedule?.on?próxima(uno.schedule):null;if(!uno.toca)t.pendientes=t.pendientes.filter(otro=>otro!==uno);
    guardar();contar();if(t.permiso!=='granted')return;
    apuntar('aviso',{id:uno.id,title:uno.title,seVe:!(t.activa&&uno.foreground===false)});
    if(t.activa){emitir('LocalNotifications','localNotificationReceived',entero(uno));if(uno.foreground===false)return} // Con la app delante, el juego pide que no moleste.
    t.entregados.push(uno);avisar({tipo:'aviso',aviso:{id:uno.id,title:uno.title,body:uno.body}});
  }
  // Tocar un aviso abre la app. Sin decir cuál: el último que ha salido o, si no hay, el primero que está programado.
  function tocarAviso(id){
    const lista=[...t.entregados].reverse().concat(t.pendientes),uno=id?lista.find(otro=>otro.id===Number(id)):lista[0];if(!uno)return null;
    t.entregados=t.entregados.filter(otro=>otro!==uno);apuntar('tocar aviso',{id:uno.id});
    emitir('LocalNotifications','localNotificationActionPerformed',{actionId:'tap',notification:entero(uno)},true);activar(true);return aviso(uno);
  }
  const reloj=setInterval(()=>{for(const uno of [...t.pendientes])if(uno.toca&&uno.toca<=new Date())entregar(uno)},1000);reloj.unref();
  // Al cerrar la app se van las cookies sin fecha; al borrarla, todo (lo de la página lo borra el marco).
  function cerrarApp(){t.cookies=t.cookies.filter(uno=>uno.caduca);t.barra=config.plugins?.SystemBars?.style||'DEFAULT';t.activa=true;for(const {resolver} of preguntas.values())resolver(false);preguntas.clear();contar()}
  function borrarApp(){t.permiso='prompt';t.cookies=[];t.pendientes=[];t.entregados=[];retenidos.length=0;fs.rmSync(caché,{recursive:true,force:true});cerrarApp();guardar();apuntar('borrar la app',{})}

  return Object.assign(t,{caché,estado,contar,llamar,apuntar,emitir,responder,conectar,activar,enlace,tocarAviso,devolver,
    entregarYa(id){const uno=t.pendientes.find(otro=>!id||otro.id===Number(id));if(uno)entregar(uno);return uno?aviso(uno):null},
    cerrarApp,borrarApp,sacarRetenidos:()=>retenidos.splice(0),cookie:()=>t.cookies.map(uno=>uno.nombre+'='+uno.valor).join('; ')});
}
