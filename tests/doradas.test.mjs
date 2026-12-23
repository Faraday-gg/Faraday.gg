// Prueba las preguntas doradas (lib/doradas.mjs, decisión 0080): el banco, el sorteo estable, la corrección en el servidor
// (la cifra real no sale si se falla), las rondas doradas de los duelos (sin daño, reintento, billete) y el cobro del cofre
// con cuenta (una vez por hueco, con tope diario). Reloj controlado y cuenta falsa; sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {memoryDuels} from '../lib/duelos.mjs';
import {GOLDEN,goldenQuestions,goldenById,slotQuestion,prizeOf,sign,verify,isHit,factorOf} from '../lib/doradas.mjs';

const hashOf=player=>createHash('sha256').update(player.toLowerCase()).digest('hex');

// El banco: preguntas de ámbito mundial, con cifra, unidad y fuente, sin nada de España ni de países hispanohablantes.
assert(goldenQuestions.length>=24,'Hay un banco suficiente para que no se repitan seguido');
assert.equal(new Set(goldenQuestions.map(q=>q.id)).size,goldenQuestions.length,'Identificadores únicos');
const local=/españ|madrid|barcelona|méxico|mexic|argentin|colombia|perú|chile|venezuela|cuba|bolivia|ecuador|paraguay|uruguay|guatemala|honduras|panamá|nicaragua|costa rica|salvador|dominicana|puerto rico|latinoamérica|hispan/i;
for(const q of goldenQuestions){
  assert(q.answer>0&&Number.isFinite(q.answer)&&q.unit&&q.title&&q.sources?.length,`${q.id} está completa`);
  assert(!local.test(q.title+' '+q.math),`${q.id} no habla de España ni de países hispanohablantes`);
  assert(/^https:\/\//.test(q.sources[0].url));
}
// Las reglas que pidió el producto.
assert.equal(GOLDEN.chance,.02);assert.equal(GOLDEN.hit,1.2);assert.deepEqual(GOLDEN.prizes,{tormenta:.8,faraday:.2});
assert.equal(isHit(100,100),true);assert.equal(isHit(119,100),true);assert.equal(isHit(121,100),false);assert.equal(isHit(100/1.19,100),true);assert.equal(isHit(100/1.21,100),false);
assert(Math.abs(factorOf(50,100)-2)<1e-9);

// Sorteo estable y con la frecuencia pedida: recargar no cambia lo que toca, y sale en torno al 2 %.
const sample=Array.from({length:4000},()=>randomUUID());
const golden=sample.filter(player=>slotQuestion(hashOf(player),'reto:2026-11-16:0'));
assert(golden.length>=40&&golden.length<=130,`Alrededor del 2 % de los huecos son dorados (salieron ${golden.length} de 4000)`);
assert.equal(slotQuestion(hashOf(golden[0]),'reto:2026-11-16:0').id,slotQuestion(hashOf(golden[0]),'reto:2026-11-16:0').id,'Es estable');
const prizes=sample.slice(0,3000).map(player=>prizeOf(hashOf(player),'reto:2026-11-16:1')),epic=prizes.filter(type=>type==='tormenta').length/prizes.length;
assert(epic>.77&&epic<.83,`El cofre es épico el 80 % de las veces (salió ${epic})`);
assert.equal(new Set(prizes).size,2);

// Billetes firmados.
{
  const player=hashOf(golden[0]),ticket=sign(player,'reto:2026-11-16:0',1000);
  assert.deepEqual(verify(ticket,2000),{p:player,s:'reto:2026-11-16:0',t:prizeOf(player,'reto:2026-11-16:0'),e:1000+GOLDEN.ticketMs});
  assert.equal(verify(ticket,1000+GOLDEN.ticketMs+1),null,'Caduca');
  assert.equal(verify(ticket.replace(/.$/,c=>c==='A'?'B':'A'),2000),null,'Una firma alterada no vale');
  assert.equal(verify(ticket.split('.')[0]+'.'+'x'.repeat(43),2000),null);
  assert.equal(verify('basura',2000),null);assert.equal(verify(null,2000),null);
}

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-doradas-'));
let clock=Date.parse('2026-11-16T09:00:00Z'),seed=5;
const random=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const duels=memoryDuels();
// golden: 1 → todas las rondas de los duelos son doradas (así se prueban sin esperar al 2 %).
const api=createApi({playedDays:async()=>200,store:{...fileStore(path.join(directory,'answers.json')),duels},persistDays:false,now:()=>clock,random,auth,duelLimit:null,golden:1,log:()=>{}});
async function post(route,body,player){
  const headers={'Content-Type':'application/json'};if(player)headers.cookie='faraday_sesion='+player;
  const response=await api.handle(new Request('http://casi.test/api/'+route,{method:'POST',headers,body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
try{
  // ---- /api/dorada: reto diario
  const me=golden[0],slot='reto:2026-11-16:0',asked=await post('dorada',{action:'tirar',player:me,slots:[slot,'reto:2026-11-16:1','reto:2026-11-16:2','reto:2026-11-15:0','basura']});
  assert.equal(asked.status,200);
  const q=goldenById.get(asked.data.golden[slot].id);
  assert(q&&asked.data.golden[slot].golden);
  assert(!('answer' in asked.data.golden[slot]),'La cifra real no viaja con la pregunta');
  assert(!JSON.stringify(asked.data).includes(String(q.answer)),'Ni en ninguna otra parte de la respuesta');
  assert.equal(Object.keys(asked.data.golden).filter(key=>key.includes('2026-11-15')).length,0,'El archivo no tiene preguntas doradas');
  assert.deepEqual((await post('dorada',{action:'tirar',player:me,slots:[slot]})).data.golden,asked.data.golden,'Recargar no cambia el sorteo');
  const miss=await post('dorada',{action:'responder',player:me,slot,guess:q.answer*1.3});
  assert.deepEqual(miss.data,{hit:false},'Fallar no enseña nada: ni la cifra ni cuánto te has acercado');
  const near=await post('dorada',{action:'responder',player:me,slot,guess:q.answer/1.19});
  assert.equal(near.data.hit,true);assert.equal(near.data.answer,q.answer);assert.equal(near.data.prize,prizeOf(hashOf(me),slot));
  assert.equal(verify(near.data.ticket,clock).s,slot);
  assert.equal((await post('dorada',{action:'responder',player:me,slot:'reto:2026-11-16:1',guess:5})).status,404,'Donde no hay dorada, no se responde');
  assert.equal((await post('dorada',{action:'responder',player:me,slot:'reto:2026-11-15:0',guess:5})).status,409);
  assert.equal((await post('dorada',{action:'responder',player:me,slot,guess:-1})).status,400);
  assert.equal((await post('dorada',{action:'tirar',player:'no'})).status,400);

  // ---- Cofre con cuenta: una vez por hueco, a nombre de su dueño, con tope diario
  const account=randomUUID(),mine=hashOf(account);
  await post('progreso',{action:'guardar',state:{v:1,xp:0},delta:0},account);
  const chestsOf=async()=>(await post('progreso',{action:'estado'},account)).data.chests;
  const before=await chestsOf(),ticket=sign(mine,slot,clock),type=verify(ticket,clock).t;
  const paid=await post('progreso',{action:'cobrar-dorada',ticket},account);
  assert.equal(paid.status,200);assert.equal(paid.data.result,'paid');assert.equal(paid.data.chest,type);
  assert.equal(paid.data.chests[type],before[type]+1,'El cofre llega al progreso del servidor');
  assert.equal((await post('progreso',{action:'cobrar-dorada',ticket},account)).data.result,'repeated');
  assert.equal((await chestsOf())[type],before[type]+1,'Cobrar dos veces no da dos cofres');
  assert.equal((await post('progreso',{action:'cobrar-dorada',ticket:sign(hashOf(randomUUID()),slot,clock)},account)).status,409,'El billete de otro no vale');
  assert.equal((await post('progreso',{action:'cobrar-dorada',ticket:'x.y'},account)).status,400);
  assert.equal((await post('progreso',{action:'cobrar-dorada',ticket})).status,401,'Sin cuenta no se cobra en el servidor');
  const results=[];
  for(const index of [1,2,3])results.push((await post('progreso',{action:'cobrar-dorada',ticket:sign(mine,`reto:2026-11-16:${index}`,clock)},account)).data.result);
  assert.deepEqual(results,['paid','paid','cap'],`Como mucho ${GOLDEN.dailyCap} cofres dorados al día`);

  // ---- Duelos: cada ronda es dorada (golden: 1)
  const ana=randomUUID(),luis=randomUUID();
  const duel=(action,player,extra={})=>post('duelo',{action,player,name:'J',...extra});
  const made=await duel('crear',ana),joined=await duel('unirse',luis,{code:made.data.code});
  assert.equal(joined.status,200);
  const id=made.data.id;
  clock+=6000;
  let view=(await duel('estado',ana,{id})).data;
  assert.equal(view.phase,'question');assert.equal(view.round.question.golden,true);
  assert(!('answer' in view.round.question),'La pregunta dorada no trae la cifra');
  const gold=goldenById.get(view.round.question.id);assert(gold,'La ronda usa una pregunta del banco dorado');
  assert(!JSON.stringify(view).includes(String(gold.answer)));
  await duel('responder',ana,{id,guess:gold.answer*1.1});   // Ana acierta
  clock+=2000;
  await duel('responder',luis,{id,guess:gold.answer*3});    // Luis falla
  view=(await duel('estado',ana,{id})).data;
  assert.equal(view.phase,'reveal');
  assert.equal(view.players[0].hp,view.maxHp);assert.equal(view.players[1].hp,view.maxHp,'Una ronda dorada no quita vida');
  assert.deepEqual(view.round.points,[0,0]);assert.equal(view.round.damage,0);assert.equal(view.round.loser,null);
  assert('answer' in view.round.golden&&view.round.golden.hit,'Quien acierta ve la cifra real y recibe su billete');
  assert.equal(verify(view.round.golden.ticket,clock).s,`duelo:${id}:1`);
  assert.equal(verify(view.round.golden.ticket,clock).p,hashOf(ana));
  const lost=(await duel('estado',luis,{id})).data;
  assert.equal(lost.round.golden.hit,false);assert.equal(lost.round.golden.canRetry,true);
  assert(!('answer' in lost.round)&&!('answer' in lost.round.golden)&&!('ticket' in lost.round.golden),'Quien falla no ve la cifra');
  assert(!JSON.stringify(lost).includes(String(gold.answer)),'Ni en ninguna otra parte');
  assert.equal(lost.goldens.length,1);
  // Reintento: uno solo, y solo de lo que has fallado.
  assert.equal((await duel('reintento',ana,{id,round:1,guess:gold.answer})).status,409,'Quien ya acertó no reintenta');
  assert.equal((await duel('reintento',luis,{id,round:2,guess:5})).status,409,'Solo rondas doradas ya terminadas');
  assert.equal((await duel('reintento',luis,{id,round:1,guess:gold.answer*2})).data.goldens[0].hit,false);
  const second=await duel('estado',luis,{id});
  assert.equal(second.data.goldens[0].canRetry,false);assert.equal(second.data.goldens[0].tried,true);
  assert(!JSON.stringify(second.data).includes(String(gold.answer)),'Fallar el reintento tampoco enseña la cifra');
  assert.equal((await duel('reintento',luis,{id,round:1,guess:gold.answer})).status,409,'Solo hay un reintento');
  // Otro duelo: un reintento que acierta da cifra y billete.
  const made2=await duel('crear',ana),joined2=await duel('unirse',luis,{code:made2.data.code});assert.equal(joined2.status,200);
  clock+=6000;const v2=(await duel('estado',luis,{id:made2.data.id})).data,gold2=goldenById.get(v2.round.question.id);
  await duel('responder',ana,{id:made2.data.id,guess:gold2.answer*5});await duel('responder',luis,{id:made2.data.id,guess:gold2.answer*5});
  const retry=await duel('reintento',luis,{id:made2.data.id,round:1,guess:gold2.answer*1.05});
  assert.equal(retry.status,200);const won=retry.data.goldens[0];
  assert(won.hit&&won.answer===gold2.answer&&verify(won.ticket,clock).s===`duelo:${made2.data.id}:1`,'El reintento que acierta da la cifra y el billete');
  assert.equal((await duel('estado',ana,{id:made2.data.id})).data.goldens[0].canRetry,true,'Cada jugador tiene su propio reintento');
  // Un duelo con las diez rondas doradas es un empate a vida (sin daño) y todas las preguntas son distintas.
  const state=(await duels.get(id)).state;assert.equal(new Set(state.questions).size,state.questions.length);assert.equal(state.golden.length,state.questions.length);
  // El cofre de un duelo se cobra con el mismo billete.
  const duelTicket=view.round.golden.ticket,winner=ana;
  await post('progreso',{action:'guardar',state:{v:1,xp:0},delta:0},winner);
  assert.equal((await post('progreso',{action:'cobrar-dorada',ticket:duelTicket},winner)).data.result,'paid');
  console.log('Preguntas doradas: ok');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
