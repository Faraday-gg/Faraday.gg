// Preguntas doradas (decisión 0080). De vez en cuando (un 2 %) sale una pregunta más difícil, de ámbito mundial. Quien se
// acerca a menos de 1,2× gana un cofre épico (Tormenta, 80 %) o legendario (Faraday, 20 %). Si falla, puede ver 2 anuncios
// seguidos para intentarlo una vez más; la cifra real nunca se enseña a quien falla (solo a quien acierta).
//
// El servidor lo decide todo (lib/doradas.mjs): qué huecos son dorados, si se ha acertado y el billete firmado del cofre.
// Aquí solo se pinta: la pantalla dorada del reto diario (app.js la llama antes de cada pregunta), la música épica, la
// locura del avatar y el cobro del cofre. Los duelos (duel.js) usan Golden.music, Golden.retry y Golden.duelSync.
(()=>{
  const KEY='casi-casi:doradas',CAP=3,PRIZE={tormenta:{name:'Tormenta',kind:'épico'},faraday:{name:'Faraday',kind:'legendario'}};
  let saved={slots:{},claimed:{},pending:{}};
  try{const data=JSON.parse(localStorage.getItem(KEY));if(data&&typeof data==='object')saved={...saved,...data}}catch{}
  const store=()=>{
    // Solo lo reciente: cada hueco ocupa muy poco, pero no hace falta guardarlos para siempre.
    for(const key of ['slots','claimed','pending']){const keys=Object.keys(saved[key]);for(const old of keys.slice(0,Math.max(0,keys.length-120)))delete saved[key][old]}
    try{localStorage.setItem(KEY,JSON.stringify(saved))}catch{}
  };
  const $=selector=>document.querySelector(selector),esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const today=()=>new Date().toLocaleDateString('en-CA');
  const label=type=>PRIZE[type]?`${PRIZE[type].name} (${PRIZE[type].kind})`:'';
  // El cofre que lleva un billete, leído de su contenido (el servidor lo firma; aquí solo se enseña).
  function prizeOf(ticket){try{const body=String(ticket).split('.')[0].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(body)).t}catch{return null}}

  // ---------- Música épica (sound.js) y locura del avatar (avatar3d.js)
  let song=null,active=false;
  function music(on){
    if(on){if(song||!window.Sound?.on)return;Sound.context();Sound.resume();song=Sound.epic()}
    else if(song){song.stop();song=null}
  }
  // Pone al avatar del juego (el de junto a la tarjeta) en un estado; reactions.js hace lo mismo con el resto de gestos.
  function react(state){const el=$('#game-avatar')?.firstElementChild;if(!el)return;el._react=state;window.Avatar3D?.react?.(el)}
  // Suelta un grito cuando el avatar se vuelve loco.
  function scream(){if(window.Sound?.on)Sound.voice(['a','a','o'],{duration:.75,pitch:[640,1020,520],gain:.13})}
  // Pone loco a un avatar dibujado (en el duelo, el de la tarjeta de la pregunta).
  function frenzy(figure){const el=figure?.firstElementChild;if(!el)return;el._react={mood:'frenzy',clip:'locura'};window.Avatar3D?.react?.(el)}

  // ---------- Cobro del cofre. Con cuenta lo cobra el servidor con el billete; sin cuenta se apunta en este navegador.
  const claimedToday=()=>Object.values(saved.claimed).filter(day=>day===today()).length;
  const inflight=new Set();
  async function collect(slot,ticket){
    if(saved.claimed[slot]||inflight.has(slot))return {result:'repeated'};
    const prize=prizeOf(ticket);if(!prize||!window.Progress)return {result:'error'};
    if(Progress.linked()){
      inflight.add(slot);
      const data=await Progress.ask('cobrar-dorada',{ticket},'No se ha podido cobrar el cofre. Se volverá a intentar.').finally(()=>inflight.delete(slot));
      if(!data){saved.pending[slot]=ticket;store();return {result:'error',prize}}
      saved.claimed[slot]=today();delete saved.pending[slot];store();Progress.syncItems?.();
      return {result:data.result,prize:data.chest||prize};
    }
    if(claimedToday()>=CAP){saved.claimed[slot]=today();delete saved.pending[slot];store();return {result:'cap',prize}}
    Progress.giftChest(prize);saved.claimed[slot]=today();delete saved.pending[slot];store();
    return {result:'paid',prize};
  }
  // Los cobros que no llegaron a hacerse (sin red, o recargando antes de terminar) se reintentan.
  async function flush(){for(const [slot,ticket] of Object.entries(saved.pending)){if(saved.claimed[slot]){delete saved.pending[slot];continue}await collect(slot,ticket)}store()}
  document.addEventListener('faraday:progreso',()=>setTimeout(flush,800));
  setTimeout(flush,6000);
  const tellPrize=outcome=>{
    if(outcome.result==='paid')window.showToast?.(`¡Cofre ${label(outcome.prize)} por tu pregunta dorada!`);
    else if(outcome.result==='cap')window.showToast?.(`Hoy ya has cobrado ${CAP} cofres dorados. Mañana, más.`);
  };

  // ---------- Reto diario: antes de cada pregunta de hoy puede salir una dorada (no cuenta para la puntuación ni las ligas).
  const asked={};
  const slotOf=(day,index)=>`reto:${day.id}:${index}`;
  async function prefetch(day){
    const slots=[0,1,2].map(index=>slotOf(day,index));
    if(slots.every(slot=>slot in asked))return;
    try{
      await playerReady;
      const response=await fetch('/api/dorada',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'tirar',player:playerId(),slots}),signal:AbortSignal.timeout(6000)});
      if(!response.ok)return;
      const data=await response.json();for(const slot of slots)asked[slot]=data.golden?.[slot]||null;
    }catch{}
  }
  // La pregunta dorada que toca antes de la pregunta `index` del día (o null).
  function pending(day,index){
    const slot=slotOf(day,index),question=asked[slot];
    if(!question||saved.slots[slot]?.over||saved.claimed[slot])return null;
    return {slot,question};
  }
  async function answer(slot,guess){
    try{
      const response=await fetch('/api/dorada',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'responder',player:playerId(),slot,guess}),signal:AbortSignal.timeout(8000)});
      return response.ok?await response.json():null;
    }catch{return null}
  }
  const factorNote='<b>1,2×</b>';
  function askMarkup(item,state){
    const q=item.question,last=state.retried;
    return `<div class="golden-card">
<p class="golden-kicker"><span class="golden-star" aria-hidden="true">★</span> ${last?'Último intento':'Pregunta dorada'} <span class="golden-star" aria-hidden="true">★</span></p>
<h2 id="game-title">${esc(q.title)}</h2>
<p class="golden-rule">Acércate a menos de ${factorNote} y ganas un cofre <b>épico</b> (o, con suerte, <b>legendario</b>). No cuenta para tu puntuación ni para tu liga.</p>
<form id="golden-form"><label class="sr-only" for="guess-input">Tu estimación, en ${esc(q.unit)}</label><div class="guess-row"><input id="guess-input" type="text" inputmode="decimal" autocomplete="off" placeholder="Tu estimación" aria-describedby="golden-help" required><span class="guess-unit">${esc(q.unit)}</span></div><div class="form-error" id="golden-help" role="alert"></div>
<div class="game-actions"><button class="game-secondary" type="button" data-golden="skip">${last?'Dejarlo':'Saltar'}</button><button class="game-primary golden-go" type="submit">Confirmar <span aria-hidden="true">→</span></button></div></form></div>`;
  }
  // Pinta la pregunta dorada del reto en la tarjeta del juego. done() sigue con la pregunta normal.
  function show(item,{done}){
    const shell=$('#game-shell'),content=$('#game-content');
    const state=saved.slots[item.slot]||(saved.slots[item.slot]={missed:0,retried:false,over:false});
    active=true;shell.dataset.golden='1';shell.dataset.tone='dorado';
    const leave=()=>{active=false;music(false);delete shell.dataset.golden;state.over=true;store();done()};
    const paint=html=>{content.innerHTML=html};
    const askAgain=()=>{
      paint(askMarkup(item,state));$('#guess-input').focus();
      music(true);react({mood:'frenzy',clip:'locura'});if(!reduced())scream();
    };
    const finish=(html,mood)=>{
      active=false;music(false);state.over=true;store();paint(html);react(mood);
      content.querySelector('[data-golden="go"]')?.focus();
    };
    async function submit(event){
      event.preventDefault();
      const raw=$('#guess-input').value.trim().replace(/[.\s]/g,'').replace(',','.'),guess=Number(raw);
      if(!/^\d+(\.\d+)?$/.test(raw)||!Number.isFinite(guess)||guess<=0){$('#golden-help').textContent='Escribe un número mayor que cero. Usa coma para los decimales.';return}
      const button=content.querySelector('.golden-go');button.disabled=true;
      const result=await answer(item.slot,guess);
      if(!result){button.disabled=false;$('#golden-help').textContent='No se ha podido corregir ahora mismo. Inténtalo otra vez.';return}
      if(result.hit)return hit(result);
      state.missed++;
      if(state.retried)return finish(missMarkup(false),{mood:'sad',clip:'facepalm'});
      store();active=false;music(false);paint(missMarkup(true));react({mood:'sad',clip:'facepalm'});
      if(window.Sound?.on)Sound.tone(196,0,.5,{type:'triangle',gain:.06,to:150});
    }
    async function hit(result){
      active=false;music(false);
      const outcome=await collect(item.slot,result.ticket);
      const q=item.question;
      finish(hitMarkup(q,result,outcome),{mood:'cheer',clip:'clavada'});
      tellPrize(outcome);
      if(window.Sound?.on){Sound.casi();Sound.bell(784,.1,1.6,{gain:.07});Sound.bell(1175,.3,1.6,{gain:.06})}
      if(!reduced())rain(shell);
    }
    content.onclick=event=>{
      const action=event.target.closest('[data-golden]')?.dataset.golden;if(!action)return;
      if(action==='skip'||action==='go'||action==='give-up')leave();
      if(action==='open')window.Progress?.open?.('cofres');
      if(action==='retry')retry();
    };
    content.onsubmit=event=>{if(event.target.id==='golden-form')submit(event)};
    async function retry(){
      const watched=await window.Ads.sequence(2);
      if(!watched){window.showToast?.('Sin los dos anuncios no hay reintento.');return}
      state.retried=true;store();askAgain();
    }
    // Si se recarga tras fallar sin haber visto los anuncios, se vuelve a la pantalla del fallo: no hay intento gratis.
    if(state.missed>0&&!state.retried){paint(missMarkup(true));react({mood:'sad',clip:'facepalm'})}else askAgain();
  }
  const missMarkup=canRetry=>`<div class="golden-card is-miss"><p class="golden-kicker">Casi… pero no</p><h2 id="game-title">Has fallado</h2>
<p class="golden-rule">Estabas fuera de ${factorNote}. La cifra real es un secreto: solo se enseña a quien acierta.</p>
<div class="game-actions golden-actions">${canRetry?'<button class="game-primary" type="button" data-golden="retry"><span aria-hidden="true">▶</span> Ver 2 anuncios y reintentar</button>':''}<button class="game-secondary" type="button" data-golden="${canRetry?'give-up':'go'}">${canRetry?'Seguir sin reintentar':'Seguir'} <span aria-hidden="true">→</span></button></div></div>`;
  function explainBlock(q,result){
    if(typeof explainMarkup!=='function'||!result.explain)return '';
    try{return `<details class="duel-explain"><summary>Cómo se calcula</summary><div class="explain-inner">${explainMarkup({...q,answer:result.answer,...result.explain})}</div></details>`}catch{return ''}
  }
  const number=value=>typeof rounded==='function'?rounded(value):String(value);
  function hitMarkup(q,result,outcome){
    const prize=outcome.prize||result.prize,note=outcome.result==='cap'?`Hoy ya has cobrado ${CAP} cofres dorados: este no cuenta.`:outcome.result==='error'?'No hemos podido cobrar el cofre ahora: lo intentaremos otra vez en un momento.':`Cofre <b>${esc(label(prize))}</b> para ti.`;
    return `<div class="golden-card is-hit"><p class="golden-kicker"><span class="golden-star" aria-hidden="true">★</span> ¡Dorada conseguida! <span class="golden-star" aria-hidden="true">★</span></p>
<h2 id="game-title">Era ≈ ${number(result.answer)} <small>${esc(q.unit)}</small></h2><p class="golden-rule">${note}</p>${explainBlock(q,result)}
<div class="game-actions golden-actions">${outcome.result==='paid'?'<button class="game-secondary" type="button" data-golden="open">Ver mis cofres</button>':''}<button class="game-primary" type="button" data-golden="go">Seguir <span aria-hidden="true">→</span></button></div></div>`;
  }
  // Lluvia de estrellas doradas sobre el juego, solo con CSS.
  function rain(host){
    const layer=document.createElement('div');layer.className='golden-rain';layer.setAttribute('aria-hidden','true');
    layer.innerHTML=Array.from({length:26},(_,index)=>`<i style="--x:${(index*37)%100}%;--d:${(index%7)*.18}s;--s:${.7+(index%5)*.18}">★</i>`).join('');
    host.append(layer);setTimeout(()=>layer.remove(),3600);
  }
  document.addEventListener('faraday:view',({detail})=>{
    // Al salir de la pantalla dorada (otra pregunta, el resumen, cerrar el juego) se calla la música.
    if(detail.view==='question'&&active)return;
    active=false;music(false);delete $('#game-shell')?.dataset.golden;
  });

  // ---------- Duelos: el reintento de una ronda dorada fallada, que va por el servidor (action «reintento»).
  // ask(guess) → {ok, data}. Resuelve cuando se cierra la ventana, con {tried:true} si se llegó a intentar.
  let dialog=null;
  function retry({question,ask}){
    return new Promise(resolve=>{
      dialog?.remove();dialog=document.createElement('dialog');dialog.className='hint-dialog golden-dialog';dialog.setAttribute('aria-labelledby','golden-retry-title');
      let tried=false,switching=false;
      const close=()=>{if(dialog.open)dialog.close()};
      dialog.addEventListener('close',()=>{if(switching)return;dialog?.remove();dialog=null;resolve({tried})});
      dialog.addEventListener('keydown',event=>{if(event.key==='Escape')event.stopPropagation()});
      const intro=()=>{dialog.innerHTML=`<button type="button" class="share-close" aria-label="Cerrar" data-g="close">×</button><p class="hint-dialog-icon" aria-hidden="true">★</p><h2 id="golden-retry-title">Otro intento</h2>
<p class="hint-dialog-text">Mira 2 anuncios seguidos y vuelve a probar la pregunta dorada. La cifra real sigue en secreto.</p>
<div class="hint-options"><button type="button" class="game-primary" data-g="ads"><span aria-hidden="true">▶</span> Ver 2 anuncios</button>${window.Ads?.simulated?'<p class="hint-balance">De momento los anuncios son de prueba.</p>':''}</div>`};
      const form=()=>{dialog.innerHTML=`<button type="button" class="share-close" aria-label="Cerrar" data-g="close">×</button><p class="hint-dialog-icon" aria-hidden="true">★</p><h2 id="golden-retry-title">Último intento</h2>
<p class="hint-dialog-text">${esc(question.title)}</p>
<form id="golden-retry-form"><div class="guess-row"><input id="guess-input" type="text" inputmode="decimal" autocomplete="off" placeholder="Tu estimación" required><span class="guess-unit">${esc(question.unit)}</span></div><div class="form-error" id="golden-retry-help" role="alert"></div>
<div class="hint-options"><button class="game-primary" type="submit">Confirmar <span aria-hidden="true">→</span></button></div></form>`;$('.golden-dialog #guess-input')?.focus()};
      const verdict=(hitValue)=>{dialog.innerHTML=`<p class="hint-dialog-icon" aria-hidden="true">${hitValue?'★':'·'}</p><h2 id="golden-retry-title">${hitValue?'¡Dorada conseguida!':'Otra vez será'}</h2>
<p class="hint-dialog-text">${hitValue?'¡Cofre ganado! Ya lo tienes en tu colección.':'No ha entrado. La cifra real sigue siendo un secreto.'}</p><div class="hint-options"><button type="button" class="game-primary" data-g="close">Seguir</button></div>`};
      dialog.addEventListener('click',async event=>{
        const action=event.target.closest('[data-g]')?.dataset.g;if(!action)return;
        if(action==='close'){close();return}
        if(action==='ads'){
          switching=true;dialog.close();
          const watched=await window.Ads.sequence(2);
          switching=false;
          if(!watched){window.showToast?.('Sin los dos anuncios no hay reintento.');resolve({tried:false});dialog?.remove();dialog=null;return}
          dialog.showModal();form();
        }
      });
      dialog.addEventListener('input',event=>{if(event.target.id==='guess-input'&&typeof formatEstimateInput==='function')formatEstimateInput(event.target)});
      dialog.addEventListener('submit',async event=>{
        if(event.target.id!=='golden-retry-form')return;event.preventDefault();
        const raw=dialog.querySelector('#guess-input').value.trim().replace(/[.\s]/g,'').replace(',','.'),guess=Number(raw),help=dialog.querySelector('#golden-retry-help');
        if(!/^\d+(\.\d+)?$/.test(raw)||!Number.isFinite(guess)||guess<=0){help.textContent='Escribe un número mayor que cero. Usa coma para los decimales.';return}
        dialog.querySelector('button[type=submit]').disabled=true;
        const response=await ask(guess);
        if(!response?.ok){help.textContent=response?.data?.error||'No se ha podido enviar. Inténtalo otra vez.';dialog.querySelector('button[type=submit]').disabled=false;return}
        tried=true;verdict(Boolean(response.data.goldens?.some(item=>item.number===question.number&&item.hit)));
      });
      document.body.append(dialog);intro();dialog.showModal();
    });
  }
  // Cobra los cofres de las rondas doradas acertadas de un duelo (cada hueco una sola vez).
  async function duelSync(view){
    for(const item of view?.goldens||[])if(item.hit&&item.ticket&&!saved.claimed[item.slot]){const outcome=await collect(item.slot,item.ticket);tellPrize(outcome)}
  }

  window.Golden={prefetch,pending,show,music,frenzy,scream,react,retry,duelSync,collect,flush,label,prizeOf,rain,esc,active:()=>active,chance:.02,hit:1.2};
})();
