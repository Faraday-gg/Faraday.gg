// ¿Se ve la portada? Con otra pantalla encima no hace falta mover lo de debajo: avatar3d.js para el avatar (HomeCover.avatar)
// y home.css sus animaciones (body.home-covered). Se decide midiendo lo que tapa cada capa y no por su nombre, porque una misma
// pantalla puede ocuparlo todo en el móvil y ser un panel en escritorio. Va aparte del 3D para que valga aunque este no cargue.
(()=>{
  const LAYERS='dialog[open],:is(.game-shell,.league-shell,.profile-shell,.market-shell,.plus-page):not([hidden])',EVERY=200;
  const state=window.HomeCover={avatar:false,all:false};
  let timer=0;
  // Lo pesado de una pantalla se monta cuando ya se ha pintado su marco, que es la respuesta al toque. El tope es para las
  // pestañas en segundo plano, donde no hay fotogramas.
  window.afterPaint=()=>new Promise(done=>{const late=setTimeout(done,150);requestAnimationFrame(()=>setTimeout(()=>{clearTimeout(late);done()}))});
  // Un fondo translúcido, o una capa a medio aparecer, deja ver la portada.
  const solid=style=>style.opacity==='1'&&style.visibility==='visible'&&style.clipPath==='none'&&/^rgb\(|, 1\)$/.test(style.backgroundColor);
  function set(avatar,all){
    state.avatar=avatar;
    if(all!==state.all){state.all=all;document.body.classList.toggle('home-covered',all)}
  }
  function measure(){
    clearTimeout(timer);timer=0;
    const layers=document.querySelectorAll(LAYERS);
    if(!layers.length)return set(false,false);
    const wide=document.documentElement.clientWidth,tall=window.innerHeight,hole=document.querySelector('#home-avatar')?.getBoundingClientRect();
    let avatar=false,all=false;
    for(const layer of layers){
      if(layer.matches('dialog:modal')&&solid(getComputedStyle(layer,'::backdrop'))){all=true;break}
      const style=getComputedStyle(layer);if(!solid(style))continue;
      // Las esquinas redondas no tapan: se mide el rectángulo que cabe dentro.
      const box=layer.getBoundingClientRect(),corner=(parseFloat(style.borderTopLeftRadius)||0)*.3-.5;
      const hides=(left,top,right,bottom)=>box.left+corner<=left&&box.top+corner<=top&&box.right-corner>=right&&box.bottom-corner>=bottom;
      if(hides(0,0,wide,tall)){all=true;break}
      if(hole?.width&&hides(Math.max(0,hole.left),Math.max(0,hole.top),Math.min(wide,hole.right),Math.min(tall,hole.bottom)))avatar=true;
    }
    set(avatar||all,all);
    // La capa puede crecer o encoger con su contenido y sus animaciones: se vuelve a mirar mientras siga abierta.
    timer=setTimeout(measure,EVERY);
  }
  // Al cerrar se mira en el acto: el avatar tiene que moverse ya en el primer fotograma en que se ve.
  new MutationObserver(()=>{if(state.avatar)measure();else if(!timer)timer=setTimeout(measure,EVERY)})
    .observe(document.body,{subtree:true,attributes:true,attributeFilter:['open','hidden']});
  addEventListener('resize',()=>{if(timer)measure()});
  measure();
})();
