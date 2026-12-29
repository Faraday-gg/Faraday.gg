// Prueba las trampas con peticiones a la vez y con premios repetidos: el almacén contesta con retraso, como Supabase, para que
// las peticiones se crucen. A través de la API, con cuentas falsas; sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {memoryDuels} from '../lib/duelos.mjs';
import {Chests} from '../lib/cofres.mjs';
import {EDITIONS} from '../lib/catalogo.mjs';
import {SHIELD} from '../lib/premios.mjs';
import {SWAP_PRICE,XP,roll,addDuel,onceDay} from '../lib/misiones.mjs';
import {FIRST,firstBudget} from '../lib/comunidad.mjs';
import {getDay} from '../content-engine.mjs';

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-trampas-'));
const at=date=>Date.parse(date+'T09:00:00Z'),shift=(date,n)=>new Date(at(date)+n*86400000).toISOString().slice(0,10);
let clock=at('2026-12-20'),slow=false;
const wait=()=>new Promise(resolve=>setTimeout(resolve,Math.random()*4));
const store=fileStore(path.join(directory,'answers.json')),real=store.community,duels=memoryDuels();
const community=Object.fromEntries(Object.entries(real).map(([name,run])=>[name,async(...args)=>{if(slow)await wait();const result=await run.apply(real,args);if(slow)await wait();return result}]));
const add=store.add;store.add=async(...args)=>{if(slow)await wait();return await add.apply(store,args)};
const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const api=createApi({playedDays:async()=>200,store:{...store,community,duels},persistDays:false,now:()=>clock,auth,log:()=>{}});
async function post(route,body,player){
  const response=await api.handle(new Request('http://casi.test/api/'+route,{method:'POST',headers:{'Content-Type':'application/json',cookie:'faraday_sesion='+player},body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
const hash=player=>createHash('sha256').update(player).digest('hex');
const progress=(action,player,extra={})=>post('progreso',{action,...extra},player);
const state=async player=>(await progress('estado',player)).data,coinsOf=async player=>(await progress('leer',player)).data.coins;
const total=chests=>Object.values(chests).reduce((sum,n)=>sum+n,0);
const account=async(xp=9000,coins=5000)=>{const player=randomUUID();await progress('guardar',player,{state:{v:1,xp},delta:coins});await state(player);return player};
const answer=(player,question,guess=question.answer)=>post('answers',{player,question:question.id,guess},player);
// La misma petición n veces a la vez, con el almacén lento.
const together=async(n,run)=>{slow=true;try{return await Promise.all(Array.from({length:n},run))}finally{slow=false}};
const entries=async(player,reason)=>(await real.ledger(hash(player),500)).filter(one=>one.reason===reason);
try{
  // 1. Una edición numerada: una por cuenta, aunque se pida diez veces a la vez.
  const edition=[...EDITIONS.values()].find(one=>one.from<='2026-12-20');
  for(let turn=0;turn<5;turn++){
    const player=await account(),before=await coinsOf(player);
    const answers=await together(10,()=>progress('comprar-edicion',player,{edition:edition.id}));
    assert.equal(answers.filter(one=>one.status===200).length,1);assert.ok(answers.every(one=>one.status===200||one.data.code==='comprada'));
    assert.equal(before-await coinsOf(player),edition.price);assert.equal((await real.collectiblesOf(hash(player))).length,1);
  }
  assert.equal((await real.editionCounts())[edition.id],5,'No se gastan números de serie');

  // 2. Tres cofres al día como mucho; al día siguiente, otros tres.
  {
    const player=await account(),before=await coinsOf(player),chests=total((await state(player)).chests);
    const buy=()=>progress('comprar-cofre',player,{type:'chispa'});
    const got=(await together(12,buy)).filter(one=>one.status===200).length;
    for(let n=0;n<4;n++)await buy();
    const bought=(await entries(player,'cofres-compra')).length,back=(await entries(player,'cofres-devuelto')).length;
    assert.equal(bought,Chests.BUY_CAP);assert.equal(total((await state(player)).chests)-chests,bought-back);assert.ok(got<=Chests.BUY_CAP);
    assert.equal(before-await coinsOf(player),(bought-back)*Chests.CHESTS.chispa.price);
    clock=at('2026-12-21');assert.equal((await buy()).status,200);clock=at('2026-12-20');
  }

  // 3. Cambiar una misión se cobra siempre, y una sola vez.
  for(let turn=0;turn<8;turn++){
    const player=await account(),before=await coinsOf(player),[,mission]=(await state(player)).missions;
    const answers=await together(8,()=>progress('cambiar-mision',player,{id:mission.id})),done=answers.filter(one=>one.status===200);
    if(!done.length)assert.equal((await progress('cambiar-mision',player,{id:mission.id})).status,200);
    assert.equal(new Set(done.map(one=>one.data.to)).size<=1,true,'Todas dicen el mismo cambio');
    assert.equal(before-await coinsOf(player),SWAP_PRICE);assert.ok(!(await state(player)).missions.some(one=>one.id===mission.id));
  }

  // 4. Un fallo al guardar no deja gratis el siguiente intento (cambio de misión y protector de racha).
  {
    const player=await account(),save=community.saveStats;
    for(let n=2;n<6;n++)await store.leagues.record(hash(player),shift('2026-12-20',-n),1.2);
    for(const [action,extra,price] of [['cambiar-mision',{id:(await state(player)).missions[1].id},SWAP_PRICE],['proteger-racha',{},SHIELD.price]]){
      const before=await coinsOf(player);
      community.saveStats=async()=>false;assert.equal((await progress(action,player,extra)).status,503);community.saveStats=save;
      assert.equal((await progress(action,player,extra)).status,200,action);assert.equal(before-await coinsOf(player),price,action);
    }
  }

  // 4b. Si no se puede apuntar la experiencia, el premio no se paga: al repetirlo llega todo.
  {
    const player=await account(0,0),day=getDay('2026-12-10',{persist:false}),save=community.saveStats;
    for(const question of day.questions)await answer(player,question);
    const {xp}=await state(player),before=await coinsOf(player);
    community.saveStats=async()=>false;assert.equal((await progress('premio',player,{day:day.id})).status,503);community.saveStats=save;
    assert.equal(await coinsOf(player),before);assert.equal((await progress('premio',player,{day:day.id})).status,200);
    assert.equal((await state(player)).xp,xp+XP.archive);assert.ok(await coinsOf(player)>before);
  }

  // 4c. Dos primeros guardados a la vez, o uno con gasto que se cruza con otro aparato: ninguno pisa al otro sin decirlo.
  {
    const player=randomUUID(),put=(rev,mark,delta=0)=>progress('guardar',player,{state:{v:1,mark},rev,next:'version-'+mark,delta});
    const both=await together(2,(_,n)=>put(null,'uno-dos'.split('-')[n])),fine=both.filter(one=>one.status===200),late=both.find(one=>one.status===409);
    assert.equal(fine.length,1);assert.equal(late.data.code,'version');const kept=(await progress('leer',player)).data;assert.equal(late.data.rev,kept.rev);
    const save=community.saveProgress;let other;community.saveProgress=async(...args)=>{community.saveProgress=save;other=await put('version-gasto','otro');return await save(...args)};
    assert.equal((await put(kept.rev,'gasto',-10)).status,200);assert.equal(other.status,200);assert.equal((await progress('leer',player)).data.state.mark,'otro');
  }

  // 4d. Un cofre que se corta a medio repartir: al repetirlo llega lo mismo que se dice, una sola vez.
  for(let turn=0;turn<6;turn++){
    const player=await account(),op='cofre-cortado-'+turn,{addItem,move}=community;await progress('comprar-cofre',player,{type:'rayo'});
    community.addItem=async()=>{throw Error('corte')};community.move=async(...args)=>{if(args[2]==='cofres')throw Error('corte');return await move(...args)};
    const open=()=>progress('abrir-cofre',player,{type:'rayo',op});assert.ok((await open()).status>=500);assert.ok(!(await progress('estado',player,{ops:[op]})).data.done);
    Object.assign(community,{addItem,move});
    const {data}=await open(),items=(await real.items(hash(player))).map(one=>one.item),pieces=data.rewards.filter(one=>one.key),lots=data.rewards.filter(one=>one.kind==='coins');
    for(const {key} of pieces)assert.ok(items.includes(key),key);assert.equal((await entries(player,'cofres')).length,lots.length);
    const before=await coinsOf(player);if(pieces.length){await progress('reciclar',player,{items:[pieces[0].key]})}
    const after=await coinsOf(player);assert.ok(after>=before);assert.deepEqual((await open()).data.rewards,data.rewards);assert.equal(await coinsOf(player),after);
    if(pieces.length&&after>before)assert.ok(!(await real.items(hash(player))).some(one=>one.item===pieces[0].key),'Lo reciclado no vuelve');
    assert.deepEqual((await progress('estado',player,{ops:[op]})).data.done,[op]);
  }

  // 5. Un reto que aún no ha salido no se contesta; el día que sale, sí.
  {
    const player=await account(0,0),day=getDay('2026-12-22',{persist:false});
    for(const question of day.questions){const r=await answer(player,question);assert.equal(r.status,400);assert.equal(r.data.code,'futuro')}
    assert.equal((await state(player)).xp,0);
    clock=at('2026-12-22');assert.equal((await progress('premio',player,{day:day.id})).data.code,'incompleto');
    for(const question of day.questions)assert.equal((await answer(player,question)).status,200);
    assert.equal((await progress('premio',player,{day:day.id})).status,200);clock=at('2026-12-20');
  }

  // 6. Repetir todo el archivo y las respuestas ya enviadas no da nada, ni enseguida ni años después.
  {
    const player=await account(0,0),days=[];for(let day='2026-12-19';days.length<60;day=shift(day,-1)){const found=getDay(day,{persist:false});if(!found)break;days.push(found)}
    const questions=days.flatMap(day=>day.questions);
    assert.ok(questions.length+days.length>150,'Más de los que recordaba la lista de antes');
    const picture=async()=>{const {xp,chests,charge}=await state(player);return {xp,chests,charge,coins:await coinsOf(player)}};
    const again=async()=>{for(const day of days)await progress('premio',player,{day:day.id});for(const question of questions)await answer(player,question)};
    // La misma respuesta diez veces a la vez cuenta una.
    await together(10,()=>answer(player,questions[0]));assert.equal((await state(player)).xp,XP.answer);
    for(const question of questions)assert.equal((await answer(player,question)).status,200);
    // El mismo premio diez veces a la vez, también.
    const before=(await state(player)).xp;await together(10,()=>progress('premio',player,{day:days[0].id}));assert.equal((await state(player)).xp,before+XP.archive);
    for(const day of days)await progress('premio',player,{day:day.id});
    let seen=await picture();await again();assert.deepEqual(await picture(),seen);
    clock=at('2029-12-20');seen=await picture();await again();
    const after=await picture();assert.deepEqual([after.xp,after.chests,after.charge],[seen.xp,seen.chests,seen.charge]);

    // Lo que se cobró cuando la lista se recortaba está en el libro: tampoco se repite.
    const row=await real.stats(hash(player));delete row.stats.done;row.stats.seen=[];await real.saveStats(hash(player),row.xp,row.stats,row.version);
    const paid=(await real.ledger(hash(player),500)).filter(one=>one.reason==='archivo').map(one=>one.ref);assert.ok(paid.length>50);
    for(const day of paid)await progress('premio',player,{day});assert.equal((await state(player)).xp,after.xp);
    clock=at('2026-12-20');
  }

  // 7. Duelos: ni a la vez, ni después de otros doscientos, ni con la lista de antes recortada.
  {
    const player=await account(0,0),rival=await account(0,0),id=randomUUID();
    await duels.create({id,code:'TRAMPA',public:false,status:'finished',createdAt:clock,seenAt:clock,players:[{hash:hash(player)},{hash:hash(rival)}],questions:['q'],rounds:[{},{},{},{},{}],winner:0,reason:'rondas',next:null});
    await together(8,()=>progress('premio',player,{duel:id}));
    if(!(await state(player)).xp)await progress('premio',player,{duel:id});
    const {xp}=await state(player);assert.equal(xp,200);
    const row=await real.stats(hash(player));delete row.stats.done;row.stats.seen=[];await real.saveStats(hash(player),row.xp,row.stats,row.version);
    await progress('premio',player,{duel:id});assert.equal((await state(player)).xp,xp);
    clock=at('2027-03-01');await progress('premio',player,{duel:id});assert.equal((await state(player)).xp,xp);clock=at('2026-12-20');

    const stats=roll(null,'2026-12-20'),duel=(id,day)=>addDuel(stats,{id,day,result:'loss',abandoned:false,bot:false,rounds:1});
    assert.ok(duel('primero')>0);for(let n=0;n<200;n++)duel(randomUUID());assert.equal(duel('primero'),null);
    roll(stats,'2027-01-19');assert.equal(duel('primero','2026-12-20'),null);
    roll(stats,'2027-02-10');assert.equal(duel('primero','2026-12-20'),null,'Un duelo de hace más de 30 días ya no da experiencia');
    assert.ok(duel('nuevo')>0);assert.deepEqual(Object.keys(stats.done.duels),['nuevo'],'La lista de duelos no crece sin fin');
  }

  // 8. Lo que ya recordaba la lista de antes pasa a la nueva.
  {
    const old=roll({v:1,seen:['p:q1','j:2026-12-01','d:'+'a'.repeat(8)+'-bbbb']},'2026-12-20');
    assert.deepEqual(old.seen,['p:q1']);assert.equal(onceDay(old,'2026-12-01'),false);
    assert.equal(addDuel(old,{id:'a'.repeat(8)+'-bbbb',result:'win',rounds:1}),null);
  }
  // 9. La granja de cuentas (decisión 0157): se juega como invitado, se crea la cuenta, se le pasa lo cobrado a otra y se borra.
  {
    // De los cofres que el navegador dice haber abierto solo se le creen los faradios del de bienvenida.
    assert.equal(firstBudget(0,{xp:0,coins:0,chests:20},{stats:{chests:999},chests:{}}).coins,FIRST.coins+FIRST.lot);
    // Los duelos siguen donde iban al crear la cuenta: ni otra primera victoria del día ni la experiencia entera otra vez.
    const player=randomUUID(),rival=randomUUID(),win=async()=>{const id=randomUUID();await duels.create({id,code:id.slice(0,6),public:false,status:'finished',createdAt:clock,seenAt:clock,players:[{hash:hash(player)},{hash:hash(rival)}],questions:['q'],rounds:[{},{},{},{},{}],winner:0,reason:'rondas',next:null});return id};
    await win();await win();
    await progress('guardar',player,{state:{v:1,xp:9000},delta:0});
    let {stats,xp}=await real.stats(hash(player));
    assert.deepEqual([stats.duel.count,stats.duel.streak,stats.duel.lastWin],[2,2,'2026-12-20']);
    assert.equal((await progress('premio',player,{duel:await win()})).status,200);
    const gained=(await real.stats(hash(player))).xp-xp,fresh=roll(null,'2026-12-20');
    assert.ok(gained<addDuel(fresh,{id:randomUUID(),day:'2026-12-20',result:'win',rounds:5}),'El tercer duelo del día no vuelve a ser el primero');
    // Comprar, pujar, ofrecer e intercambiar esperan 7 días, aunque se llegue al nivel 10 el primer día.
    const mule=await account(9000,0);assert.ok((await state(mule)).level>=10);
    const tried=async()=>{const out=[];for(const [action,extra] of [['comprar-anuncio',{listing:1}],['pujar',{listing:1,amount:5}],['ordenar',{edition:'x',price:5}],['intercambio-crear',{}],['intercambio-unirse',{code:'ABCDEF'}],['intercambio-ofrecer',{id:1,units:[]}],['intercambio-confirmar',{id:1,version:0,ok:true}]])out.push((await progress(action,mule,extra)).data.code);return out};
    assert.deepEqual(await tried(),Array(7).fill('dias'));
    // Vender tampoco: si no, la cuenta nueva compraba una edición y se la dejaba a otra por 1 ≈. Lo que ya esté en venta se retira.
    const {id:edition}=[...EDITIONS.values()].sort((a,b)=>a.from<b.from?-1:1)[0];await real.addCollectible(edition,499,hash(mule));
    for(const [action,extra] of [['vender',{edition,serial:499,buyNow:1}],['vender-ya',{edition,serial:499}]])assert.equal((await progress(action,mule,extra)).data.code,'dias',action);
    const listed=await real.marketList(hash(mule),edition,499,{buyNow:50},3,clock);
    assert.equal((await progress('retirar',mule,{listing:listed.id})).status,200);assert.deepEqual((await progress('mercado',mule)).data.units.map(unit=>unit.listing),[null]);
    assert.equal((await progress('mercado',mule)).data.wait,7);
    clock=at('2026-12-26');assert.equal((await progress('mercado',mule)).data.wait,1);
    for(const action of ['pujar','intercambio-crear'])assert.match((await progress(action,mule,{listing:1,amount:5})).data.error,/con 7 días de cuenta: falta 1 día\.$/,'El aviso concuerda con el día que falta');
    clock=at('2026-12-27');assert.equal((await progress('mercado',mule)).data.wait,0);
    assert.ok(!(await tried()).includes('dias'));
    assert.equal((await progress('vender',mule,{edition,serial:499,buyNow:1})).status,200);
    // Las cuentas anteriores a que el servidor apuntara su primer día no esperan.
    clock=at('2026-12-20');const old=await account(9000,0),row=await real.stats(hash(old));delete row.stats.since;await real.saveStats(hash(old),row.xp,row.stats,row.version);
    assert.equal((await progress('mercado',old)).data.wait,0);
  }
  console.log('✓ Trampas: peticiones a la vez, premios repetidos y retos que aún no han salido.');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
