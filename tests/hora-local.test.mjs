// El día cambia a las 00:00 de Madrid y el teléfono puede estar en otra hora. Se prueba la función que dice a qué hora de aquí
// es eso (community.js), el cierre de la votación (comunidad.js) y lo que progress.js promete del reto cuando no hay red o el
// día acaba de cambiar, con progress.js de verdad contra la API de verdad (el premio, simulado) y el reloj en la mano.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';

process.env.TZ='Europe/Madrid';
const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const corta=(texto,desde,hasta)=>texto.slice(texto.indexOf(desde),texto.indexOf(hasta));
let clock=Date.parse('2027-01-11T21:00:00Z');
const reloj=context=>{context.clock=()=>++clock;vm.runInContext('{const Real=Date;Date=class extends Real{constructor(...given){super(...(given.length?given:[clock()]))}static now(){return clock()}}}',context)};
const tCommunity=(s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v); // La etiqueta de community.js cuando no hay I18n.
const HORAS=corta(read('community.js'),'const diaDeMadrid','// quiet = la app');

// 1 · La hora local del cambio de día y de semana.
{
  const context=vm.createContext({Intl,tCommunity});context.window=context;reloj(context);vm.runInContext(HORAS,context);
  const hora=(zona,fecha)=>{process.env.TZ=zona;return context.cambioDeDia(fecha).hora},semana=zona=>{process.env.TZ=zona;return context.cambioDeSemana()};
  for(const [zona,dicho] of [['Europe/Madrid','medianoche'],['Atlantic/Canary','las 23:00'],['America/Argentina/Buenos_Aires','las 20:00'],['America/Mexico_City','las 17:00'],['Asia/Tokyo','las 8:00'],['Asia/Kolkata','las 4:30']])assert.equal(hora(zona,'2027-01-11'),dicho,zona);
  assert.equal(hora('America/Argentina/Buenos_Aires','2027-07-11'),'las 19:00','En verano Madrid va una hora más adelantada');
  assert.equal(hora('Europe/Madrid','2027-03-27'),'medianoche');assert.equal(hora('Europe/Madrid','2027-03-28'),'medianoche','El día del cambio de hora');
  assert.equal(hora('America/Argentina/Buenos_Aires'),'las 20:00','Sin fecha, la de hoy');
  assert.equal(semana('Europe/Madrid'),'el lunes');assert.equal(semana('America/Mexico_City'),'el domingo a las 17:00');assert.equal(semana('Asia/Tokyo'),'el lunes a las 8:00');
  // En inglés encajan detrás de «resets at», «before» y «resets».
  {
    const inglés=JSON.parse(fs.readFileSync(new URL('../idiomas/en/community.json',import.meta.url),'utf8')),en=vm.createContext({Intl,I18n:{idioma:'en',locale:'en-US'},tCommunity:(s,...v)=>typeof s==='string'?inglés[s]:inglés[s.reduce((a,b,i)=>`${a}{${i-1}}${b}`)].replace(/\{(\d)\}/g,(_,n)=>v[n])});
    en.window=en;reloj(en);vm.runInContext(HORAS,en);const llano=texto=>texto.replace(/\s/g,' ');
    for(const [zona,día,semanal] of [['Europe/Madrid','midnight','on Monday'],['America/Argentina/Buenos_Aires','8:00 PM','on Sunday at 8:00 PM'],['Asia/Tokyo','8:00 AM','on Monday at 8:00 AM']]){process.env.TZ=zona;assert.equal(llano(en.cambioDeDia('2027-01-11').hora),día);assert.equal(llano(en.cambioDeSemana()),semanal)}
  }

  // 2 · La votación de la comunidad se cierra al acabar el sábado en Madrid: se dice con el día y la hora de aquí.
  const código=read('comunidad.js');Object.assign(context,{t:tCommunity,daysBetween:(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)});
  vm.runInContext(corta(código,'  function countdown(r)','  function card('),context);
  const cierra=(zona,ahora)=>{process.env.TZ=zona;clock=Date.parse(ahora);return context.countdown({today:new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}).format(new Date(ahora)),closes:'2027-01-16'}).replace(/<\/?b>/g,'')};
  assert.equal(cierra('Europe/Madrid','2027-01-15T10:00:00Z'),'Se cierra mañana a medianoche');
  assert.equal(cierra('Europe/Madrid','2027-01-16T10:00:00Z'),'Se cierra hoy a medianoche');
  assert.equal(cierra('Europe/Madrid','2027-01-11T10:00:00Z'),'Quedan 5 días · hasta el sábado 16');
  assert.equal(cierra('America/Mexico_City','2027-01-15T02:00:00Z'),'Quedan 2 días · hasta el sábado 16 a las 17:00');
  assert.equal(cierra('America/Mexico_City','2027-01-16T18:00:00Z'),'Se cierra hoy a las 17:00');
}
process.env.TZ='Europe/Madrid';

