import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {randomUUID,createHash} from 'node:crypto';
import {createContinuations,fileContinuations,CONTINUATION_MODES} from '../lib/continuaciones.mjs';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {memoryDuels} from '../lib/duelos.mjs';
import {getDay} from '../content-engine.mjs';

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-continuaciones-'));
let clock=Date.parse('2026-11-19T10:00:00Z');
const hash=player=>createHash('sha256').update(player).digest('hex'),day='2026-11-19';
try{
  const adStore=fileContinuations(path.join(directory,'ads.json'));
  let ads=createContinuations({store:adStore,now:()=>clock});
  for(const mode of CONTINUATION_MODES)assert.equal((await ads.status('player',mode)).seconds,15);
  const cancelled=await ads.prepare('player','duel');await ads.handle('player',{action:'cancelar',mode:'duel',ticket:cancelled.ticket});
  assert.equal((await ads.status('player','duel')).watched,0);
  const first=await ads.prepare('player','duel');assert.equal(first.seconds,15);
  clock+=14999;await assert.rejects(ads.complete('player','duel',first.ticket),{status:409});
  clock++;await Promise.all(Array.from({length:4},()=>ads.complete('player','duel',first.ticket)));
  assert.equal((await ads.status('player','duel')).watched,1);
  const second=await ads.prepare('player','duel');assert.equal(second.seconds,60);
  clock+=15000;await assert.rejects(ads.complete('player','duel',second.ticket),{status:409});
  clock+=45000;await ads.complete('player','duel',second.ticket);
  assert.equal((await ads.status('player','duel3')).seconds,15,'Primer anuncio independiente por modalidad');
  // Persistencia, repeticiones ilimitadas y duración constante de los anuncios largos.
  ads=createContinuations({store:fileContinuations(path.join(directory,'ads.json')),now:()=>clock});
  for(let game=0;game<25;game++){
    const ad=await ads.prepare('player','duel');assert.equal(ad.seconds,60);clock+=60000;await ads.complete('player','duel',ad.ticket);
  }
  assert.equal(await ads.duelBonus('player'),27);
  await assert.rejects(ads.complete('other','duel',first.ticket),{status:409});
  await assert.rejects(ads.complete('player','trends',first.ticket),{status:409});
  const trend=await ads.prepare('player','trends');clock+=15000;await ads.complete('player','trends',trend.ticket);
  await Promise.all(Array.from({length:3},()=>ads.consume('player','trends',trend.ticket,'trends:1')));
  await assert.rejects(ads.consume('player','trends',trend.ticket,'trends:2'),{status:409});
  const oldTicket=await ads.prepare('player','ranked');clock=Date.parse('2026-11-19T23:00:01Z');
  assert.equal((await ads.status('player','duel')).watched,0,'Reinicio a medianoche de Madrid');
  await assert.rejects(ads.complete('player','ranked',oldTicket.ticket),{status:409});

  // Una espera cumplida vale todo el día, no se acumula y no se cobra dos veces.
  clock=Date.parse('2026-11-19T10:00:00Z');
  const patient=createContinuations({store:fileContinuations(),now:()=>clock});
  assert.equal((await patient.status('player','duel')).waiting,null);
  const waited=await patient.prepare('player','duel');
  assert.equal((await patient.status('player','duel')).waiting,waited.ticket);
  clock+=12*3600_000;
  assert.equal((await patient.prepare('player','duel')).ticket,waited.ticket,'Pedir otro recibo devuelve el que falta por cobrar');
  await patient.complete('player','duel',waited.ticket);await patient.complete('player','duel',waited.ticket);
  assert.equal((await patient.status('player','duel')).watched,1);assert.equal((await patient.status('player','duel')).waiting,null);
  const unpaid=await patient.prepare('player','duel');clock+=59_999;
  await assert.rejects(patient.complete('player','duel',unpaid.ticket),{status:409},'Sin el tiempo cumplido no hay partida');

  // Un fallo después de consumir el recibo no obliga a ver otro anuncio.
  clock=Date.parse('2026-11-19T10:00:00Z');
  const recoveryStore=fileContinuations(),put=recoveryStore.put;
  let failSave=true;
  recoveryStore.put=async(scope,date,player,key,...rest)=>{
    if(key.startsWith('daily:')&&failSave){failSave=false;throw Error('Fallo de persistencia simulado')}
    return put(scope,date,player,key,...rest);
  };
  const recovery=createContinuations({store:recoveryStore,now:()=>clock,questions:()=>getDay('2026-11-18',{persist:false}).questions});
  const recoveryAd=await recovery.prepare('learner','daily');clock+=15000;
  await recovery.complete('learner','daily',recoveryAd.ticket);
  await assert.rejects(recovery.handle('learner',{action:'reto-extra',ticket:recoveryAd.ticket}),/Fallo de persistencia/);
  const recovered=await recovery.prepare('learner','daily');
  assert.equal(recovered.watch,false);assert.equal(recovered.ticket,recoveryAd.ticket);
  const recoveredGame=await recovery.handle('learner',{action:'reto-extra',ticket:recovered.ticket});
  const sameGame=await recovery.handle('learner',{action:'reto-extra',ticket:recovered.ticket});
  assert.equal(sameGame.id,recoveredGame.id);assert.equal((await recovery.status('learner','daily')).watched,1);

  clock=Date.parse('2026-11-19T10:00:00Z');
  const store=fileStore(path.join(directory,'api','answers.json')),duels=memoryDuels();
  const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'prueba@example.test',player},cookies:[]}:null}};
  const api=createApi({store:{...store,duels},persistDays:false,now:()=>clock,auth,log:()=>{}});
  async function post(route,player,body){
    const headers={'Content-Type':'application/json',cookie:`faraday_sesion=${player}`};
    const response=await api.handle(new Request('http://faraday.test/api/'+route,{method:'POST',headers,body:JSON.stringify(body)}));
    return {status:response.status,data:await response.json()};
  }
  const ad=(player,action,mode,extra={})=>post('continuacion',player,{action,mode,...extra});
  const duel=(player,action,extra={})=>post('duelo',player,{player,action,name:'Prueba',...extra});
  async function watch(player,mode,seconds){
    const pending=await ad(player,'preparar',mode);assert.equal(pending.status,200);assert.equal(pending.data.seconds,seconds);
    clock+=seconds*1000;
    assert.equal((await ad(player,'completar',mode,{date:day,ticket:pending.data.ticket})).status,200);
    return pending.data.ticket;
  }
  const player=randomUUID();
  for(let index=0;index<5;index++)await duels.create({id:randomUUID(),code:'AAAAA'+index,status:'finished',createdAt:clock,seenAt:clock,
    players:[{hash:hash(player),name:'Prueba',hp:1},{hash:'other-'+index,name:'Ejemplo',hp:0}],questions:['q'],rounds:[],winner:0});
  assert.equal((await duel(player,'crear')).status,403);
  const ticket=await watch(player,'duel3',15);
  assert.deepEqual((await duel(player,'limite')).data,{plus:false,limit:6,played:5});
  await ad(player,'completar','duel3',{date:day,ticket});assert.equal((await duel(player,'limite')).data.limit,6);
  const made=await duel(player,'crear',{size:3});assert.equal(made.status,200);
  await duel(randomUUID(),'unirse',{code:made.data.code});await duel(randomUUID(),'unirse',{code:made.data.code});
  assert.equal((await duel(player,'limite')).data.played,6);assert.equal((await duel(player,'crear')).status,403);
  await watch(player,'ranked',15);
  assert.equal((await duel(player,'buscar',{mode:'ranked',level:1})).status,403,'El anuncio no quita el desbloqueo por nivel');

  const learner=randomUUID();
  assert.equal((await ad(learner,'preparar','daily')).status,409);
  const official=getDay(day,{persist:false});
  for(const question of official.questions)assert.equal((await post('answers',learner,{player:learner,question:question.id,guess:question.answer})).status,200);
  const normalBefore=await store.byPlayer(hash(learner));
  const dailyTicket=await watch(learner,'daily',15);
  const created=await ad(learner,'reto-extra','daily',{ticket:dailyTicket});assert.equal(created.status,200);
  assert.equal(created.data.practice,true);assert.equal(created.data.questions.length,3);
  assert(created.data.questions.every(q=>!official.questions.some(other=>other.id===q.id)));
  const id=created.data.id;
  const resume=await ad(learner,'preparar','daily');assert.equal(resume.data.watch,false);assert.equal(resume.data.id,id);
  assert.equal((await ad(learner,'responder-extra','daily',{id,index:2,guess:1})).status,409);
  for(let index=0;index<3;index++){
    const response=await ad(learner,'responder-extra','daily',{id,index,guess:created.data.questions[index].answer});
    assert.equal(response.status,200);assert.equal(response.data.guesses.length,index+1);
  }
  const duplicate=await ad(learner,'responder-extra','daily',{id,index:0,guess:999});
  assert.equal(duplicate.data.guesses[0],created.data.questions[0].answer,'La primera respuesta se conserva');
  assert.deepEqual(await store.byPlayer(hash(learner)),normalBefore,'Las prácticas no contaminan respuestas oficiales');
  assert.equal(await store.community.progress(hash(learner)),null,'No hay faradios ni premios por prácticas');
  assert.equal((await ad(learner,'preparar','daily')).data.seconds,60);
  assert.equal((await ad(player,'reto-extra','daily',{ticket:dailyTicket})).status,409,'No se puede usar el recibo ajeno');
  await store.community.setSubscription(hash(learner),clock+86400000);
  assert.equal((await ad(learner,'preparar','daily')).data.watch,false);
  const paid=await ad(learner,'reto-extra','daily');assert.equal(paid.status,200);assert.notEqual(paid.data.id,id);
  assert.equal((await ad(learner,'estado','daily')).data.watched,1,'Plus no cuenta como anuncio');
  console.log('continuaciones: 15/60 s, ilimitadas, cuotas, concurrencia, persistencia, Plus y prácticas sin premios correctos');
}finally{fs.rmSync(directory,{recursive:true,force:true})}

