// Prueba la unidad elegida al responder (dist/unidades.js) y cómo la usa el reto (dist/app.js): qué sale marcado, qué se
// recuerda, qué cifra se envía con el botón y al acabarse el tiempo, y en qué unidad se enseña el resultado. Sin navegador.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8').replace(/\r/g,''),app=read('app.js');
const cut=(from,to)=>{const a=app.indexOf(from),b=app.indexOf(to,a);assert.ok(a>=0&&b>a,`dist/app.js ya no tiene «${from}» donde se esperaba`);return app.slice(a,b)};
const plano=value=>JSON.parse(JSON.stringify(value));
// Pasar el mismo `storage` a otra página equivale a recargar.
function page({storage={},languages=['es-ES'],broken=false}={}){
  const sent=[],toasts=[],help={textContent:''},form={opcion:undefined,querySelector:()=>form.opcion===undefined?null:{dataset:{unidad:form.opcion}}},field={value:'',focus(){}};
  const ctx={Intl,console,navigator:{language:languages[0],languages},sent,toasts,help,form,field,
    localStorage:{getItem:key=>storage[key]??null,setItem(key,value){if(broken)throw Error('lleno');storage[key]=String(value)},removeItem(key){delete storage[key]}},
    document:{addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]},addEventListener(){},
    $:selector=>({'#guess-input':field,'#guess-form':form,'#guess-help':help})[selector]||{hidden:true}};
  ctx.window=ctx;vm.createContext(ctx);
  for(const name of ['medidas.js','unidades.js','pistas.js'])vm.runInContext(read(name),ctx,{filename:'dist/'+name});
  vm.runInContext(`let activeDay=null,activeIndex=0;const clockKey=(day,index)=>day.id+':'+index;let guesses=[];
    const getGuesses=()=>guesses,saveGuesses=(day,list)=>{guesses=list;sent.push(list.at(-1))},syncGame=()=>{},adOpen=()=>false,dailyInFront=()=>true,toggleWorkspace=()=>{},showToast=text=>toasts.push(text);
    const unanswered=guess=>guess==null,showClosed=()=>{},notifyProgress=()=>{},todayKey='',PAUSE_SECONDS=60;
    ${cut('const DRAFTS=','// Se acabó el tiempo')}
    ${cut('function timeUp(','const timeUpNote')}const timeUpNote=(index,guess)=>guess===null?'sin cifra':'se envía';
    ${cut('const claveUnidad=','function sayResult')}
    ${cut('// La casilla de la cifra, la misma','// Las cifras escritas (o el ejemplo)')}
    let sendingGuess=false,finishedNow=null;${cut('async function commitGuess','// Pista de la pregunta')}
    const abre=(q,extra={})=>{activeDay={id:'dia',questions:[q],...extra};activeIndex=0;guesses=[]};`,ctx,{filename:'dist/app.js'});
  ctx.document.querySelector=selector=>selector==='#game-shell'?{hidden:false}:null;
  const shell=ctx.$;ctx.$=selector=>selector==='#game-shell'?{hidden:false}:shell(selector);
  const run=code=>vm.runInContext(code,ctx),open=(q,extra)=>{ctx.q=q;ctx.extra=extra;run('abre(q,extra)')};
  return {U:ctx.Unidades,Pistas:ctx.Pistas,ctx,storage,sent,toasts,help,run,open,
    submit(texto,opcion){field.value=texto;form.opcion=opcion;run('submitGuess({preventDefault(){}})')},
    draft(texto,opcion){ctx.t=texto;ctx.o=opcion;run("setDraft('dia:0',t,o)")},timeUp(){run('timeUp(activeDay,0)')},
    result(guess){ctx.g=guess;return plano(run('enSuUnidad(q,g)'))}};
}
const metros={id:'m',unit:'metros',answer:452},km={id:'k',unit:'km',answer:66},toallas={id:'t',unit:'toallas',answer:33333},anos={id:'a',unit:'años',answer:2549},grados={id:'g',unit:'°C',answer:37},veces={id:'v',unit:'veces',answer:2};

