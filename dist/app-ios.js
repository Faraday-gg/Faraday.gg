// Adaptador de la aplicación de iOS. Solo lo carga la copia de index.html que se empaqueta en la app
// (scripts/ios/preparar-web.mjs), y es su primer script: la web no lo pide nunca.
// Crea window.FaradayApp, manda la API al servidor por HTTP nativo (con el idioma de la pantalla en una cabecera), abre los enlaces que llegan y presta a la página lo
// que un iPhone no da a una web (vibración, hoja de compartir, estado de la red). Sin empaquetador: los
// complementos de Capacitor están en Capacitor.Plugins antes de que se ejecute nada.
(()=>{
  const cap=window.Capacitor;if(!cap?.isNativePlatform?.())return;
  // A qué servidor llama la app. preparar-web.mjs cambia SOLO esta línea si se prepara con FARADAY_API.
  const API='https://faraday-gg-two.vercel.app';
  // La web pública: los enlaces que se comparten, los que abren la app y las fotos que no van dentro. No cambia nunca.
  const WEB='https://faraday-gg-two.vercel.app';
  const P=cap.Plugins||{},AQUI=location.protocol+'//'+location.host; // En capacitor:// «origin» no es de fiar.
  const callar=promesa=>Promise.resolve(promesa).catch(()=>{});
  const oír=(complemento,evento,hacer)=>P[complemento]?.addListener?.(evento,hacer);
  const avisar=(nombre,detail)=>document.dispatchEvent(new CustomEvent('faraday:'+nombre,{detail}));
  const madrid=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}),díaDe=(fecha=new Date())=>madrid.format(fecha);

  // El idioma. Quien lo decide es i18n.js, que se carga detrás de este guion: hasta entonces se mira lo mismo que él, la dirección y
  // lo guardado. El servidor lo recibe en cada petición por cabecera y el Swift, para los botones de alert() y
  // confirm() (DialogosEnEspanol.swift).
  const IDIOMA='faraday-idioma',vale=uno=>['es','en'].includes(uno)?uno:null;
  const guardado=()=>{try{return vale(localStorage.getItem(IDIOMA))}catch{return null}};
  let alEmpezar=null;try{alEmpezar=vale(new URL(location.href).searchParams.get('idioma'))}catch{}
  alEmpezar??=guardado();
  if(!alEmpezar)try{alEmpezar=vale(/(?:^|;)\s*faraday_idioma=([^;]*)/.exec(document.cookie)?.[1].trim())}catch{}
  alEmpezar??='es';
  const idioma=()=>window.I18n?.idioma||alEmpezar;
  try{window.webkit?.messageHandlers?.idioma?.postMessage(alEmpezar)}catch{}
  // Borrar la cuenta vacía lo guardado en el teléfono, y el idioma no tiene por qué perderse. Al cambiarlo ya está guardado el nuevo.
  const recordar=()=>{if(idioma()!=='es'&&!guardado())try{localStorage.setItem(IDIOMA,idioma())}catch{}};
  addEventListener('pagehide',recordar);document.addEventListener('DOMContentLoaded',recordar); // La página de después también barre (community.js).

  // 1 · Lo que la app ofrece y lo que no. Las pantallas lo miran con window.FaradayApp?.plus===false y parecidos.
  let conectada=navigator.onLine!==false,conApple=false; // conApple: el servidor lo tiene encendido y esta versión de la app sabe hacerlo.
  window.FaradayApp=Object.freeze({ios:true,web:WEB,anuncios:false,plus:false,salon:false,apuestas:false,voz:false,textoLibre:false,
    get entrar(){return conApple?['email','apple']:['email']},apple:nonce=>P.AccesoApple.entrar({nonce}),get conectada(){return conectada},vibrar,compartir:datos=>hoja(datos).catch(()=>false),
    recordatorio:Object.freeze({quitar:()=>Promise.resolve(window.Avisos?.olvidar?.())}),abrirWeb});
  // «sin-teclado»: sin el recuadro del foco desde el principio, porque un enlace abre un diálogo antes del primer toque.
  // Con un teclado de verdad, app.js lo devuelve a la primera tecla.
  document.documentElement.classList.add('app-ios','sin-teclado');

  // El tamaño de letra del iPhone (Ajustes › Pantalla y brillo › Tamaño del texto): el normal son 17 px. Se sigue hasta ×1,2,
  // que es lo que caben las pantallas, y nunca se achica. --letra es para las piezas que no pueden crecer (font-size dividido
  // por ella). Se mira al arrancar y al volver a la app, que es cuando puede haber cambiado.
  const raíz=document.documentElement;
  function letra(){
    const regla=document.createElement('span');regla.setAttribute('style','position:absolute;visibility:hidden;font:-apple-system-body;-webkit-text-size-adjust:100%');raíz.append(regla);
    const veces=String(Math.round(Math.min(1.2,Math.max(1,parseFloat(getComputedStyle(regla).fontSize)/17||1))*100)/100);regla.remove();
    if(veces===(raíz.style.getPropertyValue('--letra')||'1'))return;
    raíz.style.setProperty('--letra',veces);raíz.style.setProperty('-webkit-text-size-adjust',veces*100+'%');dispatchEvent(new Event('resize'));
  }
  letra();

  // 2 · Red. Todas las peticiones del juego son fetch('/api/…'): se cambia ese único punto. Van por URLSession, que
  // guarda las cookies HttpOnly y no manda Origin (lib/api.mjs rechaza los orígenes ajenos). El resto, como siempre.
  const deLaWeb=window.fetch.bind(window),CALENDARIO='faraday:app:calendario'+(alEmpezar==='es'?'':':'+alEmpezar); // Uno por idioma: trae los textos de las preguntas.
  // Antes del selector se guardaba «meters» sin «metros». Con esa copia un borrador en pies se enviaría como metros.
  function calendarioGuardado(){
    let datos;try{datos=JSON.parse(localStorage.getItem(CALENDARIO))}catch{return null}
    return alEmpezar==='es'||datos?.conUnidadesOriginales?datos:null;
  }
  const TRADUCE=new Set(['/api/auth/estado','/api/calendar']),SOBRAN=/^(set-cookie|content-length|content-encoding|transfer-encoding|connection)$/i;
  function rutaApi(recurso){
    let url;try{url=new URL(recurso,location.href)}catch{return null}
    return (url.host===location.host||url.origin===WEB)&&url.pathname.startsWith('/api/')?url.pathname+url.search:null;
  }
  function traducir(ruta,datos){
    if(ruta==='/api/auth/estado')conApple=datos?.apple_app===true&&!!P.AccesoApple;
    if(ruta==='/api/auth/estado'&&datos?.providers)datos.providers=Object.fromEntries(Object.entries(datos.providers).filter(([uno])=>window.FaradayApp.entrar.includes(uno)));
    if(ruta==='/api/calendar'&&datos?.days?.length){
      // Un día que el servidor no ha podido leer no viene, y no borra el que ya estaba guardado en el teléfono.
      try{
        const antes=calendarioGuardado()?.days||[],vienen=new Set(datos.days.map(d=>d.id)),desde=datos.days[0].id;
        localStorage.setItem(CALENDARIO,JSON.stringify({...datos,...(alEmpezar==='en'?{conUnidadesOriginales:true}:{}),days:[...datos.days,...antes.filter(d=>d.id>=desde&&!vienen.has(d.id))].sort((a,b)=>a.id<b.id?-1:1)}));
      }catch{}
      if(window.DAILY_CALENDAR)window.DAILY_CALENDAR.archive=datos.archive; // archive.js lo lee de ahí y la web no lo renueva.
      if(enEspañol)alInglés(datos.days,datos.unread);
    }
    return datos;
  }
  // El calendario que viaja en la app está en español. Si en inglés se ha empezado con él, al llegar el bueno se cambian sus textos:
  // las preguntas son las mismas, y por eso community.js no las daría por nuevas.
  let enEspañol=false;
  function alInglés(días,pendientes){
    // Si faltaba algún día, community.js lo volverá a pedir aunque los identificadores no cambien.
    enEspañol=!!pendientes?.length;const nuevos=new Map(días.map(día=>[día.id,día]));
    for(const día of window.DAILY_CALENDAR?.days||[]){
      const nuevo=nuevos.get(día.id);if(!nuevo)continue;
      const {questions,...resto}=nuevo,preguntas=new Map((questions||[]).map(una=>[una.id,una]));Object.assign(día,resto);
      // Una corrección editorial se estrena al reabrir el día, sin cambiar lo que se está puntuando.
      for(const una of día.questions||[]){
        const otra=preguntas.get(una.id);
        if(otra&&(otra.revision??1)===(una.revision??1)&&otra.answer===una.answer)Object.assign(una,otra);
      }
    }
    window.renderWeek?.();
  }
  function responder(ruta,{status,data,headers={}}){
    const cabeceras=new Headers();
    for(const [nombre,valor] of Object.entries(headers))if(!SOBRAN.test(nombre))try{cabeceras.set(nombre,String(valor))}catch{}
    if([204,205,304].includes(status))return new Response(null,{status,headers:cabeceras});
    // Capacitor entrega el JSON ya leído (si venía roto, un texto con el error: que falle .json(), como en la web).
    if(typeof data==='string'||data===undefined)return new Response(data||'',{status,headers:cabeceras});
    // Las fotos que la API da como «assets/…» no van en la app: se piden a la web.
    let texto=JSON.stringify(data).replace(/"assets\/(?!archivo-vivo\/)/g,`"${WEB}/assets/`);
    if(status===200&&TRADUCE.has(ruta))texto=JSON.stringify(traducir(ruta,JSON.parse(texto)));
    return new Response(texto,{status,headers:cabeceras});
  }
  function pedir(ruta,{method='GET',headers,body,signal}={}){
    return new Promise((sí,no)=>{
      if(signal?.aborted)return no(signal.reason);
      // El complemento no sabe cancelar: se deja de esperar, que es lo que hace falta para AbortSignal.timeout().
      const cortar=()=>no(signal.reason);signal?.addEventListener('abort',cortar,{once:true});
      const cabeceras=Object.fromEntries(new Headers(headers));cabeceras['x-faraday-app']='ios';cabeceras['x-faraday-idioma']=idioma();
      if(body!=null)cabeceras['content-type']??='text/plain;charset=UTF-8'; // Sin tipo, el complemento tira el cuerpo.
      // 65 s: la petición más larga del juego espera 60 (comunidad.js, «proponer»). Las demás se cortan con su señal.
      P.CapacitorHttp.request({url:API+ruta,method:method.toUpperCase(),headers:cabeceras,connectTimeout:65000,readTimeout:65000,...(body==null?{}:{data:String(body)})})
        .then(todo=>{red(true);return responder(ruta,todo)},()=>{throw new TypeError('Load failed')}) // El fallo de red de Safari: continuations.js lo reconoce por el texto.
        .then(sí,no).finally(()=>signal?.removeEventListener('abort',cortar));
    });
  }
  let adelantado=pedir('/api/calendar');adelantado.catch(()=>{}); // Se pide ya, sin esperar a que carguen los scripts.
  window.fetch=(entrada,opciones)=>{
    const ruta=rutaApi(entrada);if(!ruta)return deLaWeb(entrada,opciones);
    if(ruta==='/api/publicidad')return Promise.resolve(new Response('{"provider":"ninguno"}',{headers:{'Content-Type':'application/json'}}));
    if(ruta==='/api/calendar'&&adelantado){const uno=adelantado;adelantado=null;return uno.catch(()=>pedir(ruta,opciones))}
    return pedir(ruta,opciones);
  };
  // Una foto de Archivo Vivo más nueva que esta versión de la app tampoco está en ella: se prueba en la web, una vez.
  addEventListener('error',({target})=>{
    if(target?.tagName!=='IMG'||target.dataset.web||!target.src.startsWith(AQUI+'/assets/'))return;
    target.dataset.web='1';target.src=WEB+target.src.slice(AQUI.length);
  },true);
  // Con red o sin ella. Manda lo que dice el teléfono, pero si una petición llega es que la hay. Las pantallas que no se
  // pudieron cargar enseñan un botón «Reintentar» con data-reintentar: al volver la red se pulsa solo.
  function red(hay){
    if(hay===conectada)return;conectada=hay;avisar('red',{conectada});if(!hay)return;
    window.refreshDailyCalendar?.();
    for(const botón of document.querySelectorAll('[data-reintentar]'))if(botón.getClientRects().length)botón.click();
  }
  oír('Network','networkStatusChange',({connected})=>red(connected));
  callar(P.Network?.getStatus?.().then(({connected})=>red(connected)));

  // 3 · Calendario. daily-content.js llama aquí con el que se empaquetó; vale el último recibido y se renueva al cargar.
  window.FaradayCalendario=empaquetado=>{
    let datos=calendarioGuardado();
    const vale=datos?.days?.length&&(!(empaquetado?.date>datos.date)||alEmpezar!=='es'&&datos.days.some(día=>día.id===díaDe()));
    if(!vale){datos=empaquetado;enEspañol=alEmpezar!=='es'}
    return datos&&{...datos,date:díaDe()};
  };
  document.addEventListener('DOMContentLoaded',()=>{
    // La imagen de arranque se quita con la portada ya pintada. Si falta el reto de hoy se le espera un poco; sin conexión
    // no se espera más: se juega con lo guardado.
    const nuevo=callar(window.refreshDailyCalendar?.({quiet:true})),tengo=window.DAILY_CALENDAR?.days?.some(día=>día.id===díaDe());
    Promise.race([nuevo,tengo||new Promise(listo=>setTimeout(listo,2500))]).then(()=>
      requestAnimationFrame(()=>requestAnimationFrame(()=>callar(P.SplashScreen?.hide?.()))));
    callar(P.Keyboard?.setAccessoryBarVisible?.({isVisible:true})); // El teclado de cifras no tiene «OK»: sin esa barra no se cierra.
    barra();new MutationObserver(()=>{barra();if(pendiente&&!veo(PANTALLA))abrir(pendiente)}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','class']});
  });
  // Con el teclado abierto la página se encoge y «Confirmar» quedaba tapado: se sube si cabe junto al campo.
  oír('Keyboard','keyboardDidShow',()=>{
    const campo=document.activeElement,botón=campo?.form?.querySelector('[type=submit]');if(!botón)return;
    if(botón.getBoundingClientRect().bottom-campo.getBoundingClientRect().top<innerHeight-80)botón.scrollIntoView({block:'nearest',behavior:'smooth'});
  });

  // 4 · Enlaces de la web que abren la app (duelo, liga, amistad…), esté cerrada o en marcha: se entra con los mismos
  // parámetros que en la web. Capacitor guarda el que abrió la app hasta que se escucha aquí, así que puede llegar antes
  // que los demás scripts. Siempre con «/»: capacitor://localhost a secas no tiene ruta. Si solo cambia lo de detrás de
  // «#», el juego no se vuelve a cargar: social.js y app.js escuchan hashchange.
  // Con una partida en marcha (un reloj corriendo, una recarga, un cofre) se perdería: el enlace espera a que se cierre
  // esa pantalla y, si mientras tanto llega otro, vale el último.
  const PANTALLA='#game-shell:not([hidden]),#duel-shell:not([hidden]),#ascension-dialog[open],#trends-dialog[open],#archivo-vivo[open],.ad-dialog[open],.chest-stage',
    PARTIDA='.round-timer,.ascension-clock,.ad-dialog[open],.chest-stage,#duel-shell:is([data-screen=intro],[data-screen=question],[data-screen=reveal])';
  const veo=cuál=>!!document.querySelector(cuál),enPartida=()=>veo(PANTALLA)&&veo(PARTIDA);
  let pendiente='';
  function abrir(destino){
    const t=window.I18n?.de('app-ios')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
    if(enPartida()){pendiente=destino;window.showToast?.(t('Enlace guardado: se abrirá cuando termines.'),4000);return}
    pendiente='';document.querySelector('.capa-legal')?.close();location.replace(destino);
  }
  oír('App','appUrlOpen',({url})=>{
    let destino;try{destino=new URL(url)}catch{return}
    if(destino.origin!==WEB||destino.pathname!=='/'||!destino.search&&!destino.hash)return;
    // El enlace del duelo que ya se está viendo solo trae de vuelta a él.
    const código=destino.searchParams.get('duelo')?.toUpperCase();
    if(!código||document.querySelector('#duel-shell:not([hidden])')?.dataset.code!==código)abrir('/'+destino.search+destino.hash);
  });
  oír('App','appStateChange',({isActive})=>{avisar('app',{activa:isActive});if(isActive){letra();setTimeout(letra,600)}});
  // Lo de fuera se abre en una hoja de Safari dentro de la app; lo que no es una página (mailto:, app-settings:), en su sitio.
  function abrirWeb(url){
    let destino;try{destino=new URL(url,WEB).href}catch{return}
    if(/^https?:/.test(destino))callar(P.Browser?.open?.({url:destino}));else location.href=destino;
  }
  // Los textos legales se leen en una capa encima del juego: si se saliera de él, se perdería lo que hay a medias y nadie
  // oiría los enlaces ni los avisos que lleguen. Dentro, sus enlaces van de un texto a otro y los del juego la cierran.
  async function legal(página){
    const html=await (await deLaWeb(página)).text(),texto=new DOMParser().parseFromString(html,'text/html');
    if(!document.querySelector('link[href="legal/legal.css"]'))await new Promise(listo=>{
      const estilo=Object.assign(document.createElement('link'),{rel:'stylesheet',href:'legal/legal.css',onload:listo,onerror:listo});document.head.append(estilo)});
    let capa=document.querySelector('.capa-legal');
    if(!capa){capa=document.createElement('dialog');capa.className='capa-legal';capa.tabIndex=-1;capa.addEventListener('close',()=>capa.remove());document.body.append(capa)}
    capa.setAttribute('aria-label',texto.title);capa.lang=texto.documentElement.lang;capa.replaceChildren(...texto.body.children);
    for(const uno of capa.querySelectorAll('a'))uno.href=new URL(uno.getAttribute('href'),new URL(página,AQUI)).href;
    if(!capa.open)capa.showModal();capa.focus();capa.scrollTop=0;
  }
  addEventListener('click',suceso=>{
    const enlace=suceso.target.closest?.('a[href]');if(!enlace||suceso.defaultPrevented||!enlace.href.startsWith(AQUI+'/'))return;
    const {pathname}=new URL(enlace.href),capa=enlace.closest('.capa-legal');
    if(/^\/legal\/(?:en\/)?\w+\.html$/.test(pathname)){suceso.preventDefault();legal(pathname).catch(()=>{location.href=enlace.href})}
    else if(capa){suceso.preventDefault();capa.close()}
  });

  // 5 · Vibración. Los iPhone no tienen navigator.vibrate; chest-open.js y reactions.js lo llaman si existe: se repite su
  // patrón (pulso, pausa, pulso…) con golpes de la fuerza más parecida.
  function vibrar(tipo='suave'){
    const aviso={bien:'SUCCESS',ojo:'WARNING',mal:'ERROR'}[tipo];
    callar(aviso?P.Haptics?.notification?.({type:aviso}):P.Haptics?.impact?.({style:{medio:'MEDIUM',fuerte:'HEAVY'}[tipo]||'LIGHT'}));
  }
  const poder=(nombre,value)=>Object.defineProperty(navigator,nombre,{configurable:true,value});
  if(!navigator.vibrate)poder('vibrate',patrón=>{
    let cuándo=0;[patrón].flat().forEach((ms,i)=>{if(i%2===0&&ms>0)setTimeout(vibrar,cuándo,ms<25?'suave':ms<60?'medio':'fuerte');cuándo+=ms});return true;
  });

  // 6 · Compartir con la hoja del teléfono. La imagen (Blob o File) se escribe antes en la caché, que es de donde la lee.
  // true si se comparte y false si se cierra la hoja; hoja() además avisa de los fallos, que es lo que espera la web.
  const base64=imagen=>new Promise((sí,no)=>{const lector=new FileReader();lector.onload=()=>sí(lector.result.split(',')[1]);lector.onerror=()=>no(lector.error);lector.readAsDataURL(imagen)});
  async function hoja({titulo,texto,url,imagen}={}){
    const datos={...(titulo&&{title:titulo}),...(texto&&{text:texto}),...(url&&{url:new URL(url,WEB).href})};
    if(imagen)datos.files=[(await P.Filesystem.writeFile({path:'Faraday.'+(imagen.type==='image/jpeg'?'jpg':'png'),data:await base64(imagen),directory:'CACHE'})).uri];
    try{await P.Share.share(datos);return true}
    catch(error){if(/cancel|in progress/i.test(error?.message))return false;throw error} // «In progress»: dos toques seguidos.
  }
  // Todo el juego comparte con navigator.share: acaba en la misma hoja, con los mismos avisos que en Safari.
  if(P.Share&&P.Filesystem){
    poder('canShare',datos=>!!datos&&(datos.files?datos.files.length===1&&/^image\//.test(datos.files[0].type):!!(datos.text||datos.url||datos.title)));
    poder('share',async({title,text,url,files}={})=>{if(!await hoja({titulo:title,texto:text,url,imagen:files?.[0]}))throw new DOMException('Share canceled','AbortError')});
  }

  // 7 · Avisos. Cuáles y cuándo lo decide avisos.js; aquí se atiende al que se toca, porque puede ser lo que abre la app y llega
  // antes que los demás scripts: entonces se deja en la dirección. Con otra pantalla delante se vuelve a cargar, y con una partida
  // en marcha espera a que acabe, como los enlaces. La invitación de amistad que estuviera a la vista (social.js) no sale encima.
  oír('LocalNotifications','localNotificationActionPerformed',({notification}={})=>{
    const {tipo}=notification?.extra||{},reto=!tipo||tipo==='reto'||tipo==='racha';
    if(!window.Avisos){if(tipo)history.replaceState(null,'','/?aviso='+encodeURIComponent(tipo));return}
    if(!veo('body.modal-open,dialog[open]')){window.Avisos.ir(tipo);return}
    if(reto&&enPartida())return;
    try{sessionStorage.removeItem('faraday:amigo')}catch{}
    abrir(tipo?'/?aviso='+encodeURIComponent(tipo):'/');
  });
  // Los que manda el servidor (amigos y duelos; @capacitor/push-notifications, cuando esté instalado). Un reto abre su duelo.
  oír('PushNotifications','pushNotificationActionPerformed',({notification}={})=>{
    const {tipo,url}=notification?.data||{},duelo=/^\/\?duelo=[A-Z2-9]{6}$/.test(url||'');
    if(!duelo&&!['duelo','amistad','superado'].includes(tipo))return;
    try{sessionStorage.removeItem('faraday:amigo')}catch{}
    abrir(duelo?url:'/?aviso='+tipo);
  });

  // 8 · Hora y batería en claro sobre las pantallas oscuras y las que oscurecen mucho lo de detrás. Una pantalla nueva
  // puede pedirlo con el atributo data-oscura.
  const OSCURAS='.ascension-dialog[open],.archivo-vivo[open],.chest-stage,.dg-av-immersive,.lightbox,.medal-stage,.pase-reveal,.lobby-sheet[open],.guia-capa[open],.guia-panel[open],.market-sheet:not([hidden]),[data-oscura]:not([hidden])';
  let espera=0,última='';
  function barra(){
    if(!P.SystemBars||espera)return;
    espera=setTimeout(()=>{espera=0;const style=document.querySelector(OSCURAS)?'DARK':'LIGHT';if(style!==última)callar(P.SystemBars.setStyle({style:última=style}))},120);
  }
})();
