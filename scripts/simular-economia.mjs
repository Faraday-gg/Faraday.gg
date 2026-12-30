// Simulador de la economía de faradios (fase 0 de la decisión 0055). Juega muchos jugadores de mentira durante meses con
// las reglas del juego y cuenta cuántos faradios se emiten, cuántos se gastan y cuánto tarda en agotarse el catálogo.
// Sirve para fijar las cifras de la economía nueva antes de programarla. No toca el juego ni ningún servicio.
//
//   node scripts/simular-economia.mjs            tabla de los tres perfiles con las reglas de hoy y las propuestas
//   node scripts/simular-economia.mjs 365 400    días simulados y jugadores por perfil
//   node scripts/simular-economia.mjs pase t2    cuánto se tarda en subir el pase de esa temporada, por perfil
//   node scripts/simular-economia.mjs pase t2 diario plus 200    un solo perfil, en JSON
//
// Los cofres y el catálogo son los de verdad (dist/chests.js y dist/avatar.js). Los premios de dist/progress.js y
// dist/duel.js están copiados en HOY porque esos archivos necesitan la página; tests/economia.test.mjs avisa si cambian.
import fs from 'node:fs';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';
import {trendPrize} from '../lib/premios.mjs';
import {PASS,PP,SEASONS,TRACKS,chainsOf,stepReward,seasonOf,passLevel,passGain,passClaim,claimables,claimPlusMission,claimChain,plusDailyIds,plusWeeklyIds,PLUS_MISSIONS} from '../lib/pase.mjs';
import {MISSIONS as REAL,roll,addAnswer,addDay,addDuel,missions,claim} from '../lib/misiones.mjs';

const page={};page.window=page;vm.createContext(page);
for(const file of ['dist/avatar.js','dist/chests.js'])vm.runInContext(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),page,{filename:file});
export const {Avatar,Chests}=page;

// Lo que da cada misión (dist/progress.js, MISSIONS). test = cuándo cuenta, sobre lo jugado en el día o en la semana.
export const MISSIONS={
  'reto-hoy':{coins:20,test:d=>d.today},'cerca-2':{coins:15,test:d=>d.near2>=1},'cerca-125':{coins:25,test:d=>d.near125>=1},
  'seis':{coins:20,test:d=>d.answers>=6},'archivo':{coins:15,test:d=>d.archive>=1},'duelo':{coins:15,test:d=>d.duels>=1},
  'duelo-gana':{coins:25,test:d=>d.wins>=1},
  'sem-retos':{coins:80,test:w=>w.today>=5},'sem-cerca':{coins:60,test:w=>w.near2>=10},'sem-duelos':{coins:80,test:w=>w.wins>=3},
  'sem-jugar':{coins:60,test:w=>w.duels>=5}
};
const DAILY=['cerca-2','cerca-125','seis','archivo','duelo','duelo-gana'],WEEKLY=['sem-retos','sem-cerca','sem-duelos','sem-jugar'];

