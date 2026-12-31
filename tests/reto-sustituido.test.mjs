// Nadie juega ni paga una pista de un reto que no es (decisión 0172): un lunes la base de datos cambia las preguntas escritas a
// mano por las de la comunidad. Qué pasa si no se puede leer, con los identificadores viejos y con las cifras del navegador.
// Supabase simulado; los trozos del navegador son los de verdad (dist/app.js y dist/community.js). Sin red ni claves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {createHash,randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {supabaseStore} from '../lib/stores.mjs';
import {memoryCommunity} from '../lib/comunidad.mjs';
import {memoryLeagues} from '../lib/ligas.mjs';
import {fileContinuations} from '../lib/continuaciones.mjs';
import {editorialDays} from '../content-engine.mjs';

const tests=[];const test=(name,work)=>tests.push([name,work]);
const SUNDAY='2027-01-03',MONDAY='2027-01-04',TUESDAY='2027-01-05',at=(date,hour='09:00')=>Date.parse(`${date}T${hour}:00Z`);
const hash=player=>createHash('sha256').update(player).digest('hex');
const hand=date=>editorialDays.find(day=>day.id===date).questions,HAND=hand(MONDAY).map(q=>q.id);
const COMMUNITY=[1,2,3].map(n=>`comunidad-${MONDAY}-${n}`);
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-sustituido-'));

// PostgREST con days, questions y answers. reads=false: falla leer las jornadas; lo demás sigue.
function database(){
  const db={days:new Map(),questions:new Map(),answers:[],reads:true,ready:true};
  const publish=(id,questions,source)=>{
    for(const q of [...db.questions.values()])if(q.day_id===id)db.questions.delete(q.id);
    db.days.set(id,{id,name:'Lunes',theme:'',source});
    questions.forEach((q,i)=>db.questions.set(q.id,{id:q.id,day_id:id,position:i+1,content:q}));
  };
  for(const date of [MONDAY,TUESDAY])publish(date,hand(date),'piloto');
  db.substitute=()=>publish(MONDAY,hand(MONDAY).map((q,i)=>({...q,id:COMMUNITY[i],title:`La de la comunidad ${i+1}`,community:{proposal:randomUUID(),votes:3-i}})),'ia');
  const of=id=>[...db.questions.values()].filter(q=>q.day_id===id).sort((a,b)=>a.position-b.position);
  db.fetch=async(input,init={})=>{
    const url=new URL(input),route=url.pathname.replace('/rest/v1/',''),p=url.searchParams,method=init.method||'GET',body=init.body?JSON.parse(init.body):null;
    if(route==='rpc/save_generated_day')return db.ready?Response.json({ready:true}):new Response('{}',{status:404});
    if(route==='days'&&method==='GET'){
      if(!db.reads)return new Response('caído',{status:503});
      let rows=[...db.days.values()];
      for(const filter of p.getAll('id')){const [op,value]=[filter.slice(0,filter.indexOf('.')),filter.slice(filter.indexOf('.')+1)];rows=rows.filter(row=>op==='eq'?row.id===value:op==='gte'?row.id>=value:op==='lte'?row.id<=value:row.id<value)}
      if(p.get('source'))rows=rows.filter(row=>'eq.'+row.source===p.get('source'));
      rows.sort((a,b)=>(a.id<b.id?-1:1)*(p.get('order')==='id.desc'?-1:1));
      return Response.json(rows.slice(0,Number(p.get('limit')||1000)).map(row=>({...row,questions:of(row.id).map(q=>({id:q.id,position:q.position,content:q.content,category:q.content.category}))})));
    }
    if(route==='questions'&&method==='GET'){
      if(p.get('id'))return Response.json([db.questions.get(p.get('id').slice(3))].filter(Boolean));
      return Response.json(of(p.get('day_id').slice(3)));
    }
    if(route==='answers'&&method==='GET'){
      const ids=p.get('question_id')?.startsWith('in.')?p.get('question_id').slice(4,-1).split(',').map(one=>one.replaceAll('"','')):null,player=p.get('player_hash')?.slice(3);
      return Response.json(db.answers.filter(a=>(!ids||ids.includes(a.question_id))&&(!player||a.player_hash===player)));
    }
    if(route==='answers'){
      if(!db.questions.has(body.question_id))return new Response('{"code":"23503"}',{status:409});
      if(db.answers.some(a=>a.question_id===body.question_id&&a.player_hash===body.player_hash))return Response.json([]);
      db.answers.push(body);return Response.json([body],{status:201});
    }
    return new Response(null,{status:201});
  };
  return db;
}

