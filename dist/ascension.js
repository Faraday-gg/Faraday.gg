// El servidor guarda respuestas, reloj y puntos. El navegador muestra el vuelo.
(()=>{
  const dialog=document.getElementById('ascension-dialog'),content=document.getElementById('ascension-content'),stage=document.getElementById('ascension-scene');
  if(!dialog||!window.AscensionFlight)return;
  const alert=document.getElementById('ascension-alert'),steps=document.getElementById('ascension-steps'),modeLine=document.getElementById('ascension-mode');
  const fmt=new Intl.NumberFormat('es-ES',{maximumFractionDigits:0,useGrouping:'always'}).format,esc=value=>escapeHtml(String(value??''));
  const points=n=>`${n} ${n===1?'punto':'puntos'}`;
  const metres=document.getElementById('ascension-metres'),zone=document.getElementById('ascension-zone');
  const canAutoFocus=matchMedia('(pointer: fine)');
  function paintFlight({height,zone:label}){
    const value=fmt(Math.floor(height));
    if(metres.textContent!==value)metres.textContent=value;
    if(zone.textContent!==label)zone.textContent=label;
  }
  function focusAnswer(){
    if(canAutoFocus.matches)content.querySelector('#ascension-answer')?.focus({preventScroll:true});
  }
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),reduced=()=>motion.matches;
  window.PlusOffers?.register('ascension',{
    title:'Tu próxima aventura empieza en Faraday.',
    description:window.FaradayApp?.plus===false?'':'Sigue ascendiendo sin anuncios con Faraday Plus. También puedes continuar gratis viendo un anuncio de prueba.'
  });
  let run=null,scene=null,opener=null,token=0,controller=null,pending=false,ticker=0,offset=0,timeoutSent=false,flying=false;
  let replayKey='',syncAfterFlight=false,clockCue=false,warn=null; // warn: avisos hablados del reloj (round-timer.js)
  const audio=window.AscensionAudio;
  const refs=()=>({date:run.date,game:run.game,round:run.round});
  const viewKey=value=>value?`${value.date}:${value.game}:${value.round}:${value.phase}`:'';
  let offline=false; // el aviso a la vista es el de sin conexión: se quita solo en cuanto el servidor vuelve a responder
  // El aviso va pegado al campo y a la vista: con el teclado abierto, debajo de la tarjeta no se leía.
  const show=()=>{if(alert.textContent)alert.scrollIntoView?.({block:'nearest'})};
  function notice(message,lost=false){
    const form=content.querySelector('#ascension-form');if(form)form.after(alert);else content.parentNode?.append(alert);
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
  const cutNote=()=>'Se ha ido la corriente. '+(!owed()?'Revisa tu conexión e inténtalo de nuevo.':run.deadline-offset>Date.now()?'Tu respuesta se envía sola al volver, si queda tiempo.':'Se acabó el tiempo antes de poder enviar tu respuesta.');
  function resend(){
    if(!dialog.open||pending||run?.phase!=='question'||run.deadline<=Date.now()+offset||!lostAnswer())return;
    const input=content.querySelector('#ascension-answer');if(input)input.value=lostAnswer();
    submit(lostAnswer());
  }
  function stopClock(){clearInterval(ticker);ticker=0}
  function mount(){if(!scene)scene=AscensionFlight.mount(stage,Progress.look(),{onProgress:paintFlight});else scene.refreshLook(Progress.look())}
  const cue=points=>points>=100?'clavada':points>=85?'acierto':points>=60?'cerca':points>=30?'lejos':points>0?'fallo':'ko';
  const sources=result=>(result.sources||[]).map(source=>`<li><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a></li>`).join('');
  async function request(action,extra={}){
    const stamp=token;
    await playerReady;
    if(stamp!==token)throw Error('La ascensión cambió de sesión.');
    const activeController=new AbortController();controller=activeController;
    const timer=setTimeout(()=>activeController.abort(),12000);
    try{
      const response=await fetch('/api/ascension',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra}),signal:activeController.signal});
      const data=await response.json();if(!response.ok)throw Object.assign(new Error(data.error||'No se pudo completar la acción.'),{status:response.status,data});return data;
    }finally{clearTimeout(timer);if(controller===activeController)controller=null}
  }
  function adopt(data){run=data;recall();if(Array.isArray(data?.results))window.Progress?.tally?.('ascension',`${data.date}:${data.game}`,data.results.map(one=>one.height),data.rounds,data.results.map(one=>one.points===100));offset=data.now-Date.now();timeoutSent=false;paintTop()}
  function paintTop(){
    dialog.dataset.phase=run.phase;
    modeLine.innerHTML=`<strong>${run.game?`Práctica ${run.game}`:'Edición diaria'}</strong><span>${run.phase==='finished'?`${fmt(run.score)} puntos`:`Pregunta ${Math.min(run.round+1,run.rounds)}/${run.rounds}`}</span>`;
    steps.innerHTML=Array.from({length:run.rounds},(_,i)=>`<li class="${i<run.results.length?'done':i===run.round?'active':''}" aria-label="Pregunta ${i+1}${i<run.results.length?`, ${run.results[i].points} puntos`:''}"></li>`).join('');
  }
  function button(label,action,primary=true,extra=''){return `<button class="game-${primary?'primary':'secondary'}" type="button" data-ascension="${action}" ${extra}>${label}</button>`}
  function render({animate=false}={}){
    if(run.phase==='result')content.querySelector('#ascension-answer')?.blur?.();
    stopClock();paintTop();mount();dialog.scrollTop=0;
    if(run.phase==='ready')ready();else if(run.phase==='question')question();else if(run.phase==='result')result(animate);else summary();
    notice();
  }
  function ready(){
    scene.setState('idle',{height:run.height,round:run.results.length});
    const first=run.round===0;
    content.innerHTML=`<section class="ascension-card">
      <h3 tabindex="-1">¿Hasta dónde<br><em>puedes llegar?</em></h3>
      <p class="ascension-lead">Encuentra una respuesta válida. Cuanto más rara sea, más lejos volará tu avatar.</p>
      <div class="ascension-actions">${button(first?'Despegar ↑':`Continuar · pregunta ${run.round+1}`,'start')}</div>
      <details class="ascension-fine"><summary>Cómo se juega</summary>
        <p>${run.rounds} preguntas y ${run.seconds} segundos para cada una. Puedes pasar o reintentar una respuesta desconocida mientras quede tiempo.</p>
        <p>Ganas de 10 a 100 puntos por respuesta y 10 m por punto. «1 de un millón» es un nivel editorial de rareza extrema que añade 500 m de impulso.</p>
        ${run.game?'<p>Las prácticas quedan fuera de la clasificación diaria.</p>':`<p>La edición cambia a ${window.cambioDeDia?.().hora??'medianoche de Madrid'}. Al terminar puedes abrir prácticas con ${window.FaradayApp?.anuncios===false?'una recarga':'un anuncio de prueba o con Plus'}.</p>`}
      </details></section>`;
    content.querySelector('h3').focus({preventScroll:true});
  }
  function question(){
    clockCue=false;warn=window.RoundTimer?.avisos(run.seconds,Math.ceil((run.deadline-(Date.now()+offset))/1000));
    scene.setState('thinking',{height:run.height,round:run.round+1});
    content.innerHTML=`<section class="ascension-card">
      <div class="ascension-clock" aria-label="Tiempo disponible"><div class="ascension-clock-track" aria-hidden="true"><i></i></div><strong id="ascension-seconds">${run.seconds} s</strong></div>
      <h3 class="ascension-question" id="ascension-question" tabindex="-1">${esc(run.current.title)}</h3><p class="ascension-lead">${esc(run.current.description)}</p>
      <form class="ascension-entry" id="ascension-form">
        <label class="ascension-sr" for="ascension-answer">Tu respuesta</label>
        <input class="ascension-input" id="ascension-answer" aria-describedby="ascension-question" type="text" autocomplete="off" autocapitalize="sentences" enterkeyhint="go" spellcheck="false" maxlength="120" placeholder="Tu respuesta" required>
        <button class="game-primary" type="submit" id="ascension-submit">Confirmar</button>
      </form>
      <div class="ascension-question-footer"><button type="button" class="ascension-skip" data-ascension="pass">Pasar pregunta</button><p>${fmt(run.current.count||0)} respuestas válidas</p></div>
    </section>`;
    if(!canAutoFocus.matches)content.querySelector('h3').focus({preventScroll:true});
    tick();ticker=setInterval(tick,150);
    if(!pending)focusAnswer();
  }
  function tick(){
    if(!run||run.phase!=='question'||!dialog.open)return;
    const seconds=Math.max(0,Math.ceil((run.deadline-(Date.now()+offset))/1000)),clock=content.querySelector('.ascension-clock');
    if(clock){clock.classList.toggle('is-urgent',seconds<=7);clock.style.setProperty('--remaining',String(Math.max(0,(run.deadline-Date.now()-offset)/(run.seconds*1000))));content.querySelector('#ascension-seconds').textContent=`${seconds} s`}
    const spoken=!pending&&warn?.(seconds);if(spoken)window.decir?.(dialog,spoken);
    if(seconds>0&&seconds<=5&&!clockCue){clockCue=true;if(!pending)audio?.play('clock')}
    if(seconds===0&&!pending&&!timeoutSent){timeoutSent=true;submit('')}
  }
  function flightSound(event,last,replay=false){
    if(event==='launch')audio?.launch(last.points,Boolean(last.bonusHeight));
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
    if(label)label.textContent=flying?'En vuelo':'Vuelo completado';
    if(skip)skip.hidden=!flying||typeof scene?.finish!=='function';
    if(replay)replay.hidden=!canReplay;
  }
  async function playFlight(play,{replaying=false}={}){
    const stamp=token,key=viewKey(run);
    const moveFocus=replaying&&document.activeElement===content.querySelector('[data-ascension="replay-flight"]');
    flying=true;
    flightControls();
    if(replaying)dialog.scrollTop=0;
    if(moveFocus)content.querySelector('[data-ascension="skip-flight"]:not([hidden])')?.focus({preventScroll:true});
    const finish=()=>{
      if(stamp!==token||!dialog.open||key!==viewKey(run))return;
      const skip=content.querySelector('[data-ascension="skip-flight"]');
      const focusNext=skip&&document.activeElement===skip;
      flying=false;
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
    const last=run.results.at(-1),tier=last.tier||{id:'miss',name:'Sin impulso'};
    const reaction=Progress.reaction('ascension',cue(last.points),{animate});
    const bonus=Boolean(last.bonusHeight),distance=fmt(last.height);
    const answer=last.points?last.answer:last.reason==='timeout'?'Se acabó el tiempo':'Pregunta pasada';
    const flightOptions={animate,points:last.points,bonus,reaction,round:run.round+1};
    content.innerHTML=`<section class="ascension-card ascension-result" data-tier="${esc(tier.id)}">
      ${last.points?`<p class="ascension-eyebrow">${esc(tier.name)}</p>`:''}
      <h3 tabindex="-1" aria-describedby="ascension-outcome">${esc(answer)}</h3>
      ${last.corrected?'<p class="ascension-corrected">Ortografía corregida</p>':''}
      ${last.reason==='timeout'&&lostAnswer()?`<p class="ascension-corrected">Tu respuesta, «${esc(lostAnswer())}», no llegó a tiempo por la conexión.</p>`:''}
      <div class="ascension-outcome" id="ascension-outcome">
        <p><strong>${last.height?'+':''}${distance} m</strong><small>${last.points?'+':''}${fmt(last.points)} puntos</small></p>
        ${bonus?`<p class="ascension-bonus">Incluye +${fmt(last.bonusHeight)} m de impulso extra</p>`:''}
      </div>
      <div class="ascension-actions">
        ${button(run.results.length===run.rounds?'Ver mi ascensión':'Siguiente pregunta','next',true,'id="ascension-next"')}
        ${last.points>0?`<div class="ascension-flight-controls" hidden>
          <span id="ascension-flight-status" class="ascension-sr" role="status"></span>
          <button class="ascension-flight-action" type="button" data-ascension="skip-flight" hidden>Saltar vuelo</button>
          <button class="ascension-flight-action" type="button" data-ascension="replay-flight" hidden>Repetir vuelo</button>
        </div>`:''}
      </div>
      <div class="ascension-result-details">
        ${last.discoveries?.length?`<details><summary>Otras respuestas</summary><ul>${last.discoveries.map(one=>`<li>${esc(one.name)} · ${points(one.points)}</li>`).join('')}</ul></details>`:''}
        <details><summary>Ver pregunta y fuentes</summary><p>${esc(last.title)}</p><ul>${sources(last)}</ul></details>
      </div>
    </section>`;
    if(animate&&last.points>0&&!reduced()){
      replayKey=viewKey(run);
      playFlight(()=>scene.setHeight(run.height,{...flightOptions,onCue:event=>flightSound(event,last)}));
    }else{
      scene.setHeight(run.height,flightOptions);
      if(animate)audio?.response(last.points,{bonus,reason:last.reason});
      flightControls();
    }
    content.querySelector('h3').focus({preventScroll:true});
  }
  function summary(){
    const rank=run.ranking,total=run.score,maxScore=run.maxScore||700;
    scene.setState('overview',{height:run.height,round:run.rounds,reaction:Progress.reaction('ascension',cue(total/run.rounds),{animate:false})});
    const histogram=window.AscensionChart?.render(rank,total)||'';
    const ranked=run.game?'<div class="ascension-rank"><strong>Un camino para practicar</strong><p>Esta ascensión no modifica tu resultado diario ni la clasificación.</p></div>':rank?`<div class="ascension-rank"><strong>${rank.others?`Puesto ${fmt(rank.position)} de ${fmt(rank.total)}${rank.tied>1?' · compartido':''}`:'Has abierto camino'}</strong><p>${rank.others?window.AscensionChart?.standing(rank):'Todavía no hay otras partidas terminadas para comparar. Vuelve más tarde para ver cómo quedas.'}</p>${histogram}</div>`:'';
    content.innerHTML=`<section class="ascension-card"><p class="ascension-eyebrow">${run.game?'Práctica completada':'Tu ascensión de hoy'}</p><h3 tabindex="-1">Has llegado <em>hasta aquí.</em></h3>
      <div class="ascension-total"><b>${fmt(total)}</b><span>de ${fmt(maxScore)} puntos<br>${fmt(run.height)} metros</span></div>${ranked}
      <div class="ascension-actions">${button('Compartir mi ascensión','share',false)}${button('Refrescar clasificación','refresh',false,!run.game?'':'hidden')}</div><p class="ascension-share-status" role="status"></p>
      <details class="ascension-log"><summary>Ver las ${run.rounds} respuestas</summary><ol>${run.results.map(one=>`<li><span>${esc(one.answer||(one.reason==='timeout'?'Sin tiempo':'Sin respuesta'))}</span> · <b>+${fmt(one.height)} m</b><p>${esc(one.title)}<br>${esc(one.tier?.name||'')} · ${points(one.points)}<br>${(one.sources||[]).map(source=>`<a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a>`).join(' · ')}</p></li>`).join('')}</ol></details>
      <h4>Sigue practicando</h4><div data-continue-slot="ascension"></div><div data-plus-slot="ascension"></div></section>`;
    window.PlusOffers?.refresh(content);window.Continuations?.refresh();
    content.querySelector('h3').focus({preventScroll:true});
  }
  async function load({silent=false}={}){
    if(flying){syncAfterFlight=true;return}
    if(pending)return;
    syncAfterFlight=false;
    const stamp=token,key=viewKey(run);
    pending=true;if(!silent){dialog.dataset.phase='loading';content.innerHTML='<p class="ascension-loading">Preparando el vuelo…</p>'}
    try{
      const data=await request('estado',run?{date:run.date,game:run.game}:{});if(stamp!==token)return;
      adopt(data);pending=false;if(!silent||offline)notice();
      if(owed())setTimeout(resend); // Cuando «pending» ya esté suelto.
      if(silent&&key===viewKey(run)&&run.phase!=='finished'){tick();return}
      render();
    }catch(error){
      if(stamp!==token)return;
      if(error.data?.code==='edition'){run=null;pending=false;load();return}
      const why=error.status?error.message:error instanceof SyntaxError?'No se pudo completar la acción.':cutNote()+(owed()?'':' Tu progreso aceptado sigue guardado.');
      if(!silent)content.innerHTML=`<section class="ascension-card"><h3>No pudimos cargar la partida.</h3><p class="ascension-lead">${esc(why)}</p>${button('Reintentar','refresh')}</section>`;
      notice(silent?why:'',silent&&!error.status);
    }finally{if(stamp===token)pending=false}
  }
  async function mutate(action,extra={}){
    if(pending||flying||!run)return;
    pending=true;notice();const stamp=token;
    for(const b of content.querySelectorAll('button'))b.disabled=true;
    // Confirmada: queda apuntada antes de salir, por si la app se cierra con la petición en camino. Aceptada o rechazada, fuera.
    const sent=action==='responder'&&extra.answer;
    if(sent)keep(sent);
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
      // Sin tiempo se manda una respuesta vacía para cerrar la ronda: la que se confirmó antes sigue siendo la que no llegó.
      if(error.data?.phase){const wasQuestion=run.phase==='question';adopt(error.data);if(!wasQuestion||run.phase!=='question')render()}
      if(action==='responder'&&run.phase==='question'&&error.status===422)audio?.play('retry');
      notice(error.status?error.message:error instanceof SyntaxError?'No hemos podido confirmar la respuesta. Reintenta o vuelve a cargar la partida.':cutNote(),!error.status);
      if(['date','edition'].includes(error.data?.code)){run=null;pending=false;load();return}
      if(!error.status){alert.innerHTML=`${esc(alert.textContent)} <button type="button" class="duel-link" data-ascension="refresh">Reconectar</button>`;show()}
    }finally{if(stamp===token){pending=false;for(const b of content.querySelectorAll('button'))b.disabled=false;flightControls();focusAnswer();tick()}}
  }
  const submit=answer=>mutate('responder',{answer});
  function next(){
    if(flying){scene?.finish({cue:false});flying=false}
    mutate('siguiente');
  }

  window.Continuations?.register('ascension',async offer=>{
    if(!dialog.open)return;
    const stamp=token;
    const data=offer.activate?await request('practica',{date:offer.date,game:offer.game,ticket:offer.ticket}):offer;
    if(stamp!==token||!dialog.open)return;
    adopt(data);render();resend(); // Una práctica que se retoma puede tener respuesta por enviar.
  },async()=>{
    if(pending||flying||run?.phase!=='finished')throw Error('Termina la partida antes de continuar.');
    return request('preparar-practica',{...refs(),game:run.continuation?.fromGame??run.game});
  });
  async function share(){
    const text=`Mi Ascensión en Faraday: ${fmt(run.score)}/${fmt(run.maxScore||700)} puntos · ${fmt(run.height)} m\n${run.results.map(one=>one.bonusHeight?'✦':one.points>=85?'🟪':one.points>=60?'🟦':one.points>=30?'🟨':one.points?'⬜':'⬛').join('')}${run.game?'\nPartida de práctica':''}`;
    const url=new URL(location.pathname,location.origin);url.searchParams.set('ascension','1');
    const status=content.querySelector('.ascension-share-status');
    try{if(navigator.share)await navigator.share({title:'Mi Ascensión — Faraday.gg',text,url:url.href});else{await navigator.clipboard.writeText(text+'\n'+url.href);status.textContent='Resultado copiado. ¡Compártelo con tu gente!'}}catch(error){if(error.name!=='AbortError')status.textContent=window.FaradayApp?'No se pudo compartir ahora mismo.':'No se pudo compartir desde este navegador.'}
  }
  // Sin nada guardado (en un iPhone un toque no enfoca) no se pone el foco en ningún sitio. Si quien abrió ya no se ve
  // (era del menú), al botón del menú.
  function restoreFocus(){
    const back=opener;opener=null;if(!back)return;
    back.focus({preventScroll:true});
    if(document.activeElement!==back)document.getElementById('home-menu-toggle').focus({preventScroll:true});
  }
  function open(){dialog.querySelector('[data-ascension=sound]').setAttribute('aria-pressed',String(Sound.on));const from=document.activeElement;opener=from===document.body?null:from;notice();if(typeof menuOpen==='function'&&menuOpen())toggleMenu(false);token++;run=null;pending=false;flying=false;dialog.showModal();load();
    // La escena tarda en construirse: se monta con el marco ya pintado. Si la partida llega antes, la monta render().
    const stamp=token;afterPaint().then(()=>{if(stamp===token&&dialog.open)mount()});
  }
  document.querySelectorAll('[data-open-ascension]').forEach(button=>button.addEventListener('click',open));
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-close-ascension')){dialog.close();return}
    const action=button.dataset.ascension;
    if(action==='start')mutate('empezar');else if(action==='pass'){forget();submit('')}else if(action==='next')next();else if(action==='refresh')load();else if(action==='share')share();
    else if(action==='skip-flight'&&flying)scene?.finish?.();
    else if(action==='replay-flight'&&!pending&&!flying&&!reduced()&&run?.phase==='result'&&replayKey===viewKey(run)&&typeof scene?.replay==='function'){
      const last=run.results.at(-1);
      playFlight(()=>scene.replay({onCue:event=>flightSound(event,last,true)}),{replaying:true});
    }
    else if(action==='wardrobe'){dialog.close();restoreFocus();Progress.open('celebraciones');const select=document.querySelector('[data-celebration-mode]');if(select){select.value='ascension';select.dispatchEvent(new Event('change',{bubbles:true}))}}
    else if(action==='sound'){Sound.toggle();button.setAttribute('aria-pressed',String(Sound.on))}
  });
  dialog.addEventListener('scroll',()=>dialog.classList.toggle('is-scrolled',dialog.scrollTop>4),{passive:true});
  dialog.addEventListener('input',forget); // Si cambia la respuesta, ya no se manda sola.
  dialog.addEventListener('submit',event=>{if(event.target.id!=='ascension-form')return;event.preventDefault();const input=content.querySelector('#ascension-answer');if(input?.value.trim())submit(input.value.trim())});
  dialog.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.stopPropagation();event.preventDefault();dialog.close()}
    else if(event.key==='Enter'&&run?.phase==='result'&&!pending&&event.target===content.querySelector('h3')){
      event.preventDefault();next();
    }
  });
  function clearScene(){
    token++;controller?.abort();controller=null;stopClock();
    pending=false;flying=false;replayKey='';syncAfterFlight=false;
    scene?.destroy();scene=null;
  }
  dialog.addEventListener('close',()=>{clearScene();restoreFocus()});
  motion.addEventListener?.('change',flightControls);
  document.addEventListener('visibilitychange',()=>{if(dialog.open&&!document.hidden)load({silent:true})});
  window.addEventListener('online',()=>{if(dialog.open)load({silent:true})});
  document.addEventListener('faraday:red',({detail})=>{if(detail.conectada&&dialog.open)load({silent:true})}); // Lo mismo, en la app de iOS.
  document.addEventListener('faraday:before-plan',event=>{
    if(!dialog.open)return;
    if(run?.phase!=='finished'||pending||flying){event.preventDefault();return}
    // El foco vuelve ya, antes de que la pantalla de Plus coja el suyo: el aviso «close» llega después y se lo quitaría.
    dialog.close();restoreFocus();
  });
  document.addEventListener('faraday:sonido',()=>dialog.querySelector('[data-ascension=sound]').setAttribute('aria-pressed',String(Sound.on)));
  for(const name of ['faraday:look','faraday:progreso'])document.addEventListener(name,()=>{if(dialog.open)scene?.refreshLook(Progress.look())});
  document.addEventListener('faraday:cuenta',()=>{unsent=null;setTimeout(()=>{const saved=held();if(saved&&saved.player!==player())drop()}); // Otro jugador: fuera. Al entrar, community.js lo cambia justo después.
    if(dialog.open){clearScene();run=null;mount();load()}});
  if(new URLSearchParams(location.search).has('ascension'))setTimeout(open,0);
})();
