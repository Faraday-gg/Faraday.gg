// Pistas (decisión 0039): una por pregunta del reto (del día o del archivo), nunca en los duelos.
// Se desbloquea pagando faradios (Pistas.COST) o viendo un anuncio (ads.js, de momento simulado).
// La pista sale de lo que ya trae cada pregunta, sin escribir nada nuevo: entre qué potencias de 10 está la
// respuesta y, si se puede decir sin dar ninguna cifra, con qué datos se calcula. El título del razonamiento no vale: está
// escrito para leerse después y a veces es la respuesta («Casi cinco años sin escampar»).
// Qué preguntas tienen la pista desbloqueada se guarda en este navegador, como el resto del progreso.
(()=>{
  const t=window.I18n?.de('pistas')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const KEY='casi-casi:pistas',COST=100;
  let saved={};
  try{const data=JSON.parse(localStorage.getItem(KEY));if(data&&typeof data==='object')saved=data}catch{}
  const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(saved))}catch{}};
  const used=id=>saved[id]?.via||null;
  // Al salir de la cuenta, quien entre después en este dispositivo no hereda las pistas (community.js borra la clave).
  const forget=()=>{saved={}};

  // 10^n en palabras sencillas: 1.000, 10.000, 1 millón, 100 millones, 10.000 millones, 1 billón…
  const group=n=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:12,useGrouping:'always'}).format(n);
  function power(exp){
    if(exp>=12)return exp===12?t('1 billón'):t`${group(10**(exp-12))} billones`;
    // En inglés los miles de millones tienen nombre propio («billion»); en español son «1.000 millones».
    if(exp>=9&&window.I18n?.idioma==='en')return t`${group(10**(exp-9))} mil millones`;
    if(exp>=6)return exp===6?t('1 millón'):t`${group(10**(exp-6))} millones`;
    return group(Number(`1e${exp}`));
  }
  // Las dos potencias de 10 entre las que está la respuesta (la de abajo incluida).
  function range(answer){
    const exp=Math.floor(Math.log10(answer)+1e-9);
    return [power(exp),power(exp+1)];
  }
  // Los datos del cálculo, solo por su nombre y sin los resultados intermedios. Si uno lleva un número que no está ya en el
  // enunciado, con cifras o con letra, no se enseña ninguno. El año de un dato («Cosecha de 2025») no cuenta, salvo que sea la respuesta.
  const WORDS=new Set('cero dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince veinte treinta cuarenta cincuenta sesenta setenta ochenta noventa cien ciento cientos mil miles millón millones billón billones mitad doble triple tercio cuarto docena docenas'.split(' ')
    .concat('zero two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred hundreds thousand thousands million millions billion billions trillion trillions half twice third thirds quarter quarters dozen dozens'.split(' ')));
  const numbers=text=>String(text).match(/\d+(?:[.,]\d+)*/g)||[];
  function data(q){
    const names=(q.calc?.rows||[]).filter(row=>!/^\s*=/.test(row.value)).map(row=>row.label),given=new Set(numbers(q.title));
    const year=n=>/^20[12]\d$/.test(n)&&Math.max(n/q.answer,q.answer/n)>1.1;
    const tells=name=>name.toLowerCase().split(/[^a-záéíóúüñ]+/).some(word=>WORDS.has(word))||numbers(name).some(n=>!given.has(n)&&!year(n));
    return names.some(tells)?[]:names;
  }
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // Una cifra convertida, con sus tres cifras significativas: 328, 3,28 millones.
  function amount(n){
    const round=value=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumSignificantDigits:3,useGrouping:'always'}).format(value);
    if(n>=1e12)return round(n/1e12)==='1'?t('1 billón'):t`${round(n/1e12)} billones`;
    if(n>=1e9&&window.I18n?.idioma==='en')return t`${round(n/1e9)} mil millones`;
    if(n>=1e6)return round(n/1e6)==='1'?t('1 millón'):t`${round(n/1e6)} millones`;
    return round(n);
  }
  // Los límites, en la unidad con la que se está respondiendo (unidades.js). Se convierten los de siempre: buscar otras
  // potencias de 10 en cada unidad dejaría estrechar la respuesta cambiando de una a otra. Si solo cambia la escala (docenas,
  // miles, millones), se quedan en la original, que se entiende mejor.
  function where(q,opcion){
    const U=window.Unidades,other=opcion&&U&&opcion!==U.original(q)&&!U.escala(q,opcion),exp=Math.floor(Math.log10(q.answer)+1e-9);
    const [low,high]=other?[exp,exp+1].map(e=>amount(window.Medidas.desdeOriginal(Number(`1e${e}`),opcion,q.unitEs??q.unit,q.id))):range(q.answer);
    const unit=esc(other?U.nombre(q,opcion):q.unit);
    // «Entre 10 y 100 metros», pero «entre 1 millón y 10 millones de metros».
    return /ll(ón|ones)$/.test(high)?t`La respuesta está <b>entre ${low} y ${high}</b> de ${unit}.`:t`La respuesta está <b>entre ${low} y ${high}</b> ${unit}.`;
  }
  function box(q,opcion){
    const names=data(q);
    return `<aside class="hint-box" id="hint-text" aria-label="${t('Pista')}"><p class="hint-kicker"><span aria-hidden="true">💡</span> ${t('Pista')}</p><p id="hint-range">${where(q,opcion)}</p>${names.length?`<p class="hint-start">${t`Se calcula con: ${names.map(esc).join(' · ')}`}</p>`:''}</aside>`;
  }
  const BULB='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3Z"/></svg>';
  // Lo que se pinta en la pregunta: la pista si ya está desbloqueada; si no, nada (el botón va aparte).
  const markup=(q,opcion)=>used(q.id)?box(q,opcion):'';
  // Con la pista a la vista, se ha elegido otra unidad.
  const enUnidad=(q,opcion)=>{const line=document.getElementById('hint-range');if(line)line.innerHTML=where(q,opcion)};
  const button=q=>used(q.id)?'':`<button class="workspace-launch hint-launch" type="button" id="hint-toggle" aria-haspopup="dialog" title="${t('Pedir una pista')}">${BULB}<span class="sr-only">${t('Pedir una pista')}</span></button>`;

  // Ventana de oferta: pagar faradios o ver un anuncio.
  let dialog=null,current=null;
  function build(){
    if(dialog)return dialog;
    dialog=document.createElement('dialog');
    dialog.className='hint-dialog';dialog.setAttribute('aria-labelledby','hint-title');
    document.body.append(dialog);
    dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()}); // Que Escape cierre la ventana, no el juego.
    dialog.addEventListener('click',e=>{
      if(e.target===dialog||e.target.closest('[data-hint-close]'))dialog.close();
      else if(e.target.closest('[data-hint-pay]'))pay();
      else if(e.target.closest('[data-hint-ad]'))watch();
    });
    dialog.addEventListener('close',()=>{if(current&&!used(current.q.id))document.getElementById('hint-toggle')?.focus()});
    return dialog;
  }
  function render(){
    const coins=window.Progress?.coins?.()??0,short=Math.max(0,COST-coins),ad=window.Ads;
    dialog.innerHTML=`<button type="button" class="share-close" aria-label="${t('Cerrar')}" data-hint-close><i class="icon-x" aria-hidden="true"></i></button>
<p class="hint-dialog-icon" aria-hidden="true">💡</p>
<h2 id="hint-title">${t('¿Quieres una pista?')}</h2>
<p class="hint-dialog-text">${data(current.q).length?t('Te diremos entre qué cifras está la respuesta y con qué datos se calcula. Una por pregunta.'):t('Te diremos entre qué cifras está la respuesta. Una por pregunta.')}</p>
<div class="hint-options">
<button type="button" class="game-primary" data-hint-pay${short?' disabled':''}>${t`Usar ${COST} <span class="coin" aria-hidden="true">≈</span><span class="sr-only"> faradios</span>`}</button>
<p class="hint-balance">${!short?t`Tienes ${group(coins)} <span aria-hidden="true">≈</span><span class="sr-only"> faradios</span>.`
  :coins===1?t`Tienes ${group(coins)} <span aria-hidden="true">≈</span><span class="sr-only"> faradio</span>: te faltan ${group(short)}.`
  :t`Tienes ${group(coins)} <span aria-hidden="true">≈</span><span class="sr-only"> faradios</span>: te faltan ${group(short)}.`}</p>
${ad?`<button type="button" class="game-secondary" data-hint-ad>${window.FaradayApp?.anuncios===false?t`<span aria-hidden="true">⚡</span> Gratis: espera ${ad.SECONDS}&nbsp;s`:t('<span aria-hidden="true">▶</span> Ver un anuncio')}</button>${ad.simulated?`<p class="hint-balance">${t('De momento el anuncio es de prueba.')}</p>`:''}`:''}
</div>`;
  }
  const keep=(id,via)=>{saved[id]={via,at:new Date().toISOString().slice(0,10)};store()};
  function unlock(via){
    const {q,onUnlock}=current;
    keep(q.id,via);
    if(dialog.open)dialog.close();
    document.dispatchEvent(new CustomEvent('faraday:hint',{detail:{question:q.id,via}}));
    onUnlock?.(box(q),via);
  }
  // Con cuenta, la pista la cobra el servidor (Progress.pay, decisión 0062) y hay que esperar su respuesta.
  async function pay(){
    if(!current||used(current.q.id))return;
    const entry=current;
    const paid=window.Progress?.pay?await window.Progress.pay(COST,'pistas',entry.q.id):window.Progress?.spend?.(COST,'pistas');
    if(current!==entry)return;
    if(!paid){render();return}
    unlock('coins');
  }
  async function watch(){
    if(!current||used(current.q.id)||!window.Ads)return;
    const entry=current;dialog.close();
    // En la app, la pista queda guardada en cuanto la recarga se completa, por si iOS la cierra antes de tocar el botón.
    let full=false;
    const watched=await window.Ads.rewarded({alCompletar:()=>{full=true;keep(entry.q.id,'ad')}});
    if(current!==entry||!full&&used(entry.q.id))return;
    if(watched||full)unlock('ad');
    else{window.showToast?.(window.FaradayApp?.anuncios===false?t('Sin recarga completa no hay pista.'):t('Sin anuncio completo no hay pista.'));document.getElementById('hint-toggle')?.focus()}
  }
  // Abre la oferta para una pregunta. onUnlock(html, via) recibe la pista ya pintada.
  function open(q,onUnlock){
    if(used(q.id))return;
    current={q,onUnlock};build();render();dialog.showModal();
  }

  window.Pistas={COST,used,markup,enUnidad,button,open,range,data,forget};
})();