// Una instancia del servidor (server() abre otra sobre la misma base de datos, sin memoria).
function world({day=MONDAY,generator=true}={}){
  const db=database(),w={db,clock:at(day)};
  const store={...supabaseStore({url:'https://base.test',key:'clave',fetch:db.fetch}),community:memoryCommunity(),leagues:memoryLeagues(),continuations:fileContinuations(path.join(directory,randomUUID()+'.json'))};
  for(const key of ['trends','ascension','social','lobby','casino','avisos','moderation','ranks','referrals','duels'])delete store[key];
  w.store=store;
  const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
  w.server=()=>createApi({store,persistDays:false,auth,now:()=>w.clock,log:()=>{},playedDays:async()=>200,generator:generator?{secret:'s3',run:async()=>({})}:undefined});
  let api=w.server();
  w.restart=()=>{api=w.server()};
  w.get=async route=>{const r=await api.handle(new Request('http://casi.test'+route)),text=await r.text();return {status:r.status,text,data:text.startsWith('{')?JSON.parse(text):null}};
  w.post=async(route,body,player)=>{const r=await api.handle(new Request('http://casi.test/api/'+route,{method:'POST',headers:{'Content-Type':'application/json',...(player?{cookie:'faraday_sesion='+player}:{})},body:JSON.stringify(body)}));return {status:r.status,data:await r.json()}};
  w.answer=(question,player=randomUUID(),guess=100)=>w.post('answers',{question,player,guess});
  w.player=async(coins=500)=>{const id=randomUUID();await store.community.credit(hash(id),coins,'prueba');return id};
  w.coins=async id=>(await store.community.progress(hash(id))).coins;
  w.hint=(question,player)=>w.post('progreso',{action:'pista',question},player);
  w.ids=async date=>(await w.get('/api/calendar')).data.days.find(d=>d.id===date)?.questions.map(q=>q.id);
  return w;
}

