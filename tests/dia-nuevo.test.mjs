// La app sigue viva de un día para otro: community.js avisa del día nuevo (faraday:dia) y las pantallas se ponen al día.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const leer=nombre=>fs.readFileSync(new URL('../dist/'+nombre,import.meta.url),'utf8');

// 1 · El aviso: solo cuando cambia la fecha, después de «Ya está el reto de hoy.» (para que otro aviso lo tape) y con el
// archivo de la web renovado, que si no pierde el día que sale del calendario.
const código=leer('community.js'),desde=código.indexOf('// El reto es el de la fecha de Madrid'),hasta=código.indexOf('// Con un 0 %',desde);
let respuesta,fecha='2027-01-04';const hechos=[];
const página={tCommunity:(s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v),diaDeMadrid:()=>fecha,setInterval(){},noDailyNote:()=>'Sin conexión: el reto de hoy llegará cuando vuelva',DAYS:[{id:'2027-01-04'}],todayKey:'2027-01-04',currentDay:{id:'2027-01-04'},AbortSignal,
  fetch:async()=>({ok:true,json:async()=>respuesta}),renderWeek:()=>hechos.push('portada'),showToast:texto=>hechos.push(texto),
  CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail}},document:{dispatchEvent:evento=>hechos.push([evento.type,{...evento.detail}]),addEventListener(tipo,hacer){if(tipo==='click')tocar=hacer}}};
let tocar;
página.window=página;página.DAILY_CALENDAR={archive:['viejo']};vm.createContext(página);
vm.runInContext(código.slice(desde,hasta),página);
respuesta={date:'2027-01-04',days:[{id:'2027-01-04'}],archive:['igual']};await página.refreshDailyCalendar();
assert.deepEqual(hechos,[],'El mismo día no repinta ni avisa');
{
  const antigua={id:fecha,questions:[{id:'p',revision:1,answer:10}]},nueva={id:fecha,questions:[{id:'p',revision:2,answer:17}]};
  página.I18n={idioma:'en'};página.DAYS=[antigua];página.currentDay=página.activeDay=antigua;
  respuesta={date:fecha,days:[nueva]};await página.refreshDailyCalendar({quiet:true});
  assert.equal(página.currentDay,nueva,'La revisión nueva se usará al volver a abrir el reto');
  assert.equal(página.activeDay,antigua,'La partida en curso conserva su pregunta');
  delete página.I18n;delete página.activeDay;hechos.length=0;
}
fecha='2027-01-05';
respuesta={date:'2027-01-05',days:[{id:'2027-01-05'}],archive:['2027-01-04']};await página.refreshDailyCalendar();
assert.deepEqual(hechos,['portada','Ya está el reto de hoy.',['faraday:dia',{antes:'2027-01-04',día:'2027-01-05'}]]);
assert.deepEqual(página.DAILY_CALENDAR.archive,['2027-01-04']);

// 1 bis · Toda la noche sin red: la jornada guardada no se abre como si fuera la de hoy, ni al volver ni al tocar.
const conRed=página.fetch;página.fetch=async()=>{throw Error('sin red')};página.FaradayApp={conectada:false};
for(const [día,mirar] of [['2027-01-06',()=>página.refreshDailyCalendar()],['2027-01-07',()=>tocar({target:{closest:()=>true}})]]){
  hechos.length=0;const antes=página.todayKey;fecha=día;await mirar();
  assert.equal(página.todayKey,día);assert.equal(página.currentDay,null);assert.equal(página.diaSinConfirmar,true);
  assert.deepEqual(hechos.slice(0,2),['portada',['faraday:dia',{antes,día}]]);
}
assert.equal(hechos.at(-1),'Sin conexión: el reto de hoy llegará cuando vuelva','Al tocar se dice por qué no se abre');
hechos.length=0;tocar({target:{closest:()=>true}});await página.refreshDailyCalendar();assert.deepEqual(hechos,[],'Una vez por día');
// Vuelve la red: llega la jornada y se avisa otra vez a las pantallas, que sin red no pudieron ponerse al día.
página.fetch=conRed;delete página.FaradayApp;respuesta={date:'2027-01-07',days:[{id:'2027-01-07'}]};await página.refreshDailyCalendar();
assert.equal(página.currentDay.id,'2027-01-07');assert.equal(página.diaSinConfirmar,false);
assert.deepEqual(hechos,['portada','Ya está el reto de hoy.',['faraday:dia',{antes:'2027-01-07',día:'2027-01-07',repetido:true}]]);
// Un teléfono con la fecha adelantada: manda el servidor y no se vuelve a pasar de día cada minuto.
fecha='2027-01-09';respuesta={date:'2027-01-08',days:[{id:'2027-01-08'}]};await página.refreshDailyCalendar();
hechos.length=0;tocar({target:{closest:()=>true}});await página.refreshDailyCalendar();
assert.equal(página.todayKey,'2027-01-08');assert.deepEqual(hechos,[]);

