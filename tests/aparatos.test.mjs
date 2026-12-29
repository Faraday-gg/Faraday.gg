// Dos aparatos con la misma cuenta (decisión 0155): ejecuta progress.js y community.js de verdad contra la API de verdad, con
// la pantalla y el reloj simulados. Lo jugado en uno y en otro se suma, y abrir uno con datos viejos no borra lo del otro.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore,supabaseStore} from '../lib/stores.mjs';

const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-aparatos-'));
let clock=Date.parse('2026-12-29T10:00:00Z');
const day='2026-11-09',auth={async current(request,cookie){const player=cookie(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const api=createApi({playedDays:async()=>200,store:fileStore(path.join(directory,'answers.json')),persistDays:false,now:()=>clock,auth,log:()=>{}});
async function post(route,body,player){
  const response=await api.handle(new Request('http://casi.test'+route,{method:'POST',headers:{'Content-Type':'application/json',cookie:'faraday_sesion='+player},body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
const engine=['avatar.js','casi.js','chests.js','celebrations.js','medals.js','stats.js','progress.js'].map(read),hook='window.Progress={';
engine[engine.length-1]=engine.at(-1).replace(hook,()=>'window.Probe={attach,push,sync:syncServer,state:()=>state,save,try(slot,id){trying=Avatar.find(slot,id)}};'+hook);
const node=()=>{const own=new Map();return new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>'':key===Symbol.iterator?function*(){}:key==='then'?undefined:key==='length'?0:own.has(key)?own.get(key):own.set(key,node()).get(key),set:(_,key,value)=>{own.set(key,value);return true},apply:()=>node()})};
const idle=async()=>{for(let i=0;i<60;i++)await new Promise(setImmediate)};
// Pestañas: varias cargas sobre el mismo almacenamiento. Como en el navegador, lo que escribe una avisa a las demás con
// «storage», que escucha app.js (el de verdad).
const PLAYER='casi-casi:anonymous-player',onStorage=read('app.js').match(/addEventListener\('storage',event=>\{[\s\S]*?\n\}\);/)[0],tabsOf=new WeakMap();

// Una carga de la app sobre el almacenamiento de un aparato. net.lost = el servidor recibe el guardado, pero la respuesta se pierde.
async function open(storage,player,{signed=true,off=false}={}){
  const heard={},shell=node(),sent=[],toasts=[],net={lost:false,off,ahead:0},clicks=[];shell.hidden=true;shell.addEventListener=(type,run)=>{if(type==='click')clicks.push(run)};let timers=[],me=player,reloads=0;
  const tabs=tabsOf.get(storage)||tabsOf.set(storage,[]).get(storage),tab={heard};tabs.push(tab);
  const write=(key,value)=>{if(value!==null&&storage.full?.has(key))throw Error('lleno');const oldValue=storage.get(key)??null;if(value===null)storage.delete(key);else storage.set(key,value);
    if(oldValue!==value)for(const other of tabs)if(other!==tab)for(const run of other.heard.storage||[])run({key,oldValue,newValue:value})};
  const document=Object.assign(node(),{hidden:false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(type,run)=>(heard[type]??=[]).push(run),dispatchEvent:event=>{for(const run of heard[event.type]||[])run(event)}});
  const context={console,URLSearchParams,playerReady:Promise.resolve(),playerId:()=>me,location:{search:'',pathname:'/',reload(){reloads++}},history:node(),ChestOpen:node(),showToast:text=>toasts.push(text),document,
    localStorage:{getItem:key=>storage.has(key)?storage.get(key):null,setItem:(key,value)=>write(key,String(value)),removeItem:key=>write(key,null)},
    $:selector=>selector==='#profile-shell'?shell:selector==='#auth-dialog'?null:node(),CustomEvent:class{constructor(type,init){Object.assign(this,{type,...init})}},setTimeout:run=>timers.push(run),clearTimeout:id=>{if(id)timers[id-1]=null},setInterval:()=>0,
    requestAnimationFrame:()=>0,matchMedia:()=>({matches:true,addEventListener(){}}),IntersectionObserver:class{observe(){}disconnect(){}},AbortSignal:{timeout:()=>undefined},
    fetch:async(route,{body})=>{
      const data=JSON.parse(body);sent.push(data.action);if(net.off||net.down?.includes(data.action))throw Error('sin red');
      const {status,data:answer}=net.fake?.[data.action]?{status:200,data:net.fake[data.action]}:await post(route,data,me);if(net.hold)await new Promise(go=>net.hold.push(go));if(net.lost&&data.action==='guardar')throw Error('respuesta perdida');
      return {ok:status<400,status,json:async()=>answer};
    }};
  context.window=context;context.addEventListener=(type,run)=>(heard[type]??=[]).push(run);vm.createContext(context);context.clock=()=>++clock+net.ahead;vm.runInContext('{const Real=Date;Date=class extends Real{constructor(...given){super(...(given.length?given:[clock()]))}static now(){return clock()}}}',context);
  for(const source of [onStorage,...engine])vm.runInContext(source,context);
  const app={sent,net,toasts,context,attach:()=>context.Probe.attach(),
    // Tocar «Comprar» con una pieza a prueba.
    async tapBuy(key){context.Probe.try(...key.split(':'));const target={dataset:{},hasAttribute:name=>name==='data-buy'};for(const run of clicks)run({target:{closest:()=>target}});await app.settle()},
    sync:()=>context.Probe.sync(),reloads:()=>reloads,store:context.localStorage,as(other){me=other},state:()=>context.Probe.state(),Progress:context.Progress,
    tell(type,detail){document.dispatchEvent({type,detail})},
    async settle(){for(let i=0;i<4;i++){const due=timers;timers=[];for(const run of due)run?.();await idle()}},
    async back(){clock+=60000;document.hidden=true;app.tell('visibilitychange');await idle();document.hidden=false;app.tell('visibilitychange');await idle()},
    wear(slot,id){app.state().look[slot]=id;context.Probe.save()}};
  if(signed)await context.Probe.attach();await idle();return app;
}
const server=async player=>(await post('/api/progreso',{action:'leer'},player)).data;
const plays=(app,date,average=1.2)=>app.tell('faraday:day',{day:date,today:false,average});
const near=(app,question)=>app.tell('faraday:answer',{day,question,factor:1.05});

// Lo de la vuelta 2: la app tiene datos viejos, en la web se juega y se cambia de ropa, y se abre la app.
{
  const player=randomUUID(),web=new Map(),phone=new Map();
  let a=await open(web,player);plays(a,'2026-12-01');await a.settle();
  let b=await open(phone,player);assert.deepEqual([...b.state().days],['2026-12-01']);
  plays(a,'2026-12-02');near(a,'q1');a.wear('hair','cortina');await a.settle();
  const before=await server(player);assert.equal(before.state.look.hair,a.state().look.hair);
  b=await open(phone,player);
  assert(!b.sent.includes('guardar'),'Abrir sin cambios no guarda nada');assert.deepEqual(await server(player),before,'La cuenta queda igual');
  assert.deepEqual([...b.state().days].sort(),['2026-12-01','2026-12-02']);assert.equal(b.state().casi.n,1);assert.equal(b.state().look.hair,before.state.look.hair);
  // El Circuito, que se abre siempre, tampoco cuenta como cambio.
  b.Progress.circuitPrizes([],0);b.Progress.circuitCurrent([],10);await b.settle();assert(!b.sent.includes('guardar'));

  // Los dos cambian cosas a la vez, sin haberse visto: se suman días, contadores, misiones y medallas.
  const start={near:a.state().stats.near,archive:a.state().stats.archive,answers:a.state().plays.answers};
  plays(a,'2026-12-03');near(a,'q2');near(a,'q3');await a.settle();
  plays(b,'2026-12-04');near(b,'q4');b.state().medals.got['redondo-1']='2026-12-20';await b.settle();
  const both=(await server(player)).state;
  assert.deepEqual([...both.days].sort(),['2026-12-01','2026-12-02','2026-12-03','2026-12-04']);
  assert.equal(both.casi.n,4);assert.equal(both.stats.near,start.near+3);assert.equal(both.stats.archive,start.archive+2);assert.equal(both.plays.answers,start.answers+3);assert(both.medals.got['redondo-1']);
  const six=both.missions.day.ids.includes('seis')?both.missions.day.progress.seis:null;if(six!==null)assert.equal(six,4);

  // Al volver de segundo plano se pide lo último; lo que se cambia después no pisa nada.
  await a.back();assert.equal(a.state().casi.n,4);assert(a.state().medals.got['redondo-1']);
  b.wear('hair','tazon');await b.settle();const wore=(await server(player)).state.look.hair;
  await a.back();assert.equal(a.state().look.hair,wore,'La ropa, la última');near(a,'q5');await a.settle();
  const last=(await server(player)).state;assert.equal(last.look.hair,wore);assert.equal(last.casi.n,5);
}
// Racha de tres días seguidos: app, web y app.
{
  const player=randomUUID(),web=new Map(),phone=new Map(),noon=clock;
  const today=async(storage,date)=>{clock=Date.parse(date+'T10:00:00Z');const app=await open(storage,player);app.tell('faraday:day',{day:date,today:true,average:2});await app.settle();return app};
  await today(phone,'2026-12-29');await today(web,'2026-12-30');const app=await today(phone,'2026-12-31');
  assert.equal(app.state().streak.count,3);assert.equal(app.state().stats.streak,3);assert.equal(app.state().missions.week.progress['sem-retos']??3,3);
  const again=await open(web,player);assert.equal(again.state().streak.count,3);assert.equal(again.state().days.length,3);

  // Lo mismo sin red en la web: el día jugado allí se une después.
  const other=randomUUID(),one=new Map(),two=new Map();clock=Date.parse('2026-12-29T10:00:00Z');
  const x=await open(one,other),y=await open(two,other);x.tell('faraday:day',{day:'2026-12-29',today:true,average:2});await x.settle();
  await y.back();clock=Date.parse('2026-12-30T10:00:00Z');y.net.off=true;y.tell('faraday:day',{day:'2026-12-30',today:true,average:2});await y.settle();
  clock=Date.parse('2026-12-31T10:00:00Z');x.tell('faraday:day',{day:'2026-12-31',today:true,average:2});await x.settle();assert.equal((await server(other)).state.streak.count,1);
  y.net.off=false;await y.back();await y.settle();const joined=(await server(other)).state;assert.equal(joined.streak.count,3);assert.equal(joined.days.length,3);
  clock=noon;
}
// Un guardado que llega pero cuya respuesta se pierde no se cuenta dos veces.
{
  const player=randomUUID(),storage=new Map(),app=await open(storage,player);await app.settle();
  app.net.lost=true;near(app,'q1');await app.settle();assert.equal((await server(player)).state.stats.near,1);
  app.net.lost=false;near(app,'q2');await app.settle();assert.equal((await server(player)).state.stats.near,2);
  app.net.lost=true;near(app,'q3');await app.settle();const again=await open(storage,player);await again.settle();
  assert.equal(again.state().stats.near,3,'Tampoco si se cierra la app');assert.equal((await server(player)).state.stats.near,3);
}
// El servidor: la versión anterior se rechaza con lo último; una pestaña antigua, sin versión, tampoco pisa.
{
  const player=randomUUID(),save=extra=>post('/api/progreso',{action:'guardar',delta:0,...extra},player);
  assert.equal((await save({state:{v:1,days:['a']},rev:null,next:'version-1'})).status,200);
  assert.equal((await save({state:{v:1,days:['a','b']},rev:'version-1',next:'version-2'})).status,200);
  for(const extra of [{rev:'version-1',next:'version-3'},{rev:null,next:'version-3'},{}]){
    const {status,data}=await save({state:{v:1,days:[]},...extra});assert.equal(status,409);assert.equal(data.code,'version');assert.equal(data.rev,'version-2');assert.deepEqual(data.state,{v:1,days:['a','b']});
  }
  const two=await Promise.all(['x','y'].map(id=>save({state:{v:1,days:[id]},rev:'version-2',next:'version-'+id})));assert.deepEqual(two.map(one=>one.status).sort(),[200,409],'Dos a la vez: solo entra uno');
  // En Supabase la comprobación va en la misma petición que escribe.
  let asked=null;const cloud=supabaseStore({url:'https://x.supabase.test',key:'k',fetch:async(url,options)=>{asked={url:new URL(url),options};return Response.json([])}});
  assert.equal(await cloud.community.swapState('p',{v:1},'version-2'),null);assert.equal(asked.options.method,'PATCH');assert.equal(asked.url.searchParams.get('state->>rev'),'eq.version-2');
  await cloud.community.swapState('p',{v:1},null);assert.equal(asked.url.searchParams.get('state->>rev'),'is.null');
}
// Los días del reto llegan también al aparato que ya tenía la sesión abierta, y ante un 409 vale la respuesta guardada.
{
  const player=randomUUID(),saved=new Map([['casi-casi:anonymous-player',player]]),heard={},toasts=[],drawn=[];
  const questions=JSON.parse(read('questions.json')),found=(Array.isArray(questions)?questions:questions.days).find(one=>(one.id||one.date)===day).questions.map(q=>q.id);
  const answer=(index,guess)=>post('/api/answers',{question:found[index],player,guess},player);
  const page={Response,console,crypto:globalThis.crypto,AbortSignal,sessionGuesses:new Map(),setInterval(){},setTimeout(){},CustomEvent:class{constructor(type,init){Object.assign(this,{type,...init})}},activeDay:null,
    localStorage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)},showToast:text=>toasts.push(text),renderWeek(){drawn.push('portada')},syncGame(){},renderGame(){drawn.push('reto')},
    document:{hidden:false,addEventListener:(type,run)=>(heard[type]??=[]).push(run),dispatchEvent(){},getElementById:()=>({hidden:false,isConnected:true})},
    fetch:async(route,{body}={})=>{if(route==='/api/calendar')return {ok:false};const {status,data}=await post(route,JSON.parse(body),player);return {ok:status<400,status,json:async()=>data}}};
  page.getGuesses=()=>days();page.window=page;const days=()=>JSON.parse(saved.get('casi-casi:v2:'+day)||'[]');
  vm.createContext(page);page.clock=()=>clock;vm.runInContext('Date.now=clock',page);vm.runInContext(read('community.js'),page);await idle();assert.deepEqual(days(),[]);
  assert.equal((await answer(0,100000)).status,200);await page.syncPlayer();assert.deepEqual(days(),[100000],'Al abrir');
  await answer(1,60000);clock+=60000;for(const run of heard.visibilitychange)run();await idle();assert.deepEqual(days(),[100000,60000],'Al volver');
  // Sin red se respondió otra cosa aquí: manda lo guardado y lo de más se queda.
  saved.set('casi-casi:v2:'+day,'[1,2,3]');await page.syncPlayer();assert.deepEqual(days(),[100000,60000,3]);
  await answer(2,4700);page.activeDay={id:day};drawn.length=0;await page.loadDistribution({id:found[2],answer:4700},3);
  assert.deepEqual(days(),[100000,60000,4700]);assert(drawn.includes('reto'));assert.equal(toasts.length,1);
  // Otra pestaña ya guardó la cifra que vale y esta sigue enseñando la suya: se repinta y se avisa igual.
  await caso('una cifra en dos pestañas',async()=>{
    page.activeDay={id:day,questions:found.map(id=>({id}))};drawn.length=0;const said=toasts.length;page.document.getElementById=()=>({hidden:false,isConnected:false});
    await page.loadDistribution({id:found[2],answer:4700},3000);assert(drawn.includes('reto'),'Se repinta');assert.equal(toasts.length,said+1,'Y se avisa');
  });
  // Otra pestaña cierra sesión mientras se preguntaba: los días de la cuenta no se escriben para el invitado.
  const asked=page.syncPlayer();saved.set(PLAYER,randomUUID());saved.delete('casi-casi:v2:'+day);await asked;assert.deepEqual(days(),[],'Los días de la cuenta no pasan al invitado');
}
// El premio de un duelo que sigue en juego (eliminado de uno de tres) no se pierde por guardar varias veces antes del final.
{
  const player=randomUUID(),rival=randomUUID(),app=await open(new Map(),player);
  const duel=async(who,body)=>(await post('/api/duelo',{player:who,name:'Ana',...body},who)).data,made=await duel(player,{action:'crear'});
  await duel(rival,{action:'unirse',code:made.code});app.Progress.claim('duelo:'+made.id);await app.settle();
  for(let n=1;n<=8;n++){app.state().coins+=1;app.Progress.tally('x');app.wear('hair',n%2?'cortina':'tazon');await app.settle()}
  assert(app.sent.filter(action=>action==='premio').length>5,'Se ha pedido más de cinco veces con el duelo en juego');
  const before=(await server(player)).coins;await duel(rival,{action:'salir',id:made.id});
  app.wear('hair','cortina');await app.settle();app.wear('hair','tazon');await app.settle();
  assert((await server(player)).coins>=before+15,'Al acabar el duelo, se cobra');
}
// Dos pestañas con la misma cuenta: cada una junta con su propia base.
{
  const player=randomUUID(),web=new Map([[PLAYER,player]]),first=await open(web,player);await first.settle();
  // Volver a la primera no deshace la ropa cambiada en la segunda, ni al recargar.
  const second=await open(web,player);second.wear('hair','cortina');await second.settle();
  await first.back();await first.settle();
  assert.equal((await server(player)).state.look.hair,'cortina','La pestaña vieja no sube su ropa');assert.equal(first.state().look.hair,'cortina');
  const third=await open(web,player);await third.settle();assert.equal(third.state().look.hair,'cortina');
  // Jugando en las dos a la vez se suma todo.
  const before=(await server(player)).state;
  plays(first,'2026-12-01');near(first,'q1');plays(third,'2026-12-02');near(third,'q2');await first.settle();await third.settle();
  await first.back();await first.settle();
  const after=(await server(player)).state;
  assert.equal(after.plays.answers,before.plays.answers+2,'Las respuestas de las dos');assert.equal(after.stats.near,before.stats.near+2);
  assert.equal(after.stats.archive,before.stats.archive+2,'Las rondas de las dos');assert.deepEqual([...after.days].sort(),['2026-12-01','2026-12-02']);
  assert.equal(first.state().plays.answers,after.plays.answers);
}
// Cerrar sesión o borrar la cuenta en una pestaña: la otra se recarga y ya no escribe ni manda nada.
for(const erase of [false,true]){
  const player=randomUUID(),guest=randomUUID(),web=new Map([[PLAYER,player]]);
  const one=await open(web,player);plays(one,'2026-12-01');await one.settle();
  const two=await open(web,player);await two.settle();
  if(erase)for(const key of [...web.keys()])one.store.removeItem(key);
  one.as(guest);one.store.setItem(PLAYER,guest);
  assert(two.reloads()>0,'La otra pestaña se recarga');
  // Aquí «una» se recarga y juega sin cuenta.
  if(!erase){one.tell('faraday:cuenta',{account:null});await one.settle()}
  const alone=await open(web,guest,{signed:false});plays(alone,'2026-12-05');await alone.settle();
  const kept=[...web],asked=two.sent.length;
  // Si aún no se ha recargado y el jugador vuelve a ella (o juega), no toca nada.
  await two.back();plays(two,'2026-12-06');near(two,'q9');await two.settle();two.tell('faraday:cuenta',{account:null});await two.settle();
  assert.deepEqual([...web],kept,(erase?'Borrada':'Sesión cerrada')+': lo del invitado queda como estaba');assert.equal(two.sent.length,asked,'Y no se manda nada con el jugador anterior');
  assert.deepEqual(JSON.parse(web.get('casi-casi:progreso')).days,['2026-12-05']);
}
// Crear la cuenta no cambia de jugador: la pestaña de invitado se entera por el enlace, y lo que guarde no lo borra.
{
  const player=randomUUID(),web=new Map([[PLAYER,player]]),guest=await open(web,player,{signed:false});
  const account=await open(web,player);await account.settle();
  assert(guest.reloads()>0,'La pestaña sin cuenta se recarga');assert.equal(account.reloads(),0);
  const saved=web.get('casi-casi:progreso:cuenta');plays(guest,'2026-12-07');await guest.settle();
  assert.equal(web.get('casi-casi:progreso:cuenta'),saved,'El enlace con la cuenta sigue');
}
// Cuenta recién creada: la ropa cambiada sin red no se pierde porque el otro dispositivo juegue después.
{
  const player=randomUUID(),mine=await open(new Map(),player);await mine.settle();
  const other=await open(new Map(),player);await other.settle();
  mine.net.off=true;mine.wear('hair','cortina');await mine.settle();
  plays(other,'2026-12-01');await other.settle();
  mine.net.off=false;await mine.back();await mine.settle();
  assert.equal((await server(player)).state.look.hair,'cortina');assert.equal(mine.state().look.hair,'cortina');
}
// Una misión semanal no cuenta dos veces lo jugado en el otro dispositivo: manda la cifra del servidor.
{
  const player=randomUUID(),phone=await open(new Map(),player),web=await open(new Map(),player);await web.settle();
  const all=JSON.parse(read('questions.json')),days=Array.isArray(all)?all:all.days,asked=days.slice(0,2).flatMap(one=>one.questions.map(q=>({day:one.id||one.date,...q})));
  const send=async(app,list)=>{for(const q of list){assert.equal((await post('/api/answers',{question:q.id,player,guess:q.answer},player)).status,200);if(app)app.tell('faraday:answer',{day:q.day,question:q.id,factor:1})}};
  phone.net.off=true;for(const q of asked.slice(0,3))near(phone,q.id);await phone.settle();
  await send(web,asked.slice(3,6));await web.settle();
  phone.net.off=false;await send(null,asked.slice(0,3));await phone.sync(); // La app manda lo que quedó sin red y pide el estado.
  await phone.back();await phone.settle();await web.back();await web.settle();
  const real=(await post('/api/progreso',{action:'estado'},player)).data.missions.find(one=>one.id==='sem-cerca').progress;
  assert.equal(real,6);
  for(const app of [phone,web])assert.equal(app.state().missions.week.progress['sem-cerca'],real,'La cifra del servidor, sin sumarla otra vez');
  assert.equal((await server(player)).state.missions.week.progress['sem-cerca'],real);
}
// ---------- Revisión de la vuelta 3: casos entre los arreglos.
async function caso(name,run){const only=process.env.CASO;if(only&&!name.includes(only))return;const at=clock;try{await run()}catch(error){if(!process.env.CASOS)throw error;console.log('FALLA',name,'·',error.message.split('\n')[0])}finally{clock=Math.max(at,clock)}}
// Una respuesta que llega después de cerrar sesión no le deja al invitado el saldo ni los cofres de la cuenta.
await caso('respuesta tardía',async()=>{
  const player=randomUUID(),web=new Map([[PLAYER,player]]),app=await open(web,player);await app.settle();
  app.net.hold=[];const asked=app.sync();await idle();
  const guest=randomUUID();app.as(guest);app.store.setItem(PLAYER,guest);app.tell('faraday:cuenta',{account:null});
  const kept=JSON.stringify([app.state().chests,app.state().xp,app.state().missions]);
  for(const go of app.net.hold.splice(0))go();app.net.hold=null;await asked;await app.settle();
  assert.equal(JSON.stringify([app.state().chests,app.state().xp,app.state().missions]),kept,'Los cofres de la cuenta no pasan al invitado');
});
// Las misiones de ayer que contesta el servidor (reloj adelantado, o respuesta que cruza la medianoche) no se apuntan en hoy.
await caso('misiones de ayer',async()=>{
  clock=Date.parse('2027-01-05T22:59:00Z');const player=randomUUID(),app=await open(new Map(),player);await app.settle();
  const list=(await post('/api/progreso',{action:'estado'},player)).data;
  for(const one of list.missions)if(one.scope==='day')Object.assign(one,{claimed:true,done:true,progress:9});
  clock=Date.parse('2027-01-05T23:00:30Z');app.net.fake={estado:list};await app.sync();
  assert.deepEqual([...app.state().missions.day.claimed],[],'La misión de hoy sigue por recoger');
  app.net.fake=null;await app.sync();assert.equal(app.state().missions.day.progress['reto-hoy']||0,0);
});
// La racha que el servidor no ha contado no vuelve desde otra pestaña que la vio antes de corregirse.
await caso('racha corregida',async()=>{
  const player=randomUUID(),one=await open(new Map(),player);await one.settle();
  one.state().streak={count:1,last:'2027-01-04'};one.wear('hair','cortina');await one.settle();
  const two=await open(new Map(),player);await two.settle();assert.equal(two.state().streak.count,1);
  one.state().streak={count:0,last:''};one.wear('hair','tazon');await one.settle();
  near(two,'q1');await two.settle();
  assert.equal((await server(player)).state.streak.count,0);assert.equal(two.state().streak.count,0);
});
// Un premio pendiente de una pestaña no lo borra lo que guarde la otra; y uno ya cobrado no vuelve.
await caso('premio pisado',async()=>{
  const player=randomUUID(),web=new Map([[PLAYER,player]]),one=await open(web,player);await one.settle();
  const two=await open(web,player);await two.settle();
  one.net.off=true;one.Progress.claim('2026-12-01');two.wear('hair','cortina');await two.settle();
  const claims=()=>JSON.parse(web.get('casi-casi:progreso:cuenta')).claims||{};
  assert('2026-12-01' in claims(),'Sigue apuntado');
  one.net.off=false;
  for(const app of [one,two])app.net.fake={premio:{coins:(await server(player)).coins,amount:0}};
  one.wear('hair','tazon');await one.settle();two.wear('hair','cortina');await two.settle();await one.back();await one.settle();
  assert.deepEqual(claims(),{});const asked=()=>[one,two].flatMap(app=>app.sent).filter(action=>action==='premio').length,before=asked();
  one.wear('hair','cortina');await one.settle();two.wear('hair','tazon');await two.settle();assert.equal(asked(),before,'No se pide sin fin');
});
// Dos pestañas sin cuenta: lo jugado en una lo tiene la otra antes de guardar.
await caso('dos invitados',async()=>{
  const player=randomUUID(),web=new Map([[PLAYER,player]]),one=await open(web,player,{signed:false}),two=await open(web,player,{signed:false});
  plays(two,'2026-12-01');near(two,'q1');plays(one,'2026-12-02');near(one,'q2');await one.settle();await two.settle();
  const kept=JSON.parse(web.get('casi-casi:progreso'));assert.deepEqual([...kept.days].sort(),['2026-12-01','2026-12-02']);
  assert.equal(kept.plays.answers,2);assert.equal(two.state().coins,one.state().coins);assert.equal(kept.coins,110);
});
// Navegador lleno: el progreso y el saldo confirmado se guardan juntos o ninguno; si no, al recargar se descontaban faradios.
await caso('lleno',async()=>{
  const player=randomUUID(),web=new Map([[PLAYER,player]]);let app=await open(web,player);await app.settle();
  web.full=new Set(['casi-casi:progreso','casi-casi:progreso:versiones']);
  const {coins}=await server(player);app.Progress.serverCoins(coins+37); // Un premio cobrado.
  const link=JSON.parse(web.get('casi-casi:progreso:cuenta')),state=JSON.parse(web.get('casi-casi:progreso'));
  assert.equal(state.coins-link.acked,0,'Saldo y confirmado encajan');
});
// Una pestaña que vuelve de la caché del navegador no recibió el aviso: al verse, se recarga.
await caso('pestaña dormida',async()=>{
  const player=randomUUID(),web=new Map([[PLAYER,player]]),app=await open(web,player);await app.settle();
  web.set(PLAYER,randomUUID());assert.equal(app.reloads(),0);await app.back();assert(app.reloads()>0);
});
// Una cuenta con saldo para comprar, abierta en dos sitios.
async function twoSites(){
  const player=randomUUID();assert.equal((await post('/api/progreso',{action:'guardar',state:{v:1,days:[]},delta:9000,rev:null,next:'version-inicial'},player)).status,200);
  const a=await open(new Map(),player);await a.settle();const b=await open(new Map(),player);await b.settle();return {player,a,b};
}
// Comprar como en la tienda: la cobra el servidor, se apunta y queda puesta.
async function buy(app,key){
  const [slot,id]=key.split(':'),data=await app.Progress.ask('comprar',{item:key});assert(data,'Compra de '+key);
  app.state().owned.push(key);app.Progress.serverCoins(data.coins);app.wear(slot,id);await app.settle();
}
// Al juntar dos sitios no se pierden las piezas compradas en el otro, ni la camiseta nueva acaba en blanca.
await caso('piezas de otro sitio',async()=>{
  const {player,a,b}=await twoSites();
  await buy(a,'top:cam-negra-frdy');await b.Progress.syncItems();await buy(a,'top:cam-blanca-frdy');
  b.net.down=['inventario','estado'];near(b,'q1');await b.settle(); // Aun sin poder pedir el inventario, no se pierde nada.
  assert(b.state().owned.includes('top:cam-blanca-frdy'),'La pieza del otro sitio');assert.equal(b.Progress.look().top,'cam-blanca-frdy','Puesta, no en blanco');
  b.net.down=null;b.wear('hair','cortina');await b.settle();assert.equal((await server(player)).state.look.top,'cam-blanca-frdy','Tocar el pelo solo cambia el pelo');
  // Y al revés: el que compró no pierde las suyas al juntarse con uno atrasado.
  near(a,'q2');await a.settle();for(const key of ['top:cam-negra-frdy','top:cam-blanca-frdy'])assert(a.state().owned.includes(key),key);
});
// Algo que ya se compró o se recogió en otro sitio: el 409 pone al día saldo y piezas.
await caso('ya hecho en otro sitio',async()=>{
  for(const [action,extra] of [['comprar',{item:'top:cam-negra-frdy'}],['pase-recoger',{all:true}]]){
    const {player,a,b}=await twoSites();await buy(a,'top:cam-negra-frdy');if(action==='pase-recoger')assert(await a.Progress.ask(action,extra,'fallo'),'Se recoge en el primero');const real=(await server(player)).coins;assert.notEqual(b.state().coins,real);
    assert.equal(await b.Progress.ask(action,extra,'fallo','ya no'),null);await b.settle();
    assert.equal(b.state().coins,real,action+': el saldo');assert(b.state().owned.includes('top:cam-negra-frdy'),action+': las piezas');
  }
});
// La ropa cambiada sin red se manda al volver, y vale el último cambio de ropa aunque el otro sitio haya guardado después.
await caso('ropa sin red',async()=>{
  const {player,a,b}=await twoSites();a.wear('hair','cortina');await a.settle();
  b.net.off=true;b.wear('hair','tazon');await b.settle();
  near(a,'q1');await a.settle(); // Más tarde, pero no es ropa.
  b.net.off=false;b.tell('online');await b.settle();await b.settle();
  assert.equal((await server(player)).state.look.hair,'tazon','Se manda al volver la red');assert.equal(b.state().look.hair,'tazon');
  await a.back();assert.equal(a.state().look.hair,'tazon');
});
// ---------- Revisión de la vuelta 4.
const items=async player=>(await post('/api/progreso',{action:'inventario'},player)).data.items.map(one=>one.item),TEE='top:cam-negra-frdy';
// Con la app abierta sin red y la cuenta sin leer, comprar no cobra: al enlazar se perdían la pieza y los faradios.
await caso('compra sin enlazar',async()=>{
  const player=randomUUID(),web=new Map([[PLAYER,player]]);await post('/api/progreso',{action:'guardar',state:{v:1,days:[]},delta:9000,rev:null,next:'version-inicial'},player);await (await open(web,player)).settle();
  const {coins}=await server(player),app=await open(web,player,{off:true});await app.settle();await app.tapBuy(TEE);assert(!app.state().owned.includes(TEE));
  app.net.off=false;await app.attach();await app.settle();assert.equal((await server(player)).coins,coins,'No se cobra lo que no se entrega');
  await app.tapBuy(TEE);assert.deepEqual(await items(player),[TEE],'Con la cuenta leída, se compra');assert(app.state().owned.includes(TEE));
});
// La ropa cambiada con la app abierta sin red se manda al volver la red, sin esperar a otra cosa.
await caso('ropa sin enlazar',async()=>{
  const player=randomUUID(),web=new Map([[PLAYER,player]]);await (await open(web,player)).settle();
  const app=await open(web,player,{off:true});app.context.syncPlayer=()=>app.attach();app.wear('hair','cortina');await app.settle();app.net.off=false;app.tell('online');await app.settle();
  assert.equal((await server(player)).state.look.hair,'cortina');
});
// Lo que se preguntó antes de una compra y contesta después no se lleva la pieza ni devuelve el cofre abierto.
await caso('respuestas en otro orden',async()=>{
  const {player,a}=await twoSites(),late=async(ask,skip=0)=>{let held=a.net.hold=[];const done=ask();await idle();for(let i=0;i<skip;i++){a.net.hold=[];held.shift()();await idle();held=a.net.hold}a.net.hold=null;return async()=>{for(const go of held)go();await done;await a.settle()}};
  let arrive=await late(()=>a.Progress.syncItems(),1);await a.tapBuy(TEE);assert(a.state().owned.includes(TEE));await arrive();assert(a.state().owned.includes(TEE),'La pieza recién comprada sigue');
  assert(await a.Progress.ask('comprar-cofre',{type:'chispa'},'fallo'));await a.sync();assert.equal(a.state().chests.chispa,1);
  arrive=await late(()=>a.sync());assert(await a.Progress.ask('abrir-cofre',{type:'chispa'},'fallo'));await arrive();assert.equal(a.state().chests.chispa,0,'El cofre abierto no vuelve');
});
// Una pieza fundida aquí no vuelve con lo que guardó otro sitio, aunque falle el inventario; y nadie la sigue llevando.
await caso('fundida y puesta en otro sitio',async()=>{
  const {player,a,b}=await twoSites();await buy(a,TEE);await b.back();await b.settle();near(b,'q1');await b.settle();assert.equal(b.Progress.look().top,'cam-negra-frdy');await a.back();await a.settle();
  assert(await a.Progress.ask('reciclar',{items:[TEE]},'fallo'));a.state().owned=[];near(b,'q2');await b.settle();
  a.net.down=['inventario'];await a.back();await a.settle();assert(!a.state().owned.includes(TEE),'No vuelve');a.net.down=null;
  await b.back();await b.settle();assert(!b.state().owned.includes(TEE));for(const app of [a,b])assert.notEqual(app.Progress.look().top,'cam-negra-frdy');
});
// Sin cuenta, con el reloj adelantado y luego corregido: la otra pestaña sigue viendo lo que se guarda.
await caso('reloj corregido',async()=>{
  const player=randomUUID(),web=new Map([[PLAYER,player]]),one=await open(web,player,{signed:false});one.net.ahead=3e8;near(one,'q1');one.net.ahead=0;
  const two=await open(web,player,{signed:false});near(two,'q2');near(one,'q3');near(two,'q4');assert.equal(JSON.parse(web.get('casi-casi:progreso')).plays.answers,4);
});
// El pase dice la verdad cuando el premio ya se había recogido en otro sitio.
await caso('premio del pase ya recogido',async()=>{
  let click=null;const toasts=[],asked=[];
  const page={console,Intl,Date,setTimeout:()=>0,clearTimeout(){},CustomEvent:class{},showToast:text=>toasts.push(text),
    document:{addEventListener:(type,run)=>{if(type==='click')click=run},dispatchEvent(){},getElementById:()=>({contains:()=>true}),querySelector:()=>null},
    Progress:{redraw(){},serverCoins(){},cloud:async()=>({season:{n:1},account:true,level:6,ready:0,todo:0,missions:[],chains:[],track:[{level:1,free:{state:'claimed'}}]}),
      ask:async(action,body,fail,notYet,other)=>{asked.push(action);const found=other&&await other();if(found)return found;toasts.push(notYet);return null}}};
  page.window=page;vm.createContext(page);vm.runInContext(read('pase.js'),page);
  click({target:{closest:()=>({dataset:{paseAll:''}})}});await idle();
  assert.equal(asked.length,1);assert.deepEqual(toasts,['Ya estaba recogido: tu pase está al día.']);
});
fs.rmSync(directory,{recursive:true,force:true});
console.log('OK: dos aparatos con la misma cuenta: abrir no pisa, los cambios de los dos se suman, dos pestañas no se deshacen ni siguen tras salir y los días del reto llegan a los dos.');
