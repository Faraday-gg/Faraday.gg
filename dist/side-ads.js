// Anuncios laterales: una columna a cada lado del contenido en pantallas anchas de escritorio, como en un periódico.
// El servidor dice qué se pinta (GET /api/publicidad): «adsense» carga Google AdSense, «simulado» enseña un hueco de
// prueba sin nada de terceros y «ninguno» (o un fallo de la petición) no pinta nada. El mismo código sirve para los
// tres: cuando se configure la cuenta de AdSense, basta con que el servidor lo diga.
// Reglas: Plus no ve anuncios; mientras no se sepa si la cuenta es Plus, tampoco. Solo se muestran si cabe la columna
// con margen respecto a cualquier elemento de la vista activa; nunca en móvil o tableta, en las vistas inmersivas
// (Salón, Ascensión, Archivo Vivo, Traza), en duelos en curso ni con un diálogo abierto. Las políticas de AdSense
// prohíben anuncios pegados a controles de juego o que inviten a clics accidentales.
(()=>{
  const t=window.I18n?.de('side-ads')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  // Formatos estándar de AdSense: rascacielos ancho y media página.
  const SIZES=[{width:160,height:600},{width:300,height:600}];
  const MARGIN=24;      // Distancia mínima entre la columna y cualquier elemento del juego.
  const EDGE=12;        // Distancia mínima al borde de la ventana.
  const PAD=8;          // Relleno de la tarjeta de la columna, a cada lado.
  const CHROME_H=72;    // Alto de la etiqueta «Publicidad», el enlace a Plus y los rellenos.
  const SLACK=40;       // Holgura extra que se exige para el formato de 300 px.
  const MIN_VIEWPORT=1200;
  // Vistas donde puede haber columnas si hay sitio. Cualquier otra (o una desconocida) las oculta.
  const ALLOWED=new Set(['home','daily','league','community','circuit','profile','market','duel-lobby','duel-end']);
  // Tratamiento por edad de AdSense (TFAT) en cada <ins>: «1» = tratamiento infantil (sin personalización ni
  // remarketing). Sustituye a las etiquetas TFUA/TFCD, que Google ha declarado obsoletas.
  // Fuente: https://support.google.com/adsense/answer/9009582 (atributo data-tag-for-age-treatment).
  // Faraday es para todos los públicos y lo juegan menores, así que se usa el tratamiento más conservador.
  const AGE_TREATMENT='1';

  const outer=size=>size.width+2*PAD;
  const need=size=>outer(size)+MARGIN+EDGE;

  // Lógica pura: ¿se muestran las columnas y de qué tamaño? No toca el DOM (tests/side-ads.test.mjs).
  // free = ancho libre a cada lado ({left,right}) o un número para los dos; freeHeight = alto disponible bajo la
  // cabecera; slots = qué lados tienen hueco configurado (en AdSense, el id del bloque).
  function decide({width=0,height=Infinity,free=0,freeHeight=Infinity,plus=false,pending=false,view='',provider='ninguno',
    dialogOpen=false,desktop=true,slots={left:true,right:true}}={}){
    const no=reason=>({show:false,size:null,sides:{left:false,right:false},reason});
    if(provider!=='adsense'&&provider!=='simulado')return no('proveedor');
    if(plus)return no('plus');
    if(pending)return no('plan-pendiente');
    if(dialogOpen)return no('dialogo');
    if(!ALLOWED.has(view))return no('vista');
    if(!desktop||!(width>=MIN_VIEWPORT))return no('pantalla');
    const sides=typeof free==='number'?{left:free,right:free}:{left:Number(free?.left)||0,right:Number(free?.right)||0};
    const small=SIZES[0],large=SIZES[1];
    if(!(freeHeight>=small.height+CHROME_H)||!(height>=small.height+CHROME_H))return no('alto');
    const show={left:!!slots?.left&&sides.left>=need(small),right:!!slots?.right&&sides.right>=need(small)};
    if(!show.left&&!show.right)return no('sin-sitio');
    const roomy=side=>!show[side]||sides[side]>=need(large)+SLACK;
    const size=roomy('left')&&roomy('right')?large:small;
    return {show:true,size:{...size},sides:show,reason:''};
  }

  // La parte de un elemento que se ve de verdad: su caja recortada por los contenedores que esconden lo que se sale (una barra de
  // pestañas que se desplaza, una lista). Devuelve null si queda fuera del todo. Lo que está en posición absoluta solo lo
  // recortan desde su contenedor de referencia hacia arriba, y a lo fijo no lo recorta nadie: ante la duda, el elemento cuenta.
  function visibleBox(node,styleOf){
    let {left,right,top,bottom}=node.getBoundingClientRect();
    for(let el=node;;){
      const {position}=styleOf(el);if(position==='fixed')break;
      el=position==='absolute'&&el.offsetParent!==undefined?el.offsetParent:el.parentElement;
      if(!el||!el.parentElement||el.localName==='body')break;
      const style=styleOf(el),hidesX=style.overflowX!=='visible',hidesY=style.overflowY!=='visible';if(!hidesX&&!hidesY)continue;
      const box=el.getBoundingClientRect();
      if(hidesX){left=Math.max(left,box.left);right=Math.min(right,box.right)}
      if(hidesY){top=Math.max(top,box.top);bottom=Math.min(bottom,box.bottom)}
      if(right-left<1||bottom-top<1)return null;
    }
    return {left,right,top,bottom};
  }

  window.SideAds={decide,visibleBox,SIZES,MARGIN,ALLOWED};
  if(typeof document==='undefined'||typeof window.addEventListener!=='function')return;

  // --- Configuración del servidor ---------------------------------------------------------------------------------
  let config={provider:'ninguno',client:null,slots:{left:null,right:null}};
  const local=['localhost','127.0.0.1'].includes(location.hostname);
  function normalize(data){
    const provider=['adsense','simulado'].includes(data?.provider)?data.provider:'ninguno';
    const slot=value=>typeof value==='string'&&/^\d{4,20}$/.test(value)?value:null;
    const client=typeof data?.client==='string'&&/^ca-pub-\d{10,20}$/.test(data.client)?data.client:null;
    if(provider==='adsense'&&!client)return {provider:'ninguno',client:null,slots:{left:null,right:null}};
    return {provider,client,slots:{left:slot(data?.slots?.left),right:slot(data?.slots?.right)}};
  }
  async function load(){
    // Solo en local: ?anuncios=simulado|ninguno fuerza el modo para probar sin la ruta del servidor.
    const forced=local?new URLSearchParams(location.search).get('anuncios'):null;
    if(forced==='simulado'||forced==='ninguno'){config=normalize({provider:forced});return}
    try{
      const response=await fetch('/api/publicidad',{credentials:'same-origin',headers:{Accept:'application/json'},signal:AbortSignal.timeout(8000)});
      config=response.ok?normalize(await response.json()):normalize(null);
    }catch{config=normalize(null)}
  }

  // --- Vista activa y espacio libre ---------------------------------------------------------------------------------
  // Pantallas que se abren encima de la portada, de la más alta a la más baja (z-index de sus CSS).
  const SHELLS=[['#market-shell','market'],['#profile-shell','profile'],['#circuit-shell','circuit'],['#community-shell','community'],
    ['#league-shell','league'],['#duel-shell','duel'],['#game-shell','daily']];
  const visible=node=>!!node&&!node.hidden&&node.getClientRects().length>0;
  function activeView(){
    for(const [selector,view] of SHELLS){
      const node=document.querySelector(selector);if(!visible(node))continue;
      // Duelos: solo en la sala (sin duelo) y en el final. Durante la partida, nunca.
      if(view==='duel'){const screen=node.dataset.screen;return {root:node,view:screen==='lobby'?'duel-lobby':screen==='finished'?'duel-end':'duel'}}
      return {root:node,view};
    }
    const home=document.querySelector('.home-screen');
    return {root:home,view:visible(home)?'home':''};
  }
  function dialogOpen(){
    if(document.querySelector('dialog[open]'))return true; // Salón, Ascensión, Archivo Vivo, Traza, amigos, cuenta, anuncios…
    const html=document.documentElement,body=document.body;
    if(html.classList.contains('plus-page-open')||body.classList.contains('menu-open')||body.classList.contains('lightbox-open'))return true;
    // Cualquier capa a pantalla completa añadida al body (apertura de cofres, ceremonia de medallas…).
    const vw=innerWidth,vh=innerHeight;
    for(const node of body.children){
      if(columns.includes(node)||node.matches('script,style,dialog,.home-screen,.game-shell,.league-shell,.profile-shell,.market-shell,.menu-drawer,.plus-page'))continue;
      if(!visible(node))continue;
      const style=getComputedStyle(node);
      if(style.position!=='fixed'||style.pointerEvents==='none'||style.visibility==='hidden'||Number(style.opacity)===0)continue;
      const box=node.getBoundingClientRect();
      if(box.width>=vw*.9&&box.height>=vh*.9)return true;
    }
    return false;
  }
  const seen=node=>typeof node.checkVisibility!=='function'||node.checkVisibility({opacityProperty:true,visibilityProperty:true});
  // Mide el ancho libre a cada lado dentro de la franja vertical de la columna: el borde del elemento visible más
  // cercano de la vista activa (y de los elementos flotantes sueltos en el body, como el chat o avisos).
  // Los contenedores que ocupan casi todo el ancho son fondos y no cuentan; sus hijos sí.
  function measure(root,band){
    const vw=document.documentElement.clientWidth;
    let left=vw/2,right=vw/2;
    const styles=new Map(),styleOf=node=>{let style=styles.get(node);if(!style)styles.set(node,style=getComputedStyle(node));return style};
    const consider=node=>{
      const box=node.getBoundingClientRect();
      if(box.width<1||box.height<1||box.bottom<band.top||box.top>band.bottom||box.right<0||box.left>vw)return;
      if(box.width>=vw*.9&&node.firstElementChild)return;
      // Solo se mira con detalle lo que estrecharía el hueco: consultar el estilo de todos los elementos sería caro.
      if((box.left>=left&&vw-box.right>=right)||!seen(node))return;
      const shown=visibleBox(node,styleOf);if(!shown||shown.bottom<band.top||shown.top>band.bottom)return;
      left=Math.min(left,Math.max(0,shown.left));right=Math.min(right,Math.max(0,vw-shown.right));
    };
    const walk=start=>{
      const walker=document.createTreeWalker(start,NodeFilter.SHOW_ELEMENT,{acceptNode(node){
        if(node.hidden||node.matches('script,style,template'))return NodeFilter.FILTER_REJECT;
        if(node.ownerSVGElement)return NodeFilter.FILTER_REJECT; // Dentro de un <svg> basta con el propio <svg>.
        return NodeFilter.FILTER_ACCEPT;
      }});
      for(let node=walker.nextNode();node;node=walker.nextNode())consider(node);
    };
    if(root)walk(root);
    for(const node of document.body.children){
      if(node===root||columns.includes(node)||node.matches('script,style,dialog,.home-screen,.game-shell,.league-shell,.profile-shell,.market-shell,.menu-drawer,.plus-page'))continue;
      if(!visible(node))continue;
      const style=getComputedStyle(node);if(style.pointerEvents==='none')continue;
      consider(node);walk(node);
    }
    return {left,right};
  }
  // Franja vertical: bajo la cabecera de la vista, centrada en el alto que queda.
  function band(root,size){
    const header=root?.querySelector('.home-header, .game-bar');
    const top=(header&&visible(header)?Math.max(0,header.getBoundingClientRect().bottom):0)+16;
    const room=innerHeight-top-16,height=size.height+CHROME_H;
    const start=top+Math.max(0,(room-height)/2);
    return {top:start,bottom:start+height,room};
  }

  // --- Columnas ------------------------------------------------------------------------------------------------------
  const columns=[];
  const parts={};
  const pushed={left:null,right:null}; // Tamaño del <ins> de AdSense ya pedido en cada lado: no se crea otro.
  let scriptLoaded=false;
  function build(side){
    const aside=document.createElement('aside');
    aside.className=`side-ad is-${side}`;aside.hidden=true;aside.setAttribute('aria-label',t('Publicidad'));
    aside.innerHTML=`<p class="side-ad-label" aria-hidden="true">${t('Publicidad')}</p><div class="side-ad-slot"></div>
<button type="button" class="side-ad-plus" data-open-plus="anuncios">${t('Quitar anuncios con Plus')}</button>`;
    document.body.append(aside);columns.push(aside);
    parts[side]={aside,slot:aside.querySelector('.side-ad-slot')};
  }
  function mock(slot,size){
    if(slot.dataset.mock===`${size.width}x${size.height}`)return;
    slot.dataset.mock=`${size.width}x${size.height}`;
    slot.innerHTML=`<div class="side-ad-mock" aria-hidden="true"><span class="side-ad-mark">≈</span><b>${t('Aquí irá el anuncio')}</b><small>${t('Anuncio simulado · aún no hay anuncios reales')}</small><small class="side-ad-format">${size.width} × ${size.height}</small></div>`;
  }
  function loadScript(){
    if(scriptLoaded)return;scriptLoaded=true;
    // Solo anuncios no personalizados: juegan menores. Debe fijarse antes de cargar el script.
    (window.adsbygoogle=window.adsbygoogle||[]).requestNonPersonalizedAds=1;
    // Cola de la plataforma de consentimiento de Google («Privacidad y mensajes»), que llega con este mismo script.
    window.googlefc=window.googlefc||{};window.googlefc.callbackQueue=window.googlefc.callbackQueue||[];
    const script=document.createElement('script');
    script.async=true;script.crossOrigin='anonymous';
    script.src=`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(config.client)}`;
    document.head.append(script);
  }
  // Un <ins> por lado y una sola petición (push) por <ins>, cuando la columna ya es visible. Sin refresco.
  function adsense(side,size){
    const {slot}=parts[side];
    if(pushed[side])return;
    loadScript();
    const ins=document.createElement('ins');
    ins.className='adsbygoogle';
    ins.style.cssText=`display:inline-block;width:${size.width}px;height:${size.height}px`;
    ins.dataset.adClient=config.client;ins.dataset.adSlot=config.slots[side];ins.dataset.tagForAgeTreatment=AGE_TREATMENT;
    slot.replaceChildren(ins);pushed[side]={...size};
    requestAnimationFrame(()=>{try{(window.adsbygoogle=window.adsbygoogle||[]).push({})}catch{}});
  }
  function hideAll(){for(const side of ['left','right'])if(parts[side]&&!parts[side].aside.hidden)parts[side].aside.hidden=true}
  function place(side,size,box){
    const {aside,slot}=parts[side];
    const vw=document.documentElement.clientWidth,free=lastFree[side],width=outer(size);
    // Centrada en el margen libre, sin acercarse al contenido más de MARGIN ni al borde más de EDGE.
    const x=Math.max(EDGE,Math.min((free-width)/2,free-MARGIN-width));
    aside.style.setProperty('--side-ad-w',`${size.width}px`);aside.style.setProperty('--side-ad-h',`${size.height}px`);
    aside.style.top=`${Math.round(box.top)}px`;
    if(side==='left'){aside.style.left=`${Math.round(x)}px`;aside.style.right=''}else{aside.style.right=`${Math.round(x+(innerWidth-vw))}px`;aside.style.left=''}
    if(config.provider==='simulado')mock(slot,size);
    const wasHidden=aside.hidden;
    if(wasHidden)aside.hidden=false;
    if(config.provider==='adsense')adsense(side,size);
  }

  // --- Decisión en el navegador ----------------------------------------------------------------------------------
  let ready=false,lastFree={left:0,right:0},last=null;
  const desktopQuery=matchMedia('(hover: hover) and (pointer: fine)');
  function plan(){
    let plus=false,pending=false;
    try{plus=!!window.Progress?.plus?.();const offer=window.Progress?.planOffer?.()||{};plus=plus||!!offer.plus;pending=!!offer.pending}catch{}
    return {plus,pending};
  }
  function update(){
    if(!ready)return;
    const {plus,pending}=plan();
    const {root,view}=activeView();
    const base={width:innerWidth,height:innerHeight,plus,pending,view,provider:config.provider,dialogOpen:dialogOpen(),desktop:desktopQuery.matches,
      slots:config.provider==='adsense'?{left:!!config.slots.left,right:!!config.slots.right}:{left:true,right:true}};
    // Sin medir si ya se sabe que no van (Plus, móvil, vista prohibida…): ahorra trabajo.
    const quick=decide({...base,free:Infinity});
    if(!quick.show){hideAll();last=quick;return}
    const probe=band(root,SIZES[0]);
    lastFree=measure(root,probe);
    let result=decide({...base,free:lastFree,freeHeight:probe.room});
    if(result.show&&config.provider==='adsense'){
      // Un <ins> ya pedido no cambia de tamaño: se usa el suyo si cabe; si no cabe, ese lado se oculta.
      const sides={...result.sides};
      for(const side of ['left','right'])if(sides[side]&&pushed[side]&&pushed[side].width>result.size.width)sides[side]=false;
      result={...result,sides,show:sides.left||sides.right};
    }
    last={...result,free:lastFree,view};
    if(!result.show){hideAll();return}
    for(const side of ['left','right']){
      if(!result.sides[side]){if(!parts[side].aside.hidden)parts[side].aside.hidden=true;continue}
      const size=config.provider==='adsense'&&pushed[side]?pushed[side]:result.size;
      place(side,size,band(root,size));
    }
  }
  let queued=false,lastRun=0;
  // Recalcula como mucho una vez por fotograma y, si hay muchas mutaciones seguidas, cada 300 ms. Si el navegador
  // no da fotogramas (pestaña en segundo plano), lo hace igualmente al cabo de 250 ms.
  function schedule(){
    if(queued)return;queued=true;
    const wait=Math.max(0,300-(performance.now()-lastRun));
    setTimeout(()=>{
      let done=false,fallback=0;
      const go=()=>{if(done)return;done=true;clearTimeout(fallback);queued=false;lastRun=performance.now();update()};
      requestAnimationFrame(go);fallback=setTimeout(go,250);
    },wait);
  }

  // Enlace del pie «Configuración de privacidad y cookies»: solo con AdSense. Reabre el mensaje de consentimiento de
  // Google (googlefc.showRevocationMessage, que solo se debe invocar a través de googlefc.callbackQueue).
  // Fuentes: https://developers.google.com/funding-choices/fc-api-docs y https://support.google.com/admanager/answer/10114217
  // Si la plataforma de consentimiento no está disponible, el enlace lleva a legal/cookies.html.
  function privacyLink(){
    const link=document.querySelector('[data-privacy-choices]');if(!link)return;
    link.hidden=config.provider!=='adsense';
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest?.('[data-privacy-choices]');if(!link)return;
    const fc=window.googlefc;
    if(typeof fc?.showRevocationMessage!=='function')return; // Sigue el href: legal/cookies.html.
    event.preventDefault();
    fc.callbackQueue=fc.callbackQueue||[];fc.callbackQueue.push(fc.showRevocationMessage);
  });

  // La página de Plus abierta desde «Quitar anuncios con Plus» habla de anuncios.
  try{window.PlusOffers?.register?.('anuncios',{title:t('Juega sin anuncios.'),description:t('Con Plus no verás publicidad en Faraday.')})}catch{}

  async function start(){
    build('left');build('right');
    await load();
    ready=true;privacyLink();schedule();
    addEventListener('resize',schedule,{passive:true});
    addEventListener('scroll',schedule,{passive:true,capture:true});
    desktopQuery.addEventListener?.('change',schedule);
    for(const name of ['faraday:plan','faraday:cuenta'])document.addEventListener(name,schedule);
    // Cambios de vista: pantallas que se muestran u ocultan, diálogos, menú, fases del duelo y contenido nuevo.
    new MutationObserver(records=>{
      if(records.every(record=>columns.some(column=>column.contains(record.target))))return;
      schedule();
    }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','class','data-screen','style']});
    // Red de seguridad por animaciones que mueven el contenido sin mutar el DOM.
    setInterval(()=>{if(!document.hidden&&config.provider!=='ninguno')schedule()},2000);
  }
  // Estado de la última decisión, para depurar desde la consola.
  window.SideAds.state=()=>last&&JSON.parse(JSON.stringify({...last,provider:config.provider}));
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
