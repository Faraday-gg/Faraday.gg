// «¿Por qué Faraday?» (pie de la portada) y qué es un faradio (saldo del perfil): un solo cuadro que enseña el texto que toca.
(()=>{
  const $id=id=>document.getElementById(id),dialog=$id('faraday-dialog'),steps=[...dialog.querySelectorAll('.auth-step')];
  const int=n=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:0,useGrouping:'always'}).format(n);
  let opener=null,pressedOut=false;
  function open(button,name){
    for(const step of steps)step.hidden=step.id!==`faraday-${name}`;
    dialog.setAttribute('aria-labelledby',`faraday-${name}-title`);
    // El saldo de verdad y no el número pintado: mientras vuelan las monedas, el botón enseña una cuenta a medias.
    if(name==='faradios')$id('faraday-amount').textContent=int(window.Progress.coins());
    opener=button;dialog.showModal();
  }
  $id('faraday-why').addEventListener('click',event=>open(event.currentTarget,'nombre'));
  $id('profile-coins').addEventListener('click',event=>open(event.currentTarget,'faradios'));
  $id('faraday-close').addEventListener('click',()=>dialog.close());
  // Safari no da el foco a un botón al tocarlo, así que el navegador no siempre sabe devolverlo.
  dialog.addEventListener('close',()=>opener?.focus({preventScroll:true}));
  // El relleno del cuadro también es «dialog»: solo cuenta como fuera lo que cae fuera de su rectángulo, y el toque tiene
  // que empezar ahí (seleccionar texto y soltar fuera no lo cierra).
  const isOut=({target,clientX:x,clientY:y})=>{const r=dialog.getBoundingClientRect();return target===dialog&&(x<r.left||x>r.right||y<r.top||y>r.bottom)};
  dialog.addEventListener('pointerdown',event=>{pressedOut=isOut(event)});
  dialog.addEventListener('click',event=>{if(pressedOut&&isOut(event))dialog.close()});
  // En window y en captura: Escape cierra el cuadro antes de que lo vea el perfil de debajo (progress.js escucha en document).
  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||!dialog.open)return;
    event.preventDefault();event.stopImmediatePropagation();dialog.close();
  },true);
})();
