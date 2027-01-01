// Cifras documentadas y respuestas anónimas del servidor que sirve esta app.
const tCommunity=window.I18n?.de('community')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
let anonymousPlayer;
const PLAYER_KEY='casi-casi:anonymous-player',validPlayer=id=>/^[a-f0-9-]{36}$/i.test(id||'');
// Al cargar, el servidor guarda el identificador en una cookie propia (sin registro, sin IP ni huella).
// Si el navegador perdió localStorage (Safari lo vacía a los 7 días sin visitas), la cookie lo devuelve
// junto con las respuestas guardadas, y se rellenan los días que no tengan progreso local.
// Con sesión iniciada (decisión 0018) manda el jugador de la cuenta: su progreso sustituye al local
// y los días jugados aquí sin cuenta se suben a ella. auth.js escucha el evento faraday:cuenta.
// Si el servidor no contesta (o no puede comprobar la sesión), se sigue con lo de aquí y se reintenta: a los 2 s, 4 s… hasta 1 min.
// Si se pregunta otra vez antes de que conteste, vale la última: una respuesta de antes de entrar o salir no la pisa.
let currentAccount=null,syncTurn=0,syncTries=0,lastSync=null;
function syncPlayer(){return lastSync=askPlayer(++syncTurn)}
async function askPlayer(turn){
  const again=()=>setTimeout(()=>{if(turn===syncTurn)syncPlayer()},Math.min(60000,2000*2**syncTries++));
  let stored=null,answered=false;try{stored=localStorage.getItem(PLAYER_KEY)}catch{}
  try{
    const response=await fetch('/api/jugador',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(validPlayer(stored)?{player:stored}:{}),credentials:'same-origin',signal:AbortSignal.timeout(8000)});
    if(!response.ok){if(response.status>=500||response.status===429)again();return}
    const data=await response.json();answered=true;syncTries=0;
    if(data.erased){wipeDevice(data.player,'otro');return new Promise(()=>{})} // La página se recarga: nadie sigue con el jugador borrado.
    if(turn!==syncTurn)return lastSync;
    if('account' in data){currentAccount=data.account;document.dispatchEvent(new CustomEvent('faraday:cuenta',{detail:{account:data.account,available:true}}))}
    if(data.account&&data.player===stored){adoptDays(data.progress);return}
    if(!validPlayer(data.player)||data.player===stored||(validPlayer(stored)&&!data.account))return;
    anonymousPlayer=data.player;try{localStorage.setItem(PLAYER_KEY,anonymousPlayer)}catch{}
    const fromAccount=Boolean(data.account&&validPlayer(stored));
    // foreign = lo jugado en este dispositivo es de otra cuenta, a la que se le acabó la sesión: se olvida y no se sube a esta.
    // Si aquella se borró, el servidor ya no lo sabe, pero progress.js dejó apuntado de quién era.
    let owner;try{owner=JSON.parse(localStorage.getItem('casi-casi:progreso:cuenta'))?.owner}catch{}
    const foreign=data.foreign||!!owner&&owner!==data.player;
    if(foreign){forgetDays();newNickname()}
    let restored=0;
    for(const [date,guesses] of Object.entries(data.progress||{})){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Array.isArray(guesses)||!guesses.length||!guesses.every(n=>Number.isFinite(n)&&n>0))continue;
      try{const local=localStorage.getItem(`casi-casi:v2:${date}`);if(local&&(!fromAccount||local===JSON.stringify(guesses.slice(0,3))))continue;localStorage.setItem(`casi-casi:v2:${date}`,JSON.stringify(guesses.slice(0,3)));sessionGuesses.delete(date);if(typeof trustGuesses==='function')trustGuesses(date,guesses.length);restored++}catch{}
    }
    if(fromAccount&&!foreign)await uploadLocalDays(data.progress||{});
    // Con cuenta, lo recuperado lo cuenta progress.js.
    if(restored){if(typeof renderWeek==='function')renderWeek();if(!fromAccount&&typeof showToast==='function')showToast(restored===1?tCommunity`Hemos recuperado tu progreso de ${restored} día.`:tCommunity`Hemos recuperado tu progreso de ${restored} días.`)}
  }catch{if(!answered)again()}
}
// La cuenta (o los datos) se ha borrado, aquí o desde otro dispositivo: fuera todo lo que guarda el navegador, para que nada
// del jugador borrado se vuelva a subir, y se empieza con uno nuevo. auth.js enseña el aviso de `why`.
function wipeDevice(player,why='ok'){
  sweep(player);try{sessionStorage.setItem(WIPED,player)}catch{}
  location.replace('/?borrada='+why);
}
function sweep(player){
  try{for(const key of Object.keys(localStorage))if(/^(casi-casi|faraday)[:.-]/.test(key))localStorage.removeItem(key);sessionStorage.clear();localStorage.setItem(PLAYER_KEY,player)}catch{}
}
// Hasta que la página se va, una petición a medias aún puede guardar lo que tenía en memoria: al recargar se barre otra vez.
const WIPED='faraday:borrada';
try{const player=sessionStorage.getItem(WIPED);if(validPlayer(player))sweep(player)}catch{}
// Los días de la cuenta en un dispositivo que ya la tenía abierta: vale la respuesta que guardó el servidor, y detrás se
// queda lo que aquí se haya respondido de más (sin red). Devuelve true si algo ha cambiado, y entonces se repinta.
function adoptDays(progress){
  // Otra pestaña ha cambiado de jugador mientras se preguntaba: estos días no son del que hay ahora.
  try{const now=localStorage.getItem(PLAYER_KEY);if(now&&now!==playerId())return false}catch{}
  let changed=false;
  for(const [date,guesses] of Object.entries(progress||{})){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Array.isArray(guesses)||!guesses.length||!guesses.every(n=>Number.isFinite(n)&&n>0))continue;
    try{
      const key=`casi-casi:v2:${date}`,saved=JSON.parse(localStorage.getItem(key)||'[]'),local=Array.isArray(saved)?saved:[];
      const next=JSON.stringify([...guesses,...local.slice(guesses.length)].slice(0,3));
      if(typeof trustGuesses==='function'&&trustGuesses(date,guesses.length))changed=true;
      if(next===JSON.stringify(local))continue;
      localStorage.setItem(key,next);sessionGuesses.delete(date);changed=true;
    }catch{}
  }
  if(changed&&typeof renderWeek==='function'){renderWeek();if(typeof syncGame==='function')syncGame()}
  return changed;
}
// Al volver a la app, o si el servidor ya tenía otra respuesta: se piden los días de la cuenta otra vez.
let daysAt=Date.now();
async function refreshDays(){
  if(!currentAccount)return false;daysAt=Date.now();
  try{
    const player=playerId(),response=await fetch('/api/jugador',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({player}),credentials:'same-origin',signal:AbortSignal.timeout(8000)});
    if(!response.ok)return false;
    const data=await response.json();if(data.erased){wipeDevice(data.player,'otro');return false}
    return !!data.account&&data.player===player&&player===anonymousPlayer&&adoptDays(data.progress);
  }catch{return false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-daysAt>5000)refreshDays()});
