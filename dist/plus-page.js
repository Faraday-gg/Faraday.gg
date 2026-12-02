// Página de Faraday Plus (decisión 0138): a dónde llevan «Descubrir Plus» y todas las ofertas de PlusOffers. Pantalla
// completa encima del juego, con el titular de la modalidad de la que se viene, el avatar con la pieza de suscriptor, lo
// que el jugador ya tiene esperando en la pista Plus del pase, la tabla Gratis frente a Plus, los planes y la prueba.
// Aquí no hay reglas ni precios inventados: el precio y la prueba los dice el servidor (Stripe), el pase lo dice
// lib/pase.mjs y la tabla solo enseña ventajas que ya existen. Al cerrar se vuelve a donde se estaba.
(()=>{
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const int=n=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:0,useGrouping:'always'}).format(n);
  const money=(amount,currency='eur')=>new Intl.NumberFormat('es-ES',{style:'currency',currency:String(currency).toUpperCase()}).format(amount/100);
  const toast=text=>{if(typeof showToast==='function')showToast(text)};
  const DEFAULT={title:'Más juego. Menos pausas.',description:'Todo lo de siempre, sin anuncios para seguir jugando, con duelos sin tope y la pista Plus del pase.'};
  // Precios vistos sin cuenta (acción «plan-precios»): {enabled, prices, trialDays}. null = todavía no se sabe.
  let publicOffer=null,asking=null,root=null,mode='general',chosen='year',back=null,busy=false;

  function offer(){
    const own=window.Progress?.planOffer?.()||{};
    // Con cuenta manda lo que dice el estado; sin cuenta, lo público.
    if(own.linked&&own.enabled!==undefined&&(own.enabled||!publicOffer))return own;
    return {...own,enabled:!!publicOffer?.enabled,prices:publicOffer?.prices||{},trialDays:publicOffer?.trialDays||0,trial:!!publicOffer?.trialDays};
  }
  function askPrices(){
    if(asking||publicOffer)return asking;
    return asking=fetch('/api/progreso',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({action:'plan-precios'}),signal:AbortSignal.timeout(10000)})
      .then(response=>response.ok?response.json():null).then(data=>{publicOffer=data&&typeof data==='object'?data:{enabled:false,prices:{},trialDays:0}})
      .catch(()=>{publicOffer={enabled:false,prices:{},trialDays:0}}).finally(()=>{asking=null;draw()});
  }

  // El avatar del jugador con la pieza de suscriptor de su cuerpo.
  function avatar(){
    const Avatar=window.Avatar,look=window.Progress?.look?.();if(!Avatar||!look)return '';
    const pieces=Avatar.CATALOG.filter(item=>item.plus),item=pieces.find(one=>!one.for||one.for===look.body)||pieces[0];
    if(!item)return '';
    const dressed=item.for&&item.for!==look.body?Avatar.preview(item,item.for):{...look,[item.slot]:item.id};
    return `<figure class="plus-page-avatar">${Avatar.render(dressed,{bust:true})}<figcaption>${esc(item.name)}<small>Pieza de suscriptor</small></figcaption></figure>`;
  }

  // La pista Plus: lo ya alcanzado que espera, o lo que da la temporada entera.
  const list=part=>[part.coins?`${int(part.coins)} ≈`:'',part.chests?`${part.chests} ${part.chests===1?'cofre':'cofres'}`:'',...part.items].filter(Boolean);
  const join=items=>items.length<2?items.join(''):`${items.slice(0,-1).join(', ')} y ${items.at(-1)}`;
  function passBlock(){
    const track=window.Pase?.plusTrack?.();if(!track)return '';
    const waiting=list(track.waiting);
    if(track.account&&waiting.length)return `<section class="plus-page-pass is-waiting"><p class="plus-page-kicker">Ya te esperan en la pista Plus</p>
      <p class="plus-page-pass-items">${esc(join(waiting))}</p><p>Los has alcanzado jugando «${esc(track.season)}». Se recogen en cuanto actives Plus.</p></section>`;
    const total=list(track.total);if(!total.length)return '';
    return `<section class="plus-page-pass"><p class="plus-page-kicker">Pista Plus · ${esc(track.season)}</p>
      <p class="plus-page-pass-items">${esc(join(total))}</p><p>${track.account?'Lo que alcances jugando, con Plus o sin él, se recoge al activar Plus.':'Con tu cuenta, el pase avanza al jugar y lo alcanzado se recoge al activar Plus.'}</p></section>`;
  }

  // Solo ventajas que ya existen (decisiones 0076, 0099 y 0133). El tope de duelos lo dice el servidor.
  function table(){
    const duels=window.Progress?.REWARD?.freeDuels??5;
    const rows=[
      ['Reto del día y archivo','Sí, sin límite','Sí, sin límite'],
      ['Duelos y clasificatorias',`${duels} al día, más uno por anuncio`,'Ilimitados'],
      ['Partidas extra: retos, Traza, Ascensión y Archivo Vivo','Con anuncio','Sin anuncios'],
      ['Pase de temporada','Pista gratuita','Pista gratuita y pista Plus'],
      ['Misiones e hitos','Los de siempre','Más misiones e hitos Plus'],
      ['Piezas de suscriptor','—','Mientras tengas Plus'],
      ['Anuncios en el mercado','3 a la vez','Sin tope'],
      ['Faradios y premios por jugar','Los mismos','Los mismos']
    ];
    return `<div class="plus-page-table" role="table" aria-label="Gratis frente a Plus">
      <div role="row" class="plus-page-row is-head"><span role="columnheader">Qué</span><span role="columnheader">Gratis</span><span role="columnheader">Plus</span></div>
      ${rows.map(([what,free,plus])=>`<div role="row" class="plus-page-row"><span role="rowheader">${esc(what)}</span><span role="cell">${esc(free)}</span><span role="cell" class="is-plus">${esc(plus)}</span></div>`).join('')}
    </div>`;
  }

  // Los planes: anual preseleccionado si existe, con su precio al mes y el ahorro frente al mensual.
  function plans(data){
    const {month,year}=data.prices||{};
    if(!month&&!year)return '';
    if(!(chosen in data.prices))chosen=year?'year':'month';
    const saving=month&&year&&month.currency===year.currency&&month.amount>0?Math.round((1-year.amount/(month.amount*12))*100):0;
    const card=(id,info,name,line)=>`<label class="plus-page-plan${chosen===id?' is-on':''}"><input type="radio" name="plus-plan" id="plus-plan-${id}" value="${id}"${chosen===id?' checked':''}>
      <span class="plus-page-plan-name">${name}${id==='year'&&saving>0?` <b>−${saving} %</b>`:''}</span><span class="plus-page-plan-price">${esc(money(info.amount,info.currency))}</span><small>${esc(line)}</small></label>`;
    return `<fieldset class="plus-page-plans"><legend class="plus-page-kicker">Elige tu plan</legend>
      ${year?card('year',year,'Anual',`${money(Math.round(year.amount/12),year.currency)} al mes, un solo pago al año`):''}
      ${month?card('month',month,'Mensual','al mes'):''}</fieldset>`;
  }
  const dayText=date=>new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'long',timeZone:'Europe/Madrid'}).format(date);
  function action(data){
    if(data.plus)return `<p class="plus-page-active">Plus activo${data.until?` hasta el ${esc(dayText(new Date(data.until)))}`:''}. Tus ventajas ya están en marcha.</p>
      ${data.managed?'<button type="button" class="game-primary plus-page-cta" data-plus-manage>Gestionar mi suscripción</button>':''}`;
    if(publicOffer===null&&!data.linked)return '<p class="plus-page-note" aria-busy="true">Consultando el precio…</p>';
    if(!data.enabled)return '<p class="plus-page-note">Todavía no se puede contratar. Aquí verás el precio y podrás activarlo en cuanto esté disponible.</p>';
    const info=data.prices?.[chosen]||data.prices?.month,trial=data.trialDays>0&&(data.linked?data.trial:true);
    const end=trial?dayText(new Date(Date.now()+data.trialDays*86400000)):'';
    const label=!data.linked?'Entrar para activar Plus':trial?`Probar ${data.trialDays} días gratis`:`Activar Plus${info?` · ${money(info.amount,info.currency)}`:''}`;
    return `<button type="button" class="game-primary plus-page-cta" data-plus-buy>${esc(label)} <span aria-hidden="true">→</span></button>
      ${trial?`<p class="plus-page-note">Hoy pagas 0 €. ${info?`El ${esc(end)} empieza el cobro de ${esc(money(info.amount,info.currency))}${chosen==='year'?' al año':' al mes'}`:'Después empieza el cobro'} si no cancelas antes. ${data.linked?'':'La prueba es para cuentas que nunca han tenido Plus.'}</p>`:''}
      <p class="plus-page-note">Renovación automática. Cancela cuando quieras desde tu perfil. El pago lo hace Stripe: el juego no ve tu tarjeta.</p>`;
  }
  const FAQ=[
    ['¿Puedo cancelar?','Sí, cuando quieras, desde tu perfil. Mantienes Plus hasta el final del periodo pagado.'],
    ['¿Plus da ventaja al jugar?','No. Los premios, los faradios por jugar, los rangos y las clasificaciones son los mismos para todos. Plus quita esperas y añade la pista Plus del pase.'],
    ['¿Qué pasa con lo que consiga?','Lo recogido del pase es tuyo aunque canceles. Las piezas de suscriptor solo se pueden llevar mientras tengas Plus.'],
    ['Soy menor de edad','Pide a una persona adulta que lo contrate desde su cuenta o te acompañe. No se compran monedas ni cofres sueltos.']
  ];

  function view(){
    const data=offer(),copy=mode==='general'||mode==='perfil'?DEFAULT:window.PlusOffers?.copy?.(mode)||DEFAULT;
    return `<div class="plus-page-shell">
      <header class="plus-page-bar"><span class="plus-page-badge">FARADAY PLUS</span><button type="button" class="plus-page-close" data-plus-close aria-label="Cerrar">✕</button></header>
      <div class="plus-page-hero">
        <div class="plus-page-hero-text"><h2 id="plus-page-title">${esc(data.plus?'Todo listo. Sigue jugando.':copy.title)}</h2><p>${esc(copy.description)}</p></div>
        ${avatar()}
      </div>
      ${data.plus?'':passBlock()}
      <section class="plus-page-section"><h3>Gratis o Plus</h3>${table()}</section>
      <section class="plus-page-section plus-page-buy">${data.plus?'':plans(data)}${action(data)}</section>
      ${data.plus?'':'<button type="button" class="plus-page-free" data-plus-close>Seguir gratis</button>'}
      <p class="plus-page-fair">Los premios se ganan jugando. El mismo mérito y las mismas recompensas para todos.</p>
      <section class="plus-page-section"><h3>Preguntas</h3>${FAQ.map(([q,a])=>`<details class="plus-page-faq"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>
    </div>`;
  }

  function draw(){
    if(!root||root.hidden)return;
    const focus=document.activeElement?.id,scroll=root.scrollTop,open=[...root.querySelectorAll('details[open]')].map(node=>node.querySelector('summary').textContent);
    root.innerHTML=view();root.scrollTop=scroll;
    for(const node of root.querySelectorAll('details'))if(open.includes(node.querySelector('summary').textContent))node.open=true;
    if(focus)document.getElementById(focus)?.focus();
  }
  function build(){
    if(root)return root;
    root=document.createElement('div');root.className='plus-page';root.hidden=true;
    root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','plus-page-title');
    document.body.append(root);
    root.addEventListener('change',event=>{if(event.target.name==='plus-plan'){chosen=event.target.value;draw()}});
    root.addEventListener('click',event=>{
      const target=event.target.closest('button');if(!target)return;
      if('plusClose' in target.dataset){close();return}
      if('plusBuy' in target.dataset){buy(target);return}
      if('plusManage' in target.dataset){manage(target)}
    });
    root.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();close();return}
      // El foco no sale de la página mientras está abierta.
      if(event.key!=='Tab')return;
      const items=[...root.querySelectorAll('button,input,summary,[tabindex]:not([tabindex="-1"])')].filter(node=>!node.disabled&&node.offsetParent!==null);
      if(!items.length)return;
      const first=items[0],last=items.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
    });
    return root;
  }
  function buy(button){
    const data=offer();
    if(!data.linked){close();window.Auth?.open?.();return}
    if(busy||!window.Progress?.ask)return;busy=true;button.disabled=true;
    Progress.ask('suscribirse',{plan:chosen},'No se pudo abrir la página de pago. Inténtalo otra vez.','Ya tienes la suscripción activa.')
      .then(result=>{if(result?.url){location.href=result.url;return}busy=false;button.disabled=false});
  }
  function manage(button){
    if(busy||!window.Progress?.ask)return;busy=true;button.disabled=true;
    Progress.ask('gestionar-suscripcion',{},'No se pudo abrir la gestión de la suscripción. Inténtalo otra vez.')
      .then(result=>{if(result?.url){location.href=result.url;return}busy=false;button.disabled=false});
  }

  function open({mode:from='general'}={}){
    build();mode=typeof from==='string'?from:'general';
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
  for(const name of ['faraday:plan','faraday:cuenta'])document.addEventListener(name,()=>{if(name==='faraday:cuenta')publicOffer=null;draw()});
  document.addEventListener('faraday:pase',draw);
  window.PlusPage={open,close,isOpen:()=>!!root&&!root.hidden};
})();