{ // Qué sale marcado: la original o su pareja, según el idioma o el sistema elegido antes. La unidad no se recuerda.
  assert.equal(page().U.abrir(metros),'m');
  const us=page({languages:['en-US','es']});assert.equal(us.U.abrir(metros),'pie');assert.equal(us.U.abrir(km),'milla');assert.equal(us.U.abrir(toallas),'unidad');
  const one=page();one.U.elegir(metros,'pie');
  assert.deepEqual(JSON.parse(one.storage['casi-casi:unidades']),{sistema:'imperial'});
  const again=page({storage:one.storage});assert.equal(again.U.abrir(metros),'pie');assert.equal(again.U.abrir(km),'milla','La pareja de cada una, no la última');assert.equal(again.U.abrir(anos),'ano');
  again.U.elegir(km,'milla');assert.equal(again.U.abrir(metros),'pie','Tras unas millas, los metros salen en pies');
  again.U.elegir(anos,'siglo');assert.equal(again.U.abrir(anos),'ano','Los siglos no se recuerdan');assert.equal(again.U.sistema(),'imperial','Un siglo no es de ningún sistema');
  again.U.elegir(km,'m');assert.deepEqual(JSON.parse(one.storage['casi-casi:unidades']),{sistema:'metrico'});assert.equal(again.U.abrir(km),'km','Vuelve a la original, no a los metros elegidos');assert.equal(again.U.abrir(metros),'m');
  const vieja=page({storage:{'casi-casi:unidades':'{"sistema":"metrico","ultimas":{"longitud":"milla"}}'}});assert.equal(vieja.U.abrir(km),'km','Lo que guardaba la regla de antes no cuenta');
  again.U.elegir(toallas,'millones');assert.equal(again.U.abrir(toallas),'unidad','Las escalas no se recuerdan');
  again.U.elegir(metros,'docenas');assert.equal(again.U.sistema(),'metrico','Una opción que no es de la pregunta no hace nada');
  for(const roto of ['no es json','[]','{"sistema":"x","ultimas":7}','null'])assert.equal(page({storage:{'casi-casi:unidades':roto}}).U.abrir(metros),'m',roto);
  const lleno=page({broken:true});lleno.U.elegir(metros,'pie');assert.equal(lleno.U.abrir(metros),'pie','Sin sitio donde guardar, dura hasta cerrar');
}

{ // Al confirmar se envía la cifra en la unidad de la pregunta.
  const p=page();
  p.open(metros);p.submit('5','pie');assert.deepEqual(p.sent,[1.524]);const {real,...rest}=p.result(1.524);assert.deepEqual(rest,{opcion:'pie',tu:{cifra:5,unidad:'pies'},original:{cifra:452,unidad:'metros'}});
  assert.equal(real.unidad,'pies');assert.ok(Math.abs(real.cifra-452/.3048)<1e-6);
  p.open(toallas);p.submit('40','miles');assert.equal(p.sent.at(-1),40000);assert.equal(p.result(40000).tu.unidad,'miles de toallas');
  p.open(veces);p.submit('3',undefined);assert.equal(p.sent.at(-1),3,'Sin selector, tal cual');assert.equal(p.result(3).original,null);
  p.open(grados);p.submit('20','f');assert.equal(p.sent.length,3,'20 °F son grados bajo cero: no se envía');assert.match(p.help.textContent,/cifra mayor/);
  p.submit('0','f');assert.match(p.help.textContent,/mayor que cero/);p.submit('98,6','f');assert.equal(p.sent.at(-1),37);
}

