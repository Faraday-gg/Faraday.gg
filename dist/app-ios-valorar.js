// Valorar Faraday, solo en la app de iOS (la web no lo pide nunca). La ventana es la del sistema y se pide sin pregunta previa:
// Apple prohíbe preguntar antes si gusta y premiar por ello. momentos.js decide el turno (una ventana por final, 24 h entre dos
// y la pantalla libre); aquí van las condiciones propias y la entrada del menú.
(()=>{
  const App=window.FaradayApp;if(!App?.ios)return;
  const t=window.I18n?.de('app-ios-valorar')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  // El número de la app en la tienda (App Store Connect › Información de la app › Apple ID). Solo se pone aquí: vacío, el menú no la enseña.
  const TIENDA='';
  const DÍAS_JUGADOS=5,DESDE_EL_PRIMERO=7,ENTRE_DOS=120,AL_AÑO=3,RACHA=7,CLAVE='faraday:valorar';
  const P=window.Capacitor?.Plugins||{},madrid=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'});
  // Un día es «2026-12-29». También se entienden una hora en milisegundos y una fecha completa.
  const día=valor=>{if(/^\d{4}-\d\d-\d\d$/.test(valor))return valor;const fecha=valor?new Date(valor):null;return fecha&&!isNaN(fecha)?madrid.format(fecha):''};
  const hoyEs=()=>madrid.format(new Date()),pasan=(desde,hasta)=>Math.round((Date.parse(hasta)-Date.parse(desde))/864e5);

  // Lo que se guarda en este teléfono: los intentos (día y versión) y el último día con un fallo o con un cobro.
  function leer(){
    let dato;try{dato=JSON.parse(localStorage.getItem(CLAVE))}catch{}
    return {fallo:'',cobro:'',...dato,intentos:Array.isArray(dato?.intentos)?dato.intentos.filter(uno=>día(uno?.dia)):[]};
  }
  const guardar=dato=>{try{localStorage.setItem(CLAVE,JSON.stringify(dato));return true}catch{return false}};
  const marcar=qué=>{const dato=leer(),hoy=hoyEs();if(dato[qué]!==hoy)guardar({...dato,[qué]:hoy})};

  // Un corte de un instante (el ascensor, pasar de wifi a datos) no cuenta, como en app-ios-pantallas.js.
  let corte=0;
  const red=hay=>{clearTimeout(corte);if(!hay)corte=setTimeout(marcar,1500,'fallo')};
  document.addEventListener('faraday:red',({detail})=>red(detail.conectada));if(App.conectada===false)red(false);
  addEventListener('error',({error})=>{if(error)marcar('fallo')}); // Una foto que no carga no trae «error».
  document.addEventListener('faraday:cobro',()=>marcar('cobro')); // Lo dirá la compra de Apple cuando exista.

  let versión='';
  const saberVersión=()=>Promise.resolve(P.App?.getInfo?.()).then(info=>{versión=info?.version||''}).catch(()=>{});
  saberVersión();

  function puede(ctx={}){
    if(!P.Valorar?.pedir||App.conectada===false)return false;
    if(!versión){saberVersión();return false}
    const racha=window.Progress?.streak?.()||0;
    if(!ctx.bueno&&!(ctx.modo==='daily'&&racha>0&&racha%RACHA===0))return false;
    const estado=window.Momentos?.estado?.(),hoy=día(ctx.hoy)||hoyEs(),primero=día(estado?.desde),dato=leer();
    if(!primero||!(estado.diasJugados>=DÍAS_JUGADOS)||pasan(primero,hoy)<DESDE_EL_PRIMERO)return false;
    if(estado.falloHoy||dato.fallo===hoy||dato.cobro===hoy||[estado.ultimos?.plus?.ultimo,estado.ultimos?.plus?.pedido].some(uno=>día(uno)===hoy))return false;
    // Un intento con fecha futura (el reloj estuvo mal) no bloquea hasta ese día: los 120 los cuenta también momentos.js.
    if(dato.intentos.some(uno=>{const hace=pasan(día(uno.dia),hoy);return uno.version===versión||hace>=0&&hace<ENTRE_DOS}))return false;
    const último=día(estado.ultimos?.valorar?.ultimo);if(último&&pasan(último,hoy)<ENTRE_DOS)return false;
    return dato.intentos.filter(uno=>pasan(día(uno.dia),hoy)<365).length<AL_AÑO;
  }
  // Apple no dice si la ventana salió: haberla pedido ya cuenta. Si no se pudo pedir, el turno no se gasta.
  async function mostrar(ctx={}){
    const dato=leer();if(!guardar(dato))return 'nada'; // Sin poder apuntarlo, saldría una y otra vez.
    try{if(!(await P.Valorar.pedir())?.pedida)return 'nada'}catch{return 'nada'}
    const ahora=leer();guardar({...ahora,intentos:[...ahora.intentos,{dia:día(ctx.hoy)||hoyEs(),version:versión}].slice(-10)});
    return 'visto';
  }

  let registrado=false;
  const registrar=()=>{if(!registrado&&window.Momentos?.registrar){registrado=true;window.Momentos.registrar('valorar',{orden:2,familia:'valorar',puede,mostrar})}};
  // momentos.js puede cargarse después: se prueba otra vez con la página lista y justo antes de cada final.
  registrar();addEventListener('load',registrar);addEventListener('faraday:final',registrar,true);

  // En el menú se abre la ficha de la tienda, no la ventana: Apple la enseña cuando quiere y el botón parecería roto.
  function menú(){
    const lista=[...document.querySelectorAll('#menu-drawer .menu-list')].at(-1);if(!/^\d+$/.test(TIENDA)||!lista)return;
    const fila=document.createElement('li');
    fila.innerHTML=`<a class="menu-link" data-tone="yellow" style="text-decoration:none" href="https://apps.apple.com/app/id${TIENDA}?action=write-review"><span class="menu-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 3.3 2.7 5.5 6 .9-4.35 4.25 1.05 6L12 17.1l-5.4 2.85 1.05-6L3.3 9.7l6-.9z"/></svg></span><span class="menu-text"><b>${t('Valorar Faraday')}</b><small>${t('Tu opinión, en la App Store')}</small></span><svg class="menu-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>`;
    lista.append(fila);
  }
  // Después del recordatorio, que lo pone app-ios-pantallas.js, el último guion.
  if(document.readyState==='complete')menú();else document.addEventListener('DOMContentLoaded',menú);
})();
