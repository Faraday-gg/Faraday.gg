// El servidor guarda respuestas, reloj y puntos. El navegador muestra el vuelo.
// Cada pregunta pasa por cuatro momentos (data-stage): leer (read), escribir (answer), volar (fly) y llegar (land).
// El premio no se enseña hasta que el avatar llega.
(()=>{
  const t=window.I18n?.de('ascension')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const dialog=document.getElementById('ascension-dialog'),content=document.getElementById('ascension-content'),stage=document.getElementById('ascension-scene');
  if(!dialog||!window.AscensionFlight)return;
  const alert=document.getElementById('ascension-alert'),steps=document.getElementById('ascension-steps'),modeLine=document.getElementById('ascension-mode');
  const dock=document.getElementById('ascension-dock'),input=document.getElementById('ascension-answer'),send=document.getElementById('ascension-submit');
  const clockSlot=document.getElementById('ascension-clock-slot'),alertSlot=alert.parentNode;
  const fmt=new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:0,useGrouping:'always'}).format,esc=value=>escapeHtml(String(value??''));
  const points=n=>n===1?t`${fmt(n)} punto`:t`${fmt(n)} puntos`;
  const metres=document.getElementById('ascension-metres'),zone=document.getElementById('ascension-zone');
  function paintFlight({height,zone:label}){
    const value=fmt(Math.floor(height));
    if(metres.textContent!==value)metres.textContent=value;
    if(zone.textContent!==label)zone.textContent=label;
  }
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),reduced=()=>motion.matches;
  window.PlusOffers?.register('ascension',{
    title:t('Tu próxima aventura empieza en Faraday.'),
    description:window.FaradayApp?.plus===false?'':t('Sigue ascendiendo sin anuncios con Faraday Plus. También puedes continuar gratis viendo un anuncio de prueba.')
  });
  const READ=3000,MATE='faraday:ascension:acompanante';
  let run=null,scene=null,opener=null,token=0,controller=null,pending=false,ticker=0,offset=0,timeoutSent=false,flying=false;
  let replayKey='',syncAfterFlight=false,lastCue=0,warn=null; // warn: avisos hablados del reloj (round-timer.js)
  let askedKey='',paintedKey='',landedAt=0,counter=0,proposal=null;
  // Solo el servidor fija la hora. Cambiar la hora del teléfono durante una pregunta no adelanta el envío.
  const elapsed=()=>window.performance?.now?.()??Date.now(),serverNow=()=>elapsed()+offset;
  const audio=window.AscensionAudio;
  const refs=()=>({date:run.date,game:run.game,round:run.round});
  const viewKey=value=>value?`${value.date}:${value.game}:${value.round}:${value.phase}`:'';
  const tierOf=one=>one.bonusHeight?'million':one.tier?.id||'miss';
  let offline=false; // el aviso a la vista es el de sin conexión: se quita solo en cuanto el servidor vuelve a responder
  // Al escribir, el aviso va en su hueco, justo encima del campo, para que nada se mueva. En el resto, bajo la tarjeta.
  const show=()=>{if(alert.textContent&&run?.phase!=='question')alert.scrollIntoView?.({block:'nearest'})};
  function notice(message,lost=false){
    if(run?.phase==='question'){if(alert.parentNode!==alertSlot)alertSlot.append(alert)}
    else if(alert.previousElementSibling!==content)content.after?.(alert);
    alert.textContent=message||'';offline=lost;show();
  }
  // La respuesta confirmada que no llegó por la red: se manda sola al volver, si queda tiempo. El reloj es del servidor.
  // También queda apuntada en el teléfono, como el trazo de Traza, por si iOS cierra la app. Es de un jugador y de una ronda:
  // la hora límite entra en la clave, así que no vale para otra.
  const HELD='faraday:ascension:pendiente';
  let unsent=null;
  const roundKey=()=>`${run.date}:${run.game}:${run.round}:${run.deadline}`,lostAnswer=()=>run&&unsent?.key===roundKey()?unsent.answer:'';
  const player=()=>typeof anonymousPlayer==='string'?anonymousPlayer:'';
  const held=()=>{try{return JSON.parse(localStorage.getItem(HELD))}catch{return null}};
  const drop=()=>{try{localStorage.removeItem(HELD)}catch{}};
  const forget=()=>{unsent=null;drop()};
  function keep(answer){unsent={key:roundKey(),player:player(),answer};try{localStorage.setItem(HELD,JSON.stringify(unsent))}catch{}}
  // Con la partida recién llegada: se recupera la de esta misma ronda. Del teléfono se borra cuando ya no queda nada que
  // enviar: ronda cerrada o pasada, otro día u otro jugador.
  function recall(){
    const saved=held();if(!saved)return;
    const mine=saved.player===player(),same=mine&&saved.key===roundKey();
    if(same)unsent=saved;
    if(same?run.phase!=='question':!mine||!saved.key?.startsWith(run.date+':')||saved.key.startsWith(`${run.date}:${run.game}:`))drop();
  }
  const owed=()=>run?.phase==='question'?lostAnswer():''; // Ya puntuada, no queda nada por enviar: no se promete.
  const cutNote=()=>!owed()?t('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.'):run.deadline>serverNow()?t('Se ha ido la corriente. Tu respuesta se envía sola al volver, si queda tiempo.'):t('Se ha ido la corriente. Se acabó el tiempo antes de poder enviar tu respuesta.');
  function resend(){
    if(!dialog.open||pending||run?.phase!=='question'||run.deadline<=serverNow()||!lostAnswer())return;
    input.value=lostAnswer();
    submit(lostAnswer());
  }
  function stopClock(){clearInterval(ticker);ticker=0}
  const mate=()=>{try{return localStorage.getItem(MATE)||''}catch{return ''}};
  // El propulsor queda dorado tras «1 de un millón». Mientras vuela la última respuesta, aún no cuenta: lo delataría.
  const gild=(hold=false)=>scene?.gild?.(Boolean(run?.results?.slice(0,hold?-1:undefined).some(one=>one.bonusHeight)));
  function mount(){
    if(scene){scene.refreshLook(Progress.look());return}
    scene=AscensionFlight.mount(stage,Progress.look(),{onProgress:paintFlight});
    scene?.companion?.(mate());fit();
  }
  // Dónde cabe el avatar en cada momento: entre la pregunta y el campo, sobre la ficha del resultado o en el hueco que
  // deja la tarjeta. La escena lo lleva hasta allí con suavidad.
  function place(instant=false){
    const view=scene?.frame&&dialog.open&&dialog.getBoundingClientRect?.();
    if(!view?.height)return;
    const box=selector=>dialog.querySelector(selector)?.getBoundingClientRect(),now=dialog.dataset.stage;
    let top=box('.ascension-hud')?.bottom??view.top,bottom=view.bottom,x=.5;
    if(now==='read'||now==='answer'){
      top=box(now==='answer'?'.ascension-skip':'.ascension-ask-top')?.bottom??top;
      if(now==='answer')bottom=dock.getBoundingClientRect().top;
    }else if(now==='fly'||now==='land')bottom=box('.ascension-ficha')?.top??bottom;
    else{
      const gap=box('.ascension-expedition');
      if(gap?.height){
        const wardrobe=box('.ascension-wardrobe');
        top=Math.max(top,gap.top);bottom=Math.min(view.bottom,wardrobe?.height?wardrobe.top-16:gap.bottom);
        x=(gap.left+gap.width/2-view.left)/view.width;
      }
    }
    const head=box('.ascension-hud')?.bottom??view.top;
    scene.frame({x,y:((top+bottom)/2-view.top)/view.height,room:bottom-top,top:(head-view.top)/view.height},instant);
  }
  function setStage(name){
    if(dialog.dataset.stage!==name)dialog.dataset.stage=name;
    place();
  }
  // Con el teclado abierto, la pantalla es lo que queda a la vista: el campo va pegado encima del teclado.
  const viewport=window.visualViewport;
  function fit(){
    if(!dialog.open||!dialog.style?.setProperty)return;
    const whole=!viewport||viewport.scale>1.01;
    for(const [name,value] of [['--as-view',viewport?.height],['--as-top',viewport?.offsetTop]]){
      if(whole)dialog.style.removeProperty(name);else dialog.style.setProperty(name,`${value}px`);
    }
    place();
  }
  const cue=points=>points>=100?'clavada':points>=85?'acierto':points>=60?'cerca':points>=30?'lejos':points>0?'fallo':'ko';
  async function request(action,extra={}){
    const stamp=token;
    await playerReady;
    if(stamp!==token)throw Error(t('La ascensión cambió de sesión.'));
    const activeController=new AbortController();controller=activeController;
    const timer=setTimeout(()=>activeController.abort(),12000);
    try{
      const response=await fetch('/api/ascension',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra}),signal:activeController.signal});
      const data=await response.json();if(!response.ok)throw Object.assign(new Error(data.error||t('No se pudo completar la acción.')),{status:response.status,data});return data;
    }finally{clearTimeout(timer);if(controller===activeController)controller=null}
  }
  function adopt(data){run=data;recall();if(Array.isArray(data?.results))window.Progress?.tally?.('ascension',`${data.date}:${data.game}`,data.results.map(one=>one.height),data.rounds,data.results.map(one=>one.points===100));offset=data.now-elapsed();timeoutSent=false;paintTop()}
  // hold: la última respuesta aún está volando y su casilla no se pinta.
  function paintTop(hold=false){
    dialog.dataset.phase=run.phase;
    const done=run.results.length-(hold?1:0);
    modeLine.innerHTML=`<strong>${run.game?t`Práctica ${run.game}`:t('Diaria')}</strong><span>${run.phase==='finished'?t`${fmt(run.score)} puntos`:t`${Math.min(run.round+1,run.rounds)} de ${run.rounds}`}</span>`;
    steps.innerHTML=Array.from({length:run.rounds},(_,i)=>{
      const one=i<done?run.results[i]:null;
      return `<li class="${one?'done':i===run.round?'active':''}"${one?` data-tier="${esc(tierOf(one))}"`:''} aria-label="${one?t`Pregunta ${i+1}, ${one.points} puntos`:t`Pregunta ${i+1}`}"></li>`;
    }).join('');
  }
  function button(label,action,primary=true,extra=''){return `<button class="game-${primary?'primary':'secondary'}" type="button" data-ascension="${action}" ${extra}>${label}</button>`}
  // El campo no se quita nunca de la página; fuera de la pregunta no se ve ni se alcanza con el tabulador.
  function dockOff(){
    if(document.activeElement===input)input.blur();
    dock.setAttribute?.('aria-hidden','true');input.tabIndex=-1;send.disabled=true;clockSlot.innerHTML='';
  }
  function render({animate=false}={}){
    if(run.phase!=='question')dockOff();
    window.cancelAnimationFrame?.(counter);
    stopClock();paintTop();mount();
    // Refrescar la misma pantalla (el final, al volver a la pestaña) no la sube arriba.
    if(paintedKey!==viewKey(run)){paintedKey=viewKey(run);dialog.scrollTop=0}
    gild(run.phase==='result'&&animate);
    if(run.phase==='ready')ready();else if(run.phase==='question')question();else if(run.phase==='result')result(animate);else summary();
    notice();
  }
  function ready(){
    scene.setState('idle',{height:run.height,round:run.results.length});
    const first=run.round===0,change=window.cambioDeDia?.().hora??t('medianoche de Madrid');
    content.innerHTML=`<section class="ascension-card">
      <h3 tabindex="-1">${t('¿Hasta dónde<br><em>puedes llegar?</em>')}</h3>
      <p class="ascension-lead">${t('Encuentra una respuesta válida. Cuanto más rara sea, más lejos volará tu avatar.')}</p>
      <div class="ascension-actions">${button(first?t('Despegar ↑'):t`Continuar · pregunta ${run.round+1}`,'start')}</div>
      <details class="ascension-fine"><summary>${t('Cómo se juega')}</summary>
        <p>${t`${run.rounds} preguntas. Tienes ${READ/1000} segundos para leer cada una y ${run.seconds} para responder; al acabar el tiempo se envía lo que hayas escrito. Puedes pasar o probar otra respuesta mientras quede tiempo.`}</p>
        <p>${t('Ganas de 10 a 100 puntos por respuesta y 10 m por punto. Lo raro vuela más tiempo y el premio se ve al llegar; un toque salta el vuelo. «1 de un millón» es un nivel editorial de rareza extrema que añade 500 m de impulso.')}</p>
        ${run.game?`<p>${t('Las prácticas quedan fuera de la clasificación diaria.')}</p>`:`<p>${window.FaradayApp?.anuncios===false?t`La edición cambia a ${change}. Al terminar puedes abrir prácticas con una recarga.`:t`La edición cambia a ${change}. Al terminar puedes abrir prácticas con un anuncio de prueba o con Plus.`}</p>`}
      </details></section>`;
    setStage('ready');
    content.querySelector('h3').focus({preventScroll:true});
  }
  function question(){
    const now=serverNow();
    lastCue=0;warn=window.RoundTimer?.avisos(run.seconds,Math.ceil((run.deadline-Math.max(now,run.opensAt||0))/1000));
    scene.setState('thinking',{height:run.height,round:run.round+1});
    if(askedKey!==roundKey()){askedKey=roundKey();proposal=null;input.value=lostAnswer()}
    content.innerHTML=`<section class="ascension-card ascension-ask">
      <div class="ascension-ask-top">
        <h3 class="ascension-question" id="ascension-question" tabindex="-1">${esc(run.current.title)}</h3>
        <p class="ascension-countdown" aria-hidden="true">${t`El reloj arranca en ${`<span class="ascension-dial"><b id="ascension-count">${READ/1000}</b></span>`}`}</p>
        <div class="ascension-ask-row">
          <details class="ascension-hint"><summary>${t('Qué vale')}</summary><p>${esc(run.current.description)} ${t`Hay ${fmt(run.current.count||0)} respuestas válidas.`}</p></details>
          <button type="button" class="ascension-skip" data-ascension="pass">${t('Pasar pregunta')}</button>
        </div>
      </div>
    </section>`;
    clockSlot.innerHTML=`<div class="ascension-clock ascension-dial" role="timer" aria-label="${t('Tiempo disponible')}"><strong id="ascension-seconds">${run.seconds}</strong></div>`;
    dock.removeAttribute?.('aria-hidden');input.tabIndex=0;send.disabled=pending;
    // Con el foco ya en el campo (se pidió en el toque), el lector de pantalla no pasa por el título: se le dice.
    if(document.activeElement===input)window.decir?.(dialog,run.current.title);
    dialog.dataset.stage='';tick();ticker=setInterval(tick,100);
  }
  function tick(){
    if(!run||run.phase!=='question'||!dialog.open)return;
    const now=serverNow(),wait=(run.opensAt||0)-now;
    if(wait>0){
      if(dialog.dataset.stage!=='read'){
        setStage('read');
        if(document.activeElement!==input)content.querySelector('h3')?.focus({preventScroll:true});
      }
      const count=content.querySelector('#ascension-count'),value=String(Math.ceil(wait/1000));
      if(count&&count.textContent!==value)count.textContent=value;
      count?.parentNode.style?.setProperty('--remaining',String(Math.min(1,wait/READ)));
      return;
    }
    if(dialog.dataset.stage!=='answer'){
      setStage('answer');
      if(!pending){audio?.play('open');input.focus({preventScroll:true})}
    }
    const seconds=Math.max(0,Math.ceil((run.deadline-now)/1000)),clock=clockSlot.querySelector('.ascension-clock');
    if(clock){
      clock.classList.toggle('is-urgent',seconds<=7);clock.style.setProperty('--remaining',String(Math.max(0,(run.deadline-now)/(run.seconds*1000))));
      const label=clockSlot.querySelector('#ascension-seconds');if(label.textContent!==String(seconds))label.textContent=String(seconds);
    }
    const spoken=!pending&&warn?.(seconds);if(spoken)window.decir?.(dialog,spoken);
    if(!pending&&lastCue!==seconds&&[5,3,2,1].includes(seconds)){lastCue=seconds;audio?.play('clock')}
    if(seconds===0&&!pending&&!timeoutSent)closeRound();
  }
  // Una sugerencia aún no confirmada no sustituye lo que escribió el jugador al llegar a cero.
  function closeRound(){
    timeoutSent=true;
    const answer=proposal?.suggest===input.value?proposal.original:input.value.trim();
    mutate('responder',{answer,final:true});
  }
  function flightSound(event,last,replay=false){
    if(event==='launch')audio?.launch();
    if(event==='gold'&&!replay)window.FaradayApp?.vibrar?.('medio');
    if(event==='land'){
      if(replay)audio?.play('settled');
      else audio?.response(last.points,{bonus:Boolean(last.bonusHeight),reason:last.reason});
    }
  }
  function flightControls(){
    const next=content.querySelector('#ascension-next');
    const controls=content.querySelector('.ascension-flight-controls');
    const label=content.querySelector('#ascension-flight-status');
    const skip=content.querySelector('[data-ascension="skip-flight"]');
    const replay=content.querySelector('[data-ascension="replay-flight"]');
    const canReplay=!flying&&replayKey===viewKey(run)&&!reduced()&&scene?.canReplay?.()!==false&&typeof scene?.replay==='function';
    if(next)next.disabled=pending;
    if(controls)controls.hidden=!flying&&!canReplay;
    if(label)label.textContent=flying?t('En vuelo'):t('Vuelo completado');
    if(skip)skip.hidden=!flying||typeof scene?.finish!=='function';
    if(replay)replay.hidden=!canReplay;
  }
  function countUp(node,to,ms){
    const start=performance.now();
    const step=now=>{
      const k=Math.min(1,(now-start)/ms);
      node.textContent=fmt(Math.round(to*(1-(1-k)**3)));
      if(k<1)counter=requestAnimationFrame(step);else node.closest('.ascension-outcome')?.classList.add('is-done');
    };
    node.textContent='0';counter=requestAnimationFrame(step);
  }
  // Llegada: ahora sí se ven nivel, puntos y metros. fresh: acaba de aterrizar (si no, se está repasando).
  function land(last,{fresh=false,replayed=false}={}){
    gild();setStage('land');paintTop();
    content.querySelector('h3')?.setAttribute?.('aria-describedby','ascension-outcome');
    if(!fresh)return;
    landedAt=elapsed();
    const total=content.querySelector('#ascension-points');
    if(total&&!reduced())countUp(total,last.points,last.bonusHeight?1100:700);
    if(replayed)return;
    window.decir?.(dialog,t`${last.tier?.name||''}. ${last.answer}. ${points(last.points)}, ${fmt(last.height)} metros.`);
    // Solo vibra lo extraordinario, y solo en la app.
    if(last.points>=100)window.FaradayApp?.vibrar?.(last.bonusHeight?'bien':'fuerte');
  }
  async function playFlight(play,last,{replaying=false}={}){
    const stamp=token,key=viewKey(run);
    const moveFocus=replaying&&document.activeElement===content.querySelector('[data-ascension="replay-flight"]');
    flying=true;
    window.cancelAnimationFrame?.(counter);
    gild(true);setStage('fly');paintTop(true);
    flightControls();
    if(replaying)dialog.scrollTop=0;
    if(moveFocus)content.querySelector('[data-ascension="skip-flight"]:not([hidden])')?.focus({preventScroll:true});
    const finish=()=>{
      if(stamp!==token||!dialog.open||key!==viewKey(run))return;
      const skip=content.querySelector('[data-ascension="skip-flight"]');
      const focusNext=skip&&document.activeElement===skip;
      flying=false;
      land(last,{fresh:true,replayed:replaying});
      flightControls();
      if(focusNext)content.querySelector('#ascension-next')?.focus({preventScroll:true});
      if(syncAfterFlight&&!document.hidden){
        syncAfterFlight=false;
        load({silent:true});
      }
    };
    try{await play()}
    catch{
      if(stamp===token&&dialog.open&&key===viewKey(run)){
        replayKey='';
        scene?.setHeight(run.height,{animate:false});
      }
    }finally{finish()}
  }
  function result(animate){
    const last=run.results.at(-1),tier=last.tier||{id:'miss',name:t('Sin impulso')};
    const reaction=Progress.reaction('ascension',cue(last.points),{animate});
    const bonus=Boolean(last.bonusHeight);
    const answer=last.points?last.answer:last.reason==='timeout'?t('Se acabó el tiempo'):t('Pregunta pasada');
    const late=last.reason==='timeout'&&lostAnswer();
    const note=last.corrected?t('Ortografía corregida'):late?t`Tu respuesta, «${esc(late)}», no llegó a tiempo por la conexión.`:last.guess&&!last.points?t`Escribiste «${esc(last.guess)}». No puntuó.`:'';
    const earned=`${last.points?'+':''}<b id="ascension-points">${fmt(last.points)}</b>`;
    const flightOptions={animate,points:last.points,bonus,reaction,round:run.round+1};
    const fly=animate&&last.points>0&&!reduced(),asked=fly&&content.querySelector('.ascension-ask');
    // Durante el vuelo solo se ve la ficha con la respuesta; lo marcado con data-reveal sale al llegar.
    content.innerHTML=`<section class="ascension-card ascension-result" data-tier="${esc(tierOf(last))}">
      <div class="ascension-ficha">
        ${last.points?`<p class="ascension-eyebrow" data-reveal>${esc(tier.name)}</p>`:''}
        <h3 tabindex="-1">${esc(answer)}</h3>
        ${note?`<p class="ascension-corrected" data-reveal>${note}</p>`:''}
        <p class="ascension-outcome" id="ascension-outcome" data-reveal><strong>${last.points===1?t`${earned} punto`:t`${earned} puntos`}</strong><span>${last.height?'+':''}${fmt(last.height)} m</span></p>
        ${bonus?`<p class="ascension-bonus" data-reveal>${t`Con +${fmt(last.bonusHeight)} m de impulso extra`}</p>`:''}
      </div>
      <div class="ascension-actions" data-reveal>
        ${button(run.results.length===run.rounds?t('Ver mi ascensión'):t('Siguiente pregunta'),'next',true,'id="ascension-next"')}
      </div>
      ${last.points>0?`<div class="ascension-flight-controls" hidden>
        <span id="ascension-flight-status" class="ascension-sr" role="status"></span>
        <button class="ascension-flight-action" type="button" data-ascension="skip-flight" hidden>${t('Toca para saltar')}</button>
        <button class="ascension-flight-action" type="button" data-ascension="replay-flight" hidden>${t('Repetir vuelo')}</button>
      </div>`:''}
    </section>`;
    if(fly){
      // La pregunta se va en 0,3 s: queda un instante su copia, que baja y se apaga.
      if(asked?.classList){
        asked.classList.add('is-leaving');asked.setAttribute('aria-hidden','true');asked.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
        content.prepend(asked);setTimeout(()=>asked.remove(),320);
      }
      replayKey=viewKey(run);
      playFlight(()=>scene.setHeight(run.height,{...flightOptions,onCue:event=>flightSound(event,last)}),last);
    }else{
      scene.setHeight(run.height,flightOptions);
      if(animate)audio?.response(last.points,{bonus,reason:last.reason});
      land(last);
      flightControls();
    }
    // En vuelo el título aún no se ve: el foco va a «saltar» y, al llegar, pasa solo a «Siguiente».
    const skip=flying&&content.querySelector('[data-ascension="skip-flight"]:not([hidden])');
    (skip||content.querySelector('h3')).focus({preventScroll:true});
  }
  // El final lo pinta ascension-final.js dentro de la tarjeta, con sus propios toques.
  function summary(){
    scene.setState('overview',{height:run.height,round:run.rounds,reaction:Progress.reaction('ascension',cue(run.score/run.rounds),{animate:false})});
    setStage('final');
    if(window.AscensionFinal){window.AscensionFinal.render(content,run,{request,refresh:()=>{run=null;load()}});place(true);return}
    content.innerHTML=`<section class="ascension-card"><p class="ascension-eyebrow">${run.game?t('Práctica completada'):t('Tu ascensión de hoy')}</p>
      <h3 tabindex="-1">${t`${fmt(run.score)} de ${fmt(run.maxScore||700)} puntos`}</h3><p class="ascension-lead">${t`${fmt(run.height)} metros.`}</p>
      <div data-continue-slot="ascension"></div><div data-plus-slot="ascension"></div></section>`;
    window.PlusOffers?.refresh(content);window.Continuations?.refresh();
    content.querySelector('h3').focus({preventScroll:true});
  }
  async function load({silent=false}={}){
    if(flying){syncAfterFlight=true;return}
    if(pending)return;
    syncAfterFlight=false;
    const stamp=token,key=viewKey(run);
    pending=true;if(!silent){dockOff();dialog.dataset.phase='loading';dialog.dataset.stage='loading';content.innerHTML=`<p class="ascension-loading">${t('Preparando el vuelo…')}</p>`;place()}
    try{
      const data=await request('estado',run?{date:run.date,game:run.game}:{});if(stamp!==token)return;
      adopt(data);pending=false;if(!silent||offline)notice();
      if(owed())setTimeout(resend); // Cuando «pending» ya esté suelto.
      if(silent&&key===viewKey(run)&&run.phase!=='finished'){send.disabled=run.phase!=='question';tick();return}
      render();
    }catch(error){
      if(stamp!==token)return;
      if(error.data?.code==='edition'){run=null;pending=false;load();return}
      const why=error.status?error.message:error instanceof SyntaxError?t('No se pudo completar la acción.'):cutNote()+(owed()?'':' '+t('Tu progreso aceptado sigue guardado.'));
      if(!silent)content.innerHTML=`<section class="ascension-card"><h3>${t('No pudimos cargar la partida.')}</h3><p class="ascension-lead">${esc(why)}</p>${button(t('Reintentar'),'refresh')}</section>`;
      notice(silent?why:'',silent&&!error.status);
    }finally{if(stamp===token)pending=false}
  }
  // Respuesta que no vale: una línea en su hueco y una sacudida corta. El texto y el foco se quedan donde estaban.
  function reject(message){
    audio?.play('retry');
    dock.classList?.remove('is-shaking');void dock.offsetWidth;dock.classList?.add('is-shaking');
    notice(message);
  }
  async function mutate(action,extra={}){
    if(pending||flying||!run)return;
    pending=true;notice();const stamp=token;
    const buttons=()=>[...content.querySelectorAll('button'),send];
    for(const b of buttons())b.disabled=true;
    // Confirmada: queda apuntada antes de salir, por si la app se cierra con la petición en camino. Aceptada o rechazada, fuera.
    // La del cierre por tiempo no se apunta: o llega ahora o ya no hay ronda a la que mandarla.
    const sent=action==='responder'&&!extra.final&&extra.answer;
    if(sent){proposal=null;keep(sent)}
    try{
      // Si la contestación de «siguiente» se perdió, al repetirlo la ronda ya es otra: es la que se quería, sin aviso.
      let data=await request(action,{...refs(),...extra}).catch(error=>{if(action==='siguiente'&&error.data?.code==='round'&&error.data.phase)return error.data;if(sent&&error.status)forget();throw error});
      if(sent)drop(); // Si el servidor la cerró por tiempo, el resultado aún dice que no llegó.
      if(stamp!==token)return;
      adopt(data);
      if(action==='responder'&&run.phase==='result')document.dispatchEvent(new Event('faraday:played'));
      if(action==='siguiente'&&run.phase==='ready'){data=await request('empezar',refs());if(stamp!==token)return;adopt(data)}
      pending=false;render({animate:action==='responder'});
      if(action==='empezar'&&run.phase==='question')audio?.play('start');
      if(action==='siguiente'&&run.phase==='finished')audio?.play('summary');
    }catch(error){
      if(stamp!==token)return;
      // Si otra pestaña avanzó, también hay que repintar cuando ambas están en fase de pregunta.
      if(error.data?.phase){const same=run.phase==='question'&&viewKey(run)===viewKey(error.data);adopt(error.data);if(!same)render()}
      const unknown=action==='responder'&&run.phase==='question'&&error.status===422;
      // El servidor propone la que se parece: queda escrita para confirmarla con otro toque, o para seguir escribiendo.
      if(unknown&&error.data?.code==='suggest'&&error.data.suggest){
        if(input.value.trim()===extra.answer){
          proposal={original:extra.answer,suggest:error.data.suggest};input.value=proposal.suggest;notice(error.message);
        }
      }
      else if(unknown&&!extra.final)reject(error.data?.code==='unknown'?t('No la encuentro. Prueba otra.'):error.message);
      else notice(error.status?error.message:error instanceof SyntaxError?t('No hemos podido confirmar la respuesta. Reintenta o vuelve a cargar la partida.'):cutNote(),!error.status);
      if(['date','edition'].includes(error.data?.code)){run=null;pending=false;load();return}
      if(!error.status){alert.innerHTML=`${esc(alert.textContent)} <button type="button" class="duel-link" data-ascension="refresh">${t('Reconectar')}</button>`;show()}
    }finally{
      if(stamp===token){
        pending=false;for(const b of buttons())b.disabled=false;
        send.disabled=run?.phase!=='question';
        if(run?.phase!=='question'&&document.activeElement===input)input.blur();
        flightControls();
        if(run?.phase==='question'&&dialog.dataset.stage==='answer')input.focus({preventScroll:true});
        tick();
      }
    }
  }
  const submit=answer=>mutate('responder',{answer});
  function next(){
    if(flying){scene?.finish();return}
    mutate('siguiente');
  }
  // En un iPhone el teclado solo sale si el foco se pide dentro del toque: se pide ya, antes de que llegue la pregunta.
  function prime(){
    if(pending||flying)return;
    dock.removeAttribute?.('aria-hidden');input.value='';input.focus({preventScroll:true});
  }

  window.Continuations?.register('ascension',async offer=>{
    if(!dialog.open)return;
    const stamp=token;
    const data=offer.activate?await request('practica',{date:offer.date,game:offer.game,ticket:offer.ticket}):offer;
    if(stamp!==token||!dialog.open)return;
    adopt(data);render();resend(); // Una práctica que se retoma puede tener respuesta por enviar.
  },async()=>{
    if(pending||flying||run?.phase!=='finished')throw Error(t('Termina la partida antes de continuar.'));
    return request('preparar-practica',{...refs(),game:run.continuation?.fromGame??run.game});
  });
  // Sin nada guardado (en un iPhone un toque no enfoca) no se pone el foco en ningún sitio. Si quien abrió ya no se ve
  // (era del menú), al botón del menú.
  function restoreFocus(){
    const back=opener;opener=null;if(!back)return;
    back.focus({preventScroll:true});
    if(document.activeElement!==back)document.getElementById('home-menu-toggle').focus({preventScroll:true});
  }
  function open(){dialog.querySelector('[data-ascension=sound]').setAttribute('aria-pressed',String(Sound.on));const from=document.activeElement;opener=from===document.body?null:from;notice();if(typeof menuOpen==='function'&&menuOpen())toggleMenu(false);token++;run=null;pending=false;flying=false;paintedKey='';dialog.showModal();fit();load();
    if(window.history&&!history.state?.ascension)history.pushState({ascension:'game'},'');
    // La escena tarda en construirse: se monta con el marco ya pintado. Si la partida llega antes, la monta render().
    const stamp=token;afterPaint().then(()=>{if(stamp===token&&dialog.open){mount();place(true)}});
  }
  document.querySelectorAll('[data-open-ascension]').forEach(button=>button.addEventListener('click',open));
  dialog.addEventListener('click',event=>{
    // En vuelo, un toque en cualquier sitio lo termina al instante.
    if(flying&&!event.target.closest?.('.ascension-header')){scene?.finish?.();return}
    const button=event.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-close-ascension')){dialog.close();return}
    const action=button.dataset.ascension;
    if(action==='start'){prime();mutate('empezar')}else if(action==='pass'){forget();submit('')}else if(action==='refresh')load();
    else if(action==='next'){
      // El botón aparece donde quizá se acaba de tocar para saltar: un instante de margen para no pasar de pregunta sin querer.
      if(landedAt&&elapsed()-landedAt<350)return;
      if(run?.phase==='result'&&run.results.length<run.rounds)prime();
      next();
    }
    else if(action==='skip-flight'&&flying)scene?.finish?.();
    else if(action==='replay-flight'&&!pending&&!flying&&!reduced()&&run?.phase==='result'&&replayKey===viewKey(run)&&typeof scene?.replay==='function'){
      const last=run.results.at(-1);
      playFlight(()=>scene.replay({onCue:event=>flightSound(event,last,true)}),last,{replaying:true});
    }
    else if(action==='wardrobe'){dialog.close();restoreFocus();Progress.open('celebraciones');const select=document.querySelector('[data-celebration-mode]');if(select){select.value='ascension';select.dispatchEvent(new Event('change',{bubbles:true}))}}
    else if(action==='sound'){Sound.toggle();button.setAttribute('aria-pressed',String(Sound.on))}
  });
  // Tocar «Confirmar», «Pasar» o la ayuda no le quita el foco al campo: el teclado no baja y sube.
  dialog.addEventListener('mousedown',event=>{if(document.activeElement===input&&event.target.closest?.('.ascension-play :is(button,summary)'))event.preventDefault()});
  dialog.addEventListener('scroll',()=>dialog.classList.toggle('is-scrolled',dialog.scrollTop>4),{passive:true});
  dialog.addEventListener('input',event=>{if(event.target===input){proposal=null;forget()}}); // Si cambia la respuesta, ya no se manda sola.
  dialog.addEventListener('submit',event=>{
    if(event.target.id!=='ascension-form')return;
    event.preventDefault();
    if(run?.phase==='question'&&!pending&&input.value.trim()){audio?.play('send');submit(input.value.trim())}
  });
  dialog.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.stopPropagation();event.preventDefault();dialog.close()}
    else if(flying&&(event.key==='Enter'||event.key===' ')&&!event.target.closest?.('.ascension-header')){event.preventDefault();scene?.finish?.()}
    else if(event.key==='Enter'&&run?.phase==='result'&&!pending&&event.target===content.querySelector('h3')){
      event.preventDefault();next();
    }
  });
  function clearScene(){
    token++;controller?.abort();controller=null;stopClock();window.cancelAnimationFrame?.(counter);
    pending=false;flying=false;replayKey='';syncAfterFlight=false;
    dockOff();
    scene?.destroy();scene=null;
  }
  // Atrás cierra primero la hoja de respuestas y después la partida, sin abandonar la portada.
  window.addEventListener('popstate',()=>{
    if(!dialog.open)return;
    if(!history.state?.ascension)dialog.close();
    else if(history.state.ascension==='game')content.querySelector('.asf-list[open]')?.close();
  });
  dialog.addEventListener('close',()=>{
    clearScene();restoreFocus();
    if(window.history?.state?.ascension)history.go(history.state.ascension==='list'?-2:-1);
  });
  motion.addEventListener?.('change',flightControls);
  viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);
  window.addEventListener('resize',fit);
  // Al volver del segundo plano, «estado» podría cerrar la ronda vencida sin el texto. Se envía primero,
  // incluso si llegó tarde: el servidor decide si todavía puntúa.
  function resume(){
    if(!dialog.open||pending)return;
    if(run?.phase==='question'&&serverNow()>=run.deadline)closeRound();
    else load({silent:true});
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()});
  window.addEventListener('online',resume);
  document.addEventListener('faraday:red',({detail})=>{if(detail.conectada)resume()});
  document.addEventListener('faraday:before-plan',event=>{
    if(!dialog.open)return;
    if(run?.phase!=='finished'||pending||flying){event.preventDefault();return}
    // El foco vuelve ya, antes de que la pantalla de Plus coja el suyo: el aviso «close» llega después y se lo quitaría.
    dialog.close();restoreFocus();
  });
  document.addEventListener('faraday:sonido',()=>dialog.querySelector('[data-ascension=sound]').setAttribute('aria-pressed',String(Sound.on)));
  document.addEventListener('faraday:acompanante',()=>scene?.companion?.(mate())); // Lo elige el final, en su vitrina.
  for(const name of ['faraday:look','faraday:progreso'])document.addEventListener(name,()=>{if(dialog.open)scene?.refreshLook(Progress.look())});
  document.addEventListener('faraday:cuenta',()=>{unsent=null;setTimeout(()=>{const saved=held();if(saved&&saved.player!==player())drop()}); // Otro jugador: fuera. Al entrar, community.js lo cambia justo después.
    if(dialog.open){clearScene();run=null;mount();load()}});
  if(new URLSearchParams(location.search).has('ascension'))setTimeout(open,0);
})();
