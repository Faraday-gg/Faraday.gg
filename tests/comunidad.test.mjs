// Prueba las preguntas de la comunidad y el progreso con cuenta (lib/comunidad.mjs, decisión 0052) a través de la API,
// con un reloj controlado y una cuenta falsa: no usa red ni OpenAI.
import assert from 'node:assert/strict';
// La base de datos admite de 10 a 160 caracteres con los signos: ni uno más con 160 letras, ni diez medios emojis.
{
  const size=title=>Array.from(checkProposal({title,unit:'km',note:''}).title||'').length;
  assert.equal(size('a'.repeat(160)),160);assert.equal(size('¿'+'a'.repeat(159)),160);assert.equal(size('😀'.repeat(200)),160);assert.equal(size('😀'.repeat(5)),0);
  assert.equal(checkProposal({title:'¿cuánto mide el Tajo?',unit:'km',note:''}).title,'¿Cuánto mide el Tajo?');assert.equal(checkProposal({title:'cuánto mide el Tajo',unit:'km',note:''}).title,'¿Cuánto mide el Tajo?');
}
// En inglés el título no lleva «¿» (se quita si lo escriben), acaba en «?» y empieza por mayúscula; los límites son los mismos.
// La vista previa (polish, en dist/comunidad.js) dice lo mismo que el servidor. En español, todo como siempre.
{
  const polishCode=/  const polish=text=>\{[\s\S]*?\n  \};/.exec(fs.readFileSync(new URL('../dist/comunidad.js',import.meta.url),'utf8').replace(/\r/g,''))[0];
  const preview=idioma=>new Function('window',polishCode+'return polish;')({I18n:{idioma}});
  const saved=(idioma,title)=>conIdioma(idioma,()=>checkProposal({title,unit:'km',note:''}).title);
  const cases=[
    ['How many elevators are there in Spain?','How many elevators are there in Spain?','¿How many elevators are there in Spain?'],
    ['how many elevators are there in Spain','How many elevators are there in Spain?','¿How many elevators are there in Spain?'],
    ['¿How many elevators are there in Spain?','How many elevators are there in Spain?','¿How many elevators are there in Spain?'],
    ['In Spain, ¿how many elevators are there?','In Spain, how many elevators are there?','¿In Spain, ¿how many elevators are there?'],
    ['  is   it more than 100 km  ','Is it more than 100 km?','¿Is it more than 100 km?']
  ];
  for(const [typed,english,spanish] of cases){
    assert.equal(saved('en',typed),english);assert.equal(preview('en')(typed),english);
    assert.equal(saved('es',typed),spanish,'En español, como antes');assert.equal(preview('es')(typed),spanish,'En español, como antes');
  }
  assert.equal(saved('en','¿ how many elevators are there in Spain'),'How many elevators are there in Spain?');assert.equal(preview('en')('¿ how many elevators are there in Spain'),'How many elevators are there in Spain?');
  assert.equal(preview('en')('¿'),'');assert.equal(preview(undefined)('cuánto mide el Tajo'),'¿Cuánto mide el Tajo?');
  // De 10 a 160 caracteres con los signos: en inglés sobra el hueco del «¿», así que caben 159 letras y la «?».
  const size=(idioma,title)=>Array.from(saved(idioma,title)||'').length;
  assert.equal(saved('en','a'.repeat(159)+'?'),'A'+'a'.repeat(158)+'?','Una de 160 no se recorta');
  assert.equal(saved('en','a'.repeat(159)),'A'+'a'.repeat(158)+'?');
  assert.equal(size('en','a'.repeat(160)),160);assert.equal(size('en','¿'+'a'.repeat(158)+'?'),159);assert.equal(size('en','a'.repeat(400)),160);assert.equal(size('en','😀'.repeat(200)),160);
  assert.equal(size('es','a'.repeat(159)+'?'),160);assert.equal(saved('es','a'.repeat(159)+'?'),'¿A'+'a'.repeat(157)+'?');
  assert.equal(saved('en','abcdefghi?'),'Abcdefghi?','Justo 10');assert.equal(saved('en','abcdefghij'),'Abcdefghij?');
  for(const short of ['abcdefghi','¿abcdefgh?','¿¿¿¿¿¿¿¿¿¿¿¿ab','😀'.repeat(5)])assert.equal(saved('en',short),undefined,short);
  conIdioma('en',()=>assert.match(checkProposal({title:'¿short?',unit:'km',note:''}).error,/at least 10/));
  // A OpenAI se le pide lo mismo. La petición es falsa: no sale nada a la red.
  const asked=async idioma=>{let system;await conIdioma(idioma,()=>openaiModerator({apiKey:'prueba',fetch:async(url,options)=>{system=JSON.parse(options.body).input[0].content;throw Error('sin red')}})({title:'x',unit:'km',note:''})).catch(()=>{});return system};
  const english=await asked('en');
  assert.match(english,/acabe en «\?» y no lleve «¿»\) y da la unidad de la respuesta en plural y en minúsculas\./);assert.doesNotMatch(english,/empiece por «¿»/);
  assert.match(await asked('es'),/corrige solo la ortografía del título \(que empiece por «¿» y acabe en «\?»\) y da la unidad de la respuesta en plural y en minúsculas\./);
}
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {RULES,openRound,closesOn,checkProposal,communityDay,memoryCommunity,openaiModerator} from '../lib/comunidad.mjs';
import {conIdioma} from '../lib/idioma.mjs';
import {generateDay} from '../lib/generar.mjs';

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-comunidad-'));
const at=date=>Date.parse(date+'T09:00:00Z');
let clock=at('2026-11-16');