// Reglas de antes de la economía nueva (decisiones 0024, 0027, 0036, 0039, 0044 y 0052). Se conservan para comparar.
export const HOY={
  name:'Antes',welcome:100,answerXp:5,todayXp:30,todayCoins:20,archiveXp:10,archiveCoins:5,streakCoins:2,streakCap:7,missionXp:10,
  accuracy:[[1.5,15],[2,10],[3,5]],duel:{win:15,loss:5,full:3,capped:.25,rounds:5},levelCoins:30,
  charge:{today:40,archive:10,duel:20,duelCapped:5,full:100},
  // Premio por completar las tres misiones del día y las tres de la semana.
  dailySet:{chest:'chispa',coins:0},weeklySet:{chest:'rayo',coins:0},
  hint:100,vote:10,propose:50,buyCap:Chests.BUY_CAP,
  // Apuestas: contra la banca (gana otro tanto) o bote entre los dos con comisión.
  bets:{mode:'banca',rake:0,cap:5,tiers:[[15,150],[12,60],[10,25]]},
  // Lo que todavía no existe: ediciones de colección, protector de racha, comisión del mercado y tope diario de ganancias.
  editions:null,protector:null,market:null,reroll:null,cap:null,
  // Lote de faradios cuando el cofre trae una pieza de una rareza que ya se tiene entera, en veces el de dist/chests.js.
  // Antes era cuatro veces el de ahora (40, 90, 180, 380 y 800).
  fallback:4,
  // Con el catálogo de entonces: sin la ampliación del armario (decisión 0146), gestos de pago (0147) ni lo básico de pago (0149).
  wide:false
};
// Economía nueva (decisiones 0055, 0056 y 0066). Lo que ya está en el juego: las tres misiones del día dan faradios,
// el lote reducido, el tope diario, las apuestas en bote, las ediciones, el protector de racha y cambiar una misión
// (decisiones 0067 y 0069). Lo que falta: el mercado.
export const PROPUESTA={
  ...HOY,name:'Propuesta',
  // Un cofre Chispa gratis al día en vez de dos: completar las misiones del día da faradios, no cofre.
  dailySet:{chest:null,coins:40},
  bets:{...HOY.bets,mode:'bote',rake:.1},
  // Una edición de colección cada `every` días, a `price` faradios, desde el nivel `level`. Es venta del juego: se destruye entera.
  editions:{every:7,price:1200,level:10},
  protector:{price:150,from:3},
  // Comisión destruida de lo que el jugador mueve en el mercado cada semana (profile.market).
  market:{fee:.1,level:10},
  reroll:{price:30},
  cap:400,fallback:1,wide:true
};

// Tres jugadores tipo. playToday = probabilidad de jugar el reto cada día; sigma = dispersión de sus respuestas (menos es
// mejor); archive y duels = partidas al día; winRate = duelos ganados; policy = en qué gasta: 'tienda' elige pieza y ahorra,
// 'cofres' compra el cofre más rentable que puede pagar.
export const PERFILES={
  ocasional:{name:'Ocasional',playToday:.6,sigma:1.1,archive:0,duels:0,winRate:.45,hints:.02,votes:0,proposals:0,bets:0,market:0,rerolls:0,policy:'tienda'},
  diario:{name:'Diario',playToday:.92,sigma:.85,archive:.3,duels:2,winRate:.5,hints:.05,votes:2,proposals:0,bets:0,market:300,rerolls:1,policy:'tienda'},
  intenso:{name:'Intenso',playToday:.99,sigma:.65,archive:1,duels:5,winRate:.6,hints:.1,votes:5,proposals:1,bets:5,market:1200,rerolls:3,policy:'cofres'}
};

export const levelOf=xp=>Math.floor((1+Math.sqrt(1+xp/12.5))/2);
function seeded(seed){return()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646}}
const times=(mean,random)=>Math.floor(mean)+(random()<mean%1?1:0);
function sample(pool,count,random){const list=[...pool];for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}return list.slice(0,count)}
// Catálogo que ve un cuerpo: lo que se compra y puede salir en cofres. wide:false = el de antes de la ampliación del armario,
// cuando lo básico todavía era gratis (decisión 0149).
export function catalog(body='hombre',{wide=true}={}){
  return Avatar.CATALOG.filter(item=>item.price>0&&!item.level&&(!item.for||item.for===body)&&(wide||!item.wide&&item.slot!=='emote'&&item.freeUntil!==149)).map(item=>({key:item.slot+':'+item.id,rarity:Avatar.rarity(item),price:item.price}));
}

