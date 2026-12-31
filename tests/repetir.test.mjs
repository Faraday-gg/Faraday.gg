// Respuesta perdida (decisión 0158): el servidor cobra pero la respuesta no llega. Repetir no cobra dos veces, y la cuenta
// nueva abierta donde otra cerró sesión recibe la bienvenida, una sola vez. Ejecuta progress.js de verdad contra la API.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {randomUUID,createHash} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {Chests} from '../lib/cofres.mjs';
import {PIECES} from '../lib/catalogo.mjs';
import {SWAP_PRICE,dailyIds} from '../lib/misiones.mjs';
import {EDITIONS} from '../lib/catalogo.mjs';
import {SEASONS} from '../lib/pase.mjs';

const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-repetir-'));
let clock=Date.parse('2026-11-10T09:00:00Z');
const auth={async current(request,cookie){const player=cookie(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const store=fileStore(path.join(directory,'answers.json'));
const api=createApi({playedDays:async()=>200,store,persistDays:false,now:()=>clock,random:()=>0,auth,log:()=>{}});
async function post(route,body,player){
  const response=await api.handle(new Request('http://casi.test'+route,{method:'POST',headers:{'Content-Type':'application/json',cookie:'faraday_sesion='+player},body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
const progress=(action,player,extra={})=>post('/api/progreso',{action,...extra},player);
const coinsOf=async player=>(await progress('leer',player)).data.coins,state=async player=>(await progress('estado',player)).data;
const start=async(player,delta=5000,extra={})=>assert.equal((await progress('guardar',player,{state:{v:1,xp:0,welcome:true,...extra},delta})).status,200);

// El servidor: la misma referencia no hace nada la segunda vez.
{
  const player=randomUUID();await start(player,1500);
  const before=await coinsOf(player),price=Chests.CHESTS.chispa.price,boxes=(await state(player)).chests.chispa||0;
  // Las dos a la vez y otra después.
  const both=await Promise.all([1,2].map(()=>progress('comprar-cofre',player,{type:'chispa',op:'compra-1'})));
  assert(both.every(one=>one.status===200));
  const again=await progress('comprar-cofre',player,{type:'chispa',op:'compra-1'});assert.equal(again.data.repeated,true);
  assert.equal(await coinsOf(player),before-price,'Un solo cobro');assert.equal((await state(player)).chests.chispa,boxes+1,'Un solo cofre');
  assert.deepEqual((await progress('estado',player,{ops:['compra-1','no-llego']})).data.done,['compra-1']);
  // Abrir: repetido, enseña lo mismo y no gasta otro cofre ni paga otra vez.
  const first=await progress('abrir-cofre',player,{type:'chispa',op:'abrir-1'}),after=await coinsOf(player),left=(await state(player)).chests.chispa;
  const second=await progress('abrir-cofre',player,{type:'chispa',op:'abrir-1'});
  assert.deepEqual(second.data.rewards,first.data.rewards);assert.equal(await coinsOf(player),after);assert.equal((await state(player)).chests.chispa,left);
}
{
  const player=randomUUID();await start(player,1000);
  const id=dailyIds('2026-11-10')[1],before=await coinsOf(player);
  const first=await progress('cambiar-mision',player,{id,op:'cambio-1'}),again=await progress('cambiar-mision',player,{id,op:'cambio-1'});
  assert.equal(again.status,200);assert.equal(again.data.to,first.data.to);assert.equal(await coinsOf(player),before-SWAP_PRICE);
  assert.equal((await state(player)).swaps[0].swap[id],first.data.to);
}
{
  const player=randomUUID(),ask=()=>post('/api/comunidad',{action:'proponer',openai:true,title:'¿Cuántos pisos tiene la torre?',unit:'pisos',name:'Luis',avatar:{}},player);
  await start(player,500);const before=await coinsOf(player);
  const first=await ask(),again=await ask();assert.equal(first.status,200);assert.equal(again.status,200);
  assert.equal(again.data.coins,first.data.coins);assert(before>first.data.coins);assert.equal(await coinsOf(player),first.data.coins);
}

// El navegador.
const engine=['avatar.js','casi.js','chests.js','celebrations.js','medals.js','stats.js','progress.js'].map(read),hook='window.Progress={';
engine[engine.length-1]=engine.at(-1).replace(hook,()=>'window.Probe={openChest,chestTab,attach,state:()=>state,link:()=>link};'+hook);
const node=()=>{const own=new Map();return new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>'':key===Symbol.iterator?function*(){}:key==='then'?undefined:key==='length'?0:own.has(key)?own.get(key):own.set(key,node()).get(key),set:(_,key,value)=>{own.set(key,value);return true},apply:()=>node()})};
const idle=async()=>{for(let i=0;i<60;i++)await new Promise(setImmediate)};
async function open(storage,first){
  const heard={},shell=node(),net={lose:0,action:''},told=[],who={player:first};shell.hidden=true;let timers=[];
  const document=Object.assign(node(),{hidden:false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(type,run)=>(heard[type]??=[]).push(run),dispatchEvent:event=>{for(const run of heard[event.type]||[])run(event)}});
  const context={console,URLSearchParams,playerReady:Promise.resolve(),playerId:()=>who.player,location:{search:'',pathname:'/'},history:node(),ChestOpen:node(),showToast:text=>told.push(text),document,
    localStorage:{getItem:key=>storage.has(key)?storage.get(key):null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
    $:selector=>selector==='#profile-shell'?shell:selector==='#auth-dialog'?null:node(),CustomEvent:class{constructor(type,init){Object.assign(this,{type,...init})}},setTimeout:run=>timers.push(run),clearTimeout:id=>{if(id)timers[id-1]=null},setInterval:()=>0,
    requestAnimationFrame:()=>0,matchMedia:()=>({matches:true,addEventListener(){}}),IntersectionObserver:class{observe(){}disconnect(){}},AbortSignal:{timeout:()=>undefined},
    fetch:async(route,{body})=>{
      const data=JSON.parse(body),{status,data:answer}=await post(route,data,who.player);
      if(net.lose&&data.action===net.action){net.lose--;throw Error('respuesta perdida')}
      return {ok:status<400,status,json:async()=>answer};
    }};
  context.window=context;context.addEventListener=()=>{};vm.createContext(context);context.clock=()=>++clock;vm.runInContext('{const Real=Date;Date=class extends Real{constructor(...given){super(...(given.length?given:[clock()]))}static now(){return clock()}}}',context);
  for(const source of engine)vm.runInContext(source,context);
  const app={context,net,told,who,state:()=>context.Probe.state(),link:()=>context.Probe.link(),Progress:context.Progress,
    tell(type,detail){document.dispatchEvent({type,detail})},
    lose(action,times){net.action=action;net.lose=times},
    async settle(){for(let i=0;i<6;i++){const due=timers;timers=[];for(const run of due)run?.();await idle()}}};
  if(first){await context.Probe.attach();await idle();await app.settle()}return app;
}
const buy=app=>app.Progress.ask('comprar-cofre',{type:'chispa'},'mal');
{
  const player=randomUUID();await start(player,2000,{welcome:true});
  const app=await open(new Map(),player),price=Chests.CHESTS.chispa.price;
  // Se pierde una respuesta: se repite sola y se cobra una vez.
  let before=await coinsOf(player);app.lose('comprar-cofre',1);
  assert(await buy(app));assert.equal(await coinsOf(player),before-price);
  // Se pierden las dos: el siguiente toque manda la misma referencia.
  before=await coinsOf(player);app.lose('comprar-cofre',2);
  assert.equal(await buy(app),null);assert.equal(Object.keys(app.link().ops).length,1);
  assert((await buy(app)).repeated);assert.equal(await coinsOf(player),before-price,'El reintento es la misma compra');
  assert.deepEqual(Object.keys(app.link().ops),[]);
  // Si no hay otro toque, la pantalla pide el estado real y la siguiente compra ya es otra.
  before=await coinsOf(player);app.lose('comprar-cofre',2);assert.equal(await buy(app),null);await app.settle();
  assert.deepEqual(Object.keys(app.link().ops),[]);assert.equal(app.state().coins,before-price,'El saldo que se ve es el real');
  assert(app.told.some(text=>/sí llegó/.test(text)));
  clock+=864e5;assert(await buy(app));assert.equal(await coinsOf(player),before-2*price,'Con otro día (hay tope de compras), otra compra');
}
// Cofre sin cuenta: ni con el azar a favor sale un personaje, que se perdería al registrarse, ni se anuncia (decisión 0165).
{
  const guest=await open(new Map(),null),{context}=guest,ids=Array.from(Chests.CHARACTERS);let won=null;
  context.ChestOpen={open:false,art:()=>'',play:(type,rewards)=>{won=rewards}};context.crypto=undefined;context.luck=()=>0;vm.runInContext('Math.random=()=>luck()',context);
  // Con el azar siempre a 0, la legendaria segura del Faraday sería un personaje.
  guest.state().chests.faraday=1;assert(ids.includes(context.Chests.roll('faraday',{items:[...PIECES].map(([key,{rarity}])=>({key,rarity})),random:()=>0}).rewards.at(-1).key));
  context.Probe.openChest('faraday');assert.equal(guest.state().chests.faraday,0);assert.equal(won.at(-1).rarity,'legendaria');
  assert(!won.some(one=>ids.includes(one.key))&&!guest.state().owned.some(key=>ids.includes(key)));
  assert(!/un personaje que te falta/.test(context.Probe.chestTab()));
  const player=randomUUID();await start(player);const app=await open(new Map(),player);app.context.ChestOpen={open:false,art:()=>''};
  assert.match(app.context.Probe.chestTab(),/1 de cada 1\.000 premios legendarios es un personaje que te falta: Limaduro, Lucerna/);
}
// Comprar una pieza y perder la respuesta: el 409 que trae el reintento automático es la compra hecha, no «ya era tuya».
{
  const player=randomUUID();await start(player,20000,{welcome:true});
  const app=await open(new Map(),player),before=await coinsOf(player);
  const piece=[...PIECES.keys()];
  const comprar=item=>app.Progress.ask('comprar',{item},'mal','ya',repetida=>({already:!repetida}));
  let key;for(const item of piece){app.lose('comprar',1);const got=await comprar(item);if(got){key=item;assert.equal(got.already,false,'La acaba de comprar');break}}
  assert(key,'Hay alguna pieza en venta');
  const paid=before-await coinsOf(player);assert(paid>0);
  // Comprada ya (en otro aparato): a la primera sí es «ya era tuya», y no se cobra otra vez.
  assert.equal((await comprar(key)).already,true);assert.equal(before-await coinsOf(player),paid,'Un solo cobro');
}
// Cuenta nueva donde otra cerró sesión: 100 ≈ y un cofre Chispa del servidor, una vez.
{
  const old=randomUUID(),storage=new Map(),app=await open(storage,old);
  const fresh=randomUUID();app.who.player=fresh;app.tell('faraday:cuenta',{account:null});assert.equal(app.state().coins,0);
  app.tell('faraday:cuenta',{account:{}});await idle();await app.settle();
  assert.equal(await coinsOf(fresh),100);assert.equal(app.state().coins,100);assert.equal((await state(fresh)).chests.chispa,1);
  // Salir y volver a entrar no la repite.
  app.who.player=randomUUID();app.tell('faraday:cuenta',{account:null});app.who.player=fresh;app.tell('faraday:cuenta',{account:{}});await idle();await app.settle();
  assert.equal(await coinsOf(fresh),100);assert.equal((await state(fresh)).chests.chispa,1);
  // Y con lo de un móvil limpio, que ya la traía puesta, no se da otra.
  const clean=randomUUID(),first=await open(new Map(),clean);await idle();
  assert.equal(await coinsOf(clean),100);assert.equal((await state(clean)).chests.chispa,1);
}
// «Vender ya» y el pase con la respuesta perdida: se dice lo que de verdad ha pasado.
const [edition]=[...EDITIONS.values()].sort((a,b)=>a.from<b.from?-1:1);
const market=async player=>(await progress('mercado',player)).data,moves=async(player,reason)=>(await progress('movimientos',player)).data.moves.filter(one=>one.reason===reason);
clock=Math.max(clock,Date.parse(edition.from+'T09:00:00Z'))+8*864e5;
// Una cuenta de hace una semana con nivel 10 y una unidad, y otra que ha ofrecido por dos: si se vendiera dos veces, se vería.
async function trato(){
  const seller=randomUUID(),buyer=randomUUID();clock-=7*864e5;
  for(const player of [seller,buyer])assert.equal((await progress('guardar',player,{state:{v:1,xp:4500,welcome:true},delta:20000})).status,200);
  clock+=7*864e5;
  const {serial}=(await progress('comprar-edicion',seller,{edition:edition.id})).data;
  for(const price of [400,400])assert.equal((await progress('ordenar',buyer,{edition:edition.id,price})).status,200);
  return {seller,buyer,sale:{edition:edition.id,serial,price:400},before:await coinsOf(seller)};
}
const once=async({seller,before},text)=>{assert.equal(await coinsOf(seller),before+360,text);assert.equal((await moves(seller,'mercado-venta')).length,1,text);assert.equal((await market(seller)).mine.filter(one=>one.soldBy==='orden').length,1,text)};
// El servidor: la misma referencia contesta lo mismo sin vender dos veces; dos a la vez, o sin referencia, tampoco.
{
  const deal=await trato(),sell=extra=>progress('vender-ya',deal.seller,{...deal.sale,...extra});
  const both=await Promise.all([1,2].map(()=>sell({op:'venta-ya-1'}))),first=both.find(one=>one.status===200);assert(first);await once(deal,'Las dos a la vez');
  const again=await sell({op:'venta-ya-1'});assert.equal(again.data.repeated,true);assert.deepEqual([again.data.price,again.data.fee],[first.data.price,first.data.fee]);
  assert.equal((await sell({})).status,409);await once(deal,'Repetida');
}
// El juego: la repite solo y la cuenta una vez. Con las dos respuestas perdidas mira si se hizo y no queda nada que anunciar.
for(const lost of [1,2]){
  const deal=await trato(),app=await open(new Map(),deal.seller);app.lose('vender-ya',lost);
  let looked=0;const found=async()=>{looked++;const one=(await market(deal.seller)).mine.find(one=>one.soldBy==='orden');return one&&{price:one.soldPrice,fee:one.fee}};
  const data=await app.Progress.ask('vender-ya',deal.sale,'mal','no',null,found);await app.settle();
  assert.deepEqual([data.price,data.fee,looked],[400,40,lost-1]);await once(deal,'Perdidas: '+lost);
  assert.deepEqual(Object.keys(app.link().ops),[]);assert(!app.told.some(text=>/corriente|sí llegó/.test(text)),app.told.join(' / '));if(data.coins==null)assert.equal(app.state().coins,await coinsOf(deal.seller),'El saldo se pone al día solo'); // Con respuesta, lo pone el mercado.
}
// Si al mirar no está hecho (o no hay con qué mirar), el aviso de siempre, una vez.
{
  const player=randomUUID();await start(player,2000);
  const app=await open(new Map(),player);app.lose('retirar',1);
  assert.equal(await app.Progress.ask('retirar',{listing:999},'mal','no',null,async()=>null),null);
  assert.equal(app.told.filter(text=>/corriente/.test(text)).length,1,'Un solo aviso');
}
// El pase (dist/pase.js de verdad): premio de nivel e hito con la respuesta perdida salen como recogidos.
{
  // Dentro de una temporada del pase.
  const season=SEASONS.find(one=>Date.parse(one.to+'T00:00:00Z')>clock);assert(season,'Queda temporada');clock=Math.max(clock,Date.parse(season.from+'T09:00:00Z'));
  const player=randomUUID();await start(player,100);await progress('pase',player);
  const hash=createHash('sha256').update(player).digest('hex');
  await progress('pase-hito',player,{id:'estimador'});
  const app=await open(new Map(),player),window=app.context;
  let shown='';window.document.createElement=()=>new Proxy({},{get:(_,key)=>key==='querySelector'?()=>({focus(){}}):key==='addEventListener'||key==='setAttribute'?()=>{}:key==='remove'?()=>{}:'',set:(_,key,value)=>{if(key==='innerHTML')shown=value;return true}});
  window.document.body.append=()=>{};
  vm.runInContext(read('pase.js'),window);
  const saved=await store.community.stats(hash);
  Object.assign(saved.stats.pass??={},{pp:500,c:{answers:20}});assert.ok(await store.community.saveStats(hash,saved.xp,saved.stats,saved.version));
  await window.Pase.load(true);
  const click=async(attribute,dataset)=>{const target={dataset,closest:selector=>selector.includes('data-pase')?target:null};window.document.dispatchEvent({type:'click',target});await idle()};
  let before=await coinsOf(player);app.told.length=0;app.lose('pase-hito',1);await click('hito',{paseHito:'estimador'});await app.settle();
  assert.equal(await coinsOf(player),before+15);assert.equal((await moves(player,'pase')).length,1);
  assert(app.told.includes('+15 ≈ · +20 PP'),app.told.join(' / '));assert(!app.told.some(text=>/corriente/.test(text)));
  before=(await moves(player,'pase')).length;app.told.length=0;app.lose('pase-recoger',1);await click('nivel',{paseLevel:'2',track:'free'});await app.settle();
  assert(/¡Premio recogido!/.test(shown),'Sale la ventana del premio');assert(!app.told.some(text=>/corriente/.test(text)),app.told.join(' / '));
  assert.equal((await window.Progress.cloud('pase')).track[1].free.state,'claimed');
  // Sin red tampoco para volver a leer: el aviso de siempre y ninguna ventana.
  shown='';app.told.length=0;window.fetch=async()=>{throw Error('sin red')};await click('nivel',{paseLevel:'3',track:'free'});await app.settle();
  assert.equal(shown,'');assert.equal(app.told.filter(text=>/corriente/.test(text)).length,1,app.told.join(' / '));
}
// Si el servidor se cae al pagar un premio del pase, no consta como recogido: al repetirlo se paga, una sola vez.
for(const [action,extra,due] of [['pase-hito',{id:'estimador'},15],['pase-recoger',{all:true},null]]){
  const player=randomUUID(),hash=createHash('sha256').update(player).digest('hex');await start(player,100);await progress('pase',player);await progress('pase-hito',player,{id:'estimador'});
  const saved=await store.community.stats(hash);Object.assign(saved.stats.pass??={},{pp:900,c:{answers:20}});assert.ok(await store.community.saveStats(hash,saved.xp,saved.stats,saved.version));
  const before=await coinsOf(player),track=(await progress('pase',player)).data.track,owed=due??track.reduce((sum,{free})=>sum+(free?.state==='ready'&&free.kind==='coins'?free.amount:0),0);assert(owed>0);
  const move=store.community.move;store.community.move=async(...given)=>{if(given[2]==='pase')throw Error('caída');return move.apply(store.community,given)};
  try{assert((await progress(action,player,extra)).status>=500)}finally{store.community.move=move}
  assert.equal(await coinsOf(player),before);
  assert.equal((await progress(action,player,extra)).status,200,action+': sigue por recoger');assert.equal(await coinsOf(player),before+owed);
  assert.equal((await progress(action,player,extra)).status,409);assert.equal(await coinsOf(player),before+owed,'Una sola vez');
  // Se cae después de pagar y antes de darlo por recogido: tampoco se paga dos veces.
  if(action==='pase-hito'){
    const next=await store.community.stats(hash);next.stats.pass.c.answers=1e4;assert.ok(await store.community.saveStats(hash,next.xp,next.stats,next.version));
    const reward=(await progress('pase',player)).data.chains.find(one=>one.id==='estimador').reward.coins||0,real=store.community.saveStats,from=await coinsOf(player);
    store.community.saveStats=async()=>{throw Error('caída')};try{await progress(action,player,extra)}finally{store.community.saveStats=real}
    assert.equal((await progress(action,player,extra)).status,200);assert.equal(await coinsOf(player),from+reward,'Pagado una vez');
  }
}
fs.rmSync(directory,{recursive:true,force:true});
console.log('Respuesta perdida: no se cobra dos veces y la bienvenida se da una vez.');