// Cuenta falsa: la cookie «faraday_sesion» lleva el UUID del jugador de la cuenta.
const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
let moderation=null;
const store=fileStore(path.join(directory,'answers.json'));
const api=createApi({playedDays:async()=>200,store,persistDays:false,now:()=>clock,auth,log:()=>{},moderate:async proposal=>moderation?moderation(proposal):{ok:true,reason:'',title:proposal.title,unit:proposal.unit}});
async function post(route,body,player){
  const headers={'Content-Type':'application/json'};if(player)headers.cookie='faraday_sesion='+player;
  const response=await api.handle(new Request('http://casi.test/api/'+route,{method:'POST',headers,body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
const community=(action,player,extra={})=>post('comunidad',{action,...extra},player);
const progress=(action,player,extra={})=>post('progreso',{action,...extra},player);
const ask=(player,title,extra={})=>community('proponer',player,{openai:true,title,unit:'metros',name:'Luis',avatar:{body:'hombre',hat:'gorra',evil:'<x>'},...extra});

try{
  // Rondas: la del lunes R se vota del domingo R−8 al sábado R−2.
  assert.equal(openRound('2026-11-16'),'2026-11-23','El lunes se vota la ronda del lunes siguiente');
  assert.equal(openRound('2026-11-21'),'2026-11-23','El sábado sigue abierta');
  assert.equal(openRound('2026-11-22'),'2026-11-30','El domingo empieza la siguiente');
  assert.equal(closesOn('2026-11-23'),'2026-11-21');
  assert.equal(checkProposal({title:'cuántos metros mide la torre Eiffel',unit:'metros'}).title,'¿Cuántos metros mide la torre Eiffel?');
  assert.ok(checkProposal({title:'corta',unit:'m'}).error);
  assert.ok(checkProposal({title:'¿Qué hay en https://x.com hoy?',unit:'m'}).error,'Sin enlaces');

  const luis=randomUUID(),ana=randomUUID(),eva=randomUUID();

  // Sin cuenta se ve la ronda, pero no se propone, ni se vota, ni se guarda progreso.
  let r=await community('ronda');
  assert.equal(r.status,200);assert.equal(r.data.round,'2026-11-23');assert.equal(r.data.account,false);assert.deepEqual(r.data.proposals,[]);
  assert.equal((await ask(null,'¿Cuántos metros mide la torre Eiffel?')).status,401);
  assert.equal((await progress('guardar',null,{state:{v:1},delta:100})).status,401);

  // Progreso con cuenta: la primera vez se acepta el saldo (con tope); después, las ganancias tienen tope diario.
  assert.deepEqual((await progress('leer',luis)).data,{state:null,coins:null});
  r=await progress('guardar',luis,{state:{v:1,xp:50,coins:999999},delta:400});
  assert.equal(r.data.coins,400,'La primera vez entra lo que dice el navegador, hasta lo que dan sus días jugados');
  r=await progress('leer',luis);assert.equal(r.data.coins,400);assert.equal(r.data.state.xp,50);assert.equal(r.data.state.coins,undefined,'El saldo no va dentro del estado');
  r=await progress('guardar',luis,{state:{v:1,xp:60},delta:RULES.dailyGain+5000});
  assert.equal(r.data.coins,400,'El navegador ya no suma ganancias');
  r=await progress('guardar',luis,{state:{v:1,xp:60},delta:100});
  assert.equal(r.data.coins,400);
  r=await progress('guardar',luis,{state:{v:1,xp:60},delta:-200});
  assert.equal(r.data.coins,200,'Gastar siempre resta');
  clock=at('2026-11-17');
  r=await progress('guardar',luis,{state:{v:1,xp:70},delta:100});assert.equal(r.data.coins,200,'Al día siguiente tampoco: el navegador ya no suma (decisión 0065)');assert.equal(RULES.dailyGain,0);
  assert.equal((await progress('guardar',luis,{state:[1,2],delta:0})).status,400);
  assert.equal((await post('progreso',{action:'guardar',state:{big:'x'.repeat(RULES.stateBytes)},delta:0},luis)).status,413);

  // Proponer: cobra, limpia el nombre y el avatar, y tiene tope por ronda.
  await progress('guardar',ana,{state:{v:1},delta:RULES.voteCost*2});
  assert.equal((await ask(ana,'¿Cuántos metros mide la torre Eiffel?')).data.code,'saldo','Ana no llega a 50');
  r=await ask(luis,'¿Cuántos metros mide la torre Eiffel?',{name:'  Luis <>  '});
  assert.equal(r.status,200);assert.equal(r.data.coins,200-RULES.proposeCost);
  assert.equal((await ask(luis,'Pregunta sin nombre de autor',{name:'  '})).status,400);
  moderation=async()=>({ok:false,reason:'No tiene una cifra única.',title:'',unit:''});
  r=await ask(luis,'¿Cuál es la mejor canción de la historia?');
  assert.equal(r.status,422);assert.equal(r.data.error,'No tiene una cifra única.');
  moderation=null;
  assert.equal((await progress('leer',luis)).data.coins,200-RULES.proposeCost,'Si se rechaza no se cobra');
  await ask(luis,'¿Cuántos litros de agua caben en una piscina olímpica?');
  await ask(luis,'¿Cuántos pasos hay de Madrid a Lisboa?');
  assert.equal((await ask(luis,'¿Cuántas hojas tiene un roble adulto?')).data.code,'limite');

  r=await community('ronda',ana);
  assert.equal(r.data.proposals.length,3);assert.equal(r.data.coins,RULES.voteCost*2);
  const [eiffel,piscina,pasos]=r.data.proposals;
  assert.equal(eiffel.name,'Luis');assert.deepEqual(eiffel.avatar,{body:'hombre',hat:'gorra'});assert.equal(eiffel.mine,false);
  assert.equal(r.data.proposals.some(p=>'player' in p),false,'No se enseña el jugador del autor');

  // Votar: cobra, una vez por pregunta y nunca la propia.
  r=await community('votar',ana,{id:piscina.id});assert.equal(r.status,200);assert.equal(r.data.votes,1);assert.equal(r.data.coins,RULES.voteCost);
  assert.equal((await community('votar',ana,{id:piscina.id})).data.code,'repetido');
  assert.equal((await community('votar',luis,{id:piscina.id})).data.code,'propia');
  assert.equal((await community('votar',ana,{id:randomUUID()})).data.code,'no-existe');
  await community('votar',ana,{id:pasos.id});
  assert.equal((await community('votar',ana,{id:eiffel.id})).data.code,'saldo');
  await progress('guardar',eva,{state:{v:1},delta:100});
  await community('votar',eva,{id:piscina.id});
  r=await community('ronda',ana);
  assert.deepEqual(r.data.proposals.map(p=>[p.title,p.votes,p.voted]),[
    ['¿Cuántos litros de agua caben en una piscina olímpica?',2,true],['¿Cuántos pasos hay de Madrid a Lisboa?',1,true],['¿Cuántos metros mide la torre Eiffel?',0,false]]);
  assert.equal((await community('ronda',luis)).data.proposals[0].mine,true);

  // Domingo: la ronda se cierra (no se puede votar) y empieza la siguiente.
  clock=at('2026-11-22');
  assert.equal((await community('votar',eva,{id:eiffel.id})).data.code,'cerrada');
  r=await community('ronda',ana);assert.equal(r.data.round,'2026-11-30');assert.equal(r.data.previous.round,'2026-11-23');assert.equal(r.data.previous.resolved,false);assert.equal(typeof r.data.previous.total,'number','La nota del domingo solo sale si hubo propuestas');

  // Resolución del lunes: solo las que tienen votos; las que la IA no puede resolver se saltan y se completa con el banco.
  const sample={category:'naturaleza',ambito:'mundial',tag:'Piscina olímpica',detail:'Llena hasta arriba.',unit:'litros',answer:2500000,math:'50 × 25 × 2 m³',referenceExpression:'50 × 25 × 2 × 1000',
    assumptions:'Profundidad mínima.',confidence:'Dato documentado + cálculo',sources:[{title:'World Aquatics · Reglas',url:'https://www.worldaquatics.com/',fact:'50 × 25 m y 2 m de fondo'}],
    reasoning:{heading:'De metros a litros',steps:['A ojo','Orden de magnitud','Afinar']},calc:{intro:'Volumen en litros.',rows:[{label:'Volumen',value:'2.500 m³'},{label:'Litros por m³',value:'× 1.000'}],result:'Litros'},actualidad:false};
  const seen=[];
  const chosen=await communityDay({date:'2026-11-23',community:store.community,checkUrls:false,log:()=>{},now:new Date(clock),
    resolve:async candidates=>{seen.push(...candidates.map(c=>c.title));return candidates.map(c=>c.title.includes('piscina')?{id:c.id,ok:true,reason:'',question:{...sample,title:c.title}}:{id:c.id,ok:false,reason:'Sin datos',question:sample})}});
  assert.deepEqual(seen,['¿Cuántos litros de agua caben en una piscina olímpica?','¿Cuántos pasos hay de Madrid a Lisboa?'],'Sin votos no se resuelve');
  assert.equal(chosen.day.questions.length,3);
  const [first,...rest]=chosen.day.questions;
  assert.equal(first.id,'comunidad-2026-11-23-1');assert.deepEqual(first.author,{name:'Luis',avatar:{body:'hombre',hat:'gorra'}});assert.equal(first.community.votes,2);
  assert.ok(rest.every(q=>!q.author&&q.id.startsWith('comunidad-2026-11-23-')),'El resto sale del banco editorial');
  const before=(await progress('leer',luis)).data.coins;
  const publish=()=>store.community.publishDay('2026-11-23',structuredClone(chosen.day.questions),chosen.prize,'2026-11-22');
  assert.equal(chosen.prize,RULES.authorPrize);assert.deepEqual(await publish(),{saved:true});
  assert.equal((await progress('leer',luis)).data.coins,before+RULES.authorPrize,'Premio para el autor');
  clock=at('2026-11-23');
  r=await community('ronda',ana);assert.equal(r.data.previous.resolved,true);assert.deepEqual(r.data.previous.winners.map(p=>p.title),['¿Cuántos litros de agua caben en una piscina olímpica?']);

  // Sin propuestas votadas no hay jornada de la comunidad.
  assert.equal(await communityDay({date:'2026-11-30',community:memoryCommunity(),resolve:async()=>[],log:()=>{}}),null);

  // generateDay: los lunes prueba antes con la comunidad; los demás días ni la mira.
  let asked=0;const saved=[];
  const fakeStore={async dayInfo(){return null},async saveGeneratedDay(day,source,prize){saved.push(day);if(prize===RULES.authorPrize)asked++}};
  const fromCommunity={day:{id:'2030-03-04',questions:[{title:'¿A?'}]},prize:RULES.authorPrize};
  r=await generateDay({date:'2030-03-04',store:fakeStore,apiKey:'x',log:()=>{},community:async()=>fromCommunity});
  assert.equal(r.reason,'preguntas de la comunidad');assert.equal(saved[0],fromCommunity.day);assert.equal(asked,1);
  await assert.rejects(generateDay({date:'2030-03-05',store:fakeStore,apiKey:'x',log:()=>{},attempts:1,fetch:async()=>{throw Error('sin red')},community:async()=>{asked+=10;return fromCommunity}}),/sin red/);
  assert.equal(asked,1,'Un martes no se usa la comunidad');

  // Libro contable (decisión 0057): cada cambio de saldo queda apuntado y los apuntes suman el saldo.
  const ledger=async player=>(await progress('movimientos',player)).data.moves;
  const total=moves=>moves.reduce((sum,move)=>sum+move.amount,0);
  assert.equal((await progress('movimientos',null)).status,401);
  for(const player of [luis,ana,eva]){
    const moves=await ledger(player),coins=(await progress('leer',player)).data.coins;
    assert.equal(total(moves),coins,'Los apuntes suman el saldo');
    assert.equal(moves[0].balance,coins,'El último apunte lleva el saldo actual');
    assert.equal(moves.at(-1).reason,'saldo-inicial');
    assert.ok(moves.every(move=>move.amount!==0&&!('player' in move)));
  }
  let moves=await ledger(luis);
  assert.deepEqual(moves[0],{amount:RULES.authorPrize,reason:'comunidad-autor',source:'servidor',ref:moves[0].ref,balance:moves[0].balance,day:'2026-11-22'});
  assert.equal(moves.filter(move=>move.reason==='comunidad-proponer').length,3);
  assert.ok(moves.some(move=>move.reason==='tope'&&move.amount===-5000),'Lo que recorta el tope diario queda apuntado');
  assert.deepEqual((await ledger(ana)).filter(move=>move.reason==='comunidad-votar').map(move=>[move.amount,move.source]),[[-RULES.voteCost,'servidor'],[-RULES.voteCost,'servidor']]);
  // El premio al autor no se paga dos veces por la misma pregunta: ya está publicada.
  assert.equal((await publish()).retry,true);
  assert.equal((await progress('leer',luis)).data.coins,before+RULES.authorPrize);
  // El navegador desglosa el cambio por motivo; lo desconocido o lo que falte va a «sin-desglose».
  const start=(await progress('leer',eva)).data.coins;
  r=await progress('guardar',eva,{state:{v:1},delta:45,moves:{reto:35,referidos:20,otros:-100,bienvenida:60,inventado:999,tienda:'x'}});
  assert.equal(r.data.coins,start,'Lo que declara el navegador ya no se suma');
  moves=(await ledger(eva)).slice(0,5);
  // «reto» ya no es un motivo que pueda declarar el navegador (decisión 0058): va a «sin-desglose».
  moves=(await ledger(eva)).slice(0,4);
  assert.deepEqual(Object.fromEntries(moves.map(move=>[move.reason,move.amount])),{otros:-100,bienvenida:60,'sin-desglose':85,tope:-45});
  assert.ok(moves.every(move=>move.source==='navegador'&&move.day==='2026-11-23'));
  assert.equal(moves[0].balance,start);
  assert.equal(total(await ledger(eva)),start);
  // Gastar más de lo que hay no deja el saldo en negativo, y el recorte se apunta.
  r=await progress('guardar',eva,{state:{v:1},delta:-start-70,moves:{otros:-start-70}});
  assert.equal(r.data.coins,0);
  moves=await ledger(eva);assert.deepEqual([moves[0].reason,moves[0].amount,moves[0].balance],['tope',70,0]);assert.equal(total(moves),0);

  // Por la API: el idioma es el de la petición, y lo que OpenAI devuelva con «¿» también se limpia.
  const inEnglish=async(player,title)=>{
    const response=await api.handle(new Request('http://casi.test/api/comunidad',{method:'POST',headers:{'Content-Type':'application/json',cookie:'faraday_sesion='+player,'X-Faraday-Idioma':'en'},
      body:JSON.stringify({action:'proponer',openai:true,title,unit:'elevators',name:'Sam'})}));
    return {status:response.status,data:await response.json()};
  };
  const sam=randomUUID();await progress('guardar',sam,{state:{v:1},delta:400});
  r=await inEnglish(sam,'¿how many elevators are there in Spain');
  assert.equal(r.status,200);assert.equal(r.data.title,'How many elevators are there in Spain?');
  moderation=async proposal=>({ok:true,reason:'',title:'¿'+proposal.title,unit:proposal.unit});
  r=await inEnglish(sam,'how many bridges are there in Paris?');
  assert.equal(r.data.title,'How many bridges are there in Paris?');
  moderation=null;
  const stored=(await community('ronda',sam)).data.proposals.filter(p=>p.mine);
  assert.deepEqual(stored.map(p=>p.title).sort(),['How many bridges are there in Paris?','How many elevators are there in Spain?']);
  // El lunes de la comunidad admite una pregunta sin «¿» (la resuelve el cron, sin idioma).
  const withoutMark=memoryCommunity(),round='2026-11-30';
  await withoutMark.propose({id:randomUUID(),round,player:'x',name:'Sam',avatar:{},title:'How many elevators are there in Spain?',unit:'elevators',note:'',createdAt:0},0,3,'2026-11-23');
  withoutMark.proposals=async()=>[{id:'en-1',round,name:'Sam',avatar:{},title:'How many elevators are there in Spain?',unit:'elevators',note:'',votes:1,status:'abierta'}];
  const monday=await communityDay({date:round,community:withoutMark,checkUrls:false,log:()=>{},now:new Date(at('2026-11-29')),fill:async()=>[1,2,3].map(n=>({...sample,id:'relleno-'+n,title:'¿Relleno '+n+'?'})),
    resolve:async candidates=>candidates.map(c=>({id:c.id,ok:true,reason:'',question:{...sample,title:c.title}}))});
  assert.equal(monday.day.questions[0].title,'How many elevators are there in Spain?');

  console.log('comunidad: OK');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