test('un lunes sin poder leer no enseña el reto escrito, y vuelve solo',async()=>{
  const w=world();w.db.substitute();w.db.reads=false;
  const calendar=(await w.get('/api/calendar')).data;
  assert.equal(calendar.date,MONDAY);assert.deepEqual(calendar.unread.at(-1),MONDAY);
  assert(!calendar.days.some(d=>calendar.unread.includes(d.id)),'Ningún lunes sin leer viene en el calendario');
  assert(calendar.days.some(d=>d.id===SUNDAY),'Los demás días siguen saliendo del repositorio');
  assert.match((await w.get('/daily-content.js')).text,/"unread":\[/);
  assert.equal((await w.get('/api/day?date='+MONDAY)).status,503);
  const player=await w.player();
  for(const id of [HAND[0],COMMUNITY[0]]){
    assert.equal((await w.answer(id,player)).status,503,'Ni se rechaza ni se guarda: se vuelve a intentar');
    assert.equal((await w.hint(id,player)).status,503);
  }
  assert.deepEqual([w.db.answers.length,await w.coins(player)],[0,500]);
  w.db.reads=true;
  const back=(await w.get('/api/calendar')).data;
  assert.equal(back.unread,undefined);assert.deepEqual(back.days.find(d=>d.id===MONDAY).questions.map(q=>q.id),COMMUNITY);
  assert.equal((await w.answer(COMMUNITY[0],player)).status,200);
});

test('con una lectura anterior se sirve esa; los demás días, el repositorio; con el generador apagado, igual',async()=>{
  const w=world();w.db.substitute();
  assert.deepEqual(await w.ids(MONDAY),COMMUNITY);
  w.db.reads=false;
  const calendar=(await w.get('/api/calendar')).data;
  assert(!calendar.unread?.includes(MONDAY));assert.deepEqual(calendar.days.find(d=>d.id===MONDAY).questions.map(q=>q.id),COMMUNITY);
  assert.deepEqual((await w.get('/api/day?date='+MONDAY)).data.questions.map(q=>q.id),COMMUNITY);
  assert.equal((await w.answer(COMMUNITY[0])).status,200);assert.equal((await w.answer(HAND[0])).status,400);

  const tuesday=world({day:TUESDAY});tuesday.db.reads=false;
  assert.deepEqual(await tuesday.ids(TUESDAY),hand(TUESDAY).map(q=>q.id));
  assert.equal((await tuesday.get('/api/day?date='+TUESDAY)).status,200);

  // Apagar la comunidad no deshace los lunes ya publicados: siguen protegidos. Los de antes de que existiera, no hace falta.
  const off=world({generator:false});off.db.substitute();off.db.reads=false;
  const data=(await off.get('/api/calendar')).data,player=await off.player();
  assert.deepEqual(data.unread,[MONDAY]);assert(data.days.some(d=>d.id==='2026-12-28'));
  assert.equal((await off.get('/api/day?date='+MONDAY)).status,503);
  assert.equal((await off.hint(HAND[0],player)).status,503);assert.equal(await off.coins(player),500);
});

test('al leer un día sus identificadores de antes dejan de valer, y uno futuro no se recuerda',async()=>{
  // El domingo alguien pide una pregunta escrita del lunes: aún no ha salido y no se queda en memoria.
  const w=world({day:SUNDAY}),player=await w.player();
  assert.equal((await w.answer(HAND[0],player)).data.code,'futuro');
  w.db.substitute();w.clock=at(MONDAY);
  assert.equal((await w.answer(HAND[0],player)).status,400,'Antes daba 500 por la clave ajena');
  assert.equal((await w.answer(COMMUNITY[0],player)).status,200);

  // Leído el lunes escrito y sustituido después: la siguiente lectura lo olvida.
  const late=world();
  assert.deepEqual(await late.ids(MONDAY),HAND);
  late.db.substitute();
  assert.deepEqual(await late.ids(MONDAY),COMMUNITY);
  assert.equal((await late.answer(HAND[0])).status,400);
});

test('una pista se cobra solo si la pregunta está en su día, o en una práctica de hoy',async()=>{
  const w=world(),player=await w.player();w.db.substitute();
  const stale=await w.hint(HAND[0],player);
  assert.deepEqual([stale.status,stale.data.code,await w.coins(player)],[409,'sustituida',500]);
  assert.equal((await w.hint('no-existe-1',player)).status,409);
  assert.equal((await w.hint(COMMUNITY[0],player)).status,200);assert.equal(await w.coins(player),400);
  assert.equal((await w.hint(hand(SUNDAY)[0].id,player)).status,200,'Un reto pasado');
  assert.equal((await w.hint(hand(TUESDAY)[0].id,player)).status,409,'Uno que aún no ha salido');
  // La práctica extra saca preguntas escritas de retos pasados, también de un lunes que se sustituyó.
  w.clock=at('2027-01-11');
  assert.equal((await w.hint(HAND[1],player)).status,409);
  await w.store.continuations.put('publico','2027-01-11',hash(player),'daily:'+randomUUID(),{questions:[hand(MONDAY)[1]],guesses:[]},0);
  assert.equal((await w.hint(HAND[1],player)).status,200);assert.equal(await w.coins(player),200);
});

test('las respuestas guardadas no fallan porque un lunes no se pueda leer',async()=>{
  const w=world(),player=randomUUID();w.db.substitute();
  for(const id of COMMUNITY)assert.equal((await w.answer(id,player)).status,200);
  w.restart();w.db.reads=false;
  const lost=await w.post('jugador',{player},player);
  assert.deepEqual([lost.status,lost.data.progress],[200,{}]);
  w.db.reads=true;
  assert.deepEqual((await w.post('jugador',{player},player)).data.progress,{[MONDAY]:[100,100,100]});
});

test('el sí de la comunidad se recuerda 5 minutos, y antes de cobrar se pregunta otra vez',async()=>{
  const w=world({day:'2026-12-30'}),author=await w.player(),open=async()=>(await w.post('comunidad',{action:'ronda'})).data.open;
  assert.equal(await open(),true);w.db.ready=false;
  assert.equal(await open(),true);
  // Necesita que proponer y votar pidan running({fresh:true}) (lib/comunidad.mjs).
  const paid=await w.post('comunidad',{action:'proponer',openai:true,title:'¿Cuántas cosas caben aquí?',unit:'cosas',name:'Ana'},author);
  assert.deepEqual([paid.status,paid.data.code,await w.coins(author)],[503,'pausa',500]);
  w.db.ready=true;w.clock+=6*60000;assert.equal(await open(),true);
  w.db.ready=false;w.clock+=6*60000;assert.equal(await open(),false,'Un sí no vale para siempre');
});

// ---------- El navegador.
const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const cut=(source,from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert(start>=0&&end>start,'Falta «'+from+'»');return source.slice(start,end)};
const llano=value=>JSON.parse(JSON.stringify(value));
const questions=(...ids)=>ids.map(id=>({id}));
const before={id:MONDAY,questions:questions('a1','a2','a3')},after={id:MONDAY,questions:questions('c1','c2','c3')};

// Las cifras guardadas y sus apuntes (dist/app.js).
function saved(){
  const kept=new Map(),cleared=[],page={tApp:(s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v),JSON,Array,Map,sessionGuesses:new Map(),calendarDay:null,showToast(){},
    localStorage:{getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,String(v)),removeItem:k=>kept.delete(k)},
    storedDay:()=>page.calendarDay,clockKey:(day,i)=>`reto:${day.id}:${i}`,setDraft:(key,value)=>cleared.push(['borrador',key,value])};
  page.window=page;page.RoundTimer={clear:key=>cleared.push(['reloj',key])};vm.createContext(page);
  vm.runInContext(cut(read('app.js'),'function getGuesses','// Una pregunta a la que se le agotó'),page);
  return {page,kept,cleared};
}

