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
import {PASS,PP,PLUS_MISSIONS,CHAINS,CHAIN_REWARDS,SEASONS,seasonAt,stepOf,chainsOf,passLevel,rewardOf,stepReward,plusDailyIds,plusWeeklyIds,passBox,passBump,passGain,
  claimPlusMission,claimChain,claimable,claimables,passClaim,passView,settle,oldPass,oldClaimables,claimAny} from '../lib/pase.mjs';
import {Chests} from '../lib/cofres.mjs';
import {PIECES,PASS_PIECES,giftOf,NOT_DRAWN,EDITIONS,recycleValue} from '../lib/catalogo.mjs';
import {PROHIBIDAS} from '../scripts/ios/textos.mjs';
import {MARCAS} from '../dist/avatar-logos.js';
import {getDay} from '../content-engine.mjs';

// 1. La temporada y su tabla de premios. Una pieza va en pareja, una por cuerpo; los gestos, los colores de pelo y las skins valen para los dos.
const bodies=reward=>/^(emote|costume|hairColor):/.test(reward.id)?[null]:['hombre','mujer'];
const [season,second]=SEASONS;
assert.equal(season.rewards.length,PASS.levels);
assert.equal(seasonAt('2026-11-30'),null);assert.equal(seasonAt('2026-12-01').id,'t1');assert.equal(seasonAt('2027-01-31').id,'t1');
assert.deepEqual([0,119,120,239,120*29,120*29+5000].map(passLevel),[1,1,2,2,30,30]);
{
  const totals={free:{coins:0,chests:0,items:0},plus:{coins:0,chests:0,items:0}};
  for(const [index,row] of season.rewards.entries())for(const [slot,track] of ['free','plus'].entries()){
    const reward=row[slot];if(!reward)continue;
    assert.equal(rewardOf(season,index+1,track),reward);
    if(reward.kind==='coins'){assert.equal(track,'free','Plus no da faradios');assert.ok(Number.isInteger(reward.amount)&&reward.amount>0);totals[track].coins+=reward.amount}
    else if(reward.kind==='chest'){assert.ok(Chests&&Object.hasOwn(Chests.CHESTS,reward.type),'Cofre desconocido: '+reward.type);totals[track].chests++}
    else if(reward.kind==='item'){
      for(const key of reward.keys)assert.ok(PIECES.has(key),'La pieza no está en el catálogo: '+key);
      assert.deepEqual(reward.keys.map(key=>PIECES.get(key).body),bodies(reward));totals[track].items++;
    }else assert.fail('Premio desconocido '+reward.kind);
  }
  // La pista prémium da más que la gratuita, pero la gratuita da de verdad.
  assert.ok(totals.free.coins>=400&&totals.free.chests>=6&&totals.free.items>=2,JSON.stringify(totals));
  assert.ok(totals.plus.coins===0&&totals.plus.chests===0&&totals.plus.items>totals.free.items,JSON.stringify(totals));
  // Quien paga ve lo que recibe (decisión 0163): en la pista Plus, una pieza de la tienda en cada nivel, sin repetir.
  assert.equal(totals.plus.items,30);
  // Los 16 niveles que daban faradios lo recuerdan (was), con lo que daban.
  assert.deepEqual(season.rewards.flatMap(([,plus],index)=>typeof plus.was==='number'?[[index+1,plus.was]]:[]),[[1,50],[2,40],[4,60],[5,80],[8,70],[9,80],[11,90],[12,70],[16,100],[17,80],[19,100],[21,120],[23,100],[25,150],[27,120],[28,200]]);
  const pieces=[...season.rewards.flat(),...CHAINS.map(chain=>chain.last)].filter(reward=>reward?.kind==='item'),keys=pieces.flatMap(reward=>reward.keys);
  assert.equal(new Set(keys).size,keys.length,'Ninguna pieza se repite en el pase');
  const collection=new Set([...EDITIONS.values()].flatMap(edition=>edition.keys));
  for(const reward of pieces){
    assert.ok(reward.keys.every(key=>PIECES.has(key)&&!NOT_DRAWN.has(key)&&!collection.has(key)),'Pieza que no se puede dar: '+reward.id);
    assert.deepEqual(reward.keys.map(key=>PIECES.get(key).body),bodies(reward));assert.equal(new Set(reward.keys.map(key=>PIECES.get(key).price)).size,1);assert.equal(reward.repeat,recycleValue(PIECES.get(reward.id).price));assert.ok(reward.repeat>0);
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
{
  // La temporada 1 no cambia: ni sus fechas, ni sus puntos por nivel, ni sus hitos.
  assert.deepEqual([season.id,season.from,season.to,stepOf(season),chainsOf(season)===CHAINS],['t1','2026-12-01','2027-01-31',120,true]);
  assert.deepEqual(CHAINS.map(chain=>[chain.id,...chain.goals]),[['estimador',20,60,150,300,600],['francotirador',3,10,25,50,100],['constante',3,7,14,28,45],['duelista',2,6,12,25,40],['campeon',1,4,10,20,35],['archivista',3,8,15,25,40],['afinado',10,30,80,160,300]]);
}
// La tabla con la que se publicó la temporada 1. Lo que ya se recogió con ella se ve igual, casilla a casilla, y ninguna pieza se cambia por otra.
const PUBLISHED=(()=>{
  const coins=amount=>({kind:'coins',amount}),chest=type=>({kind:'chest',type}),item=(...keys)=>({kind:'item',id:keys[0],keys}),was=(_,reward)=>reward;
  return [
      [coins(30),coins(50)],
      [chest('chispa'),coins(40)],
      [coins(30),was('iman',item('outfit:lab-probetas','outfit:mj-lab-matraz'))],
      [null,coins(60)],
      [chest('iman'),coins(80)],
      [coins(40),item('top:plu-menta','top:mj-plu-menta')],
      [null,was('rayo',item('hat:plana-jordan','hat:mj-plana-jordan'))],
      [chest('chispa'),coins(70)],
      [coins(40),coins(80)],
      [item('shoes:nb-574','shoes:mj-nb-530'),was('iman',item('bottom:cha-adidas','bottom:mj-mallas-adidas'))],
      [null,coins(90)],
      [chest('rayo'),coins(70)],
      [coins(50),was('rayo',item('glasses:aviador','glasses:mj-redondas'))],
      [null,item('shoes:nike-airmax','shoes:mj-nike-airmax')],
      [chest('iman'),was('dinamo',item('outfit:paseo-espacial','outfit:mj-comandante-luna'))],
      [coins(50),coins(100)],
      [null,coins(80)],
      [chest('chispa'),was('rayo',item('shoes:patines-linea','shoes:mj-patines-hielo'))],
      [coins(60),coins(100)],
      [chest('rayo'),item('shoes:jordan-1','shoes:mj-jordan-1')],
      [coins(60),coins(120)],
      [item('shoes:martens','shoes:mj-martens'),was('dinamo',item('neck:pectoral','neck:mj-zafiros'))],
      [null,coins(100)],
      [coins(70),was('tormenta',item('extra:capa-tormenta','extra:mj-capa-estrellas'))],
      [chest('rayo'),coins(150)],
      [coins(80),was('rayo',item('top:sud-tnf-oliva','top:mj-sud-tnf'))],
      [null,coins(120)],
      [chest('dinamo'),coins(200)],
      [coins(80),was('tormenta',item('top:plu-tnf-negro','top:mj-plu-tnf-negro'))],
      [chest('dinamo'),item('top:uni-oro','top:mj-uni-oro')]
  ];
})();
{
  for(const [index,row] of PUBLISHED.entries())for(const [slot,old] of row.entries()){
    const now=season.rewards[index][slot],place=`nivel ${index+1}, pista ${slot}`;
    if(!old)assert.equal(now,null,place);else if(old.kind==='item')assert.deepEqual(now.keys,old.keys,place);else if(slot)assert.equal(now.was,old.amount,place);else assert.deepEqual(now,old,place);
  }
  // Una cuenta que recogió los 53 premios: con cada pieza apuntada (gave) y los faradios sin apuntar, como lo dejaba el servidor de entonces.
  const s=roll(null,'2026-12-30'),all=PUBLISHED.flatMap((row,index)=>row.map((reward,slot)=>reward&&{reward,level:index+1,track:['free','plus'][slot]}).filter(Boolean));assert.equal(all.length,53);
  s.pass.pp=PASS.step*29;for(const {reward,level,track} of all){s.pass[track].push(level);if(reward.kind==='item')s.pass.gave[`t1:${track}:${level}`]=0}
  for(const plus of [true,false]){
    const view=passView(s,{today:'2026-12-30',plus});
    for(const {reward,level,track} of all){const {repeat,...cell}=view.track[level-1][track];assert.deepEqual(cell,{...reward,state:'claimed'},`${track} ${level}`)}
    assert.deepEqual([view.ready,view.waiting],[0,0]);
  }
  assert.equal(claimables(s.pass,true).length,0);
}
// La temporada 2: ocho semanas justas, de lunes a domingo, con su tabla y sus hitos.
{
  assert.deepEqual([second.id,second.n,second.name,second.from,second.to],['t2',2,'La feria del buen ojo','2027-02-01','2027-03-28']);
  assert.equal((Date.parse(second.to)-Date.parse(second.from))/86400000+1,56);assert.equal(new Date(second.from).getUTCDay(),1);
  // Cambio seguido, sin hueco: el 31-1 es la 1 y el 1-2 la 2. El 29-3 ya no hay ninguna.
  assert.deepEqual(['2027-01-31','2027-02-01','2027-03-28','2027-03-29'].map(day=>seasonAt(day)?.id??null),['t1','t2','t2',null]);
  assert.equal(second.rewards.length,PASS.levels);
  const sum=track=>second.rewards.map(row=>row[track]).reduce((all,one)=>({coins:all.coins+(one.amount||0),chests:all.chests+(one.kind==='chest'),items:all.items+(one.kind==='item'),worth:all.worth+(one.kind==='item'?giftOf(one.id).price:0)}),{coins:0,chests:0,items:0,worth:0});
  assert.deepEqual(sum(0),{coins:590,chests:9,items:4,worth:60+150+700+550});assert.deepEqual(sum(1),{coins:0,chests:0,items:30,worth:12770});
  assert.ok(second.rewards.every(row=>row.length===2&&row.every(Boolean)),'Todos los niveles dan algo en las dos pistas');
  for(const [free] of second.rewards)if(free.kind==='chest')assert.ok(Object.hasOwn(Chests.CHESTS,free.type));
  // Cada pieza existe, no se repite en el pase, y las de una misma casilla valen lo mismo: una por cuerpo o una para los dos.
  const pieces=[...second.rewards.flat(),...chainsOf(second).map(chain=>chain.last)].filter(reward=>reward?.kind==='item'),keys=pieces.flatMap(reward=>reward.keys),collection=new Set([...EDITIONS.values()].flatMap(edition=>edition.keys));
  assert.equal(new Set(keys).size,keys.length,'Ninguna pieza se repite');
  for(const reward of pieces){
    for(const key of reward.keys)assert.ok(giftOf(key)&&!NOT_DRAWN.has(key)&&!collection.has(key),'Pieza que no se puede dar: '+key);
    assert.deepEqual(reward.keys.map(key=>giftOf(key).body),bodies(reward));
    assert.equal(new Set(reward.keys.map(key=>giftOf(key).price)).size,1,'Misma casilla, mismo valor: '+reward.id);assert.equal(reward.repeat,recycleValue(giftOf(reward.id).price));assert.ok(reward.repeat>0);
  }
  // No repite ninguna de la temporada 1, y las seis nuevas están todas.
  const first=new Set([...season.rewards.flat(),...CHAINS.map(chain=>chain.last)].flatMap(reward=>reward?.keys||[]));assert.ok(keys.every(key=>!first.has(key)));
  for(const key of ['outfit:pregonero','outfit:mj-pregonera','extra:tarro-caramelos','extra:mj-globo-cesta','glasses:doble-diana','glasses:mj-doble-noria',...PASS_PIECES.keys()])assert.ok(keys.includes(key),'No la da la temporada 2: '+key);
  const plus=second.rewards.map(row=>row[1]).filter(one=>one.kind==='item').map(one=>giftOf(one.id).price);assert.ok(plus.slice(0,-1).every(price=>price<plus.at(-1)),'La del nivel 30 es la mejor');
  assert.ok(chainsOf(second).filter(chain=>['duels','wins'].includes(chain.count)).every(chain=>/Faraday-bot/.test(chain.text(2))),'Los de duelos dicen que el bot vale');
}
// Nada de Plus da faradios ni cofres, en ninguna temporada: ni los niveles, ni las misiones, ni los hitos. En su lugar, puntos y piezas.
for(const one of SEASONS){
  assert.ok(one.rewards.every(row=>row[1].kind==='item'),one.id);
  for(const chain of chainsOf(one))for(const index of chain.goals.keys()){const step=stepReward(chain,index),plus=chain.track==='plus';assert.ok(step.pp>0);assert.equal(!('coins' in step)&&!('chest' in step),plus,chain.id+' '+index);assert.equal(step.kind,plus&&index===4?'item':undefined)}
  const view=passView({},{today:one.from,plus:true});assert.ok(view.missions.length===4&&view.track.every(row=>row.plus.kind==='item'));
}
for(const [id,mission] of Object.entries(PLUS_MISSIONS))assert.ok(mission.pp>0&&!('coins' in mission)&&!('chest' in mission),id);
// Un premio no puede ser algo que la cuenta ya tenga de serie: ni gratis, ni que lo fuera (freeUntil), ni del aspecto de salida. Y la
// pista Plus de una temporada no repite nada de la otra.
{
  const page={};page.window=page;vm.runInNewContext(fs.readFileSync(new URL('../dist/avatar.js',import.meta.url),'utf8'),page);const {Avatar}=page;
  const start=new Set(['hombre','mujer'].flatMap(body=>Object.entries(Avatar.defaults(body)).map(([slot,id])=>slot+':'+id))),plus=[];
  for(const one of SEASONS){
    const last=chainsOf(one).map(chain=>chain.last);plus.push([...one.rewards.map(row=>row[1]),...last].flatMap(reward=>reward?.keys||[]));
    for(const key of [...one.rewards.flat(),...last].flatMap(reward=>reward?.keys||[])){const entry=Avatar.find(...key.split(':'));assert.ok((entry.price||entry.worth)>0&&!entry.freeUntil&&!start.has(key),one.id+': se puede tener ya sin que conste, '+key)}
  }
  assert.equal(new Set(plus.flat()).size,plus.flat().length,'La pista Plus de una temporada repite piezas de otra');
}
// Los hitos tienen cinco pasos crecientes y una recompensa por paso; los de Plus dan más.
for(const chain of SEASONS.flatMap(chainsOf)){
  assert.equal(chain.goals.length,5);assert.deepEqual(chain.goals,[...chain.goals].sort((a,b)=>a-b));assert.equal(new Set(chain.goals).size,5);
  assert.match(chain.text(chain.goals[0]),/\d/);
}
for(const chain of SEASONS.flatMap(chainsOf))assert.equal(chain.last?.kind,chain.track==='plus'?'item':undefined,'Cada hito Plus acaba en una pieza');
for(const track of ['free','plus'])for(const [index,step] of CHAIN_REWARDS[track].entries()){assert.ok(step.pp>0&&(step.coins>0||step.chest||track==='plus'));if(track==='plus')assert.ok(!step.chest,'Ni un cofre en Plus');if(step.chest)assert.ok(Object.hasOwn(Chests.CHESTS,step.chest))}
assert.ok(CHAIN_REWARDS.plus.every((step,index)=>step.pp>CHAIN_REWARDS.free[index].pp));
// Las misiones Plus usan contadores que existen en lib/misiones.mjs.
{
  const s=roll(null,'2026-12-01');addAnswer(s,{question:'q',factor:1});addDay(s,'reto');addDay(s,'archivo');addDuel(s,{id:'d',result:'win',abandoned:false,bot:false,rounds:3});
  for(const counter of new Set([...Object.values(PLUS_MISSIONS),...SEASONS.flatMap(chainsOf)].map(one=>one.count)))assert.ok(s.pass.c[counter]>0,'Contador que no existe: '+counter);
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
  assert.equal(passBox(s,'2027-03-29'),null);assert.equal(s.pass,null);assert.equal(passGain(s,50,'2027-03-29'),0);assert.equal(s.pass,null);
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
  assert.deepEqual(got,{pp:need.pp,ref:day+':'+first});assert.equal(t.pass.pp,need.pp);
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
  // Lo mismo con los faradios que daba el nivel 1: se ven como faradios, no como pieza, y no se vuelve a recoger.
  s.pass.plus=[1];const paid=passView(s,{today:'2026-12-01',plus:true}).track;assert.deepEqual(paid[0].plus,{kind:'coins',amount:50,state:'claimed'});assert.equal(passClaim(s.pass,1,'plus',{plus:true}),null);
  assert.deepEqual([paid[1].plus.kind,paid[1].plus.state,'was' in paid[1].plus],['item','ready',false]);s.pass.plus=[3];
  // Lo decidido la primera vez manda, aunque la pieza ya esté en el armario; y sobrevive a guardar y leer.
  const reward={...rewardOf(season,7,'plus'),ref:'t1:plus:7'},[his,hers]=reward.keys;
  assert.equal(settle(s.pass,reward,new Set([his])).repeated,undefined,'Con una de las dos, llega la que falta');
  roll(s,'2026-12-02');assert.equal(settle(s.pass,reward,new Set([his,hers])).repeated,undefined);
  const other={gave:{}};assert.equal(settle(other,reward,new Set([his,hers])).repeated,reward.repeat);assert.equal(settle(other,reward,new Set()).repeated,reward.repeat);
}

// De la 1 a la 2: cada pase se cuenta con los puntos por nivel y los hitos de SU temporada.
{
  const step=second.step;second.step=100;
  try{
    assert.deepEqual([passLevel(480),passLevel(480,season),passLevel(480,second)],[5,5,5]);assert.deepEqual([passLevel(500,season),passLevel(500,second)],[5,6]);
    const s=roll(null,'2027-01-30');s.pass.pp=500;passBump(s,'near125',3);assert.equal(claimChain(s,'francotirador',{today:'2027-01-30',plus:false}).step,1);const pp=s.pass.pp;
    // El 31 de enero sigue en la 1; al día siguiente ya es la 2, sin hueco.
    roll(s,'2027-01-31');assert.equal(s.pass.s,'t1');assert.equal(passView(s,{today:'2027-01-31'}).season.days,0);
    roll(s,'2027-02-01');
    assert.deepEqual([s.pass.s,s.pass.pp,Object.keys(s.pass.chains)],['t2',0,second.chains.map(chain=>chain.id)]);
    const old=oldPass(s,'t1');assert.deepEqual([s.passOld.length,old.pp,old.chains.francotirador],[1,pp,1],'El anterior conserva sus hitos');
    let view=passView(s,{today:'2027-02-01'});assert.equal(view.previous.pending,4,'Con 120 por nivel sigue en el 5: niveles 1, 2, 3 y 5');assert.equal(passView(s,{today:'2027-02-01',plus:true}).previous.pending,9);
    assert.equal(claimable(old,6,'plus',true),false,'Con los 100 de la 2 parecería alcanzado');
    assert.equal(claimChain(s,'francotirador',{today:'2027-02-01',plus:true}),null,'pase-hito es solo de la temporada en curso');
    s.pass.pp=250;view=passView(s,{today:'2027-02-01'});assert.deepEqual([view.step,view.level,view.into,view.chains.length],[100,3,50,7]);
    passBump(s,'answers',15);assert.equal(claimChain(s,'buen-ojo',{today:'2027-02-01',plus:false}).ref,'t2:buen-ojo:1');
    // Al acabar la 2, sin otra empezada, no suma ni cuenta, y lo ganado en las dos sigue ahí: primero lo más antiguo.
    roll(s,'2027-03-29');assert.equal(s.pass,null);const t2=structuredClone(oldPass(s,'t2'));assert.deepEqual(s.passOld.map(one=>one.s),['t1','t2']);
    assert.equal(passGain(s,50,'2027-03-29'),0);addAnswer(s,{question:'tarde',factor:1});addDay(s,'reto','2027-03-28');addDay(s,'archivo');addDuel(s,{id:'tarde',result:'win',bot:true,rounds:3});
    assert.deepEqual(oldPass(s,'t2'),t2,'Jugar después no cumple hitos');
    assert.deepEqual(passView(s,{today:'2027-03-29'}),{season:null,account:true,previous:{names:[season.name,second.name],pending:4+3,free:4+3}});
  }finally{second.step=step}
}

// Lo ganado y sin recoger de una temporada acabada: niveles e hitos cumplidos a tiempo. Los puntos de esos hitos ya no suben el nivel.
{
  const s=roll(null,'2027-01-31');s.pass.pp=PASS.step-1;passBump(s,'near125',CHAINS[1].goals[4]);passBump(s,'answers',CHAINS[0].goals[0]-1);passBump(s,'wins',CHAINS[4].goals[4]);
  roll(s,'2027-02-01');const old=oldPass(s,'t1');
  assert.deepEqual([oldClaimables(old,false).length,oldClaimables(old,true).length],[1+5,1+5+1+1],'Nivel 1, los cinco pasos y, con Plus, su nivel 1 y la pieza del hito');
  const got=oldClaimables(old,true).map(one=>claimAny(old,one,{plus:true}));
  assert.deepEqual(got.filter(one=>one.chain==='francotirador').map(one=>[one.ref,one.kind,one.amount||one.type]),[1,2,3,4,5].map(step=>['t1:francotirador:'+step,...(step<5?['coins',CHAIN_REWARDS.free[step-1].coins]:['chest','rayo'])]));
  assert.deepEqual(got.at(-1),{chain:'campeon',name:'Campeón',step:5,track:'plus',ref:'t1:campeon:5',...CHAINS[4].last});
  assert.equal(old.pp,PASS.step-1);assert.equal(oldClaimables(old,true).length,0);assert.equal(claimAny(old,{chain:'estimador'},{plus:true}),null,'Le faltaba una respuesta');
  // Sin nada por recoger, el pase acabado no se guarda.
  const idle=roll(null,'2027-01-31');roll(idle,'2027-02-01');assert.ok(!idle.passOld,'Quien no jugó no tiene nada, tampoco el nivel 1');
  const none=roll(null,'2027-01-31');none.pass.pp=10;for(const one of claimables(none.pass,true))passClaim(none.pass,one.level,one.track,{plus:true});roll(none,'2027-02-01');assert.ok(!none.passOld);
}

// stats.passOld con la forma de antes, un objeto y no una lista: vale como lista de uno.
for(const today of ['2027-02-01','2027-03-29']){
  const s=roll(null,'2027-01-31');s.pass.pp=PASS.step*4;s.passOld={...s.pass};s.pass=null;
  assert.equal(passView(s,{today}).previous.pending,4,'También sin pasar por roll');assert.equal(oldPass(s,'t1').pp,PASS.step*4);
  roll(s,today);assert.ok(Array.isArray(s.passOld));assert.equal(passView(s,{today}).previous.pending,4);
  for(const one of oldClaimables(oldPass(s,'t1'),false))assert.ok(claimAny(oldPass(s,'t1'),one,{plus:false}));assert.equal(passView(s,{today}).previous,undefined);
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
  assert.ok(total.plus===0&&total.free>0);assert.equal(await coinsOf(ana),startCoins+total.free+total.plus);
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
    // Quien recogió los faradios de un nivel Plus cuando los daba se queda con ellos y no recibe la pieza; los demás niveles, sí. Y las
    // misiones y los hitos de la 1 tampoco apuntan nada en el libro.
    const old=await newcomer(5),hash=hashOf(old);await store.community.move(hash,50,'pase','t1:plus:1','2026-12-01');
    let row=await store.community.stats(hash);row.stats.pass.plus=[1];assert.ok(await store.community.saveStats(hash,row.xp,row.stats,row.version));
    const from=await coinsOf(old);assert.equal((await progress('pase-recoger',old,{level:1,track:'plus'})).status,409);
    r=await progress('pase-recoger',old,{all:true});assert.ok(!r.data.rewards.some(one=>one.track==='plus'&&one.level===1));assert.deepEqual(r.data.pass.track[0].plus,{kind:'coins',amount:50,state:'claimed'});
    const mine=await itemsOf(old);assert.ok(!mine.includes(plusLevel(1).id)&&mine.includes(plusLevel(2).id));
    assert.deepEqual(r.data.pass.track[1].plus,{kind:'item',id:plusLevel(2).id,keys:plusLevel(2).keys,repeat:plusLevel(2).repeat,state:'claimed'},'La nueva sí se ve como pieza');
    assert.equal(await coinsOf(old),from+r.data.rewards.reduce((sum,one)=>sum+(one.track==='free'&&one.amount||0),0));
    row=await store.community.stats(hash);row.stats.pass.c.wins=1;assert.ok(await store.community.saveStats(hash,row.xp,row.stats,row.version));
    const moves=(await passMoves(old)).length;r=await progress('pase-hito',old,{id:'campeon'});assert.deepEqual(r.data.reward,{pp:30,step:1});assert.equal((await passMoves(old)).length,moves);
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

  // El nivel 10 gratuito que entregó la versión publicada y se cortó antes de apuntarlo: al reintentarlo con esta, ni otra pieza ni faradios.
  {
    clock=at('2026-12-30');const player=await newcomer(10),hash=hashOf(player),keys=PUBLISHED[9][0].keys;await store.community.addItems(hash,keys,'pase');
    const row=await store.community.stats(hash);row.stats.pass.gave['t1:free:10']=0;assert.ok(await store.community.saveStats(hash,row.xp,row.stats,row.version));
    const from=await coinsOf(player);r=await progress('pase-recoger',player,{level:10,track:'free',season:'t1'});assert.equal(r.status,200);assert.deepEqual(r.data.rewards[0].keys,keys);
    assert.deepEqual((await itemsOf(player)).sort(),[...keys].sort());assert.equal(await coinsOf(player),from);assert.equal((await progress('pase-recoger',player,{level:10,track:'free',season:'t1'})).status,409);
  }
  // Un nivel pedido el 31 de enero que llega el 1 de febrero: no se cobra el de la temporada nueva, y el suyo sigue pendiente.
  for(const [last,after] of [['2027-01-31','2027-02-01'],['2027-03-28','2027-03-29']]){
    clock=at(last);const player=await newcomer(1),hash=hashOf(player);await play(player,'2026-12-01',1,1);const {id}=(await progress('pase',player)).data.season;
    const ask={level:1,track:'free',season:id};clock=at(after);const from=await coinsOf(player);
    for(const body of [ask,{all:true,season:id}]){r=await progress('pase-recoger',player,body);assert.deepEqual([r.status,r.data.code],[409,'otra-temporada'])}
    assert.equal(await coinsOf(player),from);assert.deepEqual(await itemsOf(player),[]);const view=(await progress('pase',player)).data;assert.equal(view.previous.pending,2,'El nivel 1 de las dos pistas');
    if(view.season){assert.equal(view.track[0].free.state,'ready');r=await progress('pase-recoger',player,{...ask,season:view.season.id});assert.equal(r.status,200);assert.equal(r.data.rewards[0].id,view.track[0].free.id)}
  }

  // Si la temporada acaba mientras se atiende la petición, tampoco se recoge de otra: ni lo pendiente de la 1 ni nada de la nueva.
  for(const [last,after,id] of [['2027-01-31','2027-02-01','t1'],['2027-03-28','2027-03-29','t2']])for(const step of ['items','addItems'])for(const body of [{all:true,season:id},...(id==='t1'?[{all:true}]:[])]){
    clock=at('2027-01-31');const player=await newcomer(1),hash=hashOf(player);await play(player,'2026-12-01',1,1);clock=at(last);
    if(id==='t2'){await play(player,'2026-12-02',1,1);assert.equal((await store.community.stats(hash)).stats.pass.s,'t2');await setPoints(player,stepOf(second)*2)}
    const real=store.community[step];store.community[step]=async(...given)=>{const done=await real.apply(store.community,given);clock=at(after);return done};
    try{r=await progress('pase-recoger',player,body)}finally{store.community[step]=real}
    const place=JSON.stringify([id,step,body]);assert.equal(clock,at(after),place);assert.deepEqual([r.status,r.data.code],body.season?[409,'otra-temporada']:[403,'dias'],place);
    assert.equal((await passMoves(player)).some(move=>!move.ref.startsWith(id+':')),false,place);
    const view=(await progress('pase',player)).data;assert.deepEqual(view.previous.names,id==='t2'?[season.name,second.name]:[season.name],place);if(view.season)assert.equal(view.track[0].free.state,'ready',place);
  }
  // Una pestaña de antes de publicar no manda la temporada: hasta el 31 de enero recoge; después no se le cobra nada y se le pide recargar.
  // Con un 409 enseñaría «Ya estaba recogido»; con otro estado y uno de esos tres códigos, el texto del servidor.
  for(const body of [{level:1,track:'free'},{all:true}]){
    clock=at('2027-01-31');assert.equal((await progress('pase-recoger',await newcomer(1),body)).status,200);
    const player=await newcomer(1);await play(player,'2026-12-01',1,1);
    for(const day of ['2027-02-01','2027-03-29'])for(const extra of [{},{season:'undefined'}]){
      clock=at(day);const from=await coinsOf(player);r=await progress('pase-recoger',player,{...body,...extra});
      assert.ok(![401,402,409].includes(r.status)&&r.status<500&&['nivel','dias','cuenta'].includes(r.data.code));assert.match(r.data.error,/Recárgala/);
      assert.equal(await coinsOf(player),from);assert.deepEqual(await itemsOf(player),[]);assert.equal((await progress('pase',player)).data.previous.free,1);
    }
  }
  // «Recoger todo» con track 'free' (la app de iPhone), en la temporada en marcha: lo de Plus sigue esperando en la web.
  {
    clock=at('2027-01-31');const player=await newcomer(5);r=await progress('pase-recoger',player,{all:true,season:'t1',track:'free'});
    assert.equal(r.status,200);assert.ok(r.data.rewards.length&&r.data.rewards.every(one=>one.track==='free'));assert.ok(r.data.pass.track.slice(0,5).every(row=>row.plus.state==='ready'));
    r=await progress('pase-recoger',player,{all:true,season:'t1'});assert.equal(r.data.rewards.length,5);assert.ok(r.data.rewards.every(one=>one.track==='plus'));
  }

  // Cualquier temporada acabada, sin otra empezada y con la siguiente ya en marcha: niveles e hitos se recogen, una sola vez.
  for(const [ended,after,running] of [[season,'2027-02-01','t2'],[second,'2027-03-29',null],[season,'2027-03-29',null]])for(const plus of [false,true]){
    clock=at(ended.to);const player=await newcomer(1),hash=hashOf(player),row=await store.community.stats(hash),free=ended.chains?.[1]||CHAINS[1],paid=(ended.chains||CHAINS).at(-1);
    Object.assign(row.stats.pass,{pp:stepOf(ended)*4,c:{[free.count]:free.goals[4],[paid.count]:paid.goals[4]}});assert.ok(await store.community.saveStats(hash,row.xp,row.stats,row.version));
    clock=at(after);await store.community.setSubscription(hash,plus?clock+90*86400000:clock-1,'manual');
    const levels=ended.rewards.slice(0,5).flatMap(pair=>[pair[0],plus&&pair[1]]).filter(Boolean).length,total=levels+5+(plus?1:0);
    r=await progress('pase',player);assert.deepEqual([r.data.season?.id??null,r.data.previous],[running,{names:[ended.name],pending:total,free:levels-(plus?5:0)+5}]);
    // Jugar cuando ya ha acabado no añade nada a lo ganado.
    await play(player,'2026-12-01',1,3);assert.equal((await progress('pase',player)).data.previous.pending,total);
    if(!running)for(const action of ['pase-hito','pase-mision'])assert.equal((await progress(action,player,{id:free.id})).data.code,'sin-temporada');
    const from=await coinsOf(player),answers=await Promise.all([1,2].map(()=>progress('pase-recoger',player,{all:true,season:'anteriores'})));
    assert.deepEqual(answers.map(one=>one.status).sort(),[200,409]);const {data}=answers.find(one=>one.status===200);
    assert.deepEqual([data.rewards.length,data.rewards.filter(one=>one.chain).length,data.pass.previous],[total,plus?6:5,undefined]);
    assert.equal(await coinsOf(player),from+data.rewards.reduce((sum,one)=>sum+(one.kind==='coins'?one.amount:0),0));assert.ok(data.chests.rayo>=1,'El cofre del último paso');
    const mine=await itemsOf(player);for(const reward of data.rewards)for(const key of reward.keys||[])assert.ok(mine.includes(key),'Falta '+key);assert.equal(paid.last.keys.every(key=>mine.includes(key)),plus);
    if(running)assert.equal(data.pass.pp,0,'La temporada en marcha no recibe nada');
    assert.equal((await progress('pase-recoger',player,{all:true,season:'anteriores'})).status,409);
  }
  // Lo ganado en la pista Plus, en niveles o en hitos, no se recicla ni se funde, también si se recoge con la temporada acabada. Lo de la
  // pista gratis y lo que ya era suyo, igual que siempre.
  for(const ended of [false,true]){
    clock=at('2027-01-31');const player=await newcomer(30),hash=hashOf(player),champion=CHAINS.find(one=>one.id==='campeon');
    const [mine,given]=plusLevel(7).keys,twice=plusLevel(10),free=rewardOf(season,10,'free');await store.community.addItems(hash,[mine,...twice.keys],'tienda');
    let row=await store.community.stats(hash);row.stats.pass.c.wins=champion.goals[4];row.stats.pass.chains.campeon=4;assert.ok(await store.community.saveStats(hash,row.xp,row.stats,row.version));
    if(ended){clock=at('2027-02-01');await progress('pase-recoger',player,{all:true,season:'anteriores'})}else{await progress('pase-recoger',player,{all:true});await progress('pase-hito',player,{id:'campeon'})}
    const source=Object.fromEntries((await store.community.items(hash)).map(one=>[one.item,one.source]));
    for(const reward of [...season.rewards.map(row=>row[1]),champion.last])for(const key of reward.keys)assert.equal(source[key],[mine,...twice.keys].includes(key)?'tienda':'pase-plus',key);
    for(const key of free.keys)assert.equal(source[key],'pase');
    const money=await coinsOf(player),count=(await itemsOf(player)).length,won=Object.keys(source).filter(key=>source[key]==='pase-plus');
    for(const key of won){r=await progress('reciclar',player,{items:[key]});assert.ok(r.status>=400);if(PIECES.has(key))assert.equal(r.data.code,'premio')}
    assert.equal((await progress('reciclar',player,{items:[mine,given]})).data.code,'premio','Una sola en el lote lo para entero');
    // Fundir: cinco de la misma rareza con una de Plus entre ellas.
    const rarity=PIECES.get(champion.last.keys[0]).rarity,four=[...PIECES].filter(([key,piece])=>piece.rarity===rarity&&!source[key]).slice(0,4).map(([key])=>key);await store.community.addItems(hash,four,'tienda');
    if(rarity!=='legendaria'){r=await progress('fundir',player,{items:[...four,champion.last.keys[0]]});assert.equal(r.data.code,'premio')}
    else{const other=won.find(key=>PIECES.has(key)&&PIECES.get(key).rarity==='comun'),commons=[...PIECES].filter(([key,piece])=>piece.rarity==='comun'&&!source[key]).slice(0,4).map(([key])=>key);await store.community.addItems(hash,commons,'tienda');r=await progress('fundir',player,{items:[...commons,other]});assert.equal(r.data.code,'premio');await store.community.removeItems(hash,commons)}
    await store.community.removeItems(hash,four);
    // Ni el mercado ni los intercambios admiten piezas del armario: solo ediciones numeradas.
    for(const [action,extra] of [['vender',{edition:given,serial:1,buyNow:100}],['vender-ya',{edition:given,serial:1}]])assert.ok((await progress(action,player,extra)).status>=400,action);
    assert.equal(await coinsOf(player),money);assert.equal((await itemsOf(player)).length,count,'No se pierde ninguna');
    // La suya de antes y la de la pista gratis se reciclan, por el 20 %.
    for(const key of [mine,twice.keys[0],free.keys[0]]){const before=await coinsOf(player);r=await progress('reciclar',player,{items:[key]});assert.equal(r.status,200,key);assert.equal(await coinsOf(player),before+recycleValue(PIECES.get(key).price))}
  }
  // Las dos acabadas se recogen de una vez. Con track 'free' (la app de iPhone), solo lo gratis: lo de Plus sigue esperando.
  {
    clock=at('2027-01-31');const player=await newcomer(5);clock=at('2027-03-28');await progress('pase',player);await play(player,'2026-12-01',1,1);await setPoints(player,stepOf(second)*4);
    clock=at('2027-03-29');await store.community.setSubscription(hashOf(player),clock+90*86400000,'manual');
    r=await progress('pase',player);const {pending,free,names}=r.data.previous;assert.deepEqual(names,[season.name,second.name]);assert.ok(free>0&&pending>free);
    r=await progress('pase-recoger',player,{all:true,season:'anteriores',track:'free'});assert.equal(r.data.rewards.length,free);assert.ok(r.data.rewards.every(one=>one.track==='free'));assert.deepEqual([r.data.pass.previous.pending,r.data.pass.previous.free],[pending-free,0]);
    r=await progress('pase-recoger',player,{all:true,season:'anteriores'});assert.equal(r.data.rewards.length,pending-free);assert.ok(!r.data.pass.previous);
    // Quien entró pero no jugó la anterior no ve el aviso; una cuenta nueva, tampoco.
    for(const [from,to] of [['2027-01-31','2027-02-01'],['2027-03-28','2027-03-29'],['2027-03-29','2027-03-29']]){clock=at(from);const idle=randomUUID();await progress('guardar',idle,{state:{v:1,xp:0},delta:0});await progress('pase',idle);clock=at(to);assert.ok(!(await progress('pase',idle)).data.previous)}
  }

  // Fuera de temporada y sin nada pendiente: se ve que no hay y no se recoge nada. La temporada vuelve a verse al día siguiente.
  clock=at('2027-03-29');
  const fresh=randomUUID();await progress('guardar',fresh,{state:{v:1,xp:0},delta:0});assert.deepEqual((await progress('pase',fresh)).data,{season:null});assert.equal((await progress('pase',luis)).data.season,null);assert.equal((await progress('pase-recoger',fresh,{all:true,season:'anteriores'})).data.code,'incompleto');
  clock=at('2027-01-15');assert.equal((await progress('pase',luis)).data.season.id,'t1');assert.equal((await progress('pase',luis)).data.season.days,16);

  // La temporada 2 con premios de la 1 por recoger: se recogen con la 2 en marcha, una vez, y cada pase da lo suyo.
  {
    const late=await newcomer(5);clock=at('2027-02-01');await store.community.setSubscription(hashOf(late),clock+90*86400000,'manual');
    r=await progress('pase',late);assert.deepEqual([r.data.season.id,r.data.level,r.data.previous],['t2',1,{names:['Pioneros de la ciencia'],pending:9,free:4}]);
    r=await progress('pase-recoger',late,{all:true,season:'anteriores'});assert.equal(r.status,200);assert.equal(r.data.rewards.length,9);assert.equal(r.data.pass.previous,undefined);
    assert.ok((await itemsOf(late)).includes('outfit:lab-probetas'));assert.equal((await progress('pase-recoger',late,{all:true,season:'anteriores'})).status,409);
    // Los 30 niveles de la 2: llegan las piezas nuevas y las que valen para los dos cuerpos.
    await setPoints(late,stepOf(second)*29);const from=await coinsOf(late);
    r=await progress('pase-recoger',late,{all:true,season:'t2'});assert.equal(r.data.rewards.length,60);assert.equal(await coinsOf(late),from+590,'De Plus, ni un faradio');
    assert.ok((await passMoves(late)).every(move=>move.amount>0&&!move.ref.startsWith('t2:plus')));
    assert.equal((await progress('pase-recoger',late,{all:true,season:'t2'})).status,409);assert.equal(await coinsOf(late),from+590);
    const mine=await itemsOf(late);for(const key of second.rewards.flat().flatMap(reward=>reward.keys||[]))assert.ok(mine.includes(key),'Falta '+key);
    // Un color de pelo del pase se guarda puesto, en los dos cuerpos.
    for(const body of ['hombre','mujer']){await progress('guardar',late,{state:{v:1,look:{body,hairColor:'oro-liquido'}},delta:0});assert.equal((await progress('leer',late)).data.state.look.hairColor,'oro-liquido')}
    // Una misión y los cinco pasos de cada hito Plus: solo puntos, una vez, y ningún movimiento en el libro.
    {
      const hash=hashOf(late),row=await store.community.stats(hash),pass=row.stats.pass,mission=plusDailyIds('2027-02-01')[0],plusChains=second.chains.filter(chain=>chain.track==='plus');
      pass.d.c[PLUS_MISSIONS[mission].count]=PLUS_MISSIONS[mission].goal;for(const chain of plusChains)pass.c[chain.count]=chain.goals[4];assert.ok(await store.community.saveStats(hash,row.xp,row.stats,row.version));
      const before=await coinsOf(late),moves=(await passMoves(late)).length;let pp=(await progress('pase',late)).data.pp;
      r=await progress('pase-mision',late,{id:mission});assert.deepEqual(r.data.reward,{pp:PLUS_MISSIONS[mission].pp});assert.equal(r.data.pass.pp,pp+=PLUS_MISSIONS[mission].pp);assert.equal(r.data.coins,before);
      assert.equal((await progress('pase-mision',late,{id:mission})).status,409);
      for(const chain of plusChains){for(const [index,step] of CHAIN_REWARDS.plus.entries()){r=await progress('pase-hito',late,{id:chain.id});assert.deepEqual(r.data.reward,{pp:step.pp,...(index===4?chain.last:{}),step:index+1});assert.equal(r.data.pass.pp,pp+=step.pp)}
        assert.equal((await progress('pase-hito',late,{id:chain.id})).status,409);const now=await itemsOf(late);assert.ok(chain.last.keys.every(key=>now.includes(key)));mine.push(...chain.last.keys)}
      assert.equal(await coinsOf(late),before);assert.equal((await passMoves(late)).length,moves);
    }
    // Se llevan puestas y se guardan, pero ni se venden, ni se reciclan, ni se funden.
    const look={body:'mujer',outfit:'mj-pregonera',extra:'mj-globo-cesta',glasses:'mj-doble-noria'},saved=await progress('guardar',late,{state:{v:1,look},delta:0});assert.equal(saved.status,200);
    assert.equal((await progress('leer',late)).data.state.look.outfit,'mj-pregonera');
    for(const key of PASS_PIECES.keys()){assert.ok((await progress('comprar',late,{item:key})).status>=400,'Se vende '+key);assert.equal((await progress('reciclar',late,{items:[key]})).status,400,'Se recicla '+key)}
    assert.ok((await progress('fundir',late,{items:[...PASS_PIECES.keys()].slice(0,5)})).status>=400);assert.equal((await itemsOf(late)).length,mine.length);
    // Una pieza para los dos cuerpos o una nueva que ya se tenía llega en faradios, una sola vez.
    const rich=await newcomer(30);await store.community.setSubscription(hashOf(rich),clock+90*86400000,'manual');
    for(const level of [2,5,24,30]){
      const reward=rewardOf(second,level,'plus');await store.community.addItems(hashOf(rich),reward.keys,'prueba');const before=await coinsOf(rich);
      const answers=await Promise.all([1,2].map(()=>progress('pase-recoger',rich,{level,track:'plus',season:'t2'})));assert.equal(answers.filter(one=>one.status===200).length,1);
      assert.equal(answers.find(one=>one.status===200).data.rewards[0].repeated,reward.repeat);assert.equal(await coinsOf(rich),before+reward.repeat);
    }
    // Declararlas al crear la cuenta no las da.
    const sly=randomUUID();await progress('guardar',sly,{state:{v:1,xp:0,owned:[...PASS_PIECES.keys()]},delta:0});assert.ok(!(await itemsOf(sly)).some(key=>PASS_PIECES.has(key)));
    // El último paso de un hito Plus de la 2 da un gesto, que es una sola pieza.
    const hash=hashOf(rich),row=await store.community.stats(hash),last=second.chains.at(-1);row.stats.pass.c.near2=last.goals[4];row.stats.pass.chains[last.id]=4;assert.ok(await store.community.saveStats(hash,row.xp,row.stats,row.version));
    r=await progress('pase-hito',rich,{id:last.id});assert.equal(r.status,200);assert.equal(r.data.reward.id,'emote:fuegos');assert.ok((await itemsOf(rich)).includes('emote:fuegos'));
    // Al acabar no hay otra. Las piezas se conservan y se siguen llevando, y siguen sin venderse, reciclarse ni fundirse.
    clock=at('2027-03-29');assert.equal((await progress('pase',rich)).data.season,null,'Al acabar la 2 no hay otra');
    assert.ok([...PASS_PIECES.keys()].every(key=>mine.includes(key)));assert.equal((await itemsOf(late)).length,mine.length);
    await progress('guardar',late,{state:{v:1,look},delta:0});assert.equal((await progress('leer',late)).data.state.look.outfit,'mj-pregonera');
    for(const key of PASS_PIECES.keys()){assert.ok((await progress('comprar',rich,{item:key})).status>=400);assert.equal((await progress('reciclar',late,{items:[key]})).status,400)}
  }

  console.log('pase: OK');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