// 3 · El reto con cuenta: sin red o con el día recién cambiado no se promete lo que no se sabe.
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-hora-')),auth={async current(request,cookie){const player=cookie(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const api=createApi({playedDays:async()=>200,store:fileStore(path.join(directory,'answers.json')),persistDays:false,now:()=>clock,auth,log:()=>{}});
const post=async(route,body,player)=>{const response=await api.handle(new Request('http://casi.test'+route,{method:'POST',headers:{'Content-Type':'application/json',cookie:'faraday_sesion='+player},body:JSON.stringify(body)}));return {status:response.status,data:await response.json()}};
const engine=['avatar.js','casi.js','chests.js','celebrations.js','medals.js','stats.js','progress.js'].map(read),hook='window.Progress={';
engine[engine.length-1]=engine.at(-1).replace(hook,()=>'window.Probe={attach,state:()=>state};'+hook);
const node=()=>{const own=new Map();return new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>'':key===Symbol.iterator?function*(){}:key==='then'?undefined:key==='length'?0:own.has(key)?own.get(key):own.set(key,node()).get(key),set:(_,key,value)=>{own.set(key,value);return true},apply:()=>node()})};
const idle=async()=>{for(let i=0;i<60;i++)await new Promise(setImmediate)};
// Una carga de la app. premio = lo que contesta el servidor al cobrar; net.off = sin red.
async function open(storage,player,{app,sinCuenta=false}={}){
  const heard={},shell=node(),toasts=[],cobros=[],net={off:false},respuesta={premio:{reason:'reto',amount:39}};shell.hidden=true;let timers=[];
  const document=Object.assign(node(),{hidden:false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(type,run)=>(heard[type]??=[]).push(run),dispatchEvent:event=>{for(const run of heard[event.type]||[])run(event)}});
  const context={console,URLSearchParams,playerReady:Promise.resolve(),playerId:()=>player,location:{search:'',pathname:'/'},history:node(),ChestOpen:node(),showToast:texto=>toasts.push(texto),document,
    localStorage:{getItem:key=>storage.has(key)?storage.get(key):null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
    $:selector=>selector==='#profile-shell'?shell:selector==='#auth-dialog'?null:node(),CustomEvent:class{constructor(type,init){Object.assign(this,{type,...init})}},setTimeout:run=>timers.push(run),clearTimeout:id=>{if(id)timers[id-1]=null},setInterval:()=>0,
    requestAnimationFrame:()=>0,matchMedia:()=>({matches:true,addEventListener(){}}),IntersectionObserver:class{observe(){}disconnect(){}},AbortSignal:{timeout:()=>undefined},
    fetch:async(route,{body})=>{
      const data=JSON.parse(body);if(net.off)throw Error('sin red');
      if(data.action==='premio'){cobros.push(data.day);return {ok:true,status:200,json:async()=>({coins:100,...respuesta.premio})}}
      const {status,data:answer}=await post(route,data,player);return {ok:status<400,status,json:async()=>answer};
    }};
  if(app)context.FaradayApp=app;
  context.window=context;context.tCommunity=tCommunity;context.addEventListener=()=>{};vm.createContext(context);reloj(context);vm.runInContext(HORAS,context);
  for(const source of engine)vm.runInContext(source,context);
  const settle=async()=>{for(let i=0;i<6;i++){const due=timers;timers=[];for(const run of due)run?.();await idle()}};
  if(!sinCuenta){await context.Probe.attach();await idle()}
  return {toasts,cobros,net,respuesta,settle,state:()=>context.Probe.state(),attach:async()=>{await context.Probe.attach();await idle()},tell(type,detail){document.dispatchEvent({type,detail})}};
}
const juega=(app,day,today=true)=>app.tell('faraday:day',{day,today,average:2});
const racha=(app,count,last)=>{app.state().streak={count,last}};
const dicho=(app,patrón)=>app.toasts.some(texto=>patrón.test(texto));
const noche='2027-01-11T21:00:00Z',mañana='2027-01-12T08:00:00Z',hoy='2027-01-11',app={ios:true,conectada:true};

// Con red y antes del cambio de día, como siempre.
{
  clock=Date.parse(noche);const a=await open(new Map(),randomUUID());racha(a,5,'2027-01-10');juega(a,hoy);await a.settle();
  assert.match(a.toasts.join(' | '),/Reto completado: \+\d+ ≈.*6 días seguidos/);assert.deepEqual(a.cobros,[hoy]);assert.equal(a.state().streak.count,6);
  assert(!dicho(a,/Reto del|aún no ha llegado/),'Nada más que decir');
}
// Sin red: se dice hasta cuándo hay que volver, en la hora de aquí; si llega al día siguiente, se explica y la racha no engaña.
for(const [zona,hasta] of [['Europe/Madrid','antes de medianoche'],['America/Argentina/Buenos_Aires','antes de las 20:00']]){
  process.env.TZ=zona;clock=Date.parse(noche.replace('21:00','17:00'));const storage=new Map(),player=randomUUID(),red={...app};
  const a=await open(storage,player,{app:red});racha(a,5,'2027-01-10');red.conectada=false;a.net.off=true;juega(a,hoy);await a.settle();
  assert.equal(a.toasts.at(-1),`Reto completado. Sin conexión: recupérala ${hasta} para que cuenten tu racha y el premio entero.`);
  assert(!dicho(a,/\+\d+ ≈/),'Sin red no se promete ningún importe');
  clock=Date.parse(mañana);red.conectada=true;a.net.off=false;a.respuesta.premio={reason:'archivo',amount:5};a.tell('faraday:enviado');await a.settle();
  assert.equal(a.toasts.at(-1),'El reto del 11 de enero de 2027 llegó después del cambio de día: se paga como archivo (+5 ≈) y no suma racha.');
  assert.deepEqual({...a.state().streak},{count:5,last:'2027-01-10'});assert.deepEqual(a.cobros,[hoy]);
}
process.env.TZ='Europe/Madrid';
// La app se abre ya sin red: la cuenta del teléfono se sabe igual, el reto queda por cobrar y, si llega a tiempo, se dice.
{
  clock=Date.parse(noche);const storage=new Map(),player=randomUUID();await (await open(storage,player)).settle();
  const red={ios:true,conectada:false},a=await open(storage,player,{app:red,sinCuenta:true});a.net.off=true;const antes=a.state().coins;juega(a,hoy);await a.settle();
  assert.match(a.toasts.at(-1),/antes de medianoche/);assert.equal(a.state().coins,antes,'Con cuenta paga el servidor');
  red.conectada=true;a.net.off=false;await a.attach();await a.settle();
  assert.deepEqual(a.cobros,[hoy]);assert(dicho(a,/Reto del 11 de enero de 2027 en tu cuenta: \+39 ≈/));
}
// La red que falla sin que el teléfono lo sepa (o la web): al no poder cobrarlo se avisa de lo mismo.
{
  clock=Date.parse(noche);const a=await open(new Map(),randomUUID());a.net.off=true;juega(a,hoy);await a.settle();
  assert(dicho(a,/aún no ha llegado.*antes de medianoche/));assert.equal(a.toasts.filter(texto=>/aún no ha llegado/.test(texto)).length,1);
}
// Acabar justo tras la medianoche con la página aún en el día anterior: no se anuncia un importe; la racha es la de ese día y
// las misiones de hoy no se dan por hechas.
{
  clock=Date.parse('2027-01-11T23:00:20Z');const a=await open(new Map(),randomUUID());racha(a,5,'2027-01-10');
  a.tell('faraday:answer',{day:hoy,question:'q1',factor:1.5,today:true});juega(a,hoy);
  assert.equal(a.toasts.at(-1),'Reto completado. El día acaba de cambiar: ahora verás lo que paga tu cuenta.');
  assert.deepEqual({...a.state().streak},{count:6,last:hoy});assert.equal(a.state().missions.day.progress['reto-hoy']??0,0);
  await a.settle();assert.equal(a.toasts.at(-1),'Reto del 11 de enero de 2027 en tu cuenta: +39 ≈.');
}
// Sin cuenta: 10 minutos de margen, también si la portada ya pasó de día; después es un reto del archivo.
for(const [hora,today,cuenta] of [['23:05:00',true,6],['23:05:00',false,5],['23:30:00',true,5]]){
  clock=Date.parse('2027-01-11T'+hora+'Z');const a=await open(new Map(),randomUUID(),{sinCuenta:true});racha(a,5,'2027-01-10');juega(a,hoy,today);
  assert.equal(a.state().streak.count,cuenta,hora+' '+today);
}
console.log('OK: hora local del cambio de día, cierre de la votación y reto sin red o a medianoche.');