// Simula un jugador. Devuelve lo emitido y lo gastado por concepto, el valor de las piezas recibidas en cofres, el día en
// que completó el catálogo (o null) y una foto diaria del saldo.
export function simulate({rules=HOY,profile=PERFILES.diario,days=180,seed=1,body='hombre'}={}){
  const random=seeded(seed*7919+17),missing=new Map(catalog(body,rules).map(item=>[item.key,item]));
  const total=missing.size,enTienda=new Set(missing.keys()),emitted={},spent={},s={coins:0,xp:0,streak:0,charge:0,pity:0,chests:0,itemValue:0,target:null,complete:null,earnedToday:0,week:null,moved:0,daily:[],flow:[]};
  const add=(bag,key,amount)=>{bag[key]=(bag[key]||0)+amount},sum=bag=>Object.values(bag).reduce((a,b)=>a+b,0);
  // Lo que se gana pasa por el tope diario, si lo hay. Lo que sale de un cofre o de vender no cuenta para el tope.
  function earn(source,amount,capped=true){
    if(capped&&rules.cap!=null){amount=Math.max(0,Math.min(amount,rules.cap-s.earnedToday));s.earnedToday+=amount}
    if(amount>0){s.coins+=amount;add(emitted,source,amount)}
  }
  function pay(sink,amount){if(s.coins<amount)return false;s.coins-=amount;add(spent,sink,amount);return true}
  function open(type){
    s.chests++;
    const result=Chests.roll(type,{items:[...missing.values()],pity:s.pity,random});s.pity=result.pity;
    for(const reward of result.rewards){
      if(reward.kind==='coins')earn(reward.instead?'cofres (pieza repetida)':'cofres (lote)',reward.instead?Math.round(reward.amount*rules.fallback):reward.amount,false);
      else{s.itemValue+=missing.get(reward.key).price;missing.delete(reward.key)}
    }
  }
  function gain(xp){
    const before=levelOf(s.xp);s.xp+=xp;
    for(let level=before+1;level<=levelOf(s.xp);level++){earn('nivel',rules.levelCoins);open(Chests.levelChest(level))}
  }
  function charge(amount){s.charge+=amount;while(s.charge>=rules.charge.full){s.charge-=rules.charge.full;open('chispa')}}
  function set(prize){if(prize.chest)open(prize.chest);if(prize.coins)earn('misiones',prize.coins)}
  // En qué se van los faradios que sobran.
  function shop(day){
    if(rules.editions&&levelOf(s.xp)>=rules.editions.level&&day%rules.editions.every===0)s.edition=true;
    if(s.edition&&pay('ediciones',rules.editions.price))s.edition=false;
    // Quien quiere la edición ahorra para ella antes de gastar en lo demás.
    if(s.edition)return;
    if(profile.policy==='cofres'){
      // Los personajes no cuentan para el precio medio: casi nunca salen (decisión 0165).
      const prices={};for(const rarity of Chests.RARITIES){const left=[...missing.values()].filter(item=>item.rarity===rarity&&!Chests.CHARACTERS.includes(item.key));prices[rarity]=left.length?left.reduce((sum,item)=>sum+item.price,0)/left.length:Chests.FALLBACK[rarity]*rules.fallback}
      for(let bought=0;bought<rules.buyCap;bought++){
        const best=Chests.TYPES.filter(type=>Chests.CHESTS[type].price<=s.coins).map(type=>[Chests.value(type,prices)/Chests.CHESTS[type].price,type]).sort((a,b)=>b[0]-a[0])[0];
        // Solo compra si de media sale a cuenta.
        if(!best||best[0]<=1||!missing.size)break;
        pay('cofres comprados',Chests.CHESTS[best[1]].price);open(best[1]);
      }
      return;
    }
    for(;;){
      if(!s.target||!missing.has(s.target)){const left=[...missing.keys()];if(!left.length)return;s.target=left[Math.floor(random()*left.length)]}
      const item=missing.get(s.target);if(!pay('tienda',item.price))return;
      missing.delete(s.target);s.target=null;
    }
  }

  earn('bienvenida',rules.welcome,false);open('chispa');
  for(let day=1;day<=days;day++){
    s.earnedToday=0;
    if((day-1)%7===0)s.week={ids:sample(WEEKLY,3,random),done:new Set(),today:0,near2:0,wins:0,duels:0};
    const d={today:false,answers:0,near2:0,near125:0,archive:0,duels:0,wins:0},week=s.week;
    const answer=()=>{const factor=Math.exp(Math.abs(profile.sigma*Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random())));d.answers++;if(factor<2){d.near2++;week.near2++}if(factor<1.25)d.near125++;gain(rules.answerXp);return factor};
    // Reto de hoy y racha.
    if(random()<profile.playToday){
      d.today=true;week.today++;s.streak++;
      const average=(answer()+answer()+answer())/3,bonus=(rules.accuracy.find(([limit])=>average<limit)||[0,0])[1];
      charge(rules.charge.today);const prize=Chests.streakChest(s.streak);if(prize)open(prize);
      earn('reto del día',rules.todayCoins+bonus+Math.min(s.streak,rules.streakCap)*rules.streakCoins);gain(rules.todayXp);
    }else if(rules.protector&&s.streak>=rules.protector.from&&pay('protector de racha',rules.protector.price)){/* la racha se conserva */}
    else s.streak=0;
    // Escenario opcional de Traza: una diaria, puntuación sintética declarada por el escenario.
    // No cambia los perfiles originales ni supone que las simulaciones sean usuarios reales.
    if(rules.trends&&d.today){
      const score=profile.trendScores[Math.floor(random()*profile.trendScores.length)],prize=trendPrize(score);
      earn('traza',prize.amount);
      const week=Math.floor((day-1)/7);
      if(prize.chest&&s.trendChestWeek!==week){open(prize.chest);s.trendChestWeek=week}
    }
    // Archivo.
    for(let n=times(profile.archive,random);n>0;n--){answer();answer();answer();d.archive++;charge(rules.charge.archive);earn('archivo',rules.archiveCoins);gain(rules.archiveXp)}
    // Duelos, con su tope diario, y apuestas.
    const betTier=rules.bets.tiers.find(([level])=>levelOf(s.xp)>=level);
    for(let n=0,count=times(profile.duels,random);n<count;n++){
      const win=random()<profile.winRate,capped=n>=rules.duel.full,factor=capped?rules.duel.capped:1;
      if(betTier&&n<Math.min(profile.bets,rules.bets.cap)&&s.coins>=betTier[1]){
        const stake=betTier[1];s.coins-=stake;
        if(rules.bets.mode==='banca'){if(win){s.coins+=stake*2;add(emitted,'apuestas',stake)}else add(spent,'apuestas',stake)}
        // En el bote lo que se gana sale del rival y lo que se pierde va al rival: no se crea ni se destruye. Solo la
        // comisión sale de la economía, a medias entre los dos.
        else{const fee=Math.round(stake*rules.bets.rake);add(spent,'apuestas (comisión)',fee);if(win){s.coins+=stake*2-fee*2;s.moved+=stake-fee}else s.moved-=stake-fee}
      }
      d.duels++;week.duels++;if(win){d.wins++;week.wins++}
      earn('duelos',Math.round(rules.duel[win?'win':'loss']*factor));charge(capped?rules.charge.duelCapped:rules.charge.duel);
      gain(Math.round(((win?100+(d.wins===1?50:0):40)+rules.duel.rounds*10)*factor));
    }
    // Misiones del día (la del reto y dos al azar) y de la semana.
    const ids=['reto-hoy',...sample(DAILY,2,random)];let done=0;
    for(const id of ids)if(MISSIONS[id].test(d)){done++;earn('misiones',MISSIONS[id].coins);gain(rules.missionXp)}
    if(done<3&&rules.reroll&&profile.rerolls&&random()<profile.rerolls/7)pay('repetir misión',rules.reroll.price);
    if(done===3)set(rules.dailySet);
    for(const id of week.ids)if(!week.done.has(id)&&MISSIONS[id].test(week)){week.done.add(id);earn('misiones',MISSIONS[id].coins);gain(rules.missionXp);if(week.done.size===3)set(rules.weeklySet)}
    // Escenario opcional: los premios de un pase de batalla, día a día (el diario de simulatePass), temporada tras temporada.
    for(const prize of rules.pass?.[(day-1)%rules.pass.length]||[]){
      if(prize.coins)earn('pase',prize.coins,false);
      if(prize.chest)open(prize.chest);
      if(!prize.keys)continue;
      // La pieza que ve este cuerpo; las exclusivas del pase no están en la tienda y ni se quitan de ella ni se repiten.
      const key=prize.keys.find(one=>enTienda.has(one));if(!key)continue;
      if(missing.has(key))missing.delete(key);else earn('pase (pieza repetida)',prize.repeat,false);
    }
    // Gastos pequeños: pistas, votos, propuestas y comisión del mercado.
    if(d.today&&random()<profile.hints)pay('pistas',rules.hint);
    if(day%7===0){
      for(let n=0;n<profile.votes;n++)pay('comunidad',rules.vote);
      for(let n=0;n<profile.proposals;n++)pay('comunidad',rules.propose);
      if(rules.market&&levelOf(s.xp)>=rules.market.level)pay('comisión del mercado',Math.round(Math.min(profile.market,s.coins)*rules.market.fee));
    }
    shop(day);
    if(!missing.size&&s.complete==null)s.complete=day;
    s.daily.push(s.coins);s.flow.push([sum(emitted),sum(spent)]);
  }
  return {moved:s.moved,flow:s.flow,emitted,spent,emittedTotal:sum(emitted),spentTotal:sum(spent),itemValue:s.itemValue,chests:s.chests,level:levelOf(s.xp),balance:s.coins,complete:s.complete,
    owned:total-missing.size,total,daily:s.daily};
}