// En el navegador (dist/continuations.js): una respuesta que no es JSON no se enseña con el texto en inglés.
{
  const toasts=[];
  const page={window:{},document:{addEventListener(){},querySelectorAll:()=>[],documentElement:{}},MutationObserver:class{observe(){}},showToast:message=>toasts.push(message),escapeHtml:String};
  vm.runInNewContext(fs.readFileSync(new URL('../dist/continuations.js',import.meta.url),'utf8'),page);
  const failures=[new SyntaxError("Unexpected token '<'"),Error('Aviso del servidor')];
  page.window.Continuations.register('trends',()=>{},async()=>{throw failures.shift()});
  await page.window.Continuations.play('trends');
  await page.window.Continuations.play('trends');
  assert.deepEqual(toasts,['No se pudo continuar. Inténtalo de nuevo.','Aviso del servidor']);
}

// En el navegador: una espera cumplida no se pierde por la red, ni por la X, ni por cerrar la app, y no se cobra dos veces.
{
  const source=fs.readFileSync(new URL('../dist/continuations.js',import.meta.url),'utf8'),KEY='faraday:recibos';
  const tick=()=>new Promise(resolve=>setTimeout(resolve,5));
  // Página de mentira con un servidor que lleva un recibo por modalidad. server.down: sin red.
  function open({app=true,mode='trends',storage={},server={}}={}){
    const page={storage,server,mode,toasts:[],waits:[],calls:[],played:0,now:1e12,slot:{dataset:{continueSlot:mode},innerHTML:''}},heard={},timers=new Map();let count=0;
    Object.assign(server,{seconds:15,pending:null,ready:false,down:false,...server});
    const on=(name,run)=>(heard[name]??=[]).push(run);
    page.emit=(name,event={})=>Promise.all((heard[name]||[]).map(run=>run(event)));
    page.click=selector=>page.emit('click',{target:{closest:asked=>asked===selector?{dataset:{retryContinue:mode,watchContinue:mode},closest:()=>null}:null}});
    page.pass=ms=>{page.now+=ms;for(const [id,timer] of timers)if(timer.at<=page.now){timers.delete(id);timer.run()}};
    const context={document:{addEventListener:on,querySelectorAll:()=>[page.slot],documentElement:{}},addEventListener:on,
      localStorage:{getItem:key=>storage[key]??null,setItem:(key,value)=>{storage[key]=value}},todayKey:'2026-12-29',playerReady:Promise.resolve(),
      Date:class extends Date{static now(){return page.now}},setTimeout:(run,ms)=>{timers.set(++count,{at:page.now+ms,run});return count},clearTimeout:id=>timers.delete(id),
      MutationObserver:class{observe(){}},AbortSignal,showToast:message=>page.toasts.push(message),escapeHtml:String,
      Ads:{rewarded:({seconds})=>new Promise(resolve=>page.waits.push({seconds,close:resolve}))},
      fetch:async(_,{body})=>{
        const {action,ticket}=JSON.parse(body);page.calls.push(action);
        if(server.down)throw new TypeError('Load failed');
        const state={date:'2026-12-29',seconds:server.seconds,ready:server.ready,waiting:server.pending,fresh:server.fresh};
        if(action==='estado')return Response.json(state);
        if(action==='cancelar'){server.pending=null;return Response.json({})}
        if(action==='completar'){
          if(server.pending!==ticket)return Response.json({error:'Completa el anuncio antes de continuar.'},{status:409});
          server.pending=null;server.ready=true;return Response.json({ticket});
        }
        if(server.ready)return Response.json({...state,watch:false});
        server.pending??='recibo-'+page.calls.length;return Response.json({...state,watch:true,ticket:server.pending});
      }};
    if(app)context.FaradayApp={anuncios:false,conectada:true};
    context.window=context;vm.runInNewContext(source,context);
    context.Continuations.register(mode,()=>{page.played++;server.ready=false});
    page.kept=()=>JSON.parse(storage[KEY]||'{}')[mode];
    page.play=async()=>{page.result=context.Continuations.play(mode);await tick()};
    page.close=async watched=>{page.waits.at(-1).close(watched);await page.result;await tick()};
    return page;
  }

  // Sin red justo al cobrar: se guarda, se dice, y al volver se juega sin esperar otra vez.
  for(const [app,saved] of [[true,'Tu recarga está guardada.'],[false,'El anuncio ya visto cuenta.']]){
    const page=open({app});await tick();await page.play();page.pass(15000);page.server.down=true;await page.close(true);
    assert.deepEqual(page.toasts,['Se ha ido la corriente. '+saved]);assert(page.kept());assert(!page.calls.includes('cancelar'));
    assert.match(page.slot.innerHTML,new RegExp(saved));
    // «Reintentar» sin red vuelve a decir lo mismo en vez de quedarse en «Consultando la opción de continuar…».
    await page.click('[data-retry-continue]');await tick();assert.doesNotMatch(page.slot.innerHTML,/Consultando/);assert.match(page.slot.innerHTML,/Reintentar/);
    page.server.down=false;await page.emit(app?'faraday:red':'online',{detail:{conectada:true}});await tick();
    assert.match(page.slot.innerHTML,/Continuar la partida desbloqueada/);
    await page.play();await page.result;await tick();
    assert.equal(page.played,1);assert.equal(page.waits.length,1,'No se espera dos veces');assert.equal(page.kept(),undefined);
    assert.equal(page.calls.filter(action=>action==='completar').length,2);assert.doesNotMatch(page.slot.innerHTML,/desbloqueada/,'Un recibo, una partida');
  }

  // Cerrar con la X: antes de tiempo se cancela; ya completa, la partida espera, también al abrir la app más tarde.
  let page=open();await page.play();page.pass(14000);await page.close(false);
  assert.equal(page.calls.at(-2),'cancelar');assert.equal(page.kept(),undefined);assert.match(page.slot.innerHTML,/Recargar 15/);
  await page.play();page.pass(15000);await page.close(false);
  assert.equal(page.played,0);assert.equal(page.calls.filter(action=>action==='cancelar').length,1);assert.match(page.slot.innerHTML,/Continuar la partida desbloqueada/);
  page=open({storage:page.storage,server:page.server});page.pass(3*3600_000);await tick();assert.match(page.slot.innerHTML,/Continuar la partida desbloqueada/);
  await page.play();await page.result;assert.equal(page.played,1);assert.equal(page.waits.length,0);

  // La app se cierra a mitad: al volver solo queda lo que faltaba. En la web, el anuncio se ve entero.
  for(const [app,left] of [[true,9],[false,15]]){
    page=open({app});await page.play();const {storage,server}=page;page=open({app,storage,server});page.pass(6000);
    await page.play();assert.equal(page.waits[0].seconds,left);
  }

  // Un recibo que el servidor rechaza se olvida: no deja la modalidad atascada. El de ayer ni se manda.
  page=open({storage:{[KEY]:JSON.stringify({trends:{date:'2026-12-29',ticket:'ajeno',until:1}})}});await page.play();
  assert.equal(page.kept().ticket,page.server.pending);assert.equal(page.waits.length,1);
  page=open({storage:{[KEY]:JSON.stringify({trends:{date:'2026-12-28',ticket:'ayer',until:1}})}});await page.play();assert(!page.calls.includes('completar'));

  // En los duelos el recibo suma al cupo: se cobra y se juega, sin pedir otro.
  page=open({mode:'duel'});await page.play();page.pass(15000);await page.close(false);assert.match(page.slot.innerHTML,/Continuar la partida desbloqueada/);
  await page.play();await page.result;assert.equal(page.played,1);assert.equal(page.calls.filter(action=>action==='preparar').length,1);

  // Archivo Vivo dice cuántas fotos nuevas quedan antes de hacer esperar.
  for(const [fresh,button,note] of [[3,/y jugar con otras tres fotos/,null],[1,/y jugar con otras tres fotos/,/Solo una es nueva/],[0,/y repetir tres fotos/,/Ya has visto todas las fotos: estas tres se repiten/]]){
    page=open({mode:'archivo-vivo'});await tick();page.server.fresh=fresh;
    const slot=page.slot;delete slot.dataset.continueKey;page.emit('faraday:plan');await tick();
    assert.match(slot.innerHTML,button);if(note)assert.match(slot.innerHTML,note);else assert.doesNotMatch(slot.innerHTML,/nueva|repit/);
  }
}
