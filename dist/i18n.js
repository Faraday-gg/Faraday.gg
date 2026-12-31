// Idioma de la web: español (el texto que está escrito en el código) o inglés (diccionarios de i18n/en.js, que genera
// scripts/idiomas.mjs con idiomas/en/*.json). Va el primero en el <head> y sin «defer»: cuando arranca lo demás, ya está.
// Cómo se marca un texto y qué normas hay: docs/modulos/idiomas.md.
//
// Todos los archivos piden su etiqueta con este trozo, cambiando solo el espacio (el nombre del archivo). Vale también donde
// no hay I18n, que son el servidor y las pruebas: allí devuelve el español.
//   const t=window.I18n?.de('avatar')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
// Y para las cifras y las fechas que se enseñan:
//   window.I18n?.locale||'es-ES'
(()=>{
  const DETECTAR=false; // Con true, la primera visita sigue el idioma del navegador. Hoy todo el mundo empieza en español.
  const CLAVE='faraday-idioma',COOKIE='faraday_idioma',RECARGA='faraday-idioma:recarga',ESPERA='i18n-espera';
  const LOCALES={es:'es-ES',en:'en-US'},vale=uno=>Object.hasOwn(LOCALES,uno||'')?uno:null;
  const página=document.documentElement;
  function enCookie(){try{return vale(new RegExp(`(?:^|;)\\s*${COOKIE}=([^;]*)`).exec(document.cookie)?.[1].trim())}catch{return null}}
  const guardado=()=>{try{return vale(localStorage.getItem(CLAVE))}catch{return null}};
  function guardar(uno){
    try{localStorage.setItem(CLAVE,uno)}catch{}
    try{document.cookie=`${COOKIE}=${uno}; path=/; max-age=31536000; SameSite=Lax`}catch{}
  }

  // ---------- Qué idioma toca ----------
  const url=new URL(location.href),pedido=url.searchParams.get('idioma'),antes=enCookie();
  if(pedido!==null){url.searchParams.delete('idioma');try{history.replaceState(history.state,'',url.pathname+url.search+url.hash)}catch{}}
  const delNavegador=()=>DETECTAR?(/^es\b/i.test(navigator.language||'es')?'es':'en'):'es';
  // La cookie también cuenta: al borrar la cuenta se vacía localStorage y el idioma no tiene por qué perderse.
  const idioma=vale(pedido)||guardado()||antes||delNavegador();
  if(vale(pedido))guardar(idioma);
  else try{document.cookie=`${COOKIE}=${idioma}; path=/; max-age=31536000; SameSite=Lax`}catch{}
  página.lang=idioma;

  // ---------- Textos ----------
  const diccionarios={},faltan=new Set(),claves=new WeakMap();
  const juntar=(trozos,huecos)=>String.raw({raw:trozos},...huecos);
  function clave(trozos){
    let una=claves.get(trozos);if(una===undefined)claves.set(trozos,una=trozos.reduce((todo,uno,i)=>`${todo}{${i-1}}${uno}`));
    return una;
  }
  function buscar(espacio,una){
    const texto=diccionarios[idioma]?.[espacio]?.[una];
    if(typeof texto==='string'&&texto)return texto;
    faltan.add(espacio+'|'+una);return null;
  }
  // t`Quedan ${n} días` o t('Cofre'). En español, lo mismo que sin etiqueta. Sin traducción, también el español.
  const de=espacio=>(trozos,...huecos)=>{
    const suelto=typeof trozos==='string';
    if(idioma==='es')return suelto?trozos:juntar(trozos,huecos);
    const texto=buscar(espacio,suelto?trozos:clave(trozos));
    if(texto===null)return suelto?trozos:juntar(trozos,huecos);
    return suelto?texto:texto.replace(/\{(\d+)\}/g,(hueco,n)=>n<huecos.length?String(huecos[n]):hueco);
  };
  function cargar(cuál,nuevos){const suyos=diccionarios[cuál]??={};for(const espacio in nuevos)suyos[espacio]={...suyos[espacio],...nuevos[espacio]}}

  // ---------- HTML fijo ----------
  const limpia=texto=>texto.replace(/[ \t\n\r\f]+/g,' ').replace(/^ | $/g,'');
  const legal=ruta=>idioma==='es'?ruta:ruta.replace(/(^|\/)legal\/(?!en\/)/,`$1legal/${idioma}/`);
  const mostrar=()=>página.classList.remove(ESPERA);
  function pagina(raíz=document){
    if(idioma==='es')return;
    const espacio=página.dataset.i18nNs||'index',todos=busca=>[...(raíz.matches?.(busca)?[raíz]:[]),...raíz.querySelectorAll(busca)];
    for(const uno of todos('[data-i18n]')){const texto=buscar(espacio,limpia(uno.innerHTML));if(texto!==null)uno.innerHTML=texto}
    for(const uno of todos('[data-i18n-attrs]'))for(const cuál of uno.dataset.i18nAttrs.split(/\s+/)){
      const valor=uno.getAttribute(cuál);if(!valor?.trim())continue;
      const texto=buscar(espacio,limpia(valor));if(texto!==null)uno.setAttribute(cuál,texto);
    }
    for(const uno of todos('a[href^="legal/"]'))uno.setAttribute('href',legal(uno.getAttribute('href')));
    if(raíz!==document)return;
    const título=buscar(espacio,limpia(document.title)),descripción=document.querySelector('meta[name="description"]');
    if(título!==null)document.title=título;
    const texto=descripción&&buscar(espacio,limpia(descripción.content));if(texto)descripción.content=texto;
    mostrar();
  }
  // El apodo automático se guarda y se envía en español («Jugador 746»); aquí solo se enseña en inglés.
  const apodo=name=>idioma==='en'&&/^Jugador( \d+)?$/.test(name)?name.replace('Jugador','Player'):name;
  function cambiar(uno){if(!vale(uno)||uno===idioma)return;guardar(uno);location.reload()}

  // Si no se pudo guardar la cookie o recargar, el calendario inicial puede venir en el otro idioma.
  // Se pide detrás del primero, también con defer, para que lo sustituya antes de que arranque app.js.
  function completarCalendario(){
    if(window.FaradayApp||document.readyState!=='loading')return;
    if((antes||'es')!==idioma||(enCookie()||'es')!==idioma)document.write(`<script src="daily-content.js?idioma=${idioma}" defer><\/script>`);
  }
  window.I18n={idioma,locale:LOCALES[idioma],idiomas:[{codigo:'es',nombre:'Español'},{codigo:'en',nombre:'English'}],de,cargar,pagina,cambiar,faltan,legal,apodo,completarCalendario};

  // ---------- Selector: cualquier botón con data-idioma="es" o "en" ----------
  document.addEventListener('click',event=>{const botón=event.target.closest?.('[data-idioma]');if(botón)cambiar(botón.dataset.idioma)});
  document.addEventListener('DOMContentLoaded',()=>{
    for(const uno of document.querySelectorAll('[data-idioma]'))uno.setAttribute('aria-pressed',String(uno.dataset.idioma===idioma));
    mostrar(); // Los diccionarios ya han corrido o no van a llegar: en español antes que en blanco.
  });

  // ---------- Al cargar ----------
  // daily-content.js lo escribe el servidor según la cookie, y el navegador ha podido pedirlo ya sin ella (o con la del otro
  // idioma): se recarga una vez. Si la cookie no se queda guardada, recargar no serviría de nada. La app no usa cookies.
  let recargar=false;
  if(!window.FaradayApp&&(antes||'es')!==idioma&&enCookie()===idioma)try{recargar=sessionStorage.getItem(RECARGA)!==idioma;sessionStorage.setItem(RECARGA,idioma)}catch{}
  else try{sessionStorage.removeItem(RECARGA)}catch{}
  // <plaintext> convierte en texto lo que queda de página: ningún guion llega a leer la dirección ni a llamar al servidor.
  if(recargar){location.reload();document.write('<plaintext hidden>');return}
  // La cookie se comparte entre pestañas. Cada partida pide la API en el idioma con el que se abrió, como en la app.
  if(!window.FaradayApp&&window.fetch){
    const enviar=window.fetch.bind(window);
    window.fetch=(ruta,opciones)=>{
      if(typeof ruta!=='string'||!ruta.startsWith('/api/'))return enviar(ruta,opciones);
      const headers=new Headers(opciones?.headers);if(!headers.has('X-Faraday-Idioma'))headers.set('X-Faraday-Idioma',idioma);
      return enviar(ruta,{...opciones,headers});
    };
  }
  if(idioma==='es')return;
  página.classList.add(ESPERA);setTimeout(mostrar,4000);
  document.write(`<style>.${ESPERA} body{opacity:0!important}</style><script src="i18n/${idioma}.js" defer><\/script>`);
})();
