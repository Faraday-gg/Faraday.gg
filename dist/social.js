// Amistades, actividad, chat directo y retos con cuentas de Faraday.
// La lista de amigos se pinta en tres sitios con una sola petición («amigos»): en el cajón (#social-friends), compacta
// en el bloque «Con amigos» de la portada (#portal-friends, que se crea aquí) y como contador en la entrada del menú.
// En el cajón y en la portada va separada en «En línea» y «Desconectados», con el personaje de cada amigo (su avatar;
// el propio viaja en el pulso). Los amigos se hacen por enlace, desde el lobby o buscando su nombre de usuario (con
// solicitud que el otro acepta). Retar es mandar por el chat el código de un duelo recién creado (Duel.create); quien
// lo recibe entra con Duel.join. Estilos: amigos.css.
(()=>{
  const t=window.I18n?.de('social')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const drawer=$('#social-drawer'),friendsSection=$('#social-friends'),chat=$('#social-chat');
  const feedback=$('#social-feedback'),messages=chat.querySelector('.social-messages'),form=$('#social-message-form');
  const field=$('#social-message'),send=form.querySelector('button');
  const searchBox=$('#social-search'),searchForm=$('#social-search-form'),searchField=$('#social-search-q'),searchResults=$('#social-search-results');
  const chatGames=$('#social-chat-games');
  const invitePattern=/^#amigo=([a-f0-9]{32})$/;
  const date=new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{day:'numeric',month:'short',timeZone:'Europe/Madrid'});
  const hour=new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{hour:window.I18n?.idioma==='en'?'numeric':'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'});
  const escape=escapeHtml;
  // RETO_MS: lo que dura vivo un reto (como en el servidor). SEEN_KEY: hasta qué mensaje de cada amigo se ha leído.
  // ASIDE_KEY: los avisos de reto apartados o aceptados. GONE: lo que se dice al llegar tarde a un reto.
  const RETO_MS=10*60_000,SEEN_KEY='faraday:amigos-leido',ASIDE_KEY='faraday:retos-apartados',GONE=t('Ese reto ya no está disponible.');
  let invite=null,enabled=null,friends=[],friend=null,opener=null;
  let generation=0,chatRequest=0,busy=false,sendRetry=null,lastInteraction=Date.now(),pendingLogin=false;
  // list = la última respuesta de «amigos» (se conserva si un refresco falla); listError = por qué no hay lista;
  // loading = la carga en curso (nunca hay dos a la vez); era = cambia con la cuenta, para descartar respuestas de la
  // anterior; known = ya se sabe si hay cuenta; wantInvite = abrir el cajón por «Invitar a un amigo»; sentLook = el
  // aspecto del avatar que ya se envió; picking = el amigo para el que se está eligiendo juego; found = la última búsqueda.
  let list=null,listError='',loading=null,era=0,known=false,wantInvite=false,sentLook='',picking=null,found=null;
  // said = los mensajes del chat abierto; touched = el que se ha tocado, que enseña «Denunciar».
  let said=[],touched='';
  let seen={};
  try{seen=JSON.parse(localStorage.getItem(SEEN_KEY)||'{}')||{}}catch{seen={}}
  const unread=player=>!!player.last&&(!seen[player.id]||player.last>seen[player.id]);
  function markSeen(player){
    if(!player?.last||seen[player.id]>=player.last)return;
    seen={...seen,[player.id]:player.last};
    try{localStorage.setItem(SEEN_KEY,JSON.stringify(seen))}catch{}
  }
  const liveReto=player=>player.reto&&Date.parse(player.reto.at)>Date.now()-RETO_MS?player.reto:null;
  const gameName=id=>(window.Duel?.GAMES||[]).find(game=>game.id===id)?.name||t('Estimación');
  // La lista de la portada: se inserta en «Con amigos», entre el botón y los atajos. PORTAL_MAX = amigos por grupo.
  const PORTAL_MAX=6,portalHost=document.querySelector('.portal-social'),portal=portalHost?document.createElement('div'):null;
  if(portal){
    portal.id='portal-friends';portal.className='portal-friends';
    const actions=portalHost.querySelector('.portal-social-actions');
    if(actions)actions.before(portal);else portalHost.append(portal);
  }
  // A dónde vuelve el foco (y desde dónde se abre el cajón) cuando no hay otro botón: el de «Con amigos».
  const homeButton=()=>$('.portal-social-open')||$('[data-open-social]');

  function consumeInvite(){
    const match=invitePattern.exec(location.hash);
    if(!match)return false;
    invite=match[1];
    try{sessionStorage.setItem('faraday:amigo',invite)}catch{}
    history.replaceState(history.state,'',location.pathname+location.search);
    return true;
  }
  function forgetInvite(){
    invite=null;
    try{sessionStorage.removeItem('faraday:amigo')}catch{}
  }
  function say(message=''){feedback.textContent=message}
  async function call(action,extra={}){
    try{
      const response=await fetch('/api/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(6500)});
      const data=await response.json();
      return {ok:response.ok,status:response.status,...data};
    }catch(fallo){return {ok:false,error:fallo instanceof SyntaxError?t('No se ha podido completar. Inténtalo de nuevo.'):t('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.')}}
  }

  function renderGuest(){
    friendsSection.innerHTML=`<h3>${invite?t('Te han invitado a conectar'):t('Conecta con tus amigos')}</h3>
      <p>${t('Entra con tu cuenta para aceptar invitaciones, buscar a tus amigos por su nombre, ver quién está en línea, chatear y retarles.')}</p>
      <button class="game-primary" type="button" data-social-login>${t('Entrar o crear cuenta')}</button>`;
  }
  // El apodo ya elegido en los duelos, las ligas o el perfil. El que se pone solo («Jugador 123») no vale para que te busquen.
  function nickname(){
    let name='';try{name=JSON.parse(localStorage.getItem('casi-casi:duelo:perfil'))?.name}catch{}
    return typeof name==='string'&&!/^Jugador \d+$/.test(name)?name:'';
  }
  // Al revés igual: sin un apodo propio en el perfil, el que se escribe al activar Amigos es el de todo el juego.
  function keepNickname(value){
    const name=value.replace(/\s+/g,' ').trim().slice(0,16);if(!name||nickname())return;
    let profile={};try{profile=JSON.parse(localStorage.getItem('casi-casi:duelo:perfil'))||{}}catch{}
    try{localStorage.setItem('casi-casi:duelo:perfil',JSON.stringify({...profile,name}))}catch{}
    document.dispatchEvent(new CustomEvent('faraday:apodo',{detail:{name}}));
  }
  function renderSetup(){
    friendsSection.innerHTML=`<h3>${invite?t('Activa tu perfil para aceptar la invitación'):t('Activa tu perfil de amigos')}</h3>
      <p>${t('Tus amistades podrán ver tu apodo, tu personaje, si estás en línea y cuándo jugaste. Con ese apodo te podrán buscar para pedirte amistad. Puedes ocultar la actividad en cualquier momento.')}</p>
      <form id="social-setup"><label for="social-name">${t('Tu apodo')}</label><input id="social-name" name="nickname" maxlength="16" autocomplete="nickname" placeholder="${t('Cómo te verán tus amigos')}" value="${escape(nickname())}" required><button class="game-primary" type="submit">${t('Activar amigos')}</button></form>`;
  }
  function activity(player){
    if(!player.activity)return t('Actividad privada');
    const played=player.played?' · '+t`Jugó el ${date.format(new Date(player.played))}`:'';
    return (player.online?t('En línea'):t('Fuera de línea'))+played;
  }
  // El personaje del amigo, de cuerpo entero, con el punto de estado. Sin aspecto, el avatar por defecto.
  // El aspecto llega del servidor (lo escribió el navegador del amigo): antes de volverse HTML pasa por
  // Avatar.normalize, que solo deja piezas del catálogo.
  const safeLook=look=>{try{return Avatar.normalize(look&&typeof look==='object'?look:{})}catch{return {}}};
  const figure=(player,dot=true)=>`<span class="friend-figure${player.online?' is-online':''}" aria-hidden="true">${window.Avatar?Avatar.render(safeLook(player.look)):''}${dot?`<i class="social-status-dot friend-dot${player.online?' is-online':''}"></i>`:''}</span>`;
  const groupsOf=all=>[['online',t('En línea'),all.filter(player=>player.online)],['offline',t('Desconectados'),all.filter(player=>!player.online)]];
  // Elegir juego para retar: un botón por juego de los duelos.
  const gamesMenu=id=>`<div class="friend-games" role="group" aria-label="${t('Elige el juego del duelo')}">${(window.Duel?.GAMES||[{id:'estimacion',name:t('Estimación')}]).map(game=>`<button type="button" class="game-secondary" data-social-game="${escape(game.id)}" data-friend="${escape(id)}">${escape(game.name)}</button>`).join('')}<button type="button" class="friend-games-cancel" data-social-game-cancel>${t('Cancelar')}</button></div>`;

  // Lista compacta de la portada. Solo se toca el DOM si cambia algo: el refresco periódico no mueve nada ni roba el foco.
  function paintPortal(){
    paintMenu();paintReto();
    if(!portal)return;
    const cta=(action,title,note)=>`<button type="button" class="friends-cta" ${action}><span><b>${title}</b>${note?`<small>${note}</small>`:''}</span><span aria-hidden="true">›</span></button>`;
    let state='loading',markup=`<p class="friends-note">${t('Cargando amigos…')}</p>`;
    if(!known);
    else if(!currentAccount){state='guest';markup=cta('data-portal-login',t('Entra para ver a tus amigos'),t('Quién está en línea, chat y retos'))}
    else if(enabled===false){state='setup';markup=cta('data-portal-open',t('Activa tu perfil de amigos'),t('Para ver quién está conectado'))}
    else if(list){
      const asks=list.requests?.recibidas?.length||0;
      const head=asks?cta('data-portal-open',asks===1?t`${escape(list.requests.recibidas[0].name)} quiere ser tu amigo`:t`${asks} solicitudes de amistad`,t('Abre Amigos para aceptarlas')):'';
      if(!list.friends.length){state='empty';markup=head+`<p class="friends-note">${t('Aún no tienes amigos aquí.')}</p>`+cta('data-portal-search',t('Busca a tus amigos'),t('Por su nombre de usuario'))+cta('data-portal-invite',t('Invita a alguien'),t('Comparte tu enlace de amistad'))}
      else{
        const row=player=>{
          const reto=liveReto(player),note=reto?t`Te reta: ${gameName(reto.game)}`:unread(player)?t('Mensaje nuevo'):activity(player);
          return `<li><button type="button" class="friend-row${reto?' has-reto':''}" data-portal-friend="${escape(player.id)}" aria-label="${t`${escape(player.name)}. ${escape(note)}. Abrir chat`}">${figure(player)}<span class="friend-text"><b>${escape(player.name)}</b><small>${escape(note)}</small></span>${reto||unread(player)?'<i class="friend-badge" aria-hidden="true"></i>':''}</button></li>`;
        };
        const groups=groupsOf(list.friends);
        state='ready';
        markup=head+groups.map(([id,label,all])=>`<section class="friends-group" data-group="${id}"><h3>${label} <span>(${all.length})</span></h3>${all.length?`<ul>${all.slice(0,PORTAL_MAX).map(row).join('')}</ul>`:`<p class="friends-none">${id==='online'?t('Nadie conectado ahora.'):t('Nadie desconectado.')}</p>`}</section>`).join('')
          +(groups.some(([,,all])=>all.length>PORTAL_MAX)?`<button type="button" class="friends-more" data-portal-open>${t`Ver todos (${list.friends.length})`}</button>`:'');
      }
    }
    else if(listError){state='error';markup=`<p class="friends-note">${t('No se han podido cargar tus amigos.')}</p>`+cta('data-portal-retry data-reintentar',t('Reintentar'),'')}
    if(portal.markup===markup)return;
    const focused=portal.contains(document.activeElement)?document.activeElement:null;
    const mark=focused&&[...focused.attributes].find(({name})=>name.startsWith('data-portal-'));
    portal.dataset.state=state;portal.innerHTML=markup;portal.markup=markup;
    if(mark)(portal.querySelector(`[${mark.name}="${CSS.escape(mark.value)}"]`)||portalHost.querySelector('.portal-social-open'))?.focus({preventScroll:true});
  }
  // La entrada «Amigos» del menú (se ve desde cualquier pantalla): cuántos amigos hay en línea y si hay algo nuevo.
  const menuNote=document.querySelector('#menu-drawer [data-open-social] small'),menuDefault=menuNote?.textContent||'';
  function paintMenu(){
    if(!menuNote)return;
    const online=list?list.friends.filter(player=>player.online).length:0;
    const news=list?list.friends.filter(player=>liveReto(player)||unread(player)).length+(list.requests?.recibidas?.length||0):0;
    const text=!list?menuDefault:[online?t`${online} en línea`:t('Nadie en línea'),news?news===1?t('1 novedad'):t`${news} novedades`:''].filter(Boolean).join(' · ');
    if(menuNote.textContent!==text)menuNote.textContent=text;
    menuNote.closest('button')?.classList.toggle('has-news',!!news);
    // La marca, también en lo que se ve sin abrir nada: el botón «Amigos» de la portada y el de las tres rayas.
    for(const button of document.querySelectorAll('.portal-social-open,.menu-toggle'))button.classList.toggle('has-news',!!news);
  }
  // Un reto de un amigo sale además como aviso con «Aceptar», en la portada o en el resumen de una partida. En mitad de
  // una partida (también entre pregunta y pregunta: taparía «Siguiente»), o con otra pantalla encima, espera a que se salga.
  const OCUPADO='dialog[open],.chest-stage,.round-timer,#game-shell:not([hidden],[data-view=summary]),#duel-shell:not([hidden]):is([data-screen=waiting],[data-screen=intro],[data-screen=question],[data-screen=reveal]),#league-shell:not([hidden]),#community-shell:not([hidden]),#circuit-shell:not([hidden]),#profile-shell:not([hidden]),#market-shell:not([hidden])';
  // aside = los avisos apartados o ya aceptados: se guardan en este aparato lo que dura el reto. Se apunta el id del mensaje,
  // que es distinto para cada destinatario, así que otra cuenta en el mismo móvil no lo hereda.
  let notice=null,aside={};
  try{aside=JSON.parse(localStorage.getItem(ASIDE_KEY)||'{}')||{}}catch{}
  function setAside(reto,on=true){
    if(!reto)return;
    aside=Object.fromEntries(Object.entries({...aside,[reto.id]:reto.at}).filter(([id,at])=>(on||id!==reto.id)&&Date.parse(at)>Date.now()-RETO_MS));
    try{localStorage.setItem(ASIDE_KEY,JSON.stringify(aside))}catch{}
  }
  // Se pregunta antes de abrir Duelos, para no cambiar de pantalla si ya no hay duelo. Devuelve '' si se puede entrar o lo
  // que hay que decir. Con un servidor que no sabe contestar, se entra como siempre.
  async function late(code){
    const data=await call('reto',{code});
    if(data.ok)return data.open===false?GONE:'';
    return data.status?'':data.error;
  }
  function paintReto(){
    const player=currentAccount&&friends.find(entry=>{const reto=liveReto(entry);return reto&&!aside[reto.id]});
    if(!player||menuOpen()||document.querySelector(OCUPADO)){if(notice)notice.hidden=true;return}
    if(!notice){
      notice=document.createElement('div');notice.className='reto-aviso';notice.setAttribute('role','status');
      notice.addEventListener('click',async event=>{
        const button=event.target.closest('button');if(!button)return;
        const reto=notice.reto;setAside(reto);notice.hidden=true;
        if(!('retoJoin' in button.dataset))return;
        // La pregunta puede tardar (red lenta): se dice desde el toque.
        window.showToast?.(t('Entrando en el duelo…'),2500);
        const stop=await late(reto.code);
        // Sin conexión, el aviso vuelve: el reto puede seguir en pie.
        if(stop){if(stop===GONE)refreshList();else setAside(reto,false);window.showToast?.(stop,4000);return}
        // Mientras tanto se ha empezado otra cosa: no se le abre el duelo encima; el aviso vuelve al salir.
        if(document.querySelector(OCUPADO)){setAside(reto,false);window.showToast?.(t('El reto te espera al salir.'),4000);return}
        const result=await Promise.resolve().then(()=>window.Duel.join(reto.code)).catch(()=>null);
        if(!result||result.error)window.showToast?.(result?.error||t('No se ha podido entrar en el duelo.'),4000);
      });
      document.body.append(notice);
    }
    const reto=liveReto(player),{game}=reto,markup=`<p>${t`<b>${escape(player.name)}</b> te reta a un duelo de ${escape(gameName(game))}`}</p><button type="button" class="reto-si" data-reto-join>${t('Aceptar')}</button><button type="button" class="reto-no" data-reto-no aria-label="${t('Ahora no')}"><i class="icon-x" aria-hidden="true"></i></button>`;
    notice.reto=reto;if(notice.markup!==markup){notice.innerHTML=markup;notice.markup=markup}
    notice.hidden=false;
  }
  portal?.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    if('portalLogin' in button.dataset){$('#home-account').click();return}
    if('portalRetry' in button.dataset){refreshList(true);return}
    if('portalInvite' in button.dataset){wantInvite=true;open(button);return}
    if('portalSearch' in button.dataset){open(button);searchField.focus();return}
    if('portalOpen' in button.dataset){open(button);return}
    // Pulsar un amigo abre el cajón en su chat.
    const player=friends.find(entry=>entry.id===button.dataset.portalFriend);
    if(player){open(button);openChat(player)}
  });
  function renderFriends(data){
    const share=new URL('/',location.origin);
    share.hash='amigo='+data.invite;
    const invitation=invite?`<div class="social-invite"><p>${t('Te han invitado a conectar como amigos.')}</p>
      <button class="game-primary" type="button" data-social-accept>${t('Aceptar amistad')}</button>
      <button class="game-secondary" type="button" data-social-dismiss>${t('Descartar')}</button></div>`:'';
    const asks=data.requests?.recibidas||[],sent=data.requests?.enviadas||[];
    const askRow=player=>`<li class="friend-card"><div class="friend-who">${figure({...player,online:false},false)}<div><b>${escape(player.name)}</b><small>${t('Quiere ser tu amigo')}</small></div></div><span class="friend-actions"><button class="game-primary" type="button" data-social-request-accept="${escape(player.id)}">${t('Aceptar')}</button><button class="game-secondary" type="button" data-social-request-reject="${escape(player.id)}" aria-label="${t`Rechazar a ${escape(player.name)}`}">${t('Rechazar')}</button></span>${window.Moderation?`<span class="friend-safety"><button type="button" data-social-ask-report="${escape(player.id)}" aria-label="${t`Denunciar a ${escape(player.name)}`}">${t('Denunciar')}</button><button type="button" data-social-ask-block="${escape(player.id)}" aria-label="${t`Bloquear a ${escape(player.name)}`}">${t('Bloquear')}</button></span>`:''}</li>`;
    const requests=asks.length?`<section class="friend-requests" aria-labelledby="social-requests-title"><h3 id="social-requests-title">${t`Solicitudes de amistad <span>(${asks.length})</span>`}</h3><ul class="social-list">${asks.map(askRow).join('')}</ul></section>`:'';
    const row=player=>{
      const reto=liveReto(player),news=unread(player);
      return `<li class="friend-card${reto?' has-reto':''}"><div class="friend-who">${figure(player)}<div><b>${escape(player.name)}</b><small>${escape(activity(player))}</small>${reto?`<small class="friend-reto">${t`Te reta a un duelo de ${escape(gameName(reto.game))}`}</small>`:''}</div></div>
        <span class="friend-actions">${reto?`<button class="game-primary" type="button" data-social-join="${escape(player.id)}">${t('Aceptar reto')}</button>`:''}<button class="game-secondary${news?' has-news':''}" type="button" data-social-chat="${escape(player.id)}" aria-label="${news?t`Chatear con ${escape(player.name)} (mensaje nuevo)`:t`Chatear con ${escape(player.name)}`}">${t('Chat')}${news?'<i class="friend-badge" aria-hidden="true"></i>':''}</button><button class="game-secondary" type="button" data-social-challenge="${escape(player.id)}" aria-expanded="${picking===player.id}" aria-label="${t`Retar a ${escape(player.name)}`}">${t('Retar')}</button></span>
        ${picking===player.id?gamesMenu(player.id):''}</li>`;
    };
    const rows=data.friends.length?groupsOf(data.friends).map(([id,label,all])=>`<h4 class="friend-group-title" id="social-group-${id}">${label} <span>(${all.length})</span></h4>${all.length?`<ul class="social-list" aria-labelledby="social-group-${id}">${all.map(row).join('')}</ul>`:`<p class="friend-none">${id==='online'?t('Ahora mismo no hay nadie conectado.'):t('No hay nadie desconectado.')}</p>`}`).join('')
      :`<p>${t('Aún no tienes amigos aquí. Búscalos por su nombre de usuario o comparte tu enlace.')}</p>`;
    const pending=sent.length?`<details class="friend-sent"><summary>${t`Solicitudes enviadas (${sent.length})`}</summary><ul class="social-list">${sent.map(player=>`<li><div class="friend-who">${figure({...player,online:false},false)}<div><b>${escape(player.name)}</b><small>${t('Esperando respuesta')}</small></div></div><button class="game-secondary" type="button" data-social-request-reject="${escape(player.id)}" aria-label="${t`Cancelar la solicitud a ${escape(player.name)}`}">${t('Cancelar')}</button>${window.Moderation?Moderation.tools({kind:'amigo',id:player.id},player.name):''}</li>`).join('')}</ul></details>`:'';
    const markup=`${invitation}${requests}<h3>${t('Tus amigos')}</h3>${rows}${pending}
      <details class="social-invite"><summary>${t('Invitar a un amigo')}</summary>
        <label for="social-link">${t('Enlace de amistad')}</label><input id="social-link" type="url" readonly value="${escape(share.href)}">
        <button class="game-primary" type="button" data-social-copy>${t('Copiar enlace')}</button>
        <button class="game-secondary" type="button" data-social-renew>${t('Renovar enlace')}</button></details>
      <label class="social-privacy"><input type="checkbox" id="social-privacy" ${data.activity?'checked':''}> ${t('Mostrar mi actividad a mis amigos')}</label>${window.Moderation?`<button class="social-block" type="button" data-mod-blocked>${t('Jugadores bloqueados')}</button>`:''}`;
    // Evita que el sondeo interrumpa la lectura del teclado o cierre el enlace al copiarlo.
    if(friendsSection.markup!==markup){
      const opened=[...friendsSection.querySelectorAll('details')].filter(details=>details.open).map(details=>details.className);
      const focused=document.activeElement;
      const control=focused?.closest('[data-social-copy],[data-social-renew],[data-social-accept],[data-social-dismiss]');
      const attribute=focused&&friendsSection.contains(focused)?focused.getAttributeNames().find(name=>/^data-social-(chat|challenge|join|game|request-accept|request-reject)$/.test(name)):null;
      const selector=focused?.id?'#'+focused.id:attribute?`[${attribute}="${CSS.escape(focused.getAttribute(attribute))}"]`:
        control?'['+control.getAttributeNames().find(name=>name.startsWith('data-social-'))+']':focused?.matches('summary')?'summary':null;
      friendsSection.innerHTML=markup;friendsSection.markup=markup;
      for(const name of opened){const details=friendsSection.querySelector(`details.${CSS.escape(name.split(' ')[0])}`);if(details)details.open=true}
      if(selector&&focused!==document.activeElement&&friendsSection.contains(focused)===false)(friendsSection.querySelector(selector)||searchField).focus({preventScroll:true});
    }
    // Quien llega desde «Invita a alguien» encuentra el enlace ya desplegado.
    if(wantInvite){wantInvite=false;const options=friendsSection.querySelector('details.social-invite');if(options){options.open=true;options.querySelector('summary').focus({preventScroll:true})}}
  }
  // Pide al servidor lo que haga falta (si el perfil está activado y la lista) y lo deja en enabled, list y listError.
  // Si ya hay una carga en marcha, es esa: portada, cajón y refresco periódico comparten la misma petición.
  function load(){
    if(loading)return loading;
    const mine=era,job=(async()=>{
      if(!currentAccount){list=null;listError='';return}
      if(enabled!==true){
        const state=await call('estado');
        if(mine!==era)return;
        if(!state.ok){listError=state.error||t('No se han podido cargar tus amigos.');return}
        enabled=state.enabled;
      }
      if(!enabled){list=null;listError='';return}
      const data=await call('amigos');
      if(mine!==era)return;
      if(data.ok&&Array.isArray(data.friends)){list=data;friends=data.friends;listError='';settleFound()}
      else if(data.status===409){enabled=false;list=null;listError=''}
      else listError=data.error||t('No se han podido cargar tus amigos.');
    })();
    loading=job;job.finally(()=>{if(loading===job)loading=null});
    return job;
  }
  // La lista del cajón, con lo que se sabe ahora. No pinta mientras se ve un chat o hay un cambio a medias.
  function paintDrawer(){
    searchBox.hidden=!(drawer.open&&!friend&&currentAccount&&enabled&&list);
    if(!drawer.open||friend||busy)return;
    if(!currentAccount){renderGuest();return}
    if(enabled===false){if(!friendsSection.querySelector('#social-setup'))renderSetup();return}
    if(list){renderFriends(list);return}
    // El error y el «Cargando» se pintan una vez: un refresco que vuelve a fallar no quita el foco de «Reintentar».
    if(listError){if(!friendsSection.querySelector('[data-social-retry]')){friendsSection.innerHTML=`<button class="game-secondary" type="button" data-social-retry data-reintentar>${t('Reintentar')}</button>`;friendsSection.markup='';say(listError)}return}
    if(!friendsSection.querySelector('.friend-loading')){friendsSection.innerHTML=`<p class="friend-loading">${t('Cargando amigos…')}</p>`;friendsSection.markup=''}
  }
  function paint(){paintPortal();paintDrawer()}
  // retry = el jugador pide volver a intentarlo: se quita el error y se ve «Cargando» mientras tanto.
  async function refreshList(retry=false){
    const mine=era;
    if(retry)listError='';
    paint();
    await load();
    if(mine===era)paint();
  }

  // ---------- Búsqueda por nombre de usuario ----------
  function paintResults(){
    if(!found){searchResults.innerHTML='';return}
    if(!found.length){searchResults.innerHTML=`<li class="friend-none">${t('No hay nadie con ese nombre.')}</li>`;return}
    const action=player=>player.status==='amigo'?`<button class="game-secondary" type="button" data-social-chat="${escape(player.id)}">${t('Chat')}</button>`
      :player.status==='enviada'?`<span class="friend-tag">${t('Solicitud enviada')}</span>`
      :player.status==='recibida'?`<button class="game-primary" type="button" data-social-request-accept="${escape(player.id)}">${t('Aceptar')}</button>`
      :`<button class="game-primary" type="button" data-social-request="${escape(player.token)}" aria-label="${t`Añadir a ${escape(player.name)}`}">${t('Añadir')}</button>`;
    searchResults.innerHTML=found.map(player=>`<li><div class="friend-who">${figure({...player,online:false},false)}<div><b>${escape(player.name)}</b>${player.status==='amigo'?`<small>${t('Ya sois amigos')}</small>`:''}</div></div>${action(player)}${window.Moderation?Moderation.tools({kind:'perfil',name:player.name,token:player.token},player.name):''}</li>`).join('');
  }
  // Quien ya sale en «Tus amigos» deja de verse como «Solicitud enviada» (o «Aceptar») en lo que se buscó.
  function settleFound(){
    let changed=false;
    for(const player of found||[])if(player.status!=='amigo'&&player.id&&friends.some(entry=>entry.id===player.id)){player.status='amigo';changed=true}
    if(changed)paintResults();
  }
  searchForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const q=searchField.value.trim();
    if(q.length<2){say(t('Escribe al menos dos letras del nombre de usuario.'));return}
    const mine=era;say(t('Buscando…'));
    const data=await call('buscar',{q});
    if(mine!==era)return;
    if(!data.ok){say(data.error);return}
    found=data.results;paintResults();
    say(!found.length?'':found.length===1?t`Un resultado para «${q}».`:t`${found.length} resultados para «${q}».`);
  });
  searchResults.addEventListener('click',async event=>{
    const button=event.target.closest('[data-social-request]');
    if(!button||busy)return;
    const player=found?.find(entry=>entry.token===button.dataset.socialRequest);
    if(!player)return;
    busy=true;button.disabled=true;
    const data=await call('solicitar',{name:player.name,token:player.token});
    busy=false;
    if(!data.ok){button.disabled=false;say(data.error);return}
    if(data.friend){player.status='amigo';player.id=data.friend.id;say(t`Ahora ${player.name} y tú sois amigos.`)}
    else{player.status='enviada';player.id=data.id;say(t`Solicitud enviada a ${player.name}.`)}
    paintResults();refreshList();
  });

  // ---------- Chat ----------
  function drawMessages(list){
    said=list;
    const nearBottom=messages.scrollHeight-messages.scrollTop-messages.clientHeight<68;
    const item=message=>{
      const when=`<time datetime="${escape(message.at)}">${date.format(new Date(message.at))} · ${hour.format(new Date(message.at))}</time>`;
      if(message.kind==='reto'){
        // closed = el servidor dice que ese duelo ya no espera rival (cancelado o jugado).
        const live=Date.parse(message.at)>Date.now()-RETO_MS,game=escape(gameName(message.game));
        const body=message.mine?t`Has retado a un duelo de <b>${game}</b>.`:t`Te reta a un duelo de <b>${game}</b>.`;
        const join=!live?`<small>${t('Reto caducado')}</small>`:message.closed?`<small>${t('Reto cerrado')}</small>`:message.mine?'':`<button class="game-primary" type="button" data-social-join-code="${escape(message.code)}">${t('Aceptar reto')}</button>`;
        return `<li class="is-reto${message.mine?' mine':''}"><span class="sr-only">${message.mine?t('Tú: '):t('Tu amigo: ')}</span>⚔ ${body} ${join}${when}</li>`;
      }
      return `<li${message.mine?' class="mine"':window.Moderation?` data-social-message="${escape(message.id)}"`:''}><span class="sr-only">${message.mine?t('Tú: '):t('Tu amigo: ')}</span>${escape(message.text)}${when}${message.mine||message.id!==touched?'':'<button type="button" class="social-report" data-social-report>'+t('Denunciar')+'</button>'}</li>`;
    };
    const markup=list.length?list.map(item).join(''):`<li>${t('Todavía no hay mensajes. Saluda o rétale a un duelo.')}</li>`;
    if(markup===messages.markup)return;
    messages.innerHTML=markup;messages.markup=markup;
    if(nearBottom)messages.scrollTop=messages.scrollHeight;
  }
  async function refreshChat(){
    if(!drawer.open||!friend||busy)return;
    const sequence=++chatRequest,id=friend.id;
    const data=await call('chat',{id});
    if(!drawer.open||friend?.id!==id||sequence!==chatRequest||busy)return;
    // Lo que se ve en el chat ya está leído.
    if(data.ok){if(!messages.innerHTML)say();drawMessages(data.messages);markSeen({id,last:data.messages.findLast(message=>!message.mine)?.at})}
    else if(data.status===404){back();say(data.error)}
    else if(!messages.innerHTML)say(data.error);
  }
  function chatHead(player){
    $('#social-chat-title').textContent=player.name;
    $('#social-chat-status').textContent=activity(player);
    const face=$('#social-chat-face'),markup=figure(player);
    if(face.markup!==markup){face.innerHTML=markup;face.markup=markup}
  }
  function openChat(player){
    friend=player;sendRetry=null;field.value='';messages.innerHTML='';messages.markup='';picking=null;said=[];touched='';
    chatGames.hidden=true;chatGames.innerHTML='';
    chatHead(player);markSeen(player);
    friendsSection.hidden=true;searchBox.hidden=true;chat.hidden=false;say();
    field.focus();refreshChat();paintPortal();
  }
  function back(){
    const id=friend?.id;
    friend=null;chat.hidden=true;friendsSection.hidden=false;say();refreshList();
    // El foco vuelve a ese amigo en la lista; si ya no está (amistad bloqueada, otra cuenta), al botón de cerrar.
    if(id)(friendsSection.querySelector(`[data-social-chat="${CSS.escape(id)}"]`)||drawer.querySelector('[data-social-close]'))?.focus();
  }

  // ---------- Retos ----------
  // Crea el duelo (se abre su pantalla de espera detrás del cajón), manda el código por el chat y cierra el cajón.
  // Si el mensaje no sale, el duelo se cancela: nadie va a entrar en él.
  async function challenge(player,game){
    if(busy)return;
    if(!window.Duel?.create){say(t('Los duelos no están disponibles ahora mismo.'));return}
    busy=true;say(t`Creando el duelo para ${player.name}…`);
    let made=null;
    try{made=await window.Duel.create({game,rival:player.name})}catch{}
    if(!made?.code){busy=false;say(made?.error||t('No se ha podido crear el duelo.'));return}
    const data=await call('retar',{id:player.id,game,code:made.code,message:crypto.randomUUID()});
    busy=false;picking=null;chatGames.hidden=true;
    if(!data.ok){await Promise.resolve(window.Duel.cancel?.()).catch(()=>{});say(data.error||t('No se ha podido enviar el reto.'));paintDrawer();return}
    drawer.close();
  }
  // Entra en el duelo de un reto. Si sale bien, el cajón se cierra y queda el duelo a la vista.
  async function joinDuel(code){
    if(busy)return;
    if(!window.Duel?.join){say(t('Los duelos no están disponibles ahora mismo.'));return}
    busy=true;say(t('Entrando en el duelo…'));
    const stop=await late(code);
    if(stop){busy=false;say(stop);if(stop===GONE){refreshList();refreshChat()}return}
    const reto=friends.map(liveReto).find(one=>one?.code===code);
    let result=null;
    try{result=await window.Duel.join(code)}catch{}
    busy=false;
    if(!result||result.error){say(result?.error||t('No se ha podido entrar en el duelo.'));return}
    setAside(reto);drawer.close();
  }

  function open(button){
    if(drawer.open)return;
    if(menuOpen())toggleMenu(false);
    opener=button;friendsSection.innerHTML=friendsSection.markup='';say();drawer.showModal();refreshList(true);
  }
  drawer.addEventListener('close',()=>{
    // Cerrada, una invitación no vuelve a salir sola. Solo espera la de quien ha ido a entrar con su cuenta.
    if(!pendingLogin)forgetInvite();
    generation++;chatRequest++;busy=false;friend=null;wantInvite=false;picking=null;chat.hidden=true;friendsSection.hidden=false;searchBox.hidden=true;
    const fallback=$('#game-shell').hidden?homeButton():$('#menu-toggle');
    // Si la lista de la portada se repintó mientras tanto, el foco vuelve al mismo amigo.
    const row=opener?.dataset.portalFriend&&!opener.isConnected?portal.querySelector(`[data-portal-friend="${CSS.escape(opener.dataset.portalFriend)}"]`):null,target=row||opener;
    (target?.getClientRects().length&&!target.closest('[inert]')?target:fallback)?.focus({preventScroll:true});
    paintPortal();
  });
  $('#auth-dialog').addEventListener('close',()=>{if(pendingLogin&&!currentAccount){pendingLogin=false;forgetInvite()}});
  document.querySelectorAll('[data-open-social]').forEach(button=>button.addEventListener('click',()=>open(button)));
  drawer.addEventListener('click',event=>{
    if(event.target===drawer&&(event.clientX<drawer.getBoundingClientRect().left))drawer.close();
    if(event.target.closest('[data-social-close]'))drawer.close();
    const league=event.target.closest('[data-social-league]'),circuit=event.target.closest('[data-social-circuit]'),duel=event.target.closest('[data-social-duel]');
    if(league||circuit||duel){
      const shortcut=duel?'[data-open-duel-friends]':league?'#menu-drawer [data-open-league]':'#menu-drawer [data-open-circuit]';
      drawer.addEventListener('close',()=>$(shortcut)?.click(),{once:true});
      drawer.close();
      return;
    }
    if(event.target.closest('[data-social-back]'))back();
    if(event.target.closest('[data-social-login]')){
      pendingLogin=true;
      drawer.addEventListener('close',()=>$('#home-account').click(),{once:true});
      drawer.close();
    }
    const chatButton=event.target.closest('[data-social-chat]');
    const player=chatButton&&friends.find(entry=>entry.id===chatButton.dataset.socialChat);
    if(player)openChat(player);
    else if(chatButton)refreshList().then(()=>{const fresh=friends.find(entry=>entry.id===chatButton.dataset.socialChat);if(fresh)openChat(fresh)});
    // Retar: primero se elige el juego (en la fila del amigo o bajo la cabecera del chat).
    const pick=event.target.closest('[data-social-challenge]');
    if(pick){picking=picking===pick.dataset.socialChallenge?null:pick.dataset.socialChallenge;friendsSection.markup='';paintDrawer();friendsSection.querySelector(`[data-friend="${CSS.escape(pick.dataset.socialChallenge)}"]`)?.focus()}
    if(event.target.closest('[data-social-chat-challenge]')&&friend){
      chatGames.hidden=!chatGames.hidden;
      if(!chatGames.hidden){chatGames.innerHTML=gamesMenu(friend.id);chatGames.querySelector('button')?.focus()}
    }
    if(event.target.closest('[data-social-game-cancel]')){
      const wasChat=!chatGames.hidden;
      picking=null;chatGames.hidden=true;friendsSection.markup='';paintDrawer();
      if(wasChat)drawer.querySelector('[data-social-chat-challenge]')?.focus();
    }
    const game=event.target.closest('[data-social-game]');
    if(game){const target=friends.find(entry=>entry.id===game.dataset.friend)||friend;if(target)challenge(target,game.dataset.socialGame)}
    const join=event.target.closest('[data-social-join]');
    if(join){const reto=liveReto(friends.find(entry=>entry.id===join.dataset.socialJoin)||{});if(reto)joinDuel(reto.code);else say(t('Ese reto ya ha caducado.'))}
    const joinCode=event.target.closest('[data-social-join-code]');
    if(joinCode)joinDuel(joinCode.dataset.socialJoinCode);
    // Solicitudes por nombre: aceptar la recibida; rechazarla, o cancelar la enviada.
    const accept=event.target.closest('[data-social-request-accept]');
    if(accept)mutate('aceptar',{id:accept.dataset.socialRequestAccept});
    const reject=event.target.closest('[data-social-request-reject]');
    if(reject)mutate('rechazar',{id:reject.dataset.socialRequestReject});
    // Quien pide amistad también se puede denunciar o bloquear: rechazarla no impide que insista.
    const suspect=event.target.closest('[data-social-ask-report],[data-social-ask-block]');
    if(suspect){
      const id=suspect.dataset.socialAskReport||suspect.dataset.socialAskBlock,who=list?.requests?.recibidas?.find(entry=>entry.id===id);
      if(who)Moderation[suspect.dataset.socialAskReport?'report':'block']({kind:'amigo',id},{name:who.name});
    }
    if(event.target.closest('[data-social-retry]')){say();refreshList(true)}
    if(event.target.closest('[data-social-dismiss]')){forgetInvite();refreshList()}
    if(event.target.closest('[data-social-copy]')){
      const link=$('#social-link');link.select();
      navigator.clipboard?.writeText(link.value)?.then(()=>say(t('Enlace copiado.')),()=>say(t('Copia el enlace seleccionado.')))??say(t('Copia el enlace seleccionado.'));
    }
    if(event.target.closest('[data-social-accept]'))mutate('agregar',{code:invite});
    if(event.target.closest('[data-social-renew]')&&confirm(t('¿Renovar tu enlace? El anterior dejará de funcionar.')))mutate('renovar');
    // Denunciar: tocando un mensaje suyo o, desde debajo del chat, eligiéndolo en una lista.
    const bubble=event.target.closest('[data-social-message]'),about=message=>({target:{kind:'amigo',id:friend.id,...(message?{message:message.id}:{})},name:friend.name,text:message?.text||'',friend:true});
    if(bubble&&friend){
      const message=said.find(entry=>entry.id===bubble.dataset.socialMessage);
      if(event.target.closest('[data-social-report]')&&message){const one=about(message);Moderation.report(one.target,one)}
      else if(!String(getSelection()).trim()){touched=touched===bubble.dataset.socialMessage?'':bubble.dataset.socialMessage;drawMessages(said);messages.querySelector('.social-report')?.scrollIntoView({block:'nearest'})}
    }
    if(event.target.closest('[data-social-report-chat]')&&friend){
      const theirs=said.filter(message=>!message.mine&&message.kind!=='reto').slice(-20).reverse();
      Moderation.pick(t('¿Qué quieres denunciar?'),[{label:t`Su apodo: ${friend.name}`,...about()},...theirs.map(message=>({label:t`«${message.text.length>90?message.text.slice(0,88)+'…':message.text}»`,...about(message)}))]);
    }
    if(event.target.closest('[data-social-block]')&&friend&&confirm(t('¿Bloquear esta amistad? Se borrará vuestra conversación y dejaréis de aparecer en la lista del otro.')))mutate('bloquear',{id:friend.id});
  });

  async function mutate(action,extra={}){
    if(busy)return;
    busy=true;const serial=generation,asked=list?.requests?.recibidas?.some(player=>player.id===extra.id);
    const data=await call(action,extra);
    // Una carga que empezó antes del cambio trae la lista de antes: no vale, se pide otra al acabar.
    const stale=loading;
    if(serial!==generation||!drawer.open){if(data.ok)(stale||Promise.resolve()).then(()=>refreshList());return}
    busy=false;
    if(data.ok){
      if(action==='activar'){enabled=true;friendsSection.markup='';pulse();keepNickname(extra.name)}
      if(action==='agregar')forgetInvite();
      if(action==='bloquear'){if(list){list={...list,friends:list.friends.filter(player=>player.id!==extra.id)};friends=list.friends}back()}
      // La búsqueda que se está viendo refleja la solicitud aceptada o rechazada.
      if(found&&(action==='aceptar'||action==='rechazar')){found=found.map(player=>player.id===extra.id?{...player,status:action==='aceptar'?'amigo':'',id:action==='aceptar'?player.id:undefined}:player);paintResults()}
      if(stale)await stale;
      await refreshList();
      if(serial!==generation||!drawer.open)return;
      say(({activar:t('Perfil de amigos activado.'),agregar:t('Amistad aceptada.'),aceptar:t('Amistad aceptada.'),rechazar:asked?t('Solicitud rechazada.'):t('Solicitud retirada.'),renovar:t('Enlace renovado.'),privacidad:t('Preferencia guardada.'),bloquear:t('Amistad bloqueada.')})[action]);
    }else{
      if(action==='agregar'&&data.status===404){forgetInvite();paintDrawer()} // Ese enlace ya no vale: fuera la invitación.
      say(data.error);
      if(action==='privacidad'&&$('#social-privacy'))$('#social-privacy').checked=!extra.activity;
    }
  }

  // Antes de poner apodo o escribir se aceptan las normas de convivencia, una sola vez (moderacion.js).
  const agree=()=>window.Moderation?Moderation.agree():true;
  drawer.addEventListener('submit',async event=>{
    if(event.target.id!=='social-setup')return;
    event.preventDefault();if(await agree())mutate('activar',{name:$('#social-name').value});
  });
  drawer.addEventListener('change',event=>{
    if(event.target.id==='social-privacy')mutate('privacidad',{activity:event.target.checked});
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!friend||busy)return;
    const text=field.value.trim();if(!text||!await agree()||!friend||busy)return;
    if(!sendRetry||sendRetry.text!==text)sendRetry={text,message:crypto.randomUUID()};
    busy=true;send.disabled=true;field.readOnly=true;
    const serial=generation,id=friend.id,data=await call('enviar',{id,...sendRetry});
    send.disabled=false;field.readOnly=false;
    if(serial!==generation)return;
    busy=false;
    if(friend?.id!==id)return;
    if(data.ok){field.value='';sendRetry=null;say();await refreshChat();messages.scrollTop=messages.scrollHeight}
    else if(data.status===404){back();say(data.error)}
    else say(data.error);
    if(friend?.id===id)field.focus();
  });

  // El pulso lleva el aspecto del avatar, para que los amigos vean tu personaje en su lista.
  const myLook=()=>{const look=window.Progress?.look?.();return look&&typeof look==='object'?look:null};
  function pulse(played=false){
    if(!currentAccount||enabled!==true||document.hidden)return;
    if(!played&&Date.now()-lastInteraction>=5*60_000)return;
    const look=myLook();sentLook=look?JSON.stringify(look):'';
    call('pulso',{played,...(look?{look}:{})});
  }
  // Al cambiar de cuenta (entrar, salir u otra): se olvida la lista anterior y se carga la de la cuenta nueva, también
  // con el cajón cerrado, para la portada.
  async function syncAccount(){
    era++;loading=null;list=null;listError='';friends=[];enabled=null;known=true;sentLook='';found=null;picking=null;paintResults();
    generation++;chatRequest++;busy=false;friendsSection.markup='';
    if(drawer.open)back();
    const mine=era;await refreshList();
    if(mine!==era||!currentAccount)return;
    if(enabled)pulse();
    if(pendingLogin){
      pendingLogin=false;
      const auth=$('#auth-dialog');
      if(auth.open)auth.addEventListener('close',()=>open(homeButton()),{once:true});
      else open(homeButton());
    }
  }
  document.addEventListener('faraday:cuenta',syncAccount);
  // Bloquear desde una denuncia corta la amistad: se sale de la conversación y se vuelve a pedir la lista.
  document.addEventListener('faraday:bloqueo',({detail})=>{
    // A quien se acaba de bloquear desde la búsqueda (o su solicitud) se le quita de los resultados.
    if(detail?.on)say(); // «Solicitud enviada a…» ya no vale.
    const gone=detail?.target;if(detail?.on&&found&&(gone?.token||gone?.kind==='amigo')){found=found.filter(player=>gone.token?player.token!==gone.token:player.id!==gone.id);paintResults()}
    if(!currentAccount)return;if(detail?.on&&detail.target?.kind==='amigo'&&friend)back();refreshList(true)});
  // Una amistad recién hecha en el lobby (lobby.js avisa a los dos al aceptarse): «Con amigos» se recarga ya, sin
  // esperar al refresco periódico. Una carga que estuviera en marcha es de antes de la amistad: se espera y se pide
  // otra. El servidor puede haber creado el perfil de amigos en ese momento, así que se vuelve a preguntar si lo hay.
  document.addEventListener('faraday:lobby-amistad',()=>{
    if(!currentAccount)return;
    const mine=era;
    (loading||Promise.resolve()).catch(()=>{}).then(()=>{if(mine!==era)return;if(enabled===false)enabled=null;refreshList()});
  });
  for(const event of ['pointerdown','keydown','focus'])window.addEventListener(event,()=>{lastInteraction=Date.now()},{passive:true});
  for(const event of ['faraday:answer','faraday:duel','faraday:played'])document.addEventListener(event,()=>pulse(true));
  // Al cambiarse de ropa (el perfil avisa al cerrarse), el aspecto nuevo sale sin esperar al pulso del minuto.
  document.addEventListener('faraday:look',()=>{const look=myLook();if(look&&JSON.stringify(look)!==sentLook)pulse()});
  // La lista se refresca mientras se vea en algún sitio: en la portada (sin un juego ni el perfil encima) o en el cajón,
  // con el jugador presente en los últimos minutos (como el pulso). Así también llegan los retos y los mensajes nuevos,
  // y el contador del menú sigue al día dentro de los juegos.
  const portalLive=()=>!!portal?.getClientRects().length&&!document.body.classList.contains('modal-open');
  const listLive=()=>!document.hidden&&!friend&&enabled&&Date.now()-lastInteraction<5*60_000&&(drawer.open||portalLive()||!!menuNote);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){lastInteraction=Date.now();pulse();if(listLive())refreshList()}});
  setInterval(()=>{if(!document.hidden&&friend)refreshChat()},6000);
  setInterval(()=>{if(listLive())refreshList()},24000);
  setInterval(()=>pulse(),60000);
  setInterval(paintReto,500); // el aviso del reto se quita al empezar una partida y vuelve al salir
  // Con el chat abierto, la cabecera (en línea o no) se pone al día con la lista.
  setInterval(()=>{if(friend){const fresh=friends.find(entry=>entry.id===friend.id);if(fresh){friend=fresh;chatHead(fresh);markSeen(fresh)}}},6000);
  window.addEventListener('hashchange',()=>{if(consumeInvite()){friendsSection.innerHTML=friendsSection.markup='';if(drawer.open)back();else open(homeButton())}});

  // La invitación de quien ha ido a entrar con su cuenta se recupera al volver a cargar, salvo que se haya llegado con otro
  // enlace: vale el último. Los demás archivos limpian la dirección al cargar, así que se mira la original.
  if(!consumeInvite())try{
    const {searchParams}=new URL(performance.getEntriesByType('navigation')[0]?.name||location.href);
    if(['duelo','liga','de','intercambio','vitrina','ascension'].some(key=>searchParams.has(key)))forgetInvite();
    else invite=sessionStorage.getItem('faraday:amigo');
  }catch{}
  paintPortal();
  playerReady.then(()=>{
    // La lista de la portada se carga al entrar, sin abrir el cajón (si faraday:cuenta ya la está cargando, es esa).
    if(currentAccount&&enabled===null&&!loading)syncAccount();
    else if(!known){known=true;paintPortal()}
    if(invite)open(homeButton());
  });
})();