test('las cifras guardadas saben de qué pregunta son',()=>{
  const {page,kept}=saved();
  // Lo guardado antes de este cambio no lo dice, y vale.
  kept.set('casi-casi:v2:'+MONDAY,'[5,6]');
  assert.deepEqual(llano(page.getGuesses(after)),[5,6]);
  kept.clear();
  page.saveGuesses(before,[5,6]);
  assert.deepEqual(llano(page.getGuesses(before)),[5,6]);
  assert.deepEqual(llano(page.getGuesses(after)),[],'No se enseñan como respuesta de las nuevas');
  assert.deepEqual(llano(page.getGuesses({id:MONDAY,questions:questions('a1','c2','c3')})),[5],'Con una igual, esa sí');
  assert.deepEqual(llano(page.getGuesses({id:MONDAY})),[5,6],'Sin preguntas (un resumen del archivo), lo guardado');
  // El servidor manda las suyas: son de las preguntas de ahora.
  kept.set('casi-casi:v2:'+MONDAY,'[7]');assert.equal(page.trustGuesses(MONDAY,1),true);
  assert.deepEqual(llano(page.getGuesses(after)),[7]);assert.equal(page.trustGuesses(MONDAY,1),false);
});

test('el reloj, el borrador y las cifras de otra pregunta no pasan a la nueva',()=>{
  const {page,kept,cleared}=saved();page.calendarDay=before;
  page.claimQuestion(before,[]);page.saveGuesses(before,[5]);page.claimQuestion(before,[5]);assert.deepEqual(cleared,[]);
  page.calendarDay=after;
  page.claimQuestion(after,page.getGuesses(after));
  assert.deepEqual(cleared,[['reloj',`reto:${MONDAY}:0`],['borrador',`reto:${MONDAY}:0`,'']]);
  assert.equal(kept.get('casi-casi:v2:'+MONDAY),undefined);
  // Al llegar a la segunda, también: su reloj estaba en marcha con la de antes.
  cleared.length=0;page.saveGuesses(after,[8]);page.claimQuestion(after,page.getGuesses(after));
  assert.deepEqual(cleared[0],['reloj',`reto:${MONDAY}:1`]);assert.deepEqual(llano(page.getGuesses(after)),[8]);
  // Una jornada que ya no es la del calendario (abierta cuando cambió) no borra nada.
  cleared.length=0;page.claimQuestion(before,[]);assert.deepEqual(cleared,[]);assert.deepEqual(llano(page.getGuesses(after)),[8]);
});

test('una pestaña con el reto de antes no pisa lo respondido en el de ahora',()=>{
  const {page,kept}=saved(),antes={...before},ahora={id:MONDAY,questions:questions('comunidad-1','comunidad-2','comunidad-3')};page.calendarDay=antes;
  page.claimQuestion(antes,[]);
  // Otra pestaña, con el reto de ahora, responde la primera (las dos comparten lo guardado).
  kept.set('casi-casi:v2:'+MONDAY,'[80]');kept.set('casi-casi:preguntas:'+MONDAY,'["comunidad-1",null,null]');
  assert.deepEqual(llano(page.getGuesses(antes)),[]);page.saveGuesses(antes,[9]);
  assert.deepEqual(llano(page.getGuesses(antes)),[9],'La antigua sigue con lo suyo');assert.deepEqual(llano(page.getGuesses(ahora)),[80]);
  const otra={...before,guesses:undefined};page.claimQuestion(otra,[]);assert.deepEqual(llano(page.getGuesses(ahora)),[80],'Abrirla otra vez tampoco lo borra');
});

