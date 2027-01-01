const tApp=window.I18n?.de('app')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
let DAYS = window.PILOT_DAYS;

const $ = (selector) => document.querySelector(selector);
const format = (n, digits=2) => new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:digits,useGrouping:'always'}).format(n);
const prettyDate = (id) => new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Madrid'}).format(new Date(`${id}T12:00:00Z`));
const dateParts = Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(part=>[part.type,part.value]));
let todayKey = window.DAILY_CALENDAR?.date || `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
let currentDay = DAYS.find(day=>day.id===todayKey) || null;
const FIRST_DAY = window.DAILY_CALENDAR?.first || '2026-08-09';
const editionNumber = (id) => Math.round((Date.parse(id+'T12:00:00Z')-Date.parse(FIRST_DAY+'T12:00:00Z'))/86400000)+1;
const categoriesOf = (day) => day.categories || (day.questions||[]).map(q=>q.category);
const icons = (day, className) => categoriesOf(day).map(key=>window.categoryIcon?.(key,className)||'').join('');
const loadedDays = new Map();
let activeDay = currentDay;
let activeIndex = 0;
let toastTimer,toastEcho;
// Quien abrió el reto, para devolverle el foco al cerrarlo.
let gameOpener=null;
const sessionGuesses = new Map();
const sessionWorkspaces = new Map();
let workspaceData = {note:'',history:[]};

// Las respuestas de un día se leen SIEMPRE de localStorage, que es lo que comparten las pestañas: si otra pestaña ha
// respondido o terminado el día, aquí se ve. sessionGuesses solo guarda los días que no se han podido escribir (modo
// privado, cuota llena), para que duren al menos hasta cerrar la pestaña.
function getGuesses(day){if(day.practice||day.guesses)return day.guesses||[];if(sessionGuesses.has(day.id))return ownGuesses(day,sessionGuesses.get(day.id));try{const saved=JSON.parse(localStorage.getItem(`casi-casi:v2:${day.id}`)||'[]');return Array.isArray(saved)?ownGuesses(day,saved):[]}catch{return []}}
// Si otra pestaña ya ha apuntado otras preguntas en esos sitios, esta es la del reto de antes: sus cifras se quedan aquí, sin pisar.
function saveGuesses(day,guesses){if(day.practice||day.guesses||savedIds(day.id).some((id,i)=>i<guesses.length&&id&&id!==day.questions?.[i]?.id)){day.guesses=guesses;return;}markIds(day,guesses.length);try{localStorage.setItem(`casi-casi:v2:${day.id}`,JSON.stringify(guesses));sessionGuesses.delete(day.id)}catch{sessionGuesses.set(day.id,guesses);showToast(tApp('Las respuestas durarán solo hasta que cierres.'))}}
// De qué preguntas es lo guardado de un día, por posición y en otra clave para no tocar lo que ya había: un lunes puede
// cambiar de preguntas (las de la comunidad sustituyen a las escritas a mano). Lo que no está apuntado vale.
const sessionIds=new Map();
function savedIds(date){if(sessionIds.has(date))return sessionIds.get(date);try{const saved=JSON.parse(localStorage.getItem(`casi-casi:preguntas:${date}`)||'[]');return Array.isArray(saved)?saved:[]}catch{return []}}
function saveIds(date,ids){try{localStorage.setItem(`casi-casi:preguntas:${date}`,JSON.stringify(ids));sessionIds.delete(date)}catch{sessionIds.set(date,ids)}}
// Apunta las primeras `count` preguntas; lo de detrás se deja como estaba.
function markIds(day,count){if(!day.questions)return;const ids=savedIds(day.id);saveIds(day.id,day.questions.map((q,i)=>i<count?q.id:ids[i]??null))}
// Las cifras que son de las preguntas de ahora: se cortan en la primera que era de otra.
function ownGuesses(day,guesses){if(!day.questions)return guesses;const ids=savedIds(day.id),cut=guesses.findIndex((_,i)=>ids[i]&&ids[i]!==day.questions[i]?.id);return cut<0?guesses:guesses.slice(0,cut)}
// Las que manda el servidor son de las preguntas de ahora (community.js): esas posiciones vuelven a valer.
function trustGuesses(date,count){const ids=savedIds(date);if(!ids.slice(0,count).some(Boolean))return false;saveIds(date,ids.map((id,i)=>i<count?null:id));return true}
// Al abrir una pregunta se apunta cuál es. Si en ese sitio había otra, su reloj, su borrador y sus cifras no son de esta.
function claimQuestion(day,guesses){
  const index=guesses.length,id=day.questions[index]?.id,old=savedIds(day.id)[index];
  // Una jornada que ya no es la del calendario (ha cambiado con ella delante) no apunta nada. Tampoco la escrita a mano en una
  // pestaña antigua si ya se ha jugado la de la comunidad, que es siempre la última.
  if(!id||old===id||(storedDay(day.id)?.questions[index]?.id??id)!==id||old?.startsWith('comunidad-')&&!id.startsWith('comunidad-'))return;
  if(old){const key=clockKey(day,index);window.RoundTimer?.clear(key);setDraft(key,'');sessionGuesses.delete(day.id);try{localStorage.removeItem(`casi-casi:v2:${day.id}`)}catch{}if(guesses.length)saveGuesses(day,guesses)}
  markIds(day,index+1);
}
// Una pregunta a la que se le agotó el tiempo sin cifra válida queda «sin respuesta»: null en la lista de respuestas.
// Su distancia es infinita (tramo «ko» de celebrations.js) y el día se queda sin media; nunca se envía al servidor.
const unanswered=guess=>guess==null;
function score(guess,answer){return unanswered(guess)?Infinity:Math.max(guess/answer,answer/guess)}
function art(kind){
  const common='fill="none" stroke="#202630" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';
  const paths={
    coffee:`<rect x="85" y="54" width="108" height="68" rx="7" fill="#fffdf7" stroke="#202630" stroke-width="4"/><path d="M193 68h19c31 0 28 39-1 39h-18M92 122h119" ${common}/><path d="M108 38c-15-15 15-17 0-31M140 38c-15-15 15-17 0-31M171 38c-15-15 15-17 0-31" ${common}/><ellipse cx="139" cy="127" rx="87" ry="8" fill="#ff6548"/>`,
    pizza:`<circle cx="150" cy="76" r="64" fill="#ff6548" stroke="#202630" stroke-width="4"/><circle cx="150" cy="76" r="52" fill="#ffdb70" stroke="#202630" stroke-width="3"/><path d="M150 24v104M98 76h104M113 39l74 74M113 113l74-74" ${common}/><circle cx="126" cy="58" r="6" fill="#202630"/><circle cx="174" cy="56" r="6" fill="#202630"/><circle cx="157" cy="101" r="6" fill="#202630"/>`,
    duck:`<path d="M88 100c11 25 95 35 126-2l-22-10c7-16 3-30-10-38-10-7-20-6-32 0-3 17-13 28-35 31l-27-7-14 12z" fill="#ffdb70" stroke="#202630" stroke-width="4"/><path d="M153 53c9-14 27-16 39-5" ${common}/><circle cx="172" cy="58" r="3" fill="#202630"/><path d="M193 68l32 8-30 12" fill="#ff6548" stroke="#202630" stroke-width="3"/><path d="M65 124c25-8 35 8 60 0s36 8 60 0 38 8 62 0" ${common}/>`,
    plane:`<path d="M35 72 255 19 173 132 137 89 35 72Z" fill="#fffdf7" stroke="#202630" stroke-width="4"/><path d="m137 89 118-70-82 113-8-52" ${common}/><path d="M38 107c19-3 23 13 41 12M42 126c13 1 22 12 37 9" ${common}/>`,
    moon:`<circle cx="166" cy="75" r="62" fill="#fffdf7" stroke="#202630" stroke-width="4"/><circle cx="146" cy="59" r="11" fill="#b9d6e1"/><circle cx="185" cy="96" r="15" fill="#b9d6e1"/><circle cx="193" cy="44" r="6" fill="#b9d6e1"/><path d="M63 104h59M80 86h42M96 68h26" ${common}/><path d="M40 29l5-13 5 13 13 5-13 5-5 13-5-13-13-5z" fill="#ff6548" stroke="#202630" stroke-width="3"/>`,
    confetti:`<path d="M82 123 168 22l52 52-138 49z" fill="#ff6548" stroke="#202630" stroke-width="4"/><path d="M95 109 202 56M102 31l-8-16M202 21l13-12M233 105l19 3M58 47l-19-6" ${common}/><circle cx="247" cy="47" r="7" fill="#b9d6e1" stroke="#202630" stroke-width="3"/><rect x="54" y="105" width="12" height="12" fill="#fffdf7" stroke="#202630" stroke-width="3"/>`,
    balloons:`<path d="M130 78c-23-18-26-54-8-67 20-14 40 9 28 47l-12 20zM163 74c-9-30 4-64 27-63 26 3 25 39-9 63zM95 87C63 78 51 45 70 30c19-16 46 8 44 43z" fill="#ff6548" stroke="#202630" stroke-width="4"/><path d="M138 78 151 137M174 73 151 137M104 87 151 137" ${common}/><rect x="136" y="130" width="30" height="19" rx="3" fill="#202630"/>`,
    umbrella:`<path d="M40 78c14-70 96-76 110-76s96 6 110 76c-19-15-38-14-55 0-18-15-37-15-55 0-18-15-37-15-55 0-17-14-36-15-55 0z" fill="#ff6548" stroke="#202630" stroke-width="4"/><path d="M150 78v43c0 26 31 28 31 5" ${common}/><path d="M66 109v12M91 104v12M212 105v12M237 108v12" stroke="#4d92b1" stroke-width="5" stroke-linecap="round"/>`,
    earth:`<circle cx="150" cy="76" r="61" fill="#b9d6e1" stroke="#202630" stroke-width="4"/><path d="M113 29 99 50l12 16 29-5 10-27-17-13M187 28l-17 17 10 18 24-2 6 22-16 21-16-7-14 19" fill="#85aa76" stroke="#202630" stroke-width="3"/><path d="M31 75c18 30 62 48 119 48s101-18 119-48" ${common}/>`
  };return paths[kind]?`<div class="question-visual" aria-hidden="true"><svg viewBox="0 0 300 150" xmlns="http://www.w3.org/2000/svg">${paths[kind]}</svg></div>`:'';
}
// Sin reto hoy pero con días en el archivo, los accesos al reto llevan allí en vez de apagarse.
const archiveInstead=()=>!currentDay&&archiveDays().length>0;
// El de hoy existe, pero el servidor no lo ha podido leer (un lunes): community.js lo vuelve a pedir solo.
const dailyUnread=()=>!currentDay&&!!window.DAILY_CALENDAR?.unread?.includes(todayKey);
const noDailyNote=()=>window.FaradayApp?.conectada===false||window.diaSinConfirmar?tApp('Sin conexión: el reto de hoy llegará cuando vuelva'):dailyUnread()?tApp('El reto de hoy no ha cargado. Lo volvemos a intentar en un momento.'):tApp('El reto de hoy se está preparando');
document.addEventListener('faraday:red',()=>{if(!currentDay)renderWeek()}); // App de iOS: la red va y viene.
function renderWeek(){
  $('#home-daily-number').textContent=currentDay?tApp`Reto n.º\u00a0${editionNumber(todayKey)}`:dailyUnread()?tApp('Sin cargar'):tApp('En preparación');
  const toArchive=archiveInstead(),cta=$('#home-daily-cta');
  document.querySelectorAll('[data-play]').forEach(button=>button.disabled=!currentDay&&!toArchive);
  cta.classList.toggle('is-archive',toArchive);
  cta.lastElementChild.textContent=toArchive?tApp('Jugar un reto del archivo'):tApp('Reto diario');
  $('#home-daily-note').hidden=!toArchive;$('#home-daily-note').textContent=noDailyNote();
  if(toArchive)cta.setAttribute('aria-describedby','home-daily-note');else cta.removeAttribute('aria-describedby');
  // Un día con alguna pregunta sin respuesta está terminado, pero sin media: no se da por «3 de 3».
  const guesses=currentDay?getGuesses(currentDay):[],played=guesses.length,answered=guesses.filter(guess=>!unanswered(guess)).length,blank=played===3&&answered<3;
  $('#hero-play').classList.toggle('has-progress',played>0);
  $('#home-daily-action').textContent=!currentDay?(dailyUnread()?tApp('Un momento…'):tApp('Próximamente')):played===3?tApp('Ver resultado'):played?tApp('Continuar reto'):tApp('Jugar reto');
  const dailySteps=$('#home-daily-steps');
  dailySteps.hidden=!currentDay;
  dailySteps.querySelectorAll('i').forEach((step,index)=>step.classList.toggle('is-done',index<played&&!unanswered(guesses[index])));
  $('#home-daily-count').textContent=answered+'/3';
  $('#home-daily-status').textContent=!currentDay?'':blank?tApp`Reto terminado, sin media: ${answered} de 3 preguntas respondidas`:tApp`${played} de 3 preguntas respondidas`;
  renderArchives();if(menuOpen())renderMenuToday();
}
const storedDay=id=>loadedDays.get(id)||DAYS.find(d=>d.id===id&&d.questions);
async function openDate(id){
  let day=storedDay(id);
  if(!day){
    try{const response=await fetch('/api/day?date='+encodeURIComponent(id),{signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error();day=await response.json();loadedDays.set(id,day)}
    catch{showToast(window.FaradayApp?.conectada===false?tApp('Sin conexión. Vuelve a tocar ese día cuando la recuperes.'):tApp('No se ha podido cargar ese día. Inténtalo de nuevo.'));return}
  }
  openDay(day);
}
// El juego ocupa toda la pantalla. activeIndex 0-2 es una pregunta (o su resultado si ya está respondida) y 3 es el resumen.
// Abrir el juego añade una entrada al historial: el botón «atrás» del navegador o del móvil vuelve a la portada.
function openDay(day){if(day.id===todayKey)day.eraHoy=true;activeDay=day;activeIndex=getGuesses(day).length;toggleWorkspace(false);const wasOpen=!$('#game-shell').hidden;if(!wasOpen){const focused=document.activeElement;gameOpener=focused===document.body?null:focused}$('#game-shell').hidden=false;document.body.classList.add('modal-open');if(!wasOpen&&!history.state?.faradayGame)history.pushState({faradayGame:true},'');renderGame()}
function hideGame(){stopClock();toggleMenu(false);toggleWorkspace(false);$('#game-shell').hidden=true;document.body.classList.remove('modal-open');restoreFocus();announceView({view:'closed'});renderWeek()}
// Si no había foco al abrir (un toque en el iPhone), no se pone ninguno. Si quien abrió ya no se ve, al botón del menú.
function restoreFocus(){
  const back=gameOpener;gameOpener=null;if(!back)return;
  back.focus({preventScroll:true});
  if(document.activeElement!==back)$('#home-menu-toggle').focus({preventScroll:true});
}
function closeGame(){if(history.state?.faradayGame)history.back();else hideGame()}
// Ascensión se abre también encima del reto: al volver de ella, el reto sigue como estaba.
window.addEventListener('popstate',()=>{if(!$('#game-shell').hidden&&!history.state?.faradayGame&&!history.state?.ascension)hideGame()});
function renderGame(){
  const guesses=getGuesses(activeDay);activeIndex=Math.max(0,Math.min(activeIndex,guesses.length===3?3:guesses.length));switchWorkspace();
  if(!activeDay.practice)claimQuestion(activeDay,guesses);
  const view=activeIndex===3?'summary':activeIndex<guesses.length?'result':'question';
  $('#game-content').className='game-content is-'+view;$('#game-shell').dataset.view=view;$('#game-shell').dataset.tone=view==='question'?(window.CATEGORIES?.[activeDay.questions[activeIndex].category]?.tone||'coral'):'';
  $('.game-card')?.classList.remove('explaining','is-casi','casi-fresh');
  if(view!=='summary'){$('#summary-extra')?.remove()}
  const detail={view,index:activeIndex,mode:activeDay.practice||activeDay.id===todayKey?'daily':'archive'};
  if(view==='summary'){renderSummary();detail.average=activeDay.questions.reduce((sum,q,i)=>sum+score(guesses[i],q.answer),0)/3;announceFinal(guesses,detail.average)}
  else if(view==='result')Object.assign(detail,renderResult(guesses));else renderQuestion();
  // El reloj es el de la pregunta abierta del día: se ve en ella y, mientras corre, también al repasar una anterior.
  shownCount=guesses.length;if($('#question-timer'))startClock();else stopClock();
  renderBar(guesses);$('.game-panel').scrollTop=0;justAnswered=false;announceView(detail);
}
// Tiempo por pregunta (Contrato 5, round-timer.js): 90 s desde que la pregunta se ve por primera vez, también en los días
// del archivo y en los retos extra. La fecha de fin se guarda por pregunta, así que recargar, volver a la portada o abrir
// el día desde el archivo no la reinicia; cambiar de pestaña, abrir el menú o la oferta de pista tampoco la paran. Solo se
// pausa mientras se reproduce el anuncio de una pista (ads.js), con un máximo de PAUSE_SECONDS por pregunta para que
// dejarlo abierto no sirva para ganar tiempo. El reloj es del navegador: el servidor no sabe cuándo se mostró.
const QUESTION_SECONDS=window.RoundTimer?.SECONDS.reto||90,PAUSE_SECONDS=60;
let questionClock=null,shownCount=0;
const clockKey=(day,index)=>`reto:${day.practice?'extra:'+day.extraId:day.id}:${index}`;
// ¿La pantalla del reto es la que el jugador tiene delante? No lo es en la portada, con el menú abierto, con el duelo u
// otra pantalla completa encima (perfil, ligas, mercado…) ni con otro modo en un diálogo (Traza, Archivo Vivo,
// Ascensión, Salón…). La oferta de pista y su anuncio son del propio reto. Mientras no está delante, el reloj no suena
// ni habla y, si vence, la pregunta se cierra en silencio (timeUp).
function dailyInFront(){
  if($('#game-shell').hidden||menuOpen())return false;
  if(document.querySelector('dialog[open]:not(.hint-dialog):not(.ad-dialog)'))return false;
  return ![...document.querySelectorAll('[id$="-shell"]')].some(shell=>shell.id!=='game-shell'&&!shell.hidden);
}
const adOpen=()=>!!document.querySelector('dialog.ad-dialog[open]');
const hintAd=()=>adOpen()&&$('#duel-shell').hidden&&!$('#game-shell').hidden;
function stopClock(){questionClock?.stop();questionClock=null}
// El mismo reloj se repite en la cabecera del bloc: en el móvil la calculadora tapa la tarjeta. Con el duelo abierto el
// bloc es suyo (duel.js pinta ahí su propio tiempo): el reloj del reto no entra.
function workspaceTimer(){let slot=$('#workspace-timer');if(!slot){slot=document.createElement('div');slot.id='workspace-timer';slot.className='workspace-timer';$('.workspace-head h2').after(slot)}return slot}
function startClock(){
  stopClock();if(!window.RoundTimer)return;
  const day=activeDay,index=getGuesses(day).length;if(index>=day.questions.length)return;
  questionClock=RoundTimer.start({key:clockKey(day,index),seconds:QUESTION_SECONDS,maxPause:PAUSE_SECONDS,mount:[$('#question-timer'),$('#duel-shell').hidden?workspaceTimer():null],
    label:activeIndex===index?tApp('Tiempo restante'):tApp`Tiempo restante de la pregunta ${index+1}`,pauseWhen:hintAd,quietWhen:()=>!dailyInFront(),onExpire:()=>timeUp(day,index)});
}
// duel.js devuelve el bloc al cerrar el duelo: el reloj de la pregunta abierta vuelve a su cabecera.
function resumeDailyClock(){if(!$('#game-shell').hidden&&$('#question-timer')&&staleIndex===null)startClock()}
// Borrador de la cifra, por pregunta (la misma clave que su reloj), escrita a la española aunque se juegue en inglés. Se guarda en cada pulsación: salir a la portada,
// recargar o repasar otra pregunta no lo pierden, y es lo que se envía si el tiempo se agota sin el campo en pantalla.
// Si la pregunta deja elegir unidad, el borrador es {texto,opcion}: la cifra sola no dice cuánto es (unidades.js).
const DRAFTS='casi-casi:borradores';
let draftMemory={},draftsOffline=false;
function readDrafts(){
  if(!draftsOffline)try{const all=JSON.parse(localStorage.getItem(DRAFTS)||'{}');return all&&typeof all==='object'&&!Array.isArray(all)?all:{}}catch{draftsOffline=true}
  return draftMemory;
}
function getDraft(key){const value=readDrafts()[key];return {texto:typeof value==='string'?value:typeof value?.texto==='string'?value.texto:'',opcion:value?.opcion}}
function setDraft(key,value,opcion){
  const all=readDrafts(),texto=String(value).slice(0,40);if(opcion)all[key]={texto,opcion};else if(texto)all[key]=texto;else if(key in all)delete all[key];else return;
  const keys=Object.keys(all);for(const old of keys.slice(0,Math.max(0,keys.length-12)))delete all[old];
  draftMemory=all;if(!draftsOffline)try{localStorage.setItem(DRAFTS,JSON.stringify(all))}catch{draftsOffline=true}
}
// Se acabó el tiempo de la pregunta abierta: si hay una cifra válida escrita se envía, pasada a la unidad de la pregunta; si no, la pregunta se
// cierra sin respuesta. Vale también cuando se está repasando otra pregunta (se usa el borrador). Si en ese momento el
// reto no es lo que está delante, se cierra en silencio: sin aviso, sin tocar el bloc (puede ser del duelo) ni el foco.
function timeUp(day,index){
  if(activeDay!==day||$('#game-shell').hidden)return;
  if(getGuesses(day).length!==index){syncGame();return} // Otra pestaña ya la ha respondido: no se pisa.
  // Margen de pausa agotado con el anuncio de la pista aún en marcha: no se le corta; la pregunta se cierra al terminar.
  if(adOpen()){setTimeout(()=>timeUp(day,index),400);return}
  const front=dailyInFront(),draft=getDraft(clockKey(day,index)),q=day.questions[index],unidad={opcion:Unidades.abrir(q,draft),cifra:parseGuess(otraForma(draft.texto))},guess=Unidades.aOriginal(q,unidad.opcion,unidad.cifra);
  document.querySelector('dialog.hint-dialog[open]')?.close();
  if(front){
    if(!$('#workspace-panel').hidden)toggleWorkspace(false);
    showToast(timeUpNote(index,guess));
  }
  commitGuess(guess,{day,index,quiet:!front,unidad});
}
const timeUpNote=(index,guess)=>activeIndex===index?(guess===null?tApp('Se acabó el tiempo.'):tApp('Se acabó el tiempo: se envía tu cifra.'))
  :guess===null?tApp`Se acabó el tiempo de la pregunta ${index+1}.`:tApp`Se acabó el tiempo de la pregunta ${index+1}: se envía tu cifra.`;
// Pregunta recién cerrada (o cambiada desde otra pestaña): se enseña su resultado. Con el reto tapado no se repinta
// nada hasta que vuelve a estar delante; entonces se pinta, se avisa de lo que pasó y se cuenta para el progreso.
let staleIndex=null,staleDay=null,staleTimer=0,staleAfter=null;
function showClosed(index,{quiet=false,after=null}={}){
  if(!quiet||dailyInFront()){after?.();activeIndex=index;justAnswered=true;renderGame();return}
  stopClock();staleIndex=index;staleDay=activeDay;staleAfter=after;
  if(!staleTimer)staleTimer=setInterval(()=>{
    const hidden=$('#game-shell').hidden;if(!hidden&&!dailyInFront())return;
    clearInterval(staleTimer);staleTimer=0;
    const at=staleIndex,same=staleDay===activeDay,run=staleAfter;staleIndex=staleDay=staleAfter=null;
    run?.();if(hidden||!same)return;
    activeIndex=at;justAnswered=true;renderGame();
  },250);
}
// Lo guardado ha cambiado por fuera (otra pestaña): se repinta con lo que hay; el reloj de una pregunta ya respondida se para.
function syncGame(){
  if($('#game-shell').hidden||!activeDay||staleIndex!==null)return;
  const count=getGuesses(activeDay).length;if(count===shownCount)return;
  if(count>activeIndex&&$('#guess-form'))setDraft(clockKey(activeDay,activeIndex),'');
  if(dailyInFront())renderGame();else showClosed(Math.min(activeIndex,count),{quiet:true});
}
addEventListener('storage',event=>{
  // Otra pestaña ha cerrado sesión, borrado la cuenta o entrado en otra: esta se recarga con el jugador de ahora (decisión 0155).
  // Una cuenta recién creada conserva el jugador: ahí lo que cambia es el enlace con la cuenta.
  const owner=value=>{try{return JSON.parse(value)?.owner}catch{}};
  if(event.key==='casi-casi:anonymous-player'?event.newValue!==playerId():event.key==='casi-casi:progreso:cuenta'&&owner(event.newValue)&&owner(event.newValue)!==owner(event.oldValue)){location.reload();return}
  if(event.key!==null&&!event.key.startsWith('casi-casi:v2:'))return;
  if($('#game-shell').hidden)renderWeek();
  else if(activeDay&&!activeDay.practice&&(event.key===null||event.key===`casi-casi:v2:${activeDay.id}`))syncGame();
});
// Avisa a reactions.js (avatar junto a la tarjeta, sonido y celebración) de lo que se acaba de pintar (decisión 0033).
// En un resultado: factor, fresh (se acaba de responder; si no, se está repasando), settle (milisegundos hasta que el
// multiplicador termina de contar) y streak (aciertos seguidos justo antes de esta pregunta, en este mismo día).
let justAnswered=false;
// Aviso para el lector de pantalla (reto, duelos y Ascensión): una región oculta dentro de la pantalla a la vista, que fuera
// de un diálogo modal no se lee. Entra vacía, el texto llega un instante después y se borra para que no se relea más tarde.
function decir(host,text){
  let region=host.querySelector(':scope>.voz');
  if(!region){region=document.createElement('span');region.className='voz sr-only';region.setAttribute('role','status');host.append(region)}
  clearTimeout(region.timer);region.textContent='';
  region.timer=setTimeout(()=>{region.textContent=hablado(text);region.timer=setTimeout(()=>region.textContent='',9000)},150);
}
// El signo de la moneda se lee «casi igual a»: una cantidad («50 ≈») se dice en faradios.
const hablado=text=>String(text).replace(/(\d[\d.,]*)\s?≈/g,(_,n)=>n==='1'?tApp`${n} faradio`:tApp`${n} faradios`);
// La distancia dicha en palabras (el signo × se lee mal).
const distancia=(guess,answer)=>{
  if(spotOn(guess,answer))return tApp('¡Exacto!');
  const veces=times(score(guess,answer)).replace('×','');
  return guess<answer?tApp`Por debajo, a ${veces} veces.`:tApp`Te has pasado: ${veces} veces la cifra real.`;
};
function announceView(detail){document.dispatchEvent(new CustomEvent('faraday:view',{detail}))}
function renderBar(guesses){
  $('#game-edition').textContent=activeDay.practice?tApp('RETO EXTRA'):tApp`N.º\u00a0${editionNumber(activeDay.id)}`;
  const steps=activeDay.questions.map((q,i)=>`<button type="button" class="game-step${i<guesses.length?' done':''}" data-step="${i}"${i>guesses.length?' disabled':''}${i===activeIndex?' aria-current="step"':''} aria-label="${i<guesses.length?tApp`Pregunta ${i+1}, respondida`:tApp`Pregunta ${i+1}`}">${window.categoryIcon?.(q.category,'cat-icon')||''}<span>${i+1}</span></button>`);
  steps.push(`<button type="button" class="game-step${guesses.length===3?' done':''}" data-step="3"${guesses.length<3?' disabled':''}${activeIndex===3?' aria-current="step"':''}><span>${tApp('Total')}</span></button>`);
  $('#game-steps').innerHTML=steps.join('');
}
// Preguntas de la comunidad (decisión 0052): el autor sale con su nombre, su avatar y los votos que tuvo.
// Quien firma una pregunta de la comunidad se puede denunciar o bloquear (moderacion.js); al bloquearlo, su apodo deja de salir.
const AUTORES='faraday:autores-ocultos',hiddenAuthors=()=>{try{return JSON.parse(localStorage.getItem(AUTORES))||[]}catch{return []}};
document.addEventListener('faraday:bloqueo',({detail})=>{const {on,target}=detail||{};try{
  if(!on){localStorage.removeItem(AUTORES);return}
  if(target?.kind!=='pregunta')return;localStorage.setItem(AUTORES,JSON.stringify([...hiddenAuthors(),target.id]));
}catch{}document.querySelectorAll('.question-author').forEach(line=>{if(line.dataset.proposal===target?.id)line.remove()})});
function authorLine(q){const id=q.community?.proposal;if(!q.author?.name||hiddenAuthors().includes(id))return '';const n=q.community?.votes;return `<p class="question-author"${id?` data-proposal="${id}"`:''}><span class="duel-avatar small" aria-hidden="true">${window.Avatar?Avatar.render(q.author.avatar||{},{bust:true}):''}</span><span><small>${!n?tApp('Pregunta de la comunidad'):n===1?tApp`Pregunta de la comunidad · ${n} voto`:tApp`Pregunta de la comunidad · ${n} votos`}</small><b>${tApp`Propuesta por ${escapeHtml(q.author.name)}`}</b></span>${id&&window.Moderation?.tools({kind:'pregunta',id},q.author.name,{text:q.title})||''}</p>`}
// Bajo el reloj, siempre a la vista, qué pasa cuando se agota (antes solo lo decía un aviso la primera vez).
const timerNote=()=>`<p class="timer-note" id="timer-note">${activeDay.practice?tApp('Si se acaba el tiempo se envía lo que hayas escrito; sin cifra, la pregunta queda sin respuesta.'):tApp('Si se acaba el tiempo se envía lo que hayas escrito; sin cifra, el día queda sin media.')}</p>`;
// Repasando una pregunta ya respondida con la siguiente abierta y su reloj en marcha: el reloj sigue a la vista, con un
// botón para volver a ella. Si no se ha llegado a abrir, su tiempo aún no ha empezado y no hay nada que enseñar.
function awayClock(guesses){
  const open=guesses.length;
  if(activeIndex>=open||open>=activeDay.questions.length||!window.RoundTimer?.peek(clockKey(activeDay,open),PAUSE_SECONDS))return '';
  return `<div class="question-away"><span class="question-away-label">${tApp`Pregunta ${open+1} en curso`}</span><div class="question-timer" id="question-timer"></div><button type="button" class="question-away-back" data-open-step="${open}">${tApp('Volver')} <span aria-hidden="true">→</span></button></div>`;
}
function renderQuestion(){const q=activeDay.questions[activeIndex],draft=getDraft(clockKey(activeDay,activeIndex)),opcion=Unidades.abrir(q,draft),workspaceOpen=!$('#workspace-panel').hidden;$('#game-content').innerHTML=`<div class="question-timer" id="question-timer"></div>${timerNote()}${q.image?`<div class="hint-photo">${questionMedia(q,{eager:true,links:false})}</div>`:''}${authorLine(q)}<h2 id="game-title">${escapeHtml(q.title)}</h2>${window.Pistas?.markup(q,opcion)||''}<form id="guess-form" novalidate>${Unidades.etiqueta(q,opcion,'guess-input')}<div class="guess-row"><input id="guess-input" type="text" inputmode="decimal" autocomplete="off" placeholder="${tApp('Tu estimación')}" aria-describedby="game-title${window.Pistas?.used(q.id)?' hint-text':''} guess-help timer-note" required>${Unidades.control(q,opcion,'guess-input')}</div><div class="form-error" id="guess-help" role="alert"></div><div class="game-actions"><button class="workspace-launch" type="button" id="workspace-toggle" aria-label="${workspaceOpen?tApp('Cerrar calculadora y notas'):tApp('Abrir calculadora y notas')}" aria-expanded="${workspaceOpen}" aria-controls="workspace-panel" title="${tApp('Calculadora y notas')}"><svg aria-hidden="true" viewBox="0 0 32 36" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="1.5" width="25" height="33" rx="3.5"/><rect x="8" y="6" width="16" height="7" rx="1"/><path d="M9 19h3m6 0h3M9 24h3m6 0h3M9 29h3m6 0h3"/></svg></button>${window.Pistas?.button(q)||''}<button class="game-primary" type="submit">${tApp('Confirmar')} <span aria-hidden="true">→</span></button></div></form>`;const input=$('#guess-input');if(draft.texto){input.value=otraForma(draft.texto);formatEstimateInput(input)}watchFigure(input);dicho='';input.focus()}
// Al resolver, el foco va a «Siguiente»: la cifra real y lo cerca que has quedado se dicen aparte, una vez por resultado
// aunque la tarjeta se vuelva a pintar.
let dicho='';
// Las cifras de un resultado en la unidad en la que se respondió. La práctica repite preguntas del archivo: se apunta aparte.
const claveUnidad=(day,q)=>day.practice?'extra:'+q.id:q.id;
const enSuUnidad=(q,guess)=>Unidades.resultado(claveUnidad(activeDay,q),q,guess);
function sayResult(q,guess){
  const key=`${activeDay.id}:${activeIndex}`;if(key===dicho&&!justAnswered)return;dicho=key;
  const none=unanswered(guess),{real,original}=enSuUnidad(q,guess),cifra=rounded(real.cifra);
  const cifras=original?none?tApp`Sin respuesta. La cifra real es ${cifra} ${real.unidad}, que son ${rounded(original.cifra)} ${original.unidad}.`:tApp`La cifra real es ${cifra} ${real.unidad}, que son ${rounded(original.cifra)} ${original.unidad}.`
    :none?tApp`Sin respuesta. La cifra real es ${cifra} ${real.unidad}.`:tApp`La cifra real es ${cifra} ${real.unidad}.`;
  decir($('#game-layout'),`${cifras} ${none?'':distancia(guess,q.answer)}`);
}
// Tarjeta de respuesta (decisión 0012): tu cifra frente a la real arriba, debajo el multiplicador y la distribución.
// La pregunta y la explicación no se ven; «Cómo se calcula» abre un panel dentro de la tarjeta.
const whole=(n)=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:n<10?2:0,useGrouping:'always'}).format(n);
const rounded=(n)=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumSignificantDigits:3,useGrouping:'always'}).format(n);
// Desde el billón la cifra exacta ya no cabe ni dice nada.
const times=(f)=>f>=1e12?tApp('>1 billón×'):new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:f<10?2:f<100?1:0,useGrouping:'always'}).format(f)+'×';
// Lo que se enseña como «1×» está clavado: ni corto ni pasado, aunque la cifra real lleve decimales que no se ven.
const spotOn=(guess,answer)=>times(score(guess,answer))==='1×';
const CARD_TOOLS=`<button class="workspace-launch" type="button" id="workspace-toggle" aria-label="${tApp('Abrir calculadora y notas')}" aria-expanded="false" aria-controls="workspace-panel" title="${tApp('Calculadora y notas')}"><svg aria-hidden="true" viewBox="0 0 32 36" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="1.5" width="25" height="33" rx="3.5"/><rect x="8" y="6" width="16" height="7" rx="1"/><path d="M9 19h3m6 0h3M9 24h3m6 0h3M9 29h3m6 0h3"/></svg></button><button class="explain-toggle" type="button" id="explain-toggle" aria-expanded="false" aria-controls="explain-panel">${tApp('Cómo se calcula')} <span aria-hidden="true">▴</span></button>`;
// Los billones no caben en media tarjeta del móvil: si hay que partirlos, solo tras un punto de miles.
const byThousands=text=>text.replaceAll(MILES,MILES+'<wbr>');
// Tarjeta de una pregunta sin respuesta: la cifra real y su explicación, sin multiplicador ni comparación con los demás
// (no hay cifra tuya que situar en la distribución). El avatar reacciona con el tramo «ko», el de «sin respuesta».
function renderUnanswered(q){
  const {real,original}=enSuUnidad(q,null);
  $('#game-content').innerHTML=`${awayClock(getGuesses(activeDay))}<h2 id="game-title" class="sr-only">${tApp`Resultado de la pregunta ${activeIndex+1}: ${escapeHtml(q.title)}`}</h2>
