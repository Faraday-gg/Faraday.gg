// Prueba el pase de batalla de misiones (lib/pase.mjs, decisión 0133): la tabla de premios, las cuentas de puntos, las
// misiones Plus, los hitos y, a través de la API, que se cuentan, se pagan una sola vez y que Plus abre la pista prémium.
// Reloj controlado y cuenta falsa; sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {randomUUID,createHash} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {memoryDuels} from '../lib/duelos.mjs';
import {roll,addAnswer,addDay,addDuel,dailyIds} from '../lib/misiones.mjs';
import {PASS,PP,PLUS_MISSIONS,CHAINS,CHAIN_REWARDS,SEASONS,seasonAt,passLevel,rewardOf,plusDailyIds,plusWeeklyIds,passBox,passBump,passGain,
  claimPlusMission,claimChain,claimable,claimables,passClaim,passView,settle} from '../lib/pase.mjs';
import {Chests} from '../lib/cofres.mjs';
import {PIECES,NOT_DRAWN,EDITIONS,recycleValue} from '../lib/catalogo.mjs';
import {PROHIBIDAS} from '../scripts/ios/textos.mjs';
import {MARCAS} from '../dist/avatar-logos.js';
import {getDay} from '../content-engine.mjs';

// 1. La temporada y su tabla de premios.
const [season]=SEASONS;
assert.equal(season.rewards.length,PASS.levels);
assert.equal(seasonAt('2026-11-30'),null);assert.equal(seasonAt('2026-12-01').id,'t1');assert.equal(seasonAt('2027-01-31').id,'t1');assert.equal(seasonAt('2027-02-01'),null);
assert.deepEqual([0,119,120,239,120*29,120*29+5000].map(passLevel),[1,1,2,2,30,30]);
{
  const totals={free:{coins:0,chests:0,items:0},plus:{coins:0,chests:0,items:0}};
  for(const [index,row] of season.rewards.entries())for(const [slot,track] of ['free','plus'].entries()){
    const reward=row[slot];if(!reward)continue;
    assert.equal(rewardOf(season,index+1,track),reward);
    if(reward.kind==='coins'){assert.ok(Number.isInteger(reward.amount)&&reward.amount>0);totals[track].coins+=reward.amount}
    else if(reward.kind==='chest'){assert.ok(Chests&&Object.hasOwn(Chests.CHESTS,reward.type),'Cofre desconocido: '+reward.type);totals[track].chests++}
    else if(reward.kind==='item'){
      assert.equal(reward.keys.length,2,'Una pieza para cada cuerpo');
      for(const key of reward.keys)assert.ok(PIECES.has(key),'La pieza no está en el catálogo: '+key);
      assert.deepEqual(reward.keys.map(key=>PIECES.get(key).body).sort(),['hombre','mujer']);totals[track].items++;
    }else assert.fail('Premio desconocido '+reward.kind);
  }
  // La pista prémium da más que la gratuita, pero la gratuita da de verdad.
  assert.ok(totals.free.coins>=400&&totals.free.chests>=6&&totals.free.items>=2,JSON.stringify(totals));
  assert.ok(totals.plus.coins>totals.free.coins&&totals.plus.chests===0&&totals.plus.items>totals.free.items,JSON.stringify(totals));
  // Quien paga ve lo que recibe (decisión 0163): en la pista Plus, ni un cofre; piezas de la tienda, sin repetir.
  assert.deepEqual([totals.plus.coins,totals.plus.items],[1510,14],'Los totales de las decisiones 0133 y 0163');
  const pieces=[...season.rewards.flat(),...CHAINS.map(chain=>chain.last)].filter(reward=>reward?.kind==='item'),keys=pieces.flatMap(reward=>reward.keys);
  assert.equal(new Set(keys).size,keys.length,'Ninguna pieza se repite en el pase');
  const collection=new Set([...EDITIONS.values()].flatMap(edition=>edition.keys));
  for(const reward of pieces){
    assert.ok(reward.keys.every(key=>PIECES.has(key)&&!NOT_DRAWN.has(key)&&!collection.has(key)),'Pieza que no se puede dar: '+reward.id);
    assert.deepEqual(reward.keys.map(key=>PIECES.get(key).body).sort(),['hombre','mujer']);
    assert.equal(PIECES.get(reward.keys[0]).price,PIECES.get(reward.keys[1]).price);assert.equal(reward.repeat,recycleValue(PIECES.get(reward.id).price));assert.ok(reward.repeat>0);
  }
  // Ni marcas ni logotipos ajenos en lo que da el pase (decisiones 0163 y 0165), en ninguna temporada.
  const page={};page.window=page;vm.runInNewContext(fs.readFileSync(new URL('../dist/avatar.js',import.meta.url),'utf8'),page);
  const BRANDS=PROHIBIDAS.filter(([group])=>/ ajen[oa]s$/.test(group)).map(([,pattern])=>pattern);
  const branded=({name,set={}})=>BRANDS.some(pattern=>pattern.test(name))||[set.print?.[0]==='@'&&set.print.slice(1).split('/')[0],set.hatBrand,set.bottomLogo,set.shoesLogo].some(brand=>brand&&!MARCAS.includes(brand));
  assert.ok([{name:'Gorra plana Jordan'},{name:'Zapatillas New Balance 574'},{name:'Camiseta blanca',set:{print:'@nike'}},{name:'Gorro',set:{hatBrand:'tnf'}},{name:'Pantalón',set:{bottomLogo:'adidas'}},{name:'Bota',set:{shoesLogo:'martens'}}].every(branded),'La comprobación reconoce las marcas ajenas');
  assert.ok(['hat:plana-jordan','bottom:cha-adidas','shoes:nb-574','top:plu-tnf-negro','glasses:aviador'].every(key=>!branded(page.Avatar.find(...key.split(':')))),'Y deja pasar las de la casa');
  for(const key of [...SEASONS.flatMap(one=>one.rewards.flat()),...CHAINS.map(chain=>chain.last)].flatMap(reward=>reward?.keys||[]))assert.ok(!branded(page.Avatar.find(...key.split(':'))),'Premio del pase con marca: '+key);
  const plusPieces=season.rewards.map(row=>row[1]).filter(reward=>reward.kind==='item');
  assert.ok(plusPieces.slice(0,-1).every(reward=>PIECES.get(reward.id).price<PIECES.get(plusPieces.at(-1).id).price),'La del nivel 30 es la mejor');
  assert.ok(season.rewards[0][0]&&season.rewards[0][1],'El nivel 1 da premio en las dos pistas');
}
// Los hitos tienen cinco pasos crecientes y una recompensa por paso; los de Plus dan más.
for(const chain of CHAINS){
  assert.equal(chain.goals.length,5);assert.deepEqual(chain.goals,[...chain.goals].sort((a,b)=>a-b));assert.equal(new Set(chain.goals).size,5);
  assert.match(chain.text(chain.goals[0]),/\d/);
}
for(const chain of CHAINS)assert.equal(chain.last?.kind,chain.track==='plus'?'item':undefined,'Cada hito Plus acaba en una pieza');
for(const track of ['free','plus'])for(const [index,step] of CHAIN_REWARDS[track].entries()){assert.ok(step.pp>0&&(step.coins>0||step.chest||(track==='plus'&&index===4)));if(track==='plus')assert.ok(!step.chest,'Ni un cofre en Plus');if(step.chest)assert.ok(Object.hasOwn(Chests.CHESTS,step.chest))}
assert.ok(CHAIN_REWARDS.plus.every((step,index)=>step.pp>CHAIN_REWARDS.free[index].pp));
// Las misiones Plus usan contadores que existen en lib/misiones.mjs.
{
  const s=roll(null,'2026-12-01');addAnswer(s,{question:'q',factor:1});addDay(s,'reto');addDay(s,'archivo');addDuel(s,{id:'d',result:'win',abandoned:false,bot:false,rounds:3});
  for(const counter of new Set([...Object.values(PLUS_MISSIONS),...CHAINS].map(one=>one.count)))assert.ok(s.pass.c[counter]>0,'Contador que no existe: '+counter);
}