// Media de muchos jugadores del mismo perfil.
export function average({rules,profile,days=180,players=200}){
  const runs=Array.from({length:players},(_,seed)=>simulate({rules,profile,days,seed:seed+1})),mean=pick=>runs.reduce((sum,run)=>sum+pick(run),0)/players;
  const bag=key=>{const out={};for(const run of runs)for(const [name,amount] of Object.entries(run[key]))out[name]=(out[name]||0)+amount/players;return out};
  const emitted=mean(run=>run.emittedTotal),spent=mean(run=>run.spentTotal),items=mean(run=>run.itemValue),done=runs.filter(run=>run.complete!=null);
  // Las piezas de cofres comprados no son un regalo: se pagaron. Lo que el jugador recibe sin pagar es lo emitido más las
  // piezas de los cofres ganados; se aproxima quitando lo pagado en cofres.
  const bought=mean(run=>run.spent['cofres comprados']||0),gifted=Math.max(0,items-bought);
  return {days,players,emitted:bag('emitted'),spent:bag('spent'),perDay:emitted/days,itemsPerDay:gifted/days,coinShare:emitted/(emitted+gifted),
    sinkRatio:spent/emitted,balance:mean(run=>run.balance),level:mean(run=>run.level),owned:mean(run=>run.owned/run.total),
    completed:done.length/players,completeDay:done.length?done.reduce((sum,run)=>sum+run.complete,0)/done.length:null,
    // Gasto frente a emisión en los últimos 60 días: dice si la moneda sigue teniendo salida cuando el jugador ya lleva tiempo.
    lateRatio:(()=>{const from=Math.max(0,days-60);let e=0,g=0;for(const run of runs){const [e0,g0]=from?run.flow[from-1]:[0,0],[e1,g1]=run.flow[days-1];e+=e1-e0;g+=g1-g0}return g/e})(),
    moved:mean(run=>run.moved)};
}

