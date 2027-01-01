// Guía de la web con recompensas (decisión 0150). Avisos cortos que señalan una parte de la pantalla y la explican, por
// capítulos; al terminar uno se cobran faradios y, al completarlos todos, un cofre. Saltar es un toque y no pierde nada:
// el capítulo y su premio quedan pendientes en el panel «Guía» (menú y botón de la portada).
//
// Tres partes: los capítulos con sus premios (los mismos que lib/guia.mjs), las reglas de cuándo sale sola (`decide`, sin
// efectos, probada en tests/guia.test.mjs) y la pantalla. Lo cobrado lo lleva progress.js (y el servidor con cuenta); lo que
// solo es de la pantalla (vistos, saltos, recordatorios) se guarda en `casi-casi:guia`.
// Un fallo de la guía nunca bloquea la web: `safe` la cierra y devuelve el foco y el desplazamiento.
(()=>{
  const t=window.I18n?.de('guia')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  // target = lo que señala: el primero que se vea de la lista. Sin target, o si no está en pantalla, el aviso va centrado;
  // con optional, se pasa al siguiente. art = dibujo de los avisos que no señalan nada. Textos: dos líneas a 375 px.
  const CHAPTERS=[
    {id:'bienvenida',name:t('Bienvenida'),note:t('Qué es Faraday y dónde está todo'),place:'portada',steps:[
      {target:'#home-daily-cta',text:t('Acierta cifras a ojo. Cada día, tres preguntas nuevas: cuanto más cerca, mejor.')},
      {target:'.portal-mode-grid',text:t('Aquí tienes más juegos: duelos, gráficas, fotos antiguas y una subida al cielo.')},
      {target:'#home-profile',text:t('Tu avatar, tu nivel y tus faradios ≈, la moneda con la que se compra su ropa.')},
      {target:'#guia-boton',text:t('La guía vive aquí. Cada capítulo da faradios y, al acabar todos, un cofre Rayo.')}]},
    {id:'reto',name:t('Reto diario'),note:t('Responder, calculadora y pistas'),place:'portada',steps:[
      {target:'#home-daily-cta',text:t('Son tres preguntas. Escribe la cifra que te parezca: nadie se la sabe exacta.')},
      {art:'nota',text:t('1× es clavarla. Con 2×, te has ido al doble o a la mitad.')},
      {art:'calculadora',text:t('Tienes 90 segundos por pregunta y una calculadora a mano.')},
      {art:'pista',text:window.FaradayApp?.anuncios===false?t('¿Sin ideas? La bombilla da una pista, por faradios o una recarga.'):t('¿Sin ideas? La bombilla da una pista, por faradios o un anuncio.')}]},
    {id:'armario',name:t('Armario'),note:t('Probar y comprar ropa'),place:'armario',steps:[
      {target:'.profile-figure',text:t('Este es tu probador. Toca una pieza y mira cómo te queda antes de comprarla.')},
      {target:'.wardrobe-slots',text:t('Un apartado para cada cosa: pelo, ropa, zapatos… Deslízalos para verlos todos.')},
      {target:'.wardrobe-tools [data-grade]',optional:true,text:t('Hay piezas de común a legendaria. Cuanto más raras, más cuestan.')},
      {target:'.profile-items .profile-tile:has(.tile-state.price)',text:t('Se compran con faradios. Los de esta guía son para que estrenes el armario.')}]},
    {id:'misiones',name:t('Misiones y cofres'),note:t('Misiones, pase y cofres'),place:'misiones',steps:[
      {target:'.mission-list',small:'.mission-list>*',text:t('Tres misiones al día y tres a la semana. Cúmplelas jugando y toca «Recoger».')},
      {target:'.pase-hero',optional:true,text:t('Con tu cuenta, las misiones también suben el pase, que da premios por nivel.')},
      {target:'[data-tab=cofres]',text:t('Aquí esperan los cofres que ganes. Dentro hay piezas para tu avatar.')}]},
    {id:'duelos',name:t('Duelos'),note:t('Partida rápida, amigos y rangos'),place:'duelos',steps:[
      {target:'.duel-games',optional:true,text:t('Elige a qué juego va el duelo. Abajo, en «¿Cómo se juega?», tienes sus reglas.')},
      {target:'.lobby-play',text:t('Te buscamos rival y empezáis. Quien se acerca más le quita vida al otro.')},
      {target:'.lobby-tile[data-duel=friends]:not([data-focus])',text:t('¿Contra alguien que conoces? Crea un enlace, mándaselo y a jugar.')},
      {target:'[data-ranked-mode=ranked]',optional:true,text:t('La clasificatoria es para subir de rango. Se abre en el nivel 10.')}]},
    {id:'juegos',name:t('Los otros juegos'),note:t('Traza, Ascensión y Archivo Vivo'),place:'portada',steps:[
      {game:'trends',target:'.portal-mode[data-open-trends]',text:t('Traza: ves media gráfica real y dibujas con el dedo cómo siguió.')},
      {game:'ascension',target:'.portal-mode[data-open-ascension]',text:t('Ascensión: cuanto más rara tu respuesta, más subes. Dentro está «Cómo se juega».')},
      {game:'archivo',target:'.portal-mode[data-open-archivo-vivo]',text:t('Archivo Vivo: entra en una foto antigua y adivina el año antes de 45 segundos.')}]},
    {id:'amigos',name:t('Amigos y ligas'),note:t('Amigos, ligas e invitaciones'),place:'amigos',steps:[
      {target:'#social-friends',text:t('Añade a tus amigos para ver quién está en línea, chatear y retarles.')},
      {target:'[data-social-league],#league-create',text:t('Monta una liga con tu grupo: cada semana gana quien más se acerca.')},
      {target:'[data-social-circuit],#circuit-shell .league-share',text:t('Invita a alguien nuevo: si juega tres retos del día, os lleváis premio los dos.')}]},
    // El mercado ya tiene su bienvenida (market.js): verla cuenta como el capítulo. Este aviso es para quien ya la vio.
    {id:'mercado',name:t('Mercado'),note:t('Comprar y vender piezas'),place:'mercado',own:true,steps:[
      {target:'#market-help',text:t('Aquí se compran y venden piezas de colección. Si dudas, toca este botón.')}]}
  ];
  const PRIZES={bienvenida:50,reto:30,armario:30,misiones:30,duelos:30,juegos:30,amigos:30,mercado:30},CHEST='rayo';
  const chapterOf=id=>CHAPTERS.find(one=>one.id===id);

  // ---------- Cuándo sale sola. Funciones sin efectos: reciben el estado y devuelven otro o lo que hay que enseñar.
  // Recordatorios al volver con capítulos pendientes: al día siguiente, a los 3 días, a los 7 y a los 14. Después, nunca.
  // Al entrar en una sección, su capítulo sale enseguida (enter) o ya no sale: ni si el jugador ha empezado a tocar cosas ni
  // pasado un momento (late), porque cortaría lo que está haciendo. Queda para la próxima vez que entre, y en el panel.
  const RULES={gaps:[1,3,7,14],perVisit:3,between:30000,quiet:1000,enter:250,late:2500,skips:2,card:10000};
  // kind = 'nuevo' o 'veterano' (ya jugaba cuando llegó la guía); auto = sale sola; seen = capítulos que ya han salido solos;
  // skips = saltados seguidos; nudges y nudgeDay = tarjetas enseñadas y día de la última; since = primer día; hello = la
  // tarjeta «Nuevo» ya enseñada; told = ya se dijo «No te molesto más»; due = terminados que no se pudieron cobrar.
  const strings=value=>Array.isArray(value)?[...new Set(value.filter(one=>typeof one==='string'))]:[];
  const clean=value=>{
    const s=value&&typeof value==='object'?value:{},day=text=>/^\d{4}-\d{2}-\d{2}$/.test(text)?text:'';
    return {kind:s.kind==='nuevo'||s.kind==='veterano'?s.kind:'',auto:s.auto!==false,seen:strings(s.seen),skips:Number.isInteger(s.skips)&&s.skips>0?s.skips:0,
      nudges:Number.isInteger(s.nudges)&&s.nudges>0?s.nudges:0,nudgeDay:day(s.nudgeDay),since:day(s.since),hello:s.hello===true,begun:s.begun===true,told:s.told===true,due:strings(s.due).filter(chapterOf)};
  };
  const daysBetween=(from,to)=>Math.round((Date.parse(to+'T12:00:00Z')-Date.parse(from+'T12:00:00Z'))/86400000);
  const pendingOf=paid=>CHAPTERS.filter(one=>!paid.includes(one.id)).map(one=>one.id);
  function nudgeDue(state,today){
    const from=state.nudgeDay||state.since;
    return state.nudges<RULES.gaps.length&&!!from&&daysBetween(from,today)>=RULES.gaps[state.nudges];
  }
  // context: ready (se sabe si hay cuenta y qué está cobrado), hidden, round (ronda o reloj en marcha), over (algo abierto
  // encima), typing, quiet (ms con la pantalla quieta), place ('portada', 'armario'…), entered (ms desde que se entró en ese
  // sitio), touched (ya ha tocado algo en él), wants (capítulo de lo que el jugador
  // acaba de tocar: se le enseña antes de abrirlo), invited (llegó con una invitación que aún no ha atendido), paid,
  // today, shown (capítulos que han salido solos en esta visita), last (hora de la última aparición).
  // played = ya ha jugado alguna vez a lo que acaba de tocar: no se le explica ni se le retrasa la partida.
  // Lo que pide el jugador no espera a los topes (30 s y tres por visita): si no, un novato entraba al reto sin saber qué es
  // 1×. Solo si acaba de saltarse uno se le deja en paz: se abre lo que ha tocado y el 1× se lo cuenta el resultado (app.js).
  // Devuelve {type:'chapter', id}, {type:'card', card:'nuevo'|'vuelta'|'silencio'} o null.
  const calm=(c,quiet=RULES.quiet)=>!!c.ready&&!c.hidden&&!c.round&&!c.over&&!c.typing&&c.quiet>=quiet;
  const hushed=state=>!state.auto&&state.skips>=RULES.skips&&!state.told;
  function decide(state,now,context){
    const c={paid:[],shown:0,last:0,quiet:0,entered:0,touched:false,...context},section=!c.wants&&c.place!=='portada';
    if(!calm(c,c.wants?0:section?RULES.enter:RULES.quiet)||c.wants&&c.played)return null;
    // Quien llega con una invitación mira primero la suya: hasta volver a la portada no sale nada por su cuenta.
    if(c.invited&&!c.wants)return null;
    if(section&&(c.touched||c.entered>RULES.late))return null;
    // Tras el segundo salto seguido, se avisa una vez de que ya no saldrá sola: en la portada, nunca encima de un juego.
    if(!state.auto)return hushed(state)&&c.place==='portada'&&!c.wants?{type:'card',card:'silencio'}:null;
    if(c.last&&now-c.last<RULES.between&&(!c.wants||state.skips))return null;
    const pending=pendingOf(c.paid);if(!pending.length)return null;
    if(state.kind==='veterano')return c.place==='portada'&&!c.wants&&!state.hello?{type:'card',card:'nuevo'}:null;
    if(state.kind!=='nuevo')return null;
    const fresh=id=>pending.includes(id)&&!state.seen.includes(id)&&!state.due.includes(id)&&(c.wants||c.shown<RULES.perVisit)?{type:'chapter',id}:null;
    if(c.wants)return fresh(c.wants);
    if(c.place==='portada'){
      return fresh('bienvenida')||(nudgeDue(state,c.today)?{type:'card',card:'vuelta'}:null);
    }
    const chapter=CHAPTERS.find(one=>one.place===c.place&&!one.own);
    return chapter?fresh(chapter.id):null;
  }
  // Lo que cambia en el estado con cada cosa que pasa.
  const after={
    // begun = en este navegador ya se ha enseñado algún capítulo, saliera solo o abierto desde el panel.
    begun:state=>({...state,begun:true}),
    shown:(state,id)=>({...state,seen:strings([...state.seen,id])}),
    // Solo cuentan los que han salido solos: abrir y cerrar uno desde el panel no es una molestia.
    skipped(state,auto){const skips=auto?state.skips+1:state.skips;return skips>=RULES.skips?{...state,skips,auto:false}:{...state,skips}},
    finished:state=>({...state,skips:0}),
    card:(state,card,today)=>card==='silencio'?{...state,told:true}:card==='nuevo'?{...state,hello:true}:{...state,nudges:state.nudges+1,nudgeDay:today},
    turn:(state,on)=>({...state,auto:on,skips:0}),
    due:(state,id)=>({...state,due:strings([...state.due,id])}),
    collected:(state,id)=>({...state,due:state.due.filter(one=>one!==id)}),
    // Ha llegado el progreso de una cuenta: si ya había jugado y no ha cobrado nada de la guía, no es alguien nuevo. Salvo
    // que la guía ya haya empezado en este navegador: quien cierra sesión y vuelve a entrar sigue como estaba.
    entered:(state,{xp=0,days=0,paid=[]})=>state.kind==='nuevo'&&!state.begun&&!state.seen.length&&!state.skips&&!paid.length&&(xp>0||days>0)?{...state,kind:'veterano'}:state
  };
  // Si con este estado aún puede salir algo solo sin que el jugador toque nada. Si no, la guía no deja ningún reloj en marcha.
  function waiting(state,{paid=[],today,shown=0}){
    if(!state.auto)return hushed(state);
    const pending=pendingOf(paid);if(!pending.length)return false;
    if(!state.kind)return true;
    if(state.kind==='veterano')return !state.hello;
    if(nudgeDue(state,today))return true;
    return shown<RULES.perVisit&&CHAPTERS.some(one=>!one.own&&!['reto','juegos'].includes(one.id)&&pending.includes(one.id)&&!state.seen.includes(one.id)&&!state.due.includes(one.id));
  }
  // Si alguna cuenta atrás de round-timer.js (`faraday:relojes`) sigue viva. Una pausa solo cuenta hasta que se agota su
  // margen (60 s en total) y lo que quedaba: la que se dejó abierta al cerrar la pestaña no bloquea nada días después.
  const PAUSE=60000;
  const ticking=(clocks,now)=>Object.values(clocks&&typeof clocks==='object'?clocks:{}).some(one=>{
    if(!one||typeof one!=='object')return false;
    return (one.since!=null?one.since+Math.max(0,PAUSE-(one.held||0))+(one.left||0):one.end)>now;
  });
  // Quién paga un capítulo: el servidor con la cuenta enlazada, este navegador sin cuenta, o nadie todavía ('luego') si hay
  // cuenta y aún no se ha podido enlazar.
  const payer=({linked,account,owner})=>linked?'servidor':account||owner?'luego':'navegador';
  // Cobra los capítulos de uno en uno. Cada uno queda apuntado como pendiente (`due`) antes de nada: si se termina otro
  // mientras tanto, espera su turno, y si algo falla se recoge desde el panel o al volver a conectar.
  function collector({pay,read,write,done}){
    let busy=false;const queue=[];
    return {busy:()=>busy,async add(id,origin){
      write(after.due(read(),id));if(!queue.some(one=>one.id===id))queue.push({id,origin});
      if(busy)return;busy=true;
      try{while(queue.length){
        const job=queue[0];let result=null;try{result=await pay(job.id,job.origin)}catch{}
        if(!result)break;
        queue.shift();write(after.collected(read(),job.id));done(result,job);
      }}finally{queue.length=0;busy=false}
    }};
  }
  window.Guia={CHAPTERS,PRIZES,CHEST,RULES,clean,decide,after,pendingOf,waiting,ticking,payer,collector};
  if(typeof document==='undefined')return;

  // ---------- Pantalla
  const KEY='casi-casi:guia',$id=id=>document.getElementById(id),P=()=>window.Progress;
  const whole=new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:0,useGrouping:'always'}),int=n=>whole.format(n);
  const COIN=t('<span class="coin" aria-hidden="true">≈</span><span class="sr-only"> faradios</span>');
  const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}),today=()=>dayFormat.format(new Date());
  const wait=ms=>new Promise(done=>setTimeout(done,ms));
  const svg=(path,width=2)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  const BOLT='<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M13.6 2 4.8 13.4h5.9L9.4 22l9.2-12h-6.2z"/></svg>';
  const ART={nota:'<b>1×</b>',calculadora:svg('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01"/>'),
    pista:svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3Z"/>'),cofre:svg('<path d="M4 11V8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v3M3 11h18v9H3zM12 11v4"/>'),guia:BOLT};
  let memory=null;
  const read=()=>{if(memory)return memory;let raw=null;try{raw=JSON.parse(localStorage.getItem(KEY))}catch{}return memory=clean(raw)};
  const write=state=>{memory=state;try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}};
  // Otra pestaña ha cambiado el estado: se vuelve a leer.
  addEventListener('storage',event=>{if(event.key===KEY)memory=null});
  const paid=()=>P()?.guide?.()?.paid||[];
  const seen=node=>!!node?.isConnected&&node.getClientRects().length>0&&getComputedStyle(node).visibility==='visible';
  // spoken = el último aviso de la guía: se retira si cambia la pantalla mientras se lee.
  let spoken='';
  const toast=text=>{spoken=text;window.showToast?.(text,3600)};
  const unsay=()=>{const node=$id('toast');if(spoken&&node?.textContent===spoken)node.classList.remove('show');spoken=''};
  // Ante cualquier error, la guía se cierra entera.
  const safe=run=>(...args)=>{
    const fail=error=>{console.warn('Guía:',error);try{shut(false)}catch{}try{panel?.close()}catch{}hideCard()};
    try{const result=run(...args);return result?.catch?result.catch(fail):result}catch(error){fail(error)}
  };

  // Dónde está el jugador. null = en un sitio donde la guía no sale sola.
  const SHELLS=['plus-page','market-shell','profile-shell','circuit-shell','league-shell','community-shell','duel-shell','game-shell'];
  const shellOpen=id=>{const node=id==='plus-page'?document.querySelector('.plus-page'):$id(id);return !!node&&!node.hidden};
  const dialogs=()=>[...document.querySelectorAll('dialog[open]')].filter(one=>!one.classList.contains('guia'));
  function place(){
    const open=dialogs(),top=SHELLS.find(shellOpen);
    if(open.length)return open.length===1&&open[0].id==='social-drawer'&&seen($id('social-friends'))?'amigos':null;
    if(!top)return 'portada';
    const shell=$id(top);if(!shell||shell.querySelector('.duel-invite'))return null;
    if(top==='profile-shell'){const tab=shell.querySelector('.profile-tabs [aria-selected=true]')?.dataset.tab;return tab==='armario'&&seen(shell.querySelector('.profile-items'))||tab==='misiones'?tab:null}
    if(top==='duel-shell')return shell.dataset.screen==='lobby'&&seen(shell.querySelector('.lobby-play'))?'duelos':null;
    if(top==='league-shell')return shell.dataset.screen==='lobby'&&seen($id('league-create'))?'amigos':null;
    if(top==='circuit-shell')return shell.dataset.screen==='main'&&seen(shell.querySelector('.league-share'))?'amigos':null;
    return top==='market-shell'?'mercado':null;
  }
  // Una cuenta atrás abierta (round-timer.js), aunque su pantalla esté cerrada: el tiempo es del jugador.
  function clockRunning(){
    try{return ticking(JSON.parse(localStorage.getItem('faraday:relojes')),Date.now())}catch{return false}
  }
  const OVER='.chest-stage,.medal-stage,.medal-banner,.pase-reveal,.lightbox,.duel-versus:not([hidden]),#market-sheet:not([hidden]),.cdock.is-open,.toast.show,.menu-open .menu-drawer';
  const typing=()=>!!document.activeElement?.matches?.('input:not([type=button],[type=checkbox],[type=radio]),textarea,select,[contenteditable=true]');
  // Con qué enlace se llegó. Otros archivos limpian la dirección al cargar, así que se mira la original.
  let invited=(()=>{try{const url=new URL(performance.getEntriesByType('navigation')[0]?.name||location.href);
    return ['duelo','liga','de','intercambio','vitrina'].some(key=>url.searchParams.has(key))||/amig|invit/i.test(url.hash+location.hash)}catch{return false}})();
  addEventListener('hashchange',()=>{if(/amig|invit/i.test(location.hash)){invited=true;away=false}});
  let away=false,shown=0,last=0,quietFrom=Date.now(),screen='';
  const disturb=()=>{quietFrom=Date.now()};
  for(const name of ['pointerdown','keydown','scroll','wheel'])addEventListener(name,disturb,{capture:true,passive:true});
  // El sitio en el que está el jugador, desde cuándo y si ya ha tocado algo en él (solo cuenta lo que hace él: al abrirse,
  // una pantalla también se desplaza sola). arrive devuelve si acaba de cambiar.
  let spotNow='',enteredAt=0,touched=false;
  const arrive=here=>{if(here===spotNow)return false;spotNow=here;enteredAt=Date.now();touched=false;return true};
  for(const name of ['pointerdown','keydown','wheel'])addEventListener(name,()=>{if(touched&&spotNow===place())return;arrive(place());touched=true},{capture:true,passive:true});
  // El recuadro del foco solo se enseña a quien maneja la web con el teclado.
  let keyboard=false;
  for(const name of ['pointerdown','keydown'])addEventListener(name,()=>{keyboard=name==='keydown';box?.classList.toggle('con-teclado',keyboard)},{capture:true,passive:true});
  function context(extra={}){
    const account=typeof currentAccount!=='undefined'&&!!currentAccount;
    return {ready:known&&!!P()?.guide&&(!account||P().linked())&&P().guide()!==null,hidden:document.hidden,round:clockRunning(),over:!!document.querySelector(OVER),typing:typing(),
      quiet:Date.now()-quietFrom,place:place(),entered:Date.now()-enteredAt,touched,invited,paid:paid(),today:today(),shown,last,...extra};
  }

  // ---------- Un capítulo en marcha
  let box=null,run=null;
  function build(){
    if(box)return box;
    box=document.createElement('dialog');box.className='guia guia-capa';box.setAttribute('aria-labelledby','guia-nombre');box.setAttribute('aria-describedby','guia-texto');
    box.innerHTML=`<div class="guia-foco" aria-hidden="true"></div><section class="guia-aviso">
<header><p class="guia-nombre"><span class="guia-rayo" aria-hidden="true">${BOLT}</span><b id="guia-nombre"></b><span id="guia-cuenta"></span></p><button type="button" class="guia-saltar" data-guia="saltar">${t('Saltar')}</button></header>
<div class="guia-cuerpo" aria-live="polite" aria-atomic="true"><span class="guia-dibujo" aria-hidden="true" hidden></span><p id="guia-texto"></p></div>
<footer><button type="button" class="guia-atras" data-guia="atras">${t('Atrás')}</button><button type="button" class="guia-seguir" data-guia="seguir"></button></footer><i class="guia-punta" aria-hidden="true"></i></section>`;
    document.body.append(box);
    box.addEventListener('click',safe(event=>{
      const what=event.target.closest('[data-guia]')?.dataset.guia;
      if(what==='saltar')skip();else if(what==='atras')go(-1);else if(what==='seguir')go(1);
      else if(run&&!event.target.closest('.guia-aviso'))through(event);
    }));
    // «Atrás» del móvil o Escape sin pasar por el teclado.
    box.addEventListener('cancel',safe(event=>{event.preventDefault();skip()}));
    // Lo de debajo no se mueve mientras se señala.
    for(const name of ['wheel','touchmove'])box.addEventListener(name,event=>event.preventDefault(),{passive:false});
    return box;
  }
  // En window y en captura: Escape es de la guía antes que de la pantalla de debajo.
  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||!(run||panel?.open))return;
    event.preventDefault();event.stopImmediatePropagation();safe(()=>run?skip():panel.close())();
  },true);
  // Tocar lo señalado lo abre de verdad: la guía se aparta, sin contar como salto. Se decide qué botón es antes de cerrar,
  // porque al cerrar la página vuelve a su sitio y en ese punto ya hay otra cosa. Donde no hay nada que abrir, no pasa nada.
  const PRESS='a[href],button,[role=button],[role=tab],select,summary,label,input';
  function through({clientX:x,clientY:y}){
    const r=run.rect,node=run.node;if(!r||!node||x<r.left||x>r.right||y<r.top||y>r.bottom)return;
    const under=one=>{const b=one.getBoundingClientRect();return !one.disabled&&seen(one)&&x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom};
    const button=[...node.querySelectorAll(PRESS)].filter(under).at(-1)||node.closest(PRESS);
    if(!button||button.disabled)return;
    const reading=run.chapter.id;shut();
    if(button.matches('select')){button.focus();try{button.showPicker?.()}catch{}}else if(!teach(button,reading))button.click();
  }
  function targetOf(step){
    if(!step.target)return null;
    const open=dialogs().at(-1),top=SHELLS.find(shellOpen),root=open||(top?top==='plus-page'?null:$id(top):document.querySelector('.home-screen'));
    return root?[...root.querySelectorAll(step.target)].find(node=>seen(node)&&!node.closest('[inert]'))||null:null;
  }
  // Hasta dónde llegan las barras fijas de arriba (la cabecera, el probador y los apartados del armario) que taparían un nodo.
  const BARS='.home-header,.game-bar,.wardrobe-slots,.profile-card,.social-head';
  function headOver(node){
    const r=node.getBoundingClientRect();
    return Math.max(0,...[...document.querySelectorAll(BARS)].filter(one=>seen(one)&&!one.contains(node)&&!node.contains(one)&&/sticky|fixed/.test(getComputedStyle(one).position))
      .map(one=>one.getBoundingClientRect()).filter(one=>one.left<r.right&&one.right>r.left&&one.top<innerHeight/2).map(one=>one.bottom));
  }
  // La parte de un nodo que se ve de verdad, con un margen, o null si casi no se ve.
  const PAD=6,GAP=16,EDGE=12;
  function visible(node){
    const r=node.getBoundingClientRect(),W=innerWidth,H=innerHeight,head=headOver(node);
    if(r.bottom>head&&Math.min(r.bottom,H)-Math.max(r.top,head)<Math.min(r.height*.6,H*.4)||r.bottom<=head)return null;
    const one={left:Math.max(4,r.left-PAD),top:Math.max(4,head&&head+2,r.top-PAD),right:Math.min(W-4,r.right+PAD),bottom:Math.min(H-4,r.bottom+PAD)};
    return one.right-one.left>8&&one.bottom-one.top>8?one:null;
  }
  // Dónde cabe el aviso sin tapar lo señalado: debajo, encima o a un lado. null si no cabe en ninguno.
  function spot(r,w,h){
    const W=innerWidth,H=innerHeight,midX=(r.left+r.right)/2,midY=(r.top+r.bottom)/2,x=Math.max(EDGE,Math.min(W-w-EDGE,midX-w/2)),y=Math.max(EDGE,Math.min(H-h-EDGE,midY-h/2));
    if(r.bottom+GAP+h<=H-EDGE)return {x,y:r.bottom+GAP,side:'abajo'};
    if(r.top-GAP-h>=EDGE)return {x,y:r.top-GAP-h,side:'arriba'};
    if(r.right+GAP+w<=W-EDGE)return {x:r.right+GAP,y,side:'derecha'};
    if(r.left-GAP-w>=EDGE)return {x:r.left-GAP-w,y,side:'izquierda'};
    return null;
  }
  const fits=node=>{const r=visible(node),card=box.querySelector('.guia-aviso');return !!r&&!!spot(r,card.offsetWidth,card.offsetHeight)};
  // then = lo que el jugador iba a hacer; first = el juego que ha tocado, cuyo aviso va primero.
  function start(id,{auto=false,then=null,first=''}={}){
    const chapter=chapterOf(id);if(!chapter||run)return false;
    hideCard();unsay();ground();if(panel?.open)panel.close();build();
    const steps=[...chapter.steps].sort((a,b)=>(b.game===first&&!!first)-(a.game===first&&!!first));
    const from=document.activeElement;
    run={chapter,steps,index:-1,auto,then,node:null,rect:null,scrolls:new Map(),from:from instanceof HTMLElement&&from!==document.body?from:null,timer:0,key:''};
    write(after.begun(read()));if(auto){write(after.shown(read(),id));shown++;last=Date.now()}
    box.classList.toggle('con-teclado',keyboard);box.showModal();go(1);
    if(run)run.timer=setInterval(safe(follow),200);
    return true;
  }
  function go(way){
    if(!run)return;
    let index=run.index+way;
    // Lo que no está en pantalla y se puede saltar, se salta.
    while(run.steps[index]?.optional&&!targetOf(run.steps[index]))index+=way;
    if(index<0)return;
    if(index>=run.steps.length){finish();return}
    run.index=index;paint();
  }
  function paint(){
    const {chapter,steps,index}=run,step=steps[index],repeat=paid().includes(chapter.id),lastOne=!steps.slice(index+1).some(one=>!one.optional||targetOf(one));
    const shownSteps=steps.filter((one,i)=>i===index||!one.optional||targetOf(one));
    $id('guia-nombre').textContent=chapter.name;$id('guia-cuenta').textContent=t`${shownSteps.indexOf(step)+1} de ${shownSteps.length}`;
    $id('guia-texto').textContent=step.text;
    // El signo de la moneda, tras decir «faradios», no se lee.
    if(step.text.includes('≈'))$id('guia-texto').innerHTML=step.text.replace('≈','<span aria-hidden="true">≈</span>');
    const art=box.querySelector('.guia-dibujo');art.hidden=!step.art;art.innerHTML=ART[step.art]||'';
    const back=box.querySelector('.guia-atras'),next=box.querySelector('.guia-seguir');
    back.textContent=t('Atrás');back.disabled=shownSteps[0]===step;box.querySelector('.guia-saltar').hidden=false;
    next.innerHTML=!lastOne?t('Siguiente'):repeat?t('Terminar'):t`Recoger ${PRIZES[chapter.id]} ${COIN}`;next.classList.toggle('is-premio',lastOne&&!repeat);
    run.node=targetOf(step);
    if(run.node&&!bring(run.node)&&step.small){const less=targetOf({target:step.small});if(less&&bring(less))run.node=less}
    locate();
    // Vuelve a entrar con un movimiento corto (guia.css).
    for(const one of [box.querySelector('.guia-foco'),box.querySelector('.guia-aviso')]){one.classList.remove('entra');void one.offsetWidth;one.classList.add('entra')}
    next.focus({preventScroll:true});
  }
  // Lleva lo señalado a donde se vea entero con el aviso al lado, y recuerda dónde estaba cada desplazamiento para dejarlo
  // igual al acabar. Devuelve si lo ha conseguido.
  function bring(node){
    for(let up=node.parentElement;up;up=up.parentElement)if(!run.scrolls.has(up)&&(up.scrollHeight>up.clientHeight||up.scrollWidth>up.clientWidth))run.scrolls.set(up,[up.scrollLeft,up.scrollTop]);
    if(fits(node)&&node.getBoundingClientRect().bottom<=innerHeight-8&&node.getBoundingClientRect().left>=0&&node.getBoundingClientRect().right<=innerWidth)return true;
    node.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    if(fits(node))return true;
    // Al centro no cabe con el aviso al lado, o lo tapa una barra fija: se sube hasta justo debajo de ella.
    for(let i=0;i<2;i++){
      const off=node.getBoundingClientRect().top-headOver(node)-PAD-4;
      let up=node.parentElement;while(up&&!(up.scrollHeight>up.clientHeight&&/auto|scroll/.test(getComputedStyle(up).overflowY)))up=up.parentElement;
      (up||document.scrollingElement).scrollBy({top:off,behavior:'instant'});
    }
    return fits(node);
  }
  // Coloca el foco y el aviso. Si lo señalado no se ve o el aviso lo taparía, el aviso va centrado y sin foco.
  function locate(){
    const focus=box.querySelector('.guia-foco'),card=box.querySelector('.guia-aviso'),tip=box.querySelector('.guia-punta'),w=card.offsetWidth,h=card.offsetHeight;
    let r=run.node?visible(run.node):null;const at=r&&spot(r,w,h);if(!at)r=null;
    run.rect=r;box.classList.toggle('is-suelto',!r);card.dataset.lado=at?.side||'';tip.hidden=!r;
    if(!r){card.style.transform=`translate(${Math.round((innerWidth-w)/2)}px,${Math.round((innerHeight-h)/2)}px)`;return}
    focus.style.transform=`translate(${r.left}px,${r.top}px)`;focus.style.width=r.right-r.left+'px';focus.style.height=r.bottom-r.top+'px';
    focus.style.borderRadius=Math.min(40,(parseFloat(getComputedStyle(run.node).borderTopLeftRadius)||8)+6)+'px';
    card.style.transform=`translate(${Math.round(at.x)}px,${Math.round(at.y)}px)`;
    if(at.side==='abajo'||at.side==='arriba'){tip.style.left=Math.max(22,Math.min(w-22,(r.left+r.right)/2-at.x))+'px';tip.style.top=''}
    else{tip.style.top=Math.max(22,Math.min(h-22,(r.top+r.bottom)/2-at.y))+'px';tip.style.left=''}
  }
  // La pantalla de debajo puede redibujarse o moverse: el foco va detrás. Si lo señalado desaparece, el aviso se queda centrado.
  function follow(){
    if(!run||run.finale)return;
    if(!box.open){shut();return}
    if(!run.node||!seen(run.node))run.node=targetOf(run.steps[run.index]);
    const r=run.node?.getBoundingClientRect(),key=r?[r.left,r.top,r.width,r.height,innerWidth,innerHeight].map(Math.round).join():innerWidth+'x'+innerHeight;
    if(key!==run.key){run.key=key;locate()}
  }
  addEventListener('resize',()=>{if(run)safe(locate)()});
  // Cierra el aviso y deja todo como estaba.
  function shut(focus=true){
    const was=run;run=null;if(was)clearInterval(was.timer);
    if(box?.open)box.close();if(!was)return;
    for(const [node,[left,top]] of was.scrolls)if(node.isConnected)node.scrollTo({left,top,behavior:'instant'});
    if(focus&&was.from&&seen(was.from))was.from.focus({preventScroll:true});
    last=Date.now();disturb();
  }
  function skip(){
    const {auto,then,finale}=run;shut();
    if(finale)return;
    write(after.skipped(read(),auto));
    if(then)then();
    wake();
  }
  function finish(){
    const {chapter,then}=run,origin=box.querySelector('.guia-seguir').getBoundingClientRect();
    shut();write(after.finished(read()));
    if(then)then();
    if(!paid().includes(chapter.id))collect(chapter.id,origin);
    wake();
  }

  // ---------- Cobrar
  // crown = el cofre final está ganado y falta enseñarlo.
  let crown=false;
  const till=collector({pay:(id,origin)=>P().payGuide(id,origin),read,write,done:safe(celebrate)});
  const collect=(id,origin)=>till.add(id,origin).then(()=>{refresh();wake()});
  // Lo terminado que no se pudo cobrar se cobra al enlazar la cuenta.
  function settle(){
    for(const id of read().due)if(paid().includes(id))write(after.collected(read(),id));else collect(id,$id('guia-boton').getBoundingClientRect());
  }
  function celebrate(result,{origin}){
    refresh();
    const left=pendingOf(paid()).length,pill={portada:'#home-profile .home-profile-text>span',mercado:'#market-coins'}[place()];
    const stop=result.stop||(result.amount&&pill?fly(pill,origin,result.amount):null);
    // Dura lo que el vuelo más largo y su «+N».
    if(stop){ground();const one=flight={stop,place:place()};setTimeout(()=>{if(flight===one)flight=null},3500);keep()}
    const text=`${result.amount?`+${result.amount} ≈ · `:''}${left===1?t('Te queda 1 capítulo'):left?t`Te quedan ${left} capítulos`:t('¡Guía completa!')}`;
    // Nunca encima de una partida: el botón ya decía cuánto era, y el saldo y el panel lo enseñan.
    if(!clockRunning()&&place())toast(text);
    if(result.chest)crown=true;
  }
  // flight = las monedas de la guía que están en el aire; ground las quita al empezar una ronda o cambiar de pantalla.
  let flight=null;
  function ground(){const one=flight;flight=null;one?.stop()}
  // En la portada y en el mercado, los faradios vuelan hasta el saldo de la cabecera. En el perfil lo hace progress.js.
  function fly(selector,origin,amount){
    const pill=document.querySelector(selector),end=P().coins();if(!pill||!window.CoinFly)return null;
    // En el mercado el número va dentro de .mk-coins, con lo apartado al lado; al acabar repinta él su saldo y lo que lee VoiceOver.
    const count=n=>{const pill=document.querySelector(selector),text=(pill?.querySelector('.mk-coins')||pill)?.firstChild;if(text?.nodeType===3)text.nodeValue=int(n)+' '};
    return CoinFly.fly({from:origin,pill,start:end-amount,end,paint:count,done:()=>{count(P().coins());window.Market?.saldo?.()}});
  }
  // Solo lo llama el reloj de la guía, con la pantalla tranquila: nunca encima de una partida.
  function finale(){
    if(run||dialogs().length||!(P().chests()[CHEST]>0))return;
    build();const from=document.activeElement;
    run={finale:true,node:null,scrolls:new Map(),from:from instanceof HTMLElement&&from!==document.body?from:null,timer:0};
    $id('guia-nombre').textContent=t('Guía completa');$id('guia-cuenta').textContent='';$id('guia-texto').textContent=t('Ya conoces todo Faraday. Aquí tienes tu cofre Rayo.');
    const art=box.querySelector('.guia-dibujo'),back=box.querySelector('.guia-atras'),next=box.querySelector('.guia-seguir');
    art.hidden=false;art.innerHTML=ART.cofre;box.querySelector('.guia-saltar').hidden=true;
    back.disabled=false;back.textContent=t('Luego');next.textContent=t('Abrir cofre');next.classList.add('is-premio');
    box.showModal();locate();next.focus({preventScroll:true});
  }
  // Los botones del final no pasan avisos: abren el cofre o lo dejan para luego.
  const plain=go;go=way=>{if(!run?.finale)return plain(way);shut();if(way>0)P().openChest?.(CHEST)};

  // ---------- La tarjeta que no bloquea nada
  let note=null,noteTimer=0,notePlace='';
  const total=list=>list.reduce((sum,id)=>sum+PRIZES[id],0);
  function card(kind){
    hideCard();notePlace=place();
    const pending=pendingOf(paid());
    const text={nuevo:[t('Nuevo: guía con premios'),t`${total(pending)} ≈ y un cofre Rayo por conocer Faraday.`,t('Ver la guía'),t('Ahora no')],
      vuelta:[pending.length===1?t('Te queda 1 capítulo de la guía'):t`Te quedan ${pending.length} capítulos de la guía`,t`Aún hay ${total(pending)} ≈ y un cofre Rayo para ti.`,t('Seguir'),t('Ahora no')],
      silencio:[t('No te molesto más'),t('La guía sigue en el menú, con sus premios.'),t('Deshacer'),'']}[kind];
    note=document.createElement('section');note.className='guia-tarjeta';note.dataset.tipo=kind;note.setAttribute('role','status');
    note.innerHTML=`<span class="guia-rayo" aria-hidden="true">${BOLT}</span><p><b>${text[0]}</b><span>${text[1].replace(/(\d )≈/,'$1'+t('<span aria-hidden="true">≈</span><span class="sr-only"> faradios</span>'))}</span></p><div>${text[3]?`<button type="button" class="guia-atras" data-guia-tarjeta="no">${text[3]}</button>`:''}<button type="button" class="guia-seguir" data-guia-tarjeta="si">${text[2]}</button></div>`;
    note.addEventListener('click',safe(event=>{
      const what=event.target.closest('[data-guia-tarjeta]')?.dataset.guiaTarjeta;if(!what)return;
      hideCard();if(what!=='si'||clockRunning()||place()!==notePlace)return;
      if(kind==='silencio'){write(after.turn(read(),true));toast(t('Hecho: la guía te seguirá avisando.'))}
      else if(kind==='nuevo')openPanel();else begin(pending[0]);
    }));
    // Con un diálogo abierto, lo de fuera no se puede tocar: la tarjeta va dentro del de encima.
    (dialogs().at(-1)||document.body).append(note);
    // Se va sola, pero no mientras se lee con el ratón o el teclado encima.
    const arm=()=>{clearTimeout(noteTimer);noteTimer=setTimeout(()=>{if(note?.matches(':hover,:focus-within'))arm();else hideCard()},RULES.card)};arm();
  }
  function hideCard(){clearTimeout(noteTimer);note?.remove();note=null}

  // ---------- El panel «Guía»
  let panel=null,panelFrom=null;
  function openPanel(){
    if(run)return;
    hideCard();
    if(!panel){
      panel=document.createElement('dialog');panel.className='guia guia-panel';panel.setAttribute('aria-labelledby','guia-titulo');document.body.append(panel);
      panel.addEventListener('click',safe(event=>{
        const target=event.target.closest('[data-guia-abre],[data-guia-cobra],[data-guia-cierra]');
        if(event.target===panel||target&&'guiaCierra' in target.dataset){panel.close();return}
        if(target?.dataset.guiaAbre)begin(target.dataset.guiaAbre);
        if(target?.dataset.guiaCobra){const id=target.dataset.guiaCobra,origin=target.getBoundingClientRect();panel.close();collect(id,origin)}
      }));
      panel.addEventListener('change',safe(event=>{if(event.target.id==='guia-sola')write(after.turn(read(),event.target.checked))}));
      panel.addEventListener('close',()=>{disturb();if(!run&&panelFrom&&seen(panelFrom))panelFrom.focus({preventScroll:true})});
    }
    const from=document.activeElement;panelFrom=from instanceof HTMLElement&&from!==document.body?from:null;
    // El menú se cierra al abrir el panel, así que el foco vuelve a su botón.
    if(typeof menuOpen==='function'&&menuOpen()){toggleMenu(false);panelFrom=document.activeElement}
    paintPanel();panel.showModal();
  }
  function paintPanel(){
    const done=paid(),state=read(),count=CHAPTERS.length-pendingOf(done).length,all=count===CHAPTERS.length;
    panel.innerHTML=`<div class="guia-hoja"><header><h2 id="guia-titulo"><span class="guia-rayo" aria-hidden="true">${BOLT}</span>${t('Guía')}</h2><button type="button" class="game-back" data-guia-cierra aria-label="${t('Cerrar la guía')}"><i class="icon-x" aria-hidden="true"></i></button></header>
<div class="guia-avance"><p><b>${t`${count} de ${CHAPTERS.length}`}</b> ${all?t('Guía completa: cofre Rayo conseguido'):t('Al completarla, un cofre Rayo')}</p><span class="guia-cofre${all?' is-hecho':''}" aria-hidden="true">${ART.cofre}</span><div class="guia-barra" role="img" aria-label="${t`${count} de ${CHAPTERS.length} capítulos`}"><i style="transform:scaleX(${count/CHAPTERS.length})"></i></div></div>
<ul>${CHAPTERS.map(({id,name,note})=>{const ok=done.includes(id),due=!ok&&state.due.includes(id);
      return `<li><button type="button" class="guia-fila${ok?' is-hecho':''}" data-guia-${due?'cobra':'abre'}="${id}"><span class="guia-marca" aria-hidden="true">${ok?'✓':''}</span><span class="guia-que"><b>${name}</b><small>${note}</small></span><span class="guia-premio">${ok?t('Repetir'):due?t`Recoger ${PRIZES[id]} ${COIN}`:`+${PRIZES[id]} ${COIN}`}</span></button></li>`}).join('')}</ul>
<label class="guia-sola"><span><b>${t('Que salga sola')}</b><small>${t('La primera vez que entras en cada sitio')}</small></span><input type="checkbox" role="switch" id="guia-sola"${state.auto?' checked':''}></label></div>`;
  }
  // Empieza un capítulo desde el panel o la tarjeta: lleva a su sitio y espera a que esté.
  const OPEN={armario:()=>P().open('armario'),misiones:()=>P().open('misiones'),duelos:()=>document.querySelector('[data-open-duel]').click(),
    amigos:()=>document.querySelector('[data-open-social]').click(),portada:()=>{if(shellOpen('market-shell'))$id('market-close')?.click();return typeof goHome==='function'?goHome():null},mercado:()=>document.querySelector('[data-open-market]').click()};
  let opening=false;
  async function begin(id){
    const chapter=chapterOf(id);if(opening||run||!chapter)return;
    // Con una ronda en marcha no se saca a nadie de su partida.
    if(clockRunning()&&!place()){window.showToast?.(t('Termina antes la ronda: la guía te espera.'));return}
    opening=true;
    try{
      if(panel?.open)panel.close();
      if(place()!==chapter.place){
        if(shellOpen('game-shell')&&typeof closeGame==='function'){closeGame();for(let i=0;i<20&&shellOpen('game-shell');i++)await wait(50)}
        // De una pantalla a otra se pasa por la portada: si no, una se queda abierta encima de la otra.
        if(!['portada','armario','misiones'].includes(chapter.place)&&place()!=='portada')await OPEN.portada();
        await OPEN[chapter.place]?.();
        for(let i=0;i<(chapter.place==='portada'?15:50)&&place()!==chapter.place;i++)await wait(100);
        // No se puede empezar desde aquí: queda a la vista en el panel.
        if(place()!==chapter.place){openPanel();window.showToast?.(t('Ahora no se puede abrir. Prueba desde la portada.'));return}
        // La pantalla entra con un movimiento corto y termina de pintarse.
        await wait(400);
      }
      if(id==='mercado'){for(let i=0;i<20&&!document.querySelector('.mk-sec');i++)await wait(100);if(document.querySelector('.mk-intro')){marketSeen=true;return}}
      start(id);
    }finally{opening=false}
  }

  // ---------- El mercado: ver su bienvenida cuenta como el capítulo
  let marketSeen=false;
  function market(now){
    if(paid().includes('mercado')){marketSeen=false;return}
    if(now==='mercado'){if(seen(document.querySelector('.mk-intro')))marketSeen=true}
    // Se va del mercado con la bienvenida leída.
    else if(marketSeen&&now==='portada'&&!clockRunning()){marketSeen=false;collect('mercado',$id('guia-boton').getBoundingClientRect())}
  }
  document.addEventListener('click',safe(event=>{
    const button=event.target.closest('[data-intro-ok]');if(!button||paid().includes('mercado'))return;
    marketSeen=false;collect('mercado',button.getBoundingClientRect());
  }),true);

  // ---------- Lo que el jugador va a hacer: el capítulo de un juego con reloj sale antes de abrirlo, nunca con él en marcha
  const WANTS=[['[data-play],#menu-today','reto',''],['[data-open-trends]','juegos','trends'],['[data-open-ascension]','juegos','ascension'],['[data-open-archivo-vivo]','juegos','archivo']];
  let letting=false;
  // Enseña el capítulo de lo que se ha tocado, si toca, y luego lo abre. Devuelve si lo ha hecho. reading = el que ya se leía.
  function teach(target,reading){
    const hit=WANTS.find(([selector])=>target.closest?.(selector));if(!hit||hit[1]===reading)return false;
    hideCard();unsay();ground();
    const [selector,id,first]=hit,button=target.closest(selector);
    // Un reto empezado o terminado ya no se explica; sin reto de hoy, el botón lleva al archivo.
    if(id==='reto'&&(typeof currentDay==='undefined'||!currentDay||getGuesses(currentDay).length))return false;
    const fromMenu=typeof menuOpen==='function'&&menuOpen(),played=!!P()?.played?.()[first||id],what=decide(read(),Date.now(),context({wants:id,played,...(fromMenu?{over:false}:{})}));
    // Si esta vez no toca (acaba de saltarse otro), los juegos ya no se explican solos: podría haber una partida a medias.
    if(what?.type!=='chapter'){if(id==='juegos'&&!played&&read().kind==='nuevo')write(after.shown(read(),id));return false}
    if(place()!=='portada')return false;
    if(fromMenu)toggleMenu(false);
    return start(id,{auto:true,first,then:()=>{letting=true;try{button.click()}finally{letting=false}}});
  }
  window.addEventListener('click',event=>{
    if(letting||run||event.button||!event.isTrusted)return;
    if(safe(teach)(event.target)===true){event.preventDefault();event.stopImmediatePropagation()}
  },true);

  // ---------- El reloj de la guía. Solo anda mientras pueda salir algo (`waiting`) o haya algo a la vista que retirar; con
  // la guía completa, apagada o la pestaña oculta está parado y solo la despiertan los eventos (`wake`).
  let known=false,arrived=null,owed=true,loop=0,wakes=[];
  function keep(){
    const on=known&&!document.hidden&&(!!note||!!flight||crown||!!spoken||waiting(read(),{paid:paid(),today:today(),shown}));
    if(on&&!loop)loop=setInterval(tick,400);else if(!on&&loop){clearInterval(loop);loop=0}
  }
  // Tras un toque la pantalla tarda un poco en cambiar: se mira al momento y otra vez cuando ya está puesta.
  function wake(){for(const id of wakes)clearTimeout(id);wakes=[60,220,420,700].map(ms=>setTimeout(()=>tick(),ms))}
  const xp=()=>{const level=P()?.info?.();return level?(level.level-1)*100+level.done:0};
  function refresh(){
    const left=pendingOf(paid()).length,button=$id('guia-boton'),small=$id('guia-menu-nota');
    if(button&&button.dataset.left!==String(left)){button.dataset.left=left;button.classList.toggle('is-pendiente',left>0);button.setAttribute('aria-label',left===1?t('Guía: 1 capítulo pendiente con premio'):left?t`Guía: ${left} capítulos pendientes con premio`:t('Guía'))}
    if(small)small.textContent=left?t`${CHAPTERS.length-left} de ${CHAPTERS.length} · con premios`:t('Completa');
  }
  const tick=safe(()=>{try{look()}finally{keep()}});
  function look(){
    if(document.hidden||!known||!P()?.guide)return;
    const c=context();
    if(arrive(c.place)){c.entered=0;c.touched=false;setTimeout(()=>tick(),RULES.enter+30)}
    // Nada de la guía se queda encima de una ronda ni de otra pantalla.
    if(note&&(c.round||c.place!==notePlace))hideCard();
    if(flight&&(c.round&&!c.place||c.place!==flight.place))ground();
    if(spoken&&!$id('toast')?.classList.contains('show'))spoken='';
    if(spoken&&(c.round||!c.place))unsay();
    if(!c.ready)return;
    let state=read();
    // La primera vez se decide si ya jugaba. También es veterano quien entra aquí con una cuenta que ya tenía experiencia.
    if(!state.kind||!state.since){state={...state,kind:state.kind||(xp()>0?'veterano':'nuevo'),since:state.since||c.today};write(state)}
    if(arrived){state=after.entered(state,{xp:xp(),days:arrived.days,paid:c.paid});write(state);arrived=null}
    if(owed&&P().linked()){owed=false;if(state.due.length){settle();state=read()}}
    refresh();
    if(run||opening)return;
    const now=[c.place,c.over,c.round,c.typing].join();if(now!==screen){screen=now;disturb();c.quiet=0}
    // Atendida la invitación, la siguiente portada tranquila ya vale.
    if(c.place!=='portada')away=true;else if(away)invited=false;
    if(!c.over)market(c.place);
    if(note||panel?.open||till.busy())return;
    if(crown&&calm(c)&&['portada','armario','misiones','mercado'].includes(c.place)){crown=false;finale();return}
    const what=decide(state,Date.now(),c);if(!what)return;
    if(what.type==='chapter'){start(what.id,{auto:true});return}
    write(after.card(state,what.card,c.today));last=Date.now();card(what.card);
  }
  document.addEventListener('faraday:progreso',({detail})=>{owed=true;if(detail?.nueva)write(clean({})); // Cuenta nueva donde otra cerró sesión: la guía, desde el principio.
    if(detail?.arrived)arrived=detail;wake()});
  for(const name of ['faraday:guia','faraday:cuenta','visibilitychange'])document.addEventListener(name,()=>{if(name==='visibilitychange')keep();wake()});
  for(const name of ['click','keyup','popstate'])addEventListener(name,()=>{if(!paid().includes('mercado')&&seen(document.querySelector('.mk-intro')))marketSeen=true;wake()},true);
  document.addEventListener('click',event=>{if(event.target.closest('[data-open-guia]'))safe(openPanel)()});
  const begun=typeof playerReady!=='undefined'?playerReady:Promise.resolve();
  Promise.resolve(begun).catch(()=>{}).then(()=>{known=true;refresh();keep()});
  // knows: si ha terminado ese capítulo. Lo saltado no cuenta.
  // pantalla: con qué vara mide la guía si puede salir algo, para que momentos.js use la misma y no otra parecida.
  Object.assign(window.Guia,{open:safe(openPanel),start:safe(begin),knows:id=>paid().includes(id)||read().due.includes(id),
    pantalla:()=>({ronda:clockRunning(),encima:!!document.querySelector(OVER),escribe:typing(),quieta:Date.now()-quietFrom,ocupada:!!run||opening||!!flight||!!panel?.open||till.busy()})});
})();
