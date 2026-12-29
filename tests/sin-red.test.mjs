// Lo contestado no se pierde si se va la red: el trazo de Traza la tendencia y el año de Archivo Vivo se guardan en el
// navegador, se mandan al volver y, si ya es tarde, manda el servidor y se dice. Pantallas de verdad (dist/tendencias.js y
// dist/archivo-vivo.js) sobre una página de mentira, con el código de verdad del servidor. Sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import * as rounds from '../dist/archivo-vivo-rondas.js';
import {createTrends,fileTrends,trendEdition} from '../lib/tendencias.mjs';
import {createArchivoVivo} from '../lib/archivo-vivo.mjs';
import {fileContinuations} from '../lib/continuaciones.mjs';

const read=file=>fs.readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const settle=()=>new Promise(resolve=>setTimeout(resolve,10));

// Elemento de mentira: da siempre el mismo hijo por selector, y si tiene HTML, solo lo que haya en él.
function node(){
  const heard={},children=new Map();let html='';
  const one={textContent:'',value:'',dataset:{},hidden:false,disabled:false,open:false,isConnected:true,firstElementChild:{},elements:{year:{value:''}},
    classList:{add(){},remove(){},toggle(){}},style:{setProperty(){}},
    get innerHTML(){return html},set innerHTML(value){html=String(value);children.clear()},
    querySelector(selector){
      const name=selector.match(/\[(data-[\w-]+)/)?.[1]||selector.match(/^#([\w-]+)/)?.[1]||(selector==='.av-year-form'?'av-year-form':'');
      if(html&&name&&!html.includes(name))return null;
      if(!children.has(selector))children.set(selector,node());return children.get(selector);
    },
    querySelectorAll:()=>[],getBoundingClientRect:()=>({top:0,bottom:0,width:0,height:0}),
    addEventListener:(name,run)=>(heard[name]??=[]).push(run),emit:(name,event={})=>{for(const run of heard[name]||[])run({preventDefault(){},stopPropagation(){},...event})},
    append(){},after(){},remove(){},focus(){},scrollIntoView(){},setAttribute(){},removeAttribute(){},hasAttribute(){return false},matches:()=>true,contains:()=>false,
    showModal(){this.open=true},close(){this.open=false;this.emit('close')}};
  return one;
}

// Una página con su reloj y su almacenamiento. Pasar el mismo storage a otra es cerrar la app y volver a abrirla.
function open({storage,clock,serve,opener,extra}){
  const ids=new Map(),button=node(),timers=new Map(),sent=[],page={ids,sent,down:false};let count=0,expire=null;
  const byId=id=>{if(!ids.has(id))ids.set(id,node());return ids.get(id)};
  const document=Object.assign(node(),{getElementById:byId,querySelectorAll:selector=>selector===opener?[button]:[],createElement:node,dispatchEvent(){},documentElement:node(),hidden:false});
  const context={document,localStorage:{getItem:key=>storage[key]??null,setItem:(key,value)=>{storage[key]=String(value)},removeItem:key=>{delete storage[key]}},
    Date:class extends Date{constructor(...args){super(...(args.length?args:[clock.now]))}static now(){return clock.now}},
    setTimeout:(run,ms)=>{timers.set(++count,{at:clock.now+(ms||0),run});return count},clearTimeout:id=>timers.delete(id),
    RoundTimer:{SECONDS:{traza:45,archivo:45},clear(){},start({onExpire}){expire=onExpire;return {stop(){expire=null}}}},
    fetch:async(_,{body})=>{const data=JSON.parse(body);sent.push(data);if(page.down)throw new TypeError('Load failed');
      try{const value=await serve(data);return value.status?Response.json(value.body,{status:value.status}):Response.json(value)}catch(error){return Response.json({error:error.message},{status:error.status})}},
    addEventListener(){},matchMedia:()=>({matches:true}),AbortSignal,Event,CustomEvent,escapeHtml:String,playerReady:Promise.resolve(),menuOpen:()=>false,console,...extra(page)};
  context.window=context;page.context=vm.createContext(context);
  page.start=async()=>{button.emit('click');await settle()};
  page.pass=async ms=>{clock.now+=ms;for(const [id,timer] of [...timers])if(timer.at<=clock.now){timers.delete(id);timer.run()}await settle()};
  page.expire=async()=>{expire?.();await settle()};
  page.back=async()=>{page.down=false;document.emit('faraday:red',{detail:{conectada:true}});await settle()};
  return page;
}

// ---------- Traza la tendencia: el reloj es del navegador, así que el trazo terminado vale cuando llegue.
{
  const clock={now:Date.parse('2026-12-29T10:00:00Z')},storage={},game=createTrends({store:fileTrends(),now:()=>clock.now}),HELD='faraday:traza:pendiente';
  const chart=trendEdition('2026-12-29')[0],trace=chart.values.slice(chart.cut+1);
  const visit=async()=>{
    const page=open({storage,clock,serve:data=>game('ana',data),opener:'[data-open-trends]',extra:page=>({Avatar:{render:()=>''},Progress:{look:()=>({}),reaction:()=>({})},Celebrations:{trendTier:()=>({id:'x'})}})});
    vm.runInContext(read('tendencias-tablero.js'),page.context);
    const real=page.context.TrendsBoard,board={draft:[],heading:()=>'',plot:()=>'',chartMarkup:()=>'',controlsInner:()=>'<button data-trends-reveal>',bind(){},update(){},refresh(){},labelEnds(){},line:()=>'',
      start(q){this.draft=Array(q.end-q.start-q.cut).fill(null)},load(saved){this.draft=[...saved]},finish(){if(this.draft[0]!==null)this.draft=this.draft.map(value=>value??0)}};
    page.context.TrendsBoard={...real,create:()=>board};page.board=board;
    vm.runInContext(read('tendencias.js'),page.context);await page.start();
    page.reveal=async()=>{page.ids.get('trends-dialog').emit('click',{target:{closest:()=>({dataset:{},hasAttribute:name=>name==='data-trends-reveal'})}});await settle()};
    page.said=()=>page.ids.get('trends-error').textContent;page.reveals=()=>page.sent.filter(data=>data.action==='revelar');
    return page;
  };
  let page=await visit();assert.equal(page.sent[0].action,'estado');
  page.board.draft=[...trace];page.down=true;await page.reveal();
  assert.match(page.said(),/Tu trazo está guardado y se revela solo al volver la conexión/);assert.deepEqual(JSON.parse(storage[HELD]).guess,trace);
  for(let i=0;i<8;i++)await page.pass(3000);assert.equal(page.reveals().length,4,'Insiste unas cuantas veces y luego espera a la red');
  assert(page.ids.get('trends-content').innerHTML.includes('data-trends-reveal'),'La gráfica sigue delante');

  // Con la app cerrada y abierta otra vez, el trazo se revela sin dibujarlo de nuevo.
  page=await visit();assert.deepEqual(page.reveals()[0].guess,trace);assert.equal(storage[HELD],undefined);
  const saved=(await game('ana',{action:'estado'})).body;assert.equal(saved.results.length,1);assert.equal(saved.results[0].score,1000);

  // La red vuelve con la pantalla abierta. Y el trazo de ayer no se cuela en la gráfica de hoy.
  page=await visit();const second=trendEdition('2026-12-29')[1].values.slice(trendEdition('2026-12-29')[1].cut+1);
  page.board.draft=[...second];page.down=true;await page.reveal();await page.back();
  assert.equal((await game('ana',{action:'estado'})).body.results[1].score,1000);assert.equal(storage[HELD],undefined);
  // Un corte de pocos segundos: el reintento que quedaba en espera no vuelve a revelar ni deja el aviso bajo el resultado.
  const sent=page.reveals().length;assert.equal(sent,2);
  await page.pass(3000);assert.equal(page.reveals().length,sent);assert.equal(page.said(),'');
  page=await visit();page.board.draft=page.board.draft.map(()=>1);page.down=true;await page.reveal();assert(storage[HELD]);
  clock.now=Date.parse('2026-12-30T10:00:00Z');page.down=false;await page.reveal();
  assert.match(page.said(),/Ha empezado un día nuevo: estas son las gráficas de hoy/);assert.equal(storage[HELD],undefined);
  assert.equal((await game('ana',{action:'estado'})).body.results.length,0);
}

// ---------- Archivo Vivo: el plazo lo lleva el servidor. Cuenta si llega a tiempo; si no, se dice que se contestó.
{
  const clock={now:Date.parse('2026-12-29T10:00:00Z')},storage={},archive=createArchivoVivo({store:fileContinuations(),scope:'preview',now:()=>clock.now});
  const source=read('archivo-vivo.js').replace(/^import .*rondas\.js';$/m,'const {MIN_YEAR,MAX_YEAR,MAX_POINTS,scenes,scoreYear}=rounds;').replace(/^import .*visor\.js';$/m,'');
  const visit=async()=>{
    const page=open({storage,clock,serve:data=>archive('ana',data),opener:'[data-open-archivo-vivo]',extra:()=>({rounds})});
    vm.runInContext(source,page.context);await page.start();
    const body=page.ids.get('archivo-vivo-body');page.html=()=>body.innerHTML;page.said=()=>body.querySelector('.av-year-form').querySelector('#av-year-feedback').textContent;
    page.answer=async year=>{const form=node();form.elements={year:{valueAsNumber:year}};body.emit('submit',{target:form,submitter:node()});await settle()};
    page.next=async()=>{const button=node();button.dataset.av='next';page.ids.get('archivo-vivo').emit('click',{target:{closest:()=>button}});await settle()};
    page.answers=()=>page.sent.filter(data=>data.action==='archivo-responder');
    return page;
  };
  const guesses=async()=>(await archive('ana',{action:'archivo-estado',mode:'archivo-vivo'})).guesses;
  let page=await visit();
  page.down=true;await page.answer(1970);assert.match(page.said(),/Tu 1970 está guardado y se envía solo\. Cuenta si llega antes de que acabe el tiempo/);
  await page.back();assert.deepEqual(await guesses(),[1970]);assert.match(page.html(),/Tu respuesta: 1970/);

  // Se cierra con el año sin enviar y se vuelve dentro del plazo: se manda solo.
  await page.next();page.down=true;await page.answer(1950);clock.now+=20000;
  page=await visit();assert.equal(page.answers()[0].guess,1950);assert.deepEqual(await guesses(),[1970,1950]);

  // Fuera de plazo no cuenta, aunque el navegador diga lo contrario; pero se dice qué pasó con ese año.
  await page.next();page.down=true;await page.answer(1931);await page.pass(45000);await page.expire();
  assert.match(page.said(),/Tu 1931 se enviará al volver la conexión, pero puede que ya no cuente/);
  clock.now+=10000;await page.back();assert.deepEqual(await guesses(),[1970,1950,null]);
  assert.match(page.html(),/Tu 1931 no llegó a tiempo por la conexión: esta foto no puntúa/);
}
// ---------- El reto del día hecho sin red en la web (decisiones 0058 y 0158): progress.js y community.js de verdad contra la
// API de verdad. Lo respondido se manda antes de pedir el premio; sin respuestas en el servidor no se gasta ningún intento.
{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-sin-red-'));
  const clock={now:Date.parse('2026-11-09T10:00:00Z')},today=()=>new Date(clock.now).toISOString().slice(0,10);
  const auth={async current(request,cookie){const player=cookie(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
  const api=createApi({playedDays:async()=>200,store:fileStore(path.join(directory,'answers.json')),persistDays:false,now:()=>clock.now,auth,log:()=>{}});
  const call=async(route,body,player)=>{
    const response=await api.handle(new Request('http://casi.test'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',cookie:'faraday_sesion='+player},body:body&&JSON.stringify(body)}));
    return {ok:response.ok,status:response.status,data:await response.json()};
  };
  const server=async player=>(await call('/api/progreso',{action:'leer'},player)).data;
  const engine=['avatar.js','casi.js','chests.js','celebrations.js','medals.js','stats.js','community.js','progress.js'].map(read);
  const hook='window.Progress={';engine[engine.length-1]=engine.at(-1).replace(hook,()=>'window.Probe={state:()=>state};'+hook);
  const stub=()=>{const own=new Map();return new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>'':key===Symbol.iterator?function*(){}:key==='then'?undefined:key==='length'?0:own.has(key)?own.get(key):own.set(key,stub()).get(key),set:(_,key,value)=>{own.set(key,value);return true},apply:()=>stub()})};
  const idle=async()=>{for(let i=0;i<80;i++)await new Promise(setImmediate)};

  // Una carga de la web. net.off = sin red; net.broken = las respuestas no salen (servidor caído), lo demás sí.
  async function load(storage,player){
    const heard={},shell=stub(),net={off:false,broken:false},toasts=[];shell.hidden=true;let timers=[];
    const listen=(type,run)=>(heard[type]??=[]).push(run),emit=event=>{for(const run of heard[event.type]||[])run(event)};
    const document=Object.assign(stub(),{hidden:false,querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>null,addEventListener:listen,dispatchEvent:emit});
    const context={console,URLSearchParams,Response,crypto:globalThis.crypto,location:{search:'',pathname:'/',replace(){}},history:stub(),ChestOpen:stub(),Auth:stub(),document,
      navigator:{get onLine(){return !net.off}},showToast:text=>toasts.push(text),renderWeek(){},sessionGuesses:new Map(),storedDay:()=>undefined,DAYS:[],todayKey:today(),currentDay:null,
      localStorage:{getItem:key=>storage.has(key)?storage.get(key):null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
      sessionStorage:{getItem:()=>null,setItem(){},clear(){}},
      $:selector=>selector==='#profile-shell'?shell:selector==='#auth-dialog'?null:stub(),CustomEvent:class{constructor(type,init){Object.assign(this,{type,...init})}},
      setTimeout:run=>timers.push(run),clearTimeout:id=>{if(id)timers[id-1]=null},setInterval:()=>0,
      requestAnimationFrame:()=>0,matchMedia:()=>({matches:true,addEventListener(){}}),IntersectionObserver:class{observe(){}disconnect(){}},AbortSignal:{timeout:()=>undefined},
      fetch:async(route,{body}={})=>{
        if(net.off||net.broken&&route==='/api/answers')throw new TypeError('Failed to fetch');
        if(route==='/api/calendar')return {ok:false};
        const {ok,status,data}=await call(route,body&&JSON.parse(body),player);return {ok,status,json:async()=>data};
      }};
    context.window=context;context.addEventListener=listen;vm.createContext(context);context.clock=()=>++clock.now;
    vm.runInContext('{const Real=Date;Date=class extends Real{constructor(...given){super(...(given.length?given:[clock()]))}static now(){return clock()}}}',context);
    for(const source of engine)vm.runInContext(source,context);
    const app={net,toasts,context,state:()=>context.Probe.state(),
      async settle(){for(let i=0;i<5;i++){await idle();const due=timers;timers=[];for(const run of due)run?.()}await idle()},
      // Lo que hace app.js al responder las tres: guardarlas en el navegador y avisar del reto terminado.
      async play(day){
        const {questions}=(await call('/api/day?date='+day,null,player)).data;
        storage.set('casi-casi:v2:'+day,JSON.stringify(questions.map(q=>q.answer)));
        emit({type:'faraday:day',detail:{day,today:true,average:1}});await app.settle();return questions;
      },
      async online(){net.off=false;emit({type:'online'});await app.settle()},
      async look(){document.hidden=true;emit({type:'visibilitychange'});document.hidden=false;clock.now+=60000;emit({type:'visibilitychange'});await app.settle()}};
    await app.settle();return app;
  }
  const claims=storage=>JSON.parse(storage.get('casi-casi:progreso:cuenta')||'{}').claims||{};
  const sent=async(player,day,questions)=>(await call('/api/daily-scores',{date:day,player},player)).status===200;

  // Sin red: no se anuncia ningún premio ni se gasta un intento. Al volver se mandan las respuestas y se cobra, una vez.
  {
    const player=randomUUID(),storage=new Map([['casi-casi:anonymous-player',player]]),day=today();
    const web=await load(storage,player),before=(await server(player)).coins;
    web.net.off=true;web.toasts.length=0;await web.play(day);
    assert(web.toasts.some(text=>/Sin conexión: recupérala antes de/.test(text)),web.toasts.join(' | '));
    assert(!web.toasts.some(text=>/\+\d+ ≈/.test(text)),'Sin red no se anuncian faradios: '+web.toasts.join(' | '));
    for(let i=0;i<6;i++)await web.look();
    assert.deepEqual(claims(storage),{[day]:0});assert.equal((await server(player)).coins,before);
    web.toasts.length=0;await web.online();
    assert.equal((await server(player)).coins,before+37,web.toasts.join(' | '));assert.deepEqual(claims(storage),{});
    assert(web.toasts.some(text=>/en tu cuenta: \+37 ≈/.test(text)),web.toasts.join(' | '));
    assert.equal(web.state().coins,before+37);assert.equal(web.state().streak.count,1);
    await web.online();await web.look();assert.equal((await server(player)).coins,before+37,'No se paga dos veces');
  }
  // Con red pero sin poder mandar las respuestas: tampoco gasta intentos. Al recargar la web se mandan y se cobra.
  {
    const player=randomUUID(),storage=new Map([['casi-casi:anonymous-player',player]]),day=today();
    let web=await load(storage,player);const before=(await server(player)).coins;
    web.net.broken=true;web.toasts.length=0;const questions=await web.play(day);
    for(let i=0;i<8;i++)await web.look();
    assert.deepEqual(claims(storage),{[day]:0});assert(web.toasts.some(text=>/aún no ha llegado a tu cuenta/.test(text)),web.toasts.join(' | '));
    assert.equal(await sent(player,day,questions),false);
    web=await load(storage,player);
    assert.equal(await sent(player,day,questions),true);assert.equal((await server(player)).coins,before+37);assert.deepEqual(claims(storage),{});
  }
  // La red vuelve pasada la medianoche de Madrid: se manda igual, pero se paga como archivo y no cuenta para la racha.
  {
    const player=randomUUID(),storage=new Map([['casi-casi:anonymous-player',player]]),day=today();
    const web=await load(storage,player),before=(await server(player)).coins;
    web.net.off=true;await web.play(day);clock.now+=86400000;web.toasts.length=0;await web.online();
    assert.equal((await server(player)).coins,before+5,web.toasts.join(' | '));assert.equal(web.state().streak.count,0);
    assert(web.toasts.some(text=>/llegó después del cambio de día/.test(text)),web.toasts.join(' | '));
  }
  // Navegador lleno: las respuestas solo están en la pestaña (sessionGuesses) y se mandan igual.
  {
    clock.now=Date.parse('2026-11-12T10:00:00Z');const player=randomUUID(),storage=new Map([['casi-casi:anonymous-player',player]]),day=today();
    const web=await load(storage,player),before=(await server(player)).coins;
    web.net.off=true;const {questions}=(await call('/api/day?date='+day,null,player)).data;
    web.context.sessionGuesses.set(day,questions.map(q=>q.answer));web.context.document.dispatchEvent({type:'faraday:day',detail:{day,today:true,average:1}});await web.settle();
    await web.online();assert.equal((await server(player)).coins,before+37,web.toasts.join(' | '));
  }
  fs.rmSync(directory,{recursive:true,force:true});
}
console.log('sin red: trazo y año guardados, enviados al volver y rechazados fuera de plazo; reto del día de la web enviado y cobrado al volver');

// ---------- Crear una liga o un intercambio con la respuesta perdida (dist/ligas.js y dist/market.js contra la API de
// verdad): se mira si ya está antes de darlo por perdido, y repetir nunca crea otra.
{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-crear-'));
  const auth={async current(request,cookie){const player=cookie(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
  let dice=0,clock=Date.parse('2026-12-29T10:00:00Z');
  const api=createApi({now:()=>clock,playedDays:async()=>200,store:fileStore(path.join(directory,'answers.json')),persistDays:false,random:()=>(dice=(dice+.137)%1),auth,log:()=>{}});
  const call=async(route,body,player)=>{
    const response=await api.handle(new Request('http://casi.test'+route,{method:'POST',headers:{'Content-Type':'application/json',cookie:'faraday_sesion='+player},body:JSON.stringify(body)}));
    return {ok:response.ok,status:response.status,data:await response.json()};
  };
  const idle=async()=>{for(let i=0;i<150;i++)await new Promise(setImmediate)};
  const stub=()=>{const own=new Map();return new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>'':key===Symbol.iterator?function*(){}:key==='then'?undefined:key==='length'?0:own.has(key)?own.get(key):own.set(key,stub()).get(key),set:(_,key,value)=>{own.set(key,value);return true},apply:()=>stub()})};
  const listener=()=>{const heard={};return {addEventListener:(name,run)=>(heard[name]??=[]).push(run),emit:(name,event)=>{for(const run of heard[name]||[])run({preventDefault(){},...event})}}};
  // net.lose = acciones cuya respuesta se pierde (la petición sí llega); net.off = no llega nada. Devuelve la acción pedida.
  const wire=(net,action)=>{net.sent.push(action);if(net.off)throw new TypeError('Failed to fetch');const at=net.lose.indexOf(action);if(at<0)return ()=>{};net.lose.splice(at,1);return ()=>{throw new TypeError('Failed to fetch')}};

  // Ligas.
  {
    let player=randomUUID();const net={off:false,lose:[],sent:[]},storage=new Map(),parts=new Map(),heard=listener();
    const part=name=>{if(!parts.has(name))parts.set(name,Object.assign(node(),listener()));return parts.get(name)};
    const shell=part('#league-shell'),content=part('#league-content');shell.hidden=true;
    const document=Object.assign(stub(),heard,{hidden:false,body:stub(),querySelector:()=>null,querySelectorAll:selector=>selector==='[data-open-league]'?[part('abrir')]:[],dispatchEvent(){}});
    const context={document,console,URLSearchParams,location:{search:'',pathname:'/',origin:'http://casi.test'},history:stub(),escapeHtml:String,playerReady:Promise.resolve(),playerId:()=>player,showToast(){},
      $:part,CustomEvent,AbortSignal,setTimeout:run=>setImmediate(run),clearTimeout(){},addEventListener:heard.addEventListener,
      localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value))},
      fetch:async(route,{body})=>{const data=JSON.parse(body),after=wire(net,data.action),reply=await call(route,data,player);after();return {ok:reply.ok,status:reply.status,json:async()=>reply.data}}};
    context.window=context;vm.runInContext(read('ligas.js'),vm.createContext(context));
    const all=async()=>(await call('/api/liga',{action:'mias',player},player)).data.leagues;
    const create=async name=>{part('#league-new').value=name;content.emit('submit',{target:{id:'league-create'}});await idle()};
    const lobby=async()=>{part('abrir').emit('click');await idle()};
    await lobby();assert.match(content.innerHTML,/Aún no estás en ninguna liga/);

    // Se pierde la respuesta: la liga está creada, así que se abre como si hubiera ido bien.
    net.lose=['crear'];await create('Los «Voltios» & co');
    assert.equal((await all()).length,1);assert.equal(shell.dataset.screen,'league');
    // Sin corte de por medio, otra con el mismo nombre sí se puede.
    await lobby();await create('Los «Voltios» & co');assert.equal((await all()).length,2);

    // Se corta y tampoco se puede mirar: se dice que no se sabe; tocar «Crear» sin red no manda nada.
    await lobby();net.lose=['crear','mias','mias'];await create('Del curro');
    assert.match(part('#league-error').textContent,/No se sabe si la liga se ha creado/);assert.equal((await all()).length,3);
    net.off=true;net.sent.length=0;await create('Del curro');assert(!net.sent.includes('crear'));assert.match(part('#league-error').textContent,/No se sabe/);
    // Con red, el siguiente toque la abre en vez de crear otra.
    net.off=false;net.sent.length=0;await create('Del curro');
    assert(!net.sent.includes('crear'));assert.equal((await all()).length,3);assert.equal(shell.dataset.screen,'league');

    // Al volver la red con la lista delante, se abre sola.
    await lobby();net.lose=['crear','mias','mias'];await create('Vecinos');assert.equal(shell.dataset.screen,'lobby');
    heard.emit('online');await idle();assert.equal(shell.dataset.screen,'league');assert.equal((await all()).length,4);

    // Si al volver la red ya se está abriendo otra liga, la recuperada no la tapa.
    const other=(await all()).find(one=>one.name==='Del curro');
    await lobby();net.lose=['crear','mias','mias'];await create('Tapada');net.sent.length=0;heard.emit('online');
    shell.emit('click',{target:{closest:selector=>/league-open|button/.test(selector)?{dataset:{leagueOpen:other.code},hasAttribute:()=>false}:null}});await idle();
    assert.equal(shell.dataset.screen,'league');assert.match(content.innerHTML,/Del curro/);assert.doesNotMatch(content.innerHTML,/Tapada/);
    // Lo que quedó sin saber es de quien lo pidió: con otra cuenta no se abre ninguna suya que se llame igual.
    const first=player;await lobby();net.lose=['crear','mias','mias'];await create('Mía');player=randomUUID();
    await call('/api/liga',{action:'crear',player,name:'Otra',avatar:{},leagueName:'Mía'},player);await lobby();heard.emit('online');await idle();
    assert.equal(shell.dataset.screen,'lobby','No abre la liga de otra cuenta');player=first;
    for(const one of (await all()).filter(one=>['Tapada','Mía'].includes(one.name)))await call('/api/liga',{action:'salir',player,code:one.code},player);
    await lobby();

    // No llegó a crearse: se dice que ha fallado y repetir la crea una sola vez.
    await lobby();net.off=true;await create('Primos');net.off=false;assert.equal((await all()).length,4);
    await create('Primos');assert.equal((await all()).length,5);
    // Lista sin puesto mientras nadie haya jugado.
    await lobby();assert(!/vas \d/.test(content.innerHTML),'Sin resultados no hay puesto');
  }

  // Intercambios.
  {
    const player=randomUUID(),net={off:false,lose:[],sent:[]},toasts=[],parts=new Map();
    // Para intercambiar hacen falta nivel 10 y 7 días de cuenta (decisión 0157).
    clock-=7*86400000;await call('/api/progreso',{action:'guardar',state:{v:1,xp:4500},delta:100},player);clock+=7*86400000;
    const layout=Object.assign(stub(),listener(),{contains:()=>true}),shell=stub();shell.hidden=true;shell.querySelector=()=>layout;
    parts.set('market-shell',shell);
    const byId=id=>{if(!parts.has(id))parts.set(id,stub());return parts.get(id)};
    const document=Object.assign(stub(),listener(),{hidden:false,activeElement:null,body:stub(),getElementById:byId,querySelector:()=>null,querySelectorAll:()=>[],createElement:()=>stub(),dispatchEvent(){}});
    const cloud=async(action,extra={})=>{
      const after=wire(net,action),reply=await call('/api/progreso',{action,...extra},player);after();
      if(!reply.ok)throw Object.assign(Error('progreso '+reply.status),{status:reply.status,data:reply.data});return reply.data;
    };
    const context={document,console,URLSearchParams,location:{search:'',pathname:'/',origin:'http://casi.test'},history:stub(),CustomEvent,CSS:stub(),
      localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:()=>null,setItem(){}},showToast:text=>toasts.push(text),
      setTimeout:run=>setImmediate(run),clearTimeout(){},setInterval:()=>0,clearInterval(){},requestAnimationFrame:()=>0,addEventListener(){},matchMedia:()=>({matches:true,addEventListener(){}}),
      Avatar:{render:()=>''},Progress:{cloud,look:()=>({}),linked:()=>true,coins:()=>100,serverCoins(){},syncItems(){}}};
    context.window=context;vm.runInContext(read('market.js'),vm.createContext(context));
    context.Market.open();await idle();
    const open=async()=>(await call('/api/progreso',{action:'intercambios'},player)).data.trades.filter(one=>one.status==='abierto').length;
    const create=async()=>{toasts.length=0;const button={dataset:{tradeNew:''}};layout.emit('click',{target:{closest:()=>button}});await idle()};

    await create();assert.equal(await open(),1,toasts.join(' | '));
    net.lose=['intercambio-crear'];await create();assert.equal(await open(),2);assert.deepEqual(toasts,[],'Se entra en la sala creada');
    await create();assert.equal(await open(),3,'Sin corte se puede crear otra');
    // Se corta y tampoco se puede mirar: no se sabe; el siguiente toque entra en aquella sin crear otra.
    // La primera lectura es la de antes de crear: esa sí contesta.
    net.lose=['intercambio-crear'];const real=cloud;let cut=false;
    context.Progress.cloud=async(action,extra)=>{if(cut&&action==='intercambios')throw new TypeError('Failed to fetch');try{return await real(action,extra)}catch(error){if(action==='intercambio-crear')cut=true;throw error}};
    await create();assert.match(toasts.join(' | '),/No se sabe si el intercambio se ha creado/);assert.equal(await open(),4);
    net.sent.length=0;await create();assert(!net.sent.includes('intercambio-crear'));assert.match(toasts.join(' | '),/No se sabe/);
    cut=false;context.Progress.cloud=real;await create();assert(!net.sent.includes('intercambio-crear'));assert.equal(await open(),4);
    // No llegó a crearse: se dice que ha fallado y repetir crea una sola.
    net.off=true;await create();assert.match(toasts.join(' | '),/Se ha ido la corriente/);net.off=false;
    await create();assert.equal(await open(),5);
  }
  fs.rmSync(directory,{recursive:true,force:true});
  console.log('sin red: ligas e intercambios creados con la respuesta perdida, sin duplicados');
}
