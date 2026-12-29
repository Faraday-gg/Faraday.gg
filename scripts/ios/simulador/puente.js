// Lo que el simulador mete en la página antes que nada, en el sitio en que Capacitor pone su puente. Este archivo hace de Swift:
// recibe los mensajes del native-bridge.js de verdad (simulador.mjs lo pega detrás, con la lista de complementos) y contesta
// lo que diga el teléfono de mentira. También quita del navegador lo que un iPhone no tiene.
(()=>{
  const AJUSTES=__AJUSTES__,pedir=window.fetch.bind(window),raíz=document.documentElement;
  // La página queda igual que en Swift (JSExport.swift), incluida la configuración de capacitor.config.json.
  window.Capacitor={DEBUG:true,isLoggingEnabled:false,Plugins:{}};window.WEBVIEW_SERVER_URL=location.origin;
  window.CapacitorNativeConfig={cookiesEnabled:false,httpEnabled:false};

  // ---------- Mensajes ----------
  // Las fechas viajan como fechas. Una función o un nodo no se pueden mandar: postMessage falla, como en WKWebView.
  const embalar=dato=>dato instanceof Date?{$fecha:dato.getTime()}:Array.isArray(dato)?dato.map(embalar):dato&&typeof dato==='object'?Object.fromEntries(Object.entries(dato).map(([clave,valor])=>[clave,embalar(valor)])):dato;
  const oyentes=new Map(),retenidos=[]; // oyentes: «Complemento.evento» → identificadores de quien escucha.
  const contestar=(id,mensaje,respuesta)=>window.Capacitor.fromNative({callbackId:id,pluginId:mensaje.pluginId,methodName:mensaje.methodName,success:!respuesta.error,data:respuesta.ok,error:respuesta.error});
  function entregar({complemento,evento,datos,retener}){
    const suyos=oyentes.get(complemento+'.'+evento);
    if(!suyos?.size){if(retener)retenidos.push({complemento,evento,datos,retener});return false}
    for(const id of suyos)window.Capacitor.fromNative({callbackId:id,pluginId:complemento,methodName:'addListener',success:true,data:structuredClone(datos),save:true});
    return true;
  }
  async function recibir(mensaje){
    const {type,pluginId,methodName,options,callbackId}=structuredClone(mensaje);if(type!=='message')return;
    const clave=pluginId+'.'+options?.eventName;
    if(methodName==='addListener'){
      if(!oyentes.has(clave))oyentes.set(clave,new Set());oyentes.get(clave).add(callbackId);
      // Lo que llegó antes de que nadie escuchara se entrega ahora, una vez.
      setTimeout(()=>{for(const uno of retenidos.splice(0))entregar(uno)});return;
    }
    if(methodName==='removeListener'){oyentes.get(clave)?.delete(options.callbackId);return}
    if(methodName==='removeAllListeners'){for(const uno of oyentes.keys())if(uno.startsWith(pluginId+'.'))oyentes.delete(uno);contestar(callbackId,mensaje,{ok:{}});return}
    if(!AJUSTES.complementos[pluginId]?.[methodName]){console.error(`Capacitor no tiene ${pluginId}.${methodName}: en el iPhone no contesta nadie`);return}
    let dicho;
    try{
      const respuesta=await pedir('/__simulador/nativo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({complemento:pluginId,metodo:methodName,opciones:embalar(options)})});
      dicho=await respuesta.json();
    }catch{ // Sin simulador (o con el navegador en modo sin conexión), lo que va por la red falla y lo demás se queda en nada.
      dicho=pluginId==='CapacitorHttp'?{error:{message:'The Internet connection appears to be offline.',code:'NSURLErrorDomain'}}:{ok:{}};
    }
    // En un iPhone se abre una hoja de Safari; aquí, otra pestaña. En las pruebas automáticas basta con que quede apuntado.
    if(pluginId==='Browser'&&methodName==='open'&&dicho.ok&&!navigator.webdriver)window.open(options.url,'_blank','noopener');
    contestar(callbackId,mensaje,dicho);
  }
  try{Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{bridge:{postMessage(mensaje){structuredClone(mensaje);recibir(mensaje)}}}}})}catch{}

  // ---------- Lo que un iPhone no tiene o tiene de otra manera ----------
  const poner=(objeto,nombre,get)=>{try{Object.defineProperty(objeto,nombre,{configurable:true,get})}catch{}};
  let conectada=AJUSTES.estado.red,visible=true;
  poner(navigator,'onLine',()=>conectada);poner(document,'visibilityState',()=>visible?'visible':'hidden');poner(document,'hidden',()=>!visible);
  for(const nombre of ['vibrate','share','canShare']){try{Object.defineProperty(navigator,nombre,{configurable:true,writable:true,value:undefined})}catch{}}
  // Se toca con el dedo: nada de «pasar por encima». En las hojas de estilo lo cambia simulador.mjs.
  const media=window.matchMedia.bind(window);window.matchMedia=consulta=>media(AJUSTES.dedo.reduce((texto,[busca,pone])=>texto.replaceAll(busca,pone),String(consulta).replace(/\s*:\s*/g,':')));
  function zonas({arriba,abajo},teclado=0){raíz.style.setProperty('--simulador-top',arriba+'px');raíz.style.setProperty('--simulador-bottom',(teclado?0:abajo)+'px')}
  zonas(AJUSTES.estado);
  // Con --letra, el tamaño que ha elegido la persona en Ajustes: es lo que mide «-apple-system-body» (17 px, el normal).
  let letra=AJUSTES.letra;const estiloDe=window.getComputedStyle.bind(window);
  if(letra)window.getComputedStyle=(cuál,...más)=>cuál?.getAttribute?.('style')?.includes('-apple-system-body')?{fontSize:17*letra+'px'}:estiloDe(cuál,...más);
  // Las barras de desplazamiento del ordenador ocupan sitio; las del iPhone, no.
  const estilo=document.createElement('style');estilo.textContent='*{scrollbar-width:none}::-webkit-scrollbar{display:none}';raíz.append(estilo);
  // Lo que apunta fuera de la app se abre en el navegador del teléfono: aquí, en otra pestaña.
  addEventListener('click',evento=>{
    const enlace=evento.target.closest?.('a[href]');if(!enlace||evento.defaultPrevented||enlace.origin===location.origin||!/^https?:$/.test(enlace.protocol))return;
    evento.preventDefault();pedir('/__simulador/apuntar',{method:'POST',body:JSON.stringify({metodo:'abrir fuera',opciones:{url:enlace.href}})}).catch(()=>{});
    if(!navigator.webdriver)window.open(enlace.href,'_blank','noopener');
  });
  // Las fotos que están en la web publicada las da el simulador desde dist/, y sin conexión fallan como en el teléfono.
  navigator.serviceWorker?.register('/__simulador/fuera.js',{scope:'/'}).catch(()=>{});

  // ---------- Lo que pasa en el teléfono ----------
  const teclado=(puesto,alto=AJUSTES.estado.teclado)=>{
    zonas(AJUSTES.estado,puesto?alto:0);
    entregar({complemento:'Keyboard',evento:puesto?'keyboardWillShow':'keyboardWillHide',datos:puesto?{keyboardHeight:alto}:{}});
    setTimeout(()=>entregar({complemento:'Keyboard',evento:puesto?'keyboardDidShow':'keyboardDidHide',datos:puesto?{keyboardHeight:alto}:{}}),250);
  };
  function oír(mensaje){
    if(mensaje.tipo==='evento')entregar(mensaje);
    if(mensaje.tipo==='red'&&mensaje.conectada!==conectada){conectada=mensaje.conectada;dispatchEvent(new Event(conectada?'online':'offline'))}
    if(mensaje.tipo==='visible'&&mensaje.visible!==visible){visible=mensaje.visible;document.dispatchEvent(new Event('visibilitychange'))}
    if(mensaje.tipo==='teclado')if(mensaje.puesto)teclado(true,mensaje.alto);else if(parent===window){document.activeElement?.blur?.();teclado(false)}else document.activeElement?.blur?.();
    if(mensaje.tipo==='letra')letra=mensaje.letra;
    if(mensaje.tipo==='recargar')location.reload();
  }
  // Un WebSocket y no un EventSource: no cuenta como petición pendiente, y las pruebas que esperan a que calle la red funcionan.
  (function escuchar(){
    const canal=new WebSocket(location.origin.replace(/^http/,'ws')+'/__simulador/eventos?quien=app');
    canal.onmessage=({data})=>oír(JSON.parse(data));canal.onclose=()=>setTimeout(escuchar,1500);
  })();
  const orden=(ruta,datos={})=>pedir('/__simulador/'+ruta+'?'+new URLSearchParams(Object.entries(datos).filter(([,valor])=>valor!==undefined)),{method:'POST'}).then(uno=>uno.json());
  // Para las pruebas y para la consola del navegador. Todo lo demás está en /__simulador/ (simulador.mjs).
  window.__simulador=Object.freeze({
    llamadas:()=>pedir('/__simulador/llamadas').then(uno=>uno.json()),emitir:(complemento,evento,datos={})=>entregar({complemento,evento,datos}),
    red:hay=>orden('red',{estado:hay===undefined?'cambiar':hay?'si':'no'}),enlace:url=>orden('evento',{tipo:'enlace',url}),fondo:()=>orden('evento',{tipo:'fondo'}),volver:()=>orden('evento',{tipo:'vuelta'}),
    teclado,tocarAviso:id=>orden('evento',{tipo:'aviso',id}),ajustes:cuales=>orden('ajustes',cuales),
  });
  // Alt+Mayús+S corta la conexión y la devuelve.
  addEventListener('keydown',evento=>{if(evento.altKey&&evento.shiftKey&&evento.code==='KeyS'){evento.preventDefault();orden('red',{estado:'cambiar'})}},true);
  if(parent!==window){
    // Dentro del marco: al escribir sale el teclado dibujado y la página se encoge, como en el teléfono.
    const escribe=uno=>uno?.matches?.('textarea,input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=submit],[type=color],[type=file]),[contenteditable=true]');
    const decir=()=>{const campo=document.activeElement,sí=escribe(campo)&&!campo.readOnly&&!campo.disabled;parent.postMessage({simulador:'teclado',puesto:sí,cifras:sí&&/^(decimal|numeric|tel)$/.test(campo.inputMode||'')||campo?.type==='number'},location.origin)};
    addEventListener('focusin',decir);addEventListener('focusout',()=>setTimeout(decir));
    addEventListener('message',({data,origin})=>{if(origin===location.origin&&data?.simulador==='teclado')teclado(data.puesto,data.alto)});
  }
})();
