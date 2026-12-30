// Desistir de Plus en los primeros 14 días (decisión 0164), en dos pasos: los datos y «Confirmar desistimiento». Se llega con la
// sesión abierta o con el enlace firmado del correo (#t=…), que sirve sin cuenta. Todo lo decide el servidor (lib/stripe.mjs).
(()=>{
  const caja=document.getElementById('desistir'),esc=valor=>String(valor??'').replace(/[&<>"']/g,uno=>`&#${uno.charCodeAt(0)};`);
  const enlace=new URLSearchParams(location.hash.slice(1)).get('t');
  // Fuera de la barra de direcciones: quien tenga el enlace puede desistir.
  if(enlace)history.replaceState(history.state,'',location.pathname);
  const día=ms=>new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'long',year:'numeric'}).format(ms);
  const hora=ms=>new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(ms);
  const dinero=(dato,importe=dato.importe)=>new Intl.NumberFormat('es-ES',{style:'currency',currency:dato.moneda.toUpperCase()}).format(importe/100);
  // Lo mismo que dice el acuse (lib/correo.mjs, devolución).
  const vuelta=dato=>[...(dato.devuelto||!dato.antes&&!dato.disputa?[`Te devolvemos <strong>${esc(dinero(dato,dato.devuelto))}</strong> al mismo medio de pago, en 14 días como máximo.`]:[]),
    ...(dato.antes?[`${dato.devuelto?'Además, ya':'Ya'} te habíamos devuelto ${esc(dinero(dato,dato.antes))}.`]:[]),
    ...(dato.disputa?[`Reclamaste ${esc(dinero(dato,dato.disputa))} a tu banco: ese dinero te lo devuelve el banco, no nosotros.`]:[])].join(' ');
  const compra=dato=>`Faraday Plus ${dato.plan==='year'?'anual':'mensual'}, ${dinero(dato)}, del ${día(dato.comprado)}`;
  // El formulario solo está en los términos si se puede atender a clientes (lib/titular.mjs, bloque «clientes»).
  const FORMULARIO=document.getElementById('hay-formulario')?'usa el <a href="terminos.html#desistir">formulario de los términos</a>':'escríbenos';
  let datos=null,ocupada=false;

  async function pedir(action,más={}){
    const respuesta=await fetch('/api/progreso',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({action,...(enlace?{enlace}:{}),...más}),signal:AbortSignal.timeout(45000)});
    const dato=await respuesta.json().catch(()=>null);
    if(!respuesta.ok||!dato)throw Object.assign(Error(dato?.error||''),{code:dato?.code});
    return dato;
  }
  function pinta(html,foco=true){caja.innerHTML=html;if(foco){const título=caja.querySelector('h2');if(título){título.tabIndex=-1;título.focus()}}}

  function paso1(aviso=''){
    pinta(`<h2>Paso 1 de 2: tus datos</h2>
      <p>Tienes hasta el <strong>${día(datos.hasta)}</strong>, incluido. Te devolvemos todo lo pagado y Plus termina al confirmar.</p>
      <form novalidate>
        <p class="desistir-compra"><span>Compra</span><strong>${esc(compra(datos))}</strong></p>
        <label>Nombre<input name="nombre" autocomplete="name" maxlength="100" required value="${esc(datos.nombre)}"></label>
        <label>Correo para la confirmación<input name="correo" type="email" autocomplete="email" maxlength="200" required value="${esc(datos.correo)}"></label>${datos.pista?`
        <p>También la mandaremos al correo de la compra, ${esc(datos.pista)}.</p>`:''}
        <p class="desistir-aviso" role="alert">${esc(aviso)}</p>
        <button class="game-primary">Continuar</button>
      </form>`);
    caja.querySelector('form').addEventListener('submit',event=>{
      event.preventDefault();const {nombre,correo}=event.target.elements;datos.nombre=nombre.value.trim();datos.correo=correo.value.trim();
      const falta=!datos.nombre?nombre:!correo.validity.valid?correo:null;
      if(falta){caja.querySelector('.desistir-aviso').textContent=falta===nombre?'Escribe tu nombre.':'Revisa el correo.';falta.focus();return}
      paso2();
    });
  }
  function paso2(aviso=''){
    pinta(`<h2>Paso 2 de 2: confirma</h2>
      <p>Desistes de este contrato:</p>
      <p class="desistir-compra"><span>Compra</span><strong>${esc(compra(datos))}</strong><span>Nombre</span><strong>${esc(datos.nombre)}</strong><span>Confirmación a</span><strong>${esc(datos.correo)}</strong></p>
      <p>Podrás volver a contratar Plus a partir del ${día(datos.vuelve)}.</p>
      <p class="desistir-aviso" role="alert">${esc(aviso)}</p>
      <div class="desistir-botones"><button type="button" class="game-primary" data-confirmar>Confirmar desistimiento</button><button type="button" class="desistir-atras" data-atras>Volver</button></div>`);
    caja.querySelector('[data-atras]').addEventListener('click',()=>{if(!ocupada)paso1()});
    caja.querySelector('[data-confirmar]').addEventListener('click',async event=>{
      if(ocupada)return;ocupada=true;event.target.disabled=true;
      try{enseña(await pedir('desistir',{nombre:datos.nombre,correo:datos.correo}))}
      catch(error){
        // Sin respuesta puede que se haya hecho: repetirlo no lo hace dos veces.
        const texto=error.message&&error.code?error.message:'No nos ha llegado la respuesta. Pulsa otra vez: no se hace dos veces.';
        if(error.code==='nombre'||error.code==='correo')paso1(texto);else paso2(texto);
      }finally{ocupada=false}
    });
  }
  function enseña(dato){
    if(dato.estado==='abierto'){datos=dato;paso1();return}
    if(dato.estado==='hecho'){
      const a=dato.correo?'a '+esc(dato.correo):'por correo';
      pinta(`<h2>Hemos recibido tu desistimiento</h2>
        <p class="desistir-compra"><span>Recibido</span><strong>${día(dato.recibido)}, a las ${hora(dato.recibido)} (hora de Madrid)</strong><span>Compra</span><strong>${esc(compra(dato))}</strong>${dato.nombre?`<span>Nombre</span><strong>${esc(dato.nombre)}</strong>`:''}</p>
        <p>${vuelta(dato)} ${dato.terminado?'Plus ya no está activo y no habrá más cobros.':'Estamos terminando la devolución y la baja: no tienes que hacer nada más.'} Podrás volver a contratarlo a partir del ${día(dato.vuelve)}.</p>
        <p>${dato.enviado?`Te hemos mandado la confirmación ${a}.`:`Te mandaremos la confirmación ${a}. Guarda o imprime esta página por si tarda.`}</p>`);
      return;
    }
    if(dato.estado==='devuelta'){pinta(`<h2>Esta compra ya está devuelta</h2><p>${esc(compra(dato))}. Plus ya no está activo y no habrá más cobros.</p>`);return}
    pinta(`<h2>El plazo ya ha terminado</h2><p>${esc(compra(dato))}. Se podía desistir hasta el ${día(dato.hasta)}. Puedes cancelar cuando quieras en tu perfil, «Gestionar mi suscripción», y conservas Plus hasta el final de lo pagado.</p>`);
  }
  function fallo(error){
    const {code}=error;
    if(code==='cuenta'||code==='nada')pinta(`<h2>${code==='cuenta'?'¿Qué compra es?':'No vemos ninguna compra aquí'}</h2>
      <p>Puedes hacerlo de tres maneras:</p><ul><li><a href="/">Entra en el juego</a> con la cuenta de la compra y vuelve a esta página.</li>
      <li>Abre el enlace para desistir del correo «Ya tienes Faraday Plus». Sirve aunque hayas borrado tu cuenta.</li><li>O ${FORMULARIO}.</li></ul>`);
    else if(code==='sin-venta')pinta('<h2>Plus aún no se vende</h2><p>No hay ninguna compra que devolver.</p><p><a href="/">Volver al juego</a></p>');
    else if(code==='apple')pinta('<h2>Tu Plus es de la app de iPhone</h2><p>Lo cobró Apple y la devolución se le pide a Apple, en <a href="https://reportaproblem.apple.com" target="_blank" rel="noopener">reportaproblem.apple.com</a>. Se cancela en los ajustes del iPhone, en tu nombre › Suscripciones.</p>');
    else if(code==='enlace')pinta(`<h2>Este enlace no vale</h2><p>Ábrelo otra vez desde el correo, entero, o ${FORMULARIO}.</p>`);
    else{pinta(`<h2>No hemos podido cargar tu compra</h2><p>Inténtalo de nuevo en un momento o ${FORMULARIO}: el plazo cuenta desde que nos lo dices.</p><button type="button" class="game-primary">Reintentar</button>`);caja.querySelector('button').addEventListener('click',mira)}
  }
  async function mira(){try{enseña(await pedir('desistir-ver'))}catch(error){fallo(error)}}
  mira();
})();
