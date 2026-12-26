(()=>{
  const dialog=document.getElementById('trends-dialog');
  const content=document.getElementById('trends-content');
  const progress=document.getElementById('trends-progress');
  const stage=document.getElementById('trends-avatar');
  const alert=document.getElementById('trends-error');
  const home=document.querySelector('.home-trends');
  const prizes=new Map();
  const {dateLabel,unitOfTime,timeLabel,fmt,fmtValue}=window.TrendsBoard;
  const pointsLabel=value=>`${fmt(value)} ${value===1?'punto':'puntos'}`;
  const text=value=>escapeHtml(String(value));
  let edition,chart,opener,view=0,lookKey='',pending=false;
  const element=selector=>content.querySelector(selector);
  // La gráfica y el trazo son los mismos que en los duelos (tendencias-tablero.js).
  const board=TrendsBoard.create({element,locked:()=>pending||over,
    onPointer:event=>window.Avatar3D?.lookAt?.(stage.firstElementChild,event.clientX,event.clientY)});

  // Tiempo por gráfica (Contrato 5, round-timer.js): 45 s desde que la gráfica se ve por primera vez. La fecha de fin se
  // guarda por gráfica, así que recargar o cerrar y volver a abrir no la reinicia. Al agotarse se revela el trazo que
  // haya, completado en horizontal desde donde se dejó; sin trazo, la gráfica se cierra con 0 puntos (`timeout`).
  // El reloj es del navegador: el servidor no guarda cuándo sirvió cada gráfica (lib/tendencias.mjs).
  // Si al agotarse el tiempo el resultado no se puede guardar, se reintenta solo ante fallos de red o del servidor (5xx)
  // y como mucho MAX_TRIES veces; después, o ante un rechazo (4xx), se recarga el estado del servidor y la gráfica que
  // siga abierta se queda sin reloj (gaveUp) para que el jugador la revele a mano en vez de quedarse bloqueado.
  const MAX_TRIES=4,gaveUp=new Set();
  let clock=null,clockKey='',over=false,tries=0;
  const seconds=()=>edition?.seconds||window.RoundTimer?.SECONDS.traza||45;
  function stopClock(){clock?.stop();clock=null}
  function timerSlot(){
    let slot=document.getElementById('trends-timer');
    if(!slot){slot=document.createElement('div');slot.id='trends-timer';slot.className='trends-timer';dialog.querySelector('.trends-header-inner').append(slot)}
    return slot;
  }
  function startClock(){
    stopClock();over=false;tries=0;
    if(!window.RoundTimer)return;
    const token=view;
    clockKey=`traza:${edition.date}:${edition.game}:${chart.id}`;
    if(gaveUp.has(clockKey))return;
    clock=RoundTimer.start({key:clockKey,seconds:seconds(),mount:timerSlot(),onExpire:()=>{if(token===view&&dialog.open)timeUp()}});
  }
  function timeUp(){
    if(!element('[data-trends-reveal]'))return;
    over=true;
    if(pending)return; // Ya viaja un trazo completo: vale ese.
    board.finish();
    reveal({timeout:true});
  }

  function avatar(state){
    const look=window.Progress?.look?.()||window.Avatar?.defaults?.();
    if(!look)return;
    const key=JSON.stringify(look);
    if(key!==lookKey||!stage.firstElementChild){
      lookKey=key;
      stage.innerHTML=Avatar.render(look,{zoom:'stage',live:true,turn:.3});
    }
    const actor=stage.firstElementChild;
    actor._react=state;
    window.Avatar3D?.react?.(actor);
  }

  function mood(score,animate){
    avatar(Progress.reaction('trends',Celebrations.trendTier(score).id,{animate}));
  }

  async function request(action,extra={}){
    await playerReady;
    const response=await fetch('/api/tendencias',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(12000)});
    const data=await response.json();
    if(!response.ok)throw Object.assign(new Error(data.error),{status:response.status});
    return data;
  }

  // El aviso se lee donde se ha tocado: bajo los botones de la gráfica; sin gráfica, tras el contenido. Se coloca cada vez
  // porque al repintar la pantalla se va con ella.
  function notice(message=''){
    const buttons=element('.trends-question-controls .trends-actions');
    (buttons||content).after(alert);
    alert.hidden=!message;
    alert.textContent=message;
    // Solo se mueve si el botón estaba tan abajo que el aviso no cabe entero.
    if(message)alert.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }

  function screen(markup,{focus=true}={}){
    stopClock();
    content.innerHTML=markup;
    notice();
    dialog.scrollTop=0;
    if(focus)element('h3')?.focus({preventScroll:true});
  }

  const times=q=>TrendsBoard.times(q);
  const roundLabel=index=>`${index>=edition.rounds?`Partida extra ${edition.game} · `:''}Gráfica ${index%edition.rounds+1} de ${edition.rounds}`;

  function renderQuestion(){
    chart=edition.current;
    board.start(chart);
    progress.textContent=roundLabel(edition.results.length);
    avatar({mood:'nervous'});
    screen(`<section class="trends-card">
      ${board.heading(chart)}
      ${board.chartMarkup(chart)}
      <div class="trends-question-controls">
      ${board.controlsInner(chart,{seconds:seconds(),note:edition.game?'Partida extra de práctica · el premio se gana en la diaria.':'Hasta 35 ≈ al día. Cofre Chispa desde 2.700 puntos, una vez por semana.'})}
      </div>
    </section>`);
    board.bind();
    startClock();
    board.update();
  }

  addEventListener('resize',()=>{if(dialog.open)board.refresh()});

  // timeout: se agotó el tiempo. Con el trazo completo (dibujado o rellenado en timeUp) se envía igual que al pulsar
  // Revelar; si no hay trazo, el servidor cierra la gráfica con 0 puntos.
  async function reveal({timeout=false}={}){
    if(pending)return;
    pending=true;
    notice();
    board.update();
    const token=view,key=clockKey,asked=chart,draft=board.draft;
    const blank=draft.some(value=>value===null);
    avatar({mood:'wait'});
    try{
      const result=await request('revelar',{date:edition.date,game:edition.game,chart:chart.id,guess:blank?undefined:draft,timeout:timeout||undefined});
      window.RoundTimer?.clear(key);
      document.dispatchEvent(new Event('faraday:played'));
      if(token!==view)return;
      edition=result;countStats();
      const index=result.results.findLastIndex(item=>item.id===chart.id);
      renderResult(index,{animate:true});
    }catch(error){
      if(token!==view)return;
      avatar({mood:'nervous'});
      if(error.status===409){
        await load();
        return;
      }
      const transient=!error.status||error.status>=500;
      if(!over)notice(error.status?error.message:error instanceof SyntaxError?'No se pudo mostrar el resultado. Vuelve a pulsar Revelar.':'Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.');
      else if(transient&&++tries<MAX_TRIES){
        // Con el tiempo ya agotado la gráfica no se queda abierta: se vuelve a intentar cerrarla.
        notice('No se pudo guardar el resultado. Reintentando…');
        setTimeout(()=>{if(token===view&&chart===asked&&dialog.open&&over)timeUp()},3000);
      }else{
        gaveUp.add(key);
        const message=transient?'No se pudo guardar el resultado. Revela la gráfica cuando vuelva la conexión.':error.message;
        await load();
        if(dialog.open&&element('[data-trends-reveal]'))notice(message);
        return;
      }
    }finally{
      if(token===view){pending=false;if(element('[data-trends-reveal]'))board.update()}
    }
  }

  async function loadPeerTraces(result,animate=false){
    const graph=element('.trends-plot'), details=element('.trends-result');
    const date=edition.date;
    const layer=graph.querySelector('.trends-peer-traces');
    const status=details.querySelector('[data-trends-trace-status]');
    const retry=details.querySelector('[data-trends-retry-traces]');
    const next=details.querySelector('[data-trends-next]');
    retry.hidden=true;
    status.textContent='Cargando los trazos…';
    const motion=animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    board.labelEnds(graph,result,!motion);
    if(motion){
      const bounds=graph.getBoundingClientRect();
      const header=dialog.querySelector('.trends-header').getBoundingClientRect();
      if(bounds.top<header.bottom||bounds.bottom>dialog.getBoundingClientRect().bottom){
        graph.scrollIntoView({block:'center',behavior:'smooth'});
      }
    }
    if(next&&motion)next.disabled=true;
    const drawn=motion?board.sweep(graph,'real',1050).then(()=>{
      if(!graph.isConnected)return;
      board.labelEnds(graph,result,true);
      if(next)next.disabled=false;
    }):Promise.resolve();
    async function collect(){
      const traces=[];
      let nextPage=0,simulated=false;
      do{
        const page=await request('trazos',{date,chart:result.id,after:nextPage});
        if(!layer.isConnected)return null;
        traces.push(...page.traces);
        nextPage=page.next;
        simulated=page.simulated;
      }while(nextPage!==null);
      return {traces,simulated};
    }
    try{
      const [data]=await Promise.all([collect(),drawn]);
      if(!data||!layer.isConnected)return;
      layer.innerHTML=data.traces.map(values=>`<polyline points="${board.line(result,values)}"/>`).join('');
      status.textContent=data.simulated?`${fmt(data.traces.length)} trazos simulados de ejemplo.`:
        `${fmt(data.traces.length)} ${data.traces.length===1?'trazo de otro jugador':'trazos de otros jugadores'} de hoy.`;
      if(motion)await board.sweep(graph,'others',950);
      if(layer.isConnected)board.labelEnds(graph,result,true,data);
    }catch{
      if(!layer.isConnected)return;
      status.textContent='No se pudieron cargar los trazos.';
      retry.hidden=false;
    }
  }

  function renderResult(index,{animate=false,review=false}={}){
    const q=edition.results[index],cut=q.start+q.cut,observations=q.actual;
    const from=q.history.at(-1),last=observations.at(-1);
    const shown=value=>fmtValue(q,value);
    const low=Math.min(...observations),high=Math.max(...observations);
    const extreme=low===high?'El dato se mantuvo constante en el tramo oculto.':
      `En el tramo oculto, el mínimo fue ${shown(low)} en ${text(dateLabel(q,cut+observations.indexOf(low)+1))} y el máximo fue ${shown(high)} en ${text(dateLabel(q,cut+observations.indexOf(high)+1))}.`;
    const changeUnit=q.unit.startsWith('%')?'puntos porcentuales':q.unit;
    const facts=from===last?`Acabó en el mismo nivel que en ${text(dateLabel(q,cut))} (${shown(from)}).`:
      `De ${shown(from)} en ${text(dateLabel(q,cut))} a ${shown(last)} en ${text(dateLabel(q,q.end))}, un cambio de ${shown(Math.abs(last-from))} ${text(changeUnit)}.`;
    const rows=observations.map((value,i)=>`<tr><th scope="row">${text(dateLabel(q,cut+i+1))}</th><td>${q.blank?'—':shown(q.guess[i])}</td><td>${shown(value)}</td></tr>`).join('');
    stopClock();
    progress.textContent=roundLabel(index);
    mood(q.score,animate);
    const result=`<section class="trends-result" data-trends-result="${index}" tabindex="-1" aria-label="Resultado del trazo">
      <p class="trends-caption" data-trends-trace-status role="status"></p>
      <button class="game-secondary" data-trends-retry-traces type="button" hidden>Reintentar la carga de trazos</button>
      <div class="trends-points"><strong>${pointsLabel(q.score)}</strong><span>${q.blank?'Sin trazo: se acabó el tiempo':`Error medio: ${shown(q.error)} ${text(changeUnit)}`}</span></div>
      <details class="trends-source" open><summary>Qué pasó</summary>
        ${q.context?`<p>${text(q.context.story)}${q.context.url?` <a href="${text(q.context.url)}" target="_blank" rel="noopener">Ver fuente del contexto ↗</a>`:''}</p>`:''}
        <p>${facts} ${extreme}</p>
        <p>${text(q.detail)}</p>
        <p><a href="${text(q.source.url)}" target="_blank" rel="noopener">${text(q.source.title)} ↗</a> · <a href="${text(q.source.licenseUrl||'https://creativecommons.org/licenses/by/4.0/')}" target="_blank" rel="noopener">${text(q.source.license)}</a></p>
        <details><summary>Proveedor y datos por ${unitOfTime(q)}</summary>
          <p>${text(q.source.provider)}</p>
          <table class="trends-data"><thead><tr><th scope="col">${timeLabel(q)}</th><th scope="col">Tu trazo</th><th scope="col">Real</th></tr></thead><tbody>${rows}</tbody></table>
        </details>
      </details>
      <div class="trends-actions"><button class="game-primary" type="button" ${review?'data-trends-summary':'data-trends-next'}>${review?'Volver al resultado':edition.current?'Siguiente gráfica →':'Ver resultado →'}</button></div>
    </section>`;
    if(animate){
      element('.trends-chart').outerHTML=board.plot(q,q,board.trace);
      element('.trends-question-controls').outerHTML=result;
      element('.trends-result').focus({preventScroll:true});
    }else{
      screen(`<section class="trends-card">
        ${board.heading(q)}
        ${board.plot(q,q)}${result}
      </section>`);
    }
    loadPeerTraces(q,animate);
  }

  // Estadísticas del perfil (stats.js): las partidas de un día comparten lista, así que la clave es la fecha.
  function countStats(){if(Array.isArray(edition?.results))window.Progress?.tally?.('traza',String(edition.date),edition.results.map(result=>result.score),edition.rounds)}
  function summary(){
    countStats();
    const daily=edition.results.slice(0,edition.rounds),extra=edition.results.slice(edition.rounds);
    const pointsOf=results=>results.reduce((sum,result)=>sum+result.score,0);
    const total=pointsOf(daily),extraTotal=pointsOf(extra);
    const heading=extra.length?'Tus partidas de hoy':'Tu resultado de hoy';
    progress.textContent=extra.length?'Partida extra completada':'Partida diaria completada';
    mood((extra.length?extraTotal:total)/edition.rounds,false);
    const review=(results,offset)=>results.map((result,i)=>`<button class="game-secondary" type="button" data-trends-review="${i+offset}"><span>${text(result.title)}</span><b>${pointsLabel(result.score)}</b></button>`).join('');
    const score=total=>`<div class="trends-points"><strong>${pointsLabel(total)}</strong><span>de ${fmt(1000*edition.rounds)}</span></div>`;
    const offer=edition.plus?`<section class="trends-replay"><h4>Tu próxima curva te espera</h4><p>Plus activo · partidas sin anuncios.</p>
      <button class="game-primary" type="button" data-trends-extra>Jugar otras tres gráficas →</button></section>`:
      `${window.PlusOffers?.render('trends')||''}<div data-continue-slot="trends"></div>`;
    const reward=edition.reward;
    const prize=reward?`<section class="trends-prize" aria-label="Tu recompensa diaria"><div><span class="section-kicker">TU PREMIO DE HOY</span>
      <h4 data-trends-prize-value>${fmt(reward.amount)} ≈${reward.chest?' · nivel Chispa':''}</h4></div>
      <p data-trends-prize-status role="status">${window.Progress?.linked?.()?'Guardando tu recompensa…':'Entra con tu cuenta para recogerlo y guardarlo en tu perfil.'}</p>
      <button class="game-secondary" type="button" data-trends-claim ${window.Progress?.linked?.()?'hidden':''}>Entrar y recoger mi premio</button>
      <details><summary>Cómo se gana</summary><p>0–1.799 puntos: 10 ≈ · 1.800–2.399: 15 ≈ · 2.400–2.699: 25 ≈ · 2.700–3.000: 35 ≈ y opción a cofre Chispa.</p>
        <p>El cofre se gana como máximo una vez por semana (de lunes a domingo), en la partida diaria. Los faradios cuentan para el tope común de 400 ≈ al día. Las partidas extra son para practicar, con los mismos premios tengas Plus o no.</p></details></section>`:'';
    screen(`<section class="trends-card">
      <h3 tabindex="-1">${heading}</h3>
      ${extra.length?'<h4>Partida diaria</h4>':''}${score(total)}
      <div class="trends-review">${review(daily,0)}</div>
      ${extra.length?`<h4>Partida extra ${edition.game}</h4>${score(extraTotal)}<div class="trends-review">${review(extra,edition.rounds)}</div>`:''}
      ${prize}${offer}
      <p class="trends-detail">Mañana tendrás tres gráficas nuevas.</p>
      <div class="trends-actions"><button class="game-secondary" data-close-trends type="button">Cerrar partida</button></div>
    </section>`);
    if(reward&&window.Progress?.linked?.())collectPrize();
  }

  async function collectPrize(){
    const status=element('[data-trends-prize-status]'),button=element('[data-trends-claim]');
    if(!status)return;
    const day=edition.date;
    button.hidden=true;
    let result=prizes.get(day);
    if(!result){
      status.textContent='Guardando tu recompensa…';
      result=await window.Progress.collectTrendPrize(day);
      if(result)prizes.set(day,result);
    }
    if(!status.isConnected)return;
    if(!result){status.textContent='Tu resultado está guardado. Reintenta recoger el premio.';button.textContent='Recoger mi premio';button.hidden=false;return}
    element('[data-trends-prize-value]').textContent=`${fmt(result.awarded)} ≈${result.chest?' + cofre Chispa':''}`;
    status.textContent=result.capped?`${result.awarded?`${fmt(result.awarded)} ≈ guardados. `:''}Has alcanzado el tope diario de faradios.${result.chest?' Tu cofre Chispa está en el perfil.':''}`:
      result.repeated?'Tu recompensa de hoy ya está guardada en tu perfil.':`+${fmt(result.amount)} ≈ guardados en tu perfil.${result.chest?' ¡Y un cofre Chispa para abrir!':''}`;
    if(result.weeklyChestClaimed)status.textContent+=' El cofre de precisión de esta semana ya está recogido.';
  }

  async function startExtra(button){return window.Continuations?.play('trends',button)}
  window.Continuations?.register('trends',async offer=>{
    if(!dialog.open)return;
    const next=offer.results?offer:await request('preparar-extra',{date:edition.date,game:edition.game+1});
    if(next.watch)throw Error('No se pudo recuperar la partida desbloqueada. Inténtalo otra vez.');
    edition=next;if(next.current)renderQuestion();else summary();
  },()=>request('preparar-extra',{date:edition.date,game:edition.game+1}));

  document.addEventListener('faraday:before-plan',()=>{if(dialog.open)dialog.close()});

  async function load(){
    const token=++view;
    pending=false;
    progress.textContent='Tres gráficas al día';
    avatar({mood:''});
    screen('<p class="trends-caption" role="status">Cargando las gráficas de hoy…</p>',{focus:false});
    try{
      const result=await request('estado');
      if(token!==view)return;
      edition=result;
      if(result.current)renderQuestion();
      else summary();
    }catch(error){
      if(token!==view)return;
      screen('<section class="trends-card"><h3 tabindex="-1">No se pudo cargar la partida</h3><button class="game-secondary" type="button" data-trends-retry>Reintentar</button></section>');
      notice(error.status?error.message:error instanceof SyntaxError?'':'Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.');
    }
  }

  document.addEventListener('faraday:cuenta',()=>prizes.clear());
  document.querySelectorAll('[data-open-trends]').forEach(button=>button.addEventListener('click',()=>{
    opener=button;
    if(menuOpen()){
      opener=document.querySelector(document.getElementById('game-shell').hidden?'#home-menu-toggle':'#menu-toggle');
      toggleMenu(false);
    }
    // El contenido se pone antes de abrir: así el navegador coloca la pantalla una sola vez.
    load();
    dialog.showModal();
  }));
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-close-trends'))dialog.close();
    else if(button.hasAttribute('data-trends-reveal'))reveal();
    else if(button.hasAttribute('data-trends-retry'))load();
    else if(button.hasAttribute('data-trends-set'))board.storePoint();
    else if(button.hasAttribute('data-trends-extra'))startExtra(button);
    else if(button.hasAttribute('data-trends-claim')){
      if(window.Progress?.linked?.())collectPrize();
      else{dialog.close();document.getElementById('home-account')?.click()}
    }
    else if(button.hasAttribute('data-trends-retry-traces')){
      loadPeerTraces(edition.results[Number(button.closest('[data-trends-result]').dataset.trendsResult)]);
    }
    else if(button.hasAttribute('data-trends-clear'))board.clear();
    else if(button.hasAttribute('data-trends-next'))edition.current?renderQuestion():summary();
    else if(button.hasAttribute('data-trends-summary'))summary();
    else if(button.hasAttribute('data-trends-review'))renderResult(Number(button.dataset.trendsReview),{review:true});
  });
  content.addEventListener('change',event=>{if(event.target.matches('[data-trends-year]'))board.syncEditor()});
  dialog.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&event.target.matches('[data-trends-value]')){event.preventDefault();board.storePoint()}
    if(event.key==='Escape'){event.stopPropagation();event.preventDefault();dialog.close()}
  });
  dialog.addEventListener('close',()=>{
    view++;
    stopClock(); // La fecha de fin sigue corriendo: al volver a abrir, el reloj continúa donde iba.
    stage.replaceChildren();
    (opener||home)?.focus({preventScroll:true});
  });
})();