// Lo que da una temporada del pase en cada pista, niveles e hitos aparte (decisiones 0133 y 0163): faradios, piezas y
// cofres, y su valor con los precios de la tienda (worth en las exclusivas del pase). La pieza de hombre y la de mujer cuentan como una.
export function passValue(season=SEASONS.at(-1)){
  const price=key=>{const cut=key.indexOf(':');const item=Avatar.find(key.slice(0,cut),key.slice(cut+1));return item.worth||item.price},out={};
  const add=(name,reward)=>{
    const row=out[name]??={faradios:0,piezas:0,cofres:0,valor:0,'si ya se tienen':0};if(!reward)return;
    const coins=reward.kind==='coins'?reward.amount:reward.coins||0,type=reward.kind==='chest'?reward.type:reward.chest;
    row.faradios+=coins;row.valor+=coins;
    if(type){row.cofres++;row.valor+=Chests.CHESTS[type].price}
    if(reward.kind==='item'){row.piezas++;row.valor+=price(reward.id);row['si ya se tienen']+=reward.repeat}
  };
  for(const [slot,track] of TRACKS.entries()){
    for(const row of season.rewards)add(track+' · niveles',row[slot]);
    for(const chain of chainsOf(season).filter(one=>one.track===track))for(const index of chain.goals.keys())add(track+' · hitos',stepReward(chain,index));
  }
  return out;
}