${authorLine(q)}<dl class="ledger${rounded(real.cifra).length>=9?' is-long':''}"><div><dt>${tApp('Tú')}</dt><dd>—</dd></div><div class="ledger-real"><dt>${tApp('Real')}</dt><dd>≈ ${byThousands(rounded(real.cifra))}</dd><p class="ledger-unit">${escapeHtml(real.unidad)}</p>${original?`<p class="ledger-original">${rounded(original.cifra)} ${escapeHtml(original.unidad)}</p>`:''}<p class="ledger-source">${sourceLine(q)}</p></div></dl>
<div class="verdict verdict-timeout is-long"><strong class="verdict-x">${tApp('Sin respuesta')}</strong><span class="verdict-chip">${tApp('Se acabó el tiempo')}</span></div>
<p class="timeout-note">${activeDay.practice?tApp('En la práctica no pasa nada: mira cómo se calcula y sigue con la siguiente.'):tApp('Esta pregunta no entra en las estadísticas y el día se queda sin distancia media: no cuenta para la racha, las ligas ni el premio del reto.')}</p>
<div class="card-actions">${CARD_TOOLS}<button class="game-primary" id="next-question" type="button">${activeIndex===2?tApp('Ver total'):tApp('Siguiente')} <span aria-hidden="true">→</span></button></div>
<div class="explain-panel" id="explain-panel" role="region" aria-labelledby="explain-toggle" hidden><div class="explain-inner">${explainMarkup(q)}</div></div>`;
  $('#next-question').focus();sayResult(q,getGuesses(activeDay)[activeIndex]);
  return {factor:Infinity,fresh:justAnswered,settle:0,streak:0};
}
// La primera cifra del primer reto, si no ha visto el capítulo «Reto diario» de la guía (guia.js): qué significa el multiplicador.
const firstTimes=guesses=>!activeDay.practice&&guesses.findIndex(guess=>!unanswered(guess))===activeIndex&&!window.Guia?.knows?.('reto')&&!archiveDays().some(day=>day.id!==activeDay.id&&getGuesses(day).length);
function renderResult(guesses){
  const q=activeDay.questions[activeIndex],guess=guesses[activeIndex],factor=score(guess,q.answer);
  if(unanswered(guess))return renderUnanswered(q);
  const verdict=spotOn(guess,q.answer)?['exact','✓',tApp('Exacto')]:guess<q.answer?['low','↓',tApp('Corto')]:['high','↑',tApp('Te pasaste')],{tu,real,original}=enSuUnidad(q,guess),mine=format(tu.cifra,6);
  $('#game-content').innerHTML=`${awayClock(guesses)}<h2 id="game-title" class="sr-only">${tApp`Resultado de la pregunta ${activeIndex+1}: ${escapeHtml(q.title)}`}</h2>
