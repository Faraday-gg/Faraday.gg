// Continuación común: cada anuncio desbloquea una partida; el servidor lleva el contador diario.
(()=>{
  const handlers=new Map(),states=new Map(),loading=new Set();
  const labels={daily:'otro reto de tres preguntas',trends:'otras tres gráficas',duel:'otro duelo',duel3:'otro duelo de tres',ranked:'otra clasificatoria',practice:'otra partida de práctica',ascension:'otra ascensión','archivo-vivo':'con otras tres fotos'};
  let busy=false;
  // Lo que se dice de los anuncios. La app de iOS no los tiene: en su sitio se espera una recarga (app-ios-pantallas.js), con
  // los mismos recibos y tiempos. limit: la política de lib/continuaciones.mjs.
  const ADS=window.FaradayApp?.anuncios===false?null:{down:()=>'Los anuncios para continuar no están disponibles ahora.',title:'También puedes seguir gratis',watch:'Ver anuncio de prueba ·',other:'otro anuncio',plus:'Plus activo · sin anuncios.',limit:'Sin límite de anuncios. El primero de hoy en esta modalidad dura 15&nbsp;s; los siguientes, 60&nbsp;s.',note:'<small>Duración de prueba. Con anuncios reales, la duración y la recompensa las confirma el proveedor.</small>',saved:'El anuncio ya visto cuenta.'};
  const say=ADS||{down:()=>window.FaradayApp.conectada===false?'Para seguir jugando hace falta conexión.':'No se ha podido comprobar si puedes seguir jugando.',title:'Recarga y sigue jugando',watch:'Recargar',
    other:'otra recarga',plus:'Sin esperas.',limit:'Todas las veces que quieras. La primera recarga de hoy en esta modalidad dura 15&nbsp;s; las siguientes, 60&nbsp;s.',note:'',saved:'Tu recarga está guardada.'};
  const offline='Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.';
  // Una espera cumplida no se pierde por la red ni por cerrar con la X: su recibo {date,ticket,until} se queda en el
  // navegador hasta que el servidor lo cobra o lo rechaza, y vale todo el día. until es cuándo queda cumplida. La web lo
  // apunta al acabar el anuncio; la app, al empezar, porque la recarga sigue contando aunque iOS cierre la app a mitad.
  const KEPT='faraday:recibos',CREDITS=['duel','duel3','ranked','practice']; // Los recibos de duelo suman al cupo: no dejan una partida abierta.
  let memory={};
  const receipts=()=>{try{return JSON.parse(localStorage.getItem(KEPT))||{}}catch{return memory}};
  function keep(mode,receipt){memory={...receipts(),[mode]:receipt};try{localStorage.setItem(KEPT,JSON.stringify(memory))}catch{}}
  const kept=mode=>{const one=receipts()[mode];return one&&one.date>=todayKey?one:null};
  const done=mode=>{const one=kept(mode);return one&&one.until<=Date.now()?one:null};
  const charge=(mode,{date,ticket})=>request('completar',mode,{date,ticket}).then(()=>keep(mode),error=>{if(error.status<500)keep(mode);throw error});
  const text=value=>escapeHtml(String(value));
  async function request(action,mode,extra={}){
    await playerReady;
    const response=await fetch('/api/continuacion',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',
      body:JSON.stringify({action,mode,...extra}),signal:AbortSignal.timeout(12000)}).catch(()=>{throw Object.assign(Error(offline),{cut:true})});
    const data=await response.json();if(!response.ok)throw Object.assign(Error(data.error||'No se pudo continuar.'),{status:response.status});return data;
  }
  function paint(slot,state){
    const mode=slot.dataset.continueSlot,label=labels[mode]||'otra partida',paid=done(mode);
    const key=JSON.stringify({state,busy,paid});if(slot.dataset.continueKey===key)return;slot.dataset.continueKey=key;
    const waits='Tu siguiente partida te espera';
    if(state.unavailable){slot.innerHTML=`<section class="continue-offer" aria-label="Continuar jugando"><h4>${paid?waits:'Seguir jugando'}</h4><button class="game-secondary" type="button" data-retry-continue="${text(mode)}">Reintentar</button><p>${paid?say.saved+' ':''}${say.down()}</p></section>`;return}
    const ready=state.id||state.ready||paid&&(CREDITS.includes(mode)||state.waiting===paid.ticket);
    // Archivo Vivo dice cuántas fotos nuevas quedan (state.fresh): no se hace esperar por fotos repetidas sin avisar.
    const again=state.fresh===0,verb=again?'repetir':'jugar',what=again?'tres fotos':label;
    const repeats=again?'Ya has visto todas las fotos: estas tres se repiten. ':state.fresh<3?`${state.fresh===1?'Solo una es nueva: las otras dos ya las has visto.':'Dos son nuevas: la otra ya la has visto.'} `:'';
    slot.innerHTML=`<section class="continue-offer" aria-label="Continuar jugando">
      <h4>${state.plus||state.free||ready?waits:say.title}</h4>
      <button class="game-secondary" type="button" data-watch-continue="${text(mode)}" ${busy?'disabled':''}>${state.free?'Jugar la partida de hoy':ready?'Continuar la partida desbloqueada':`${state.plus?again?'Repetir':'Jugar':`${say.watch} ${state.seconds}&nbsp;s y ${verb}`} ${text(what)}`}</button>
      <p>${state.free?'La primera partida del día es gratis.':ready?`Tu partida ya está desbloqueada, sin ${say.other}.`:repeats+(state.plus?say.plus:say.limit)}</p>
      ${state.plus||state.free?'':say.note}
      </section>`;
  }
  function refresh(){
    for(const slot of document.querySelectorAll('[data-continue-slot]')){
      const mode=slot.dataset.continueSlot;
      const state=states.get(mode);
      if(state?.day===todayKey){paint(slot,state);continue} // Lo consultado ayer ya no vale.
      if(loading.has(mode))continue;loading.add(mode);
      // Sin la clave de lo pintado antes: si la respuesta es la misma, hay que volver a pintarla.
      delete slot.dataset.continueKey;slot.innerHTML='<p class="continue-status" role="status">Consultando la opción de continuar…</p>';
      const got=info=>{states.set(mode,{...info,day:todayKey});refresh()};
      request('estado',mode).then(got,()=>got({unavailable:true})).finally(()=>loading.delete(mode));
    }
  }
  async function play(mode,origin){
    if(busy)return false;
    const handler=handlers.get(mode);if(!handler){showToast('Esta modalidad no está disponible ahora.');return false}
    busy=true;refresh();let offer,granted=false;
    try{
      // Primero, el recibo de una espera ya cumplida. Si el servidor lo rechaza (es de otro día o de otra cuenta), se sigue como si no estuviera.
      const paid=done(mode);
      if(paid)try{await charge(mode,paid);granted=true;if(CREDITS.includes(mode))offer={}}catch(error){if(!(error.status<500))throw error}
      offer??=handler.prepare?await handler.prepare():await request('preparar',mode);
      if(offer.watch){
        // La app pudo cerrarse a mitad de esta misma recarga: solo queda por esperar lo que falte.
        const {date,ticket}=offer,started=kept(mode),seconds=started?.ticket===ticket?Math.max(1,Math.ceil((started.until-Date.now())/1000)):offer.seconds;
        const receipt={date,ticket,until:Date.now()+seconds*1000},noted=ADS&&setTimeout(()=>keep(mode,receipt),seconds*1000);
        if(!ADS)keep(mode,receipt);
        const watched=await window.Ads.rewarded({kind:'continuation',seconds,doneLabel:'Continuar jugando →'});
        clearTimeout(noted);
        // Cerrar con la X cuando ya está completa no la tira. Y solo entonces cuenta como esperada (momentos.js).
        if(watched||Date.now()>=receipt.until){keep(mode,receipt);window.Momentos?.anuncio?.(seconds)}
        else{keep(mode);await request('cancelar',mode,{date,ticket}).catch(()=>{})}
        if(!watched)return false;
        await charge(mode,receipt);granted=true;
      }
      if(origin&&gone(origin))return false;
      await handler.play(offer);return true;
    }catch(error){
      // Las modalidades con su propia petición dejan pasar los fallos del navegador, en inglés: la red caída y la respuesta
      // que no es JSON (SyntaxError).
      const cut=error.cut||error.name==='TimeoutError'||error.name==='TypeError'&&/fetch|network|load failed/i.test(error.message);
      const safe=!(error.status<500)&&(granted||done(mode))?' '+say.saved:'';
      showToast(cut?safe?'Se ha ido la corriente.'+safe:offline:((error.name!=='SyntaxError'&&error.message)||'No se pudo continuar. Inténtalo de nuevo.')+safe);
      return false;
    }finally{busy=false;states.delete(mode);for(const slot of document.querySelectorAll('[data-continue-slot]'))delete slot.dataset.continueKey;refresh()}
  }
  // Tocar «seguir» en un límite: una vez al día sale antes la media pantalla (momentos.js) con las dos salidas, y la gratis
  // hace exactamente lo de siempre. A quien ya tiene algo suyo esperando (la partida gratis del día, una a medias o ya
  // desbloqueada, una espera empezada o cumplida) no se le enseña. quiet: no lo ha pedido tocando este botón (duelos, al
  // quedarse sin cupo), así que si no toca hoja no se sigue solo.
  let asking=false;
  const gone=slot=>!slot.isConnected||!!slot.closest('[hidden]')||!!slot.closest('dialog')&&!slot.closest('dialog').open;
  async function follow(button,quiet=false){
    let slot=button.closest('[data-continue-slot]');const mode=button.dataset.watchContinue,state=states.get(mode);
    if(asking)return;
    const limit=!busy&&state?.day===todayKey&&!(state.unavailable||state.plus||state.free||state.id||state.ready||state.waiting)&&!kept(mode);
    if(limit&&window.Momentos?.limite){
      // Mientras llega el precio o se decide, el resumen puede volver a pintarse (otro hueco igual) o cerrarse: sin él delante
      // no sale la hoja ni empieza un anuncio. Lo que no se ha tocado, además, espera a que no haya nada más encima.
      const here=()=>{if(gone(slot))slot=document.querySelector(`[data-continue-slot="${mode}"]`)||slot;return !gone(slot)};
      const vale=()=>here()&&(!quiet||window.Momentos.libre?.()!==false);
      asking=true;let said=quiet?'cerrar':'gratis';
      try{said=await window.Momentos.limite({modo:mode,gratis:{texto:String(button.textContent||'').trim()},vale,...(quiet?{sinHoja:'cerrar'}:{})})}catch{}finally{asking=false}
      if(said!=='gratis'||!here())return;
    }else if(quiet)return;
    play(mode,slot);
  }
  async function wanted(mode){
    for(let tries=0;states.get(mode)?.day!==todayKey&&tries<40;tries++)await new Promise(done=>setTimeout(done,50));
    refresh(); // El hueco puede ser nuevo y estar aún sin pintar.
    const button=document.querySelector(`[data-continue-slot="${mode}"] [data-watch-continue]`);if(button)follow(button,true);
  }
  function register(mode,play,prepare){handlers.set(mode,{play,prepare})}
  register('daily',async offer=>{
    const day=await request('reto-extra','daily',{date:offer.date,ticket:offer.ticket,id:offer.id});
    openDay({...day,id:'extra-'+day.id,extraId:day.id});
  });
  window.Continuations={register,play,refresh,wanted,answer:(id,index,guess)=>request('responder-extra','daily',{id,index,guess})};
  document.addEventListener('click',event=>{
    const retry=event.target.closest('[data-retry-continue]');if(retry){states.delete(retry.dataset.retryContinue);refresh();return}
    const button=event.target.closest('[data-watch-continue]');if(button)follow(button);
  });
  for(const name of ['faraday:cuenta','faraday:plan'])document.addEventListener(name,()=>{states.clear();refresh()});
  // Al volver la red (la app avisa con faraday:red), lo que no se pudo consultar se consulta otra vez.
  const back=()=>{for(const [mode,state] of states)if(state.unavailable)states.delete(mode);refresh()};
  document.addEventListener('faraday:red',({detail})=>{if(detail.conectada)back()});window.addEventListener?.('online',back);
  document.addEventListener('faraday:cuenta',()=>{if(activeDay?.practice&&!document.getElementById('game-shell').hidden)hideGame()});
  let scheduled=false;
  new MutationObserver(()=>{if(scheduled)return;scheduled=true;Promise.resolve().then(()=>{scheduled=false;refresh()})}).observe(document.documentElement,{childList:true,subtree:true});
  refresh();
})();
