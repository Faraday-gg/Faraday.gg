// Progreso del jugador (decisión 0024): nivel y experiencia, faradios (la moneda del juego), racha diaria,
// misiones diarias y semanales, y el armario del avatar (3D, decisión 0025; hombre o mujer, decisión 0028) con su tienda. Sin cuenta, todo se guarda en
// este navegador; con cuenta, el saldo y los premios los lleva el servidor (lib/comunidad.mjs) y aquí se enseñan. Los faradios solo se ganan jugando y solo compran piezas de aspecto y cofres.
// Los cofres (decisiones 0027 y 0036) se ganan jugando o se compran con faradios; sus reglas están en chests.js y su apertura
// en chest-open.js. Aquí se guardan, se conceden y se reparten sus premios.
// El juego avisa con eventos (faraday:answer, faraday:day, faraday:duel) y este archivo reparte las recompensas.
// También lleva el contador de «Casi casi» (respuestas a menos de 1,1×, decisión 0030; la regla está en casi.js), que
// desbloquea gratis una pieza exclusiva del avatar como los niveles desbloquean las suyas.
// Y las medallas e insignias (decisión 0035): aquí se llevan las cifras que las miden, se guarda lo conseguido y se pinta
// la pestaña «Medallas» y la vitrina del perfil. El catálogo, la regla y el dibujo están en medals.js.
(()=>{
  const t=window.I18n?.de('progress')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const KEY='casi-casi:progreso',shell=$('#profile-shell'),layout=shell.querySelector('.profile-layout'),main=$('#profile-main'),chip=$('#home-profile'),stage=$('#home-avatar');
  const homeProgress=$('#home-progress'),homeProgressLevel=$('#home-progress-level'),homeProgressNote=$('#home-progress-note'),homeProgressFill=$('#home-progress-fill');
  // Los formatos se crean una vez: el armario escribe quinientos precios de golpe.
  const whole=new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:0,useGrouping:'always'}),int=n=>whole.format(n);
  const COIN='<span class="coin" aria-hidden="true">≈</span>',coins=n=>`${int(n)} ${COIN}<span class="sr-only">${t` faradios`}</span>`;
  const monedas=n=>`${int(n)}\u00a0${COIN}<span class="sr-only">${t` faradios`}</span>`; // La cifra y su signo, sin partirse.
  const madridDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}),madrid=(date=new Date())=>madridDay.format(date);
  const shift=(day,days)=>new Date(Date.parse(day+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
  const monday=day=>shift(day,-((new Date(day+'T12:00:00Z').getUTCDay()+6)%7));

  // Recompensas: un reto del día da para una pieza sencilla cada dos días; una pieza especial pide una o dos semanas.
  // Subir de nivel da 30 ≈ y un cofre (Dinamo en los niveles múltiplos de 10, Rayo en los demás múltiplos de 5 y Chispa en el resto). charge = lo que carga
  // la batería de cofres cada reto; la de los duelos la calcula duel.js, con su tope diario.
  const REWARD={welcome:100,answerXp:5,todayXp:30,todayCoins:20,archiveXp:10,archiveCoins:5,streakCoins:2,streakCap:7,missionXp:10,
    duel:{win:15,draw:8,loss:5},levelCoins:30,levelChest:Chests.levelChest,charge:{today:40,archive:10,full:100},
    // Economía nueva (decisiones 0056 y 0066): daySet = faradios por recoger las tres misiones del día (antes, un cofre
    // Chispa); dayCap = faradios que se pueden ganar jugando en un día (cuentan los motivos de CAPPED).
    // Sumideros (decisión 0069): swap = cambiar una misión por otra; shield = proteger la racha (desde `from` días).
    swap:30,shield:{price:150,from:3},
    // Duelos al día en el plan gratuito (decisión 0076; lib/suscripcion.mjs, PLAN.duels).
    freeDuels:5,
    // Fundición (decisión 0071): reciclar devuelve `back` del precio; fundir `need` piezas de una rareza da una de la siguiente.
    foundry:{need:5,back:.2,max:30},
    daySet:40,dayCap:400};
  const CAPPED=['reto','archivo','duelos','misiones','traza'];
  // Lo que cabe hoy bajo el tope diario. Con cuenta lo lleva el servidor.
  function underCap(amount,reason){
    if(!(amount>0)||!CAPPED.includes(reason))return amount;
    const today=madrid();if(state.earned?.day!==today)state.earned={day:today,n:0};
    const allowed=Math.max(0,Math.min(amount,REWARD.dayCap-state.earned.n));state.earned.n+=allowed;return allowed;
  }
  // Lo que queda hoy bajo el tope. Con cuenta lo dice el servidor (room = {day, left}, con el estado o con un premio
  // recortado). Sirve para no prometer faradios que no se van a pagar. dicho = los avisos de reto que aún esperan al servidor.
  const FULL=t('Ya tienes todos los faradios de hoy'),dicho={};let room=null;
  const cabeHoy=()=>{const today=madrid();return !linked&&!link.owner?Math.max(0,REWARD.dayCap-(state.earned?.day===today?state.earned.n:0)):room?.day===today?room.left:Infinity};
  const capped=data=>{if(data?.capped)room={day:madrid(),left:0}};
  const MISSIONS={
    'reto-hoy':{text:t('Completa el reto de hoy'),goal:1,coins:20,on:'day',when:d=>d.today},
    'cerca-2':{text:t('Queda a menos de 2× en una pregunta'),goal:1,coins:15,on:'answer',when:d=>d.factor<2},
    'cerca-125':{text:t('Clava una: a menos de 1,25×'),goal:1,coins:25,on:'answer',when:d=>d.factor<1.25},
    'seis':{text:t('Responde 6 preguntas'),goal:6,coins:20,on:'answer'},
    'archivo':{text:t('Completa un reto del archivo'),goal:1,coins:15,on:'day',when:d=>!d.today},
    'duelo':{text:t('Juega un duelo'),goal:1,coins:15,on:'duel',when:d=>!d.abandoned},
    'duelo-gana':{text:t('Gana un duelo'),goal:1,coins:25,on:'duel',when:d=>d.result==='win'},
    'sem-retos':{text:t('Completa 5 retos del día'),goal:5,coins:80,on:'day',when:d=>d.today},
    'sem-cerca':{text:t('Queda a menos de 2× en 10 preguntas'),goal:10,coins:60,on:'answer',when:d=>d.factor<2},
    'sem-duelos':{text:t('Gana 3 duelos'),goal:3,coins:80,on:'duel',when:d=>d.result==='win'},
    'sem-jugar':{text:t('Juega 5 duelos'),goal:5,coins:60,on:'duel',when:d=>!d.abandoned}
  };
  const DAILY=['cerca-2','cerca-125','seis','archivo','duelo','duelo-gana'],WEEKLY=['sem-retos','sem-cerca','sem-duelos','sem-jugar'];
  // Las misiones de cada día y cada semana salen de la fecha: son las mismas para todo el mundo.
  function pick(pool,count,seed){let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);const list=[...pool];for(let i=list.length-1;i>0;i--){h=Math.imul(h^h>>>13,1274126177);const j=(h>>>0)%(i+1);[list[i],list[j]]=[list[j],list[i]]}return list.slice(0,count)}

  // chests = cofres sin abrir; charge = batería (0–99); pity = cofres seguidos sin épica ni legendaria; bought = compras de hoy.
  // look = lo que lleva puesto (incluye el cuerpo, hombre o mujer); closet = el último look de cada cuerpo, para recuperarlo al cambiar.
  const fresh=()=>({v:1,xp:0,coins:0,owned:[],look:{...Avatar.DEFAULT},closet:{},days:[],streak:{count:0,last:''},missions:{},chests:{},charge:0,pity:0,kept:[],keptBasics:[],bought:{day:'',count:0},casi:{n:0,ids:[]},
    // stats = cifras de las medallas que no salen del resto del progreso; medals = got {id: fecha}, fresh = sin ver, pin = la destacada.
    stats:null,medals:{got:{},fresh:[],pin:''}});
  // Último día, en Madrid, para ganar la insignia «Pionero» (dist/medals.js lo dice en su texto).
  const PIONEER_UNTIL='2027-12-31';
  const STATS=['streak','near','round','exact','trio','early','archive','wins','run','duelStreak','flawless','chests','missions','weekSet','leagueWins','league','pioneer'];
  const stored=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}};
  // Prepara el progreso: el de este navegador al cargar o el de la cuenta (decisión 0052) al entrar en otro dispositivo.
  // worn = la ropa que se tenía al último guardado o al cargar: cuando cambia se apunta la hora (state.lookAt, decisión 0155).
  let state,worn;
  const dressedIn=()=>JSON.stringify(Avatar.normalize(state.look));
  const guideOf=value=>({paid:Array.isArray(value?.paid)?value.paid.filter(id=>typeof id==='string'):[],chest:value?.chest===true});
  // left = se acaba de cerrar sesión: los duelos apuntados en este navegador son de la cuenta que se va.
  function hydrate(saved,left=false){
    const duels=!left&&stored('casi-casi:duelo:progreso')||{};state=fresh();
    try{
      if(saved&&typeof saved==='object')state={...state,...saved,look:Avatar.normalize(saved.look),streak:{...state.streak,...saved.streak}};
      // Quien ya jugó duelos antes de existir el perfil conserva su experiencia.
      else if(duels.xp>0)state.xp=duels.xp;
    }catch{}
    if(!Number.isFinite(state.xp)||state.xp<0)state.xp=0;if(!Number.isFinite(state.coins)||state.coins<0)state.coins=0;
    state.owned=Array.isArray(state.owned)?state.owned.filter(key=>typeof key==='string'):[];if(!Array.isArray(state.days))state.days=[];if(!state.closet||typeof state.closet!=='object')state.closet={};
    if(!state.chests||typeof state.chests!=='object')state.chests={};if(!state.editions||typeof state.editions!=='object')state.editions={};
    for(const type of Chests.TYPES)if(!Number.isInteger(state.chests[type])||state.chests[type]<0)state.chests[type]=0;
    if(!Number.isFinite(state.charge)||state.charge<0)state.charge=0;if(!Number.isInteger(state.pity)||state.pity<0)state.pity=0;
    if(!state.bought||typeof state.bought!=='object')state.bought={day:'',count:0};
    state.casi=CasiCasi.normalize(state.casi);
    state.celebrations=Celebrations.normalize(state.celebrations);
    // kept = los siete gestos que ya usaba quien viene de antes de que costaran (decisión 0147); keptBasics = las piezas y gestos
    // que llevaba o tenía elegidos cuando lo básico del armario pasó a costar (decisión 0149). Son suyos y ni se cobran, ni se
    // funden, ni salen en cofres. Cada lista se calcula una vez, con el primer progreso guardado que no la trae: que venga, aunque
    // vacía, es la señal de que ese paso ya está hecho. Una pestaña que ya estaba abierta con la versión anterior borra
    // keptBasics al guardar, y la siguiente carga lo calcula otra vez con lo que se lleve puesto entonces (se acepta, 0149).
    state.kept=saved&&typeof saved==='object'&&!Array.isArray(saved.kept)?Celebrations.kept(saved):Celebrations.keepOnly(state.kept);
    state.keptBasics=saved&&typeof saved==='object'&&!Array.isArray(saved.keptBasics)?Celebrations.keptBasics(saved):Celebrations.keepOnly(state.keptBasics);
    // emotes = los emotes favoritos, en orden: la rueda de emotes del jugador (como mucho Celebrations.WHEEL_MAX).
    state.emotes=Celebrations.favorites(state.emotes);
    // Cifras de las medallas. Quien ya jugaba conserva lo que se puede saber: su racha y sus duelos ganados.
    if(!state.stats||typeof state.stats!=='object'){state.stats={streak:state.streak.count,wins:duels.wins,run:duels.streak,duelStreak:duels.best,pioneer:state.days.length&&madrid()<=PIONEER_UNTIL?1:0}}
    for(const key of STATS)if(!Number.isInteger(state.stats[key])||state.stats[key]<0)state.stats[key]=0;
    if(!state.medals||typeof state.medals!=='object')state.medals={};
    if(!state.medals.got||typeof state.medals.got!=='object')state.medals.got={};
    state.medals.fresh=Array.isArray(state.medals.fresh)?state.medals.fresh.filter(id=>Medals.parse(id)):[];
    if(typeof state.medals.pin!=='string')state.medals.pin='';
    if(!state.trio||typeof state.trio!=='object')state.trio={day:'',n:0,ok:0};
    // Estadísticas por juego (decisión 0113, stats.js). Quien ya jugaba parte de sus retos y de los duelos de este navegador.
    state.plays=Stats.normalize(state.plays,{days:state.days.length,wins:duels.wins,draws:duels.draws,losses:duels.losses});
    // Circuito de amigos (decisión 0038, circuito.js): welcome = entró invitado y cobró la bienvenida; n = amigos conectados
    // (lo dice el servidor); storm = ya recibió el cofre Tormenta de las 3 conexiones; current = días de corriente ya cargados.
    // Guía (decisión 0150, guia.js): los capítulos ya cobrados y si se tiene su cofre final. Con cuenta lo dice el servidor.
    state.guia=guideOf(state.guia);
    {const c=state.circuito&&typeof state.circuito==='object'?state.circuito:{};state.circuito={welcome:c.welcome===true,n:Number.isInteger(c.n)&&c.n>0?c.n:0,storm:c.storm===true,current:c.current&&typeof c.current==='object'?c.current:{}}}
    worn=dressedIn();
  }
  hydrate(stored(KEY));
  // Cada pestaña es de un jugador (decisión 0155). Si otra cierra sesión, borra la cuenta o entra en otra, esta ya no escribe ni
  // manda nada con lo suyo (app.js la recarga).
  const PLAYER='casi-casi:anonymous-player',saved=()=>{try{return localStorage.getItem(PLAYER)}catch{return null}};
  const mio=()=>typeof playerId==='function'?playerId():null;
  const relevado=()=>{const now=saved();return !!now&&!!mio()&&now!==mio()};
  if(saved())mio(); // El de esta pestaña queda fijado al cargar.
  // El progreso, el enlace con la cuenta y las versiones comunes se escriben juntos: así lo guardado es siempre de una pestaña.
  function store(){
    if(relevado())return;
    // Con el navegador lleno se sueltan antes las versiones. Si ni así cabe, tampoco se escribe el enlace: un saldo viejo con el
    // último confirmado se tomaría, al recargar, por faradios gastados.
    const put=(key,value)=>{for(const last of [false,true])try{if(last)localStorage.removeItem(BASES);localStorage.setItem(key,value);return true}catch{}return false};
    if(!put(KEY,JSON.stringify(state)))return;
    if(!link.owner)return; // Sin cuenta no se escribe el enlace: podría borrar el que acaba de guardar otra pestaña.
    // Los premios que tiene apuntados otra pestaña se conservan, menos los que esta ya ha resuelto (cobrados).
    const otra=stored(LINK);
    if(otra?.owner===link.owner)for(const key of Object.keys(otra.claims||{}))if(!(key in (link.claims||{}))&&!cobrados.has(key)){
      (link.claims??={})[key]=otra.claims[key];if(otra.retos?.[key])(link.retos??={})[key]=otra.retos[key];
    }
    put(LINK,JSON.stringify(link));
    try{localStorage.setItem(BASES,JSON.stringify(versions))}catch{try{localStorage.removeItem(BASES)}catch{}}
  }
  // savedAt siempre avanza, aunque se corrija un reloj que iba adelantado: si no, la otra pestaña no vería este guardado (alDia).
  function save(){const now=Date.now(),wears=dressedIn();state.savedAt=Math.max(now,(state.savedAt||0)+1);if(wears!==worn){worn=wears;state.lookAt=now}store();schedule()}
  // Dos pestañas sin cuenta comparten lo guardado: si la otra ha guardado después, se parte de lo suyo en vez de pisarlo.
  function alDia(){
    if(linked||link.owner||relevado())return;
    const now=stored(KEY);if(!now?.v||!(now.savedAt>(state.savedAt||0)))return;
    const wore=JSON.stringify(state.look);hydrate(now);refresh(true);
    if(JSON.stringify(state.look)!==wore)document.dispatchEvent(new CustomEvent('faraday:look'));
  }
  window.addEventListener?.('storage',({key})=>{if(key===KEY)alDia()});

  // Nivel: cada uno pide 100 XP más que el anterior (nivel 2 a los 100 XP, nivel 3 a los 300, nivel 4 a los 600…).
  const levelOf=xp=>Math.floor((1+Math.sqrt(1+xp/12.5))/2),levelStart=level=>50*level*(level-1);
  const info=(xp=state.xp)=>{const level=levelOf(xp),from=levelStart(level),to=levelStart(level+1);return {level,done:xp-from,need:to-from,ratio:(xp-from)/(to-from)}};
  // casi = pieza exclusiva que se desbloquea con ese número de «Casi casi»: ni se compra ni sale en cofres (decisión 0030).
  const circuit=item=>item.circuito==='bienvenida'?state.circuito.welcome:state.circuito.n>=item.circuito;
  // Ediciones de colección (decisión 0067): se tiene la pieza si se tiene una unidad de su edición (state.editions = {edición: n.º de serie}).
  const serialOf=item=>item.edition&&state.editions?state.editions[item.edition.id]||0:0;
  // plus = la cuenta tiene la suscripción activa (decisión 0076); lo dice el servidor. Las piezas de suscriptor solo se tienen con ella.
  // billing = si la suscripción se puede contratar, su precio y si el jugador ya es cliente de Stripe (decisión 0077).
  let plus=false,plusUntil=null,billing=null,planKnown=false;
  // Piezas de rango y de medalla (decisión 0080). El rango más alto alcanzado lo dice el servidor (ranked.js lo recuerda
  // en este navegador, y de ahí se lee mientras ranked.js no ha cargado); las medallas están en state.medals.got.
  const RANK_IDS=Avatar.RANKS.map(([id])=>id),rankName=id=>(Avatar.RANKS.find(([rank])=>rank===id)||[])[1]||id;
  const bestRank=()=>RANK_IDS.indexOf(window.Ranked?window.Ranked.best():stored('casi-casi:rango:mio')?.best);
  const reached=item=>bestRank()>=RANK_IDS.indexOf(item.rango),medalled=item=>!!state.medals?.got?.[item.medalla];
  const owns=item=>item.plus?plus:(!item.price&&!Avatar.earned(item)&&!item.edition)||(item.rango&&reached(item))||(item.medalla&&medalled(item))||serialOf(item)>0||(item.circuito&&circuit(item))||(item.level&&levelOf(state.xp)>=item.level)||(item.casi&&state.casi.n>=item.casi)||state.owned.includes(item.slot+':'+item.id)||state.kept.includes(item.slot+':'+item.id)||state.keptBasics.includes(item.slot+':'+item.id);
  // Lo que se lleva puesto siempre es algo que se tiene: si no, vuelve la pieza por defecto.
  function look(){const result=Avatar.normalize(state.look),base=Avatar.defaults(result.body);for(const [slot] of Avatar.SLOTS)if(!owns(Avatar.find(slot,result[slot])))result[slot]=base[slot];return result}
  // Los gestos elegidos, solo los que se tienen (decisión 0147): donde falte uno, el original del juego.
  const mine=()=>Celebrations.allowed(state.celebrations,owns);
  const reaction=(mode,cue,options)=>Celebrations.reaction(mine(),mode,cue,options);

  function periods(){
    const today=madrid(),week=monday(today),m=state.missions;
    if(m.day?.key!==today)m.day={key:today,ids:['reto-hoy',...pick(DAILY,2,today)],progress:{},claimed:[],chest:false};
    if(m.week?.key!==week)m.week={key:week,ids:pick(WEEKLY,3,week),progress:{},claimed:[],chest:false};
    return [m.day,m.week];
  }
  const pending=()=>periods().reduce((sum,period)=>sum+period.ids.filter(id=>(period.progress[id]||0)>=MISSIONS[id].goal&&!period.claimed.includes(id)).length,0);
  function bump(type,detail){
    let completed=0;
    for(const period of periods())for(const id of period.ids){
      const mission=MISSIONS[id],before=period.progress[id]||0;
      if(mission.on!==type||before>=mission.goal||(mission.when&&!mission.when(detail)))continue;
      period.progress[id]=before+1;if(before+1>=mission.goal)completed++;
    }
    return completed;
  }
  // Cofres: se guardan sin abrir hasta que el jugador los abre.
  const chestTotal=()=>Chests.TYPES.reduce((sum,type)=>sum+state.chests[type],0);
  // Con cuenta, los cofres los lleva el servidor (decisión 0063): aquí no se apuntan, llegan al sincronizar (syncServer).
  const grant=(type,count=1)=>{if(linked)return;state.chests[type]+=count};
  // Cofre de regalo del Circuito de amigos. Con cuenta lo apunta el servidor al cobrar el premio (decisión 0064).
  const gift=type=>grant(type);
  // La batería se carga jugando y, al llenarse, da un cofre Chispa. Lo que sobra se conserva.
  function charge(amount){if(linked)return 0;state.charge+=amount;let full=0;while(state.charge>=REWARD.charge.full){state.charge-=REWARD.charge.full;full++}if(full)grant('chispa',full);return full}
  const chargeNote=full=>full?t(' · ¡Batería llena: cofre Chispa!'):'';
  const bought=()=>state.bought.day===madrid()?state.bought.count:0;
  // Suma experiencia y faradios. Al subir de nivel hay premio (faradios y un cofre) y se desbloquean las piezas de ese nivel.
  // reason = de dónde salen los faradios, para el libro contable del servidor (decisión 0057).
  function reward({xp=0,coins:gained=0,reason='otros'}={}){
    if(expired){xp=0;gained=0} // Con la sesión caducada no se suma ni se celebra nada: se cobra al volver a entrar.
    const before=levelOf(state.xp);state.xp+=xp;const after=levelOf(state.xp),chests=[];
    for(let level=before+1;level<=after;level++){const type=REWARD.levelChest(level);grant(type);chests.push(Chests.CHESTS[type].name)}
    const levelCoins=(after-before)*REWARD.levelCoins;
    // Con cuenta, el premio por nivel lo paga el servidor (decisión 0061).
    const paid=underCap(gained,reason);move(paid,reason);move(linked?0:levelCoins,'nivel');save();refresh();
    const body=look().body,unlocked=after>before?Avatar.CATALOG.filter(item=>item.level>before&&item.level<=after&&(!item.for||item.for===body)):[];
    if(after>before)document.dispatchEvent(new CustomEvent('faraday:nivel',{detail:{level:after}})); // La app de iOS vibra.
    return {levelUp:after>before,level:after,levelCoins,unlocked,chests,paid}; // paid = lo que ha cabido bajo el tope del día
  }
  const levelNote=result=>result.levelUp?t` · ¡Nivel ${result.level}! +${result.levelCoins} ≈ y cofre ${result.chests.join(t(' y '))}`+(result.unlocked.length?t` · Nuevo: ${result.unlocked.map(item=>item.name).join(', ')}`:''):'';
  const missionNote=count=>!count?'':count===1?t(' · Misión lista para recoger'):t` · ${count} misiones listas para recoger`;

  // Medallas (decisión 0035). Las cifras salen del progreso (racha, retos, nivel, piezas…) y de los contadores de state.stats.
  const DRESSED=['hat','glasses','neck','extra'];
  function medalStats(){
    const s=state.stats,current=look();
    return {...s,streak:Math.max(s.streak,state.streak.count),days:state.days.length,casi:state.casi.n,level:levelOf(state.xp),pieces:state.owned.length,
      first:state.days.length?1:0,league:s.league||(stored('casi-casi:ligas:mias')||[]).length?1:0,
      legendary:state.owned.some(key=>{const [itemSlot,id]=key.split(':'),item=Avatar.find(itemSlot,id);return item&&Avatar.rarity(item)==='legendaria'})?1:0,
      dressed:DRESSED.every(part=>current[part])?1:0};
  }
  // Cómo se consigue una medalla o insignia, y las piezas del avatar que da (las del cuerpo que se lleva).
  const medalText=id=>{const found=Medals.parse(id);return found?found.def.text(found.def.goals[found.tier-1]):''};
  const medalPieces=ids=>{const body=look().body;return Avatar.CATALOG.filter(item=>item.medalla&&ids.includes(item.medalla)&&(!item.for||item.for===body))};
  const gotMedals=()=>Object.keys(state.medals.got).filter(id=>Medals.parse(id));
  // Lo que se enseña: la destacada a mano y, después, lo más difícil y lo más reciente. Solo el nivel más alto de cada medalla.
  function featured(){
    const top={};for(const id of gotMedals()){const {def,tier}=Medals.parse(id);if(!top[def.id]||tier>top[def.id].tier)top[def.id]={id,tier,date:state.medals.got[id]}}
    return Object.entries(top).sort(([a,x],[b,y])=>(b===state.medals.pin)-(a===state.medals.pin)||Medals.rank(y.id)-Medals.rank(x.id)||(y.date>x.date?1:y.date<x.date?-1:0)).map(([,entry])=>entry.id);
  }
  // Mira si hay logros nuevos. Se llama tras cada cambio del progreso (refresh); al cargar la página no se anuncia.
  let booted=false;
  function checkMedals(){
    // Con un cofre abriéndose se espera a que se cierre: el aviso destriparía el premio.
    if(ChestOpen.open||opening)return;
    const fresh=Medals.earned(medalStats()).filter(id=>!state.medals.got[id]);if(!fresh.length)return;
    const today=madrid();for(const id of fresh)state.medals.got[id]=today;
    state.medals.fresh=[...new Set([...state.medals.fresh,...fresh])];save();
    if(booted){
      Medals.announce(fresh,()=>open('medallas'));document.dispatchEvent(new CustomEvent('faraday:look'));
      const won=medalPieces(fresh);if(won.length&&typeof showToast==='function')setTimeout(()=>showToast(t`Pieza nueva en tu armario: ${won.map(item=>item.name).join(', ')}`),1500);
    }
  }
  // La ceremonia enseña las que aún no se han visto y las da por vistas.
  function celebrateFresh(){
    const fresh=state.medals.fresh;if(!fresh.length)return;
    state.medals.fresh=[];save();Medals.celebrate(fresh,{onClose:()=>{refresh();$('#profile-close').focus({preventScroll:true})}});
  }

  // Al llegar a un rango nuevo en las clasificatorias (ranked.js), se avisa de las piezas que da y se repinta.
  document.addEventListener('faraday:rango',({detail})=>{
    const from=RANK_IDS.indexOf(detail.before),to=RANK_IDS.indexOf(detail.best),body=look().body;
    const won=Avatar.CATALOG.filter(item=>item.rango&&RANK_IDS.indexOf(item.rango)>from&&RANK_IDS.indexOf(item.rango)<=to&&(!item.for||item.for===body));
    if(booted&&!detail.known&&won.length&&typeof showToast==='function')setTimeout(()=>showToast(t`¡Rango ${rankName(detail.best)}! Pieza nueva en tu armario: ${won.map(item=>item.name).join(', ')}`),1500);
    if(booted)refresh();
  });

  // «Casi casi»: una vez por pregunta. Al llegar a la cifra de una pieza exclusiva, se avisa de que ya es tuya.
  function countCasi(detail){
    const result=CasiCasi.record(state.casi,detail);if(!result.counted)return '';
    state.casi=result.record;const n=state.casi.n,body=look().body,unlocked=Avatar.CATALOG.filter(item=>item.casi===n&&(!item.for||item.for===body));
    return unlocked.length?t` · ¡${n} «Casi casi»! Nuevo: ${unlocked.map(item=>item.name).join(', ')}`:'';
  }
  document.addEventListener('faraday:answer',({detail})=>{
    const s=state.stats,factor=detail.factor;state.plays.answers++;
    if(factor<2)s.near++;if(factor>=1&&factor<1.01)s.exact=1;
    // Triplete: las tres respuestas de un mismo reto a menos de 2×.
    if(state.trio.day!==detail.day)state.trio={day:detail.day,on:madrid(),n:0,ok:0}; // on = cuándo se empezó.
    state.trio.n++;if(factor<2)state.trio.ok++;if(state.trio.n===3&&state.trio.ok===3)s.trio=1;
    // La página puede no haberse enterado aún del cambio de día: lo de ayer no cuenta para las misiones de hoy.
    const prize=countCasi(detail),done=bump('answer',{...detail,today:detail.today&&detail.day===madrid()}),result=reward({xp:REWARD.answerXp});
    if(!expired&&(done||result.levelUp||prize))showToast((`+${REWARD.answerXp} XP`+prize+levelNote(result)+missionNote(done)));
  });
  document.addEventListener('faraday:day',({detail})=>countDay(detail));
  // Un reto de hoy hecho sin cuenta y subido a la cuenta (community.js) cuenta en ella como jugado: día, racha, misión y
  // premio, que el servidor paga una sola vez. Espera a que la cuenta esté enlazada.
  let carried=null,carriedDone=false;
  document.addEventListener('faraday:subido',({detail})=>{carried=detail;carriedDone=false;takeCarried()});
  function takeCarried(){
    if(!carried||carriedDone||!linked||link.owner!==carried.owner)return;carriedDone=true;
    if(!state.days.includes(carried.day))countDay({day:carried.day,today:true,average:carried.average},true);
  }
  function countDay(detail,quiet=false){
    // El reto es el de su fecha, no el de la hora en que se acaba: vale como reto del día si es el de hoy, o si se empezó
    // antes del cambio de día y no han pasado 10 minutos (el margen del servidor).
    const hoy=madrid(),reto=detail.day===hoy?detail.today:detail.day===shift(hoy,-1)&&Date.now()<window.cambioDeDia?.(detail.day).fin+600000&&(detail.today||state.trio.day===detail.day&&state.trio.on===detail.day);
    const done=bump('day',{...detail,today:reto&&detail.day===hoy});
    if(state.days.includes(detail.day)){save();refresh();if(done&&!expired)showToast(missionNote(done).slice(3));return}
    state.days.push(detail.day);const s=state.stats;
    if(detail.average<1.5)s.round++;if(!reto)s.archive++;if(madrid()<=PIONEER_UNTIL)s.pioneer=1;
    let gained=REWARD.archiveCoins,xp=REWARD.archiveXp,extra='',storm='';
    const carga=charge(reto?REWARD.charge.today:REWARD.charge.archive);
    if(reto){
      if(state.streak.last<detail.day){
        state.streak.count=state.streak.last===shift(detail.day,-1)?state.streak.count+1:1;state.streak.last=detail.day;s.streak=Math.max(s.streak,state.streak.count);
        // Madrugador: el reto de hoy, entre las 5:00 y las 8:00 (hora de Madrid).
        const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',hour:'2-digit',hourCycle:'h23'}).format(new Date()));if(detail.day===hoy&&hour>=5&&hour<8)s.early=1;
        // Hitos de racha (3, 7, 14, 30, 50, 100…): un cofre Imán, Tormenta o Faraday según el hito.
        const prize=Chests.streakChest(state.streak.count);
        if(prize){grant(prize);storm=t` · ¡${state.streak.count} días: cofre ${Chests.CHESTS[prize].name}!`}
      }
      const accuracy=detail.average<1.5?15:detail.average<2?10:detail.average<3?5:0,streak=Math.min(state.streak.count,REWARD.streakCap)*REWARD.streakCoins;
      gained=REWARD.todayCoins+accuracy+streak;xp=REWARD.todayXp;extra=state.streak.count>1?t` · 🔥 ${state.streak.count} días seguidos`:'';
    }
    // Con cuenta, los faradios del reto los calcula y los paga el servidor (decisión 0058): aquí solo se piden.
    // cuenta = este teléfono tiene una, aunque la app se haya abierto sin red y aún no la haya podido leer.
    const cuenta=linked||!!link.owner,sinRed=window.FaradayApp?.conectada===false||window.navigator?.onLine===false,espera=cuenta&&reto&&(sinRed||detail.day!==hoy);
    const result=reward({xp,coins:cuenta?0:gained,reason:reto?'reto':'archivo'});
    // Se anuncia lo que cabe; con cuenta, si el servidor paga otra cosa, contado() repite el aviso con su cifra.
    const pay=cuenta?Math.max(0,Math.min(gained,cabeHoy())):result.paid,full=pay<gained;
    const texto=(amount,full)=>t`Reto completado: ${amount||!full?`+${amount} ≈ · `:''}+${xp} XP`+`${extra}${storm}${chargeNote(carga)}${levelNote(result)}${missionNote(done)}${full?` · ${FULL}`:''}`;
    if(cuenta){if(reto)link.retos={...link.retos,[detail.day]:espera||expired?'espera':'dicho'};if(!quiet&&!espera&&!expired)dicho[detail.day]={pay,full,texto};claim(detail.day)}
    // Sin red o con el día recién cambiado no se promete nada: lo que se paga lo decide el servidor cuando le llegue.
    if(quiet)return;
    if(expired)showToast(t('Reto completado. Tu sesión ha caducado: entra otra vez para cobrar el premio.'),6000);
    else if(espera)showToast(!sinRed?t('Reto completado. El día acaba de cambiar: ahora verás lo que paga tu cuenta.'):detail.day===hoy?t`Reto completado. Sin conexión: recupérala antes de ${horaDe(detail.day)} para que cuenten tu racha y el premio entero.`:t('Reto completado. Sin conexión: recupérala ya mismo para que cuenten tu racha y el premio entero.'),6000);
    else showToast(texto(pay,full),full?6000:3000);
  }
  document.addEventListener('faraday:duel',({detail})=>{
    const s=state.stats;Stats.duel(state.plays,detail);
    if(!detail.bot&&!detail.abandoned){
      if(detail.result==='win'){s.wins++;s.run++;s.duelStreak=Math.max(s.duelStreak,s.run);if(detail.flawless)s.flawless=1}
      else if(detail.result==='loss')s.run=0;
    }
    const done=bump('duel',detail),full=charge(detail.charge||0);save();refresh();
    if(done||full)setTimeout(()=>showToast((chargeNote(full)+missionNote(done)).slice(3)),2500);
  });

  // Ligas (ligas.js): entrar en una liga y ganar una semana (lo avisa el resumen del lunes, una vez por semana).
  document.addEventListener('faraday:liga',({detail})=>{
    if(detail?.joined)state.stats.league=1;
    if(Number.isInteger(detail?.won)&&detail.won>0)state.stats.leagueWins+=detail.won;
    save();refresh();
  });

  // Chapa de la portada: avatar, nivel, faradios y un punto si hay misiones por recoger o cofres por abrir.
  // sync = llega del servidor: si no ha cambiado nada de lo que se pinta, el perfil abierto no se rehace.
  let rachaVista;
  function refresh(sync=false){
    // app.js repinta las cifras del resumen abierto cuando la racha cambia.
    if(rachaVista!==state.streak.count){rachaVista=state.streak.count;document.dispatchEvent(new CustomEvent('faraday:racha'))}
    checkMedals();
    wheelChanged();
    const boxes=chestTotal(),missions=pending(),level=info();
    if(chip){chip.setAttribute('aria-label',t`Tu perfil, nivel ${level.level}, ${int(state.coins)} faradios`);const waiting=missions+boxes+state.medals.fresh.length;chip.innerHTML=`<span class="duel-avatar small">${Avatar.render(look(),{bust:true})}</span><span class="home-profile-text"><b>${t`Nv. ${level.level}`}</b><span>${coins(state.coins)}</span></span>${waiting?`<i class="profile-dot" aria-label="${waiting===1?t('1 aviso: misiones por recoger, cofres por abrir o medallas nuevas'):t`${waiting} avisos: misiones por recoger, cofres por abrir o medallas nuevas`}">${waiting}</i>`:''}`}
    if(homeProgress){
      const remaining=int(level.need-level.done),next=int(level.level+1);
      const ready=missions===1?t('1 misión lista'):t`${int(missions)} misiones listas`;
      homeProgressLevel.textContent=t`Nivel ${int(level.level)}`;
      homeProgressNote.textContent=missions?ready:t`${remaining} XP para subir`;
      homeProgressFill.style.width=`${level.ratio*100}%`;
      homeProgress.classList.toggle('has-missions',missions>0);
      homeProgress.setAttribute('aria-label',missions?t`Ver misiones. Nivel ${int(level.level)}. Para subir al nivel ${next} necesitas ${remaining} XP. ${ready} para recoger.`:t`Ver misiones. Nivel ${int(level.level)}. Para subir al nivel ${next} necesitas ${remaining} XP.`);
    }
    if(stage){
      const avatar=Avatar.render(look(),{zoom:'home',live:true,emote:'wave',turn:0,reaction:reaction('all','welcome')});
      if(stage.avatar!==avatar){stage.avatar=avatar;stage.innerHTML=avatar}
      const chest=stage.closest('.portal-avatar').querySelector('.portal-chests');
      chest.hidden=!boxes;
      chest.textContent=boxes===1?t('Abrir 1 cofre'):t`Abrir ${boxes} cofres`;
    }
    if(!shell.hidden&&!(sync&&drawn===drawKey()))draw();
  }
  let drawn='';
  const drawKey=()=>JSON.stringify([{...state,savedAt:0},linked,plus,plusUntil,billing,planKnown,shield,editionInfo,madrid()]);

  // Perfil: el avatar a la izquierda y, a la derecha, el armario (con tienda), las misiones o los cofres.
  let tab='armario',slot='top',trying=null,show='todo',query='',grade='';
  // «Celebraciones» y «Emotes» son dos categorías más del armario, al final de la barra: viven en `slot`, no en `tab`. Las dos
  // enseñan los mismos gestos (piezas del hueco «emote») con las cartas, el buscador y los filtros de las demás.
  // La rueda de Emotes solo se usa en el Salón y en el Lobby: en la app de iOS, que no los tiene, tampoco está su categoría.
  const sinRueda=window.FaradayApp?.salon===false;
  const GESTURES=sinRueda?['celebraciones']:['celebraciones','emotes'],GESTURE_NAME={celebraciones:t('Celebraciones'),emotes:t('Emotes')};
  // Celebraciones va en dos pasos: la lista de momentos (cueOpen vacío) y los gestos del momento abierto. celebrationMode = para qué
  // modo se elige; kind = el tipo de gesto que se enseña; cueScroll = por dónde iba la lista; lastCue = el último momento visto;
  // placing = el gesto que se trae de fuera para ponerlo en un momento; resetting = se ha pedido volver a los de siempre.
  // En Emotes, wheelPick = el gesto de la rueda que se está moviendo. using = un gesto que ya se tiene, tocado desde «Todo».
  let celebrationMode='all',cueOpen='',lastCue='clavada',cueScroll=0,kind='',placing='',resetting=false,wheelPick='',using=null;
  function leaveGestures(){cueOpen='';placing='';resetting=false;wheelPick='';using=null}
  // Quien pide la pestaña «celebraciones» (Ascensión, enlaces antiguos) o «emotes» llega a su categoría del armario.
  const goto=which=>{if(sinRueda&&which==='emotes')which='celebraciones';if(GESTURES.includes(which)){tab='armario';slot=which}else tab=which};
  const emoteOf=id=>Celebrations.EMOTES.find(item=>item.id===id),kindName=id=>(Celebrations.KINDS.find(([key])=>key===id)||[])[1]||'';
  const actorOf=()=>main.querySelector('.profile-figure .avatar-view');
  const gestureSay=text=>{const note=main.querySelector('.gesture-status');if(note)note.textContent=text};
  const refocus=selector=>{const node=main.querySelector(selector);node?.focus({preventScroll:true});return !!node};
  // Cómo volver a encontrar un control tras redibujar: por su id o por su primer atributo data-.
  const focusKey=node=>{if(node.id)return '#'+CSS.escape(node.id);const mark=[...node.attributes].find(({name})=>name.startsWith('data-'));return mark?`${node.localName}[${mark.name}="${CSS.escape(mark.value)}"]`:''};

  // El avatar grande hace un gesto: act(reacción) o act(gesto) una vez.
  const once=id=>({clip:id,mood:'',then:emoteOf(id)?.rest==='ko'?'ko':'',repeat:''});
  function act(what){const actor=actorOf();if(!actor)return;actor._react=typeof what==='string'?once(what):what;window.Avatar3D?.react?.(actor)}
  // Lo que toca hacer sin nada bajo el ratón: lo que se prueba o, en Celebraciones, el momento abierto.
  function actNow(){
    const item=trying?.slot==='emote'?trying:using;
    if(item)act(item.id);else if(slot==='celebraciones')act(reaction(celebrationMode,cueOpen||lastCue));
  }

  // ---- Momentos. El icono es fijo: dice qué momento es y no cambia con el gesto. Los de responder son una diana con la flecha
  // cada vez más lejos: [centro x, y, radio, punta x, y]. En «Ni de cerca» no hay flecha: está en el suelo.
  const TARGET={clavada:[10,14,7,10,14],acierto:[10,14,7,12.8,11.2],cerca:[10,14,7,15,9],lejos:[8,16,5.4,14.6,9.4],fallo:[6.6,17.4,4,15.2,8.8],desastre:[4.8,19.2,2.6,15.8,8.2],ko:[12,9.4,6.2]};
  const CUE_ICON={victory:'M4 8.5l4.3 3.6L12 5l3.7 7.1L20 8.5l-1.6 9.5H5.6zM6.5 21h11',draw:'M5 9h14M5 15h14',defeat:'M6 21V4M6 5c4-2 7 2 12 0v9c-5 2-8-2-12 0',
    welcome:'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6',reward:'M4 11V9a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2M4 11h16v8H4zM10.5 11v3h3v-3'};
  function cueIcon(id){
    const [x,y,r,tipX,tipY]=TARGET[id]||[],ring=size=>`<circle cx="${x}" cy="${y}" r="${size}"/>`;
    const draw=!r?`<path d="${CUE_ICON[id]}"/>`:ring(r)+(r>3?ring(r*.42):'')+(tipX?`<path class="cue-dart" d="M${tipX} ${tipY}l4.6-4.6M${tipX+4.6} ${tipY-4.6}v-2.2l1.9-1.9v2.2h2.2l-1.9 1.9z"/>`:'<path class="cue-dart" d="M4.5 20.5h12M16.5 20.5l1.6-1.6h2.4l-1.6 1.6 1.6 1.6h-2.4z"/>');
    return `<span class="cue-icon" data-cue="${id}"><svg viewBox="0 0 24 24" aria-hidden="true">${draw}</svg></span>`;
  }
  // Nombre y cuándo pasa, según el modo: Ascensión y Traza puntúan de otra manera.
  const CUE_TEXT={
    ascension:{clavada:[t('De cumbre'),t('Respuesta de 100 puntos')],acierto:[t('Extraordinaria'),t('Respuesta de 85 puntos')],cerca:[t('Rara'),t('Respuesta de 60 puntos')],lejos:[t('Ingeniosa'),t('Respuesta de 30 puntos')],fallo:[t('Conocida'),t('Respuesta de 10 puntos')],ko:[t('Sin respuesta'),t('Te quedas en 0 puntos')]},
    trends:{clavada:['',t('De 950 a 1.000 puntos')],acierto:['',t('De 800 a 949 puntos')],cerca:['',t('De 600 a 799 puntos')],lejos:['',t('De 350 a 599 puntos')],fallo:['',t('Menos de 350 puntos')]}
  };
  function cueText(id,mode=celebrationMode){const cue=Celebrations.CUES.find(item=>item.id===id),[name,when]=CUE_TEXT[mode]?.[id]||[];return {name:name||cue.name,when:when||cue.when}}
  const modeName=(mode=celebrationMode)=>Celebrations.MODES.find(([id])=>id===mode)[1];
  // Lo elegido en un momento: un gesto, 'none' (sin gesto), 'default' (el del juego, en un modo) o '' (el del juego o, en un modo, el general).
  function cueValue(cue,mode=celebrationMode){const value=mine()[mode]?.[cue]||'';return mode==='all'&&value==='default'?'':value}
  // La reacción que tendría un momento si se eligiera `value`, sin guardarlo: para enseñarla y ensayarla.
  function cueReaction(cue,value){
    const settings=mine();settings[celebrationMode]={...settings[celebrationMode]};
    if(value)settings[celebrationMode][cue]=value;else delete settings[celebrationMode][cue];
    return Celebrations.reaction(settings,celebrationMode,cue);
  }
  function setCue(mode,cue,value){
    if(value)state.celebrations[mode][cue]=value;else delete state.celebrations[mode][cue];
    state.celebrations=Celebrations.normalize(state.celebrations);save();
  }
  // El avatar del jugador haciendo un gesto (o quieto), en foto.
  const gesturePhoto=(clip,current=look())=>Avatar.render(current,clip?Avatar.framing(emoteOf(clip)):{zoom:'stage'});

  // Paso 1: los momentos, cada uno con el gesto que lleva. Con `placing`, tocar uno le pone ese gesto.
  function cueRow(cue,current){
    const {name,when}=cueText(cue.id),clip=reaction(celebrationMode,cue.id).clip,item=emoteOf(clip),rarity=item?Avatar.rarity(item):'comun';
    const doing=item?.name||t('Sin gesto'),inherits=celebrationMode!=='all'&&!cueValue(cue.id),note=inherits&&cueValue(cue.id,'all')?t('El general'):item?GRADE_NAME[rarity]:t('Se queda quieto');
    return `<button type="button" class="cue-row" data-cue-open="${cue.id}" aria-label="${placing?t`${name}: ${when}. Tu avatar hace: ${doing} (${note}). Poner aquí «${emoteOf(placing).name}»`:t`${name}: ${when}. Tu avatar hace: ${doing} (${note}). Cambiar`}">${cueIcon(cue.id)}<span class="cue-text"><b>${name}</b><small>${when}</small></span><svg class="cue-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/></svg><span class="cue-gesture" data-rarity="${rarity}"><span class="cue-photo">${gesturePhoto(clip,current)}</span><b>${doing}</b><small>${note}</small></span></button>`;
  }
  function cueList(current){
    const cues=Celebrations.cuesOf(celebrationMode),changed=Object.keys(mine()[celebrationMode]||{}).some(id=>cueValue(id)&&cues.some(cue=>cue.id===id));
    const cerca=!CUE_TEXT[celebrationMode]?`<small>${t('Según lo cerca que te quedes de la respuesta.')}</small>`:'';
    const groups=Celebrations.GROUPS.map(([id,label,ids])=>[id,label,cues.filter(cue=>ids.includes(cue.id))]).filter(([,,list])=>list.length);
    return groups.map(([id,label,list])=>`<h4 class="cue-group" id="cue-${id}">${label}${id==='resultados'?cerca:''}</h4><div class="cue-list" role="group" aria-labelledby="cue-${id}">${list.map(cue=>cueRow(cue,current)).join('')}</div>`).join('')
      +(changed?`<button type="button" class="duel-link cue-reset" data-reset-celebrations>${resetting?t('¿Seguro? Toca otra vez'):celebrationMode==='all'?t('Volver a los gestos de siempre'):t('Quitar los cambios de este modo')}</button>`:'');
  }
  // Paso 2: los gestos para el momento abierto. Delante, las opciones que no son un gesto del catálogo. En un modo, «El general» solo
  // sale si se ha elegido uno para todos: si no, sería el mismo que el de siempre.
  const general=()=>celebrationMode!=='all'&&!!cueValue(cueOpen,'all');
  function specials(){return general()||cueValue(cueOpen)==='default'?['','default','none']:['','none']}
  function specialCard(value,current=look()){
    const on=cueValue(cueOpen)===value,clip=cueReaction(cueOpen,value).clip,doing=emoteOf(clip)?.name||t('Sin gesto');
    const [name,note]=value==='none'?[t('Sin gesto'),t('Se queda quieto')]:value===''&&specials().length>2?[t('El general'),doing]:[t('El de siempre'),doing];
    return `<button type="button" class="profile-tile cue-special${on?' is-on':''}" data-cue-pick="${value}" data-rarity="comun" aria-pressed="${on}"><span class="tile-art">${gesturePhoto(clip,current)}</span>${on?'<span class="tile-badge" aria-hidden="true">✓</span>':''}<span class="tile-name">${name}<small>${note}</small></span><span class="tile-state${on?' on':''}">${on?t('Puesto'):t('Incluido')}</span></button>`;
  }
  // La carta de un gesto en su sitio: con «Puesto» si es el del momento abierto o, en Emotes, con su estrella para la rueda.
  const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z"/></svg>';
  function gestureCard(item,current=look()){
    if(slot==='celebraciones')return tile(item,current,{worn:cueValue(cueOpen)===item.id});
    const at=wheelIds().indexOf(item.id),card=tile(item,current,{worn:false,badge:at>=0?t`Rueda · ${at+1}`:''});if(!owns(item))return card;
    return `<div class="emote-cell">${card}<button type="button" class="emote-star" data-emote-fav="${item.id}" aria-pressed="${at>=0}" aria-label="${at>=0?t`Quitar «${item.name}» de tu rueda`:t`Añadir «${item.name}» a tu rueda`}" title="${at>=0?t('Quitar de tu rueda'):t('Añadir a tu rueda')}">${STAR}</button></div>`;
  }
  // Lo que va encima del buscador: en Celebraciones, para qué modo se elige o el momento abierto; en Emotes, la rueda.
  function gestureHead(current=look()){
    if(slot==='emotes')return wheelBox(current);
    if(!cueOpen){
      const own=id=>Celebrations.cuesOf(id).filter(cue=>cueValue(cue.id,id)).length;
      const modes=Celebrations.MODES.map(([id,name])=>{const n=id==='all'?0:own(id);return `<option value="${id}"${id===celebrationMode?' selected':''}>${name}${!n?'':n===1?t(' · 1 cambio'):t` · ${n} cambios`}</option>`}).join('');
      return `<div class="cue-intro"><div><h3>${placing?t`¿Cuándo haces «${emoteOf(placing).name}»?`:t('¿Cuándo?')}</h3><p>${placing?`${t('Toca un momento y queda puesto.')} <button type="button" class="duel-link" data-place-cancel>${t('Cancelar')}</button>`:t('Toca un momento y elige qué hace tu avatar.')}</p></div><label class="cue-mode">${t('Vale para:')}<select class="wardrobe-grade" data-celebration-mode>${modes}</select></label></div>`;
    }
    const {name,when}=cueText(cueOpen),clip=reaction(celebrationMode,cueOpen).clip;
    return `<button type="button" class="cue-back" data-cue-back aria-label="${t('Volver a los momentos')}" title="${t('Volver a los momentos')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H6M11 6.5L5.5 12l5.5 5.5"/></svg></button>${cueIcon(cueOpen)}<p class="cue-text"><b>${name}</b><small>${when}${celebrationMode==='all'?'':t` · Solo en ${modeName()}`}</small><small>${t`Puesto: <b>${emoteOf(clip)?.name||t('Sin gesto')}</b>`}</small></p>`;
  }
  const redrawHead=()=>{const head=main.querySelector('.gesture-head');if(head)head.innerHTML=gestureHead()};
  // Cambia solo las cartas indicadas (gestos o las opciones de delante), sin rehacer la lista.
  function repaint(ids){
    for(const id of new Set(ids)){
      const item=emoteOf(id),node=main.querySelector(item?`.wardrobe-results [data-item="emote:${id}"]`:`[data-cue-pick="${id}"]`);if(!node)continue;
      const cell=node.closest('.emote-cell')||node,held=cell.contains(document.activeElement)?focusKey(document.activeElement):'';
      cell.outerHTML=item?gestureCard(item):specialCard(id);if(held)refocus(held);
    }
  }
  // Rehace la parte del armario sin tocar la ficha: el avatar grande no se corta al pasar de los momentos a los gestos.
  function redrawSide(){
    const box=main.querySelector('.wardrobe');if(!box){draw();return}
    box.outerHTML=wardrobe(look());centreSlot();paintTry();
  }
  function openCue(id){
    cueScroll=layout.scrollTop;cueOpen=lastCue=id;trying=null;show='todo';kind='';grade='';query='';
    redrawSide();refocus('[data-cue-back]');actNow();
    // La cabecera del momento, en su sitio fijo: las cartas empiezan justo debajo.
    const head=main.querySelector('.gesture-head');layout.scrollTop=0;
    const top=Math.max(0,head.getBoundingClientRect().top-layout.getBoundingClientRect().top-(parseFloat(getComputedStyle(head).top)||0));
    layout.scrollTop=matchMedia('(max-width:760px)').matches?top:Math.min(top,cueScroll);
  }
  function closeCue(){const id=cueOpen;cueOpen='';trying=null;redrawSide();layout.scrollTop=cueScroll;refocus(`[data-cue-open="${id}"]`)}
  // Elige lo que se hace en el momento abierto.
  function pickCue(value){
    const before=cueValue(cueOpen);trying=null;rehearsing='';setCue(celebrationMode,cueOpen,value);
    repaint([before,value]);markTrying();paintTry();redrawHead();act(reaction(celebrationMode,cueOpen));
    gestureSay(t`Guardado en «${cueText(cueOpen).name}»: ${emoteOf(value)?.name||(value==='none'?t('sin gesto'):value===''&&general()?t('el general'):t('el de siempre'))}.`);
  }
  // Pone un gesto que se trae de fuera en el momento tocado.
  function placeCue(id){
    const item=emoteOf(placing),{name}=cueText(id);placing='';lastCue=id;setCue(celebrationMode,id,item.id);
    redrawHead();redrawResults();refocus(`[data-cue-open="${id}"]`);actNow();showToast(t`«${item.name}», puesto en «${name}».`);
  }
  const markTrying=()=>{for(const node of main.querySelectorAll('.wardrobe-results [data-item]'))node.classList.toggle('is-trying',!!trying&&node.dataset.item===trying.slot+':'+trying.id)};

  // ---- Emotes. «Tu rueda»: sus gestos en orden; al tocar uno salen los botones para moverlo o quitarlo.
  // La rueda cuenta con los gestos conseguidos, en el orden en que llegaron (los de nivel y los de siempre, primero).
  const emoteWheel=()=>{
    const won=Celebrations.EMOTES.filter(item=>(item.price>0||Avatar.earned(item))&&owns(item)).map(item=>[state.owned.indexOf('emote:'+item.id),item.id]).sort(([a],[b])=>a-b);
    return Celebrations.wheel(state.emotes.filter(id=>owns(emoteOf(id))),won.map(([,id])=>id));
  };
  const wheelIds=()=>emoteWheel().map(({id})=>id);
  // Se avisa al Lobby y al Salón cuando cambia, sea por la estrella o porque hay un gesto más o uno menos.
  let wheelTold='';
  function wheelChanged(){const wheel=emoteWheel(),now=JSON.stringify(wheel);if(now===wheelTold)return;wheelTold=now;document.dispatchEvent(new CustomEvent('faraday:emotes',{detail:{wheel}}))}
  function wheelBox(current){
    const ids=wheelIds(),max=Celebrations.WHEEL_MAX,at=ids.indexOf(wheelPick),picked=emoteOf(ids[at]);
    const places=Array.from({length:max},(_,i)=>{
      const item=emoteOf(ids[i]);if(!item)return `<li class="wheel-empty" aria-hidden="true"><span class="cue-photo">${i+1}</span></li>`;
      return `<li><button type="button" data-wheel-pick="${item.id}" aria-pressed="${i===at}" aria-label="${t`Puesto ${i+1}: ${item.name}`}"><span class="cue-photo">${gesturePhoto(item.id,current)}<i>${i+1}</i></span><span>${item.label}</span></button></li>`;
    }).join('');
    const move=(step,label,path)=>`<button type="button" data-wheel-move="${step}" aria-label="${label}"${ids[at+step]===undefined?' disabled':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
    return `<section class="wheel" aria-labelledby="wheel-title"><h3 id="wheel-title">${t`Tu rueda <small>${ids.length} de ${max}</small>`}</h3><p>${window.FaradayApp?.salon===false?t('Los gestos que puedes hacer en el Lobby, en este orden.'):t('Los gestos que puedes hacer en el Salón, en este orden.')}</p><ol class="wheel-places">${places}</ol>
<div class="wheel-bar">${picked?`<b>${picked.name}</b>${move(-1,t('Mover antes'),'M14.5 6L8.5 12l6 6')}${move(1,t('Mover después'),'M9.5 6l6 6-6 6')}<button type="button" data-emote-fav="${picked.id}">${t('Quitar')}</button>`:`<p>${ids.length<max?t('Toca uno para moverlo o quitarlo. Con la estrella de cada carta añades más.'):t('Toca uno para moverlo o quitarlo. Con la estrella de cada carta añades otros.')}</p>`}</div></section>`;
  }
  // Guarda la rueda y repinta lo justo: la propia rueda y las cartas que han cambiado de puesto.
  function setWheel(list,note,focus){
    const before=wheelIds();state.emotes=Celebrations.favorites(list);save();wheelChanged();const after=wheelIds();
    repaint([...before,...after].filter(id=>before.indexOf(id)!==after.indexOf(id)));
    const inHead=main.querySelector('.gesture-head')?.contains(document.activeElement);redrawHead();
    if(inHead&&!refocus(focus))refocus('[data-wheel-pick]');
    gestureSay(note);
  }
  // Añade a la rueda o quita de ella. Devuelve si lo ha hecho.
  function toggleWheel(id){
    const item=emoteOf(id),ids=wheelIds(),on=ids.includes(id),max=Celebrations.WHEEL_MAX;if(!item||!owns(item))return false;
    if(!on&&ids.length>=max){showToast(t`Tu rueda ya tiene ${max} gestos: quita uno para añadir otro.`);return false}
    if(on&&wheelPick===id)wheelPick='';
    const next=on?ids.filter(one=>one!==id):[...ids,id];
    setWheel(next,on?next.length?t`«${item.name}» ya no está en tu rueda.`:t('Vuelve la rueda de serie.'):t`«${item.name}», en el puesto ${next.length} de tu rueda.`,'[data-wheel-pick]');
    if(!on)act(id);return true;
  }

  // ---- Tocar la carta de un gesto. Si se tiene: en Celebraciones queda puesto, en Emotes lo hace el avatar y en «Todo» se
  // pregunta dónde usarlo. Si no se tiene, se prueba, con lo que falta para conseguirlo.
  function tapGesture(item){
    const own=owns(item);
    if(!GESTURES.includes(slot)){using=own&&using!==item?item:null;trying=!own&&trying!==item?item:null;draw();return}
    if(own&&slot==='celebraciones'){pickCue(item.id);return}
    trying=own||trying===item?null:item;rehearsing='';markTrying();paintTry();
    if(trying||own)act(item.id);else actNow();
    gestureSay(own?t`Vista previa: ${item.name}.`:trying?t`Probando ${item.name}.`:'');
  }
  // Un gesto recién comprado queda en uso donde se estaba mirando. Devuelve lo que se le cuenta al jugador.
  function settle(item,{part,mode,cue}){
    if(part==='celebraciones'&&cue){setCue(mode,cue,item.id);return t`Puesto en «${cueText(cue,mode).name}».`}
    if(sinRueda){using=item;return t('Ya puedes ponerlo en Celebraciones.')}
    if(state.emotes.length&&wheelIds().length<Celebrations.WHEEL_MAX)state.emotes=Celebrations.favorites([...wheelIds(),item.id]);
    const at=wheelIds().indexOf(item.id);if(part!=='emotes')using=item;
    return at>=0?t`Está en tu rueda, en el puesto ${at+1}.`:t('Tu rueda está llena: quita uno para añadirlo.');
  }
  // swapping = la misión que se está a punto de cambiar (pide confirmar); shield = la oferta de proteger la racha que
  // da el servidor a quien tiene cuenta ({days}); shieldTold = ya se avisó en esta visita.
  let swapping=null,shield=null,shieldTold=false;
  let chestAsk=''; // El cofre que se está a punto de comprar: pide confirmar, como cambiar una misión.
  // Una misión se puede cambiar si no es la del reto de hoy, no está completada ni recogida y no salió ya de un cambio.
  const canSwap=(period,id)=>id!=='reto-hoy'&&!(period.swapped||[]).includes(id)&&!period.claimed.includes(id)&&(period.progress[id]||0)<MISSIONS[id].goal;
  // Si la racha se puede proteger: {days}. Ayer no se jugó, hoy todavía tampoco y la racha era de 3 días o más.
  // Con cuenta lo dice el servidor; sin cuenta, la racha de este navegador.
  function shieldOffer(){
    if(linked)return shield;
    return state.streak.count>=REWARD.shield.from&&state.streak.last===shift(madrid(),-2)?{days:state.streak.count}:null;
  }
  const shieldNote=days=>t`Ayer no jugaste: tu racha de ${days} días está a punto de perderse. Puedes protegerla en tu perfil.`;
  // Sin cuenta, el aviso sale de este navegador (con cuenta lo da el servidor, en applyServer).
  const warnGuest=()=>{const offer=!linked&&!shieldTold&&shieldOffer();if(offer){shieldTold=true;showToast(shieldNote(offer.days))}};
  // Cada pieza se enseña sobre el muñeco por defecto, con el encuadre que mejor la muestra.
  const RARITY={especial:t('Especial'),rara:t('Rara'),epica:t('Épica'),legendaria:t('Legendaria'),nivel:t('Exclusiva')},SLOT_NAME={...Object.fromEntries(Avatar.SLOTS),emote:t('Gesto')};
  // Iconos de línea de cada parte del avatar, para las pestañas del probador.
  const SLOT_ICON={
    costume:'M12 3.5 14 8l4.5.6-3.3 3.2.8 4.7-4-2.2-4 2.2.8-4.7L5.5 8.6 10 8zM6 19.5h12',
    outfit:'M8.5 3.5 4.5 6v14.5h15V6l-4-2.5L12 9.5zM12 9.5v11M8.3 7.6l-1.8 3 2 .7M15.7 7.6l1.8 3-2 .7',
    top:'M8.5 4 4 6.5l1.8 4 2.2-1V20h8V9.5l2.2 1 1.8-4L15.5 4c-.5 1.6-1.9 2.6-3.5 2.6S9 5.6 8.5 4z',
    bottom:'M7 3.5h10l1 17h-4.2L12 10l-1.8 10.5H6zM7 7h10',
    shoes:'M3 17.5V12c0-2 .8-4 2.3-4l3 3.2c1.8 1.2 5 2 8.7 2.3 2.3.2 4 1.3 4 3.2v.8zM3 17.5h18',
    hat:'M4.5 15a7.5 7.5 0 0 1 15 0zM3 15h19M12 7.5V6',
    hair:'M5 15c-.5-6 2.5-10 7-10s7.5 4 7 10c-1-2.5-3-4.5-7-5-4 .5-6 2.5-7 5zM5 15v3M19 15v3',
    hairColor:'M12 3.5s6 6.4 6 10.8a6 6 0 0 1-12 0C6 9.9 12 3.5 12 3.5zM9.5 15a2.5 2.5 0 0 0 2.5 2.5',
    glasses:'M3 12.5a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0zM14 12.5a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0zM10 12.5c1.2-1 2.8-1 4 0',
    neck:'M6 4c0 5 2.8 8 6 8s6-3 6-8M12 12v2.5M9.5 14.5h5L12 20z',
    extra:'M12 3.5l2.1 5.4 5.4 2.1-5.4 2.1L12 18.5l-2.1-5.4L4.5 11l5.4-2.1zM18.5 17l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
    face:'M3.5 12a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0zM8.5 14.5c2 2 5 2 7 0M9 9.5v.5M15 9.5v.5',
    skin:'M12 20.5a8.5 8.5 0 1 1 8.5-8.5c0 1.9-1.4 3-3 3h-2.2a1.8 1.8 0 0 0-1.2 3.1c.8.8.3 2.4-2.1 2.4zM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01'
  };
  // Orden de las cartas: de menos a más rara; las exclusivas (nivel, «Casi casi», circuito, ediciones), al final.
  const GRADES=['comun','especial','rara','epica','legendaria','nivel'],GRADE_NAME={comun:t('Común'),...RARITY};
  const gradeOf=item=>GRADES.indexOf(Avatar.rarity(item));
  const byGrade=list=>list.map((item,i)=>[item,i]).sort(([a,i],[b,j])=>gradeOf(a)-gradeOf(b)||(a.edition?.price??a.price??0)-(b.edition?.price??b.price??0)||i-j).map(([item])=>item);
  // Buscador: sin mayúsculas ni tildes; busca en el nombre, la parte del avatar y la rareza.
  const plain=text=>String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
  const matches=(item,words)=>{const text=plain(`${item.name} ${SLOT_NAME[item.slot]||''} ${item.slot==='emote'?`${item.label||''} ${kindName(item.kind)}`:''} ${GRADE_NAME[Avatar.rarity(item)]||''}`);return words.every(word=>text.includes(word))};
  SLOT_ICON.todo='M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z';
  // Las dos categorías de gestos: una copa y un bocadillo que sonríe.
  SLOT_ICON.celebraciones='M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4';
  SLOT_ICON.emotes='M4 5h16v11h-7l-4 3.5V16H4zM9 9.2v.6M15 9.2v.6M9 12c1.8 1.5 4.2 1.5 6 0';
  const slotIcon=id=>`<svg class="slot-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${SLOT_ICON[id]||SLOT_ICON.extra}"/></svg>`;
  const LOCK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13z"/></svg>';
  // Carta de la tienda: el color dice la rareza; abajo, lo que cuesta, si ya es tuya o qué hace falta para desbloquearla.
  // Las piezas de un hueco: las del catálogo y, detrás, las versiones con acabado que se tengan (decisión 0072).
  function piecesOf(part,body){
    const extra=state.owned.map(key=>{const [itemSlot,id]=String(key).split(':');return itemSlot===part&&id&&id.includes('--')?Avatar.find(itemSlot,id):null}).filter(item=>item&&(!item.for||item.for===body));
    // En la app de iOS no se puede contratar la suscripción: sus piezas y las de la pista Plus del pase solo se ven si ya se tienen.
    // Las de un pase que ya acabó, tampoco: no se pueden conseguir.
    return [...Avatar.pieces(part,body).filter(item=>owns(item)||!((item.plus||item.soloPlus)&&window.FaradayApp?.plus===false||Avatar.over(item))),...extra];
  }
  // worn = se marca como puesta; badge = lo que dice abajo en vez de «Tuya». Los gestos los hace el avatar del jugador, con su ropa.
  const {wear}=Avatar;
  // Lo que tapa una skin o un traje no está puesto, aunque se recuerde para cuando se quiten.
  const isWorn=(item,current)=>current[item.slot]===item.id&&(item.slot==='costume'||!current.costume)&&!(current.outfit&&['top','bottom','shoes'].includes(item.slot));
  function tile(item,current,{worn=isWorn(item,current),badge=''}={}){
    const own=owns(item),rarity=Avatar.rarity(item);
    const gate=own||item.edition?'':item.plus?window.FaradayApp?.plus===false?'':t('Suscripción'):item.level?t`Nivel ${item.level}`:item.casi?t`${item.casi} «Casi casi»`:item.rango?t`Rango ${rankName(item.rango)}`:item.medalla?Medals.label(item.medalla):item.circuito?(item.circuito==='bienvenida'?t('Invitados'):item.circuito===1?t('1 amigo'):t`${item.circuito} amigos`):item.pase?t`Pase · Temporada ${Avatar.PASES[item.pase].n}`:'';
    const status=worn||badge?`<span class="tile-state on">${badge||t('Puesto')}</span>`:own?`<span class="tile-state">${item.edition?t`N.º ${serialOf(item)} de ${item.edition.total}`:item.slot==='emote'?t('Tuyo'):t('Tuya')}</span>`:item.edition?`<span class="tile-state price">${coins(item.edition.price)}</span>`:gate?`<span class="tile-state lock">${LOCK}${gate}</span>`:`<span class="tile-state price">${coins(item.price)}</span>`;
    return `<button type="button" class="profile-tile${worn?' is-on':''}${trying===item?' is-trying':''}${own?'':' is-locked'}${gate?' is-gated':''}" data-item="${item.slot}:${item.id}" data-rarity="${rarity}"${item.finish?` data-finish="${item.finish}"`:''} aria-pressed="${worn}"><span class="tile-art">${Avatar.render(item.slot==='emote'?current:Avatar.preview(item,current.body),Avatar.framing(item))}</span>${item.finish?`<span class="tile-rarity">${Avatar.FINISHES[item.finish].label}</span>`:RARITY[rarity]?`<span class="tile-rarity">${item.edition?t('De colección'):RARITY[rarity]}</span>`:''}${worn?'<span class="tile-badge" aria-hidden="true">✓</span>':''}<span class="tile-name">${item.name}</span>${status}</button>`;
  }
  // Lo que se dice de una edición de colección al probarla, y el botón de compra si se puede (decisión 0067).
  // editionInfo = {edición: {left}} que da el servidor al abrir el perfil.
  let editionInfo={};
  function editionTry(item,missing){
    const edition=item.edition,left=editionInfo[edition.id]?.left;
    const note=`<p class="profile-try-note">${left===0?t`Edición n.º ${edition.n}: agotadas las ${int(edition.total)} unidades. Búscala en el mercado.`:left>0?t`Edición n.º ${edition.n}: quedan ${int(left)} de ${int(edition.total)}, una por cuenta. Se puede vender en el mercado.`:t`Edición n.º ${edition.n}: ${int(edition.total)} unidades numeradas, una por cuenta. Se puede vender en el mercado.`}</p><button type="button" class="game-secondary" data-open-market="${edition.id}">${t('Ver en el mercado')}</button>`;
    if(!linked)return note+`<p class="profile-try-note">${t('Se compra con cuenta: entra para conseguir la tuya.')}</p>`;
    if(left===0)return note;
    if(levelOf(state.xp)<edition.level)return note+`<p class="profile-try-note">${t`Se compra desde el nivel ${edition.level}.`}</p>`;
    return note+`<button type="button" class="game-primary" data-buy-edition${missing>0?' disabled':''}>${missing>0?t`Te faltan ${coins(missing)}`:t`Comprar · ${coins(edition.price)}`}</button>`;
  }
  async function syncEditions(){
    if(!linked)return;
    try{const {editions}=await cloud('ediciones');editionInfo=Object.fromEntries(editions.map(one=>[one.id,one]));if(!shell.hidden)refresh(true)}catch{}
  }
  // Categoría Armario: las categorías (las partes del avatar con lo que tienes de cada una y, al final, Celebraciones y Emotes), la
  // entrada al mercado, la colección y el cuerpo, los filtros de la categoría elegida y sus cartas.
  function wardrobe(current){
    const gestures=GESTURES.includes(slot),emotes=piecesOf('emote',current.body),all=everything(current),have=all.filter(owns).length,countOf=list=>`${list.filter(item=>item.id&&owns(item)).length}/${list.filter(item=>item.id).length}`;
    const tabs=[['todo',t('Todo'),countOf(all)],...Avatar.SLOTS.map(([id,label])=>[id,label,countOf(piecesOf(id,current.body))]),...GESTURES.map(id=>[id,GESTURE_NAME[id],countOf(emotes)])];
    const option=(id,label,chosen)=>`<option value="${id}"${id===chosen?' selected':''}>${label}</option>`;
    const hint=gestures?t('Buscar gesto'):t('Buscar');
    // El primer paso de Celebraciones es una lista de doce momentos: ni buscador ni filtros.
    const tools=slot==='celebraciones'&&!cueOpen?'':`<div class="wardrobe-tools"><label class="wardrobe-search"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13zM15.5 15.5 20 20"/></svg><input type="search" data-search value="${query.replace(/&/g,'&amp;').replace(/"/g,'&quot;')}" placeholder="${hint}" aria-label="${gestures?t('Buscar gestos'):t('Buscar piezas')}" autocomplete="off" enterkeyhint="search"></label>${gestures?`<select class="wardrobe-grade" data-kind aria-label="${t('Tipo de gesto')}"><option value="">${t('Tipo')}</option>${Celebrations.KINDS.map(([id,name])=>option(id,name,kind)).join('')}</select>`:''}<select class="wardrobe-grade" data-grade aria-label="${t('Rareza')}"><option value="">${t('Rareza')}</option>${GRADES.map(id=>option(id,GRADE_NAME[id],grade)).join('')}</select></div>`;
    return `<div class="wardrobe">${cueOpen&&slot==='celebraciones'?'':`<div class="profile-slots wardrobe-slots" role="tablist" aria-label="${t('Categorías del armario')}">${tabs.map(([id,label,count])=>`<button type="button" role="tab" aria-selected="${id===slot}" tabindex="${id===slot?0:-1}" data-slot="${id}">${slotIcon(id)}<span>${label}</span><small>${count}</small></button>`).join('')}</div>`}
${gestures?`<div class="gesture-head${slot==='celebraciones'&&cueOpen?' cue-head':''}">${gestureHead(current)}</div>`:`${marketDoor()}<div class="wardrobe-head"><div class="wardrobe-collection"><p><b>${t('Colección')}</b><span>${have} / ${all.length}</span></p><div class="mission-bar" role="img" aria-label="${t`Tienes ${have} de ${all.length} piezas`}"><i style="--m:${have/all.length}"></i></div></div><div class="profile-body" role="group" aria-label="${t('Cuerpo del avatar')}">${Avatar.BODIES.map(([id,label])=>`<button type="button" aria-pressed="${id===current.body}" data-body="${id}">${label}</button>`).join('')}</div></div>`}
${tools}
<div class="wardrobe-results">${wardrobeResults(current,all)}</div>${gestures?'<p class="sr-only gesture-status" role="status" aria-live="polite"></p>':''}</div>`;
  }
  // Todo lo que se puede tener con este cuerpo, gestos incluidos. «Nada» y «Ninguno» (sin id) no son piezas: solo salen en su categoría.
  const everything=current=>[...Avatar.SLOTS.map(([id])=>id),'emote'].flatMap(id=>piecesOf(id,current.body)).filter(item=>item.id);
  // Filtro (todas, tuyas, por conseguir) y cartas: se rehace solo esta parte al escribir en el buscador, para no perder el foco.
  function wardrobeResults(current,all){
    if(slot==='celebraciones'&&!cueOpen)return cueList(current);
    const gestures=GESTURES.includes(slot),words=plain(query).split(/\s+/).filter(Boolean);
    const pieces=byGrade((slot==='todo'?all:piecesOf(gestures?'emote':slot,current.body)).filter(item=>(!grade||Avatar.rarity(item)===grade)&&(!gestures||!kind||item.kind===kind)&&matches(item,words)));
    const filters=[['todo',gestures?t('Todos'):t('Todo'),pieces],['tuyo',gestures?t('Tuyos'):t('Tuyas'),pieces.some(item=>item.id&&owns(item))?pieces.filter(owns):[]],['tienda',t('Por conseguir'),pieces.filter(item=>!owns(item))]],shown=filters.find(([id])=>id===show)[2];
    const narrowed=words.length||grade||(gestures&&kind),wider=slot!=='todo'&&narrowed&&!gestures?`<button type="button" class="duel-link" data-slot="todo">${t('Buscar en todo el armario')}</button>`:'';
    const where=gestures?'':slot==='todo'?t(' en el armario'):t` en ${(SLOT_NAME[slot]||'').toLowerCase()}`;
    const empty=narrowed&&!pieces.length?`${gestures?t('No hay gestos'):t('No hay piezas')}${gestures&&kind?t` de tipo ${kindName(kind).toLowerCase()}`:''}${grade?t` de rareza ${GRADE_NAME[grade].toLowerCase()}`:''}${words.length?t` con «${query.trim().replace(/[<>&"]/g,'')}»`:''}${where}.${wider?'<br>'+wider:''}`:show==='tuyo'?gestures?t('Aún no tienes ninguno de estos: pruébalos en «Por conseguir».'):t('Aún no tienes piezas de este tipo: pruébate las de la tienda.'):gestures?t('¡Ya los tienes todos!'):t('¡Ya las tienes todas!');
    const first=gestures&&slot==='celebraciones'&&!narrowed&&show!=='tienda'?specials().map(value=>specialCard(value,current)).join(''):'';
    // «Todo» son más de quinientas cartas: van las primeras, y dealRest reparte las demás en los fotogramas siguientes. Con la lista
    // ya bajada van todas, para que no se mueva de sitio.
    const make=item=>gestures?gestureCard(item,current):tile(item,current),cut=shown.length>150&&layout.scrollTop<400?60:shown.length;
    left=shown.slice(cut).map(item=>()=>make(item));
    const cards=first+shown.slice(0,cut).map(make).join('');
    return `<div class="wardrobe-filter" role="group" aria-label="${gestures?t('Qué gestos ver'):t('Qué piezas ver')}">${filters.map(([id,label,list])=>`<button type="button" aria-pressed="${id===show}" data-show="${id}">${label} <small>${list.filter(item=>item.id).length}</small></button>`).join('')}</div>
<div class="profile-items"${gestures&&cueOpen?` role="group" aria-label="${t`Gestos para «${cueText(cueOpen).name}»`}"`:''}>${cards||`<p class="wardrobe-empty">${empty}</p>`}</div>`;
  }
  let left=[],dealing=0;
  function dealRest(){
    cancelAnimationFrame(dealing);dealing=0;if(!left.length)return;
    dealing=requestAnimationFrame(()=>{
      const list=main.querySelector('.profile-items');if(!list){left=[];return}
      list.insertAdjacentHTML('beforeend',left.splice(0,60).map(make=>make()).join(''));dealRest();
    });
  }
  function redrawResults(){
    const box=main.querySelector('.wardrobe-results');if(!box){draw();return}
    const current=look();box.innerHTML=wardrobeResults(current,everything(current));dealRest();markTrying();
  }
  // Las categorías enseñan siempre la elegida: al llegar a una que queda fuera, la barra se desliza hasta ella.
  function centreSlot(){
    const bar=main.querySelector('.wardrobe-slots'),chosen=bar?.querySelector('[aria-selected=true]');if(!chosen)return;
    if(chosen.offsetLeft<bar.scrollLeft||chosen.offsetLeft+chosen.offsetWidth>bar.scrollLeft+bar.clientWidth-34)bar.scrollLeft=chosen.offsetLeft-(bar.clientWidth-chosen.offsetWidth)/2;
  }
  function missionRow(period,id){
    const mission=MISSIONS[id],progress=Math.min(mission.goal,period.progress[id]||0),done=progress>=mission.goal,claimed=period.claimed.includes(id);
    return `<li class="mission${claimed?' is-claimed':done?' is-done':''}" data-mission="${id}"><div><p>${mission.text}</p><div class="mission-bar"><i style="--m:${progress/mission.goal}"></i></div><small>${progress} / ${mission.goal}</small></div>${claimed?`<span class="mission-check" aria-label="${t('Recogida')}">✓</span>`:done?`<button type="button" class="game-primary" aria-label="${Math.min(mission.coins,cabeHoy())?t`Recoger ${Math.min(mission.coins,cabeHoy())} faradios: ${mission.text}`:t`Recoger: ${mission.text}`}" data-claim="${id}">${Math.min(mission.coins,cabeHoy())?t`Recoger +${Math.min(mission.coins,cabeHoy())} ${COIN}`:t('Recoger')}</button>`:`<span class="mission-side"><span class="mission-prize">+${coins(mission.coins)}</span>${window.Pase?.pp?.(period===state.missions.day?'day':'week')||''}${canSwap(period,id)?`<button type="button" class="mission-swap" data-swap="${id}" aria-label="${swapping===id?t`Confirmar el cambio por ${REWARD.swap} faradios: ${mission.text}`:t`Cambiar: ${mission.text}`}">${swapping===id?t`Confirmar · ${REWARD.swap} ≈`:t('Cambiar')}</button>`:''}</span>`}</li>`;
  }
  // Al recoger, el botón desaparece: el foco pasa a la siguiente misión por recoger o, si no queda ninguna, al título «Hoy».
  function focusMission(id){
    const row=main.querySelector(`[data-mission="${id}"]`),ready=[...main.querySelectorAll('[data-claim]')];
    (ready.find(one=>row&&row.compareDocumentPosition(one)&Node.DOCUMENT_POSITION_FOLLOWING)||ready[0]||main.querySelector('#mission-today'))?.focus({preventScroll:true});
  }
  // Con el tope de hoy lleno, o casi, se dice antes de recoger.
  function capNote(day,week){
    const cabe=cabeHoy();if(!cabe)return `<p class="mission-chest">${t`${FULL}: las misiones dan solo experiencia.`}${new Date(madrid()+'T12:00:00Z').getUTCDay()?t(' Las de la semana puedes recogerlas otro día.'):''}</p>`;
    return [day,week].some(period=>period.ids.some(id=>!period.claimed.includes(id)&&(period.progress[id]||0)>=MISSIONS[id].goal&&MISSIONS[id].coins>cabe))?`<p class="mission-chest">${t`Hoy solo te caben ${monedas(cabe)} más.`}</p>`:'';
  }
  // Abre un cofre. El sorteo se hace y se guarda aquí, antes de la animación: cerrar o recargar no cambia lo que ha tocado.
  const dice=()=>{try{return crypto.getRandomValues(new Uint32Array(1))[0]/2**32}catch{return Math.random()}};
  function openChest(type){
    if(!state.chests[type]||ChestOpen.open)return;
    // Con cuenta, el cofre se abre en el servidor: allí se sortea y se reparten los premios (decisión 0063).
    if(linked){
      if(opening)return;opening=true;
      serverAsk('abrir-cofre',{type},t('No se pudo abrir el cofre. Inténtalo otra vez.'),t('Ese cofre ya no está.')).then(data=>{
        if(!data){opening=false;refresh();syncServer();return}
        applyServer(data,true);opening=false;state.stats.chests++;showChest(type,data.rewards,false);serverCoins(data.coins);
      });
      return;
    }
    // Solo tocan piezas del cuerpo que se lleva puesto (y las comunes): así el premio siempre se puede estrenar (decisión 0028).
    // Los personajes, solo con cuenta: al registrarse, el servidor no los acepta como sacados de un cofre (decisión 0165).
    const current=look(),missing=Avatar.CATALOG.filter(item=>item.price>0&&!item.level&&!owns(item)&&(!item.for||item.for===current.body)&&!Chests.CHARACTERS.includes(keyOf(item))).map(item=>({key:keyOf(item),rarity:Avatar.rarity(item)}));
    const result=Chests.roll(type,{items:missing,pity:state.pity,random:dice});
    state.chests[type]--;state.pity=result.pity;state.stats.chests++;
    showChest(type,result.rewards,true);
  }
  // Enseña la apertura de un cofre con sus premios. local = sorteado aquí (sin cuenta): se suman los faradios y las
  // piezas; si lo sorteó el servidor, ya los ha repartido él y aquí solo se apuntan las piezas en el armario.
  function showChest(type,list,local){
    const current=look(),uses=new Map();
    const rewards=Array.from(list).map(reward=>{
      if(reward.kind==='coins'){if(local)move(reward.amount,'cofres');return reward}
      if(!state.owned.includes(reward.key))state.owned.push(reward.key);
      // Con acabado (decisión 0072) se tienen las dos, la normal y la del acabado, y la que se enseña es la del acabado.
      const key=reward.finish&&Avatar.find(...(reward.key+'--'+reward.finish).split(':'))?reward.key+'--'+reward.finish:reward.key;
      if(!state.owned.includes(key))state.owned.push(key);
      const [itemSlot,id]=key.split(':'),item=Avatar.find(itemSlot,id);
      if(itemSlot==='emote'){
        const use=useOf(item,[...uses.values()].filter(one=>one.wheel).length);uses.set(key,use);
        const reaction={clip:id,mood:'',then:item.rest,repeat:id==='desmayo'?'':id};
        return {...reward,key,name:item.name,slot:t`Gesto · ${kindName(item.kind)}`,art:gesturePhoto(id,current),figure:Avatar.render(current,{live:true,zoom:'stage',reaction}),moving:true,use:{label:use.label,done:use.done,place:use.place}};
      }
      return {...reward,key,name:item.name,slot:SLOT_NAME[itemSlot],art:Avatar.render(Avatar.preview(item,current.body),Avatar.framing(item)),figure:Avatar.render(wear(current,itemSlot,id),{live:true,reaction:reaction('all','reward')})};
    });
    // Se guarda antes de la animación y se repinta con ella ya en pantalla. Al cerrar, el repintado espera un instante:
    // si se encadena «Abrir otro», las medallas se anuncian cuando se cierre el último.
    save();
    ChestOpen.play(type,rewards,{more:chestTotal(),onClose:()=>setTimeout(()=>{refresh();focusChest(type)}),
      onEquip:key=>{const [itemSlot,id]=key.split(':');if(uses.has(key))uses.get(key).apply();else state.look=wear(look(),itemSlot,id);save()},
      onMore:()=>openChest(state.chests[type]?type:Chests.TYPES.find(other=>state.chests[other]))});
    refresh();
  }
  // Al cerrar un cofre, el botón con el que se abrió o se compró puede haberse ido: el foco vuelve a ese cofre o a la pestaña.
  function focusChest(type){
    const active=document.activeElement;if(ChestOpen.open||shell.hidden||active&&active!==document.body&&!active.closest('.chest-stage'))return;
    [`[data-open-chest="${type}"]`,`[data-buy-chest="${type}"]:not(:disabled)`,'[data-tab="cofres"]'].map(one=>main.querySelector(one)).find(Boolean)?.focus({preventScroll:true});
  }
  // Cómo se usa de un toque un gesto que toca en un cofre: va a la rueda si no está y cabe; si no, al final de un duelo que le pega.
  // taken = sitios de la rueda que ya se han ofrecido a otros gestos del mismo cofre.
  function useOf(item,taken){
    const ids=wheelIds();
    if(!sinRueda&&!ids.includes(item.id)&&ids.length+taken<Celebrations.WHEEL_MAX)return {wheel:true,place:'rueda:'+item.id,label:t('Añadir a mi rueda'),done:t('En tu rueda ✓'),apply(){if(!wheelIds().includes(item.id))state.emotes=Celebrations.favorites([...wheelIds(),item.id])}};
    const cue={decepcion:'defeat',neutro:'draw'}[item.kind]||'victory',{name}=cueText(cue,'all');
    return {wheel:false,place:'momento:'+cue,label:t`Usar en «${name}»`,done:t`En «${name}» ✓`,apply(){setCue('all',cue,item.id)}};
  }
  // Comprar un cofre con faradios: como mucho Chests.BUY_CAP al día. Se abre en el momento.
  function buyChest(type){
    const chest=Chests.CHESTS[type];if(!chest||state.coins<chest.price||bought()>=Chests.BUY_CAP)return;
    // Con cuenta, la compra la cobra el servidor y después se abre allí.
    if(linked){
      if(opening)return;opening=true;
      serverAsk('comprar-cofre',{type},t('No se pudo comprar el cofre. Inténtalo otra vez.'),t('Hoy ya has comprado todos los cofres que se puede.')).then(data=>{
        opening=false;if(!data)return;
        state.bought={day:madrid(),count:bought()+1};applyServer(data,true);serverCoins(data.coins);openChest(type);
      });
      return;
    }
    move(-chest.price,'cofres-compra');state.bought={day:madrid(),count:bought()+1};grant(type);save();refresh();openChest(type);
  }
  // Pestaña Cofres: la batería, los cofres (abrir o comprar) y las probabilidades, siempre a la vista.
  function chestTab(){
    // Un cofre con premio seguro no se vende si ya se tienen todas las piezas de las rarezas que garantiza: daría faradios en su lugar.
    const body=look().body,lacks=rarity=>Avatar.CATALOG.some(item=>item.price>0&&!item.level&&!owns(item)&&(!item.for||item.for===body)&&Avatar.rarity(item)===rarity&&!Chests.CHARACTERS.includes(keyOf(item)));
    const left=Math.max(0,Chests.BUY_CAP-bought()),percent=chance=>t`${(chance*100).toLocaleString(window.I18n?.locale||'es-ES',{maximumFractionDigits:1})} %`,lower=kind=>Chests.LABEL[kind].toLowerCase();
    const card=type=>{
      const chest=Chests.CHESTS[type],have=state.chests[type],sureKinds=Object.keys(chest.sure||{}),complete=sureKinds.length>0&&!sureKinds.some(lacks);
      return `<li class="chest-item${have?' has':''}">${have?`<i class="profile-dot chest-count" aria-label="${t`Tienes ${have}`}">${have}</i>`:''}${ChestOpen.art(type)}<h4>${chest.name}</h4><p>${t`${Chests.count(type)} premios`}${chest.sure?`<br>${sureKinds.length>1?t`1 ${lower(sureKinds[0])} o mejor`:t`1 ${lower(sureKinds[0])} segura`}`:chest.perk?`<br>${chest.perk}`:''}</p>${have?`<button type="button" class="game-primary" data-open-chest="${type}">${t('Abrir')}</button>`:''}<button type="button" class="chest-buy${chestAsk===type?' is-asking':''}" data-buy-chest="${type}"${state.coins<chest.price||!left||complete?' disabled':''} aria-label="${complete?t`Cofre ${chest.name}: ya tienes todas las piezas que garantiza`:chestAsk===type?t`Comprar cofre ${chest.name} por ${int(chest.price)} faradios: confirmar`:t`Comprar cofre ${chest.name} por ${int(chest.price)} faradios`}">${complete?t('Ya lo tienes todo'):`${chestAsk===type?`<span class="buy-ask">${t('Confirmar')}</span>`:''}${int(chest.price)} ${COIN}`}</button></li>`;
    };
    // Las probabilidades van en dos tablas de tres cofres, como las filas de arriba: así caben también en el móvil.
    const odds=types=>`<table><thead><tr><th scope="col">${t('Cada premio')}</th>${types.map(type=>`<th scope="col">${Chests.CHESTS[type].name}</th>`).join('')}</tr></thead><tbody>${['faradios',...Chests.RARITIES].map(kind=>`<tr data-glow="${kind}"><td><i class="odds-dot" aria-hidden="true"></i>${Chests.LABEL[kind]}</td>${types.map(type=>`<td>${percent(Chests.CHESTS[type].odds[kind])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const sure=Chests.TYPES.filter(type=>Chests.CHESTS[type].sure).map(type=>t`${Chests.CHESTS[type].name} trae además un premio seguro: ${Object.entries(Chests.CHESTS[type].sure).map(([kind,chance])=>`${lower(kind)} ${percent(chance)}`).join(', ')}.`).join(' ');
    // Los personajes que faltan, con su probabilidad (decisión 0165). Sin cuenta no salen, y quien los tiene todos no ve la frase.
    const characters=Avatar.CATALOG.filter(item=>Chests.CHARACTERS.includes(keyOf(item))&&!owns(item)).map(item=>item.name);
    const rare=linked&&characters.length?`<p>${t`1 de cada ${int(1/Chests.CHARACTER_ODDS)} premios legendarios es un personaje que te falta: ${new Intl.ListFormat(window.I18n?.locale||'es',{type:'disjunction'}).format(characters)}.`}</p>`:'';
    return `<div class="battery"><p><b>${t('Batería')}</b><span>${Math.floor(state.charge)} / ${REWARD.charge.full}</span></p><div class="battery-bar" role="img" aria-label="${t`Batería al ${Math.floor(state.charge)} por ciento`}"><i style="--m:${state.charge/REWARD.charge.full}"></i></div><small>${t`Se carga jugando: reto de hoy +${REWARD.charge.today}, reto del archivo +${REWARD.charge.archive}, duelo +20. Llena, da un cofre Chispa.`}</small></div>
<ul class="chest-shelf">${Chests.TYPES.map(card).join('')}</ul>
<p class="chest-note">${t('Los cofres se ganan jugando: Chispa al llenar la batería y al subir de nivel; Imán a los 3 días de racha; Rayo con las tres misiones de la semana y cada 5 niveles; Dinamo cada 10 niveles; Tormenta con las rachas de 7, 14, 30 y 50 días; Faraday a los 100 días de racha y cada 100 después.')} ${left?t`También se compran con faradios: hoy puedes comprar ${left} más (máximo ${Chests.BUY_CAP} al día).`:t`También se compran con faradios: hoy ya has comprado todos los que se puede (máximo ${Chests.BUY_CAP} al día).`}</p>
<details class="chest-odds"><summary>${t('Probabilidades')}</summary>${[Chests.TYPES.slice(0,3),Chests.TYPES.slice(3)].map(odds).join('')}
${rare}<p>${sure} ${t`Imán nunca trae lotes de faradios. Cada pieza de ropa, pantalón, zapatillas o cabeza que sale puede traer además su versión con acabado: ${Object.entries(Chests.FINISH_ODDS).map(([finish,chance])=>`${Avatar.FINISHES[finish].label.toLowerCase()} ${percent(chance)}`).join(', ')}. Nunca sale una pieza que ya tengas: si no quedan de esa rareza, recibes faradios. Si abres ${Chests.PITY} cofres seguidos sin una épica o legendaria, el siguiente la trae seguro (llevas ${Math.min(state.pity,Chests.PITY)}).`}</p></details>`;
  }
  // Fundición (decisión 0071), dentro de la pestaña Cofres. foundry = está abierta; melt = las piezas elegidas;
  // melting = lo que se está a punto de hacer con ellas ('reciclar' o 'fundir'), que pide confirmar.
  let foundry=false,melt=[],melting='';
  const keyOf=item=>item.slot+':'+item.id,sold=item=>item.price>0&&!item.level&&!item.casi&&!item.circuito&&!item.edition;
  const recycleValue=item=>Math.round(item.price*REWARD.foundry.back);
  // Lo que se puede fundir: piezas compradas o de cofre que se tienen y no se llevan puestas (ni en el otro cuerpo). De los gestos,
  // los que no salen en ningún momento ni se han puesto en la rueda.
  function meltable(){
    // closet guarda también el último look del cuerpo de ahora, que ya no cuenta: para este vale lo que lleva puesto.
    const worn=new Set(),now=look();
    for(const one of [now,...Object.entries(state.closet||{}).filter(([body])=>body!==now.body).map(([,one])=>one)])for(const [part,id] of Object.entries(one||{}))if(id)worn.add(part+':'+id);
    for(const id of [...Object.keys(Celebrations.used(mine())),...state.emotes])worn.add('emote:'+id);
    return byGrade(Avatar.CATALOG.filter(item=>sold(item)&&state.owned.includes(keyOf(item))&&!worn.has(keyOf(item))&&!fixed.includes(keyOf(item))&&!prized.includes(keyOf(item))));
  }
  // La rareza que saldría de fundir las elegidas, si son las justas, de la misma rareza y queda alguna pieza por conseguir.
  function smeltInto(chosen){
    const grades=[...new Set(chosen.map(item=>Avatar.rarity(item)))],next=grades.length===1?Chests.RARITIES[Chests.rank(grades[0])+1]:null,body=look().body;
    if(chosen.length!==REWARD.foundry.need||!next)return null;
    const pool=Avatar.CATALOG.filter(item=>sold(item)&&!owns(item)&&(!item.for||item.for===body)&&Avatar.rarity(item)===next&&!Chests.CHARACTERS.includes(keyOf(item)));
    return {next,pool};
  }
  // Las ganadas en la pista Plus se ven apagadas, con el motivo. En la app de iOS, sin nombrar Plus.
  const keptTile=item=>`<div class="profile-tile is-gated" data-rarity="${Avatar.rarity(item)}"><span class="tile-art">${Avatar.render(item.slot==='emote'?look():Avatar.preview(item,item.for||look().body),Avatar.framing(item))}</span><span class="tile-name">${item.name}</span><span class="tile-state lock">${window.FaradayApp?.plus===false?t('Premio de temporada: es para siempre'):t('Ganada con Plus: es para siempre')}</span></div>`;
  const foundryDoor=()=>`<div class="foundry-door"><p><b>${t('Fundición')}</b><small>${t`Recicla las piezas que no uses por faradios, o funde ${REWARD.foundry.need} de la misma rareza para conseguir una de la siguiente.`}</small></p><button type="button" class="game-secondary" data-foundry>${t('Abrir')}</button></div>`;
  function foundryTab(){
    const list=meltable(),kept=byGrade(Avatar.CATALOG.filter(item=>prized.includes(keyOf(item))&&state.owned.includes(keyOf(item)))),body=look().body;melt=melt.filter(key=>list.some(item=>keyOf(item)===key));
    const chosen=list.filter(item=>melt.includes(keyOf(item))),back=chosen.reduce((sum,item)=>sum+recycleValue(item),0),into=smeltInto(chosen);
    const card=item=>{const on=melt.includes(keyOf(item)),rarity=Avatar.rarity(item);
      return `<button type="button" class="profile-tile${on?' is-trying':''}" data-melt="${keyOf(item)}" data-rarity="${rarity}" aria-pressed="${on}"><span class="tile-art">${Avatar.render(item.slot==='emote'?look():Avatar.preview(item,item.for||body),Avatar.framing(item))}</span>${RARITY[rarity]?`<span class="tile-rarity">${RARITY[rarity]}</span>`:''}${on?'<span class="tile-badge" aria-hidden="true">✓</span>':''}<span class="tile-name">${item.name}</span><span class="tile-state price">+${coins(recycleValue(item))}</span></button>`};
    const smeltLabel=melting==='fundir'?t`Confirmar: fundir ${REWARD.foundry.need}`:into?(into.pool.length?t`Fundir ${REWARD.foundry.need} → 1 ${GRADE_NAME[into.next].toLowerCase()}`:t`Ya tienes todas las de rareza ${GRADE_NAME[into.next].toLowerCase()}`):t`Fundir: elige ${REWARD.foundry.need} de la misma rareza`;
    return `<div class="foundry-head"><button type="button" class="duel-link" data-foundry>${t('← Volver a los cofres')}</button><h3 class="mission-title">${t('Fundición')} <small>${chosen.length===1?t('1 elegida'):t`${chosen.length} elegidas`}</small></h3>
<p class="foundry-note">${t`Elige piezas que no lleves puestas y gestos que no uses. <b>Reciclar</b> devuelve el ${Math.round(REWARD.foundry.back*100)}\u00a0% de su precio. <b>Fundir</b> ${REWARD.foundry.need} de la misma rareza da una pieza al azar de la rareza siguiente que no tengas. Las piezas elegidas se pierden; pueden volver a salir en cofres.`}${!fixed.length?'':fixed.length===1?t(' Hay una pieza que trajiste de jugar sin cuenta: se queda contigo y no se funde.'):t` Hay ${fixed.length} piezas que trajiste de jugar sin cuenta: se quedan contigo y no se funden.`}</p></div>
<div class="profile-items">${list.length?'':`<p class="wardrobe-empty">${t('No tienes piezas para fundir: valen las compradas o de cofre que no lleves puestas y los gestos que no uses.')}</p>`}${list.map(card).join('')}${kept.map(keptTile).join('')}</div>
<div class="foundry-bar"><button type="button" class="game-secondary" data-recycle${chosen.length?'':' disabled'}>${melting==='reciclar'?t`Confirmar: reciclar ${chosen.length}`:chosen.length?t`Reciclar · +${int(back)} ${COIN}`:t('Reciclar')}</button><button type="button" class="game-primary" data-smelt${into&&into.pool.length?'':' disabled'}>${smeltLabel}</button></div>`;
  }
  // Quita del armario las piezas fundidas.
  // fixed = las que trajo de jugar sin cuenta y no cabían por precio (decisión 0154): son suyas, pero no se funden.
  // prized = las ganadas en la pista Plus del pase (decisión 0167): tampoco. Lo dice el servidor con el origen de cada pieza.
  let fixed=[],prized=[];
  function lose(keys){state.owned=state.owned.filter(key=>!keys.includes(key));melt=[]}
  // La entrada al mercado desde el armario (decisiones 0073 y 0074; la pantalla está en dist/market.js).
  const marketDoor=()=>`<div class="foundry-door market-door"><p><b>${t('Mercado')}</b><small>${t('Compra, vende e intercambia las piezas «De colección».')}</small></p><button type="button" class="game-secondary" data-open-market><span class="door-wide">${t('Abrir')}</span><span class="door-low">${t('Mercado')}</span></button></div>`;
  // Pestaña Medallas: resumen, la ficha de la elegida, las medallas con su nivel y avance, y las insignias.
  let picked='';
  const dateText=day=>new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Madrid'}).format(new Date(day+'T12:00:00Z'));
  function medalTile(def,stats){
    const p=Medals.progress(def,stats),id=Medals.idOf(def,Math.max(1,p.level)),isMedal=def.kind==='medalla',isNew=state.medals.fresh.some(fresh=>Medals.parse(fresh).def===def);
    const status=p.complete?`<small>${isMedal?t('Completada'):t('Conseguida')}</small>`:`<div class="mission-bar"><i style="--m:${p.ratio}"></i></div><small>${int(Math.min(p.value,p.goal))} / ${int(p.goal)}${p.unit?' '+p.unit:''}</small>`;
    return `<button type="button" class="medal-tile${p.level?' is-got':''}${picked===def.id?' is-picked':''}" data-medal="${def.id}" aria-pressed="${picked===def.id}">${isNew?`<span class="medal-new">${t('Nueva')}</span>`:''}${Medals.art(id,{locked:!p.level,extra:isNew?'is-new':''})}<b>${def.name}</b>${isMedal?`<span class="medal-tier">${p.level?Medals.tierName(p.level):t('Sin conseguir')}</span><span class="medal-pips" aria-hidden="true">${def.goals.map((_,i)=>`<i class="${i<p.level?'on':''}"></i>`).join('')}</span>`:''}${isMedal||def.goals[0]>1||p.complete?status:`<small>${t('Sin conseguir')}</small>`}</button>`;
  }
  function medalDetail(def,stats){
    const p=Medals.progress(def,stats),isMedal=def.kind==='medalla',id=Medals.idOf(def,Math.max(1,p.level)),got=state.medals.got[Medals.idOf(def,p.level)],shown=featured()[0]===id;
    const steps=isMedal?`<ol class="medal-steps">${def.goals.map((goal,i)=>`<li class="${i<p.level?'on':''}"><span aria-hidden="true">${i<p.level?'✓':'·'}</span><b>${Medals.tierName(i+1)}</b><span>${def.text(goal)}</span></li>`).join('')}</ol>`:'';
    return `<section class="medal-detail" aria-live="polite">${Medals.art(id,{locked:!p.level})}<h3>${def.name}${isMedal&&p.level?` · ${Medals.tierName(p.level)}`:''}</h3>
<p>${isMedal?p.complete?t('Tienes los cuatro niveles.'):t`Siguiente nivel: ${Medals.tierName(p.level+1).toLowerCase()}. Llevas ${int(p.value)} de ${int(p.goal)}.`:def.text()}</p>
${medalPieces(def.goals.map((goal,i)=>Medals.idOf(def,i+1))).map(item=>`<p class="medal-detail-prize">${owns(item)?t`Tienes una pieza para el avatar: <b>${item.name}</b>`:t`Da una pieza para el avatar: <b>${item.name}</b>`}${isMedal?t` (nivel ${Medals.tierName(Medals.parse(item.medalla).tier).toLowerCase()})`:''}.</p>`).join('')}
<p class="medal-detail-date">${p.level&&got?t`Conseguida el ${dateText(got)}`:!isMedal&&def.goals[0]>1?t`Llevas ${int(p.value)} de ${int(def.goals[0])}`:t('Aún sin conseguir')}</p>${steps}
<div class="medal-detail-actions">${p.level?shown?`<span>${t('★ Es tu medalla destacada: la ven tus rivales y tu liga')}</span>`:`<button type="button" class="game-primary" data-pin="${def.id}">${t('Destacar junto a mi nombre')}</button>`:''}<button type="button" class="duel-link" data-medal="${def.id}">${t('Cerrar')}</button></div></section>`;
  }
  function medalTab(){
    const stats=medalStats(),count=gotMedals().length,chosen=Medals.ALL.find(def=>def.id===picked);
    return `<div class="medal-summary"><p><b>${t`${count} de ${Medals.TOTAL}`}</b><small>${t('medallas e insignias')}</small></p><div class="mission-bar" role="img" aria-label="${t`${count} de ${Medals.TOTAL} conseguidas`}"><i style="--m:${count/Medals.TOTAL}"></i></div></div>
${chosen?medalDetail(chosen,stats):''}
<h3 class="mission-title">${t('Medallas <small>bronce, plata, oro y diamante</small>')}</h3><div class="medal-grid">${Medals.MEDALS.map(def=>medalTile(def,stats)).join('')}</div>
<h3 class="mission-title">${t('Insignias <small>se consiguen una vez</small>')}</h3><div class="medal-grid">${Medals.BADGES.map(def=>medalTile(def,stats)).join('')}</div>`;
  }
  const planPrice=()=>billing?.price&&Number.isFinite(billing.price.amount)
    ?`${new Intl.NumberFormat(window.I18n?.locale||'es-ES',{style:'currency',currency:(billing.price.currency||'eur').toUpperCase()}).format(billing.price.amount/100)}${{month:t(' al mes'),year:t(' al año'),week:t(' a la semana'),day:t(' al día')}[billing.price.interval]||''}`:'';
  // planOffer = lo que necesitan las ofertas y la página de Plus (dist/plus-page.js, decisión 0139): prices = el mensual
  // y el anual (con la venta cerrada, los de referencia), managed = ya es cliente.
  const planOffer=()=>({plus,pending:!planKnown&&!!link.owner,linked,enabled:!!billing?.enabled,price:planPrice(),
    prices:billing?.prices||(billing?.price?{month:billing.price}:{}),managed:!!billing?.managed,until:plusUntil,
    // vende = quién vende; desistir = {hasta} mientras se puede desistir; apple = contratado en la app de iPhone; espera = {pedido, desde} si desistió hace
    // menos de un año (decisión 0164).
    vende:billing?.vende,espera:billing?.espera,desistir:billing?.desistir,apple:!!billing?.apple});
  function planCard(){
    if(window.FaradayApp?.plus===false)return '';
    const price=planPrice();
    const until=plus&&plusUntil?`<small>${t`Activo hasta el ${dateText(madrid(new Date(plusUntil)))}`}</small>`:'';
    const action=!linked?`<button type="button" class="game-primary" data-plan-login>${t('Entrar y descubrir Plus →')}</button>`:plus&&billing?.apple&&!billing.managed?'':billing?.managed?`<button type="button" class="game-primary" data-manage-plan>${plus&&billing?.apple?t('Gestionar mi suscripción de la web'):t('Gestionar mi suscripción')}</button>`:!plus&&billing?.enabled&&!billing.espera?`<button type="button" class="game-primary" data-subscribe>${price?t`Activar Plus · ${escapeHtml(price)} →`:t('Activar Plus →')}</button>`:'';
    const undo=plus&&billing?.desistir?`<p class="profile-plan-note"><a href="${window.I18n?.legal?.('legal/desistir.html')||'legal/desistir.html'}">${t('Desistir del contrato aquí')}</a> · ${billing.desistir.hasta?t`hasta el ${dateText(madrid(new Date(billing.desistir.hasta)))}`:t('en los primeros 14 días')}</p>`:'';
    const note=plus&&billing?.apple?t('Lo contrataste en la app de iPhone: se gestiona en los ajustes del iPhone y las devoluciones se piden a Apple, en reportaproblem.apple.com.'):plus?t('Tus ventajas ya están activas.'):!linked?t('Entra con tu cuenta para consultar el precio y la disponibilidad.'):billing?.espera?t`Pediste la devolución el ${dateText(madrid(new Date(billing.espera.pedido)))}. Podrás volver a contratarlo a partir del ${dateText(madrid(new Date(billing.espera.desde)))}.`:billing?.enabled?t('Suscripción con renovación automática. Cancela cuando quieras desde tu perfil.'):t('Todavía no se puede contratar. Aquí verás el precio y podrás activarlo cuando esté disponible.');
    return `<section class="profile-plan${plus?' is-plus':''}" aria-label="Faraday Plus">
      <p><b>FARADAY PLUS</b><span>${plus?t('Activo'):t('Tu siguiente nivel')}</span></p>
      <h3>${plus?t('Todo listo. Sigue jugando.'):t('Más juego. Menos pausas.')}</h3>
      <ul><li><b>${t('Traza y Ascensión sin anuncios')}</b><span>${t('Una partida tras otra, sin anuncios de continuación.')}</span></li>
      <li><b>${t('Retos extra sin anuncios')}</b><span>${t('Sigue practicando después de la edición diaria.')}</span></li>
      <li><b>${t('Duelos ilimitados')}</b><span>${t('Que las ganas de revancha pongan el límite.')}</span></li>
      <li><b>${t('Pase Plus')}</b><span>${t('La pista Plus del pase de temporada, con misiones e hitos propios.')}</span></li>
      <li><b>${t('Hazlo más tuyo')}</b><span>${t('Piezas de suscriptor y ventas sin tope en el mercado.')}</span></li></ul>
      ${action}${plus?'':'<button type="button" class="profile-plan-more" data-open-plus="perfil">'+(billing?.espera?t('Ver qué incluye'):t('Ver planes: mensual o anual'))+'</button>'}<p class="profile-plan-note">${note}</p>${undo}${until}
      <p class="profile-plan-fair">${t('Los premios se ganan jugando. El mismo mérito y las mismas recompensas para todos.')}</p>
    </section>`;
  }
  // Entrada común para las ofertas de todas las modalidades. Cada juego puede suspender su pantalla.
  function openPlan({mode='general'}={}){
    if(window.FaradayApp?.plus===false)return;
    if(!document.dispatchEvent(new CustomEvent('faraday:before-plan',{detail:{mode},cancelable:true})))return;
    // La página de Plus a pantalla completa (decisión 0138). Si no ha cargado, el recuadro del perfil.
    if(window.PlusPage){window.PlusPage.open({mode});return}
    setTimeout(()=>{
      open();
      const plan=main.querySelector('.profile-plan');
      if(plan){plan.tabIndex=-1;plan.scrollIntoView({block:'center'});plan.focus({preventScroll:true})}
    },0);
  }
  // Vitrina: las tres mejores, siempre a la vista bajo el nivel.
  function showcase(){
    const best=featured().slice(0,3),count=gotMedals().length;
    const slot=id=>{if(!id)return '<span class="profile-medal is-empty" aria-hidden="true"><i class="medal-slot"></i></span>';const {def,tier}=Medals.parse(id);return `<button type="button" class="profile-medal" data-tab="medallas" data-show-medal="${def.id}" aria-label="${Medals.label(id)}">${Medals.art(id)}<b>${def.name}</b><small>${def.kind==='medalla'?Medals.tierName(tier):t('Insignia')}</small></button>`};
    return `<div class="profile-medals"><p class="profile-medals-head" style="margin:0"><span>${t('Vitrina')}</span><small>${count} / ${Medals.TOTAL}</small></p><div class="profile-medals-row">${[0,1,2].map(i=>slot(best[i])).join('')}</div>${count?'':`<p class="profile-medals-note">${t('Completa tu primer reto y estrena la vitrina.')}</p>`}</div>`;
  }
  // Mientras los faradios vuelan hasta el contador (coin-fly.js, decisión 0068), el contador enseña lo que van sumando
  // las monedas que llegan, no el saldo final, aunque el perfil se redibuje entre medias.
  let coinShow=null;
  function flyCoins(origin,before){
    const pill=$('#profile-coins'),paint=n=>{coinShow=n;pill.innerHTML=coins(n)};
    if(!window.CoinFly||shell.hidden||!(state.coins>before))return;
    return CoinFly.fly({from:origin,pill,start:before,end:state.coins,paint,done:()=>{coinShow=null}});
  }
  // Perfil y cuenta (antes, el botón con la inicial de la portada): el apodo de duelos, ligas y comunidad, y entrar o salir.
  const NICK='casi-casi:duelo:perfil';
  const nickname=()=>{try{const value=JSON.parse(localStorage.getItem(NICK));if(typeof value?.name==='string')return value.name}catch{}return ''};
  function profileTab(){
    const account=typeof currentAccount!=='undefined'?currentAccount:null;
    return `<div class="profile-account"><h3 class="mission-title">${t('Tu perfil')}</h3>
<label class="duel-name-field profile-name-field"><span>${t('Tu apodo')}</span><input id="profile-name" type="text" maxlength="16" autocomplete="nickname" placeholder="${t('Cómo te verán los demás')}" value="${escapeHtml(window.I18n?.apodo?.(nickname())??nickname())}"></label>
<p class="profile-account-note">${t('Es el nombre con el que sales en los duelos, las ligas y las preguntas de la comunidad.')}</p>
<h3 class="mission-title">${t('Tu cuenta')}</h3>
${expired?`<p class="profile-account-note">${window.FaradayApp?t('<b>Tu sesión ha caducado.</b> Entra otra vez para guardar y cobrar lo que juegues. Si sales, este iPhone empieza de cero.'):t('<b>Tu sesión ha caducado.</b> Entra otra vez para guardar y cobrar lo que juegues. Si sales, este navegador empieza de cero.')}</p><button type="button" class="game-primary" data-plan-login>${t('Entrar otra vez')}</button><button type="button" class="duel-link profile-erase" data-auth-logout>${t('Salir de la cuenta')}</button>`
:account?`<p class="profile-account-note">${t`Sesión iniciada con <b>${escapeHtml(account.email||account.name||t('tu cuenta'))}</b>. Tu progreso se guarda en tu cuenta.`}</p><button type="button" class="game-secondary profile-logout" data-auth-logout>${t('Cerrar sesión')}</button><button type="button" class="duel-link profile-erase" data-auth-borrar>${t('Borrar mi cuenta')}</button>`
:`<p class="profile-account-note">${window.FaradayApp?t('Juegas sin cuenta: tu progreso solo está en este iPhone.'):t('Juegas sin cuenta: tu progreso solo está en este navegador.')}</p><button type="button" class="game-primary" data-plan-login>${t('Entrar o crear cuenta')}</button>`}</div>`;
  }
  // Estadísticas (decisión 0113): las cifras de cada juego. El dibujo y las cuentas están en stats.js.
  const statsTab=()=>{const m=medalStats();return Stats.render(state.plays,{days:m.days,casi:m.casi,near:m.near,round:m.round,streak:m.streak,duelStreak:m.duelStreak})};
  // Lo llaman los juegos por rondas (Ascensión, Traza, Archivo Vivo) con lo conseguido hasta ahora en una partida.
  function tally(game,key,values,per,tops){
    if(!Stats.tally(state.plays,game,key,values,per,tops))return;
    save();if(!shell.hidden&&tab==='stats')draw();
  }
  function saveNickname(value){
    const name=value.replace(/\s+/g,' ').trim().slice(0,16);if(!name)return;
    let profile={};try{profile=JSON.parse(localStorage.getItem(NICK))||{}}catch{}
    if(profile.name===name||window.I18n?.apodo?.(profile.name)===name)return;
    try{localStorage.setItem(NICK,JSON.stringify({...profile,name}))}catch{}
    document.dispatchEvent(new CustomEvent('faraday:apodo',{detail:{name}}));showToast(t('Apodo guardado.'));
  }
  // El apodo y el historial de duelos viajan con la cuenta dentro del progreso (decisión 0154), pero aquí siguen en las claves
  // de duel.js: estas dos los cambian por los de la cuenta y avisan a quien los enseña.
  const DUELS='casi-casi:duelo:progreso',autoName=name=>!name||/^Jugador \d{3}$/.test(name);
  function rename(name){
    try{localStorage.setItem(NICK,JSON.stringify({...stored(NICK),name}))}catch{}
    document.dispatchEvent(new CustomEvent('faraday:apodo',{detail:{name,account:true}}));
  }
  function duelRecord(record){
    try{if(record)localStorage.setItem(DUELS,JSON.stringify(record));else localStorage.removeItem(DUELS)}catch{}
    document.dispatchEvent(new CustomEvent('faraday:historial'));
  }
  const duelsIn=record=>(record?.wins||0)+(record?.draws||0)+(record?.losses||0);
  // El historial de una cuenta que aún no lo ha subido sale de sus estadísticas.
  function recordOf({plays,stats}){
    const all=key=>['duel','ranked','duel3'].reduce((sum,mode)=>sum+(plays?.[mode]?.[key]||0),0),wins=all('won'),draws=all('draw'),losses=all('lost');
    return wins+draws+losses?{wins,draws,losses,streak:stats?.run||0,best:stats?.duelStreak||0}:null;
  }
  document.addEventListener('faraday:apodo',({detail})=>{const input=$('#profile-name');if(input)input.value=detail.name;if(linked&&!detail.account)save()});
  // Pase de batalla (decisión 0133, pase.js): su cabecera y sus vistas van encima de las misiones de siempre.
  const paseWrap=list=>{const pase=window.Pase;if(!pase)return list;return pase.header()+pase.tabs()+(!pase.showing()||pase.sub()==='misiones'?list+pase.plusMissions():pase.body())};
  // light = primera apertura por el armario: la ficha y las pestañas se pintan ya, y las cartas en el fotograma
  // siguiente. Cualquier otro draw() entre medias lo pinta todo y deja sin efecto lo pendiente.
  let pendingSide=0;
  // El recuadro bajo el avatar: la pieza que se prueba, con lo que falta para tenerla, o el gesto propio al que se le busca sitio.
  let buying=''; // La pieza que el servidor está cobrando: hasta que conteste no se puede volver a pedir.
  function tryBox(){
    if(using&&sinRueda)return `<div class="profile-try is-mine"><p>${t`<b>${using.name}</b> es tuyo.`}</p><button type="button" class="game-primary" data-place>${t('Usarlo en una celebración')}</button><button type="button" class="duel-link" data-cancel>${t('Cerrar')}</button></div>`;
    if(using){const on=wheelIds().includes(using.id);return `<div class="profile-try is-mine"><p>${on?t`<b>${using.name}</b> es tuyo y está en tu rueda.`:t`<b>${using.name}</b> es tuyo. ¿Dónde lo usas?`}</p><button type="button" class="game-primary" data-place>${t('En una celebración')}</button><button type="button" class="game-secondary" data-emote-fav="${using.id}">${on?t('Quitar de la rueda'):t('En mi rueda')}</button><button type="button" class="duel-link" data-cancel>${t('Cerrar')}</button></div>`}
    if(!trying)return '';
    const missing=(trying.edition?trying.edition.price:trying.price)-state.coins;
    return `<div class="profile-try"><p><span class="try-word">${t('Probando ')}</span><b>${trying.name}</b></p>${trying.slot==='emote'&&!GESTURES.includes(slot)?`<p class="profile-try-note">${sinRueda?t('Vale para tus celebraciones.'):t('Vale para Celebraciones y para tu rueda.')}</p>`:trying.slot==='outfit'?`<p class="profile-try-note">${t('Va en lugar de la ropa, el pantalón y las zapatillas.')}</p>`:''}${trying.plus?'<p class="profile-try-note">'+t('Pieza de suscriptor: se puede llevar mientras la suscripción esté activa.')+(window.FaradayApp?.plus===false?'':t(' Todavía no se puede contratar.'))+'</p>':trying.level?`<p class="profile-try-note">${t`Se desbloquea gratis al llegar al nivel ${trying.level}.`}</p>`:trying.casi?`<p class="profile-try-note">${t`Exclusiva: se desbloquea gratis al conseguir ${trying.casi} «Casi casi» (respuestas a menos de 1,1×). Llevas ${int(state.casi.n)}.`}</p>`:trying.rango?`<p class="profile-try-note">${t`Exclusiva de las clasificatorias: se desbloquea al llegar al rango ${rankName(trying.rango)}. Ni se compra ni sale en cofres, y no se pierde si luego bajas de rango.`}</p>`:trying.medalla?`<p class="profile-try-note">${t`Exclusiva: se desbloquea con «${Medals.label(trying.medalla)}». ${medalText(trying.medalla)} Ni se compra ni sale en cofres.`}</p>`:trying.circuito?`<p class="profile-try-note">${trying.circuito==='bienvenida'?t('Exclusiva del Circuito de amigos: si un amigo te invita y juegas tu primer reto.'):trying.circuito===1?t`Exclusiva del Circuito de amigos: se desbloquea cuando un amigo que invites juegue 3 retos del día. Llevas ${int(state.circuito.n)}.`:t`Exclusiva del Circuito de amigos: se desbloquea cuando ${trying.circuito} amigos que invites jueguen 3 retos del día. Llevas ${int(state.circuito.n)}.`}</p><button type="button" class="game-secondary" data-open-circuit>${t('Invitar amigos')}</button>`:trying.pase?`<p class="profile-try-note">${Avatar.over(trying)?t`Fue del pase de batalla de la temporada ${Avatar.PASES[trying.pase].n}.`:trying.soloPlus?t('<b>Solo en esta temporada.</b> Se consigue subiendo de nivel en la pista Plus del pase de batalla. Ni se compra ni sale en cofres.'):t('<b>Solo en esta temporada.</b> Se consigue subiendo de nivel en el pase de batalla. Ni se compra ni sale en cofres.')}</p>`:trying.edition?editionTry(trying,missing):`<button type="button" class="game-primary" data-buy${missing>0||buying===keyOf(trying)?' disabled':''}>${buying===keyOf(trying)?t('Comprando…'):missing>0?t`Te faltan ${int(missing)} ${COIN}`:t`Comprar · ${int(trying.price)} ${COIN}`}</button>`}<button type="button" class="duel-link" data-cancel>${t('Quitar')}</button></div>`;
  }
  function paintTry(){
    const card=main.querySelector('.profile-card');card.querySelector('.profile-try')?.remove();
    card.querySelector('.profile-dance').insertAdjacentHTML('afterend',tryBox());card.scrollTop=0;
  }
  function draw(light=false){
    cancelAnimationFrame(pendingSide);pendingSide=0;
    if(trying&&owns(trying))trying=null; // Recién desbloqueada (nivel o «Casi casi»): ya no se está probando.
    const current=look(),preview=trying?wear(current,trying.slot,trying.id):current,level=info(),[day,week]=periods(),waiting=pending()+(window.Pase?.todo?.()||0);
    $('#profile-coins').innerHTML=coins(coinShow??state.coins);
    const side=tab==='perfil'?profileTab():tab==='stats'?statsTab():tab==='medallas'?medalTab():tab==='cofres'?(foundry?foundryTab():chestTab()+foundryDoor()):tab==='armario'?(light?'':wardrobe(current))
      :paseWrap(`${capNote(day,week)}<h3 class="mission-title" id="mission-today" tabindex="-1" style="outline:none">${t`Hoy <small>cambian a ${window.cambioDeDia?.().hora??t('medianoche')}</small>`}</h3><ul class="mission-list">${day.ids.map(id=>missionRow(day,id)).join('')}</ul><p class="mission-chest${day.chest?' is-open':''}">${day.chest?cabeHoy()?t`Las tres de hoy, recogidas: +${monedas(REWARD.daySet)} ✓`:t('Las tres de hoy, recogidas ✓'):cabeHoy()?t`Recoge las tres de hoy y llévate ${monedas(Math.min(REWARD.daySet,cabeHoy()))} más`:t('Recoge las tres de hoy')}</p><h3 class="mission-title">${t`Esta semana <small>cambian ${window.cambioDeSemana?.()??t('el lunes')}</small>`}</h3><ul class="mission-list">${week.ids.map(id=>missionRow(week,id)).join('')}</ul><p class="mission-chest${week.chest?' is-open':''}">${week.chest?t('Cofre Rayo de la semana conseguido ✓'):t('Recoge las tres de la semana y llévate un cofre Rayo')}</p>`);
    // En el armario, el avatar se queda a la vista mientras se mira el catálogo (en el móvil, fijo arriba como un probador).
    const slotsScroll=main.querySelector('.wardrobe-slots')?.scrollLeft||0,paseScroll=main.querySelector('.pase-track')?.scrollLeft,cardScroll=main.querySelector('.profile-card')?.scrollTop;
    // Un control del armario (buscador, filtro, estrella…) conserva el foco aunque el perfil se redibuje entero, por
    // ejemplo cuando llega el guardado de la cuenta.
    const held=document.activeElement?.closest?.('.wardrobe-slots,.gesture-head,.wardrobe-tools,.wardrobe-results')&&main.contains(document.activeElement)?document.activeElement:null;
    const heldKey=held?focusKey(held):'',caret=held?.matches('[data-search]')?[held.selectionStart,held.selectionEnd]:null;
    // Con los gestos, el probador enseña el cuerpo entero, con sitio para moverse.
    const gestures=showsGesture();
    dressMain();
    main.innerHTML=`<section class="profile-card" style="background:${Avatar.background(preview)}"><h2 id="profile-title" class="sr-only">${t('Tu avatar')}</h2><button type="button" class="profile-edit" data-tab="perfil" aria-pressed="${tab==='perfil'}" aria-label="${t('Editar perfil y cuenta')}" title="${t('Editar perfil y cuenta')}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg><span>${t('Perfil')}</span></button><div class="profile-figure">${Avatar.render(preview,{label:t('Tu avatar'),live:true,drag:true,zoom:gestures?'stage':''})}</div><p class="profile-hint">${t('Arrastra para girarlo')}</p><button type="button" class="profile-dance" data-dance><span aria-hidden="true">♪</span> ${t('Bailar')}</button>
${tryBox()}
<div class="profile-level"><span><b>${t`Nivel ${level.level}`}</b><small>${int(level.done)} / ${int(level.need)} XP</small></span><div class="duel-xpbar"><i style="--xp:${level.ratio}"></i></div>${state.streak.count>1&&state.streak.last>=shift(madrid(),-1)?`<p>${t`🔥 ${state.streak.count} días seguidos`}</p>`:''}${shieldOffer()?`<div class="profile-shield"><p>${t`🔥 Ayer no jugaste: tu racha de ${shieldOffer().days} días está a punto de perderse.`}</p><button type="button" class="game-secondary" data-shield${state.coins<REWARD.shield.price?' disabled':''}>${state.coins<REWARD.shield.price?t`Te faltan ${int(REWARD.shield.price-state.coins)} ${COIN}`:t`Proteger la racha · ${REWARD.shield.price} ${COIN}`}</button></div>`:''}<p class="profile-casi" title="${t('Respuestas a menos de 1,1× de la cifra real')}"><span aria-hidden="true">🎯</span> ${t`${int(state.casi.n)} «Casi casi»`}${state.casi.n<CasiCasi.GOAL?t` <small>· ${CasiCasi.GOAL-state.casi.n} más para la sudadera exclusiva</small>`:''}</p></div>${showcase()}${planCard()}</section>
<section class="profile-side"><div class="profile-tabs" role="tablist" aria-label="${t('Perfil')}"><button type="button" role="tab" aria-selected="${tab==='armario'}"${tab==='armario'||tab==='perfil'?'':' tabindex="-1"'} data-tab="armario">${t('Armario')}</button><button type="button" role="tab" aria-selected="${tab==='misiones'}"${tab==='misiones'||tab==='perfil'?'':' tabindex="-1"'} data-tab="misiones">${t('Misiones')}${waiting?`<i class="profile-dot">${waiting}</i>`:''}</button><button type="button" role="tab" aria-selected="${tab==='cofres'}"${tab==='cofres'||tab==='perfil'?'':' tabindex="-1"'} data-tab="cofres">${t('Cofres')}${chestTotal()?`<i class="profile-dot">${chestTotal()}</i>`:''}</button><button type="button" role="tab" aria-selected="${tab==='medallas'}"${tab==='medallas'||tab==='perfil'?'':' tabindex="-1"'} data-tab="medallas">${t('Medallas')}${state.medals.fresh.length?`<i class="profile-dot">${state.medals.fresh.length}</i>`:''}</button><button type="button" role="tab" aria-selected="${tab==='stats'}"${tab==='stats'||tab==='perfil'?'':' tabindex="-1"'} data-tab="stats">${t('Stats')}</button></div>${side}</section>`;
    const slots=main.querySelector('.wardrobe-slots');if(slots)slots.scrollLeft=slotsScroll;
    if(tab==='armario'&&slot!==slotShown){slotShown=slot;centreSlot()}
    if(cardScroll)main.querySelector('.profile-card').scrollTop=cardScroll;
    window.Pase?.centre?.(paseScroll);
    if(heldKey&&refocus(heldKey)&&caret)try{document.activeElement.setSelectionRange(...caret)}catch{}
    dealRest();
    if(gestures)actNow();
    drawn=drawKey();
    // Los dibujos que falten de la ampliación del armario, de una vez: aquí se van a ver todos.
    if(tab==='armario')window.Avatar3D?.load?.();
    if(light)pendingSide=requestAnimationFrame(()=>{pendingSide=requestAnimationFrame(()=>{
      pendingSide=0;main.querySelector('.profile-side').insertAdjacentHTML('beforeend',wardrobe(look()));dealRest();centreSlot();
    })});
  }
  let painted='',slotShown='';
  const showsGesture=()=>tab==='armario'&&(GESTURES.includes(slot)||trying?.slot==='emote'||!!using);
  function dressMain(){
    painted=tab;
    main.classList.toggle('is-wardrobe',tab==='armario');
    main.classList.toggle('is-gestures',showsGesture());
  }
  // Lo que va en el primer fotograma: el saldo y el sitio de la ficha, con su fondo. En un móvil lento, dibujar el resto
  // tarda y el perfil se veía vacío.
  function frame(){
    $('#profile-coins').innerHTML=coins(coinShow??state.coins);
    if(main.firstElementChild&&painted===tab)return; // Si se reabre por otra pestaña, la de antes no llega a verse.
    dressMain();
    main.innerHTML=`<section class="profile-card" style="background:${Avatar.background(look())}"></section><section class="profile-side"></section>`;
  }
  // Lleva algo del perfil justo debajo de la cabecera. Solo al pedirlo el jugador, nunca al redibujar.
  // Si ya se ve entero no se mueve nada, salvo con force. Espera a que ranked.js vuelva a poner el rango en la ficha
  // (lo hace al terminar draw), que ocupa sitio por encima.
  const reveal=(selector,{smooth=false,force=false}={})=>queueMicrotask(()=>{
    const box=main.querySelector(selector)?.getBoundingClientRect();if(!box)return;
    const bar=layout.querySelector('.game-bar').getBoundingClientRect().bottom;
    if(!force&&box.top>=bar&&box.bottom<=innerHeight)return;
    layout.scrollTo({top:layout.scrollTop+box.top-bar-8,behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
  });
  // Otra categoría empieza por sus primeras cartas: si se había bajado, la barra de categorías vuelve justo a su sitio fijo.
  function listTop(){
    const box=main.querySelector('.wardrobe'),bar=main.querySelector('.wardrobe-slots');if(!box||!bar)return;
    const past=layout.getBoundingClientRect().top+parseFloat(getComputedStyle(bar).top)-box.getBoundingClientRect().top;if(past>0)layout.scrollTop-=past;
  }
  // Al probar o quitar una pieza en un móvil bajo cambia el alto del probador: la lista que se estaba mirando no se mueve.
  function steady(change){
    const top=()=>main.querySelector('.wardrobe')?.getBoundingClientRect().top||0,was=top();change();
    if(layout.scrollTop>0)layout.scrollTop+=top()-was;
  }
  // En el móvil la ficha ocupa más de una pantalla: al pedir una pestaña se baja hasta ella. El armario empieza arriba,
  // con el probador y las pestañas a la vista.
  function revealTab(){
    if(!matchMedia('(max-width:760px)').matches)return;
    if(tab==='armario')layout.scrollTop=0;else reveal('.profile-tabs',{force:true});
  }
  // piece = el artículo de colección al que se viene desde el mercado («Conseguirla en el armario», «Verla en mi
  // armario»): se abre su categoría sin filtros, con la pieza a la vista y, si aún no se tiene, probándola.
  // tap = se abre con un botón: desde la portada se pinta antes el marco, con su foco, y la ficha en el fotograma siguiente.
  // Quien abre desde el código usa el contenido nada más volver, así que ahí va todo seguido.
  function open(which,piece,{tap=false}={}){
    // Quién lo abre, para devolverle el foco al cerrar (antes de que el menú lo mueva).
    if(shell.hidden){const from=document.activeElement;opener=from instanceof HTMLElement&&from!==document.body?from:null}
    syncEditions();
    const fresh=state.medals.fresh.length>0;
    // «Editar avatar» abre el armario por la ropa, no por los gestos que se miraron la última vez.
    if(which==='armario'&&GESTURES.includes(slot))slot='top';
    if(which)goto(which);else if(fresh)tab='medallas';else if(chestTotal())tab='cofres';trying=null;picked='';leaveGestures();shell.hidden=false;document.body.classList.add('modal-open');
    const target=which==='armario'&&typeof piece==='string'&&piece?(Avatar.CATALOG.find(entry=>entry.edition?.id===piece&&entry.for===look().body)||Avatar.CATALOG.find(entry=>entry.edition?.id===piece)):null;
    if(target){slot=target.slot;show='todo';query='';grade='';if(!owns(target))trying=target}
    if(typeof toggleMenu==='function')toggleMenu(false);
    if(tap&&!document.body.classList.contains('home-covered')){
      frame();$('#profile-close').focus({preventScroll:true});
      const turn=++opened;afterPaint().then(()=>{if(turn===opened&&!shell.hidden)fill(which,target,fresh)});
    }else{opened++;fill(which,target,fresh);$('#profile-close').focus({preventScroll:true})}
  }
  let opened=0,opener=null;
  function fill(which,target,fresh){
    draw(!drawn&&tab==='armario'&&!target&&!GESTURES.includes(slot));
    layout.scrollTop=0;if(which)revealTab();
    if(target)main.querySelector(`[data-item="${target.slot}:${target.id}"]`)?.scrollIntoView({block:'center'});
    if(fresh&&tab==='medallas')celebrateFresh();
  }
  function close(){
    opened++;shell.hidden=true;trying=null;chestAsk='';
    if($('#game-shell').hidden&&$('#duel-shell').hidden)document.body.classList.remove('modal-open');
    document.dispatchEvent(new CustomEvent('faraday:look'));
    restoreFocus();
  }
  // Sin nada guardado (en un iPhone un toque no enfoca) no se pone el foco en ningún sitio. Si quien abrió ya no se ve
  // (era del menú), al botón del menú.
  function restoreFocus(){
    const back=opener;opener=null;if(!back)return;
    const reachable=el=>el?.isConnected&&el.getClientRects().length&&!el.closest('[inert]')&&getComputedStyle(el).visibility!=='hidden';
    // El lobby de Duelos se redibuja al cerrar el perfil: su botón es ya otro igual.
    const inline=back.dataset.openProfileInline,again=inline===undefined?null:document.querySelector(`#duel-shell:not([hidden]) [data-open-profile-inline="${inline}"]`);
    [back,again,$('#home-menu-toggle'),$('#menu-toggle')].find(reachable)?.focus({preventScroll:true});
  }
  // Buscador y rareza del armario: al escribir solo se rehacen las cartas, así el campo no pierde el foco.
  shell.addEventListener('input',event=>{
    if(event.target.matches('[data-search]')){query=event.target.value;redrawResults()}
  });
  // En Celebraciones y Emotes, pasar el ratón por un momento o una carta (o llegar con el teclado) lo ensaya en el avatar; al salir
  // vuelve lo que tocaba.
  let rehearsing='';
  const REHEARSE='[data-cue-pick],.wardrobe-results [data-item],[data-cue-open]';
  const rehearse=event=>{
    const node=GESTURES.includes(slot)&&event.target.closest?.(REHEARSE);if(!node||!main.contains(node))return;
    const {cueOpen:cue,cuePick:value,item}=node.dataset,key=cue||item||'='+value;if(key===rehearsing)return;
    rehearsing=key;act(cue?placing?placing:reaction(celebrationMode,cue):item?item.slice(6):cueReaction(cueOpen,value));
  };
  shell.addEventListener('pointerover',event=>{if(event.pointerType!=='touch')rehearse(event)});
  shell.addEventListener('focusin',event=>{if(event.target.matches?.(':focus-visible'))rehearse(event)});
  shell.addEventListener('pointerout',event=>{
    if(!rehearsing||!event.target.closest?.('.wardrobe-results')||event.relatedTarget?.closest?.('.wardrobe-results'))return;
    rehearsing='';if(slot==='emotes'&&!trying)act({mood:''});else actNow();
  });
  // Las pestañas y las categorías se recorren con las flechas (Inicio y Fin van a los extremos); Intro abre la enfocada.
  shell.addEventListener('keydown',event=>{
    const tab=event.target.closest?.('.profile-tabs [role=tab],.wardrobe-slots [role=tab]');if(!tab||event.ctrlKey||event.altKey||event.metaKey)return;
    const list=[...tab.parentElement.querySelectorAll('[role=tab]')],at=list.indexOf(tab),to={ArrowRight:(at+1)%list.length,ArrowLeft:(at-1+list.length)%list.length,Home:0,End:list.length-1}[event.key];
    if(to===undefined)return;event.preventDefault();list[to].focus();
  });
  shell.addEventListener('change',event=>{
    const target=event.target;
    if(target.matches('[data-grade]')){grade=target.value;redrawResults()}
    if(target.matches('[data-kind]')){kind=target.value;redrawResults()}
    // El modo está fuera de los resultados: al cambiarlo solo se rehace la lista y el selector conserva el foco.
    if(target.matches('[data-celebration-mode]')&&Celebrations.MODES.some(([id])=>id===target.value)){celebrationMode=target.value;resetting=false;redrawResults()}
  });
  shell.addEventListener('click',event=>{
    const target=event.target.closest('button');if(!target)return;
    // Con cuenta pero sin haberla podido leer (la app se abrió sin red), aquí no se cobra ni se entrega nada: lo lleva el
    // servidor, y al enlazar se perdían la pieza y los faradios que había costado.
    if(!linked&&link.owner&&(target.hasAttribute('data-buy')||['openChest','buyChest','recycle','smelt','swap','shield','claim'].some(key=>key in target.dataset))){showToast(t('Aún no hemos podido leer tu cuenta. Revisa tu conexión e inténtalo de nuevo.'));reintentar();return}
    // Celebraciones: abrir un momento (o ponerle el gesto que se trae), volver, elegir y restablecer, que pide confirmar.
    if(target.dataset.cueOpen){resetting=false;if(placing)placeCue(target.dataset.cueOpen);else openCue(target.dataset.cueOpen);return}
    if('cueBack' in target.dataset){closeCue();return}
    if('cuePick' in target.dataset){pickCue(target.dataset.cuePick);return}
    if('placeCancel' in target.dataset){placing='';redrawSide();return}
    if('resetCelebrations' in target.dataset){
      if(resetting){state.celebrations[celebrationMode]={};save();gestureSay(t('Vuelven los gestos de siempre.'))}
      resetting=!resetting;redrawHead();redrawResults();if(!refocus('[data-reset-celebrations]'))refocus('[data-cue-open]');return;
    }
    // Un gesto propio tocado en «Todo»: llevarlo a un momento.
    if('place' in target.dataset){const id=using.id;leaveGestures();placing=id;celebrationMode='all';slot='celebraciones';draw();revealTab();refocus('[data-cue-open]');return}
    // La rueda: elegir un puesto, moverlo, y añadir o quitar un gesto.
    if(target.dataset.wheelPick){const id=target.dataset.wheelPick;wheelPick=wheelPick===id?'':id;redrawHead();refocus(`[data-wheel-pick="${id}"]`);if(wheelPick)act(id);return}
    if(target.dataset.wheelMove){
      const ids=wheelIds(),from=ids.indexOf(wheelPick),to=from+Number(target.dataset.wheelMove);if(from<0||ids[to]===undefined)return;
      ids.splice(to,0,ids.splice(from,1)[0]);
      // Si la flecha pulsada se queda sin recorrido (primer o último puesto), el foco pasa a la otra.
      setWheel(ids,t`«${emoteOf(wheelPick).name}», ahora en el puesto ${to+1} de tu rueda.`,`[data-wheel-move="${target.dataset.wheelMove}"]:not(:disabled),[data-wheel-move]:not(:disabled)`);return;
    }
    if(target.dataset.emoteFav){
      const id=target.dataset.emoteFav,had=wheelIds().includes(id);if(!toggleWheel(id))return;
      if(using){using=null;draw();showToast(had?t`«${emoteOf(id).name}» ya no está en tu rueda.`:window.FaradayApp?.salon===false?t`«${emoteOf(id).name}», en tu rueda. Hazlo en el Lobby.`:t`«${emoteOf(id).name}», en tu rueda. Hazlo en el Salón.`)}
      return;
    }
    // Al redibujar, el botón pulsado desaparece: con teclado, el foco sigue en la pestaña o en la medalla elegida.
    if(target.dataset.tab){const held=document.activeElement===target;goto(target.dataset.tab);trying=null;leaveGestures();swapping=null;chestAsk='';foundry=false;melt=[];melting='';picked=target.dataset.showMedal||'';draw();revealTab();if(held)refocus(`.profile-tabs [data-tab="${tab}"],.profile-edit[data-tab="${tab}"]`);if(picked)reveal('.medal-detail',{smooth:true});if(tab==='medallas')celebrateFresh();if(tab==='perfil')reveal('.profile-account',{smooth:true});return}
    if(target.dataset.medal){const held=document.activeElement===target,id=target.dataset.medal;picked=picked===id?'':id;draw();if(held)refocus(`.medal-tile[data-medal="${id}"]`);reveal('.medal-detail',{smooth:true});return}
    if(target.dataset.pin){state.medals.pin=target.dataset.pin;save();draw();document.dispatchEvent(new CustomEvent('faraday:look'));showToast(t('Destacada: la verán tus rivales en los duelos y tu grupo en las ligas.'));return}
    if(target.dataset.slot){slot=target.dataset.slot;trying=null;leaveGestures();listTop();draw();return}
    if(target.dataset.show){show=target.dataset.show;redrawResults();refocus(`[data-show="${show}"]`);return}
    // «Bailar»: un baile al azar de los de la decisión 0053; el nombre sale en el botón.
    // Quien aún no tiene ningún baile ve el de siempre.
    if(target.dataset.dance!==undefined){const dances=Celebrations.EMOTES.filter(item=>item.kind==='baile'&&owns(item)).map(item=>item.id),name=window.Avatar3D?.dance?.(main.querySelector('.profile-figure'),dances.length?dances:undefined);if(name)target.innerHTML=`<span aria-hidden="true">♪</span> ${emoteOf(name)?.name||name}`;return}
    // Cambiar de cuerpo: cada uno guarda su ropa y su peinado; la piel y el color de pelo se conservan.
    if(target.dataset.body){
      const now=look(),next=target.dataset.body;
      if(next!==now.body&&Avatar.BODIES.some(([id])=>id===next)){state.closet={...state.closet,[now.body]:now};state.look={...(state.closet[next]||Avatar.defaults(next)),body:next,skin:now.skin,hairColor:now.hairColor};trying=null;save();refresh()}
      return;
    }
    if(target.dataset.item!==undefined){
      const [itemSlot,id]=target.dataset.item.split(':'),item=Avatar.find(itemSlot,id);
      if(itemSlot==='emote'){tapGesture(item);return}
      using=null;
      main.querySelector('.profile-card').scrollTop=0; // Para ver la pieza puesta.
      steady(()=>{if(owns(item)){state.look=wear(look(),itemSlot,id);trying=null;save();refresh()}else{trying=trying===item?null:item;draw()}});
      return;
    }
    if(target.hasAttribute('data-cancel')){
      const gone=trying||using;trying=null;using=null;
      if(GESTURES.includes(slot)){markTrying();paintTry();actNow();if(gone)refocus(`[data-item="${gone.slot}:${gone.id}"]`)}else steady(draw);
      return;
    }
    if(target.hasAttribute('data-buy-edition')&&trying?.edition&&linked){
      const item=trying,edition=item.edition;if(target.disabled)return;target.disabled=true;
      serverAsk('comprar-edicion',{edition:edition.id},t('No se pudo comprar la edición. Inténtalo otra vez.'),t('No se puede comprar esta edición ahora mismo.'),()=>state.editions[edition.id]?{already:true}:null).then(data=>{
        target.disabled=false;if(!data)return;
        if(data.already){state.look=wear(look(),item.slot,item.id);if(trying===item)trying=null;showToast(t`Ya era tuya: ${item.name}.`);save();refresh();return}
        state.editions={...state.editions,[edition.id]:data.serial};state.look=wear(look(),item.slot,item.id);if(trying===item)trying=null;
        showToast(t`${item.name}: ¡tuya! N.º ${data.serial} de ${data.total}`);save();refresh();serverCoins(data.coins);refocus(`[data-item="${keyOf(item)}"]`);syncEditions();
      });
      return;
    }
    if(target.hasAttribute('data-buy')&&trying&&state.coins>=trying.price){
      const item=trying,key=keyOf(item),from={part:slot,mode:celebrationMode,cue:cueOpen};
      const own=ya=>{
        if(!state.owned.includes(key))state.owned.push(key);state.look=wear(look(),item.slot,item.id);if(trying===item)trying=null;
        showToast((ya?t`Ya era tuya: ${item.name}.`:t`¡Conseguido! ${item.name}.`)+(item.slot==='emote'?' '+settle(item,from):''));save();refresh();
        // El botón de comprar se ha ido: el foco pasa a la carta de lo comprado.
        if(item.slot==='emote')act(item.id);refocus(`[data-item="${key}"]`);
      };
      if(!linked){move(-item.price,'tienda');own();return}
      // Con cuenta, la compra la cobra el servidor al precio de su catálogo y apunta la pieza (decisión 0062).
      if(target.disabled||buying)return;buying=key;target.disabled=true;target.textContent=t('Comprando…');
      // repetida: el 409 llega tras repetirse sola esta misma compra (se perdió la respuesta), así que es una compra hecha.
      serverAsk('comprar',{item:key},t('No se pudo comprar. Inténtalo otra vez.'),t('Un momento: comprobando tu compra…'),repetida=>state.owned.includes(key)?{already:!repetida}:null).then(async data=>{
        // Si la respuesta se perdió, puede que ya esté cobrada: lo dice el inventario de la cuenta. El saldo llega con el guardado.
        if(!data){await syncItems();await balance()}
        buying='';if(data||state.owned.includes(key))own(data?.already);else paintTry();
        if(data)serverCoins(data.coins);
      });return;
    }
    if(target.dataset.openChest){openChest(target.dataset.openChest);return}
    if(target.dataset.buyChest){
      const type=target.dataset.buyChest;
      if(chestAsk!==type){const held=document.activeElement===target;chestAsk=type;draw();if(held)refocus(`[data-buy-chest="${type}"]`);return}
      chestAsk='';draw();buyChest(type);return;
    }
    // Fundición (decisión 0071): abrir y cerrar, elegir piezas, y reciclar o fundir (el primer toque pide confirmar).
    if('foundry' in target.dataset){foundry=!foundry;chestAsk='';melt=[];melting='';draw();reveal(foundry?'.foundry-head':'.foundry-door');return}
    if(target.dataset.melt){
      const key=target.dataset.melt;melting='';
      if(melt.includes(key))melt=melt.filter(one=>one!==key);else if(melt.length<REWARD.foundry.max)melt.push(key);
      draw();return;
    }
    if('recycle' in target.dataset||'smelt' in target.dataset){
      const mode='recycle' in target.dataset?'reciclar':'fundir';
      if(melting!==mode){melting=mode;draw();return}
      melting='';if(target.disabled)return;
      const keys=[...melt],chosen=meltable().filter(item=>keys.includes(keyOf(item)));if(!chosen.length||chosen.length!==keys.length){draw();return}
      const recycled=(amount,count)=>showToast(count===1?t`Pieza reciclada: +${int(amount)} ≈`:t`${count} piezas recicladas: +${int(amount)} ≈`);
      const smelted=key=>{const [part,id]=key.split(':'),item=Avatar.find(part,id);if(!state.owned.includes(key))state.owned.push(key);save();draw();showToast(item?t`¡Fundición! ${item.name} (${GRADE_NAME[Avatar.rarity(item)].toLowerCase()})`:t('¡Fundición! Tienes una pieza nueva'))};
      if(mode==='reciclar'){
        if(!linked){const amount=chosen.reduce((sum,item)=>sum+recycleValue(item),0);lose(keys);move(amount,'reciclaje');save();refresh();recycled(amount,keys.length)}
        else{target.disabled=true;serverAsk('reciclar',{items:keys},t('No se pudo reciclar. Inténtalo otra vez.'),t('Alguna de esas piezas ya no es tuya.')).then(data=>{
          if(!data){syncItems();return draw()}
          lose(data.items);serverCoins(data.coins);save();draw();recycled(data.amount,data.items.length);
        })}
        return;
      }
      const into=smeltInto(chosen);if(!into||!into.pool.length){draw();return}
      if(!linked){lose(keys);smelted(keyOf(into.pool[Math.floor(dice()*into.pool.length)]))}
      else{target.disabled=true;serverAsk('fundir',{items:keys},t('No se pudo fundir. Inténtalo otra vez.'),t('No se pueden fundir esas piezas.')).then(data=>{
        if(!data){syncItems();return draw()}
        lose(data.items);smelted(data.item);
      })}
      return;
    }
    // Cambiar una misión por otra (decisión 0069): el primer toque pide confirmar; el segundo cobra y la cambia.
    if(target.dataset.swap){
      const id=target.dataset.swap;
      if(swapping!==id){swapping=id;draw();return}
      swapping=null;
      const period=periods().find(p=>p.ids.includes(id));if(!period||!canSwap(period,id)){draw();return}
      const apply=(to,progress=0)=>{
        const period=periods().find(p=>p.ids.includes(id));if(!period)return draw(); // Puede haber llegado lo de otro dispositivo.
        if(!MISSIONS[to]||!period.ids.includes(id))return draw();
        period.ids[period.ids.indexOf(id)]=to;period.swapped=[...(period.swapped||[]),to];period.out=[...(period.out||[]),id];
        delete period.progress[id];period.progress[to]=progress;save();draw();showToast(t`Misión nueva: ${MISSIONS[to].text}`);
        // El foco pasa a la misión nueva, que así se lee.
        const row=main.querySelector(`[data-mission="${to}"]`);if(row){row.tabIndex=-1;row.style.outline='none';row.focus({preventScroll:true})}
      };
      if(!linked){
        const pool=(period===state.missions.day?DAILY:WEEKLY).filter(other=>!period.ids.includes(other)&&!(period.out||[]).includes(other));
        if(!pool.length){showToast(t('No hay otra misión por la que cambiarla.'));draw();return}
        if(!spend(REWARD.swap,'cambio-mision')){showToast(t('No te llegan los faradios.'));draw();return}
        apply(pool[Math.floor(Math.random()*pool.length)]);
      }else if(!target.disabled){target.disabled=true;serverAsk('cambiar-mision',{id},t('No se pudo cambiar la misión. Inténtalo otra vez.'),t('No hay otra misión por la que cambiarla.')).then(data=>{
        if(!data)return draw();
        serverCoins(data.coins);apply(data.to,data.progress);
      })}
      return;
    }
    // Proteger la racha (decisión 0069): ayer cuenta como jugado y la racha sigue. Con cuenta lo cobra el servidor.
    // Suscripción (decisión 0077): el servidor da la dirección del portal de Stripe y se va a ella.
    if('planLogin' in target.dataset){window.Auth?.open();return}
    if('authBorrar' in target.dataset){window.Auth?.erase();return}
    if('authLogout' in target.dataset){if(!target.disabled){target.disabled=true;window.Auth?.logout().finally(()=>{target.disabled=false})}return}
    // Contratar pasa siempre por la página de Plus, que es la que lleva las condiciones y la casilla (decisión 0164).
    // El botón enseña el precio mensual: la página se abre con ese plan elegido.
    if('subscribe' in target.dataset){window.PlusPage?.prefer?.('month');openPlan({mode:'perfil'});window.PlusPage?.prefer?.();return}
    if('managePlan' in target.dataset){
      if(target.disabled)return;target.disabled=true;
      serverAsk('gestionar-suscripcion',{},t('No se pudo abrir la página de gestión. Inténtalo otra vez.')).then(data=>{if(data?.url)location.href=data.url;else target.disabled=false});
      return;
    }
    if('shield' in target.dataset){
      const offer=shieldOffer();if(!offer||target.disabled)return;
      const done=days=>{state.streak={count:days,last:shift(madrid(),-1)};shield=null;save();draw();showToast(t`Racha protegida: sigues con ${days} días. Juega hoy para sumar otro.`)};
      if(!linked){if(spend(REWARD.shield.price,'protector'))done(offer.days)}
      else{target.disabled=true;serverAsk('proteger-racha',{},t('No se pudo proteger la racha. Inténtalo otra vez.'),t('Tu racha ya no se puede proteger.')).then(data=>{if(!data)return draw();serverCoins(data.coins);done(Number.isInteger(data.streak)?data.streak:offer.days)})}
      return;
    }
    if(target.dataset.claim){
      const id=target.dataset.claim,now=periods().find(p=>p.ids.includes(id));
      // La hoja puede ser de antes de medianoche: esa misión ya no está, y no es que le falte algo.
      if(!now||(now.progress[id]||0)<MISSIONS[id].goal){refresh();showToast(id.startsWith('sem-')?t('Esa misión era de la semana pasada.'):t('Esa misión era de ayer. Ya tienes las de hoy.'));return}
      // De dónde salen las monedas: el botón, tal como está ahora (al recoger se redibuja y desaparece).
      const origin=target.getBoundingClientRect(),before=state.coins;
      const take=data=>{
      const period=periods().find(p=>p.ids.includes(id));
      if(!period||period.claimed.includes(id)||(period.progress[id]||0)<MISSIONS[id].goal)return;
      period.claimed.push(id);state.stats.missions++;let gained=MISSIONS[id].coins,won='';
      // Las tres del día dan faradios (decisión 0066); las tres de la semana, un cofre Rayo, que se abre en el momento.
      if(!period.chest&&period.ids.every(mission=>period.claimed.includes(mission))){period.chest=true;if(period===state.missions.day)gained+=REWARD.daySet;else{won='rayo';state.stats.weekSet=1;grant(won)}}
      capped(data);
      // Lo pagado de verdad: lo dice el servidor o, sin cuenta, lo que ha cabido.
      const result=reward({xp:REWARD.missionXp,coins:linked?0:gained,reason:'misiones'}),paid=data?(data.amount||0)+(data.bonus||0):result.paid,full=data?!!data.capped:paid<gained;
      showToast(`${paid?`+${paid} ≈ · `:''}+${REWARD.missionXp} XP${won?t` · ¡Cofre ${Chests.CHESTS[won].name}!`:''}${levelNote(result)}${full?` · ${FULL}`:''}`,full?6000:3000);
      if(!linked)flyCoins(origin,before);
      focusMission(id);
      if(won&&!linked){tab='cofres';draw();openChest(won)}
      };
      // Con cuenta, la misión la comprueba y la paga el servidor (decisión 0061); aquí se marca y se da el cofre.
      if(!linked)take();
      else if(!target.disabled){target.disabled=true;
        // Un 409 también es «ya está recogida» (en otro dispositivo): lo dice el estado de la cuenta.
        const collected=()=>periods().find(p=>p.ids.includes(id))?.claimed.includes(id)?{already:true}:null;
        serverAsk('mision',{id},t('No se pudo recoger la misión. Inténtalo otra vez.'),t('El servidor todavía no da esa misión por completada. Prueba en unos segundos.'),collected).then(data=>{
        target.disabled=false;if(!data)return;
        if(data.already){save();refresh();draw();focusMission(id);showToast(t('Esa misión ya estaba recogida.'));return}
        take(data);serverCoins(data.coins);flyCoins(origin,before);window.Pase?.load(true);
        // Si con esta se completan las tres, el servidor da el cofre: se trae y se abre.
        syncServer().then(()=>{if(data.chest){tab='cofres';draw();openChest(data.chest)}});
      })}
    }
  });
  $('#profile-close').addEventListener('click',close);
  document.querySelectorAll('[data-open-profile]').forEach(button=>button.addEventListener('click',()=>open(undefined,undefined,{tap:true})));
  document.addEventListener('click',event=>{const button=event.target.closest('[data-open-profile-inline]');if(button)open(button.dataset.openProfileInline||undefined,undefined,{tap:true})});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!shell.hidden&&!document.querySelector('.medal-stage,.pase-reveal,.plus-page:not([hidden]),dialog[open]')){event.stopImmediatePropagation();close()}},true);
  // Al volver a la app se pide el estado (la oferta de proteger la racha, cofres…): pudo pasar mucho tiempo dormida.
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(linked&&timer)push();return}
    if(relevado()){location.reload();return} // Estaba dormida cuando la otra pestaña cambió de jugador y no le llegó el aviso.
    alDia();refresh(true);pull().then(()=>{reintentar();if(!expired&&Date.now()-askedAt>60000)syncServer()})}); // pull ya suele pedirlo.
  // Día nuevo con la app viva (lo avisa community.js): misiones del día, portada, hoja abierta y racha en peligro.
  document.addEventListener('faraday:dia',({detail}={})=>{if(!detail?.repetido)shieldTold=false;shield=null;swapping=null;refresh();if(linked)syncServer();else warnGuest()});

  // Premios del Circuito (circuito.js): el servidor ya los ha marcado como cobrados; aquí solo se entregan.
  // Devuelve el texto del aviso y el cofre que conviene abrir. connections = amigos conectados según el servidor.
  // server = lo que ya ha repartido el servidor a quien tiene cuenta (saldo, cofres y batería): aquí solo se avisa.
  function circuitPrizes(prizes,connections,server=null){
    const notes=[],had=JSON.stringify(state.circuito);let open=null;
    for(const prize of prizes){
      if(prize.kind==='bienvenida'){state.circuito.welcome=true;gift(prize.chest);open=prize.chest;notes.push(look().body==='mujer'?t('¡Bienvenida al Circuito! Cofre Rayo y gorro Enchufe'):t('¡Bienvenida al Circuito! Cofre Rayo y gorra Enchufe'))}
      if(prize.kind==='conexion-invitado'){if(!server)move(prize.coins,'referidos');notes.push(t`Conexión hecha: +${prize.coins} ≈`)}
      if(prize.kind==='conexion'){if(prize.chest){gift(prize.chest);open??=prize.chest;notes.push(t('Amigo conectado: ¡cofre Rayo!'))}else if(prize.coins){if(!server)move(prize.coins,'referidos');notes.push(t`Amigo conectado: +${prize.coins} ≈`)}}
    }
    const before=state.circuito.n;if(Number.isInteger(connections)&&connections>before)state.circuito.n=connections;
    const body=look().body,unlocked=Avatar.CATALOG.filter(item=>Number.isInteger(item.circuito)&&item.circuito>before&&item.circuito<=state.circuito.n&&(!item.for||item.for===body));
    if(unlocked.length)notes.push(t`Nuevo: ${unlocked.map(item=>item.name).join(', ')}`);
    // Escalón de 3 amigos: un cofre Tormenta, una sola vez.
    if(state.circuito.n>=3&&!state.circuito.storm){state.circuito.storm=true;gift('tormenta');notes.push(t('¡3 amigos conectados: cofre Tormenta!'))}
    // Abrir la app no es un cambio: solo se guarda si hay algo nuevo.
    if(prizes.length||had!==JSON.stringify(state.circuito))save();refresh();
    if(server){applyServer(server,true);serverCoins(server.coins)}
    return {text:notes.join(' · '),open};
  }
  // Corriente compartida: batería extra por cada día que jugasteis los dos (una vez por amigo y día, y max amigos al día).
  function circuitCurrent(list,amount,max=5){
    let full=0;const names=[],had=JSON.stringify(state.circuito);
    for(const link of list||[])for(const day of link.days||[]){
      const key=link.id+':'+day;
      if(state.circuito.current[key]||Object.keys(state.circuito.current).filter(one=>one.endsWith(day)).length>=max)continue;
      state.circuito.current[key]=true;full+=charge(amount);names.push(link.name);
    }
    // Solo se recuerdan los días que el servidor aún puede enseñar (los últimos 7): los anteriores ya no vuelven.
    const oldest=shift(madrid(),-8);for(const key of Object.keys(state.circuito.current))if(key.slice(-10)<oldest)delete state.circuito.current[key];
    if(had!==JSON.stringify(state.circuito))save();refresh();
    return names.length?t`⚡ Corriente con ${[...new Set(names)].join(t(' y '))}: +${amount*names.length} de batería`+chargeNote(full):'';
  }
  // Progreso en la cuenta (decisión 0052). Con sesión iniciada, el progreso también se guarda en el servidor
  // (/api/progreso) y se recupera en otro dispositivo. El saldo de faradios lo lleva el servidor: aquí solo se manda
  // cuánto ha cambiado desde la última vez (link.acked = último saldo que confirmó). Así puede cobrar los votos de
  // las preguntas de la comunidad y poner un tope diario a lo que se gana.
  const LINK='casi-casi:progreso:cuenta';
  let link=stored(LINK)||{},linked=false,timer=0,sending=false,again=false;
  const keepLink=()=>store();
  // Todo cambio de saldo pasa por aquí. Con cuenta, se apunta el motivo (link.moves) para que el servidor lo anote en su
  // libro contable (decisión 0057); el desglose viaja con el siguiente guardado.
  function move(amount,reason){
    if(!amount)return;state.coins+=amount;
    if(linked){link.moves??={};link.moves[reason]=(link.moves[reason]||0)+amount;if(!link.moves[reason])delete link.moves[reason];keepLink()}
  }
  async function cloud(action,extra={}){
    if(relevado())throw Error('otro jugador');
    const quien=mio(),response=await fetch('/api/progreso',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(10000)});
    const data=response.ok?await response.json():await response.json().catch(()=>({}));
    // Se ha salido o entrado mientras viajaba: lo que contesta (saldo, cofres, misiones) es del jugador anterior y no se apunta.
    if(mio()!==quien||relevado())throw Object.assign(Error('otro jugador'),{status:409,code:'jugador'});
    if(!response.ok){if(response.status===401)expire();throw Object.assign(Error('progreso '+response.status),{status:response.status,code:data.code,data})}
    return data;
  }
  // Sesión caducada (401 con la cuenta enlazada, o cerrada sin que la cierre el jugador): no se vacía ni se cobra nada. Lo
  // pendiente (link.claims, link.moves) espera a que la misma cuenta vuelva a entrar. Se dice y se invita a entrar, fuera
  // de las rondas (now = ya se puede: el jugador acaba de pedir algo o ha terminado el reto).
  // Antes de invitar se pregunta una vez si la cuenta sigue existiendo (community.js): si se borró desde otro dispositivo, se
  // vacía el navegador y no hay a qué entrar. asking = se espera esa respuesta; sure = ya se sabe que solo ha caducado.
  let expired=false,lostTimer=0,asking=false,sure=false;
  const LOST=t('Tu sesión ha caducado. Entra otra vez.');
  function expire(){
    if(expired||!linked||stored(LINK)?.owner!==link.owner)return;
    expired=true;document.dispatchEvent(new CustomEvent('faraday:sesion'));tellExpired();
  }
  function tellExpired(now){
    clearTimeout(lostTimer);if(!expired)return;
    // Ascensión, Traza y Archivo Vivo se juegan en su propio diálogo.
    const free=['#game-shell','#duel-shell'].every(id=>$(id)?.hidden!==false)&&!document.querySelector('dialog[open]:not(#auth-dialog)');
    if(!window.Auth||now!==true&&!free)lostTimer=setTimeout(tellExpired,1000);
    else if(!sure&&typeof syncPlayer==='function'){asking=true;syncPlayer()} // Sigue en detach (caducada) o en attach.
    else window.Auth.open();
  }
  function revive(){asking=sure=false;if(expired){expired=false;document.dispatchEvent(new CustomEvent('faraday:sesion'))}}
  function schedule(){if(!linked)return;clearTimeout(timer);timer=setTimeout(push,1500)}
  // Varios dispositivos (decisión 0155). Cada guardado pone una versión (link.rev) y el servidor rechaza el que se hizo sobre una
  // anterior. BASES guarda lo que había en cada versión que pudo quedar en el servidor: con esa copia común se sabe qué ha
  // cambiado cada dispositivo, y se suma en vez de pisarse. Sin ella (la primera vez), se queda lo mayor de cada lado.
  // Cada pestaña junta con su propia copia (versions, en memoria); la guardada solo sirve para arrancar.
  const BASES=KEY+':versiones';
  let versions=stored(BASES)||{};
  const bases=()=>versions,keepBases=all=>{versions=JSON.parse(JSON.stringify(all));store()};
  const sorted=value=>JSON.stringify(value,(_,one)=>one&&typeof one==='object'&&!Array.isArray(one)?Object.fromEntries(Object.keys(one).sort().map(key=>[key,one[key]])):one);
  // Lo que lleva el servidor por su cuenta (saldo, experiencia, cofres, piezas) no es un cambio que haya que guardar.
  const SERVER=['coins','savedAt','xp','chests','charge','owned','editions','guia'];
  const own=saved=>sorted({...Object.fromEntries(Object.entries(saved||{}).filter(([key])=>!SERVER.includes(key))),look:Avatar.normalize(saved?.look)}),same=(a,b)=>own(a)===own(b);
  const ADDED=['near','round','archive','wins','chests','missions','leagueWins'];
  function join(base,mine,theirs){
    // La ropa se compara completa: el primer guardado de una cuenta va sin `body` y los siguientes, con él.
    [base,mine,theirs]=[base,mine,theirs].map(one=>one?.look?{...one,look:Avatar.normalize(one.look)}:one);
    const late=(mine.savedAt||0)>=(theirs.savedAt||0),eq=(a,b)=>sorted(a)===sorted(b),num=n=>Number.isFinite(n)?n:0,all=(a,b)=>[...new Set([...(a||[]),...(b||[])])];
    const pick=(b,m,t,mine=late)=>t===undefined?m:m===undefined?t:base&&eq(m,b)?t:base&&eq(t,b)?m:mine?m:t;
    const max=(b,m,t)=>Math.max(num(m),num(t)),sum=(b,m,t)=>base?Math.max(num(m),num(t),num(m)+num(t)-num(b)):max(b,m,t);
    const each=(b,m,t,how)=>Object.fromEntries(all(Object.keys(t||{}),Object.keys(m||{})).map(key=>[key,how(b?.[key],m?.[key],t?.[key],key)]));
    // En la ropa manda quien se cambió más tarde, no quien guardó más tarde (lookAt); sin las dos horas, como el resto.
    const dressed=mine.lookAt&&theirs.lookAt?mine.lookAt>=theirs.lookAt:late;
    const out=each(base,mine,theirs,(b,m,t,key)=>pick(b,m,t,key==='look'||key==='closet'?dressed:late));
    if(mine.lookAt||theirs.lookAt)out.lookAt=max(0,mine.lookAt,theirs.lookAt);
    // Las piezas son del inventario del servidor: al juntar no se elige una lista, se suman, y después se le pide (syncItems).
    // Las que estaban en la versión común y aquí ya no están se han vendido o fundido: no vuelven con lo del otro.
    const gone=(had,has,key)=>!!had?.[key]&&!has?.[key],set=list=>Object.fromEntries((list||[]).map(key=>[key,1])),had=set(base?.owned),has=set(mine.owned);
    out.owned=all(theirs.owned,mine.owned).filter(key=>!gone(had,has,key));
    out.editions=Object.fromEntries(Object.entries({...theirs.editions,...mine.editions}).filter(([id])=>!gone(base?.editions,mine.editions,id)));
    out.savedAt=max(0,mine.savedAt,theirs.savedAt);out.xp=max(0,mine.xp,theirs.xp);out.days=all(theirs.days,mine.days);
    // Racha: si solo ha cambiado en un lado, vale esa (puede haber bajado: el reto llegó tarde). Si en los dos, los tramos se
    // unen si se tocan o se pisan.
    if(base?.streak&&mine.streak&&theirs.streak&&(eq(mine.streak,base.streak)||eq(theirs.streak,base.streak)))out.streak=eq(mine.streak,base.streak)?theirs.streak:mine.streak;
    else{
      const [a,b]=[mine.streak,theirs.streak].map(one=>({count:0,last:'',...one})).sort((x,y)=>x.last<y.last?1:x.last>y.last?-1:y.count-x.count),from=one=>shift(one.last,1-Math.max(1,one.count));
      out.streak=!a.last||!b.last||from(a)>shift(b.last,1)?a:{...a,count:Math.round((Date.parse(a.last)-Date.parse(from(a)<from(b)?from(a):from(b)))/86400000)+1};
    }
    out.stats=each(base?.stats,mine.stats,theirs.stats,(b,m,t,key)=>(key==='run'?pick:ADDED.includes(key)?sum:max)(b,m,t));
    out.stats.streak=Math.max(num(out.stats.streak),out.streak.count);
    // Una medalla sigue sin ver si no la ha visto ninguno de los que la tienen.
    const got=each(null,mine.medals?.got,theirs.medals?.got,(b,m,t)=>m&&t?(m<t?m:t):m||t),unseen=(one,id)=>!one?.got?.[id]||(one.fresh||[]).includes(id);
    out.medals={got,fresh:all(theirs.medals?.fresh,mine.medals?.fresh).filter(id=>unseen(mine.medals,id)&&unseen(theirs.medals,id)),pin:pick(base?.medals?.pin,mine.medals?.pin,theirs.medals?.pin)||''};
    {
      const m=CasiCasi.normalize(mine.casi),t=CasiCasi.normalize(theirs.casi),fresh=m.ids.filter(id=>!t.ids.includes(id)&&!base?.casi?.ids?.includes(id));
      out.casi={n:Math.max(m.n,t.n+(base||m.n===m.ids.length?fresh.length:0)),ids:[...t.ids,...fresh]};
    }
    // Estadísticas: se suman, salvo que los dos hayan jugado la misma partida (se queda la mayor).
    out.plays=each(base?.plays,mine.plays,theirs.plays,(b,m,t)=>{
      if(typeof (m??t)!=='object')return sum(b,m,t);
      const twice=Object.keys(m?.seen||{}).some(key=>num(m.seen[key])>num(b?.seen?.[key])&&num(t?.seen?.[key])>num(b?.seen?.[key]));
      return each(b,m,t,(x,y,z,key)=>key==='seen'?each(null,y,z,max):(key==='best'||twice?max:sum)(x,y,z));
    });
    // Las misiones las cuenta el servidor, que ya suma los dos dispositivos (decisión 0061): aquí no se suman, vale la mayor y
    // la siguiente lectura del servidor la corrige.
    out.missions=each(null,mine.missions,theirs.missions,(_,m,t)=>{
      if(!m||!t||m.key!==t.key)return !t||m&&m.key>t.key?m:t;
      const main=(t.swapped?.length||0)>(m.swapped?.length||0)?t:m,progress=each(null,m.progress,t.progress,max);
      return {...main,progress,claimed:all(t.claimed,m.claimed),chest:!!(m.chest||t.chest)};
    });
    const c=mine.circuito||{},d=theirs.circuito||{};
    out.circuito={welcome:!!(c.welcome||d.welcome),storm:!!(c.storm||d.storm),n:max(0,c.n,d.n),current:{...d.current,...c.current}};
    out.guia={paid:all(theirs.guia?.paid,mine.guia?.paid),chest:!!(mine.guia?.chest||theirs.guia?.chest)};
    // Los gestos y lo básico conservados de un lado y del otro se suman: un guardado viejo, sin ellos, no los borra. De lo
    // básico, hasta tres por hueco y cuerpo: primero lo que este dispositivo llevaba puesto y lo que se lleva ahora.
    out.kept=Celebrations.keepOnly(all(mine.kept,Array.isArray(theirs.kept)?theirs.kept:late?[]:Celebrations.kept(theirs)));
    out.keptBasics=Celebrations.joinBasics([mine,out],[theirs.keptBasics,mine.keptBasics,late||Array.isArray(theirs.keptBasics)?[]:Celebrations.keptBasics(theirs)]);
    return out;
  }
  // Junta lo de la cuenta (remote = {state, coins, rev}) con lo de este dispositivo, que ya la tenía. Devuelve true si cambia algo.
  function adopt(remote){
    const {nick,duelo,...theirs}=remote.state,saved=bases(),mine=state,here=nickname();
    const next=join(saved[remote.rev]||saved[link.rev]||null,mine,theirs),coins=Math.max(0,remote.coins+(mine.coins-(link.acked??remote.coins))),changed=!same(next,mine);
    // Apodo: vale el de la cuenta, salvo que aquí se haya cambiado desde la última vez (link.nick). El escrito gana al que se pone solo.
    if(typeof nick==='string'&&nick!==here&&(link.nick??here)===here&&(!autoName(nick)||autoName(here)))rename(nick);
    // Historial de duelos: el que tiene más.
    if(duelsIn(duelo)>duelsIn(stored(DUELS)))duelRecord(duelo);
    if(changed)hydrate({...next,coins});else state.coins=coins;
    Object.assign(link,{acked:remote.coins,nick,rev:remote.rev});keepLink();keepBases({[remote.rev]:remote.state});
    return changed;
  }
  // Al volver a la app se pide lo último antes de guardar nada: puede haberse jugado en otro dispositivo.
  let seenAt=0,unsure=false;
  async function pull(){
    if(!linked||sending||collecting||Date.now()-seenAt<5000)return;
    // Caducada: puede haber vuelto (o haber sido un fallo pasajero). community.js lo pregunta y, si hay sesión, se enlaza de nuevo.
    if(expired){seenAt=Date.now();if(typeof syncPlayer==='function')syncPlayer();return}
    const owner=link.owner;let changed=false;clearTimeout(timer);timer=0;collecting=true;
    try{const remote=await cloud('leer');if(!linked||link.owner!==owner||relevado())return;if(remote.state?.v)changed=adopt(remote);unsure=false;seenAt=Date.now()}
    catch{}finally{collecting=false}
    store();refresh(true);await push();syncItems();
    if(changed){document.dispatchEvent(new CustomEvent('faraday:progreso',{detail:{arrived:false,days:state.days.length}}));document.dispatchEvent(new CustomEvent('faraday:look'))}
  }
  // Premios que paga el servidor (decisión 0058). link.claims = {fecha: intentos} de las jornadas completadas que aún no
  // se han cobrado: se piden al momento y, si falla la red o el servidor todavía no tiene la última respuesta, otra vez
  // en el siguiente guardado o al volver a entrar. El servidor paga cada jornada una sola vez.
  let collecting=false;
  // cobrados = los que esta pestaña ya ha resuelto: si la otra aún los tiene apuntados, aquí no vuelven.
  const cobrados=new Set(),resuelto=key=>{cobrados.add(key);if(link.claims)delete link.claims[key]};
  // La clave es la fecha de la jornada o «duelo:<id>» (decisión 0059). Un duelo se pide sin esperar: el servidor ya lo
  // tiene, y la pantalla final aguarda la respuesta (faraday:premio) para enseñar lo que se ha pagado de verdad.
  function claim(key){if(!linked&&(!link.owner||key.startsWith('duelo:')))return;cobrados.delete(key);link.claims??={};link.claims[key]??=0;keepLink();const duel=key.startsWith('duelo:');
    if(expired){setTimeout(()=>duel?told(key,{waiting:true}):tellExpired(true),duel?0:1500);return}
    setTimeout(collect,duel?0:1500);}
  const told=(key,detail)=>document.dispatchEvent(new CustomEvent('faraday:premio',{detail:{key,...detail}}));
  async function collect(){
    // Nunca a la vez que un guardado: si el servidor paga mientras viaja un guardado, el navegador contaría el premio dos
    // veces. El guardado, al acabar, vuelve a llamar aquí.
    if(!linked||expired||collecting||sending||!link.claims||!Object.keys(link.claims).length)return;collecting=true;
    try{
      for(const day of Object.keys(link.claims)){
        // Antes de pedirlo, lo que se respondió sin red (enviarDia, community.js). Mientras falte, ni se pide ni gasta un intento.
        if(!day.startsWith('duelo:')&&typeof enviarDia==='function'){
          if(relevado())break; // Otra pestaña ha cambiado de jugador: lo guardado ya no es de este.
          const listo=await enviarDia(day);if(!link.claims)break;
          if(!listo){told(day,{waiting:true});contado(day,null);continue}
        }
        try{
          const data=await cloud('premio',day.startsWith('duelo:')?{duel:day.slice(6)}:{day});hechos++;resuelto(day);
          if(Number.isInteger(data.xp)){
            const before=levelOf(state.xp),level=levelOf(state.xp=data.xp);
            if(level>before)document.dispatchEvent(new CustomEvent('faraday:nivel',{detail:{level}}));
          }
          capped(data);serverCoins(data.coins);told(day,{data});contado(day,data);
        }catch(error){
          if(!link.claims)break;
          // 401: la sesión ha caducado. El premio se queda apuntado para cuando vuelva a entrar.
          if(error.status===401){if(link.retos?.[day])link.retos[day]='espera';told(day,{waiting:true});if(!day.startsWith('duelo:'))tellExpired(true);break}
          // 409: el servidor aún no ve el reto completo; se reintenta unas cuantas veces. Otros 4xx, o que sea de antes de la
          // cuenta: no hay nada que cobrar.
          // Un duelo puede seguir en juego (eliminado de uno de tres): no gasta intentos, se espera hasta un día desde el primero.
          if(error.status===409&&error.code!=='anterior'){if(day.startsWith('duelo:')?Date.now()-(link.claims[day]>1e9?link.claims[day]:link.claims[day]=Date.now())>864e5:++link.claims[day]>=5)resuelto(day)}else if(error.status>=400&&error.status<500)resuelto(day);
          told(day,{waiting:day in link.claims});contado(day,null,error);
        }
      }
      keepLink();
    }finally{collecting=false;if(again)schedule()}
    // Lo cobrado puede haber dado un cofre (batería, racha, nivel).
    syncServer();
  }
  const horaDe=day=>window.cambioDeDia?.(day).hora??t('medianoche');
  // Lo que contesta el servidor de un reto del día (link.retos = {fecha: 'dicho' | 'espera'}): si hubo que esperar se dice lo
  // pagado, y si llegó otro día se explica y la racha de aquí deja de contarlo.
  function contado(day,data,error){
    const antes=dicho[day];
    if(antes&&!(link.claims&&day in link.claims)){delete dicho[day];
      if(data&&link.retos?.[day]!=='espera'&&!(data.reason==='archivo'&&link.retos?.[day])&&(data.capped&&!antes.full||data.amount!==antes.pay&&(data.amount||data.capped)))showToast(antes.texto(data.amount,!!data.capped),6000)}
    const como=link.retos?.[day];if(!como)return;
    if(link.claims&&day in link.claims){
      if(como==='dicho'&&!(error?.status<500)&&day===madrid()){link.retos[day]='espera';showToast(t`Tu reto aún no ha llegado a tu cuenta: recupera la conexión antes de ${horaDe(day)} para que cuenten tu racha y el premio entero.`,6000)}
      return;
    }
    delete link.retos[day];
    const lleno=data?.capped?` ${FULL}.`:'';
    if(data?.reason==='archivo'){
      const {count,last}=state.streak,tras=Math.round((Date.parse(last)-Date.parse(day))/86400000);
      if(tras>=0&&tras<count){state.streak=tras?{count:tras,last}:{count:count-1,last:count>1?shift(day,-1):''};save();refresh()}
      shieldTold=true; // Que el aviso de la racha en peligro no tape la explicación: la oferta está en el perfil.
      showToast((data.amount?t`El reto del ${dateText(day)} llegó después del cambio de día: se paga como archivo (+${data.amount} ≈) y no suma racha.`:t`El reto del ${dateText(day)} llegó después del cambio de día: se paga como archivo y no suma racha.`)+lleno,7000);
    }else if(data&&como==='espera')showToast((data.amount?t`Reto del ${dateText(day)} en tu cuenta: +${data.amount} ≈.`:t('Tu reto ya está en tu cuenta.'))+lleno,5000);
  }
  // La app de iOS acaba de mandar lo que quedó sin red (app-ios-pantallas.js): se cobra ya, sin esperar al siguiente guardado.
  document.addEventListener('faraday:enviado',function luego(){setTimeout(()=>sending||collecting?luego():collect(),1500)});
  // Vuelve la red o la pestaña: se manda lo que falte y se cobra. Con la cuenta sin enlazar (falló la
  // lectura al abrir), antes se pregunta otra vez por ella. Si algo pedido se quedó sin respuesta (link.ops), se mira si llegó.
  function reintentar(){if(linked)push();else if(link.owner&&typeof syncPlayer==='function')syncPlayer();if(Object.keys(link.ops||{}).length)recover()}
  window.addEventListener?.('online',reintentar);
  document.addEventListener('faraday:red',({detail})=>{if(detail?.conectada)reintentar()});
  async function push(tries=0){
    if(!linked||expired)return;if(sending||collecting){again=true;return}
    sending=true;again=false;clearTimeout(timer);timer=0;
    const owner=link.owner,gone=()=>!linked||link.owner!==owner||relevado();let retry=false;
    try{
      // El guardado anterior se quedó sin respuesta: puede haber llegado, así que antes se mira qué hay.
      if(unsure){const remote=await cloud('leer');if(gone())return;if(remote.state?.v){adopt(remote);await syncItems()}unsure=false;store();refresh(true)}
      const sent=state.coins,moves={...link.moves},{coins:_,...rest}=state;Object.assign(rest,{nick:nickname()||undefined,duelo:stored(DUELS)||undefined});
      const saved0=bases(),delta=sent-(link.acked??0);
      // Sin cambios no se guarda nada (decisión 0155).
      if(saved0[link.rev]&&!delta&&!Object.keys(moves).length&&same(rest,saved0[link.rev]))return;
      const next=Date.now().toString(36)+Math.random().toString(36).slice(2,12);keepBases({...saved0,[next]:rest});
      // saved = es la primera vez que esta cuenta guarda algo: lo que se ha quedado y, en `out`, lo que no ha cabido.
      const {coins,saved}=await cloud('guardar',{state:rest,delta,moves,rev:link.rev??null,next});
      if(gone())return;
      // Lo apuntado mientras viajaba la petición se queda para el siguiente guardado.
      if(link.moves)for(const [reason,amount] of Object.entries(moves)){link.moves[reason]=(link.moves[reason]||0)-amount;if(!link.moves[reason])delete link.moves[reason]}
      // Lo ganado o gastado mientras viajaba la petición se conserva.
      state.coins=Math.max(0,coins+(state.coins-sent));link.acked=coins;link.nick=rest.nick;link.rev=next;{const all=bases();keepBases({[next]:all[next]})}keepLink();store();refresh(true);
      if(saved)announce(t`Guardado en tu cuenta: ${listOf(saved)}.`+(!saved.out?'':Object.values(saved.out).reduce((sum,n)=>sum+n,0)===1?t` No ha cabido todo: falta ${listOf(saved.out)}.`:t` No ha cabido todo: faltan ${listOf(saved.out)}.`));
    }catch(error){
      if(gone())return;
      // Otro dispositivo ha guardado antes: se junta lo suyo con lo de aquí y se vuelve a mandar.
      // Lo que lleva el servidor (misiones, cofres, piezas) puede quedarse corto al juntar: se le pide antes de volver a guardar.
      if(error.code==='version'&&error.data?.state){adopt(error.data);store();refresh(true);retry=tries<3;await syncItems()}else unsure=true;
    }finally{sending=false;if(retry)push(tries+1);else if(again)schedule();else collect()}
  }
  const listOf=({coins,level,levels,pieces,chests})=>new Intl.ListFormat(window.I18n?.locale||'es').format([coins&&(coins===1?t('1 faradio'):t`${int(coins)} faradios`),level&&t`nivel ${level}`,levels&&(levels===1?t('1 nivel'):t`${int(levels)} niveles`),
    pieces&&(pieces===1?t('1 pieza'):t`${int(pieces)} piezas`),chests&&(chests===1?t('1 cofre'):t`${int(chests)} cofres`)].filter(Boolean));
  // Con la ventana de entrar abierta, espera a que se cierre: si no, lo taparía el aviso de haber entrado.
  function announce(text){const box=$('#auth-dialog'),say=()=>showToast(text,6000);if(box?.open)box.addEventListener('close',say,{once:true});else say()}
  // Pide al servidor que pague una misión completada. Devuelve el saldo, o null si no la da por completada o falla.
  // Espera a que no haya un guardado ni un cobro en marcha, para que no se cruce con ellos.
  // Cofres y batería según el servidor (decisión 0063). applyServer los copia aquí para pintarlos; quiet = sin avisar.
  let opening=false;
  function applyServer(data,quiet=false){
    if(Number.isInteger(data?.left)&&data.periods?.day===periods()[0].key)room={day:madrid(),left:data.left};
    // La oferta de proteger la racha (decisión 0069): se avisa una vez por visita.
    if(data&&typeof data==='object'){
      shield=data.shield&&Number.isInteger(data.shield.days)?{days:data.shield.days}:null;
      if(shield&&!shieldTold){shieldTold=true;showToast(shieldNote(shield.days))}
    }
    // Con cuenta, las misiones son las del servidor (decisión 0061): así «Recoger» solo sale de lo que va a pagar.
    // Solo las del día y la semana de aquí: con el reloj adelantado, o si la respuesta cruza la medianoche, serían las de ayer.
    if(data?.periods&&data.missions){const [day,week]=periods(),now={day:day.key,week:week.key};data.missions=data.missions.filter(one=>data.periods[one.scope]===now[one.scope])}
    if(linked&&data?.missions?.length){const [day,week]=periods();for(const [period,scope] of [[day,'day'],[week,'week']]){
      const list=data.missions.filter(one=>one.scope===scope&&MISSIONS[one.id]);if(!list.length)continue;
      // Lo que aquí va por detrás del servidor, o ya se daba por hecho, toma su cifra; lo demás puede estar aún sin enviar.
      period.ids=list.map(one=>one.id);period.progress=Object.fromEntries(list.map(one=>{const mine=period.progress[one.id]||0;return [one.id,one.progress>mine||mine>=one.goal?one.progress:mine]}));
    }store();refresh(true)}
    // Lo que ya se recogió en otro dispositivo sale como recogido.
    for(const done of data?.missions||[])if(done.claimed)for(const period of periods())if(period.ids.includes(done.id)&&!period.claimed.includes(done.id)){
      period.claimed.push(done.id);period.progress[done.id]=MISSIONS[done.id].goal;if(period.ids.every(id=>period.claimed.includes(id)))period.chest=true;store();
    }
    // Lo que se hizo y aquí no se sabe porque se perdió la respuesta (decisión 0158): las que ya salieron de un cambio de
    // misión, la racha protegida y las operaciones que estaban pendientes.
    for(const {key,swap} of data?.swaps||[])for(const period of periods())if(period.key===key){
      period.swapped=[...new Set([...(period.swapped||[]),...Object.values(swap)])];period.out=[...new Set([...(period.out||[]),...Object.keys(swap)])];
    }
    if(data?.shielded&&state.streak.last<data.shielded.day){state.streak={count:data.shielded.streak,last:data.shielded.day};save();refresh(true)}
    // Con una petición en marcha no se toca: su respuesta está al llegar.
    if(data?.done&&!collecting&&link.ops){
      const late=Object.keys(link.ops).filter(key=>data.done.includes(link.ops[key]));for(const key of late)delete link.ops[key];
      if(late.length){keepLink();showToast(t('Lo último que pediste sí llegó a hacerse: ya está aquí.'))} // Sin ninguna, su respuesta llegó entre medias.
    }
    if(data?.guide){state.guia=guideOf(data.guide);guideKnown=true;document.dispatchEvent(new CustomEvent('faraday:guia'))}
    if(!data?.chests||typeof data.chests!=='object')return;
    const before=chestTotal();
    for(const type of Chests.TYPES)state.chests[type]=Number.isInteger(data.chests[type])&&data.chests[type]>0?data.chests[type]:0;
    if(Number.isFinite(data.charge))state.charge=data.charge;
    // Si la cuenta tiene la suscripción activa (decisión 0076).
    if(typeof data.plus==='boolean'){
      const before=JSON.stringify({plus,plusUntil,billing}),was=planKnown;planKnown=true;
      plus=data.plus;plusUntil=data.plusUntil||null;billing=data.billing||null;
      if(!was||before!==JSON.stringify({plus,plusUntil,billing}))document.dispatchEvent(new CustomEvent('faraday:plan'));
    }
    // La experiencia también es la del servidor (decisión 0065): así el nivel que se ve es el que cuenta.
    if(Number.isInteger(data.xp)&&data.xp>=0)state.xp=data.xp;
    store();refresh(true);
    if(!quiet&&chestTotal()>before)showToast(chestTotal()-before===1?t('¡Tienes un cofre nuevo!'):t`¡Tienes ${chestTotal()-before} cofres nuevos!`);
  }
  // hechos = lo que el servidor ya ha hecho a petición de esta pestaña. Lo que se le preguntó antes y llega después es viejo (sin
  // la pieza recién comprada, con el cofre recién abierto): se pregunta otra vez.
  let askedAt=0,hechos=0;
  async function fresco(action,extra){for(;;){const antes=hechos,data=await cloud(action,extra?.());if(antes===hechos)return data}}
  async function syncServer(){if(!linked)return false;askedAt=Date.now();try{applyServer(await fresco('estado',()=>{const ops=Object.values(link.ops||{});return ops.length?{ops}:{}}));return true}catch{return false}}
  // El armario de quien tiene cuenta es el inventario del servidor (decisión 0065): se copia al entrar.
  // Si entre medias se ha cruzado un guardado, el saldo bueno es el que trae él: con este se contaría dos veces lo gastado.
  async function balance(){const acked=link.acked;try{const {coins}=await cloud('leer');if(!sending&&link.acked===acked)serverCoins(coins)}catch{}}
  async function syncItems(){
    if(!await syncServer())return;
    try{
      const {items,collectibles}=await fresco('inventario');
      if(Array.isArray(items)){state.owned=items.map(one=>one.item).filter(key=>typeof key==='string');const from=source=>items.filter(one=>one.source===source).map(one=>one.item);fixed=from('invitado');prized=from('pase-plus')}
      // Las unidades de colección: de cada edición se enseña el número de serie más bajo que se tenga.
      if(Array.isArray(collectibles)){state.editions={};for(const one of collectibles)if(!state.editions[one.edition]||one.serial<state.editions[one.edition])state.editions[one.edition]=one.serial}
      store();refresh(true);
    }catch{}
    syncEditions();
  }
  // Pide algo al servidor que cambia el saldo (recoger una misión, comprar, usar una pista). Devuelve su respuesta, o
  // null si falla (y avisa). Espera a que no haya un guardado ni un cobro en marcha, para no cruzarse con ellos.
  // Repetir sin cobrar dos veces (decisión 0158). Lo que mueve faradios lleva una referencia (op) que se repite hasta que el
  // servidor contesta (link.ops): si la respuesta se pierde se vuelve a pedir una vez y, si tampoco llega, el siguiente toque
  // manda la misma. Una pieza, una pista o una misión ya son repetibles por sí solas. Del mercado solo se repite sola
  // «vender-ya»: la unidad no se puede vender dos veces (una oferta repetida, en cambio, apartaría los faradios dos veces).
  const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,12);
  const WITH_OP=['comprar-cofre','abrir-cofre','comprar-edicion','reciclar','fundir','cambiar-mision','proteger-racha'],MARKET_OPS=['comprar-anuncio','pujar','ordenar','vender-ya'],TWICE=[...WITH_OP,'vender-ya','comprar','mision','pista','premio-traza','guia'];
  // other = qué más puede querer decir un 409 (misión ya recogida). cut = sin respuesta, mira si aun así se hizo: devuelve
  // lo que habría contestado el servidor, o nada (y entonces se avisa como siempre).
  async function serverAsk(action,extra,failed,notYet=failed,other=null,cut=null){
    while(sending||collecting)await new Promise(resolve=>setTimeout(resolve,150));
    collecting=true;
    const key=WITH_OP.includes(action)||MARKET_OPS.includes(action)?action+' '+JSON.stringify(extra):'';
    if(key){link.ops??={};extra={...extra,op:link.ops[key]??=newId()};keepLink()}
    const answered=()=>{if(key&&link.ops){delete link.ops[key];keepLink()}};
    let repetida=false; // Se ha vuelto a pedir sola porque la respuesta se perdió: lo que conteste es de esta misma petición.
    try{
      const data=await cloud(action,extra).catch(error=>{if(error.status||!TWICE.includes(action))throw error;repetida=true;return cloud(action,extra)});
      hechos++;answered();return data;
    }
    // Sin status y sin ser una respuesta ilegible es cosa de la red: el mismo aviso que en el resto del juego.
    catch(error){
      // Antes de pedir que se repita algo que quizá ya está hecho, se mira. Si lo está, no queda referencia que anunciar luego.
      if(cut&&(repetida||!(error.status<500))){const found=await cut();if(found){hechos++;answered();recover();return found}}
      // Sin respuesta, o con un fallo del servidor, puede que se haya hecho: se guarda la referencia y se pide lo que hay.
      if(error.status<500)answered();else if(!error.status)recover();
      // Un 402 es que el saldo de aquí se ha quedado viejo (gastado en otro dispositivo): se pone al día.
      // La pregunta ya no es de ese reto (un lunes cambia): se pide el calendario de ahora.
      if(error.code==='sustituida')window.refreshDailyCalendar?.();
      if(error.status===401)tellExpired(true);else if(error.status===402)await balance();
      else if(error.status===409){const late=syncItems().then(balance);if(other){await late;const found=await other(repetida);if(found)return found}}
      showToast(error.status===401?LOST:error.status===402?t('No te llegan los faradios.'):error.status===409&&!['espera','pendiente','sustituida'].includes(error.code)?notYet:['nivel','dias','cuenta','espera','pendiente','sustituida'].includes(error.code)&&error.data?.error?error.data.error:error.status||error instanceof SyntaxError?failed:t('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.'));return null
    }
    finally{collecting=false;if(again)schedule()}
  }
  // Tras un fallo de red, la pantalla pide lo que hay de verdad (saldo, cofres, piezas, misiones). Sin red, insiste un poco.
  let recoverTimer=0;
  function recover(tries=0){
    clearTimeout(recoverTimer);recoverTimer=setTimeout(async()=>{
      if(!linked||expired)return;
      if(sending||collecting||!await syncServer()){if(tries<4)recover(tries+1);return}
      await balance();await syncItems();
    },2000*(tries+1));
  }
  // Pagar algo fuera de la tienda (las pistas). Sin cuenta, se resta aquí; con cuenta, lo cobra el servidor (decisión 0062).
  async function pay(amount,reason,ref){
    if(!linked)return spend(amount,reason);
    if(!(amount>0)||state.coins<amount)return false;
    const data=await serverAsk('pista',{question:ref},t('No se pudo usar la pista. Inténtalo otra vez.'));
    if(!data)return false;serverCoins(data.coins);return true;
  }
  async function collectTrendPrize(day){
    if(!linked)return null;
    const owner=link.owner;
    const data=await serverAsk('premio-traza',{day},t('No se pudo guardar el premio de Traza. Puedes reintentarlo.'));
    if(!linked||link.owner!==owner)return null;
    if(data){capped(data);serverCoins(data.coins);applyServer(data,true)}
    return data;
  }
  // Cobra un capítulo de la guía (decisión 0150). Con cuenta lo paga el servidor; sin ella, este navegador, una vez cada uno.
  // Es un premio único: no pasa por el tope diario. Devuelve {amount, chest, stop: cancela las monedas que vuelan} o null si no se ha podido cobrar (y ya se ha avisado).
  let guideKnown=false;
  async function payGuide(id,origin){
    try{await playerReady}catch{}
    const prizes=window.Guia?.PRIZES||{},guide=state.guia;let amount=0,chest='';
    if(!Object.hasOwn(prizes,id))return null;
    // Con cuenta pero sin enlazar (ha fallado `leer` al arrancar), lo pagado aquí se perdería al recargar: se cobra al enlazar.
    const who=Guia.payer({linked,account:typeof currentAccount!=='undefined'&&!!currentAccount,owner:link.owner});
    if(who==='luego'){showToast(t('Capítulo terminado. El premio llegará cuando conecte tu cuenta.'));return null}
    if(who==='servidor'){
      const data=await serverAsk('guia',{id},t('No se ha podido cobrar. Prueba otra vez desde la guía.'));if(!data)return null;
      serverCoins(data.coins);applyServer(data,true);amount=data.amount||0;chest=data.chest||'';
    }else{
      if(!guide.paid.includes(id)){guide.paid.push(id);amount=prizes[id];move(amount,'guia')}
      if(!guide.chest&&Object.keys(prizes).every(one=>guide.paid.includes(one))){guide.chest=true;chest=Guia.CHEST;grant(chest)}
      save();refresh();
    }
    const stop=amount?flyCoins(origin,state.coins-amount):null;
    return {amount,chest,stop};
  }
  // Saldo que devuelve el servidor tras cobrar algo (votos y propuestas de la comunidad).
  function serverCoins(coins){
    if(!Number.isInteger(coins))return;
    state.coins=Math.max(0,coins+(state.coins-(link.acked??state.coins)));link.acked=coins;keepLink();store();refresh(true);
  }
  async function attach(){
    await playerReady;while(sending||collecting)await new Promise(resolve=>setTimeout(resolve,150));
    const owner=playerId();let remote;collecting=true;
    try{remote=await cloud('leer')}catch{return}finally{collecting=false}
    if(playerId()!==owner||relevado())return;seenAt=Date.now();unsure=false;
    revive();
    // foreign = lo que hay en este navegador es de otra cuenta; guest = lo ganó aquí jugando sin cuenta.
    const has=remote.state&&typeof remote.state==='object'&&remote.state.v,ours=link.owner===owner,known=has&&ours,foreign=!!link.owner&&!ours,guest=!link.owner&&(state.xp>0||state.owned.length>0);
    // La cuenta que ya había guardado vuelve sin nada: se borró (desde otro dispositivo) y esta es nueva. Lo de la borrada no
    // se vuelve a subir: se vacía el navegador entero, como cuando lo descubre el servidor.
    if(!has&&ours&&link.rev&&typeof wipeDevice==='function'){linked=false;wipeDevice(owner,'otro');return}
    if(known)adopt(remote);
    else{
      if(!has&&foreign)empty();
      const {nick,duelo,...theirs}=has?remote.state:{},here=nickname();
      if(typeof nick==='string'&&nick!==here&&(!autoName(nick)||foreign||autoName(here)))rename(nick);
      // La cuenta manda: su progreso sustituye al de este navegador.
      if(has){duelRecord(duelo||recordOf(theirs));hydrate({...theirs,coins:remote.coins})}
      // Si es la misma cuenta de antes, se conserva lo que quedó pendiente de apuntar (moves) y de cobrar (claims).
      link={owner,acked:remote.coins??0,nick,rev:remote.rev,...(ours?{moves:link.moves,claims:link.claims,retos:link.retos,ops:link.ops}:{})};keepLink();keepBases(has?{[remote.rev]:remote.state}:{});
    }
    linked=true;store();refresh();takeCarried();
    await push();
    syncItems().then(()=>{if(has&&!known&&linked&&booted)announce(t`Hemos recuperado tu cuenta: ${listOf({coins:state.coins,level:levelOf(state.xp),pieces:state.owned.length})}.`+(!guest?'':carried?t(' Lo que ganaste aquí sin cuenta no se suma, salvo el reto de hoy.'):t(' Lo que ganaste aquí sin cuenta no se suma.')))});
    // arrived = ha llegado el progreso de una cuenta que este navegador no tenía (guia.js: quien ya jugaba no es nuevo).
    document.dispatchEvent(new CustomEvent('faraday:progreso',{detail:{arrived:!!has&&!known,days:state.days.length,nueva:!has&&state.welcome==='cuenta'}}));wheelChanged();
  }
  // Al cerrar sesión, este navegador empieza de cero: el progreso queda en la cuenta (como las respuestas, decisión 0022).
  // Pero si nadie la ha cerrado (la cuenta sigue siendo la del jugador de este navegador), ha caducado: se conserva todo.
  function detach(){
    if(relevado())return; // Otra pestaña ya ha cambiado de jugador: esta no toca nada.
    const was=linked||link.owner;plus=false;plusUntil=null;billing=null;planKnown=true;clearTimeout(timer);
    if(was&&link.owner===playerId()&&stored(LINK)?.owner===link.owner){
      linked=sure=true;if(!expired)expire();else if(asking){asking=false;tellExpired(true)}
      refresh();return;
    }
    linked=false;if(!was)return;
    revive();
    empty();store();refresh();wheelChanged();
  }
  function empty(){link={};cobrados.clear();keepBases({});unsure=false;guideKnown=false;fixed=[];prized=[];try{localStorage.removeItem(LINK);localStorage.removeItem(BASES)}catch{}duelRecord(null);hydrate(null,true);state.welcome=state.cofres='cuenta'} // 'cuenta' = la bienvenida la dará el servidor a una cuenta nueva.
  // Al volver de la página de pago de Stripe (decisión 0077): el aviso de pago puede tardar unos segundos, así que se
  // pregunta al servidor varias veces hasta que la suscripción aparece.
  const paid=new URLSearchParams(location.search).get('suscripcion');
  if(paid&&window.FaradayApp?.plus!==false){
    history.replaceState(null,'',location.pathname);
    if(paid==='ok'){
      let tries=0;const check=async()=>{if(linked)await syncServer();if(plus){showToast(t('¡Suscripción activa! Gracias.'));if(!shell.hidden)draw();return}if(++tries<10)setTimeout(check,2000);else showToast(t('El pago está hecho; la suscripción aparecerá en unos minutos.'))};
      setTimeout(()=>{showToast(t('Pago recibido: activando tu suscripción…'));check()},1500);
    }else setTimeout(()=>showToast(t('No se ha hecho ningún cobro.')),1500);
  }
  // Si el servidor no contesta, la oferta de Plus no se queda oculta para siempre.
  setTimeout(()=>{if(!planKnown){planKnown=true;document.dispatchEvent(new CustomEvent('faraday:plan'))}},8000);
  document.addEventListener('faraday:cuenta',({detail})=>{if(detail?.account)attach();else if(detail&&'account' in detail)detach()});
  // community.js puede haber avisado ya de la cuenta: si /api/jugador contesta antes de que este archivo se ejecute, el
  // aviso se perdía, la cuenta quedaba sin enlazar hasta recargar y el mercado pedía entrar a quien ya había entrado.
  if(typeof currentAccount!=='undefined'&&currentAccount)attach();
  for(const name of ['faraday:cuenta','faraday:sesion'])document.addEventListener(name,()=>{if(!shell.hidden&&tab==='perfil')draw()});
  shell.addEventListener('change',event=>{if(event.target.id==='profile-name')saveNickname(event.target.value)});
  // Gastar faradios fuera de la tienda (las pistas, decisión 0039). Devuelve false si no llegan.
  function spend(amount,reason='otros'){if(!(amount>0)||state.coins<amount)return false;move(-amount,reason);save();refresh();return true}
  window.Progress={redraw:()=>{if(!shell.hidden)draw()},tally,reaction,gestures:mode=>Celebrations.loadout(mine(),mode),
    // emoteWheel = la rueda de emotes del jugador para el Lobby y el Salón: [{id,name,icon}] (sus favoritos o la de siempre).
    emoteWheel,plus:()=>plus,planOffer,openPlan,collectTrendPrize,payGuide,
    // played = a qué juegos ha jugado ya alguna vez, con los nombres de guia.js.
    played:()=>{const any=one=>!!one&&(one.played>0||Object.keys(one.seen||{}).length>0),{answers,traza,ascension,archivo}=state.plays;return {reto:answers>0||state.days.length>0,trends:any(traza),ascension:any(ascension),archivo:any(archivo)}},
    // guide = lo cobrado de la guía ({paid, chest}), o null mientras el servidor no lo ha dicho.
    guide:()=>linked&&!guideKnown?null:guideOf(state.guia),look,spend,pay,serverCoins,cloud,ask:serverAsk,syncItems,claim,linked:()=>linked,expired:()=>expired,circuit:()=>({...state.circuito}),circuitPrizes,circuitCurrent,level:()=>levelOf(state.xp),casi:()=>state.casi.n,info,coins:()=>state.coins,streak:()=>state.streak.count,reward,open,REWARD,chests:()=>({...state.chests}),openChest,
    // badge = la medalla destacada, que viaja con el avatar a los duelos y a las ligas; medals = todo lo conseguido.
    badge:()=>featured()[0]||'',medals:()=>gotMedals()};
  // Regalo de bienvenida: lo justo para estrenar el armario con una primera pieza.
  if(!state.welcome){state.welcome=true;move(REWARD.welcome,'bienvenida')}
  // Un cofre Chispa de regalo para estrenar los cofres, también para quien ya jugaba antes de que existieran.
  if(!state.cofres){state.cofres=true;grant('chispa')}
  // Sin tocar savedAt: abrir la app no es un cambio, y al entrar manda lo que se cambió más tarde, aquí o en otro dispositivo (0052).
  periods();store();refresh();booted=true;
  setTimeout(warnGuest,4000);
})();
