// Gestor común de lo que sale solo al acabar una partida (invitación a los avisos, valorar y la oferta de pago): una ventana
// por final y 24 h entre dos, sean del tipo que sean. Cada una se registra con sus condiciones; aquí se reparte el turno, se
// espera a que el final esté a la vista y la pantalla libre, y se apunta solo lo que llegó a verse. Lo que el jugador pide
// tocando algo (pedido) ni gasta turno ni espera. Vive en este aparato (localStorage['faraday:momentos']): si falta o está
// roto se empieza de cero, y si no se puede guardar no sale nada solo, porque sin memoria no hay forma de cumplir las 24 h.
//   Momentos.registrar(nombre,{orden,familia,puede(ctx),mostrar(ctx),limite?(datos),pedido?(datos)})
//     orden: 1 avisos, 2 valorar, 3 pago. mostrar → 'visto' | 'si' | 'no' | 'nada' ('nada' = no llegó a verse: no gasta turno
//     y prueba la siguiente). ctx = {modo,id,bueno,puntos,hoy,app} más lo que traiga el aviso del juego.
//   Momentos.estado() → {hoy,desde,primerDia,diasJugados,ultimos:{familia:{veces,ultimo,noSeguidos,pedido?}},
//     anuncios7:{veces,segundos},falloHoy,rachaRotaHoy,ultimaAuto,guarda}
//   Momentos.pedido(nombre,datos) → lo ha tocado la persona: se abre ya.
//   Momentos.limite({modo,gratis:{texto},sinHoja?,vale?}) → 'gratis' | 'plus' | 'cerrar'. Una al día; si no toca, 'gratis' al
//     momento (o lo que diga sinHoja, para quien no debe seguir solo si no se ha elegido nada). vale() dice si, llegado el
//     precio, el botón que la pidió sigue delante.
//   Momentos.anuncio(segundos) apunta una espera cumplida y Momentos.fallo() un fallo de red o un error de hoy.
// Cada juego avisa de su final con el evento faraday:final {modo,id,puntos,bueno}, una vez por partida.
(()=>{
  const KEY='faraday:momentos',HORA=3600000,DIA=24*HORA,YO=Math.random().toString(36).slice(2);
  // entre: entre dos automáticas. quieto: sin tocar nada y con la pantalla igual. plazo: lo que se espera a que el final quede
  // libre antes de dejarlo pasar. reserva: lo que dura el turno que pide una pestaña mientras enseña su ventana.
  // propio: lo mínimo entre dos hojas del límite, para que pasar la medianoche jugando no traiga otra.
  const REGLAS={entre:24*HORA,propio:8*HORA,quieto:1000,plazo:45000,reserva:120000,corte:1500,semana:7*DIA};
  const madrid=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}),diaDe=ms=>madrid.format(new Date(ms));
  const esDia=texto=>typeof texto==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(texto),esNombre=texto=>typeof texto==='string'&&/^[a-z][a-z0-9-]{0,23}$/.test(texto);
  const lista=valor=>Array.isArray(valor)?valor:[],entero=valor=>Number.isInteger(valor)&&valor>0?valor:0;

  // ---------- Lo guardado. Nada de fuera se da por bueno: una hora futura (reloj cambiado) cuenta como ahora.
  function limpio(valor,ahora){
    const s=valor&&typeof valor==='object'?valor:{},hoy=diaDe(ahora),hora=v=>Number.isFinite(v)&&v>0?Math.min(v,ahora):0,dia=v=>esDia(v)&&v<=hoy?v:'',ultimos={};
    for(const [nombre,uno] of Object.entries(s.ultimos&&typeof s.ultimos==='object'?s.ultimos:{}))if(esNombre(nombre)&&uno&&typeof uno==='object')
      ultimos[nombre]={veces:entero(uno.veces),ultimo:hora(uno.ultimo),noSeguidos:entero(uno.noSeguidos),...(hora(uno.pedido)?{pedido:hora(uno.pedido)}:{})};
    let auto=hora(s.auto),turno=s.turno&&hora(s.turno.t)&&typeof s.turno.de==='string'?{t:hora(s.turno.t),de:s.turno.de,que:esNombre(s.turno.que)?s.turno.que:''}:null,de=esNombre(s.de)?s.de:'',limite=dia(s.limite);
    // Un turno que nadie cerró (se recargó o se cerró la pestaña con la ventana delante): se da por vista, también en la
    // cuenta de su familia. Si no, la semanal volvería al día siguiente y la del límite, el mismo día.
    if(turno&&ahora-turno.t>=REGLAS.reserva){
      const {t,que}=turno;auto=Math.max(auto,t);turno=null;
      if(que){const antes=ultimos[que]||{veces:0,ultimo:0,noSeguidos:0};de=que;if(antes.ultimo<t)ultimos[que]={...antes,veces:antes.veces+1,ultimo:t};if(que==='limite')limite=diaDe(t)}
    }
    return {desde:dia(s.desde)||hoy,dias:[...new Set(lista(s.dias).filter(dia))].sort().slice(-60),auto,de,ultimos,limite,
      anuncios:lista(s.anuncios).filter(par=>Array.isArray(par)&&hora(par[0])&&par[1]>0&&par[1]<=600&&ahora-par[0]<REGLAS.semana).map(([t,seg])=>[hora(t),Math.round(seg)]).slice(-100),
      fallo:dia(s.fallo),racha:{n:entero(s.racha?.n),rota:dia(s.racha?.rota)},finales:lista(s.finales).filter(uno=>typeof uno==='string'&&uno.length<=80).slice(-40),turno};
  }
  // La primera vez, lo que este aparato ya sabe: los días con el reto terminado y cuándo empezó la guía. Así quien ya
  // jugaba no cuenta como recién llegado.
  function semilla(ahora){
    const dias=[];let desde=diaDe(ahora);
    try{
      for(let i=0;i<localStorage.length;i++){
        const clave=localStorage.key(i),dia=/^casi-casi:v2:(\d{4}-\d{2}-\d{2})$/.exec(clave||'')?.[1];if(!dia)continue;
        try{if(lista(JSON.parse(localStorage.getItem(clave))).length===3)dias.push(dia)}catch{}
      }
      const guia=JSON.parse(localStorage.getItem('casi-casi:guia'))?.since;if(esDia(guia)&&guia<desde)desde=guia;
    }catch{}
    dias.sort();return {dias,desde:dias[0]&&dias[0]<desde?dias[0]:desde};
  }
  let memoria=null,sinGuardar=false;
  function guardar(s){memoria=s;try{localStorage.setItem(KEY,JSON.stringify(s))}catch{sinGuardar=true}}
  function leer(ahora=Date.now()){
    if(sinGuardar)return limpio(memoria,ahora);
    let crudo;try{crudo=localStorage.getItem(KEY)}catch{sinGuardar=true;return limpio(memoria,ahora)}
    if(crudo!==null)try{const dado=JSON.parse(crudo);if(dado&&typeof dado==='object'&&!Array.isArray(dado))return limpio(dado,ahora)}catch{}
    // Roto: se da por recién vista una ventana, para no repetirla solo por no acordarse.
    const nuevo=limpio({...semilla(ahora),...(crudo===null?{}:{auto:ahora})},ahora);guardar(nuevo);return nuevo;
  }
  function cambia(hacer){const ahora=Date.now(),antes=leer(ahora),despues=hacer(antes,ahora);if(despues!==antes)guardar(despues);return despues}
  // desde: cuándo pidió el turno. Si otra pestaña ya la dio por vista mientras seguía abierta, no se cuenta dos veces.
  const apunta=(s,familia,dicho,ahora,desde)=>{
    const antes=s.ultimos[familia]||{veces:0,ultimo:0,noSeguidos:0};
    return {...s,auto:ahora,de:familia,turno:null,ultimos:{...s.ultimos,[familia]:{...antes,veces:antes.veces+(antes.ultimo>=desde?0:1),ultimo:ahora,noSeguidos:dicho==='no'?antes.noSeguidos+1:dicho==='si'?0:antes.noSeguidos}}};
  };
  // El límite va por días (una cada día): respeta las 24 h de las demás, y de su propia hoja de ayer solo unas horas, o quien
  // juega cada tarde a la misma hora la vería un día sí y otro no.
  const puedeAuto=(s,ahora,de)=>!sinGuardar&&!(s.turno&&s.turno.de!==YO)&&(!s.auto||ahora-s.auto>=(de==='limite'&&s.de==='limite'?REGLAS.propio:REGLAS.entre));
  function estado(){
    const ahora=Date.now(),hoy=diaDe(ahora),s=leer(ahora);
    return {hoy,desde:s.desde,primerDia:s.desde===hoy,diasJugados:s.dias.length,ultimos:JSON.parse(JSON.stringify(s.ultimos)),
      anuncios7:{veces:s.anuncios.length,segundos:s.anuncios.reduce((suma,[,seg])=>suma+seg,0)},falloHoy:s.fallo===hoy,rachaRotaHoy:s.racha.rota===hoy,ultimaAuto:s.auto,guarda:!sinGuardar};
  }
  const anuncio=segundos=>{if(Number.isFinite(segundos)&&segundos>0)cambia((s,ahora)=>({...s,anuncios:[...s.anuncios,[ahora,Math.min(600,Math.round(segundos))]]}))};
  const fallo=()=>{cambia((s,ahora)=>s.fallo===diaDe(ahora)?s:{...s,fallo:diaDe(ahora)})};

  const registro=new Map();
  function registrar(nombre,uno){
    if(!esNombre(nombre)||!uno||typeof uno!=='object')throw new TypeError('Momento no válido');
    registro.set(nombre,{...uno,nombre,orden:Number.isFinite(uno.orden)?uno.orden:9,familia:esNombre(uno.familia)?uno.familia:nombre});
  }
  const aviso=error=>{try{console.warn('Momentos:',error)}catch{}};
  // Pide el turno para esta pestaña y dice si lo tiene. De paso comprueba que se puede guardar.
  function reserva(que){
    cambia((s,ahora)=>s.turno&&s.turno.de!==YO?s:{...s,turno:{t:ahora,de:YO,que}});
    const mio=leer().turno;return !sinGuardar&&mio?.de===YO?mio.t:0;
  }
  const suelta=()=>{cambia(s=>s.turno?.de===YO?{...s,turno:null}:s)};

  let espera=null,mostrando=false;
  const para=()=>{if(espera){clearInterval(espera.reloj);espera=null}};
  async function turno(ctx){
    if(mostrando)return;
    for(const uno of [...registro.values()].filter(one=>typeof one.mostrar==='function').sort((a,b)=>a.orden-b.orden)){
      if(!puedeAuto(leer(),Date.now()))return;
      let quiere=false;try{quiere=typeof uno.puede!=='function'||await uno.puede(ctx)===true}catch(error){aviso(error)}
      if(!quiere)continue;
      if(!puedeAuto(leer(),Date.now())||!libre(ctx.modo))return;
      const desde=reserva(uno.familia);if(!desde)return;
      let dicho='nada';mostrando=true;
      try{dicho=await uno.mostrar(ctx)}catch(error){aviso(error)}finally{mostrando=false}
      if(['visto','si','no'].includes(dicho)){cambia((s,ahora)=>apunta(s,uno.familia,dicho,ahora,desde));return}
      suelta();
    }
  }
  function pedido(nombre,datos){
    const uno=registro.get(nombre);if(typeof uno?.pedido!=='function')return false;
    para(); // Lo que ha pedido va delante de lo que iba a salir solo.
    cambia((s,ahora)=>({...s,ultimos:{...s.ultimos,[uno.familia]:{veces:0,ultimo:0,noSeguidos:0,...s.ultimos[uno.familia],pedido:ahora}}}));
    try{uno.pedido(datos&&typeof datos==='object'?datos:{})}catch(error){aviso(error)}
    return true;
  }
  async function limite({modo,gratis,sinHoja='gratis',vale}={}){
    const uno=[...registro.values()].find(one=>typeof one.limite==='function'),ahora=Date.now(),hoy=diaDe(ahora),s=leer(ahora);
    para();
    if(!uno||mostrando||s.limite===hoy||!puedeAuto(s,ahora,'limite')||vale&&!vale())return sinHoja;
    const desde=reserva('limite');if(!desde)return sinHoja;
    let dicho='nada';mostrando=true;
    try{dicho=await uno.limite({modo,gratis,vale,hoy,app:!!window.FaradayApp})}catch(error){aviso(error)}finally{mostrando=false}
    if(!['gratis','plus','cerrar'].includes(dicho)){suelta();return sinHoja}
    cambia((s,ahora)=>({...apunta(s,'limite',dicho==='plus'?'si':'no',ahora,desde),limite:diaDe(ahora)}));
    return dicho;
  }
  window.Momentos={registrar,estado,pedido,limite,anuncio,fallo,dia:diaDe,libre:modo=>libre(modo),REGLAS};
  if(typeof document==='undefined')return;

  // ---------- ¿Está el final a la vista y la pantalla libre? Lo decide el estado real de la pantalla, no una espera a ojo.
  const FINAL={daily:'#game-shell:not([hidden])[data-view=summary]',trends:'#trends-dialog[open] .trends-review',ascension:'#ascension-dialog[open] [data-continue-slot=ascension]',
    'archivo-vivo':'#archivo-vivo[open] .av-summary',duel:'#duel-shell:not([hidden])[data-screen=end]'};
  // El diálogo del propio juego no estorba; cualquier otro abierto, sí (cuenta, moderación, anuncio, guía, amigos, pista…).
  const PROPIO={trends:'trends-dialog',ascension:'ascension-dialog','archivo-vivo':'archivo-vivo'};
  // Lo que la guía no mira porque a ella no le estorba: la página de pago, la calculadora, el reto de un amigo y la revancha que espera.
  const MAS='.plus-page:not([hidden]),#workspace-panel:not([hidden]),.reto-aviso:not([hidden]),#duel-alert.show';
  // Pantallas que se abren encima del reto o del duelo sin cerrarlos (el perfil, el mercado…): el final sigue ahí, pero tapado.
  const ENCIMA='#profile-shell,#market-shell,#league-shell,#community-shell,#circuit-shell,#duel-shell';
  function libre(modo){
    if(document.hidden)return false;
    if((modo==='daily'||modo==='duel')&&[...document.querySelectorAll(ENCIMA)].some(una=>!una.hidden&&una.id!==modo+'-shell'))return false;
    // Ronda con reloj, cofre, medalla, aviso a la vista, menú o alguien escribiendo: lo sabe la guía, con su misma vara.
    const guia=window.Guia?.pantalla?.();
    if(guia&&(guia.ocupada||guia.ronda||guia.encima||guia.escribe))return false;
    if(document.querySelector(MAS)||[...document.querySelectorAll('dialog[open]')].some(uno=>uno.id!==PROPIO[modo]))return false;
    return !FINAL[modo]||!!document.querySelector(FINAL[modo]);
  }
  function mira(){
    const uno=espera;if(!uno)return;
    const ahora=Date.now();
    if(ahora-uno.desde>REGLAS.plazo){para();return}
    if(!libre(uno.ctx.modo)){uno.libre=0;return}
    uno.libre||=ahora;
    if(ahora-uno.libre<REGLAS.quieto||(window.Guia?.pantalla?.().quieta??REGLAS.quieto)<REGLAS.quieto)return;
    para();turno(uno.ctx);
  }
  function racha(){
    const n=window.Progress?.streak?.();if(!Number.isInteger(n)||n<0)return;
    cambia((s,ahora)=>n===s.racha.n?s:{...s,racha:{n,rota:n<s.racha.n?diaDe(ahora):s.racha.rota}});
  }
  document.addEventListener('faraday:final',event=>{
    const dado=event.detail&&typeof event.detail==='object'?event.detail:{},{modo}=dado,id=String(dado.id??'');
    if(!esNombre(modo)||!id)return;
    const clave=(modo+':'+id).slice(0,80);let nuevo=false;
    cambia((s,ahora)=>{if(s.finales.includes(clave))return s;nuevo=true;return {...s,dias:[...new Set([...s.dias,diaDe(ahora)])].sort(),finales:[...s.finales,clave]}});
    if(!nuevo)return; // Reabrir o refrescar un resumen no es otro final.
    racha();para();
    const ahora=Date.now();
    if(!registro.size||!puedeAuto(leer(ahora),ahora))return;
    espera={ctx:{...dado,modo,id,bueno:dado.bueno===true,puntos:Number.isFinite(dado.puntos)?dado.puntos:null,hoy:diaDe(ahora),app:!!window.FaradayApp},desde:ahora,libre:0,reloj:setInterval(mira,250)};
  });
  // Si cambia la cuenta a mitad, el final que esperaba era de otra persona.
  document.addEventListener('faraday:cuenta',para);
  document.addEventListener('faraday:racha',racha);
  // Un corte de un instante (pasar de wifi a datos) no es un fallo del día.
  let corte=0;
  const red=hay=>{clearTimeout(corte);corte=hay?0:setTimeout(fallo,REGLAS.corte)};
  document.addEventListener('faraday:red',event=>red(event.detail?.conectada!==false));
  window.addEventListener?.('offline',()=>red(false));window.addEventListener?.('online',()=>red(true));
  window.addEventListener?.('error',event=>{if(event?.error instanceof Error)fallo()});
  window.addEventListener?.('unhandledrejection',fallo);
  // Quien se cargó antes puede registrarse ahora.
  document.dispatchEvent(new Event('faraday:momentos'));
})();
