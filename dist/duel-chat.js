// Chat de la partida en los duelos (decisión 0040): reacciones con un toque, frases ya escritas y mensajes cortos.
// El servidor guarda los mensajes dentro del duelo (lib/duelos.mjs) y llegan con la misma consulta de cada segundo;
// aquí solo se pintan: un botón con el número de mensajes sin leer, el panel del chat y bocadillos junto al marcador.
// duel.js conecta el envío (connect) y pasa cada estado nuevo (update).
(()=>{
  const t=window.I18n?.de('duel-chat')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  // Mismas claves que CHAT en lib/duelos.mjs: el servidor rechaza cualquier otra.
  const REACTIONS={ok:'👍',risa:'😂',sorpresa:'😮',sudor:'😅',fuego:'🔥',miedo:'😱',cerebro:'🤯',aplauso:'👏',pensar:'🤔',llorar:'😭'};
  const PHRASES={suerte:t('¡Suerte!'),igualmente:t('¡Igualmente!'),bien:t('¡Bien jugado!'),casi:t('¡Casi casi!'),uff:t('Uff, por los pelos'),'ni-idea':t('Ni idea de esta'),facil:t('Esta era fácil'),remontada:t('Aún puedo remontar'),gg:t('GG'),revancha:t('¿La revancha?'),gracias:t('¡Gracias!'),vamos:t('¡Vamos!')};
  // Las frases que encajan con cada momento salen primero; el resto, detrás.
  const FIRST={intro:['suerte','igualmente','vamos'],question:['ni-idea','facil','uff','pensar'],reveal:['bien','casi','uff','remontada','gracias'],finished:['gg','revancha','gracias','bien']};
  const KEY='casi-casi:duelo:chat-texto',MAX=140;
  const shell=document.getElementById('duel-shell'),hud=document.getElementById('duel-hud'),panelHost=shell?.querySelector('.duel-panel');
  if(!shell||!hud||!panelHost)return;
  const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const soloFrases=!!window.FaradayApp?.ios;let showText=true;try{showText=JSON.parse(localStorage.getItem(KEY))??true}catch{}
  if(soloFrases)showText=false;

  const dock=document.createElement('div');dock.className='chat-dock';dock.hidden=true;
  dock.innerHTML=`<section class="duel-chat" id="duel-chat" hidden aria-labelledby="duel-chat-title">
  <header class="chat-head"><b id="duel-chat-title">${t('Chat')}</b><button type="button" class="chat-x" data-chat="close" aria-label="${t('Cerrar el chat')}"><i class="icon-x" aria-hidden="true"></i></button></header>
  <ol class="chat-log" id="chat-log" aria-live="polite" aria-relevant="additions"></ol>
  <div class="chat-reactions" role="group" aria-label="${t('Reacciones')}">${Object.entries(REACTIONS).map(([id,emoji])=>`<button type="button" data-react="${id}" aria-label="${t`Reaccionar ${emoji}`}">${emoji}</button>`).join('')}</div>
  <div class="chat-phrases" id="chat-phrases" role="group" aria-label="${t('Frases rápidas')}"></div>
  <p class="chat-note" id="chat-note" role="status"></p>
  <form class="chat-form" id="chat-form"><label class="sr-only" for="chat-input">${t('Mensaje')}</label><input id="chat-input" type="text" maxlength="${MAX}" autocomplete="off" enterkeyhint="send" placeholder="${t('Escribe un mensaje…')}"><button type="submit" aria-label="${t('Enviar')}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg></button></form>
  <div class="chat-foot"><label class="chat-mute"><input type="checkbox" id="chat-show-text"${showText?' checked':''}> ${t('Ver los mensajes escritos del rival')}</label><span class="chat-safety" id="chat-safety" hidden><button type="button" data-chat="report">${t('Denunciar')}</button><button type="button" data-chat="block">${t('Bloquear')}</button></span><span class="chat-error" id="chat-error" role="alert"></span></div>
</section>
<p class="chat-peek" id="chat-peek" aria-hidden="true"></p>
<button type="button" class="chat-fab" data-chat="toggle" aria-controls="duel-chat" aria-expanded="false" aria-label="${t('Abrir el chat')}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5h16v10H9.5L5 19.5v-4H4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" stroke-width="2.8"/></svg><span class="chat-badge" id="chat-badge" hidden></span></button>`;
  panelHost.append(dock);
  const box=dock.querySelector('#duel-chat'),log=dock.querySelector('#chat-log'),fab=dock.querySelector('.chat-fab'),badge=dock.querySelector('#chat-badge');
  const input=dock.querySelector('#chat-input'),error=dock.querySelector('#chat-error'),phrases=dock.querySelector('#chat-phrases'),peek=dock.querySelector('#chat-peek');

  let bridge=null,duelId='',seen=new Set(),unread=0,phase='',sending=false,errorTimer=0,peekTimer=0;
  const isOpen=()=>!box.hidden;
  const displayName=name=>window.Duel?.displayName?.(name)??name;
  const content=m=>m.kind==='reaction'?REACTIONS[m.value]:m.kind==='phrase'?PHRASES[m.value]:m.value;
  const hidden=m=>m.kind==='text'&&m.from==='rival'&&!showText;
  // A quién se ha bloqueado en este duelo (asientos y apodo): de esa persona no se enseña nada, ni lo de antes. Se recuerda en
  // la pestaña, para que al recargar no vuelva a verse lo que escribió.
  const BLOCKED='casi-casi:duelo:bloqueado';let barred={id:'',seats:[],name:''},last=null;try{barred={...barred,...JSON.parse(sessionStorage.getItem(BLOCKED)||'{}')}}catch{}
  const mine=()=>!!duelId&&barred.id===duelId,free=seat=>!mine()||!barred.seats.includes(seat);
  const muted=m=>m.from==='rival'&&!free(m.seat??1-last?.you);
  const visible=messages=>messages.filter(m=>!muted(m)&&!(soloFrases&&hidden(m)));
  // En el 1 vs 1, un bloqueo cierra el chat a los dos (el servidor manda `closed` sin decir quién ha bloqueado a quién).
  const shut=()=>last?.size!==3&&(mine()||!!last?.closed);
  // A quién se puede denunciar o bloquear, con su último mensaje escrito si lo hay. En los duelos de tres son dos: se elige.
  // En la app, el texto de un desconocido tampoco se cita al denunciarlo (norma 1.2 de Apple): lo copia el servidor.
  function suspects(){
    const three=last?.size===3;
    return (last?.players||[]).flatMap((one,seat)=>{
      if(seat===last.you)return [];
      const text=(last.chat||[]).findLast(m=>m.from==='rival'&&m.kind==='text'&&(!three||m.seat===seat)),name=one.name||t('tu rival');
      return [{label:name,name,target:{kind:'duelo',id:duelId,...(three?{seat}:{})},n:text?.n,text:text&&soloFrases?t('Mensaje escrito (en la app no se ve)'):text?.value||'',block:free(seat)}];
    });
  }

  function bubbleHtml(m){
    if(m.kind==='reaction')return `<span class="chat-emoji">${REACTIONS[m.value]||''}</span>`;
    if(hidden(m))return `<span class="chat-hidden">${t('Mensaje escrito oculto')}</span>`;
    return `<span class="chat-text${m.kind==='phrase'?' is-phrase':''}">${esc(content(m)||'')}</span>`;
  }
  // Lo que no se ve en el chat se explica en una línea, y lo que no se puede usar no se enseña.
  function renderNote(messages){
    const rivals=(last?.players||[]).filter((one,seat)=>seat!==last.you),away=soloFrases?[]:rivals.filter(one=>one.app),names=list=>list.map(one=>displayName(one.name)).join(t(' y '));
    const unseen=soloFrases?[...new Set(messages.filter(m=>hidden(m)&&!muted(m)).map(m=>displayName((bridge?.speaker?.(m)||bridge?.rival())?.name)))].filter(Boolean):[];
    const note=mine()?t`Has bloqueado a ${blockedName()}: no os llega nada el uno del otro.`:shut()?t('El chat está cerrado en este duelo.')
      :unseen.length>1?t`${unseen.join(t(' y '))} han escrito un mensaje, pero aquí solo se ven frases y reacciones.`
      :unseen.length?t`${unseen[0]} ha escrito un mensaje, pero aquí solo se ven frases y reacciones.`
      :away.length>1?t`${names(away)} juegan desde la app: solo les llegan las frases y las reacciones.`
      :away.length?t`${names(away)} juega desde la app: solo le llegan las frases y las reacciones.`:'';
    const line=dock.querySelector('#chat-note');if(line.textContent!==note)line.textContent=note;
    const deaf=rivals.length>0&&away.length===rivals.length;
    dock.classList.toggle('is-shut',shut());dock.classList.toggle('no-text',soloFrases||deaf);
    const block=dock.querySelector('[data-chat=block]'),all=mine()&&(last?.size!==3||barred.seats.length>1);block.disabled=all;block.textContent=all?t('Bloqueado'):t('Bloquear');
  }
  // El lector anuncia lo que se añade a la lista: se ponen solo los mensajes nuevos y los demás no se tocan.
  function paint(rows){
    const keys=new Set(rows.map(([n])=>n));
    for(const old of [...log.children])if(!keys.has(old.dataset.n))old.remove();
    rows.forEach(([n,html],i)=>{
      let item=log.children[i];
      if(item?.dataset.n!==n){const holder=document.createElement('template');holder.innerHTML=html;item=log.insertBefore(holder.content.firstChild,item||null);item.html=html}
      else if(item.html!==html){ // cambiar «ver los mensajes escritos»: se rehace en su sitio, sin volver a anunciarlo
        const holder=document.createElement('template');holder.innerHTML=html;log.setAttribute('aria-live','off');item.replaceWith(holder.content.firstChild);log.children[i].html=html;setTimeout(()=>log.setAttribute('aria-live','polite'),100);
      }
    });
  }
  function renderLog(all){
    const rival=bridge?.rival(),messages=visible(all);renderNote(all);
    const rows=messages.length?messages.map(m=>[String(m.n),`<li class="chat-msg" data-n="${m.n}" data-from="${m.from}" data-kind="${m.kind}">${m.from==='rival'?`<small>${esc(displayName((bridge?.speaker?.(m)||rival)?.name)||t('Rival'))}</small>`:''}${bubbleHtml(m)}</li>`])
      :shut()?[]:[['',`<li class="chat-empty" data-n="">${rival?.bot?t('Faraday-bot no lee mensajes, pero a veces reacciona.'):t('Saluda a tu rival o reacciona a la jugada.')}</li>`]];
    paint(rows);
    log.scrollTop=log.scrollHeight;
  }
  function renderPhrases(){
    const first=(FIRST[phase]||[]).filter(id=>PHRASES[id]),order=[...first,...Object.keys(PHRASES).filter(id=>!first.includes(id))];
    const html=order.map(id=>`<button type="button" data-phrase="${id}">${esc(PHRASES[id])}</button>`).join('');
    if(phrases.dataset.phase!==phase){phrases.innerHTML=html;phrases.dataset.phase=phase;phrases.scrollLeft=0}
  }
  function setBadge(){badge.hidden=!unread;badge.textContent=unread>9?'9+':String(unread);fab.setAttribute('aria-label',unread?t`Abrir el chat (${unread} sin leer)`:t('Abrir el chat'))}
  // Bocadillo junto al jugador en el marcador. Si el marcador no se ve (pantalla «VS»), sale encima del botón del chat.
  function bubble(m){
    if(hidden(m))return;
    // En un duelo de tres los dos rivales son «rival»: manda el asiento.
    const card=hud.hidden?null:hud.querySelector(m.seat==null?`.duel-player[data-side="${m.from}"]`:`.duel-player[data-seat="${m.seat}"]`);
    if(card){
      card.querySelector('.chat-bubble')?.remove();
      const element=document.createElement('span');element.className='chat-bubble'+(m.kind==='reaction'?' is-emoji':'');element.setAttribute('aria-hidden','true');
      element.textContent=content(m)||'';card.append(element);setTimeout(()=>element.remove(),m.kind==='reaction'?2600:4200);return;
    }
    if(m.from!=='rival'||isOpen())return;
    peek.textContent=`${displayName((bridge?.speaker?.(m)||bridge?.rival())?.name)||t('Rival')}: ${content(m)||''}`;peek.classList.add('show');
    clearTimeout(peekTimer);peekTimer=setTimeout(()=>peek.classList.remove('show'),3800);
  }
  function blip(){if(window.Sound){Sound.tone(880,0,.09,{type:'triangle',gain:.035});Sound.tone(1320,.07,.12,{type:'triangle',gain:.03})}}
  function showError(message){error.textContent=message;clearTimeout(errorTimer);errorTimer=setTimeout(()=>{error.textContent=''},3500)}

  // Estado nuevo del duelo: se pinta el chat y se avisa de lo que ha llegado desde la última vez.
  function update(view){
    const live=view&&view.players?.length>1&&view.status!=='waiting'&&view.round;
    dock.hidden=!live;if(!live){if(isOpen())close(false);return}
    last=view;dock.querySelector('#chat-safety').hidden=!window.Moderation||(!view.size&&!!bridge?.rival()?.bot);
    const first=view.id!==duelId;
    if(first){duelId=view.id;seen=new Set();unread=0;phrases.dataset.phase='';log.innerHTML=''}
    phase=view.phase;renderPhrases();
    const messages=view.chat||[],fresh=messages.filter(m=>!seen.has(m.n));
    messages.forEach(m=>seen.add(m.n));
    dock.querySelector('#duel-chat-title').textContent=view.size===3?t('Chat de la partida'):t`Chat con ${displayName(bridge?.rival()?.name)||t('tu rival')}`;
    // Si se cierra el chat a mitad (un bloqueo), se quita la invitación a saludar.
    if(first||fresh.length||dock.classList.contains('is-shut')!==shut())renderLog(messages);else renderNote(messages);
    if(first)return; // al volver a un duelo (recarga) no se repiten los avisos de lo ya escrito
    const heard=[];
    for(const m of fresh){
      // Lo que no se puede leer no suena ni cuenta como «sin leer».
      if(muted(m)||hidden(m))continue;
      if(m.from==='rival'){if(!isOpen()){unread++;heard.push(`${displayName((bridge?.speaker?.(m)||bridge?.rival())?.name)||t('Rival')}: ${content(m)||''}`)}bubble(m);blip()}
      else bubble(m);
    }
    // Con el chat cerrado el bocadillo no se oye (abierto, ya lo anuncia la lista).
    if(heard.length)window.decir?.(dock,heard.join('. '));
    setBadge();
  }
  function open(){
    box.hidden=false;fab.setAttribute('aria-expanded','true');dock.classList.add('is-open');unread=0;setBadge();peek.classList.remove('show');
    log.scrollTop=log.scrollHeight;
    // En pantallas táctiles no se abre el teclado solo: tapaba las reacciones, que es lo que más se usa.
    if(matchMedia('(min-width:561px) and (pointer:fine)').matches)input.focus({preventScroll:true});
  }
  function close(focus=true){box.hidden=true;fab.setAttribute('aria-expanded','false');dock.classList.remove('is-open');if(focus)fab.focus({preventScroll:true})}
  async function send(kind,value){
    if(!bridge||sending)return false;sending=true;
    const response=await bridge.send(kind,value);sending=false;
    if(!response.ok){showError(response.data?.error||t('No se ha podido enviar.'));return false}
    return true;
  }
  function reset(){dock.hidden=true;close(false);duelId='';seen=new Set();unread=0;setBadge();log.innerHTML='';hud.querySelectorAll('.chat-bubble').forEach(element=>element.remove())}

  dock.addEventListener('click',event=>{
    const target=event.target.closest('button');if(!target)return;
    if(target.dataset.chat==='toggle'){isOpen()?close():open();return}
    if(target.dataset.chat==='close'){close();return}
    if(target.dataset.chat==='report'){
      const all=suspects().map(one=>({...one,target:{...one.target,...(one.n!==undefined?{n:one.n}:{})}}));
      if(all.length>1)Moderation.pick(t('¿A quién quieres denunciar?'),all);else if(all[0])Moderation.report(all[0].target,all[0]);return;
    }
    if(target.dataset.chat==='block'){
      const all=suspects().filter(one=>one.block);
      if(all.length>1)Moderation.pick(t('¿A quién quieres bloquear?'),all,{kicker:t('BLOQUEAR'),then:Moderation.block});else if(all[0])Moderation.block(all[0].target,all[0]);return;
    }
    if(target.dataset.react)send('reaction',target.dataset.react);
    if(target.dataset.phrase)send('phrase',target.dataset.phrase);
  });
  dock.querySelector('#chat-form').addEventListener('submit',async event=>{
    event.preventDefault();const text=input.value.replace(/\s+/g,' ').trim();if(!text||window.Moderation&&!await Moderation.agree())return;
    if(await send('text',text.slice(0,MAX)))input.value='';
  });
  dock.querySelector('#chat-show-text').addEventListener('change',event=>{
    showText=event.target.checked;try{localStorage.setItem(KEY,JSON.stringify(showText))}catch{}
    bridge?.refresh();
  });
  // Las teclas del chat no deben llegar al resto del duelo (Intro no confirma la respuesta, por ejemplo).
  input.addEventListener('keydown',event=>{if(event.key!=='Escape')event.stopPropagation()});

  // Tras bloquear, no se ve nada más de esa persona en este duelo: ni textos, ni frases, ni reacciones.
  document.addEventListener('faraday:bloqueo',({detail})=>{
    if(detail?.target?.kind!=='duelo'||!last||detail.target.id!==duelId)return;
    const seat=detail.target.seat??1-last.you,seats=(mine()?barred.seats:[]).filter(one=>one!==seat);if(detail.on)seats.push(seat);
    barred={id:seats.length?duelId:'',seats,name:seats.map(one=>last.players[one]?.name).filter(Boolean).join(' y ')};
    try{sessionStorage.setItem(BLOCKED,JSON.stringify(barred))}catch{}
    hud.querySelectorAll('.duel-player:not([data-side=you]) .chat-bubble').forEach(one=>one.remove());peek.classList.remove('show');unread=0;setBadge();bridge?.refresh();
  });

  const blockedName=()=>window.I18n?.idioma==='en'&&last?.id===barred.id?barred.seats.map(one=>displayName(last.players[one]?.name)).filter(Boolean).join(t(' y ')):barred.name;
  // blocked = el apodo de quien se ha bloqueado en este duelo, o ''.
  window.DuelChat={connect(next){bridge=next},update,reset,isOpen,close,blocked:()=>mine()?blockedName():'',
    render(view){if(view&&view.id===duelId){last=view;renderLog(view.chat||[])}}};
})();