{ // Al acabarse el tiempo se envía el borrador, en la unidad en la que se escribió.
  const p=page();p.open(metros);p.draft('5','milla');
  const later=page({storage:p.storage});later.open(metros);later.timeUp();assert.deepEqual(later.sent,[8046.72]);assert.deepEqual(later.toasts,['se envía']);
  assert.equal(later.result(8046.72).tu.cifra,5);assert.equal(later.run("getDraft('dia:0').texto"),'','El borrador se borra al enviarse');
  // Un borrador de antes de poder elegir era de la unidad original, aunque ahora la preferida sea otra.
  const old=page({storage:{'casi-casi:borradores':'{"dia:0":"5"}'},languages:['en-US']});old.open(metros);old.timeUp();assert.deepEqual(old.sent,[5]);
  const cold=page();cold.open(grados);cold.draft('20','f');cold.timeUp();assert.deepEqual(cold.sent,[null],'Bajo cero queda sin respuesta');
  const blank=page();blank.open(metros);blank.draft('','pie');assert.deepEqual(plano(blank.run("getDraft('dia:0')")),{texto:'',opcion:'pie'},'La unidad elegida se recuerda sin cifra');blank.timeUp();assert.deepEqual(blank.sent,[null]);
  blank.run("setDraft('x','');setDraft('x','7')");assert.deepEqual(plano(blank.run("getDraft('x')")),{texto:'7'});
}

{ // El resultado: si no se sabe la unidad, o la respuesta guardada ya no es esa, todo en la original.
  const p=page();p.open(metros);p.submit('5','pie');
  assert.deepEqual(p.result(300),{opcion:'m',tu:{cifra:300,unidad:'metros'},real:{cifra:452,unidad:'metros'},original:null});
  assert.equal(p.result(null).original,null);assert.equal(p.result(1.5240000000001).opcion,'pie','El redondeo del servidor no cuenta');
  p.open(metros,{practice:true});assert.equal(p.result(1.524).original,null,'La práctica se apunta aparte');
  p.open(metros);p.submit('7','m');assert.equal(p.storage['casi-casi:respondido-en'],'{}','En la original no hace falta apuntar nada');
  for(let i=0;i<950;i++)p.U.apuntar('n'+i,metros,'pie',5,1.524);const all=Object.keys(JSON.parse(p.storage['casi-casi:respondido-en']));assert.equal(all.length,900);assert.equal(all.at(-1),'n949');
}

{ // El selector y la pista.
  const {U,Pistas,ctx}=page(),html=U.control(metros,'pie','guess-input');
  assert.match(html,/role="combobox"/);assert.equal((html.match(/role="option"/g)||[]).length,5);assert.match(html,/data-opcion="pie" aria-label="pies" aria-selected="true"/);assert.equal((html.match(/aria-selected="true"/g)||[]).length,1);
  assert.equal(U.control(veces,'unidad','guess-input'),'<span class="guess-unit">veces</span>');
  const boton=(q,opcion)=>U.control(q,opcion,'i').match(/unidad-nombre">([^<]*)/)[1],lista=q=>[...U.control(q,'unidad','i').matchAll(/<\/svg>([^<]+)<\/span>/g)].map(m=>m[1]).join();
  assert.equal(boton(toallas,'miles'),'miles de toallas');assert.equal(boton(toallas,'unidad'),'toallas');assert.equal(boton({id:'d',unit:'miles de millones de dólares'},'milmillones'),'miles de millones de dólares');assert.equal(boton(metros,'km'),'km');
  assert.equal(lista(toallas),'toallas,miles,millones,miles de millones','La lista sigue con los nombres cortos');
  assert.match(U.etiqueta(km,'milla','guess-input'),/en <span data-unidad-dicha>millas<\/span>/);assert.ok(!U.control({id:'x',unit:'<b>cosas'},'unidad','i').includes('<b>'));
  ctx.localStorage.setItem('casi-casi:pistas','{}');
  const hint=(q,opcion)=>{const line={};ctx.document.getElementById=()=>line;Pistas.enUnidad(q,opcion);return line.innerHTML};
  assert.equal(hint(metros,'m'),'La respuesta está <b>entre 100 y 1.000</b> metros.');assert.equal(hint(metros,'pie'),'La respuesta está <b>entre 328 y 3.280</b> pies.');
  assert.equal(hint(toallas,'miles'),'La respuesta está <b>entre 10.000 y 100.000</b> toallas.','Las escalas dejan la pista como estaba');
  assert.equal(hint({...km,answer:4e6},'milla'),'La respuesta está <b>entre 621.000 y 6,21 millones</b> de millas.');
}
assert.match(read('community.js'),/LEAVING=.*respondido-en\$/,'Al salir de la cuenta no queda en qué unidad respondió');
console.log('Unidades al responder correctas.');
