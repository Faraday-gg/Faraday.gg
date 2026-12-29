// ¿Se ve la portada? Con otra pantalla encima no hace falta mover lo de debajo: avatar3d.js para el avatar (HomeCover.avatar)
// y home.css sus animaciones (body.home-covered). Se decide midiendo lo que tapa cada capa y no por su nombre, porque una misma
// pantalla puede ocuparlo todo en el móvil y ser un panel en escritorio. Va aparte del 3D para que valga aunque este no cargue.
(()=>{
  const SHELLS=':is(.game-shell,.league-shell,.profile-shell,.market-shell,.plus-page)';
  const LAYERS=`dialog[open],${SHELLS}:not([hidden])`,EVERY=200;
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
    isolate();
  }
  // Lo que no se ve no se alcanza, ni con el tabulador ni con el lector de pantalla: la portada tapada por una pantalla y,
  // con el menú abierto, también la pantalla de debajo. Con un diálogo modal ya lo hace el navegador.
  const shut=(node,value)=>{if(node&&node.inert!==value)node.inert=value};
  function isolate(){
    const menu=document.body.classList.contains('menu-open');
    shut(document.querySelector('.home-screen'),menu||state.all&&!!document.querySelector(`${SHELLS}:not([hidden])`));
    for(const shell of document.querySelectorAll(SHELLS))shut(shell,menu);
  }
  state.sync=isolate;
  // Al cerrar una pantalla se destapa en el acto: quien la cierra devuelve el foco en la línea siguiente, y a algo inerte no llega.
  const hidden=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'hidden'),watched=new WeakSet();
  function watch(shell){
    if(watched.has(shell))return;watched.add(shell);
    Object.defineProperty(shell,'hidden',{configurable:true,get(){return hidden.get.call(this)},set(value){hidden.set.call(this,value);if(value&&state.all)measure()}});
  }
  function measure(){
    clearTimeout(timer);timer=0;
    const layers=document.querySelectorAll(LAYERS);
    if(!layers.length)return set(false,false);
    const wide=document.documentElement.clientWidth,tall=window.innerHeight,hole=document.querySelector('#home-avatar')?.getBoundingClientRect();
    let avatar=false,all=false;
    for(const layer of layers){
      if(layer.matches('dialog:modal')&&solid(getComputedStyle(layer,'::backdrop'))){all=true;break}
      if(!layer.matches('dialog'))watch(layer);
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
// Al rehacerse una pantalla se borra el botón pulsado y el foco cae en el cuerpo de la página. Se devuelve al mismo control
// (por su id o sus data-) y, si ya no está, al título de lo nuevo, que así se lee. Vale para todas las pantallas.
(()=>{
  const LAYER='dialog,[role=dialog],.game-shell,.league-shell,.profile-shell,.market-shell,.plus-page,.menu-drawer,.home-screen';
  const OPEN='dialog[open],[role=dialog],.plus-page',CONTROL='button,a[href],input,select,textarea,summary,[tabindex]';
  // El último control con el foco o pulsado (en un iPhone un toque no enfoca), y la pantalla en la que estaba.
  let last=null,home=null,timer=0;
  const keep=event=>{
    const el=event.target.closest?.(CONTROL);if(!el)return;
    const marks=[...el.attributes].filter(({name})=>name.startsWith('data-'));
    if(el.closest('.home-screen'))home=el;
    last={el,layer:el.closest(LAYER),key:el.id?'#'+CSS.escape(el.id):marks.length?el.localName+marks.map(({name,value})=>`[${name}="${CSS.escape(value)}"]`).join(''):''};
  };
  addEventListener('focusin',keep,true);addEventListener('click',keep,true);
  // Quien toca fuera de todo control suelta el foco queriendo: no se le devuelve.
  addEventListener('pointerdown',event=>{if(!event.target.closest?.(CONTROL))last=null},true);
  const seen=node=>!!node&&node.isConnected&&node.getClientRects().length>0&&!node.closest('[inert]')&&getComputedStyle(node).visibility!=='hidden';
  function check(){
    timer=0;if(!last)return;
    const {el,layer,key}=last,active=document.activeElement;
    if(active&&active!==document.body&&active!==el||seen(el))return;
    // Si la pantalla entera se ha cerrado, el título de la que queda encima. Sin ninguna, el botón de la portada desde el que
    // se abrió o, si ya no está, el del menú.
    const place=seen(layer)?layer:[...document.querySelectorAll(OPEN)].filter(seen).at(-1);
    last=null;
    if(!place){[home,document.querySelector('#home-menu-toggle')].find(seen)?.focus({preventScroll:true});return}
    const again=key&&[...place.querySelectorAll(key)].find(seen);
    // Un campo de texto no: en el iPhone volvería a sacar el teclado que se acaba de cerrar.
    if(again&&!again.disabled&&!again.matches('input,textarea')){
      // El título nuevo (mismo id que el anterior) aún no admite foco: sin esto se quedaba en el cuerpo de la página.
      if(!again.matches(CONTROL)){again.tabIndex=-1;again.style.outline='none'}
      again.focus({preventScroll:true});return;
    }
    if(place.matches('.home-screen,.menu-drawer'))return;
    const named=place.matches('[aria-labelledby]')?place:place.querySelector('[role=dialog][aria-labelledby]');
    const title=[document.getElementById(named?.getAttribute('aria-labelledby')),...place.querySelectorAll('h1,h2,h3')].find(seen)||place;
    if(!title.hasAttribute('tabindex')){title.tabIndex=-1;title.style.outline='none'}
    title.focus({preventScroll:true});
  }
  // Con un respiro: lo que la propia pantalla enfoque al rehacerse manda.
  new MutationObserver(()=>{if(last&&!timer)timer=setTimeout(check,120)}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open']});
})();
