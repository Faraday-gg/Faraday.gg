// Pantallas propias de la aplicación de iOS: la recarga (seguir jugando sin anuncios), los avisos
// de conexión y la vibración. Solo lo carga la copia de index.html que se empaqueta en la app
// (scripts/ios/preparar-web.mjs) y es su último script: la web no lo pide nunca.
// Lo que hace el teléfono (vibrar, saber si hay red) está en app-ios.js; aquí, lo que se ve. Los avisos que se
// programan son de avisos.js.
(()=>{
  const App=window.FaradayApp;if(!App)return;
  const t=window.I18n?.de('app-ios-pantallas')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const caja=(etiqueta,clase,html)=>{const uno=document.createElement(etiqueta);uno.className=clase;uno.innerHTML=html;return uno};

  // 1 · La recarga. Ocupa en la app el sitio de los anuncios de la web, con el contrato de ads.js: Ads.rewarded() da una
  // promesa que vale true si se espera entera y false si se cierra antes. Los segundos los manda el servidor (15 la
  // primera de cada modalidad y día, 60 las siguientes) y los comprueba al cobrar el recibo. El diálogo lleva también la
  // clase «ad-dialog»: es la que miran app.js (para el reloj de la pregunta) y duel.js (para Escape).
  // Cerrar con la X una recarga ya completa no la pierde (alCerrar): la pista se enseña y la partida queda esperando
  // (false, y continuations.js guarda el recibo).
  const SEGUNDOS=15;
  let recarga=null,espera=null,reloj=0,despierta=null,alCerrar=false;
  function montar(){
    if(recarga)return recarga;
    recarga=caja('dialog','ad-dialog recarga',`<button type="button" class="recarga-cerrar" data-recarga-cerrar aria-label="${t('Cerrar sin recargar')}"><i class="icon-x" aria-hidden="true"></i></button>
<div class="recarga-pila" aria-hidden="true"><span class="recarga-rayo"><i></i></span></div>
<h2 id="recarga-titulo" tabindex="-1" autofocus></h2>
<p class="recarga-nota" id="recarga-nota"></p>
<div class="recarga-pie"><p class="recarga-cifra" aria-hidden="true"><b></b> s</p><button type="button" class="game-primary ad-done" hidden></button></div>
<p class="sr-only" role="status"></p>`);
    recarga.setAttribute('aria-labelledby','recarga-titulo');recarga.setAttribute('aria-describedby','recarga-nota');
    document.body.append(recarga);
    recarga.addEventListener('keydown',evento=>{if(evento.key==='Escape')evento.stopPropagation()}); // Que Escape cierre la recarga, no el juego.
    recarga.addEventListener('cancel',()=>acabar(alCerrar));
    recarga.addEventListener('click',({target})=>{if(target.closest('[data-recarga-cerrar]'))acabar(alCerrar);else if(target.closest('.ad-done')&&!recarga.querySelector('.ad-done').hidden)acabar(true)});
    return recarga;
  }
  function acabar(entera){
    clearInterval(reloj);reloj=0;despierta?.release?.().catch(()=>{});despierta=null;
    if(recarga?.open)recarga.close();
    const resolver=espera;espera=null;resolver?.(entera);
  }
  function rewarded({kind='pista',seconds,doneLabel,alCompletar}={}){
    if(kind==='pista'&&window.Progress?.plus?.())return Promise.resolve(true); // Como en la web: con la suscripción no se espera.
    if(espera)return Promise.resolve(false);
    const d=montar(),ver=busca=>d.querySelector(busca),partida=kind==='tendencias'||kind==='continuation',listo=ver('.ad-done'),dicho=ver('[role=status]');
    const total=(Number.isFinite(seconds)&&seconds>0?seconds:SEGUNDOS)*1000,desde=Date.now();
    let quedan=0,leído=0;
    alCerrar=false;ver('[data-recarga-cerrar]').setAttribute('aria-label',t('Cerrar sin recargar'));
    d.classList.remove('is-lista');ver('h2').textContent=t('Recargando…');
    ver('.recarga-nota').textContent=partida?t('Se enciende tu partida al llegar arriba. Si cierras antes, no cuenta.'):t('Se enciende tu pista al llegar arriba. Si cierras antes, no cuenta.');
    listo.textContent=doneLabel||(partida?t('Jugar la partida extra →'):t('Ver la pista →'));listo.hidden=true;ver('.recarga-cifra').hidden=false;dicho.textContent='';
    const paso=()=>{
      const falta=Math.max(0,total-(Date.now()-desde)),ahora=Math.ceil(falta/1000);
      ver('.recarga-pila').style.setProperty('--p',String(1-falta/total));
      if(falta>0){
        if(ahora!==quedan){quedan=ahora;ver('.recarga-cifra b').textContent=ahora}
        // El lector de pantalla no canta cada segundo: al empezar, cada veinte y a falta de cinco.
        const tramo=ahora<=5?5:Math.ceil(ahora/20)*20;if(tramo!==leído){leído=tramo;dicho.textContent=ahora===1?t('Quedan 1 segundos'):t`Quedan ${ahora} segundos`}
        return;
      }
      clearInterval(reloj);reloj=0;d.classList.add('is-lista');alCompletar?.(); // Ya está ganado: quien lo pide lo apunta aquí.
      alCerrar=!partida;ver('[data-recarga-cerrar]').setAttribute('aria-label',partida?t('Cerrar y jugar luego'):t('Cerrar y ver la pista'));
      ver('h2').textContent=t('¡Recarga completa!');ver('.recarga-nota').textContent=partida?t('Tu partida ya tiene corriente. Si cierras, te espera.'):t('Tu pista ya tiene corriente.');
      // El foco va al título y no al botón: así el lector lo dice y el botón no sale con el cerco del teclado.
      // Si el título ya tenía el foco (lo normal), enfocarlo otra vez no dice nada: lo dice la región viva.
      const titulo=ver('h2'),enfocado=document.activeElement===titulo;
      dicho.textContent=enfocado?t('¡Recarga completa!'):'';ver('.recarga-cifra').hidden=true;listo.hidden=false;if(!enfocado)titulo.focus({preventScroll:true});App.vibrar?.('suave');
    };
    // La hora manda, no los latidos: si se sale de la app y se vuelve, cuenta lo que ha pasado (y así lo mira el servidor).
    reloj=setInterval(paso,250);d.showModal();paso();
    // Un minuto sin tocar la pantalla basta para que se apague; si el teléfono no deja evitarlo, no pasa nada.
    navigator.wakeLock?.request?.('screen').then(uno=>{if(reloj)despierta=uno;else uno.release()}).catch(()=>{});
    return new Promise(resolver=>{espera=resolver});
  }
  window.Ads={rewarded,SECONDS:SEGUNDOS,simulated:false};

  // 2 · Lo que contesta el servidor. Sus avisos son los de la web y hablan de anuncios; se enseñan tal cual, así que aquí
  // se dicen con las palabras de la app. En el mercado, un «anuncio» es otra cosa, algo que alguien ha puesto en venta: ahí se
  // dice «lote» («oferta» ya es la de quien quiere comprar).
  const ARTÍCULOS={un:'una',el:'la',ese:'esa',este:'esta',otro:'otra',los:'las',del:'de la',al:'a la'};
  const femenino=palabra=>palabra[0]===palabra[0].toLowerCase()?ARTÍCULOS[palabra]:ARTÍCULOS[palabra.toLowerCase()].replace(/^./,letra=>letra.toUpperCase());
  // En inglés solo hay que cambiar «ad»: lo del mercado se llama «listing», que no se confunde con la publicidad.
  const ENGLISH=window.I18n?.idioma==='en';
  function sinAds(texto){
    return texto.replace('check the options to keep playing','recharge to keep playing') // duelos.mjs
      .replace(/\b(?:test|simulated) (?=ads?\b)/gi,'').replace(/\b(a)n (?=ad\b)/gi,'$1 ').replace(/\bad(s?)\b/g,'recharge$1').replace(/\bAd(s?)\b/g,'Recharge$1');
  }
  function sinAnuncios(texto,mercado=false){
    if(ENGLISH)return mercado?texto:sinAds(texto);
    if(mercado)return texto.replace(/está anunciad[oa]\b/g,'está en venta').replace(/\banunciar\b/g,'poner en venta').replace(/anuncio/g,'lote').replace(/Anuncio/g,'Lote');
    return texto.replace('puedes consultar las opciones para seguir jugando','puedes recargar y seguir jugando') // duelos.mjs
      .replace(/(anuncios?) de prueba\b/gi,'$1').replace(/\b(un|el|ese|este|otro|los|del|al) (?=anuncio)/gi,(_,artículo)=>femenino(artículo)+' ')
      .replace(/(anuncios?) no válido(s?)\b/gi,'$1 no válida$2').replace(/anuncio/g,'recarga').replace(/Anuncio/g,'Recarga');
  }

  // 3 · Sin conexión. El reto del día se juega entero sin red. Lo respondido queda en el teléfono y la web solo lo manda al
  // pintar un resultado: si entonces falla, se apunta el día y al volver la red se envía con lo que ya tiene la web para
  // subir días (uploadLocalDays, community.js). Igual con la identidad del jugador, si la app arrancó sin red.
  const POR_ENVIAR='faraday:app:por-enviar';
  let conJugador=false,enviando=false,avisado=false,plazo=0;
  const apuntados=()=>{try{const lista=JSON.parse(localStorage.getItem(POR_ENVIAR)||'[]');return Array.isArray(lista)?lista:[]}catch{return []}};
  const apuntar=lista=>{try{if(lista.length)localStorage.setItem(POR_ENVIAR,JSON.stringify(lista));else localStorage.removeItem(POR_ENVIAR)}catch{}};
  function fallo(ruta,cuerpo){
    if(ruta!=='/api/answers')return;
    try{
      const {question}=JSON.parse(cuerpo),día=DAYS.find(uno=>uno.questions.some(una=>una.id===question));
      if(día&&!apuntados().includes(día.id))apuntar([...apuntados(),día.id]);
    }catch{}
  }
  async function enviar(){
    if(enviando||App.conectada===false)return;enviando=true;
    try{
      await playerReady;
      if(!conJugador)await syncPlayer();
      if(!conJugador)return;
      const días=apuntados();
      if(días.length){
        apuntar([]);playerId(); // Lo que vuelva a fallar se apunta otra vez.
        await uploadLocalDays(Object.fromEntries(DAYS.filter(uno=>!días.includes(uno.id)).map(uno=>[uno.id,true])));
        // Con el resumen de ese día delante, la comparación que no se pudo pedir.
        if(días.includes(activeDay?.id)&&document.getElementById('daily-score-chart'))loadDailyDistribution(activeDay,getGuesses(activeDay));
      }
      document.dispatchEvent(new CustomEvent('faraday:enviado')); // progress.js cobra lo pendiente.
    }catch{}finally{enviando=false}
  }
  const pedir=window.fetch;
  window.fetch=async(recurso,opciones)=>{
    const ruta=typeof recurso==='string'&&recurso.startsWith('/api/')?recurso.split('?')[0]:'';
    if(!ruta)return pedir(recurso,opciones);
    let respuesta;try{respuesta=await pedir(recurso,opciones)}catch(error){fallo(ruta,opciones?.body);throw error}
    if(respuesta.status>=500)fallo(ruta,opciones?.body);
    if(respuesta.ok){if(ruta==='/api/jugador')conJugador=true;return respuesta}
    const texto=await respuesta.text(),{status,headers}=respuesta;
    return new Response((ENGLISH?/\bads?\b|check the options/i:/anunci|consultar las opciones/i).test(texto)?sinAnuncios(texto,ruta==='/api/progreso'):texto||null,{status,headers});
  };
  function conexión(hay){
    clearTimeout(plazo);
    if(hay){if(avisado)showToast(t('Vuelve la corriente: ya hay conexión.'));avisado=false;enviar();return}
    // Un corte de un instante (el ascensor, cambiar de wifi a datos) no se cuenta.
    plazo=setTimeout(()=>{
      if(window.Duel?.live?.())return; // El duelo ya lo dice en su cabecera, y ahí no hay reto que valga.
      // Lo del reto solo se dice en la portada o dentro de él: en otra partida no ayuda.
      const reto=typeof currentDay!=='undefined'&&currentDay&&getGuesses(currentDay).length<3&&!document.querySelector('dialog[open],#duel-shell:not([hidden])');
      avisado=true;showToast(reto?t('Sin conexión. El reto de hoy se puede jugar igual.'):t('Sin conexión. Lo jugado está guardado.'),4000);
    },1500);
  }
  document.addEventListener('faraday:red',({detail})=>conexión(detail.conectada));
  document.addEventListener('faraday:app',({detail})=>{if(detail.activa)enviar()});
  // Al salir de la cuenta, community.js borra los días de este teléfono: no queda nada que mandar.
  document.addEventListener('faraday:cuenta',({detail})=>{if(detail.available)conJugador=true;else if(!detail.account)apuntar([])});
  if(App.conectada===false)conexión(false);else enviar();

  // 4 · Vibración, solo donde dice algo. Al mandar una respuesta, un toque; el acierto y el desmayo ya los ponen
  // reactions.js, y los cofres, chest-open.js (navigator.vibrate, que app-ios.js hace con el motor del iPhone).
  document.addEventListener('submit',({target})=>{if(target.matches?.('#guess-form,#duel-form,#ascension-form,.av-year-form'))App.vibrar?.('suave')},true);
  document.addEventListener('click',({target})=>{if(target.closest?.('#trends-dialog [data-trends-reveal]'))App.vibrar?.('suave')},true);
  document.addEventListener('faraday:view',({detail})=>{
    if(detail.view!=='result'||!detail.fresh)return;
    const {id}=Celebrations.tierOf(detail.factor),tipo={cerca:'medio',lejos:'suave'}[id];
    if(tipo)setTimeout(()=>App.vibrar?.(tipo),detail.settle||260);
  });
  document.addEventListener('faraday:nivel',()=>setTimeout(()=>App.vibrar?.('bien'),500));

  // 5 · Estilos de todo lo anterior.
  const ESTILO=`
.recarga{width:min(330px,calc(100% - 32px));padding:26px 22px 22px;border-radius:30px;background:var(--ink);color:var(--paper);box-shadow:0 0 0 1px #ffffff1c,0 30px 70px -20px #000b}
.recarga-cerrar{position:absolute;top:10px;right:10px;display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:50%;background:transparent;color:#fffdf7b0}
.recarga-cerrar:active{background:#ffffff1a}
.recarga-pila{position:relative;width:132px;margin:10px auto 16px}
.recarga-pila::before{content:"";position:absolute;inset:-14px;border-radius:50%;background:radial-gradient(#ffdb7040,#ffdb7000 68%);opacity:calc(.25 + .75*var(--p,0));transition:opacity .25s linear}
.recarga-rayo{--rayo:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='4 1.4 15.4 21.2'%3E%3Cpath d='M13.6 2 4.8 13.4h5.9L9.4 22l9.2-12h-6.2z' stroke='%23000' stroke-width='1.1' stroke-linejoin='round'/%3E%3C/svg%3E") center/contain no-repeat;position:relative;display:block;height:150px;overflow:hidden;background:#ffffff21;-webkit-mask:var(--rayo);mask:var(--rayo)}
.recarga-rayo i{position:absolute;inset:0;background:linear-gradient(#fff 0,#fff3c4 5px,#ffdb70 22px,#ffbf2e);transform:translateY(calc((1 - var(--p,0))*100%));transition:transform .25s linear}
.recarga h2{margin:0;font:700 24px/1.15 var(--display);letter-spacing:-.03em;outline:0}
.recarga-nota{min-height:2.9em;margin:8px auto 14px;max-width:26ch;font-size:14px;line-height:1.45;color:#fffdf7c4;text-wrap:balance}
.recarga-pie{display:grid;place-items:center;min-height:52px}
.recarga-cifra{margin:0;font:700 20px/1 var(--display);color:#fffdf7c4}
.recarga-cifra b{font-size:44px;letter-spacing:-.04em;color:var(--yellow);font-variant-numeric:tabular-nums}
.recarga-cifra[hidden]{display:none}
.recarga .ad-done,.recarga .ad-done:hover{width:100%;min-height:52px;margin:0;border-color:var(--yellow);background:var(--yellow);color:var(--ink)}
.recarga.is-lista .recarga-pila{animation:recarga-lista .5s cubic-bezier(.2,1.6,.4,1)}
@keyframes recarga-lista{40%{transform:scale(1.09)}}
@media(prefers-reduced-motion:reduce){.recarga[open],.recarga.is-lista .recarga-pila{animation:none}.recarga-rayo i,.recarga-pila::before{transition:none}}
@media(max-height:600px){.recarga-rayo{height:112px}.recarga-pila{margin-bottom:10px}}
`;
  document.head.append(Object.assign(document.createElement('style'),{textContent:ESTILO}));

  window.FaradayPantallas={sinAnuncios}; // Para tests/app-pantallas.test.mjs.
})();
