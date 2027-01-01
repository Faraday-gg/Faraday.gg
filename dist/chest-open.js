// Apertura de un cofre (decisiones 0027 y 0036): la pantalla que se ve desde que cae el cofre hasta el resumen de premios.
// Los premios ya están sorteados y guardados cuando esto empieza (progress.js): aquí solo se enseñan. Cerrar, saltar o
// recargar no cambia nada, y lo que se ve en cada carta es exactamente lo que ha tocado.
//
// Fases: entra el cofre → tres toques lo cargan → sube la tensión → la luz toma el color de la mejor rareza →
// un instante de silencio → estalla → salen las cartas boca abajo → se giran de una en una → resumen.
// Con «reducir movimiento» activado se va directamente al resumen.
//
// Sonido (decisión 0037): cada rareza tiene su propio sonido, más largo, con más voces y más registro cuanto mejor
// es (sfx.reveal), y por debajo suena una cama de fondo (Sound.bed) que crece con los toques, se calla antes del
// estallido y se queda en un acorde más lleno según lo que va saliendo. Un lote de faradios nunca suena a premio gordo.
(()=>{
  const t=window.I18n?.de('chest-open')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const COLOR={comun:'#efe7d4',especial:'#3fa9f5',rara:'#9a7df0',epica:'#ff6548',legendaria:'#ffc93c'};
  // Duraciones en milisegundos. Hasta el estallido pasan unos dos segundos desde el último toque.
  const T={drop:800,riser:1100,hint:400,hush:230,burst:750,deal:160,flip:520,walkSlot:700,walkRarity:850};
  const TAPS=3,PARTICLES=[60,90,120,160,200];
  const FULL={comun:t('Ya tienes todas las comunes'),especial:t('Ya tienes todas las especiales'),rara:t('Ya tienes todas las raras'),epica:t('Ya tienes todas las épicas'),legendaria:t('Ya tienes todas las legendarias')};
  const int=n=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:0,useGrouping:'always'}).format(n);
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Vibración (solo en móviles que la tienen). El navegador la bloquea si todavía no ha habido un toque real.
  const buzz=pattern=>{try{if(navigator.userActivation?.hasBeenActive!==false)navigator.vibrate?.(pattern)}catch{}};
  // Color con el que brilla un premio: el de su rareza. Los faradios brillan como lo común, salvo que sustituyan a una pieza.
  const glowOf=reward=>reward.kind==='item'?reward.rarity:reward.instead||'comun';
  const rank=rarity=>Math.max(0,Chests.rank(rarity));

  // Dibujo del cofre. La tapa va en su propio grupo para poder abrirla; los colores salen de data-type (chest.css).
  const art=type=>`<svg class="chest-art" data-type="${type}" viewBox="0 0 200 190" aria-hidden="true" focusable="false"><ellipse class="ca-shadow" cx="100" cy="177" rx="74" ry="9"/><ellipse class="ca-glow" cx="100" cy="92" rx="72" ry="28"/><g class="ca-body" stroke="#1b1f27" stroke-width="5" stroke-linejoin="round"><rect x="26" y="88" width="148" height="80" rx="12" fill="var(--c1)"/><path d="M26 88H174V108H26Z" fill="var(--c2)"/><path d="M46 88H62V168H46ZM138 88H154V168H138Z" fill="var(--c2)"/></g><g class="ca-lid" stroke="#1b1f27" stroke-width="5" stroke-linejoin="round"><path d="M26 92V66Q26 28 100 28Q174 28 174 66V92Z" fill="var(--c1)"/><path d="M46 92V45Q54 39 62 36V92ZM154 92V45Q146 39 138 36V92Z" fill="var(--c2)"/><path d="M36 62Q58 40 98 37" fill="none" stroke="#fff" stroke-linecap="round" opacity=".5"/><circle cx="100" cy="92" r="17" fill="var(--c3)"/><path d="M104 79L91 95H100L96 106L110 89H101Z" fill="var(--c4)" stroke="none"/></g></svg>`;

  // Sonidos de la apertura, hechos con los tonos y el ruido de sound.js.
  const tone=(...args)=>Sound.tone(...args),noise=(...args)=>Sound.noise(...args);
  const sfx={
    land:()=>{tone(110,0,.24,{to:48,gain:.16});noise(0,.12,{from:320,gain:.05,filter:'lowpass'})},
    // Cada toque suena más agudo que el anterior.
    charge:n=>{tone(170+n*95,0,.24,{type:'triangle',gain:.07,to:250+n*140});noise(0,.2,{from:800+n*600,to:2200+n*1000,gain:.035})},
    // Tensión: un barrido que sube mientras el ruido se abre.
    riser:()=>{const s=T.riser/1000;tone(200,0,s,{type:'sawtooth',gain:.026,to:800});tone(100,0,s,{gain:.05,to:400});noise(0,s,{from:400,to:6000,gain:.05,q:2,attack:s*.7})},
    // Pista de rareza: un destello agudo, más alto cuanto mejor es lo que viene.
    hint:level=>[0,1,2].forEach(i=>tone(1175*2**(level*2/12)*(1+i*.5),i*.05,.36,{gain:.022,wet:.3})),
    burst:()=>{tone(120,0,.5,{to:45,gain:.22});noise(0,.45,{from:5000,to:300,gain:.12,filter:'lowpass'});noise(.02,.7,{from:6000,to:9000,gain:.03,filter:'highpass'})},
    deal:at=>noise(at,.14,{from:1800,to:500,gain:.04}),
    flip:()=>{noise(0,.1,{from:2600,to:900,gain:.04});tone(420,0,.08,{gain:.03})},
    coin:i=>tone(1568+(i%3)*196,0,.07,{type:'triangle',gain:.028}),
    drum:()=>{tone(90,0,.3,{to:50,gain:.16});tone(90,.34,.3,{to:50,gain:.12})},
    // El sonido de cada rareza (nivel 0 común … 4 legendaria). Todos comparten el arpegio mayor ascendente de
    // campanillas (1 – 1,26 – 1,5 – 2…), y cada nivel añade algo que el anterior no tiene, para que la celebración sea
    // proporcional al premio:
    //   común       2 notas, casi secas
    //   especial    3 notas y un brillo de aire
    //   rara        4 notas que desembocan en un acorde que se queda sonando
    //   épica       5 notas más rápidas; con el acorde entran el grave y las campanillas una octava arriba
    //   legendaria  golpe grave al empezar, 7 notas, un soplido que sube hasta el acorde y una lluvia de campanillas
    reveal(level){
      const C=523.25,scale=[1,1.26,1.5,2,2.52,3,4],notes=[2,3,4,5,7][level],step=[.11,.1,.09,.08,.07][level],wet=.18+level*.07,at=notes*step;
      for(let i=0;i<notes;i++)Sound.bell(C*scale[i],i*step,.5+level*.12,{gain:.05+level*.007,wet});
      if(level>=1)noise(0,.3+level*.1,{from:5000,to:9000,gain:.012+level*.004,filter:'highpass',wet});
      if(level<2)return;
      const hold=[0,0,.9,1.5,2.8][level];
      for(const ratio of [1,1.26,1.5])tone(C/2*ratio,at,hold,{type:'triangle',gain:.028+level*.004,wet});
      if(level<3)return;
      tone(65.4,at,hold,{gain:.15});tone(130.8,at,hold*.8,{gain:.06});
      for(const ratio of [1,1.26,1.5,2])Sound.bell(C*2*ratio,at,hold,{gain:.035,wet});
      noise(at,hold,{from:7000,to:10000,gain:.03,filter:'highpass',wet});
      if(level<4)return;
      tone(98,0,.5,{to:49,gain:.18});
      noise(at-.26,.28,{from:800,to:8000,gain:.05,attack:.24,wet});
      for(let i=0;i<14;i++)Sound.bell(C*2*scale[(i*3)%5],at+.15+i*.13,.55,{gain:.022,wet});
    },
    // Lote de faradios: dos campanillas y nada más.
    coins:()=>{Sound.bell(784,0,.25,{gain:.04,wet:.1});Sound.bell(1047,.08,.35,{gain:.04,wet:.1})}
  };

  // Partículas sobre un lienzo propio: chispas, puntos y confeti que caen con gravedad y se apagan.
  function particles(canvas){
    const pen=canvas.getContext('2d');let list=[],frameId=0,width=0,height=0;
    function size(){const ratio=Math.min(2,window.devicePixelRatio||1);width=canvas.clientWidth;height=canvas.clientHeight;canvas.width=width*ratio;canvas.height=height*ratio;pen.setTransform(ratio,0,0,ratio,0,0)}
    function frame(){
      pen.clearRect(0,0,width,height);list=list.filter(p=>p.life<p.max&&p.y<height+40);
      for(const p of list){
        p.life++;p.vy+=p.gravity;p.vx*=.985;p.vy*=.985;p.x+=p.vx;p.y+=p.vy;p.turn+=p.spin;
        pen.globalAlpha=Math.min(1,(1-p.life/p.max)*1.8);pen.fillStyle=p.color;pen.save();pen.translate(p.x,p.y);pen.rotate(p.turn);
        if(p.shape===0)pen.fillRect(-p.size*2,-p.size/3,p.size*4,p.size/1.5);else if(p.shape===1){pen.beginPath();pen.arc(0,0,p.size,0,7);pen.fill()}else pen.fillRect(-p.size,-p.size*.6,p.size*2,p.size*1.2);
        pen.restore();
      }
      pen.globalAlpha=1;frameId=list.length?requestAnimationFrame(frame):0;
    }
    const add=p=>{list.push({life:0,turn:Math.random()*6,spin:(Math.random()-.5)*.4,size:2+Math.random()*4,shape:list.length%3,...p});if(!frameId)frameId=requestAnimationFrame(frame)};
    // Estallido desde un punto, en todas direcciones.
    function burst(x,y,count,colors,{power=10,gravity=.2,lift=2,life=75}={}){
      for(let i=0;i<count;i++){const angle=Math.random()*Math.PI*2,speed=power*(.25+Math.random());add({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-lift,gravity,color:colors[i%colors.length],max:life*(.6+Math.random()*.8)})}
    }
    // Lluvia de confeti desde arriba.
    function rain(count,colors){for(let i=0;i<count;i++)add({x:Math.random()*width,y:-20-Math.random()*height*.5,vx:(Math.random()-.5)*2,vy:2+Math.random()*3,gravity:.04,color:colors[i%colors.length],max:220,shape:2})}
    return {size,burst,rain,stop(){cancelAnimationFrame(frameId);frameId=0;list=[]}};
  }

  let stage=null;
  // El botón de cada pieza en el resumen: qué pone, qué queda puesto al tocarlo y dónde.
  const useOf=reward=>reward.use||{label:t('Ponérmelo'),done:t('Puesto ✓'),place:reward.slot};
  // rewards: premios ya preparados por progress.js ({kind:'coins', amount, instead?} o {kind:'item', rarity, name,
  // slot, art, figure, key}). moving = en el resumen se enseña su figura animada, no la foto (los gestos); use = {label, done, place}
  // de su botón, si no es «Ponérmelo»: en cada sitio (place) solo cabe uno. more: cofres que quedan por abrir. onEquip(key) pone la
  // pieza; onMore abre el siguiente.
  function play(type,rewards,{more=0,onMore,onClose,onEquip}={}){
    if(stage)return;
    const chest=Chests.CHESTS[type],opener=document.activeElement,timers=[],calm=reduced();
    const best=rewards.reduce((top,reward)=>rank(glowOf(reward))>rank(top)?glowOf(reward):top,'comun');
    // Nivel de la mejor pieza del cofre y de la mejor ya enseñada: los lotes de faradios no cuentan para el sonido.
    const top=rewards.reduce((level,reward)=>reward.kind==='item'?Math.max(level,rank(reward.rarity)):level,-1);
    let phase='enter',charge=0,flipped=0,shown=0,bed=Sound.bed();
    const later=(fn,ms)=>timers.push(setTimeout(fn,ms));
    stage=document.createElement('div');stage.className='chest-stage';stage.dataset.type=type;stage.dataset.phase=phase;stage.dataset.charge='0';
    stage.setAttribute('role','dialog');stage.setAttribute('aria-modal','true');stage.setAttribute('aria-label',t`Abrir cofre ${chest.name}`);
    stage.innerHTML=`<canvas class="chest-fx" aria-hidden="true"></canvas><div class="chest-rays" aria-hidden="true"></div><div class="chest-flash" aria-hidden="true"></div>
<div class="chest-bar"><button type="button" class="chest-mute" aria-pressed="${Sound.on}" aria-label="${t('Sonido')}" title="${t('Sonido')}"><span aria-hidden="true">♪</span></button><button type="button" class="chest-skip">${t('Saltar')}</button></div>
<div class="chest-scene"><p class="chest-kicker">${t`Cofre ${chest.name}`}</p><button type="button" class="chest-box" aria-label="${t`Tocar para abrir el cofre ${chest.name}`}">${art(type)}</button><p class="chest-hint">${t`Toca para abrir · ${rewards.length} premios`}</p><p class="chest-pips" aria-hidden="true">${'<i></i>'.repeat(TAPS)}</p></div>
<div class="chest-cards" hidden></div><div class="chest-walk" hidden></div><div class="chest-summary" hidden></div><p class="sr-only" aria-live="polite"></p>`;
    document.body.append(stage);document.body.classList.add('chest-on');Sound.control(stage.querySelector('.chest-mute'));
    const find=selector=>stage.querySelector(selector),box=find('.chest-box'),cards=find('.chest-cards'),walk=find('.chest-walk'),summary=find('.chest-summary'),live=find('[aria-live]');
    const fx=particles(find('.chest-fx'));fx.size();
    const palette=rarity=>[COLOR[rarity],'#ffffff',COLOR[rarity],'#ffdb70'];
    const center=element=>{const rect=element.getBoundingClientRect();return [rect.left+rect.width/2,rect.top+rect.height/2]};
    // Con las cartas fuera, la escena del cofre ya no se ve: inert la quita también del lector de pantalla y del teclado.
    const set=name=>{phase=name;stage.dataset.phase=name;if(name==='cards'||name==='summary')find('.chest-scene').inert=true};
    const describe=reward=>reward.kind==='coins'?t`${int(reward.amount)} faradios`:`${reward.name}, ${reward.slot}, ${Chests.LABEL[reward.rarity]}`;

    // 1. El cofre cae y se queda esperando.
    function enter(){later(()=>sfx.land(),T.drop*.5);later(()=>{set('ready');box.focus()},T.drop)}
    // 2. Tres toques lo cargan. Solo abren: el premio ya está decidido.
    function tap(){
      if(phase!=='ready')return;
      charge++;stage.dataset.charge=charge;box.classList.remove('hit');void box.offsetWidth;box.classList.add('hit');
      sfx.charge(charge);bed.lift(charge);buzz(15);fx.burst(...center(box),8*charge,['#ffffff','#ffdb70'],{power:5+charge*2,life:40});
      live.textContent=charge<TAPS?(TAPS-charge===1?t`${charge} de ${TAPS}. Un toque más`:t`${charge} de ${TAPS}. Toca otra vez`):t('Abriendo el cofre');
      if(charge>=TAPS)rumble();
    }
    // 3. Tensión, 4. pista de rareza y silencio, 5. estallido.
    function rumble(){set('rumble');sfx.riser();bed.swell(T.riser/1000);later(hint,T.riser)}
    function hint(){stage.dataset.rarity=best;set('hint');sfx.hint(rank(best));later(()=>{set('hush');bed.hush();later(burst,T.hush)},T.hint)}
    function burst(){
      set('burst');sfx.burst();buzz([30,30,80]);later(()=>bed.resolve(shown),350);
      const [x,y]=center(box);fx.burst(x,y-20,PARTICLES[rank(best)],palette(best),{power:9+rank(best)*2.5,lift:5});
      later(deal,T.burst);
    }
    // 6. Las cartas salen boca abajo, con el brillo de su rareza.
    const front=reward=>reward.kind==='coins'
      ?`<span class="card-coin" aria-hidden="true">≈</span><b class="card-amount" data-to="${reward.amount}">${calm?int(reward.amount):0}</b><small>${t('faradios')}</small>${reward.instead?`<em>${FULL[reward.instead]}</em>`:''}`
      :`<span class="card-art">${reward.art}</span><b class="card-name">${reward.name}</b><small class="card-rarity">${Chests.LABEL[reward.rarity]}</small><em>${reward.slot}</em>`;
    function deal(){
      set('cards');cards.hidden=false;
      cards.innerHTML=`<p class="chest-kicker">${t('Toca cada carta')}</p><div class="chest-hand" data-count="${rewards.length}">${rewards.map((reward,i)=>`<button type="button" class="chest-card" data-index="${i}" data-glow="${glowOf(reward)}" data-state="down" style="--i:${i}" aria-label="${t`Carta ${i+1} de ${rewards.length}: tocar para girar`}"><span class="card-inner"><span class="card-back"><span aria-hidden="true">≈</span></span><span class="card-front">${front(reward)}</span></span></button>`).join('')}</div>`;
      rewards.forEach((_,i)=>sfx.deal(i*T.deal/1000));
      later(()=>cards.querySelector('.chest-card')?.focus(),rewards.length*T.deal);
    }
    function turned(card,reward){
      card.dataset.state='up';card.setAttribute('aria-label',describe(reward));live.textContent=describe(reward);
      // Con la última carta girada se pasa solo al resumen: así hay un único botón para terminar, sin «Ver premios» antes de «Listo».
      if(++flipped>=rewards.length)later(finish,1400);
    }
    // 7. Girar una carta. Las piezas épicas y legendarias se presentan antes por pasos.
    function flip(card){
      if(phase!=='cards'||card.dataset.state!=='down')return;
      const reward=rewards[Number(card.dataset.index)],level=rank(glowOf(reward));
      if(reward.kind==='item'&&Chests.high(reward.rarity)){card.dataset.state='walking';present(card,reward);return}
      sfx.flip();turned(card,reward);
      later(()=>{
        fx.burst(...center(card),14+level*14,palette(glowOf(reward)),{power:5+level*1.5,life:50});
        if(reward.kind==='coins'){sfx.coins();count(card.querySelector('.card-amount'),reward.amount)}else{sfx.reveal(level);shown=Math.max(shown,level);bed.resolve(shown)}
      },T.flip*.55);
    }
    function count(element,to){
      const start=performance.now(),ms=Math.min(900,400+to*4);let last=-1;
      const step=now=>{if(!element.isConnected)return;const u=Math.min(1,(now-start)/ms),value=Math.round(to*(1-(1-u)**3));if(value!==last&&value%5===0)sfx.coin(value/5);last=value;element.textContent=int(value);if(u<1)requestAnimationFrame(step)};
      requestAnimationFrame(step);
    }
    // Presentación por pasos de una pieza épica o legendaria: tipo de pieza → rareza → el avatar con ella puesta.
    function present(card,reward){
      const level=rank(reward.rarity);
      set('walk');stage.dataset.rarity=reward.rarity;walk.hidden=false;walk.dataset.glow=reward.rarity;walk.dataset.step='1';
      walk.innerHTML=`<p class="walk-slot">${reward.slot}</p><p class="walk-rarity">${Chests.LABEL[reward.rarity]}</p><div class="walk-figure">${reward.figure}</div><p class="walk-name">${reward.name}</p><button type="button" class="game-primary walk-go" hidden>${t('Continuar')} <span aria-hidden="true">→</span></button>`;
      sfx.drum();buzz(20);
      later(()=>{walk.dataset.step='2';sfx.hint(level);buzz(30)},T.walkSlot);
      later(()=>{
        walk.dataset.step='3';sfx.reveal(level);shown=Math.max(shown,level);bed.resolve(shown);buzz([40,40,120]);
        fx.burst(innerWidth/2,innerHeight*.45,PARTICLES[level],palette(reward.rarity),{power:13,lift:6,life:90});fx.rain(level>3?140:70,palette(reward.rarity));
        live.textContent=describe(reward);
        later(()=>{const go=find('.walk-go');go.hidden=false;go.focus()},900);
      },T.walkSlot+T.walkRarity);
      walk.onclick=event=>{
        if(!event.target.closest('.walk-go'))return;
        walk.hidden=true;walk.innerHTML='';set('cards');stage.dataset.rarity=best;turned(card,reward);
        (cards.querySelector('.chest-card[data-state=down]')||card).focus();
      };
    }
    // 8. Resumen: todo lo que ha tocado, con la opción de ponerse cada pieza.
    function finish(){
      timers.forEach(clearTimeout);timers.length=0;shown=Math.max(shown,top);bed.resolve(shown);set('summary');stage.dataset.rarity=best;cards.hidden=true;walk.hidden=true;summary.hidden=false;
      summary.innerHTML=`<p class="chest-kicker">${t`Cofre ${chest.name}`}</p><h2>${t('¡Tus premios!')}</h2><ul class="chest-loot">${rewards.map((reward,i)=>`<li data-glow="${glowOf(reward)}">${reward.kind==='coins'?`<span class="card-coin" aria-hidden="true">≈</span><b>${t`+${int(reward.amount)} faradios`}</b>${reward.instead?`<small>${FULL[reward.instead]}</small>`:''}`:`<span class="card-art">${reward.moving?reward.figure:reward.art}</span><b>${reward.name}</b><small class="card-rarity">${Chests.LABEL[reward.rarity]}</small><small>${reward.slot}</small><button type="button" class="chest-wear" data-wear="${i}">${useOf(reward).label}</button>`}</li>`).join('')}</ul>
<div class="chest-actions">${more?`<button type="button" class="game-primary" data-more>${t`Abrir otro (${more})`} <span aria-hidden="true">→</span></button>`:''}<button type="button" class="${more?'game-secondary':'game-primary'}" data-done>${t('Listo')}</button></div>`;
      live.textContent=t`Premios: ${rewards.map(describe).join('; ')}`;
      find(more?'[data-more]':'[data-done]').focus();
    }
    function close(next){
      if(!stage)return; // Ya se está cerrando: un segundo «Listo» no hace nada.
      timers.forEach(clearTimeout);fx.stop();bed.stop();removeEventListener('resize',fx.size);removeEventListener('keydown',keys,true);document.removeEventListener('faraday:sonido',onSound);
      const node=stage;stage=null;node.classList.add('closing');document.body.classList.remove('chest-on');
      setTimeout(()=>node.remove(),calm?0:220);
      if(opener?.isConnected)opener.focus();
      onClose?.();if(next)onMore?.();
    }
    function keys(event){if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close()}}
    stage.addEventListener('click',event=>{
      Sound.resume();
      const target=event.target.closest('button');if(!target)return;
      if(target===box){tap();return}
      if(target.classList.contains('chest-card')){flip(target);return}
      if(target.classList.contains('chest-skip')){finish();return}
      if(target.dataset.wear!==undefined){
        const reward=rewards[Number(target.dataset.wear)],use=useOf(reward);onEquip?.(reward.key);
        summary.querySelectorAll('.chest-wear').forEach(button=>{const other=useOf(rewards[Number(button.dataset.wear)]);if(other.place===use.place){button.disabled=false;button.textContent=other.label}});
        target.disabled=true;target.textContent=use.done;live.textContent=`${reward.name}: ${use.done.replace(' ✓','')}`;return;
      }
      if(target.hasAttribute('data-more')){close(true);return}
      if(target.hasAttribute('data-done'))close();
    });
    // En window y en captura: Escape cierra el cofre antes de que lo vean el perfil o el duelo que hay debajo.
    // Al silenciar se apaga la cama de fondo; al volver a activar el sonido, se retoma donde iba. Los cambios de volumen
    // no la tocan: la barra mueve la ganancia general de sound.js.
    let heard=Sound.on;
    function onSound({detail}){if(detail.on===heard)return;heard=detail.on;bed.stop();if(heard){bed=Sound.bed();if(phase!=='ready'&&phase!=='enter')bed.resolve(shown)}}
    document.addEventListener('faraday:sonido',onSound);
    addEventListener('keydown',keys,true);addEventListener('resize',fx.size);
    if(calm){finish();if(top<0)sfx.coins();else sfx.reveal(top)}else enter();
  }
  window.ChestOpen={play,art,sound:sfx,get open(){return !!stage}};
})();
