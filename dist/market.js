// Mercado de artículos de colección (decisiones 0073, 0074, 0075, 0078, 0079 y 0142): una pantalla propia para comprar,
// vender, pujar, intercambiar y enseñar la colección. Todo lo decide el servidor (lib/mercado.mjs): aquí se pinta el
// tablón que devuelve la acción «mercado» de /api/progreso y se le piden las operaciones a través de progress.js.
//   Comprar: los artículos de colección y lo que hay en venta. Al tocar un artículo se abre su ficha: primero lo que el
//     jugador ya tiene de él, luego la forma más barata de conseguirlo, las unidades en venta, las ofertas y los precios.
//   Vender: lo que tiene el jugador, lo que tiene en venta y lo que ya vendió.
//   Pujas y ofertas: las subastas en las que puja y sus ofertas de compra.
//   Intercambios (sin faradios, con un código) y Vitrinas (las colecciones a la vista).
// Lo que se confirma o se rellena (comprar, pujar, vender, hacer una oferta, el saldo, la ayuda) sale en una hoja aparte:
// abajo en el móvil y arriba en pantallas anchas. La hoja no se repinta con el resto, así que no se pierde lo que se escribe.
// Palabras, siempre las mismas: «artículo de colección» es el modelo y «unidad» cada ejemplar numerado; «Comprar ya» es
// el precio fijo; «oferta» es lo que el servidor llama orden de compra (decisión 0078) y venderle a una es «aceptarla».
(()=>{
  const shell=document.getElementById('market-shell'),main=document.getElementById('market-main'),pill=document.getElementById('market-coins');
  if(!shell||!main)return;
  const t=window.I18n?.de('market')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const LOCALE=window.I18n?.locale||'es-ES',INGLES=window.I18n?.idioma==='en',DECIMAL=INGLES?'.':',';
  const layout=shell.querySelector('.market-layout')||shell;
  // La barra de secciones, la hoja y el botón de novedades viven fuera de la zona que se repinta. Si la página no los
  // trae, se crean. El botón de novedades va antes del contenido: con el teclado se llega a él sin recorrer la página.
  const mount=(id,tag,before)=>document.getElementById(id)||layout.insertBefore(Object.assign(document.createElement(tag),{id,className:id}),before);
  const nav=mount('market-nav','nav',main),sheetBox=mount('market-sheet','div',null),freshBox=mount('market-fresh','button',main);
  nav.setAttribute('aria-label',t('Secciones del mercado'));sheetBox.hidden=true;main.tabIndex=-1;main.setAttribute('role','region');main.setAttribute('aria-label',t('Contenido del mercado'));
  freshBox.type='button';freshBox.hidden=true;freshBox.dataset.fresh='';

  // ---------- Utilidades
  const int=n=>new Intl.NumberFormat(LOCALE,{maximumFractionDigits:0,useGrouping:'always'}).format(Number(n)||0);
  const COIN='<span class="coin" aria-hidden="true">≈</span>',coins=n=>`<span class="mk-coins">${int(n)} ${COIN}<span class="sr-only">${t` faradios`}</span></span>`;
  const esc=text=>String(text??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const plural=(n,one,many)=>n===1?one:many;
  // Quien no tiene apodo se guarda como «Jugador», en español: se traduce solo al enseñarlo.
  const called=name=>!name||name==='Jugador'?t('Jugador'):window.I18n?.apodo?.(name)??name;
  const ANUNCIO=window.FaradayApp?t('lote'):t('anuncio'); // En la app, «anuncio» suena a publicidad, que no hay.
  const stored=name=>{try{return localStorage.getItem(name)}catch{return null}},store=(name,value)=>{try{localStorage.setItem(name,value)}catch{}};
  const kept=(name,empty)=>{try{return JSON.parse(stored(name))??empty}catch{return empty}};
  // Mensaje emergente. Las frases largas se quedan el doble de tiempo: hay que poder leerlas enteras.
  const toast=(message,long=message.length>46)=>{if(typeof showToast==='function')showToast(message,long?5600:3000)};
  const ICONS={
    comprar:'<path d="M5.5 8.5h13l1 11.5h-15z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
    vender:'<path d="M3.5 12.2V4.5h7.7l9.3 9.3-7.7 7.7z"/><circle cx="8" cy="9" r="1.2"/>',
    pujas:'<path d="m13.5 4.5 6 6-3 3-6-6zM12 11l-8 8M12.5 20.5h8"/>',
    intercambios:'<path d="M7.5 4.5 4 8l3.5 3.5M4 8h13M16.5 12.5 20 16l-3.5 3.5M20 16H7"/>',
    vitrinas:'<path d="M4.5 4.5h15v15h-15zM4.5 12h15M12 4.5v15"/>',
    oferta:'<path d="M4.5 5.5h15V16h-8L7 19.5V16H4.5z"/><path d="M8.5 10.75h7"/>',
    reloj:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    lupa:'<path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13zM15.5 15.5 20 20"/>',
    corazon:'<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>',
    atras:'<path d="M14.5 5.5 8 12l6.5 6.5"/>',ir:'<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',mas:'<path d="M12 5.5v13M5.5 12h13"/>',menos:'<path d="M5.5 12h13"/>',
    ok:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',aviso:'<path d="M12 4 3 19.5h18zM12 10v4.5M12 17v.2"/>',
    candado:'<path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13z"/>',rayo:'<path d="M13 3 5 13.5h6L10 21l8.5-11H12z"/>',
    orden:'<path d="M7.5 5v14M4.5 16l3 3 3-3M16.5 19V5M13.5 8l3-3 3 3"/>'
  };
  const icon=name=>`<svg class="mk-ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]||''}</svg>`;
  const tag=(text,tone)=>`<span class="mk-tag ${tone}">${text}</span>`;

  // ---------- Estado
  // tab = sección; item = el artículo abierto en su ficha y focus = la unidad por la que se llegó a ella; board = el
  // tablón; stamp = su contenido, para no repintar si no cambia; skew = diferencia con el reloj del servidor; sheet = la
  // hoja abierta; stale = hay un repintado pendiente; asking = lo que espera un «¿seguro?» en la propia página.
  const TABS=[['comprar',t('Comprar')],['vender',t('Vender')],['pujas',t('Pujas y ofertas')],['intercambios',t('Intercambios')],['vitrinas',t('Vitrinas')]];
  const KINDS=[['compra',t('Comprar ya')],['subasta',t('Subastas')],['todo',t('Todo')]];
  const SORTS=[['barato',t('Más baratas')],['caro',t('Más caras')],['tiempo',t('Terminan antes')],['pujas',t('Con más pujas')],['nuevo',t('Recién puestas')],['serie',t('Número más bajo')]];
  const HOW={puja:t('Subasta'),compra:t('Comprar ya'),orden:t('Oferta aceptada')};
  // LOW = hasta qué número de serie se marca como «número bajo»; SOON y LAST = cuándo el reloj de una subasta pasa a
  // ámbar (queda poco) y a rojo (último minuto); PAGE = filas que se enseñan de una vez.
  const LOW=10,SOON=600000,LAST=60000,PAGE=20;
  const LOWTAG=`<span class="mk-tag low" title="${t`Del 1 al ${LOW}: hay muy pocas y suelen pagarse mejor`}">${t`Número bajo`}</span>`;
  let tab='comprar',item='',focus=0,board=null,stamp='',failed=false,skew=0,busy=false,stale=false,ticker=0,refresher=0,loadedAt=0,backScroll=0,limit=PAGE,cameFrom=null,asking='';
  // filter.kind vacío = lo decide el mercado: «Comprar ya» si hay algo a precio fijo y, si no, todo.
  let filter={q:'',kind:'',sort:'barato',wished:false,reach:false},sheet=null,opener=null,openerSpot=null,folds={},more={};
  // bumped = las subastas a las que una puja de última hora les ha devuelto el reloj a un minuto.
  const bumped=new Map();
  const now=()=>Date.now()+skew,linked=()=>!!window.Progress?.linked(),have=()=>window.Progress?.coins()||0;
  const body=()=>window.Progress?.look().body||'hombre';
  const piece=id=>Avatar.CATALOG.find(entry=>entry.edition&&entry.edition.id===id&&entry.for===body())||Avatar.CATALOG.find(entry=>entry.edition&&entry.edition.id===id);
  const statOf=id=>board?.stats.editions.find(one=>one.id===id);
  const nameOf=id=>piece(id)?.name||statOf(id)?.name||t('Artículo');
  const unitName=(edition,serial)=>t`${nameOf(edition)} n.º ${serial}`;
  // Cada artículo se enseña con el encuadre de su hueco: la cabeza de cerca, el pantalón y el calzado desde abajo.
  const art=(id,zoom)=>{const entry=piece(id);if(!entry)return '';zoom??=entry.zoom||{hat:'bust',bottom:'legs',shoes:'shoes'}[entry.slot]||'torso';return Avatar.render(Avatar.preview(entry,body()),zoom==='bust'?{bust:true}:{zoom})};
  const feeOf=price=>Math.min(price,Math.ceil(price*board.rules.fee/100)),netOf=price=>price-feeOf(price);
  const numbered=(serial,edition)=>{const total=statOf(edition)?.total;return total?t`N.º ${serial} de ${int(total)}`:t`N.º ${serial}`};
  const isAuction=listing=>listing.startBid!=null;
  const offersOf=edition=>board.listings.filter(one=>one.edition===edition);
  // La unidad más barata que se puede comprar ya (sin contar las propias).
  const cheapest=edition=>offersOf(edition).filter(one=>one.buyNow!=null&&!one.mine).sort((a,b)=>a.buyNow-b.buyNow||a.id-b.id)[0];
  // Lo apartado: los faradios de las pujas que van ganando y los de las ofertas abiertas. No están en el saldo.
  const heldBids=()=>board?board.bids.filter(one=>one.winning).reduce((sum,one)=>sum+one.amount,0):0;
  const heldOrders=()=>board?board.orders.reduce((sum,order)=>sum+order.price,0):0;
  // Con qué cuenta el jugador para un anuncio: su saldo y, si va ganando esa subasta, lo que tiene apartado en ella.
  const reachOf=listing=>have()+(listing.winning?listing.topBid:0);
  // Cómo se enseña un anuncio según la vista (view: 'compra', 'subasta' o 'todo'): lo que tiene «Comprar ya» va por ese
  // precio, salvo en la vista de subastas, donde todo va por su puja. Así se ordena por el precio que se ve.
  const asBuy=(listing,view)=>listing.buyNow!=null&&(view!=='subasta'||!isAuction(listing));
  const shownPrice=(listing,view)=>asBuy(listing,view)?listing.buyNow:(listing.topBid||listing.startBid);
  const costOf=(listing,view)=>asBuy(listing,view)?listing.buyNow:listing.minBid;
  const kindNow=()=>filter.kind||(board.listings.some(one=>one.buyNow!=null&&!one.mine)?'compra':'todo');
  const stepOf=value=>value<200?5:value<2000?10:value<10000?50:value<100000?100:1000;
  const typing=()=>{const el=document.activeElement;return !!el&&main.contains(el)&&el.matches('input,select')};
  // Para devolver el foco al mismo control después de repintar (teclado y lectores de pantalla).
  const kebab=name=>name.replace(/[A-Z]/g,char=>'-'+char.toLowerCase());
  const keyOf=el=>{const pairs=Object.entries(el?.dataset||{});return pairs.length?pairs.map(([name,value])=>`[data-${kebab(name)}="${CSS.escape(value)}"]`).join(''):el?.id?'#'+CSS.escape(el.id):''};
  // Dónde está el foco: el control (key) y, por si ese control desaparece al repintar (el botón «Pujar» de una subasta
  // que ya se va ganando, un anuncio que cambia de número al cambiarle el precio), la unidad de su fila y qué botón era.
  const spotOf=el=>el&&layout.contains(el)&&!sheetBox.contains(el)?{key:keyOf(el),inside:main.contains(el),unit:el.closest('[data-unit]')?.dataset.unit||'',names:Object.keys(el.dataset)}:null;
  // El mismo control; si ya no está, el mismo botón en la fila de esa unidad; y si tampoco, la fila.
  function findSpot(spot){
    if(!spot)return null;
    const same=spot.key?(spot.inside&&main.querySelector(spot.key))||layout.querySelector(spot.key):null;
    if(same&&!sheetBox.contains(same))return same;
    if(!spot.unit)return null;
    const rows=[...main.querySelectorAll('[data-unit]')].filter(row=>row.dataset.unit===spot.unit);
    for(const row of rows)for(const name of spot.names){const twin=row.querySelector(`button[data-${kebab(name)}]:not([disabled])`);if(twin)return twin}
    return rows[0]||null;
  }
  const visible=el=>!!el&&el.isConnected&&el.getClientRects().length>0;
  // Cuánto falta para una fecha y cuánto hace de otra, en palabras.
  function left(ends){
    const ms=ends-now();if(ms<=0)return t('Terminada');
    const s=Math.floor(ms/1000),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);
    return d?t`${d} d ${h} h`:h?t`${h} h ${m} min`:m?t`${m} min ${String(s%60).padStart(2,'0')} s`:t`${s} s`;
  }
  function ago(at){
    const m=Math.max(0,Math.floor((now()-at)/60000));
    return m<1?t('ahora mismo'):m<60?t`hace ${m} min`:m<1440?t`hace ${Math.floor(m/60)} h`:t`hace ${Math.floor(m/1440)} d`;
  }
  const dateOf=at=>new Intl.DateTimeFormat(LOCALE,{day:'numeric',month:'short',timeZone:'Europe/Madrid'}).format(new Date(at));
  const hourOf=at=>new Intl.DateTimeFormat(LOCALE,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}).format(new Date(at));
  const urgency=ms=>ms<LAST?' last':ms<SOON?' soon':'';
  // bare = el reloj va bajo un rótulo que ya dice «Termina en»: no se repite para los lectores de pantalla.
  const clock=(ends,id,bare)=>`<span class="mk-when${urgency(ends-now())}">${icon('reloj')}${bare?'':`<span class="sr-only">${t`Termina en `}</span>`}<span data-ends="${ends}">${left(ends)}</span></span>${bumped.has(id)?`<span class="mk-tag ext" title="${t`Alguien pujó en el último minuto y el reloj volvió a 1 minuto`}">${t`Tiempo alargado`}</span>`:''}`;
  const change=value=>value==null?'':value===0?`<span class="mk-change">${t`Igual que la venta anterior`}</span>`:`<span class="mk-change ${value>0?'up':'down'}"><i aria-hidden="true">${value>0?'▲':'▼'}</i> ${value>0?t`${Math.abs(value).toLocaleString(LOCALE)}\u00a0% más que la anterior`:t`${Math.abs(value).toLocaleString(LOCALE)}\u00a0% menos que la anterior`}</span>`;
  const bothNeeds=()=>t`cuando llegues al nivel ${board.rules.level} (tienes el ${board.level}) y tu cuenta tenga ${board.rules.days} días (${board.wait===1?t('te falta 1'):t`te faltan ${board.wait}`})`;
  // Por qué no se puede vender ahora (null si se puede): cuenta sin comprobar, nivel, días de cuenta o tope de
  // unidades en venta.
  function sellBlock(){
    const rules=board.rules,active=board.units.filter(unit=>unit.listing).length;
    return !board.verified?{why:'cuenta',short:t('Cuenta sin comprobar'),text:t('Para vender hace falta una cuenta con el correo comprobado.')}
      :board.level<rules.level?{why:'nivel',short:t`Desde el nivel ${rules.level}`,text:board.wait?t`Podrás vender ${bothNeeds()}.`:t`Podrás vender a partir del nivel ${rules.level}. Ahora tienes el nivel ${board.level}: sigue jugando para subir.`}
      :board.wait?{why:'dias',short:plural(board.wait,t('En 1 día'),t`En ${int(board.wait)} días`),text:t`Podrás vender en ${plural(board.wait,t('1 día'),t`${int(board.wait)} días`)}: tu cuenta tiene que tener ${rules.days}.`}
      :rules.max!=null&&active>=rules.max?{why:'tope',short:t('Tope alcanzado'),text:t`Ya tienes ${rules.max} unidades en venta, que es el máximo. Retira una o espera a que se venda.`}:null;
  }
  // Comprar, vender e intercambiar con otros jugadores piden nivel y unos días de cuenta (decisión 0157): qué falta, o ''
  // si ya se puede.
  const lowLevel=()=>{
    if(!board)return '';
    const {level,days}=board.rules,wait=board.wait||0;
    if(board.level<level)return wait?t`Podrás comprar, vender e intercambiar con otros jugadores cuando tengas el <b>nivel ${level}</b> (tienes el ${board.level}) y tu cuenta ${days} días (${wait===1?t('te falta 1'):t`te faltan ${wait}`}).`
      :t`Podrás comprar, vender e intercambiar con otros jugadores a partir del <b>nivel ${level}</b>. Ahora tienes el ${board.level}: sigue jugando para subir.`;
    return wait?t`Podrás comprar, vender e intercambiar con otros jugadores <b>en ${plural(wait,t('1 día'),t`${int(wait)} días`)}</b>: tu cuenta tiene que tener ${days}.`:'';
  };
  const levelBanner=()=>lowLevel()?`<p class="mk-banner calm">${icon('candado')}<span>${lowLevel()}</span></p>`:'';
  // Lo que queda de un artículo por comprar nuevo en el armario: edition = sus datos (precio y nivel), fresh = cuántas
  // unidades no tienen dueño todavía, owned = el jugador ya tiene alguna y can = podría comprar una nueva (tiene el nivel
  // y la cuenta comprobada). Cada cuenta puede comprar una sola nueva: si ya lo hizo lo sabe el servidor, no el
  // mercado, así que a quien ya tiene una unidad no se le propone como lo más barato (se le explica).
  const newOf=id=>{const one=statOf(id),edition=piece(id)?.edition,fresh=one?one.total-one.minted:0,owned=board.units.some(unit=>unit.edition===id);return {edition,fresh,owned,can:fresh>0&&!!edition&&board.verified&&board.level>=edition.level&&!owned}};

  // ---------- Avisos: lo que ha pasado desde la última visita (ventas, subastas ganadas, pujas superadas…).
  // Se guardan en el navegador hasta que el jugador los quita: el servidor solo los da una vez. Las pujas que llegan a
  // una subasta propia las nota el navegador al comparar el tablón con el anterior (SEEN = cuántas pujas tenía cada una).
  // Y lo mismo las subastas en las que al jugador le han superado (OUT = las que ya se sabían): así se le avisa al entrar
  // aunque el aviso del servidor se diera en otro navegador. MOVED = los anuncios que se retiraron solo para cambiarles
  // el precio (no se enseñan como retirados).
  const INBOX='casi-casi:mercado:avisos',INTRO='casi-casi:mercado:intro',SEEN='casi-casi:mercado:pujas',OUT='casi-casi:mercado:superadas',FORMS='casi-casi:mercado:ventas',MOVED='casi-casi:mercado:reprecios';
  let inbox=(()=>{const list=kept(INBOX,[]);return Array.isArray(list)?list.filter(note=>note&&typeof note.kind==='string'&&typeof note.edition==='string').slice(0,10):[]})();
  let seenBids=(()=>{const map=kept(SEEN,null);return map&&typeof map==='object'&&!Array.isArray(map)?map:null})();
  let seenOut=(()=>{const list=kept(OUT,[]);return new Set(Array.isArray(list)?list:[])})();
  const moved=()=>{const list=kept(MOVED,[]);return Array.isArray(list)?list.filter(Number.isInteger):[]};
  const saveInbox=()=>store(INBOX,JSON.stringify(inbox));
  // waiting = los avisos que han llegado con el mercado a la vista. No se meten en la página en ese momento, para que
  // nada se mueva bajo el dedo: se dicen con un mensaje, se ofrecen en el botón «N novedades» y entran al cambiar de sitio.
  const waiting=new Set();
  function collect(data,live){
    const found=data.notices,counts={},passed=new Map();
    // De cada subasta en la que le han superado, un solo aviso: el de su puja más alta.
    for(const one of found.outbid){const known=passed.get(one.listing);if(!known||one.amount>known.amount)passed.set(one.listing,one)}
    // Las que el servidor no cuenta aquí porque ya las contó en otro navegador (o se borraron los datos de este).
    const behind=data.bids.filter(one=>!one.winning);
    for(const one of behind)if(!seenOut.has(one.id)&&!passed.has(one.id)&&!inbox.some(note=>note.kind==='superado'&&note.listing===one.id))passed.set(one.id,{listing:one.id,edition:one.edition,serial:one.serial,amount:one.amount});
    seenOut=new Set(behind.map(one=>one.id));store(OUT,JSON.stringify([...seenOut]));
    const fresh=[...found.sold.map(one=>({kind:'vendido',...one})),...found.won.map(one=>({kind:one.by==='orden'?'oferta':'ganado',...one})),...[...passed.values()].map(one=>({kind:'superado',...one})),...found.expired.map(one=>({kind:'caducado',...one}))];
    for(const one of data.mine){
      if(one.status!=='activo'||one.startBid==null)continue;
      counts[one.id]=one.bids;
      if(seenBids&&one.bids>(seenBids[one.id]??0)&&one.topBid)fresh.push({kind:'pujada',listing:one.id,edition:one.edition,serial:one.serial,price:one.topBid});
    }
    seenBids=counts;store(SEEN,JSON.stringify(counts));
    // De cada subasta (propia o ajena) solo se guarda el último aviso, y ninguna puja de las que ya no están abiertas.
    const bidOn=new Set(fresh.filter(note=>note.kind==='pujada').map(note=>note.listing)),before=inbox.length;
    inbox=inbox.filter(note=>note.kind==='superado'?!passed.has(note.listing):note.kind!=='pujada'||(note.listing in counts&&!bidOn.has(note.listing)));
    if(fresh.length)inbox=[...fresh,...inbox].slice(0,10);
    for(const note of waiting)if(!inbox.includes(note))waiting.delete(note); // lo sustituido tampoco sigue esperando
    if(fresh.length||inbox.length!==before)saveInbox();
    // Si se están leyendo las novedades y llega otra de la misma subasta (una puja más), se cambia en la hoja abierta:
    // no vuelve a quedarse esperando.
    if(live)for(const note of fresh){
      const at=sheet?.type==='news'&&note.listing!=null?sheet.notes.findIndex(one=>one.kind===note.kind&&one.listing===note.listing):-1;
      if(at>=0)sheet.notes[at]=note;else waiting.add(note);
    }
    return fresh;
  }
  // El mismo aviso en una frase, para el mensaje emergente cuando llega con el mercado abierto.
  const newsText=note=>{
    const what=unitName(note.edition,note.serial);
    return {vendido:t`¡Vendida! ${what} por ${int(note.price)}\u00a0≈: recibes ${int(note.price-note.fee)}\u00a0≈.`,ganado:t`¡Has ganado la subasta de ${what}!`,oferta:t`Han aceptado tu oferta: ${what} es tuya.`,superado:t`Te han superado en la subasta de ${what}. ${note.amount?t`Tus ${int(note.amount)}\u00a0≈ han vuelto a tu saldo.`:t('Tus faradios han vuelto a tu saldo.')}`,caducado:t`Tu subasta de ${what} terminó sin pujas.`,pujada:t`Han pujado ${int(note.price)}\u00a0≈ por tu ${what}.`}[note.kind]||t('Tienes una novedad en el mercado.');
  };
  // Cada aviso sale donde viene a cuento. En Comprar, que es por donde se entra, todos menos las pujas que recibe una
  // subasta propia (son cosa de Vender, que las señala con su contador en coral); en Vender, los de lo que se vende; en
  // Pujas y ofertas, los de lo que se compra; y en la ficha de un artículo, los suyos.
  const SCOPE={vendido:'vender',caducado:'vender',pujada:'vender',ganado:'pujas',oferta:'pujas',superado:'pujas'};
  const scoped=()=>inbox.map((note,i)=>[note,i]).filter(([note])=>{
    if(waiting.has(note))return false;
    if(item)return note.edition===item&&note.kind!=='pujada';
    if(tab==='comprar')return note.kind!=='pujada';
    // En «Pujas y ofertas», la subasta en la que te han superado ya sale en la lista con su botón: el aviso sobraría.
    return SCOPE[note.kind]===tab&&!(tab==='pujas'&&note.kind==='superado'&&board.bids.some(one=>one.id===note.listing));
  });
  // Un aviso, listo para pintar: [tono, texto, botón].
  function noteLine(note){
    const what=`<b>${unitName(note.edition,note.serial)}</b>`,closet=`<button type="button" class="mk-btn small" data-armario="${note.edition}">${t`Verla en mi armario`}</button>`;
    if(note.kind==='vendido')return ['ok',t`Has vendido ${what} por ${coins(note.price)}. Recibes ${coins(note.price-note.fee)}.`,''];
    if(note.kind==='ganado')return ['ok',t`¡Has ganado la subasta de ${what} por ${coins(note.price)}! Ya está en tu armario.`,closet];
    if(note.kind==='oferta')return ['ok',t`Han aceptado tu oferta: ${what} es tuya por ${coins(note.price)}. Ya está en tu armario.`,closet];
    if(note.kind==='pujada'){const top=board.mine.find(one=>one.id===note.listing)?.topBid||note.price;return ['ok',t`Han pujado ${coins(top)} por tu ${what}. Si acaba así, recibes ${coins(netOf(top))}.`,'']}
    if(note.kind==='caducado'){
      const free=board.units.some(unit=>unit.edition===note.edition&&unit.serial===note.serial&&!unit.listing);
      return ['warn',t`Tu subasta de ${what} terminó sin pujas. Vuelve a estar en tu armario.`,free&&!sellBlock()?`<button type="button" class="mk-btn small" data-sell="${note.edition}:${note.serial}">${t`Volver a vender`}</button>`:''];
    }
    const open=board.listings.find(one=>one.id===note.listing&&isAuction(one)),back=note.amount?t`Tus ${coins(note.amount)} han vuelto a tu saldo.`:t('Tus faradios han vuelto a tu saldo.');
    return !open?['warn',t`La subasta de ${what} ha terminado y no te la has llevado. ${back}`,'']
      :open.winning?['ok',t`Te superaron en la subasta de ${what}, pero vuelves a ir ganando.`,'']
      :['warn',t`Te han superado en la subasta de ${what}. ${back}`,`<button type="button" class="mk-btn small primary" data-bid="${open.id}">${t`Pujar más`}</button>`];
  }
  function notices(){
    const list=scoped();if(!list.length)return '';
    const shown=more.avisos?list:list.slice(0,2);
    return `<section class="mk-news" aria-label="${t`Novedades`}"><ul class="mk-inbox" role="list" data-list="avisos">${shown.map(([note,i])=>{const [tone,html,action]=noteLine(note);return `<li class="${tone}">${icon(tone==='ok'?'ok':'aviso')}<p>${html}</p>${action}<button type="button" class="mk-x" data-dismiss="${i}" aria-label="${t`Quitar este aviso`}"><i class="icon-x" aria-hidden="true"></i></button></li>`}).join('')}</ul>
${list.length>1?`<p class="mk-news-foot">${list.length>shown.length?`<button type="button" class="mk-link" data-more="avisos">${plural(list.length-shown.length,t('Ver 1 aviso más'),t`Ver ${int(list.length-shown.length)} avisos más`)}</button>`:''}<button type="button" class="mk-link" data-dismiss="all">${t`Quitar todos`}</button></p>`:''}</section>`;
  }
  // El botón flotante «N novedades»: enseña que hay avisos esperando sin empujar la página. Va abajo y en el centro,
  // donde no tapa títulos ni botones (market.css sube los mensajes emergentes mientras está a la vista).
  function drawFresh(){
    const count=waiting.size,show=count>0&&!shell.hidden&&!!board;
    freshBox.hidden=!show;document.body.classList.toggle('market-news',show);
    if(show)freshBox.innerHTML=`${icon('rayo')}${count===1?t('1 novedad · Ver'):t`${count} novedades · Ver`}`;
  }
  function settle(){if(waiting.size){waiting.clear();drawFresh()}}

  // ---------- Filas y tarjetas
  // Una unidad en venta: qué es, cuánto cuesta, cuánto le queda si es subasta y el botón que toca.
  // view = cómo se mira la lista (ver asBuy); seen = es la unidad por la que el jugador llegó a la ficha.
  function row(listing,{named=true,best=false,view='todo',seen=false}={}){
    const auction=isAuction(listing),fixed=listing.buyNow!=null,buy=asBuy(listing,view),label=esc(unitName(listing.edition,listing.serial));
    // out = el jugador pujó en esta subasta y otro le ha superado.
    const out=auction&&!listing.mine&&!listing.winning&&board.bids.some(one=>one.id===listing.id);
    const tags=[listing.mine?tag(t`Tu ${ANUNCIO}`,'mine'):'',listing.winning?tag(t('Vas ganando'),'win'):'',out?tag(t('Te han superado'),'out'):'',seen?tag(t('La que mirabas'),'mine'):'',best?tag(t('Más barata'),'best'):'',listing.serial<=LOW?LOWTAG:''].join('');
    const who=`<span class="mk-thumb">${art(listing.edition)}</span><span class="mk-row-text">${named?`<b>${nameOf(listing.edition)}</b><small>${numbered(listing.serial,listing.edition)}</small>`:`<b>${numbered(listing.serial,listing.edition)}</b>`}${tags?`<span class="mk-tags">${tags}</span>`:''}</span>`;
    // short = lo que le falta al jugador para comprarla o para la puja mínima (0 si le llega, si es suya o si ya gana).
    const short=listing.mine?0:Math.max(0,buy?listing.buyNow-reachOf(listing):listing.winning?0:listing.minBid-have());
    const cost=`<small>${buy?t('Comprar ya'):listing.topBid?t('Puja actual'):t('Precio inicial')}</small><b>${coins(buy?listing.buyNow:listing.topBid||listing.startBid)}</b>${short?`<small class="mk-short">${t`Te faltan ${coins(short)}`}</small>`:''}`;
    const going=auction?`${clock(listing.endsAt,listing.id)}<span>${buy?listing.topBid?t`También en subasta: van por ${coins(listing.topBid)}`:t`También en subasta: desde ${coins(listing.startBid)}`:listing.bids?plural(listing.bids,t('1 puja'),t`${int(listing.bids)} pujas`):t('Sin pujas todavía')}</span>`:'';
    // Lo que le importa al vendedor de su anuncio: el «Comprar ya» que puso y cuánto recibiría.
    const yours=!listing.mine?'':`${auction&&fixed&&!buy?`<span>${t`Comprar ya: ${coins(listing.buyNow)}`}</span>`:''}<span>${!auction?t`Si se vende, recibes ${coins(netOf(listing.buyNow))}`:listing.topBid?t`Si acaba así, recibes ${coins(netOf(listing.topBid))}`:t('Si nadie puja, vuelve a tu armario')}</span>`;
    const primary=short?'':' primary',bid=`<button type="button" class="mk-btn${buy?'':primary}" data-bid="${listing.id}" aria-label="${t`Pujar por ${label}`}">${out?t('Pujar más'):t('Pujar')}</button>`;
    // Retirar pide una segunda pulsación: los dos botones del anuncio pasan a ser «No» y «Sí, retirar».
    const actions=listing.mine?(listing.bids?`<small class="mk-hint">${t`Con pujas ya no se puede retirar`}</small>`
      :asking==='unlist:'+listing.id?`<button type="button" class="mk-btn" data-unask="${listing.id}">${t`No`}</button><button type="button" class="mk-btn primary" data-unlist="${listing.id}" aria-label="${t`Sí, retirar de la venta ${label}`}">${t`Sí, retirar`}</button>`
      :`${auction||board.wait?'':`<button type="button" class="mk-btn" data-reprice="${listing.id}" aria-label="${t`Cambiar el precio de ${label}`}">${t`Cambiar precio`}</button>`}<button type="button" class="mk-btn" data-unlist="${listing.id}" aria-label="${t`Retirar de la venta ${label}`}">${t`Retirar`}</button>`)
      :buy?`${auction&&view!=='compra'&&!listing.winning?bid:''}<button type="button" class="mk-btn${primary}" data-buy="${listing.id}" aria-label="${t`Comprar ${label} por ${int(listing.buyNow)} faradios`}">${t`Comprar`}</button>`
      :`${fixed?`<button type="button" class="mk-btn" data-buy="${listing.id}" aria-label="${t`Comprar ya ${label} por ${int(listing.buyNow)} faradios`}">${t`Comprar ya · ${coins(listing.buyNow)}`}</button>`:''}${listing.winning?'':bid}`;
    const two=(actions.match(/<button/g)||[]).length>1,meta=going+yours;
    // is-note = en vez de botones lleva una frase (un anuncio propio con pujas): en el móvil va debajo, a todo el ancho.
    return `<li class="mk-row${two?' is-two':''}${meta?'':' is-plain'}${listing.mine&&listing.bids?' is-note':''}${listing.winning?' is-win':out?' is-out':''}${seen?' is-focus':''}" data-unit="${listing.edition}:${listing.serial}" tabindex="-1">${named?`<button type="button" class="mk-row-main" data-item="${listing.edition}" data-serial="${listing.serial}">${who}</button>`:`<div class="mk-row-main">${who}</div>`}<div class="mk-row-meta">${meta}</div><div class="mk-row-price">${cost}</div><div class="mk-row-actions">${actions}</div></li>`;
  }
  // Un artículo de colección: imagen, nombre, desde cuánto y cuántas hay en venta. Lo demás va en su ficha.
  function card(one){
    const wished=board.wishes.includes(one.id),offers=offersOf(one.id),best=cheapest(one.id),bids=offers.filter(listing=>isAuction(listing)&&!listing.mine);
    const price=best?t`<small>Comprar ya desde</small> ${coins(best.buyNow)}`:bids.length?t`<small>Solo en subasta, desde</small> ${coins(Math.min(...bids.map(listing=>listing.minBid)))}`:`<small>${offers.length?t('Ahora solo la vendes tú'):t('Nadie la vende ahora')}</small>`;
    // Las subastas van dentro de la cuenta de lo que hay en venta, no aparte: se dice así para que nadie las sume.
    const sale=one.onSale?`${plural(one.onSale,t('1 unidad en venta'),t`${int(one.onSale)} unidades en venta`)}${!one.auctions?'':one.auctions===one.onSale?(one.onSale===1?t(', en subasta'):t(', todas en subasta')):one.auctions===1?t(' · 1 de ellas, en subasta'):t` · ${int(one.auctions)} de ellas, en subasta`}`:t`${int(one.total)} unidades numeradas`;
    return `<li class="mk-card"><button type="button" class="mk-card-main" data-item="${one.id}"><span class="mk-card-art">${art(one.id)}</span><span class="mk-card-body"><span class="mk-ltd">${t`De colección`}</span><b>${nameOf(one.id)}</b><span class="mk-card-price">${price}</span><small>${sale}</small></span></button>
<button type="button" class="mk-heart" aria-pressed="${wished}" data-wish="${one.id}" aria-label="${wished?t('Quitar de mis deseados'):t('Añadir a mis deseados')}: ${nameOf(one.id)}" title="${wished?t('En tus deseados: quitar'):t('Añadir a mis deseados')}">${icon('corazon')}</button></li>`;
  }
  const plain=text=>String(text).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  // Lo que se busca, en trozos: las palabras tienen que estar en el nombre; las cifras son números de serie.
  function terms(){
    const parts=plain(filter.q).replace(INGLES?/\b(?:number|num|no|n)\b\s*[.º°ª]*\s*(?=\d)/g:/\b(?:numero|num|n)\b\s*[.º°ª]*\s*(?=\d)/g,' ').split(/[^a-z0-9]+/).filter(Boolean);
    return {words:parts.filter(part=>/\D/.test(part)),nums:parts.filter(part=>/^\d+$/.test(part)).map(part=>String(Number(part)))};
  }
  // Lo que hay en venta con los filtros puestos, en una vista. Si se busca un número y no está en venta, se dan los
  // cinco números más cercanos (near), del más cercano al más lejano, y se avisa.
  function matching(view=kindNow()){
    const {words,nums}=terms();
    const base=board.listings.filter(listing=>(view==='todo'||(view==='compra'?listing.buyNow!=null:isAuction(listing)))&&(!filter.wished||board.wishes.includes(listing.edition))
      &&(!filter.reach||(!listing.mine&&(listing.winning||costOf(listing,view)<=reachOf(listing))))&&words.every(word=>plain(nameOf(listing.edition)).includes(word)));
    const exact=nums.length?base.filter(listing=>nums.includes(String(listing.serial))):base;
    const by={barato:(a,b)=>shownPrice(a,view)-shownPrice(b,view),caro:(a,b)=>shownPrice(b,view)-shownPrice(a,view),tiempo:(a,b)=>(a.endsAt??Infinity)-(b.endsAt??Infinity),pujas:(a,b)=>b.bids-a.bids,nuevo:(a,b)=>b.id-a.id,serie:(a,b)=>a.serial-b.serial}[filter.sort]||(()=>0);
    if(exact.length||!nums.length)return {list:exact.sort((a,b)=>by(a,b)||a.id-b.id),near:false,nums,view};
    const far=listing=>Math.min(...nums.map(num=>Math.abs(listing.serial-Number(num))));
    return {list:base.sort((a,b)=>far(a)-far(b)||a.serial-b.serial||a.id-b.id).slice(0,5),near:base.length>0,nums,view};
  }
  // Cuántos resultados hay de verdad: los números cercanos que se proponen cuando el buscado no está no cuentan.
  const tally=found=>found.near?0:found.list.length;
  function results(found){
    const {list,near,nums,view}=found,q=filter.q.trim(),narrowed=!!q||filter.wished||filter.reach;
    // Lo mismo en la otra forma de compra: para no decir «no hay nada» de lo que sí está, pero en subasta (o al revés).
    const flip=view==='compra'?'subasta':view==='subasta'?'compra':'',there=flip?tally(matching(flip)):0;
    const jump=there?`<button type="button" class="mk-btn small${list.length?'':' primary'}" data-kind="${flip}">${view==='compra'?(there===1?t('Ver la subasta'):t`Ver las ${int(there)} subastas`):there===1?t('Ver la que hay con «Comprar ya»'):t`Ver las ${int(there)} con «Comprar ya»`}</button>`:'';
    if(!list.length){
      const why=q?(view==='subasta'?t`No hay ninguna subasta que coincida con «${esc(q)}»`:view==='compra'?t`No hay nada con «Comprar ya» que coincida con «${esc(q)}»`:t`No hay nada en venta que coincida con «${esc(q)}»`):filter.reach?t('No hay nada a tu alcance ahora mismo'):filter.wished?t('Ninguno de tus deseados está en venta ahora'):view==='subasta'?t('No hay ninguna subasta abierta ahora'):view==='compra'?t('No hay nada con «Comprar ya» ahora'):t('Ahora mismo nadie vende nada');
      const but=!there?'':view==='compra'?(there===1?t(', pero sí una subasta'):t`, pero sí ${int(there)} subastas`):there===1?t(', pero sí una unidad con «Comprar ya»'):t`, pero sí ${int(there)} unidades con «Comprar ya»`;
      const tip=there?'':filter.reach&&!q?t(' Puedes hacer una oferta más baja en la ficha de un artículo y esperar a que un vendedor acepte.'):!narrowed&&view==='todo'?t(' ¿Tienes un artículo de colección? Estrena tú la lista.'):'';
      return `<div class="mk-empty"><p>${why}${but}.${tip}</p><div class="mk-actions center">${jump}${narrowed?`<button type="button" class="mk-btn small" data-reset>${t`Quitar filtros`}</button>`:''}</div></div>`;
    }
    const best=new Set(board.stats.editions.map(one=>cheapest(one.id)?.id));
    const seeing=narrowed?`<p class="mk-filters">${t`Viendo solo ${[q?t`lo que coincide con <b>«${esc(q)}»</b>`:'',filter.wished?t('<b>tus deseados</b>'):'',filter.reach?t`<b>lo que te llega</b> con tus ${coins(have())}`:''].filter(Boolean).join(', ')}. `}<button type="button" class="mk-link" data-reset>${t`Quitar filtros`}</button></p>`:'';
    const alone=nums.length===1,num=esc(nums[0]);
    const note=!near?'':there?`<div class="mk-note with-btn"><p>${view==='compra'?(alone?t`La n.º ${num} no está con «Comprar ya», pero sí en subasta.`:t('Esos números no están con «Comprar ya», pero sí en subasta.')):alone?t`La n.º ${num} no está en subasta, pero sí con «Comprar ya».`:t('Esos números no están en subasta, pero sí con «Comprar ya».')}${t` Debajo, las de número más cercano.`}</p>${jump}</div>`
      :`<p class="mk-note">${alone?t`La n.º ${num} no está en venta ahora.`:t('Esos números no están en venta ahora.')}${t` Estas son las de número más cercano:`}</p>`;
    return `${seeing}${note}<ul class="mk-rows" data-list="lista">${list.slice(0,limit).map(listing=>row(listing,{best:best.has(listing.id),view})).join('')}</ul>${list.length>limit?`<button type="button" class="mk-link center" data-more="lista">${t`Ver más (${list.length-limit})`}</button>`:''}`;
  }
  // Para los lectores de pantalla: cuántos resultados quedan después de buscar o de filtrar. Se dice con un poco de
  // retraso, cuando se deja de escribir.
  let telling=0;
  function tell(found=matching()){
    clearTimeout(telling);
    telling=setTimeout(()=>{const box=main.querySelector('#mk-status');if(box)box.textContent=found.near?t('Ningún resultado exacto: se enseñan los números más cercanos.'):found.list.length===1?t('1 resultado.'):t`${int(found.list.length)} resultados.`},500);
  }
  // Al buscar solo se repinta la lista (y sus cuentas): el campo conserva el foco y lo escrito.
  function paintResults(){
    const box=main.querySelector('#mk-results');if(!box||!board)return;
    const found=matching();box.innerHTML=results(found);
    const count=main.querySelector('#mk-count');if(count)count.textContent=int(tally(found));
    for(const button of main.querySelectorAll('.mk-seg [data-kind]')){const small=button.querySelector('small');if(small)small.textContent=int(tally(matching(button.dataset.kind)))}
    tell(found);
  }

  // ---------- Comprar
  // La bienvenida sale solo en la primera visita, y nunca a quien ya ha usado el mercado (tiene unidades, anuncios,
  // pujas u ofertas). greeted = se ha enseñado en esta visita: al salir del mercado se da por leída.
  let greeted=false;
  function intro(){
    if(stored(INTRO)||board.units.length||board.mine.length||board.bids.length||board.orders.length)return '';
    greeted=true;
    return `<section class="mk-intro" aria-label="${t`Cómo funciona el mercado`}"><h3>${t`¿Primera vez en el mercado?`}</h3><p>${t`Aquí los jugadores compran, venden e intercambian <b>artículos de colección</b>: ropa de edición limitada, con cada unidad numerada. Se paga con <span class="mk-coins">faradios ${COIN},</span> que se ganan jugando.`}</p>
<ol class="mk-ways"><li>${icon('comprar')}<span>${t`<b>Comprar ya</b> Pagas el precio y es tuya al momento.`}</span></li><li>${icon('pujas')}<span>${t`<b>Subasta</b> Pujas y, si nadie te supera cuando acabe el tiempo, te la llevas.`}</span></li><li>${icon('oferta')}<span>${t`<b>Oferta</b> Dices cuánto pagarías y esperas a que un vendedor acepte.`}</span></li></ol>
<div class="mk-intro-actions"><button type="button" class="mk-btn primary" data-intro-ok>${t`Entendido`}</button><button type="button" class="mk-btn" data-help="intro">${t`Saber más`}</button></div></section>`;
  }
  const tools=found=>`<div class="mk-tools"><label class="mk-search">${icon('lupa')}<input type="search" data-q value="${esc(filter.q)}" placeholder="${t`Buscar por nombre o número`}" aria-label="${t`Buscar entre lo que hay en venta, por nombre o por número`}" autocomplete="off" enterkeyhint="search"></label>
<div class="mk-seg" role="group" aria-label="${t`Forma de compra`}">${KINDS.map(([id,label])=>`<button type="button" aria-pressed="${found.view===id}" data-kind="${id}">${label}${id==='todo'?'':` <small>${int(tally(id===found.view?found:matching(id)))}</small>`}</button>`).join('')}</div>
${board.wishes.length?`<button type="button" class="mk-chip" aria-pressed="${filter.wished}" data-wished>${icon('corazon')}${t`Mis deseados`}</button>`:''}<button type="button" class="mk-chip" aria-pressed="${filter.reach}" data-reach title="${t`Solo lo que puedes pagar con tu saldo`}">${t`A mi alcance`}</button></div>`;
  const sorter=()=>`<label class="mk-select" title="${t`Ordenar`}">${icon('orden')}<span class="sr-only">${t`Ordenar`}</span><select data-sort>${SORTS.map(([id,label])=>`<option value="${id}"${filter.sort===id?' selected':''}>${label}</option>`).join('')}</select></label>`;
  function lastSales(){
    if(!board.sales.length)return '';
    const list=board.sales.slice(0,more.ventas?40:5);
    return `<section class="mk-sec"><header class="mk-head"><h3>${t`Últimas ventas`}</h3><p>${t`Lo que se ha pagado de verdad: sirve para saber qué precio es razonable.`}</p></header>
<ul class="mk-lines" data-list="ventas">${list.map(sale=>`<li><button type="button" class="mk-line as-btn" data-item="${sale.edition}"><span><b>${nameOf(sale.edition)}</b> <small>${t`n.º ${sale.serial}`}</small></span><span class="mk-line-end"><b>${coins(sale.price)}</b><small>${HOW[sale.by]||t('Venta')} · ${ago(sale.at)}</small></span></button></li>`).join('')}</ul>${board.sales.length>list.length?`<button type="button" class="mk-link center" data-more="ventas">${t`Ver más ventas`}</button>`:''}</section>`;
  }
  function buyTab(){
    const editions=board.stats.editions,found=matching();
    return `${intro()}${levelBanner()}<section class="mk-sec"><header class="mk-head"><h3>${t`Artículos de colección`}</h3><p>${t`Ropa de edición limitada: cada unidad lleva su número. Es lo único que se compra y se vende entre jugadores.`}</p></header>
${editions.length?`<ul class="mk-cards">${editions.map(card).join('')}</ul>`:`<p class="mk-empty">${t`Todavía no ha salido ningún artículo de colección.`}</p>`}</section>
<section class="mk-sec" id="mk-onsale"><header class="mk-head"><h3>${t`En venta ahora `}<small id="mk-count">${int(tally(found))}</small></h3>${sorter()}</header>${tools(found)}<p class="sr-only" id="mk-status" role="status"></p><div id="mk-results">${results(found)}</div></section>${lastSales()}`;
  }

  // ---------- Ficha de un artículo
  // Gráfica de ventas: línea con área, el máximo y el mínimo en el eje y la primera y la última fecha. En horizontal va
  // el tiempo: dos ventas seguidas quedan juntas y unos días sin ventas se ven como un hueco.
  function chart(history){
    if(history.length<2)return `<p class="mk-empty">${history.length?t('Solo se ha vendido una vez: con la siguiente venta empezará la gráfica.'):t('Todavía no se ha vendido ninguna. La primera venta estrenará la gráfica.')}</p>`;
    const prices=history.map(point=>point.price),low=Math.min(...prices),high=Math.max(...prices),span=high-low||1,W=600,H=170,pad=10;
    const first=history[0].at,range=history.at(-1).at-first,when=range<2*86400000?hourOf:dateOf;
    const x=(point,i)=>pad+(range>0?(point.at-first)/range:i/(history.length-1))*(W-2*pad),y=value=>high===low?H/2:H-pad-(value-low)/span*(H-2*pad);
    const points=history.map((point,i)=>`${x(point,i).toFixed(1)},${y(point.price).toFixed(1)}`);
    return `<figure class="mk-chart"><div class="mk-chart-y" aria-hidden="true"><span>${int(high)} ≈</span><span>${int(low)} ≈</span></div>
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${t`Precio de las últimas ${history.length} ventas: de ${int(low)} a ${int(high)} faradios. La última, ${int(prices.at(-1))}.`}">
<path class="mk-chart-area" d="M${points[0]} L${points.join(' L')} L${(W-pad).toFixed(1)},${H} L${pad.toFixed(1)},${H} Z"/><polyline class="mk-chart-line" points="${points.join(' ')}"/>
${history.map((point,i)=>`<circle cx="${x(point,i).toFixed(1)}" cy="${y(point.price).toFixed(1)}" r="3"><title>${int(point.price)} ≈ · ${hourOf(point.at)}</title></circle>`).join('')}</svg>
<figcaption><span>${when(first)}</span><span>${t`Precio de las últimas ${history.length} ventas`}</span><span>${when(history.at(-1).at)}</span></figcaption></figure>`;
  }
  // Ofertas de compradores por un artículo (decisión 0078): lo que ofrecen ahora, las del jugador y cómo hacer una.
  function offersPanel(edition){
    const one=statOf(edition),mine=board.orders.filter(order=>order.edition===edition);
    return `<section class="mk-sec"><header class="mk-head"><h3>${t`Ofertas de compradores `}<small>${one.orders}</small></h3><p>${t`Una oferta dice «pago hasta tanto por cualquier unidad». Si un vendedor la acepta, la venta se hace al momento.`}</p></header>
${mine.length?`<ul class="mk-lines">${mine.map(order=>`<li class="mk-line"><span class="mk-stack"><b>${t`Tu oferta: ${coins(order.price)}`}</b><small>${t`hecha ${ago(order.at)} · apartados de tu saldo`}</small></span><button type="button" class="mk-btn small" data-cancel-order="${order.id}" aria-label="${t`Cancelar tu oferta de ${int(order.price)} faradios`}">${t`Cancelar`}</button></li>`).join('')}</ul>`:''}
<div class="mk-panel">${one.book.length?`<ul class="mk-book" aria-label="${t`Lo que ofrecen ahora`}">${one.book.map((level,i)=>{const own=mine.some(order=>order.price===level.price);return `<li${i?'':' class="top"'}><b>${coins(level.price)}</b><span>${own&&level.count===1?t('La tuya'):`${plural(level.count,t('1 oferta'),t`${int(level.count)} ofertas`)}${own?t(', una es tuya'):''}`}${i?'':t(' · la más alta')}</span></li>`}).join('')}</ul>`:`<p class="mk-quiet">${t`Todavía nadie ha hecho una oferta por este artículo.`}</p>`}
<button type="button" class="mk-btn" data-offer="${edition}">${t`Hacer una oferta`}</button></div></section>`;
  }
  function pricesPanel(one){
    const edition=piece(one.id)?.edition,fresh=one.total-one.minted,best=cheapest(one.id);
    const sorted=one.history.map(point=>point.price).sort((a,b)=>a-b),half=sorted.length>>1,median=sorted.length%2?sorted[half]:Math.round((sorted[half-1]+sorted[half])/2);
    const lowSale=board.sales.find(sale=>sale.edition===one.id&&sale.serial<=LOW);
    const stat=(label,value,note)=>`<div class="mk-stat"><small>${label}</small><b>${value}</b>${note?`<span>${note}</span>`:''}</div>`;
    const fact=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
    return `<section class="mk-sec"><header class="mk-head"><h3>${t`Precios`}</h3><p>${t`Lo que se ha pagado de verdad por este artículo.`}</p></header>
<div class="mk-stats">${stat(t('Última venta'),one.last!=null?coins(one.last):'—',change(one.change))}${stat(t('Precio medio'),one.avg7!=null?coins(one.avg7):'—',t('últimos 7 días'))}${stat(t('Ventas'),int(one.sales7),t('últimos 7 días'))}</div>
<div class="mk-panel">${chart(one.history)}
<details class="mk-fold" data-fold="datos"${folds.datos?' open':''}><summary>${t`Más datos`}</summary><dl class="mk-facts">${sorted.length>2?fact(t`Precio habitual (mediana de las últimas ${sorted.length} ventas)`,coins(median)):''}${fact(t('Precio más alto pagado'),one.high!=null?coins(one.high):'—')}${fact(t('Precio más bajo pagado'),one.low!=null?coins(one.low):'—')}
${lowSale?fact(t`Último número bajo vendido (n.º ${lowSale.serial})`,coins(lowSale.price)):''}${best&&one.topOrder!=null?fact(t('De la más barata en venta a la oferta más alta'),coins(Math.max(0,best.buyNow-one.topOrder))):''}${fact(t('Ventas en las últimas 24 horas'),int(one.sales24))}${fact(t('Ventas en total'),int(one.sales))}${fact(t('Faradios movidos en 7 días'),coins(one.volume7))}
${fact(t('Unidades en circulación'),t`${int(one.minted)} de ${int(one.total)}`)}${fact(t('Jugadores que las tienen (hay quien tiene varias)'),int(one.owners))}${fact(t('En listas de deseados'),int(one.wishes))}${edition?fact(t('Precio de una nueva en el armario'),coins(edition.price)):''}${fact(t('Nuevas que quedan en el armario'),fresh>0?int(fresh):t('Agotada'))}</dl></details></div></section>`;
  }
  function itemPage(){
    const one=statOf(item);if(!one){item='';focus=0;return PAGES[tab]()}
    // Primero lo que se puede comprar ya, de más barato a más caro; después, lo que solo está en subasta.
    const offers=offersOf(item).sort((a,b)=>(b.serial===focus)-(a.serial===focus)||(a.buyNow==null)-(b.buyNow==null)||shownPrice(a,'todo')-shownPrice(b,'todo')||a.id-b.id);
    const best=cheapest(item),auctions=offers.filter(listing=>isAuction(listing)&&!listing.mine);
    const units=board.units.filter(unit=>unit.edition===item).sort((a,b)=>a.serial-b.serial),wished=board.wishes.includes(item),edition=piece(item)?.edition,fresh=one.total-one.minted,block=sellBlock(),top=board.sellNow?.[item]||0;
    const listingOf=unit=>unit.listing?board.listings.find(listing=>listing.id===unit.listing):null;
    // Lo que el jugador ya tiene de este artículo va lo primero: cómo está cada unidad y qué puede hacer con ella.
    const own=units.map(unit=>{
      const listing=listingOf(unit),name=esc(unitName(unit.edition,unit.serial));
      const state=listing?(isAuction(listing)?t`en subasta, ${listing.topBid?t`van por ${coins(listing.topBid)}`:t('sin pujas todavía')}${listing.buyNow!=null?t` · Comprar ya: ${coins(listing.buyNow)}`:''}`:t`en venta por ${coins(listing.buyNow)}`):unit.listing?t('en venta'):t('en tu armario');
      // La que está en el armario se puede ir a ver (y a ponérsela); la que está en venta, cambiarla o retirarla.
      const action=listing?(listing.bids?''
          :asking==='unlist:'+listing.id?`<button type="button" class="mk-btn small" data-unask="${listing.id}">${t`No`}</button><button type="button" class="mk-btn small primary" data-unlist="${listing.id}" aria-label="${t`Sí, retirar de la venta ${name}`}">${t`Sí, retirar`}</button>`
          :`${isAuction(listing)||board.wait?'':`<button type="button" class="mk-btn small" data-reprice="${listing.id}" aria-label="${t`Cambiar el precio de ${name}`}">${t`Cambiar precio`}</button>`}<button type="button" class="mk-btn small" data-unlist="${listing.id}" aria-label="${t`Retirar de la venta ${name}`}">${t`Retirar`}</button>`)
        :unit.listing?'':`<button type="button" class="mk-btn small" data-armario="${unit.edition}" aria-label="${t`Ver ${name} en mi armario`}">${t`Ver en mi armario`}</button>${block&&block.why!=='tope'?`<span class="mk-lock">${icon('candado')}${block.short}</span>`:`<button type="button" class="mk-btn small" data-sell="${unit.edition}:${unit.serial}" aria-label="${t`Vender ${name}`}">${t`Vender`}</button>`}`;
      return `<li class="mk-own" data-unit="${unit.edition}:${unit.serial}" tabindex="-1">${icon('ok')}<span>${t`Tienes la <b>n.º ${unit.serial}</b>${unit.serial<=LOW?t` (número bajo: del 1 al ${LOW})`:''}: ${state}`}</span>${action}</li>`;
    }).join('');
    // Si alguien ofrece por cualquier unidad, se le puede vender al momento la que esté libre (o en venta sin pujas).
    const ready=units.filter(unit=>!unit.listing||(listingOf(unit)&&!listingOf(unit).bids)).sort((a,b)=>!!a.listing-!!b.listing||b.serial-a.serial)[0];
    const accept=top&&ready&&(!block||block.why==='tope')?`<div class="mk-instant"><div><b>${t`Un comprador ofrece ${coins(top)}`}</b><p>${t`Es por cualquier unidad. Si aceptas con tu n.º ${ready.serial}, recibes ${coins(netOf(top))} ahora mismo.`}</p></div><button type="button" class="mk-btn small primary" data-sellnow="${ready.edition}:${ready.serial}">${t`Aceptar oferta`}</button></div>`:'';
    // Mientras queden nuevas en el armario y el jugador pueda comprarlas, suelen ser lo más barato: se dice lo primero.
    const canNew=fresh>0&&!!edition&&board.verified&&board.level>=edition.level&&!units.length,cheaperNew=canNew&&(!best||edition.price<best.buyNow);
    const short=best?Math.max(0,best.buyNow-reachOf(best)):0;
    const newBox=cheaperNew?`<div class="mk-buybox is-new"><p class="mk-buybox-label">${t`Nueva, en el armario`}</p><p class="mk-buybox-price">${coins(edition.price)}</p><p class="mk-buybox-sub">${t`De las ${int(one.total)} unidades, ${int(fresh)} aún no tienen dueño. Es una por cuenta y te toca el siguiente número libre.`}</p><button type="button" class="mk-btn primary big" data-armario="${item}">${t`Conseguirla en el armario`}</button>${have()<edition.price?`<p class="mk-buybox-note bad">${t`Te faltan ${coins(edition.price-have())}.`}</p>`:''}</div>`:'';
    const box=best?`<p class="mk-buybox-label">${cheaperNew?t('En el mercado, de otro jugador'):t('La más barata en venta')}</p><p class="mk-buybox-price">${coins(best.buyNow)}</p><p class="mk-buybox-sub">${numbered(best.serial,item)}${cheaperNew?t(' · aquí eliges el número'):''}</p>
<button type="button" class="mk-btn${cheaperNew||short?'':' primary'} big" data-buy="${best.id}">${t`Comprar ya`}</button>${short?`<p class="mk-buybox-note bad">${t`Te faltan ${coins(short)}. Puedes pujar en una subasta o hacer una oferta más baja.`}</p>`:''}`
      :auctions.length?`<p class="mk-buybox-label">${t`Ahora solo en subasta`}</p><p class="mk-buybox-price">${coins(Math.min(...auctions.map(listing=>listing.minBid)))}</p><p class="mk-buybox-sub">${t`es la puja más baja que puedes hacer`}</p><button type="button" class="mk-btn${cheaperNew?'':' primary'} big" data-jump="mk-onsale">${auctions.length===1?t('Ver la subasta'):t`Ver las ${auctions.length} subastas`}</button>`
      :`<p class="mk-buybox-label">${t`Nadie la vende ahora`}</p><p class="mk-buybox-sub">${cheaperNew?t('En el mercado no hay ninguna en venta ahora mismo.'):t('Haz una oferta: si alguien que la tiene acepta, es tuya.')}</p>`;
    const shop=!edition||cheaperNew?'':fresh<=0?`<p class="mk-new">${icon('rayo')}<span>${t`<b>Agotada en el armario.</b> Ya solo se consigue aquí, de otros jugadores.`}</span></p>`
      // Las nuevas del armario, cuando no son lo más barato o el jugador no puede comprarlas: cuánto cuestan, cuántas
      // quedan y qué le falta. Quien ya tiene una puede no haberla comprado allí (es una nueva por cuenta): se le explica.
      :`<p class="mk-new">${icon('rayo')}<span>${t`<b>Nueva en el armario: ${coins(edition.price)}.</b> ${fresh===1?t`Queda 1 unidad sin dueño de las ${int(one.total)}`:t`Quedan ${int(fresh)} unidades sin dueño de las ${int(one.total)}`}${!board.verified?t(', pero para comprarla allí hace falta una cuenta con el correo comprobado.')
          :board.level<edition.level?t`, pero allí solo se compra desde el nivel ${edition.level} (tienes el ${board.level}).`
          :units.length?t('. Cada cuenta puede comprar allí una sola: si la tuya la compraste en el armario, las demás se consiguen aquí.'):t('. Es una por cuenta y te toca el siguiente número libre.')}`}</span>${board.verified&&board.level>=edition.level?`<button type="button" class="mk-link" data-armario="${item}">${t`Ir al armario`}</button>`:''}</p>`;
    const sought=focus&&!offers.some(listing=>listing.serial===focus)&&!units.some(unit=>unit.serial===focus)?`<p class="mk-note">${t`La n.º ${focus} no está en venta ahora. Puedes hacer una oferta por cualquier unidad o proponerle un intercambio a quien la tiene.`}</p>`:'';
    const sold=board.sales.filter(sale=>sale.edition===item),shownSales=sold.slice(0,more.ventasItem?40:5);
    return `<button type="button" class="mk-back" data-back>${icon('atras')}${t`Volver`}</button>${levelBanner()}
<section class="mk-item"><div class="mk-item-art">${art(item,'stage')}<span class="mk-tag ltd">${t`De colección`}</span></div>
<div class="mk-item-info"><div class="mk-item-title"><h3>${nameOf(item)}</h3><p>${t`Artículo de colección · ${int(one.total)} unidades numeradas`}</p><button type="button" class="mk-chip mk-wish" aria-pressed="${wished}" data-wish="${item}">${icon('corazon')}${wished?t('En mis deseados'):t('Añadir a mis deseados')}</button></div>
${sought}${own?`<ul class="mk-owns" aria-label="${t`Lo que tienes de este artículo`}">${own}</ul>`:''}${accept}${newBox}
<div class="mk-buybox">${box}<button type="button" class="mk-btn big" data-offer="${item}">${t`Hacer una oferta`}</button><p class="mk-buybox-note">${t`Tú dices cuánto pagarías por cualquier unidad y esperas a que un vendedor acepte.`}${one.topOrder!=null?t` La oferta más alta ahora es de ${coins(one.topOrder)}.`:''}</p></div>${shop}</div></section>
<section class="mk-sec" id="mk-onsale"><header class="mk-head"><h3>${t`Unidades en venta `}<small>${offers.length}</small></h3>${offers.length>1?`<p>${focus&&offers[0].serial===focus?t('Arriba, la que mirabas. Después, las de «Comprar ya», de más barata a más cara; al final, las que solo están en subasta.'):t('Primero las de «Comprar ya», de más barata a más cara; al final, las que solo están en subasta.')}</p>`:''}</header>
${offers.length?`<ul class="mk-rows" data-list="lista">${offers.slice(0,limit).map(listing=>row(listing,{named:false,best:listing.id===best?.id,seen:listing.serial===focus&&!listing.mine})).join('')}</ul>${offers.length>limit?`<button type="button" class="mk-link center" data-more="lista">${t`Ver más (${offers.length-limit})`}</button>`:''}`:`<p class="mk-empty">${t`Nadie la vende ahora. Puedes hacer una oferta y esperar a que alguien acepte.`}</p>`}</section>
${offersPanel(item)}${pricesPanel(one)}
<section class="mk-sec"><header class="mk-head"><h3>${t`Últimas ventas`}</h3></header>${sold.length?`<ul class="mk-lines" data-list="ventasItem">${shownSales.map(sale=>`<li class="mk-line"><span><b>${t`N.º ${sale.serial}`}</b> <small>${HOW[sale.by]||t('Venta')}</small></span><span class="mk-line-end"><b>${coins(sale.price)}</b><small>${ago(sale.at)}</small></span></li>`).join('')}</ul>${sold.length>shownSales.length?`<button type="button" class="mk-link center" data-more="ventasItem">${t`Ver más ventas`}</button>`:one.sales>sold.length?`<p class="mk-quiet">${t`Aquí salen las ${int(sold.length)} ventas más recientes de las ${int(one.sales)} que ha habido.`}</p>`:''}`:`<p class="mk-empty">${t`Todavía no se ha vendido ninguna.`}</p>`}</section>`;
  }

  // ---------- Vender
  function sellTab(){
    const block=sellBlock(),locked=!!block&&block.why!=='tope',max=board.rules.max;
    // Lo que se retiró solo para cambiarle el precio no sale como retirado: el anuncio siguió en venta, con otro precio.
    const repriced=new Set(moved());
    const free=board.units.filter(unit=>!unit.listing).sort((a,b)=>a.edition.localeCompare(b.edition)||a.serial-b.serial),active=board.mine.filter(one=>one.status==='activo'),closed=board.mine.filter(one=>one.status!=='activo'&&!(one.status==='retirado'&&repriced.has(one.id))).sort((a,b)=>(b.closedAt||0)-(a.closedAt||0));
    const unit=one=>{
      const floor=cheapest(one.edition)?.buyNow,last=statOf(one.edition)?.last,top=board.sellNow?.[one.edition];
      // A quien todavía no puede vender no se le enseña lo que ofrece un comprador: no podría aceptarlo.
      const hint=locked?(last!=null?t`Última venta: ${coins(last)}`:''):top?t`Un comprador ofrece ${coins(top)}`:floor!=null?t`La más barata en venta: ${coins(floor)}`:last!=null?t`Última venta: ${coins(last)}`:t('Nadie más la vende ahora');
      return `<li class="mk-unit" data-unit="${one.edition}:${one.serial}" tabindex="-1"><span class="mk-unit-art">${art(one.edition)}</span><span class="mk-unit-body"><b>${nameOf(one.edition)}</b><small>${numbered(one.serial,one.edition)}</small>${one.serial<=LOW?`<span class="mk-tags">${LOWTAG}</span>`:''}${hint?`<small class="mk-unit-ref">${hint}</small>`:''}</span>
${locked?`<span class="mk-lock">${icon('candado')}${block.short}</span>`:`<button type="button" class="mk-btn primary" data-sell="${one.edition}:${one.serial}" aria-label="${t`Vender ${esc(unitName(one.edition,one.serial))}`}">${t`Vender`}</button>`}</li>`;
    };
    const past=one=>{
      const sold=one.status==='vendido',again=!sold&&!block&&board.units.some(unit=>unit.edition===one.edition&&unit.serial===one.serial&&!unit.listing),when=one.closedAt?' · '+ago(one.closedAt):'';
      const how=sold?(HOW[one.soldBy]||t('Venta')):one.status==='caducado'?t('La subasta terminó sin pujas'):t('La retiraste de la venta');
      return `<li class="mk-line"><span class="mk-stack"><b>${nameOf(one.edition)} <small>${t`n.º ${one.serial}`}</small></b><small>${how}${when}</small></span>
${sold?`<span class="mk-line-end"><b class="mk-good">${t`Vendida por ${coins(one.soldPrice)}`}</b><small>${t`Recibiste ${coins(one.soldPrice-one.fee)}`}</small></span>`:again?`<button type="button" class="mk-btn small" data-sell="${one.edition}:${one.serial}">${t`Volver a vender`}</button>`:''}</li>`;
    };
    const lead=!locked?t('Las unidades que tienes en el armario. Tú eliges cómo venderlas: «Comprar ya» (precio fijo) o subasta.')
      :block.why==='nivel'?t`Podrás venderlas ${board.wait?bothNeeds():t`cuando llegues al nivel ${board.rules.level} (tienes el ${board.level})`}. Mientras tanto puedes llevarlas puestas.`
      :block.why==='dias'?t`Podrás venderlas en ${plural(board.wait,t('1 día'),t`${int(board.wait)} días`)}, cuando tu cuenta tenga ${board.rules.days}. Mientras tanto puedes llevarlas puestas.`
      :t('Para venderlas hace falta una cuenta con el correo comprobado. Mientras tanto puedes llevarlas puestas o intercambiarlas.');
    return `${block&&block.why==='tope'?`<p class="mk-banner">${icon('aviso')}<span>${block.text}</span></p>`:''}
<section class="mk-sec"><header class="mk-head"><h3>${t`Mi colección `}<small>${free.length}</small></h3><p>${lead}</p></header>
${free.length?`<ul class="mk-units">${free.map(unit).join('')}</ul>`:`<div class="mk-empty"><p>${board.units.length?t('Todas tus unidades están ya en venta.'):t('No tienes ningún artículo de colección. Se consiguen aquí, comprándoselos a otros jugadores, o en el armario cuando sale uno nuevo.')}</p>${board.units.length?'':`<button type="button" class="mk-btn" data-tab="comprar">${t`Ver qué hay en venta`}</button>`}</div>`}</section>
<section class="mk-sec"><header class="mk-head"><h3>${t`En venta `}<small>${max!=null?t`${active.length} de ${max}`:active.length}</small></h3>${max!=null?`<p>${t`Puedes tener hasta ${max} unidades en venta a la vez. Aquí ves cómo va cada una.`}</p>`:''}</header>
${active.length?`<ul class="mk-rows">${active.map(listing=>row(listing,{view:'subasta'})).join('')}</ul>`:`<p class="mk-empty">${t`No tienes nada en venta.`}</p>`}</section>
${closed.length?`<section class="mk-sec"><header class="mk-head"><h3>${t`Vendidas y terminadas `}<small>${closed.length}</small></h3><p>${t`De la más reciente a la más antigua.`}</p></header><ul class="mk-lines" data-list="historial">${closed.slice(0,more.historial?30:5).map(past).join('')}</ul>${closed.length>5&&!more.historial?`<button type="button" class="mk-link center" data-more="historial">${t`Ver todo el historial`}</button>`:''}</section>`:''}`;
  }

  // ---------- Mis pujas y mis ofertas
  function bidsTab(){
    const bidHeld=heldBids(),orderHeld=heldOrders(),held=bidHeld+orderHeld;
    // Primero las subastas en las que le han superado y, dentro de cada grupo, las que acaban antes.
    const bids=[...board.bids].sort((a,b)=>a.winning-b.winning||a.endsAt-b.endsAt);
    const line=one=>`<li class="mk-row is-bid ${one.winning?'is-win':'is-out'}" data-unit="${one.edition}:${one.serial}" tabindex="-1"><button type="button" class="mk-row-main" data-item="${one.edition}" data-serial="${one.serial}"><span class="mk-thumb">${art(one.edition)}</span><span class="mk-row-text"><b>${nameOf(one.edition)}</b><small>${numbered(one.serial,one.edition)}</small><span class="mk-tags">${one.winning?tag(t('Vas ganando'),'win'):tag(t('Te han superado'),'out')}</span></span></button>
<div class="mk-row-meta">${clock(one.endsAt,one.id)}<span>${t`Tu puja: ${coins(one.amount)}`}${one.winning?'':t(' (ya devuelta a tu saldo)')}</span></div><div class="mk-row-price"><small>${t`Puja actual`}</small><b>${coins(one.topBid)}</b></div>
<div class="mk-row-actions">${one.winning?'':`<button type="button" class="mk-btn${one.minBid>have()?'':' primary'}" data-bid="${one.id}" aria-label="${t`Pujar más por ${esc(unitName(one.edition,one.serial))}`}">${t`Pujar más`}</button>`}</div></li>`;
    // De cada oferta: si es la más alta que hay por ese artículo (la que aceptaría antes un vendedor) y desde cuánto se vende.
    const order=one=>{
      const floor=cheapest(one.edition)?.buyNow,top=Math.max(board.sellNow?.[one.edition]||0,...board.orders.filter(other=>other.edition===one.edition&&other.id!==one.id).map(other=>other.price));
      const place=one.price>top?`<span class="mk-good">${t`Es la oferta más alta`}</span>`:one.price===top?t('Igualada con otra: va antes la más antigua'):t`La más alta es de ${coins(top)}`;
      return `<li class="mk-line"><button type="button" class="mk-link mk-line-item" data-item="${one.edition}"><span class="mk-thumb">${art(one.edition)}</span><span><b>${nameOf(one.edition)}</b><small>${t`Por cualquier unidad · hecha ${ago(one.at)}`}</small></span></button><span class="mk-line-end"><b>${t`Ofreces ${coins(one.price)}`}</b><small>${place}</small><small>${floor!=null?t`En venta desde ${coins(floor)}`:t('Nadie la vende ahora')}</small></span><button type="button" class="mk-btn small" data-cancel-order="${one.id}" aria-label="${t`Cancelar tu oferta de ${int(one.price)} faradios por ${esc(nameOf(one.edition))}`}">${t`Cancelar`}</button></li>`;
    };
    return `${held?`<p class="mk-banner calm">${icon('candado')}<span>${t`Tienes ${coins(held)} apartados${bidHeld&&orderHeld?t`: ${coins(bidHeld)} en pujas y ${coins(orderHeld)} en ofertas`:bidHeld?t(' en pujas'):t(' en ofertas')}. No se han gastado: vuelven a tu saldo si te superan en una puja o si cancelas una oferta.`}</span></p>`:''}
<section class="mk-sec"><header class="mk-head"><h3>${t`Mis pujas `}<small>${bids.length}</small></h3><p>${t`Las subastas en las que has pujado tú. Las pujas que recibes por lo que vendes se ven en Vender.`}</p></header>
${bids.length?`<ul class="mk-rows">${bids.map(line).join('')}</ul>`:`<div class="mk-empty"><p>${t`No estás pujando en ninguna subasta. Al pujar, tus faradios se apartan mientras vas ganando; si te superan, vuelven a tu saldo.`}</p><button type="button" class="mk-btn" data-subastas>${t`Ver subastas`}</button></div>`}</section>
<section class="mk-sec"><header class="mk-head"><h3>${t`Mis ofertas `}<small>${t`${board.orders.length} de ${board.rules.orders}`}</small></h3><p>${t`Puedes tener hasta ${board.rules.orders} ofertas abiertas a la vez. No caducan: siguen abiertas hasta que un vendedor acepte o las canceles.`}</p></header>
${board.orders.length?`<ul class="mk-lines">${board.orders.map(order).join('')}</ul>`:`<p class="mk-empty">${t`No tienes ofertas abiertas. Se hacen en la ficha de cada artículo: dices cuánto pagarías y, si un vendedor acepta, es tuya.`}</p>`}</section>`;
  }

  // ---------- Intercambios privados (decisión 0075): dos jugadores se pasan artículos de colección, sin faradios.
  // swaps = la lista del jugador ({trades, units, rules}); room = el intercambio abierto; poll = el sondeo de la sala.
  let swaps=null,room=null,roomUnits=[],joinCode='',poll=0;
  const identity=()=>{let name='';try{name=JSON.parse(localStorage.getItem('casi-casi:duelo:perfil'))?.name||''}catch{}return {name:name||'Jugador',avatar:window.Progress.look()}};
  const unitKey=unit=>unit.edition+':'+unit.serial;
  const STATUS={abierto:t('Abierto'),hecho:t('Hecho'),cancelado:t('Cancelado'),caducado:t('Caducado')};
  const face=avatar=>`<span class="mk-face">${Avatar.render(avatar||{},{bust:true})}</span>`;
  // Valor orientativo de un lote: la última venta de cada artículo. De un número bajo no se sabe cuánto vale (más que
  // una unidad normal), así que con alguno dentro la suma se da como «al menos» y se dice por qué.
  const worth=list=>list.reduce((sum,unit)=>sum+(statOf(unit.edition)?.last||0),0);
  const lowsIn=list=>list.filter(unit=>unit.serial<=LOW).length;
  const worthLine=list=>{const value=worth(list),lows=lowsIn(list);return value?`<p class="mk-worth">${t`Valor orientativo: <b>${lows?t('al menos '):''}${coins(value)}</b>`}${lows?` · ${lows===1?t('lleva un número bajo, que vale más'):t`lleva ${lows} números bajos, que valen más`}`:''}</p>`:''};
  // Lo que da un lado de un intercambio: cada unidad, con lo que se pagó por la última de su artículo, y el valor del lote.
  const lot=(list,none)=>list.length?`<ul class="mk-lines">${list.map(unit=>{const last=statOf(unit.edition)?.last,low=unit.serial<=LOW;return `<li class="mk-line start"><span class="mk-thumb">${art(unit.edition)}</span><span class="mk-stack"><b>${nameOf(unit.edition)} <small>${numbered(unit.serial,unit.edition)}</small></b><small>${low?t`Número bajo (del 1 al ${LOW}): vale más que una normal${last!=null?t`, que se vendió por ${coins(last)}`:''}`:last!=null?t`última venta de este artículo: ${coins(last)}`:t('todavía no se ha vendido ninguna')}</small></span></li>`}).join('')}</ul>${worthLine(list)}`:`<p class="mk-quiet">${none}</p>`;
  async function loadSwaps(){
    if(!linked())return;
    try{swaps=await window.Progress.cloud('intercambios');if(room){const fresh=swaps.trades.find(one=>one.id===room.id);if(fresh)room=fresh;roomUnits=swaps.units}if(!shell.hidden){if(tab==='intercambios'&&!item&&!typing())draw();else drawNav()}}catch{}
  }
  // Sin status y sin ser una respuesta ilegible es cosa de la red: el mismo aviso que en el resto del juego.
  const failText=(error,text)=>error.status||error instanceof SyntaxError?text:t('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.');
  // Crear con la respuesta perdida (como rescue en duel.js): antes de decir que ha fallado se mira si la sala ya está y se
  // entra; no se repite sin haberlo mirado. lost = los intercambios que había antes de una creación de la que no se sabe
  // nada; en cuanto se sabe vuelve a null.
  let lost=null;
  const unsure=()=>Object.assign(Error('sin saber'),{status:400,data:{error:t('No se sabe si el intercambio se ha creado: se ha ido la corriente. Cuando vuelva, toca «Crear intercambio»: se comprueba antes de crear otro.')}});
  const readSwaps=()=>window.Progress.cloud('intercambios').catch(async error=>{if(error.status<500)throw error;await new Promise(resolve=>setTimeout(resolve,2000));return window.Progress.cloud('intercambios')}).then(data=>swaps=data);
  async function createSwap(extra){
    const list=await readSwaps().catch(error=>{throw lost?unsure():error}),before=lost||list.trades.map(one=>one.id);
    const made=({trades})=>trades.find(one=>one.status==='abierto'&&one.host&&!one.other&&!before.includes(one.id));
    const enter=one=>window.Progress.cloud('intercambio',{id:one.id}).catch(()=>{throw unsure()});
    if(lost&&made(list))return enter(made(list));
    try{return await window.Progress.cloud('intercambio-crear',extra)}
    catch(error){
      if(error.status<500){lost=null;throw error}
      lost=before;
      const found=made(await readSwaps().catch(()=>{throw unsure()}));
      if(found)return enter(found);
      throw error;
    }
  }
  // Pide algo de un intercambio. Devuelve la respuesta, o null si falla (y avisa: con conflict si es un 409 y, si no, con
  // lo que diga el servidor).
  async function swap(action,extra,conflict){
    if(busy)return null;busy=true;
    try{const data=await(action==='intercambio-crear'?createSwap(extra):window.Progress.cloud(action,extra));if(data.trade){if(lost&&data.trade.host&&!lost.includes(data.trade.id))lost=null;const was=room?.status;room=data.trade;if(data.units)roomUnits=data.units;if(room.status==='hecho'&&was!=='hecho')swapped()}return data}
    catch(error){toast(error.status===409&&conflict?conflict:error.status<500&&error.data?.error||failText(error,t('No se pudo hacer. Inténtalo otra vez.')));return null}
    finally{busy=false;draw();patchSheet()}
  }
  const madeText=()=>room?.other?.offer.length?t('¡Intercambio hecho! Lo que has recibido ya está en tu armario.'):t('Intercambio hecho. No has recibido nada a cambio.');
  function swapped(){window.Progress.syncItems();toast(madeText());load(true)}
  // Mientras la sala está abierta se mira cada pocos segundos si el otro ha entrado, ha cambiado lo que da o ha confirmado.
  function watch(){
    clearInterval(poll);
    poll=setInterval(async()=>{
      if(shell.hidden||document.hidden||tab!=='intercambios'||item||!room||room.status!=='abierto'||busy)return;
      try{const data=await window.Progress.cloud('intercambio',{id:room.id}),was=JSON.stringify(room);
        if(!room||data.trade.id!==room.id)return;
        room=data.trade;roomUnits=data.units;if(JSON.stringify(room)!==was){if(room.status==='hecho')swapped();draw();patchSheet()}}catch{}
    },2500);
  }
  function swapRoom(){
    const me=room.me,other=room.other,live=room.status==='abierto',done=room.status==='hecho',link=`${location.origin}/?intercambio=${room.code}`,empty=!me.offer.length&&!(other?.offer.length),theirs=esc(other?.name?called(other.name):t('La otra persona'));
    const picks=roomUnits.length?`<div class="mk-picks">${roomUnits.map(unit=>{const on=me.offer.some(one=>unitKey(one)===unitKey(unit));return `<button type="button" aria-pressed="${on}" data-trade-unit="${unitKey(unit)}"><span class="mk-thumb">${art(unit.edition)}</span><span><b>${nameOf(unit.edition)}</b> <small>${numbered(unit.serial,unit.edition)}${unit.serial<=LOW?t(' · número bajo'):''}</small></span><i>${on?t('Quitar'):t('Añadir')}</i></button>`}).join('')}</div>`:`<p class="mk-quiet">${t`No tienes artículos de colección para dar. Puedes recibir sin dar nada a cambio.`}</p>`;
    const step=!live?0:!other?1:me.ok||other.ok?3:2;
    const state=!live?(done?madeText():room.status==='cancelado'?t('Este intercambio se canceló: nadie dio ni recibió nada.'):t('Este intercambio caducó: nadie lo tocó en media hora.'))
      :!other?t('Esperando a que entre la otra persona.'):empty?t('Elegid qué dais: hace falta al menos un artículo.'):me.ok&&other.ok?t('Haciendo el cambio…'):me.ok?t`Has confirmado. Falta ${theirs}.`:other.ok?t`${theirs} ha confirmado. Revisa lo que recibes y confirma tú.`:t('Cuando estéis de acuerdo, confirmad los dos.');
    const actions=asking==='trade-cancel'?`<span class="mk-ask">${t`¿Cancelar el intercambio? Nadie da ni recibe nada.`}</span><button type="button" class="mk-btn" data-ask="">${t`No, seguir`}</button><button type="button" class="mk-btn" data-trade-cancel>${t`Sí, cancelar`}</button>`
      :`<button type="button" class="mk-btn plain" data-ask="trade-cancel">${t`Cancelar intercambio`}</button>${me.ok?`<button type="button" class="mk-btn" data-trade-ok="no">${t`Quitar mi confirmación`}</button>`:`<button type="button" class="mk-btn primary" data-trade-review${!other||empty?' disabled':''}>${t`Revisar y confirmar`}</button>`}`;
    return `<button type="button" class="mk-back" data-trade-leave>${icon('atras')}${t`Todos los intercambios`}</button>
${live?`<ol class="mk-steps" aria-label="${t`Pasos del intercambio`}">${[t('Invitar'),t('Elegir'),t('Confirmar')].map((label,i)=>`<li${step===i+1?' aria-current="step"':step>i+1?' class="done"':''}><i>${i+1}</i>${label}</li>`).join('')}</ol>`:''}
${live&&!other?`<section class="mk-panel mk-code"><p>${t`Pásale este código a la otra persona, o envíale el enlace:`}</p><p class="mk-code-big">${esc(room.code)}</p><div class="mk-actions center"><button type="button" class="mk-btn small" data-copy="${esc(room.code)}" data-copied="${t`Código copiado: pásaselo a la otra persona.`}">${t`Copiar código`}</button><button type="button" class="mk-btn small" data-copy="${esc(link)}" data-copied="${t`Enlace del intercambio copiado.`}">${t`Copiar enlace`}</button></div></section>`:''}
<div class="mk-trade"><section class="mk-panel"><h4 class="mk-who">${face(me.avatar)}<span>${live?t('Tú das'):done?t('Diste'):t('Ibas a dar')}</span>${me.ok&&live?tag(t('Confirmado'),'win'):''}</h4>${lot(me.offer,live?t('Todavía no has puesto nada.'):t('Nada.'))}${live?`<h5 class="mk-sub">${t`Mis artículos de colección`}</h5>${picks}`:''}</section>
<section class="mk-panel"><h4 class="mk-who">${other?face(other.avatar):''}<span>${live?t('Tú recibes'):done?t('Recibiste'):t('Ibas a recibir')}${other?t` de ${theirs}`:''}</span>${other?.ok&&live?tag(t('Confirmado'),'win'):''}</h4>${other?lot(other.offer,live?t`${theirs} todavía no ha puesto nada.`:t('Nada.')):`<p class="mk-quiet">${t`Aún no ha entrado nadie.`}</p>`}${other&&!other.blocked&&window.Moderation?Moderation.tools({kind:'intercambio',id:room.id},called(other.name)):''}</section></div>
${live&&!empty?`<p class="mk-quiet">${t`El valor orientativo suma lo que se pagó por la última unidad vendida de cada artículo. Un número bajo (del 1 al ${LOW}) cuenta ahí como una unidad normal, aunque suele valer bastante más.`}</p>`:''}
<section class="mk-panel mk-trade-foot"><p class="mk-state" role="status">${state}</p>${live?`<p class="mk-fine">${t`Solo se mueven artículos, nunca faradios. Al confirmar los dos, el cambio se hace al momento y no se puede deshacer. Si alguien cambia lo que da, hay que volver a confirmar.`}</p>
<div class="mk-actions">${actions}</div>`:done?`<div class="mk-actions"><button type="button" class="mk-btn" data-armario>${t`Ir a mi armario`}</button></div>`:''}</section>`;
  }
  function swapsTab(){
    if(room)return swapRoom();
    const list=swaps?.trades||[],rules=swaps?.rules,names=units=>(units||[]).map(unit=>unitName(unit.edition,unit.serial)).join(', ')||t('nada');
    const line=one=>`<li class="mk-line"><span class="mk-stack"><span>${one.other?t`Con <b>${esc(called(one.other.name))}</b>`:`<b>${t`Esperando a alguien`}</b>`} <small>· ${ago(one.updatedAt)}</small></span><small>${one.status==='hecho'?t`Diste ${names(one.me?.offer)} · Recibiste ${names(one.other?.offer)}`:t`Código ${esc(one.code)}`}</small></span><span class="mk-actions">${tag(STATUS[one.status]||one.status,one.status==='hecho'?'win':one.status==='abierto'?'mine':'out')}${one.status==='abierto'?`<button type="button" class="mk-btn small" data-trade-open="${one.id}">${t`Abrir`}</button>`:''}</span>${one.other&&!one.other.blocked&&window.Moderation?Moderation.tools({kind:'intercambio',id:one.id},called(one.other.name)):''}</li>`;
    return `<section class="mk-sec"><header class="mk-head"><h3>${t`Intercambios`}</h3><p>${t`Cambia artículos de colección con otro jugador, sin faradios de por medio. Quien quiera cobrar en faradios, vende en el mercado.`}</p></header>
<ol class="mk-ways"><li><i>1</i><span>${t`<b>Invitar</b> Creas un intercambio y le pasas el código a la otra persona.`}</span></li><li><i>2</i><span>${t`<b>Elegir</b> Cada uno pone lo que da y ve lo que recibe.`}</span></li><li><i>3</i><span>${t`<b>Confirmar</b> Cuando confirmáis los dos, el cambio se hace al momento.`}</span></li></ol>
${levelBanner()||`<div class="mk-trade"><section class="mk-panel"><h4>${t`Empezar un intercambio`}</h4><p class="mk-quiet">${t`Te damos un código para que se lo pases a la otra persona.`}</p><button type="button" class="mk-btn primary" data-trade-new>${t`Crear intercambio`}</button></section>
<section class="mk-panel"><h4><label for="mk-code">${t`Tengo un código`}</label></h4><p class="mk-quiet">${t`Escribe las 6 letras y números que te han pasado.`}</p><div class="mk-join"><input type="text" id="mk-code" data-code size="6" maxlength="6" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABC123" value="${esc(joinCode)}"><button type="button" class="mk-btn" data-trade-join>${t`Entrar`}</button></div></section></div>`}</section>
<section class="mk-sec"><header class="mk-head"><h3>${t`Mis intercambios `}<small>${list.length}</small></h3></header>
${!swaps?`<p class="mk-empty">${t`Cargando…`}</p>`:list.length?`<ul class="mk-lines">${list.map(line).join('')}</ul>`:`<p class="mk-empty">${t`Todavía no has hecho ninguno.`}${rules?t` Un intercambio caduca si nadie lo toca en ${rules.minutes} minutos.`:''}</p>`}</section>`;
  }
  // Entra en un intercambio con su código (también desde un enlace «?intercambio=CÓDIGO»).
  async function joinSwap(code){
    const data=await swap('intercambio-unirse',{code,...identity()},t('Ese código no vale: el intercambio está cerrado o ya tiene dos jugadores.'));
    if(data){joinCode='';watch()}
  }
  // Sale de la sala y vuelve a la lista de intercambios.
  function leaveRoom(){room=null;asking='';clearInterval(poll);loadSwaps();draw();main.scrollTop=0}

  // ---------- Vitrinas de colecciones (decisión 0079): lo que tiene cada jugador, a la vista de los demás si él quiere.
  // gallery = la vitrina propia; collectors = los coleccionistas que enseñan la suya; shown = la de otro que se está viendo.
  let gallery=null,collectors=null,shown=null;
  async function loadGallery(){
    if(!linked())return;
    try{const [own,list]=await Promise.all([window.Progress.cloud('vitrina'),window.Progress.cloud('coleccionistas')]);gallery=own.showcase;collectors=list.collectors;if(!shell.hidden&&tab==='vitrinas'&&!item)draw()}catch{}
  }
  // Pide algo de las vitrinas. Devuelve la respuesta, o null si falla (y avisa).
  async function showcase(action,extra,missing){
    if(busy)return null;busy=true;
    try{return await window.Progress.cloud(action,extra)}
    catch(error){toast(error.status===404||error.status===400?missing:failText(error,t('No se pudo hacer. Inténtalo otra vez.')));return null}
    finally{busy=false}
  }
  async function openShowcase(code){const data=await showcase('vitrina',{code},t('Esa vitrina no existe o su dueño no la enseña.'));if(data){settle();shown=data.showcase;tab='vitrinas';item='';focus=0;draw();main.scrollTop=0;main.querySelector('[data-gallery-back]')?.focus({preventScroll:true})}}
  // Lo que hay en una vitrina: las unidades de colección, con su número bien a la vista, y las piezas con acabado.
  function showcaseBody(show){
    const kinds=Object.values(Avatar.FINISHES||{}).map(one=>one.label);
    const finishes=show.finishes.map(key=>{const [part,id]=key.split(':'),entry=Avatar.find(part,id);return entry?`<li class="mk-shelf" data-finish="${entry.finish}"><span class="mk-shelf-art">${Avatar.render(Avatar.preview(entry,entry.for||body()),Avatar.framing(entry))}<span class="mk-tag finish">${Avatar.FINISHES[entry.finish].label}</span></span><b class="mk-shelf-name">${entry.name}</b></li>`:''}).join('');
    const units=show.units.map(unit=>`<li class="mk-shelf"><button type="button" class="mk-shelf-main" data-item="${unit.edition}" data-serial="${unit.serial}" aria-label="${t`${esc(unitName(unit.edition,unit.serial))}${unit.listed?t(', en venta'):''}: verla en el mercado`}"><span class="mk-shelf-art">${art(unit.edition)}${unit.listed?`<span class="mk-tag sale">${t`En venta`}</span>`:''}</span><b class="mk-shelf-num">${t`N.º ${unit.serial}`}</b><span class="mk-shelf-name">${nameOf(unit.edition)}${unit.serial<=LOW?t(' · número bajo'):''}</span></button></li>`).join('');
    const many=plural(show.units.length,t('1 unidad de colección'),t`${int(show.units.length)} unidades de colección`),spread=show.units.length?t`, de ${show.editions===1?t('1 artículo'):t`${int(show.editions)} artículos distintos`} (han salido ${int(show.released)}),`:'',dressed=plural(show.finishes.length,t('1 pieza con acabado'),t`${int(show.finishes.length)} piezas con acabado`);
    return `<p class="mk-quiet">${show.mine?t`Tienes <b>${many}</b>${spread} y <b>${dressed}</b>.`:t`Tiene <b>${many}</b>${spread} y <b>${dressed}</b>.`}</p>
<h5 class="mk-sub">${t`Artículos de colección`}</h5>
${units?`<ul class="mk-shelves">${units}</ul>`:`<p class="mk-quiet">${show.mine?t('Todavía no tienes ninguno.'):t('Todavía no tiene ninguno.')}</p>`}
<h5 class="mk-sub">${t`Piezas con acabado`}</h5>
<p class="mk-quiet">${t`Ropa normal con un acabado especial${kinds.length?` (${kinds.join(', ')})`:''}. Sale en los cofres, con poca probabilidad, y no se vende en el mercado.`}</p>
${finishes?`<ul class="mk-shelves">${finishes}</ul>`:`<p class="mk-quiet">${show.mine?t('Todavía no tienes ninguna.'):t('Todavía no tiene ninguna.')}</p>`}`;
  }
  function galleryTab(){
    if(shown&&!shown.mine){
      const who=esc(shown.name?called(shown.name):t('este jugador'));
      return `<button type="button" class="mk-back" data-gallery-back>${icon('atras')}${t`Todas las vitrinas`}</button>
<section class="mk-panel"><h4 class="mk-who">${face(shown.avatar)}<span>${t`Vitrina de ${who}`}</span></h4>${window.Moderation?.tools({kind:'vitrina',code:shown.code},called(shown.name))||''}${showcaseBody(shown)}</section>
<section class="mk-panel mk-propose"><div><b>${t`¿Te interesa algo de ${who}?`}</b><p class="mk-quiet">${t`Lo que lleva la etiqueta «En venta» se puede comprar en el mercado: tócalo. Para lo demás, crea un intercambio y pásale el código.`}</p></div><button type="button" class="mk-btn" data-trade-new>${t`Crear un intercambio`}</button></section>`;
    }
    const link=gallery?.code?`${location.origin}/?vitrina=${gallery.code}`:'',me=esc(called(identity().name));
    const mine=!gallery?`<p class="mk-quiet">${t`Cargando tu vitrina…`}</p>`:`<p class="mk-quiet">${gallery.public?t`<b>La estás enseñando</b> con el nombre «${esc(called(gallery.name||identity().name))}». Cualquiera con el enlace, y quien te vea en la lista de coleccionistas, puede ver lo que hay aquí.`:t`<b>Ahora solo la ves tú.</b> Si la enseñas, los demás verán tus artículos de colección y tus piezas con acabado, con tu avatar y tu apodo («${me}», que se cambia en tu perfil).`}${t` Nunca se ve tu saldo ni tu cuenta.`}</p>
${gallery.public?`<p class="mk-url">${esc(link)}</p>`:''}<div class="mk-actions start">${gallery.public?`<button type="button" class="mk-btn small" data-copy="${esc(link)}" data-copied="${t`Enlace de tu vitrina copiado.`}">${t`Copiar enlace`}</button><button type="button" class="mk-btn small" data-gallery-public="no">${t`Dejar de enseñarla`}</button>`:`<button type="button" class="mk-btn primary" data-gallery-public="si">${t`Enseñar mi vitrina`}</button>`}</div>
${showcaseBody(gallery)}`;
    const line=(one,i)=>{
      const own=!!gallery?.code&&one.code===gallery.code,inside=`<span class="mk-rank">${i+1}</span>${face(one.avatar)}<span class="mk-stack"><b>${esc(called(one.name))}${own?` ${tag(t('Tú'),'mine')}`:''}</b><small>${plural(one.units,t('1 unidad'),t`${int(one.units)} unidades`)} · ${plural(one.editions,t('1 artículo distinto'),t`${int(one.editions)} artículos distintos`)}</small></span>`;
      return own?`<li class="mk-line as-btn is-own">${inside}</li>`:`<li><button type="button" class="mk-line as-btn" data-showcase="${esc(one.code)}" aria-label="${t`Ver la vitrina de ${esc(called(one.name))}`}">${inside}${icon('ir')}</button></li>`;
    };
    return `<section class="mk-sec"><header class="mk-head"><h3>${t`Vitrinas`}</h3><p>${t`Aquí se enseñan las colecciones: los artículos numerados y las piezas con acabado de cada jugador. La tuya solo se ve si tú quieres.`}</p></header>
<section class="mk-panel"><h4>${t`Mi vitrina`}</h4>${mine}</section></section>
<section class="mk-sec"><header class="mk-head"><h3>${t`Coleccionistas `}<small>${collectors?collectors.length:0}</small></h3><p>${t`Ordenados por lo que tienen. Toca a uno para ver su vitrina.`}</p></header>
${!collectors?`<p class="mk-empty">${t`Cargando…`}</p>`:collectors.length?`<ul class="mk-lines">${collectors.map(line).join('')}</ul>`:`<p class="mk-empty">${t`Todavía nadie enseña su vitrina. Estrena tú la lista.`}</p>`}</section>`;
  }

  // ---------- La hoja: confirmar una compra, pujar, poner en venta, aceptar o hacer una oferta, el saldo y la ayuda.
  // Cada tipo devuelve {title, body, foot, bad}. Las zonas con data-live se repintan solas (al escribir o al llegar
  // datos nuevos) sin tocar los campos, que conservan lo escrito y el foco. Lo que importa de la operación (cuánto queda,
  // cuánto se recibe, si se puede deshacer) va siempre en el pie, encima de los botones: se ve aunque haya que desplazar.
  const fine=window.matchMedia?.('(hover:hover) and (pointer:fine)').matches;
  const head=(edition,serial)=>`<div class="mk-sheet-item"><span class="mk-thumb big">${art(edition)}</span><span><b>${nameOf(edition)}</b><small>${serial?numbered(serial,edition):t`Cualquier unidad · ${int(statOf(edition)?.total||0)} numeradas`}</small>${serial&&serial<=LOW?`<span class="mk-tags">${LOWTAG}</span>`:''}</span></div>`;
  const lines=list=>`<dl class="mk-break">${list.filter(Boolean).map(([label,value,tone=''])=>`<div class="${tone}"><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  // Una nota bajo un campo: [tono, texto]. «warn» va en un recuadro (conviene revisarlo antes de seguir); «bad» es un error.
  // En los avisos hablados, «50 ≈» se lee «50 faradios».
  const leida=text=>text.replace(/(\d\s?)≈/g,`$1<span aria-hidden="true">≈</span><span class="sr-only">${t` faradios`}</span>`);
  const say=note=>!note||!note[1]?'':note[0]==='warn'?`<p class="mk-warn">${icon('aviso')}<span>${leida(note[1])}</span></p>`:`<p class="mk-fine ${note[0]}">${leida(note[1])}</p>`;
  // El resumen del pie: qué es y la cifra, bien grande (sin cifra, solo la frase), y debajo lo que conviene saber.
  const total=(label,value,sub='',tone='')=>`<div class="mk-total ${tone}"><p><span>${label}</span>${value?`<b>${value}</b>`:''}</p>${sub?`<small>${sub}</small>`:''}</div>`;
  // Las cifras de los campos se enseñan con sus puntos de millar (1.450), que es como se leen.
  const pretty=text=>/^\d+$/.test(text)?int(Number(text)):text;
  const stepper=(field,value,auto)=>`<div class="mk-stepper"><button type="button" data-step="-1" data-for="${field}" aria-label="${t`Bajar`}">${icon('menos')}</button><span class="mk-stepper-box"><input type="text" inputmode="numeric" autocomplete="off" id="mk-f-${field}" data-field="${field}" value="${esc(pretty(value))}" placeholder="0" aria-describedby="mk-n-${field}"${auto?' data-autofocus':''}>${COIN}</span><button type="button" data-step="1" data-for="${field}" aria-label="${t`Subir`}">${icon('mas')}</button></div>`;
  // La zona de notas de un campo: los lectores de pantalla la leen sola cuando cambia.
  const noteZone=(field,html)=>`<div data-live="n-${field}" id="mk-n-${field}" aria-live="polite">${html}</div>`;
  const refs=(list,field,label=t('Para orientarte (toca un precio para usarlo)'))=>list.length?`<div class="mk-refs"><small>${label}</small><div class="mk-ref-grid">${list.map(([text,value])=>`<button type="button" data-set="${value}" data-for="${field}"><small>${text}</small><b>${coins(value)}</b></button>`).join('')}</div></div>`:'';
  const gone=(title,text)=>({title,body:`<p class="mk-lead">${text}</p>`,foot:`<button type="button" class="mk-btn primary" data-close>${t`Entendido`}</button>`});
  const wholeNumber=text=>/^\d+$/.test(text)?Number(text):NaN;
  const hoursLabel=hours=>hours<24?t`${hours} h`:hours===24?t('1 día'):t`${hours/24} días`;
  // Qué le pasa a una cifra escrita: '' si vale, o [tono, texto]. Si está vacía no es un error: solo falta.
  const flaw=(text,empty)=>{const value=wholeNumber(text);return text.includes(DECIMAL)?['bad',t('Los faradios no tienen decimales: escribe un número entero.')]:!(value>=1)?[text===''?'':'bad',empty]:value>board.rules.maxPrice?['bad',t`Lo máximo son ${int(board.rules.maxPrice)} ≈.`]:''};
  // Lo que hay escrito para vender, ya comprobado: {ok, buyNow, startBid, hours} o {ok: false, field, note}.
  function sellCheck(form){
    const nothing=['bad',t('Con ese precio no recibirías nada: la comisión se lo lleva todo.')];
    if(form.mode==='subasta'){
      const start=flaw(form.start,t('Escribe el precio inicial de la subasta.'));
      if(start)return {ok:false,field:'start',note:start};
      const startBid=Number(form.start);
      if(netOf(startBid)<1)return {ok:false,field:'start',note:nothing};
      if(!form.withCap)return {ok:true,startBid,buyNow:null,hours:Number(form.hours)};
      const cap=flaw(form.cap,t('Escribe el precio de «Comprar ya», o quita esa opción.'));
      if(cap)return {ok:false,field:'cap',note:cap};
      if(Number(form.cap)<=startBid)return {ok:false,field:'cap',note:['bad',t('El precio de «Comprar ya» tiene que ser mayor que el precio inicial.')]};
      return {ok:true,startBid,buyNow:Number(form.cap),hours:Number(form.hours)};
    }
    const price=flaw(form.price,t('Escribe por cuánto la vendes.'));
    if(price)return {ok:false,field:'price',note:price};
    return netOf(Number(form.price))<1?{ok:false,field:'price',note:nothing}:{ok:true,buyNow:Number(form.price),startBid:null,hours:null};
  }
  // La hoja de vender empieza con lo último que el jugador puso para esa unidad o, si no, con un precio orientativo: el
  // más bajo que hay ahora o la última venta. Los números bajos empiezan en blanco: no valen lo que una unidad normal.
  function sellForm(unit,extra){
    const [edition,text]=unit.split(':'),low=Number(text)<=LOW,one=statOf(edition),top=board.sellNow?.[edition]||0,last=kept(FORMS,{})?.[unit];
    const ref=low?0:cheapest(edition)?.buyNow??one?.last??piece(edition)?.edition?.price??0,round=value=>String(Math.max(1,Math.round(value/10)*10)),digits=value=>/^\d{1,7}$/.test(value)?value:'';
    // La subasta no empieza por debajo de lo que ya ofrece un comprador: sería cobrar menos que aceptando su oferta.
    const start=ref?round(Math.max(top,ref*.8)):'';
    const form={type:'sell',unit,mode:'fijo',price:ref?String(ref):'',start,hours:board.rules.hours.includes(24)?24:board.rules.hours[0],withCap:false,cap:ref?round(Math.max(ref,Number(start)*1.25)):'',sure:''};
    if(last&&typeof last==='object')Object.assign(form,{mode:last.mode==='subasta'?'subasta':'fijo',price:digits(last.price)||form.price,start:digits(last.start)||form.start,hours:board.rules.hours.includes(last.hours)?last.hours:form.hours,withCap:!!last.withCap,cap:digits(last.cap)||form.cap});
    return Object.assign(form,extra);
  }
  // Guarda cómo se puso en venta una unidad, para que «Volver a vender» no obligue a rellenarlo todo otra vez.
  function remember(form){
    const all=kept(FORMS,{}),map=all&&typeof all==='object'&&!Array.isArray(all)?all:{};
    delete map[form.unit];map[form.unit]={mode:form.mode,price:form.price,start:form.start,hours:Number(form.hours),withCap:form.withCap,cap:form.cap};
    store(FORMS,JSON.stringify(Object.fromEntries(Object.entries(map).slice(-20))));
  }
  // Lo que se acepta es lo que se ha leído (sheet.seen: la versión del intercambio o la oferta que se aceptaba). Si cambia
  // con la hoja abierta, se avisa y el botón pasa a pedir que se revise: ningún toque confirma lo que no se ha visto.
  const current=view=>view.type==='trade'?room?.version:board.sellNow?.[view.unit.split(':')[0]];
  const again=text=>`<p class="mk-warn" role="alert">${icon('aviso')}<span>${text}</span></p>`,REREAD=`<button type="button" class="mk-btn primary" data-reread>${t`Revisar el cambio`}</button>`;
  // Se pidió comprar (sheet.want) y la unidad ya está entre las propias: la compra llegó aunque se perdiera la respuesta.
  const arrived=()=>{
    const want=sheet.want;
    if(!want||!board.units.some(one=>one.edition===want.edition&&one.serial===want.serial))return null;
    sheet={type:'done',...want};return SHEETS.done();
  };
  const SHEETS={
    buy(){
      if(lowLevel())return gone(t('Todavía no puedes comprar'),lowLevel());
      const listing=board.listings.find(one=>one.id===sheet.id);
      if(!listing||listing.buyNow==null)return arrived()||gone(t('Ya no está en venta'),t('Alguien se te ha adelantado o el vendedor la ha retirado.'));
      const mine=reachOf(listing),short=listing.buyNow-mine,block=sellBlock(),rules=board.rules;
      const resale=block?.why==='nivel'?t`Para volver a venderla hace falta el nivel ${rules.level} (tienes el ${board.level}). De cada venta, el mercado se queda un ${rules.fee} %.`
        :block?.why==='cuenta'?t`Para volver a venderla hace falta una cuenta con el correo comprobado. De cada venta, el mercado se queda un ${rules.fee}\u00a0%.`:t`Si más adelante la vendes, el mercado se queda un ${rules.fee}\u00a0% del precio.`;
      // Si en el armario queda nueva y más barata, se dice antes de pagar de más (allí no se elige el número).
      const fresh=newOf(listing.edition),closet=fresh.can&&fresh.edition.price<listing.buyNow?`<div class="mk-note with-btn"><p>${t`Nueva, en el armario, cuesta <b>${coins(fresh.edition.price)}</b>: ${coins(listing.buyNow-fresh.edition.price)} menos. Allí no eliges el número (te toca el siguiente libre) y es una por cuenta.`}</p><button type="button" class="mk-btn small" data-armario="${listing.edition}">${t`Ir al armario`}</button></div>`:'';
      return {title:t('Comprar ya'),body:`${head(listing.edition,listing.serial)}<div data-live="cuenta">${lines([[t('Precio'),coins(listing.buyNow)],[t('Tu saldo'),coins(mine)]])}
${short>0?`<p class="mk-fine bad">${t`No te llegan los faradios.`}</p><p class="mk-fine">${t`Se ganan jugando: con los retos, las rachas y las misiones. También puedes hacer una oferta más baja y esperar a que un vendedor acepte.`}</p><button type="button" class="mk-link" data-earn>${t`Salir del mercado e ir a jugar`}</button>`
  :`<p class="mk-fine">${t`La unidad irá a tu armario al momento.`}${listing.winning?t(' Tu puja en esta subasta se te devuelve.'):''} ${resale}</p>`}${closet}</div>`,
        foot:`${short>0?total(t('Te faltan'),coins(short),'','bad'):total(t('Te quedarán'),coins(mine-listing.buyNow),t('La compra es inmediata y no se puede deshacer.'))}<button type="button" class="mk-btn" data-close>${sheet.back?t('Volver'):t('Cancelar')}</button>${short>0?`<button type="button" class="mk-btn primary" data-offer="${listing.edition}">${t`Hacer una oferta`}</button>`:`<button type="button" class="mk-btn primary" data-confirm${busy?' disabled':''}>${busy?t('Comprando…'):t`Comprar por ${coins(listing.buyNow)}`}</button>`}`};
    },
    bid(){
      if(lowLevel())return gone(t('Todavía no puedes pujar'),lowLevel());
      const listing=board.listings.find(one=>one.id===sheet.id),rules=board.rules;
      if(!listing||!isAuction(listing)||listing.endsAt<=now())return arrived()||gone(t('La subasta ha terminado'),t('Ya no se puede pujar por esta unidad.'));
      const status=`<div class="mk-pair"><div><small>${listing.topBid?t('Puja actual'):t('Precio inicial')}</small><b>${coins(listing.topBid||listing.startBid)}</b><small>${listing.bids?plural(listing.bids,t('1 puja'),t`${int(listing.bids)} pujas`):t('Sin pujas todavía')}</small></div><div><small>${t`Termina en`}</small><b>${clock(listing.endsAt,listing.id,true)}</b></div></div>`;
      if(listing.winning)return {title:t('Vas ganando'),body:`${head(listing.edition,listing.serial)}<div data-live="estado">${status}</div><p class="mk-lead">${t`Tu puja de ${coins(listing.topBid)} es la más alta. Si nadie te supera antes de que termine, es tuya.`}</p>`,foot:`<button type="button" class="mk-btn primary" data-close>${t`Entendido`}</button>`};
      const flawed=flaw(sheet.amount,t`Escribe tu puja: como mínimo, ${int(listing.minBid)}\u00a0≈.`),amount=flawed?NaN:Number(sheet.amount),enough=!flawed&&amount>=listing.minBid;
      // buys = la cifra llega al «Comprar ya»: se compra por ese precio, no por lo escrito.
      const buys=enough&&listing.buyNow!=null&&amount>=listing.buyNow,cost=buys?listing.buyNow:amount,short=enough?Math.max(0,cost-have()):0;
      // wild = una cifra muy por encima de la mínima: suele ser un cero de más, y en una subasta se paga lo que se puja.
      // Se pide pulsar dos veces.
      const wild=enough&&!short&&!buys&&amount>=listing.minBid*1.5&&amount-listing.minBid>=100,sure=wild&&sheet.sure===String(amount);
      const note=flawed||(!enough?['bad',t`La puja mínima es de ${coins(listing.minBid)}.`]
        :buys?['ok',t`Con esa cantidad llegas al precio de «Comprar ya»: te la llevas al momento por ${coins(listing.buyNow)}, no por más.`]
        :short?['bad',t`Te faltan ${coins(short)} para esa puja. Los faradios se ganan jugando.`]
        :wild?['warn',t`Es mucho más que la puja mínima (${coins(listing.minBid)}). Si ganas, pagas lo que has pujado: revisa la cifra.`]
        :['',t`Si ganas, pagas lo que has pujado. Apartamos ${coins(amount)} de tu saldo mientras vayas ganando; si alguien puja más, vuelven al momento.`]);
      // Atajos: la mínima y las dos cifras redondas siguientes.
      const unit=listing.minBid<200?10:listing.minBid<2000?50:listing.minBid<10000?100:listing.minBid<100000?500:5000,up=Math.floor(listing.minBid/unit)*unit+unit;
      const quick=[listing.minBid,up,up+unit].filter(value=>value<=rules.maxPrice&&(listing.buyNow==null||value<listing.buyNow));
      return {title:t('Pujar'),steady:true,bad:(flawed&&flawed[0]==='bad')||(!flawed&&(!enough||short))?'amount':'',body:`${head(listing.edition,listing.serial)}
<div data-live="estado">${status}${sheet.note?`<p class="mk-warn" role="alert">${icon('aviso')}<span>${leida(sheet.note)}</span></p>`:''}</div>
<div class="mk-field"><label for="mk-f-amount">${t`Tu puja`}</label>${stepper('amount',sheet.amount,true)}<div data-live="minimo"><small>${listing.topBid?t`Como mínimo, ${coins(listing.minBid)}: cada puja tiene que superar a la anterior en un ${rules.step}\u00a0% al menos.`:t`Como mínimo, ${coins(listing.minBid)}, que es el precio inicial.`}</small><div class="mk-chips" role="group" aria-label="${t`Cifras rápidas`}">${quick.map((value,i)=>`<button type="button" data-set="${value}" data-for="amount"${i?'':` aria-label="${t`La mínima: ${int(value)} faradios`}"`}>${coins(value)}</button>`).join('')}</div></div></div>
${noteZone('amount',say(note))}
<div data-live="extra">${listing.buyNow!=null&&!buys?`<button type="button" class="mk-link" data-buy="${listing.id}"><span>${t`O cómprala ya por ${coins(listing.buyNow)}, sin esperar`}</span></button>`:''}</div>
<p class="mk-fine quiet">${t`Si alguien puja en el último minuto, el reloj vuelve a 1 minuto para que dé tiempo a responder.`}</p>`,
        foot:`${short?total(t('Te faltan'),coins(short),t`Tu saldo: ${coins(have())}`,'bad'):total(t('Te quedarán'),enough?coins(have()-cost):'—',`${t`Tu saldo: ${coins(have())}`}${buys?'':t(' · Una puja no se puede retirar')}`)}<button type="button" class="mk-btn" data-close>${t`Cancelar`}</button><button type="button" class="mk-btn primary" data-confirm${wild?` data-risky="${amount}"`:''}${!enough||short||busy?' disabled':''}>${busy?(buys?t('Comprando…'):t('Pujando…')):buys?t`Comprar ya por ${coins(listing.buyNow)}`:sure?t`Sí, pujar ${coins(amount)}`:enough?t`Pujar ${coins(amount)}`:t('Pujar')}</button>`};
    },
    sell(){
      const [edition,text]=sheet.unit.split(':'),serial=Number(text),unit=board.units.find(one=>one.edition===edition&&one.serial===serial);
      if(!unit)return gone(t('Ya no tienes esta unidad'),t('Puede que la hayas vendido o intercambiado.'));
      const current=unit.listing?board.listings.find(one=>one.id===unit.listing):null;
      // Cambiar el precio vale mientras siga en venta a precio fijo; poner en venta, mientras no lo esté ya.
      if(sheet.replace?(!current||current.id!==sheet.replace||isAuction(current)):!!unit.listing)return sheet.replace?gone(t('Ya no se puede cambiar'),t('Puede que se acabe de vender o que ya no esté en venta.')):gone(t('Ya está en venta'),t`Para cambiar el precio, usa «Cambiar precio» en su ${ANUNCIO} o retírala de la venta.`);
      const block=sellBlock(),rules=board.rules,one=statOf(edition),top=board.sellNow?.[edition]||0,floor=cheapest(edition)?.buyNow??null,low=serial<=LOW,shop=piece(edition)?.edition,fresh=one?one.total-one.minted:0;
      if(block&&block.why!=='tope')return gone(t('Todavía no puedes vender'),block.text);
      const instant=top?`<div class="mk-instant${low?' calm':''}"><div><b>${t`Un comprador ofrece ${coins(top)}`}</b><p>${t`Es por cualquier unidad. Si aceptas, recibes ${coins(netOf(top))} ahora mismo.`}${low?t(' Ojo: la tuya es un número bajo y suele valer más.'):''}</p></div><button type="button" class="mk-btn small" data-sellnow="${sheet.unit}">${t`Aceptar oferta`}</button></div>`:'';
      // Con el tope de anuncios lleno no se puede poner otra en venta, pero sí aceptar una oferta (y cambiar un precio).
      if(block&&!sheet.replace)return {title:t('Vender'),body:`${head(edition,serial)}${instant}<p class="mk-warn">${icon('aviso')}<span>${block.text}</span></p>`,foot:`<button type="button" class="mk-btn primary" data-close>${t`Entendido`}</button>`};
      const auction=sheet.mode==='subasta'&&!sheet.replace,check=sellCheck(auction?sheet:{...sheet,mode:'fijo'});
      // Referencias de precio. De un número bajo, lo que piden y lo que se ha pagado por otros números bajos.
      const lowAsk=low?offersOf(edition).filter(listing=>listing.serial<=LOW&&!listing.mine&&listing.buyNow!=null).sort((a,b)=>a.buyNow-b.buyNow)[0]:null,lowSold=low?board.sales.find(sale=>sale.edition===edition&&sale.serial<=LOW):null;
      const hints=[lowAsk?[t`Piden por la n.º ${lowAsk.serial}`,lowAsk.buyNow]:null,lowSold?[t`Se pagó por la n.º ${lowSold.serial}`,lowSold.price]:null,floor!=null?[low?t('Una normal, la más barata'):t('La más barata en venta'),floor]:null,one?.last!=null?[low?t('Una normal, última venta'):t('Última venta'),one.last]:null,!low&&one?.avg7!=null&&one.avg7!==one.last?[t('Precio medio de 7 días'),one.avg7]:null,!low&&shop&&fresh>0?[t('Nueva en el armario'),shop.price]:null].filter(Boolean);
      // advice = lo que conviene saber del precio escrito (va justo debajo del campo). accept = alguien ya paga eso o
      // más: lo que toca es aceptar su oferta. risky = un precio disparatado, por abajo (menos de la mitad de lo que se
      // paga) o por arriba (más de cinco veces; en un número bajo, más de veinticinco): suele ser un cero de menos o de
      // más, así que se pide pulsar dos veces.
      let advice='',gets=total(auction?t('Si se vende, recibes al menos'):t('Tú recibes'),'—'),accept=false,risky=false;
      const reference=one?.last??floor,named=one?.last!=null?t('la última venta'):t('la más barata en venta');
      if(check.ok&&!auction){
        const price=check.buyNow,cheaper=offersOf(edition).filter(listing=>listing.buyNow!=null&&!listing.mine&&listing.buyNow<price).length;
        accept=top>0&&price<=top;
        const cheap=!accept&&!low&&reference>0&&price<reference*.5,dear=!accept&&reference>0&&price>reference*(low?25:5),again=sheet.sure===String(price)?t(' Si de verdad es el precio que quieres, pulsa otra vez.'):t(' Revisa la cifra.');
        risky=cheap||dear;
        advice=accept?['warn',t`Un comprador ya ofrece ${coins(top)}, igual o más que tu precio. Acepta su oferta y cobras ahora: si la pones en venta por menos, cualquiera podría llevársela más barata.`]
          :cheap?['warn',t`Es menos de la mitad de lo que se está pagando (${named}: ${coins(reference)}). Una venta no se puede deshacer.${again}`]
          :dear?['warn',t`Es más de ${low?t('veinticinco veces lo que se paga por una unidad normal'):t('cinco veces lo que se está pagando')} (${named}: ${coins(reference)}): es muy difícil que se venda.${again}`]
          :low?''
          :reference&&price<reference*.7?['warn',t`Es bastante menos de lo que se está pagando (${named}: ${coins(reference)}). Revisa el precio antes de seguir.`]
          :reference&&price>reference*2?['',t`Es mucho más de lo que se está pagando (${named}: ${coins(reference)}): puede tardar en venderse.`]
          :cheaper?['',cheaper===1?t('Hay 1 unidad más barata que la tuya: se venderá antes.'):t`Hay ${int(cheaper)} unidades más baratas que la tuya: se venderán antes.`]
          :shop&&fresh>0&&price>shop.price?['',t`Aún quedan ${int(fresh)} nuevas en el armario por ${coins(shop.price)} (una por cuenta, desde el nivel ${shop.level}). Por más de eso te la comprará sobre todo quien no pueda comprarla allí.`]:'';
        // Si lo que toca es aceptar la oferta, el pie dice lo que se cobra aceptándola, no lo que daría el precio escrito.
        gets=accept?total(t('Si aceptas la oferta, recibes'),coins(netOf(top)),t`Con tu precio de ${coins(price)} recibirías ${coins(netOf(price))}`)
          :total(t('Tú recibes'),coins(netOf(price)),t`El comprador paga ${coins(price)} · comisión del ${rules.fee}\u00a0%: −${coins(feeOf(price))}`);
      }else if(check.ok){
        const start=check.startBid;
        advice=top>0&&start<top?['warn',t`El precio inicial está por debajo de lo que ya ofrece un comprador (${coins(top)}). Si solo llega una puja, cobrarías menos que aceptando su oferta.`]
          :reference>0&&start>reference*(low?25:5)?['warn',t`El precio inicial es muchísimo más de lo que se está pagando (${named}: ${coins(reference)}): es muy difícil que alguien puje. Revisa la cifra.`]:'';
        gets=total(t('Si se vende, recibes al menos'),coins(netOf(start)),t`Comisión del ${rules.fee}\u00a0% del precio final${check.buyNow!=null?t` · con «Comprar ya», recibes ${coins(netOf(check.buyNow))}`:''}`);
      }
      // Bajo cada campo, su error (en rojo) o, si no lo hay, el consejo sobre el precio.
      const zone=(field,main)=>noteZone(field,!check.ok&&check.field===field?say(check.note):main?say(advice):'');
      return {title:sheet.replace?t('Cambiar precio'):t('Vender'),tall:true,bad:!check.ok&&check.note[0]==='bad'?check.field:'',body:`${head(edition,serial)}${low?`<p class="mk-note">${t`Es un <b>número bajo</b> (del 1 al ${LOW}): suelen pagarse bastante más que una unidad normal, así que el precio lo decides tú.`}</p>`:''}${instant}
${sheet.replace?'':`<fieldset class="mk-opts"><legend>${t`¿Cómo quieres venderla?`}</legend><button type="button" aria-pressed="${!auction}" data-mode="fijo"><b>${t`Comprar ya`}</b><small>${t`Precio fijo: tú lo pones y el primero que lo pague se la lleva.`}</small></button><button type="button" aria-pressed="${auction}" data-mode="subasta"><b>${t`Subasta`}</b><small>${t`Los jugadores pujan durante un tiempo. Gana la puja más alta.`}</small></button></fieldset>`}
${auction?`<div class="mk-field"><label for="mk-f-start">${t`Precio inicial`}</label>${stepper('start',sheet.start,true)}<small>${t`La primera puja tiene que ser al menos esta.`}</small>${zone('start',true)}</div>
<div class="mk-field"><span id="mk-l-hours">${t`Duración`}</span><div class="mk-chips" role="group" aria-labelledby="mk-l-hours">${rules.hours.map(hours=>`<button type="button" aria-pressed="${Number(sheet.hours)===hours}" data-hours="${hours}">${hoursLabel(hours)}</button>`).join('')}</div></div>
<div class="mk-field"><button type="button" class="mk-check" aria-pressed="${sheet.withCap}" data-cap><i aria-hidden="true"></i>${t`Añadir también «Comprar ya»`}</button>${sheet.withCap?`<label for="mk-f-cap" class="sr-only">${t`Precio de «Comprar ya»`}</label>${stepper('cap',sheet.cap)}<small>${t`Quien pague este precio se la lleva sin esperar al final.`}</small>${zone('cap')}`:''}</div>${refs(hints,'start',t('Para orientarte (toca un precio para ponerlo de precio inicial)'))}`
  :`<div class="mk-field"><label for="mk-f-price">${sheet.replace?t('Precio nuevo'):t('Precio')}</label>${stepper('price',sheet.price,true)}${zone('price',true)}</div>${refs(hints,'price')}`}
<p class="mk-fine quiet">${auction?t`Dura ${hoursLabel(Number(sheet.hours))}. Si nadie puja, vuelve a tu armario. <b>Con pujas ya no se puede retirar</b>: se la lleva la puja más alta. `:''}${t`Mientras esté en venta no podrás llevarla puesta.`}${auction?'':t(' Puedes cambiar el precio o retirarla cuando quieras.')}</p>`,
        foot:`${gets}<button type="button" class="mk-btn" data-close>${sheet.back?t('Volver'):t('Cancelar')}</button>${accept?`<button type="button" class="mk-btn primary" data-sellnow="${sheet.unit}">${t`Aceptar la oferta de ${coins(top)}`}</button>`
          :`<button type="button" class="mk-btn primary" data-confirm${risky?` data-risky="${check.buyNow}"`:''}${!check.ok||busy?' disabled':''}>${busy?t('Un momento…'):risky&&sheet.sure===String(check.buyNow)?t`Sí, vender por ${coins(check.buyNow)}`:sheet.replace?t('Cambiar el precio'):auction?t('Empezar subasta'):t('Poner en venta')}</button>`}`};
    },
    sellnow(){
      const [edition,text]=sheet.unit.split(':'),serial=Number(text),top=board.sellNow?.[edition],unit=board.units.find(one=>one.edition===edition&&one.serial===serial);
      const listing=unit?.listing?board.listings.find(one=>one.id===unit.listing):null;
      if(!unit)return gone(t('Ya no tienes esta unidad'),t('Puede que la hayas vendido o intercambiado.'));
      if(unit.listing&&(!listing||listing.bids))return gone(t('Ahora no se puede'),t('Está en una subasta con pujas (o a punto de cerrarse): ya no se puede retirar para venderla así.'));
      if(!top)return gone(t('Ya no hay ofertas'),t('Quien ofrecía ha cancelado o ya ha comprado otra unidad.'));
      const fee=feeOf(top),low=serial<=LOW,changed=sheet.seen!==top;
      return {title:t('Aceptar oferta'),body:`${head(edition,serial)}<div data-live="cuenta">${changed||sheet.changed?again(t('La oferta ha cambiado. Revísala antes de vender.')):''}${lines([[t('Un comprador ofrece'),coins(top)],[t`Comisión del mercado (${board.rules.fee}\u00a0%)`,`−${coins(fee)}`]])}
${low?`<p class="mk-warn">${icon('aviso')}<span>${t`Tu unidad es un <b>número bajo</b> y esta oferta es por cualquier unidad. Los números bajos suelen venderse por bastante más: piénsalo antes de aceptar.`}</span></p>`:''}
${listing?`<p class="mk-fine">${t`Ahora la tienes ${isAuction(listing)?t('en subasta, sin pujas'):t`en venta por ${coins(listing.buyNow)}`}: al aceptar, ese ${ANUNCIO} se retira.`}</p>`:''}
<p class="mk-fine">${t`Le vendes a quien más ofrece ahora mismo y cobras al momento.`}</p></div>`,
        foot:`${total(t('Recibes ahora'),coins(top-fee),t('La venta es inmediata y no se puede deshacer.'))}<button type="button" class="mk-btn" data-close>${sheet.back?t('Volver'):t('Cancelar')}</button>${changed?REREAD:`<button type="button" class="mk-btn primary" data-confirm${low?` data-risky="${top}"`:''}${busy||sheet.wait?' disabled':''}>${busy?t('Vendiendo…'):low&&sheet.sure===String(top)?t`Sí, vender por ${coins(top)}`:t`Vender por ${coins(top)}`}</button>`}`};
    },
    offer(){
      if(lowLevel())return gone(t('Todavía no puedes hacer ofertas'),lowLevel());
      const edition=sheet.edition,one=statOf(edition);if(!one)return null;
      const rules=board.rules,best=cheapest(edition),mine=board.orders.filter(order=>order.edition===edition),full=board.orders.length>=rules.orders,rival=board.sellNow?.[edition]||0;
      const flawed=flaw(sheet.price,t('Escribe cuánto pagarías como mucho.')),price=flawed?NaN:Number(sheet.price),valid=!flawed;
      // buys = ya hay una en venta por eso o menos: no hace falta esperar, se compra esa (y se ve qué número es).
      const buys=valid&&!!best&&price>=best.buyNow,short=valid&&!buys?Math.max(0,price-have()):0;
      const hints=[one.topOrder!=null?[t('Oferta más alta'),one.topOrder]:null,one.last!=null?[t('Última venta'),one.last]:null,best?[t('En venta desde'),best.buyNow]:null].filter(Boolean);
      // wild = bastante más de lo que se paga y sin nadie que venda a ese precio: suele ser un cero de más.
      const wild=valid&&!buys&&!short&&one.last!=null&&price>one.last*1.5&&price-one.last>=100;
      const note=full&&!buys?['bad',t`Ya tienes ${rules.orders} ofertas abiertas, que es el máximo. Cancela alguna para hacer otra.`]
        :flawed||(buys?['ok',t`Hay una en venta por ${coins(best.buyNow)} (la n.º ${best.serial}), que es lo que ofreces o menos. No hace falta esperar: puedes comprarla ya.`]
        :short?['bad',t`Te faltan ${coins(short)} para apartar esa oferta.`]
        :wild?['warn',t`Es bastante más de lo que se está pagando (última venta: ${coins(one.last)}). Revisa la cifra antes de seguir.`]
        // rival = lo más que ofrece otro comprador: quien venda acepta primero la oferta más alta (y, si empatan, la más antigua).
        :rival>price?['',t`Otro comprador ofrece más (${coins(rival)}): quien venda aceptará antes su oferta y la tuya esperará detrás. Apartamos ${coins(price)} de tu saldo; puedes cancelarla cuando quieras.`]
        :rival===price?['',t`Otro comprador ya ofrece lo mismo: su oferta es más antigua y va antes que la tuya. Apartamos ${coins(price)} de tu saldo; puedes cancelarla cuando quieras.`]
        :['',t`Apartamos ${coins(price)} de tu saldo hasta que un vendedor acepte. Puedes cancelar la oferta cuando quieras y vuelven a tu saldo.`]);
      const blocked=!valid||!!short||(full&&!buys);
      // Lo que costaría: la oferta o, si ya hay una en venta por eso o menos, su precio. lacking = lo que falta para pagarlo.
      const cost=buys?best.buyNow:price,lacking=valid?Math.max(0,cost-have()):0;
      return {title:t('Hacer una oferta'),steady:true,bad:(flawed&&flawed[0]==='bad')||short?'price':'',body:`${head(edition)}<p class="mk-lead">${t`Di cuánto pagarías por <b>cualquier unidad</b> de este artículo (no eliges el número). Si un vendedor acepta, es tuya al momento, aunque no estés en línea.`}</p>
<div class="mk-field"><label for="mk-f-price">${t`Tu oferta`}</label>${stepper('price',sheet.price,true)}${noteZone('price',`${say(note)}${mine.length&&!buys?`<p class="mk-fine">${t`Ya tienes ${mine.length===1?t`una oferta de ${coins(mine[0].price)}`:t`${mine.length} ofertas`} por este artículo. Esta sería otra más: no la sustituye.`}</p>`:''}`)}</div>${refs(hints,'price')}
<p class="mk-fine quiet">${t`Las ofertas no caducan: siguen abiertas hasta que un vendedor acepte o las canceles.`}</p>`,
        foot:`${lacking?total(t('Te faltan'),coins(lacking),t`Tu saldo: ${coins(have())}`,'bad'):total(t('Te quedarán'),valid?coins(have()-cost):'—',`${t`Tu saldo: ${coins(have())}`}${buys?t(' · comprándola ya'):''}`)}<button type="button" class="mk-btn" data-close>${sheet.back?t('Volver'):t('Cancelar')}</button>${buys?`<button type="button" class="mk-btn primary" data-buy="${best.id}">${t`Comprar ya por ${coins(best.buyNow)}`}</button>`
          :`<button type="button" class="mk-btn primary" data-confirm${blocked||busy?' disabled':''}>${busy?t('Un momento…'):valid?t`Ofrecer ${coins(price)}`:t('Hacer la oferta')}</button>`}`};
    },
    // Antes de confirmar un intercambio se repasa en una hoja qué se da y qué se recibe: no se puede deshacer.
    trade(){
      if(!room||room.status!=='abierto'||!room.other)return gone(t('El intercambio ha cambiado'),t('Ya no se puede confirmar: mira cómo ha quedado.'));
      const me=room.me,other=room.other,theirs=esc(other.name?called(other.name):t('la otra persona')),mine=worth(me.offer),yours=worth(other.offer),myLows=lowsIn(me.offer),theirLows=lowsIn(other.offer);
      // Lo que conviene mirar antes de confirmar: un regalo, dar números bajos sin recibirlos o dar bastante más valor.
      const warn=!other.offer.length&&!me.offer.length?['warn',t('Ahora mismo nadie da nada: hace falta al menos un artículo.')]:!other.offer.length?['warn',t`No recibes nada a cambio: es un regalo tuyo para ${theirs}.`]:!me.offer.length?['',t`No das nada a cambio: es un regalo de ${theirs}.`]
        :myLows>theirLows?['warn',t`Das ${myLows===1?t('un número bajo'):t`${myLows} números bajos`} y recibes ${theirLows===1?t('solo uno'):theirLows?t`solo ${theirLows}`:t('ninguno')}. Un número bajo suele valer bastante más que una unidad normal: el valor orientativo no lo cuenta.`]
        :mine&&yours&&mine>yours*1.5?['warn',t`Según las últimas ventas, lo que das vale bastante más que lo que recibes (${coins(mine)} frente a ${coins(yours)}).`]:'';
      return {title:t('Confirmar el intercambio'),body:`<div data-live="cambio">${sheet.seen!==room.version||sheet.changed?again(t`${theirs} ha cambiado lo que da. Revísalo antes de confirmar.`):''}
<h4 class="mk-sub">${t`Tú das`}</h4>${lot(me.offer,t('Nada.'))}<h4 class="mk-sub">${t`Tú recibes de ${theirs}`}</h4>${lot(other.offer,t('Nada.'))}${say(warn)}</div>
<p class="mk-fine">${t`Solo se mueven artículos, nunca faradios. El cambio se hace cuando confirméis los dos.`}</p>`,
        foot:`${total(t('Al confirmar los dos, se hace el cambio'),'',t('No se puede deshacer.'))}<button type="button" class="mk-btn" data-close>${t`Volver`}</button>${sheet.seen!==room.version?REREAD:`<button type="button" class="mk-btn primary" data-confirm${busy||sheet.wait||(!me.offer.length&&!other.offer.length)?' disabled':''}>${t`Confirmar`}</button>`}`};
    },
    done(){
      return {title:t('¡Es tuya!'),body:`<div class="mk-done"><span class="mk-done-art">${art(sheet.edition,'stage')}</span><p><b>${nameOf(sheet.edition)}</b> · ${numbered(sheet.serial,sheet.edition)}</p><p class="mk-quiet">${t`La has comprado por ${coins(sheet.price)}. Ya está en tu armario: póntela cuando quieras.`}</p></div>`,
        foot:`<button type="button" class="mk-btn" data-armario="${sheet.edition}">${t`Verla en mi armario`}</button><button type="button" class="mk-btn primary" data-close>${t`Seguir en el mercado`}</button>`};
    },
    // El saldo, con lo que está apartado: los faradios de las pujas y las ofertas no se ven en la cifra de arriba.
    wallet(){
      const bids=heldBids(),orders=heldOrders(),held=bids+orders;
      return {title:t('Tus faradios'),body:`${lines([[t('Disponible para gastar'),coins(have()),'total'],bids?[t('Apartado en pujas que vas ganando'),coins(bids)]:null,orders?[t('Apartado en ofertas abiertas'),coins(orders)]:null,held?[t('En total tienes'),coins(have()+held)]:null])}
<p class="mk-fine">${held?t('Lo apartado no se ha gastado: vuelve a tu saldo si te superan en una puja o si cancelas una oferta. Solo se cobra si ganas la subasta o si un vendedor acepta tu oferta.'):t('No tienes nada apartado. Al pujar o al hacer una oferta, esos faradios salen de tu saldo hasta que se resuelve.')}</p>
<p class="mk-fine">${t`Los faradios se ganan jugando: con los retos, las rachas y las misiones.`}</p><button type="button" class="mk-link" data-earn>${t`Salir del mercado e ir a jugar`}</button>`,
        foot:`${held?`<button type="button" class="mk-btn" data-tab="pujas">${t`Ver mis pujas y ofertas`}</button>`:''}<button type="button" class="mk-btn primary" data-close>${t`Entendido`}</button>`};
    },
    // Las novedades que han llegado con el mercado a la vista: se leen aquí, sin perder el sitio por el que se iba. Las
    // mismas quedan después arriba, en su sección, hasta que el jugador las quita. Cada una se pinta con lo que se sabe
    // ahora (la puja más alta, si la subasta sigue abierta), así que la hoja se pone al día sola mientras se lee.
    news(){
      const list=sheet.notes||[];
      if(!list.length)return null;
      return {title:list.length===1?t('Novedad'):t`${list.length} novedades`,body:`<div data-live="novedades"><ul class="mk-inbox" role="list">${list.map(note=>{const [tone,html,action]=noteLine(note);return `<li class="${tone}">${icon(tone==='ok'?'ok':'aviso')}<p>${html}</p>${action}</li>`}).join('')}</ul></div>`,
        foot:`<button type="button" class="mk-btn primary" data-close>${t`Entendido`}</button>`};
    },
    help(){
      const rules=board?.rules||{fee:10,level:10,days:7,max:3,orders:5,step:5};
      return {title:t('Cómo funciona el mercado'),wide:true,body:`<div class="mk-help">
<section><h4>${t`Qué se compra y se vende`}</h4><p>${t`Solo <b>artículos de colección</b>: ropa de edición limitada. De cada artículo hay un número cerrado de unidades y cada una lleva su número, por ejemplo «N.º 37 de 500». Las del 1 al ${LOW} son <b>números bajos</b>: hay muy pocas y los coleccionistas suelen pagarlas mejor. La ropa normal de la tienda y de los cofres no se vende aquí.`}</p></section>
<section><h4>${t`Tres formas de conseguir uno`}</h4><ul><li>${t`<b>Comprar ya.</b> Pagas el precio que pide el vendedor y es tuyo al momento.`}</li><li>${t`<b>Subasta.</b> Pujas contra otros jugadores y, cuando se acaba el tiempo, se lo lleva la puja más alta. Cada puja tiene que superar a la anterior en un ${rules.step}\u00a0% al menos y no se puede retirar. Si te superan, tus faradios vuelven a tu saldo. Si alguien puja en el último minuto, el reloj vuelve a 1 minuto.`}</li><li>${t`<b>Oferta.</b> Dices cuánto pagarías por cualquier unidad de un artículo (no eliges el número). Si un vendedor acepta, es tuyo aunque no estés en línea. No caduca y puedes cancelarla cuando quieras; puedes tener ${rules.orders} abiertas.`}</li></ul><p>${t`Mientras queden unidades nuevas de un artículo, también se pueden comprar en el armario: una por cuenta.`}</p></section>
<section><h4>${t`Desde qué nivel`}</h4><p>${t`Para comprar, vender o intercambiar con otros jugadores hace falta el <b>nivel ${rules.level}</b> y que tu cuenta tenga <b>${rules.days||7} días</b>. Mirar, y retirar lo que tengas en venta, se puede siempre.`}</p></section>
<section><h4>${t`Vender`}</h4><p>${t`Se puede vender desde el nivel ${rules.level}, con ${rules.days||7} días de cuenta y el correo comprobado. Tú eliges entre «Comprar ya» (precio fijo) y subasta. Si un comprador ya tiene hecha una oferta por tu artículo, también puedes <b>aceptarla</b> y cobrar al momento. De cada venta se descuenta una <b>comisión del ${rules.fee}\u00a0%</b>: antes de confirmar siempre ves cuánto recibes.`}${rules.max!=null?t` Puedes tener hasta ${rules.max} unidades en venta a la vez.`:''}</p></section>
<section><h4>${t`Faradios`}</h4><p>${t`Todo se paga con faradios ${COIN}, la moneda del juego, que se ganan jugando: con los retos, las rachas y las misiones. <b>Aquí no se usa dinero de verdad</b>: nada se compra ni se vende por euros. Lo que apartas en una puja o en una oferta sale de tu saldo hasta que se resuelve: lo ves tocando tu saldo, arriba.`}</p></section>
<section><h4>${t`Deseados`}</h4><p>${t`El corazón guarda un artículo en tus deseados. Con el filtro «Mis deseados» ves solo lo que hay en venta de ellos.`}</p></section>
<section><h4>${t`Intercambios y vitrinas`}</h4><p>${t`En <b>Intercambios</b> cambias artículos con otro jugador, sin faradios. En <b>Vitrinas</b> enseñas tu colección y ves las de los demás.`}</p></section></div>`,
        foot:`<button type="button" class="mk-btn primary" data-close>${t`Entendido`}</button>`};
    }
  };
  // Una hoja que se abre desde otra (comprar desde la de hacer una oferta, por ejemplo) lleva una flecha para volver.
  // wide = más ancha (la ayuda); tall = de alto fijo (vender); steady = reserva sitio para la nota del campo, y así los
  // botones no se mueven cuando la nota cambia de largo (pujar y hacer una oferta).
  const sheetHtml=view=>`<div class="mk-sheet-back" data-close></div><section class="mk-sheet${view.wide?' wide':''}${view.tall?' tall':''}${view.steady?' steady':''}" role="dialog" aria-modal="true" aria-labelledby="mk-sheet-title" tabindex="-1"><header class="mk-sheet-head">${sheet?.back?`<button type="button" class="mk-x" data-close aria-label="${t`Volver`}">${icon('atras')}</button>`:''}<h3 id="mk-sheet-title">${view.title}</h3><button type="button" class="mk-x" data-close-all aria-label="${t`Cerrar`}"><i class="icon-x" aria-hidden="true"></i></button></header><div class="mk-sheet-body">${view.body}</div><footer class="mk-sheet-foot" data-live="pie">${view.foot||''}</footer></section>`;
  const zones=root=>[...root.querySelectorAll('[data-live]')];
  // Marca el campo que tiene un error, para quien no ve el color.
  const mark=view=>{for(const input of sheetBox.querySelectorAll('[data-field]'))input.setAttribute('aria-invalid',String(view.bad===input.dataset.field))};
  function hideSheet(){sheet=null;sheetBox.hidden=true;sheetBox.innerHTML='';document.body.classList.remove('market-sheet-open')}
  // keep = es la misma hoja que ya estaba (se ha cambiado una opción): se queda donde estaba desplazada.
  function drawSheet(keep){
    const view=sheet&&SHEETS[sheet.type]?.();
    if(!view){hideSheet();return}
    // El foco vuelve al mismo control solo si es la misma hoja; en una hoja nueva va a la hoja. Se busca dentro de la
    // hoja: el fondo oscuro también lleva data-close y no puede recibir el foco.
    const active=document.activeElement,key=keep&&sheetBox.contains(active)?keyOf(active):'',scroll=keep?sheetBox.querySelector('.mk-sheet-body')?.scrollTop||0:0;
    sheetBox.hidden=false;document.body.classList.add('market-sheet-open');sheetBox.classList.remove('opening');sheetBox.innerHTML=sheetHtml(view);mark(view);
    if(scroll)sheetBox.querySelector('.mk-sheet-body').scrollTop=scroll;
    const next=(key&&sheetBox.querySelector('.mk-sheet '+key))||sheetBox.querySelector('.mk-sheet');next?.focus({preventScroll:true});
    if(next?.matches('input'))next.setSelectionRange(next.value.length,next.value.length);
  }
  // Repinta solo las zonas vivas: lo escrito y el foco se quedan donde estaban.
  function patchSheet(){
    if(!sheet)return;
    const view=SHEETS[sheet.type]?.();if(!view){closeSheet();return}
    const fresh=document.createElement('template');fresh.innerHTML=sheetHtml(view);
    const current=zones(sheetBox),coming=zones(fresh.content);
    if(sheetBox.hidden||current.length!==coming.length||current.some((zone,i)=>zone.dataset.live!==coming[i].dataset.live)||sheetBox.querySelector('#mk-sheet-title')?.innerHTML!==fresh.content.querySelector('#mk-sheet-title').innerHTML){drawSheet(true);return}
    const active=document.activeElement,key=sheetBox.contains(active)&&!active.matches('input')?keyOf(active):'';
    current.forEach((zone,i)=>{if(zone.innerHTML!==coming[i].innerHTML)zone.innerHTML=coming[i].innerHTML});mark(view);
    if(key&&!sheetBox.contains(document.activeElement))(sheetBox.querySelector('.mk-sheet '+key)||sheetBox.querySelector('.mk-sheet'))?.focus({preventScroll:true});
  }
  function openSheet(next,from){
    const fresh=sheetBox.hidden,within=!!sheet&&!!from&&sheetBox.contains(from)&&['offer','bid','sell','buy','news'].includes(sheet.type);
    // Desde dentro de otra hoja: se apila (un solo nivel) para poder volver; si ya se venía de esa, se vuelve a ella.
    // via = el botón por el que se sale de la primera: al volver, el foco regresa a él.
    if(within&&sheet.back?.type===next.type){sheet=sheet.back;drawSheet();return}
    if(within){next.back={...sheet,back:null};next.via=keyOf(from)}
    if(!sheet){opener=from||document.activeElement;openerSpot=spotOf(opener)}
    sheet=next;drawSheet();
    // Solo se anima al abrirse, no cada vez que se repinta por dentro.
    if(fresh&&sheet)sheetBox.classList.add('opening');
    const first=fine&&sheetBox.querySelector('[data-autofocus]');if(first){first.focus({preventScroll:true});first.select()}
  }
  // quiet = sin devolver el foco (se va a otra parte enseguida).
  function closeSheet(quiet){
    if(!sheet&&sheetBox.hidden)return;
    const was=sheet;hideSheet();
    // Quien ha leído «Saber más» desde la bienvenida ya no necesita la bienvenida.
    if(was?.type==='help'&&was.intro&&!stored(INTRO)){store(INTRO,'1');if(!shell.hidden&&board){draw();main.scrollTop=0}}
    // El foco vuelve al botón que abrió la hoja; si ya no está a la vista, a su equivalente o al contenido.
    const back=visible(opener)?opener:findSpot(openerSpot);opener=null;openerSpot=null;
    if(!quiet)(visible(back)?back:main).focus({preventScroll:true});
  }
  // Cancelar, la × de fondo y Escape: vuelven a la hoja anterior si la hay (con el foco en el botón por el que se salió
  // de ella); si no, cierran.
  function dismissSheet(){
    if(!sheet?.back){closeSheet();return}
    const via=sheet.via;sheet=sheet.back;drawSheet();
    if(via)sheetBox.querySelector('.mk-sheet '+via)?.focus();
  }
  function setField(field,value){
    sheet[field]=String(value);sheet.note='';sheet.sure='';
    const input=sheetBox.querySelector(`[data-field="${field}"]`);if(input)input.value=pretty(sheet[field]);
    patchSheet();
  }
  // Subir o bajar una cifra un paso (los botones − y + y las flechas del teclado), siempre a números redondos.
  function nudge(field,way){
    const current=wholeNumber(sheet[field])||0,size=stepOf(current),lowest=sheet.type==='bid'?(board.listings.find(one=>one.id===sheet.id)?.minBid||1):1;
    setField(field,Math.min(board.rules.maxPrice,Math.max(lowest,way>0?Math.floor(current/size)*size+size:Math.ceil(current/size)*size-size)));
  }

  // ---------- Pintar
  // El saldo de la cabecera: lo disponible y, si hay faradios apartados en pujas u ofertas, cuántos (al tocarlo, el detalle).
  function drawPill(){
    if(!pill)return;
    const held=heldBids()+heldOrders();
    pill.innerHTML=`<span class="mk-wallet-have">${coins(have())}</span>${held?`<span class="mk-wallet-held">${icon('candado')}${int(held)}<span class="mk-wallet-word">${t` apartados`}</span></span>`:''}`;
    pill.setAttribute('aria-label',t`Tu saldo: ${int(have())} faradios${held?t`, y ${int(held)} apartados en pujas y ofertas`:''}. Ver el detalle.`);
  }
  function drawNav(){
    const ready=linked()&&!!board;nav.hidden=!ready;if(!ready){nav.innerHTML='';return}
    const counts={vender:board.mine.filter(one=>one.status==='activo').length,pujas:board.bids.length+board.orders.length,intercambios:(swaps?.trades||[]).filter(one=>one.status==='abierto').length};
    // El contador va en coral cuando hay algo que mirar: una puja superada, o pujas nuevas en una subasta propia.
    const what={vender:[t('en venta'),t('en venta')],pujas:[t('puja u oferta'),t('pujas y ofertas')],intercambios:[t('abierto'),t('abiertos')]};
    const hot={pujas:board.bids.some(one=>!one.winning)?t(', te han superado en alguna'):'',vender:inbox.some(note=>note.kind==='pujada'&&!waiting.has(note))?t(', han pujado en alguna'):''};
    nav.innerHTML=TABS.map(([id,label])=>`<button type="button" data-tab="${id}"${tab===id?' aria-current="page"':''}>${icon(id)}<span>${label}</span>${counts[id]?`<i${hot[id]?' class="hot"':''}>${counts[id]}<span class="sr-only"> ${what[id][counts[id]===1?0:1]}${hot[id]||''}</span></i>`:''}</button>`).join('');
  }
  const gate=()=>{
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date()),out=Object.values(Avatar.EDITIONS||{}).filter(edition=>edition.from<=today).slice(0,3);
    return `<section class="mk-hero">${out.length?`<div class="mk-hero-art">${out.map(edition=>`<span>${art(edition.id)}</span>`).join('')}</div>`:''}<h3>${t`Entra para usar el mercado`}</h3><p>${t`Aquí los jugadores compran, venden e intercambian artículos de colección: ropa de edición limitada, con cada unidad numerada. Con tu cuenta se guardan tus faradios y tus artículos.`}</p><button type="button" class="mk-btn primary big" data-login>${t`Entrar o crear cuenta`}</button></section>`;
  };
  const loading=()=>`<div class="mk-skel" role="status" aria-label="${t`Cargando el mercado`}"><span></span><span></span><span></span><span></span></div>`;
  const broken=()=>`<section class="mk-hero"><h3>${t`El mercado no responde`}</h3><p>${t`No se ha podido cargar ahora mismo. Suele arreglarse solo en unos segundos.`}</p><button type="button" class="mk-btn primary" data-retry data-reintentar>${t`Reintentar`}</button></section>`;
  // En la app abierta sin conexión no se sabe si hay cuenta: no se pide entrar, se espera a que vuelva.
  const offline=()=>window.FaradayApp?.conectada===false,noSignal=()=>`<section class="mk-hero"><h3>${t`Sin conexión`}</h3><p>${t`El mercado se abre solo en cuanto vuelva la conexión.`}</p></section>`;
  const PAGES={comprar:buyTab,vender:sellTab,pujas:bidsTab,intercambios:swapsTab,vitrinas:galleryTab};
  function draw(){
    drawPill();
    // Si el foco estaba en la página, no se pierde al repintarla: vuelve a su control, a su fila o, al menos, al contenido.
    const spot=spotOf(document.activeElement);
    drawNav();
    main.innerHTML=!linked()?offline()?noSignal():gate():!board?(failed?broken():loading()):`${notices()}${item?itemPage():PAGES[tab]()}`;
    drawFresh();
    if(spot&&!layout.contains(document.activeElement))(findSpot(spot)||main).focus({preventScroll:true});
    stale=false;
  }
  // Al cambiar de sitio entran los avisos que estaban esperando: ahí la página cambia entera y no molesta.
  function go(next){
    settle();tab=next;item='';focus=0;limit=PAGE;asking='';
    if(next==='vitrinas'){shown=null;loadGallery()}
    if(next==='intercambios'){loadSwaps();if(room)watch()}
    draw();main.scrollTop=0;
  }
  function openItem(edition,serial=0){
    settle();if(!item)backScroll=main.scrollTop;
    item=edition;focus=serial;limit=PAGE;asking='';draw();main.scrollTop=0;main.querySelector('[data-back]')?.focus({preventScroll:true});
  }
  function closeItem(){
    const was=item;settle();item='';focus=0;limit=PAGE;asking='';draw();main.scrollTop=backScroll;backScroll=0;
    (main.querySelector(`[data-item="${CSS.escape(was)}"]`)||main).focus({preventScroll:true});
  }

  // ---------- Datos
  async function load(force){
    if(!linked()){board=null;stamp='';if(!shell.hidden)draw();return 0}
    try{
      const data=await window.Progress.cloud('mercado');skew=data.now-Date.now();loadedAt=Date.now();window.Progress.serverCoins(data.coins);
      // Una subasta cuyo final se ha ido más lejos es que recibió una puja en el último minuto.
      if(board)for(const listing of data.listings){const before=board.listings.find(one=>one.id===listing.id);if(before?.endsAt&&listing.endsAt>before.endsAt)bumped.set(listing.id,listing.endsAt)}
      for(const id of [...bumped.keys()])if(!data.listings.some(one=>one.id===id))bumped.delete(id);
      // Lo que llega con el mercado ya pintado se queda esperando (ver waiting); lo demás se enseña directamente.
      const news=collect(data,!shell.hidden&&!!board),fresh=news.length,next=JSON.stringify({...data,now:0,notices:0}),changed=next!==stamp||fresh>0||!board;
      board=data;stamp=next;failed=false;if(fresh)window.Progress.syncItems();
      // No se repinta si no ha cambiado nada, ni mientras se escribe en un campo: se perdería lo escrito y el foco.
      // Con el buscador a medias sí se pone al día la lista, que es lo que se está mirando.
      if(!shell.hidden&&(force||changed)){if(typing()){stale=true;drawPill();drawFresh();if(!item&&tab==='comprar')paintResults()}else draw();patchSheet()}else drawPill();
      if(fresh&&!shell.hidden)toast(fresh===1?newsText(news[0]):t`Tienes ${fresh} novedades en el mercado.`,true);
      return fresh;
    }catch{failed=!board;if(!shell.hidden&&!board)draw();return 0}
  }
  // Pide una operación al servidor. Devuelve lo que responde, o null si falla (y avisa). Después hay que volver a
  // traer el tablón con load(true).
  async function act(action,extra,failedText,conflict,cut){
    if(busy)return null;busy=true;patchSheet();
    const data=await window.Progress.ask(action,extra,failedText,conflict,null,cut);busy=false;
    if(data&&Number.isInteger(data.coins))window.Progress.serverCoins(data.coins);
    if(data)window.Progress.syncItems();
    return data;
  }
  // La petición puede haber llegado y haberse perdido solo la respuesta (decisión 0158): se vuelve a traer el tablón y, si
  // done(tablón) ve que está hecho, se da lo que habría contestado el servidor. Sin tablón nuevo, o sin hacer, null.
  const landed=done=>async()=>{const old=board;await load();return board&&board!==old&&done(board)||null};
  const unitIn=(data,edition,serial)=>data.units.find(one=>one.edition===edition&&one.serial===serial);
  // Retirada = la unidad que estaba en ese anuncio vuelve a estar libre en el armario.
  const withdrawn=id=>{const mine=board.units.find(one=>one.listing===id);return landed(now=>mine&&unitIn(now,mine.edition,mine.serial)?.listing===null&&{listing:id})};
  // Lo que se hace sin hoja (retirar, cancelar una oferta, deseados): se pide, se avisa y se repinta.
  async function quick(target,action,extra,failedText,conflict,done,cut){
    if(busy)return;
    // El botón se apaga mientras se pide. Un botón apagado puede soltar el foco: al acabar vuelve a él o a su fila.
    const spot=spotOf(target);target.disabled=true;
    const data=await act(action,extra,failedText,conflict,cut);await load(true);
    if(target.isConnected)target.disabled=false;
    if(!sheet&&!shell.hidden&&document.activeElement===document.body)(findSpot(spot)||main).focus({preventScroll:true});
    if(data&&done)toast(done(data));
  }
  // Apunta un anuncio que se retiró solo como paso de otra operación (cambiarle el precio o aceptar una oferta con esa
  // unidad): en el historial no cuenta como retirado.
  const noteMoved=id=>store(MOVED,JSON.stringify([...moved(),id].slice(-60)));
  // Confirmar lo que hay en la hoja. Si falla, la hoja se queda abierta con los datos al día. risky = la cifra que el
  // botón pide confirmar dos veces (un precio muy bajo, una puja muy alta, vender un número bajo a una oferta cualquiera).
  async function confirm(risky){
    const form=sheet;if(!form||busy||form.wait)return;
    if(risky&&form.sure!==risky){form.sure=risky;patchSheet();return}
    // Después de la primera operación, la bienvenida ya sobra.
    const bought=data=>{store(INTRO,'1');sheet={type:'done',edition:data.edition,serial:data.serial,price:data.price}};
    // Antes de comprar se apunta qué y por cuánto, por si la respuesta se pierde (arrived).
    const wanting=listing=>{if(listing?.buyNow!=null)form.want={edition:listing.edition,serial:listing.serial,price:listing.buyNow}};
    // La hoja ha acabado en «¡Es tuya!» sin respuesta: su aviso sustituye al de «se ha ido la corriente».
    const late=data=>{if(!data&&sheet?.type==='done')toast(t('La compra sí había llegado: ya es tuya.'))};
    const got=()=>landed(now=>form.want&&unitIn(now,form.want.edition,form.want.serial)&&{...form.want});
    if(form.type==='buy'){
      wanting(board.listings.find(one=>one.id===form.id));
      const data=await act('comprar-anuncio',{listing:form.id},t('No se pudo comprar. Inténtalo otra vez.'),t('Esa unidad ya no está en venta.'),got());
      if(data)bought(data);
      await load(true);drawSheet(true);late(data);return;
    }else if(form.type==='bid'){
      const listing=board.listings.find(one=>one.id===form.id),amount=Number(form.amount);if(!listing)return;
      const buys=listing.buyNow!=null&&amount>=listing.buyNow;
      if(buys)wanting(listing);
      const top=landed(now=>{const one=now.listings.find(one=>one.id===form.id);return one?.winning&&one.topBid===amount&&{topBid:amount,endsAt:one.endsAt}});
      const data=buys?await act('comprar-anuncio',{listing:form.id},t('No se pudo comprar. Inténtalo otra vez.'),t('Esa unidad ya no está en venta.'),got()):await act('pujar',{listing:form.id,amount},t('No se pudo pujar. Inténtalo otra vez.'),t('Alguien ha pujado antes o la subasta ha terminado.'),top);
      if(data){
        inbox=inbox.filter(note=>!(note.kind==='superado'&&note.listing===form.id));saveInbox();store(INTRO,'1');
        if(buys||data.bought)bought(data);
        else{
          // Una puja en el último minuto devuelve el reloj a un minuto: se dice, para que no parezca un fallo.
          const extended=data.endsAt>listing.endsAt;if(extended)bumped.set(form.id,data.endsAt);
          closeSheet();toast(t`Puja de ${int(data.topBid)}\u00a0≈ hecha: vas ganando.${extended?t(' Como quedaba menos de un minuto, el reloj ha vuelto a 1 minuto.'):''}`);
        }
      }
      await load(true);
      const fresh=board?.listings.find(one=>one.id===form.id);
      if(!data&&sheet===form&&fresh&&amount<fresh.minBid){form.amount=String(fresh.minBid);form.sure='';form.note=t`Alguien ha pujado antes que tú. Ahora la puja mínima es de ${int(fresh.minBid)}\u00a0≈.`}
      drawSheet(true);late(data);return;
    }else if(form.type==='sell'){
      const auction=form.mode==='subasta'&&!form.replace,check=sellCheck(auction?form:{...form,mode:'fijo'});if(!check.ok)return;
      const [edition,serial]=form.unit.split(':');
      // Cambiar el precio es retirar el anuncio y poner otro: si lo primero falla, no se toca nada.
      if(form.replace){
        const off=await act('retirar',{listing:form.replace},t('No se pudo cambiar el precio. Inténtalo otra vez.'),t('Ya no se puede cambiar: se acaba de vender.'),withdrawn(form.replace));
        if(!off){await load(true);drawSheet(true);return}
      }
      const listedNow=landed(now=>{const id=unitIn(now,edition,Number(serial))?.listing,one=id&&now.listings.find(one=>one.id===id);return one&&one.buyNow===check.buyNow&&one.startBid===check.startBid&&{listing:id}});
      const data=await act('vender',{edition,serial:Number(serial),buyNow:check.buyNow,startBid:check.startBid,hours:check.hours},form.replace?t`El ${ANUNCIO} se ha retirado, pero no se pudo poner el precio nuevo. Vuelve a ponerla en venta.`:t('No se pudo poner en venta. Inténtalo otra vez.'),t('Esa unidad no se puede poner en venta ahora.'),listedNow);
      if(data){
        if(form.replace)noteMoved(form.replace);
        remember({...form,mode:auction?'subasta':'fijo'});closeSheet();if(!item)tab='vender';
        toast(form.replace?t`Precio cambiado: ahora está en venta por ${int(check.buyNow)}\u00a0≈.`:auction?t('Subasta en marcha. Aquí verás las pujas que lleguen.'):t`Ya está en venta por ${int(check.buyNow)}\u00a0≈.`);
      }else form.replace=0;
    }else if(form.type==='sellnow'){
      // Se mira la oferta una vez más antes de tocar nada: si ya no es la que se ha leído, la hoja lo avisa.
      busy=true;patchSheet();await load();busy=false;
      if(sheet!==form)return;
      if(current(form)!==form.seen){patchSheet();return}
      const [edition,text]=form.unit.split(':'),serial=Number(text),listed=unitIn(board,edition,serial)?.listing;
      // Una unidad que está en venta (sin pujas) se retira antes: el servidor solo acepta ofertas con unidades libres.
      if(listed){
        const off=await act('retirar',{listing:listed},t('No se pudo vender. Inténtalo otra vez.'),t('Ya no se puede: tiene pujas o se acaba de vender.'),withdrawn(listed));
        if(!off){await load(true);drawSheet(true);return}
      }
      // Sin respuesta ni al repetirla: la venta está en lo que se ha cerrado desde ahora.
      const known=new Set(board.mine.map(one=>one.id));
      const sold=landed(now=>{const one=now.mine.find(one=>!known.has(one.id)&&one.edition===edition&&one.serial===serial&&one.soldBy==='orden');return one&&{price:one.soldPrice,fee:one.fee}});
      const data=await act('vender-ya',{edition,serial,price:form.seen},t('No se pudo vender. Inténtalo otra vez.'),listed?t`La oferta ha cambiado. Tu unidad ha vuelto a tu armario, sin ${ANUNCIO}.`:t('No se ha vendido: la oferta ha cambiado o ya no está.'),sold);
      if(data){if(listed)noteMoved(listed);closeSheet();toast(t`Vendida por ${int(data.price)}\u00a0≈: recibes ${int(data.price-data.fee)}\u00a0≈.`)}
    }else if(form.type==='offer'){
      const known=new Set(board.orders.map(one=>one.id)),price=Number(form.price);
      // Si alguien vende por ese precio o menos, la oferta compra en el momento: no queda abierta, y lo que hay es una unidad nueva.
      const had=new Set(board.units.filter(one=>one.edition===form.edition).map(one=>one.serial));
      const placed=landed(now=>{
        const one=now.orders.find(one=>!known.has(one.id)&&one.edition===form.edition&&one.price===price);if(one)return {order:one.id,price};
        const sale=now.sales.find(one=>one.edition===form.edition&&one.by==='compra'&&one.price<=price&&!had.has(one.serial)&&unitIn(now,one.edition,one.serial));
        return sale&&{bought:true,edition:sale.edition,serial:sale.serial,price:sale.price};
      });
      const data=await act('ordenar',{edition:form.edition,price},t('No se pudo hacer la oferta. Inténtalo otra vez.'),t`Ya tienes ${board.rules.orders} ofertas abiertas, o ese artículo ya no está.`,placed);
      if(data){store(INTRO,'1');if(data.bought)bought(data);else{closeSheet();toast(t`Oferta hecha: ${int(data.price)}\u00a0≈ apartados de tu saldo.`)}}
    }else if(form.type==='trade'){
      if(!room){closeSheet();return}
      if(current(form)!==form.seen){patchSheet();return}
      closeSheet();
      const done=await swap('intercambio-confirmar',{id:room.id,version:form.seen,ok:true},t('No se ha podido confirmar: algo ha cambiado o alguna unidad ya no está disponible. Revísalo.'));
      if(!done)await swap('intercambio',{id:room.id},'');
      return;
    }else return;
    await load(true);drawSheet(true);
  }
  // Los relojes de las subastas se actualizan cada segundo sin repintar; al terminar alguna, se vuelve a traer el tablón.
  function tick(){
    let ended=false;
    for(const el of layout.querySelectorAll('[data-ends]')){
      const ends=Number(el.dataset.ends),text=left(ends),ms=ends-now(),box=el.closest('.mk-when');
      if(text===t('Terminada')&&el.textContent!==text)ended=true;
      if(el.textContent!==text)el.textContent=text;
      box?.classList.toggle('soon',ms>=LAST&&ms<SOON);box?.classList.toggle('last',ms<LAST);
    }
    if(ended){loadedAt=Date.now();load(true)}
  }
  // Cada cuánto se vuelve a traer el tablón: cada 20 s; cada 10 s si el jugador tiene algo en juego (pujas, ofertas o
  // anuncios) y cada 5 s en los dos últimos minutos de una subasta suya. Con la pestaña oculta no se pide nada.
  function refresh(){
    if(shell.hidden||document.hidden||!linked())return;
    const auctions=board?[...board.bids,...board.mine.filter(one=>one.status==='activo'&&one.startBid!=null)]:[];
    const every=auctions.some(one=>one.endsAt-now()<120000)?5000:board&&(auctions.length||board.orders.length||board.mine.some(one=>one.status==='activo'))?10000:20000;
    if(Date.now()-loadedAt<every)return;
    loadedAt=Date.now();load();if(tab==='intercambios'&&!room)loadSwaps();
  }
  function open(edition){
    if(shell.hidden)cameFrom=document.activeElement;
    if(typeof toggleMenu==='function')toggleMenu(false);
    const profile=document.getElementById('profile-shell');if(profile&&!profile.hidden)document.getElementById('profile-close')?.click();
    item=typeof edition==='string'&&edition?edition:'';focus=0;if(!item)tab='comprar';limit=PAGE;backScroll=0;asking='';closeSheet(true);settle();
    shell.hidden=false;document.body.classList.add('modal-open','market-open');draw();main.scrollTop=0;loadedAt=Date.now();load();
    document.getElementById('market-close')?.focus();
    clearInterval(ticker);clearInterval(refresher);
    ticker=setInterval(tick,1000);refresher=setInterval(refresh,2500);
    loadSwaps();if(room)watch();
  }
  function close(){
    if(shell.hidden)return;
    // La bienvenida que se ha visto en esta visita no vuelve a salir.
    if(greeted){store(INTRO,'1');greeted=false}
    shell.hidden=true;clearInterval(ticker);clearInterval(refresher);clearInterval(poll);hideSheet();opener=null;openerSpot=null;freshBox.hidden=true;
    document.body.classList.remove('market-open','market-news');
    if(['game-shell','duel-shell','profile-shell'].every(id=>document.getElementById(id)?.hidden!==false))document.body.classList.remove('modal-open');
    // El foco vuelve a donde estaba al abrir el mercado o, si eso ya no se puede enfocar (la entrada del menú, que se
    // cierra al entrar y queda oculta e inerte), a otra entrada al mercado o al botón del menú.
    const reachable=el=>el!==document.body&&visible(el)&&!shell.contains(el)&&!el.closest('[inert]')&&getComputedStyle(el).visibility!=='hidden';
    const back=[cameFrom,...document.querySelectorAll('[data-open-market]'),document.getElementById('home-menu-toggle'),document.getElementById('menu-toggle')].find(reachable);
    cameFrom=null;back?.focus({preventScroll:true});
  }

  // ---------- Lo que se toca
  document.addEventListener('click',event=>{const button=event.target.closest('[data-open-market]');if(button){event.preventDefault();open(button.dataset.openMarket||'')}});
  document.getElementById('market-close')?.addEventListener('click',close);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!shell.hidden&&Date.now()-loadedAt>4000){loadedAt=Date.now();load()}});
  document.addEventListener('keydown',event=>{
    if(shell.hidden)return;
    // Escape deshace un solo nivel: la hoja, el «¿seguro?» (el foco vuelve al botón que lo preguntó), la ficha o el
    // mercado. Con una ventana abierta encima (la de la cuenta, la de amigos) o con el foco en otra capa, la tecla es suya.
    if(event.key==='Escape'){
      const active=document.activeElement;
      if(document.querySelector('dialog[open]')||(active&&active!==document.body&&!shell.contains(active)))return;
      if(sheet)dismissSheet();
      else if(asking){const id=asking.startsWith('unlist:')?asking.slice(7):'';asking='';draw();(main.querySelector(id?`[data-unlist="${CSS.escape(id)}"]`:'[data-ask]')||main).focus({preventScroll:true})}
      else if(item)closeItem();else close();
      return;
    }
    if(!sheet){
      // Sin hoja, el tabulador da la vuelta dentro del mercado: lo que hay detrás no se ve. Si el foco está en otra capa
      // que se ha abierto encima (una medalla, la ventana de la cuenta), no se toca.
      const active=document.activeElement,inside=layout.contains(active);
      if(event.key!=='Tab'||document.querySelector('dialog[open]')||(!inside&&active&&active!==document.body))return;
      const stops=[...layout.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href],summary')].filter(el=>!sheetBox.contains(el)&&visible(el));
      if(!stops.length)return;
      // ahead = queda algún control en ese sentido (4 = después del foco en la página, 2 = antes).
      const ahead=mask=>inside&&stops.some(el=>el!==active&&active.compareDocumentPosition(el)&mask);
      if(!ahead(event.shiftKey?2:4)){event.preventDefault();(event.shiftKey?stops.at(-1):stops[0]).focus()}
      return;
    }
    const field=event.target.matches?.('[data-field]')?event.target.dataset.field:'';
    if(field&&(event.key==='ArrowUp'||event.key==='ArrowDown')){event.preventDefault();nudge(field,event.key==='ArrowUp'?1:-1);return}
    // Intro en un campo no confirma (una puja no se puede retirar): lleva al botón, y un segundo Intro lo pulsa.
    if(event.key==='Enter'&&event.target.matches?.('input')){event.preventDefault();sheetBox.querySelector('.mk-sheet-foot .mk-btn.primary:not([disabled])')?.focus();return}
    if(event.key!=='Tab')return;
    // El tabulador no se sale de la hoja.
    const stops=[...sheetBox.querySelectorAll('button:not([disabled]),input,select,a[href]')].filter(el=>el.offsetParent!==null&&!el.classList.contains('mk-sheet-back'));
    if(!stops.length)return;
    const first=stops[0],last=stops.at(-1),active=document.activeElement;
    if(event.shiftKey&&(active===first||!sheetBox.contains(active)||active.classList.contains('mk-sheet'))){event.preventDefault();last.focus()}
    else if(!event.shiftKey&&(active===last||!sheetBox.contains(active))){event.preventDefault();first.focus()}
  });
  layout.addEventListener('click',event=>{
    const target=event.target.closest('button,[data-close]');if(!target||target.disabled||!layout.contains(target))return;
    const data=target.dataset;
    if('closeAll' in data){closeSheet();return}
    if('close' in data){dismissSheet();return}
    if('login' in data){window.Auth?.open?.();return}
    if('retry' in data){failed=false;draw();load(true);return}
    if('help' in data){openSheet({type:'help',intro:data.help==='intro'},target);return}
    if('wallet' in data){openSheet({type:'wallet'},target);return}
    if('earn' in data){close();return}
    // Al armario: a secas o, con un artículo, directamente a esa pieza (para comprarla nueva o para verla puesta).
    if('armario' in data){close();window.Progress?.open?.('armario',data.armario||undefined);return}
    if(!board)return;
    // Las novedades que esperaban se leen en una hoja, sin perder el sitio por el que se iba. A la vez entran arriba,
    // en su sección: la página se queda donde estaba, no baja lo que se estaba mirando.
    if('fresh' in data){
      // tall = el alto de lo pintado, sin el hueco de abajo (que cambia al irse el botón de novedades).
      const tall=()=>main.scrollHeight-parseFloat(getComputedStyle(main).paddingBottom),notes=[...waiting],top=main.scrollTop,was=tall();
      settle();draw();if(top>0)main.scrollTop=top+tall()-was;
      openSheet({type:'news',notes},target);return;
    }
    if(data.tab){closeSheet(true);go(data.tab);return}
    if('back' in data){closeItem();return}
    if(data.dismiss){
      if(data.dismiss==='all'){const out=new Set(scoped().map(([note])=>note));inbox=inbox.filter(note=>!out.has(note))}else inbox.splice(Number(data.dismiss),1);
      saveInbox();draw();return;
    }
    if('introOk' in data){store(INTRO,'1');draw();main.scrollTop=0;(main.querySelector('.mk-card-main')||main).focus({preventScroll:true});return}
    // Los filtros: después de repintar se dice cuántos resultados quedan (para quien no ve la lista).
    if(data.kind){filter.kind=data.kind;limit=PAGE;draw();tell();return}
    if('wished' in data){filter.wished=!filter.wished;limit=PAGE;draw();tell();return}
    if('reach' in data){filter.reach=!filter.reach;limit=PAGE;draw();tell();return}
    if('reset' in data){filter={...filter,q:'',wished:false,reach:false};limit=PAGE;draw();tell();main.querySelector('[data-q]')?.focus({preventScroll:true});return}
    if('subastas' in data){filter={...filter,q:'',kind:'subasta',wished:false,reach:false};go('comprar');tell();document.getElementById('mk-onsale')?.scrollIntoView({block:'start'});return}
    // «Ver más»: lo nuevo sale debajo y el foco pasa a lo primero que se añade, para seguir desde ahí con el teclado.
    if(data.more){
      const name=data.more,list=()=>main.querySelector(`[data-list="${CSS.escape(name)}"]`),count=list()?.children.length||0;
      if(name==='lista')limit+=PAGE;else more[name]=true;
      draw();
      const added=list()?.children[count],stop=added?.querySelector(':scope>.mk-row-main:is(button),:scope>.as-btn')||added;
      if(stop){if(stop===added&&!added.hasAttribute('tabindex'))added.tabIndex=-1;stop.focus({preventScroll:true})}
      return;
    }
    if(data.jump){document.getElementById(data.jump)?.scrollIntoView({behavior:'smooth',block:'start'});return}
    if(data.copy){const done=data.copied||t('Copiado.');if(navigator.clipboard?.writeText)navigator.clipboard.writeText(data.copy).then(()=>toast(done),()=>toast(data.copy));else toast(data.copy);return}
    // Deseados (decisión 0078).
    if(data.wish){const on=!board.wishes.includes(data.wish);quick(target,'desear',{edition:data.wish,on},t('No se pudo cambiar la lista de deseados.'),'',()=>on?t('Añadido a tus deseados. Con el filtro «Mis deseados» verás solo lo suyo.'):t('Quitado de tus deseados.'));return}
    // Las hojas.
    if(data.buy){openSheet({type:'buy',id:Number(data.buy)},target);return}
    if(data.bid){const listing=board.listings.find(one=>one.id===Number(data.bid));if(listing)openSheet({type:'bid',id:listing.id,amount:String(listing.minBid),note:'',sure:''},target);return}
    if(data.sell){openSheet(sellForm(data.sell),target);return}
    if(data.reprice){const listing=board.listings.find(one=>one.id===Number(data.reprice)&&one.mine);if(listing)openSheet(sellForm(`${listing.edition}:${listing.serial}`,{mode:'fijo',price:String(listing.buyNow),replace:listing.id}),target);return}
    if(data.sellnow){openSheet({type:'sellnow',unit:data.sellnow,sure:'',seen:board.sellNow?.[data.sellnow.split(':')[0]]},target);return}
    if(data.offer){openSheet({type:'offer',edition:data.offer,price:''},target);return}
    if('tradeReview' in data&&room){openSheet({type:'trade',seen:room.version},target);return}
    // Al revisar el cambio, «Confirmar» tarda un momento en encenderse: un doble toque no lo acepta sin leerlo.
    if('reread' in data){const view=sheet;Object.assign(view,{seen:current(view),changed:true,wait:true,sure:''});patchSheet();setTimeout(()=>{view.wait=false;if(sheet===view)patchSheet()},900);return}
    if('confirm' in data){confirm(data.risky||'');return}
    if(sheet&&data.step){nudge(data.for,Number(data.step));return}
    if(sheet&&data.set){setField(data.for,Number(data.set));return}
    if(sheet&&data.mode){sheet.mode=data.mode;sheet.sure='';drawSheet(true);return}
    if(sheet&&data.hours){sheet.hours=Number(data.hours);drawSheet(true);return}
    // Al añadir «Comprar ya» a una subasta, su campo queda a la vista (la hoja no vuelve arriba).
    if(sheet&&'cap' in data){sheet.withCap=!sheet.withCap;drawSheet(true);const field=sheet.withCap&&sheetBox.querySelector('#mk-f-cap');if(field){field.closest('.mk-field').scrollIntoView({block:'nearest'});if(fine){field.focus({preventScroll:true});field.select()}}return}
    // Retirar de la venta pide una segunda pulsación en la propia fila (el botón está pegado a «Cambiar precio»): la
    // primera cambia los dos botones por «No» y «Sí, retirar», con el foco en «No». Cancelar una oferta no la pide.
    if(data.unask){asking='';draw();(main.querySelector(`[data-unlist="${CSS.escape(data.unask)}"]`)||main).focus({preventScroll:true});return}
    if(data.unlist&&asking!=='unlist:'+data.unlist){asking='unlist:'+data.unlist;draw();(main.querySelector(`[data-unask="${CSS.escape(data.unlist)}"]`)||main).focus({preventScroll:true});return}
    if(data.unlist){asking='';quick(target,'retirar',{listing:Number(data.unlist)},t('No se pudo retirar. Inténtalo otra vez.'),t('Ya no se puede retirar: tiene pujas o se ha vendido.'),()=>t('Retirada de la venta: vuelve a estar en tu armario.'),withdrawn(Number(data.unlist)));return}
    if(data.cancelOrder){quick(target,'cancelar-orden',{order:Number(data.cancelOrder)},t('No se pudo cancelar la oferta. Inténtalo otra vez.'),t('Esa oferta ya no está abierta.'),()=>t('Oferta cancelada: los faradios vuelven a tu saldo.'));return}
    // Vitrinas (decisión 0079): enseñar o dejar de enseñar la propia, abrir la de otro y volver.
    if(data.galleryPublic){const on=data.galleryPublic==='si';showcase('vitrina-publicar',{public:on,...identity()},'').then(done=>{if(!done)return;gallery=done.showcase;toast(on?t('Tu vitrina ya se ve. Copia el enlace para compartirla.'):t('Tu vitrina vuelve a verla solo tú.'));loadGallery();draw()});return}
    if(data.showcase){openShowcase(data.showcase);return}
    if('galleryBack' in data){shown=null;draw();main.scrollTop=0;return}
    // Intercambios privados: crear, entrar, abrir, añadir o quitar un artículo, confirmar y cancelar.
    if('tradeNew' in data){tab='intercambios';item='';focus=0;shown=null;swap('intercambio-crear',identity(),t('Ya tienes demasiados intercambios abiertos: cancela alguno.')).then(done=>{if(done)watch();main.scrollTop=0});return}
    if('tradeJoin' in data){const code=joinCode.trim().toUpperCase();if(code.length!==6){toast(t('El código tiene 6 letras y números.'));return}joinSwap(code);return}
    if(data.tradeOpen){swap('intercambio',{id:Number(data.tradeOpen)},t('Ese intercambio ya no está abierto.')).then(done=>{if(done){watch();main.scrollTop=0}});return}
    if('tradeLeave' in data){leaveRoom();return}
    // Cancelar un intercambio pide un «¿seguro?» en la propia página: está al lado de confirmar.
    if('ask' in data){asking=data.ask;draw();(main.querySelector(asking?'[data-ask=""]':'[data-ask]')||main).focus({preventScroll:true});return}
    if(data.tradeUnit&&room){
      const [edition,serial]=data.tradeUnit.split(':'),unit={edition,serial:Number(serial)},on=room.me.offer.some(one=>unitKey(one)===data.tradeUnit);
      swap('intercambio-ofrecer',{id:room.id,units:on?room.me.offer.filter(one=>unitKey(one)!==data.tradeUnit):[...room.me.offer,unit]},'');return;
    }
    if(data.tradeOk&&room){swap('intercambio-confirmar',{id:room.id,version:room.version,ok:data.tradeOk==='si'},'').then(done=>{if(!done)swap('intercambio',{id:room.id},'')});return}
    if('tradeCancel' in data&&room){swap('intercambio-cancelar',{id:room.id},t('Ese intercambio ya no está abierto.')).then(done=>{if(done){leaveRoom();toast(t('Intercambio cancelado: nadie ha dado ni recibido nada.'))}else{asking='';draw()}});return}
    if(data.item){openItem(data.item,Number(data.serial)||0)}
  });
  layout.addEventListener('input',event=>{
    const el=event.target;
    if(el.matches('[data-code]')){joinCode=el.value;return}
    if(el.matches('[data-q]')){filter.q=el.value;limit=PAGE;paintResults();return}
    if(!el.dataset.field||!sheet)return;
    // Las cifras se escriben sin decimales y se enseñan con sus puntos de millar. Si alguien pone una coma (en inglés, un
    // punto), no se quita a escondidas (1000,50 pasaría a ser 100050): se deja como está y se avisa.
    const raw=el.value;let text;
    if(raw.includes(DECIMAL)){text=raw.replace(/[^\d.,]/g,'').slice(0,12);if(text!==raw)el.value=text}
    else{
      const caret=el.selectionStart??raw.length,after=raw.slice(caret).replace(/\D/g,'').length;
      text=raw.replace(/\D/g,'').replace(/^0+(?=\d)/,'').slice(0,7);
      const shown=text?int(Number(text)):'';
      if(shown!==raw){el.value=shown;let at=shown.length,seen=0;while(at>0&&seen<after){at--;if(/\d/.test(shown[at]))seen++}try{el.setSelectionRange(at,at)}catch{}}
    }
    sheet[el.dataset.field]=text;sheet.note='';sheet.sure='';patchSheet();
  });
  layout.addEventListener('change',event=>{
    if(!event.target.matches('[data-sort]')||!board)return;
    filter.sort=event.target.value;limit=PAGE;
    // «Terminan antes» y «Con más pujas» son cosas de subastas: si se estaba viendo solo «Comprar ya», se pasa a ellas.
    if((filter.sort==='tiempo'||filter.sort==='pujas')&&kindNow()==='compra')filter.kind='subasta';
    draw();
  });
  main.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('[data-code]')){event.preventDefault();main.querySelector('[data-trade-join]')?.click()}});
  // Los desplegables recuerdan si estaban abiertos, y lo que quedó sin repintar se pinta al dejar de escribir.
  main.addEventListener('toggle',event=>{const name=event.target.dataset?.fold;if(name)folds[name]=event.target.open},true);
  main.addEventListener('focusout',()=>{if(stale)setTimeout(()=>{if(stale&&!typing()&&!shell.hidden)draw()},0)});
  // Al entrar con la cuenta se miran las novedades (ventas, subastas ganadas, pujas superadas) y se avisa una vez.
  // Un enlace «?intercambio=CÓDIGO» abre el mercado y entra en ese intercambio (una vez, ya con la cuenta); uno
  // «?vitrina=CÓDIGO» abre esa vitrina. Sin cuenta se pide entrar y el enlace espera; se apunta en la pestaña porque al entrar
  // con Google, Apple, Discord o Twitch se sale de la página y se vuelve a «/?sesion=ok».
  const LINK='faraday:enlace-mercado',query=new URLSearchParams(location.search);
  let invited=query.get('intercambio')||'',invitedShowcase=query.get('vitrina')||'';
  try{
    if(query.get('sesion')==='ok'&&!invited&&!invitedShowcase)[invited,invitedShowcase]=JSON.parse(sessionStorage.getItem(LINK))||['',''];
    sessionStorage.removeItem(LINK);
  }catch{}
  if(invited||invitedShowcase)playerReady.then(()=>{
    if(currentAccount||!navigator.onLine)return;
    try{sessionStorage.setItem(LINK,JSON.stringify([invited,invitedShowcase]))}catch{}
    window.Auth?.open({why:invited?t('para ver este intercambio'):t('para ver esta vitrina')});
  });
  document.addEventListener('faraday:progreso',()=>{
    if(linked())try{sessionStorage.removeItem(LINK)}catch{}
    if(invitedShowcase&&linked()){const code=invitedShowcase.trim().toUpperCase();invitedShowcase='';history.replaceState(null,'',location.pathname);open();tab='vitrinas';loadGallery();load().then(()=>openShowcase(code))}
    if(invited&&linked()){const code=invited.trim().toUpperCase();invited='';history.replaceState(null,'',location.pathname);open();tab='intercambios';draw();joinSwap(code)}
  });
  document.addEventListener('faraday:progreso',()=>{load().then(fresh=>{if(fresh&&shell.hidden)toast(fresh===1?t('Tienes una novedad en el mercado.'):t`Tienes ${fresh} novedades en el mercado.`)})});
  document.addEventListener('faraday:cuenta',({detail})=>{if(detail&&'account' in detail&&!detail.account){board=null;stamp='';inbox=[];saveInbox();waiting.clear();bumped.clear();seenBids=null;store(SEEN,'null');seenOut=new Set();store(OUT,'[]');store(MOVED,'[]');store(FORMS,'{}');greeted=false;gallery=null;collectors=null;shown=null;swaps=null;room=null;lost=null;asking='';clearInterval(poll);hideSheet();if(!shell.hidden)draw()}});
  document.addEventListener('faraday:red',()=>{if(!shell.hidden&&!linked())draw()}); // App de iOS: la red va y viene.
  // Al bloquear (moderacion.js) deja de verse esa persona: su vitrina se cierra y el intercambio abierto con ella se cancela.
  document.addEventListener('faraday:bloqueo',async({detail})=>{
    const {on,target}=detail||{};
    if(on&&target?.kind==='vitrina')shown=null;
    if(on&&target?.kind==='intercambio'&&room?.id===target.id){
      if(room.status==='abierto')await swap('intercambio-cancelar',{id:room.id},t('Ese intercambio ya no está abierto.'));
      leaveRoom();
    }
    collectors=null;if(!shell.hidden&&!item)draw();
    loadGallery();if(!shell.hidden&&tab==='intercambios'&&!room)loadSwaps();
  });
  window.Market={open,close,saldo:drawPill};
})();
