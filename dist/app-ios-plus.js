// Faraday Plus en la app de iOS, con la compra de Apple (docs/plus-iphone.md). La web no lo carga nunca.
// Está apagado hasta que el servidor lo enciende: la acción «plan-precios» trae entonces `apple` (lib/apple-compras.mjs). Sin
// eso, este archivo no pinta ni registra nada y la app queda como si no existiera.
// Encendido pone lo que en la web hacen plus-page.js y plus-offers.js, que no viajan en la app: la página de Plus, la hoja del
// límite y la entrada del menú, con el precio que da Apple. Quien da Plus es el servidor: aquí se le lleva cada compra firmada.
(()=>{
  const App=window.FaradayApp,P=window.Capacitor?.Plugins||{};if(!App?.ios||!P.Compras)return;
  const t=window.I18n?.de('app-ios-plus')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const esc=valor=>String(valor??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pedir=cuerpo=>fetch('/api/progreso',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cuerpo),signal:AbortSignal.timeout(20000)})
    .then(async dicho=>({status:dicho.status,data:await dicho.json().catch(()=>null)}),()=>({status:0,data:null}));
  const legal=página=>window.I18n?.legal?.(página)||página;
  // «30 de diciembre», con el año si no es este.
  const día=fecha=>new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{day:'numeric',month:'long',...(new Date(fecha).getFullYear()!==new Date().getFullYear()&&{year:'numeric'}),timeZone:'Europe/Madrid'}).format(new Date(fecha));
  const SEMANA=7*86400000,DESCANSO=30*86400000,ESPERAS=3,DÍAS=3;
  // oferta = lo que dice el servidor ({enabled, products, account, plus, until, source}); planes = lo que dice Apple de cada uno.
  let oferta=null,planes={},elegido='year',modo='general',página=null,hoja=null,contesta=null,ocupada=false,dicho='',registrado=false,preguntando=null,respondió=false,escucha=false;

  // ---------- El servidor y la tienda ----------
  const precio=plan=>plan==='year'?t`${planes[plan].precio}\u00a0al año`:t`${planes[plan].precio}\u00a0al mes`;
  let sesión=0;
  async function saber(prepararApple){
    const turno=sesión;
    const {status,data}=await pedir({action:'plan-precios',prepararApple});
    if(turno!==sesión||status!==200||!data)return false;
    respondió=true;oferta=data.apple||null;
    if(!oferta?.enabled)return apagar();
    if(!Object.keys(planes).length){
      const {productos=[]}=await Promise.resolve(P.Compras.productos({ids:Object.values(oferta.products)})).catch(()=>({}));
      if(turno!==sesión||!oferta?.enabled)return false;
      for(const [plan,id] of Object.entries(oferta.products)){
        const uno=productos.find(otro=>otro.id===id);
        if(uno?.precio&&uno.cada===1&&uno.unidad===(plan==='year'?'anio':'mes'))planes[plan]=uno;
      }
    }
    encender();pinta();return true;
  }
  function preguntar(){
    if(!preguntando){
      const consulta=saber().finally(()=>{if(preguntando===consulta)preguntando=null});
      preguntando=consulta;
    }
    return preguntando;
  }
  // Una cuenta equivocada o un fallo de verificación no confirman la entrega. StoreKit conserva la transacción.
  const pendientes=new Map();
  async function apuntar(transacción){
    if(!transacción?.jws)return {status:0,data:null};
    pendientes.set(transacción.id,transacción);
    if(!oferta?.account)return {status:0,data:null};
    const turno=sesión,cuenta=oferta.account;
    const uno=await pedir({action:'apple-compra',jws:transacción.jws});
    if(uno.status===200&&typeof uno.data?.plus==='boolean'){
      if(pendientes.get(transacción.id)===transacción)pendientes.delete(transacción.id);
      await Promise.resolve(P.Compras.terminar({id:transacción.id})).catch(()=>{});
      if(turno!==sesión||cuenta!==oferta?.account)return {status:0,data:null};
      const antes=oferta.plus;Object.assign(oferta,{plus:uno.data.plus,until:uno.data.until,source:uno.data.source});
      // La primera entrega pudo tener éxito aunque se perdiera la respuesta y «plan-precios» ya lo sepa.
      if(antes!==oferta.plus||window.Progress?.plus?.()!==oferta.plus)Promise.resolve(window.Progress?.syncItems?.()).catch(()=>{});
      pinta();
    }
    return uno;
  }
  async function repasar(){
    const lista=await Promise.resolve(P.Compras.vigentes()).catch(()=>null);
    const todas=new Map(pendientes);
    for(const una of lista?.transacciones||[])todas.set(una.id,una);
    for(const una of todas.values())await apuntar(una);
  }

  async function comprar(){
    if(ocupada)return;
    if(!oferta?.account){cerrar();window.Auth?.open?.();return}
    const turno=sesión,cuenta=oferta.account,plan=elegido;
    ocupada=true;decir(t('Abriendo la compra de Apple…'));
    try{
      // Nunca cobrar con el resultado de una consulta anterior, ni si ha cambiado la cuenta o el plan elegido.
      await preguntando;
      const {transacciones}=await P.Compras.vigentes();
      if(turno!==sesión||!oferta?.account||!Array.isArray(transacciones))return decir(t('Comprueba tu cuenta y vuelve a intentarlo.'));
      const actual=transacciones.find(una=>Object.values(oferta.products).includes(una.producto));
      if(actual){
        const resultado=await apuntar(actual);
        return decir(resultado.data?.plus?t('Ya tienes Plus.'):resultado.data?.error||t('Ya tienes una compra en Apple. Toca «Restaurar compras».'));
      }
      if(!await saber(cuenta)||turno!==sesión||oferta?.account!==cuenta||plan!==elegido)
        return decir(t('No hemos podido confirmar tu cuenta y tu plan. Revísalos antes de volver a intentarlo.'));
      if(!página?.open||!oferta.enabled||oferta.plus||!planes[plan])return decir('');
      const hecho=await P.Compras.comprar({id:planes[plan].id,cuenta});
      if(hecho.estado==='pendiente')return decir(t('La compra espera una aprobación. En cuanto llegue, Plus se activa solo.'));
      if(hecho.estado!=='comprada')return decir('');
      document.dispatchEvent(new CustomEvent('faraday:cobro'));
      if(turno!==sesión||cuenta!==oferta?.account)return decir(t('Entra en la cuenta con la que compraste Plus y toca «Restaurar compras».'));
      const uno=await apuntar(hecho.transaccion);
      if(uno.status===200&&uno.data?.plus){App.vibrar?.('bien');decir(t('¡Listo! Ya tienes Plus.'))}
      else decir(uno.data?.code==='otra-cuenta'?uno.data.error:t('La compra está hecha, pero ahora no hemos podido activarla. Se activará sola al volver la conexión; si no, toca «Restaurar compras».'));
    }catch{decir(t('No se ha podido comprobar la compra. Antes de intentarlo de nuevo, toca «Restaurar compras».'))}
    finally{ocupada=false;pinta()}
  }
  async function restaurar(){
    if(ocupada)return;
    if(!oferta?.account){cerrar();window.Auth?.open?.();return}
    ocupada=true;decir(t('Buscando tus compras…'));
    try{
      const {transacciones=[]}=await P.Compras.restaurar();let último=null;
      for(const una of transacciones)último=await apuntar(una);
      decir(!transacciones.length?t('No hay ninguna compra de Plus en este Apple ID.'):oferta.plus?t('Compra restaurada: ya tienes Plus.'):
        último?.data?.code==='otra-cuenta'?último.data.error:t('No hemos podido restaurar la compra ahora. Inténtalo de nuevo en un momento.'));
    }catch{decir(t('No se ha podido conectar con el App Store. Inténtalo de nuevo en un momento.'))}
    finally{ocupada=false;pinta()}
  }

  // ---------- La página ----------
  const ICONO={rayo:'<path d="M13.6 2 4.8 13.4h5.9L9.4 22l9.2-12h-6.2z"/>',duelos:'<path d="M3.5 12c0-2.2 1.6-3.8 3.7-3.8 3.6 0 5.6 7.6 9.4 7.6 2.1 0 3.9-1.6 3.9-3.8s-1.8-3.8-3.9-3.8c-3.8 0-5.8 7.6-9.4 7.6-2.1 0-3.7-1.6-3.7-3.8z"/>'};
  const dibujo=nombre=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONO[nombre]}</svg>`;
  // El ahorro del anual frente a doce meses, siempre hacia abajo y solo si los dos precios están en la misma moneda.
  const ahorro=()=>{const {month:m,year:a}=planes;return m&&a&&m.moneda===a.moneda&&m.importe>0?Math.floor((1-a.importe/(m.importe*12))*100):0};
  function elegir(nombre='plus-app-plan'){
    const ids=['year','month'].filter(plan=>planes[plan]);if(!planes[elegido])elegido=ids[0];
    return `<fieldset class="plus-app-planes"><legend class="sr-only">${t('Elige tu plan')}</legend>${ids.map(plan=>`<label class="plus-app-plan"><input type="radio" name="${nombre}" value="${plan}"${plan===elegido?' checked':''}>
      <span><small>${plan!=='year'?t('Mensual'):ahorro()>0?t`Anual · ahorra ${ahorro()}\u00a0%`:t('Anual')}</small><b>${esc(precio(plan))}</b></span></label>`).join('')}</fieldset>`;
  }
  // Lo que Apple pide tener junto al botón: qué es, cuánto cuesta cada periodo, que se renueva sola y cómo se cancela.
  const letra=()=>elegido==='year'?t`Faraday Plus anual: ${precio(elegido)}. Se renueva sola cada año por el mismo precio hasta que la canceles. Puedes cancelarla cuando quieras en los ajustes de tu iPhone (tu nombre › Suscripciones), hasta 24 horas antes de la renovación, y mantienes Plus hasta el final del periodo pagado. El cobro se hace en tu cuenta de Apple al confirmar la compra.`:
    t`Faraday Plus mensual: ${precio(elegido)}. Se renueva sola cada mes por el mismo precio hasta que la canceles. Puedes cancelarla cuando quieras en los ajustes de tu iPhone (tu nombre › Suscripciones), hasta 24 horas antes de la renovación, y mantienes Plus hasta el final del periodo pagado. El cobro se hace en tu cuenta de Apple al confirmar la compra.`;
  function cuerpo(){
    const duelos=window.Progress?.REWARD?.freeDuels??5,tiene=!!oferta?.plus,hay=Object.keys(planes).length>0;
    // La fecha solo se dice cuando no hay renovación de por medio: la de una suscripción la da quien la cobra.
    const suyo=!tiene?'':oferta.source==='apple'?`<p>${t('Tu suscripción está en marcha. Cuándo se renueva, el cambio de plan y la cancelación están en tu cuenta de Apple.')}</p><button type="button" class="game-primary plus-app-boton" data-plus-app="gestionar">${t('Gestionar la suscripción')}</button>`:
      oferta.source==='stripe'?`<p>${t('Tu suscripción se hizo en la web de Faraday y vale también aquí. Para cambiarla o cancelarla, entra en tu perfil desde la web.')}</p>`:
      `<p>${oferta.until?t`Activo hasta el ${día(oferta.until)}.`:t('Tus ventajas ya están en marcha.')}</p>`;
    return `<header class="plus-app-cara"><span class="plus-app-sello">FARADAY PLUS</span>
        <button type="button" class="plus-app-cerrar" data-plus-app="cerrar" aria-label="${t('Cerrar')}"><i class="icon-x" aria-hidden="true"></i></button>
        <h2 id="plus-app-titulo" tabindex="-1">${tiene?t('Ya tienes Plus.'):esc(TITULOS[modo]?.[1]||t('Juega sin esperas.'))}</h2></header>
      <div class="plus-app-caja">
        <ul class="plus-app-ventajas" aria-label="${t('Qué incluye Plus')}">
          <li>${dibujo('rayo')}<span>${t('<b>Sin esperas</b>Las partidas extra del reto, Traza, Ascensión y Archivo Vivo empiezan al momento.')}</span></li>
          <li>${dibujo('duelos')}<span>${t`<b>Duelos sin tope</b>Gratis tienes ${duelos} al día y, después, una espera por cada uno. Con Plus, todos los que quieras.`}</span></li>
        </ul>
        ${tiene?`<section class="plus-app-suyo" aria-label="${t('Tu suscripción')}">${suyo}</section>`:!hay?`<p class="plus-app-letra">${t('No se han podido cargar los precios. Cierra y vuelve a intentarlo en un momento.')}</p>`:`${elegir()}
        <button type="button" class="game-primary plus-app-boton" data-plus-app="comprar"${ocupada?' disabled':''}>${oferta?.account?t`Suscribirme · ${esc(precio(elegido))}`:t('Entrar para suscribirme')}</button>
        <p class="plus-app-letra" data-plus-app-letra>${esc(letra())}</p>`}
        <p class="plus-app-aviso" role="status" aria-live="polite">${esc(dicho)}</p>
        <p class="plus-app-justo">${t('Las preguntas, los premios y las clasificaciones son iguales para todos. Si eres menor de edad, pide a una persona adulta que la contrate contigo.')}</p>
        <p class="plus-app-enlaces">${tiene?'':`<button type="button" data-plus-app="restaurar">${t('Restaurar compras')}</button>`}<a href="${legal('legal/terminos.html')}">${t('Condiciones de uso')}</a><a href="${legal('legal/privacidad.html')}">${t('Política de privacidad')}</a></p>
      </div>`;
  }
  function decir(texto){dicho=texto;const uno=página?.querySelector('.plus-app-aviso');if(uno)uno.textContent=texto}
  function pinta(){
    marca();if(!página?.open)return;
    const activo=document.activeElement,foco=activo?.name==='plus-app-plan'?'input:checked':activo?.dataset?.plusApp&&`[data-plus-app="${activo.dataset.plusApp}"]`,sube=página.scrollTop;
    página.innerHTML=cuerpo();página.scrollTop=sube;
    (foco&&página.querySelector(foco)||página.querySelector('h2')).focus({preventScroll:true});
  }
  function abrir(desde='general'){
    if(!oferta?.enabled)return apagar();
    if(!página){
      página=Object.assign(document.createElement('dialog'),{className:'plus-app'});página.setAttribute('aria-labelledby','plus-app-titulo');
      página.addEventListener('click',suceso=>{
        const qué=suceso.target.closest?.('[data-plus-app]')?.dataset.plusApp;
        if(qué==='cerrar')cerrar();else if(qué==='comprar')comprar();else if(qué==='restaurar')restaurar();
        else if(qué==='gestionar')Promise.resolve(P.Compras.gestionar()).then(repasar,()=>decir(t('No se ha podido abrir. Está en los ajustes de tu iPhone: tu nombre › Suscripciones.')));
      });
      página.addEventListener('change',({target})=>{if(target.name==='plus-app-plan'){elegido=target.value;pinta()}});
      // Escape cierra solo esta página: el juego de debajo, que también lo escucha, se queda como está.
      página.addEventListener('keydown',suceso=>{if(suceso.key==='Escape')suceso.stopPropagation()});
      página.addEventListener('close',()=>{página.removeAttribute('data-oscura');dicho=''});
      document.body.append(página);
    }
    modo=typeof desde==='string'?desde:'general';dicho='';
    if(!página.open){página.setAttribute('data-oscura','');página.showModal()} // data-oscura: hora y batería en claro (app-ios.js).
    página.innerHTML=cuerpo();página.scrollTop=0;página.querySelector('h2').focus({preventScroll:true});
    preguntar(); // Por si ha cambiado algo desde que se preguntó.
  }
  function cerrar(){if(página?.open)página.close()}

  // ---------- La media pantalla: al tocar «seguir» en un límite (una al día, la reparte momentos.js) y, a quien lleva varias
  // esperas en la semana, al acabar una partida. Las dos salidas juntas y del mismo tamaño; la gratis hace lo de siempre.
  const TITULOS={
    daily:[t('Reto diario'),t('Tres preguntas más, del tirón.'),t('Cada reto extra empieza con una espera. Con Plus entras directo, las veces que quieras.')],
    trends:[t('Traza'),t('La siguiente curva, sin pausa.'),t('Cada tanda extra de tres gráficas empieza con una espera. Con Plus, una curva detrás de otra.')],
    ascension:[t('Ascensión'),t('Otra subida, sin cuenta atrás.'),t('Cada práctica empieza con una espera. Con Plus despegas al momento.')],
    'archivo-vivo':[t('Archivo Vivo'),t('Otras tres fotos, ahora mismo.'),t('Cada partida extra empieza con una espera. Con Plus sigues mirando sin parar.')],
    duel:[t('Duelos'),t('La revancha, sin hacer cola.'),()=>t`Gratis tienes ${window.Progress?.REWARD?.freeDuels??5} duelos al día y, después, una espera por cada uno. Con Plus no hay tope.`]
  };
  for(const otro of ['duel3','ranked','practice'])TITULOS[otro]=TITULOS.duel;
  const tramo=segundos=>{const minutos=Math.floor(segundos/60),resto=segundos%60;return [minutos?`${minutos}\u00a0min`:'',resto||!minutos?`${resto}\u00a0s`:''].filter(Boolean).join(' ')};
  // ¿Se le puede enseñar hoy? Nunca a quien ya tiene Plus, mientras no se sabe, el primer día, el día que pierde la racha ni el de la valoración.
  function cabe(){
    const M=window.Momentos,suyo=window.Progress?.planOffer?.()||{};
    if(!oferta?.enabled||oferta.plus||suyo.plus||suyo.pending||!Object.keys(planes).length||!M?.estado)return false;
    const e=M.estado(),valorada=e.ultimos.valorar?.ultimo;
    return !e.primerDia&&!e.rachaRotaHoy&&!(valorada&&M.dia(valorada)===e.hoy);
  }
  const nota=()=>t`${precio(elegido)}. Se renueva sola y se cancela cuando quieras.`;
  let abiertaDesde=0;
  function soltar(valor){const uno=contesta;contesta=null;if(hoja?.open)hoja.close();uno?.(valor)}
  // Devuelve 'plus', 'gratis', 'cerrar' (la X, Escape o el fondo), 'fuera' (se cerró sola) o 'nada' (no llegó a abrirse).
  function media({juego,título,texto,sí,gratis}){
    if(contesta)return Promise.resolve('nada');
    if(!hoja){
      hoja=Object.assign(document.createElement('dialog'),{className:'plus-app-hoja'});hoja.setAttribute('aria-labelledby','plus-app-hoja-titulo');hoja.setAttribute('aria-describedby','plus-app-hoja-texto');
      hoja.addEventListener('click',suceso=>{
        // El segundo toque que abrió la hoja no debe activar un botón ni marcar otro plan. El teclado tiene detail 0.
        if(suceso.detail>0&&Date.now()-abiertaDesde<400){suceso.preventDefault();suceso.stopPropagation();return}
        if(suceso.target===hoja)return soltar('cerrar');
        const botón=suceso.target.closest?.('[data-hoja]');if(botón)soltar(botón.dataset.hoja);
      });
      hoja.addEventListener('cancel',suceso=>{suceso.preventDefault();soltar('cerrar')});
      hoja.addEventListener('close',()=>{if(!hoja.open)soltar('cerrar')});
      hoja.addEventListener('change',({target})=>{if(target.name==='plus-app-hoja-plan'){elegido=target.value;hoja.querySelector('[data-hoja-nota]').textContent=nota()}});
      hoja.addEventListener('keydown',suceso=>{if(suceso.key==='Escape')suceso.stopPropagation()});
      document.body.append(hoja);
    }
    elegido=planes.year?'year':'month';
    hoja.innerHTML=`<div class="plus-app-cara"><span class="plus-app-sello">FARADAY PLUS</span><b>${esc(juego)}</b>
        <button type="button" class="plus-app-cerrar" data-hoja="cerrar" aria-label="${t('Cerrar')}"><i class="icon-x" aria-hidden="true"></i></button></div>
      <div class="plus-app-caja"><h2 id="plus-app-hoja-titulo" tabindex="-1">${esc(título)}</h2><p id="plus-app-hoja-texto">${esc(texto)}</p>
        ${elegir('plus-app-hoja-plan')}
        <div class="plus-app-salidas"><button type="button" class="game-primary" data-hoja="plus">${esc(sí)}</button><button type="button" class="game-secondary" data-hoja="gratis">${esc(gratis)}</button></div>
        <small class="plus-app-nota" data-hoja-nota>${esc(nota())}</small></div>`;
    try{hoja.showModal();abiertaDesde=Date.now()}catch{return Promise.resolve('nada')}
    hoja.querySelector('h2').focus({preventScroll:true});
    return new Promise(listo=>{contesta=listo});
  }
  const momento={orden:3,familia:'plus',
    puede(ctx){
      if(!cabe()||ctx.modo==='duel'&&ctx.resultado==='loss')return false;
      const e=window.Momentos.estado(),último=e.ultimos.plus;
      return e.anuncios7.veces>=ESPERAS&&e.diasJugados>=DÍAS&&!(último?.ultimo&&Date.now()-último.ultimo<(último.noSeguidos>=2?DESCANSO:SEMANA));
    },
    async mostrar(ctx){
      const esperado=window.Momentos.estado().anuncios7;
      if(!cabe()||esperado.veces<ESPERAS||!window.Momentos.libre(ctx.modo))return 'nada';
      const juego=ctx.variante||ctx.modo,dijo=await media({juego:(TITULOS[juego]||['Faraday'])[0],título:t`Esta semana has esperado ${tramo(esperado.segundos)}.`,texto:t('Con Plus, nada: cada partida extra empieza al momento.'),sí:t('Ver Plus'),gratis:t('Seguir gratis')});
      if(dijo==='plus')abrir(juego);
      return dijo==='plus'?'si':dijo==='nada'?'nada':dijo==='fuera'?'visto':'no';
    },
    async limite({modo:juego,gratis}){
      if(!cabe())return 'nada';
      const [nombre,título,texto]=TITULOS[juego]||['Faraday',t('Otra partida, sin esperar.'),t('Cada partida extra empieza con una espera. Con Plus empieza al momento.')];
      const dijo=await media({juego:nombre,título,texto:typeof texto==='function'?texto():texto,sí:t('Seguir sin esperas con Plus'),gratis:gratis?.texto||t('Seguir gratis')});
      if(dijo==='plus')abrir(juego);
      return dijo==='fuera'?'cerrar':dijo;
    },
    pedido:({modo:juego})=>abrir(juego)
  };

  // ---------- Encender y apagar ----------
  // --sat y --sab: las zonas del iPhone que no se pueden pisar (app-ios.css).
  const ESTILO=`.plus-app,.plus-app-hoja{box-sizing:border-box;padding:0;border:0;background:var(--paper);color:var(--ink);text-align:left;overscroll-behavior:contain}
