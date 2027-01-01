// Anuncios con recompensa (decisión 0039). De momento es solo la interfaz: un anuncio SIMULADO con cuenta atrás.
// Cuando se integren anuncios de verdad, se cambia solo este archivo: quien lo usa llama a Ads.rewarded() y recibe
// una promesa que vale true si el anuncio se vio entero (hay premio) y false si se cerró antes o falló (no lo hay).
// Cerrar con la X un anuncio ya visto no pierde nada: la pista se enseña y la partida queda esperando (false, y
// continuations.js guarda el recibo).
(()=>{
  const t=window.I18n?.de('ads')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const SECONDS=15;
  let dialog=null,pending=null,timer=null,hint=false;

  function build(){
    if(dialog)return dialog;
    dialog=document.createElement('dialog');
    dialog.className='ad-dialog';dialog.setAttribute('aria-labelledby','ad-title');
    dialog.innerHTML=`<p class="ad-top"><span class="ad-label">${t('Publicidad')}</span><button type="button" class="ad-close" aria-label="${t('Cerrar el anuncio')}" data-ad-close><i class="icon-x" aria-hidden="true"></i></button></p>
<h2 id="ad-title" class="sr-only">${t('Anuncio')}</h2>
<div class="ad-slot" aria-hidden="true"><span class="ad-mock-mark">≈</span><b>${t('Aquí irá el anuncio')}</b><small>${t('Anuncio simulado · aún no hay anuncios reales')}</small></div>
<div class="ad-progress" aria-hidden="true"><i></i></div>
<p class="ad-status" aria-live="polite"></p>
<button type="button" class="game-primary ad-done" hidden>${t('Ver la pista <span aria-hidden="true">→</span>')}</button>`;
    document.body.append(dialog);
    dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()}); // Que Escape cierre el anuncio, no el juego.
    const close=()=>finish(hint&&!dialog.querySelector('.ad-done').hidden);
    dialog.addEventListener('cancel',close);
    dialog.addEventListener('click',e=>{if(e.target.closest('[data-ad-close]'))close();else if(e.target.closest('.ad-done')&&!dialog.querySelector('.ad-done').hidden)finish(true)});
    return dialog;
  }

  function finish(watched){
    clearInterval(timer);timer=null;
    if(dialog?.open)dialog.close();
    const resolve=pending;pending=null;resolve?.(watched);
  }

  // Muestra un anuncio y espera a que termine. Si ya hay uno abierto, no abre otro.
  function rewarded({kind='pista',seconds,doneLabel}={}){
    // Con la suscripción no hay publicidad (decisión 0076): el premio se da sin anuncio.
    if(kind==='pista'){
      if(window.Progress?.plus?.())return Promise.resolve(true);
    }
    if(pending)return Promise.resolve(false);
    const d=build(),bar=d.querySelector('.ad-progress i'),status=d.querySelector('.ad-status'),done=d.querySelector('.ad-done');
    const duration=Number.isFinite(seconds)&&seconds>0?seconds:(window.Ads.SECONDS||SECONDS);
    const total=duration*1000,start=Date.now();
    const challenge=kind==='tendencias'||kind==='continuation';
    done.textContent=doneLabel||(challenge?t('Jugar la partida extra →'):t('Ver la pista →'));
    done.hidden=true;hint=kind==='pista';bar.style.setProperty('--p','0');
    const tick=()=>{
      const left=Math.max(0,total-(Date.now()-start));bar.style.setProperty('--p',String(1-left/total));
      if(left>0){status.textContent=challenge?t`La partida extra se desbloquea en ${Math.ceil(left/1000)} s`:t`La pista llega en ${Math.ceil(left/1000)} s · si lo cierras antes, no hay pista`;return}
      clearInterval(timer);timer=null;status.textContent=challenge?t('¡Listo! Ya puedes jugar la partida extra.'):t('¡Listo! Ya puedes ver tu pista.');done.hidden=false;done.focus();
    };
    tick();timer=setInterval(tick,250);
    d.showModal();
    return new Promise(resolve=>{pending=resolve});
  }

  // simulated: true mientras no haya anuncios reales (lo usa la interfaz para avisar).
  window.Ads={rewarded,SECONDS,simulated:true};
})();
