// Ligas de amigos (decisión 0031). El servidor manda (lib/ligas.mjs): calcula la clasificación semanal con las
// respuestas guardadas; aquí solo se pide y se pinta. El apodo es el mismo de los duelos y el avatar, el del armario.
// Enlace de invitación: ?liga=CÓDIGO. Al abrir la app en una semana nueva se enseña el resumen de la anterior.
(()=>{
  const t=window.I18n?.de('ligas')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v)),inglés=window.I18n?.idioma==='en';
  const KEY='casi-casi:ligas:',shell=$('#league-shell'),content=$('#league-content');
  const saved={get(key,fallback){try{return JSON.parse(localStorage.getItem(KEY+key))??fallback}catch{return fallback}},set(key,value){try{localStorage.setItem(KEY+key,JSON.stringify(value))}catch{}}};
  const PROFILE='casi-casi:duelo:perfil'; // apodo compartido con los duelos
  const readName=()=>{try{const value=JSON.parse(localStorage.getItem(PROFILE));if(typeof value?.name==='string'&&value.name.trim())return value.name}catch{}return ''};
  let nickname=readName(),invite=null,current=null,busy=false,seq=0; // seq: descarta respuestas que llegan tarde
  const DAY=86400000,shift=(id,n)=>new Date(Date.parse(id+'T12:00:00Z')+n*DAY).toISOString().slice(0,10);
  const monday=id=>shift(id,-((new Date(id+'T12:00:00Z').getUTCDay()+6)%7));
  const shortDate=id=>new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{day:'numeric',month:'long',timeZone:'Europe/Madrid'}).format(new Date(id+'T12:00:00Z'));
  // Dentro del mismo mes, el mes se dice una vez: en español, al final; en inglés, al principio («January 5 to 11»).
  const weekLabel=({start,end})=>{const mismo=start.slice(0,7)===end.slice(0,7);return t`Semana del ${mismo&&!inglés?Number(start.slice(8)):shortDate(start)} al ${mismo&&inglés?Number(end.slice(8)):shortDate(end)}`};
  const WEEKDAYS=[t('L'),t('M'),t('X'),t('J'),t('V'),t('S'),t('D')];
  const avg=n=>n==null?'—':times(n); // times (app.js): el mismo formato que el resumen del reto
  const ordinal=n=>inglés?n+({one:'st',two:'nd',few:'rd'}[new Intl.PluralRules('en',{type:'ordinal'}).select(n)]||'th'):n+'º';
  const avatar=(look,size='small')=>`<span class="duel-avatar ${size}" aria-hidden="true">${window.Avatar?Avatar.render(look||{},{bust:true}):''}</span>`;
  // badge = la medalla destacada (decisión 0035): viaja con el avatar y el grupo la ve junto al nombre.
  const identity=()=>({name:nickname||'Jugador',avatar:window.Progress?{...Progress.look(),badge:Progress.badge()}:{}});
  const badge=look=>window.Medals?Medals.chip(look?.badge):'';
  const joined=()=>document.dispatchEvent(new CustomEvent('faraday:liga',{detail:{joined:true}}));

  async function call(action,extra={}){
    try{
      await playerReady;
      const response=await fetch('/api/liga',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,player:playerId(),...extra}),signal:AbortSignal.timeout(8000)});
      return {ok:response.ok,status:response.status,data:await response.json()};
    }catch(fallo){return {ok:false,status:0,data:fallo instanceof SyntaxError?{}:{error:t('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.')}}}
  }
  // Se recuerdan los códigos de tus ligas para no preguntar al servidor por el resumen si no estás en ninguna.
  const remember=codes=>saved.set('mias',codes);
  const known=()=>saved.get('mias',[]);

  function saveName(){
    const input=$('#league-name');if(!input)return;
    let value=input.value.replace(/\s+/g,' ').trim().slice(0,16);if(!value)return;if(value===visible(nickname))value=nickname;nickname=value;
    let profile={};try{profile=JSON.parse(localStorage.getItem(PROFILE))||{}}catch{}
    try{localStorage.setItem(PROFILE,JSON.stringify({...profile,name:value}))}catch{}
    if(profile.name!==value)document.dispatchEvent(new CustomEvent('faraday:apodo',{detail:{name:value}}));
    syncProfile();
  }
  // Si cambias de apodo o de avatar, se actualiza en todas tus ligas.
  async function syncProfile(){
    if(!known().length)return;
    const sent=JSON.stringify(identity());if(saved.get('perfil','')===sent)return;
    const response=await call('perfil',identity());if(response.ok)saved.set('perfil',sent);
  }

  const visible=name=>window.I18n?.apodo?.(name)??name; // «Jugador 746» se guarda en español
  const nameField=()=>`<label class="duel-name-field league-name-field"><span>${t('Tu apodo en las ligas')}</span><input id="league-name" type="text" maxlength="16" autocomplete="nickname" placeholder="${t('Cómo te verán tus amigos')}" value="${escapeHtml(visible(nickname))}"></label>`;
  const rules=`<details class="league-rules"><summary>${t('Cómo se puntúa')}</summary><ul>
<li>${t('La clasificación va de <b>lunes a domingo</b> (hora de Madrid) y empieza de cero cada semana.')}</li>
<li>${t('Cuenta tu <b>distancia media del reto de cada día</b>, jugado ese mismo día. Lo que juegas desde el archivo no cuenta.')}</li>
<li>${t('Un día que no juegas cuenta como <b>la peor distancia de la liga ese día</b>, y nunca menos de 10×. Saltarse un día nunca sale mejor que jugarlo.')}</li>
<li>${t('Gana la media más baja. Si hay empate, quien jugó más días.')}</li></ul></details>`;

  function renderLobby(message='',leagues=null){
    current=null;shell.dataset.screen='lobby';
    const list=leagues?leagues.length?`<ul class="league-list">${leagues.map(league=>`<li><button type="button" class="league-item" data-league-open="${league.code}">
<span class="league-item-main"><b>${escapeHtml(league.name)}</b><small>${league.members===1?t`${league.members} persona`:t`${league.members} personas`}${league.average!=null?t` · vas ${ordinal(league.position)} · ${avg(league.average)}`:''}</small></span>
${league.leader?`<span class="league-item-leader" title="${t`Va primero: ${escapeHtml(league.leader.name)}`}">${avatar(league.leader.avatar,'tiny')}<small>${league.leader.you?t('Tú'):escapeHtml(league.leader.name)}</small></span>`:''}<span aria-hidden="true">→</span></button></li>`).join('')}</ul>`
      :`<p class="duel-note">${t('Aún no estás en ninguna liga. Crea una y comparte el enlace con tu grupo.')}</p>`
      :`<p class="duel-note league-loading">${t('Cargando tus ligas…')}</p>`;
    const inviteCard=invite?`<div class="duel-invite league-invite">${invite.full?`<p>${t`<strong>«${escapeHtml(invite.name)}» está completa.</strong> Ya tiene ${invite.max} personas.`}</p>`
      :`<p>${t`<strong>Te han invitado a «${escapeHtml(invite.name)}».</strong> ${invite.members} de ${invite.max} personas.`}</p><button class="game-primary" type="button" data-league="accept">${t('Unirme a la liga')} <span aria-hidden="true">→</span></button>`}${window.Moderation?.tools({kind:'liga',code:invite.code},t('quien la creó'),{text:invite.name,only:'report'})||''}</div>`:'';
    content.innerHTML=`<p class="duel-kicker">${t('Ligas con amigos')}</p>
<h2 id="league-title">${t('Tu grupo, cada semana. <em>Gana quien más se acerca.</em>')}</h2>
${inviteCard}${nameField()}
<h3 class="league-subtitle">${t('Tus ligas')}</h3>${list}
<p class="form-error" id="league-error" role="alert">${escapeHtml(message)}</p>
<form class="league-create" id="league-create"><label for="league-new">${t('Crear una liga')}</label><div class="league-row"><input id="league-new" type="text" maxlength="24" autocomplete="off" placeholder="${t('P. ej. «Los del curro»')}" required><button class="game-primary" type="submit">${t('Crear')}</button></div></form>
<form class="duel-join league-join" id="league-join"><label class="sr-only" for="league-code">${t('Código de liga')}</label><input id="league-code" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="${t('¿Tienes un código?')}"><button class="game-secondary" type="submit">${t('Unirme')}</button></form>
${rules}`;
  }
  async function loadLobby(message=''){
    renderLobby(message,null);const token=++seq;
    const response=await call('mias');if(shell.hidden||current||token!==seq)return;
    if(!response.ok){
      // Sin servidor de ligas (por ejemplo, 503 mientras la migración no está aplicada) no se ofrece crear ni unirse.
      content.innerHTML=`<p class="duel-kicker">${t('Ligas con amigos')}</p><h2 id="league-title">${escapeHtml(response.data.error||t('No se han podido cargar tus ligas.'))}</h2>${!response.status&&response.data.error?'':`<p class="duel-note">${t('El reto diario y los duelos siguen funcionando. Vuelve a intentarlo más tarde.')}</p>`}<button class="game-secondary" type="button" data-league="retry" data-reintentar>${t('Reintentar')}</button>`;
      return;
    }
    listed=playerId();remember(response.data.leagues.map(league=>league.code));renderLobby(message,response.data.leagues);syncProfile();
    // El aviso va junto a los formularios, al final de la lista: si llega con la carga, se lleva a la vista.
    if(message)$('#league-error').scrollIntoView({block:'nearest'});
  }

  // El color y la forma del cuadro dicen cómo fue el día; el texto oculto se lo cuenta al lector de pantalla.
  function dayCell(day,id,today,from){
    const long=new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{weekday:'long',timeZone:'Europe/Madrid'}).format(new Date(id+'T12:00:00Z')),label=long[0].toUpperCase()+long.slice(1);
    const cell=(state,text,read=text)=>`<i class="league-day${state}" title="${label}: ${text}"><span class="sr-only">${label}: ${read}. </span></i>`;
    if(day?.played!=null){const [state,word]=day.played<2?[' is-good',t('bien')]:day.played>=5?[' is-bad',t('mal')]:['',t('regular')];return cell(' is-played'+state,times(day.played),`${times(day.played)}, ${word}`)}
    if(day?.missed!=null)return cell(' is-missed',t`sin jugar (cuenta ${times(day.missed)})`);
    return cell(`${id===today?' is-today':''}${id<from?' is-before':''}`,id<from?t('antes de crear la liga, no cuenta'):id>today?t('aún no'):t('hoy, sin jugar todavía'));
  }
  function renderLeague(league){
    current=league;shell.dataset.screen='league';
    if(lost&&league.name===lost.name&&!lost.before.includes(league.code))lost=null; // ya se ha visto
    const week=league.week,me=league.rows.find(row=>row.you),playedToday=me?.days[week.days.indexOf(week.today)]?.played!=null;
    const today=typeof currentDay!=='undefined'&&currentDay&&!playedToday?`<button class="game-primary league-play" type="button" data-league="play">${t('Jugar el reto de hoy')} <span aria-hidden="true">→</span></button>`:'';
    content.innerHTML=`<button class="duel-link league-back" type="button" data-league="back">${t('← Tus ligas')}</button>
<p class="duel-kicker">${weekLabel(week)}</p>
<h2 id="league-title">${escapeHtml(league.name)}</h2>
<div class="league-share"><span class="league-code" aria-label="${t('Código de la liga')}">${league.code}</span><span class="league-count">${t`${league.members} de ${league.max}`}</span><button class="${league.members===1?'game-primary':'game-secondary'}" type="button" data-league="share">${t('Invitar a tu grupo')}</button></div>
${league.members===1?`<p class="duel-note">${t('Comparte el enlace con tu grupo: entran con un toque y sin registrarse.')}</p>`:''}
${today}
<ol class="league-table" aria-label="${t('Clasificación de la semana')}">
<li class="league-head" aria-hidden="true"><span></span><span></span><span class="league-week">${WEEKDAYS.map(d=>`<i>${d}</i>`).join('')}</span><span>${t('Media')}</span></li>
${league.rows.map(row=>`<li class="league-row-item${row.you?' is-you':''}"><span class="league-pos">${row.average==null?'–':ordinal(row.position)}</span>
<span class="league-who">${avatar(row.avatar)}<span><b>${escapeHtml(row.name)}${badge(row.avatar)}${row.you?` <small>${t('(tú)')}</small>`:''}</b><small>${row.played===1?t`${row.played} día`:t`${row.played} días`}</small></span></span>
<span class="league-week">${row.days.map((day,i)=>dayCell(day,week.days[i],week.today,week.from||week.start)).join('')}</span>
<strong class="league-avg">${avg(row.average)}</strong></li>`).join('')}
</ol>
<p class="league-legend"><span><i class="league-day is-played is-good"></i>${t('menos de 2×')}</span><span><i class="league-day is-played"></i>${t('de 2× a 5×')}</span><span><i class="league-day is-played is-bad"></i>${t('5× o más')}</span><span><i class="league-day is-missed"></i>${t`sin jugar: cuenta la peor distancia del día (mín. ${league.missed}×)`}</span></p>
${rules}
<div class="league-foot"><button class="duel-link league-leave" type="button" data-league="leave">${t('Salir de la liga')}</button>${window.Moderation?`<button class="duel-link league-leave" type="button" data-league="report">${t('Denunciar un nombre')}</button>`:''}</div>`;
  }
  async function openLeague(code){
    const token=++seq,response=await call('ver',{code});if(shell.hidden||token!==seq)return;
    if(!response.ok){loadLobby(response.data.error||t('No se ha podido abrir la liga.'));return}
    if(!response.data.member){invite=response.data;loadLobby();return}
    renderLeague(response.data);
  }

  // Resumen de la semana pasada: el ganador (o los ganadores, si empatan) con su avatar y tu puesto.
  function renderSummary(data){
    current=null;shell.dataset.screen='summary';
    content.innerHTML=`<p class="duel-kicker">${weekLabel(data.week)}</p>
<h2 id="league-title">${t('Así acabó la semana')}</h2>
${data.leagues.map(league=>{const top=league.winners[0],won=league.winners.some(w=>w.you);return `<section class="league-summary${won?' is-winner':''}">
<p class="league-summary-name">${escapeHtml(league.name)}</p>
<div class="league-summary-winner">${avatar(top.avatar,'big')}<span class="league-crown" aria-hidden="true">👑</span></div>
<p class="league-summary-text">${won?t`<b>¡Has ganado!</b> con ${avg(top.average)}`:league.winners.length>1?t`Ganaron <b>${league.winners.map(w=>escapeHtml(w.name)).join(t(' y '))}</b> con ${avg(top.average)}`:t`Ganó <b>${escapeHtml(top.name)}</b> con ${avg(top.average)}`}</p>
<p class="league-summary-you">${won?t`${league.total} personas en la liga`:t`Quedaste <b>${ordinal(league.position)}</b> de ${league.total} · ${avg(league.average)}`}</p>
<button class="game-secondary" type="button" data-league-open="${league.code}">${t('Ver la liga de esta semana')}</button></section>`}).join('')}
<button class="game-primary league-summary-close" type="button" data-league="close">${t('Seguir')}</button>`;
  }
  // Solo con la portada libre: con algo delante (una partida, una hoja) se vuelve a probar en un momento, sin dar la semana por vista.
  const libre=()=>shell.hidden&&!document.body.classList.contains('modal-open')&&!document.querySelector('dialog[open]');
  let espera=0,mirando=false;
  async function checkSummary(){
    clearTimeout(espera);
    if(mirando||!known().length||typeof todayKey==='undefined')return;
    const last=shift(monday(todayKey),-7);if(saved.get('resumen','')===last)return;
    if(!libre()){espera=setTimeout(checkSummary,3000);return}
    mirando=true;const response=await call('resumen');mirando=false;if(!response.ok)return;
    if(!libre()){espera=setTimeout(checkSummary,3000);return}
    saved.set('resumen',response.data.week.start);
    // Medalla «Campeón de liga»: semanas ganadas en ligas de al menos dos personas. El resumen se pide una vez por semana.
    const won=response.data.leagues.filter(league=>league.total>1&&league.winners.some(winner=>winner.you)).length;
    if(won)document.dispatchEvent(new CustomEvent('faraday:liga',{detail:{won}}));
    if(response.data.leagues.length){open();renderSummary(response.data)}
  }

  // Crear con la respuesta perdida (como rescue en duel.js): antes de decir que ha fallado se mira en «mias» si la liga
  // ya está, y no se repite sin haberlo mirado. lost = la creación de la que no se sabe nada (nombre y ligas que había);
  // en cuanto se sabe vuelve a null, y se puede crear otra con el mismo nombre. listed = «mias» ya ha contestado.
  // Las dos son de un jugador: con otra cuenta no valen.
  let listed='',lost=null;
  const UNKNOWN=t('No se sabe si la liga se ha creado: se ha ido la corriente. Cuando vuelva, toca «Crear»: se comprueba antes de crear otra.');
  // El nombre tal como lo guarda el servidor (clean, lib/ligas.mjs).
  const stored=name=>Array.from(name.replace(/[<>&"'`]/g,'').replace(/\s+/g,' ').trim()).slice(0,24).join('').trim();
  // La que creó aquella petición: nueva, con ese nombre y contigo como única persona (nadie más tiene aún el código).
  const made=leagues=>lost&&leagues.find(league=>league.name===lost.name&&league.members===1&&!lost.before.includes(league.code));
  async function mine(){
    let response=await call('mias');
    if(!response.ok&&!shell.hidden){await new Promise(resolve=>setTimeout(resolve,2000));response=await call('mias')}
    return response;
  }
  async function enter(code){
    const response=await call('ver',{code});if(!response.ok||!response.data.member)return {ok:false,status:0,data:{error:UNKNOWN}};
    lost=null;return response;
  }
  async function create(leagueName){
    if(lost?.player!==playerId())lost=null;
    const name=stored(leagueName),again=lost?.name===name;
    if(again||listed!==playerId()){
      const list=await mine();if(!list.ok)return again?{...list,data:{error:UNKNOWN}}:list;
      if(again){const found=made(list.data.leagues);if(found)return enter(found.code)}
      else{listed=playerId();remember(list.data.leagues.map(league=>league.code))}
    }
    const before=again?lost.before:known(),response=await call('crear',{...identity(),leagueName});
    if(response.status&&response.status<500){lost=null;return response}
    lost={name,before,player:playerId()};
    const list=await mine();if(!list.ok)return {...response,data:{error:UNKNOWN}};
    const found=made(list.data.leagues);return found?enter(found.code):response;
  }
  // Vuelve la red con la lista delante: si la liga quedó creada, se abre como si hubiera ido bien.
  async function back(){
    const here=()=>!shell.hidden&&shell.dataset.screen==='lobby'&&lost?.player===playerId();
    if(busy||!here())return;
    busy=true;shell.classList.add('is-busy');
    const list=await mine(),found=list.ok&&here()&&made(list.data.leagues),response=found&&await call('ver',{code:found.code});busy=false;shell.classList.remove('is-busy');
    // Si entre tanto se ha abierto otra liga, no se tapa.
    if(response?.ok&&response.data.member&&here()){remember([...new Set([...known(),found.code])]);joined();renderLeague(response.data)}
  }
  window.addEventListener?.('online',back);document.addEventListener('faraday:red',({detail})=>{if(detail.conectada)back()});
  async function act(action,extra={}){
    if(busy||action!=='salir'&&window.Moderation&&!await Moderation.agree())return null;
    if(busy)return null;busy=true;saveName();shell.classList.add('is-busy');
    const response=action==='crear'?await create(extra.leagueName):await call(action,{...identity(),...extra});busy=false;shell.classList.remove('is-busy');
    if(!response.ok){const error=$('#league-error');if(error){error.textContent=response.data.error||t('No se ha podido completar.');error.scrollIntoView({block:'nearest'})}else showToast(response.data.error||t('No se ha podido completar.'));return null}
    return response.data;
  }
  async function share(league){
    const url=(window.Circuito?Circuito.link:String)(`${location.origin}${location.pathname}?liga=${league.code}`),text=t`Únete a mi liga «${league.name}» en Faraday.gg: tres estimaciones al día y clasificación cada semana. Código ${league.code}`;
    try{if(navigator.share){await navigator.share({title:t('Liga en Faraday.gg'),text,url});return}await navigator.clipboard.writeText(`${text}\n${url}`);showToast(t('Enlace copiado. Pégalo en tu grupo de WhatsApp.'))}
    catch(error){if(error?.name!=='AbortError')showToast(t('No se pudo compartir ahora mismo.'))}
  }
  function open(){
    shell.hidden=false;document.body.classList.add('modal-open');
    if(typeof toggleMenu==='function')toggleMenu(false);
    $('#league-close').focus();
  }
  function close(){
    shell.hidden=true;current=null;invite=null;invited='';seq++;
    if($('#game-shell').hidden&&$('#duel-shell').hidden)document.body.classList.remove('modal-open');
  }

  shell.addEventListener('click',async event=>{
    const opener=event.target.closest('[data-league-open]');if(opener){openLeague(opener.dataset.leagueOpen);return}
    const action=event.target.closest('[data-league]')?.dataset.league;if(!action)return;
    if(action==='retry')invited?openInvite():loadLobby();
    if(action==='back'||action==='close'){if(action==='close'&&shell.dataset.screen==='summary'){close();return}loadLobby()}
    if(action==='accept'){const league=await act('unirse',{code:invite.code});if(league){invite=null;remember([...new Set([...known(),league.code])]);joined();renderLeague(league);showToast(t`Ya estás en «${league.name}».`)}}
    if(action==='share'&&current)share(current);
    if(action==='report'&&current){
      const code=current.code;
      Moderation.pick(t('¿Qué quieres denunciar?'),[{label:t`El nombre de la liga: ${current.name}`,target:{kind:'liga',code},text:current.name,block:false},
        ...current.rows.filter(row=>!row.you).map(row=>({label:row.name,target:{kind:'liga',code,name:row.name,avatar:row.avatar},name:row.name}))]);
    }
    if(action==='play'){close();if(currentDay)openDay(currentDay)}
    // Con una sola persona, el servidor borra la liga al salir (leave, en lib/stores.mjs).
    const alone=current?.members===1;
    if(action==='leave'&&current&&window.confirm(alone?t`¿Salir de «${current.name}»? No hay nadie más: si sales, la liga se borra y su código y su enlace dejan de funcionar.`:t`¿Salir de «${current.name}»? Podrás volver a entrar con el código si queda sitio.`)){
      const code=current.code;if(await act('salir',{code})){remember(known().filter(c=>c!==code));showToast(alone?t('Liga borrada.'):t('Has salido de la liga.'));loadLobby()}
    }
  });
  content.addEventListener('submit',async event=>{
    event.preventDefault();
    if(event.target.id==='league-create'){const league=await act('crear',{leagueName:$('#league-new').value});if(league){remember([...new Set([...known(),league.code])]);joined();renderLeague(league)}}
    if(event.target.id==='league-join'){const league=await act('unirse',{code:$('#league-code').value});if(league){remember([...new Set([...known(),league.code])]);joined();renderLeague(league)}}
  });
  content.addEventListener('input',event=>{if(event.target.id==='league-code')event.target.value=event.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'')});
  content.addEventListener('change',event=>{if(event.target.id==='league-name')saveName()});
  $('#league-close').addEventListener('click',close);
  document.querySelectorAll('[data-open-league]').forEach(button=>button.addEventListener('click',()=>{nickname=readName()||nickname;open();loadLobby()}));
  document.addEventListener('faraday:look',()=>syncProfile());
  document.addEventListener('faraday:apodo',event=>{nickname=event.detail.name});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!shell.hidden&&$('#profile-shell').hidden&&!document.querySelector('dialog[open],.plus-page:not([hidden])')){event.stopImmediatePropagation();close()}},true);

  // Enlace de invitación: ?liga=CÓDIGO abre la invitación; si no, al cargar se mira si hay resumen de la semana pasada.
  // Sin red la invitación se guarda y «Reintentar» la vuelve a pedir; al cerrar la pantalla se olvida.
  let invited=(new URLSearchParams(location.search).get('liga')||'').toUpperCase();
  async function openInvite(){
    const code=invited,response=await call('ver',{code});if(invited!==code)return;
    if(response.status)invited='';
    if(response.ok&&response.data.member){remember([...new Set([...known(),code])]);renderLeague(response.data)}
    else{if(response.ok)invite=response.data;await loadLobby(response.ok?'':response.data.error||'')}
  }
  if(/^[A-Z2-9]{6}$/.test(invited)){history.replaceState(history.state,'',location.pathname);open();openInvite()}
  else{invited='';checkSummary()}
  // La app sigue viva de un día para otro: el resumen se mira también con el día nuevo (community.js) y al volver.
  document.addEventListener('faraday:dia',()=>checkSummary());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkSummary()});
})();