.plus-app{width:100%;height:100%;max-width:none;max-height:none;margin:0;overflow:hidden auto}
.plus-app::backdrop{background:var(--paper)}
.plus-app-hoja{width:100%;max-width:none;max-height:92dvh;margin:auto 0 0;border:2px solid var(--ink);border-bottom:0;border-radius:26px 26px 0 0;overflow:hidden auto}
.plus-app-hoja::backdrop{background:color-mix(in srgb,var(--ink) 58%,transparent)}
.plus-app-hoja[open]{animation:plus-app-sube .34s cubic-bezier(.2,.8,.2,1) both}
@keyframes plus-app-sube{from{transform:translateY(100%)}}
.plus-app-cara{position:relative;display:grid;gap:10px;justify-items:start;padding:16px 68px 18px 18px;background:var(--ink);color:var(--paper);overflow:hidden}
.plus-app>.plus-app-cara{padding:calc(18px + var(--sat,0px)) 68px 24px max(18px,calc(50% - 262px))}
.plus-app>.plus-app-cara .plus-app-cerrar{top:calc(12px + var(--sat,0px))}
.plus-app-cara::before{content:"";position:absolute;width:230px;height:230px;left:-70px;top:-90px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--yellow) 60%,transparent),transparent 68%);pointer-events:none}
.plus-app-cara>*{position:relative}
.plus-app-sello{padding:4px 9px;border-radius:30px;background:var(--yellow);color:var(--ink);font:800 11px var(--font);letter-spacing:.1em}
.plus-app-cara b{font:700 15px/1.2 var(--font);letter-spacing:.02em}
.plus-app-cara h2{margin:6px 0 0;font:700 clamp(30px,9vw,40px)/1.02 var(--display);letter-spacing:-.04em;text-wrap:balance;outline:0}
.plus-app-cerrar{position:absolute;top:12px;right:12px;display:grid;place-items:center;width:44px;height:44px;padding:0;border:1.5px solid color-mix(in srgb,var(--paper) 55%,transparent);border-radius:50%;background:transparent;color:var(--paper)}
.plus-app-caja{display:grid;gap:14px;padding:18px 18px calc(18px + var(--sab,0px));max-width:560px;margin:0 auto}
.plus-app-hoja .plus-app-caja{gap:12px;padding-top:14px}
.plus-app-hoja h2{margin:0;font:700 clamp(25px,6.6vw,31px)/1.06 var(--display);letter-spacing:-.04em;text-wrap:balance;outline:0}
.plus-app-hoja p{margin:0;font:400 15px/1.5 var(--font)}
.plus-app-ventajas{display:grid;gap:12px;margin:0;padding:0;list-style:none}
.plus-app-ventajas li{display:grid;grid-template-columns:40px minmax(0,1fr);gap:12px;align-items:start;font:400 14px/1.45 var(--font)}
.plus-app-ventajas svg{box-sizing:border-box;width:40px;height:40px;padding:9px;border:1.5px solid var(--ink);border-radius:50%;background:var(--yellow)}
.plus-app-ventajas b{display:block;font:700 16px/1.25 var(--font)}
.plus-app-planes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0;margin:0;padding:0;border:0}
.plus-app-planes:has(label:only-of-type){grid-template-columns:minmax(0,1fr)}
.plus-app-plan{position:relative;display:block;padding:11px 12px;border:1.5px solid var(--line);border-radius:16px;background:var(--paper)}
.plus-app-plan:has(input:checked){border:2px solid var(--ink);padding:10.5px 11.5px;background:var(--yellow);box-shadow:0 3px 0 var(--ink)}
.plus-app-plan:has(input:focus-visible){outline:3px solid var(--ink);outline-offset:3px}
.plus-app-plan input{position:absolute;opacity:0;pointer-events:none}
.plus-app-plan span{display:grid;gap:2px}
.plus-app-plan small{font:800 11px/1.3 var(--font);letter-spacing:.04em;text-transform:uppercase}
.plus-app-plan b{font:700 17px/1.15 var(--display);letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.plus-app-boton,.plus-app-salidas button{box-sizing:border-box;width:100%;min-height:54px;padding:10px 20px;font:700 15px/1.3 var(--font);white-space:normal;text-wrap:balance}
.plus-app .game-primary,.plus-app-hoja .game-primary{border-color:var(--ink);background:var(--ink);color:var(--paper)}
.plus-app-hoja .game-secondary{border-color:var(--ink);color:var(--ink)}
.plus-app-boton[disabled]{opacity:.55}
.plus-app-salidas{display:grid;gap:8px}
.plus-app-salidas .game-secondary{background:var(--paper)}
.plus-app-letra,.plus-app-justo,.plus-app-nota{margin:0;font:400 12.5px/1.5 var(--font);color:var(--muted)}
.plus-app-nota{display:block;text-align:center}
.plus-app-aviso{margin:0;font:700 14px/1.4 var(--font)}
.plus-app-aviso:empty{display:none}
.plus-app-suyo{display:grid;gap:12px;padding:14px;border:1.5px solid var(--ink);border-radius:16px;background:color-mix(in srgb,var(--yellow) 35%,var(--paper))}
.plus-app-suyo p{margin:0;font:400 14px/1.5 var(--font)}
.plus-app-enlaces{display:flex;flex-wrap:wrap;gap:4px 18px;margin:0;font:700 13px/1.4 var(--font)}
.plus-app-enlaces button{flex:0 0 100%;justify-content:flex-start}
.plus-app-enlaces>*{min-height:44px;display:inline-flex;align-items:center;padding:0;border:0;background:none;color:var(--ink);text-decoration:underline;text-underline-offset:3px}
.plus-app :focus-visible,.plus-app-hoja :focus-visible{outline:3px solid var(--ink);outline-offset:3px}
.plus-app-cerrar:focus-visible{outline-color:var(--yellow)}
@media(prefers-reduced-motion:reduce){.plus-app-hoja[open]{animation:none}}`;
  const FILA=`<button type="button" class="menu-link" data-tone="yellow" data-plus-app-menu><span class="menu-ico" aria-hidden="true">${dibujo('rayo')}</span><span class="menu-text"><b>Faraday Plus</b><small></small></span><svg class="menu-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>`;
  // La entrada del menú dice cómo está: «Activo» o lo que quita.
  function marca(){const uno=document.querySelector('[data-plus-app-menu] small');if(uno)uno.textContent=oferta?.plus?t('Activo'):t('Juega sin esperas')}
  function encender(){
    if(!document.getElementById('plus-app-estilo'))document.head.append(Object.assign(document.createElement('style'),{id:'plus-app-estilo',textContent:ESTILO}));
    const lista=[...document.querySelectorAll('#menu-drawer .menu-list')].at(-1);
    if(lista&&!lista.querySelector('[data-plus-app-menu]')){const fila=document.createElement('li');fila.innerHTML=FILA;lista.prepend(fila)}
    marca();
    if(!registrado&&window.Momentos?.registrar){registrado=true;window.Momentos.registrar('plus',momento)}
  }
  // Apagado: ni entrada en el menú ni página. Lo registrado en momentos.js se queda, pero ya no enseña nada (cabe() y abrir()).
  function apagar(){
    document.querySelector('[data-plus-app-menu]')?.closest('li').remove();cerrar();soltar('fuera');
  }
  document.addEventListener('click',suceso=>{
    if(!suceso.target.closest?.('[data-plus-app-menu]'))return;
    try{toggleMenu(false)}catch{} // app.js: el menú se cierra y la página queda sola.
    if(!window.Momentos?.pedido?.('plus',{modo:'general',motivo:'menu'}))abrir();
  });

  // Al arrancar se pregunta al servidor. Solo si lo enciende se escucha a la tienda y se le lleva lo que haya comprado.
  async function arrancar(){
    if(!await preguntar()||!oferta?.enabled)return;
    if(!escucha){escucha=true;P.Compras.addListener?.('cambio',apuntar)}
    await repasar();
  }
  document.addEventListener('faraday:red',({detail})=>{if(detail?.conectada&&(!respondió||oferta?.enabled))arrancar()});
  // momentos.js puede cargarse después.
  document.addEventListener('faraday:momentos',()=>{if(oferta?.enabled)encender()});
  // Otra cuenta: otro identificador para la compra y, quizá, otro Plus.
  document.addEventListener('faraday:cuenta',()=>{
    if(respondió&&!oferta?.enabled)return;
    sesión++;preguntando=null;
    if(oferta){oferta={...oferta,account:null,plus:false,until:null,source:null};dicho='';pinta()}
    arrancar();
  });
  document.addEventListener('faraday:plan',()=>{if(oferta?.enabled&&window.Progress?.plus?.()!==!!oferta.plus)preguntar()});
  window.PlusApp={abrir,get encendido(){return !!oferta?.enabled}};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',arrancar);else arrancar();
})();