// La respuesta de antes de medianoche llega pasada la medianoche y se va la red: el día se pasa igual.
fecha='2027-01-09';respuesta={date:'2027-01-09',days:[{id:'2027-01-09'}]};página.fetch=async()=>{fecha='2027-01-10';return {ok:true,json:async()=>respuesta}};await página.refreshDailyCalendar();
página.fetch=async()=>{throw Error('sin red')};página.FaradayApp={conectada:false};await página.refreshDailyCalendar();
assert.equal(página.todayKey,'2027-01-10');delete página.FaradayApp;página.fetch=conRed;

// 2 · Ligas: el resumen del lunes sale sin recargar, y si hay algo delante espera sin darlo por visto.
const oyentes={},guardado=new Map([['casi-casi:ligas:mias','["ABCDEF"]']]),pedidas=[],esperas=[],clases=new Set(),premios=[];
const nodo=()=>({hidden:true,dataset:{},classList:{add(){},remove(){}},addEventListener(){},focus(){},innerHTML:''}),nodos={};
const liga={todayKey:'2027-01-10',URLSearchParams,Intl,Date,location:{search:'',pathname:'/'},history:{},playerReady:Promise.resolve(),
  playerId:()=>'x',escapeHtml:String,times:String,showToast(){},$:id=>nodos[id]??=nodo(),
  localStorage:{getItem:k=>guardado.get(k)??null,setItem:(k,v)=>guardado.set(k,String(v))},
  setTimeout:hacer=>esperas.push(hacer),clearTimeout(){},AbortSignal,
  CustomEvent:class{constructor(type,{detail}={}){this.type=type;this.detail=detail}},
  fetch:async(ruta,{body})=>{const {action}=JSON.parse(body);pedidas.push(action);const lunes=liga.todayKey>'2027-01-10';
    return {ok:true,status:200,json:async()=>({week:{start:lunes?'2027-01-04':'2026-12-28',end:lunes?'2027-01-10':'2027-01-03'},leagues:lunes?[{code:'ABCDEF',name:'Curro',total:2,position:1,average:2,winners:[{you:true,name:'Yo',average:2}]}]:[]})}},
  document:{body:{classList:{contains:c=>clases.has(c),add:c=>clases.add(c),remove:c=>clases.delete(c)}},querySelector:()=>null,querySelectorAll:()=>[],
    addEventListener:(tipo,hacer)=>(oyentes[tipo]??=[]).push(hacer),dispatchEvent:evento=>{if(evento.type==='faraday:liga')premios.push(evento.detail.won)}}};
liga.window=liga;vm.createContext(liga);
const asentar=()=>new Promise(listo=>setImmediate(()=>setImmediate(listo)));
vm.runInContext(leer('ligas.js'),liga);await asentar();
assert.equal(guardado.get('casi-casi:ligas:resumen'),'"2026-12-28"','Al cargar el domingo se ve la semana anterior');
pedidas.length=0;liga.todayKey='2027-01-11';clases.add('modal-open');
oyentes['faraday:dia'].forEach(hacer=>hacer({}));await asentar();
assert.deepEqual(pedidas,[],'Con una partida delante no se pide');
assert.equal(esperas.length,1,'Se vuelve a probar luego');
clases.clear();esperas.pop()();await asentar();
assert.deepEqual(pedidas,['resumen']);assert.deepEqual(premios,[1]);
assert.equal(nodos['#league-shell'].hidden,false,'El resumen se abre');
assert.equal(guardado.get('casi-casi:ligas:resumen'),'"2027-01-04"');
oyentes['faraday:dia'].forEach(hacer=>hacer({}));await asentar();
assert.deepEqual(pedidas,['resumen'],'Una vez por semana');

console.log('OK: día nuevo con la app viva (aviso, archivo y resumen de liga).');