// 2. Cuentas, sin almacén.
{
  const today='2026-12-01',s=roll(null,today);
  assert.equal(s.pass.s,'t1');assert.equal(s.pass.pp,0);assert.deepEqual([s.pass.d.k,s.pass.w.k],['2026-12-01','2026-11-30']);
  addAnswer(s,{question:'a',factor:1});addAnswer(s,{question:'b',factor:1.5});addAnswer(s,{question:'c',factor:9});
  assert.deepEqual(s.pass.c,{answers:3,near2:2,near125:1});assert.deepEqual(s.pass.d.c,s.pass.c);assert.deepEqual(s.pass.w.c,s.pass.c);
  // Al día siguiente el día empieza de cero; la semana y la temporada siguen. El lunes, la semana también.
  roll(s,'2026-12-02');assert.deepEqual(s.pass.d.c,{});assert.equal(s.pass.w.c.answers,3);assert.equal(s.pass.c.answers,3);
  roll(s,'2026-12-07');assert.deepEqual(s.pass.w.c,{});assert.equal(s.pass.c.answers,3);
  // Fuera de temporada no se cuenta nada y no se pierde lo que había.
  assert.equal(passBox(s,'2027-02-01'),null);assert.equal(s.pass.c.answers,3);assert.equal(passGain(s,50,'2027-02-01'),0);assert.equal(s.pass.pp,0);
  assert.equal(passGain(s,50,'2026-12-07'),50);assert.equal(s.pass.pp,50);assert.equal(passGain(s,0,'2026-12-07'),0);

  // Misiones Plus: salen de la fecha, son dos al día y dos a la semana, y solo se recogen con Plus.
  const day='2026-12-07',t=roll(null,day);
  const daily=plusDailyIds(day),weekly=plusWeeklyIds(day);
  assert.equal(daily.length,2);assert.equal(weekly.length,2);assert.deepEqual(plusWeeklyIds('2026-12-13'),plusWeeklyIds('2026-12-07'),'La misma semana');
  assert.ok(Array.from({length:30},(_,n)=>plusDailyIds(new Date(Date.parse('2026-12-01T12:00:00Z')+n*86400000).toISOString().slice(0,10)).join()).some(ids=>ids!==daily.join()),'Cambian de un día a otro');
  const [first]=daily,need=PLUS_MISSIONS[first];
  assert.equal(claimPlusMission(t,first,{today:day,plus:true}),null,'Sin completar');
  passBump(t,need.count,need.goal);
  assert.equal(claimPlusMission(t,first,{today:day,plus:false}),null,'Sin Plus no se recoge');
  const got=claimPlusMission(t,first,{today:day,plus:true});
  assert.deepEqual(got,{pp:need.pp,coins:need.coins,ref:day+':'+first});assert.equal(t.pass.pp,need.pp);
  assert.equal(claimPlusMission(t,first,{today:day,plus:true}),null,'Una vez');
  assert.equal(claimPlusMission(t,'p-no-existe',{today:day,plus:true}),null);assert.equal(claimPlusMission(t,'reto-hoy',{today:day,plus:true}),null);
  const [week]=weekly;passBump(t,PLUS_MISSIONS[week].count,PLUS_MISSIONS[week].goal);
  assert.equal(claimPlusMission(t,week,{today:day,plus:true}).ref,'2026-12-07:'+week);

  // Hitos: se avanza por toda la temporada, un paso cada vez, y el siguiente se desbloquea al recoger el anterior.
  const u=roll(null,'2026-12-01'),franco=CHAINS.find(one=>one.id==='francotirador'),campeon=CHAINS.find(one=>one.id==='campeon');
  assert.equal(claimChain(u,'francotirador',{today:'2026-12-01',plus:false}),null,'Sin avance');
  passBump(u,'near125',franco.goals[0]);
  assert.deepEqual(claimChain(u,'francotirador',{today:'2026-12-01',plus:false}),{...CHAIN_REWARDS.free[0],ref:'t1:francotirador:1',step:1});
  assert.equal(claimChain(u,'francotirador',{today:'2026-12-01',plus:false}),null,'El paso 2 aún no está');
  passBump(u,'near125',franco.goals[1]-franco.goals[0]-1);assert.equal(claimChain(u,'francotirador',{today:'2026-12-02',plus:false}),null,'Falta uno');
  roll(u,'2026-12-09');passBump(u,'near125',1);// otra semana: los contadores de la temporada siguen
  assert.equal(claimChain(u,'francotirador',{today:'2026-12-09',plus:false}).step,2);
  assert.equal(u.pass.pp,CHAIN_REWARDS.free[0].pp+CHAIN_REWARDS.free[1].pp);
  passBump(u,'wins',campeon.goals[0]);
  assert.equal(claimChain(u,'campeon',{today:'2026-12-09',plus:false}),null,'Un hito Plus pide Plus');
  assert.equal(claimChain(u,'campeon',{today:'2026-12-09',plus:true}).step,1);
  // Los cinco pasos y se acaba.
  const v=roll(null,'2026-12-01');
  for(const [index,goal] of franco.goals.entries()){passBump(v,'near125',goal-(franco.goals[index-1]||0));assert.equal(claimChain(v,'francotirador',{today:'2026-12-01',plus:false}).step,index+1)}
  assert.equal(claimChain(v,'francotirador',{today:'2026-12-01',plus:false}),null,'Completo');
  assert.equal(passView(v,{today:'2026-12-01'}).chains.find(one=>one.id==='francotirador').complete,true);

  // Premios de nivel: hace falta el nivel, una vez, y la prémium pide Plus; lo que esperaba se recoge de golpe al contratar.
  const w=roll(null,'2026-12-01');w.pass.pp=PASS.step*4;// nivel 5
  assert.equal(passLevel(w.pass.pp),5);
  assert.equal(claimable(w.pass,6,'free',false),false,'Nivel no alcanzado');assert.equal(claimable(w.pass,4,'free',false),false,'El nivel 4 de la gratuita no da nada');
  assert.equal(claimable(w.pass,1,'plus',false),false);assert.equal(claimable(w.pass,1,'plus',true),true);
  const free=claimables(w.pass,false),all=claimables(w.pass,true);
  assert.deepEqual(free.map(one=>one.track),['free','free','free','free'],'Niveles 1, 2, 3 y 5 de la gratuita');assert.equal(all.length,free.length+5);
  assert.equal(passClaim(w.pass,1,'free',{plus:false}).ref,'t1:free:1');assert.equal(passClaim(w.pass,1,'free',{plus:false}),null,'Una vez');
  assert.equal(passClaim(w.pass,1,'plus',{plus:false}),null);
  const before=passView(w,{today:'2026-12-01',plus:false});assert.equal(before.waiting,5);assert.equal(before.ready,3);assert.equal(before.track[0].free.state,'claimed');assert.equal(before.track[0].plus.state,'waiting');
  const after=passView(w,{today:'2026-12-01',plus:true});assert.equal(after.waiting,0);assert.equal(after.ready,3+5);assert.equal(after.track[5].free?.state??after.track[5].plus.state,'locked');
  // Sin cuenta se ve la temporada entera, sin avance.
  const none=passView(null,{today:'2026-12-01'});assert.deepEqual([none.account,none.level,none.pp,none.ready],[false,1,0,0]);assert.equal(none.track.length,30);assert.equal(none.chains.length,CHAINS.length);
  assert.equal(passView({},{today:'2026-11-01'}).season,null);
  // Una temporada desconocida no se guarda como anterior, y la nueva empieza de cero.
  const x=roll(null,'2026-12-01');x.pass.pp=PASS.step*2;x.pass.s='t0';
  assert.equal(passBox(x,'2026-12-01').id,'t1');assert.equal(x.pass.pp,0);assert.ok(!x.passOld);
}