// --- Cuánto se tarda en subir el pase ---
// Juega la temporada día a día, con sus fechas y las reglas de verdad (lib/misiones.mjs y lib/pase.mjs). Lo único supuesto son
// las costumbres: la puntería y las partidas al día son las del jugador diario de PERFILES. chase = con qué probabilidad juega,
// un día que entra, un reto del archivo o un duelo de más porque se lo pide una misión del día; tope = lo más que juega en un día.
export const COSTUMBRES={sigma:PERFILES.diario.sigma,enters:PERFILES.diario.playToday,archive:PERFILES.diario.archive,duels:PERFILES.diario.duels,chase:.5,tope:{archive:2,duels:3}};
export const RITMOS={
  diario:{name:'Entra a diario'},
  'tres-dias':{name:'Tres días por semana',week:3},
  'sin-duelos':{name:'A diario, sin duelos',duels:0},
  // Quien llega con la temporada 2 empezada, el 22-2-2027: el día 22. En la 1, el mismo día de temporada.
  tarde:{name:'A diario desde el día 22',from:22}
};
const datesOf=season=>{const list=[];for(let at=Date.parse(season.from+'T12:00:00Z'),to=Date.parse(season.to+'T12:00:00Z');at<=to;at+=86400000)list.push(new Date(at).toISOString().slice(0,10));return list};

// Duelos enteros contra Faraday-bot con el motor del juego (lib/duelos.mjs) y un reloj simulado: [{result, rounds}].
// Quien juega estima con la misma dispersión que en el reto (sigma, en logaritmo natural).
export async function botDuels({sigma=COSTUMBRES.sigma,count=2000,seed=1}={}){
  const {createDuels,memoryDuels}=await import('../lib/duelos.mjs');
  const random=seeded(seed*7919+17),player='00000000-0000-4000-8000-000000000001',list=[];let clock=Date.parse('2027-02-01T12:00:00Z');
  const questions=new Map(Array.from({length:60},(_,n)=>['q'+n,{id:'q'+n,title:'',unit:'',category:'',answer:Number((10**(random()*8)).toPrecision(3))}]));
  while(list.length<count){
    const store=memoryDuels(),duels=createDuels({duels:store,questions,pool:()=>[...questions.keys()],now:()=>clock,random,voice:null});
    const {id}=(await duels.handle({action:'crear',player})).body;await duels.handle({action:'bot',player,id});clock+=6000;
    for(;;){
      const {state}=await store.get(id),{answer}=questions.get(state.questions[state.rounds.length-1]);
      if(state.status==='finished'){list.push({result:state.winner==='draw'?'draw':state.winner===0?'win':'loss',rounds:state.rounds.length});break}
      const guess=answer*Math.exp(sigma*Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random()));
      // En 50 segundos ha respondido el bot, ha pasado el resultado y corre la ronda siguiente.
      await duels.handle({action:'responder',player,id,guess});clock+=50000;await duels.handle({action:'estado',player,id});
    }
  }
  return list;
}