test('las cifras de otras preguntas no se mandan',async()=>{
  const {page,kept}=saved(),sent=[];
  page.answersOf=id=>JSON.parse(kept.get('casi-casi:v2:'+id)||'[]');page.AbortSignal=AbortSignal;page.Number=Number;
  page.fetch=async(_,{body})=>{sent.push(JSON.parse(body).question);return {ok:true}};
  vm.runInContext(cut(read('community.js'),'async function sendDay','// Antes de pedir el premio'),page);
  page.saveGuesses(before,[5,6]);
  assert.equal(await page.sendDay(after,'yo'),0);assert.deepEqual(sent,[]);
  assert.equal(await page.sendDay(before,'yo'),2);assert.deepEqual(sent,['a1','a2']);
});

test('el calendario se refresca si cambian las preguntas de hoy, y vuelve a pedir lo que no se leyó',async()=>{
  const code=read('community.js'),said=[],waits=[];let response,open=false;
  const page={tCommunity:(s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v),diaDeMadrid:()=>MONDAY,setInterval(){},setTimeout:(run,ms)=>{waits.push({run,ms});return waits.length},clearTimeout(){},AbortSignal,
    DAYS:[before],todayKey:MONDAY,currentDay:before,activeDay:before,loadedDays:new Map([[MONDAY,before]]),DAILY_CALENDAR:{archive:[]},
    fetch:async()=>({ok:true,json:async()=>response}),renderWeek:()=>said.push('portada'),showToast:text=>said.push(text),
    CustomEvent:class{},document:{dispatchEvent:()=>said.push('faraday:dia'),addEventListener(){},getElementById:()=>({hidden:!open})}};
  page.window=page;vm.createContext(page);
  vm.runInContext(cut(code,'// El reto es el de la fecha de Madrid','// Con un 0 %'),page);
  response={date:MONDAY,days:[before]};await page.refreshDailyCalendar();assert.deepEqual(said,[],'Lo mismo no repinta');
  response={date:MONDAY,days:[after]};await page.refreshDailyCalendar();
  assert.equal(page.currentDay,after);assert.deepEqual(said,['portada','El reto de hoy ha cambiado.']);
  assert.equal(page.loadedDays.size,0);assert.equal(page.activeDay,before,'La pregunta que hay delante no se toca');
  open=true;page.activeDay=after;said.length=0;response={date:MONDAY,days:[before]};await page.refreshDailyCalendar();
  assert.deepEqual(said,['portada','El reto de hoy ha cambiado: el nuevo estará al salir.']);open=false;

  // Las mismas preguntas, pero ya sin autor y con otro archivo: se ponen al día sin repintar ni cambiar de objeto.
  const firmada={id:MONDAY,questions:[{id:'c1',community:{},author:{name:'Ana'}}]};page.DAYS=[firmada];page.currentDay=firmada;said.length=0;
  response={date:MONDAY,days:[{id:MONDAY,questions:[{id:'c1',community:{}}]}],archive:[{id:'2026-10-01'}]};await page.refreshDailyCalendar();
  assert.equal(page.currentDay,firmada);assert.equal(firmada.questions[0].author,undefined);assert.deepEqual(said,[]);
  assert.deepEqual(llano(page.DAILY_CALENDAR.archive),[{id:'2026-10-01'}]);
  page.DAYS=[before];page.currentDay=before;

  // Sin poder leer: lo que ya había se queda, y se vuelve a pedir cada vez más despacio.
  said.length=0;response={date:MONDAY,days:[],unread:[MONDAY]};await page.refreshDailyCalendar();
  assert.equal(page.currentDay,before);assert.equal(waits.at(-1).ms,3000);
  await page.refreshDailyCalendar();assert.equal(waits.at(-1).ms,6000);
  // Sin nada guardado: no hay reto ni aviso de «en preparación»; al volver la lectura, llega solo.
  page.DAYS=[];page.currentDay=null;said.length=0;await page.refreshDailyCalendar();
  assert.equal(page.currentDay,null);assert(!said.some(text=>text.includes('preparación')));assert.deepEqual(llano(page.DAILY_CALENDAR.unread),[MONDAY]);
  said.length=0;const pending=waits.length;response={date:MONDAY,days:[after]};await waits.at(-1).run();await new Promise(done=>setImmediate(done));
  assert.equal(page.currentDay,after);assert.deepEqual(said,['portada','Ya está el reto de hoy.']);
  assert.deepEqual(llano(page.DAILY_CALENDAR.unread),[]);assert.equal(waits.length,pending,'Leído, no se insiste');
});

let failed=0;
for(const [name,work] of tests){
  try{await work();console.log('bien: '+name)}
  catch(error){failed++;console.error('FALLA: '+name+'\n'+(error?.stack||error))}
}
fs.rmSync(directory,{recursive:true,force:true});
if(failed)process.exit(1);