// Un premio que era un cofre: quien ya lo recogió lo sigue viendo como cofre; quien no, ve la pieza.
{
  const s=roll(null,'2026-12-01');s.pass.pp=PASS.step*4;s.pass.plus=[3];
  const old=passView(s,{today:'2026-12-01',plus:true}).track;
  assert.deepEqual(old[2].plus,{kind:'chest',type:'iman',state:'claimed'});assert.equal(old[6].plus.kind,'item');assert.ok(!('was' in old[6].plus));
  // Lo decidido la primera vez manda, aunque la pieza ya esté en el armario; y sobrevive a guardar y leer.
  const reward={...rewardOf(season,7,'plus'),ref:'t1:plus:7'},[his,hers]=reward.keys;
  assert.equal(settle(s.pass,reward,new Set([his])).repeated,undefined,'Con una de las dos, llega la que falta');
  roll(s,'2026-12-02');assert.equal(settle(s.pass,reward,new Set([his,hers])).repeated,undefined);
  const other={gave:{}};assert.equal(settle(other,reward,new Set([his,hers])).repeated,reward.repeat);assert.equal(settle(other,reward,new Set()).repeated,reward.repeat);
}

// 3. Por la API.
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-pase-'));
const at=date=>Date.parse(date+'T09:00:00Z');
let clock=at('2026-12-01');
const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const duels=memoryDuels(),hashOf=player=>createHash('sha256').update(player).digest('hex');
const store={...fileStore(path.join(directory,'answers.json')),duels};
const api=createApi({playedDays:async()=>200,store,persistDays:false,now:()=>clock,auth,log:()=>{}});
async function post(route,body,player){
  const headers={'Content-Type':'application/json'};if(player)headers.cookie='faraday_sesion='+player;
  const response=await api.handle(new Request('http://casi.test/api/'+route,{method:'POST',headers,body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
const progress=(action,player,extra={})=>post('progreso',{action,...extra},player);
const coinsOf=async player=>(await progress('leer',player)).data.coins;
async function play(player,date,factor=1,count=3){for(const question of getDay(date,{persist:false}).questions.slice(0,count))assert.equal((await post('answers',{question:question.id,player,guess:question.answer*factor})).status,200)}
// Pone los puntos del pase de un jugador, como si los hubiera ganado.
async function setPoints(player,pp){
  const hash=hashOf(player),row=await store.community.stats(hash);
  row.stats.pass.pp=pp;assert.ok(await store.community.saveStats(hash,row.xp,row.stats,row.version));
}
try{
  const luis=randomUUID(),ana=randomUUID();
  // Sin cuenta se ve la temporada, pero no se recoge nada.
  let r=await progress('pase',null);assert.equal(r.status,200);assert.equal(r.data.account,false);assert.equal(r.data.season.name,'Pioneros de la ciencia');assert.equal(r.data.track.length,30);
  for(const action of ['pase-mision','pase-hito','pase-recoger'])assert.equal((await progress(action,null,{id:'x',all:true})).status,401);
  await progress('guardar',luis,{state:{v:1,xp:0},delta:0});await progress('guardar',ana,{state:{v:1,xp:0},delta:0});
  r=await progress('pase',luis);assert.equal(r.status,200);
  assert.deepEqual([r.data.account,r.data.plus,r.data.level,r.data.pp,r.data.ready,r.data.waiting],[true,false,1,0,1,1],'El nivel 1 ya tiene premio');
  assert.equal(r.data.missions.length,4);assert.ok(r.data.missions.every(m=>m.locked&&!m.done));assert.equal(r.data.chains.length,CHAINS.length);

  // Jugar suma a los hitos; recogerlos da puntos y faradios, una vez, y los de Plus piden Plus.
  await play(luis,'2026-12-01',1,3);
  r=await progress('pase',luis);
  const franco=r.data.chains.find(one=>one.id==='francotirador');assert.ok(franco.done&&franco.progress===3&&franco.step===0&&!franco.locked);
  assert.equal(r.data.chains.find(one=>one.id==='estimador').progress,3);
  assert.equal(r.data.chains.find(one=>one.id==='campeon').locked,true);
  const money=await coinsOf(luis);
  r=await progress('pase-hito',luis,{id:'francotirador'});
  assert.equal(r.status,200);assert.deepEqual(r.data.reward,{pp:20,coins:15,step:1});assert.equal(r.data.coins,money+15);assert.equal(r.data.pass.pp,20);
  assert.equal(r.data.pass.chains.find(one=>one.id==='francotirador').step,1);
  assert.equal((await progress('pase-hito',luis,{id:'francotirador'})).data.code,'incompleto','El paso 2 pide más');
  assert.equal((await progress('pase-hito',luis,{id:'campeon'})).data.code,'incompleto','Sin Plus');
  assert.equal((await progress('pase-hito',luis,{})).status,400);
  assert.equal((await progress('pase-mision',luis,{id:'p-doce'})).data.code,'incompleto','Sin completar y sin Plus');
  assert.equal(await coinsOf(luis),money+15);

  // Una misión de siempre da puntos del pase. El reto de hoy: 20 ≈ y 10 PP.
  assert.equal((await progress('premio',luis,{day:'2026-12-01'})).status,200);
  assert.equal((await progress('mision',luis,{id:'reto-hoy'})).status,200);
  assert.equal((await progress('pase',luis)).data.pp,20+PP.day);
  assert.ok(dailyIds('2026-12-01').includes('reto-hoy'));

  // Los premios de nivel: con 4 niveles de puntos, los de la gratuita; la prémium espera a Plus.
  await setPoints(luis,PASS.step*4);
  r=await progress('pase',luis);assert.deepEqual([r.data.level,r.data.ready,r.data.waiting],[5,4,5]);
  assert.equal((await progress('pase-recoger',luis,{level:1,track:'plus'})).data.code,'incompleto','Sin Plus');
  assert.equal((await progress('pase-recoger',luis,{level:6,track:'free'})).data.code,'incompleto','Nivel no alcanzado');
  assert.equal((await progress('pase-recoger',luis,{level:'x',track:'free'})).status,400);assert.equal((await progress('pase-recoger',luis,{level:1,track:'oro'})).status,400);
  const before=await coinsOf(luis);
  r=await progress('pase-recoger',luis,{all:true});assert.equal(r.status,200);
  const coinsWon=r.data.rewards.filter(one=>one.kind==='coins').reduce((sum,one)=>sum+one.amount,0);
  assert.deepEqual(r.data.rewards.map(one=>one.level),[1,2,3,5]);assert.ok(r.data.rewards.every(one=>one.track==='free'&&!('ref' in one)));
  assert.equal(r.data.coins,before+coinsWon);assert.equal(await coinsOf(luis),before+coinsWon);
  assert.equal(r.data.pass.ready,0);assert.equal(r.data.pass.waiting,5,'Lo prémium sigue esperando');assert.ok(r.data.chests.chispa>=1&&r.data.chests.iman>=1,'Los cofres llegan al inventario');
  assert.equal((await progress('pase-recoger',luis,{all:true})).data.code,'incompleto','Una sola vez');
  assert.equal(await coinsOf(luis),before+coinsWon);
  const ledger=(await progress('movimientos',luis)).data.moves.filter(move=>move.reason==='pase');
  assert.deepEqual(ledger.filter(move=>move.ref.startsWith('t1:francotirador')).map(move=>[move.ref,move.amount]),[['t1:francotirador:1',15]],'El hito lleva su paso como referencia');
  const levels=ledger.filter(move=>/^t1:free:\d+$/.test(move.ref));
  assert.equal(levels.length,r.data.rewards.filter(one=>one.kind==='coins').length);assert.ok(levels.every(move=>move.amount>0),'Cada premio de faradios lleva su referencia');

  // Con Plus: las misiones y los hitos Plus se recogen y la pista prémium se abre de golpe.
  await store.community.setSubscription(hashOf(ana),clock+30*86400000,'manual');
  await play(ana,'2026-12-01',1,3);
  r=await progress('pase',ana);assert.equal(r.data.plus,true);assert.ok(r.data.missions.every(m=>!m.locked));
  await setPoints(ana,PASS.step*29);
  r=await progress('pase',ana);assert.deepEqual([r.data.level,r.data.waiting],[30,0]);
  const owned=async()=>new Set((await post('progreso',{action:'inventario'},ana)).data.items.map(one=>one.item));
  const startCoins=await coinsOf(ana);
  r=await progress('pase-recoger',ana,{all:true});assert.equal(r.status,200);
  const total={free:0,plus:0};for(const one of r.data.rewards)if(one.kind==='coins')total[one.track]+=one.amount;
  assert.equal(r.data.rewards.length,season.rewards.flat().filter(Boolean).length,'Los 30 niveles de las dos pistas');
  assert.ok(total.plus>total.free);assert.equal(await coinsOf(ana),startCoins+total.free+total.plus);
  const have=await owned();
  for(const reward of season.rewards.flat().filter(one=>one?.kind==='item'))for(const key of reward.keys)assert.ok(have.has(key),'Falta la pieza '+key);
  assert.equal((await progress('pase',ana)).data.ready,0);
  // Los hitos de Plus, para Plus.
  await store.community.setSubscription(hashOf(luis),clock+30*86400000,'manual');
  assert.equal((await progress('pase-hito',luis,{id:'campeon'})).data.code,'incompleto','Aún sin avance');


  // Una pieza que ya se tiene da faradios, una sola vez (decisión 0163), aunque se pida a la vez o se corte a medias.
  const plusLevel=level=>rewardOf(season,level,'plus'),itemsOf=async player=>(await store.community.items(hashOf(player))).map(one=>one.item);
  const newcomer=async(level=30)=>{const player=randomUUID();await progress('guardar',player,{state:{v:1,xp:0},delta:0});await progress('pase',player);await setPoints(player,PASS.step*(level-1));await store.community.setSubscription(hashOf(player),clock+30*86400000,'manual');return player};
  const passMoves=async player=>(await progress('movimientos',player)).data.moves.filter(move=>move.reason==='pase');
  {
    const eva=await newcomer(),reward=plusLevel(3);await store.community.addItems(hashOf(eva),reward.keys,'compra');
    const from=await coinsOf(eva),answers=await Promise.all([1,2,3].map(()=>progress('pase-recoger',eva,{level:3,track:'plus'})));
    assert.equal(answers.filter(one=>one.status===200).length,1);assert.equal(answers.find(one=>one.status===200).data.rewards[0].repeated,reward.repeat);
    assert.equal(await coinsOf(eva),from+reward.repeat);assert.equal((await progress('pase-recoger',eva,{level:3,track:'plus'})).status,409);assert.equal(await coinsOf(eva),from+reward.repeat);
    assert.deepEqual((await passMoves(eva)).map(move=>[move.ref,move.amount]),[['t1:plus:3',reward.repeat]]);
    assert.equal((await progress('pase',eva)).data.track[2].plus.repeated,reward.repeat);
    // Con una sola de las dos llega la que falta, sin faradios.
    const half=plusLevel(7);await store.community.addItems(hashOf(eva),[half.keys[0]],'compra');
    r=await progress('pase-recoger',eva,{level:7,track:'plus'});assert.equal(r.data.rewards[0].repeated,undefined);assert.equal(await coinsOf(eva),from+reward.repeat);assert.ok((await itemsOf(eva)).includes(half.keys[1]));
  }
  {
    // El servidor se cae justo después de entregar la pieza: al repetirlo no cuenta como «ya la tenías».
    const leo=await newcomer(),reward=plusLevel(10),from=await coinsOf(leo),real=store.community.addItems;
    store.community.addItems=async(...given)=>{await real.apply(store.community,given);throw Error('caída')};
    let broken;try{broken=(await progress('pase-recoger',leo,{level:10,track:'plus'})).status}catch{broken=500}finally{store.community.addItems=real}
    assert.ok(broken>=500);assert.ok((await itemsOf(leo)).includes(reward.id));
    r=await progress('pase-recoger',leo,{level:10,track:'plus'});assert.equal(r.status,200);assert.equal(r.data.rewards[0].repeated,undefined);assert.equal(await coinsOf(leo),from);
    // Varias a la vez, sin tener ninguna pieza: ninguna petición paga faradios por la pieza que acaba de dar otra.
    const at15=await Promise.all([1,2,3].map(()=>progress('pase-recoger',leo,{level:15,track:'plus'})));assert.equal(at15.filter(one=>one.status===200).length,1);assert.equal(await coinsOf(leo),from);
  }
  {
    // El último paso de un hito Plus da su pieza o, si ya se tiene, faradios.
    const champion=CHAINS.find(one=>one.id==='campeon');
    for(const has of [false,true]){
      const player=await newcomer(1),hash=hashOf(player),row=await store.community.stats(hash);
      row.stats.pass.c.wins=champion.goals[4];row.stats.pass.chains.campeon=4;assert.ok(await store.community.saveStats(hash,row.xp,row.stats,row.version));
      if(has)await store.community.addItems(hash,champion.last.keys,'compra');
      assert.deepEqual((await progress('pase',player)).data.chains.find(one=>one.id==='campeon').reward,{pp:150,...champion.last});
      const from=await coinsOf(player);r=await progress('pase-hito',player,{id:'campeon'});
      assert.equal(r.status,200);assert.equal(r.data.reward.repeated,has?champion.last.repeat:undefined);assert.equal(await coinsOf(player),from+(has?champion.last.repeat:0));
      assert.ok(champion.last.keys.every(key=>PIECES.has(key)));const mine=await itemsOf(player);assert.ok(champion.last.keys.every(key=>mine.includes(key)));
      assert.equal((await progress('pase-hito',player,{id:'campeon'})).status,409);assert.equal(await coinsOf(player),from+(has?champion.last.repeat:0));
    }
  }

  // Fuera de temporada: se ve que no hay y no se recoge nada. La temporada vuelve a verse al día siguiente.
  clock=at('2027-02-02');
  assert.equal((await progress('pase',luis)).data.season,null);assert.equal((await progress('pase-recoger',luis,{all:true})).data.code,'sin-temporada');
  clock=at('2027-01-15');assert.equal((await progress('pase',luis)).data.season.id,'t1');assert.equal((await progress('pase',luis)).data.season.days,16);

  console.log('pase: OK');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
