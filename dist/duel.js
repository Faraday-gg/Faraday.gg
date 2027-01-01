// Duelos 1 vs 1 (decisión 0023). El servidor manda (lib/duelos.mjs): aquí solo se le pregunta cada segundo
// por el estado del duelo y se pinta: avatares, barras de vida, temporizador, avisos y sonidos.
// El duelo puede ser de estimación (se pinta aquí) o de Ascensión, Traza la tendencia o Archivo Vivo: la pregunta,
// la respuesta y el resultado de esos tres los pinta duel-games.js; el marcador, el reloj, el chat y el final son comunes.
// Los tiempos (cuánto dura una ronda y cuánto queda cuando alguien responde) llegan del servidor: aquí no hay copia.
// El perfil (apodo y avatar) y el progreso (nivel, racha) se guardan en este navegador, como el resto del juego.
(()=>{
  const t=window.I18n?.de('duel')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const KEY='casi-casi:duelo:',shell=$('#duel-shell'),content=$('#duel-content'),hud=$('#duel-hud');
  const saved={get(key,fallback){try{return JSON.parse(localStorage.getItem(KEY+key))??fallback}catch{return fallback}},set(key,value){try{localStorage.setItem(KEY+key,JSON.stringify(value))}catch{}},remove(key){try{localStorage.removeItem(KEY+key)}catch{}}};
  const int=n=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:0,useGrouping:'always'}).format(n);
  // Una distancia enorme no cabe en su columna: sin decimales desde mil y abreviada desde un millón («×45 M»).
  const times=n=>'×'+new Intl.NumberFormat(window.I18n?.locale||'es-ES',n<1e6?{maximumFractionDigits:n<1000?2:0,useGrouping:'always'}:{notation:'compact',maximumFractionDigits:0}).format(n);
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Juegos del duelo (duel-games.js). El portal recuerda el último elegido; sin ese archivo solo hay estimación.
  const Games=window.DuelGames||null;
  const gameMeta=id=>Games?.get(id)||{id:'estimacion',name:t('Estimación'),short:t('Estimación'),tone:'coral',unit:t('por pregunta'),pitch:t('Misma pregunta para los dos. Quien más se aleja, pierde vida.'),how:[t('Los dos recibís la misma pregunta con una cifra por respuesta.'),t('Quien más se aleja de la cifra real pierde vida.')]};
  let chosenGame=saved.get('juego','estimacion');if(!Games?.valid(chosenGame))chosenGame='estimacion';
  // Tiempos y rondas de cada juego: los dice el servidor (acción «juegos»). Aquí solo se recuerda lo último que dijo,
  // para que el portal no salga vacío mientras llega la respuesta.
  let gameRules=saved.get('juegos',null);
  const gameInfo=id=>(Array.isArray(gameRules)?gameRules:[]).find(one=>one?.id===id)||null;
  const rulesFor=id=>gameInfo(id)?.rules||null;
  // ¿Los duelos de ese juego admiten apuesta y pagan faradios? Lo dice el servidor (`stakes`); si no lo dice, sí.
  const stakesOf=id=>gameInfo(id)?.stakes!==false;
  const span=ms=>{const seconds=Math.round(ms/1000);return seconds%60?`${seconds} s`:`${seconds/60} min`};
  // Las clasificatorias son solo de estimación: con otro juego, la partida rápida es siempre normal.
  const quickMode=game=>game==='estimacion'?window.Ranked?.mode()||'normal':'normal';

  let profile=saved.get('perfil',null);
  if(!profile||typeof profile.name!=='string')profile={name:'Jugador '+(100+Math.floor(Math.random()*900))};
  // El apodo automático se guarda y se envía en español aunque se muestre en inglés.
  const displayName=name=>/^Jugador \d+$/.test(name)?t`Jugador ${name.slice(8)}`:name;
  // El apodo también se cambia desde el perfil del personaje (progress.js).
  document.addEventListener('faraday:apodo',event=>{profile.name=event.detail.name;const input=document.getElementById('duel-name');if(input)input.value=displayName(profile.name)});
  const DAILY_FULL=3,CAPPED_FACTOR=.25,BOT_FACTOR=.5;
  const record=()=>({xp:0,wins:0,losses:0,draws:0,streak:0,best:0,lastWin:'',...saved.get('progreso',{})});
  let stats=record();
  // Al entrar o salir de la cuenta, progress.js deja aquí el historial que toca.
  document.addEventListener('faraday:historial',()=>{stats=record();if(!shell.hidden&&shown==='lobby')renderLobby()});
  // El nivel, la experiencia, los faradios y el aspecto del avatar viven en progress.js.

  let expired='',duel=null,offset=0,shown='',pollTimer=0,ticker=0,endTimer=0,lastSecond=-1,inviteCode='',parked='',revealed='',finishedPolls=0,chatWake=0,busy=false;
  let quotaState=null,quotaRequest=0,lastOfferMode='duel',lastAttempt=null;
  // missed = consultas seguidas sin respuesta y heard = cuándo contestó el servidor por última vez; prize = el premio que se
  // le ha pedido al servidor para la pantalla final; pressed = el botón que ha empezado una búsqueda.
  let missed=0,heard=0,prize=null,pressed=null;
  const serverNow=()=>Date.now()+offset;
  // ¿El duelo abierto es de un juego que pinta duel-games.js? Y su nombre, para añadirlo a los rótulos.
  const playsGame=()=>!!Games&&!!duel?.game&&duel.game!=='estimacion';
  const gameTag=()=>playsGame()?` · ${escapeHtml(gameMeta(duel.game).name)}`:'';
  // Duelo de tres (decisión 0082): duel.size===3. rival() es el primero de los otros; others() son los demás con su asiento.
  const three=()=>duel?.size===3;
  const others=()=>duel.players.map((player,seat)=>({player,seat})).filter(one=>one.seat!==duel.you);
  const me=()=>duel.players[duel.you],rival=()=>three()?others()[0]?.player:duel.players[1-duel.you];
  const joinNames=list=>{const names=list.map(name=>`<b>${escapeHtml(displayName(name))}</b>`);return names.length>1?names.slice(0,-1).join(', ')+t(' y ')+names.at(-1):names[0]||''};

  // Sonidos: tonos cortos y suaves generados en el navegador (sound.js, sin archivos). Se pueden silenciar.
  const tone=Sound.tone;let audio=null;
  const sfx={
    tap:()=>tone(520,0,.07,{gain:.03}),
    found:()=>{tone(523,0,.16,{type:'triangle'});tone(784,.13,.3,{type:'triangle'})},
    send:()=>{tone(660,0,.12);tone(990,.09,.22)},
    rival:()=>{tone(784,0,.2,{type:'triangle',gain:.07});tone(1175,.14,.4,{type:'triangle',gain:.07})},
    tick:()=>tone(880,0,.05,{gain:.022}),
    go:()=>tone(1047,0,.25,{type:'triangle'}),
    hit:()=>tone(170,0,.32,{to:55,gain:.16}),
    // Golpe seco cuando el «VS» cae en el centro de la pantalla.
    slam:()=>{tone(140,0,.45,{to:45,gain:.2});tone(1400,0,.18,{to:300,type:'triangle',gain:.035})},
    good:()=>[523,659,784].forEach((f,i)=>tone(f,i*.09,.25,{type:'triangle'})),
    even:()=>tone(440,0,.25,{type:'triangle',gain:.04}),
    win:()=>[523,659,784,1047,1319].forEach((f,i)=>tone(f,i*.11,.4,{type:'triangle',gain:.07})),
    lose:()=>[392,330,262].forEach((f,i)=>tone(f,i*.18,.45,{type:'triangle',gain:.05})),
    level:()=>[784,988,1175,1568].forEach((f,i)=>tone(f,.5+i*.08,.3,{gain:.05})),
    // Campana de ring: dos golpes con parciales inarmónicos, cuando alguien responde y arranca el reloj corto.
    bell:()=>{for(const at of [0,.34])[[1,.09,1.9],[2.76,.045,1.2],[5.4,.025,.7],[8.93,.012,.4]].forEach(([k,gain,length])=>tone(660*k,at,length,{gain}))},
    // Tensión al encontrar rival: golpe grave, latidos, dos notas que chocan y un barrido que sube.
    tension:()=>{tone(92,0,1,{to:36,gain:.2});[0,.28,1,1.28,2,2.28].forEach((at,i)=>tone(58,at,.2,{to:42,gain:i%2?.09:.14}));tone(196,0,2.9,{type:'triangle',gain:.028});tone(207.65,0,2.9,{type:'triangle',gain:.022});tone(110,.2,2.7,{type:'sawtooth',gain:.016,to:440})}
  };
  // Música del duelo: dos bucles generados con osciladores (sin archivos). 'calm' acompaña mientras se piensa, con aire
  // de curiosidad; 'rush' suena cuando alguien ha respondido y corre el reloj corto (round.rushed): más rápida y cada vez más aguda.
  const N={D2:73.42,E2:82.41,A2:110,B2:123.47,D4:293.66,E4:329.63,F4:349.23,Fs4:369.99,G4:392,A4:440,B4:493.88,C5:523.25,D5:587.33,E5:659.25};
  const CALM=[N.D4,0,N.A4,0,N.F4,N.A4,N.C5,0,N.B4,0,N.G4,0,N.E4,N.G4,N.A4,0,N.D4,0,N.A4,0,N.F4,N.A4,N.D5,0,N.C5,0,N.A4,N.G4,N.E4,0,N.F4,0];
  const RUSH=[N.E4,N.G4,N.B4,N.E5,N.B4,N.G4,N.Fs4,N.B4];
  let music=null;
  function musicStep(mode,step,at){
    if(mode==='calm'){
      const note=CALM[step%32];if(note)tone(note,at,.26,{type:'triangle',gain:.032});
      if(step%16===0)tone(N.D2,at,.9,{gain:.05});if(step%16===8)tone(N.A2,at,.9,{gain:.045});
      if(step%8===7)tone(note?note*2:1174.66,at,.18,{gain:.012});
    }else{
      const up=2**(Math.min(5,Math.floor(step/32))/12);
      tone(RUSH[step%8]*up,at,.13,{type:'triangle',gain:.034});tone((step%2?N.E2*2:N.E2)*up,at,.12,{type:'sawtooth',gain:.022});
      if(step%4===0)tone(1760,at,.03,{type:'square',gain:.012});if(step%8===4)tone(N.B2*up,at,.2,{gain:.05});
    }
  }
  function pump(){if(!music||!audio)return;while(music.next<audio.currentTime+.3){musicStep(music.mode,music.step++,Math.max(0,music.next-audio.currentTime));music.next+=music.gap}}
  function stopMusic(){if(music){clearInterval(music.timer);music=null}}
  function startMusic(mode){
    if(!Sound.on){stopMusic();return}
    if(music?.mode===mode)return;stopMusic();
    audio=Sound.context();if(!audio)return;
    music={mode,step:0,gap:mode==='calm'?.3:.165,next:audio.currentTime+.08,timer:setInterval(pump,90)};pump();
  }

  const NO_NET=t('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.');
  // Una respuesta que no salió no se perdona al volver la red: sigue sin enviar hasta que se reintente o cambie la ronda.
  const UNSENT=t('Tu respuesta no se ha enviado. Vuelve a confirmarla.');
  const news=ok=>{if(ok){missed=0;heard=Date.now()}else missed++};
  async function call(action,extra={}){
    try{
      await playerReady;
      const response=await fetch('/api/duelo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,player:playerId(),...extra}),signal:AbortSignal.timeout(8000)}),data=await response.json();
      news(response.status<500);return {ok:response.ok,status:response.status,data};
    }catch(fallo){news(false);return {ok:false,status:0,data:fallo instanceof SyntaxError?{}:{error:NO_NET}}}
  }
  // badge = la medalla destacada (decisión 0035): viaja con el avatar y el rival la ve junto al nombre.
  // bet = la apuesta elegida (decisión 0044, bets.js), o null.
  // app = en la aplicación no hay chat escrito: el servidor se lo dice al rival.
  const identity=(game=chosenGame)=>({...(window.FaradayApp?.textoLibre===false?{app:true}:{}),name:profile.name,avatar:{...Progress.look(),badge:Progress.badge()},level:Progress.level(),bet:stakesOf(game)?window.Bets?.choice()||null:null,
    gestures:Object.fromEntries(['duel','duel3','ranked'].map(mode=>[mode,Object.fromEntries(Object.entries(Progress.gestures(mode)).filter(([,value])=>value!=='default'))]))});
  const reactionMode=()=>three()?'duel3':duel?.mode==='ranked'?'ranked':'duel';
  function playerReaction(player,cue){
    const mode=reactionMode();
    if(player===me())return Progress.reaction(mode,cue);
    return Celebrations.reaction(Celebrations.normalize(player.gestures),mode,cue);
  }
  function reactionOptions(player,cue){
    const reaction=playerReaction(player,cue);
    return {reaction,zoom:reaction.clip==='desmayo'?'stage':''};
  }
  const answerReaction=(player,guess,answer)=>reactionOptions(player,Celebrations.tierOf(guess==null?Infinity:Math.max(guess/answer,answer/guess)).id);
  const betChip=player=>window.Bets?Bets.chip(player):'';
  const badge=player=>player.bot?'':Medals.chip(player.avatar?.badge);
  // El bot tiene su propio aspecto de robot (piel de metal, cascos y gafas oscuras) y siempre se llama Faraday-bot.
  const BOT_LOOK={_raw:{skin:'robot',face:'serio',hair:'calvo',hairColor:'gris',top:'plumas',topColor:'gris',trimColor:'negro',print:'',bottom:'cargo',bottomColor:'gris',shoes:'plataforma',shoesColor:'negro',hat:'',extras:['cascos','sol']}};
  const lookOf=player=>player.bot?BOT_LOOK:player.avatar;
  const avatar=(player,extra='')=>`<span class="duel-avatar ${extra}" aria-hidden="true">${Avatar.render(lookOf(player),{bust:true})}</span>`;
  // Cuerpo entero y animado para las pantallas grandes (portal, presentación, resultado de la ronda y final).
  const figure=(player,extra='',options={})=>`<span class="duel-figure ${extra}" aria-hidden="true">${Avatar.render(lookOf(player),{live:true,...options})}</span>`;
  const setView=(view,tone='')=>{shell.dataset.view=view;shell.dataset.tone=tone;shell.dataset.screen=duel?.phase||'lobby';shell.dataset.game=duel?.game||'';shell.dataset.code=duel?.code||''};
  function alertBar(html,ms=4200){const bar=$('#duel-alert');bar.innerHTML=html;bar.classList.add('show');clearTimeout(alertBar.timer);alertBar.timer=setTimeout(hideAlert,ms)}
  // Escondido, el aviso se vacía (tras fundirse): con opacidad 0 el lector de pantalla lo seguía leyendo como si fuera de ahora.
  function hideAlert(){const bar=$('#duel-alert');clearTimeout(alertBar.timer);bar.classList.remove('show');alertBar.timer=setTimeout(()=>bar.innerHTML='',300)}
  // Lo que se oye al resolver (la pantalla pasa sola): la cifra o el año real, cómo has quedado y la vida que se pierde.
  function sayReveal(){
    const round=duel.round,mine=round.guesses[duel.you],game=playsGame(),line=content.querySelector('.duel-outcome').cloneNode(true);line.querySelector('small')?.remove();
    const suya=game?null:enTuUnidad(round.number,round.question,round.answer,mine);
    const real=suya?.original?t`La cifra real es ${rounded(suya.real.cifra)} ${suya.real.unidad}, que son ${rounded(suya.original.cifra)} ${suya.original.unidad}.`:suya?t`La cifra real es ${rounded(suya.real.cifra)} ${suya.real.unidad}.`:round.reveal?.year?t`El año real es ${round.reveal.year}.`:'';
    const yours=mine==null?(isOut(round)?t('Estás fuera.'):t('No has respondido a tiempo.')):game?t`Sumas ${int(round.points[duel.you])} puntos.`:distancia(mine,round.answer);
    decir($('#duel-layout'),`${real} ${yours} ${line.textContent}`.trim());
  }
  let warned='',warn=null; // Avisos hablados del reloj (round-timer.js); con un plazo nuevo se empieza de cero.

  // Lo que no puede perderse de vista aunque la tarjeta se desplace o el teclado se coma media pantalla: en la cabecera, un
  // reloj pequeño cuando el de la pregunta no se ve y la señal de «Sin conexión»; y el aviso del rival, fijo bajo ella (data-away).
  const scroller=shell.querySelector('.duel-panel'),head=scroller.querySelector('.game-bar'),card=shell.querySelector('.duel-card'),status=document.createElement('span');
  status.className='duel-status';status.setAttribute('role','status');status.hidden=true;head.querySelector('.game-brand').after(status);
  // Un duelo a la vista que aún no ha terminado (también esperando rival).
  const live=()=>!shell.hidden&&!!duel&&duel.phase!=='finished';
  // Sin conexión: dos consultas seguidas sin respuesta (una, si el aparato ya sabe que no hay red) o 7 s sin noticias.
  const offline=()=>live()&&(missed>(navigator.onLine===false||window.FaradayApp?.conectada===false?0:1)||Date.now()-heard>7000);
  // Al volver la red, el error de cuando no la había ya no viene a cuento.
  const forgive=()=>{for(const one of [$('#duel-help'),$('#duel-error')])if(one?.textContent===NO_NET)one.textContent=''};
  function paintHead(){
    const off=offline(),edge=head.getBoundingClientRect().bottom,clock=duel?.phase==='question'?$('#duel-timer'):null,small=!off&&!!clock&&clock.getBoundingClientRect().bottom<edge+4;
    const kind=off?'off':small?'clock':'';
    if((status.dataset.kind||'')!==kind){
      status.dataset.kind=kind;status.hidden=!kind;
      status.innerHTML=off?`<b>${t('Sin conexión')}</b><small>${t('Reconectando…')}</small>`:small?`<span class="duel-status-time" aria-hidden="true">${LOBBY_ICON.clock}<b></b></span>`:'';
      shell.dataset.net=off?'off':'';updateRivalState();
      if(!off)forgive();
    }
    if(small){status.querySelector('b').textContent=$('#duel-time').textContent;for(const name of ['is-rush','is-last'])status.firstElementChild.classList.toggle(name,clock.classList.contains(name))}
    const away=card.getBoundingClientRect().top<edge-8;shell.dataset.away=away?'1':'';if(away)shell.style.setProperty('--head',edge+'px');
  }
  scroller.addEventListener('scroll',()=>{if(live())paintHead()},{passive:true});
  // En la web del móvil el teclado no encoge la página: la tapa, y el navegador la corre hasta el campo (la cabecera se iba por
  // arriba). Mientras se escribe, el duelo ocupa solo lo que se ve. En la aplicación, el propio teléfono encoge la página.
  const vv=window.visualViewport;
  function fit(event){
    const field=document.activeElement,on=!shell.hidden&&vv.scale<1.05&&innerHeight-vv.height>120&&content.contains(field);
    shell.style.top=on?vv.offsetTop+'px':'';shell.style.height=on?vv.height+'px':'';shell.classList.toggle('is-typing',on);
    if(on&&event?.type==='resize')field.scrollIntoView({block:'nearest'});
  }
  if(vv)for(const name of ['resize','scroll'])vv.addEventListener(name,fit);

  function offerMode(){
    if(duel?.players?.some(player=>player.bot))return 'practice';
    if(three())return 'duel3';
    return duel?.mode==='ranked'?'ranked':lastOfferMode;
  }
  function paintQuota(data,mode=offerMode(),focus=false){
    if(shell.hidden||(shown!=='lobby'&&shell.dataset.screen!=='end'))return;
    let slot=content.querySelector('[data-duel-plan]');
    if(!slot&&focus){slot=document.createElement('div');slot.dataset.duelPlan='';content.append(slot)}
    if(!slot)return;
    if(data?.plus||data?.limit===null){slot.innerHTML='';return}
    const valid=Number.isInteger(data?.limit)&&data.limit>=0&&Number.isInteger(data?.played)&&data.played>=0;
    slot.innerHTML=window.PlusOffers?.render(mode,{...(typeof data?.plus==='boolean'?{plus:data.plus}:{}),
      ...(valid?{limit:data.limit,remaining:Math.max(0,data.limit-data.played),exhausted:data.played>=data.limit,compact:data.played<data.limit}:{compact:true})})||'';
    if(valid&&data.played>=data.limit&&!data.plus)slot.insertAdjacentHTML('beforeend',`<div data-continue-slot="${mode}"></div>`);
    if(focus&&slot.firstElementChild){slot.tabIndex=-1;slot.focus();slot.scrollIntoView({block:'center',behavior:reduced()?'auto':'smooth'})}
  }
  async function refreshQuota(){
    const slot=content.querySelector('[data-duel-plan]'),request=++quotaRequest;
    if(!slot)return;
    const response=await call('limite');
    if(request!==quotaRequest||!slot.isConnected||shell.hidden)return;
    quotaState=response.ok?response.data:null;
    paintQuota(quotaState);
  }

  // Marcador: avatar, nombre, nivel y barra de vida de cada jugador. La vida perdida se queda un momento
  // marcada en la barra antes de desaparecer, y la cifra del golpe sube flotando.
  function renderHud(){
    hud.classList.toggle('is-three',three());
    const vitals=who=>`<div class="duel-vitals"><span class="hp-num" data-hp-num="${who}"></span><strong class="duel-boost" data-boost="${who}" title="${t('Multiplicador de daño')}" hidden><span class="sr-only">${t('Multiplicador de daño: ')}</span><span data-boost-value></span></strong></div>`;
    if(three()){
      const card=(player,seat)=>`<div class="duel-player${player.hp<=0?' is-out':''}" data-side="${seat===duel.you?'you':'rival'}" data-seat="${seat}">${avatar(player)}<div class="duel-who"><span class="duel-name">${seat===duel.you?t('Tú'):escapeHtml(displayName(player.name))}</span>${badge(player)}${betChip(player)}<span class="duel-level">${t`Nv. ${player.level}`}</span><span class="duel-check" data-check="${seat}" hidden>✓</span></div><div class="hp" role="img" data-hp="${seat}"><i class="hp-ghost"></i><i class="hp-fill"></i></div>${vitals(seat)}</div>`;
      hud.innerHTML=`<div class="duel-mid"><span id="duel-round"></span><b id="duel-mult"></b></div>`+[duel.you,...others().map(one=>one.seat)].map(seat=>card(duel.players[seat],seat)).join('');
      hud.hidden=false;hud.dataset.duel=duel.id;setHp(false);paintFighters();return;
    }
    const side=(player,who)=>`<div class="duel-player" data-side="${who}">${avatar(player)}<div class="duel-who"><span class="duel-name">${escapeHtml(displayName(player.name))}</span>${badge(player)}${betChip(player)}<span class="duel-level">${player.bot?t('Bot'):t`Nv. ${player.level}`}</span>${window.Ranked&&duel.mode==='ranked'?Ranked.chip(player.rank):''}<span class="duel-check" data-check="${who}" hidden>✓</span></div><div class="hp" role="img" data-hp="${who}"><i class="hp-ghost"></i><i class="hp-fill"></i></div>${vitals(who)}</div>`;
    hud.innerHTML=side(me(),'you')+`<div class="duel-mid"><span id="duel-round"></span><b id="duel-mult"></b></div>`+side(rival(),'rival');
    hud.hidden=false;hud.dataset.duel=duel.id;setHp(false);paintFighters();
  }
  // Personajes de cuerpo entero a cada lado de la tarjeta (solo en 1 vs 1 y si la pantalla es ancha; en el móvil no
  // caben y se ocultan con CSS). Cada uno mira hacia la tarjeta. voice.js les pone data-talking="1" mientras ese
  // jugador habla por la voz, y avatar3d.js les mueve la boca. Solo se rehacen si cambia el duelo o el aspecto.
  const fighters=document.createElement('div');fighters.className='duel-fighters';fighters.setAttribute('aria-hidden','true');
  shell.querySelector('.duel-card').prepend(fighters);
  function paintFighters(){
    if(three()){fighters.replaceChildren();fighters.dataset.key='';return}
    const key=duel.id+JSON.stringify([lookOf(me()),lookOf(rival())]);
    if(fighters.dataset.key===key&&fighters.childElementCount)return;
    fighters.dataset.key=key;
    const one=(player,who)=>`<div class="duel-fighter" data-side="${who}" data-talking="0">${Avatar.render(lookOf(player),{live:true,turn:who==='you'?.45:-.45})}</div>`;
    fighters.innerHTML=one(me(),'you')+one(rival(),'rival');
  }
  function setHp(animate=true){
    for(const [who,player] of three()?duel.players.map((one,seat)=>[String(seat),one]):[['you',me()],['rival',rival()]]){
      const bar=hud.querySelector(`[data-hp="${who}"]`),number=hud.querySelector(`[data-hp-num="${who}"]`);if(!bar)continue;
      const ratio=player.hp/duel.maxHp,previous=Number(bar.dataset.value??player.hp);
      bar.style.setProperty('--hp',ratio);bar.dataset.level=ratio>.5?'high':ratio>.25?'mid':'low';bar.dataset.value=player.hp;bar.parentElement.classList.toggle('is-out',player.hp<=0);
      bar.setAttribute('aria-label',t`Vida de ${displayName(player.name)}: ${int(player.hp)} de ${int(duel.maxHp)}`);
      if(animate&&previous>player.hp){
        const hit=document.createElement('span');hit.className='hp-hit';hit.textContent='−'+int(previous-player.hp);bar.parentElement.append(hit);setTimeout(()=>hit.remove(),1900);
        bar.parentElement.classList.remove('is-hit');void bar.offsetWidth;bar.parentElement.classList.add('is-hit');
        count(number,previous,player.hp,900);
      }else number.textContent=int(player.hp);
    }
  }
  function count(element,from,to,ms,format=int){
    if(!element)return;if(reduced()){element.textContent=format(to);return}
    const start=performance.now(),step=now=>{if(!element.isConnected)return;const avance=Math.min(1,(now-start)/ms);element.textContent=format(from+(to-from)*(1-(1-avance)**3));if(avance<1)requestAnimationFrame(step)};
    requestAnimationFrame(step);setTimeout(()=>{if(element.isConnected)element.textContent=format(to)},ms+300);
  }
  function setRoundInfo(){
    const round=duel.round;if(!round||!$('#duel-round'))return;
    $('#duel-round').textContent=t`Ronda ${round.number}`;
    $('#duel-mult').textContent=round.multipliers?t('Daño'):t`Daño ${times(round.multiplier)}`;
    for(const [who,index] of three()?duel.players.map((one,seat)=>[String(seat),seat]):[['you',duel.you],['rival',1-duel.you]]){
      const check=hud.querySelector(`[data-check="${who}"]`);
      check.hidden=!(duel.phase==='question'&&round.answered[index]);
      const boost=hud.querySelector(`[data-boost="${who}"]`),value=round.multipliers?.[index];
      boost.hidden=value==null;
      if(value==null)continue;
      const label=times(value),number=boost.querySelector('[data-boost-value]');
      if(number.textContent!==label){
        number.textContent=label;
        boost.classList.toggle('is-boosted',value>1);
      }
    }
  }
  function nextRoundNote(round){
    if(round.nextMultipliers){
      const winner=round.nextMultipliers.findIndex((value,seat)=>value>round.multipliers[seat]);
      if(winner===duel.you)return t`Tu daño sube a <b>${times(round.nextMultipliers[winner])}</b> en la siguiente ronda.`;
      if(winner>=0)return t`${joinNames([duel.players[winner].name])} sube a <b>${times(round.nextMultipliers[winner])}</b> en la siguiente ronda.`;
    }else if(round.nextMultiplier>round.multiplier){
      return t`Atención: en la siguiente ronda el daño sube a ${times(round.nextMultiplier)}.`;
    }
    return t('Prepárate para la siguiente pregunta.');
  }

  // Iconos del portal: trazos sencillos que heredan el color del texto.
  const svg=(body,width=2)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  const LOBBY_ICON={
    pencil:svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',2.2),
    friends:svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.3.2 3.9 1.7 4.4 4.4"/>'),
    three:svg('<circle cx="12" cy="5.5" r="2.6"/><circle cx="5" cy="17" r="2.6"/><circle cx="19" cy="17" r="2.6"/><path d="m10.6 8-3.9 6.6M13.4 8l3.9 6.6M7.8 17h8.4" stroke-dasharray="2 2.4"/>'),
    bot:svg('<rect x="4.5" y="8" width="15" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.2h5"/><circle cx="12" cy="3.5" r="1"/><path d="M2.5 12.5v3M21.5 12.5v3"/>'),
    shield:svg('<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8 7.5 9.5 4.4-1.5 7.5-4.9 7.5-9.5V6z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>'),
    code:svg('<rect x="3" y="6.5" width="18" height="11" rx="2.5"/><path d="M7 12h.01M10.3 12h.01M13.7 12h.01M17 12h.01"/>',2.4),
    lock:svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',2.4),
    heart:svg('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>'),
    clock:svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>'),
    bolt:svg('<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/>')
  };
  const BOLT=`<span class="duel-bolt" aria-hidden="true">${LOBBY_ICON.bolt}</span>`;
  // Pantallas
  function renderLobby(message=''){
    if(shown!=='lobby')scroller.scrollTop=0;
    duel=null;shown='lobby';paintHead();hud.hidden=true;hideVersus(true);setView('result');stopTimers();saved.remove('actual');window.DuelChat?.reset();window.Voice?.reset();
    const progress=Progress.info();
    // El juego elegido en el selector decide a qué son la partida rápida, los retos con código y la práctica.
    const estimation=chosenGame==='estimacion',meta=gameMeta(chosenGame);
    lastOfferMode=estimation&&window.Ranked?.mode()==='ranked'?'ranked':'duel';
    // Portal de duelos (decisión 0168): un botón grande para jugar ya, los demás modos como fichas de color con su
    // icono, y los bloqueos con candado y nivel en vez de párrafos. Las reglas van como iconos y el detalle, plegado.
    const ranked=estimation&&window.Ranked?.unlocked()?Ranked.mode()==='ranked':false,rankedLevel=window.Ranked?.MIN_LEVEL||10;
    const record=stats.wins+stats.losses+stats.draws;
    content.innerHTML=`<h2 id="duel-title" class="sr-only">${t('Duelos')}</h2>
${inviteCode?`<div class="duel-invite"><p><strong>${t('Te han retado a un duelo.')}</strong> ${t`Código ${escapeHtml(inviteCode)}`}</p><button class="game-primary" type="button" data-duel="accept">${t('Aceptar el duelo')}</button></div>`:''}
<div class="lobby-me">
  <div class="lobby-me-avatar">${avatar({avatar:Progress.look()})}<button type="button" class="duel-edit" data-open-profile-inline="armario" aria-label="${t('Personalizar avatar')}" title="${t('Personalizar avatar')}">${LOBBY_ICON.pencil}</button></div>
  <div class="lobby-me-info">
    <label class="lobby-name"><span class="sr-only">${t('Tu apodo')}</span><input id="duel-name" type="text" maxlength="16" autocomplete="nickname" value="${escapeHtml(displayName(profile.name))}"></label>
    <div class="lobby-level"><span class="lobby-level-num" aria-label="${t`Nivel ${progress.level}`}">${progress.level}</span><div class="lobby-xpbar" role="img" aria-label="${t`${int(progress.done)} de ${int(progress.need)} XP`}"><i style="--xp:${progress.ratio}"></i></div><small>${int(progress.done)}/${int(progress.need)}</small></div>
  </div>
  <ul class="lobby-record" aria-label="${t('Tu historial')}">${record?`<li title="${t('Victorias')}"><span class="lobby-dot is-win" aria-hidden="true"></span><b>${stats.wins}</b><span class="sr-only">${t(' victorias')}</span></li><li title="${t('Derrotas')}"><span class="lobby-dot is-loss" aria-hidden="true"></span><b>${stats.losses}</b><span class="sr-only">${t(' derrotas')}</span></li>${stats.streak?`<li class="is-streak" title="${t('Racha de victorias')}"><span aria-hidden="true">🔥</span><b>${stats.streak}</b><span class="sr-only">${t(' de racha')}</span></li>`:''}`:`<li class="is-new">${t('Sin duelos aún')}</li>`}</ul>
</div>
${Games?Games.picker(chosenGame):''}
${estimation&&window.Ranked?.unlocked()?Ranked.lobby():''}
<section class="${estimation?'lobby-hero':'lobby-stage'}${ranked?' is-ranked':''}"${estimation?'':` data-tone="${meta.tone}"`} aria-labelledby="lobby-hero-title">
  <div class="lobby-vs" aria-hidden="true">${figure({avatar:Progress.look()},'lobby-you')}<span class="lobby-vs-mark">VS</span><span class="lobby-ghost">?</span></div>
  <div class="lobby-hero-text"><h3 id="lobby-hero-title">${ranked?t('Clasificatoria'):estimation?t('Partida rápida'):t`Partida rápida · ${escapeHtml(meta.short)}`}</h3><p>${escapeHtml(meta.pitch)}</p></div>
  <button class="lobby-play" type="button" data-duel="${estimation?'quick':'play'}">${ranked?t('Buscar rival'):t('Jugar')}</button>
</section>
<div id="duel-bets">${betsMarkup()}</div>
<p class="form-error" id="duel-error" role="alert">${escapeHtml(message)}</p>
<div class="lobby-modes">
  <button type="button" class="lobby-tile" data-tone="cian" data-duel="friends" aria-haspopup="dialog"><span class="lobby-tile-art" aria-hidden="true">${LOBBY_ICON.friends}</span><b>${t('Con amigos')}</b><small>${t('Enlace o código')}</small></button>
  <button type="button" class="lobby-tile" data-tone="violeta" data-duel="quick3"><span class="lobby-tile-flag">${t('Nuevo')}</span><span class="lobby-tile-art" aria-hidden="true">${LOBBY_ICON.three}</span><b>${t('Duelo de tres')}</b><small>${t('1 vs 1 vs 1')}</small></button>
  <button type="button" class="lobby-tile" data-tone="verde" data-duel="practice"><span class="lobby-tile-art" aria-hidden="true">${LOBBY_ICON.bot}</span><b>${t('Práctica')}</b><small>${t('Contra Faraday-bot')}</small></button>
  ${estimation&&window.Ranked&&!Ranked.unlocked()?`<button type="button" class="lobby-tile is-locked" data-tone="mostaza" data-ranked-mode="ranked" aria-disabled="true"><span class="lobby-tile-art" aria-hidden="true">${LOBBY_ICON.shield}</span><span class="lobby-tile-lock" aria-hidden="true">${LOBBY_ICON.lock}</span><b>${t('Clasificatoria')}</b><small>${t`Nivel ${rankedLevel}`}</small><span class="lobby-tile-meter" role="img" aria-label="${t`Nivel ${progress.level} de ${rankedLevel}`}"><i style="--p:${Math.min(1,progress.level/rankedLevel)}"></i></span></button>`
    :`<button type="button" class="lobby-tile" data-tone="rosa" data-duel="friends" data-focus="code" aria-haspopup="dialog"><span class="lobby-tile-art" aria-hidden="true">${LOBBY_ICON.code}</span><b>${t('Tengo un código')}</b><small>${t('Únete a un duelo')}</small></button>`}
</div>
<div id="duel-bets-note">${betsNote()}</div>
<div data-duel-plan></div>
<ul class="lobby-rules" id="duel-rules" aria-label="${t('Reglas del duelo')}">${rulesMarkup()}</ul>
<details class="lobby-how"><summary>${t('¿Cómo se juega?')}</summary><ol id="duel-how">${howMarkup()}</ol></details>
<dialog class="lobby-sheet" id="duel-friends" aria-labelledby="duel-friends-title">
  <div class="lobby-sheet-head"><h3 id="duel-friends-title">${t('Jugar con amigos')}</h3><button type="button" class="lobby-sheet-close" data-duel="friends-close" aria-label="${t('Cerrar')}"><i class="icon-x" aria-hidden="true"></i></button></div>
  ${Games?`<p class="lobby-sheet-game">${t`Duelo de <b>${escapeHtml(meta.name)}</b>. El juego se elige en el portal.`}</p>`:''}
  <div class="lobby-sheet-options">
    <button type="button" class="lobby-option" data-tone="cian" data-duel="friend"><span class="lobby-tile-art" aria-hidden="true">${LOBBY_ICON.friends}</span><span><b>${t('Retar a un amigo')}</b><small>${t('1 vs 1 · te damos un enlace')}</small></span></button>
    <button type="button" class="lobby-option" data-tone="violeta" data-duel="friend3"><span class="lobby-tile-art" aria-hidden="true">${LOBBY_ICON.three}</span><span><b>${t('Retar a dos amigos')}</b><small>${t('1 vs 1 vs 1 · te damos un enlace')}</small></span></button>
  </div>
  <form class="duel-join lobby-join" id="duel-join"><label for="duel-code">${t('¿Te han pasado un código?')}</label><div><input id="duel-code" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="${t('ABC123')}"><button class="game-primary" type="submit">${t('Unirme')}</button></div><p class="form-error" id="duel-join-error" role="alert"></p></form>
</dialog>`;
    if(estimation){window.Ranked?.paint();if(window.Ranked?.unlocked())Ranked.refresh()}
    refreshQuota();
  }
  // Reglas del portal: la vida y los dos tiempos del juego elegido, tal como los dice el servidor.
  function rulesMarkup(){
    const rules=rulesFor(chosenGame),meta=gameMeta(chosenGame);
    return `<li>${LOBBY_ICON.heart}<b>${int(6000)}</b><small>${t('de vida')}</small></li><li>${LOBBY_ICON.clock}<b>${rules?span(rules.roundMs):'…'}</b><small>${escapeHtml(meta.unit)}</small></li><li>${LOBBY_ICON.bolt}<b>${rules?span(rules.rushMs):'…'}</b><small>${t('si responde tu rival')}</small></li>`;
  }
  // «¿Cómo se juega?»: los pasos del juego elegido y cuántas rondas dura, que también lo dice el servidor.
  function howMarkup(){
    const meta=gameMeta(chosenGame),turns=rulesFor(chosenGame)?.maxRounds;
    return `${meta.how.map(step=>`<li>${escapeHtml(step)}</li>`).join('')}<li>${t('Tu daño empieza en ×1 y sube +0,5 por cada ronda que ganas.')}</li><li>${t('En la práctica el daño empieza suave (×0,2) y sube en cada ronda.')}</li><li>${turns?t`Gana quien deja al otro sin vida o tiene más tras ${turns} rondas.`:t('Gana quien deja al otro sin vida o tiene más al acabar las rondas.')}</li>`;
  }
  // Apuestas del portal: el selector (bets.js) si el juego las admite y ya hay nivel para ellas. En un juego sin
  // apuestas (Archivo Vivo) no hay selector, y debajo de los modos se dice por qué con una línea (tampoco pagan faradios: finishStats).
  const betsLocked=()=>(window.Bets?Bets.picker():'').includes('is-locked');
  function betsMarkup(){return !window.Bets||!stakesOf(chosenGame)||betsLocked()?'':Bets.picker()}
  function betsNote(){
    if(!window.Bets)return '';
    if(!stakesOf(chosenGame))return `<p class="lobby-soon">${LOBBY_ICON.lock}<span>${t`En ${escapeHtml(gameMeta(chosenGame).name)} no hay apuestas ni faradios en juego`}</span></p>`;
    return betsLocked()?`<p class="lobby-soon">${t`${LOBBY_ICON.lock}<span>Apuestas en el nivel ${window.Ranked?.MIN_LEVEL||10}</span>`}</p>`:'';
  }
  async function loadGames(){
    const response=await call('juegos');
    if(!response.ok||!Array.isArray(response.data.games))return;
    const before=JSON.stringify(gameRules);
    gameRules=response.data.games;saved.set('juegos',gameRules);
    if(shown!=='lobby'||JSON.stringify(gameRules)===before)return;
    // Lo que el portal había pintado con datos viejos (o sin datos, en la primera visita) se pone al día sin repintarlo entero.
    const paint=(id,html)=>{const slot=document.getElementById(id);if(slot&&slot.innerHTML!==html)slot.innerHTML=html};
    paint('duel-rules',rulesMarkup());paint('duel-how',howMarkup());
    if(!stakesOf(chosenGame)||!$('#bet-picker'))paint('duel-bets',betsMarkup());
    paint('duel-bets-note',betsNote());
  }
  function openFriends(code=false){const sheet=$('#duel-friends');if(sheet&&!sheet.open){sheet.showModal();sheet.querySelector(code?'#duel-code':'[data-duel=friend]')?.focus()}}
  function closeFriends(){const sheet=$('#duel-friends');if(sheet?.open)sheet.close()}
  // En un teléfono el botón abre la hoja de compartir; donde no la hay, copia.
  const SHARE_LABEL=navigator.share?t('Compartir enlace'):t('Copiar enlace');
  // La revancha y el reto a un amigo le llegan solos a esa persona: la espera lo dice y deja el código en segundo plano.
  // who = {kind:'revancha'|'reto', name, gone: quién se fue del duelo anterior (puede no ver la revancha), lobby: el reto sale del
  // lobby, donde llega como un aviso de 30 s}; se recuerda por si se recarga la página.
  const called=()=>{const who=saved.get('espera',null);return who&&who.id===duel?.id?who:null};
  function renderWaitingThree(){
    hud.hidden=true;setView('result');
    const who=called(),friend=!duel.public,link=`${location.origin}${location.pathname}?duelo=${duel.code}`,missing=3-duel.players.length;
    const gone=who?.gone?escapeHtml(Array.isArray(who.names)?who.names.map(displayName).join(t(' y ')):displayName(who.gone)):'';
    const note=who?who.gone?missing===1?t`${gone} abandonó: puede que no vea el aviso. Empieza en cuanto entre quien falta.`:t`${gone} abandonó: puede que no vea el aviso. Empieza en cuanto entren los dos.`:missing===1?t('Ya les ha salido el aviso: empieza en cuanto entre quien falta.'):t('Ya les ha salido el aviso: empieza en cuanto entren los dos.')
      :friend?missing===1?t('Empieza en cuanto entre quien falta con el enlace o el código.'):t`Empieza en cuanto entren los ${missing} que faltan con el enlace o el código.`
      :missing===1?t('Falta 1: emparejando con quien entre.'):t`Faltan ${missing}: emparejando con quien entre.`;
    content.innerHTML=`<p class="duel-kicker">${who?t('Duelo de tres · revancha'):friend?t('Duelo de tres · con amigos'):t('Duelo de tres · partida rápida')}${gameTag()}</p>
<div class="duel-search is-three">${duel.players.map(player=>figure(player,'mid')).join('')}${'<span class="duel-avatar big ghost" aria-hidden="true">?</span>'.repeat(missing)}</div>
<h2 id="duel-title">${who?t('Esperando a que acepten la revancha'):friend?t('Comparte el código'):t('Buscando rivales…')}</h2>
${friend&&!who?`<p class="duel-code" aria-label="${t('Código del duelo')}">${duel.code}</p>`:''}
<p class="duel-note">${t`${duel.players.length} de 3 en la sala.`} ${note}</p>
${friend?`<div class="duel-modes"><button class="${who?'game-secondary':'game-primary'}" type="button" data-duel="share" data-link="${link}">${SHARE_LABEL}</button></div>${who?`<p class="duel-note">${t`Código: <b>${duel.code}</b>`}</p>`:''}`:''}
<button class="duel-link" type="button" data-duel="cancel">${t('Cancelar')}</button>`;
  }
  // La práctica crea una sala y enseguida pide el bot: entre medias no se enseña el código para un amigo.
  let preparing=false;
  function renderWaiting(){
    if(three())return renderWaitingThree();
    if(preparing){
      hud.hidden=true;setView('result');
      content.innerHTML=`<p class="duel-kicker">${t('Práctica')}${gameTag()}</p>
<div class="duel-search">${figure(me(),'mid')}<span class="duel-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="duel-avatar big ghost" aria-hidden="true">?</span></div>
<h2 id="duel-title">${t('Preparando la práctica…')}</h2>
<button class="duel-link" type="button" data-duel="cancel">${t('Cancelar')}</button>`;
      return;
    }
    hud.hidden=true;setView('result');
    const who=called(),friend=!duel.public,link=`${location.origin}${location.pathname}?duelo=${duel.code}`,name=escapeHtml(displayName(who?.name||''));
    content.innerHTML=`<p class="duel-kicker">${who?who.kind==='reto'?who.lobby?t`Reto a ${name}`:t('Reto a un amigo'):t('Revancha'):friend?t('Duelo con un amigo'):duel.mode==='ranked'?t('Clasificatoria'):t('Partida rápida')}${gameTag()}</p>
<div class="duel-search">${figure(me(),'mid')}<span class="duel-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="duel-avatar big ghost" aria-hidden="true">?</span></div>
<h2 id="duel-title">${who?who.kind==='reto'?t`Esperando a que ${name} acepte el reto`:t`Esperando a que ${name} acepte la revancha`:friend?t('Comparte el código'):t('Buscando rival…')}</h2>
${who?`<p class="duel-note" id="duel-wait-note">${who.gone?t('Abandonó el duelo: puede que no vea el aviso. Pásale el enlace o busca otro rival.'):(who.lobby?t('Le ha salido el aviso: tiene 30 segundos para aceptar.'):who.kind==='reto'?t('Lo tiene en vuestro chat.'):t('Ya le ha salido el aviso.'))+' '+t('El duelo empieza en cuanto acepte.')}</p><div class="duel-modes" id="duel-late"${who.gone?'':' hidden'}><button class="game-primary" type="button" data-duel="again">${t('Nuevo rival')}</button></div><div class="duel-modes"><button class="game-secondary" type="button" data-duel="share" data-link="${link}">${SHARE_LABEL}</button><button class="game-secondary" type="button" data-duel="bot">${t('Practicar con el bot')}</button></div><p class="duel-note">${t`Código: <b>${duel.code}</b>`}</p>`
:friend?`<p class="duel-code" aria-label="${t('Código del duelo')}">${duel.code}</p><p class="duel-note">${t('El duelo empieza en cuanto tu amigo abra el enlace o escriba el código.')}</p><div class="duel-modes"><button class="game-primary" type="button" data-duel="share" data-link="${link}">${SHARE_LABEL}</button><button class="game-secondary" type="button" data-duel="bot">${t('Practicar con el bot')}</button></div>`
:`<p class="duel-note" id="duel-wait-note">${t('Emparejando con la primera persona que entre.')}</p><div class="duel-modes" id="duel-bot-offer" hidden><button class="game-primary" type="button" data-duel="bot">${t('Jugar contra Faraday-bot')}</button></div>`}
<button class="duel-link" type="button" data-duel="cancel">${t('Cancelar')}</button>`;
  }
  function renderIntro(){
    renderHud();hud.hidden=true;setView('question','coral');
    content.innerHTML=`<p class="duel-kicker">${t('Rival encontrado')}${gameTag()}</p><h2 id="duel-title">${t`${escapeHtml(displayName(me().name))} contra ${escapeHtml(displayName(rival().name))}`}</h2><p class="duel-note">${t`${int(duel.maxHp)} de vida cada uno.`} ${duel.round.multipliers?t('Tu daño empieza en ×1 y sube +0,5 cada vez que ganas una ronda.'):t('El daño empieza flojo y sube en cada ronda.')}</p>`;
    showVersus();sfx.tension();
    // En la pantalla «VS» se dice a qué se va a jugar cuando no es el duelo de estimación de siempre.
    if(playsGame()&&versus)versus.insertAdjacentHTML('beforeend',`<p class="versus-game">${t`Duelo de ${escapeHtml(gameMeta(duel.game).name)}`}</p>`);
  }
  // Pantalla «VS» a toda pantalla al encontrar rival: cada jugador entra por su lado en una franja diagonal, con el avatar
  // en grande y el apodo debajo; el VS cae en el centro con un destello. Dura lo que la fase «intro» del servidor (5 s)
  // y se va en cuanto empieza la primera pregunta.
  let versus=null;
  function showVersus(){
    hideVersus(true);
    if(three()){
      const card=(player,seat)=>`<div class="versus-card" data-seat="${seat}" data-you="${seat===duel.you}"><div class="versus-figure">${Avatar.render(lookOf(player),{live:true,emote:seat===duel.you?'wave':'',turn:(seat-1)*.4})}</div><div class="versus-tag"><small>${seat===duel.you?t('Tú'):t('Rival')}</small><strong>${escapeHtml(displayName(player.name))}</strong><span class="versus-meta">${badge(player)}<b>${t`Nv. ${player.level}`}</b>${betChip(player)}</span></div></div>`;
      versus=document.createElement('div');versus.className='duel-versus is-three';
      versus.innerHTML=`<div class="versus-cards">${duel.players.map(card).join('')}</div><span class="versus-flash" aria-hidden="true"></span><span class="versus-mark" aria-hidden="true">VS</span><p class="versus-count" aria-live="polite"><span class="sr-only">${t('El duelo empieza en ')}</span><span id="duel-countdown">${Math.max(1,Math.ceil((duel.round.startsAt-serverNow())/1000))}</span></p>`;
      shell.append(versus);if(!reduced())setTimeout(()=>{if(versus)sfx.slam()},520);return;
    }
    const ranked=player=>window.Ranked&&duel.mode==='ranked'?Ranked.chip(player.rank):'';
    const side=(player,who)=>`<div class="versus-side" data-side="${who}"><span class="versus-band" aria-hidden="true"></span><div class="versus-player"><div class="versus-figure">${Avatar.render(lookOf(player),{live:true,emote:who==='you'?'wave':'',turn:who==='you'?.45:-.45})}</div><div class="versus-tag"><small>${who==='you'?t('Tú'):player.bot?t('Bot de práctica'):t('Rival')}</small><strong>${escapeHtml(displayName(player.name))}</strong><span class="versus-meta">${badge(player)}${player.bot?'':`<b>${t`Nv. ${player.level}`}</b>`}${ranked(player)}${betChip(player)}</span></div></div></div>`;
    versus=document.createElement('div');versus.className='duel-versus';
    versus.innerHTML=side(me(),'you')+side(rival(),'rival')+`<span class="versus-flash" aria-hidden="true"></span><span class="versus-mark" aria-hidden="true">VS</span><p class="versus-count" aria-live="polite"><span class="sr-only">${t('El duelo empieza en ')}</span><span id="duel-countdown">${Math.max(1,Math.ceil((duel.round.startsAt-serverNow())/1000))}</span></p>`;
    shell.append(versus);
    if(!reduced())setTimeout(()=>{if(versus)sfx.slam()},520);
  }
  function hideVersus(now=false){
    const element=versus;versus=null;if(!element)return;
    if(now||reduced()){element.remove();return}
    element.classList.add('is-out');setTimeout(()=>element.remove(),500);
  }
  function renderQuestion(){
    if(hud.dataset.duel!==duel.id||hud.hidden)renderHud();
    const round=duel.round,q=round.question,game=playsGame(),asked=game?Games.question(duel):`<h2 id="duel-title">${q.title}</h2>${q.image?questionMedia(q,{eager:true,links:false}):''}`;switchWorkspace(`duelo:${duel.id}:${round.number}`);if(game)panel.hidden=true;
    setView('question',game?gameMeta(duel.game).tone:window.CATEGORIES?.[q.category]?.tone||'coral');setHp(false);setRoundInfo();
    content.innerHTML=`<div class="duel-top"><span class="duel-kicker">${t`Ronda ${round.number}`}</span><div class="duel-tools"><div class="duel-timer" id="duel-timer" role="timer" aria-label="${t('Tiempo restante')}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/></svg><b id="duel-time"></b></div></div></div>
<div class="duel-timebar" aria-hidden="true"><i id="duel-timebar"></i></div>
${asked}${asked.includes('id="duel-answer"')?'':'<div id="duel-answer"></div>'}`;
    lastSecond=-1;expired='';renderAnswerBox(true);if(game)Games.after?.(duel,content);sfx.go();
    const done=duel.players.flatMap((player,seat)=>seat!==duel.you&&round.answered[seat]?[player]:[]);
    if(done.length&&round.yourGuess==null)alertBar(`${avatar(done[0],'tiny')}<span>${already(done.map(player=>player.name))}</span>`);
  }
  const already=names=>names.length>1?t`${joinNames(names)} ya han respondido`:t`${joinNames(names)} ya ha respondido`;
  // ---------- La unidad elegida (unidades.js). Solo la sabe este navegador: el servidor recibe la cifra en la de la pregunta.
  const claveUnidad=number=>`duelo:${duel.id}:${number}`;
  // Las cifras de una ronda en la unidad en la que respondiste; sin respuesta tuya, en la de la pregunta.
  const enTuUnidad=(number,question,answer,mine)=>Unidades.resultado(claveUnidad(number),{...question,answer},mine);
  // Una cifra que puede venir de una conversión (64,37376): sin la cola de decimales. Una diminuta (400 dólares en miles de
  // millones) no se queda en «0».
  const corta=n=>n<.001?rounded(n):format(n>=1000?Math.round(n):Number(n.toPrecision(4)),6);
  // Una respuesta como texto y, si no se escribió en la unidad de la pregunta, cuánto es en ella. La del rival, convertida, va redondeada.
  function cifraDe(guess,seat,question,{tu,original,convertir}){
    const mia=seat===duel.you;
    return {texto:mia?format(tu.cifra,6):original?rounded(convertir(guess)):corta(guess),unidad:tu.unidad,original:original?`<small class="en-original">${corta(guess)} ${escapeHtml(question.unit)}</small>`:''};
  }
  const realMarkup=(round,{real,original})=>`<div class="duel-real"><small>${t('Real')}</small><strong>≈ ${rounded(real.cifra)}</strong><span>${escapeHtml(real.unidad)}</span>${original?`<span class="en-original">${rounded(original.cifra)} ${escapeHtml(original.unidad)}</span>`:''}${round.source?`<a href="${round.source.url}" target="_blank" rel="noopener">${t`Fuente: ${escapeHtml(round.source.title.length>60?round.source.title.slice(0,58)+'…':round.source.title)}`}</a>`:''}</div>`;
  // Lo escrito sin confirmar, con su unidad: si la casilla se vuelve a pintar (también al recargar), sigue ahí. La cifra, a la española (otraForma).
  const BORRADOR=KEY+'borrador';let borrador=null;
  function apuntaBorrador(opcion=Unidades.elegida($('#duel-form'))){
    borrador={clave:claveUnidad(duel.round.number),texto:otraForma($('#duel-guess').value),opcion};
    try{sessionStorage.setItem(BORRADOR,JSON.stringify(borrador))}catch{}
  }
  function leeBorrador(){
    if(!borrador)try{borrador=JSON.parse(sessionStorage.getItem(BORRADOR))}catch{}
    return borrador?.clave===claveUnidad(duel.round.number)?borrador:null;
  }
  // La casilla, leída: la cifra tal cual, su unidad y lo que se envía (guess, null si no hay o no pasa de cero).
  function leeCasilla(){
    const cifra=parseGuess($('#duel-guess')?.value||''),opcion=Unidades.elegida($('#duel-form'));
    return {cifra,opcion,guess:Unidades.aOriginal(duel.round.question,opcion,cifra)};
  }
  function renderAnswerBox(focus){
    const round=duel.round,box=$('#duel-answer');if(!box)return;
    if(three()&&!round.alive.includes(duel.you)){
      box.innerHTML=`<div class="duel-sent"><small>${t('Estás fuera')}</small><strong>${t('Sin vida')}</strong><span>${t('Mira cómo acaban los demás')}</span></div><p class="duel-rival-state" id="duel-rival-state"></p>`;
    }else if(playsGame()){
      // Ascensión, Traza y Archivo Vivo: la caja (texto, botones del trazo o selector de año) la pinta duel-games.js.
      if(round.yourGuess!=null)box.innerHTML=Games.sent(duel,content);
      else if(!$('#duel-form')){box.innerHTML=Games.form(duel);Games.mount(duel,content);const first=box.querySelector('[data-dg-focus]');first?.setAttribute('aria-describedby','duel-title duel-help');if(focus)first?.focus({preventScroll:true})}
    }else if(round.yourGuess!=null){
      const {tu}=enTuUnidad(round.number,round.question,undefined,round.yourGuess);
      box.innerHTML=`<div class="duel-sent"><small>${t('Tu respuesta')}</small><strong>${format(tu.cifra,6)}</strong><span>${escapeHtml(tu.unidad)}</span></div><p class="duel-rival-state" id="duel-rival-state"></p>`;
    }else if(!$('#duel-form')){
      const q=round.question,puesto=leeBorrador(),opcion=Unidades.abrir(q,puesto);
      box.innerHTML=`<form id="duel-form" novalidate>${Unidades.etiqueta(q,opcion,'duel-guess')}<div class="guess-row"><input id="duel-guess" type="text" inputmode="decimal" autocomplete="off" placeholder="${t('Tu estimación')}" aria-describedby="duel-title duel-help" required>${Unidades.control(q,opcion,'duel-guess')}</div><div class="form-error" id="duel-help" role="alert"></div><div class="game-actions"><button class="workspace-launch" type="button" data-duel="calc" aria-label="${panel.hidden?t('Abrir calculadora y notas'):t('Cerrar calculadora y notas')}" aria-expanded="${!panel.hidden}" title="${t('Calculadora y notas')}">${calcIcon}</button><p class="duel-rival-state" id="duel-rival-state"></p><button class="game-primary" type="submit">${t('Confirmar')} <span aria-hidden="true">→</span></button></div></form>`;
      if(puesto?.texto){$('#duel-guess').value=otraForma(puesto.texto);formatEstimateInput($('#duel-guess'))}
      window.watchFigure?.($('#duel-guess'));
      if(focus)$('#duel-guess').focus({preventScroll:true}); // La ronda empieza arriba, con el reloj a la vista.
    }
    updateRivalState();
  }
  function updateRivalState(){
    const element=$('#duel-rival-state');if(!element||!duel?.round)return;
    // Sin conexión no se sabe qué ha hecho nadie: no se dice que sigue pensando.
    if(offline()){element.innerHTML=`${avatar(rival(),'tiny')}<span>${three()?t('Sin noticias de los demás'):t`Sin noticias de <b>${escapeHtml(displayName(rival().name))}</b>`}</span>`;element.classList.remove('done');return}
    if(three()){
      const round=duel.round,rest=others().filter(one=>round.alive.includes(one.seat)),done=rest.filter(one=>round.answered[one.seat]),waiting=rest.filter(one=>!round.answered[one.seat]);
      element.innerHTML=`${avatar((done[0]||rest[0]||others()[0]).player,'tiny')}<span>${round.yourGuess!=null&&waiting.length?t`Esperando a ${joinNames(waiting.map(one=>one.player.name))}…`:done.length?already(done.map(one=>one.player.name)):round.alive.includes(duel.you)?t('Estáis pensando…'):waiting.length>1?t`${joinNames(waiting.map(one=>one.player.name))} están pensando…`:t`${joinNames(waiting.map(one=>one.player.name))} está pensando…`}</span>`;
      element.classList.toggle('done',!waiting.length);return;
    }
    const answered=duel.round.answered[1-duel.you],name=escapeHtml(displayName(rival().name));
    element.innerHTML=`${avatar(rival(),'tiny')}<span>${answered?t`<b>${name}</b> ya ha respondido`:duel.round.yourGuess!=null?t`Esperando a <b>${name}</b>…`:t`<b>${name}</b> está pensando…`}</span>`;
    element.classList.toggle('done',answered);
  }
  // «Cómo se calcula», el mismo panel del reto diario (explainMarkup, community.js), plegado: se abre solo si se quiere.
  // Sin la foto: ya se vio en la pregunta.
  function explainInner(question,answer,explain){
    if(!explain||typeof explainMarkup!=='function')return '';
    const {image,...q}=question;
    return `<div class="explain-inner">${explainMarkup({...q,answer,...explain})}</div>`;
  }
  function explainBlock(question,answer,explain,extra=''){
    const inner=explainInner(question,answer,explain);
    return inner?`<details class="duel-explain"><summary>${t('Cómo se calcula')}${extra}</summary>${inner}</details>`:'';
  }
  // Repaso al final del duelo: cada pregunta con las dos respuestas y su cálculo.
  function reviewMarkup(){
    if(playsGame())return Games.review(duel,gameUi(null));
    const rounds=(duel.rounds||[]).filter(r=>r.question);if(!rounds.length)return '';
    return `<section class="duel-review" aria-labelledby="duel-review-title"><h3 id="duel-review-title">${t('Repasa las preguntas')}</h3>${rounds.map((r,i)=>{const q=r.question,suya=enTuUnidad(i+1,q,q.answer,r.guesses?.[duel.you]);
      const guess=seat=>{const value=r.guesses?.[seat];if(value==null)return t('Sin respuesta');const {texto,unidad,original}=cifraDe(value,seat,q,suya);return `${texto} ${escapeHtml(unidad)}${original}`};
      return `<details class="duel-review-item"><summary><span>${t`R${i+1}`}</span>${escapeHtml(q.title)}</summary><dl class="duel-review-guesses"><div><dt>${t('Real')}</dt><dd>≈ ${rounded(suya.real.cifra)} ${escapeHtml(suya.real.unidad)}${suya.original?`<small class="en-original">${rounded(q.answer)} ${escapeHtml(q.unit)}</small>`:''}</dd></div><div><dt>${t('Tú')}</dt><dd>${guess(duel.you)}</dd></div>${others().map(one=>`<div><dt>${escapeHtml(displayName(one.player.name))}</dt><dd>${guess(one.seat)}</dd></div>`).join('')}</dl>${explainInner(q,q.answer,r.explain)}</details>`}).join('')}</section>`;
  }
  function renderReveal(final){
    if(hud.dataset.duel!==duel.id||hud.hidden)renderHud();
    if(playsGame())return renderRevealGame(final);
    if(three())return renderRevealThree(final);
    const round=duel.round,q=round.question,mine=round.guesses[duel.you],theirs=round.guesses[1-duel.you],myPoints=round.points[duel.you],theirPoints=round.points[1-duel.you],suya=enTuUnidad(round.number,q,round.answer,mine);
    setView('result');setRoundInfo();revealed=duel.id+':'+round.number;
    const column=(player,guess,pointsWon,who)=>{const cifra=guess==null?null:cifraDe(guess,who==='you'?duel.you:1-duel.you,q,suya);return `<div class="duel-col${round.loser&&round.loser!==who?' is-best':''}">${figure(player,'col',answerReaction(player,guess,round.answer))}<span class="duel-col-name">${who==='you'?t('Tú'):escapeHtml(displayName(player.name))}</span><strong class="duel-col-guess">${cifra?byThousands(cifra.texto):t('Sin respuesta')}</strong>${cifra?.original||''}<span class="duel-col-x">${guess==null?'—':times(Math.max(guess/round.answer,round.answer/guess))}</span>${guess!=null&&window.CasiCasi?.is(Math.max(guess/round.answer,round.answer/guess))?`<em class="duel-casi">${t('¡Casi casi!')}</em>`:''}<b class="duel-col-points" data-points="${pointsWon}">0</b><small>${t('puntos')}</small></div>`};
    const outcome=round.loser===null?t('Empate en esta ronda: nadie pierde vida.'):round.loser==='rival'?t`Le quitas <b>${int(round.damage)}</b> de vida a ${escapeHtml(displayName(rival().name))}.`:t`Pierdes <b>${int(round.damage)}</b> de vida.`;
    const damageDetail=round.multipliers?`${int(Math.abs(myPoints-theirPoints))} ${times(round.multiplier)}`:t`Daño ${times(round.multiplier)}`;
    content.innerHTML=`<div class="duel-top"><span class="duel-kicker">${t`Resultado · ronda ${round.number}`}</span><span class="duel-kicker" id="duel-countdown"></span></div>
<h2 id="duel-title" class="duel-q-small">${q.title}</h2>
${realMarkup(round,suya)}
<div class="duel-cols">${column(me(),mine,myPoints,'you')}${column(rival(),theirs,theirPoints,'rival')}</div>
<p class="duel-outcome is-${round.loser||'even'}">${outcome}${round.loser?` <small>${damageDetail}</small>`:''}</p>
${explainBlock(q,round.answer,round.explain,final?'':` <small>· ${t('también al final del duelo')}</small>`)}
${final?'':`<p class="duel-note duel-next">${nextRoundNote(round)}</p>`}`;
    sayReveal();
    content.querySelectorAll('[data-points]').forEach(element=>count(element,0,Number(element.dataset.points),1000));
    // La barra de vida baja un instante después de ver los puntos, con su golpe.
    setTimeout(()=>{if(!duel||revealed!==duel.id+':'+round.number)return;setHp(true);(round.loser==='you'?sfx.hit:round.loser==='rival'?sfx.good:sfx.even)()},reduced()?0:1100);
  }
  // Resultado de una ronda de tres: una columna por jugador, con sus puntos y el daño que recibe.
  function renderRevealThree(final){
    const round=duel.round,q=round.question,suya=enTuUnidad(round.number,q,round.answer,round.guesses[duel.you]);setView('result');setRoundInfo();revealed=duel.id+':'+round.number;
    const seats=[duel.you,...others().map(one=>one.seat)];
    const column=seat=>{
      const player=duel.players[seat],guess=round.guesses[seat],ratio=guess==null?null:Math.max(guess/round.answer,round.answer/guess),hurt=round.damages[seat]>0,out=!round.alive.includes(seat),cifra=out||guess==null?null:cifraDe(guess,seat,q,suya);
      return `<div class="duel-col${round.best.includes(seat)&&!out?' is-best':''}${out?' is-out':''}">${figure(player,'col',answerReaction(player,out?null:guess,round.answer))}<span class="duel-col-name">${seat===duel.you?t('Tú'):escapeHtml(displayName(player.name))}</span><strong class="duel-col-guess">${out?t('Fuera'):cifra?byThousands(cifra.texto):t('Sin respuesta')}</strong>${cifra?.original||''}<span class="duel-col-x">${ratio==null?'—':times(ratio)}</span>${ratio!=null&&window.CasiCasi?.is(ratio)?`<em class="duel-casi">${t('¡Casi casi!')}</em>`:''}<b class="duel-col-points" data-points="${round.points[seat]}">0</b><small>${t('puntos')}</small>${hurt?`<span class="duel-col-hit">−${int(round.damages[seat])}</span>`:`<span class="duel-col-hit is-safe">${t('sin daño')}</span>`}</div>`;
    };
    const hit=seats.filter(seat=>round.damages[seat]>0);
    const outcome=hit.length?hit.map(seat=>seat===duel.you?t`Pierdes <b>${int(round.damages[seat])}</b> de vida.`:t`${joinNames([duel.players[seat].name])} pierde <b>${int(round.damages[seat])}</b>.`).join(' '):t('Empate en esta ronda: nadie pierde vida.');
    content.innerHTML=`<div class="duel-top"><span class="duel-kicker">${t`Resultado · ronda ${round.number}`}</span><span class="duel-kicker" id="duel-countdown"></span></div>
<h2 id="duel-title" class="duel-q-small">${q.title}</h2>
${realMarkup(round,suya)}
<div class="duel-cols is-three">${seats.map(column).join('')}</div>
<p class="duel-outcome is-${round.damages[duel.you]>0?'you':hit.length?'rival':'even'}">${outcome}${hit.length?` <small>${t`Daño ${times(round.multiplier)}`}</small>`:''}</p>
${explainBlock(q,round.answer,round.explain,final?'':` <small>· ${t('también al final del duelo')}</small>`)}
${final?'':`<p class="duel-note duel-next">${nextRoundNote(round)}</p>`}`;
    sayReveal();
    content.querySelectorAll('[data-points]').forEach(element=>count(element,0,Number(element.dataset.points),1000));
    setTimeout(()=>{if(!duel||revealed!==duel.id+':'+round.number)return;setHp(true);(round.damages[duel.you]>0?sfx.hit:round.best.includes(duel.you)?sfx.good:sfx.even)()},reduced()?0:1100);
  }
  // Lo que duel-games.js necesita de aquí para pintar un resultado: los asientos (primero el tuyo), el nombre de cada
  // uno, su figura con el gesto que toca por sus puntos, quién ha ganado la ronda y, en los duelos de tres, el daño.
  function gameUi(round){
    const seats=[duel.you,...others().map(one=>one.seat)],out=seat=>!!round&&three()&&!round.alive.includes(seat);
    return {seats,out,label:seat=>seat===duel.you?t('Tú'):escapeHtml(displayName(duel.players[seat].name)),
      best:seat=>!!round&&(three()?round.best.includes(seat)&&!out(seat):round.loser!==null&&(round.loser==='you')!==(seat===duel.you)),
      figure:seat=>figure(duel.players[seat],'col',reactionOptions(duel.players[seat],Games.cue(round.points[seat],round.guesses[seat]!=null&&!out(seat)))),
      hit:seat=>!round||!three()?'':round.damages[seat]>0?`<span class="duel-col-hit">−${int(round.damages[seat])}</span>`:`<span class="duel-col-hit is-safe">${t('sin daño')}</span>`};
  }
  // Resultado de una ronda de Ascensión, Traza o Archivo Vivo, para dos o tres jugadores: lo propio del juego lo pinta
  // duel-games.js; la frase de quién pierde vida, el daño y el golpe en la barra son los de siempre.
  function renderRevealGame(final){
    const round=duel.round,parts=Games.reveal(duel,gameUi(round));setView('result');setRoundInfo();revealed=duel.id+':'+round.number;
    const hit=three()?[duel.you,...others().map(one=>one.seat)].filter(seat=>round.damages[seat]>0):[];
    const mine=three()?round.damages[duel.you]>0:round.loser==='you',any=three()?hit.length>0:round.loser!==null;
    const outcome=!any?t('Empate en esta ronda: nadie pierde vida.')
      :three()?hit.map(seat=>seat===duel.you?t`Pierdes <b>${int(round.damages[seat])}</b> de vida.`:t`${joinNames([duel.players[seat].name])} pierde <b>${int(round.damages[seat])}</b>.`).join(' ')
      :mine?t`Pierdes <b>${int(round.damage)}</b> de vida.`:t`Le quitas <b>${int(round.damage)}</b> de vida a ${escapeHtml(displayName(rival().name))}.`;
    const detail=!any?'':!three()&&round.multipliers?`${int(Math.abs(round.points[duel.you]-round.points[1-duel.you]))} ${times(round.multiplier)}`:t`Daño ${times(round.multiplier)}`;
    content.innerHTML=`<div class="duel-top"><span class="duel-kicker">${t`Resultado · ronda ${round.number}`}</span><span class="duel-kicker" id="duel-countdown"></span></div>
${parts.head}
<p class="duel-outcome is-${mine?'you':any?'rival':'even'}">${outcome}${detail?` <small>${detail}</small>`:''}</p>
${parts.extra}
${final?'':`<p class="duel-note duel-next">${nextRoundNote(round)}</p>`}`;
    Games.after?.(duel,content);sayReveal();
    content.querySelectorAll('[data-points]').forEach(element=>count(element,0,Number(element.dataset.points),1000));
    const won=three()?round.best.includes(duel.you)&&any:round.loser==='rival';
    setTimeout(()=>{if(!duel||revealed!==duel.id+':'+round.number)return;setHp(true);(mine?sfx.hit:won?sfx.good:sfx.even)()},reduced()?0:1100);
  }
  // Lo que añade una victoria: la primera del día y la racha.
  function winExtras(first,streak){
    const parts=[];if(first)parts.push([t('Primera victoria del día'),50]);
    if(streak>1)parts.push([t`Racha de ${streak}`,Math.min(50,(streak-1)*10)]);
    return parts;
  }
  const roundsPart=rounds=>[rounds===1?t('1 ronda'):t`${rounds} rondas`,rounds*10,'rondas'];
  function finishStats(){
    const counted=saved.get('contados',[]),noted=saved.get('apuntados',[]);
    if(counted.includes(duel.id)||duel.reason==='cancelado'||duel.players.length<(duel.size||2))return null;
    // Eliminado de un duelo de tres que sigue: no se da por contado, para que la portada ofrezca el resultado al acabar. Con
    // cuenta tampoco se apunta aún; sin ella sí (la derrota es segura y nadie lo apuntaría si no se vuelve a mirar).
    const going=duel.status!=='finished'&&!(three()&&me().left);
    if(going&&(Progress.linked()||noted.includes(duel.id)))return null;
    saved.set(going?'apuntados':'contados',[...going?noted:counted,duel.id].slice(-30));
    if(!going&&noted.includes(duel.id))return null;
    const today=new Date().toLocaleDateString('en-CA'),rounds=duel.rounds?.length||0,parts=[];let extras=[];
    if(duel.winner==='you'){
      stats.wins++;stats.streak++;stats.best=Math.max(stats.best,stats.streak);parts.push([t('Victoria'),100]);
      extras=winExtras(stats.lastWin!==today,stats.streak);stats.lastWin=today;
    }else if(duel.winner==='draw'){stats.draws++;parts.push([t('Empate'),60])}
    else{stats.losses++;stats.streak=0;if(duel.reason!=='abandono')parts.push([t('Duelo completado'),40])}
    const left=three()?!!me().left:duel.winner==='rival'&&duel.reason==='abandono';
    if(rounds&&!left)parts.push(roundsPart(rounds));
    // Tope diario: los tres primeros duelos del día premian entero y los siguientes al 25 %. Contra el bot,
    // la mitad de experiencia y faradios solo en el primero del día: practicar no debe rendir más que el reto diario.
    const bot=!!rival()?.bot,daily=stats.day?.date===today?stats.day:{date:today,count:0,bot:0};
    const capped=daily.count>=DAILY_FULL,factor=(capped?CAPPED_FACTOR:1)*(bot?BOT_FACTOR:1);
    const fromRatio=Progress.info().ratio,abandoned=left;
    const gained=Math.round([...parts,...extras].reduce((sum,[,xp])=>sum+xp,0)*factor);
    const key=duel.winner==='you'?'win':duel.winner==='draw'?'draw':'loss';
    // Sin faradios (duel.stakes===false, hoy Archivo Vivo): ni premio por el resultado ni apuesta; la experiencia sigue.
    const dry=duel.stakes===false;
    const coins=abandoned||dry||(bot&&daily.bot)?0:Math.round(Progress.REWARD.duel[key]*(capped?CAPPED_FACTOR:1));
    if(!abandoned)stats.day={date:today,count:daily.count+1,bot:daily.bot+(bot?1:0)};
    saved.set('progreso',stats);
    // Con cuenta, la experiencia y los faradios los calcula y los paga el servidor (decisiones 0059 y 0061), que sabe lo que se
    // ha jugado en otros aparatos. Se piden siempre, aunque no haya faradios: también cuentan para la experiencia, las
    // misiones y la racha. La pantalla final enseña lo que contesta (faraday:premio).
    const online=Progress.linked(),outcome=online?null:Progress.reward({xp:gained,coins,reason:'duelos'}),
      early=online?saved.get('cobrado',[]).find(one=>one.id===duel.id):null; // Ya pagado sin la pantalla final delante.
    if(online&&!early)Progress.claim('duelo:'+duel.id);
    // charge: lo que este duelo carga la batería de cofres (progress.js); sigue el mismo tope que el premio.
    document.dispatchEvent(new CustomEvent('faraday:duel',{detail:{result:key,mode:reactionMode(),game:duel.game||'estimacion',rounds,abandoned,bot,flawless:key==='win'&&me().hp>=duel.maxHp,charge:abandoned||(bot&&daily.bot)?0:capped?5:20}}));
    const base={id:duel.id,parts,won:duel.winner==='you',fromRatio,bot,dry,name:gameMeta(duel.game).name};
    prize=online?{...base,state:'asking',extras:[]}:{...base,state:'paid',extras,gained,coins:outcome.paid,levelUp:outcome.levelUp,levelCoins:outcome.levelCoins,streak:stats.streak,
      notes:prizeNotes({bot,dry,free:bot&&!coins,xpCapped:capped,coinsCapped:capped&&!!coins,full:outcome.paid<coins})};
    if(early)paidPrize(early.data);
    return prize;
  }
  // Por qué el premio no es el entero: el bot, un juego sin faradios, el tope de duelos del día o el de faradios.
  function prizeNotes({bot,dry,free,xpCapped,coinsCapped,full},name=gameMeta(duel?.game).name){
    const notes=[],percent=Math.round(CAPPED_FACTOR*100);
    if(bot)notes.push(free&&!dry?t('Práctica con el bot: mitad de XP, sin faradios'):t('Práctica con el bot: mitad de XP'));
    if(xpCapped||coinsCapped)notes.push(xpCapped&&(coinsCapped||free||dry)?t`Tope diario: premio al ${percent}\u00a0%`:xpCapped?t`Tope diario: experiencia al ${percent}\u00a0%`:t`Tope diario: faradios al ${percent}\u00a0%`);
    if(dry)notes.push(t`${name}: sin faradios`);else if(full)notes.push(t('Ya tienes todos los faradios de hoy'));
    return notes;
  }
  function rewardMarkup(result){
    const progress=Progress.info(),paid=result?.state==='paid';
    const line=!result||result.state==='done'?t`${int(progress.done)} / ${int(progress.need)} XP`:paid?t`+${int(result.gained)} XP · +${int(result.coins+result.levelCoins)} <span aria-hidden="true">≈</span><span class="sr-only"> faradios</span>`
      :result.state==='asking'?t('Apuntando tu premio…'):result.state==='waiting'?t('Tu premio se apuntará solo'):t('Este duelo no da premio');
    const chips=result?[result.parts[0],...result.extras,...result.parts.slice(1)].filter(Boolean).map(([label,xp])=>`<li>${escapeHtml(label)} <b>+${xp}</b></li>`).join('')+(result.streak>1?`<li class="hot">🔥 ${t`${result.streak} seguidas`}</li>`:'')+(result.levelCoins>0?`<li>${t`Por subir de nivel <b>+${int(result.levelCoins)} <span aria-hidden="true">≈</span><span class="sr-only"> faradios</span></b>`}</li>`:'')+(result.notes||[]).map(note=>`<li>${escapeHtml(note)}</li>`).join(''):'';
    return `<div class="duel-xp"><span><b>${t`Nivel ${progress.level}`}${result?.levelUp?` <em>${t('¡Subes de nivel!')}</em>`:''}</b><small>${line}</small></span><div class="duel-xpbar"><i style="--xp:${result&&!result.levelUp?result.fromRatio:0}" data-xp="${progress.ratio}"></i></div></div>
${chips?`<ul class="duel-chips">${chips}</ul>`:''}`;
  }
  const fillBar=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const bar=content.querySelector('[data-xp]');if(bar)bar.style.setProperty('--xp',bar.dataset.xp)}));
  // Lo que ha pagado el servidor por este duelo. Sin red se queda apuntado y se vuelve a pedir al volver.
  function paidPrize(data){
    const {xp,first,streak,xpCapped,coinsCapped,rounds}=data.duel,won=prize.won;
    // El servidor cuenta también la ronda a medias en la que se fue el rival.
    prize.parts=[...prize.parts.filter(([,,kind])=>kind!=='rondas'),...(rounds?[roundsPart(rounds)]:[])];
    Object.assign(prize,{state:'paid',gained:xp,coins:data.amount||0,levelCoins:data.levelCoins||0,levelUp:data.levelCoins>0,streak,extras:won?winExtras(first,streak):[],
      notes:prizeNotes({...prize,free:prize.bot&&!data.amount&&!data.capped,xpCapped,coinsCapped,full:data.capped},prize.name)});
    stats.streak=streak;stats.best=Math.max(stats.best,streak);saved.set('progreso',stats);
  }
  document.addEventListener('faraday:premio',({detail:{key,data,waiting}})=>{
    if(!prize||key!=='duelo:'+prize.id){
      // Pagado sin su pantalla final delante (eliminado de un duelo de tres): se guarda para cuando se mire el resultado.
      if(data?.duel&&key.startsWith('duelo:'))saved.set('cobrado',[...saved.get('cobrado',[]),{id:key.slice(6),data}].slice(-5));
      return;
    }
    if(!data)prize.state=waiting?'waiting':'none';
    else if(!data.duel)Object.assign(prize,{state:'done',extras:[]}); // Ya estaba apuntado (dos pestañas, una respuesta que se perdió).
    else paidPrize(data);
    const box=content.querySelector('.duel-reward');if(duel?.id!==prize.id||shell.dataset.screen!=='end'||!box)return;
    box.innerHTML=rewardMarkup(prize);fillBar();if(prize.levelUp)sfx.level();
  });
  function renderEnd(){
    clearTimeout(endTimer);scroller.scrollTop=0;
    if(duel.reason==='cancelado'||duel.players.length<(duel.size||2)){renderLobby();return}
    if(hud.dataset.duel!==duel.id||hud.hidden)renderHud();setHp(false);
    const won=duel.winner==='you',draw=duel.winner==='draw',result=finishStats(),name=escapeHtml(displayName(rival().name));
    setView(won?'summary':'result');saved.remove('actual');shell.dataset.screen='end';
    const place=duel.places?.[duel.you],allRounds=duel.maxRounds===10?t('Diez rondas'):t`${duel.maxRounds} rondas`;
    const ordinal=n=>n===1?t('1.º'):n===2?t('2.º'):n===3?t('3.º'):t`${n}.º`;
    const gone=three()?others().filter(one=>one.player.left).map(one=>escapeHtml(displayName(one.player.name))):[];
    const why=three()?(me().left?t('Has abandonado el duelo.'):duel.reason==='abandono'?(gone.length>1?t('Los demás han abandonado el duelo.'):won?t`${gone[0]} ha abandonado y solo quedas tú en pie.`:t`Te quedaste sin vida y ${gone[0]} ha abandonado.`):duel.reason==='rondas'?(draw?t`${allRounds} y la misma vida arriba: empatáis.`:won?t`${allRounds}: ganas con más vida.`:t`${allRounds}: gana quien conserva más vida.`):won?t('Solo quedas tú en pie.'):me().hp<=0?t('Te has quedado sin vida.'):t('Otro jugador ha ganado la partida.'))
      :duel.reason==='abandono'?(won?t`${name} ha abandonado el duelo.`:t('Has abandonado el duelo.')):duel.reason==='rondas'?(draw?t`${allRounds} y la misma vida. Nadie cede.`:t`${allRounds}: gana quien conserva más vida.`):won?t`Has dejado a ${name} sin vida.`:t`${name} te ha dejado sin vida.`;
    content.innerHTML=`<p class="duel-kicker">${t('Duelo terminado')}${gameTag()}</p>
<div class="duel-final">${figure(me(),'end',reactionOptions(me(),won?'victory':draw?'draw':'defeat'))}<h2 id="duel-title">${won?t('¡Victoria!'):draw?t('Empate'):three()?t`${ordinal(place)} puesto`:t('Derrota')}</h2></div>
<p class="duel-note">${why}</p>
${three()?`<ol class="duel-podium">${duel.players.map((player,seat)=>({player,seat})).sort((a,b)=>duel.places[a.seat]-duel.places[b.seat]||a.seat-b.seat).map(one=>`<li class="${one.seat===duel.you?'is-you':''}"><b>${ordinal(duel.places[one.seat])}</b><span>${one.seat===duel.you?t('Tú'):escapeHtml(displayName(one.player.name))}</span><small>${one.player.left?t('abandonó'):t`${int(one.player.hp)} de vida`}</small></li>`).join('')}</ol>`:''}
${window.Ranked?Ranked.result(duel):''}
<div class="duel-reward" aria-live="polite">${rewardMarkup(result)}</div>
${window.Bets&&duel.stakes!==false?Bets.result(duel):''}
${duel.rounds?.length&&three()?`<ol class="duel-rounds is-three">${duel.rounds.map((r,i)=>`<li><span>${t`R${i+1}`}</span>${[duel.you,...others().map(one=>one.seat)].map(seat=>`<b class="${r.best?.includes(seat)?'up':''}">${int(r.points[seat])}</b>`).join('<i>·</i>')}<em class="${r.damages[duel.you]?'you':'even'}">${r.damages[duel.you]?'−'+int(r.damages[duel.you]):'='}</em></li>`).join('')}</ol>`:duel.rounds?.length?`<ol class="duel-rounds">${duel.rounds.map((r,i)=>`<li><span>${t`R${i+1}`}</span><b class="${r.loser==='rival'?'up':''}">${int(r.points[duel.you])}</b><i>–</i><b class="${r.loser==='you'?'up':''}">${int(r.points[1-duel.you])}</b><em class="${r.loser||'even'}">${r.loser===null?'=':r.loser==='rival'?'+'+int(r.damage):'−'+int(r.damage)}</em></li>`).join('')}</ol>`:''}
${reviewMarkup()}
${window.Bets&&duel.stakes!==false&&!rival().bot?Bets.picker({compact:true}):''}
<div class="duel-end-bar"><p class="form-error" id="duel-error" role="alert"></p><p class="duel-note" id="duel-end-note">${duel.mode==='ranked'?t('La revancha no cuenta para tu rango.'):''}</p>
<div class="duel-modes"><button class="game-primary" type="button" data-duel="rematch" id="duel-rematch">${t('Revancha')} <span aria-hidden="true">→</span></button><button class="game-secondary" type="button" data-duel="again">${t('Nuevo rival')}</button></div></div>
<button class="duel-link" type="button" data-duel="share-result">${t('Compartir resultado')}</button>
<div data-duel-plan></div>`;
    fillBar();
    decir($('#duel-layout'),`${content.querySelector('#duel-title').textContent}. ${content.querySelector('.duel-note').textContent}`.replace('!.','!'));
    (won?sfx.win:draw?sfx.even:sfx.lose)();if(result?.levelUp)sfx.level();
    window.Ranked?.animate();updateRematch();refreshQuota();
    // El final, una vez por duelo (result solo llega la primera vez que se cuenta): de él depende qué ventanas salen (momentos.js).
    if(result)document.dispatchEvent(new CustomEvent('faraday:final',{detail:{modo:'duel',id:duel.id,puntos:me().hp,bueno:won,resultado:won?'win':draw?'draw':'loss',variante:offerMode()}}));
  }
  function updateRematch(){
    const button=$('#duel-rematch');if(!button)return;
    if(duel?.closed){
      // Con un bloqueo por medio no hay revancha: queda solo «Nuevo rival», y se dice.
      const mine=window.DuelChat?.blocked?.();
      button.remove();content.querySelector('.duel-end-bar [data-duel=again]').classList.replace('game-secondary','game-primary');
      hideAlert();$('#duel-error').textContent='';$('#duel-end-note').textContent=mine?t`Has bloqueado a ${mine}: sin chat ni revancha.`:t('La revancha no está disponible.');return;
    }
    if(!duel?.next||button.dataset.offer)return;
    button.dataset.offer='1';button.innerHTML=`${t('Aceptar revancha')} <span aria-hidden="true">→</span>`;button.classList.add('is-offer');
    alertBar(`${avatar(rival(),'tiny')}<span>${three()?t('Hay una revancha esperando'):t`<b>${escapeHtml(displayName(rival().name))}</b> quiere la revancha`}</span>`,6000);sfx.rival();
  }

  // Estado que llega del servidor: se repinta al cambiar de fase y, dentro de la misma fase, solo se actualiza lo que cambia.
  function apply(view){
    const previous=duel;offset=view.now-Date.now();duel=view;window.Voice?.update(view);window.Bets?.track(view);
    if(view.status!=='finished')saved.set('actual',view.id);
    // En la espera de un duelo de tres también cuenta quién hay en la sala.
    const key=`${view.id}:${view.phase}:${view.phase==='waiting'?view.players.length:view.round?.number||0}`;
    if(key!==shown){
      quotaRequest++;
      shown=key;scroller.scrollTop=0;clearTimeout(endTimer);
      hideAlert(); // El aviso de la fase anterior («…ha respondido · te quedan 10 s») no sigue sobre la nueva.
      if(view.phase!=='intro')hideVersus();
      if(view.status!=='waiting')saved.remove('espera');
      if(view.phase==='waiting')renderWaiting();
      else if(view.phase==='intro')renderIntro();
      else if(view.phase==='question')renderQuestion();
      else if(view.phase==='reveal')renderReveal(false);
      else if(view.round&&view.round.resolvedAt&&revealed!==view.id+':'+view.round.number&&view.reason!=='abandono'){renderReveal(true);endTimer=setTimeout(()=>{if(duel?.id===view.id)renderEnd()},reduced()?2500:5200)}
      else renderEnd();
    }else if(view.phase==='question'){
      const before=previous?.round,round=view.round;
      const fresh=before?view.players.flatMap((player,seat)=>seat!==view.you&&!before.answered[seat]&&round.answered[seat]?[player]:[]):[];
      if(fresh.length){
        // Un rival ha respondido: aviso con su rayo (o aviso corto si tú ya habías respondido) y el reloj se recorta.
        if(before.answered[view.you])sfx.rival();
        if(round.yourGuess==null)alertBar(`${BOLT}${avatar(fresh[0],'tiny')}<span>${fresh.length>1?t`${joinNames(fresh.map(player=>player.name))} han respondido`:t`${joinNames(fresh.map(player=>player.name))} ha respondido`}${isOut(round)?'':' · '+t`te quedan <b>${Math.max(1,Math.ceil((round.deadline-serverNow())/1000))} s</b>`}</span>`,5000);
      }
      // La primera respuesta de la ronda, sea de quien sea, toca la campana: empieza la cuenta atrás.
      if(before&&!before.answered.some(Boolean)&&round.answered.some(Boolean))sfx.bell();
      if(before&&before.yourGuess==null&&round.yourGuess!=null)renderAnswerBox(false);
      // En un duelo de tres, quien se va a mitad de la ronda se apaga en el marcador y se dice: la ronda sigue.
      const away=three()&&previous?view.players.filter((player,seat)=>seat!==view.you&&player.left&&!previous.players[seat].left):[];
      if(away.length){setHp(false);alertBar(`<span>${away.length>1?t`${joinNames(away.map(player=>player.name))} han abandonado el duelo.`:t`${joinNames(away.map(player=>player.name))} ha abandonado el duelo.`}</span>`,5000)}
      setRoundInfo();updateRivalState();
    }else if(view.phase==='finished'){updateRematch();window.Ranked?.update(view)}
    window.DuelChat?.update(view);
    startTimers();
  }
  const isOut=round=>three()&&!!round.alive&&!round.alive.includes(duel.you);
  function tick(){
    if(!duel||shell.hidden)return;
    const now=serverNow(),round=duel.round,held=offline();
    if(duel.phase==='question')startMusic(round.rushed&&!isOut(round)?'rush':'calm');else stopMusic();
    shell.dataset.rush=duel.phase==='question'&&round.rushed&&!isOut(round)?'1':'';
    if(duel.phase==='waiting'&&!three()){
      const waited=now-(tick.waitFrom||(tick.waitFrom=now)),offer=$('#duel-bot-offer'),late=$('#duel-late'),who=late?.hidden&&called();
      if(who&&waited>(who.kind==='reto'?60:20)*1000){late.hidden=false;$('#duel-wait-note').textContent=t`Puede que ${displayName(who.name)} ya no esté. Pásale el enlace o busca otro rival.`}
      if(offer?.hidden&&waited>9000){offer.hidden=false;$('#duel-wait-note').textContent=t('Ahora mismo no hay nadie buscando duelo. Puedes seguir esperando o practicar con el bot.')}
    }else tick.waitFrom=0;
    if(duel.phase==='intro'){const element=$('#duel-countdown'),left=Math.max(1,Math.ceil((round.startsAt-now)/1000));if(element&&element.textContent!==String(left)){element.textContent=left;element.classList.remove('pop');void element.offsetWidth;element.classList.add('pop');sfx.tick()}}
    if(duel.phase==='question'){
      const left=Math.max(0,round.deadline-now),seconds=Math.ceil(left/1000),rush=round.rushed,total=(rush?duel.rules?.rushMs:duel.rules?.roundMs)||round.deadline-round.startsAt,time=$('#duel-time'),timer=$('#duel-timer');
      if(time){
        // Sin conexión no se sabe si el rival ha respondido y ha recortado el plazo: el reloj se queda en espera en vez de mentir.
        time.textContent=held?'–:––':`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
        $('#duel-timebar').style.setProperty('--t',Math.min(1,left/total));
        const mine=round.yourGuess==null&&!held&&!isOut(round);timer.classList.toggle('is-rush',rush&&mine);timer.classList.toggle('is-last',seconds<=10&&mine);content.classList.toggle('is-rush',rush&&mine);
        if(seconds!==lastSecond){lastSecond=seconds;if(mine&&seconds<=10&&seconds>0)sfx.tick()}
        const key=`${duel.id}:${round.number}:${round.deadline}`;if(warned!==key){warned=key;warn=window.RoundTimer?.avisos(total/1000,seconds)}
        const spoken=mine&&warn?.(seconds);if(spoken)decir($('#duel-layout'),spoken);
        blocTime(time.textContent,seconds<=10&&mine);
      }
      // Reloj agotado: se envía lo que haya puesto, aunque no lo haya confirmado (como en el reto del día).
      if(round.yourGuess==null&&!isOut(round)&&left<=700&&!held&&expired!==duel.id+':'+round.number&&!busy){
        expired=duel.id+':'+round.number;const taken=playsGame()?Games.expire?.(duel,content):typed();
        if(taken){submit(null,taken.guess,taken);if(!playsGame())alertBar(`<span>${t('Se acabó el tiempo: se envía tu cifra.')}</span>`)}
      }
    }else blocTime('');
    if(duel.phase==='reveal'){const element=$('#duel-countdown');if(element)element.textContent=held?'':t`Siguiente en ${Math.max(0,Math.ceil((round.nextAt-now)/1000))} s`}
    paintHead();
  }
  const typed=()=>{const escrita=leeCasilla();return escrita.guess===null?null:escrita};
  async function poll(){
    clearTimeout(pollTimer);if(!duel||shell.hidden)return;
    const id=duel.id,response=await call('estado',{id});
    if(!duel||duel.id!==id||shell.hidden)return;
    if(response.ok)apply(response.data);else if(response.status===404||response.status===403){renderLobby(t('Ese duelo ya no existe.'));return}
    schedule();
  }
  function schedule(){
    clearTimeout(pollTimer);if(!duel||shell.hidden)return;
    // Terminado: se sigue mirando un rato por si el rival pide la revancha.
    // Tras escribir en el chat con el duelo terminado se mira un par de veces más, por si el rival (o el bot) contesta.
    // Con la llamada de voz abierta en la pantalla final se sigue mirando cada segundo: por ahí viajan sus señales.
    if(duel.phase==='finished'){if(window.Voice?.active?.()){pollTimer=setTimeout(poll,1000);return}if(chatWake>0)chatWake--;else if(duel.next||rival()?.bot||++finishedPolls>60)return;pollTimer=setTimeout(poll,chatWake?1500:3000);return}
    finishedPolls=0;pollTimer=setTimeout(poll,duel.phase==='waiting'?1500:1000);
  }
  function startTimers(){if(!ticker)ticker=setInterval(tick,200);tick();schedule()}
  function stopTimers(){clearTimeout(pollTimer);clearTimeout(endTimer);clearInterval(ticker);ticker=0;stopMusic();shell.dataset.rush=''}

  // Acciones
  function readProfile(){
    const input=$('#duel-name'),before=profile.name;if(input&&(window.I18n?.idioma!=='en'||input.value!==displayName(before))){profile.name=input.value.replace(/\s+/g,' ').trim().slice(0,16)||profile.name}saved.set('perfil',profile);
    if(profile.name!==before)document.dispatchEvent(new CustomEvent('faraday:apodo',{detail:{name:profile.name}}));
  }
  // Se ha cortado al crear, unirse, buscar, aceptar un reto o pedir revancha: puede que la petición sí llegara y solo se
  // perdiera la respuesta. Antes de decir que ha fallado se pregunta al servidor si ya se está dentro de un duelo.
  async function rescue(action,extra){
    let found=await call('activo');
    if(!found.ok&&!shell.hidden){await new Promise(resolve=>setTimeout(resolve,2000));if(!shell.hidden)found=await call('activo')}
    const one=found.ok?found.data.active:null,code=String(extra.code||'').trim().toUpperCase();
    // «activo» también da el último terminado y la sala que se iba a dejar (parked): esos no valen. Al unirse, solo el del
    // código, y al pedir el bot, solo si ya se está jugando.
    if(!one||one.status==='finished'||one.id===parked||action==='unirse'&&one.code!==code||action==='bot'&&one.status!=='playing')return null;
    const state=await call('estado',{id:one.id}),room=state.data;
    // Al crear o buscar, una sala que quedó abierta de otra clase (otro juego, tamaño o modo, privada o pública) no es la pedida.
    if(state.ok&&room.status==='waiting'&&(action==='crear'||action==='buscar')&&((room.game||'estimacion')!==(extra.game||'estimacion')||(room.size===3)!==(extra.size===3)
      ||!!room.public!==(action==='buscar')||(room.mode==='ranked')!==(extra.mode==='ranked')))return null;
    return state.ok?state:null;
  }
  async function begin(action,extra={},who=null){
    if(busy)return null;busy=true;readProfile();shell.classList.add('is-busy');
    // Con la red lenta la respuesta tarda: el botón pulsado lo dice desde el toque.
    const button=pressed?.isConnected?pressed:null,label=button?.innerHTML;pressed=null;
    if(button){button.setAttribute('aria-busy','true');if(button.matches('.lobby-play'))button.textContent=action==='buscar'?t('Buscando rival…'):t('Un momento…')}
    const origin=content.firstElementChild;
    const mode=extra.practice||action==='bot'?'practice':extra.size===3?'duel3':duel?offerMode():extra.mode==='ranked'?'ranked':'duel';
    lastOfferMode=mode;lastAttempt={mode,action,extra};
    let response=await call(action,{...identity(extra.game||duel?.game||chosenGame),...extra});
    if(!response.status&&!shell.hidden)response=await rescue(action,extra)||response;
    busy=false;shell.classList.remove('is-busy');
    if(button){button.removeAttribute('aria-busy');if(button.innerHTML!==label)button.innerHTML=label}
    if(shell.hidden||!origin?.isConnected)return null;
    if(response.ok){
      if(who&&response.data.status==='waiting')saved.set('espera',{id:response.data.id,...who});
      inviteCode='';revealed='';shown='';tick.waitFrom=0;
      if(extra.practice&&action==='crear'){
        preparing=true;apply(response.data);await begin('bot',{id:response.data.id});
        if(preparing){preparing=false;if(!shell.hidden&&duel?.phase==='waiting')renderWaiting()}
      }else apply(response.data);
    }
    else{
      if(preparing){preparing=false;renderWaiting()} // Sin bot, la sala sale entera: tiene el botón para volver a pedirlo.
      const error=$('#duel-friends')?.open?$('#duel-join-error'):$('#duel-error');if(error)error.textContent=response.data.error||t('No se ha podido empezar el duelo.');else showToast(response.data.error||t('No se ha podido empezar el duelo.'));
      // Una invitación que ya no vale no vuelve a salir.
      if(action==='unirse'&&extra.code===inviteCode&&(response.status===404||response.status===409&&!/ocupado/.test(response.data.error))){
        inviteCode='';const card=content.querySelector('.duel-invite');
        if(card){card.innerHTML=`<p role="alert"><strong>${t('Esta invitación ya no vale.')}</strong> ${escapeHtml(response.data.error)}.</p>`;$('#duel-error').textContent=''}
      }
      // Quería otro duelo y no queda cupo: además de enseñarlo, una vez al día sale la media pantalla de Plus (momentos.js).
      if(response.data.code==='limite'){closeFriends();quotaRequest++;quotaState=response.data;paintQuota(quotaState,mode,true);window.Continuations?.wanted?.(mode)}
    }
    return response;
  }
  // Un aviso sobre la respuesta, siempre a la vista: en el iPhone SE, o con el teclado abierto, quedaba fuera de la pantalla.
  function tell(text){const help=$('#duel-help');if(!help)return;help.textContent=text;help.scrollIntoView({block:'nearest'})}
  // preset: la respuesta que manda el juego al agotarse el tiempo, sin leer la caja; unidad ({opcion,cifra}), cómo se escribió.
  async function submit(event,preset,unidad){
    event?.preventDefault();if(busy||!duel||duel.phase!=='question')return;
    let guess;
    if(preset!==undefined)guess=preset;
    else if(playsGame()){
      // La respuesta de los demás juegos (un texto, un trazo o un año) la prepara duel-games.js.
      const taken=Games.read(duel,content);
      if(taken.error){tell(taken.error);return}
      guess=taken.guess;
    }else{
      unidad=leeCasilla();guess=unidad.guess;
      if(guess===null){$('#duel-help').textContent=unidad.cifra===null?t('Escribe un número mayor que cero.'):t`Escribe una cifra mayor: esa no pasa de cero ${duel.round.question.unit}.`;$('#duel-guess').focus();return}
    }
    // 409 «El duelo está ocupado» (otra escritura a la vez): hasta dos reintentos con una espera corta antes de avisar.
    // Se apunta antes de enviar: si se pierde la respuesta del servidor, la cifra ya ha llegado y se enseña bien igual.
    if(!playsGame())Unidades.apuntar(claveUnidad(duel.round.number),duel.round.question,unidad?.opcion,unidad?.cifra,guess);
    busy=true;const id=duel.id;if($('#duel-help'))$('#duel-help').textContent='';let response=await call('responder',{id,guess});
    for(let again=0;again<2&&response.status===409&&!response.data.code&&/ocupado/i.test(response.data.error||'');again++){
      await new Promise(resolve=>setTimeout(resolve,300+Math.random()*300));
      if(!duel||duel.id!==id||duel.phase!=='question'||duel.round.yourGuess!=null)break;
      response=await call('responder',{id,guess});
    }
    busy=false;if(!duel||duel.id!==id)return;
    if(response.ok){sfx.send();const first=!response.data.round?.answered.some((done,seat)=>done&&seat!==response.data.you)&&response.data.phase==='question';apply(response.data);if(first&&duel.round.rushed)alertBar(`${BOLT}<span>${three()?t`¡Primero! A los demás les quedan <b>${Math.max(1,Math.ceil((duel.round.deadline-serverNow())/1000))} s</b>`:t`¡Primero! A <b>${escapeHtml(displayName(rival().name))}</b> le quedan <b>${Math.max(1,Math.ceil((duel.round.deadline-serverNow())/1000))} s</b>`}</span>`,3500)}
    else if($('#duel-help')){
      tell(response.status?response.data.error||t('No se ha podido enviar. Inténtalo otra vez.'):UNSENT);
      // Ascensión: la respuesta no está en la lista y aún queda tiempo para probar otra.
      if(response.data.code==='unknown'&&playsGame())Games.retry(duel,content);
    }
  }
  // Chat de la partida (duel-chat.js, decisión 0040): el envío pasa por aquí para pintar al momento el estado que devuelve.
  async function chatSend(kind,value){
    if(!duel)return {ok:false,data:{}};
    const id=duel.id,response=await call('chat',{id,kind,value});
    if(response.ok&&duel?.id===id){if(duel.phase==='finished')chatWake=3;apply(response.data)}
    return response;
  }
  window.DuelChat?.connect({send:chatSend,rival:()=>duel?.players?.[1]?rival():null,speaker:message=>three()?duel.players[message.seat]:null,refresh:()=>{if(duel)DuelChat.render(duel)}});
  // Voz del duelo (voice.js): aquí solo se le da por dónde enviar sus mensajes; lo que manda y lo que pinta es cosa suya.
  // Respeta el id que traiga el mensaje: el «adiós» de Voice.reset() llega cuando aquí ya no hay duelo abierto.
  async function voiceSend(data){const id=data?.id||duel?.id;if(!id)return {ok:false,status:0,data:{}};return call('voz',{...data,id})}
  window.Voice?.connect({send:voiceSend});
  async function share(text,url){
    if(window.Circuito)url=Circuito.link(url); // con tu código del Circuito de amigos (?de=)
    try{if(navigator.share){await navigator.share({title:t('Duelo en Faraday.gg'),text,url});return}await navigator.clipboard.writeText(`${text}\n${url}`);showToast(t('Copiado al portapapeles.'))}
    catch(error){if(error?.name!=='AbortError')showToast(t('No se pudo compartir ahora mismo.'))}
  }
  // Calculadora y notas: el mismo bloc del reto diario, que se coloca al lado del duelo mientras está abierto.
  // Cada ronda tiene su propio bloc (duelo:id:ronda), así una pregunta no hereda el historial de la anterior.
  const panel=$('#workspace-panel'),duelLayout=$('#duel-layout');
  const calcIcon='<svg aria-hidden="true" viewBox="0 0 32 36" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="1.5" width="25" height="33" rx="3.5"/><rect x="8" y="6" width="16" height="7" rx="1"/><path d="M9 19h3m6 0h3M9 24h3m6 0h3M9 29h3m6 0h3"/></svg>';
  function toggleCalc(open=panel.hidden){
    panel.hidden=!open;
    const button=content.querySelector('[data-duel=calc]');
    if(button){button.setAttribute('aria-expanded',String(open));button.setAttribute('aria-label',open?t('Cerrar calculadora y notas'):t('Abrir calculadora y notas'))}
    window.behindBloc?.();
    if(open)$(matchMedia('(max-width:760px)').matches?'#workspace-close':'#scratch-expression').focus();else(content.querySelector('#duel-guess')||button)?.focus();
  }
  // Mientras el duelo es el dueño del bloc, su cabecera enseña el tiempo de la ronda (en el móvil la calculadora tapa
  // el reloj del duelo), con el mismo aspecto que el reloj del reto (round-timer.css). tick() lo pone al día.
  const blocSlot=()=>typeof workspaceTimer==='function'?workspaceTimer():document.getElementById('workspace-timer');
  function blocTime(text,warn=false){
    const slot=blocSlot();if(!slot)return;
    let clock=slot.querySelector('.duel-bloc-timer');
    if(!text){if(clock)clock.remove();return}
    if(!clock){
      slot.innerHTML=`<div class="round-timer duel-bloc-timer" role="timer" aria-label="${t('Tiempo restante de la ronda')}"><span class="round-timer-pill"><span class="round-timer-icon" aria-hidden="true">${LOBBY_ICON.clock}</span><b class="round-timer-time"></b></span></div>`;
      clock=slot.firstElementChild;
    }
    const time=clock.querySelector('.round-timer-time');if(time.textContent!==text)time.textContent=text;
    clock.classList.toggle('is-warning',warn);
  }
  // Al cambiar de dueño el bloc se vacía de relojes: el del reto (si había una pregunta abierta debajo) no se enseña en
  // el duelo, y al devolverlo vuelve el suyo (resumeDailyClock, app.js).
  function attachWorkspace(){
    duelLayout.append(panel);panel.hidden=true;blocSlot()?.replaceChildren();switchWorkspace('duelo:');
  }
  function detachWorkspace(){
    panel.hidden=true;$('#game-layout').append(panel);blocSlot()?.replaceChildren();switchWorkspace();
    if(typeof resumeDailyClock==='function')resumeDailyClock();
  }
  let opener=null;
  // Sin nada guardado (en un iPhone un toque no enfoca) no se pone el foco en ningún sitio. Si quien abrió ya no se ve
  // (era del menú), al botón del menú.
  function restoreFocus(){
    const back=opener;opener=null;if(!back)return;
    back.focus({preventScroll:true});
    if(document.activeElement!==back)$($('#game-shell').hidden?'#home-menu-toggle':'#menu-toggle').focus({preventScroll:true});
  }
  // resume: id de un duelo al que se vuelve desde «Reconectar a la partida» (decisión 0042); también se puede ver uno ya terminado.
  async function open({code='',resume='',friends=false}={}){
    // Quién lo abre, para devolverle el foco al cerrar (antes de que el menú o el propio portal lo muevan).
    if(shell.hidden){const from=document.activeElement;opener=from instanceof HTMLElement&&from!==document.body?from:null}
    attachWorkspace();
    inviteCode=/^[A-Za-z2-9]{6}$/.test(code)?code.toUpperCase():'';
    // renderLobby() borra «actual», así que se lee antes de pintarlo.
    let current=resume||saved.get('actual',null);
    shell.hidden=false;document.body.classList.add('modal-open');$('#duel-sound').setAttribute('aria-pressed',String(Sound.on));
    if(typeof toggleMenu==='function')toggleMenu(false);
    // Desde la portada se pinta antes el marco. Desde otra pantalla no hay entrada suave que tape ese hueco.
    if(!document.body.classList.contains('home-covered')){
      if(!friends)$('#duel-close').focus({preventScroll:true});
      await afterPaint();if(shell.hidden)return;
    }
    renderLobby();loadGames();
    if(friends)openFriends();
    // Un enlace no quita de en medio el duelo que se está jugando ni invita al propio: se vuelve a él. Si otro esperaba
    // rival (parked), se cancela al aceptar la invitación.
    if(inviteCode){
      busy=true;shell.classList.add('is-busy');const found=await call('activo'),active=found.ok?found.data.active:null,same=active?.code===inviteCode;
      busy=false;shell.classList.remove('is-busy');parked='';
      if(active?.status==='playing'||active?.status==='waiting'&&same){inviteCode='';current=active.id;if(!same)showToast(t('Termina este duelo y abre el enlace de nuevo.'),5000)}
      else if(active?.status==='waiting')parked=active.id;
    }
    // Si se recarga la página (o se vuelve más tarde) en mitad de un duelo, se vuelve a él. Si el navegador no lo recuerda, se le pregunta al servidor.
    if(!inviteCode&&!resume&&(!current||friends)){
      const found=await call('activo');
      if(found.ok)current=found.data.active?.status==='finished'?null:found.data.active?.id;
    }
    if(current&&!inviteCode){const response=await call('estado',{id:current});if(response.ok&&(response.data.status!=='finished'||resume)&&!shell.hidden&&!duel)apply(response.data);else if(!response.ok||response.data.status==='finished')saved.remove('actual')}
    if(!shell.hidden&&(!friends||duel))$('#duel-close').focus();
  }
  async function close(){
    quotaRequest++;let note='';
    if(duel&&['intro','question','reveal'].includes(duel.phase)){
      if(!(three()&&me().hp<=0)&&!window.confirm(three()?t('¿Abandonar el duelo? Quedarás fuera y los otros dos seguirán jugando.'):duel.mode==='ranked'?t('¿Abandonar la clasificatoria? Cuenta como derrota: perderás PR y tu rival ganará.'):t('¿Abandonar el duelo? Tu rival ganará la partida.')))return;
      const response=await call('salir',{id:duel.id});if(response.ok){duel=response.data;window.Bets?.track(duel);finishStats();if(duel.mode==='ranked')note=window.Ranked?.leftNote(duel.rankResult)}
      // Eliminado de un duelo de tres que sigue: el premio queda pedido y se paga cuando acabe, se haga lo que se haga.
      if(three()&&me().hp<=0&&!me().left&&duel.status!=='finished')Progress.claim('duelo:'+duel.id);
    }else if(duel?.phase==='waiting')call('salir',{id:duel.id});
    stopTimers();hideVersus(true);duel=null;shown='';hud.hidden=true;shell.hidden=true;saved.remove('actual');detachWorkspace();window.DuelChat?.reset();window.Voice?.reset();
    if($('#game-shell').hidden)document.body.classList.remove('modal-open');
    // Vacío: al volver a abrir no se ve la partida anterior mientras se pinta la sala.
    content.replaceChildren();setView('result');hideAlert();paintHead();if(vv)fit();
    restoreFocus();if(note)showToast(note,6000);
  }

  shell.addEventListener('click',event=>{
    Sound.resume();
    const picked=event.target.closest('[data-duel-game]');
    if(picked&&shown==='lobby'&&!busy){
      // Cambiar de juego repinta el portal: el botón grande, las reglas y «¿Cómo se juega?» son los de ese juego.
      readProfile();chosenGame=Games?.valid(picked.dataset.duelGame)?picked.dataset.duelGame:'estimacion';saved.set('juego',chosenGame);sfx.tap();
      renderLobby();content.querySelector(`[data-duel-game="${chosenGame}"]`)?.focus();return;
    }
    const action=event.target.closest('[data-duel]')?.dataset.duel;if(!action)return;
    sfx.tap();pressed=event.target.closest('[data-duel]');if($('#duel-error'))$('#duel-error').textContent='';
    if(action==='calc'){toggleCalc();return}
    if(action==='friends'){openFriends(event.target.closest('[data-duel]').dataset.focus==='code');return}
    if(action==='friends-close'){closeFriends();return}
    if(action==='quick'||action==='play')begin('buscar',{mode:quickMode(chosenGame),game:chosenGame});
    if(action==='friend')begin('crear',{game:chosenGame});
    if(action==='practice')begin('crear',{practice:true,game:chosenGame});
    if(action==='accept')begin('unirse',{code:inviteCode}).then(response=>{if(response?.ok&&parked)call('salir',{id:parked});if(response?.ok)parked=''});
    if(action==='bot')begin('bot',{id:duel.id});
    if(action==='rematch'){
      const names=three()?others().filter(one=>one.player.left).map(one=>one.player.name):duel.reason==='abandono'&&duel.winner==='you'?[rival().name]:[];
      begin('revancha',{id:duel.id},{kind:'revancha',name:rival().name,gone:names.join(' y '),...(names.length>1?{names}:{})});
    }
    if(action==='quick3')begin('buscar',{size:3,game:chosenGame});
    if(action==='friend3')begin('crear',{size:3,game:chosenGame});
    // «Nuevo rival» busca otro duelo del mismo juego que el que acaba de terminar.
    if(action==='again'){const again3=duel?.size===3,same=duel?.game||chosenGame;if(duel?.phase==='waiting')call('salir',{id:duel.id});renderLobby();pressed=content.querySelector(again3?'[data-duel=quick3]':'.lobby-play');begin('buscar',again3?{size:3,game:same}:{mode:quickMode(same),game:same})}
    if(action==='cancel'){call('salir',{id:duel.id});renderLobby()}
    if(action==='share')share(playsGame()?t`Te reto a un duelo de ${gameMeta(duel.game).name} en Faraday.gg. Código: ${duel.code}`:t`Te reto a un duelo en Faraday.gg. Código: ${duel.code}`,event.target.closest('[data-link]').dataset.link);
    // Con la tarjeta para stories cargada, el resultado se comparte como imagen con el avatar (decisión 0081).
    if(action==='share-result'&&window.ShareCard?.openDuel){
      const rounds=duel.rounds||[],rank=duel.mode==='ranked'&&duel.rankResult?.rank&&!duel.rankResult.rank.placing?duel.rankResult.rank:null;
      ShareCard.openDuel({abandoned:duel.reason==='abandono',result:duel.winner==='you'?'win':duel.winner==='draw'?'draw':'loss',name:displayName(me().name),rival:displayName(rival().name),...(three()?{rivals:others().map(one=>displayName(one.player.name)),place:duel.places?.[duel.you]}:{}),won:three()?rounds.filter(r=>r.best?.includes(duel.you)).length:rounds.filter(r=>r.loser==='rival').length,lost:three()?rounds.filter(r=>r.damages?.[duel.you]>0).length:rounds.filter(r=>r.loser==='you').length,
        level:Progress.level(),ranked:duel.mode==='ranked',rank:rank?.label||'',rankColor:rank?.color||'',medal:window.Medals?Medals.label(Progress.badge()):''},event.target.closest('[data-duel]'));
    }else if(action==='share-result'){
      const opponents=three()?others().map(one=>displayName(one.player.name)).join(t(' y ')):displayName(rival().name);
      const score=duel.reason==='abandono'?t('por abandono'):t`(${three()?duel.players.map(player=>int(player.hp)).join(' – '):int(me().hp)+' – '+int(rival().hp)} de vida)`;
      share(duel.winner==='you'?t`He ganado un duelo en Faraday.gg contra ${opponents} ${score}. ¿Te atreves?`:duel.winner==='draw'?t`He empatado un duelo en Faraday.gg contra ${opponents} ${score}. ¿Te atreves?`:t`He perdido un duelo en Faraday.gg contra ${opponents} ${score}. ¿Te atreves?`,location.origin+location.pathname);
    }
  });
  content.addEventListener('submit',event=>{
    if(event.target.id==='duel-form')submit(event);
    if(event.target.id==='duel-join'){event.preventDefault();begin('unirse',{code:$('#duel-code').value})}
  });
  content.addEventListener('input',event=>{if(event.target.id==='duel-guess'){if($('#duel-help').textContent!==UNSENT)$('#duel-help').textContent='';if(!event.isComposing)formatEstimateInput(event.target);apuntaBorrador()}if(event.target.id==='duel-code')event.target.value=event.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'')});
  content.addEventListener('faraday:unidad',({detail})=>{if($('#duel-help').textContent!==UNSENT)$('#duel-help').textContent='';apuntaBorrador(detail.opcion);window.fitFigure?.($('#duel-guess'))});
  content.addEventListener('change',event=>{if(event.target.id==='duel-name')readProfile()});
  $('#duel-close').addEventListener('click',close);
  // Al volver del armario, el portal del duelo enseña el avatar nuevo.
  document.addEventListener('faraday:look',()=>{if(!shell.hidden&&shown==='lobby'){readProfile();renderLobby()}});
  $('#workspace-close').addEventListener('click',()=>{if(!shell.hidden)toggleCalc(false)});
  // El botón de sonido es el control de volumen de sound.js; aquí solo se para la música al silenciar.
  document.addEventListener('faraday:sonido',event=>{if(!event.detail.on)stopMusic()});
  for(const mode of ['duel','duel3','ranked','practice'])window.Continuations?.register(mode,async()=>{
    if(shell.hidden)return;
    const attempt=lastAttempt?.mode===mode?lastAttempt:{action:'buscar',extra:mode==='duel3'?{size:3,game:chosenGame}:mode==='ranked'?{mode:'ranked'}:{mode:'normal',game:chosenGame}};
    await refreshQuota();await begin(attempt.action,attempt.extra);
  });
  document.addEventListener('faraday:before-plan',event=>{
    // Las ofertas solo viven en el portal y en el resumen: nunca abandonan una ronda en marcha.
    if(shell.hidden)return;
    if(busy)event.preventDefault();
    else if(!duel||duel.phase==='finished')close();
    else event.preventDefault();
  });
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-ranked-mode]')&&shown==='lobby'&&!shell.hidden){
      lastOfferMode=window.Ranked?.mode()==='ranked'?'ranked':'duel';paintQuota(quotaState);
    }
  });
  for(const name of ['faraday:plan','faraday:cuenta'])document.addEventListener(name,()=>{
    if(!shell.hidden&&(shown==='lobby'||shell.dataset.screen==='end'))refreshQuota();
  });
  document.querySelectorAll('[data-open-duel]').forEach(button=>button.addEventListener('click',()=>open()));
  document.querySelectorAll('[data-open-duel-friends]').forEach(button=>button.addEventListener('click',()=>open({friends:true})));
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!shell.hidden&&!document.querySelector('.ad-dialog[open],#market-shell:not([hidden]),dialog[open]:not(#duel-friends),.plus-page:not([hidden])')){event.stopImmediatePropagation();if(window.DuelChat?.isOpen())DuelChat.close();else if($('#duel-friends')?.open)closeFriends();else if(!panel.hidden)toggleCalc(false);else close()}},true);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&duel&&!shell.hidden){heard=Date.now();poll()}});
  // Vuelve la red: se pregunta ya cómo va el duelo, sin esperar a la siguiente consulta, y se pide otra vez el premio que se quedó a medias.
  const back=()=>{forgive();if(live())poll();if(prize?.state==='waiting')Progress.claim('duelo:'+prize.id)};
  window.addEventListener('online',back);document.addEventListener('faraday:red',({detail})=>{if(detail.conectada)back()});
  // Bloquear al rival (moderacion.js): deja de haber chat, voz y revancha desde el toque, sin esperar a que lo diga el servidor.
  document.addEventListener('faraday:bloqueo',({detail})=>{
    if(!detail?.on||detail.target?.kind!=='duelo'||!duel||detail.target.id!==duel.id)return;
    duel.closed=true;duel.next=null;updateRematch();poll();
  });
  // Enlace de invitación: ?duelo=CÓDIGO abre el duelo directamente.
  window.DueloReconectar={open:id=>open({resume:id})};
  // Para el resto de la web (el lobby la usa para retar a alguien): abrir el portal, crear un duelo privado de un juego
  // y quedarse en su pantalla de espera, o entrar en un duelo con su código. GAMES es la lista de juegos que hay.
  const midDuel=()=>!!duel&&['intro','question','reveal'].includes(duel.phase);
  async function ready(){
    // Con un duelo a medias y a la vista no se toca nada (abrir el portal lo repintaría y colgaría la llamada de voz).
    if(shell.hidden||!midDuel())await open();
    // open() vuelve al duelo que hubiera en marcha: con uno a medias no se empieza otro.
    return midDuel()?t('Ya tienes un duelo en marcha.'):'';
  }
  // rival = el apodo de la persona a la que se reta, si es alguien concreto: la espera lo dice. lobby = se le reta desde el lobby.
  async function create({game:wanted,rival:name='',lobby=false}={}){
    const id=wanted==null?'estimacion':wanted,who=name?{kind:'reto',name,lobby}:null;
    if(Games?!Games.valid(id):id!=='estimacion')return {error:t('Juego no válido')};
    const stop=await ready();if(stop)return {error:stop};
    if(duel?.phase==='waiting'){
      // Ya esperaba con un reto igual: vale ese código. Si era otra espera, se cancela y se crea el duelo nuevo.
      if(!duel.public&&!three()&&(duel.game||'estimacion')===id&&!called()){if(who){saved.set('espera',{id:duel.id,...who});renderWaiting()}return {code:duel.code}}
      await call('salir',{id:duel.id});
    }
    if(Games){chosenGame=id;saved.set('juego',id)}
    renderLobby();
    const response=await begin('crear',{game:id},who);
    return response?.ok?{code:response.data.code}:{error:response?.data?.error||t('No se ha podido crear el duelo.')};
  }
  async function join(code){
    const clean=String(code??'').trim().toUpperCase();
    if(!/^[A-Z2-9]{6}$/.test(clean))return {error:t('El código tiene 6 letras o números')};
    const stop=await ready();
    // Ya estaba dentro de ese duelo (por ejemplo, quien lo creó): no hay nada más que hacer.
    if(duel?.code===clean)return {ok:true,code:clean};
    if(stop)return {error:stop};
    if(duel?.phase==='waiting')await call('salir',{id:duel.id});
    renderLobby();
    const response=await begin('unirse',{code:clean});
    return response?.ok?{ok:true,code:clean}:{error:response?.data?.error||t('No se ha podido entrar en el duelo.')};
  }
  // Cancela el duelo EN ESPERA que tenga abierto el jugador (el de Duel.create): lo mismo que «Cancelar» en la pantalla
  // de espera, pero además cierra la pantalla del duelo y vuelve a la portada. Con un duelo ya empezado, o sin duelo,
  // no hace nada: {ok:false}.
  async function cancel(){
    if(shell.hidden||busy||duel?.phase!=='waiting')return {ok:false};
    const id=duel.id,response=await call('salir',{id});
    // Mientras se cancelaba ha entrado el rival: el duelo ya ha empezado y no se toca.
    if(!duel||duel.id!==id||duel.phase!=='waiting')return {ok:false};
    if(!response.ok&&response.status!==404)return {error:response.data.error||t('No se ha podido cancelar el duelo.')};
    duel=null;await close(); // Ya se ha salido del duelo: close() solo recoge la pantalla.
    return {ok:true};
  }
  // live = hay un duelo a la vista sin terminar (o buscando rival): los avisos generales de la app no hablan de otra cosa.
  window.Duel={open,create,join,cancel,GAMES:(Games?.GAMES||[{id:'estimacion',name:t('Estimación')}]).map(({id,name})=>({id,name})),live,displayName};
  const invited=new URLSearchParams(location.search).get('duelo');
  if(invited){history.replaceState(history.state,'',location.pathname);open({code:invited})}
})();
