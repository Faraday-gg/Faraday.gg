// El final de Ascensión: la nota, las siete subidas, tus respuestas, la racha y la cuenta atrás. Los puntos, el puesto y las
// listas llegan del servidor; aquí solo se pintan. ascension.js llama a render() al terminar y cada vez que vuelve a cargar.
(()=>{
  const esc=value=>escapeHtml(String(value??''));
  const fmt=new Intl.NumberFormat('es-ES',{maximumFractionDigits:0,useGrouping:'always'}).format;
  const plural=(n,one,many)=>`${fmt(n)} ${n===1?one:many}`,points=n=>plural(n,'punto','puntos'),days=n=>plural(n,'día','días');
  // Hasta qué nota llega cada rango.
  const RANKS=[
    {to:150,name:'A ras de suelo',line:'El propulsor aún estaba frío. A la próxima, calienta antes.'},
    {to:250,name:'A vista de pájaro',line:'Ya ves los tejados desde arriba. Las palomas te saludan.'},
    {to:350,name:'En las nubes',line:'Por una vez, estar en las nubes es buena señal.'},
    {to:449,name:'Altura de crucero',line:'Ya puedes soltarte el cinturón: esto es volar.'},
    {to:Infinity,name:'En otra órbita',line:'Desde ahí arriba, los demás somos puntitos.'}
  ];
  const rank=score=>RANKS.find(one=>score<=one.to);
  // De menos a más. mark: el símbolo al compartir, uno por nivel.
  const TIERS={
    miss:{name:'Sin impulso',points:0,mark:'🥚'},
    common:{name:'Conocida',points:10,mark:'🐦'},
    seen:{name:'Muy vista',points:15,mark:'🦜'},
    familiar:{name:'Ingeniosa',points:30,mark:'🎈'},
    rare:{name:'Rara',points:60,mark:'✈️'},
    deep:{name:'Extraordinaria',points:85,mark:'🚀'},
    summit:{name:'De cumbre',points:100,mark:'🌙'},
    million:{name:'1 de un millón',points:100,mark:'⚡'}
  };
  const tierId=one=>!one.points?'miss':one.million||one.bonusHeight?'million':Object.keys(TIERS).findLast(id=>id!=='million'&&one.points>=TIERS[id].points);
  // Los mismos símbolos en pixel art, para que casen con el cielo del vuelo.
  const COLORS={w:'#f6f3ea',g:'#aab6c6',k:'#1d2238',n:'#a9805a',N:'#7a5233',o:'#f09a45',l:'#63b06a',L:'#3f8a55',r:'#e2604f',y:'#ffd257',b:'#4f8fd8'};
  const ART={
    miss:['...www...','..wwwww..','.wwwwwww.','.wwwwwww.','wwwwwwwww','wwggwwwww','wwwwwwggw','.wwwwggg.','..wgggg..'],
    common:['....nnn...','...nnknn..','...nnnnoo.','N..nnnww..','NN.nnnwww.','.NNNNnwww.','..NNNnww..','...nnnn...','....o.o...'],
    seen:['...lll...','..llkll..','..lllroo.','..llrrro.','.lllyy...','.Lllyyy..','.LLllyy..','.LLlll...','..Lll....','..bb.....','.bb......'],
    familiar:['..rryrr..','.rryyyrr.','rrryyyrrr','rrryyyrrr','rrryyyrrr','.rryyyrr.','..rryrr..','...g.g...','...NNN...','...NNN...'],
    rare:['.....gg.....','r....ggg....','rr....ggg...','rrwwwwwwwww.','wwwbwbwbwwww','.wwwwwwwwww.','.....ggg....','....ggg.....','....gg......'],
    deep:['....r....','...rrr...','...www...','..wwwww..','..wbbbw..','..wbbbw..','..wwwww..','.rwwwwwr.','rrwwwwwrr','r..yoy..r','....y....'],
    summit:['...yyyy...','..yyyy....','.yyyy.....','.yyy......','.yyy......','.yyyy.....','.yyyyy..y.','..yyyyyyy.','...yyyyy..'],
    million:['.....yyyy','....yyyy.','...yyyy..','..yyyy...','.yywwwyy.','...wwyy..','...yyy...','..yyy....','..yy.....','.yy......','.y.......']
  };
  function pixel(id){
    const rows=ART[id],w=rows[0].length,h=rows.length,runs={};
    rows.forEach((row,y)=>{for(const {0:run,index} of row.matchAll(/([^.])\1*/g))runs[run[0]]=(runs[run[0]]||'')+`M${index} ${y}h${run.length}v1h-${run.length}z`});
    return `<svg class="asf-pixel" width="${w*2}" height="${h*2}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${Object.entries(runs).map(([key,d])=>`<path fill="${COLORS[key]}" d="${d}"/>`).join('')}</svg>`;
  }

  // ── Compartir: tres líneas y el enlace aparte. Nunca lleva las respuestas ─────────────────────────────────────────────
  const shortDate=date=>new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
  const shareText=run=>[
    `Faraday · Ascensión · ${run.game?`práctica ${run.game} · `:''}${shortDate(run.date)}`,
    `${fmt(run.score)} de ${fmt(run.maxScore||700)} puntos`,
    run.results.map(one=>TIERS[tierId(one)].mark).join('')
  ].join('\n');

  // ── Trozos de la pantalla ────────────────────────────────────────────────────────────────────────────────────────────
  function standing(run){
    if(run.game)return '<div class="asf-standing"><strong>Un camino para practicar</strong><p>No cambia tu resultado de hoy ni la clasificación.</p></div>';
    if(!run.ranking)return '';
    const brief=window.AscensionChart?.brief(run.ranking);
    if(!brief)return '<div class="asf-standing"><strong>Has abierto camino</strong><p>Todavía no hay otras partidas terminadas para comparar. Vuelve más tarde para ver cómo quedas.</p></div>';
    return `<details class="asf-standing"><summary><strong>${brief.title}</strong><span>${brief.detail}</span></summary>${window.AscensionChart.render(run.ranking,run.score)}</details>`;
  }
  // La de «1 de un millón» sube medio kilómetro más que cualquier otra: el techo del dibujo es suyo.
  const rise=one=>tierId(one)==='million'?100:one.points*.8;
  const climbs=run=>`<div class="asf-climbs" role="img" aria-label="Tus ${run.results.length} subidas, en puntos: ${run.results.map(one=>one.points).join(', ')}">${run.results.map((one,i)=>
    `<span class="asf-climb" data-tier="${tierId(one)}" style="--rise:${rise(one)};--turn:${i}"><i></i><span>${pixel(tierId(one))}<b>${one.points}</b></span></span>`).join('')}</div>`;
  const popularLine=n=>!Number.isSafeInteger(n)||n<0?'':n===0?'Nadie más eligió esto':n===1?'Otra persona eligió esto':`Otras ${fmt(n)} personas eligieron esto`;
  const missed=one=>one.guess?`«${esc(one.guess)}»`:one.reason==='timeout'?'Sin tiempo':'Pregunta pasada';
  const answers=run=>`<h4>Tus ${run.results.length} respuestas</h4><p class="asf-hint">Toca una para ver todas las que valían.</p><ol class="asf-answers">${run.results.map((one,i)=>{
    const id=tierId(one),others=one.points?popularLine(run.popular?.rounds?.[i]):'';
    return `<li><button type="button" class="asf-answer" data-tier="${id}" data-final="list" data-round="${i}" aria-haspopup="dialog">
      <span class="asf-badge">${pixel(id)}</span>
      <span class="asf-what"><b>${one.points?esc(one.answer):missed(one)}</b><small><em>${one.points?esc(one.tier?.name||TIERS[id].name):one.guess?'No puntuó':TIERS.miss.name}</em>${others?`<span>${others}</span>`:''}</small></span>
      <strong>${one.points}<span class="ascension-sr"> ${one.points===1?'punto':'puntos'}</span></strong>
      <svg class="asf-go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></li>`}).join('')}</ol>`;

  // ── Racha y acompañantes. Cuenta la mejor racha: lo ganado no se pierde ─────────────────────────────────────────────
  const COMPANIONS=[[5,'Avión de papel'],[14,'Farolillo'],[30,'Cometa'],[60,'Satélite'],[100,'Dragón de nube']],CHOSEN='faraday:ascension:acompanante';
  const chosen=()=>{try{return localStorage.getItem(CHOSEN)||''}catch{return ''}};
  const whole=n=>Number.isSafeInteger(n)&&n>0?n:0;
  function streak(run){
    if(!run.streak)return '';
    const current=whole(run.streak.current),best=Math.max(current,whole(run.streak.best)),next=COMPANIONS.find(([need])=>need>best),mine=chosen();
    const won=current===best&&COMPANIONS.find(([need])=>need===current);
    const selected=COMPANIONS.find(([need])=>String(need)===mine&&need<=best);
    const lead=won?`<strong>Has ganado un acompañante: ${won[1]}.</strong> `:'';
    const goal=next?`Próximo acompañante: ${next[1]}. ${next[0]-current===1?'Te falta':'Te faltan'} ${days(next[0]-current)}.`:'Los cinco acompañantes ya son tuyos.';
    return `<h4>Racha de Ascensión</h4>
      <p class="asf-streak">${current?`<b>${fmt(current)}</b> ${current===1?'día':'días seguidos'}`:'Empieza con tu próxima Ascensión diaria.'}${best>current?`<small>Tu mejor racha: ${days(best)}</small>`:''}</p>
      ${next&&current?`<div class="asf-progress" aria-hidden="true"><i style="width:${Math.max(4,current/next[0]*100)}%"></i></div>`:''}
      <p class="asf-hint">${lead}${goal}</p>
      <ul class="asf-crew">${COMPANIONS.map(([need,name])=>need<=best
        ?`<li><button type="button" data-final="companion" data-companion="${need}" aria-pressed="${selected?.[0]===need}"><canvas width="48" height="48" aria-hidden="true"></canvas><b>${name}</b></button></li>`
        :`<li class="is-locked"><canvas width="48" height="48" data-companion="${need}" aria-hidden="true"></canvas><b>${name}</b><small>${days(need)}</small></li>`).join('')}</ul>
      ${best>=5?`<p class="asf-hint">${selected?`${selected[1]} vuela contigo. Tócalo otra vez para volar sin compañía.`:'Toca uno para que vuele contigo.'}</p>`:''}`;
  }
  function paintCrew(root){
    for(const canvas of root.querySelectorAll('.asf-crew canvas'))window.AscensionFlight?.companion?.(canvas.closest('[data-companion]').dataset.companion,canvas);
  }

  // ── Cuenta atrás, al minuto ──────────────────────────────────────────────────────────────────────────────────────────
  function countdown(run,now){
    const change=window.cambioDeDia?.(run.date);if(!change)return '';
    const left=change.fin-now,minutes=Math.ceil(left/60000),h=Math.floor(minutes/60),m=minutes%60;
    if(left<=0)return '<p><strong>Ya hay una Ascensión nueva</strong></p><button class="game-primary" type="button" data-final="fresh">Ir a la de hoy</button>';
    return `<p>Próxima Ascensión en <strong>${minutes<2?'un minuto':h?`${h} h${m?` ${m} min`:''}`:`${m} min`}</strong></p><small>Cambia a ${esc(change.hora)}</small>`;
  }

  // Lo que puede cambiar al volver a cargar va en trozos con nombre: así una recarga no cierra la lista ni mueve el foco.
  const parts=(run,now)=>({standing:standing(run),answers:answers(run),streak:streak(run),countdown:countdown(run,now)});
  const part=(name,html,tag='section')=>`<${tag} class="asf-part is-${name}" data-part="${name}">${html}</${tag}>`;
  function markup(run,now=run.now??Date.now()){
    const own=rank(run.score),piece=parts(run,now);
    return `<div class="ascension-card ascension-final">
      <section class="asf-first">
        <p class="ascension-eyebrow">${run.game?`Práctica ${run.game} completada`:`Tu Ascensión de hoy · ${shortDate(run.date)}`}</p>
        <div class="asf-grade">
          <div class="asf-score" id="asf-score"><b>${fmt(run.score)}</b><small>de ${fmt(run.maxScore||700)}<br>puntos</small></div>
          <div class="asf-rank"><h3 tabindex="-1" aria-describedby="asf-score asf-line">${own.name}</h3>
            <p class="asf-line" id="asf-line">${own.line}</p></div>
        </div>
        ${part('standing',piece.standing,'div')}
        ${climbs(run)}
        <button class="game-primary asf-share" type="button" data-final="share">Compartir</button>
        <p class="asf-status" role="status"></p>
      </section>
      ${part('answers',piece.answers)}${part('streak',piece.streak)}${part('countdown',piece.countdown)}
      <section class="asf-part"><h4>Sigue practicando</h4><div data-continue-slot="ascension"></div><div data-plus-slot="ascension"></div></section>
      <dialog class="asf-list" aria-labelledby="asf-list-title"></dialog></div>`;
  }

  // ── La lista completa de una pregunta ────────────────────────────────────────────────────────────────────────────────
  const plain=value=>String(value).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es');
  const close='<button class="ascension-icon-button" type="button" data-final="close" aria-label="Cerrar la lista"><i class="icon-x" aria-hidden="true"></i></button>';
  const listFrame=(result,round,body)=>`<header><p class="ascension-eyebrow">Pregunta ${round+1}</p>${close}<h3 id="asf-list-title" tabindex="-1">${esc(result.title)}</h3></header><div class="asf-list-body">${body}</div>`;
  function listMarkup(data,result,round=data.round){
    const own=result.points?result.answer:null,level=one=>one.points+(one.million?1:0),mine=data.answers.find(one=>one.name===own);
    const rarer=mine?data.answers.filter(one=>level(one)>level(mine)).length:0;
    const line=!mine?`Valían ${plural(data.answers.length,'respuesta','respuestas')}. ¿Cuál se te habría ocurrido?`:
      rarer?`Entre ${fmt(data.answers.length)} respuestas, había ${rarer===1?'una más rara':`${fmt(rarer)} más raras`} que la tuya.`:`Entre ${fmt(data.answers.length)} respuestas, ninguna más rara que la tuya.`;
    const groups=Object.keys(TIERS).reverse().map(id=>[id,data.answers.filter(one=>tierId(one)===id).sort((a,b)=>a.name.localeCompare(b.name,'es'))]).filter(([,some])=>some.length);
    return listFrame({title:data.title||result.title},round,`${data.description?`<p class="asf-hint">${esc(data.description)}</p>`:''}<p class="asf-list-line">${line}</p>
      ${data.answers.length>100?'<label class="asf-search"><span class="ascension-sr">Buscar en la lista</span><input type="search" class="ascension-input" placeholder="Buscar" autocomplete="off" spellcheck="false" enterkeyhint="search"></label><p class="asf-hint asf-found" role="status"></p>':''}
      ${groups.map(([id,some])=>`<section class="asf-group" data-tier="${id}"><h4>${pixel(id)}<span>${TIERS[id].name}</span><small>${points(TIERS[id].points)} · ${plural(some.length,'respuesta','respuestas')}</small></h4><ul>${some.map(one=>
        `<li${one===mine?' class="is-own"':''}>${esc(one.name)}${one===mine?'<span> · la tuya</span>':''}</li>`).join('')}</ul></section>`).join('')}
      ${data.sources?.length?`<footer><h4>Fuentes</h4><ul>${data.sources.map(source=>`<li><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a></li>`).join('')}</ul></footer>`:''}`);
  }
  async function openList(view,round){
    const sheet=view.content.querySelector('.asf-list'),result=view.run.results[round];if(!sheet||!result)return;
    const put=html=>{sheet.innerHTML=html;sheet.scrollTop=0;sheet.querySelector('h3').focus({preventScroll:true})};
    sheet.dataset.round=round;
    if(!view.lists.has(round))put(listFrame(result,round,'<p class="asf-hint" role="status">Buscando todas las respuestas…</p>'));
    if(!sheet.open){
      sheet.showModal();
      if(window.history?.state?.ascension==='game'){
        history.pushState({ascension:'list'},'');
        sheet.addEventListener('close',()=>{
          if(sheet.closest('dialog.ascension-dialog[open]')&&history.state?.ascension==='list')history.back();
        },{once:true});
      }
    }
    try{
      if(!view.lists.has(round))view.lists.set(round,await view.request('lista',{date:view.run.date,game:view.run.game,round}));
      if(sheet.open&&sheet.dataset.round===String(round))put(listMarkup(view.lists.get(round),result,round));
    }catch(error){
      if(!sheet.open||sheet.dataset.round!==String(round))return;
      put(listFrame(result,round,`<p class="asf-hint" role="alert">${error.status?esc(error.message):'Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.'}</p><button class="game-primary" type="button" data-final="list" data-round="${round}" data-reintentar>Reintentar</button>`));
    }
  }
  function search(sheet,value){
    const wanted=plain(value).trim();let found=0;
    for(const group of sheet.querySelectorAll('.asf-group')){
      let some=0;
      for(const item of group.querySelectorAll('li')){item.hidden=!plain(item.firstChild.textContent).includes(wanted);if(!item.hidden)some++}
      group.hidden=!some;found+=some;
    }
    sheet.querySelector('.asf-found').textContent=!wanted?'':found?plural(found,'coincidencia','coincidencias'):'Esa no está en la lista.';
  }

  async function share(view,button){
    const text=shareText(view.run),url=new URL(location.pathname,location.origin),status=view.content.querySelector('.asf-status');
    url.searchParams.set('ascension','1');status.textContent='';
    // En el teléfono, su hoja de compartir; con ratón, copiar es más rápido que la ventana del sistema.
    if(navigator.share&&matchMedia('(pointer: coarse)').matches){
      try{await navigator.share({title:'Mi Ascensión en Faraday',text,url:url.href});return}catch(error){if(error.name==='AbortError')return}
    }
    try{
      await navigator.clipboard.writeText(`${text}\n\n${url.href}`);
      button.textContent='Copiado';status.textContent='Resultado copiado. Pégalo donde quieras.';
      clearTimeout(view.copied);view.copied=setTimeout(()=>{button.textContent='Compartir';status.textContent=''},4000);
    }catch{status.textContent='No se ha podido compartir ahora mismo.'}
  }
  function choose(view,id){
    const value=chosen()===id?'':id;
    try{localStorage.setItem(CHOSEN,value)}catch{}
    document.dispatchEvent(new CustomEvent('faraday:acompanante',{detail:{id:value}}));
    update(view);view.content.querySelector(`button[data-companion="${id}"]`)?.focus({preventScroll:true});
  }

  let view=null;
  const alive=one=>one===view&&one.root.isConnected;
  const serverNow=one=>Date.now()+one.offset;
  function update(one){
    for(const [name,html] of Object.entries(parts(one.run,serverNow(one)))){
      if(one.parts[name]===html)continue;
      const node=one.content.querySelector(`[data-part="${name}"]`),open=node.querySelector('details')?.open;
      node.innerHTML=one.parts[name]=html;
      if(open)node.querySelector('details')?.setAttribute('open','');
      if(name==='streak')paintCrew(node);
    }
  }
  function tick(one){
    clearTimeout(one.timer);if(!alive(one))return;
    update(one);
    const left=(window.cambioDeDia?.(one.run.date).fin??0)-serverNow(one);
    if(left>0)one.timer=setTimeout(tick,left%60000+50,one);
  }
  const bound=new WeakSet();
  function bind(content){
    if(bound.has(content))return;bound.add(content);
    content.addEventListener('click',event=>{
      if(!view||view.content!==content||!alive(view))return;
      const sheet=content.querySelector('.asf-list');if(event.target===sheet){sheet.close();return}
      const button=event.target.closest('[data-final]'),action=button?.dataset.final;
      if(action==='share')share(view,button);
      else if(action==='list')openList(view,Number(button.dataset.round));
      else if(action==='companion')choose(view,button.dataset.companion);
      else if(action==='close')sheet.close();
      else if(action==='fresh')view.refresh();
    });
    content.addEventListener('input',event=>{if(event.target.matches('.asf-search input'))search(event.target.closest('.asf-list'),event.target.value)});
    // Escape cierra solo la lista: el diálogo de Ascensión, que también lo escucha, se queda abierto.
    content.addEventListener('keydown',event=>{const sheet=event.target.closest('.asf-list');if(sheet&&event.key==='Escape'){event.preventDefault();event.stopPropagation();sheet.close()}});
    // Si Ascensión se cierra con la lista abierta, la lista seguiría bloqueando la página sin verse.
    content.closest('dialog')?.addEventListener('close',event=>{if(event.target===event.currentTarget)content.querySelector('.asf-list[open]')?.close()});
  }
  // Avisa una sola vez por partida, aunque se cierre y se vuelva a abrir: de esto depende cuándo salen otras ventanas.
  const TOLD='faraday:ascension:final';let told=[];
  function announce(run){
    const id=`${run.date}:${run.game}`;
    try{told=JSON.parse(localStorage.getItem(TOLD))||told}catch{}
    if(told.includes(id))return;
    told=[...told.filter(one=>one.startsWith(run.date+':')),id];
    try{localStorage.setItem(TOLD,JSON.stringify(told))}catch{}
    document.dispatchEvent(new CustomEvent('faraday:final',{detail:{modo:'ascension',id,puntos:run.score,bueno:run.score>=351}}));
  }
  function render(content,run,{request,refresh}={}){
    const key=`${run.date}:${run.game}`,offset=Number.isFinite(run.now)?run.now-Date.now():0;
    if(view?.content===content&&view.key===key&&alive(view)){Object.assign(view,{run,offset,request,refresh});tick(view);return}
    clearTimeout(view?.timer);
    content.innerHTML=markup(run);bind(content);
    view={content,root:content.querySelector('.ascension-final'),key,run,offset,request,refresh,lists:new Map(),parts:parts(run,run.now??Date.now())};
    paintCrew(content);tick(view);
    window.PlusOffers?.refresh(content);window.Continuations?.refresh();
    content.querySelector('h3').focus({preventScroll:true});
    announce(run);
  }
  window.AscensionFinal={render,rank,shareText,markup,listMarkup};
})();