// La pregunta ya se respondió en otro dispositivo: vale aquella cifra y se enseña esa. shown = la cifra que se está
// enseñando aquí: otra pestaña puede haber guardado ya la buena, y entonces no hay nada que adoptar pero sí que repintar.
async function answeredElsewhere(day,index,shown){
  if(!await refreshDays()&&(shown===undefined||index<0||getGuesses(day)[index]===shown))return false;
  if(activeDay===day&&!document.getElementById('game-shell').hidden)renderGame();
  showToast(tCommunity('Ya habías respondido en otro dispositivo: vale aquella respuesta.'));return true;
}
// Lo respondido en una jornada, también si el navegador no dejó escribirlo (sessionGuesses, app.js).
function answersOf(id){try{const list=sessionGuesses.get(id)||JSON.parse(localStorage.getItem(`casi-casi:v2:${id}`)||'[]');return Array.isArray(list)?list:[]}catch{return []}}
// Manda al servidor lo respondido en una jornada (repetirlo no cuenta dos veces). Devuelve cuántas respuestas han entrado;
// null si alguna se ha quedado por el camino (sin red o servidor caído) y hay que volver a intentarlo.
async function sendDay(day,player){
  // Las que eran de otras preguntas de ese día no se mandan (ownGuesses, app.js).
  const saved=answersOf(day.id),guesses=typeof ownGuesses==='function'?ownGuesses(day,saved):saved;let sent=0;
  for(const [i,guess] of guesses.slice(0,day.questions.length).entries()){
    if(!Number.isFinite(guess)||guess<=0)continue;
    try{
      const response=await fetch('/api/answers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:day.questions[i].id,player,guess}),signal:AbortSignal.timeout(8000)});
      if(response.ok)sent++;else if(response.status>=500||response.status===429)return null;
    }catch{return null}
  }
  return sent;
}
// Antes de pedir el premio de una jornada (progress.js): lo que se respondió sin red. false = aún falta algo por llegar.
async function enviarDia(id){
  if(sinRed())return false;
  try{
    let day=storedDay(id);
    if(!day){
      const response=await fetch('/api/day?date='+encodeURIComponent(id),{signal:AbortSignal.timeout(8000)});
      if(!response.ok)return response.status<500&&response.status!==429;
      day=await response.json();
    }
    return await sendDay(day,playerId())!==null;
  }catch{return false}
}
// Días jugados en este navegador sin cuenta que la cuenta aún no tiene: se guardan con el jugador de la cuenta.
async function uploadLocalDays(progress){
  for(const day of (typeof DAYS!=='undefined'?DAYS:[])){
    if(progress[day.id])continue;
    const sent=await sendDay(day,anonymousPlayer);
    // El reto de hoy, entero: cuenta también en la cuenta (progress.js lo apunta y pide su premio).
    if(typeof todayKey!=='undefined'&&day.id===todayKey&&sent===day.questions.length){
      const guesses=answersOf(day.id);
      const average=day.questions.reduce((sum,q,i)=>sum+Math.max(guesses[i]/q.answer,q.answer/guesses[i]),0)/sent;
      document.dispatchEvent(new CustomEvent('faraday:subido',{detail:{day:day.id,average,owner:anonymousPlayer}}));
    }
  }
}
// Al salir de la cuenta el servidor da un jugador anónimo nuevo: el progreso queda en la cuenta, no en este navegador.
// Con él se van sus ligas (daban la insignia «En equipo» a quien quedaba), su borrador de pregunta y qué mensajes ha
// leído. También el reloj, las notas y la cifra a medias de cada pregunta: quien entre después empieza el reto con los suyos, y las
// pistas que desbloqueó. El apodo vuelve a ser uno de los que se ponen solos.
const LEAVING=/^(casi-casi:(v2:|preguntas:|workspace:|ligas:|circuito:perfil$|comunidad:borrador$|borradores$|pistas$|respondido-en$)|faraday:(amigos-leido|relojes)$)/;
function leaveAccount(player){
  syncTurn++;lastSync=null; // Lo que se hubiera preguntado antes de salir ya no vale.
  currentAccount=null;anonymousPlayer=validPlayer(player)?player:crypto.randomUUID();
  try{localStorage.setItem(PLAYER_KEY,anonymousPlayer)}catch{}
  forgetDays();
  // progress.js vacía también el avatar y los faradios de este navegador (decisión 0052).
  document.dispatchEvent(new CustomEvent('faraday:cuenta',{detail:{account:null}}));
  newNickname();
}
function forgetDays(){
  try{for(const key of Object.keys(localStorage))if(LEAVING.test(key))localStorage.removeItem(key)}catch{}
  globalThis.Pistas?.forget();globalThis.Unidades?.forget();sessionGuesses.clear();if(typeof forgetWorkspaces==='function')forgetWorkspaces();if(typeof renderWeek==='function')renderWeek();
}
// Se guarda en español en los dos idiomas: progress.js y social.js reconocen por esa forma el apodo que no ha elegido nadie.
function newNickname(){
  const name='Jugador '+(100+Math.floor(Math.random()*900));
  try{localStorage.setItem('casi-casi:duelo:perfil',JSON.stringify({name}))}catch{}
  document.dispatchEvent(new CustomEvent('faraday:apodo',{detail:{name}}));
}
const playerReady=syncPlayer();
function playerId(){
  if(anonymousPlayer)return anonymousPlayer;
  try{anonymousPlayer=localStorage.getItem(PLAYER_KEY)}catch{}
  if(!validPlayer(anonymousPlayer))anonymousPlayer=crypto.randomUUID();
  try{localStorage.setItem(PLAYER_KEY,anonymousPlayer)}catch{}
  return anonymousPlayer;
}
// links = false mientras se responde: el autor y la licencia salen como texto, sin enlace, porque la ficha de la foto
// (Wikimedia Commons…) suele decir qué es y daría la respuesta. Con la explicación, ya respondida, van con su enlace.
function questionMedia(q,{eager=false,links=true}={}){
  if(!q.image)return '';
  const photo=q.image;
  return `<figure class="question-photo"><button type="button" class="photo-zoom" data-photo-zoom aria-expanded="false" aria-label="${tCommunity('Ampliar fotografía')}"><img src="${photo.src}" alt="${escapeHtml(photo.alt)}" loading="${eager?'eager" fetchpriority="high':'lazy'}"></button><figcaption>${links?`<a href="${photo.url}" target="_blank" rel="noopener">${photo.credit}</a> · <a href="${photo.licenseUrl}" target="_blank" rel="noopener">${photo.license}</a>`:`${photo.credit} · ${photo.license}`}</figcaption></figure>`;
}
function populationMarkup(q){return `<section class="population" aria-label="${tCommunity('Cómo respondieron los demás')}"><div id="population-${q.id}"><p class="population-status is-loading">${tCommunity('Cargando…')}</p></div></section>`;}
function sourceLink(source){
  const title=escapeHtml(source.title||tCommunity('Fuente'));
  return /^https:\/\/[^\s]+$/i.test(source.url||'')?`<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">${title}</a>`:title;
}
// Solo se muestran filas escritas para la pregunta. Una fórmula por sí sola no explica qué significa cada número.
function calcMarkup(q){
  if(!q.calc?.rows?.length)return '';
  const answer=new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumSignificantDigits:3,useGrouping:'always'}).format(q.answer);
  const row=({label,value,source,assumed},extra='')=>{
    const citation=Number.isInteger(source)&&source>0?q.sources?.[source-1]:null;
    const note=citation?sourceLink(citation):assumed?tCommunity('Supuesto del modelo'):'';
    return `<div class="calc-row${extra}"><dt>${escapeHtml(label)}${note?`<span class="calc-basis">${note}</span>`:''}</dt><dd>${escapeHtml(value)}</dd></div>`;
  };
  return `<dl class="calc-table">${q.calc.rows.map(r=>row(r)).join('')}${row({label:q.calc.result||tCommunity('Resultado'),value:`≈ ${answer} ${q.unit}`},' calc-result')}</dl>`;
}
function explainMarkup(q){
  const table=calcMarkup(q);
  const explanation=table?q.calc.intro:q.math;
  const steps=q.reasoning?.steps?.length?`<details class="explain-more"><summary>${tCommunity('Razonamiento completo')}</summary><ol class="explain-steps">${q.reasoning.steps.map(step=>`<li>${escapeHtml(step)}</li>`).join('')}</ol></details>`:'';
  const expression=!table&&q.referenceExpression&&!q.math?.includes(q.referenceExpression)?`<details class="explain-more calc-expression"><summary>${tCommunity('Ver la operación de referencia')}</summary><p>${escapeHtml(q.referenceExpression)}</p></details>`:'';
  const sources=q.sources?.length?`<div class="explain-sources"><strong>${tCommunity('De dónde salen los datos')}</strong><ul>${q.sources.map(s=>`<li>${sourceLink(s)}${s.fact?`<span>${escapeHtml(s.fact)}</span>`:''}</li>`).join('')}</ul></div>`:'';
  return `${explanation?`<p class="calc-intro">${escapeHtml(explanation)}</p>`:''}${table}${expression}${q.assumptions?`<p class="explain-note">${tCommunity`<strong>Supuestos: </strong>${escapeHtml(q.assumptions)}`}</p>`:''}${sources}${steps}${questionMedia(q)}`;
}
// Por debajo de 1 (una respuesta en miles de millones), cifras significativas: con un decimal como mucho saldría «0».
function compactNumber(value){return new Intl.NumberFormat(window.I18n?.locale||'es-ES',value>=1e12?{notation:'compact',compactDisplay:'long',maximumFractionDigits:0}:value<1?{maximumSignificantDigits:3}:{notation:'compact',maximumFractionDigits:1}).format(value)}
function reasoningMarkup(q){
  if(!q.reasoning)return `<section class="reasoning"><h3>${tCommunity('Cómo se calcula')}</h3><p>${escapeHtml(q.math)}</p></section>`;
  return `<section class="reasoning"><h3>${tCommunity('Cómo se calcula')}</h3><ol>${q.reasoning.steps.map(step=>`<li>${escapeHtml(step)}</li>`).join('')}</ol><details class="reference-calculation"><summary>${tCommunity('Ver el cálculo de referencia')}</summary><code>${escapeHtml(q.referenceExpression||'')}</code><p>= ${format(q.answer,6)} ${escapeHtml(q.unit)}</p><p>${escapeHtml(q.math)}</p></details></section>`;
}
async function loadDailyDistribution(day,guesses){
  if(day.practice){const caption=document.getElementById('daily-score-caption');if(caption)caption.textContent=tCommunity('Reto extra de práctica · sin clasificación ni premios adicionales.');return}
  const chart=document.getElementById('daily-score-chart'),caption=document.getElementById('daily-score-caption');if(!chart||!caption)return;
  try{
    await playerReady;const player=playerId();
    const saved=await Promise.all(day.questions.map((q,i)=>fetch('/api/answers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q.id,player,guess:guesses[i]}),signal:AbortSignal.timeout(8000)})));
    if(saved.some(response=>response.status===409)&&await answeredElsewhere(day))return;
    if(saved.some(response=>!response.ok))throw Error('No se pudo sincronizar el día');
    const response=await fetch('/api/daily-scores',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:day.id,player}),signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Sin comparación');
    const data=await response.json();if(!chart.isConnected)return;
    chart.innerHTML=dailyScoreSvg(data,day.id);
    // El puesto va en una etiqueta junto a la puntuación (decisión 0132); el texto de debajo solo dice cuántos han jugado.
    const rank=document.getElementById('daily-score-rank');if(rank&&data.count>=5&&data.closerPercent){rank.textContent=tCommunity`Mejor que el ${data.closerPercent}\u00a0%`;rank.hidden=false}
        const people=whole(data.count);
    caption.textContent=!data.count?tCommunity('Eres de los primeros: la curva es una simulación hasta que más gente complete el reto.')
      :data.count===1?tCommunity`${people} persona ha completado este reto · la muestra aún es pequeña; la curva es una simulación hasta que haya más gente.`
      :data.count<5?tCommunity`${people} personas han completado este reto · la muestra aún es pequeña; la curva es una simulación hasta que haya más gente.`
      :data.count<SIM_MIN?tCommunity`${people} personas han completado este reto; la curva es una simulación hasta que haya más gente.`
      :tCommunity`${people} personas han completado este reto.`;
  }catch{if(caption.isConnected)caption.textContent=tCommunity('No se ha podido consultar la distribución diaria. Tu puntuación está guardada.')}
}
// Puntuación media simulada de un día (decisión 0014): media de tres factores de error, siempre la misma para cada día.
function simulatedDailyBins(seed,high,size=32){
  const random=seededRandom('dia-'+seed),normal=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random()),bins=Array(size).fill(0);
  const factor=()=>10**Math.abs(random()<.82?-.06+.42*normal():-.25+1.05*normal());
  for(let i=0;i<SIM_SIZE;i++){const log=Math.log10((factor()+factor()+factor())/3);if(log<high)bins[Math.min(size-1,Math.floor(log/high*size))]++}
  return bins;
}
function dailyScoreSvg(data,seed=''){
  const simulated=data.count<SIM_MIN,{high,own}=data,count=simulated?SIM_SIZE:data.count,bins=simulated?simulatedDailyBins(seed,high,data.bins.length):data.bins;
  const baseline=170,width=520,max=Math.max(1,...bins),barWidth=width/bins.length;
  const bars=bins.map((n,i)=>n?`<rect x="${20+i*barWidth+1}" y="${baseline-n/max*125}" width="${barWidth-2}" height="${n/max*125}" rx="3"/>`:'').join('');
  let curve='';if(count>=5){const values=Array.from({length:97},(_,i)=>bins.reduce((sum,n,j)=>sum+n*Math.exp(-.5*((i/96*bins.length-j-.5)/1.2)**2),0)),peak=Math.max(...values);curve=`<path class="daily-density" d="${values.map((v,i)=>`${i?'L':'M'}${20+i/96*width},${baseline-v/peak*125}`).join(' ')}"/>`}
  const ownX=20+Math.log10(own)/high*width;
  return `<svg viewBox="0 0 560 220" class="daily-distribution-svg"><path class="chart-grid" d="M20 170H540"/><g class="daily-bars">${bars}</g>${curve}<path class="daily-you-line" d="M${ownX} 25V178"/><rect class="daily-you-pill" x="${Math.max(20,Math.min(484,ownX-28))}" y="181" width="56" height="24" rx="12"/><text class="daily-you-label" x="${Math.max(48,Math.min(512,ownX))}" y="198" text-anchor="middle">${tCommunity('Tú')}</text>${simulated?'<text class="axis-label" x="540" y="14" text-anchor="end">'+(window.FaradayApp?tCommunity('Muestra de ejemplo'):tCommunity('Muestra simulada'))+'</text>':''}<text class="axis-label" x="20" y="218">1×</text><text class="axis-label" x="540" y="218" text-anchor="end">${compactNumber(10**high)}×</text></svg>`;
}
// El día del juego cambia a las 00:00 de Madrid. cambioDeDia(fecha) dice cuándo es eso en este teléfono para esa fecha de
// Madrid (la de hoy, si no se dice): fin = el instante; hora = «medianoche» o «las 20:00», para «a …» y «antes de …». En
// inglés, «midnight» o «8:00 PM», para «at …» y «before …».
const diaDeMadrid=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}).format(new Date());
function cambioDeDia(fecha=diaDeMadrid()){
  let fin=Date.parse(fecha+'T00:00:00Z')+23*3600000; // Madrid va una o dos horas por delante de UTC.
  if(Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',hour:'2-digit',hourCycle:'h23'}).format(fin)))fin-=3600000;
  const aquí=new Date(fin),h=aquí.getHours(),m=aquí.getMinutes();
  const reloj=()=>window.I18n?.idioma==='en'?new Intl.DateTimeFormat(window.I18n.locale,{hour:'numeric',minute:'2-digit'}).format(aquí):`${h===1?'la':'las'} ${h}:${String(m).padStart(2,'0')}`;
  return {fin,hora:h||m?reloj():tCommunity('medianoche')};
}
// Lo mismo para lo que cambia cada semana: «el lunes» o, fuera de la hora de Madrid, «el domingo a las 17:00».
function cambioDeSemana(){
  const domingo=new Date(diaDeMadrid()+'T12:00:00Z');domingo.setUTCDate(domingo.getUTCDate()+(7-domingo.getUTCDay())%7);
  const {fin,hora}=cambioDeDia(domingo.toISOString().slice(0,10));
  return hora===tCommunity('medianoche')?tCommunity('el lunes'):tCommunity`el ${new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{weekday:'long'}).format(fin-1)} a ${hora}`;
}
// El reto es el de la fecha de Madrid, conteste o no el servidor: si el teléfono ha pasado de día desde que se supo cuál era
// la jornada de hoy, la guardada ya es de archivo. Se mira al volver, cada minuto sin red y al tocar; cuando el servidor
// contesta, manda él. fechaVista = la fecha del teléfono la última vez que se supo, para que un reloj mal puesto no le pise.
var diaSinConfirmar=false; // Se ha pasado de día aquí y aún no se tiene la jornada nueva (noDailyNote, app.js).
let fechaVista=diaDeMadrid();
function pasarDeDia(){
  const hoy=diaDeMadrid();if(hoy<=fechaVista)return false;
  fechaVista=hoy;if(hoy<=todayKey)return false;
  const antes=todayKey;todayKey=hoy;currentDay=DAYS.find(day=>day.id===hoy)||null;diaSinConfirmar=!currentDay;renderWeek();
  document.dispatchEvent(new CustomEvent('faraday:dia',{detail:{antes,día:hoy}}));return true;
}
const sinRed=()=>window.navigator?.onLine===false||window.FaradayApp?.conectada===false;
// El calendario inglés puede sustituir al de respaldo con los mismos identificadores y otra revisión o traducción.
const preguntasDe=day=>(day?.questions||[]).map(q=>window.I18n?.idioma==='en'?JSON.stringify([q.id,q.revision??1,q.answer,q.title]):q.id).join();
// Un lunes que el servidor no ha podido leer no viene en el calendario y sale en `unread`: se vuelve a pedir enseguida,
// cada vez más despacio (además del minuto de siempre), sin recargar.
let unreadTries=0,unreadTimer=0;
function retryUnread(unread){
  if(unreadTimer){clearTimeout(unreadTimer);unreadTimer=0}
  if(!unread?.length){unreadTries=0;return}
  unreadTimer=setTimeout(()=>{unreadTimer=0;refreshDailyCalendar()},Math.min(60000,3000*2**unreadTries++));
}
if(window.DAILY_CALENDAR?.unread?.length)retryUnread(window.DAILY_CALENDAR.unread);
// quiet = la app acaba de abrirse y se pone al día: que ya esté el reto de hoy no es noticia, y taparía otro aviso.
async function refreshDailyCalendar({quiet=false}={}){
  if(sinRed())pasarDeDia();
  const vista=diaDeMadrid(); // La de cuando se pregunta: la respuesta puede llegar ya pasada la medianoche.
  try{const response=await fetch('/api/calendar',{cache:'no-store',signal:AbortSignal.timeout(6000)});if(!response.ok){pasarDeDia();return}const data=await response.json();
    fechaVista=vista;const pendiente=diaSinConfirmar;diaSinConfirmar=false;
    // Lo que no se ha podido leer, y el de hoy si no viene, se queda como estaba aquí.
    const unread=data.unread||[],days=[...data.days,...DAYS.filter(d=>(unread.includes(d.id)||d.id===data.date)&&!data.days.some(one=>one.id===d.id))].sort((a,b)=>a.id<b.id?-1:1);
    if(window.DAILY_CALENDAR)window.DAILY_CALENDAR.unread=unread;retryUnread(unread);
    // Hay algo que cambiar si es otra fecha, si llega un día que faltaba o si uno trae otras preguntas (las de la comunidad).
    const mine=new Map(DAYS.map(d=>[d.id,preguntasDe(d)]));
    // El archivo y quién firma una pregunta pueden cambiar sin que cambien las preguntas (un apodo retirado, una cuenta borrada).
    if(window.DAILY_CALENDAR&&data.archive)window.DAILY_CALENDAR.archive=data.archive;
    const nuevas=new Map(days.flatMap(d=>d.questions||[]).map(q=>[q.id,q]));
    for(const q of DAYS.flatMap(d=>d.questions||[]))if(q.community&&nuevas.has(q.id))q.author=nuevas.get(q.id).author;
    if(data.date===todayKey&&days.every(d=>mine.get(d.id)===preguntasDe(d))){if(pendiente||unread.length)renderWeek();return}
    // Con una pregunta delante no se le quita: activeDay sigue siendo el de antes hasta que sale o la termina.
    const antes=todayKey,tenía=currentDay?preguntasDe(currentDay):null;DAYS=days;todayKey=data.date;currentDay=DAYS.find(day=>day.id===todayKey)||null;
    if(typeof loadedDays!=='undefined')for(const d of days)loadedDays.delete(d.id);
    renderWeek();
    if(!quiet&&data.date>=antes){
      if(antes!==todayKey||tenía===null&&currentDay){if(currentDay||!unread.includes(todayKey))showToast(currentDay?tCommunity('Ya está el reto de hoy.'):tCommunity('La próxima edición está en preparación.'))}
      else if(currentDay&&preguntasDe(currentDay)!==tenía)showToast(typeof activeDay!=='undefined'&&activeDay?.id===todayKey&&document.getElementById('game-shell')?.hidden===false?tCommunity('El reto de hoy ha cambiado: el nuevo estará al salir.'):tCommunity('El reto de hoy ha cambiado.'));
    }
    // Día nuevo con la app viva: la racha, las misiones, las ligas y el archivo se ponen al día. Va detrás del aviso de arriba para que el de la racha en peligro lo tape.
    // repetido = el día ya se había pasado aquí sin red: se vuelve a avisar, ahora que hay servidor, sin repetir ofertas.
    if(antes!==todayKey||pendiente)document.dispatchEvent(new CustomEvent('faraday:dia',{detail:{antes,día:todayKey,...(antes===todayKey&&{repetido:true})}}))}catch{pasarDeDia()}
}
setInterval(()=>refreshDailyCalendar(),60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDailyCalendar()});
window.addEventListener?.('online',()=>refreshDailyCalendar());
// Con el resumen delante vuelve la red: se manda lo de ese día y se pide la comparación que faltó (en la app, app-ios-pantallas.js).
window.addEventListener?.('online',()=>{if(!window.FaradayApp&&typeof activeDay!=='undefined'&&activeDay&&document.getElementById('daily-score-chart'))loadDailyDistribution(activeDay,getGuesses(activeDay))});
// Al tocar, antes que nadie: ningún acceso abre como reto de hoy la jornada de ayer.
document.addEventListener('click',event=>{
  if(!pasarDeDia()||currentDay)return;
  if(!sinRed())refreshDailyCalendar(); // Con red, la jornada nueva se pide ya, sin esperar al minuto.
  else if(event.target.closest?.('[data-play],#menu-today,.sum-next,[data-league="play"]'))showToast(noDailyNote());
},true);
// Con un 0 % no se dice «más cerca que el 0 %»: es de las respuestas más lejanas. El espacio antes de % es duro.
const closerText=(percent,count)=>!percent?tCommunity('De las más lejanas'):count?tCommunity`Más cerca que el ${percent}\u00a0% de ${count} jugadores`:tCommunity`Más cerca que el ${percent}\u00a0%`;
async function loadDistribution(q,guess){
  if(activeDay?.practice){const box=document.getElementById('population-'+q.id);if(box)box.innerHTML=`<p class="population-status">${tCommunity('Práctica extra: consulta el cálculo y sus fuentes. Tu respuesta no modifica las estadísticas del reto oficial.')}</p>`;return}
  const target=document.getElementById(`population-${q.id}`);if(!target)return;
  const rank=document.getElementById(`rank-${q.id}`),factor=Math.max(guess/q.answer,q.answer/guess),day=activeDay;
  let data=null;
  try{
    await playerReady;
    const response=await fetch('/api/answers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q.id,player:playerId(),guess}),signal:AbortSignal.timeout(8000)});
    if(response.ok)data=await response.json();
    else if(response.status===409&&await answeredElsewhere(day,day.questions?.findIndex(one=>one.id===q.id),guess))return;
  }catch{}
  if(!target.isConnected)return;
  if(data&&data.count>=SIM_MIN){
    target.innerHTML=distributionSvg(q,guess,{...data,simulated:false});
    if(rank)rank.textContent=closerText(data.closerPercent,whole(data.count));
    document.dispatchEvent(new CustomEvent('faraday:distribucion',{detail:{question:q.id,guess,data}}));
    return;
  }
  const logs=simulatedLogs(q),low=-1,high=1,bins=Array(26).fill(0);
  for(const value of logs)if(value>=low&&value<=high)bins[Math.min(25,Math.floor((value-low)/(high-low)*26))]++;
  const farther=logs.filter(value=>Math.abs(value)>Math.log10(factor)).length;
  target.innerHTML=distributionSvg(q,guess,{bins,low,high,count:logs.length,simulated:true});
  if(rank)rank.textContent=tCommunity`${closerText(Math.round(farther/logs.length*100))} · simulación`;
  // data null = muestra simulada: casi.js no saca porcentajes de ella (decisión 0014).
  document.dispatchEvent(new CustomEvent('faraday:distribucion',{detail:{question:q.id,guess,data:null}}));
}
// Muestra simulada (decisión 0014): mientras haya menos de SIM_MIN respuestas reales, el gráfico usa
// estimaciones simuladas, siempre las mismas para cada pregunta, y lo dice en el propio gráfico. Nunca se guardan.
const SIM_MIN=30,SIM_SIZE=600;
function seededRandom(text){let h=1779033703^text.length;for(let i=0;i<text.length;i++){h=Math.imul(h^text.charCodeAt(i),3432918353);h=h<<13|h>>>19}return()=>{h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);h^=h>>>16;return (h>>>0)/4294967296}}
function simulatedLogs(q){
  // log10(estimación / referencia): campana algo desplazada hacia abajo (se suele subestimar) y con colas más anchas.
  const random=seededRandom(q.id),normal=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random());
  return Array.from({length:SIM_SIZE},()=>random()<.82?-.06+.42*normal():-.25+1.05*normal());
}
function distributionSvg(q,guess,{bins,low,high,count,simulated}){
  const position=value=>20+(value-low)/(high-low)*520,ownLog=Math.log10(guess/q.answer),max=Math.max(1,...bins),height=120,base=166,barWidth=520/bins.length;
  const bars=bins.map((n,i)=>n?`<rect x="${(20+i*barWidth+1.5).toFixed(1)}" y="${(base-n/max*height).toFixed(1)}" width="${(barWidth-3).toFixed(1)}" height="${(n/max*height).toFixed(1)}" rx="3" style="--i:${i}"/>`:'').join('');
  const outside=ownLog<low?'left':ownLog>high?'right':'',own=outside==='left'?20:outside==='right'?540:position(ownLog),answer=position(0);
  const label=outside==='left'?tCommunity('‹ Tú'):outside==='right'?tCommunity('Tú ›'):tCommunity('Tú'),tagWidth=outside?50:40,tagX=Math.max(20,Math.min(540-tagWidth,own-tagWidth/2)),
    // «Simulación» va a la derecha; si la chapa «Tú» cae ahí, pasa a la izquierda. 125 es su ancho con la letra del móvil y algo de aire.
    simLeft=tagX+tagWidth>540-125,
    whose=!simulated?tCommunity`${count} respuestas de otros jugadores`:window.FaradayApp?tCommunity('Distribución de ejemplo'):tCommunity('Distribución simulada');
    // Las cifras del eje, en la unidad en la que se respondió: son las de «Tú» y «Real» de encima. Salvo con una escala que las
    // deje diminutas (0,0000619 miles de millones): ahí el eje sigue en la unidad de la pregunta, y lo dice.
    suya=enSuUnidad(q,guess),corto=Unidades.escala(q,suya.opcion)&&suya.convertir(q.answer)<.01,convertir=corto?n=>n:suya.convertir,
    dicha=n=>n<1?compactNumber(n):format(n);
  return `<svg class="distribution-svg" viewBox="0 0 560 214" role="img" aria-label="${corto?tCommunity`${whose}. Tu estimación ${dicha(guess)}; referencia ${dicha(q.answer)} ${escapeHtml(q.unit)}. Escala logarítmica.`:tCommunity`${whose}. Tu estimación ${dicha(suya.tu.cifra)}; referencia ${dicha(convertir(q.answer))}. Escala logarítmica.`}"><path class="chart-grid" d="M20 166H540"/><g class="distribution-bars">${bars}</g><path class="reference-line" d="M${answer} 40V172"/><path class="guess-line" d="M${own} 36V172"/><rect class="you-tag" x="${tagX}" y="10" width="${tagWidth}" height="24" rx="12"/><text class="you-tag-text" x="${tagX+tagWidth/2}" y="27" text-anchor="middle">${label}</text><text class="axis-label" x="20" y="192">${compactNumber(convertir(q.answer*10**low))}</text><text class="axis-label answer-axis" x="${answer}" y="192" text-anchor="middle">${compactNumber(convertir(q.answer))}</text><text class="axis-label" x="540" y="192" text-anchor="end">${compactNumber(convertir(q.answer*10**high))}</text><text class="axis-caption" x="${answer}" y="209" text-anchor="middle">${corto?tCommunity`real · en ${escapeHtml(q.unit)}`:tCommunity('real')}</text>${simulated?`<text class="chart-sim-label" x="${simLeft?20:540}" y="26" text-anchor="${simLeft?'start':'end'}">${tCommunity('simulación')}</text>`:''}</svg>`;
}
document.addEventListener('click',event=>{const button=event.target.closest('[data-refresh-distribution]');if(!button)return;const index=activeDay.questions.findIndex(q=>q.id===button.dataset.refreshDistribution);if(index>=0)loadDistribution(activeDay.questions[index],getGuesses(activeDay)[index])});

