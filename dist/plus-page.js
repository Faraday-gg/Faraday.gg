// Página de Faraday Plus (decisión 0139, que rehace la 0138): a dónde llevan «Descubrir Plus» y todas las ofertas de
// PlusOffers. Pantalla completa encima del juego con un solo producto en dos planes: mensual o anual, mucho más barato,
// con el anual elegido de entrada. Arriba, sin bajar: el titular, los dos planes y el botón. Debajo, cuatro ventajas
// y los premios de la pista Plus del pase, uno a uno. En el móvil el botón queda fijo abajo.
// Los precios los dice el servidor. Con la venta cerrada (PLUS_VENTA) son los de referencia, y el botón sale apagado.
(()=>{
  const t=window.I18n?.de('plus-page')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const legal=ruta=>window.I18n?.legal?.(ruta)||ruta;
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const int=n=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:0,useGrouping:'always'}).format(n);
  const money=(amount,currency='eur')=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{style:'currency',currency:String(currency).toUpperCase()}).format(amount/100);
  const HEADLINE=t('Juega sin pausas.');
  // Las tres ventajas que caben en el titular, con un check: título corto y beneficio claro.
  const TOP=[t('Duelos sin tope'),t('Sin anuncios'),t('Pista Plus del pase')];
  // Precios vistos sin cuenta (acción «plan-precios»): {enabled, prices}. null = todavía no se sabe.
  let publicOffer=null,asking=null,root=null,mode='general',chosen='year',wanted=null,back=null,busy=false;
  // agreed = ha marcado la casilla de antes de pagar; nagged = ha pulsado el botón sin marcarla.
  let agreed=false,nagged=false;

  function offer(){
    const own=window.Progress?.planOffer?.()||{};
    // Con cuenta manda lo que dice el estado; si no, lo público.
    if(own.linked&&own.enabled)return own;
    const prices=Object.keys(own.prices||{}).length?own.prices:publicOffer?.prices||{};
    return {...own,enabled:!!(own.enabled||publicOffer?.enabled),prices,vende:own.vende||publicOffer?.vende};
  }
  function askPrices(){
    if(asking||publicOffer)return asking;
    return asking=fetch('/api/progreso',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({action:'plan-precios'}),signal:AbortSignal.timeout(10000)})
      .then(response=>response.ok?response.json():null).then(data=>{publicOffer=data&&typeof data==='object'?data:{failed:true}})
      .catch(()=>{publicOffer={failed:true}}).finally(()=>{asking=null;draw()});
  }

  // Lo que la media pantalla de Plus (plus-offers.js) necesita para enseñar el precio: lo mismo que pinta esta página,
  // con lo que se cobra de cada plan ya escrito y el ahorro del anual, siempre hacia abajo.
  async function precios(){
    if(!Object.keys(offer().prices||{}).length){if(publicOffer?.failed)publicOffer=null;await askPrices()}
    const data=offer(),{month,year}=data.prices||{},same=month&&year&&month.currency===year.currency&&month.amount>0;
    return {...data,saving:same?Math.floor((1-year.amount/(month.amount*12))*100):0,
      labels:{...(year?{year:t`${money(year.amount,year.currency)} al año`}:{}),...(month?{month:t`${money(month.amount,month.currency)} al mes`}:{})}};
  }
  // El avatar del jugador con la pieza de suscriptor de su cuerpo: se ve a sí mismo ya con Plus.
  function avatar(){
    const Avatar=window.Avatar,look=window.Progress?.look?.();if(!Avatar||!look)return '';
    const pieces=Avatar.CATALOG.filter(item=>item.plus),item=pieces.find(one=>!one.for||one.for===look.body)||pieces[0];
    if(!item)return '';
    const dressed=item.for&&item.for!==look.body?Avatar.preview(item,item.for):Avatar.wear(look,item.slot,item.id);
    return `<figure class="plus-page-avatar" aria-label="${t`Tu avatar con la ${esc(item.name.toLowerCase())}`}">${Avatar.render(dressed,{bust:true})}<span class="plus-page-avatar-tag" aria-hidden="true">PLUS</span></figure>`;
  }

  // Iconos de las ventajas, dibujados con el trazo del juego.
  const ICON={
    duels:'<path d="M3.5 12c0-2.2 1.6-3.8 3.7-3.8 3.6 0 5.6 7.6 9.4 7.6 2.1 0 3.9-1.6 3.9-3.8s-1.8-3.8-3.9-3.8c-3.8 0-5.8 7.6-9.4 7.6-2.1 0-3.7-1.6-3.7-3.8z"/>',
    ads:'<path d="M4.5 6.5l7 5.5-7 5.5zM12.5 6.5l7 5.5-7 5.5z"/>',
    pass:'<rect x="4" y="10" width="16" height="10" rx="1.5"/><path d="M3 7h18v3H3zM12 7v13M12 7c-1.6-3.2-5.6-3.2-5.6-.8 0 .8 1.2.8 5.6.8zM12 7c1.6-3.2 5.6-3.2 5.6-.8 0 .8-1.2.8-5.6.8z"/>',
    star:'<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.8L12 16.8l-5.3 2.8 1.1-5.8-4.3-4.1 5.9-.8z"/>'
  };
  const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON[name]}</svg>`;
  // Solo ventajas que ya existen (decisiones 0076, 0099 y 0133). El tope de duelos lo dice el juego.
  function benefits(){
    const duels=window.Progress?.REWARD?.freeDuels??5;
    const items=[
      ['duels',t('Duelos sin tope'),t`Gratis tienes ${duels} al día. Con Plus, todos los que quieras, también clasificatorias.`],
      ['ads',t('Sin anuncios'),t('Partidas extra en retos, Traza, Ascensión y Archivo Vivo al momento.')],
      ['pass',t('Pista Plus del pase'),t('Más piezas para tu avatar cada temporada. Abajo ves cuáles son.')],
      ['star',t('Piezas y misiones Plus'),t('La sudadera de suscriptor para tu avatar, más misiones e hitos.')]
    ];
    return `<ul class="plus-page-benefits" aria-label="${t('Qué incluye Plus')}">${items.map(([name,title,text])=>
      `<li><span class="plus-page-icon">${icon(name)}</span><span><b>${esc(title)}</b>${esc(text)}</span></li>`).join('')}</ul>`;
  }

  // Lo que la pista Plus del pase ya guarda (o da la temporada), en cifras, y todas sus piezas con nombre: quien paga ve
  // antes lo que recibe (decisión 0163).
  function passBlock(){
    const track=window.Pase?.plusTrack?.();if(!track)return '';
    const waiting=track.account&&track.waiting.items.length,part=waiting?track.waiting:track.total;
    const count=part.items.length;
    if(!count)return '';
    return `<section class="plus-page-pass${waiting?' is-waiting':''}" aria-label="${t('Pista Plus del pase')}">
      <p class="plus-page-kicker">${waiting?t('Ya te esperan en la pista Plus'):t`Pista Plus · ${esc(track.season)}`}</p>
      <ul class="plus-page-chips"><li>${count===1?t('<b>1</b> pieza'):t`<b>${int(count)}</b> piezas`}</li></ul>
      <p>${waiting?t('Las has ganado jugando. Se recogen en cuanto actives Plus.'):t('Lo que alcances jugando se recoge al activar Plus.')}</p>
      <p class="plus-page-kicker">${t('Todas las piezas de la temporada')}</p>
      <ul class="plus-page-pieces" aria-label="${t('Piezas de la pista Plus')}">${[...track.total.items,...track.hitos].map(one=>`<li><span class="plus-page-piece-art" aria-hidden="true">${one.art}</span><b>${esc(one.name)}</b><small>${one.type?`${esc(one.type)} · `:''}${one.level?t`Nivel ${one.level}`:t`Hito ${esc(one.from)}`}</small><small>${t`o +${int(one.repeat)} ≈`}</small></li>`).join('')}</ul>
      <p>${t('Son piezas para tu avatar y se quedan contigo: ni se reciclan ni se funden. Si ya tienes una, recibes en su lugar los faradios (≈) que pone debajo.')}</p></section>`;
  }

  // A quien desistió hace menos de un año, cuándo puede volver; a los demás, ''.
  function waiting(data){
    return data.plus||!data.espera?'':t`Pediste la devolución de Plus el ${dayText(new Date(data.espera.pedido))}. Podrás volver a contratarlo a partir del ${dayText(new Date(data.espera.desde))}.`;
  }
  // Los dos planes. El anual va primero y elegido, con su precio al mes y lo que se ahorra frente a pagar mes a mes.
  function plans(data){
    const {month,year}=data.prices||{};
    if(!month&&!year)return publicOffer===null||asking?`<p class="plus-page-note" aria-busy="true">${t('Consultando el precio…')}</p>`:`<p class="plus-page-note">${t('No se pudo cargar el precio. Cierra y vuelve a intentarlo en un momento.')}</p>`;
    if(!(chosen in data.prices))chosen=year?'year':'month';
    const same=month&&year&&month.currency===year.currency&&month.amount>0;
    // Siempre hacia abajo: nunca se promete más ahorro del real.
    const saving=same?Math.floor((1-year.amount/(month.amount*12))*100):0;
    const card=(id,body)=>`<label class="plus-page-plan${chosen===id?' is-on':''}${id==='year'?' is-year':''}">
      <input type="radio" name="plus-plan" id="plus-plan-${id}" value="${id}"${chosen===id?' checked':''}><span class="plus-page-radio" aria-hidden="true"></span>${body}</label>`;
    return `<fieldset class="plus-page-plans"><legend class="plus-page-kicker">${t('Elige tu plan')}</legend>
      ${year?card('year',`<span class="plus-page-plan-head"><span class="plus-page-plan-name">${t('Anual')}</span>${saving>0?`<span class="plus-page-save">${t`Ahorra ${saving}\u00a0%`}</span>`:''}</span>
        <span class="plus-page-plan-price">${t`${esc(money(year.amount,year.currency))}<small> al año</small>`}</span>
        <span class="plus-page-plan-line">${saving>0?t`Equivale a ${esc(money(Math.round(year.amount/12),year.currency))} al mes · Ahorras ${esc(money(month.amount*12-year.amount,year.currency))}`:t('Un solo pago al año')}</span>`):''}
      ${month?card('month',`<span class="plus-page-plan-head"><span class="plus-page-plan-name">${t('Mensual')}</span></span>
        <span class="plus-page-plan-price">${t`${esc(money(month.amount,month.currency))}<small> al mes</small>`}</span>
        <span class="plus-page-plan-line">${t`Se paga cada mes · ${esc(money(month.amount*12,month.currency))} al año`}</span>`):''}
    </fieldset>`;
  }

  // Con el año si no es este: el anual acaba en el que viene.
  const yearOf=date=>new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{year:'numeric',timeZone:'Europe/Madrid'}).format(date);
  const dayText=date=>new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{day:'numeric',month:'long',...(yearOf(date)===yearOf(new Date())?{}:{year:'numeric'}),timeZone:'Europe/Madrid'}).format(date);
  // El botón y la letra pequeña. Va en el panel de compra y, en el móvil, en la barra fija de abajo.
  function checkout(data,where){
    if(data.plus){
      // Con Apple puede quedar además una suscripción de la web, por ejemplo con el cobro fallido: también se tiene que poder cancelar.
      if(data.apple)return `<p class="plus-page-legal">${t('Contrataste Plus en la app de iPhone. Se gestiona y se cancela en los ajustes del iPhone, en tu nombre › Suscripciones. Las devoluciones se piden a Apple, en <a href="https://reportaproblem.apple.com" target="_blank" rel="noopener">reportaproblem.apple.com</a>.')}</p>`+
        (data.managed?`<p class="plus-page-legal">${t('También contrataste Plus en la web. Mira aquí si sigue en marcha y cancélala si no la quieres.')}</p><button type="button" class="game-primary plus-page-cta" data-plus-manage>${t('Gestionar mi suscripción de la web')}</button>`:'');
      return (data.managed?`<button type="button" class="game-primary plus-page-cta" data-plus-manage>${t('Gestionar mi suscripción')}</button>`:'')+
        (data.desistir?`<p class="plus-page-legal"><a class="plus-page-withdraw" href="${legal('legal/desistir.html')}">${t('Desistir del contrato aquí')}</a>${data.desistir.hasta?t`Tienes hasta el ${dayText(data.desistir.hasta)}, incluido. Te devolvemos todo.`:t('En los primeros 14 días. Te devolvemos todo.')}</p>`:'');
    }
    const info=data.prices?.[chosen];
    if(!info||waiting(data))return '';
    const amount=esc(money(info.amount,info.currency));
    // El botón solo lleva a la página de pago de Stripe; el que obliga a pagar es el de Stripe (decisión 0139).
    const label=!data.enabled?t('Disponible muy pronto'):!data.linked?t('Entrar y activar Plus'):t('Continuar al pago');
    const who=data.vende,terms=legal('legal/terminos.html');
    // Lo que hay que saber antes de pagar y la casilla van en el panel, junto al precio; el servidor también la exige.
    const before=where!=='panel'||!data.enabled?'':`<p class="plus-page-legal">${chosen==='year'?t`Hoy pagas ${amount}, IVA incluido. Se renueva cada año por el mismo precio hasta que canceles, cuando quieras, en «Gestionar mi suscripción».`:t`Hoy pagas ${amount}, IVA incluido. Se renueva cada mes por el mismo precio hasta que canceles, cuando quieras, en «Gestionar mi suscripción».`} <strong>${t('Tienes 14 días para arrepentirte y te devolvemos todo.')}</strong>${who?' '+t`Vende: ${esc([who.nombre,t`NIF ${who.nif}`,who.domicilio,who.telefono,who.correo].join(', '))}.`:''} <a href="${terms}" target="_blank" rel="noopener">${t('Términos')}</a> · <a href="${legal('legal/terminos.html#desistir')}" target="_blank" rel="noopener">${t('Formulario de desistimiento')}</a></p>${data.linked?`
      <div class="plus-page-agree${nagged&&!agreed?' is-missing':''}"><input type="checkbox" id="plus-agree"${agreed?' checked':''} aria-describedby="plus-agree-note"><label for="plus-agree">${t`Quiero que Plus empiece hoy, sin esperar a que pasen los 14 días para desistir. Sé que perdería ese derecho si el servicio ya se hubiera prestado por completo. Soy mayor de edad o tengo permiso de mi madre, padre o tutor. Acepto los <a href="${terms}" target="_blank" rel="noopener">términos</a>.`}</label>
        <p id="plus-agree-note" role="alert">${nagged&&!agreed?t('Marca la casilla para continuar.'):''}</p></div>`:''}`;
    return `<div class="plus-page-checkout is-${where}">${before}
      <button type="button" class="game-primary plus-page-cta" data-plus-buy${data.enabled?'':' disabled'}><span>${esc(label)}</span><span class="plus-page-cta-price">${chosen==='year'?t`${amount} al año`:t`${amount} al mes`}</span></button>
      <p class="plus-page-trust"><span>${lock}${t('Pago seguro con Stripe')}</span><span>${t('Cancela cuando quieras')}</span></p>${where==='panel'&&!data.enabled?`
      <p class="plus-page-legal">${t('Todavía no se puede contratar. Estos son los precios con IVA incluido que tendrá cuando abra.')}</p>`:''}
    </div>`;
  }
  const lock='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

  const FAQ=[
    [t('¿Puedo cancelar cuando quiera?'),t('Sí. En tu perfil, «Gestionar mi suscripción» abre el portal de pago, donde se cancela. Mantienes Plus hasta el final del periodo que ya has pagado y no se vuelve a cobrar.')],
    [t('¿Plus da ventaja al jugar?'),t('No. Las preguntas, los rangos, las clasificaciones y los faradios por jugar son los mismos para todos. Plus quita esperas y anuncios.')],
    [t('¿Qué pasa con lo que consiga si cancelo?'),t('Lo recogido del pase es tuyo para siempre. Las piezas de suscriptor solo se llevan mientras tengas Plus.')],
    [t('Soy menor de edad'),t('Para contratar Plus tienes que ser mayor de edad o tener permiso de tu madre, padre o tutor. En Faraday no se compran monedas ni cofres sueltos.')]
  ];

  function view(){
    const data=offer(),wait=waiting(data);
    const title=data.plus?t('Ya eres Plus.'):mode==='general'||mode==='perfil'?HEADLINE:window.PlusOffers?.copy?.(mode)?.title||HEADLINE;
    const until=data.plus&&data.until?t`Tus ventajas están activas hasta el ${dayText(new Date(data.until))}.`:t('Tus ventajas ya están en marcha.');
    return `<div class="plus-page-shell${data.plus?' is-plus':''}">
      <header class="plus-page-bar"><span class="plus-page-badge">FARADAY PLUS</span><button type="button" class="plus-page-close" data-plus-close aria-label="${t('Cerrar')}"><i class="icon-x" aria-hidden="true"></i></button></header>
      <section class="plus-page-hero">
        <div class="plus-page-hero-text"><h2 id="plus-page-title">${esc(title)}</h2>${data.plus?`<p>${esc(until)}</p>`:
          `<ul class="plus-page-top">${TOP.map(item=>`<li>${check}${esc(item)}</li>`).join('')}</ul>`}</div>
        ${avatar()}
      </section>
      <aside class="plus-page-panel" aria-label="${data.plus?t('Tu suscripción'):wait?'Faraday Plus':t('Comprar Plus')}">
        ${data.plus?'':wait?`<p class="plus-page-wait">${esc(wait)}</p>`:plans(data)}
        ${checkout(data,'panel')}
        ${data.plus?'':`<button type="button" class="plus-page-free" data-plus-close>${t('Seguir gratis')}</button>`}
      </aside>
      <section class="plus-page-value"><h3>${data.plus?t('Lo que tienes con Plus'):t('Qué incluye Plus')}</h3>${benefits()}${data.plus?'':passBlock()}
        <p class="plus-page-fair">${t('Plus no da ventaja: los premios y los rangos se ganan jugando, igual para todos.')}</p></section>
      <section class="plus-page-faqs"><h3>${t('Preguntas')}</h3>${FAQ.map(([q,a])=>`<details class="plus-page-faq"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>
      ${data.plus?'':checkout(data,'dock')}
    </div>`;
  }
  const check='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';

  function draw(){
    if(!root||root.hidden)return;
    const focus=document.activeElement&&root.contains(document.activeElement)?document.activeElement:null;
    const where=focus?.closest?.('.plus-page-checkout')?.classList.contains('is-dock')?'.is-dock ':'.is-panel ';
    const focusKey=focus?.id||(focus?.dataset&&('plusBuy' in focus.dataset)?where+'[data-plus-buy]':focus?.matches?.('[data-plus-close]')?'.plus-page-close':null);
    const scroll=root.scrollTop,open=[...root.querySelectorAll('details[open]')].map(node=>node.querySelector('summary').textContent);
    root.innerHTML=view();root.scrollTop=scroll;
    for(const node of root.querySelectorAll('details'))if(open.includes(node.querySelector('summary').textContent))node.open=true;
    if(focusKey)(focusKey.startsWith('[')||focusKey.startsWith('.')?root.querySelector(focusKey):document.getElementById(focusKey))?.focus();
  }
  function build(){
    if(root)return root;
    root=document.createElement('div');root.className='plus-page';root.hidden=true;
    root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','plus-page-title');
    document.body.append(root);
    root.addEventListener('change',event=>{
      if(event.target.name==='plus-plan'){chosen=event.target.value;draw()}
      else if(event.target.id==='plus-agree'){agreed=event.target.checked;nagged=false;draw()}
    });
    root.addEventListener('click',event=>{
      const target=event.target.closest('button');if(!target)return;
      if('plusClose' in target.dataset){close();return}
      if('plusBuy' in target.dataset){buy(target);return}
      if('plusManage' in target.dataset){manage(target)}
    });
    root.addEventListener('keydown',event=>{
      // El foco no sale de la página mientras está abierta.
      if(event.key!=='Tab')return;
      const items=[...root.querySelectorAll('button,input,summary,a[href],[tabindex]:not([tabindex="-1"])')].filter(node=>!node.disabled&&node.getClientRects().length);
      if(!items.length)return;
      const first=items[0],last=items.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
    });
    return root;
  }
  function buy(button){
    const data=offer();
    if(!data.enabled||waiting(data))return;
    if(!data.linked){close();window.Auth?.open?.();return}
    // Sin la casilla, el botón lleva a ella: en el móvil está más arriba que el botón fijo.
    if(!agreed){nagged=true;draw();const box=document.getElementById('plus-agree');box?.scrollIntoView({block:'center'});box?.focus({preventScroll:true});return}
    if(busy||!window.Progress?.ask)return;busy=true;button.disabled=true;
    Progress.ask('suscribirse',{plan:chosen,acepto:true},t('No se pudo abrir la página de pago. Inténtalo otra vez.'),t('Ya tienes la suscripción activa.'))
      .then(result=>{if(result?.url){location.href=result.url;return}busy=false;button.disabled=false});
  }
  function manage(button){
    if(busy||!window.Progress?.ask)return;busy=true;button.disabled=true;
    Progress.ask('gestionar-suscripcion',{},t('No se pudo abrir la gestión de la suscripción. Inténtalo otra vez.'))
      .then(result=>{if(result?.url){location.href=result.url;return}busy=false;button.disabled=false});
  }

  function open({mode:from='general'}={}){
    build();mode=typeof from==='string'?from:'general';chosen=wanted==='month'?'month':'year';agreed=nagged=false;
    if(publicOffer?.failed)publicOffer=null; // Si la última vez no se pudo, se vuelve a preguntar.
    back=document.activeElement instanceof HTMLElement?document.activeElement:null;
    root.hidden=false;document.documentElement.classList.add('plus-page-open');root.scrollTop=0;
    draw();askPrices();window.Pase?.load?.();
    root.querySelector('.plus-page-close')?.focus();
  }
  function close(){
    if(!root||root.hidden)return;
    root.hidden=true;document.documentElement.classList.remove('plus-page-open');
    if(back?.isConnected)back.focus();back=null;
  }
  // Al cambiar la cuenta, el plan o el pase, se vuelve a pintar con lo nuevo.
  for(const name of ['faraday:plan','faraday:cuenta'])document.addEventListener(name,()=>{if(name==='faraday:cuenta'){publicOffer=null;agreed=nagged=false}draw();if(name==='faraday:cuenta'&&root&&!root.hidden)askPrices()});
  document.addEventListener('faraday:pase',draw);
  // En window y en captura: tras tocar un texto el foco no está en la página y Escape no le llegaba. Y no cierra lo de debajo.
  window.addEventListener?.('keydown',event=>{
    if(event.key!=='Escape'||!root||root.hidden||document.querySelector('dialog[open]'))return;
    event.preventDefault();event.stopImmediatePropagation();close();
  },true);
  // prefer(plan): el plan que ya se ha elegido fuera (la media pantalla) y con el que debe abrirse; prefer() lo olvida.
  window.PlusPage={open,close,isOpen:()=>!!root&&!root.hidden,precios,avatar,prefer:plan=>{wanted=plan||null}};
})();
