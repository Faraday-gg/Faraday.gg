// Unidades: el selector que acompaña a la casilla de la cifra y lo que recuerda el navegador. Las opciones y las cuentas
// son de medidas.js; aquí está lo que comparten el reto (app.js) y cualquier otra casilla con unidad.
//
//   const opcion=Unidades.abrir(q,borrador);                   // la marcada al entrar; borrador: {texto,opcion} o nada
//   html=Unidades.control(q,opcion,'guess-input');             // el selector o, con una sola opción, solo el texto
//   caja.addEventListener('faraday:unidad',e=>e.detail.opcion) // se ha elegido otra; el sistema ya está guardado
//   const guess=Unidades.aOriginal(q,Unidades.elegida(form),cifra); // lo que se envía, o null si no es mayor que cero
//   Unidades.apuntar(clave,q,opcion,cifra,guess);              // en qué unidad se respondió
//   Unidades.resultado(clave,q,guess);                         // {opcion,tu,real,original,convertir}: cifras con su unidad
//
// En inglés, q.unit es la unidad que se lee y q.unitEs, la española, con la que medidas.js decide y convierte.
// Cambiar de unidad no toca la cifra escrita: quien pone 100 y pasa a millas quiere decir 100 millas.
(root=>{
  const t=root.I18n?.de('unidades')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const PREFERENCIAS='casi-casi:unidades',RESPUESTAS='casi-casi:respondido-en',TOPE=900;
  const memoria={}; // Lo que no se ha podido guardar dura hasta cerrar la pestaña.
  function leer(clave){
    if(clave in memoria)return memoria[clave];
    try{const dato=JSON.parse(localStorage.getItem(clave));return dato&&typeof dato==='object'&&!Array.isArray(dato)?dato:{}}catch{return {}}
  }
  function guardar(clave,dato){try{localStorage.setItem(clave,JSON.stringify(dato));delete memoria[clave]}catch{memoria[clave]=dato}}
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const base=q=>q.unitEs??q.unit,describir=q=>root.Medidas.describir(base(q),q.id,q.unit);
  const original=q=>describir(q).opciones.find(o=>o.original).id;
  const valida=(q,opcion)=>describir(q).opciones.some(o=>o.id===opcion);

  // ---------- Preferencias: solo el sistema de la última medida elegida. La unidad no se recuerda de una pregunta a otra.
  function sistema(){const {sistema:suyo}=leer(PREFERENCIAS);return suyo==='metrico'||suyo==='imperial'?suyo:root.Medidas.sistemaPorIdioma(root.navigator?.languages||root.navigator?.language)}
  function elegir(q,opcion){
    const suyo=describir(q).opciones.find(o=>o.id===opcion)?.sistema;if(suyo)guardar(PREFERENCIAS,{sistema:suyo});
  }
  // La que se marca al abrir la pregunta. Una cifra a medias manda: sigue en la unidad en la que se escribió, y si no se sabe
  // (un borrador de antes de poder elegir), era la original.
  function abrir(q,borrador){
    if(valida(q,borrador?.opcion))return borrador.opcion;
    if(borrador?.texto)return original(q);
    return root.Medidas.inicial(base(q),{sistema:sistema()},q.id);
  }

  // ---------- Cuentas
  // La cifra escrita, en la unidad de la pregunta; null si no hay o si no es mayor que cero (pasa con pocos °F).
  function aOriginal(q,opcion,cifra){
    if(cifra==null)return null;
    const n=valida(q,opcion)?root.Medidas.aOriginal(cifra,opcion,base(q),q.id):cifra;
    return Number.isFinite(n)&&n>0?n:null;
  }
  // Cómo se llama una opción al lado de una cifra: «docenas de huevos» y no «docenas»; la original, como la escribe la pregunta.
  function nombre(q,opcion){
    const {familia,opciones}=describir(q),o=opciones.find(o=>o.id===opcion);
    return !o||o.original?q.unit:familia==='cuenta'||familia==='dinero'?o.largo:o.nombre;
  }
  // En el botón cerrado, las escalas dicen de qué son («miles de toallas»); en la lista basta con «miles».
  function enBoton(q,opcion){
    const {familia,opciones}=describir(q),o=opciones.find(o=>o.id===opcion);
    return familia==='cuenta'||familia==='dinero'?o.largo:o.nombre;
  }
  // ¿Es la misma cosa contada de mil en mil? Ahí una cifra convertida se entiende peor que la original.
  const escala=(q,opcion)=>opcion!==original(q)&&(['cuenta','dinero'].includes(describir(q).familia)||opcion.includes(':'));

  // ---------- En qué unidad se respondió cada pregunta. Va con las dos cifras: si la guardada ya no es esa (la respuesta es de
  // otro aparato o de otra partida), no se sabe y se enseña la original.
  function apuntar(clave,q,opcion,cifra,guess){
    const todas=leer(RESPUESTAS);delete todas[clave];
    if(guess!=null&&valida(q,opcion)&&opcion!==original(q))todas[clave]=[opcion,cifra,guess];
    // Si no caben, sobran antes las rondas de duelos: solo se miran al acabar el duelo.
    const claves=Object.keys(todas).filter(una=>una!==clave).sort((a,b)=>b.startsWith('duelo:')-a.startsWith('duelo:'));for(const vieja of claves.slice(0,Math.max(0,Object.keys(todas).length-TOPE)))delete todas[vieja];
    guardar(RESPUESTAS,todas);
  }
  // Sin respuesta, en la que le habría salido marcada.
  function resultado(clave,q,guess){
    const sin=guess==null,[opcion,cifra,suya]=sin?[root.Medidas.inicial(base(q),{sistema:sistema()},q.id)]:[].concat(leer(RESPUESTAS)[clave]??[]);
    const vale=(sin||Number.isFinite(cifra)&&Math.abs(suya-guess)<=Math.abs(guess)*1e-9&&valida(q,opcion))&&opcion!==original(q);
    const convertir=n=>vale?root.Medidas.desdeOriginal(n,opcion,base(q),q.id):n,unidad=vale?nombre(q,opcion):q.unit;
    return {opcion:vale?opcion:original(q),tu:{cifra:vale?cifra:guess,unidad},real:{cifra:convertir(q.answer),unidad},original:vale?{cifra:q.answer,unidad:q.unit}:null,convertir};
  }

  // ---------- El selector: un botón que abre una lista corta. El foco no sale del botón (ni de la casilla, si se toca con el
  // dedo: así no se cierra el teclado) y las flechas mueven la opción activa.
  function control(q,opcion,entrada){
    const {opciones}=describir(q);if(opciones.length<2)return `<span class="guess-unit">${esc(q.unit)}</span>`;
    const lista=`${entrada}-unidades`,marcada=opciones.find(o=>o.id===opcion)||opciones.find(o=>o.original);
    return `<span class="guess-unit unidad" data-unidad="${esc(marcada.id)}" data-pregunta="${esc(JSON.stringify({id:q.id,unit:q.unit,unitEs:q.unitEs}))}"><button type="button" class="unidad-boton" role="combobox" aria-label="${t('Unidad de tu respuesta')}" aria-haspopup="listbox" aria-expanded="false" aria-controls="${lista}"><span class="unidad-nombre">${esc(enBoton(q,marcada.id))}</span><svg aria-hidden="true" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m2.5 4.5 3.5 3.5 3.5-3.5"/></svg></button><span class="unidad-lista" id="${lista}" role="listbox" aria-label="${t('Unidad de tu respuesta')}" hidden>${opciones.map((o,i)=>`<span class="unidad-opcion" role="option" id="${lista}-${i}" data-opcion="${esc(o.id)}" aria-label="${esc(o.largo)}" aria-selected="${o===marcada}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M13.6 2 4.8 13.4h5.9L9.4 22l9.2-12h-6.2z"/></svg>${esc(o.nombre)}</span>`).join('')}</span></span>`;
  }
  // Lo que oye quien llega a la casilla: «Tu estimación, en kilómetros».
  function etiqueta(q,opcion,entrada){return `<label class="sr-only" for="${entrada}">${t`Tu estimación, en ${`<span data-unidad-dicha>${esc(dicha(q,opcion))}</span>`}`}</label>`}
  const dicha=(q,opcion)=>{const o=describir(q).opciones.find(o=>o.id===opcion);return !o||o.original?q.unit:o.largo};
  const elegida=caja=>caja?.querySelector?.('[data-unidad]')?.dataset.unidad;

  let abierta=null,activa=0,espacio=false;
  const partes=caja=>({boton:caja.querySelector('.unidad-boton'),lista:caja.querySelector('.unidad-lista'),opciones:[...caja.querySelectorAll('.unidad-opcion')]});
  function activar(i){
    const {boton,opciones}=partes(abierta);activa=(i+opciones.length)%opciones.length;
    opciones.forEach((o,n)=>o.classList.toggle('is-activa',n===activa));boton.setAttribute('aria-activedescendant',opciones[activa].id);
    opciones[activa].scrollIntoView?.({block:'nearest'});
  }
  function cerrar(){
    if(!abierta)return;const {boton,lista,opciones}=partes(abierta);abierta=null;
    lista.hidden=true;boton.setAttribute('aria-expanded','false');boton.removeAttribute('aria-activedescendant');opciones.forEach(o=>o.classList.remove('is-activa'));
  }
  function desplegar(caja){
    cerrar();abierta=caja;const {boton,lista,opciones}=partes(caja);
    lista.hidden=false;lista.style.maxHeight='';boton.setAttribute('aria-expanded','true');
    // Debajo si cabe; si no (el teclado del móvil la taparía), hacia donde haya más sitio.
    const vista=root.visualViewport,techo=vista?.offsetTop||0,suelo=techo+(vista?.height||root.innerHeight),caben=boton.getBoundingClientRect(),alto=lista.offsetHeight+14;
    const arriba=caben.top-techo,abajo=suelo-caben.bottom,sube=abajo<alto&&arriba>abajo;
    lista.classList.toggle('is-arriba',sube);if(Math.max(arriba,abajo)<alto)lista.style.maxHeight=Math.max(96,(sube?arriba:abajo)-14)+'px';
    activar(opciones.findIndex(o=>o.dataset.opcion===caja.dataset.unidad));
  }
  function marcar(caja,opcion){
    const q=JSON.parse(caja.dataset.pregunta),{boton,opciones}=partes(caja),cambia=caja.dataset.unidad!==opcion;cerrar();
    elegir(q,opcion);if(!cambia)return;
    caja.dataset.unidad=opcion;boton.querySelector('.unidad-nombre').textContent=enBoton(q,opcion);
    opciones.forEach(o=>o.setAttribute('aria-selected',String(o.dataset.opcion===opcion)));
    const voz=caja.closest('form')?.querySelector('[data-unidad-dicha]');if(voz)voz.textContent=dicha(q,opcion);
    caja.dispatchEvent(new CustomEvent('faraday:unidad',{bubbles:true,detail:{opcion}}));
  }
  const documento=root.document;
  if(documento?.addEventListener){
    documento.addEventListener('mousedown',event=>{if(event.target.closest?.('.unidad'))event.preventDefault()});
    documento.addEventListener('click',event=>{
      const caja=event.target.closest?.('.unidad'),opcion=event.target.closest?.('.unidad-opcion');
      if(opcion)marcar(caja,opcion.dataset.opcion);
      else if(event.target.closest?.('.unidad-boton')&&abierta!==caja)desplegar(caja);
      else if(!event.target.closest?.('.unidad-lista'))cerrar();
    });
    // En la fase de captura: con la lista abierta, Escape la cierra a ella y no al juego.
    documento.addEventListener('keydown',event=>{
      if(abierta&&!abierta.isConnected)abierta=null;
      const boton=event.target.closest?.('.unidad-boton'),{key}=event;
      if(!abierta){if(boton&&(key==='ArrowDown'||key==='ArrowUp')){event.preventDefault();desplegar(boton.closest('.unidad'))}return}
      const total=partes(abierta).opciones.length,ir={ArrowDown:activa+1,ArrowUp:activa-1,Home:0,End:total-1}[key];
      if(ir!==undefined)activar(ir);
      else if(key==='Enter'||key===' '){espacio=key===' ';marcar(abierta,partes(abierta).opciones[activa].dataset.opcion)}
      else if(key==='Escape')cerrar();
      else{if(key==='Tab')cerrar();return}
      event.preventDefault();event.stopImmediatePropagation(); // Inmediata: el Escape del duelo escucha en este mismo sitio.
    },true);
    // Firefox hace el clic del botón al soltar el espacio aunque se anulara al pulsarlo: recién elegida, reabriría la lista.
    documento.addEventListener('keyup',event=>{
      if(!espacio||event.key!==' ')return;espacio=false;
      if(event.target.closest?.('.unidad-boton'))event.preventDefault();
    },true);
  }

  // Al cerrar sesión, lo que no se pudo guardar tampoco queda para quien entre después (el sistema elegido es del aparato).
  const forget=()=>{delete memoria[RESPUESTAS]};

  root.Unidades={sistema,elegir,abrir,aOriginal,original,nombre,escala,apuntar,resultado,control,etiqueta,elegida,forget};
})(typeof window!=='undefined'?window:globalThis);
