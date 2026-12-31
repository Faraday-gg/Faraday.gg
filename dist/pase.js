// Pase de batalla de misiones (decisión 0133). Vive dentro de la pestaña «Misiones» del perfil: arriba, la temporada con
// el nivel y los puntos del pase (PP); debajo, tres vistas: las misiones (las de siempre y las Plus), los hitos
// (cadenas de cinco pasos que se desbloquean uno tras otro) y la pista de premios del pase, con la fila gratuita
// arriba y la de Plus abajo.
// Aquí no hay reglas: todo lo que se pinta lo dice el servidor (lib/pase.mjs, a través de /api/progreso, acciones «pase»,
// «pase-mision», «pase-hito» y «pase-recoger»). Sin cuenta se ve la temporada entera, pero no se avanza.
// progress.js llama a header(), tabs(), plusMissions() y body() al pintar la pestaña y le deja los clics a este archivo.
(()=>{
  const t=window.I18n?.de('pase')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const int=n=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:0,useGrouping:'always'}).format(n);
  const COIN='<span class="coin" aria-hidden="true">≈</span>';
  const LOCK='<svg viewBox="0 0 24 24" class="pase-lock" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13z"/></svg>';
  // view = lo último que dijo el servidor; sub = la vista elegida; busy = hay una petición en marcha.
  let view=null,sub='misiones',loadedAt=0,loading=null,busy=false;
  const SUBS=['misiones','hitos','premios'];
  const redraw=()=>window.Progress?.redraw?.();
  const toast=text=>{if(typeof showToast==='function')showToast(text)};

  // En la app de iOS no hay Plus: se enseña solo el pase gratuito y se cuenta solo lo suyo. Quien tenga Plus en la web
  // recoge allí esa pista, que sigue avanzando con lo que juegue aquí.
  const gratis=()=>window.FaradayApp?.plus===false;
  // Al recoger todo, el servidor tampoco toca la pista Plus: aquí no se ha enseñado.
  const soloGratis=()=>gratis()?{track:'free'}:{};
  function sinPlus(next){
    if(!gratis())return next;
    next={...next,previous:next.previous?.free?{...next.previous,pending:next.previous.free}:null};
    if(!next.season)return next;
    const chains=next.chains.filter(one=>one.track!=='plus'),track=next.track.map(row=>({...row,plus:null}));
    return {...next,plus:false,missions:[],chains,track,todo:chains.filter(one=>one.done&&!one.locked).length,ready:track.filter(row=>row.free?.state==='ready').length};
  }
  function apply(next){
    if(!next||typeof next!=='object')return;
    const had=view?.level;view=sinPlus(next);loadedAt=Date.now();
    if(view.season&&view.account&&had&&view.level>had)toast(view.ready?t`¡Nivel ${view.level} del pase de batalla! Tienes premios por recoger.`:t`¡Nivel ${view.level} del pase de batalla!`);
    redraw();
    // La página de Plus enseña la pista Plus (decisión 0138): se entera de que hay datos nuevos.
    document.dispatchEvent(new CustomEvent('faraday:pase'));
  }
  // Pregunta al servidor cómo va el pase. force = aunque se haya mirado hace poco.
  function load(force=false){
    if(!window.Progress?.cloud)return Promise.resolve();
    if(loading)return loading;
    if(!force&&view&&Date.now()-loadedAt<20000)return Promise.resolve();
    return loading=Progress.cloud('pase').then(apply).catch(()=>{}).finally(()=>{loading=null});
  }
  const ensure=()=>{if(!loading&&(!view||Date.now()-loadedAt>30000))load(true)};

  // La pieza de un premio para el cuerpo que se lleva puesto: la de hombre o la de mujer, que va en el mismo premio.
  const bodyOf=()=>window.Progress?.look?.().body==='mujer'?'mujer':'hombre';
  function piece(reward){
    const keys=reward.keys||[reward.id];
    const found=keys.map(key=>{const [slot,id]=key.split(':');return window.Avatar?.find(slot,id)}).filter(Boolean);
    return found.find(one=>one.for===bodyOf())||found[0]||null;
  }
  // Cómo se enseña un premio: {art, name, text}. text = la frase larga, para los avisos.
  function show(reward){
    if(reward.kind==='coins')return {art:'<span class="pase-coin" aria-hidden="true">≈</span>',name:`+${int(reward.amount)}`,text:t`${int(reward.amount)} faradios`};
    if(reward.kind==='chest'){const chest=window.Chests?.CHESTS?.[reward.type];return {art:window.ChestOpen?.art?.(reward.type)||'',name:t`Cofre ${chest?.name||''}`,text:t`Cofre ${chest?.name||''}`}}
    const item=piece(reward);
    // Un gesto lo hace el avatar del jugador, con su ropa, como en el armario.
    const worn=item?.slot==='emote'&&window.Progress?.look?.();
    // El nombre de un color de pelo («Menta») no dice qué es: en los avisos va con lo que es.
    return {art:item?Avatar.render(worn||Avatar.preview(item,bodyOf()),Avatar.framing(item)):'',name:item?.name||t('Pieza'),text:item?.slot==='hairColor'?t`Color de pelo «${item.name}»`:item?.name||t('Pieza nueva')};
  }
  // Lo que se recibe de verdad: una pieza que ya se tenía llega en faradios (decisión 0163).
  const given=reward=>reward.repeated?{kind:'coins',amount:reward.repeated}:reward;
  const TYPE={emote:t('Gesto'),hairColor:t('Pelo')},typeOf=reward=>reward.kind==='item'?TYPE[reward.id.split(':')[0]]:undefined;
  // Un gesto o un color de pelo se «lo» tiene; una pieza se «la» tiene: en español son dos frases.
  const ifOwned=reward=>reward.kind==='item'&&reward.repeat?typeOf(reward)?t` Si ya lo tienes, +${int(reward.repeat)} faradios.`:t` Si ya la tienes, +${int(reward.repeat)} faradios.`:'';
  const KIND={coins:t('Faradios'),chest:t('Cofre'),item:t('Pieza')};
  const plusOn=()=>!!view?.plus;
  const offer=()=>window.Progress?.planOffer?.()||{};
  const days=n=>n<=0?t('Termina hoy'):n===1?t('Termina mañana'):t`Termina en ${n} días`;

  // Lo ganado en temporadas acabadas, que no caduca: un solo aviso arriba, en todas las vistas, y también cuando no hay temporada.
  function oldText({names,pending}){
    if(names.length>1)return pending===1?t`De las temporadas anteriores te queda <b>1</b> premio por recoger.`:t`De las temporadas anteriores te quedan <b>${pending}</b> premios por recoger.`;
    return pending===1?t`«${names[0]}» ha terminado. Te queda <b>1</b> premio por recoger.`:t`«${names[0]}» ha terminado. Te quedan <b>${pending}</b> premios por recoger.`;
  }
  const oldBox=()=>view?.previous?`<div class="pase-old"><p>${oldText(view.previous)}</p><button type="button" class="game-secondary" data-pase-old>${view.previous.pending===1?t('Recoger'):t('Recoger todo')}</button></div>`:'';
  // La cabecera: la temporada, el nivel, los puntos y cómo se desbloquea Plus.
  function header(){
    const plusSide=(view?.track||[]).map(row=>row.plus).filter(Boolean);
    ensure();
    if(!view&&window.FaradayApp?.conectada===false)return `<section class="pase-hero is-loading"><p class="pase-kicker">${t('Pase de batalla')}</p><p class="pase-load">${t('Sin conexión. Tu pase vuelve en cuanto haya corriente.')}</p></section>`;
    if(!view)return `<section class="pase-hero is-loading" aria-busy="true"><p class="pase-kicker">${t('Pase de batalla')}</p><p class="pase-load">${t('Cargando el pase…')}</p></section>`;
    if(!view.season)return oldBox();
    const top=view.level>=view.levels,next=view.track[Math.min(view.level,view.levels)-1],reward=view.level>=view.levels?null:view.track[view.level];
    const preview=reward?(reward.free||reward.plus):null,look=preview?show(preview):null,unclaimed=view.ready;
    const o=offer();
    let cta;
    if(!view.account)cta=`<div class="pase-cta"><button type="button" class="game-primary" data-plan-login>${t('Entrar para empezar el pase')}</button><small>${t('Es gratis: con tu cuenta, cada misión suma al pase.')}</small></div>`;
    else if(gratis())cta='';
    else if(view.plus)cta=`<p class="pase-plus-on"><span aria-hidden="true">👑</span> ${t('Pase Plus activo: misiones, hitos y premios extra desbloqueados')}</p>`;
    else{
      const extra=view.missions.length+view.chains.filter(one=>one.track==='plus').length;
      const pieces=plusSide.filter(one=>one.kind==='item').length;
      cta=`<div class="pase-cta"><ul class="pase-perks"><li>${LOCK}<span>${t`<b>${view.missions.filter(one=>one.scope==='day').length} misiones Plus</b> al día y ${view.missions.filter(one=>one.scope!=='day').length} a la semana`}</span></li><li>${LOCK}<span>${t`<b>${view.chains.filter(one=>one.track==='plus').length} hitos</b> exclusivos y más puntos por paso`}</span></li><li>${LOCK}<span>${!view.waiting?t`<b>Pista Plus</b> con ${pieces} piezas, a la vista en «Premios»`:view.waiting===1?t`<b>Pista Plus</b> con ${pieces} piezas, a la vista en «Premios»: <b>1 premio te espera ya</b>`:t`<b>Pista Plus</b> con ${pieces} piezas, a la vista en «Premios»: <b>${view.waiting} premios te esperan ya</b>`}</span></li></ul>
${o.enabled?`<button type="button" class="pase-gold" data-subscribe>👑 ${t('Desbloquear el Pase Plus')}${o.price?` · ${o.price}`:''}</button><small>${t('Va con la suscripción Plus. Lo que ya has ganado se recoge de golpe.')}</small>`:`<small>${t('El Pase Plus va con la suscripción Plus, que todavía no se puede contratar.')}</small>`}</div>`;
    }
    return `<section class="pase-hero" aria-label="${t`Pase de batalla, temporada ${view.season.n}`}">
<div class="pase-top"><p class="pase-kicker">${t`Pase de batalla · Temporada ${view.season.n}`}</p><span class="pase-days">⏳ ${days(view.season.days)}</span></div>
<div class="pase-main"><span class="pase-badge" aria-hidden="true"><small>${t('Nivel')}</small><b>${view.level}</b></span>
<div class="pase-info"><h3>${view.season.name}</h3><div class="pase-bar" role="img" aria-label="${top?t('Pase completado'):t`${view.into} de ${view.step} puntos del pase para el nivel ${view.level+1}`}"><i style="--p:${top?1:view.into/view.step}"></i></div>
<p>${top?t('¡Pase completado!'):view.step-view.into===1?t`<b>${int(view.into)} / ${int(view.step)} PP</b> · falta 1 para el nivel ${view.level+1}`:t`<b>${int(view.into)} / ${int(view.step)} PP</b> · faltan ${int(view.step-view.into)} para el nivel ${view.level+1}`}</p></div>
${look?`<div class="pase-next" aria-label="${t`Próximo premio: ${look.text}`}"><span class="pase-next-art">${look.art}</span><small>${t`Nivel ${view.level+1}`}</small></div>`:''}</div>
${view.account&&unclaimed?`<button type="button" class="pase-gold" data-pase-all>${unclaimed===1?t('Recoger 1 premio del pase'):t`Recoger ${unclaimed} premios del pase`}</button>`:''}
${cta}</section>${oldBox()}`;
  }
  // Los puntos del pase que da una misión de siempre, para ponerlos en su fila.
  function pp(scope){return view?.season&&view.account?`<span class="pase-pp">+${view.earn[scope]} PP</span>`:''}

  const dot=count=>count>0?`<i class="profile-dot">${count}</i>`:'';
  function tabs(){
    if(!view?.season)return '';
    const missions=view.missions.filter(one=>one.done&&!one.claimed&&!one.locked).length,chains=view.chains.filter(one=>one.done&&!one.locked).length;
    const label={misiones:t('Misiones'),hitos:t('Hitos'),premios:t('Premios')},counts={misiones:missions,hitos:chains,premios:view.account?view.ready:0};
    return `<div class="pase-tabs" role="tablist" aria-label="${t('Vistas del pase de batalla')}">${SUBS.map(id=>`<button type="button" role="tab" aria-selected="${sub===id}" data-pase-sub="${id}">${label[id]}${dot(counts[id])}</button>`).join('')}</div>`;
  }

  // Misiones Plus: dos al día y dos a la semana, debajo de las de siempre. Sin Plus se ven y avanzan, pero no se recogen.
  function missionRow(mission){
    const state=mission.claimed?' is-claimed':mission.locked?' is-locked':mission.done?' is-done':'';
    const side=mission.claimed?`<span class="mission-check" aria-label="${t('Recogida')}">✓</span>`
      :mission.done&&!mission.locked?`<button type="button" class="game-primary" data-pase-mision="${mission.id}" aria-label="${t`Recoger ${mission.pp} puntos del pase: ${mission.text}`}">${t`Recoger +${mission.pp} PP`}</button>`
      :`<span class="mission-side"><span class="pase-pp">+${mission.pp} PP</span>${mission.locked?`<span class="pase-lockline">${LOCK}Plus</span>`:''}</span>`;
    return `<li class="mission pase-mission${state}"><div><p>${mission.text}<span class="pase-tag">Plus</span></p><div class="mission-bar"><i style="--m:${mission.progress/mission.goal}"></i></div><small>${mission.progress} / ${mission.goal}</small></div>${side}</li>`;
  }
  function plusMissions(){
    if(!view?.season||gratis())return '';
    const day=view.missions.filter(one=>one.scope==='day'),week=view.missions.filter(one=>one.scope==='week');
    return `<h3 class="mission-title">${t`Misiones Plus · hoy <small>cambian a ${window.cambioDeDia?.().hora??t('medianoche')}</small>`}</h3><ul class="mission-list">${day.map(missionRow).join('')}</ul>
<h3 class="mission-title">${t`Misiones Plus · semana <small>cambian ${window.cambioDeSemana?.()??t('el lunes')}</small>`}</h3><ul class="mission-list">${week.map(missionRow).join('')}</ul>
${plusOn()?'':`<p class="mission-chest">${t('Las misiones Plus avanzan mientras juegas, también sin Plus: al desbloquearlas, recoges las que ya tengas hechas.')}</p>`}`;
  }

  // Hitos: cinco pasos cada uno, con metas cada vez más altas; el siguiente se desbloquea al recoger el anterior.
  function chainCard(chain){
    const nodes=Array.from({length:chain.steps},(_,index)=>`<li class="${index<chain.step?'is-done':index===chain.step&&!chain.complete?'is-now':''}" aria-label="${index<chain.step?t`Paso ${index+1}, recogido`:t`Paso ${index+1}`}"><span>${index<chain.step?'✓':index+1}</span></li>`).join('');
    const reward=chain.reward,first=reward.kind==='item'?show(reward).name:reward.chest?t`Cofre ${window.Chests?.CHESTS?.[reward.chest]?.name||''}`:reward.coins?`+${int(reward.coins)}&nbsp;${COIN}`:'',gives=`${first?`${first}&nbsp;· `:''}+${reward.pp}&nbsp;PP`;
    const action=chain.complete?`<span class="mission-check" aria-label="${t('Completado')}">✓</span>`
      :chain.done&&!chain.locked?`<button type="button" class="game-primary" data-pase-hito="${chain.id}">${t('Recoger')}</button>`
      :`<span class="mission-side"><span class="mission-prize">${gives}</span>${chain.locked?`<span class="pase-lockline">${LOCK}Plus</span>`:''}</span>`;
    return `<li class="pase-chain${chain.complete?' is-complete':chain.locked?' is-locked':chain.done?' is-ready':''}"><div class="pase-chain-head"><b>${chain.name}</b>${chain.track==='plus'?'<span class="pase-tag">Plus</span>':''}<small>${t`Paso ${Math.min(chain.step+1,chain.steps)} de ${chain.steps}`}</small></div>
<ol class="pase-steps" aria-hidden="true">${nodes}</ol>
<div class="pase-chain-body"><div><p>${chain.complete?t('¡Hito completado!'):chain.text}</p><div class="mission-bar"><i style="--m:${chain.progress/chain.goal}"></i></div><small>${int(chain.progress)} / ${int(chain.goal)}</small></div>${action}</div>${chain.last&&!chain.complete?`<p class="pase-chain-last"><span class="pase-cell-art">${show(chain.last).art}</span><span>${t`Al completarlo: <b>${show(chain.last).name}</b>.`}${ifOwned(chain.last)}</span></p>`:''}</li>`;
  }
  const chains=()=>`<h3 class="mission-title">${t('Hitos de la temporada <small>cuentan desde el primer día</small>')}</h3><ul class="pase-chains">${view.chains.map(chainCard).join('')}</ul>
${view.account?'':`<p class="mission-chest">${t('Entra con tu cuenta para que tus respuestas, retos y duelos cuenten para los hitos.')}</p>`}`;

  // La pista de premios: una columna por nivel, con la gratuita arriba y la de Plus abajo.
  function cell(row,track){
    const reward=row[track];
    if(!reward)return '<span class="pase-cell is-empty" aria-hidden="true"></span>';
    const state=reward.state,look=show(reward);
    const badge=state==='claimed'?'<i class="pase-mark is-done" aria-hidden="true">✓</i>':state==='ready'?`<i class="pase-mark is-ready">${t('Recoger')}</i>`:state==='waiting'||(track==='plus'&&!view.plus)?`<i class="pase-mark is-lock" aria-hidden="true">${LOCK}</i>`:'';
    const label=t`Nivel ${row.level}, ${track==='plus'?'Plus':t('gratis')}: ${look.text}. ${state==='claimed'?t('Recogido'):state==='ready'?t('Listo para recoger'):state==='waiting'?t('Te espera con Plus'):t('Por conseguir')}`;
    return `<button type="button" class="pase-cell" data-state="${state}" data-kind="${reward.kind}" data-track="${track}" data-pase-level="${row.level}" aria-label="${label}"><span class="pase-cell-art">${look.art}</span><span class="pase-cell-name">${look.name}</span><small>${typeOf(reward)||KIND[reward.kind]}</small>${badge}</button>`;
  }
  // Las piezas nuevas de la temporada, que no vuelven: se dice aquí una vez, y en su ficha del armario.
  function only(){
    const names=view.track.flatMap(row=>[row.free,gratis()?null:row.plus]).filter(one=>one?.kind==='item'&&piece(one)?.pase).map(one=>t`«${show(one).name}»`);
    return names.length?`<p class="mission-chest">${t`<b>Solo en esta temporada:</b> ${new Intl.ListFormat(window.I18n?.locale||'es').format(names)}.`}</p>`:'';
  }
  function track(){
    const cols=view.track.map(row=>`<li class="pase-tier${row.level<view.level?' is-past':row.level===view.level?' is-now':''}" data-tier="${row.level}">${cell(row,'free')}<span class="pase-node"><b>${row.level}</b></span>${gratis()?'':cell(row,'plus')}</li>`).join('');
    return `<h3 class="mission-title">${gratis()?t('Premios'):t('Premios <small>los de Plus se recogen de golpe al desbloquearlo</small>')}</h3>
<div class="pase-rail${gratis()?' is-gratis':''}"><div class="pase-legend" aria-hidden="true"><span>${t('Gratis')}</span><span></span>${gratis()?'':'<span class="is-plus">👑 Plus</span>'}</div><ol class="pase-track" tabindex="0" aria-label="${t('Premios de la temporada, nivel a nivel')}">${cols}</ol></div>
${only()}<p class="mission-chest">${gratis()?t`Subes de nivel con los puntos del pase (PP): ${view.earn.day} por cada misión del día y ${view.earn.daySet} más al recoger las tres, ${view.earn.week} por cada una de la semana y ${view.earn.weekSet} más por las tres, y los de los hitos.`:t`Subes de nivel con los puntos del pase (PP): ${view.earn.day} por cada misión del día y ${view.earn.daySet} más al recoger las tres, ${view.earn.week} por cada una de la semana y ${view.earn.weekSet} más por las tres, y los de los hitos y de las misiones Plus.`} ${t('No se compran niveles. Las piezas son para siempre y, si ya tienes una, recibes el 20&nbsp;% de su precio en faradios. Toca un premio bloqueado para ver su nombre completo.')}</p>`;
  }
  // Lo que pinta debajo de las pestañas cuando no se están viendo las misiones de siempre.
  function body(){
    if(!view?.season)return '';
    return sub==='hitos'?chains():sub==='premios'?track():'';
  }
  // La pista de premios conserva su desplazamiento al redibujar; la primera vez se deja el nivel actual a la vista.
  function centre(kept){
    const rail=document.querySelector('.pase-track');if(!rail)return;
    if(Number.isFinite(kept)){rail.scrollLeft=kept;return}
    const now=rail.querySelector('.is-now')||rail.querySelector('[data-tier="1"]');
    if(now)rail.scrollLeft=Math.max(0,now.offsetLeft-rail.clientWidth/2+now.clientWidth/2);
  }

  // Lo recién recogido, en una ventana: qué es cada premio.
  // Lo pulsado se redibuja o desaparece: el foco va a ese premio, a lo que queda por recoger o a la pestaña del pase.
  function focusPass(body){
    const main=document.getElementById('profile-main'),same=body.level&&`[data-pase-level="${body.level}"][data-track="${body.track}"]`;
    [same,'[data-pase-mision]','[data-pase-hito]','[data-pase-sub][aria-selected="true"]'].map(one=>one&&main?.querySelector?.(one)).find(Boolean)?.focus({preventScroll:true});
  }
  function reveal(rewards,body){
    document.querySelector('.pase-reveal')?.remove();
    const box=document.createElement('div');box.className='pase-reveal';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-labelledby','pase-reveal-title');
    box.innerHTML=`<div class="pase-reveal-box"><p class="pase-kicker">${t('Pase de batalla')}</p><h2 id="pase-reveal-title">${rewards.length===1?t('¡Premio recogido!'):t`¡${rewards.length} premios recogidos!`}</h2>
<ul class="pase-reveal-list">${rewards.map((reward,index)=>{const look=show(given(reward));return `<li style="--i:${Math.min(index,12)}" data-kind="${given(reward).kind}"><span class="pase-cell-art">${look.art}</span><b>${look.text}</b>${reward.repeated?`<small>${t`Ya tenías: ${show(reward).name}`}</small>`:''}<small>${gratis()?'':reward.track==='plus'?'👑 Plus · ':t('Gratis')+' · '}${reward.chain?t`hito «${reward.name}»`:t`nivel ${reward.level}`}</small></li>`}).join('')}</ul>
<p class="pase-reveal-note">${[rewards.some(r=>given(r).kind==='item')?t('Las piezas ya están en tu armario.'):'',rewards.some(r=>r.kind==='chest')?t('Los cofres te esperan en la pestaña Cofres.'):''].filter(Boolean).join(' ')}</p>
<button type="button" class="game-primary">${t('Seguir')}</button></div>`;
    const close=()=>{document.removeEventListener('keydown',onKey,true);box.remove();focusPass(body)};
    const onKey=event=>{if(event.key==='Escape'){event.stopImmediatePropagation();close()}};
    box.addEventListener('click',event=>{if(event.target===box||event.target.closest('button'))close()});
    // preventScroll: con muchos premios, el foco en «Seguir» abría la ventana ya por abajo.
    document.addEventListener('keydown',onKey,true);document.body.append(box);box.querySelector('button').focus({preventScroll:true});
  }

  function collected(action,body){
    if(body.season==='anteriores')return !!view&&!view.previous;
    if(!view?.season)return false;
    if(action==='pase-mision')return !!view.missions.find(one=>one.id===body.id)?.claimed;
    if(action==='pase-hito'){const chain=view.chains.find(one=>one.id===body.id);return !!chain&&(chain.complete||!chain.done)}
    return body.all?!view.ready:view.track[body.level-1]?.[body.track]?.state==='claimed';
  }
  // Se iba a recoger algo de una temporada que ya no es la que hay: lo que diga el pase nuevo no es de esos premios.
  const moved=body=>!!view&&!!body.season&&body.season!=='anteriores'&&view.season?.id!==body.season;
  // La petición puede haber llegado y haberse perdido solo la respuesta (decisión 0158). Se apunta qué se va a recoger y,
  // tras el corte, se vuelve a leer el pase: si ya consta, devuelve ese premio; si no (o no hay red), null.
  function landed(action,body){
    const chain=action==='pase-hito'?view?.chains?.find(one=>one.id===body.id):null,step=chain?.step;
    const gift=action==='pase-hito'?chain?.reward:action==='pase-mision'?view?.missions?.find(one=>one.id===body.id):null;
    const rewards=action!=='pase-recoger'||body.season==='anteriores'?[]:(view?.track||[]).flatMap(row=>['free','plus'].filter(track=>row[track]?.state==='ready'&&(body.all||row.level===body.level&&track===body.track)).map(track=>({...row[track],level:row.level,track})));
    return async()=>{
      const old=view;await loading;await load(true);
      if(view!==old&&moved(body))return {moved:true};
      // Un hito recogido puede dejar el paso siguiente ya listo: se mira que haya avanzado.
      const done=view!==old&&(action==='pase-hito'?view.chains?.find(one=>one.id===body.id)?.step>step:collected(action,body));
      // Si una pieza llegó en faradios porque ya se tenía, lo dice el pase recién leído.
      if(!done)return null;
      if(action==='pase-recoger')return {rewards:rewards.map(reward=>({...reward,...(view.track[reward.level-1]?.[reward.track]?.repeated?{repeated:view.track[reward.level-1][reward.track].repeated}:{})}))};
      const repeated=gift.kind==='item'&&view.chains.find(one=>one.id===body.id)?.reward.repeated;
      return {reward:{...gift,...(repeated?{repeated}:{})}};
    };
  }
  // Recoger algo: misión Plus, hito o premios de nivel. Después se redibuja con lo que dice el servidor.
  async function collect(action,body,{fail,notYet}){
    if(busy)return;busy=true;redraw();
    // Un 409 también puede ser «ya está recogido» (en otro dispositivo): lo dice el pase.
    const data=await Progress.ask(action,body,fail,notYet,async()=>{await load(true);return moved(body)?{moved:true}:collected(action,body)?{already:true}:null},landed(action,body));
    busy=false;
    if(!data){load(true);return}
    if(data.moved){redraw();focusPass(body);toast(view.previous?t('La temporada ha cambiado. Lo que te quedaba por recoger está arriba.'):t('La temporada ha cambiado.'));return}
    if(data.already){redraw();focusPass(body);toast(t('Ya estaba recogido: tu pase está al día.'));return}
    Progress.serverCoins(data.coins);
    // Los cofres y las piezas nuevas están en el servidor: se traen al perfil.
    if(data.chests||data.reward?.kind==='item'||data.rewards?.some(reward=>reward.kind==='item'))Progress.syncItems?.();
    // Recogido con la respuesta perdida no trae el pase: ya se ha leído.
    if(data.pass)apply(data.pass);else redraw();
    // De una temporada acabada solo se sabe cuántos quedaban: si se perdió la respuesta, sin ventana.
    if(data.rewards&&!data.rewards.length){focusPass(body);toast(t('Premios recogidos.'))}
    else if(data.rewards)reveal(data.rewards,body);
    else{focusPass(body);const gained=data.reward;toast([gained.repeated?t`Ya tenías ${show(gained).name}: +${int(gained.repeated)} ≈`:gained.kind==='item'?show(gained).name:gained.chest?t`Cofre ${window.Chests?.CHESTS?.[gained.chest]?.name||''}`:gained.coins?`+${int(gained.coins)} ≈`:'',`+${gained.pp} PP`].filter(Boolean).join(' · '))}
  }

  document.addEventListener('click',event=>{
    const target=event.target.closest('[data-pase-sub],[data-pase-mision],[data-pase-hito],[data-pase-all],[data-pase-old],[data-pase-level]');if(!target||!document.getElementById('profile-main')?.contains(target))return;
    if(target.dataset.paseSub){sub=target.dataset.paseSub;redraw();return}
    if(target.dataset.paseMision){collect('pase-mision',{id:target.dataset.paseMision},{fail:t('No se pudo recoger la misión. Inténtalo otra vez.'),notYet:t('Esa misión todavía no está completa.')});return}
    if(target.dataset.paseHito){collect('pase-hito',{id:target.dataset.paseHito},{fail:t('No se pudo recoger el hito. Inténtalo otra vez.'),notYet:t('Ese hito todavía no está completo.')});return}
    if('paseAll' in target.dataset){collect('pase-recoger',{all:true,season:view?.season?.id,...soloGratis()},{fail:t('No se pudo recoger el premio. Inténtalo otra vez.'),notYet:t('Ese premio ya no se puede recoger.')});return}
    if('paseOld' in target.dataset){collect('pase-recoger',{all:true,season:'anteriores',...soloGratis()},{fail:t('No se pudo recoger el premio. Inténtalo otra vez.'),notYet:t('Ese premio ya no se puede recoger.')});return}
    if(target.dataset.paseLevel){
      const level=Number(target.dataset.paseLevel),track=target.dataset.track,reward=view?.track[level-1]?.[track];if(!reward)return;
      if(reward.state==='ready'){collect('pase-recoger',{level,track,season:view.season.id},{fail:t('No se pudo recoger el premio. Inténtalo otra vez.'),notYet:t('Ese premio ya no se puede recoger.')});return}
      const look=show(reward),own=ifOwned(reward);
      toast(reward.state==='claimed'?!reward.repeated?t`${look.text}: ya lo recogiste.`:typeOf(reward)?t`${look.text}: ya lo tenías y recibiste ${int(reward.repeated)} faradios.`:t`${look.text}: ya la tenías y recibiste ${int(reward.repeated)} faradios.`
        :(!view.account?t`${look.text}. Entra con tu cuenta para empezar el pase.`:reward.state==='waiting'?t`${look.text}: te espera en cuanto desbloquees el Pase Plus.`:track==='plus'&&!view.plus?t`${look.text}: llega al nivel ${level} y desbloquea el Pase Plus para recogerlo.`:t`${look.text}: llega al nivel ${level} para recogerlo.`)+own);
    }
  });
  // El servidor es quien cuenta: se vuelve a preguntar cuando se juega, se entra o sale de la cuenta o se vuelve a la pestaña.
  let timer=0;const soon=(ms=3000)=>{clearTimeout(timer);timer=setTimeout(()=>load(true),ms)};
  for(const name of ['faraday:answer','faraday:day','faraday:duel','faraday:dia'])document.addEventListener(name,()=>soon(4000));
  document.addEventListener('faraday:cuenta',()=>{view=null;soon(1200)});
  document.addEventListener('faraday:plan',()=>soon(500));
  document.addEventListener('faraday:red',({detail})=>{if(detail.conectada)load(true);else if(!view)redraw()}); // App de iOS: la red va y viene.
  // La pista Plus de la temporada para la página de Plus (decisiones 0138 y 0163), con lo que dijo el servidor:
  // waiting = premios Plus de niveles ya alcanzados que esperan a Plus; total = toda la pista Plus. Cada uno con
  // {items: [{name, type, art, level, repeat}]}; hitos = la pieza que da cada hito Plus, con su nombre en `from`.
  // Un cofre o unos faradios recogidos cuando la pista los daba ya no cuentan como premio suyo. null si no hay temporada.
  function plusTrack(){
    if(!view?.season)return null;
    const card=(reward,extra)=>{const {name,art}=show(reward);return {name,art,type:reward.id.startsWith('hairColor:')?TYPE.hairColor:'',repeat:reward.repeat||0,...extra}};
    const rows=view.track.filter(row=>row.plus).map(row=>({...row.plus,level:row.level}));
    const sum=list=>({items:list.filter(one=>one.kind==='item').map(one=>card(one,{level:one.level}))});
    return {season:view.season.name,days:view.season.days,account:!!view.account,level:view.level,waiting:sum(rows.filter(reward=>reward.state==='waiting')),total:sum(rows),
      hitos:view.chains.filter(chain=>chain.last).map(chain=>card(chain.last,{from:chain.name}))};
  }
  window.Pase={header,tabs,plusMissions,body,pp,centre,load,sub:()=>sub,showing:()=>!!view?.season,
    // Lo que queda por recoger del pase (misiones Plus, hitos, premios de nivel y lo de temporadas acabadas), para el punto de la pestaña.
    todo:()=>view?.account?(view.todo||0)+(view.ready||0)+(view.previous?.pending||0):0,
    plusTrack};
})();