${authorLine(q)}<dl class="ledger${Math.max(mine.length,rounded(real.cifra).length)>=9?' is-long':''}"><div><dt>${tApp('Tú')}</dt><dd>${byThousands(mine)}</dd><p class="ledger-unit">${escapeHtml(tu.unidad)}${window.Pistas?.used(q.id)?' · <span class="hint-used">'+tApp('con pista')+'</span>':''}</p></div><div class="ledger-real"><dt>${tApp('Real')}</dt><dd>≈ ${byThousands(rounded(real.cifra))}</dd><p class="ledger-unit">${escapeHtml(real.unidad)}</p>${original?`<p class="ledger-original">${rounded(original.cifra)} ${escapeHtml(original.unidad)}</p>`:''}<p class="ledger-source">${sourceLine(q)}</p></div></dl>
<div class="verdict verdict-${verdict[0]}${times(factor).length>=11?' is-long is-xlong':times(factor).length>=8?' is-long':''}"><strong class="verdict-x">${times(factor)}</strong><span class="verdict-chip"><span aria-hidden="true">${verdict[1]}</span> ${verdict[2]}</span><span class="verdict-rank" id="rank-${q.id}" aria-live="polite"></span></div>
${firstTimes(guesses)?`<p class="verdict-help">${tApp('1× es clavarla. Con 2×, te has ido al doble o a la mitad.')}</p>`:''}
${populationMarkup(q)}
<div class="card-actions">${CARD_TOOLS}<button class="game-primary" id="next-question" type="button">${activeIndex===2?tApp('Ver total'):tApp('Siguiente')} <span aria-hidden="true">→</span></button></div>
<div class="explain-panel" id="explain-panel" role="region" aria-labelledby="explain-toggle" hidden><div class="explain-inner">${explainMarkup(q)}</div></div>`;
  window.CasiCasi?.card(q,factor,{today:activeDay.id===todayKey}); // Momento «¡Casi casi!» (casi.js, decisión 0030).
  const settle=animateTimes($('.verdict-x'),factor);loadDistribution(q,guess);$('#next-question').focus();sayResult(q,guess);
  let streak=0;for(let i=activeIndex-1;i>=0&&score(guesses[i],activeDay.questions[i].answer)<HIT;i--)streak++;
  return {factor,fresh:justAnswered,settle,streak};
}
// Por debajo de este multiplicador la respuesta cuenta como acierto y se celebra (reactions.js).
const HIT=1.9;
function sourceLine(q){const source=q.sources?.[0];if(!source)return '';const title=source.title.length>70?source.title.slice(0,68).trimEnd()+'…':source.title;return tApp`Fuente: ${sourceLink({title,url:source.url})}`}
// El multiplicador sube desde 1× hasta su valor en escala logarítmica, para que 2× y 961.538× tarden lo mismo (decisión 0020):
// siempre con los decimales de la cifra final y su ancho reservado, para que no baile, y frenando despacio al llegar.
function animateTimes(element,factor){
  if(!element||factor<=1.01||factor>=1e12||matchMedia('(prefers-reduced-motion: reduce)').matches)return 0;
  const final=times(factor),digits=(final.split(DECIMAL)[1]||'').replace(/\D/g,'').length,
    fmt=new Intl.NumberFormat(window.I18n?.locale||'es-ES',{minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:'always'}),
    start=performance.now()+420,duration=Math.min(2200,1300+Math.log10(factor)*180),end=Math.log10(factor);
  element.style.minWidth=element.getBoundingClientRect().width+'px';
  element.classList.add('counting');
  const finish=()=>{element.textContent=final;element.classList.remove('counting')};
  const step=now=>{if(!element.isConnected)return;const t=Math.max(0,Math.min(1,(now-start)/duration));if(t<1){element.textContent=fmt.format(10**(end*(1-(1-t)**4)))+'×';requestAnimationFrame(step)}else finish()};
  element.textContent=fmt.format(1)+'×';requestAnimationFrame(step);
  // Si la pestaña está en segundo plano, requestAnimationFrame se pausa: se asegura la cifra final.
  setTimeout(()=>{if(element.isConnected&&element.classList.contains('counting'))finish()},duration+700);
  return 420+duration;
}
// «Cómo se calcula» (decisión 0021): una hoja translúcida que sube dentro de la tarjeta, entre el multiplicador (bajo «Tú» y «Real») y los botones.
// El resultado queda detrás, atenuado, y «Siguiente» sigue a la vista: no hace falta desplazarse. Si el texto no cabe, solo se desplaza la hoja.
function placeExplain(){
  const card=$('.game-card'),panel=$('#explain-panel'),verdict=$('.verdict'),actions=$('.card-actions');if(!card||!panel||!verdict||!actions)return;
  const box=card.getBoundingClientRect(),bottom=box.bottom-actions.getBoundingClientRect().top+10;
  let top=verdict.getBoundingClientRect().bottom-box.top+14;
  if(box.height-top-bottom<260)top=14; // Pantallas bajas: la hoja ocupa también el hueco del multiplicador.
  panel.style.bottom=bottom+'px';panel.style.maxHeight=(box.height-top-bottom)+'px'; // Crece desde los botones y se ajusta al texto.
}
function toggleExplain(open){const panel=$('#explain-panel'),button=$('#explain-toggle'),card=$('.game-card');if(!panel)return false;open??=panel.hidden;button.setAttribute('aria-expanded',String(open));
  if(open){
    // Si la tarjeta no cabe entera, se recoloca una vez con el multiplicador arriba.
    const view=$('.game-panel'),box=card.getBoundingClientRect();if(box.bottom>innerHeight||box.top<0)view.scrollTop+=box.top-$('#game-shell .game-bar').getBoundingClientRect().bottom-8; // Pantallas bajas: la tarjeta justo bajo la barra, que si no tapa el principio de la hoja; los botones quedan pegados abajo (sticky).
    placeExplain();panel.hidden=false;panel.scrollTop=0;card.classList.add('explaining');markMore(panel);requestAnimationFrame(()=>requestAnimationFrame(()=>panel.classList.add('open')));
  }else{panel.classList.remove('open');card.classList.remove('explaining');setTimeout(()=>{if(!panel.classList.contains('open'))panel.hidden=true},380)}
  return true}
addEventListener('resize',()=>{if($('#explain-panel.open'))placeExplain()});
// Degradado abajo mientras quede texto por leer dentro de la hoja.
function markMore(panel){panel.classList.toggle('more',panel.scrollTop+panel.clientHeight<panel.scrollHeight-6)}
document.addEventListener('scroll',event=>{if(event.target.id==='explain-panel')markMore(event.target)},true);
// Media de los últimos 7 días en su casilla: cifra corta para que quepa a 320 px (la completa va en el nombre accesible).
// Los cortes son 99,95 y 999,5 para que el redondeo no dé «100,0» ni «1000».
function dayShort(value){if(!value)return '✓';if(value>=1e9)return INGLÉS?'>999M×':'>999 M×';let n=value,unit='';
  if(n>=999.5){n/=1000;unit=INGLÉS?'K':' mil';if(n>=999.5){n/=1000;unit=INGLÉS?'M':' M'}}
  return new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:n<99.95?1:0,useGrouping:'always'}).format(n)+unit+'×'}
const sumPhrase=average=>!Number.isFinite(average)?tApp('Se fue la luz a mitad.'):average<1.1?tApp('Chispazo de genio.'):average<2?tApp('Buen contacto.'):average<5?tApp('Hay corriente.'):average<20?tApp('Algún cable suelto.'):tApp('Cortocircuito. Mañana se arregla.');
// Resumen del día (decisión 0132): una tarjeta con la puntuación, cómo le fue a todos y las tres preguntas, y debajo,
// fuera de la tarjeta, el próximo reto, tus últimos 7 días con tus cifras y, al final, Plus. Inspirado en fermi.gg.
const dirArrow=(guess,answer)=>unanswered(guess)||spotOn(guess,answer)?'':guess<answer?`<span class="sum-dir" title="${tApp('Por debajo')}" aria-label="${tApp('Por debajo')}">↓</span>`:`<span class="sum-dir" title="${tApp('Te pasaste')}" aria-label="${tApp('Te pasaste')}">↑</span>`;
const resultEmoji=value=>!Number.isFinite(value)?'⬜':value<1.1?'🎯':value<2?'🟩':value<5?'🟨':'🟥';
function renderSummary(){const guesses=getGuesses(activeDay),scores=activeDay.questions.map((q,i)=>score(guesses[i],q.answer)),average=scores.reduce((a,b)=>a+b,0)/3;
  // Con alguna pregunta sin respuesta el día no tiene media: ni comparación, ni tarjeta para compartir, ni reto extra
  // (el servidor solo da por completado un día con sus tres cifras).
  const complete=Number.isFinite(average),official=!activeDay.practice;
  const rows=activeDay.questions.map((q,i)=>`<button type="button" class="sum-row" data-review-index="${i}" title="${escapeHtml(q.title)}"><span class="sum-row-title">${escapeHtml(q.title)}</span><strong>${Number.isFinite(scores[i])?dirArrow(guesses[i],q.answer)+times(scores[i]):tApp('Sin respuesta')}</strong></button>`).join('');
  $('#game-content').innerHTML=`<h2 id="game-title" class="sr-only">${tApp`Tu resultado · ${activeDay.name} · ${prettyDate(activeDay.date||activeDay.id)}`}</h2>
  <div class="sum-grid">
    <section class="sum-score-col" aria-label="${tApp('Tu puntuación')}">
      <p class="sum-label">${tApp('Puntuación')}</p>
      <p class="sum-score${complete?'':' is-blank'}"${complete?` style="--chars:${times(average).length}"`:''}>${complete?times(average):tApp('Sin media')}</p>
      <p class="sum-phrase">${sumPhrase(average)}</p>
      <p class="sum-rank" id="daily-score-rank" hidden></p>
      ${complete&&official?`<p class="sum-label sum-label-chart">${tApp('Cómo le fue a todos')}</p><div id="daily-score-chart" class="sum-chart" aria-hidden="true"></div>`:''}
      <p class="sum-caption" id="daily-score-caption" aria-live="polite">${complete?tApp('Consultando las puntuaciones del día…'):tApp('Dejaste alguna pregunta sin responder: este día no tiene media y no cuenta para la racha, las ligas ni el premio.')}</p>
    </section>
    <section class="sum-q-col" aria-label="${tApp('Tus tres preguntas')}">
      <p class="sum-label">${tApp('Preguntas')}</p>
      <div class="sum-rows">${rows}</div>
    </section>
  </div>
  ${official&&complete?`<div class="sum-actions"><button class="sum-share" id="share-result" type="button">${tApp('Compartir')}</button><button class="sum-copy" id="copy-result" type="button">${tApp('Copiar texto')}</button></div>`:''}`;
  renderSummaryExtra(complete);
  if(complete||!official)loadDailyDistribution(activeDay,guesses)}
// Lo que va debajo de la tarjeta, en tarjetas blancas: próximo reto, tus últimos 7 días y tus cifras, y Plus al final.
function renderSummaryExtra(complete){
  $('#summary-extra')?.remove();
  const extra=document.createElement('div');extra.id='summary-extra';extra.className='sum-extra';
  const isToday=activeDay.id===todayKey;
  const next=activeDay.practice?`<section class="sum-card"><p class="sum-label">${tApp('Práctica extra')}</p><p class="sum-note">${tApp('No cambia el reto oficial, la racha, las ligas ni los premios diarios.')}</p></section>`:todayCard();
  const plus=(!activeDay.practice&&complete&&isToday)||activeDay.practice?'<section class="sum-card sum-plus"><div data-plus-slot="daily" data-compact="true"></div><div data-continue-slot="daily"></div></section>':'';
  // Solo al terminar el primer reto: es el único día con media de todos los guardados (el archivo también cuenta).
  const why=!activeDay.practice&&complete&&archiveDays().map(dayScore).filter(Number.isFinite).length===1?`<section class="sum-card"><p class="sum-label">${tApp('Por qué Faraday')}</p><p class="sum-note">${tApp('Michael Faraday cambió la electricidad casi sin saber matemáticas: intuición y a comprobar. Lo que acabas de hacer tú, vaya.')}</p></section>`:'';
  extra.innerHTML=`${why}${next}${weekMarkup()}${plus}<button type="button" class="sum-home" id="another-day">${tApp('Volver al inicio')}</button>`;
  $('.game-card').after(extra);
}
function todayCard(){return !activeDay.practice&&currentDay&&activeDay.id!==todayKey&&getGuesses(currentDay).length<3?`<section class="sum-card sum-next"><div><p class="sum-label">${tApp('Reto de hoy')}</p><p class="sum-next-today">${tApp`N.º\u00a0${editionNumber(todayKey)} · aún sin jugar`}</p></div><button type="button" class="sum-dark" data-open-day="${todayKey}">${tApp('Jugar el reto de hoy →')}</button></section>`:''}
// Con el resumen abierto pueden cambiar el día o la racha (progress.js la corrige al cobrar): se repintan el acceso al reto
// de hoy, la semana y las cifras, y se quita la oferta del día que ya pasó. El resultado y el desplazamiento no se mueven.
function refreshSummary(){
  const extra=$('#summary-extra'),week=extra?.querySelector('.sum-days');if(!week||$('#game-shell').hidden)return;
  const panel=$('.game-panel'),top=panel.scrollTop;
  extra.querySelector('.sum-next')?.remove();week.outerHTML=todayCard()+weekMarkup();
  if(!activeDay.practice&&activeDay.id!==todayKey)extra.querySelector('.sum-plus')?.remove();
  panel.scrollTop=top;
}
for(const name of ['faraday:dia','faraday:racha'])document.addEventListener(name,refreshSummary);
// Tus últimos 7 días (hasta hoy) y tus cifras de todos los retos jugados en este navegador.
function weekMarkup(){
  const all=archiveDays(),days=new Map(all.map(d=>[d.id,d])),base=new Date(todayKey+'T12:00:00Z'),label=new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{weekday:'short',timeZone:'UTC'});
  const cells=Array.from({length:7},(_,i)=>{const date=new Date(base);date.setUTCDate(base.getUTCDate()-6+i);const id=date.toISOString().slice(0,10),day=days.get(id),value=day?dayScore(day):null;
    const text=value==null?'':value===Infinity?'—':dayShort(value),name=label.format(date).replace('.','');
    const said=value==null?tApp`${name}: sin jugar`:value===Infinity?tApp`${name}: sin media`:value?`${name}: ${times(value)}`:tApp`${name}: jugado`;
    const cls=`sum-day${value!=null?' is-played':''}${id===activeDay.id?' is-current':''}`;
    return day&&id!==activeDay.id?`<button type="button" class="${cls}" data-open-day="${id}" aria-label="${said}"><b>${text||'▸'}</b><small>${name}</small></button>`:`<div class="${cls}"${value!=null?` role="img" aria-label="${said}"`:''}><b>${text}</b><small>${name}</small></div>`});
  const values=all.map(dayScore).filter(v=>v!=null),finite=values.filter(Number.isFinite);
  const cell=value=>!value?'—':value<1e6?times(value):dayShort(value); // Son dos por fila: una media disparatada pisaría la de al lado.
  const mean=finite.length?finite.reduce((a,b)=>a+b,0)/finite.length:null,best=finite.length?Math.min(...finite):null,streak=window.Progress?.streak?.()??0;
  return `<section class="sum-card sum-days"><div class="sum-card-head"><p class="sum-label">${tApp('Tus últimos 7 días')}</p><button type="button" class="sum-link" id="more-calendar">${tApp('Explorar el archivo →')}</button></div><div class="sum-week">${cells.join('')}</div>
    <p class="sum-label">${tApp('Tus cifras')}</p><dl class="sum-stats"><div><dd>${cell(mean)}</dd><dt>${tApp('Media')}</dt></div><div><dd>${streak}</dd><dt>${tApp('Racha')}</dt></div><div><dd>${cell(best)}</dd><dt>${tApp('Mejor día')}</dt></div><div><dd>${values.length}</dd><dt>${tApp('Retos jugados')}</dt></div></dl></section>`;
}
// «Copiar texto»: el resultado sin destripar las respuestas, para pegarlo en cualquier chat.
async function copyResult(){const guesses=getGuesses(activeDay),scores=activeDay.questions.map((q,i)=>score(guesses[i],q.answer)),average=scores.reduce((a,b)=>a+b,0)/3;
  const text=`${tApp`Faraday.gg N.º\u00a0${editionNumber(activeDay.id)} · ${times(average)} · ${sumPhrase(average)}`}\n${scores.map(resultEmoji).join('')} ${scores.map(times).join(' · ')}\n${inviteUrl()}`;
  try{await navigator.clipboard.writeText(text);showToast(tApp('Resultado copiado. Pégalo donde quieras.'))}catch{showToast(tApp('No se ha podido copiar el resultado.'))}}
// «Otros días» (decisión 0021): el día anterior y el siguiente del archivo, con su estado, y el calendario completo en el menú.
function moreDaysMarkup(day){if(day.practice)return `<p class="daily-population-caption">${tApp('Práctica extra: no cambia el reto oficial, la racha, las ligas ni los premios diarios.')}</p>`;
  const days=archiveDays(),i=days.findIndex(d=>d.id===day.id),prev=i>0?days[i-1]:null,next=i>=0&&i<days.length-1?days[i+1]:null;
  const short=id=>new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{day:'numeric',month:'short',timeZone:'Europe/Madrid'}).format(new Date(id+'T12:00:00Z')).replace('.','');
  const state=d=>{const value=dayScore(d);return value==null?(getGuesses(d).length?tApp('A medias'):tApp('Sin jugar')):value===Infinity?tApp('Sin media'):times(value)};
  const link=(d,dir)=>d?`<button type="button" class="more-day more-day-${dir}" data-open-day="${d.id}"><span class="more-day-arrow" aria-hidden="true">${dir==='prev'?'←':'→'}</span><span><small>${dir==='prev'?tApp`Anterior · N.º\u00a0${editionNumber(d.id)}`:tApp`Siguiente · N.º\u00a0${editionNumber(d.id)}`}</small><b>${d.id===todayKey?tApp('Hoy'):short(d.id)}</b><em>${state(d)}</em></span></button>`:'<span class="more-day more-day-empty" aria-hidden="true"></span>';
  const today=currentDay&&day.id!==todayKey&&getGuesses(currentDay).length<3?`<button type="button" class="game-primary more-today" data-open-day="${todayKey}">${tApp('Jugar el reto de hoy')} <span aria-hidden="true">→</span></button>`:'';
  return `<section class="more-days" aria-labelledby="more-days-title"><h3 id="more-days-title">${tApp('Seguir jugando')}</h3>${today}<div class="more-days-nav">${link(prev,'prev')}<button type="button" class="more-calendar" id="more-calendar"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg><span>${tApp('Elegir día')}</span></button>${link(next,'next')}</div></section>`;
}
// La casilla de la cifra, la misma en el reto y en los duelos (#guess-input y #duel-guess). Se enseña en español: los puntos de
// miles los pone ella. El teclado de cifras de medio continente solo trae el punto, así que vale como coma decimal, salvo si
// agrupa de tres en tres: «1.500» son mil quinientos, pegado o tecleado por quien usa la coma para los decimales. Si un punto
// solo es la coma en el idioma de quien escribe (México, Perú…), lo que teclea es siempre decimal.
// En inglés es igual con los signos al revés («1,500.5»). Por dentro, y en lo que se guarda, la cifra va siempre a la española:
// otraForma cambia los signos al leer lo que hay en pantalla y al enseñarlo. En español no hace nada.
const INGLÉS=globalThis.I18n?.idioma==='en',DECIMAL=INGLÉS?'.':',',MILES=INGLÉS?',':'.';
const otraForma=INGLÉS?text=>String(text).replace(/[.,]/g,sign=>sign==='.'?',':'.'):text=>text;
const DOT_THOUSANDS=new Intl.NumberFormat(navigator.language||'es').format(1.5).includes(DECIMAL);
// [enteros, decimales] de un texto; sin decimales si no hay coma.
function readFigure(text,dots=true){
  const clean=String(text).replace(/[^\d.,]/g,''),cut=Math.max(clean.lastIndexOf('.'),clean.lastIndexOf(',')),digits=part=>part.replace(/\D/g,'');
  const byThree=part=>/^[1-9]\d{0,2}([.,])\d{3}(\1\d{3})*$/.test(part);
  if(cut<0)return [clean];
  const before=clean.slice(0,cut),several=/[.,]/.test(before);
  if(byThree(clean)&&(several||clean[cut]==='.'&&dots))return [digits(clean)];
  if(!several||byThree(before))return [digits(before),digits(clean.slice(cut+1))];
  const first=clean.search(/[.,]/);return [clean.slice(0,first),digits(clean.slice(first))];
}
// Lo que hay en cada casilla: shown, lo que enseña; text, lo escrito tal cual (mientras se sigue por el final, un punto puede
// acabar siendo de miles o decimal); from, dónde estaba el cursor justo antes de escribir.
const estimates=new WeakMap(),estimateOf=input=>estimates.get(input)||estimates.set(input,{shown:'',text:''}).get(input);
function formatEstimateInput(input){
  const last=estimateOf(input),raw=otraForma(input.value),caret=input.selectionStart??raw.length;if(raw===last.shown)return;
  let from=0;const limit=Math.min(last.from??raw.length,caret);while(from<limit&&raw[from]===last.shown[from])from++;
  const tail=raw.slice(caret),added=raw.slice(from,caret),plain=part=>part.replace(/[^\d,]/g,'');
  let piece=added.length>1?readFigure(added).join(','):added.replace(/[^\d.,]/g,''),left='',right='',text;
  if(!tail&&from===last.shown.length)text=last.text+piece;
  else if(!tail&&!added&&raw===last.shown.slice(0,-1))text=last.text.slice(0,-1);
  else{left=plain(raw.slice(0,from));right=plain(tail);piece=(left+right).includes(',')?piece.replace(/\D/g,''):piece.replace('.',',');text=left+piece+right}
  const zeros=/^0*(?=\d)/.exec(text)?.[0].length||0;text=text.slice(zeros);
  // Hasta 18 cifras, con 15 que no sean ceros del final (las que un número guarda exactas), y 6 decimales.
  let [whole,decimals]=readFigure(text,DOT_THOUSANDS),count=Math.max(0,left.length+piece.length-zeros);
  const fits=/^\d{0,15}0{0,3}/.exec(whole)[0],room=Math.max(0,Math.min(6,15-whole.length));
  if(fits!==whole||decimals?.length>room){
    // En medio de la cifra no se escribe más; al final, lo que sobra no entra.
    if(right){text=last.text;[whole,decimals]=readFigure(text,DOT_THOUSANDS);count=left.length}
    else{whole=fits;decimals=decimals?.slice(0,room);text=[whole,decimals].filter(part=>part!==undefined).join(',')}
  }
  const shown=whole.replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(decimals===undefined?'':','+decimals);
  let position=right?0:shown.length;while(right&&count>0&&position<shown.length)if(/[\d,]/.test(shown[position++]))count--;
  estimates.set(input,{shown,text:shown===last.shown?last.text:text});input.value=otraForma(shown);input.setSelectionRange(position,position);
}
document.addEventListener('beforeinput',event=>{
  const input=event.target;if(!input.matches?.('#guess-input,#duel-guess'))return;
  const {value,selectionStart:at,selectionEnd:end}=input,back=event.inputType==='deleteContentBackward';estimateOf(input).from=at;
  // Borrar un punto de miles borra la cifra de su lado.
  if(at!==end||(back?value[at-1]:event.inputType==='deleteContentForward'&&value[at])!==MILES)return;
  event.preventDefault();input.setRangeText('',back?at-2:at,back?at:at+2,'end');input.dispatchEvent(new Event('input',{bubbles:true}));
});
// La cifra escrita en el campo («1.500,5», «400,») como número, o null si no es un número mayor que cero.
function parseGuess(text){const [whole,decimals]=readFigure(otraForma(text)),guess=Number(`${whole||0}.${decimals||0}`);return Number.isFinite(guess)&&guess>0?guess:null}
function submitGuess(event){event.preventDefault();const q=activeDay.questions[activeIndex],unidad={opcion:Unidades.elegida($('#guess-form')),cifra:parseGuess($('#guess-input').value)},guess=Unidades.aOriginal(q,unidad.opcion,unidad.cifra);if(guess===null){$('#guess-help').textContent=unidad.cifra===null?tApp('Escribe un número mayor que cero.'):tApp`Escribe una cifra mayor: esa no pasa de cero ${q.unit}.`;$('#guess-input').focus();return}commitGuess(guess,{unidad})}
// Las cifras escritas (o el ejemplo) se ven siempre enteras al lado de una unidad larga: la letra encoge lo justo y, si
// tendría que encoger más de un cuarto o el nombre de la unidad ocupa más de dos líneas, antes baja la unidad de línea. Se mide con una copia de la casilla sin ancho.
function fitFigure(input){
  const row=input.parentElement;input.style.fontSize=input.style.height=row.style.minHeight='';row.classList.remove('apilada');
  if(!input.clientWidth)return;
  const size=parseFloat(getComputedStyle(input).fontSize),height=input.offsetHeight,probe=input.cloneNode();
  probe.removeAttribute('id');probe.value=input.value||input.placeholder;probe.placeholder='';probe.tabIndex=-1;probe.setAttribute('aria-hidden','true');
  const over=()=>{probe.style.cssText=`position:absolute;visibility:hidden;width:0;flex:none;font-size:${input.style.fontSize}`;row.append(probe);const need=probe.scrollWidth;probe.remove();return need/input.clientWidth};
  const tall=row.getBoundingClientRect().height;let ratio=over();if(ratio>4/3||row.querySelector?.('.unidad-nombre')?.offsetHeight>40){row.classList.add('apilada');ratio=over()}
  for(let px=size;ratio>1&&px>16;ratio=over())input.style.fontSize=(px=Math.max(16,Math.floor(px*Math.min(.97,1/ratio))))+'px';
  if(input.style.fontSize){input.style.height=height+'px';if(!row.classList.contains('apilada'))row.style.minHeight=tall+'px'} // La fila no cambia de alto al encoger la letra.
}
const figureWatch=window.ResizeObserver&&new ResizeObserver(list=>requestAnimationFrame(()=>list.forEach(one=>one.target.isConnected&&fitFigure(one.target))));
function watchFigure(input){figureWatch?.observe(input)}
document.addEventListener('input',event=>{if(event.target.matches?.('#guess-input,#duel-guess'))fitFigure(event.target)});
addEventListener('resize',()=>document.querySelectorAll('#guess-input,#duel-guess').forEach(fitFigure));
// Cierra la pregunta abierta con esa cifra, o sin respuesta (null) si se agotó el tiempo sin una cifra válida.
// Una pregunta sin respuesta no avisa a progress.js (ni experiencia ni misiones) y deja el día sin completar: no se
// lanza faraday:day, igual que el servidor, que solo cuenta para la racha, las ligas y el premio un día con sus tres cifras.
// Vale para la pregunta abierta del día aunque en pantalla haya otra (repaso): day e index dicen cuál es. quiet: el
// reto no está delante, así que el resultado se pinta (y el progreso se cuenta) cuando vuelva a estarlo. guess va siempre en
// la unidad de la pregunta; unidad ({opcion,cifra}) es cómo se escribió, para enseñar así el resultado.
let sendingGuess=false,finishedNow=null;
// El final del reto de hoy o de un reto extra, una vez por partida: al pintar el total recién contestada la tercera, no al
// reabrirlo, al repasar una pregunta ni si la cerró otra pestaña. De él depende qué ventanas salen después (momentos.js).
function announceFinal(guesses,average){
  if(finishedNow!==activeDay)return;finishedNow=null;
  const day=activeDay;if(!day.practice&&day.id!==todayKey&&!day.eraHoy)return;
  const near=day.questions.every((q,i)=>score(guesses[i],q.answer)<2);
  document.dispatchEvent(new CustomEvent('faraday:final',{detail:{modo:'daily',id:day.id,puntos:Number.isFinite(average)?average:null,bueno:near,practica:!!day.practice}}));
}
async function commitGuess(guess,{day=activeDay,index=activeIndex,quiet=false,unidad=null}={}){
  const q=day.questions[index],apunta=()=>Unidades.apuntar(claveUnidad(day,q),q,unidad?.opcion,unidad?.cifra,guess);
  // Se relee lo guardado: si otra pestaña ya ha respondido esta pregunta, no se pisa.
  const guesses=getGuesses(day),key=clockKey(day,index);if(guesses.length!==index){if(day===activeDay)syncGame();return}
  if(day.practice){
    // El reto extra vive en el servidor (continuations.js): hasta que responde no se pasa a la tarjeta de resultado.
    if(sendingGuess)return;sendingGuess=true;const button=$('#guess-form button[type=submit]');if(button)button.disabled=true;
    try{const result=await window.Continuations.answer(day.extraId,index,guess);apunta();if(activeDay!==day)return;day.guesses=result.guesses;if(result.guesses.length===3)finishedNow=day;window.RoundTimer?.clear(key);setDraft(key,'');showClosed(index,{quiet})}
    catch(error){
      if(activeDay!==day)return;
      const help=$('#guess-help');if(help&&activeIndex===index)help.textContent=error.message;if(button?.isConnected)button.disabled=false;
      // Con el tiempo ya agotado la pregunta no se queda abierta: se vuelve a intentar cerrarla.
      if(window.RoundTimer?.peek(key,PAUSE_SECONDS)?.expired)setTimeout(()=>timeUp(day,index),3000);
    }finally{sendingGuess=false}
    return}
  guesses.push(guess);saveGuesses(day,guesses);apunta();setDraft(key,'');if(guesses.length===3)finishedNow=day;
  // La fecha vencida de una pregunta sin respuesta se conserva: si el progreso se restaura desde la cuenta, sigue cerrada.
  if(!unanswered(guess))window.RoundTimer?.clear(key);
  showClosed(index,{quiet,after:()=>{if(quiet)showToast(timeUpNote(index,guess));if(!unanswered(guess))notifyProgress(guess,guesses,day,index)}})}
// Pista de la pregunta (pistas.js, decisión 0039): al desbloquearla se coloca bajo el título sin borrar lo que se haya escrito.
function askHint(){const q=activeDay.questions[activeIndex];window.Pistas?.open(q,(html,via)=>{if(activeDay.questions[activeIndex]?.id!==q.id||!$('#guess-form'))return;$('#game-title').insertAdjacentHTML('afterend',html);$('#hint-toggle')?.remove();$('#guess-help').textContent='';window.Pistas.enUnidad(q,Unidades.elegida($('#guess-form')));const input=$('#guess-input');input.focus();showToast(via==='coins'?tApp`Pista desbloqueada: −${window.Pistas.COST} ≈`:tApp('Pista desbloqueada'));
  // La pista se dice una vez; pasa a la descripción de la casilla después, para que al enfocarla ahora no se lea dos veces.
  decir($('#game-layout'),[...$('#hint-text').querySelectorAll('p:not(.hint-kicker)')].map(p=>p.textContent).join(' ').replaceAll(' · ',', '));
  setTimeout(()=>input.setAttribute('aria-describedby','game-title hint-text guess-help timer-note'),1000)})}
// Avisa a progress.js (experiencia, faradios y misiones) de cada respuesta y de cada reto completado.
function notifyProgress(guess,guesses,day=activeDay,index=activeIndex){if(day.practice)return;const today=day.id===todayKey||!!day.eraHoy,q=day.questions[index],detail={factor:score(guess,q.answer),question:q.id,day:day.id,today,hint:!!window.Pistas?.used(q.id)};document.dispatchEvent(new CustomEvent('faraday:answer',{detail}));if(guesses.length===3&&!guesses.some(unanswered))document.dispatchEvent(new CustomEvent('faraday:day',{detail:{day:day.id,today,average:day.questions.reduce((sum,one,i)=>sum+score(guesses[i],one.answer),0)/3}}))}
function loadWorkspace(id){
  if(sessionWorkspaces.has(id))return sessionWorkspaces.get(id);
  try{const saved=JSON.parse(localStorage.getItem(`casi-casi:workspace:${id}`)||'{}');return {note:typeof saved.note==='string'?saved.note:'',history:Array.isArray(saved.history)?saved.history.filter(item=>item&&typeof item.expression==='string'&&Number.isFinite(item.result)).slice(0,40):[]}}
  catch{return {note:'',history:[]}}
}
// El bloc (historial, operación y notas) va por pregunta: «día:índice» en el reto diario y «duelo:id:ronda» en el duelo
// (duel.js lo cambia en cada ronda). Cada pregunta empieza limpia y, si se recarga la página, recupera lo suyo.
// Al cambiar de bloc se borran de localStorage los de otros días (salvo hoy) u otros duelos y los antiguos por día.
let workspaceId=null;
const dailyWorkspaceId=()=>activeDay?`${activeDay.id}:${activeIndex}`:'';
function switchWorkspace(id=dailyWorkspaceId()){if(id===workspaceId)return;workspaceId=id;workspaceData=loadWorkspace(id);renderWorkspace();pruneWorkspaces(id)}
function pruneWorkspaces(id){if(!id||id.endsWith(':'))return;const prefix='casi-casi:workspace:',group=key=>key.slice(0,Math.max(0,key.lastIndexOf(':'))),isDuel=g=>g.startsWith('duelo'),current=group(id);try{for(let i=localStorage.length-1;i>=0;i--){const key=localStorage.key(i);if(!key?.startsWith(prefix))continue;const g=group(key.slice(prefix.length));if(!g||(isDuel(g)===isDuel(current)&&g!==current&&g!==todayKey))localStorage.removeItem(key)}}catch{}}
function saveWorkspace(){const id=workspaceId||dailyWorkspaceId();sessionWorkspaces.set(id,workspaceData);try{localStorage.setItem(`casi-casi:workspace:${id}`,JSON.stringify(workspaceData))}catch{showToast(tApp('El bloc durará solo hasta que cierres.'))}}
// Al cerrar sesión: community.js borra lo guardado y aquí se vacía lo que hay en memoria y a la vista.
function forgetWorkspaces(){sessionWorkspaces.clear();workspaceData={note:'',history:[]};renderWorkspace()}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))}
function renderWorkspace(){$('#scratch-note').value=workspaceData.note;$('#scratch-expression').value='';$('#scratch-result').textContent='=';renderHistory()}
// Historial (decisión 0051): una cinta de recibo encima de la pantalla. Se guarda del más nuevo al más viejo y la
// lista va en column-reverse: el último cálculo queda abajo, pegado a la pantalla, como el papel de una sumadora.
const formatTape=n=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:6,useGrouping:'always'}).format(n);
function renderHistory(){
  const list=$('#history-list'),items=workspaceData.history,count=items.length;
  $('#clear-history').hidden=!count;
  list.innerHTML=count?items.map((item,index)=>{const value=formatTape(item.result),expression=escapeHtml(otraForma(item.expression));return `<li class="history-item"><button type="button" class="history-use" data-use-result="${index}" title="${expression} = ${value}" aria-label="${tApp`Usar ${value}, resultado de ${expression}`}"><span class="history-expression">${expression}</span><strong class="history-result"><span aria-hidden="true">=</span> ${value}</strong></button><button type="button" class="history-remove" data-remove-history="${index}" aria-label="${tApp`Borrar el cálculo ${expression}`}">×</button></li>`}).join(''):`<li class="history-empty">${tApp('Tus cálculos aparecerán aquí. Toca uno para volver a usarlo.')}</li>`
}
// Al tocar un cálculo su resultado vuelve a la calculadora: se añade a la operación si esta termina en un operador
// (para encadenar, «× 3») y la sustituye en los demás casos.
function useHistoryResult(index,row){
  const value=calcFromNumber(workspaceData.history[index].result),current=calcCompact(otraForma($('#scratch-expression').value));
  setCalc(/[+−×÷]$/.test(current)?current+value:value);
  for(const element of [row,$('.scratch-display')]){element.classList.remove('is-used');void element.offsetWidth;element.classList.add('is-used')}
}
// En el móvil el Bloc tapa la pantalla entera: con él abierto, la de detrás (reto o duelo) queda inerte.
function behindBloc(){const panel=$('#workspace-panel'),covers=!panel.hidden&&matchMedia('(max-width:760px)').matches;for(const node of document.querySelectorAll('.game-panel,.duel-panel'))node.inert=covers&&node.parentNode===panel.parentNode}
new MutationObserver(behindBloc).observe($('#workspace-panel'),{attributes:true,attributeFilter:['hidden']});
matchMedia('(max-width:760px)').addEventListener('change',behindBloc);
function toggleWorkspace(open){const panel=$('#workspace-panel'),toggle=$('#workspace-toggle'),covers=matchMedia('(max-width:760px)').matches;panel.hidden=!open;behindBloc();$('#game-layout').classList.toggle('workspace-open',open);if(toggle){toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?tApp('Cerrar calculadora y notas'):tApp('Abrir calculadora y notas'))}if(open)$(covers?'#workspace-close':'#scratch-expression').focus();else if(!$('#game-shell').hidden)(toggle||$('#next-question')||$('#menu-toggle')).focus()}
// Calculadora del bloc (decisión 0049): dígitos, coma decimal, + − × ÷, π y multiplicación implícita (2π).
// El campo enseña la operación en formato es-ES (800.000 × 2,5). Por dentro se trabaja con la forma «compacta»: sin espacios ni puntos de miles.
// En inglés solo cambia lo que se ve y lo que se escribe (800,000 × 2.5): entra y sale del campo por otraForma.
function calcCompact(text){let out='',comma=false;for(const c of String(text).replace(/pi/gi,'π').replace(/\*/g,'×').replace(/[/:]/g,'÷').replace(/-/g,'−').replace(/x/gi,'×').replace(/[^\d,+−×÷π]/g,'')){if(c===','){if(comma)continue;comma=true;if(!/\d$/.test(out))out+='0'}else if(!/\d/.test(c))comma=false;out+=c}return out}
function calcDisplay(compact){return compact.replace(/(\d+)(,\d*)?/g,(_,int,dec='')=>int.replace(/\B(?=(\d{3})+(?!\d))/g,'.')+dec).replace(/([\d,π])([+−×÷])/g,'$1 $2 ')}
const calcFromNumber=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:6,useGrouping:false}).format(n).replace('.',',').replace('-','−');
const calcResultFormat=new Intl.NumberFormat('es-ES',{maximumSignificantDigits:17,useGrouping:false});
// Pinta la forma compacta en el campo y deja el cursor tras `count` caracteres significativos (los que no son espacios ni puntos de miles).
function setCalc(compact,count=compact.length){const input=$('#scratch-expression'),display=calcDisplay(compact);if(!touchCalculator)input.focus();input.value=otraForma(display);let i=0;for(;i<display.length&&count>0;i++)if(!/[\s.]/.test(display[i]))count--;while(display[i]===' ')i++;input.setSelectionRange(i,i);if(touchCalculator)input.scrollLeft=input.scrollWidth;$('#scratch-result').textContent='='}
function evaluateCalculation(source){
  const expression=calcCompact(source).replace(/,/g,'.').replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-');
  // Un resultado reutilizado puede ocupar hasta 327 caracteres sin notación científica.
  if(!expression||expression.length>500||/[^\d.,\s+\-*/:×÷−πx]/i.test(source.replace(/pi/gi,'')))throw Error('Operación no válida');
  let index=0;
  function primary(){if(expression[index]==='π'){index++;return Math.PI}const match=/^\d+(?:\.\d*)?/.exec(expression.slice(index));if(!match)throw Error('Falta un número');index+=match[0].length;return Number(match[0])}
  function unary(){if(expression[index]==='+'){index++;return unary()}if(expression[index]==='-'){index++;return -unary()}return primary()}
  function multiplication(){let value=unary();for(;;){const c=expression[index];if(c==='*'||c==='/'){index++;const right=unary();value=c==='*'?value*right:value/right}else if(c==='π'||(/\d/.test(c||'')&&expression[index-1]==='π'))value*=primary();else return value}}
  function addition(){let value=multiplication();while(expression[index]==='+'||expression[index]==='-'){const operator=expression[index++],right=multiplication();value=operator==='+'?value+right:value-right}return value}
  const result=addition();if(index!==expression.length||!Number.isFinite(result))throw Error('Operación no válida');return result
}
function calculate(){
  const input=$('#scratch-expression'),output=$('#scratch-result'),source=otraForma(input.value.trim());
  let result;
  try{result=evaluateCalculation(source)}catch{output.textContent=tApp('Revisa la operación');return}
  setCalc(calcCompact(calcResultFormat.format(result)));
  const announcement=document.createElement('span');
  announcement.className='sr-only';
  announcement.textContent=tApp`Resultado: ${input.value}`;
  output.replaceChildren(announcement);
  workspaceData.history.unshift({expression:source,result});
  workspaceData.history=workspaceData.history.slice(0,40);
  saveWorkspace();
  renderHistory();
}
// En pantallas táctiles la calculadora solo se usa con sus teclas: el campo es de solo lectura y no recibe el foco, así no se abre el teclado del móvil.
const touchCalculator=matchMedia('(pointer:coarse)').matches;
// key: una tecla (C, ⌫, Supr, =, la coma, un operador, π o un dígito) o un texto pegado.
function pressCalcKey(key){
  const input=$('#scratch-expression');if(key==='='){calculate();return}
  const value=otraForma(input.value),start=input.selectionStart??value.length,end=input.selectionEnd??start,strip=text=>text.replace(/[\s.]/g,'');
  let before=strip(value.slice(0,start)),after=strip(value.slice(end));
  if(key==='C')before=after='';
  else if(key==='⌫'){if(start===end)before=before.slice(0,-1)}
  else if(key==='Supr'){if(start===end)after=after.slice(1)}
  else if(key===','){if((before.match(/[\d,]*$/)[0]+after.match(/^[\d,]*/)[0]).includes(','))return;before+=','}
  else if(/^[+−×÷]$/.test(key)){if(/[+−×÷]$/.test(before)&&!(key==='−'&&/[×÷]$/.test(before)))before=before.slice(0,-1);before+=key}
  else before+=key;
  setCalc(calcCompact(before+after),calcCompact(before).length);
}
function insertInNote(text){const input=$('#scratch-note'),start=input.selectionStart??input.value.length,end=input.selectionEnd??start;input.setRangeText(text,start,end,'end');input.focus();workspaceData.note=input.value;saveWorkspace()}
// Los juegos que son <dialog> van en la capa superior del navegador y taparían el aviso: con uno abierto, sube con ellos (popover).
function showToast(message,ms=3000){
  message=String(message).replace(/(\d) (?=[≈%])/g,'$1\u00a0'); // La cifra no se separa de su signo al partir la línea.
  const toast=$('#toast');toast.textContent=message;
  // Con cantidades, el signo de la moneda se ve igual pero el lector dice «faradios».
  if(/\d\s?≈/.test(message))toast.innerHTML=escapeHtml(message).replace(/(\d[\d.,]*)(\s?)≈/g,(_,n,gap)=>n==='1'?tApp`${n}${gap}<span aria-hidden="true">≈</span><span class="sr-only"> faradio</span>`:tApp`${n}${gap}<span aria-hidden="true">≈</span><span class="sr-only"> faradios</span>`);
  toast.togglePopover?.(false);if($('dialog[open]'))toast.togglePopover?.(true);
  echoToast(message);
  placeToast();toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.classList.remove('show');toastEcho?.remove();toastTimer=setTimeout(()=>toast.textContent='',250)},ms); // Vacío: invisible se seguía leyendo.
}
// Con un diálogo modal abierto el resto de la página queda inerte y el aviso no se lee: se repite, oculto, en el de encima
// (el que tiene el foco). La región entra vacía y el texto llega un instante después, que es lo que hace que se anuncie.
function echoToast(message){
  toastEcho?.remove();
  const modal=document.activeElement?.closest('dialog:modal')||[...document.querySelectorAll('dialog:modal')].at(-1);
  if(!modal)return;
  const echo=toastEcho=document.createElement('p');echo.className='sr-only';echo.setAttribute('role','status');
  modal.append(echo);setTimeout(()=>echo.textContent=hablado(message),100);
}
// Dónde sale. En el móvil, con una pantalla abierta, abajo están el campo y los botones: va arriba, bajo su cabecera. En un duelo,
// ahí están el marcador y el reloj: va sobre la cabecera, encima del logotipo. Si ya está el aviso de medalla, debajo de él.
// Nunca encima del reloj ni de la pregunta: si bajo la cabecera los taparía, va sobre ella; y si el reloj está en la cabecera
// (Traza), abajo. El mercado tiene su sitio propio (market.css).
function placeToast(){
  const toast=$('#toast'),seen=selector=>[...document.querySelectorAll(selector)].filter(node=>node.getClientRects().length),medal=$('.medal-banner');
  const bars=innerWidth>760||document.body.classList.contains('market-open')?[]:seen('.game-bar,.trends-header,.ascension-header,.archivo-vivo-header,.social-head,.plus-page-bar,.casino-hud');
  let under=bars.length&&!seen('#duel-hud').length?Math.max(0,...bars.map(bar=>bar.getBoundingClientRect().bottom))+6:0;
  // Si justo debajo de la cabecera están las pestañas (perfil), el aviso baja hasta dejarlas libres.
  if(under){const tabs=seen('[role=tablist]').map(node=>[node,node.getBoundingClientRect()]).find(([node,box])=>box.top<under+40&&box.bottom>under&&node.contains(document.elementFromPoint(box.left+24,box.top+box.height/2)));if(tabs)under=tabs[1].bottom+6}
  const banner=medal?medal.offsetTop+medal.offsetHeight+6:0,put=top=>toast.style.setProperty('--toast-top',top+'px');
  // Al cambiar de lado, que no se vea el viaje: la entrada empieza ya desde el lado nuevo.
  const side=top=>{if(toast.classList.contains('is-top')===top)return;toast.style.transition='none';toast.classList.toggle('is-top',top);void toast.offsetWidth;toast.style.transition=''};
  side(bars.length>0);put(Math.max(under,banner));if(!under)return;
  const keep=seen('.round-timer,.ascension-clock,.is-question>#game-title,#trends-content h3,#archivo-vivo-body h3,.ascension-question').map(node=>node.getBoundingClientRect());
  const free=()=>{const top=parseFloat(getComputedStyle(toast).top),bottom=top+toast.offsetHeight;return keep.every(box=>box.bottom<=top||box.top>=bottom)};
  if(free())return;
  put(banner);if(!free())side(false);
}
// Compartir abre la tarjeta para stories (share-card.js, decisión 0032); si no ha cargado, se comparte solo el texto.
// Enlace del juego con tu código del Circuito de amigos (?de=, circuito.js), para que compartir sea invitar.
const inviteUrl=()=>window.Circuito?Circuito.link(location.origin+location.pathname):location.href;
async function shareResult(){if(window.ShareCard)return window.ShareCard.open(activeDay,getGuesses(activeDay),editionNumber(activeDay.id));const guesses=getGuesses(activeDay),scores=activeDay.questions.map((q,i)=>score(guesses[i],q.answer)),average=scores.reduce((a,b)=>a+b,0)/3,text=tApp`Faraday.gg · ${activeDay.name} ${prettyDate(activeDay.date||activeDay.id)}\nMi distancia media: ${times(average)}\n${scores.map((s,i)=>`${i+1}. ${times(s)}`).join(' · ')}\n¿Y tú qué tanto te acercas?`;try{if(navigator.share){await navigator.share({title:tApp('Mi resultado en Faraday.gg'),text,url:inviteUrl()});return}await navigator.clipboard.writeText(`${text}\n${inviteUrl()}`);showToast(tApp('Resultado copiado al portapapeles.'))}catch{showToast(tApp('No se pudo compartir ahora mismo.'))}}

// Menú hamburguesa (decisión 0016): en el juego y en la portada. Reto de hoy, volver al inicio y el archivo para saltar a otro día.
const menuArchive=createArchive($('#menu-archive'),{compact:true});
// En la app sin red, un día que no está guardado no se abre: el calendario se queda para volver a tocarlo.
window.openArchiveDay=(id)=>{if(storedDay(id)||window.FaradayApp?.conectada!==false)toggleMenu(false);openDate(id)};
const archiveLink=$('#home-archive-link');
let menuOpener=null;
// La tarjeta del reto en el menú. Con él abierto se repinta también cuando llega el reto de hoy o va y viene la red (renderWeek).
function renderMenuToday(){
  const todayGuesses=currentDay?getGuesses(currentDay):[],played=todayGuesses.length,blank=played===3&&todayGuesses.some(unanswered);
  const toArchive=archiveInstead();
  $('#menu-today').disabled=!currentDay&&!toArchive;$('#menu-today-number').textContent=currentDay?tApp`N.º\u00a0${editionNumber(todayKey)}`:'';
  $('#menu-today').classList.toggle('is-done',played===3);
  $('#menu-today-title').textContent=toArchive?tApp('Jugar un reto del archivo'):!currentDay?(dailyUnread()?tApp('Sin cargar'):tApp('En preparación')):blank?tApp('Reto terminado · sin media'):played===3?tApp('Reto completado'):played===2?tApp('Te queda 1 pregunta'):played?tApp('Te quedan 2 preguntas'):tApp('Tres preguntas nuevas');
  $('#menu-today-sub').textContent=toArchive?noDailyNote():played===3?tApp('Mira tu resultado'):prettyDate(todayKey);
}
function menuOpen(){return document.body.classList.contains('menu-open')}
function toggleMenu(open=!menuOpen(),{archive=false,opener=null}={}){
  if(open===menuOpen())return;
  const drawer=$('#menu-drawer'),inGame=!$('#game-shell').hidden,toggle=$(inGame?'#menu-toggle':'#home-menu-toggle');
  document.body.classList.toggle('menu-open',open);drawer.setAttribute('aria-hidden',String(!open));drawer.inert=!open;
  window.HomeCover?.sync?.(); // Lo de detrás deja de alcanzarse, y al cerrar vuelve antes de devolver el foco.
  document.querySelectorAll('.menu-toggle').forEach(button=>{button.setAttribute('aria-expanded',String(open));button.setAttribute('aria-label',open?tApp('Cerrar menú'):tApp('Abrir menú'))});
  $('#menu-home').hidden=!inGame;
  if(open){
    menuOpener=opener;
    renderMenuToday();
    if(inGame&&activeDay)menuArchive.month=activeDay.id.slice(0,7);renderArchive(menuArchive);
    const target=$('#menu-today:not(:disabled)')||drawer.querySelector('.menu-link:not(:disabled):not([hidden])');
    if(archive)drawer.querySelector('.menu-panel').scrollTop=0;
    setTimeout(()=>{
      if(!menuOpen())return;
      if(archive)showMenuArchive();else target?.focus();
    },archive?220:60);
  }else{
    (menuOpener||toggle).focus({preventScroll:true});
    menuOpener=null;
  }
}
// El calendario para jugar otros días está al final del menú: baja hasta él y deja el foco en su título.
function showMenuArchive(){
  const panel=$('#menu-drawer .menu-panel');
  $('#menu-archive-title').focus({preventScroll:true});
  panel.scrollTo({top:panel.scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
renderWeek();
document.querySelectorAll('[data-play]').forEach(button=>button.addEventListener('click',()=>{if(currentDay)openDay(currentDay);else toggleMenu(true,{archive:true,opener:button})}));
$('#menu-toggle').addEventListener('click',()=>toggleMenu());
$('#home-menu-toggle').addEventListener('click',()=>toggleMenu());
archiveLink.addEventListener('click',event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();toggleMenu(true,{archive:true,opener:archiveLink});
});
function openArchiveLink(){if(location.hash==='#archivo')toggleMenu(true,{archive:true})}
window.addEventListener('hashchange',openArchiveLink);
openArchiveLink();
document.querySelectorAll('[data-menu-close]').forEach(el=>el.addEventListener('click',()=>toggleMenu(false)));
$('#menu-today').addEventListener('click',()=>{if(!currentDay){showMenuArchive();return}toggleMenu(false);openDay(currentDay)});
$('#menu-home').addEventListener('click',goHome);
// Desde el menú, el Salón (casino.js) se abre con el menú ya cerrado, como los demás juegos.
$('.menu-panel [data-open-casino]')?.addEventListener('click',()=>toggleMenu(false));
// El logo lleva al inicio (decisión 0041): cierra el menú y las pantallas abiertas, de arriba abajo, con el cierre propio
// de cada una. Si el duelo pide confirmación para abandonarlo y se cancela, se queda donde estaba.
const whenHidden=(el,ms=8000)=>new Promise(resolve=>{if(el.hidden)return resolve(true);const watch=new MutationObserver(()=>{if(el.hidden){watch.disconnect();clearTimeout(timer);resolve(true)}}),timer=setTimeout(()=>{watch.disconnect();resolve(el.hidden)},ms);watch.observe(el,{attributes:true,attributeFilter:['hidden']})});
async function goHome(){
  if(menuOpen())toggleMenu(false);
  for(const [shell,close] of [['#profile-shell','#profile-close'],['#circuit-shell','#circuit-close'],['#league-shell','#league-close']])if(!$(shell).hidden)$(close).click();
  const duel=$('#duel-shell');
  if(!duel.hidden){$('#duel-close').click();if(!await whenHidden(duel))return}
  if(!$('#game-shell').hidden){closeGame();await whenHidden($('#game-shell'),1000)}
  $('.home-header [data-go-home]').focus({preventScroll:true});
}
document.addEventListener('click',event=>{const link=event.target.closest('[data-go-home]');if(!link||event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();goHome()});
$('#workspace-close').addEventListener('click',()=>toggleWorkspace(false));
$('#workspace-panel').addEventListener('click',event=>{if(event.target===event.currentTarget)toggleWorkspace(false)});
document.querySelectorAll('.calc-keys').forEach(keys=>keys.addEventListener('click',event=>{const key=event.target.closest('[data-calc-key]')?.dataset.calcKey;if(key)pressCalcKey(key)}));
if(touchCalculator){$('#scratch-expression').readOnly=true;$('#scratch-expression').inputMode='none'}
// Teclado físico: el punto y la coma son siempre la coma decimal (los puntos de miles los pone el campo); borrar salta los puntos y espacios.
$('#scratch-expression').addEventListener('keydown',event=>{if(event.ctrlKey||event.metaKey||event.altKey)return;const key={Enter:'=','=':'=','.':',',',':',',Decimal:',',Backspace:'⌫',Delete:'Supr'}[event.key];if(key){event.preventDefault();pressCalcKey(key)}});
// Texto pegado o insertado de golpe: «1.500» o «1.500,5» llevan puntos de miles; «2.5», punto decimal.
const calcPasted=text=>/^[.,]$/.test(text)?',':calcCompact(text.includes(',')||/\d\.\d{3}(?!\d)/.test(text)?text.replace(/\./g,''):text.replace(/\./g,','));
$('#scratch-expression').addEventListener('paste',event=>{event.preventDefault();pressCalcKey(calcPasted(otraForma(event.clipboardData?.getData('text')||'')))});
$('#scratch-expression').addEventListener('beforeinput',event=>{if(event.inputType==='insertText'&&/[.,]/.test(event.data||'')){event.preventDefault();pressCalcKey(calcPasted(otraForma(event.data)))}});
$('#scratch-expression').addEventListener('input',event=>{const input=event.target,value=otraForma(input.value),caret=input.selectionEnd??value.length;setCalc(calcCompact(value),calcCompact(value.slice(0,caret)).length)});
$('#scratch-note').addEventListener('input',event=>{workspaceData.note=event.target.value;saveWorkspace()});
$('#insert-bullet').addEventListener('click',()=>{const input=$('#scratch-note'),before=input.value.slice(0,input.selectionStart??input.value.length);insertInNote(before&&!before.endsWith('\n')?'\n• ':'• ')});
$('#insert-paragraph').addEventListener('click',()=>insertInNote('\n\n'));
$('#clear-note').addEventListener('click',()=>{if(workspaceData.note&&window.confirm(tApp('¿Borrar la nota de esta pregunta?'))){workspaceData.note='';$('#scratch-note').value='';saveWorkspace();$('#scratch-note').focus()}});
$('#clear-history').addEventListener('click',()=>{if(workspaceData.history.length&&window.confirm(tApp('¿Borrar todo el historial de esta pregunta?'))){workspaceData.history=[];saveWorkspace();renderHistory()}});
$('#clear-history').addEventListener('click',()=>{if(!workspaceData.history.length)$('#history-list').focus({preventScroll:true})});
$('#history-list').addEventListener('click',event=>{const use=event.target.closest('[data-use-result]'),remove=event.target.closest('[data-remove-history]');if(use)useHistoryResult(Number(use.dataset.useResult),use.closest('.history-item'));if(remove){const index=Number(remove.dataset.removeHistory),scroll=$('#history-list').scrollTop;workspaceData.history.splice(index,1);saveWorkspace();renderHistory();$('#history-list').scrollTop=scroll;const next=$(`#history-list [data-remove-history="${Math.min(index,workspaceData.history.length-1)}"]`);(next||(touchCalculator?$('#history-list'):$('#scratch-expression'))).focus({preventScroll:true})}});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&menuOpen()&&$('#game-shell').hidden){toggleMenu(false);return}if(event.key==='Escape'&&!$('#game-shell').hidden&&!document.querySelector('dialog[open],.plus-page:not([hidden]),#market-shell:not([hidden])')){if(menuOpen()){toggleMenu(false)}else if(!$('#workspace-panel').hidden)toggleWorkspace(false);else if($('#explain-panel')&&!$('#explain-panel').hidden){toggleExplain(false);$('#explain-toggle').focus()}else closeGame()}});
$('#game-content').addEventListener('submit',event=>{if(event.target.id==='guess-form')submitGuess(event)});
$('#game-content').addEventListener('input',event=>{if(event.target.id!=='guess-input')return;if(!event.isComposing)formatEstimateInput(event.target);$('#guess-help').textContent='';setDraft(clockKey(activeDay,activeIndex),otraForma(event.target.value),Unidades.elegida($('#guess-form')))});
// Otra unidad con la misma cifra escrita: se apunta en el borrador, que es lo que se envía si se acaba el tiempo.
$('#game-content').addEventListener('faraday:unidad',({detail})=>{const input=$('#guess-input');$('#guess-help').textContent='';setDraft(clockKey(activeDay,activeIndex),otraForma(input.value),detail.opcion);window.Pistas?.enUnidad(activeDay.questions[activeIndex],detail.opcion);fitFigure(input)});
$('#game-content').addEventListener('click',event=>{if($('.game-card.explaining')&&event.target.closest('.verdict,.ledger,.population,.casi-moment')){toggleExplain(false);return}const id=event.target.closest('button')?.id;if(id==='workspace-toggle')toggleWorkspace($('#workspace-panel').hidden);if(id==='hint-toggle')askHint();if(id==='explain-toggle')toggleExplain();if(id==='explain-close')toggleExplain(false);if(id==='next-question'){activeIndex++;renderGame()}const back=event.target.closest('[data-open-step]');if(back){activeIndex=Number(back.dataset.openStep);renderGame()}if(id==='share-result')shareResult();if(id==='copy-result')copyResult();if(id==='another-day')closeGame();if(id==='more-calendar')toggleMenu(true,{archive:true,opener:event.target.closest('button')});const other=event.target.closest('[data-open-day]');if(other)openDate(other.dataset.openDay);});
$('.game-stage').addEventListener('click',event=>{if(!event.target.closest('#summary-extra'))return;const id=event.target.closest('button')?.id;if(id==='another-day')closeGame();if(id==='more-calendar')toggleMenu(true,{archive:true,opener:event.target.closest('button')});const other=event.target.closest('[data-open-day]');if(other)openDate(other.dataset.openDay)});
$('#game-steps').addEventListener('click',event=>{const step=event.target.closest('[data-step]');if(step&&!step.disabled){activeIndex=Number(step.dataset.step);renderGame()}});

