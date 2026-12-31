// Momento «¡Casi casi!» (decisión 0030): cuando una respuesta del reto diario o del archivo queda a menos de 1,1× de la
// cifra real, la tarjeta de respuesta lo celebra (destello, sello «¡CASI CASI!» y un sonido propio) y dice cuántos más lo
// han clavado. Estimar con esa precisión es raro: es un logro que apetece contar (moneda social) y el pico de la partida.
// Aquí vive la regla (qué cuenta como «Casi casi», el contador sin repeticiones y el texto del dato social) y el adorno de
// la tarjeta. progress.js guarda el contador y desbloquea la pieza exclusiva del avatar; duel.js solo enseña un indicador.
// Sin presión ni castigos (juegan menores): no hay cuenta atrás ni se pierde nada por no clavarla.
(()=>{
  const t=window.I18n?.de('casi')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const LIMIT=1.1,GOAL=10,KEEP=300;
  // Cuenta como «Casi casi» un multiplicador por debajo de 1,1× (1× es exacto).
  const is=factor=>Number.isFinite(factor)&&factor>=1&&factor<LIMIT;
  // Contador guardado en el progreso: n = total; ids = preguntas ya contadas (las últimas KEEP), para no contar dos veces.
  function normalize(saved){
    const ids=Array.isArray(saved?.ids)?[...new Set(saved.ids.filter(id=>typeof id==='string'&&id))].slice(-KEEP):[];
    const n=Number.isInteger(saved?.n)&&saved.n>=0?saved.n:0;
    return {n:Math.max(n,ids.length),ids};
  }
  // Suma uno si la respuesta es «Casi casi» y esa pregunta no se había contado ya. Devuelve el contador nuevo.
  function record(saved,{question,factor}={}){
    const current=normalize(saved);
    if(!is(factor)||typeof question!=='string'||!question||current.ids.includes(question))return {record:current,counted:false};
    return {record:{n:current.n+1,ids:[...current.ids,question].slice(-KEEP)},counted:true};
  }
  // Dato social con la distribución real. Con la muestra simulada (decisión 0014) no se inventa ningún porcentaje.
  // data = respuesta de /api/answers ({count, near}) o null si la tarjeta está usando la simulación.
  const percent=value=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:0}).format(value);
  function social(data,{today=true}={}){
    if(!data||!Number.isInteger(data.near)||!Number.isInteger(data.count)||data.count<1)return {real:false,text:t('¡Lo has clavado! Aún hay pocas respuestas para saber cuántos más lo han hecho.')};
    const share=data.near/data.count*100;
    const text=!data.near?(today?t('Nadie más lo ha clavado hoy.'):t('Nadie más lo ha clavado.'))
      :share<1?(today?t('Menos del 1 % lo ha clavado hoy.'):t('Menos del 1 % lo ha clavado.'))
      :share<=50?(today?t`Solo el ${percent(share)} % lo ha clavado hoy.`:t`Solo el ${percent(share)} % lo ha clavado.`)
      :today?t`El ${percent(share)} % lo ha clavado hoy.`:t`El ${percent(share)} % lo ha clavado.`;
    return {real:true,text};
  }
  window.CasiCasi={LIMIT,GOAL,is,normalize,record,social};
  if(typeof document==='undefined'||!document.addEventListener)return;

  // La celebración completa (destello y sonido) solo al responder; al volver a abrir la pregunta, el sello queda quieto.
  let fresh=null;
  document.addEventListener('faraday:answer',({detail})=>{fresh=detail?.question||null});
  const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Arco eléctrico entre «Tú» y «Real»: salta una vez por el hueco que las separa, antes del sello, y se quita al apagarse.
  // Son dos trazos que se relevan a mitad del salto; cada uno, un halo dorado con el centro claro.
  function arc(box){
    const real=box.querySelector('.ledger-real');if(!real||calm())return;
    const bolt=d=>`<g><path d="${d}"/><path class="casi-arc-core" d="${d}"/></g>`;
    real.insertAdjacentHTML('beforeend',`<svg class="casi-arc" viewBox="0 0 48 28" aria-hidden="true" focusable="false">${bolt('M2 11L12 7L16 15L25 9L28 20L36 13L46 17')}${bolt('M2 11L9 16L18 8L23 19L32 11L37 21L46 17')}</svg>`);
    const svg=real.lastElementChild;svg.addEventListener('animationend',event=>{if(event.target===svg)svg.remove()});
  }
  // Lo llama renderResult (app.js) con la tarjeta ya pintada.
  function card(q,factor,{today=true}={}){
    const verdict=document.querySelector('#game-content .verdict'),box=verdict?.closest('.game-card'),justNow=fresh===q.id;fresh=null;
    if(!verdict||!box||!is(factor))return;
    const count=justNow&&window.Progress?.casi?window.Progress.casi():0;
    verdict.insertAdjacentHTML('afterend',`<div class="casi-moment" role="status"><strong class="casi-stamp">${t('¡CASI CASI!')}</strong>${count?`<small class="casi-count">${t`Tu n.º ${count}`}</small>`:''}<p class="casi-social" data-casi-social="${q.id}" data-today="${today}"></p></div>`);
    box.classList.add('is-casi');
    if(justNow){box.classList.remove('casi-fresh');void box.offsetWidth;box.classList.add('casi-fresh');arc(box);window.Sound?.resume?.();window.Sound?.casi?.(calm()?.05:.75)}
  }
  // community.js avisa cuando tiene la distribución de la pregunta (real o simulada).
  document.addEventListener('faraday:distribucion',({detail})=>{
    const line=[...document.querySelectorAll('[data-casi-social]')].find(el=>el.dataset.casiSocial===detail?.question);if(!line)return;
    const result=social(detail.data,{today:line.dataset.today==='true'});line.textContent=result.text;line.classList.toggle('is-estimate',!result.real);
  });
  window.CasiCasi.card=card;
})();
