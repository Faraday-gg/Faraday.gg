// Pantallas propias de la aplicación de iOS: la recarga (seguir jugando sin anuncios), el recordatorio diario, los avisos
// de conexión y la vibración. Solo lo carga la copia de index.html que se empaqueta en la app
// (scripts/ios/preparar-web.mjs) y es su último script: la web no lo pide nunca.
// Lo que hace el teléfono (vibrar, programar avisos, saber si hay red) está en app-ios.js; aquí, lo que se ve.
(()=>{
  const App=window.FaradayApp;if(!App)return;
  const caja=(etiqueta,clase,html)=>{const uno=document.createElement(etiqueta);uno.className=clase;uno.innerHTML=html;return uno};
  const RAYO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.6 2 4.8 13.4h5.9L9.4 22l9.2-12h-6.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  const CAMPANA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V10.5a6 6 0 0 1 12 0V16l1.6 2H4.4z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg>';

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
    recarga=caja('dialog','ad-dialog recarga',`<button type="button" class="recarga-cerrar" data-recarga-cerrar aria-label="Cerrar sin recargar"><i class="icon-x" aria-hidden="true"></i></button>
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
    const total=(Number.isFinite(seconds)&&seconds>0?seconds:SEGUNDOS)*1000,desde=Date.now(),premio=partida?'tu partida':'tu pista';
    let quedan=0,leído=0;
    alCerrar=false;ver('[data-recarga-cerrar]').setAttribute('aria-label','Cerrar sin recargar');
    d.classList.remove('is-lista');ver('h2').textContent='Recargando…';
    ver('.recarga-nota').textContent=`Se enciende ${premio} al llegar arriba. Si cierras antes, no cuenta.`;
    listo.textContent=doneLabel||(partida?'Jugar la partida extra →':'Ver la pista →');listo.hidden=true;ver('.recarga-cifra').hidden=false;dicho.textContent='';
    const paso=()=>{
      const falta=Math.max(0,total-(Date.now()-desde)),ahora=Math.ceil(falta/1000);
      ver('.recarga-pila').style.setProperty('--p',String(1-falta/total));
      if(falta>0){
        if(ahora!==quedan){quedan=ahora;ver('.recarga-cifra b').textContent=ahora}
        // El lector de pantalla no canta cada segundo: al empezar, cada veinte y a falta de cinco.
        const tramo=ahora<=5?5:Math.ceil(ahora/20)*20;if(tramo!==leído){leído=tramo;dicho.textContent=`Quedan ${ahora} segundos`}
        return;
      }
      clearInterval(reloj);reloj=0;d.classList.add('is-lista');alCompletar?.(); // Ya está ganado: quien lo pide lo apunta aquí.
      alCerrar=!partida;ver('[data-recarga-cerrar]').setAttribute('aria-label',partida?'Cerrar y jugar luego':'Cerrar y ver la pista');
      ver('h2').textContent='¡Recarga completa!';ver('.recarga-nota').textContent=partida?'Tu partida ya tiene corriente. Si cierras, te espera.':'Tu pista ya tiene corriente.';
      // El foco va al título y no al botón: así el lector lo dice y el botón no sale con el cerco del teclado.
      // Si el título ya tenía el foco (lo normal), enfocarlo otra vez no dice nada: lo dice la región viva.
      const titulo=ver('h2'),enfocado=document.activeElement===titulo;
      dicho.textContent=enfocado?'¡Recarga completa!':'';ver('.recarga-cifra').hidden=true;listo.hidden=false;if(!enfocado)titulo.focus({preventScroll:true});App.vibrar?.('suave');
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
  function sinAnuncios(texto,mercado=false){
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
    return new Response(/anunci|consultar las opciones/i.test(texto)?sinAnuncios(texto,ruta==='/api/progreso'):texto||null,{status,headers});
  };
  function conexión(hay){
    clearTimeout(plazo);
    if(hay){if(avisado)showToast('Vuelve la corriente: ya hay conexión.');avisado=false;enviar();return}
    // Un corte de un instante (el ascensor, cambiar de wifi a datos) no se cuenta.
    plazo=setTimeout(()=>{
      if(window.Duel?.live?.())return; // El duelo ya lo dice en su cabecera, y ahí no hay reto que valga.
      // Lo del reto solo se dice en la portada o dentro de él: en otra partida no ayuda.
      const reto=typeof currentDay!=='undefined'&&currentDay&&getGuesses(currentDay).length<3&&!document.querySelector('dialog[open],#duel-shell:not([hidden])');
      avisado=true;showToast(reto?'Sin conexión. El reto de hoy se puede jugar igual.':'Sin conexión. Lo jugado está guardado.',4000);
    },1500);
  }
  document.addEventListener('faraday:red',({detail})=>conexión(detail.conectada));
  document.addEventListener('faraday:app',({detail})=>{if(detail.activa)enviar()});
  // Al salir de la cuenta, community.js borra los días de este teléfono: no queda nada que mandar.
  document.addEventListener('faraday:cuenta',({detail})=>{if(detail.available)conJugador=true;else if(!detail.account)apuntar([])});
  if(App.conectada===false)conexión(false);else enviar();

  // 4 · Recordatorio diario. El permiso solo se pide al tocar «Avísame» o el interruptor del menú. La invitación sale al
  // terminar el reto de hoy; quien dice que no, no la vuelve a ver (le queda el interruptor).
  const aviso=App.recordatorio,VISTO='faraday:app:recordatorio';
  const enHora=({hora,minuto})=>`${hora}:${String(minuto).padStart(2,'0')}`,recuerda=()=>{try{return localStorage.getItem(VISTO)}catch{return 'no'}},olvida=()=>{try{localStorage.setItem(VISTO,'no')}catch{}};
  const SIN_PERMISO='Faraday no puede avisarte. Activa sus avisos en Ajustes › Notificaciones › Faraday.';
  // Un reto aún sin jugar es lo único que se recuerda: app-ios.js se salta el aviso del día ya jugado.
  const PROMESA=puesto=>`Te avisaré a las ${enHora(puesto)} si aún no has jugado el reto.`;
  async function invitar(){
    if(!aviso||recuerda()==='no')return;
    const estado=await aviso.estado(),extra=document.getElementById('summary-extra');
    if(estado.puesto||estado.permiso==='denied'||!extra||extra.querySelector('.app-aviso')||activeDay?.id!==todayKey)return;
    const tarjeta=caja('section','sum-card app-aviso',`<span class="app-aviso-icono">${CAMPANA}</span><div class="app-aviso-texto"><h3>¿Te aviso mañana cuando haya reto nuevo?</h3><p role="status">Un aviso al día, a las ${enHora(estado)}, y solo si aún no has jugado.</p></div>
<div class="app-aviso-botones"><button type="button" class="sum-dark" data-aviso="si">Avísame</button><button type="button" class="sum-link" data-aviso="no">Ahora no</button></div>`);
    tarjeta.addEventListener('click',async({target})=>{
      const elige=target.closest('[data-aviso]')?.dataset.aviso;if(!elige)return;
      olvida();if(elige==='no'){tarjeta.remove();return}
      const botones=tarjeta.querySelector('.app-aviso-botones');botones.inert=true;
      const puesto=await aviso.poner({hora:estado.hora,minuto:estado.minuto});botones.remove();
      tarjeta.querySelector('h3').textContent=puesto?'Hecho':'Las notificaciones están apagadas';
      tarjeta.querySelector('p').textContent=puesto?`${PROMESA(estado)} La hora se cambia en el menú.`:SIN_PERMISO;
      if(puesto)App.vibrar?.('suave');pintarMenú();
    });
    extra.prepend(tarjeta);
  }
  document.addEventListener('faraday:view',({detail})=>{if(detail.view==='summary'&&detail.mode!=='archive'&&!activeDay?.practice)invitar().catch(()=>{})});

  let fila=null;
  async function pintarMenú(nota){
    if(!fila)return;
    const estado=await aviso.estado(),interruptor=fila.querySelector('[role=switch]'),hora=fila.querySelector('input');
    interruptor.setAttribute('aria-checked',estado.puesto);fila.querySelector('.app-hora').hidden=!estado.puesto;
    if(document.activeElement!==hora)hora.value=enHora(estado).padStart(5,'0');
    fila.querySelector('[role=status]').textContent=nota??(estado.puesto?PROMESA(estado):'');
  }
  const listaTú=aviso&&[...document.querySelectorAll('#menu-drawer .menu-list')].at(-1);
  if(listaTú){
    fila=caja('li','app-recordatorio',`<button type="button" class="menu-link" role="switch" aria-checked="false" data-tone="coral"><span class="menu-ico" aria-hidden="true">${CAMPANA}</span><span class="menu-text"><b>Recordatorio diario</b><small>Te avisa si te falta el reto</small></span><span class="app-interruptor" aria-hidden="true"><i>${RAYO}</i></span></button>
<label class="app-hora" hidden><span>Hora del aviso</span><input type="time" required></label><p class="app-nota" role="status"></p>`);
    listaTú.append(fila);
    const interruptor=fila.querySelector('[role=switch]'),hora=fila.querySelector('input');let calma=0;
    interruptor.addEventListener('click',async()=>{
      if(fila.inert)return;fila.inert=true;
      try{
        const estado=await aviso.estado();olvida();
        if(estado.puesto){await aviso.quitar();await pintarMenú('Recordatorio quitado.')}
        else if(await aviso.poner({hora:estado.hora,minuto:estado.minuto})){App.vibrar?.('suave');await pintarMenú()}
        else await pintarMenú(SIN_PERMISO);
      }finally{fila.inert=false;interruptor.focus({preventScroll:true})}
    });
    // La rueda de la hora avisa en cada parada: se espera a que se quede quieta.
    hora.addEventListener('input',()=>{clearTimeout(calma);calma=setTimeout(async()=>{
      const [h,m]=hora.value.split(':').map(Number);if(!Number.isInteger(h)||!Number.isInteger(m))return;
      await pintarMenú(await aviso.poner({hora:h,minuto:m})?undefined:SIN_PERMISO);
    },600)});
    hora.addEventListener('blur',()=>{if(!hora.value)pintarMenú()});
    pintarMenú();
    document.addEventListener('faraday:app',({detail})=>{if(detail.activa)pintarMenú()}); // Puede venir de Ajustes.
  }

  // 5 · Vibración, solo donde dice algo. Al mandar una respuesta, un toque; el acierto y el desmayo ya los ponen
  // reactions.js, y los cofres, chest-open.js (navigator.vibrate, que app-ios.js hace con el motor del iPhone).
  document.addEventListener('submit',({target})=>{if(target.matches?.('#guess-form,#duel-form,#ascension-form,.av-year-form'))App.vibrar?.('suave')},true);
  document.addEventListener('click',({target})=>{if(target.closest?.('#trends-dialog [data-trends-reveal]'))App.vibrar?.('suave')},true);
  document.addEventListener('faraday:view',({detail})=>{
    if(detail.view!=='result'||!detail.fresh)return;
    const {id}=Celebrations.tierOf(detail.factor),tipo={cerca:'medio',lejos:'suave'}[id];
    if(tipo)setTimeout(()=>App.vibrar?.(tipo),detail.settle||260);
  });
  document.addEventListener('faraday:nivel',()=>setTimeout(()=>App.vibrar?.('bien'),500));

  // 6 · Estilos de todo lo anterior.
  document.head.append(Object.assign(document.createElement('style'),{textContent:`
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
.app-aviso{display:grid;grid-template-columns:44px 1fr;gap:12px 14px;align-items:center;text-align:left}
.app-aviso-icono{display:grid;place-items:center;width:44px;height:44px;border-radius:14px;background:var(--yellow)}
.app-aviso-icono svg{width:24px;height:24px}
.app-aviso h3{margin:0;font:700 17px/1.25 var(--display);letter-spacing:-.02em;text-wrap:balance}
.app-aviso p{margin:4px 0 0;font-size:13px;line-height:1.45;color:var(--muted)}
.app-aviso-botones{grid-column:1/-1;display:flex;align-items:center;gap:8px}
.app-aviso-botones .sum-dark{flex:1}
.app-aviso-botones .sum-link{min-height:46px;padding:0 16px}
.app-interruptor{flex:none;width:52px;height:32px;margin-left:auto;padding:3px;border-radius:99px;background:#20263029;transition:background .2s}
.app-interruptor i{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--paper);color:#20263066;box-shadow:0 1px 3px #20263040;transition:transform .2s,color .2s}
.app-interruptor svg{width:15px;height:15px}
[aria-checked=true]>.app-interruptor{background:var(--ink)}
[aria-checked=true]>.app-interruptor i{transform:translateX(20px);background:var(--yellow);color:var(--ink)}
.app-hora{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:2px 10px 6px 60px;font-size:14px;font-weight:600}
.app-hora[hidden],.app-nota:empty{display:none}
.app-hora input{flex:none;width:104px;min-width:0;height:44px;margin:0;padding:0 10px;border:1.5px solid var(--line);border-radius:12px;background:var(--cream);color:var(--ink);font:700 16px var(--font);text-align:center}
.app-nota{margin:0;padding:0 10px 10px 60px;font-size:12.5px;line-height:1.45;color:var(--muted)}
@media(prefers-reduced-motion:reduce){.recarga[open],.recarga.is-lista .recarga-pila{animation:none}.recarga-rayo i,.recarga-pila::before,.app-interruptor,.app-interruptor i{transition:none}}
@media(max-height:600px){.recarga-rayo{height:112px}.recarga-pila{margin-bottom:10px}}
`}));

  window.FaradayPantallas={sinAnuncios}; // Para tests/app-pantallas.test.mjs.
})();