$('#game-content').addEventListener('click',event=>{const review=event.target.closest('[data-review-index]');if(review){activeIndex=Number(review.dataset.reviewIndex);renderGame()}});

// Un secreto de la portada: tocar el disco de cobre lo hace girar, como el de Faraday. Se escucha en la escena porque el
// canto sobresale de la caja del avatar.
const discScene=$('.portal-avatar-scene'),discStage=$('.portal-stage'),discTap=document.createElement('canvas');
let discTold=false;
// El disco son la elipse de la cara y su canto, que baja un 22 % más (home.css).
function onDisc({clientX,clientY}){
  const box=$('.portal-disc').getBoundingClientRect(),x=(clientX-box.left)/box.width*2-1,y=(clientY-box.top)/box.height*2-1,edge=Math.sqrt(1-x*x);
  return y>=-edge&&y<=edge+.44;
}
// Encima del personaje manda su propia reacción. Con «reducir movimiento», o si el toque fue largo, avatar3d.js lo deja
// pasar: se mira si hay dibujo en ese punto. Se copia a un lienzo aparte para no leer del que se anima.
function onAvatar({clientX,clientY}){
  const canvas=$('#home-avatar canvas'),box=canvas?.getBoundingClientRect();if(!box?.width)return false;
  const scale=canvas.width/box.width,side=discTap.width=discTap.height=Math.ceil(12*scale),pen=discTap.getContext('2d',{willReadFrequently:true});
  pen.drawImage(canvas,side/2-(clientX-box.left)*scale,side/2-(clientY-box.top)*scale);
  return pen.getImageData(0,0,side,side).data.some((value,i)=>i%4===3&&value>60);
}
discScene.addEventListener('click',event=>{
  if(!onDisc(event)||onAvatar(event))return;
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)discStage.classList.add('is-spinning');
  try{discTold||=sessionStorage.getItem('casi-casi:disco')==='1';sessionStorage.setItem('casi-casi:disco','1')}catch{}
  if(!discTold)showToast(tApp('28 de octubre de 1831: Faraday giró un disco de cobre y salió corriente. Acabas de repetirlo.'),5000);
  discTold=true;
});
// El recuadro del foco es para quien maneja la web con el teclado. Safari y la app lo pintan también al abrir un diálogo o
// al devolver el foco a su botón tras un toque: con «sin-teclado» no sale (styles.css). Escribir en un campo con el teclado
// de la pantalla no cuenta como manejar la web con él.
{
  const root=document.documentElement.classList;let touch=false;
  addEventListener('pointerdown',event=>{touch=event.pointerType!=='mouse';root.add('sin-teclado')},{capture:true,passive:true});
  addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||touch&&event.key!=='Tab'&&event.target.matches?.('input,textarea'))return;
    root.remove('sin-teclado');
  },{capture:true,passive:true});
}
// Dos toques seguidos no pueden cobrar ni destruir nada. Un toque no cuenta si llega antes de 400 ms del anterior, en el
// mismo sitio, y ahí ya hay otra cosa: se ha abierto una pantalla o un diálogo, o el botón pide «Confirmar». Repetir el
// mismo botón, tocar otro que ya estaba a la vista, el teclado y los toques desde código pasan siempre.
{
  let last=null;
  const ctrl=el=>el?.closest?.('button,a[href],input,select,label,summary,[role=button]');
  const what=el=>{const control=ctrl(el);return control?`${control.tagName}|${control.getAttribute('aria-label')||control.textContent}|${JSON.stringify(control.dataset)}`:''};
  addEventListener('click',event=>{
    if(!event.detail)return;
    const at=performance.now(),sig=what(event.target);
    if(last?.el?.control===event.target&&at-last.at<60)return; // El eco de tocar una etiqueta, en su casilla.
    // El mismo botón de antes cuenta aunque lleve la suma en su texto (las fichas de una casilla), salvo que ahora pida confirmar.
    const same=last?.el&&ctrl(event.target)===last.el&&!/^\s*confirm(ar|\b)/i.test(last.el.textContent);
    if(!same&&last&&at-last.at<400&&Math.hypot(event.clientX-last.x,event.clientY-last.y)<40&&sig!==last.sig&&what(document.elementFromPoint(last.x,last.y))!==last.sig){
      event.preventDefault();event.stopImmediatePropagation();last.at=at;return;
    }
    last={at,x:event.clientX,y:event.clientY,sig,el:ctrl(event.target)};
  },true);
}
// Safari de iPhone solo aplica :active si la página escucha los toques.
document.addEventListener('touchstart',()=>{},{passive:true});
for(const end of ['animationend','animationcancel'])discScene.addEventListener(end,event=>{if(event.animationName==='portal-disc-spin')discStage.classList.remove('is-spinning')});