// Si la foto de una pregunta no carga (una jornada publicada con una foto que ya no existe, un despliegue sin el
// fichero…), se quita el recuadro entero: mejor sin foto que con un hueco y el crédito de una imagen que no se ve.
// El evento error no burbujea, por eso se escucha en captura.
document.addEventListener('error',event=>{
  const img=event.target;
  if(!(img instanceof HTMLImageElement))return;
  const figure=img.closest('.question-photo');
  if(figure)(figure.closest('.hint-photo')||figure).hidden=true;
},true);

// Ampliar fotografía: al pulsar la imagen se abre encima de todo; se cierra pulsando fuera o con Escape.
(()=>{
  let box=null,opener=null;
  const close=()=>{if(!box||box.classList.contains('closing'))return;const el=box,back=opener;box=null;opener=null;el.classList.add('closing');setTimeout(()=>el.remove(),190);document.body.classList.remove('lightbox-open');if(back&&back.isConnected)back.focus()};
  document.addEventListener('click',event=>{
    const link=event.target.closest&&event.target.closest('[data-photo-zoom]');
    if(!link||box)return;
    event.preventDefault();
    const img=link.querySelector('img');
    opener=link;
    box=document.createElement('div');
    box.className='lightbox';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label',tCommunity('Fotografía ampliada'));
    const big=document.createElement('img');big.src=img.src;big.alt=img.alt;
    box.appendChild(big);
    box.addEventListener('click',close);
    document.body.appendChild(box);document.body.classList.add('lightbox-open');
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&box){event.stopImmediatePropagation();event.preventDefault();close()}},true);
})();