// Una temporada de un jugador. duelos = los de botDuels, de donde se sortea cada resultado. Devuelve el día en que llega al último
// nivel (o null), el nivel final, los puntos por origen, el día en que acaba cada hito y los premios recogidos cada día.
export function simulatePass({season=SEASONS.at(-1),ritmo=RITMOS.diario,plus=false,seed=1,duelos}){
  const me={...COSTUMBRES,...ritmo},random=seeded(seed*7919+17),dates=datesOf(season),points={},chains={},prizes=dates.map(()=>[]),played={days:0,answers:0,archive:0,duels:0,wins:0},plusDone={day:0,week:0};
  let stats=null,top=null,level=1,asked=0,week=[];
  const add=(name,pp)=>{points[name]=(points[name]||0)+pp};
  dates.forEach((today,index)=>{
    const weekday=(new Date(today+'T12:00:00Z').getUTCDay()+6)%7;
    if(!weekday||!index)week=sample([0,1,2,3,4,5,6].filter(day=>index||day>=weekday),me.week||0,random);
    const enters=me.week?week.includes(weekday):random()<me.enters;
    if(index+1<(me.from||1)||!enters)return;
    stats=roll(stats,today);played.days++;
    const day={archive:0,duels:0};
    const jornada=kind=>{for(let n=0;n<3;n++){played.answers++;addAnswer(stats,{question:'q'+asked++,factor:Math.exp(Math.abs(me.sigma*Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random())))})}addDay(stats,kind,today)};
    const archive=()=>{day.archive++;played.archive++;jornada('archivo')};
    const duel=()=>{const {result,rounds}=duelos[Math.floor(random()*duelos.length)];day.duels++;played.duels++;if(result==='win')played.wins++;addDuel(stats,{id:'d'+seed+'x'+played.duels,result,abandoned:false,bot:true,rounds,day:today})};
    jornada('reto');
    for(let n=Math.min(me.tope.archive,times(me.archive,random));n>0;n--)archive();
    for(let n=me.duels?Math.min(me.tope.duels,times(me.duels,random)):0;n>0;n--)duel();
    // Las misiones del día que le quedan y puede recoger, si están a su alcance con lo que juega como mucho en un día.
    if(random()<me.chase){
      const left=(counts,room)=>[...missions(stats,today).filter(one=>one.scope==='day').map(one=>REAL[one.id]),...(plus?plusDailyIds(today).map(id=>PLUS_MISSIONS[id]):[])]
        .some(one=>counts[one.count]&&one.goal>(stats.day.c[one.count]||0)&&one.goal-(stats.day.c[one.count]||0)<=counts[one.count]*room);
      while(left({archive:1,answers:3},me.tope.archive-day.archive))archive();
      while(me.duels&&left({duels:1,wins:1},me.tope.duels-day.duels))duel();
    }
    // Recoge todo lo que ha completado, como lib/comunidad.mjs: cada misión da sus puntos y el conjunto entero, algo más.
    for(const [scope,name,one,set] of [['day','misiones del día',PP.day,PP.daySet],['week','misiones de la semana',PP.week,PP.weekSet]]){
      let got=0;for(const mission of missions(stats,today))if(mission.scope===scope&&claim(stats,mission.id,today)){got++;add(name,passGain(stats,one,today))}
      if(got&&missions(stats,today).filter(mission=>mission.scope===scope).every(mission=>mission.claimed))add(name,passGain(stats,set,today));
    }
    if(plus)for(const [scope,ids] of [['day',plusDailyIds(today)],['week',plusWeeklyIds(today)]])for(const id of ids){
      const got=claimPlusMission(stats,id,{today,plus});if(got){plusDone[scope]++;add('misiones Plus',got.pp)}
    }
    const keep=reward=>prizes[index].push({coins:reward.kind==='coins'?reward.amount:reward.coins,chest:reward.kind==='chest'?reward.type:reward.chest,...(reward.kind==='item'?{keys:reward.keys,repeat:reward.repeat}:{})});
    for(const chain of chainsOf(season))for(let got;(got=claimChain(stats,chain.id,{today,plus}));){
      add('hitos '+(chain.track==='plus'?'Plus':'gratis'),got.pp);keep(got);if(got.step===chain.goals.length)chains[chain.id]=index+1;
    }
    for(const one of claimables(stats.pass,plus))keep(passClaim(stats.pass,one.level,one.track,{plus}));
    level=passLevel(stats.pass.pp,season);if(level>=PASS.levels)top??=index+1;
  });
  return {top,level,pp:stats?.pass?.pp||0,points,chains,prizes,played,plusDone};
}

