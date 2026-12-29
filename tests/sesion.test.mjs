// Sesión caducada y cuentas a medias (decisión 0155): ejecuta progress.js y community.js de verdad contra la API de verdad,
// con la pantalla y el reloj simulados. Con la sesión caducada no se celebra ni se vacía nada y lo pendiente se cobra al
// volver a entrar; un reto hecho sin cuenta y subido a ella se cobra una vez; el saldo viejo y la misión ya recogida.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';

const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-sesion-'));
const day='2026-11-09';let clock=Date.parse(day+'T10:00:00Z');
const auth={async current(request,cookie){const player=cookie(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const api=createApi({playedDays:async()=>200,store:fileStore(path.join(directory,'answers.json')),persistDays:false,now:()=>clock,auth,log:()=>{}});
async function post(route,body,player,signed=true){
  const response=await api.handle(new Request('http://casi.test'+route,{method:'POST',headers:{'Content-Type':'application/json',...(signed?{cookie:'faraday_sesion='+player}:{})},body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
const server=async player=>(await post('/api/progreso',{action:'leer'},player)).data;
const questions=(all=>(Array.isArray(all)?all:all.days).find(one=>(one.id||one.date)===day).questions)(JSON.parse(read('questions.json')));
const answer=async player=>{for(const q of questions)assert.equal((await post('/api/answers',{question:q.id,player,guess:q.answer},player,false)).status,200)};

const engine=['avatar.js','casi.js','chests.js','celebrations.js','medals.js','stats.js','progress.js'].map(read),hook='window.Progress={';
engine[engine.length-1]=engine.at(-1).replace(hook,()=>'window.Probe={attach,push,balance,state:()=>state,save};'+hook);
const node=()=>{const own=new Map();return new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>'':key===Symbol.iterator?function*(){}:key==='then'?undefined:key==='length'?0:own.has(key)?own.get(key):own.set(key,node()).get(key),set:(_,key,value)=>{own.set(key,value);return true},apply:()=>node()})};
const idle=async()=>{for(let i=0;i<60;i++)await new Promise(setImmediate)};

// Una carga de la app. net.gone = la sesión ha dejado de valer; boot = lo que avisa community.js al abrir (con cuenta se enlaza).
async function open(storage,player,{gone=false,page={},reply=null}={}){
  const heard={},shell=node(),net={gone,fake:reply},toasts=[],logins=[];shell.hidden=true;let timers=[],me=player;
  const document=Object.assign(node(),{hidden:false,querySelector:page.over||(()=>null),querySelectorAll:()=>[],addEventListener:(type,run)=>(heard[type]??=[]).push(run),dispatchEvent:event=>{for(const run of heard[event.type]||[])run(event)}});
  const context={console,URLSearchParams,playerReady:Promise.resolve(),playerId:()=>me,location:{search:'',pathname:'/'},history:node(),ChestOpen:node(),showToast:text=>toasts.push(text),document,Auth:{open:()=>logins.push(1)},
    localStorage:{getItem:key=>storage.has(key)?storage.get(key):null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
    $:selector=>selector==='#profile-shell'?shell:selector==='#auth-dialog'?null:node(),CustomEvent:class{constructor(type,init){Object.assign(this,{type,...init})}},setTimeout:run=>timers.push(run),clearTimeout:id=>{if(id)timers[id-1]=null},setInterval:()=>0,
    requestAnimationFrame:()=>0,matchMedia:()=>({matches:true,addEventListener(){}}),IntersectionObserver:class{observe(){}disconnect(){}},AbortSignal:{timeout:()=>undefined},
    fetch:async(route,{body})=>{
      const data=JSON.parse(body);await net.wait?.(data);
      const {status,data:reply}=net.fake?.(data)||await post(route,data,me,!net.gone);await net.after?.(data);
      return {ok:status<400,status,json:async()=>reply};
    }};
  Object.assign(context,page);context.window=context;context.addEventListener=()=>{};vm.createContext(context);context.clock=()=>++clock;vm.runInContext('{const Real=Date;Date=class extends Real{constructor(...given){super(...(given.length?given:[clock()]))}static now(){return clock()}}}',context);
  for(const source of engine)vm.runInContext(source,context);
  const app={net,Probe:context.Probe,toasts,logins,state:()=>context.Probe.state(),Progress:context.Progress,
    tell(type,detail){document.dispatchEvent({type,detail})},
    as(other){me=other},
    async settle(){for(let i=0;i<4;i++){const due=timers;timers=[];for(const run of due)run?.();await idle()}}};
  if(gone)app.tell('faraday:cuenta',{account:null});else await context.Probe.attach();
  await idle();return app;
}
const claims=storage=>JSON.parse(storage.get('casi-casi:progreso:cuenta')||'{}').claims||{};
const reto={day,today:true,average:1};

// La sesión caduca a mitad del reto: no se celebra lo que no se ha cobrado, al reabrir sigue todo y se cobra al entrar.
{
  const player=randomUUID(),storage=new Map();
  let app=await open(storage,player);await app.settle();
  const before=await server(player),had={coins:app.state().coins};
  app.net.gone=true;app.tell('faraday:answer',{day,question:questions[0].id,factor:1});await app.settle();
  assert(app.Progress.expired(),'El primer 401 la da por caducada');assert(app.logins.length,'Y se invita a entrar');had.xp=app.state().xp;
  await answer(player);app.logins.length=0;app.toasts.length=0;app.tell('faraday:day',reto);await app.settle();
  assert(app.toasts.some(text=>/sesión ha caducado/.test(text)),app.toasts.join(' | '));
  assert(!app.toasts.some(text=>/\+\d+ ≈|\+\d+ XP|Nivel \d/.test(text)),'No se celebra nada: '+app.toasts.join(' | '));
  assert(app.logins.length,'Al acabar el reto se vuelve a invitar');
  assert.equal(app.state().coins,had.coins);assert.equal(app.state().xp,had.xp);assert.deepEqual([...app.state().days],[day]);assert.deepEqual(Object.keys(claims(storage)),[day]);
  app.toasts.length=0;assert.equal(await app.Progress.ask('comprar-cofre',{type:'chispa'},'No se pudo comprar.'),null);assert(/sesión ha caducado/.test(app.toasts.at(-1)));
  assert.deepEqual(await server(player),before,'La cuenta no se ha tocado');
  // Cerrar y abrir la app: el servidor ya no ve sesión, y aquí no se vacía nada.
  app=await open(storage,player,{gone:true});await app.settle();
  assert(app.Progress.expired());assert(app.Progress.linked());assert(app.logins.length);assert.deepEqual([...app.state().days],[day]);assert.equal(app.state().coins,had.coins);assert.deepEqual(Object.keys(claims(storage)),[day]);
  // Vuelve a entrar en la misma cuenta: se junta y se cobra el reto de aquel día, una vez.
  app=await open(storage,player);await app.settle();await app.settle();
  assert(!app.Progress.expired());const after=await server(player);
  assert(after.coins>before.coins,'Se cobra el reto pendiente');assert.equal(app.state().coins,after.coins);assert.deepEqual(after.state.days,[day]);assert.deepEqual(claims(storage),{});
  const again=await open(storage,player);await again.settle();assert.equal((await server(player)).coins,after.coins,'No se paga dos veces');

  // En cambio, «Cerrar sesión» (el navegador pasa a ser otro jugador) sí empieza de cero.
  again.as(randomUUID());again.tell('faraday:cuenta',{account:null});await again.settle();
  assert(!again.Progress.expired());assert(!again.Progress.linked());assert.deepEqual([...again.state().days],[]);
}
// La cuenta se borró desde otro aparato: aquí se avisa; si se entra y es una cuenta nueva, lo de la borrada no vuelve.
{
  const player=randomUUID(),storage=new Map();
  let app=await open(storage,player);app.tell('faraday:day',{day:'2026-11-01',today:false,average:2});await app.settle();
  app=await open(storage,player,{gone:true});assert.deepEqual([...app.state().days],['2026-11-01']);
  // back = vuelve de entrar con Google, que recarga la página: aquí ya no consta que hubiera caducado.
  for(const back of [false,true]){
    const sent=[],wiped=[],page={wipeDevice:(...given)=>wiped.push(given)},reply=data=>data.action==='leer'?{status:200,data:{coins:0,state:null,rev:null}}:data.action==='guardar'?(sent.push(data.state),{status:200,data:{coins:0}}):null;
    const here=await open(new Map(storage),player,{gone:!back,page,reply});
    if(!back){here.net.gone=false;here.tell('faraday:cuenta',{account:{email:'x@y.z'}})}await here.settle();
    assert.deepEqual(wiped,[[player,'otro']],'Se vacía el navegador entero');assert.equal(sent.length,0,'Nada de la borrada se vuelve a subir');
  }
}
// Antes de invitar a entrar se pregunta si la cuenta sigue (si se borró, community.js vacía y recarga), y nunca en mitad de una partida.
{
  const player=randomUUID();let asked=0,playing=true;
  const app=await open(new Map(),player,{page:{syncPlayer:async()=>{asked++},over:selector=>playing&&/dialog\[open\]/.test(selector)?{}:null,}});await app.settle();
  app.net.gone=true;app.Progress.spend(1);await app.settle();await app.settle();
  assert(app.Progress.expired());assert.equal(asked,0);assert.equal(app.logins.length,0,'Con Ascensión abierta se espera');
  playing=false;await app.settle();assert(asked);assert.equal(app.logins.length,0,'Aún no se sabe si se borró');
  app.tell('faraday:cuenta',{account:null,available:true});await app.settle();assert.equal(app.logins.length,1);
  app.tell('faraday:cuenta',{account:null,available:true});await app.settle();assert.equal(app.logins.length,1,'No insiste cada vez que se vuelve');
}
// Volver a la app pide el estado una vez, y lo que ya se contestó no se anuncia como recuperado.
{
  const player=randomUUID(),app=await open(new Map(),player);await app.settle();let states=0;
  app.net.fake=data=>{if(data.action==='estado')states++;return null};clock+=120000;
  app.tell('visibilitychange');await app.settle();assert.equal(states,1);
  let free;app.net.fake=data=>data.action==='comprar-cofre'?{status:409,data:{}}:data.action==='estado'&&data.ops?{status:200,data:{done:data.ops}}:null;
  app.net.wait=data=>data.action==='estado'?new Promise(done=>free=done):null;
  const buy=app.Progress.ask('comprar-cofre',{type:'chispa'},'x');app.Progress.syncItems();await buy;free();await idle();app.net.wait=null;
  assert(!app.toasts.some(text=>/sí llegó a hacerse/.test(text)),app.toasts.join(' | '));
}
// Leer el saldo a la vez que viaja un guardado no resta dos veces lo gastado.
{
  const player=randomUUID(),app=await open(new Map(),player);await app.settle();const had=app.state().coins;let free;
  app.net.after=data=>data.action==='guardar'?new Promise(done=>free=done):null;
  app.Progress.spend(10);const saving=app.Probe.push();for(let i=0;i<40&&!free;i++)await idle();
  await app.Probe.balance();free();await saving;app.net.after=null;await app.settle();
  assert.equal(app.state().coins,had-10);assert.equal((await server(player)).coins,had-10);
}
// Un reto de hoy hecho sin cuenta y subido a la cuenta: cuenta como jugado y se cobra una sola vez.
{
  const player=randomUUID(),storage=new Map();
  let app=await open(storage,player);await app.settle();const before=(await server(player)).coins;
  await answer(player);const subido={day,average:1,owner:player};
  app.tell('faraday:subido',subido);await app.settle();await app.settle();
  const after=await server(player);assert(after.coins>before,'Premio de hoy');assert.deepEqual(after.state.days,[day]);assert.equal(app.state().streak.count,1);
  assert.equal(app.state().missions.day.progress['reto-hoy'],1);assert(!app.toasts.some(text=>/Reto completado/.test(text)));
  app.tell('faraday:subido',subido);await app.settle();app.tell('faraday:day',reto);await app.settle();assert.equal((await server(player)).coins,after.coins);
}
// El saldo se quedó viejo (gastado en otro aparato): al rechazar la compra se pone el de la cuenta.
{
  const player=randomUUID(),web=await open(new Map(),player);await web.settle();
  const phone=await open(new Map(),player);await phone.settle();
  web.Progress.spend(60,'otros');await web.settle();const real=(await server(player)).coins;assert(phone.state().coins>real);
  phone.net.fake=data=>data.action==='comprar'?{status:402,data:{error:'No te llegan los faradios.',code:'saldo'}}:null;
  assert.equal(await phone.Progress.ask('comprar',{item:'hat:x'},'No se pudo comprar.'),null);assert.equal(phone.state().coins,real);assert(/No te llegan/.test(phone.toasts.at(-1)));
  // Una misión que ya se recogió en otro aparato sale como recogida en cuanto se pregunta el estado.
  const id=phone.state().missions.day.ids[1];
  phone.net.fake=data=>data.action==='estado'?{status:200,data:{missions:[{id,claimed:true}]}}:null;
  await phone.Progress.syncItems();await idle();assert(phone.state().missions.day.claimed.includes(id));
}
// community.js avisa de que ha subido el reto de hoy entero; uno a medias o de otro día no cuenta.
{
  const player=randomUUID(),saved=new Map([['casi-casi:anonymous-player',player]]),told=[];
  const page={console,crypto:globalThis.crypto,AbortSignal,sessionGuesses:new Map(),setInterval(){},setTimeout(){},CustomEvent:class{constructor(type,init){Object.assign(this,{type,...init})}},todayKey:day,DAYS:[{id:day,questions}],
    localStorage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)},renderWeek(){},
    document:{hidden:false,addEventListener(){},dispatchEvent:event=>{if(event.type==='faraday:subido')told.push(event.detail)},getElementById:()=>null},
    fetch:async(route,{body}={})=>{const {status,data}=await post(route,JSON.parse(body),player);return {ok:status<400,status,json:async()=>data}}};
  page.window=page;vm.createContext(page);vm.runInContext(read('community.js'),page);await idle();page.playerId();
  saved.set('casi-casi:v2:'+day,JSON.stringify(questions.slice(0,2).map(q=>q.answer)));await page.uploadLocalDays({});assert.equal(told.length,0);
  saved.set('casi-casi:v2:'+day,JSON.stringify(questions.map(q=>q.answer)));await page.uploadLocalDays({});
  assert.equal(told.length,1);assert.equal(told[0].day,day);assert.equal(told[0].average,1);
  page.todayKey='2026-11-10';await page.uploadLocalDays({});assert.equal(told.length,1);
}
fs.rmSync(directory,{recursive:true,force:true});
console.log('OK: sesión caducada sin celebrar ni vaciar, reto subido cobrado una vez, saldo y misión al día.');
