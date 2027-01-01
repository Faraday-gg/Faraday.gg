// Oferta común de Plus: las cuotas y el acceso siguen decidiéndose en el servidor.
(()=>{
  const t=window.I18n?.de('plus-offers')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const modes=new Map([
    ['home',{title:t('Una ronda más.'),description:t('Partidas extra sin anuncios.')}],
    ['daily',{title:t('¿Te has quedado con ganas de más?'),description:t('El reto de hoy ya está completo. Mañana tendrás tres preguntas nuevas; mientras, sigue explorando Faraday.')}],
    ['trends',{title:t('¿Y si la siguiente fuera tu mejor curva?'),description:t('Quédate con las ganas de jugar, sin las pausas. Descubre las opciones de Plus para Traza.')}],
    ['duel',{title:t('Que la revancha no se quede para mañana.'),description:t('Descubre Plus y sigue buscando tu mejor duelo.')}],
    ['duel3',{title:t('La próxima ronda os espera a los tres.'),description:t('Más preguntas, más rivales y otra oportunidad de remontar. Descubre las opciones de Plus.')}],
    ['ranked',{title:t('Tu próxima victoria aún está por jugar.'),description:t('Sigue poniendo a prueba tu intuición. Descubre las opciones de Plus para los duelos.')}],
    ['practice',{title:t('La práctica no tiene por qué acabar aquí.'),description:t('Otra oportunidad de afinar tu intuición con Faraday-bot. Descubre las opciones de Plus.')}]
  ]);
  const generic={title:t('¿Te apetece seguir jugando?'),description:t('Descubre Faraday Plus y consulta las ventajas disponibles para esta modalidad.')};
  const duelModes=new Set(['duel','duel3','ranked','practice']);
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const integer=value=>Number.isSafeInteger(value)&&value>=0?value:null;
  const truth=value=>value==='true'||value==='1';
  const validMode=id=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,47}$/.test(id);
  const fingerprint=value=>{let hash=2166136261;for(const char of JSON.stringify(value)){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619)}return (hash>>>0).toString(36)};
  function plan(){try{return window.Progress?.planOffer?.()||{}}catch{return {}}}
  function model(mode,options={}){
    options=options&&typeof options==='object'?options:{};
    const offer=plan(),copy=modes.get(mode)||generic;
    const limit=integer(options.limit),remaining=integer(options.remaining);
    const exhausted=options.exhausted===true||(limit!==null&&remaining===0);
    // Con cuenta guardada, hasta que el servidor diga si es Plus no se pinta la oferta (evita que aparezca y se esconda).
    const plus=window.FaradayApp?.plus===false||(typeof options.plus==='boolean'?options.plus:!!offer.plus||!!offer.pending); // En la app no hay ofertas.
    const quota=limit!==null&&remaining!==null
      ?exhausted?t`Has usado los ${limit} duelos gratuitos de hoy.`:t`Hoy te quedan ${Math.min(limit,remaining)} de ${limit} duelos gratuitos.`
      :exhausted?t('Has llegado al límite gratuito de hoy.'):'';
    const quotaText=duelModes.has(mode)&&quota?`${quota} ${t('El cupo se comparte entre duelos, clasificatorias y práctica.')}`:
      !duelModes.has(mode)&&limit!==null&&remaining!==null?t`Hoy te quedan ${Math.min(limit,remaining)} de ${limit} partidas gratuitas.`:'';
    const note=offer.enabled?(offer.price?t`${offer.price} · renovación automática · cancela cuando quieras`:t('Consulta el precio y las condiciones en tu perfil.')):
      offer.linked?t('La contratación todavía no está disponible. Consulta las ventajas en tu perfil.'):t('Entra con tu cuenta para consultar las ventajas y la disponibilidad.');
    const value={mode,plus,title:copy.title,description:copy.description,benefits:copy.benefits??(mode==='home'?'':t('Partidas extra sin anuncios con Plus. Consulta las ventajas actuales en tu perfil.')),cta:offer.enabled?(copy.cta||t('Ver opciones de Plus')):t('Descubrir Plus'),note,quota:quotaText,
      compact:options.compact===true,limit,remaining,exhausted,snapshot:typeof options.plus==='boolean'?options.plus:null};
    value.key=fingerprint(value);return value;
  }
  function render(mode,options={}){
    mode=validMode(mode)?mode:'general';
    const value=model(mode,options);if(value.plus)return '';
    const attr=(name,item)=>item===null?'':` data-plus-${name}="${escape(item)}"`;
    return `<section class="plus-offer${value.compact?' is-compact':''}" data-plus-mode="${escape(mode)}" data-plus-key="${value.key}"${attr('limit',value.limit)}${attr('remaining',value.remaining)}${attr('snapshot-plus',value.snapshot)} data-plus-exhausted="${value.exhausted}" data-plus-compact="${value.compact}" aria-label="Faraday Plus">
      <span class="plus-offer-badge">FARADAY PLUS</span><h4>${escape(value.title)}</h4>
      <p class="plus-offer-description">${escape(value.description)}</p>
      ${value.quota?`<p class="plus-offer-quota">${escape(value.quota)}</p>`:''}
      ${value.benefits?`<p class="plus-offer-benefits">${escape(value.benefits)}</p>`:''}
      <button class="game-primary plus-offer-action" type="button" data-open-plus="${escape(mode)}"><span>${escape(value.cta)}</span><span aria-hidden="true">→</span></button>
      <small class="plus-offer-note">${escape(value.note)}</small>
    </section>`;
  }
  function register(id,config){
    if(!validMode(id)||!config||typeof config.title!=='string'||typeof config.description!=='string')throw new TypeError('Modalidad de Plus no válida');
    modes.set(id,{title:config.title.slice(0,160),description:config.description.slice(0,600),...(typeof config.benefits==='string'?{benefits:config.benefits.slice(0,600)}:{}),...(typeof config.cta==='string'?{cta:config.cta.slice(0,100)}:{})});
    if(typeof document!=='undefined')refresh();
  }
  const find=(root,selector)=>[...(root.matches?.(selector)?[root]:[]),...root.querySelectorAll(selector)];
  function optionsOf(element,slot=false){
    const data=element.dataset,prefix=slot?'':'plus';
    const read=name=>data[prefix?prefix+name[0].toUpperCase()+name.slice(1):name];
    const number=name=>{const value=read(name);return value!==undefined&&/^\d+$/.test(value)?Number(value):undefined};
    const snapshot=slot?data.plus:data.plusSnapshotPlus;
    return {limit:number('limit'),remaining:number('remaining'),exhausted:truth(read('exhausted')),compact:truth(read('compact')),
      ...(snapshot==='true'||snapshot==='false'?{plus:snapshot==='true'}:{})};
  }
  function refresh(root=document){
    for(const slot of find(root,'[data-plus-slot]')){
      const mode=validMode(slot.dataset.plusSlot)?slot.dataset.plusSlot:'general';
      const options=optionsOf(slot,true),value=model(mode,options);
      // Compara el estado, no innerHTML: el navegador normaliza entidades y espacios del precio.
      if(value.plus){if(slot.innerHTML)slot.innerHTML=''}
      else if(slot.querySelector('.plus-offer')?.dataset.plusKey!==value.key)slot.innerHTML=render(mode,options);
    }
    for(const card of find(root,'.plus-offer')){
      if(card.closest('[data-plus-slot]'))continue;
      const options=optionsOf(card),value=model(card.dataset.plusMode,options);
      if(value.plus){card.hidden=true;continue}
      card.hidden=false;
      if(card.dataset.plusKey!==value.key)card.outerHTML=render(card.dataset.plusMode,options);
    }
  }
  // copy(mode) = el titular y el texto de una modalidad, para que la página de Plus (decisión 0138) hable del mismo contexto.
  const copy=mode=>{const value=modes.get(mode)||generic;return {title:value.title,description:value.description}};
  window.PlusOffers={register,render,refresh,copy};
  if(typeof document==='undefined')return;
  // Lo que el jugador toca pasa por el gestor (momentos.js), que apunta que lo ha pedido y no le hace esperar turno.
  const go=(mode,why)=>{if(!window.Momentos?.pedido?.('plus',{modo:mode,motivo:why}))window.Progress?.openPlan?.({mode})};
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-open-plus]');if(!button)return;
    go(button.dataset.openPlus,'tarjeta');
  });

  // ---------- La media pantalla: hoja pegada abajo en el móvil y ventana pequeña en ordenador. Sale sola en dos sitios, y
  // nunca más de lo que deja el gestor: al tocar «seguir» en un límite, con las dos salidas juntas y del mismo tamaño (una al
  // día), y al acabar una partida a quien lleva tres esperas o más en siete días, con su dato (una cada siete días; tras dos
  // «no» seguidos, treinta de descanso). Nunca a quien ya tiene Plus, mientras no se sabe si lo tiene, el primer día, el día
  // que se rompe la racha o el de la valoración, ni tras perder un duelo.
  const WEEK=7*86400000,REST=30*86400000,WAITS=3,DAYS=3,PRICE_WAIT=1500,GHOST=400;
  // Mientras Plus no se pueda contratar, la hoja no sale en la web publicada: solo en local, para verla, y lo dice. El día que
  // Stripe funcione sale sola.
  const beforeLaunch=()=>/^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)$/.test(window.location?.hostname||'');
  // Qué cambia Plus en cada juego: solo lo que ya hace el servidor (decisiones 0076 y 0099).
  const SHEETS={
    daily:[t('Reto diario'),t('Tres preguntas más, del tirón.'),()=>t('Cada reto extra empieza con un anuncio. Con Plus entras directo, las veces que quieras.')],
    trends:[t('Traza'),t('La siguiente curva, sin pausa.'),()=>t('Cada tanda extra de tres gráficas empieza con un anuncio. Con Plus, una curva detrás de otra.')],
    ascension:[t('Ascensión'),t('Otra subida, sin cuenta atrás.'),()=>t('Cada práctica empieza con un anuncio. Con Plus despegas al momento.')],
    'archivo-vivo':[t('Archivo Vivo'),t('Otras tres fotos, ahora mismo.'),()=>t('Cada partida extra empieza con un anuncio. Con Plus sigues mirando sin parar.')],
    duel:[t('Duelos'),t('La revancha, sin hacer cola.'),()=>t`Gratis tienes ${window.Progress?.REWARD?.freeDuels??5} duelos al día y, después, un anuncio por cada uno. Con Plus no hay tope.`]
  };
  const sheetOf=mode=>SHEETS[duelModes.has(mode)?'duel':mode]||['Faraday',t('Otra partida, sin esperar.'),()=>t('Cada partida extra empieza con un anuncio. Con Plus empieza al momento.')];
  const span=seconds=>{const minutes=Math.floor(seconds/60),rest=seconds%60;return [minutes?`${minutes}\u00a0min`:'',rest||!minutes?`${rest}\u00a0s`:''].filter(Boolean).join(' ')};
  // ¿Se le puede enseñar hoy? Lo que depende de la persona; el turno y las 24 h los lleva el gestor.
  function fit(){
    const M=window.Momentos,own=window.Progress?.planOffer?.();
    if(!M||!own||own.plus||own.pending||window.FaradayApp?.plus===false)return false;
    const state=M.estado(),rated=state.ultimos.valorar?.ultimo;
    return !state.primerDia&&!state.rachaRotaHoy&&!(rated&&M.dia(rated)===state.hoy);
  }
  // El precio lo da el servidor. Si no llega enseguida no hay hoja: nadie espera para ver una oferta.
  async function priced(){
    if(!fit())return null;
    const data=await Promise.race([Promise.resolve(window.PlusPage?.precios?.()).catch(()=>null),new Promise(done=>setTimeout(done,PRICE_WAIT))]);
    return data&&(data.enabled||beforeLaunch())&&Object.keys(data.labels||{}).length&&fit()?data:null;
  }
  let sheet=null,answer=null,chosen='year',shown=0,below=null; // below = la entrada del historial del juego que tiene debajo.
  const note=data=>data.enabled?t`${data.labels[chosen]}, IVA incluido. Se renueva sola y se cancela cuando quieras.`:t('Todavía no se puede contratar: estos serán sus precios, con IVA incluido.');
  function close(value){const done=answer;answer=null;if(sheet?.open)sheet.close();done?.(value)}
  // Devuelve 'plus', 'gratis', 'cerrar' (la X, Escape o el fondo), 'fuera' (se cerró sola) o 'nada' (no llegó a abrirse).
  function open(view){
    if(answer||typeof document.createElement!=='function')return Promise.resolve('nada');
    if(!sheet){
      sheet=document.createElement('dialog');sheet.className='plus-hoja';sheet.setAttribute('aria-labelledby','plus-hoja-titulo');sheet.setAttribute('aria-describedby','plus-hoja-texto');
      sheet.addEventListener('click',event=>{
        if(event.detail>0&&Date.now()-shown<GHOST)return; // El segundo toque de uno doble era para lo de debajo. El teclado trae detail 0.
        if(event.target===sheet){close('cerrar');return} // El fondo oscuro.
        const button=event.target.closest?.('[data-hoja]');if(button)close(button.dataset.hoja);
      });
      sheet.addEventListener('cancel',event=>{event.preventDefault();close('cerrar')});
      sheet.addEventListener('close',()=>close('cerrar')); // El «atrás» de Android puede cerrarla sin pasar por cancel.
      sheet.addEventListener('change',event=>{if(event.target.name==='plus-hoja-plan'){chosen=event.target.value;sheet.querySelector('[data-hoja-nota]').textContent=note(sheet.view.data)}});
      // Escape cierra solo la hoja: el juego de debajo, que también lo escucha, se queda como está.
      sheet.addEventListener('keydown',event=>{if(event.key==='Escape')event.stopPropagation()});
      document.body.append(sheet);
    }
    const {labels,saving}=view.data,ids=Object.keys(labels);chosen=ids.includes('year')?'year':ids[0];sheet.view=view;
    sheet.innerHTML=`<div class="plus-hoja-caja">
      <div class="plus-hoja-cara">${window.PlusPage?.avatar?.()||''}<p><span class="plus-offer-badge">FARADAY PLUS</span><b>${escape(view.game)}</b></p>
        <button type="button" class="plus-hoja-cerrar" data-hoja="cerrar" aria-label="${t('Cerrar')}"><i class="icon-x" aria-hidden="true"></i></button></div>
      <h2 id="plus-hoja-titulo" tabindex="-1">${escape(view.title)}</h2>
      <p id="plus-hoja-texto">${escape(view.text)}</p>
      ${ids.length>1?`<fieldset class="plus-hoja-planes"><legend class="sr-only">${t('Elige tu plan')}</legend>${ids.map(id=>`<label class="plus-hoja-plan"><input type="radio" name="plus-hoja-plan" value="${id}"${id===chosen?' checked':''}>
        <span><small>${id!=='year'?t('Mensual'):saving>0?t`Anual · ahorra ${saving}\u00a0%`:t('Anual')}</small><b>${escape(labels[id])}</b></span></label>`).join('')}</fieldset>`:''}
      <div class="plus-hoja-salidas"><button type="button" class="game-primary" data-hoja="plus">${escape(view.data.enabled?view.yes:t('Ver Plus'))}</button>
        <button type="button" class="game-secondary" data-hoja="gratis">${escape(view.free)}</button></div>
      <small class="plus-hoja-nota" data-hoja-nota>${escape(note(view.data))}</small></div>`;
    try{sheet.showModal()}catch{return Promise.resolve('nada')}
    shown=Date.now();below=window.history?.state||null;
    sheet.querySelector('h2')?.focus({preventScroll:true});
    return new Promise(done=>{answer=done});
  }
  // Con el plan elegido en la hoja, a la página de Plus que ya existe.
  function buy(mode){window.PlusPage?.prefer?.(chosen);go(mode,'hoja');window.PlusPage?.prefer?.()}
  // Si mientras está abierta resulta que ya tiene Plus (lo ha activado en otra pestaña) o cambia la cuenta, se quita sola.
  for(const name of ['faraday:plan','faraday:cuenta'])document.addEventListener(name,()=>{if(answer&&!fit())close('fuera')});
  // «Atrás» cierra solo la hoja. El reto y Ascensión también lo escuchan para cerrarse: aquí se les para y se les devuelve su entrada.
  window.addEventListener?.('popstate',event=>{
    if(!answer)return;
    if(below){event.stopImmediatePropagation();history.pushState(below,'')}
    close('cerrar');
  },true);
  function join(){
    window.Momentos?.registrar?.('plus',{orden:3,familia:'plus',
      puede(ctx){
        if(!fit()||ctx.modo==='duel'&&ctx.resultado==='loss')return false;
        const state=window.Momentos.estado(),last=state.ultimos.plus;
        return state.anuncios7.veces>=WAITS&&state.diasJugados>=DAYS&&!(last?.ultimo&&Date.now()-last.ultimo<(last.noSeguidos>=2?REST:WEEK));
      },
      async mostrar(ctx){
        const data=await priced(),waited=window.Momentos.estado().anuncios7;
        if(!data||waited.veces<WAITS||!window.Momentos.libre(ctx.modo))return 'nada';
        const said=await open({game:sheetOf(ctx.variante||ctx.modo)[0],title:t`Esta semana has esperado ${span(waited.segundos)} de anuncios.`,text:t('Con Plus, nada: cada partida extra empieza al momento.'),yes:t('Ver Plus'),free:t('Seguir gratis'),data});
        if(said==='plus')buy(ctx.variante||ctx.modo);
        return said==='plus'?'si':said==='nada'?'nada':said==='fuera'?'visto':'no';
      },
      async limite({modo,gratis,vale}){
        const data=await priced();if(!data||vale&&!vale())return 'nada';
        const [game,title,text]=sheetOf(modo),said=await open({game,title,text:text(),yes:t('Seguir sin esperas con Plus'),free:gratis?.texto||t('Seguir gratis'),data});
        if(said==='plus')buy(modo);
        return said==='fuera'?'cerrar':said;
      },
      pedido:({modo})=>window.Progress?.openPlan?.({mode:typeof modo==='string'?modo:'general'})
    });
  }
  // momentos.js va antes; si un día se carga después, avisa con este evento.
  if(window.Momentos)join();else document.addEventListener('faraday:momentos',join,{once:true});
  // Al acabar una partida el límite queda a un toque: el precio se pide ya, para que la hoja no tenga que esperarlo.
  document.addEventListener('faraday:final',()=>{if(fit())Promise.resolve(window.PlusPage?.precios?.()).catch(()=>{})});
  function changed(){
    // Una cuota es una instantánea; al cambiar de cuenta o plan manda el estado nuevo.
    for(const node of document.querySelectorAll('[data-plus-snapshot-plus]'))node.removeAttribute('data-plus-snapshot-plus');
    for(const slot of document.querySelectorAll('[data-plus-slot][data-plus]'))slot.removeAttribute('data-plus');
    refresh();
  }
  document.addEventListener('faraday:plan',changed);
  document.addEventListener('faraday:cuenta',changed);
  let scheduled=false;
  const schedule=()=>{if(scheduled)return;scheduled=true;Promise.resolve().then(()=>{scheduled=false;refresh()})};
  if(typeof MutationObserver!=='undefined')new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,attributes:true,
    attributeFilter:['data-plus-slot','data-limit','data-remaining','data-exhausted','data-compact','data-plus']});
  refresh();
})();