// Muchos jugadores del mismo ritmo. Los días son días de la temporada (el 1 es el primero); null = no llega.
export function averagePass({season,ritmo,plus,players=200,duelos}){
  const runs=Array.from({length:players},(_,seed)=>simulatePass({season,ritmo,plus,seed:seed+1,duelos})),days=datesOf(season).length;
  const at=(list,q)=>{const value=[...list].sort((a,b)=>a-b)[Math.min(list.length-1,Math.ceil(q*list.length)-1)];return Number.isFinite(value)?value:null},mean=pick=>runs.reduce((sum,run)=>sum+pick(run),0)/players;
  const tops=runs.map(run=>run.top??Infinity),pp=mean(run=>run.pp),coins=run=>run.prizes.flat().reduce((sum,prize)=>sum+(prize.coins||0),0);
  return {dias:days,jugadores:players,llegan:tops.filter(Number.isFinite).length/players,dia:at(tops,.5),peor10:at(tops,.9),nivel:at(runs.map(run=>run.level),.5),nivelPeor10:at(runs.map(run=>run.level),.1),puntos:Math.round(pp),
    origen:Object.fromEntries([...new Set(runs.flatMap(run=>Object.keys(run.points)))].map(name=>[name,mean(run=>run.points[name]||0)/pp])),
    hitos:Object.fromEntries(chainsOf(season).filter(chain=>chain.track==='free'||plus).map(chain=>{const ends=runs.map(run=>run.chains[chain.id]??Infinity);return [chain.id,{acaban:ends.filter(Number.isFinite).length/players,dia:at(ends,.5),peor10:at(ends,.9)}]})),
    jugado:Object.fromEntries(Object.keys(runs[0].played).map(name=>[name,mean(run=>run.played[name])])),faradiosDirectos:mean(coins),
    misionesPlus:{day:mean(run=>run.plusDone.day),week:mean(run=>run.plusDone.week)}};
}

async function mainPass([id='t2',ritmo,plan,players=200]){
  const season=seasonOf(id),duelos=await botDuels();
  if(ritmo){console.log(JSON.stringify(averagePass({season,ritmo:RITMOS[ritmo],plus:plan==='plus',players:Number(players),duelos}),null,1));return}
  const pct=n=>Math.round(n*100)+' %';
  console.log(`Temporada ${season.n}, contra Faraday-bot: gana ${pct(duelos.filter(one=>one.result==='win').length/duelos.length)} de ${duelos.length} duelos`);
  console.table(Object.fromEntries(Object.values(RITMOS).flatMap(one=>[false,true].map(plus=>{
    const r=averagePass({season,ritmo:one,plus,players:Number(players),duelos});
    return [one.name+(plus?' (Plus)':''),{'llega al 30':r.dia?'día '+r.dia:'no','peor 10 %':r.peor10?'día '+r.peor10:'no',llegan:pct(r.llegan),nivel:r.nivel,'nivel, peor 10 %':r.nivelPeor10,...Object.fromEntries(Object.entries(r.origen).map(([name,share])=>[name,pct(share)])),'hitos que acaba (la mitad o más)':Object.entries(r.hitos).filter(([,hito])=>hito.dia).map(([name,hito])=>`${name} (${hito.dia})`).join(', ')}];
  }))));
}

if(import.meta.url===pathToFileURL(process.argv[1]||'').href&&process.argv[2]==='pase')await mainPass(process.argv.slice(3));
else if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
  const days=Number(process.argv[2])||180,players=Number(process.argv[3])||200,int=n=>Math.round(n).toLocaleString('es-ES'),pct=n=>Math.round(n*100)+' %';
  for(const season of SEASONS){console.log(`== Pase de batalla, temporada ${season.n}: lo que da (no entra en la simulación) ==`);console.table(passValue(season))}
  for(const rules of [HOY,PROPUESTA]){
    console.log(`\n== ${rules.name}: ${days} días, ${players} jugadores por perfil ==`);
    console.table(Object.fromEntries(Object.values(PERFILES).map(profile=>{
      const r=average({rules,profile,days,players});
      return [profile.name,{'≈ emitidos/día':int(r.perDay),'piezas de cofre gratis/día (≈)':int(r.itemsPerDay),'peso de la moneda':pct(r.coinShare),'gastado/emitido':pct(r.sinkRatio),
        'gastado/emitido (últimos 60 d)':pct(r.lateRatio),'saldo final':int(r.balance),'nivel':int(r.level),'catálogo':pct(r.owned),'lo completan':pct(r.completed)+(r.completeDay?` (día ${int(r.completeDay)})`:'')}];
    })));
    const r=average({rules,profile:PERFILES.diario,days,players});
    console.log('Jugador diario, faradios emitidos por concepto:',Object.fromEntries(Object.entries(r.emitted).map(([k,v])=>[k,int(v)])));
    console.log('Jugador diario, faradios gastados por concepto:',Object.fromEntries(Object.entries(r.spent).map(([k,v])=>[k,int(v)])));
  }
}
