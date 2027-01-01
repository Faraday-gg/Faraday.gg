// Preguntas de la comunidad (decisión 0052). Los jugadores con cuenta proponen preguntas y votan las de los demás
// con faradios; las 3 más votadas de la semana salen el lunes en el reto, resueltas por la IA con sus fuentes y el
// cálculo paso a paso. El servidor manda (lib/comunidad.mjs): cobra del saldo de la cuenta y decide la ronda abierta.
// El apodo es el mismo de los duelos y las ligas, y el avatar, el del armario.
// Las propuestas se enseñan como una clasificación con la línea de corte de las que saldrían el lunes. Votar
// actualiza la lista sin recargar la pantalla y lo que se escribe en el formulario se guarda como borrador.
(()=>{
  const t=window.I18n?.de('comunidad')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const shell=$('#community-shell'),content=$('#community-content');
  const PROFILE='casi-casi:duelo:perfil',DRAFT='casi-casi:comunidad:borrador';
  const WINNERS=3;   // las que salen el lunes (lib/comunidad.mjs): la línea de corte de la clasificación
  const readName=()=>{try{const value=JSON.parse(localStorage.getItem(PROFILE));if(typeof value?.name==='string'&&value.name.trim())return value.name}catch{}return ''};
  const visible=name=>window.I18n?.apodo?.(name)??name; // «Jugador 746» se guarda en español
  const writeName=value=>{let profile={};try{profile=JSON.parse(localStorage.getItem(PROFILE))||{}}catch{}try{localStorage.setItem(PROFILE,JSON.stringify({...profile,name:value}))}catch{}if(profile.name!==value)document.dispatchEvent(new CustomEvent('faraday:apodo',{detail:{name:value}}))};
  const readDraft=()=>{try{const value=JSON.parse(localStorage.getItem(DRAFT));if(value&&typeof value==='object')return value}catch{}return {}};
  const writeDraft=value=>{try{if(value)localStorage.setItem(DRAFT,JSON.stringify(value));else localStorage.removeItem(DRAFT)}catch{}};
  const avatar=(look,size='small')=>`<span class="duel-avatar ${size}" aria-hidden="true">${window.Avatar?Avatar.render(look||{},{bust:true}):''}</span>`;
  const badge=look=>window.Medals?Medals.chip(look?.badge):'';
  const COIN='<span class="coin" aria-hidden="true">≈</span>';
  const coins=n=>`${Number(n).toLocaleString(window.I18n?.locale||'es-ES',{useGrouping:'always'})} ${COIN}<span class="sr-only"> ${t('faradios')}</span>`;
  const longDate=id=>new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Madrid'}).format(new Date(id+'T12:00:00Z'));
  const daysBetween=(from,to)=>Math.round((Date.parse(to+'T12:00:00Z')-Date.parse(from+'T12:00:00Z'))/86400000);
  const votes=n=>n===1?t`${n} voto`:t`${n} votos`;
  // Ideas para empezar: rellenan el formulario con una pregunta de ejemplo que se puede cambiar.
  const IDEAS=[
    {title:t('¿Cuántos ascensores hay en España?'),unit:t('ascensores')},
    {title:t('¿Cuántos litros de agua caben en un campo de fútbol lleno hasta el larguero?'),unit:t('litros')},
    {title:t('¿Cuántos kilómetros recorre un cartero a lo largo de su vida laboral?'),unit:'km'},
    {title:t('¿Cuántas pizzas se comen en Italia en un año?'),unit:t('pizzas')}
  ];
  // Lo mismo que hace el servidor con el título (checkProposal en lib/comunidad.mjs), para la vista previa.
  const polish=text=>{
    const english=window.I18n?.idioma==='en'; // en inglés no hay «¿»: se quita, esté donde esté
    let title=String(text||'');if(english)title=title.replace(/¿/g,'');
    title=title.replace(/\s+/g,' ').trim();if(!title)return '';
    if(english)return title.charAt(0).toLocaleUpperCase('en-US')+title.slice(1)+(title.endsWith('?')?'':'?');
    if(!/\?$/.test(title))title=(title.startsWith('¿')?title:'¿'+title)+'?';
    if(!title.startsWith('¿'))title='¿'+title;
    return '¿'+title.slice(1).charAt(0).toLocaleUpperCase('es')+title.slice(2);
  };
  let round=null,busy=false,seq=0,filter='todas';

  async function call(action,extra={}){
    try{
      await playerReady;
      const response=await fetch('/api/comunidad',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(action==='proponer'?60000:10000)});
      return {ok:response.ok,status:response.status,data:await response.json()};
    }catch(fallo){return {ok:false,status:0,data:fallo instanceof SyntaxError?{}:{error:t('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.')}}}
  }
  const say=text=>{const error=$('#community-error');if(error)error.textContent=text||'';else if(text)showToast(text)};

  // Cuándo se cierra la votación: al acabar ese día en Madrid, dicho con el día y la hora de este teléfono (cambioDeDia).
  function countdown(r){
    const {fin,hora}=window.cambioDeDia?.(r.closes)??{hora:t('medianoche')},aquí=fecha=>new Date(fecha).toLocaleDateString('en-CA');
    const último=fin?aquí(fin-1):r.closes,left=daysBetween(fin?aquí(Date.now()):r.today,último);
    if(left<=0)return t`Se cierra <b>hoy a ${hora}</b>`;
    if(left===1)return t`Se cierra <b>mañana a ${hora}</b>`;
    // «sábado 16»; en inglés, «Saturday, Jan 16».
    const fecha=new Date(último+'T12:00:00Z'),día=window.I18n?.idioma==='en'?new Intl.DateTimeFormat(window.I18n.locale,{weekday:'long',month:'short',day:'numeric',timeZone:'Europe/Madrid'}).format(fecha)
      :`${new Intl.DateTimeFormat('es-ES',{weekday:'long',timeZone:'Europe/Madrid'}).format(fecha)} ${Number(último.slice(8))}`;
    return hora==='medianoche'||hora===t('medianoche')?t`Quedan <b>${left} días</b> · hasta el ${día}`:t`Quedan <b>${left} días</b> · hasta el ${día} a ${hora}`;
  }

  function card(p,{winner=false,place=0,top=0,cut=0}={}){
    const r=round,canVote=r?.open&&r.account,poor=canVote&&Number.isInteger(r.coins)&&r.coins<r.rules.voteCost;
    const action=winner?'':p.mine?`<span class="community-tag">${t('Tuya')}</span>`
      :p.voted?`<span class="community-tag is-voted">${t('Votada ✓')}</span>`
      :canVote?`<button class="game-secondary community-vote" type="button" data-community-vote="${p.id}"${poor?` disabled title="${t('No tienes faradios suficientes')}"`:''}>${t`Votar · ${coins(r.rules.voteCost)}`}</button>`:'';
    // Fuera de las 3 primeras: cuántos votos le faltan para pasar a la tercera (a igualdad, gana la más antigua).
    const inTop=!winner&&place&&place<=WINNERS&&p.votes>0;
    // Sin cuenta no se denuncia una pregunta (el servidor la pide), pero sí se bloquea a quien la firma.
    const reportable=!p.mine&&r?.account&&window.Moderation,blockOnly=!p.mine&&!r?.account&&window.Moderation?Moderation.tools({kind:'pregunta',id:p.id},p.name,{only:'block'}):'';
    const note=!r.open?'':!winner&&place>WINNERS&&cut?`<small class="community-gap">${t`A ${votes(Math.max(1,cut-p.votes+1))} de entrar`}</small>`
      :inTop?`<small class="community-gap is-in">${t('Saldría el lunes')}</small>`:'';
    const bar=!winner&&top?`<span class="community-bar" aria-hidden="true"><i style="width:${Math.round(100*p.votes/top)}%"></i></span>`:'';
    return `<li class="community-card${p.mine?' is-mine':''}${inTop?' is-top':''}"${winner?'':` data-id="${p.id}"`}>
<div class="community-author">${place?`<span class="community-place" aria-label="${t`Puesto ${place}`}">${place}</span>`:''}${avatar(p.avatar)}<span><b>${escapeHtml(p.name)}${badge(p.avatar)}</b><small>${winner?t('Salió en el reto'):t('propone')}</small></span><strong class="community-votes">${votes(p.votes)}</strong></div>
${bar}<p class="community-question">${escapeHtml(p.title)}</p><p class="community-unit">${t`Se responde en ${escapeHtml(p.unit)}`}${p.note?` · ${escapeHtml(p.note)}`:''}</p>
${action||note||reportable||blockOnly?`<div class="community-foot">${action}${note}${blockOnly}${reportable?`<button type="button" class="community-report" data-community-report="${p.id}" aria-label="${t`Denunciar la pregunta de ${escapeHtml(p.name)}`}">${t('Denunciar')}</button>`:''}</div>`:''}</li>`;
  }

  // La clasificación, en el orden del servidor: más votos primero y, a igualdad, la que se propuso antes.
  function ranking(){
    const r=round,all=r.proposals;
    if(!all.length)return `<div class="community-empty"><p><b>${t('Aún no hay ninguna propuesta.')}</b></p><p>${t('La primera que llegue tiene todas las papeletas para salir el lunes.')}</p></div>`;
    const top=Math.max(1,...all.map(p=>p.votes)),cut=all.length>WINNERS?all[WINNERS-1].votes:0;
    const mine=all.filter(p=>p.mine).length,pending=all.filter(p=>!p.mine&&!p.voted).length;
    const tabs=r.account&&r.open?[['todas',t('Todas'),all.length],['pendientes',t('Sin votar'),pending],...(mine?[['mias',t('Las mías'),mine]]:[])]:[];
    if(!tabs.some(([id])=>id===filter))filter='todas';
    const list=all.map((p,index)=>({p,place:index+1})).filter(({p})=>filter==='todas'||(filter==='mias'?p.mine:!p.mine&&!p.voted));
    const items=list.map(({p,place})=>card(p,{place,top,cut})
      +(r.open&&filter==='todas'&&place===WINNERS&&all.length>WINNERS?`<li class="community-cut" aria-hidden="true"><span>${t('Hasta aquí salen el lunes')}</span></li>`:'')).join('');
    return `${tabs.length>1?`<div class="community-tabs" role="group" aria-label="${t('Filtrar las propuestas')}">${tabs.map(([id,label,count])=>`<button type="button" aria-pressed="${id===filter}" data-community-filter="${id}">${label} <span>${count}</span></button>`).join('')}</div>`:''}
${items?`<ol class="community-list">${items}</ol>`:`<p class="duel-note">${filter==='pendientes'?t('Ya has votado todas las que podías. Vuelve más tarde, que llegarán más.'):t('No hay ninguna aquí.')}</p>`}`;
  }

  function preview({title,unit,note}={}){
    const text=polish(title);
    if(!text)return '';
    return `<span class="community-preview-label">${t('Así la verán los demás')}</span><p class="community-question">${escapeHtml(text)}</p><p class="community-unit">${t`Se responde en ${escapeHtml(String(unit||'').trim()||'…')}`}${String(note||'').trim()?` · ${escapeHtml(String(note).trim())}`:''}</p>`;
  }
  function form(){
    const r=round,rules=r.rules,mine=r.proposals.filter(p=>p.mine).length,left=Math.max(0,rules.maxProposals-mine);
    if(!r.account)return `<div class="community-login"><p>${t('<b>Entra con tu cuenta para proponer y votar.</b> Los votos se pagan con faradios y tu saldo se guarda en tu cuenta.')}</p><button class="game-primary" type="button" data-community-login>${t('Entrar o crear cuenta')} <span aria-hidden="true">→</span></button></div>`;
    if(!left)return `<p class="community-note">${t`Ya has propuesto ${rules.maxProposals} preguntas esta semana. Ahora, ¡a votar las de los demás!`}</p>`;
    const draft=readDraft(),short=Number.isInteger(r.coins)&&r.coins<rules.proposeCost;
    return `<details class="community-compose"${draft.title||!r.proposals.length?' open':''}><summary><span>${t('Propón tu pregunta')}</span><small>${left===1?t`Te queda ${left} de ${rules.maxProposals} esta semana`:t`Te quedan ${left} de ${rules.maxProposals} esta semana`}</small></summary>
<form class="community-form" id="community-form">
<div class="community-ideas"><span>${t('¿Sin ideas? Prueba con:')}</span>${IDEAS.map((idea,index)=>`<button type="button" class="community-idea" data-community-idea="${index}">${escapeHtml(idea.title)}</button>`).join('')}</div>
<label class="duel-name-field"><span>${t('Tu pregunta')} <small class="community-count" id="community-count">${(draft.title||'').length}/160</small></span><textarea id="community-title" maxlength="160" rows="2" required placeholder="${t('¿Cuántos plátanos mide la Torre Eiffel?')}">${escapeHtml(draft.title||'')}</textarea></label>
<div class="community-row"><label class="duel-name-field"><span>${t('Se responde en…')}</span><input id="community-unit" type="text" maxlength="24" required placeholder="${t('plátanos, km, personas…')}" value="${escapeHtml(draft.unit||'')}"></label>
<label class="duel-name-field"><span>${t('Sale con tu nombre')}</span><input id="community-name" type="text" maxlength="16" required autocomplete="nickname" value="${escapeHtml(visible(readName()))}" placeholder="${t('Tu apodo')}"></label></div>
<label class="duel-name-field"><span>${t('Aclaración (opcional)')}</span><input id="community-note" type="text" maxlength="280" placeholder="${t('Plátanos puestos de punta')}" value="${escapeHtml(draft.note||'')}"></label>
<div class="community-preview" id="community-preview">${preview(draft)}</div>
<label class="community-consent"><input type="checkbox" id="community-ai" aria-required="true"><span>${t('Acepto que <b>OpenAI</b>, una empresa externa, revise mi pregunta y busque su respuesta. No recibe mi nombre ni mi correo.')} <a href="${window.I18n?.legal('legal/privacidad.html')??'legal/privacidad.html'}"${window.FaradayApp?'':' target="_blank"'}>${t('Más información')}</a></span></label>
<p class="community-small">${t('Funciona mejor si la respuesta es <b>un solo número</b> que se pueda buscar en fuentes fiables y si sorprende un poco.')}</p>
<div class="community-submit"><button class="game-primary" type="submit"${short?' disabled':''}>${t`Proponer · ${coins(rules.proposeCost)}`}</button>
<p class="community-small">${short?t`Te faltan <b>${rules.proposeCost-r.coins}\u00a0≈</b>. Juega el reto, duelos y misiones para ganar más.`:t('La IA la revisa al momento: si no encaja (no tiene una cifra comprobable o no es apropiada), no se cobra.')}</p></div></form></details>`;
  }

  // En pausa no se propone ni se vota (lo dice el servidor): una frase, las propuestas que hay y las últimas que salieron.
  function renderPaused(previous,message){
    const r=round;
    content.innerHTML=`<p class="duel-kicker">${t('Preguntas de la comunidad')}</p>
<h2 id="community-title-h">${t('Tú preguntas, todos votan.')}</h2>
<p class="community-note">${t('<b>Ahora mismo está en pausa.</b> No se puede proponer ni votar, y no se cobra nada. Lo que ya tenga votos se guarda para cuando vuelva.')}</p>
${previous}
<p class="form-error" id="community-error" role="alert">${escapeHtml(message)}</p>
${r.proposals.length?`<div class="community-head"><h3 class="league-subtitle">${t('Propuestas')}</h3><span id="community-totals">${totals(r)}</span></div><div id="community-ranking">${ranking()}</div>`:''}`;
  }

  const totals=r=>r.proposals.length?`${r.proposals.length===1?t`${r.proposals.length} propuesta`:t`${r.proposals.length} propuestas`} · ${votes(r.proposals.reduce((sum,p)=>sum+p.votes,0))}`:'';
  function render(message=''){
    const r=round,rules=r.rules,sunday=!r.previous.resolved;
    // Sin ninguna propuesta la semana pasada no sale nada el lunes: no se anuncia.
    const previous=sunday
      ?r.previous.total===0||!r.open?'':`<div class="community-note">${t`La votación de la semana pasada ya está cerrada. La IA busca hoy las cifras de las más votadas, y las que tengan una fiable salen <b>mañana, ${window.I18n?.idioma==='en'?longDate(r.previous.round):longDate(r.previous.round).replace(',','')}</b>, en el reto diario.`}</div>`
      :r.previous.winners.length?`<details class="community-past"><summary>${t`Salieron el ${longDate(r.previous.round)}`}</summary><ul class="community-list">${r.previous.winners.map(p=>card(p,{winner:true})).join('')}</ul></details>`:'';
    if(!r.open){renderPaused(previous,message);return}
    content.innerHTML=`<p class="duel-kicker">${t('Preguntas de la comunidad')}</p>
<h2 id="community-title-h">${t('Tú preguntas, todos votan. <em>El lunes, al reto.</em>')}</h2>
<p class="community-lead">${t('Las <b>3 más votadas</b> de la semana salen el lunes en el reto de todos, con el nombre y el avatar de quien las propuso. La IA busca la cifra en fuentes fiables y explica cómo se llega a ella.')}</p>
<ol class="community-steps" aria-label="${t('Cómo funciona, en tres pasos')}">
<li><b>${t('Propón')}</b><span>${coins(rules.proposeCost)}</span></li><li><b>${t('Vota')}</b><span>${t`${coins(rules.voteCost)} por voto`}</span></li><li><b>${t('Sale el lunes')}</b><span>${t`+${coins(rules.authorPrize)} al autor`}</span></li></ol>
<div class="community-meta"><span class="community-clock">${countdown(r)}</span>${r.account&&Number.isInteger(r.coins)?`<span class="coin-pill" id="community-coins">${coins(r.coins)}</span>`:''}</div>
${previous}
${form()}
<p class="form-error" id="community-error" role="alert">${escapeHtml(message)}</p>
<div class="community-head"><h3 class="league-subtitle">${t`Propuestas para el ${longDate(r.round)}`}</h3><span id="community-totals">${totals(r)}</span></div>
<div id="community-ranking">${ranking()}</div>
<details class="league-rules"><summary>${t('Cómo funciona')}</summary><ul>
<li>${t`Proponer cuesta <b>${rules.proposeCost} faradios</b> y votar, <b>${rules.voteCost}</b> por voto. Puedes proponer hasta ${rules.maxProposals} por semana y votar todas las que quieras, una vez cada una, pero no las tuyas. En cada votación caben ${rules.maxRound} preguntas.`}</li>
<li>${t('La votación va del domingo al sábado (hora de Madrid). El domingo la IA busca la cifra de las más votadas y el lunes salen en el reto de todos.')}</li>
<li>${t('Hace falta un voto como mínimo. A igualdad de votos va delante la que se propuso antes. La IA mira las seis más votadas y se queda con las tres primeras que tengan una cifra fiable. Si salen menos de tres, las que faltan las pone el juego.')}</li>
<li>${t('Las propuestas que no salen no devuelven los faradios. Si un lunes no sale ninguna pregunta de la comunidad, las que tenían votos y no se rechazaron pasan con ellos a la votación siguiente.')}</li>
<li>${t('Para proponer y votar hace falta cuenta: así tu saldo de faradios se guarda en el servidor y nadie puede inventarse votos.')}</li></ul></details>`;
  }
  // Solo la clasificación, el recuento y el saldo: el formulario (y lo que se esté escribiendo) no se toca.
  function refreshRanking(){
    $('#community-ranking').innerHTML=ranking();
    $('#community-totals').textContent=totals(round);
    const pill=$('#community-coins');if(pill&&Number.isInteger(round.coins))pill.innerHTML=coins(round.coins);
  }

  async function load(message=''){
    const token=++seq;
    if(!round)content.innerHTML=`<p class="duel-kicker">${t('Preguntas de la comunidad')}</p><p class="duel-note">${t('Cargando las propuestas…')}</p>`;
    const response=await call('ronda');if(shell.hidden||token!==seq)return;
    if(!response.ok){content.innerHTML=`<p class="duel-kicker">${t('Preguntas de la comunidad')}</p><h2 id="community-title-h">${escapeHtml(response.data.error||t('No se han podido cargar las propuestas.'))}</h2>${!response.status&&response.data.error?'':`<p class="duel-note">${t('El reto diario sigue funcionando. Vuelve a intentarlo más tarde.')}</p>`}<button class="game-secondary" type="button" data-community="retry" data-reintentar>${t('Reintentar')}</button>`;return}
    round=response.data;
    if(round.account&&Number.isInteger(round.coins)&&window.Progress?.linked())Progress.serverCoins(round.coins);
    render(message);
  }
  async function act(action,extra){
    if(busy)return null;busy=true;shell.classList.add('is-busy');say(action==='proponer'?t('Revisando tu pregunta…'):'');
    const response=await call(action,extra);busy=false;shell.classList.remove('is-busy');
    if(!response.ok){
      say(response.data.code==='saldo'?t`${response.data.error} Juega el reto, duelos y misiones para ganar más.`:response.data.error||t('No se ha podido completar.'));
      if(response.data.code==='cuenta')load();
      else if(response.data.code==='pausa')load(response.data.error);
      // El voto puede haber llegado aunque se perdiera la respuesta, o estar ya dado (409): se pide cómo ha quedado.
      else if(action==='votar'&&(!response.status||response.status>=500||response.status===409))await catchUp(extra.id,response.status!==409);
      return null;
    }
    say('');
    if(window.Progress)Progress.serverCoins(response.data.coins);
    return response.data;
  }
  // Solo la clasificación y el saldo (como tras votar): lo escrito en el formulario no se toca. lost = no hubo respuesta.
  async function catchUp(id,lost){
    const token=seq,response=await call('ronda');if(shell.hidden||token!==seq||!response.ok)return;
    round=response.data;
    if(round.account&&Number.isInteger(round.coins)&&window.Progress?.linked())Progress.serverCoins(round.coins);
    refreshRanking();
    if(lost&&round.proposals.find(p=>p.id===id)?.voted)say(t('Tu voto sí había llegado.'));
  }
  // Tras votar: se apunta el voto, se recoloca la propuesta (más votos primero; a igualdad, el orden que ya traía)
  // y se repinta la clasificación sin recargar la pantalla.
  function voted(id,data){
    const r=round,order=new Map(r.proposals.map((p,index)=>[p.id,index])),p=r.proposals.find(item=>item.id===id);
    if(!p)return;
    p.voted=true;p.votes=Number.isInteger(data.votes)?data.votes:p.votes+1;
    if(Number.isInteger(data.coins))r.coins=data.coins;
    r.proposals.sort((a,b)=>b.votes-a.votes||order.get(a.id)-order.get(b.id));
    refreshRanking();
    content.querySelector(`.community-card[data-id="${id}"]`)?.classList.add('is-bumped');
  }

  function open(){
    shell.hidden=false;document.body.classList.add('modal-open');
    if(typeof toggleMenu==='function')toggleMenu(false);
    $('#community-close').focus();load();
  }
  function close(){
    shell.hidden=true;seq++;
    if($('#game-shell').hidden&&$('#duel-shell').hidden)document.body.classList.remove('modal-open');
  }
  const formValues=()=>({title:$('#community-title')?.value||'',unit:$('#community-unit')?.value||'',note:$('#community-note')?.value||''});
  function typed(){
    const values=formValues();
    writeDraft(values.title||values.unit||values.note?values:null);
    const count=$('#community-count');if(count)count.textContent=`${values.title.length}/160`;
    const box=$('#community-preview');if(box)box.innerHTML=preview(values);
  }
  shell.addEventListener('click',async event=>{
    const id=event.target.closest('[data-community-vote]')?.dataset.communityVote;
    if(id){const done=await act('votar',{id});if(done){showToast(t`¡Voto dado! −${round.rules.voteCost} ≈`);voted(id,done)}return}
    const reported=[...round?.proposals||[],...round?.previous?.winners||[]].find(p=>p.id===event.target.closest('[data-community-report]')?.dataset.communityReport);
    if(reported){Moderation.report({kind:'pregunta',id:reported.id},{name:reported.name,text:reported.title});return}
    const tab=event.target.closest('[data-community-filter]')?.dataset.communityFilter;
    if(tab){filter=tab;$('#community-ranking').innerHTML=ranking();$(`[data-community-filter="${tab}"]`)?.focus();return}
    const idea=event.target.closest('[data-community-idea]')?.dataset.communityIdea;
    if(idea!==undefined){const pick=IDEAS[Number(idea)];$('#community-title').value=pick.title;$('#community-unit').value=pick.unit;typed();$('#community-title').focus();return}
    if(event.target.closest('[data-community="retry"]'))load();
    // El diálogo de la cuenta se abre encima; al entrar, faraday:cuenta vuelve a cargar la ronda.
    if(event.target.closest('[data-community-login]'))$('#menu-account').click();
  });
  content.addEventListener('input',event=>{if(event.target.closest('#community-form'))typed()});
  content.addEventListener('submit',async event=>{
    if(event.target.id!=='community-form')return;event.preventDefault();
    if(!$('#community-ai').checked){say(t('Marca la casilla de OpenAI para proponer tu pregunta.'));return}
    if(window.Moderation&&!await Moderation.agree())return;
    let name=$('#community-name').value.replace(/\s+/g,' ').trim().slice(0,16);if(name===visible(readName()))name=readName();if(name)writeName(name);
    const look=window.Progress?{...Progress.look(),badge:Progress.badge()}:{};
    const done=await act('proponer',{...formValues(),name,avatar:look,openai:true});
    if(done){writeDraft(null);filter='todas';showToast(t('¡Pregunta enviada! Que empiecen los votos.'));load()}
  });
  $('#community-close').addEventListener('click',close);
  document.querySelectorAll('[data-open-community]').forEach(button=>button.addEventListener('click',open));
  // Al entrar o salir de la cuenta con la pantalla abierta, se vuelve a pedir la ronda.
  document.addEventListener('faraday:progreso',()=>{if(!shell.hidden)load()});
  document.addEventListener('faraday:cuenta',()=>{if(!shell.hidden)load()});
  document.addEventListener('faraday:bloqueo',()=>{if(!shell.hidden)load()});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!shell.hidden&&!document.querySelector('dialog[open],.plus-page:not([hidden])')){event.stopImmediatePropagation();close()}},true);
})();
