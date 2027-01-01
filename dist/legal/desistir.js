// Desistir de Plus en los primeros 14 días (decisión 0164), en dos pasos: los datos y «Confirmar desistimiento». Se llega con la
// sesión abierta o con el enlace firmado del correo (#t=…), que sirve sin cuenta. Todo lo decide el servidor (lib/stripe.mjs).
// Vale para la página española y la inglesa (legal/en/), que no cargan i18n.js: cada texto lleva los dos, el español y el inglés.
(()=>{
  const inglés=document.documentElement.lang==='en',t=(es,en)=>inglés?en:es,LOCALE=t('es-ES','en-US');
  const caja=document.getElementById('desistir'),esc=valor=>String(valor??'').replace(/[&<>"']/g,uno=>`&#${uno.charCodeAt(0)};`);
  const enlace=new URLSearchParams(location.hash.slice(1)).get('t');
  // Fuera de la barra de direcciones: quien tenga el enlace puede desistir.
  if(enlace)history.replaceState(history.state,'',location.pathname);
  // Al pasar a la otra versión se lo lleva.
  if(enlace)for(const uno of document.querySelectorAll('a[hreflang]'))uno.href+='#t='+encodeURIComponent(enlace);
  const día=ms=>new Intl.DateTimeFormat(LOCALE,{timeZone:'Europe/Madrid',day:'numeric',month:'long',year:'numeric'}).format(ms);
  const hora=ms=>new Intl.DateTimeFormat(LOCALE,{timeZone:'Europe/Madrid',hour:t('2-digit','numeric'),minute:'2-digit',second:'2-digit'}).format(ms);
  const dinero=(dato,importe=dato.importe)=>new Intl.NumberFormat(LOCALE,{style:'currency',currency:dato.moneda.toUpperCase()}).format(importe/100);
  // Lo mismo que dice el acuse (lib/correo.mjs, devolución).
  const vuelta=dato=>[...(dato.devuelto||!dato.antes&&!dato.disputa?[t(`Te devolvemos <strong>${esc(dinero(dato,dato.devuelto))}</strong> al mismo medio de pago, en 14 días como máximo.`,`We'll refund <strong>${esc(dinero(dato,dato.devuelto))}</strong> to the same payment method, within 14 days at most.`)]:[]),
    ...(dato.antes?[t(`${dato.devuelto?'Además, ya':'Ya'} te habíamos devuelto ${esc(dinero(dato,dato.antes))}.`,`${dato.devuelto?'We had also already':'We had already'} refunded you ${esc(dinero(dato,dato.antes))}.`)]:[]),
    ...(dato.disputa?[t(`Reclamaste ${esc(dinero(dato,dato.disputa))} a tu banco: ese dinero te lo devuelve el banco, no nosotros.`,`You disputed ${esc(dinero(dato,dato.disputa))} with your bank: that money is returned to you by the bank, not by us.`)]:[])].join(' ');
  const compra=dato=>t(`Faraday Plus ${dato.plan==='year'?'anual':'mensual'}, ${dinero(dato)}, del ${día(dato.comprado)}`,`Faraday Plus, ${dato.plan==='year'?'yearly':'monthly'} plan, ${dinero(dato)}, purchased on ${día(dato.comprado)}`);
  // El formulario solo está en los términos si se puede atender a clientes (lib/titular.mjs, bloque «clientes»).
  const FORMULARIO=document.getElementById('hay-formulario')?t('usa el <a href="terminos.html#desistir">formulario de los términos</a>','use the <a href="terminos.html#desistir">form in the terms</a>'):t('escríbenos','write to us');
  let datos=null,ocupada=false;

  async function pedir(action,más={}){
    const respuesta=await fetch('/api/progreso',{method:'POST',headers:{'Content-Type':'application/json','X-Faraday-Idioma':t('es','en')},credentials:'same-origin',body:JSON.stringify({action,...(enlace?{enlace}:{}),...más}),signal:AbortSignal.timeout(45000)});
    const dato=await respuesta.json().catch(()=>null);
    if(!respuesta.ok||!dato)throw Object.assign(Error(dato?.error||''),{code:dato?.code});
    return dato;
  }
  function pinta(html,foco=true){caja.innerHTML=html;if(foco){const título=caja.querySelector('h2');if(título){título.tabIndex=-1;título.focus()}}}

  function paso1(aviso=''){
    pinta(`<h2>${t('Paso 1 de 2: tus datos','Step 1 of 2: your details')}</h2>
      <p>${t(`Tienes hasta el <strong>${día(datos.hasta)}</strong>, incluido. Te devolvemos todo lo pagado y Plus termina al confirmar.`,`You have through <strong>${día(datos.hasta)}</strong> to do it. We'll refund everything you paid, and Plus ends when you confirm.`)}</p>
      <form novalidate>
        <p class="desistir-compra"><span>${t('Compra','Purchase')}</span><strong>${esc(compra(datos))}</strong></p>
        <label>${t('Nombre','Name')}<input name="nombre" autocomplete="name" maxlength="100" required value="${esc(datos.nombre)}"></label>
        <label>${t('Correo para la confirmación','Email for the confirmation')}<input name="correo" type="email" autocomplete="email" maxlength="200" required value="${esc(datos.correo)}"></label>${datos.pista?`
        <p>${t(`También la mandaremos al correo de la compra, ${esc(datos.pista)}.`,`We'll also send it to the email used for the purchase, ${esc(datos.pista)}.`)}</p>`:''}
        <p class="desistir-aviso" role="alert">${esc(aviso)}</p>
        <button class="game-primary">${t('Continuar','Continue')}</button>
      </form>`);
    caja.querySelector('form').addEventListener('submit',event=>{
      event.preventDefault();const {nombre,correo}=event.target.elements;datos.nombre=nombre.value.trim();datos.correo=correo.value.trim();
      const falta=!datos.nombre?nombre:!correo.validity.valid?correo:null;
      if(falta){caja.querySelector('.desistir-aviso').textContent=falta===nombre?t('Escribe tu nombre.','Enter your name.'):t('Revisa el correo.','Check the email address.');falta.focus();return}
      paso2();
    });
  }
  function paso2(aviso=''){
    pinta(`<h2>${t('Paso 2 de 2: confirma','Step 2 of 2: confirm')}</h2>
      <p>${t('Desistes de este contrato:','You are withdrawing from this contract:')}</p>
      <p class="desistir-compra"><span>${t('Compra','Purchase')}</span><strong>${esc(compra(datos))}</strong><span>${t('Nombre','Name')}</span><strong>${esc(datos.nombre)}</strong><span>${t('Confirmación a','Confirmation to')}</span><strong>${esc(datos.correo)}</strong></p>
      <p>${t(`Podrás volver a contratar Plus a partir del ${día(datos.vuelve)}.`,`You can subscribe to Plus again starting ${día(datos.vuelve)}.`)}</p>
      <p class="desistir-aviso" role="alert">${esc(aviso)}</p>
      <div class="desistir-botones"><button type="button" class="game-primary" data-confirmar>${t('Confirmar desistimiento','Confirm withdrawal')}</button><button type="button" class="desistir-atras" data-atras>${t('Volver','Back')}</button></div>`);
    caja.querySelector('[data-atras]').addEventListener('click',()=>{if(!ocupada)paso1()});
    caja.querySelector('[data-confirmar]').addEventListener('click',async event=>{
      if(ocupada)return;ocupada=true;event.target.disabled=true;
      try{enseña(await pedir('desistir',{nombre:datos.nombre,correo:datos.correo}))}
      catch(error){
        // Sin respuesta puede que se haya hecho: repetirlo no lo hace dos veces.
        const texto=error.message&&error.code?error.message:t('No nos ha llegado la respuesta. Pulsa otra vez: no se hace dos veces.',"We didn't get the response. Tap again: it won't be done twice.");
        if(error.code==='nombre'||error.code==='correo')paso1(texto);else paso2(texto);
      }finally{ocupada=false}
    });
  }
  function enseña(dato){
    if(dato.estado==='abierto'){datos=dato;paso1();return}
    if(dato.estado==='hecho'){
      const a=dato.correo?t('a ','to ')+esc(dato.correo):t('por correo','by email');
      pinta(`<h2>${t('Hemos recibido tu desistimiento',"We've received your withdrawal")}</h2>
        <p class="desistir-compra"><span>${t('Recibido','Received')}</span><strong>${t(`${día(dato.recibido)}, a las ${hora(dato.recibido)} (hora de Madrid)`,`${día(dato.recibido)}, at ${hora(dato.recibido)} (Madrid time)`)}</strong><span>${t('Compra','Purchase')}</span><strong>${esc(compra(dato))}</strong>${dato.nombre?`<span>${t('Nombre','Name')}</span><strong>${esc(dato.nombre)}</strong>`:''}</p>
        <p>${vuelta(dato)} ${dato.terminado?t('Plus ya no está activo y no habrá más cobros.','Plus is no longer active and there will be no more charges.'):t('Estamos terminando la devolución y la baja: no tienes que hacer nada más.',"We're finishing the refund and the cancellation: you don't have to do anything else.")} ${t(`Podrás volver a contratarlo a partir del ${día(dato.vuelve)}.`,`You can subscribe again starting ${día(dato.vuelve)}.`)}</p>
        <p>${dato.enviado?t(`Te hemos mandado la confirmación ${a}.`,`We've sent the confirmation ${a}.`):t(`Te mandaremos la confirmación ${a}. Guarda o imprime esta página por si tarda.`,`We'll send the confirmation ${a}. Save or print this page in case it takes a while.`)}</p>`);
      return;
    }
    if(dato.estado==='devuelta'){pinta(`<h2>${t('Esta compra ya está devuelta','This purchase has already been refunded')}</h2><p>${esc(compra(dato))}. ${t('Plus ya no está activo y no habrá más cobros.','Plus is no longer active and there will be no more charges.')}</p>`);return}
    pinta(`<h2>${t('El plazo ya ha terminado','The period has already ended')}</h2><p>${esc(compra(dato))}. ${t(`Se podía desistir hasta el ${día(dato.hasta)}. Puedes cancelar cuando quieras en tu perfil, «Gestionar mi suscripción», y conservas Plus hasta el final de lo pagado.`,`It was possible to withdraw through ${día(dato.hasta)}. You can cancel whenever you want in your profile, “Manage my subscription”, and you keep Plus until the end of the period you've paid for.`)}</p>`);
  }
  function fallo(error){
    const {code}=error;
    if(code==='cuenta'||code==='nada')pinta(`<h2>${code==='cuenta'?t('¿Qué compra es?','Which purchase is it?'):t('No vemos ninguna compra aquí',"We don't see any purchase here")}</h2>
      <p>${t('Puedes hacerlo de tres maneras:','You can do it in three ways:')}</p><ul><li>${t('<a href="/">Entra en el juego</a> con la cuenta de la compra y vuelve a esta página.','<a href="/">Sign in to the game</a> with the account used for the purchase and come back to this page.')}</li>
      <li>${t('Abre el enlace para desistir del correo «Ya tienes Faraday Plus». Sirve aunque hayas borrado tu cuenta.',"Open the withdrawal link in the “You now have Faraday Plus” email. It works even if you've deleted your account.")}</li><li>${t('O','Or')} ${FORMULARIO}.</li></ul>`);
    else if(code==='sin-venta')pinta(t('<h2>Plus aún no se vende</h2><p>No hay ninguna compra que devolver.</p><p><a href="/">Volver al juego</a></p>',`<h2>Plus isn't on sale yet</h2><p>There's no purchase to refund.</p><p><a href="/">Back to the game</a></p>`));
    else if(code==='apple')pinta(t('<h2>Tu Plus es de la app de iPhone</h2><p>Lo cobró Apple y la devolución se le pide a Apple, en <a href="https://reportaproblem.apple.com" target="_blank" rel="noopener">reportaproblem.apple.com</a>. Se cancela en los ajustes del iPhone, en tu nombre › Suscripciones.</p>',
      '<h2>Your Plus is from the iPhone app</h2><p>Apple charged for it, and the refund is requested from Apple, at <a href="https://reportaproblem.apple.com" target="_blank" rel="noopener">reportaproblem.apple.com</a>. You cancel it in the iPhone settings, under your name › Subscriptions.</p>'));
    else if(code==='enlace')pinta(`<h2>${t('Este enlace no vale',"This link isn't valid")}</h2><p>${t('Ábrelo otra vez desde el correo, entero, o','Open it again from the email, in full, or')} ${FORMULARIO}.</p>`);
    else{pinta(`<h2>${t('No hemos podido cargar tu compra',"We couldn't load your purchase")}</h2><p>${t(`Inténtalo de nuevo en un momento o ${FORMULARIO}: el plazo cuenta desde que nos lo dices.`,`Try again in a moment or ${FORMULARIO}: what counts for the deadline is when you tell us.`)}</p><button type="button" class="game-primary">${t('Reintentar','Try again')}</button>`);caja.querySelector('button').addEventListener('click',mira)}
  }
  async function mira(){try{enseña(await pedir('desistir-ver'))}catch(error){fallo(error)}}
  mira();
})();
