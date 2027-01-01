// Los juegos de los duelos en el navegador (en el servidor, lib/duelos-juegos.mjs). Un duelo puede ser de estimación
// (lo pinta duel.js, como siempre) o de Ascensión, Traza la tendencia o Archivo Vivo. Este archivo pinta, para esos
// tres, la pregunta, la caja de respuesta, el resultado de la ronda y el repaso final, y le da a duel.js la lista de
// juegos para el selector del portal. No guarda el duelo ni habla con el servidor: duel.js le pasa la vista que llega
// del servidor y recoge de aquí la respuesta ya lista para enviar. Los tiempos tampoco están aquí: vienen en la vista.
//
// Cada juego se juega igual que en su partida individual (decisión 0137), con las mismas piezas:
//   Traza → el tablero de tendencias-tablero.js (la gráfica, el trazo, el editor por periodo y el resultado).
//   Ascensión → la tarjeta de ascension.css y el vuelo del avatar de ascension-flight.js, con «Pasar pregunta».
//   Archivo Vivo → la foto, el visor 360° y el selector de año de archivo-vivo.js (window.ArchivoVivo).
// Lo propio del duelo (el marcador, la vida, el reloj y quién pierde vida) lo sigue poniendo duel.js.
(()=>{
  const t=window.I18n?.de('duel-games')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const tDuelo=window.I18n?.de('duel')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v)); // El aviso que escribe duel.js.
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const link=url=>/^https?:\/\//.test(url||'')?esc(url):'#';
  const number=new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:4,useGrouping:'always'}),fmt=value=>number.format(value);
  // Para el error medio de un trazo bastan tres cifras.
  const whole=new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:0,useGrouping:'always'}),int=value=>whole.format(value);
  const icon=body=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  // name = el nombre completo; short = el que cabe en el selector; unit = a qué se refiere el tiempo de cada ronda;
  // pitch = la frase del botón de partida rápida; how = los dos primeros pasos de «¿Cómo se juega?».
  const GAMES=[
    {id:'estimacion',name:t('Estimación'),short:t('Estimación'),tone:'coral',unit:t('por pregunta'),icon:icon('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>'),
      pitch:t('Misma pregunta para los dos. Quien más se aleja, pierde vida.'),
      how:[t('Los dos recibís la misma pregunta con una cifra por respuesta.'),t('Quien más se aleja de la cifra real pierde vida.')]},
    {id:'ascension',name:t('Ascensión'),short:t('Ascensión'),tone:'mostaza',unit:t('por categoría'),icon:icon('<path d="m2 20 7-12 4 6 3-10 6 16z"/>'),
      pitch:t('Misma categoría para los dos. La respuesta más rara quita vida.'),
      how:[t('Los dos recibís la misma categoría y escribís una respuesta que encaje.'),t('Cuanto más rara es la respuesta, más puntos y más alto vuela tu avatar. Si no está en la lista, puedes probar otra mientras quede tiempo.')]},
    {id:'traza',name:t('Traza la tendencia'),short:t('Traza'),tone:'cian',unit:t('por gráfica'),icon:icon('<path d="M3 20h18M4 15l4-5 4 3 3-5"/><path d="m15 8 5-4" stroke-dasharray="2 2.6"/>'),
      pitch:t('Misma gráfica para los dos. Quien peor la continúa, pierde vida.'),
      how:[t('Los dos veis el principio de la misma gráfica y dibujáis cómo siguió.'),t('Quien más se separa de los datos reales pierde vida.')]},
    {id:'archivo',name:t('Archivo Vivo'),short:t('Archivo Vivo'),tone:'violeta',unit:t('por foto'),icon:icon('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="15.5" cy="9.5" r="1.5"/><path d="m3 17 6-6 7 8"/>'),
      pitch:t('Misma foto para los dos. Quien más se aleja del año, pierde vida.'),
      how:[t('Los dos veis la misma fotografía histórica, podéis entrar en ella en 360° y decís de qué año es.'),t('Quien más se aleja del año real pierde vida.')]}
  ];
  const get=id=>GAMES.find(game=>game.id===id)||GAMES[0],valid=id=>GAMES.some(game=>game.id===id);
  // Selector de juego del portal: cuatro botones; el elegido lleva aria-pressed.
  const picker=selected=>`<div class="duel-games" role="group" aria-label="${t('Juego del duelo')}">${GAMES.map(game=>`<button type="button" class="duel-game" data-duel-game="${game.id}" data-tone="${game.tone}" aria-pressed="${game.id===selected}" title="${esc(game.name)}"><span class="duel-game-art" aria-hidden="true">${game.icon}</span><b>${esc(game.short)}</b><span class="sr-only">${t` · duelo de ${esc(game.name)}`}</span></button>`).join('')}</div>`;
  // Puntos (0–5000) → gesto del avatar, con los mismos tramos de nombre que la estimación (celebrations.js).
  const cue=(points,answered=true)=>!answered?'ko':points>=4750?'clavada':points>=4000?'acierto':points>=2750?'cerca':points>=1500?'lejos':points>=500?'fallo':points>0?'desastre':'ko';
  const rivalSlot='<p class="duel-rival-state" id="duel-rival-state"></p>';
  const roundKey=view=>`${view.id}:${view.round.number}`;
  const out=view=>view.size===3&&!view.round.alive?.includes(view.you);
  const seconds=view=>view.rules?.roundMs?Math.round(view.rules.roundMs/1000):45;
  const contentRoot=()=>document.getElementById('duel-content');
  // Pasar pregunta (Ascensión) se envía como una respuesta vacía: 0 puntos, igual que en la partida individual.
  const PASS='';
  // La última vista que se ha pintado: los botones (entrar en la foto, mover el año) actúan sobre su ronda.
  let current=null;

  // ── Traza la tendencia: el tablero de la partida individual ───────────────────────────────────────────────
  // Un tablero por ronda; se conserva al repintar el duelo para no perder el trazo a medias.
  let trend=null;
  function trendFor(view){
    const key=roundKey(view);
    if(trend?.key!==key){
      const entry={key,sent:false,root:null};
      entry.board=window.TrendsBoard.create({element:selector=>(entry.root?.isConnected?entry.root:contentRoot())?.querySelector(selector)??null,locked:()=>entry.sent,
        // La tarjeta del duelo es más estrecha que la pantalla: la gráfica estrecha (la del móvil) se lee mejor en ella.
        compact:()=>(contentRoot()?.clientWidth||globalThis.innerWidth||0)<720,
        onChange:()=>{clearTimeout(marking);marking=setTimeout(sendMark,700)}});
      entry.board.start(view.round.question);
      // Al volver con la ronda viva (la app cerrada o recargada), se vuelve a dibujar el trazo que quedó apuntado.
      const kept=view.round.yourMark;
      if(kept){entry.board.load(kept);marked=`${key}:${JSON.stringify(kept)}`}
      trend=entry;
    }
    return trend;
  }
  const trendHeading=q=>`<h3 id="duel-title" tabindex="-1">${esc(q.title)}</h3><p class="trends-detail">${esc(q.detail)}</p><p class="trends-unit">${esc(q.unit)}</p>`;

  // ── Ascensión: la tarjeta y el vuelo de la partida individual ─────────────────────────────────────────────
  const METRES=10,BONUS_METRES=500;
  const ascensionCue=raw=>raw>=100?'clavada':raw>=85?'acierto':raw>=60?'cerca':raw>=30?'lejos':raw>0?'fallo':'ko';
  // Los metros que sube cada jugador por ronda (10 m por punto y 500 m de impulso con «1 de un millón»).
  const metresOf=mark=>mark?mark.raw*METRES+(mark.tier==='million'?BONUS_METRES:0):0;
  // La altura la manda el servidor (view.round.climb: la de cada asiento en las rondas ya cerradas). Si no llega (un
  // servidor anterior), vale lo visto: {id, rounds: {número: metros}}, guardado en la sesión del navegador.
  let climb={id:'',rounds:{}};
  function climbOf(view){
    if(climb.id!==view.id){
      let saved=null;try{saved=JSON.parse(sessionStorage.getItem('faraday:duelo-ascension'))}catch{}
      climb=saved?.id===view.id?saved:{id:view.id,rounds:{}};
    }
    return climb;
  }
  function remember(view,number,metres){
    const own=climbOf(view);if(own.rounds[number]===metres)return;
    own.rounds[number]=metres;try{sessionStorage.setItem('faraday:duelo-ascension',JSON.stringify(own))}catch{}
  }
  const heightBefore=(view,number)=>view.round.climb?.[view.you]??Object.entries(climbOf(view).rounds).reduce((sum,[round,metres])=>Number(round)<number?sum+metres:sum,0);
  // El vuelo: una escena por duelo que se vuelve a colocar en cada pantalla (duel.js repinta el contenido entero).
  let flight=null;
  function flightFor(view,root){
    const slot=root.querySelector('[data-dg-scene]');if(!slot||!window.AscensionFlight||!window.Avatar)return null;
    if(flight?.id!==view.id){
      flight?.scene?.destroy();
      const node=document.createElement('div');node.className='dg-asc-flight';
      flight={id:view.id,node,scene:null,shown:'',paint:null};
      flight.scene=AscensionFlight.mount(node,window.Progress?.look?.(),{onProgress:state=>flight?.paint?.(state)});
    }
    slot.replaceWith(flight.node);
    const metres=root.querySelector('[data-dg-metres]'),zone=root.querySelector('[data-dg-zone]');
    flight.paint=({height,zone:label})=>{const value=int(Math.floor(height));if(metres&&metres.textContent!==value)metres.textContent=value;if(zone&&zone.textContent!==label)zone.textContent=label};
    return flight;
  }
  function ascensionLayout(view,card){
    const n=view.round.number,max=view.maxRounds||view.rules?.maxRounds||7,done=view.phase==='reveal'?n:n-1;
    // La altura de antes de esta ronda: el vuelo (after) la sube hasta la nueva, como en la partida individual.
    const height=heightBefore(view,n),zone=window.AscensionFlight?.zoneFor?.(height)||t('Plataforma');
    return `<div class="dg-asc">
<div data-dg-scene></div>
<aside class="ascension-expedition dg-asc-expedition"><div class="ascension-altitude" aria-label="${t('Distancia recorrida')}"><span data-dg-zone>${esc(zone)}</span><p><b data-dg-metres>${int(height)}</b> <small>m</small></p></div></aside>
<div class="ascension-play"><div class="ascension-roundline"><p class="ascension-mode-line"><strong>${t('Duelo')}</strong><span>${t`Pregunta ${n}/${max}`}</span></p><ol class="ascension-steps" aria-label="${t('Progreso de la ascensión')}">${Array.from({length:max},(_,i)=>`<li class="${i<done?'done':i===n-1?'active':''}"></li>`).join('')}</ol></div>
${card}</div></div>`;
  }

  // ── Archivo Vivo: la foto, el visor 360° y el año de la partida individual ────────────────────────────────
  const Archive=()=>window.ArchivoVivo||null;
  const sceneOf=q=>Archive()?.scene(q.id)||null;
  // La foto como en el modo: con recreación 360° es un botón para entrar en el año; si no, la foto de archivo plana.
  function archivePhoto(q,answered){
    const scene=sceneOf(q);if(scene)return Archive().photo(scene,answered);
    return `<div class="av-photo"><img src="${esc(q.photo)}" alt="${esc(q.alt)}"></div><div class="av-photo-caption"><p>${t('Fotografía de archivo')}</p></div>`;
  }
  // El año marcado de cada ronda: sobrevive a los repintados y es el que cuenta si se acaba el tiempo.
  let year={key:'',value:''};
  const yearOf=view=>year.key===roundKey(view)?year.value:'';
  // El visor 360° abierto, si lo hay: {viewing, stage, q}.
  let immersion=null;
  function enterYear(root,q,fromKeyboard){
    const scene=sceneOf(q),stage=root.querySelector('.dg-av .av-stage');if(!scene?.ground||!stage)return;
    leaveYear();
    root.classList.add('dg-av-immersive');
    const back=document.createElement('button');back.type='button';back.className='dg-av-back';back.dataset.dg='av-back';
    back.textContent=root.querySelector('#duel-form')?t('Volver a responder'):t('Volver al resultado');
    // Arriba, junto a «Volver», el reloj del duelo: dentro del año también corre el tiempo.
    const bar=document.createElement('div');bar.className='dg-av-bar';
    const clock=document.createElement('span');clock.className='dg-av-clock';clock.setAttribute('aria-hidden','true');
    bar.append(back,clock);
    const copy=()=>{const time=root.querySelector('#duel-time');clock.hidden=!time;if(time&&clock.textContent!==time.textContent)clock.textContent=time.textContent};
    immersion={stage,q,root,back,viewing:null,ticker:setInterval(copy,250)};
    immersion.viewing=Archive().openViewer(stage,scene,{fromKeyboard,back:()=>back});
    stage.prepend(bar);copy();back.focus({preventScroll:true});
  }
  function leaveYear(focus=false){
    if(!immersion)return false;
    const {viewing,stage,q,root,ticker}=immersion;immersion=null;
    clearInterval(ticker);viewing?.destroy();root.classList.remove('dg-av-immersive');
    if(stage.isConnected){stage.innerHTML=archivePhoto(q,!root.querySelector('#duel-form'));if(focus)(root.querySelector('#av-year')||root.querySelector('#duel-title'))?.focus({preventScroll:true})}
    return true;
  }

  // ── Pregunta, caja de respuesta y respuesta enviada ───────────────────────────────────────────────────────
  // Lo que va bajo el reloj del duelo. Cada juego deja dentro su propio hueco #duel-answer para la caja de respuesta.
  function question(view){
    current=view;const q=view.round.question;
    if(view.game==='ascension')return ascensionLayout(view,`<section class="ascension-card"><h3 class="ascension-question" id="duel-title" tabindex="-1">${esc(q.title)}</h3>${q.description?`<p class="ascension-lead">${esc(q.description)}</p>`:''}<div id="duel-answer"></div></section>`);
    if(view.game==='traza'){
      const own=trendFor(view),drawing=view.round.yourGuess==null&&!out(view);
      if(!drawing)own.sent=true;
      return `<section class="trends-card dg-trends">${trendHeading(q)}${own.board.chartMarkup(q)}<div id="duel-answer"></div></section>`;
    }
    return `<div class="av-round dg-av"><div class="av-stage">${archivePhoto(q)}</div>
<section class="av-panel"><h3 id="duel-title" tabindex="-1">${t('¿De qué año es esta foto?')}</h3><div id="duel-answer"></div>
<p class="av-time-note">${t`Tienes ${seconds(view)} segundos por foto. Si se acaban, cuenta el año que hayas marcado.`}</p>
${q.detail?`<details class="av-clue"><summary>${t('Pista de la foto original')}</summary><p>${esc(q.detail)}</p></details>`:''}</section></div>`;
  }
  function form(view){
    const q=view.round.question;
    if(view.game==='ascension')return `<form class="ascension-entry" id="duel-form"><label class="ascension-sr" for="dg-text">${t('Tu respuesta')}</label>
<input class="ascension-input" id="dg-text" data-dg-focus type="text" autocomplete="off" autocapitalize="sentences" enterkeyhint="go" spellcheck="false" maxlength="120" placeholder="${t('Tu respuesta')}" aria-describedby="duel-help" required>
<button class="game-primary" type="submit">${t('Confirmar')}</button></form>
<div class="form-error dg-asc-help" id="duel-help" role="alert"></div>
<div class="ascension-question-footer"><button type="button" class="ascension-skip" data-dg="pass">${t('Pasar pregunta')}</button><p>${t`${fmt(q.count||0)} respuestas válidas`}</p></div>${rivalSlot}`;
    if(view.game==='traza')return `<form id="duel-form" class="trends-question-controls" novalidate>${trendFor(view).board.controlsInner(q,{seconds:seconds(view),closing:t('al agotarse cuenta el trazo que lleves si sigues en el duelo o si sales de la app con conexión'),reveal:`<button class="game-primary" type="submit" data-trends-reveal disabled>${t('Revelar')}</button><div class="form-error" id="duel-help" role="alert"></div>`})}
${rivalSlot}</form>`;
    return `<form id="duel-form" class="av-year-form" novalidate><label for="av-year">${t('Año de la foto')}</label>
<div class="av-year-controls"><button type="button" data-av="year-down" aria-label="${t('Restar un año')}">−</button><input id="av-year" name="year" type="number" inputmode="numeric" step="1" min="${q.minYear}" max="${q.maxYear}" placeholder="${q.minYear}–${q.maxYear}" value="${esc(yearOf(view))}" aria-describedby="duel-help" required><button type="button" data-av="year-up" aria-label="${t('Sumar un año')}">+</button></div>
<p class="av-year-feedback" id="duel-help" role="alert"></p>
<button type="submit" class="av-primary">${t('Confirmar año')}</button></form>${rivalSlot}`;
  }
  // Tras pintar la caja: engancha el trazo de la gráfica.
  function mount(view,root){
    if(view.game!=='traza')return;
    const own=trendFor(view);own.root=root;
    own.board.bind();
  }
  // La respuesta lista para enviar, o el aviso de por qué aún no se puede.
  let passing=false;
  function read(view,root){
    if(view.game==='ascension'){
      if(passing){passing=false;return {guess:PASS}}
      const text=(root.querySelector('#dg-text')?.value||'').replace(/\s+/g,' ').trim();return text?{guess:text}:{error:t('Escribe una respuesta.')};
    }
    if(view.game==='traza'){const own=trend?.key===roundKey(view)?trend:null;return own?.board.complete()?{guess:[...own.board.draft]}:{error:t('Completa el trazo hasta el final de la gráfica.')}}
    const q=view.round.question,value=root.querySelector('#av-year')?.valueAsNumber;
    return Number.isInteger(value)&&value>=q.minYear&&value<=q.maxYear?{guess:value}:{error:t`Escribe un año entre ${q.minYear} y ${q.maxYear}.`};
  }
  // Se acaba el tiempo sin respuesta: lo mismo que en la partida individual. Traza revela el trazo que haya (completado
  // en horizontal); Archivo Vivo responde con el año marcado; Ascensión se queda sin respuesta.
  function expire(view){
    if(view.game==='traza'){
      const own=trend?.key===roundKey(view)?trend:null;
      if(!own||own.sent||!own.board.finish())return null;
      return {guess:[...own.board.draft]};
    }
    if(view.game==='archivo'){
      leaveYear();
      const q=view.round.question,value=Number(yearOf(view));
      return yearOf(view)&&Number.isInteger(value)&&value>=q.minYear&&value<=q.maxYear?{guess:value}:null;
    }
    return null;
  }
  // El servidor no ha aceptado la respuesta (Ascensión: no está en la lista): se deja el texto seleccionado para probar otra,
  // con el aviso a la vista (con el teclado abierto quedaba debajo). Si al enfocar vuelve a salir el teclado, se mira otra vez.
  function retry(view,root){
    window.AscensionAudio?.play('retry');
    const input=root.querySelector('#dg-text');if(!input)return;
    input.focus();input.select();
    const help=root.querySelector('#duel-help'),see=()=>{if(help?.isConnected&&help.textContent)help.scrollIntoView({block:'nearest'})};
    see();addEventListener('resize',see,{once:true});
  }
  function sent(view,root){
    const mine=view.round.yourGuess;
    if(view.game==='traza'){
      const own=trend?.key===roundKey(view)?trend:null;
      if(own){own.sent=true;if(root)own.root=root;own.board.update()}
      root?.querySelector('.trends-plot')?.classList.remove('is-drawing');
      return `<div class="duel-sent"><small>${t('Tu trazo')}</small><strong class="dg-sent">${t('Enviado')}</strong><span>${t('Se compara con los datos reales al acabar la ronda')}</span></div>`+rivalSlot;
    }
    if(view.game==='archivo')return `<div class="duel-sent"><small>${t('Tu año')}</small><strong class="dg-sent">${esc(mine)}</strong></div>`+rivalSlot;
    return `<div class="duel-sent"><small>${t('Tu respuesta')}</small><strong class="dg-sent">${mine===PASS?t('Pregunta pasada'):esc(mine)}</strong></div>`+rivalSlot;
  }

  // ── Resultado de la ronda ─────────────────────────────────────────────────────────────────────────────────
  // ui (lo pasa duel.js): seats (primero el tuyo), label(seat), figure(seat), best(seat), out(seat), hit(seat).
  // Las columnas llevan los puntos del duelo (0–5000, los que quitan vida); el recuadro de cada juego, los de su partida
  // individual (0–1000 en Traza y Archivo Vivo, 10–100 en Ascensión).
  function column(view,ui,seat,guess,note){
    const gone=ui.out(seat);
    return `<div class="duel-col${ui.best(seat)?' is-best':''}${gone?' is-out':''}">${ui.figure(seat)}<span class="duel-col-name">${ui.label(seat)}</span><strong class="duel-col-guess dg-col-guess">${gone?t('Fuera'):guess}</strong><span class="duel-col-x">${gone?'—':note}</span><b class="duel-col-points" data-points="${view.round.points[seat]}">0</b><small>${t('puntos de duelo')}</small>${ui.hit(seat)}</div>`;
  }
  const columns=(ui,inner)=>`<div class="duel-cols${ui.seats.length>2?' is-three':''}">${inner}</div>`;
  const years=count=>count===1?t('1 año'):t`${count} años`;
  const answerText=guess=>guess==null?t('Sin respuesta'):guess===PASS?t('Pregunta pasada'):esc(guess);
  const sourceLine=source=>source?`<a href="${link(source.url)}" target="_blank" rel="noopener">${esc(source.title)} ↗</a>${source.license?` · ${source.licenseUrl?`<a href="${link(source.licenseUrl)}" target="_blank" rel="noopener">${esc(source.license)}</a>`:esc(source.license)}`:''}${source.attribution?` · ${esc(source.attribution)}`:''}`:'';
  const creditLine=reveal=>`${esc(reveal.credit)} · ${esc(reveal.rights)}. <a href="${link(reveal.source)}" target="_blank" rel="noopener">${t('Ver ficha de archivo ↗')}</a>${reveal.reference?` · <a href="${link(reveal.reference)}" target="_blank" rel="noopener">${t('Referencia de la recreación ↗')}</a>`:''}`;
  // Devuelve {head, extra}: lo que va antes de la frase de quién pierde vida y lo que va después.
  function reveal(view,ui){
    current=view;const round=view.round,q=round.question,info=round.reveal||{},marks=round.marks||[],you=view.you,mine=round.guesses[you];
    const gone=ui.out(you); // Eliminado de un duelo de tres: no se le dice que no contestó a tiempo ni se le apuntan ceros.
    if(view.game==='ascension'){
      const mark=marks[you],raw=mark?.raw||0,metres=metresOf(mark),bonus=mark?.tier==='million';
      remember(view,round.number,metres);
      const answer=gone?t('Estás fuera'):mine==null?t('Se acabó el tiempo'):mine===PASS?t('Pregunta pasada'):esc(mine);
      const card=`<section class="ascension-card ascension-result" data-tier="${esc(mark?.tier||'miss')}">
${raw?`<p class="ascension-eyebrow">${esc(mark.label)}</p>`:''}<h3 id="duel-title" tabindex="-1">${answer}</h3>
${gone?'':`<div class="ascension-outcome"><p><strong>${metres?'+':''}${int(metres)} m</strong><small>${t`${raw?'+':''}${int(raw)} puntos`}</small></p>${bonus?`<p class="ascension-bonus">${t`Incluye +${int(BONUS_METRES)} m de impulso extra`}</p>`:''}</div>`}
${columns(ui,ui.seats.map(seat=>column(view,ui,seat,answerText(round.guesses[seat]),marks[seat]?esc(marks[seat].label):'—')).join(''))}
</section>`;
      const extra=`<div class="ascension-result-details dg-asc-details">${(info.examples||[]).length?`<details><summary>${t('Otras respuestas')} <small>${t`· ${fmt(info.count||0)} en total`}</small></summary><ul>${info.examples.map(one=>`<li>${esc(one.name)} · ${one.raw===1?t`${int(one.raw)} punto`:t`${int(one.raw)} puntos`} · ${esc(one.label)}</li>`).join('')}</ul></details>`:''}
<details><summary>${t('Ver pregunta y fuentes')}</summary><p>${esc(q.title)}</p><ul>${(info.sources||[]).map(source=>`<li>${sourceLine(source)}</li>`).join('')}</ul></details></div>`;
      return {head:ascensionLayout(view,card),extra};
    }
    if(view.game==='traza'){
      const own=trendFor(view),board=own.board,actual=info.actual||[],mark=marks[you];
      const result={...q,actual,guess:mine??[],blank:mine==null};
      const drawn=mine!=null&&own.sent&&board.complete()?board.trace:null;
      const peers=ui.seats.filter(seat=>seat!==you&&!ui.out(seat)&&round.guesses[seat]!=null).map(seat=>round.guesses[seat]);
      const changeUnit=q.unit.startsWith('%')?t('puntos porcentuales'):q.unit;
      const shown=value=>window.TrendsBoard.fmtValue(result,value);
      const head=`<section class="trends-card dg-trends">${trendHeading(q)}${board.plot(q,result,drawn,peers)}
<div class="trends-points">${gone?`<strong>${t('Estás fuera')}</strong>`:`<strong>${mark?.score===1?t`${fmt(mark.score)} punto`:t`${fmt(mark?.score||0)} puntos`}</strong><span>${mine==null?t('Sin trazo: se acabó el tiempo'):t`Error medio: ${shown(mark?.error??0)} ${esc(changeUnit)}`}</span>`}</div></section>
${columns(ui,ui.seats.map(seat=>column(view,ui,seat,marks[seat]?`±${esc(shown(marks[seat].error))}`:t('Sin trazo'),marks[seat]?t('de error medio'):'—')).join(''))}`;
      // «Qué pasó», como en la partida individual: el contexto, los datos del tramo oculto, la fuente y la tabla.
      const {dateLabel,unitOfTime,timeLabel}=window.TrendsBoard,cut=q.start+q.cut,from=q.history.at(-1),last=actual.at(-1);
      let facts='';
      if(actual.length){
        const low=Math.min(...actual),high=Math.max(...actual);
        const extreme=low===high?t('El dato se mantuvo constante en el tramo oculto.'):
          t`En el tramo oculto, el mínimo fue ${shown(low)} en ${esc(dateLabel(q,cut+actual.indexOf(low)+1))} y el máximo fue ${shown(high)} en ${esc(dateLabel(q,cut+actual.indexOf(high)+1))}.`;
        facts=(from===last?t`Acabó en el mismo nivel que en ${esc(dateLabel(q,cut))} (${shown(from)}).`:
          t`De ${shown(from)} en ${esc(dateLabel(q,cut))} a ${shown(last)} en ${esc(dateLabel(q,q.end))}, un cambio de ${shown(Math.abs(last-from))} ${esc(changeUnit)}.`)+' '+extreme;
      }
      const heads=ui.seats.map(seat=>`<th scope="col">${seat===you?t('Tu trazo'):ui.label(seat)}</th>`).join('');
      const rows=actual.map((value,i)=>`<tr><th scope="row">${esc(dateLabel(q,cut+i+1))}</th>${ui.seats.map(seat=>`<td>${round.guesses[seat]==null||ui.out(seat)?'—':shown(round.guesses[seat][i])}</td>`).join('')}<td>${shown(value)}</td></tr>`).join('');
      const story=info.context?.story;
      const extra=`<details class="trends-source dg-trends-source"><summary>${t('Qué pasó')}</summary>
${story?`<p>${esc(story)}${info.context.url?` <a href="${link(info.context.url)}" target="_blank" rel="noopener">${t('Ver fuente del contexto ↗')}</a>`:''}</p>`:''}
${facts?`<p>${facts}</p>`:''}<p>${esc(q.detail)}</p><p class="dg-credit">${t`Fuente: ${sourceLine(info.source)}`}</p>
<details><summary>${t`Proveedor y datos por ${unitOfTime(q)}`}</summary>${info.source?.provider?`<p>${esc(info.source.provider)}</p>`:''}
<table class="trends-data"><thead><tr><th scope="col">${timeLabel(q)}</th>${heads}<th scope="col">${t('Real')}</th></tr></thead><tbody>${rows}</tbody></table></details></details>`;
      return {head,extra};
    }
    const mark=marks[you],solo=Math.round((round.points[you]||0)*(Archive()?.MAX_POINTS||1000)/5000);
    const said=gone?t('Estás fuera.'):mine==null?t('Sin respuesta: se acabó el tiempo.'):mark&&!mark.off?t('¡Año exacto!'):t`Tu respuesta: ${esc(mine)} · Diferencia: ${years(mark?.off||0)}`;
    const head=`<div class="av-round dg-av"><div class="av-stage">${archivePhoto(q,true)}</div>
<section class="av-panel">${gone?'':`<p class="av-score">${t`${int(solo)} de ${int(Archive()?.MAX_POINTS||1000)} puntos`}</p>`}<h3 id="duel-title" tabindex="-1">${esc(info.year)}</h3>
<p>${said}</p><p><strong>${esc(info.title)}</strong><br>${esc(info.place)}</p><p>${esc(info.story)}</p>
<p class="av-credit">${creditLine(info)}</p></section></div>
${columns(ui,ui.seats.map(seat=>column(view,ui,seat,answerText(round.guesses[seat]),marks[seat]?(marks[seat].off?t`a ${years(marks[seat].off)}`:t('¡Año exacto!')):'—')).join(''))}`;
    return {head,extra:''};
  }

  // Después de pintar cada pantalla del duelo (pregunta o resultado): lo que necesita el contenido ya en la página.
  function after(view,root){
    current=view;
    if(immersion&&!immersion.stage.isConnected)leaveYear();
    if(view.game==='ascension'&&view.round){
      const scene=flightFor(view,root)?.scene;if(!scene)return;
      const number=view.round.number,key=`${roundKey(view)}:${view.phase}`,first=flight.shown!==key;flight.shown=key;
      const before=heightBefore(view,number);
      if(view.phase==='question'){if(first)scene.setState('thinking',{height:before,round:number})}
      else if(view.phase==='reveal'||view.phase==='finished'){ // La última ronda se ve ya con el duelo terminado.
        const mark=view.round.marks?.[view.you],raw=mark?.raw||0,bonus=mark?.tier==='million',height=before+metresOf(mark);
        const reaction=window.Progress?.reaction?.('ascension',ascensionCue(raw),{animate:first});
        const options={animate:first,points:raw,bonus,reaction,round:number};
        const audio=window.AscensionAudio,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
        if(first&&raw>0&&!reduced)Promise.resolve(scene.setHeight(height,{...options,onCue:event=>{if(event==='launch')audio?.launch(raw,bonus);if(event==='land')audio?.response(raw,{bonus})}})).catch(()=>scene.setHeight(height,{animate:false}));
        else{scene.setHeight(height,options);if(first&&!(view.size===3&&!view.round.alive?.includes(view.you)))audio?.response(raw,{bonus,reason:view.round.guesses[view.you]==null?'timeout':undefined})}
      }
      return;
    }
    if(view.game==='traza'&&view.phase==='reveal'){
      const own=trendFor(view),graph=root.querySelector('.dg-trends .trends-plot');if(!graph)return;
      const round=view.round,mine=round.guesses[view.you],seats=[view.you,...round.guesses.map((_,seat)=>seat).filter(seat=>seat!==view.you)];
      const peers=seats.filter(seat=>seat!==view.you&&round.guesses[seat]!=null&&!(view.size===3&&!round.alive?.includes(seat))).map(seat=>round.guesses[seat]);
      const result={...round.question,actual:round.reveal?.actual||[],guess:mine??[],blank:mine==null};
      const name=peers.length===1?t('Rival'):t('Rivales'); // Un apodo largo se sale de la gráfica; entero sale debajo.
      const community=peers.length?{traces:peers,name}:null;
      const key=`${roundKey(view)}:reveal`,first=own.revealed!==key;own.revealed=key;
      const motion=first&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
      own.board.labelEnds(graph,result,!motion,motion?null:community);
      if(motion)own.board.sweep(graph,'real',1050).then(()=>graph.isConnected&&own.board.labelEnds(graph,result,true))
        .then(()=>graph.isConnected&&peers.length?own.board.sweep(graph,'others',950):null)
        .then(()=>graph.isConnected&&own.board.labelEnds(graph,result,true,community));
    }
  }

  // Repaso del final del duelo: cada ronda con lo que respondió cada uno y su fuente o atribución.
  function review(view,ui){
    const rounds=(view.rounds||[]).filter(round=>round.question);if(!rounds.length)return '';
    const rows=(round,text)=>`<dl class="duel-review-guesses">${ui.seats.map(seat=>`<div><dt>${ui.label(seat)}</dt><dd>${text(seat)}<small>${round.points?.[seat]===1?t`${esc(fmt(round.points[seat]))} punto`:t`${esc(fmt(round.points?.[seat]||0))} puntos`}</small></dd></div>`).join('')}</dl>`;
    return `<section class="duel-review" aria-labelledby="duel-review-title"><h3 id="duel-review-title">${t('Repasa las rondas')}</h3>${rounds.map((round,index)=>{
      const marks=round.marks||[],info=round.reveal||{},q=round.question;let title,body;
      if(view.game==='ascension'){title=esc(q.title);body=rows(round,seat=>round.guesses?.[seat]==null||round.guesses[seat]===PASS?answerText(round.guesses?.[seat]):`${esc(round.guesses[seat])} · ${esc(marks[seat]?.label||'')}`)+`<p class="dg-credit">${t`Fuentes: ${(info.sources||[]).map(sourceLine).join(' · ')}`}</p>`}
      else if(view.game==='traza'){title=esc(q.title);body=rows(round,seat=>marks[seat]?t`±${window.TrendsBoard.conUnidad(esc(window.TrendsBoard.fmtValue(q,marks[seat].error)),esc(q.unit))} de error medio`:t('Sin trazo'))+`<p class="dg-credit">${t`Fuente: ${sourceLine(info.source)}`}</p>`}
      else{title=`${esc(info.title)} · ${esc(info.year)}`;body=`<div class="dg-review-photo"><img src="${esc(q.photo)}" alt="${esc(q.alt)}" loading="lazy"><p>${esc(info.place)}. ${esc(info.story)}</p></div>`+rows(round,seat=>round.guesses?.[seat]==null?t('Sin respuesta'):`${esc(round.guesses[seat])}${marks[seat]?.off?t` · a ${years(marks[seat].off)}`:t(' · exacto')}`)+`<p class="dg-credit">${t`Foto: ${creditLine(info)}`}</p>`}
      return `<details class="duel-review-item"><summary><span>${t`R${index+1}`}</span>${title}</summary><div class="dg-review">${body}</div></details>`}).join('')}</section>`;
  }

  // Botones y teclas de las pantallas de juego. Se escuchan una vez en el documento: el contenido del duelo se repinta entero.
  const inDuel=target=>target?.closest?.('#duel-content');
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('button');if(!button)return;
    const root=inDuel(button);if(!root)return;
    // Traza: guardar un punto del editor y borrar el trazo.
    if(button.hasAttribute('data-trends-set')){trend?.board.storePoint();return}
    if(button.hasAttribute('data-trends-clear')){if(trend&&!trend.sent)trend.board.clear();return}
    // Ascensión: pasar la pregunta.
    if(button.dataset.dg==='pass'){const form=root.querySelector('#duel-form');if(form){passing=true;form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));passing=false}return}
    // Archivo Vivo: entrar en el año, salir, mover el año y los controles del visor.
    if(button.dataset.dg==='av-back'){leaveYear(event.detail===0||matchMedia('(pointer: fine)').matches);return}
    const action=button.dataset.av;if(!action)return;
    if(action==='enter'){if(current?.round)enterYear(root,current.round.question,event.detail===0);return}
    if(action==='year-down'||action==='year-up'){
      const input=root.querySelector('#av-year');if(!input)return;
      const marked=input.valueAsNumber,min=Number(input.min),max=Number(input.max);
      input.value=Math.max(min,Math.min(max,Number.isFinite(marked)?Math.round(marked)+(action==='year-up'?1:-1):Math.round((min+max)/2)));
      input.dispatchEvent(new Event('input',{bubbles:true}));return;
    }
    Archive()?.viewerAction(immersion?.viewing,action);
  });
  document.addEventListener('input',event=>{
    if(event.target?.id!=='av-year'||!inDuel(event.target))return;
    if(current?.round)year={key:roundKey(current),value:/^\d{0,4}$/.test(event.target.value)?event.target.value:''};
    clearTimeout(marking);marking=setTimeout(sendMark,700);
    const help=inDuel(event.target).querySelector('#duel-help');if(help&&help.textContent!==tDuelo('Tu respuesta no se ha enviado. Vuelve a confirmarla.'))help.textContent='';
  });
  // El año o el trazo marcados se apuntan en el servidor (al dejar de escribir o levantar el dedo, y al pasar a segundo
  // plano): si el plazo vence con la app parada, cuenta eso, como dice la pantalla. Sin red no llega.
  let marking=0,marked='';
  // Lo que se apuntaría ahora (null: nada; undefined: se deja como está). El trazo, solo completo; al irse (leaving) va
  // el que haya, completado en horizontal como al agotarse el tiempo, sin tocar el dibujo.
  function markable(view,leaving){
    const q=view.round.question;
    if(view.game==='archivo'){
      if(year.key!==roundKey(view))return;
      const value=Number(year.value);return year.value&&value>=q.minYear&&value<=q.maxYear?value:null;
    }
    if(view.game!=='traza'||trend?.key!==roundKey(view)||trend.sent)return;
    const {draft,trace}=trend.board;
    if(!trace.some((value,i)=>i>0&&value!==null))return null;
    if(trend.board.complete())return [...draft];
    if(!leaving)return;
    let last=trace[0];const samples=trace.map(value=>value===null?last:(last=value)),step=(trace.length-1)/draft.length;
    return draft.map((_,i)=>samples[(i+1)*step]);
  }
  async function sendMark(leaving){
    clearTimeout(marking);
    const view=current;
    if(!view?.round||view.round.yourGuess!=null)return;
    const guess=markable(view,leaving===true);if(guess===undefined)return;
    const key=roundKey(view),sign=`${key}:${JSON.stringify(guess)}`;
    if(sign===marked||guess===null&&!marked.startsWith(key+':'))return;
    marked=sign;
    try{
      await playerReady;
      const response=await fetch('/api/duelo',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'marcar',player:playerId(),id:view.id,round:view.round.number,...(guess!==null&&{guess})})});
      if(!response.ok&&marked===sign)marked=key+':';
    }catch{if(marked===sign)marked=key+':'} // No ha llegado: se vuelve a intentar a la próxima.
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)sendMark(true)});
  addEventListener('pagehide',()=>sendMark(true));
  document.addEventListener('change',event=>{if(event.target?.matches?.('[data-trends-year]')&&inDuel(event.target))trend?.board.syncEditor()});
  document.addEventListener('keydown',event=>{
    if(!inDuel(event.target)&&!immersion)return;
    // Enter en el valor del editor guarda el punto (no envía el trazo), como en la partida individual.
    if(event.key==='Enter'&&event.target.matches?.('[data-trends-value]')){event.preventDefault();trend?.board.storePoint()}
    // Immediate: duel.js escucha en el mismo sitio y con el mismo Escape cerraría además el duelo.
    if(event.key==='Escape'&&immersion){event.preventDefault();event.stopImmediatePropagation();leaveYear(true)}
  },true);
  addEventListener('resize',()=>trend?.board.refresh());

  window.DuelGames={GAMES,get,valid,picker,cue,question,form,mount,read,expire,retry,sent,reveal,after,review};
})();
