// Prueba los duelos 1 vs 1 (lib/duelos.mjs) a través de la API, con un reloj controlado: no espera ni usa red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore,supabaseStore} from '../lib/stores.mjs';
import {RULES,CHAT,ANSWER_BRAKE,chatText,points,multiplier,createDuels,memoryDuels} from '../lib/duelos.mjs';
import {VOICE} from '../lib/voz.mjs';
import {editorialDays} from '../content-engine.mjs';

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-duelos-'));
const answers=new Map(editorialDays.flatMap(day=>day.questions.map(q=>[q.id,q.answer])));
let clock=Date.parse('2026-11-11T10:00:00Z'),seed=7;
const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
function build(store){
  // Sin el tope diario del plan gratuito (decisión 0076): esta prueba juega muchos duelos seguidos. El tope se prueba en tests/suscripcion.test.mjs.
  const api=createApi({store,persistDays:false,now:()=>clock,random,duelLimit:null,log:()=>{}});
  return async(action,player,extra={},init={})=>{
    const response=await api.handle(new Request('http://casi.test/api/duelo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,player,...extra}),...init}));
    return {status:response.status,data:await response.json()};
  };
}
try{
  // Reglas: puntos por distancia en escala logarítmica y multiplicador de daño.
  assert.equal(points(100,100),5000);assert.equal(points(200,100),points(50,100),'El doble y la mitad puntúan igual');
  assert.equal(points(200,100),3997);assert.equal(points(1e6,100),0);assert.equal(points(-1,100),0);
  assert.deepEqual([1,2,3,4,5,6,7,8,9,10].map(multiplier),[.2,.3,.4,.5,.6,.8,1,1.25,1.5,2]);
  for(let r=2;r<=RULES.maxRounds;r++)assert(multiplier(r)>multiplier(r-1),'el daño sube en cada ronda');
  // Nadie cae en las tres primeras rondas aunque las pierda todas por 5000 a 0.
  assert([1,2,3].reduce((sum,r)=>sum+RULES.maxPoints*multiplier(r),0)<RULES.maxHp);

  // Sin repetir (decisión 0048): en duelos seguidos no vuelve a salir ninguna pregunta mientras queden sin ver,
  // ni del jugador ni de su rival; y cuando se acaban, vuelven primero las vistas hace más tiempo.
  // Reloj y azar propios para no cambiar la secuencia del resto de la prueba.
  {
    let t=clock,s=11;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647};
    const store=memoryDuels(),bank=new Map([...answers.keys()].slice(0,35).map(id=>[id,{id,answer:answers.get(id),title:id,unit:'u',sources:[]}]));
    const duels=createDuels({duels:store,questions:bank,pool:()=>[...bank.keys()],now:()=>t,random:rnd});
    const play=async(owner,rival)=>{const made=await duels.handle({action:'crear',player:owner,name:'A'});
      if(rival)assert.equal((await duels.handle({action:'unirse',player:rival,code:made.body.code,name:'B'})).status,200);
      else await duels.handle({action:'bot',player:owner,id:made.body.id});
      t+=1000;return (await store.get(made.body.id)).state};
    const pepa=randomUUID(),juan=randomUUID(),seen=[];
    for(let i=0;i<3;i++)seen.push(...(await play(pepa)).questions);
    assert.equal(new Set(seen).size,30,'Tres duelos seguidos contra el bot: 30 preguntas distintas');
    const versus=await play(juan,pepa);
    assert(!('seen' in versus),'La lista de vistas no se queda guardada en el duelo');
    assert.deepEqual(versus.questions.slice(0,5).filter(id=>seen.includes(id)),[],'Con un rival nuevo salen primero las 5 que Pepa no ha visto');
    assert(versus.questions.slice(5).every(id=>seen.slice(0,10).includes(id)),'Después, las que Pepa vio hace más tiempo');
    // Los retos del chat: cuáles de varios códigos siguen esperando rival, con una sola consulta.
    const asked=[],open=supabaseStore({url:'https://x.supabase.co',key:'clave',fetch:async url=>{asked.push(decodeURIComponent(String(url)));return new Response('[{"code":"ABC234"}]')}});
    assert.deepEqual(await open.duels.waiting(['ABC234','XYZ789']),['ABC234']);
    assert.equal(asked.length,1);assert.match(asked[0],/select=code&code=in\.\(ABC234,XYZ789\)&status=eq\.waiting/);
    const remote=supabaseStore({url:'https://x.supabase.co',key:'clave',fetch:async url=>{assert.match(decodeURIComponent(String(url)),/select=questions:state->questions/);return new Response('[{"questions":[]},{"questions":["a","b"]},{"questions":null},{"questions":["c"]},{"questions":["d"]}]')}});
    assert.deepEqual(await remote.duels.seen('h',2),[['a','b'],['c']],'Supabase solo trae la lista de preguntas, y las búsquedas canceladas no ocupan sitio');
  }

  const duel=build(fileStore(path.join(directory,'answers.json')));
  const ana=randomUUID(),luis=randomUUID(),otra=randomUUID();

  // Partida rápida: la primera persona espera y la segunda se empareja con ella.
  let a=await duel('buscar',ana,{name:'Ana <b>',avatar:{body:'mujer',hat:'gorra',top:'<script>',otra:'x',badge:'racha-3'},level:4,gestures:{duel:{clavada:'robot',victory:'dab',ko:'<script>',unknown:'disco'},duel3:{clavada:'disco'},ranked:{defeat:'none'},unknown:{victory:'robot'}}});
  assert.deepEqual(a.data.players[0].avatar,{body:'mujer',hat:'gorra',badge:'racha-3'},'Del avatar solo se guardan piezas con identificador válido');
  assert.equal(a.status,200);assert.equal(a.data.status,'waiting');assert.equal(a.data.players[0].name,'Ana b','El nombre se limpia');
  assert.deepEqual(a.data.players[0].gestures,{duel:{clavada:'robot',victory:'dab'},duel3:{clavada:'disco'},ranked:{defeat:'none'}},'Solo transmite los gestos y modos permitidos');
  const id=a.data.id;
  let b=await duel('buscar',luis,{name:'Luis',avatar:99,app:true});
  assert.equal(b.data.id,id,'Se une al duelo que estaba esperando');assert.equal(b.data.phase,'intro');assert.equal(b.data.you,1);assert.deepEqual(b.data.players[1].avatar,{},'Un avatar no válido se queda en el de por defecto');
  assert.equal(b.data.players[0].gestures.duel.victory,'dab','El rival recibe los gestos del otro jugador');
  assert.deepEqual((await duel('estado',ana,{id})).data.players.map(p=>p.app),[undefined,true],'Quien juega en la web sabe que su rival está en la app, donde no se lee texto libre');
  assert.deepEqual(b.data.players.map(p=>p.hp),[RULES.maxHp,RULES.maxHp]);
  assert.deepEqual(b.data.round.multipliers,[1,1]);
  assert.equal((await duel('estado',otra,{id})).status,403,'Un tercero no puede mirar el duelo');
  assert.equal((await duel('responder',ana,{id,guess:10})).status,409,'No se responde antes de que empiece la ronda');

  // Pregunta: 60 segundos (lo justo para pensar, no para buscarlo), sin la cifra real a la vista.
  clock+=RULES.introMs;
  a=await duel('estado',ana,{id});
  assert.equal(a.data.phase,'question');assert.equal(a.data.round.deadline-a.data.round.startsAt,RULES.roundMs);assert.equal(a.data.round.rushed,false);
  assert.deepEqual([RULES.roundMs,RULES.rushMs],[120000,45000],'Tiempos del duelo de estimación');
  // El navegador pinta el reloj con lo que dice la vista: el juego y sus tiempos.
  assert.equal(a.data.game,'estimacion');assert.deepEqual(a.data.rules,{roundMs:120000,rushMs:45000,revealMs:RULES.revealMs,maxRounds:10});
  assert(!('explain' in a.data.round)&&!('answer' in a.data.round)&&!('answer' in a.data.round.question)&&!('guesses' in a.data.round),'La cifra real no viaja durante la pregunta');
  const real=answers.get(a.data.round.question.id);assert(real>0);

  // Ana responde cuando solo quedan 20 s de los 2 min: a Luis le dan 45 s nuevos (el plazo se alarga) y sabe que Ana ha respondido, pero no qué.
  clock+=RULES.roundMs-20000;
  a=await duel('responder',ana,{id,guess:real*2});
  assert.equal(a.data.round.yourGuess,real*2);assert.deepEqual(a.data.round.answered,[true,false]);
  b=await duel('estado',luis,{id});
  assert.equal(b.data.round.rushed,true);assert.equal(b.data.round.deadline,clock+RULES.rushMs);assert(b.data.round.deadline>a.data.round.startsAt+RULES.roundMs,'Con poco tiempo restante, el rival recibe 45 s completos');assert.equal(b.data.round.yourGuess,null);assert(!('guesses' in b.data.round));
  assert.equal((await duel('responder',ana,{id,guess:real})).data.round.yourGuess,real*2,'La primera respuesta es la que vale');

  // Luis no responde: al acabar el tiempo pierde tantos puntos de vida como puntos sacó Ana.
  clock+=RULES.rushMs+RULES.graceMs;
  b=await duel('estado',luis,{id});
  assert.equal(b.data.phase,'reveal');assert.deepEqual(b.data.round.points,[3997,0]);assert.equal(b.data.round.damage,3997);assert.equal(b.data.round.loser,'you');
  assert.deepEqual(b.data.round.multipliers,[1,1]);assert.deepEqual(b.data.round.nextMultipliers,[1.5,1]);
  assert.equal(b.data.round.answer,real);assert.deepEqual(b.data.players.map(p=>p.hp),[6000,2003]);
  // «Cómo se calcula» llega con el resultado (decisión 0048), igual que en el reto diario.
  assert(b.data.round.explain&&Array.isArray(b.data.round.explain.sources)&&b.data.round.explain.sources.some(s=>s.fact),'El resultado trae el cálculo y el dato aportado por la fuente');
  assert(b.data.round.explain.calc||b.data.round.explain.referenceExpression||b.data.round.explain.math,'Hay algo con lo que pintar el cálculo');
  assert.equal((await duel('responder',luis,{id,guess:real})).status,409,'Fuera de tiempo');

  // Luis gana la segunda pese a tener un multiplicador menor. Empatan la tercera y Ana gana las dos últimas.
  const seen=new Set([a.data.round.question.id]);
  for(const {number,guesses,boosts,next,damage,hp} of [
    {number:2,guesses:[1.1,1],boosts:[1.5,1],next:[1.5,1.5],damage:138,hp:[5862,2003]},
    {number:3,guesses:[1,1],boosts:[1.5,1.5],next:[1.5,1.5],damage:0,hp:[5862,2003]},
    {number:4,guesses:[1,2],boosts:[1.5,1.5],next:[2,1.5],damage:1505,hp:[5862,498]},
    {number:5,guesses:[1,2],boosts:[2,1.5],next:[2.5,1.5],damage:2006,hp:[5862,0]}
  ]){
    clock+=RULES.revealMs;
    b=await duel('estado',luis,{id});assert.equal(b.data.phase,'question');assert.equal(b.data.round.number,number);
    assert.deepEqual(b.data.round.multipliers,boosts);
    const real2=answers.get(b.data.round.question.id);assert(!seen.has(b.data.round.question.id));seen.add(b.data.round.question.id);
    clock+=5000;await duel('responder',luis,{id,guess:real2*guesses[1]});
    clock+=5000;a=await duel('responder',ana,{id,guess:real2*guesses[0]});
    assert.equal(a.data.round.damage,damage);assert.deepEqual(a.data.round.nextMultipliers,next);
    assert.deepEqual(a.data.players.map(p=>p.hp),hp);
    assert.equal(a.data.phase,hp[1]?'reveal':'finished');
  }
  assert.equal(a.data.phase,'finished');assert.equal(a.data.winner,'you');assert.equal(a.data.reason,'ko');assert.equal(a.data.rounds.length,5);assert(a.data.rounds.every(r=>r.question.title&&r.question.answer>0&&r.explain&&r.guesses.length===2),'El repaso final trae cada pregunta con su cálculo');
  b=await duel('estado',luis,{id});assert.equal(b.data.winner,'rival');assert.equal(b.data.round.loser,'you');

  // Revancha: Ana la pide, Luis la ve en el duelo terminado y la acepta.
  a=await duel('revancha',ana,{id,name:'Ana'});assert.equal(a.data.status,'waiting');assert.equal(a.data.public,false);
  b=await duel('estado',luis,{id});assert.equal(b.data.next,a.data.code);
  b=await duel('revancha',luis,{id,name:'Luis'});assert.equal(b.data.id,a.data.id);assert.equal(b.data.phase,'intro');
  assert.deepEqual(b.data.round.multipliers,[1,1]);

  // Abandonar da la victoria al rival.
  b=await duel('salir',luis,{id:b.data.id});assert.equal(b.data.winner,'rival');assert.equal(b.data.reason,'abandono');

  // Duelo privado con código.
  a=await duel('crear',ana,{name:'Ana'});const code=a.data.code;assert.match(code,/^[A-Z2-9]{6}$/);
  assert.equal((await duel('buscar',otra,{name:'Otra'})).data.status,'waiting','Un duelo privado no entra en la partida rápida');
  assert.equal((await duel('unirse',luis,{code:'ZZZZZZ'})).status,404);assert.equal((await duel('unirse',luis,{code:'x'})).status,400);
  b=await duel('unirse',luis,{code:code.toLowerCase(),name:'Luis'});assert.equal(b.data.phase,'intro');
  assert.equal((await duel('unirse',randomUUID(),{code})).status,409,'Un duelo en marcha no admite a nadie más');
  assert.equal((await duel('unirse',ana,{code})).data.you,0,'Quien ya está dentro vuelve a su sitio');

  // Una espera abandonada deja de ofrecerse.
  clock+=RULES.freshMs+1000;
  const sola=await duel('buscar',randomUUID(),{name:'Sola'});assert.equal(sola.data.status,'waiting');assert.equal(sola.data.players.length,1);

  // Bot de práctica: responde solo y recorta el tiempo de la persona.
  a=await duel('crear',ana,{name:'Ana'});a=await duel('bot',ana,{id:a.data.id});
  assert.equal(a.data.players[1].bot,true);assert.equal(a.data.phase,'intro');
  assert.equal(a.data.round.multiplier,.2);assert(!('multipliers' in a.data.round));
  clock+=RULES.introMs;
  let waited=0;
  for(;waited<60&&!a.data.round?.answered[1];waited++){clock+=1000;a=await duel('estado',ana,{id:a.data.id})}
  assert.equal(a.data.phase,'question');assert.deepEqual(a.data.round.answered,[false,true]);assert.equal(a.data.round.rushed,true);
  assert(waited>=8&&waited<=39,`El bot tarda entre 8 y 38 s en responder (ha tardado ${waited})`);
  clock+=RULES.rushMs+RULES.graceMs;a=await duel('estado',ana,{id:a.data.id});
  assert.equal(a.data.phase,'reveal');assert.equal(a.data.round.loser,'you');assert(a.data.round.damage>0);
  // Si nadie vuelve, el duelo termina solo al agotar las rondas.
  clock+=3600000;a=await duel('estado',ana,{id:a.data.id});assert.equal(a.data.status,'finished');
  const cancel=await duel('crear',ana,{});assert.equal((await duel('salir',ana,{id:cancel.data.id})).data.reason,'cancelado');

  // Chat de la partida (decisión 0040): reacciones y frases de una lista cerrada y texto libre corto.
  {
    let c=await duel('crear',ana,{name:'Ana'});const chatId=c.data.id;
    assert.equal((await duel('chat',ana,{id:chatId,kind:'reaction',value:'ok'})).status,409,'Sin rival no hay chat');
    await duel('unirse',luis,{code:c.data.code,name:'Luis'});
    c=await duel('chat',ana,{id:chatId,kind:'reaction',value:'fuego'});assert.equal(c.status,200);
    assert.deepEqual(c.data.chat.map(({from,kind,value})=>({from,kind,value})),[{from:'you',kind:'reaction',value:'fuego'}]);
    clock+=1000;let l=await duel('chat',luis,{id:chatId,kind:'phrase',value:'suerte'});
    assert.deepEqual(l.data.chat.map(m=>[m.from,m.value]),[['rival','fuego'],['you','suerte']],'Cada uno ve quién escribe desde su lado');
    clock+=1000;l=await duel('chat',luis,{id:chatId,kind:'text',value:'  hola‮  <b>qué tal</b>\n'+'x'.repeat(300)});
    const text=l.data.chat.at(-1).value;assert(text.startsWith('hola <b>qué tal</b> x'),'El texto se limpia de controles y espacios; el HTML lo escapa el navegador');assert.equal(text.length,CHAT.maxText);
    assert.equal(chatText('\u0000\n  '),'');
    for(const [kind,value] of [['reaction','pistola'],['phrase','insulto'],['text','   '],['text',42],['otro','ok']])
      assert.equal((await duel('chat',luis,{id:chatId,kind,value})).status,400,`${kind}:${value} no es válido`);
    assert.equal((await duel('chat',otra,{id:chatId,kind:'reaction',value:'ok'})).status,403,'Un tercero no puede escribir');
    // Límite: nada de dos mensajes en menos de 0,4 s ni más de 6 cada 10 s.
    clock+=1000;assert.equal((await duel('chat',ana,{id:chatId,kind:'reaction',value:'ok'})).status,200);
    assert.equal((await duel('chat',ana,{id:chatId,kind:'reaction',value:'ok'})).status,429);
    for(let i=0;i<4;i++){clock+=500;assert.equal((await duel('chat',ana,{id:chatId,kind:'reaction',value:'risa'})).status,200)}
    clock+=500;assert.equal((await duel('chat',ana,{id:chatId,kind:'reaction',value:'risa'})).status,429,'Seis en diez segundos como mucho');
    clock+=10000;assert.equal((await duel('chat',ana,{id:chatId,kind:'reaction',value:'risa'})).status,200);
    // Solo se guardan los últimos mensajes, y el chat sigue abierto al terminar (para el «GG»).
    for(let i=0;i<CHAT.keep;i++){clock+=2000;await duel('chat',i%2?ana:luis,{id:chatId,kind:'phrase',value:'gg'})}
    a=await duel('estado',ana,{id:chatId});assert.equal(a.data.chat.length,CHAT.keep);
    await duel('salir',luis,{id:chatId});clock+=1000;
    assert.equal((await duel('chat',ana,{id:chatId,kind:'phrase',value:'gg'})).status,200,'Se puede escribir con el duelo terminado');
    // Faraday-bot contesta con un par de segundos de retraso, nunca al instante.
    let bot=await duel('crear',ana,{name:'Ana'});bot=await duel('bot',ana,{id:bot.data.id});
    // Contesta con probabilidad 0,75: con 40 mensajes, «todas» o «casi ninguna» es prácticamente imposible
    // (0,75^40 ≈ 1e-5), así que la prueba no depende de cómo caiga la semilla compartida del archivo.
    const messages=40;let replies=0;
    for(let i=0;i<messages;i++){
      clock+=6000;const sent=await duel('chat',ana,{id:bot.data.id,kind:'phrase',value:'suerte'});
      assert(sent.data.chat.at(-1).from==='you','La respuesta del bot no llega en el mismo instante');
      clock+=3100;const later=await duel('estado',ana,{id:bot.data.id});const last=later.data.chat.at(-1);
      if(last.from==='rival'){replies++;assert.deepEqual([last.kind,last.value],['phrase','igualmente'])}
    }
    assert(replies>=messages/2&&replies<messages,`El bot contesta a veces (${replies} de ${messages})`);
  }

  // Validación.
  assert.equal((await duel('estado','nadie',{id})).status,400);assert.equal((await duel('estado',ana,{id:'x'})).status,400);
  assert.equal((await duel('estado',ana,{id:randomUUID()})).status,404);assert.equal((await duel('bailar',ana)).status,400);
  assert.equal((await duel('responder',ana,{id,guess:-3})).status,400);
  assert.equal((await duel('estado',ana,{id},{headers:{'Content-Type':'application/json',origin:'https://otra.test'}})).status,403,'Origen ajeno');

  // Reconectar a la partida (decisión 0042): el servidor dice si el jugador tiene un duelo en marcha.
  const [p1,p2,p3]=[randomUUID(),randomUUID(),randomUUID()];
  assert.equal((await duel('activo',p1)).data.active,null,'Sin duelos, no hay nada que reconectar');
  assert.equal((await duel('activo','no-es-un-jugador')).status,400);
  let w=await duel('crear',p1,{name:'Pía'});
  let r=await duel('activo',p1);
  assert.equal(r.data.active.id,w.data.id);assert.equal(r.data.active.status,'waiting');assert.equal(r.data.active.code,w.data.code,'Un reto con código en espera se puede retomar');
  assert.equal((await duel('activo',p2)).data.active,null,'Solo lo ve quien participa');
  clock+=RULES.waitingMs+1000;
  assert.equal((await duel('activo',p1)).data.active,null,'Una espera abandonada hace rato ya no se ofrece');
  w=await duel('buscar',p1,{name:'Pía'});w=await duel('buscar',p2,{name:'Quim'});
  clock+=RULES.introMs+30000;
  r=await duel('activo',p1);
  assert.equal(r.data.active.id,w.data.id);assert.equal(r.data.active.status,'playing');assert.equal(r.data.active.phase,'question');assert.equal(r.data.active.you,0);assert.equal(r.data.active.round,1);
  assert.equal(r.data.active.rival.name,'Quim');assert.deepEqual(r.data.active.hp,[RULES.maxHp,RULES.maxHp]);
  assert(!JSON.stringify(r.data).includes('answer'),'Reconectar no filtra la cifra real');
  assert.equal((await duel('activo',p2)).data.active.you,1);assert.equal((await duel('activo',p3)).data.active,null);
  // Con el duelo en marcha se vuelve a él con «estado» y se ve la ronda actual, no una nueva.
  assert.equal((await duel('estado',p1,{id:w.data.id})).data.round.number,1);
  // Salir a propósito es rendirse: quien se fue no vuelve a verlo; el rival ve cómo acabó.
  await duel('salir',p1,{id:w.data.id});
  assert.equal((await duel('activo',p1)).data.active,null,'Quien se rinde no ve «Reconectar»');
  r=await duel('activo',p2);assert.equal(r.data.active.status,'finished');assert.equal(r.data.active.winner,'you');assert.equal(r.data.active.reason,'abandono');
  clock+=RULES.resultMs+1000;
  assert.equal((await duel('activo',p2)).data.active,null,'El resultado caduca');
  // Un duelo que termina por el reloj mientras estás fuera: sigue disponible para ver el resultado.
  w=await duel('crear',p3,{name:'Ona'});await duel('bot',p3,{id:w.data.id});
  assert.equal((await duel('activo',p3)).data.active.status,'playing');
  clock+=RULES.maxRounds*(RULES.roundMs+RULES.revealMs);
  r=await duel('activo',p3);assert.equal(r.data.active.status,'finished');assert.equal(r.data.active.winner,'rival','El bot respondió y tú no');assert.equal(r.data.active.rival.bot,true);
  assert.equal((await duel('estado',p3,{id:w.data.id})).data.phase,'finished');
  // Un duelo cancelado (nadie llegó) no se ofrece.
  w=await duel('crear',p1,{});await duel('salir',p1,{id:w.data.id});
  assert.equal((await duel('activo',p1)).data.active,null,'Un duelo cancelado no se ofrece');

  // Concurrencia. El duelo se guarda con control de versión, así que cada operación que lo cambia hace repetir a las
  // que estaban a medias. Con un almacén con latencia (unas vueltas del bucle de eventos antes y después de cada
  // lectura y escritura, como la red) se comprueba que: lo que no cambia el duelo no lo guarda; una ráfaga del rival
  // no hace perder mi respuesta ni mi salida; y los frenos cortan la ráfaga sin escribir.
  {
    let t=clock;
    const base=memoryDuels(),lag={on:false},saved={count:0};
    const hops=async()=>{if(lag.on)for(let left=1+Math.floor(Math.random()*8);left>0;left--)await new Promise(resolve=>setImmediate(resolve))};
    const slow=Object.fromEntries(Object.keys(base).map(name=>[name,async(...args)=>{await hops();const result=await base[name](...args);await hops();if(name==='save'&&result)saved.count++;return result}]));
    const bank=new Map(Array.from({length:30},(_,i)=>[`q${i}`,{id:`q${i}`,answer:100*(i+1),title:`P${i}`,unit:'u',category:'x',sources:[]}]));
    const engine=createDuels({duels:slow,questions:bank,pool:()=>[...bank.keys()],now:()=>t});
    const go=async(action,player,extra={})=>{const result=await engine.handle({action,player,...extra});return {status:result.status,data:result.body}};
    const race=async tasks=>{lag.on=true;try{return await Promise.all(tasks)}finally{lag.on=false}};
    const tally=results=>results.reduce((count,result)=>{count[result.status]=(count[result.status]||0)+1;return count},{});
    const start=async()=>{const [one,two]=[randomUUID(),randomUUID()],made=await go('crear',one,{name:'Uno'});await go('unirse',two,{code:made.data.code,name:'Dos'});t+=RULES.introMs+1000;return [made.data.id,one,two]};
    const version=async id=>(await base.get(id)).version;

    // Lo que deja el duelo igual no se guarda ni sube la versión: responder otra vez, unirse otra vez, salir de un duelo terminado.
    {
      const [id,one,two]=await start();
      assert.equal((await go('responder',two,{id,guess:100})).status,200);
      const before=[await version(id),saved.count];
      for(let i=0;i<5;i++)assert.equal((await go('responder',two,{id,guess:100+i})).status,200);
      assert.equal((await go('unirse',two,{code:(await base.get(id)).state.code})).status,200);
      assert.deepEqual([await version(id),saved.count],before,'Repetir una operación no reescribe el duelo');
      assert.equal((await go('salir',one,{id})).data.reason,'abandono');
      const ended=[await version(id),(await base.get(id)).state.seenAt];t+=5000;
      assert.equal((await go('salir',one,{id})).status,200);assert.equal((await go('salir',two,{id})).data.reason,'abandono');
      assert.deepEqual([await version(id),(await base.get(id)).state.seenAt],ended,'Salir de un duelo terminado no cambia nada');
    }
    // Ráfaga del rival mientras respondo: 28 operaciones de voz que sí cambian el duelo, y otras 28 que no.
    for(const flood of [(id,i)=>({action:'voz',id,op:'opt',on:i%2===0}),id=>({action:'voz',id,op:'bye'}),id=>({action:'responder',id,guess:100})]){
      for(let run=0;run<6;run++){
        const [id,one,two]=await start();
        await go('responder',two,{id,guess:100});
        const [mine]=await race([go('responder',one,{id,guess:210}),...Array.from({length:28},(_,i)=>engine.handle({player:two,...flood(id,i)}))]);
        assert.equal(mine.status,200,'Mi respuesta entra aunque el rival mande una ráfaga');
        assert.equal(mine.data.phase,'reveal');assert.deepEqual((await base.get(id)).state.rounds[0].guesses,[210,100]);
      }
    }
    // Y mientras abandono: la salida tampoco se pierde.
    for(let run=0;run<4;run++){
      const [id,one,two]=await start();
      const [left]=await race([go('salir',one,{id}),...Array.from({length:28},(_,i)=>go('voz',two,{id,op:'opt',on:i%2===0}))]);
      assert.deepEqual([left.status,left.data.reason,left.data.winner],[200,'abandono','rival']);
    }
    // Freno de responder: 30 intentos cada 10 segundos por jugador y duelo; el resto, 429 sin leer ni escribir.
    {
      const [id,one,two]=await start();
      let reads=0;const get=base.get.bind(base);base.get=async(...args)=>{reads++;return get(...args)};
      const first=await Promise.all(Array.from({length:ANSWER_BRAKE.burst},()=>go('responder',one,{id,guess:100})));
      assert.deepEqual(tally(first),{200:ANSWER_BRAKE.burst});
      const before=[reads,saved.count];
      const more=await Promise.all(Array.from({length:50},()=>go('responder',one,{id,guess:100})));
      assert.deepEqual(tally(more),{429:50});assert.equal(more[0].data.error,'Vas muy rápido. Espera un momento.');
      assert.deepEqual([reads,saved.count],before,'El freno corta antes de tocar el almacén');
      assert.equal((await go('responder',two,{id,guess:120})).status,200,'El freno es de cada jugador');
      t+=ANSWER_BRAKE.burstMs;
      assert.equal((await go('responder',one,{id,guess:100})).status,200);
      base.get=get;
    }
    // Freno de la voz: las operaciones rechazadas también cuentan (se guardan con el duelo) y, agotado, no se escribe más.
    {
      const [id,one,two]=await start();
      assert.equal((await go('voz',one,{id,op:'opt',on:true})).status,200);
      const sdp='v=0\r\na=mid:0\r\n',rejected=[];
      for(let i=0;i<100;i++)rejected.push(await go('voz',two,{id,op:'signal',kind:'answer',sdp,gen:999}));
      assert.deepEqual(tally(rejected),{409:VOICE.burst,429:100-VOICE.burst},'100 señales rechazadas seguidas: 30 y freno');
      const before=[await version(id),saved.count];
      for(let i=0;i<20;i++)assert.equal((await go('voz',two,{id,op:'opt',on:true})).status,429);
      assert.deepEqual([await version(id),saved.count],before,'Con el freno agotado el duelo no se reescribe');
      assert.equal((await go('voz',one,{id,op:'opt',on:true})).status,200,'El rival no se ve afectado');
      t+=VOICE.burstMs;
      assert.equal((await go('voz',two,{id,op:'opt',on:true})).status,200);
    }
    // Voz tras el final: al terminar se borra la conexión a medias; una hora después no se acepta ninguna señal.
    {
      const [id,one,two]=await start();
      await go('voz',one,{id,op:'opt',on:true});
      const gen=(await go('voz',two,{id,op:'opt',on:true})).data.voice.gen,sdp='v=0\r\n'+'a=candidate:1 1 udp 2122260223 192.168.1.2 54321 typ host\r\n'.repeat(180);
      assert.equal((await go('voz',one,{id,op:'signal',kind:'offer',sdp,gen})).status,200);
      assert.equal((await base.get(id)).state.voice.sig[0].sdp.length,sdp.length);
      await go('salir',two,{id});
      let state=(await base.get(id)).state;
      assert.deepEqual([state.status,state.voice.sig,state.voice.gen],['finished',[null,null],gen+1],'Al terminar no queda guardada la oferta');
      assert(JSON.stringify(state).length<2000);
      t+=3600000;
      const late=await go('voz',one,{id,op:'signal',kind:'offer',sdp,gen:gen+1});
      assert.deepEqual([late.status,late.data.error],[409,'La llamada de este duelo ya ha terminado']);
      // Una señal de la pantalla final que se queda sin recoger se borra en la primera consulta tras acabar la ventana.
      const [id2,three,four]=await start();
      await go('voz',three,{id:id2,op:'opt',on:true});await go('voz',four,{id:id2,op:'opt',on:true});
      await go('salir',four,{id:id2});t+=1000;
      const again=(await go('estado',three,{id:id2})).data.voice;
      assert.deepEqual([again.open,again.ended],[true,false]);
      assert.equal((await go('voz',three,{id:id2,op:'signal',kind:'offer',sdp,gen:again.gen})).status,200);
      assert.ok((await base.get(id2)).state.voice.sig[0]);
      t+=VOICE.finalMs;
      assert.equal((await go('estado',three,{id:id2})).data.voice.ended,true);
      assert.deepEqual((await base.get(id2)).state.voice.sig,[null,null],'Pasada la ventana final, la consulta de estado la recoge');
    }
  }

  // Al agotarse el reloj el navegador envía lo que hay escrito: esa respuesta cuenta, pero no le da al rival 45 s más.
  {
    const made=await duel('crear',ana,{name:'Ana'}),game=made.data.id;await duel('unirse',luis,{code:made.data.code,name:'Luis'});
    clock+=RULES.introMs;const {deadline}=(await duel('estado',ana,{id:game})).data.round;
    clock=deadline-600;let late=(await duel('responder',ana,{id:game,guess:5})).data;
    assert.deepEqual([late.round.answered,late.round.deadline,late.round.rushed],[[true,false],deadline,false]);
    clock=deadline+RULES.graceMs-100;late=(await duel('estado',luis,{id:game})).data;assert.equal(late.phase,'question');
    clock+=200;late=(await duel('estado',luis,{id:game})).data;assert.deepEqual([late.phase,late.round.guesses],['reveal',[5,null]]);
  }

  // El tope no se salta abriendo las salas antes (decisión 0076): solo quedan abiertas las que caben y, al completarse
  // una, se mira también el cupo de quien esperaba.
  {
    let t=Date.parse('2026-11-11T10:00:00Z'),s=5;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647};
    const store=memoryDuels(),bank=new Map([...answers.keys()].slice(0,40).map(id=>[id,{id,answer:answers.get(id),title:id,unit:'u',sources:[]}]));
    const duels=createDuels({duels:store,questions:bank,pool:()=>[...bank.keys()],now:()=>t,random:rnd,allowance:async()=>({limit:5})});
    const go=(action,player,extra={})=>duels.handle({action,player,name:'X',...extra});
    const open=async(owner,many,extra={})=>{const made=[];for(let i=0;i<many;i++){t+=1000;made.push((await go('crear',owner,extra)).body)}return made};
    const started=async(made,action)=>{let many=0;for(const one of made)if((await action(one)).status===200)many++;return many};
    const join=one=>go('unirse',randomUUID(),{code:one.code});
    const yo=randomUUID(),salas=await open(yo,12);
    assert.equal((await Promise.all(salas.map(async one=>(await store.get(one.id)).state.status))).filter(status=>status==='waiting').length,5,'Solo quedan abiertas cinco salas');
    assert.equal(await started(salas,join),5);assert.equal((await go('limite',yo)).body.played,5);
    // Quien esperaba gasta su cupo en otros duelos después de abrir la sala: el que entra lo ve claro.
    const otro=randomUUID(),[vieja]=await open(otro,1);
    for(let i=0;i<5;i++){const [host]=await open(randomUUID(),1);assert.equal((await go('unirse',otro,{code:host.code})).status,200)}
    const amigo=randomUUID(),tarde=await go('unirse',amigo,{code:vieja.code});
    assert.deepEqual([tarde.status,tarde.body.code],[409,'sin-cupo']);assert.match(tarde.body.error,/ya ha gastado sus duelos de hoy/);
    assert.equal((await go('bot',otro,{id:vieja.id})).body.code,'limite','Ni contra el bot');
    assert.equal((await go('limite',amigo)).body.played,0);
    // Aunque las entradas lleguen a la vez.
    const prisa=randomUUID(),juntas=await open(prisa,5);
    assert.equal((await Promise.all(juntas.map(join))).filter(res=>res.status===200).length,5);
    const lote=randomUUID(),todas=await Promise.all(Array.from({length:12},()=>go('crear',lote).then(res=>res.body)));
    await Promise.all(todas.map(join));assert.ok((await go('limite',lote)).body.played<=5,'Creadas y completadas a la vez, tampoco pasan de cinco');
    // Salas de tres abiertas de antemano: con la mesa a falta de uno, igual.
    const trio=randomUUID(),mesas=[];
    for(let i=0;i<2;i++){const [mesa]=await open(trio,1,{size:3});await join(mesa);mesas.push(mesa)}
    for(let i=0;i<5;i++){const [host]=await open(randomUUID(),1);await go('unirse',trio,{code:host.code})}
    assert.equal(await started(mesas,join),0);
    // Con un solo duelo libre y dos salas, si se mira la vieja y la nueva está olvidada (sin señales en minutos), se juega la vieja.
    const duo=randomUUID(),[mirada]=await open(duo,1),[dejada]=await open(duo,1);
    for(let i=0;i<4;i++){const [host]=await open(randomUUID(),1);await go('unirse',duo,{code:host.code})}
    assert.equal((await join(mirada)).body.code,'sin-cupo','Las dos vivas: solo la nueva');
    t+=600000;await go('estado',duo,{id:mirada.id});
    assert.equal((await join(mirada)).status,200);assert.equal((await store.get(dejada.id)).state.reason,'cancelado');assert.notEqual((await join(dejada)).status,200);
    assert.equal((await go('limite',duo)).body.played,5);
    // Una sala olvidada de ayer no deja fuera a nadie y cuenta el día en que se juega.
    const ayer=randomUUID(),[olvidada]=await open(ayer,1);t+=2*86400000;
    assert.equal((await join(olvidada)).status,200);assert.equal((await go('limite',ayer)).body.played,1);
  }

  // Se pierde la respuesta al crear, unirse, buscar, aceptar un reto o pedir revancha (la petición sí llegó): el
  // navegador pregunta por «activo» y entra, sin decir que ha fallado. Se carga el begin() de dist/duel.js tal cual.
  {
    const source=fs.readFileSync(new URL('../dist/duel.js',import.meta.url),'utf8');
    const code=source.slice(source.indexOf('  // Se ha cortado al crear'),source.indexOf('  // preset: la respuesta que manda el juego'));
    assert.ok(code.includes('async function begin'),'dist/duel.js ya no tiene begin() donde se esperaba');
    const bank=new Map([...answers.keys()].slice(0,40).map(id=>[id,{id,answer:answers.get(id),title:id,unit:'u',sources:[]}]));
    const server=createDuels({duels:memoryDuels(),questions:bank,pool:()=>[...bank.keys()],now:()=>clock,random});
    const screen=(player,{parked=''}={})=>{
      // lose = la respuesta que se pierde; drop = la petición que ni llega.
      const net={lose:'',drop:''},error={textContent:''};
      const call=async(action,extra={})=>{
        const lost={ok:false,status:0,data:{error:'sin red'}};
        if(net.drop===action)return lost;
        const res=await server.handle({action,player,name:'X',...extra});
        return net.lose===action?lost:{ok:res.status<300,status:res.status,data:res.body};
      };
      const app=new Function('call','parked','error',`let busy=false,pressed=null,duel=null,inviteCode='',revealed='',shown='',lastOfferMode='duel',lastAttempt=null,quotaRequest=0,quotaState=null,chosenGame='estimacion',preparing=false;const painted=[],renderWaiting=()=>painted.push(preparing?'preparando':'sala');
        const shell={hidden:false,classList:{add(){},remove(){}}},content={firstElementChild:{isConnected:true},querySelector:()=>null},tick={},saved={set(){},remove(){}};
        const $=id=>id==='#duel-error'?error:null,readProfile=()=>{},identity=()=>({name:'X'}),offerMode=()=>'duel',apply=view=>{duel=view;if(view.status==='waiting')renderWaiting()},showToast=()=>{},escapeHtml=String,closeFriends=()=>{},paintQuota=()=>{};
        ${code}
        return {begin,painted,get duel(){return duel}}`)(call,parked,error);
      return {app,net,error,call};
    };
    const enters=async(one,action,extra,status)=>{
      one.net.lose=action;const res=await one.app.begin(action,extra);one.net.lose='';
      assert.deepEqual([res?.ok,one.app.duel?.status,one.error.textContent],[true,status,''],`Respuesta perdida al «${action}»: se entra en el duelo`);
      return one.app.duel;
    };
    const eva=screen(randomUUID()),leo=screen(randomUUID());
    const room=await enters(eva,'crear',{game:'estimacion'},'waiting');
    assert.equal((await enters(leo,'unirse',{code:room.code.toLowerCase()},'playing')).id,room.id);
    await leo.call('salir',{id:room.id});
    assert.notEqual((await enters(leo,'revancha',{id:room.id},'waiting')).id,room.id,'La revancha, no el duelo ya terminado');
    assert.equal((await enters(screen(randomUUID()),'buscar',{mode:'normal',game:'estimacion'},'waiting')).public,true);
    // Aceptar un reto con otra sala propia esperando (parked).
    const guest=randomUUID(),host=screen(randomUUID()),old=(await screen(guest).call('crear',{game:'estimacion'})).data;
    clock+=1000;const invite=(await host.call('crear',{game:'estimacion'})).data;clock+=1000;
    assert.equal((await enters(screen(guest,{parked:old.id}),'unirse',{code:invite.code},'playing')).id,invite.id);
    // La petición no llegó: se dice que ha fallado y no se entra en otro duelo (ni el terminado, ni la sala de antes).
    const nia=screen(randomUUID()),own=(await nia.call('crear',{game:'estimacion'})).data;
    nia.net.drop='unirse';assert.equal((await nia.app.begin('unirse',{code:'ZZZZZZ'})).ok,false);
    assert.deepEqual([nia.app.duel,nia.error.textContent],[null,'sin red']);
    // Al buscar o crear, la sala que quedó abierta de otra clase (otro juego, privada en vez de pública) tampoco vale.
    for(const [action,extra] of [['crear',{game:'archivo'}],['buscar',{mode:'normal',game:'estimacion'}],['crear',{game:'estimacion',size:3}]]){
      nia.net.drop=action;assert.equal((await nia.app.begin(action,extra)).ok,false,`Sin «${action}» no se entra en la sala vieja`);assert.equal(nia.app.duel,null);
    }
    leo.net.drop='revancha';await leo.call('salir',{id:leo.app.duel.id});
    assert.equal((await leo.app.begin('revancha',{id:room.id})).ok,false,'Sin revancha creada no se entra en el duelo terminado');
    assert.ok(own.id);
    // La práctica crea una sala y pide el bot: entre medias no se enseña la sala para un amigo, salvo que el bot falle.
    const solo=screen(randomUUID());await solo.app.begin('crear',{practice:true,game:'estimacion'});
    assert.deepEqual([solo.app.duel.status,solo.app.painted],['playing',['preparando']]);
    const sinBot=screen(randomUUID());sinBot.net.drop='bot';await sinBot.app.begin('crear',{practice:true,game:'estimacion'});
    assert.deepEqual([sinBot.app.duel.status,sinBot.app.painted,sinBot.error.textContent],['waiting',['preparando','sala'],'sin red']);
  }

  // Almacén de Supabase contra una tabla duels simulada: control de versión y fallo si la tabla no existe.
  const rows=new Map();
  const fake=async(input,init={})=>{
    const url=new URL(input),eq=key=>url.searchParams.get(key)?.replace(/^eq\./,'');
    assert.equal(new Headers(init.headers).get('apikey'),'clave');assert.equal(url.pathname,'/rest/v1/duels');
    if(init.method==='POST'){const row=JSON.parse(init.body);if([...rows.values()].some(r=>r.code===row.code))return new Response('{}',{status:409});rows.set(row.id,row);return new Response(null,{status:201})}
    if(init.method==='PATCH'){const row=rows.get(eq('id'));if(!row||row.version!==Number(eq('version')))return Response.json([]);Object.assign(row,JSON.parse(init.body));return Response.json([{version:row.version}])}
    let found=[...rows.values()];
    const contains=url.searchParams.get('state');
    if(contains)found=found.filter(r=>r.state.players.some(p=>p.hash===JSON.parse(contains.replace(/^cs\./,'')).players[0].hash)&&r.updated_at>=url.searchParams.get('updated_at').replace(/^gte\./,''));
    if(eq('id'))found=found.filter(r=>r.id===eq('id'));if(eq('code'))found=found.filter(r=>r.code===eq('code'));
    if(eq('status'))found=found.filter(r=>r.status===eq('status')&&r.public&&r.updated_at>=url.searchParams.get('updated_at').replace(/^gte\./,''));
    return Response.json(found.map(({state,version})=>({state,version})));
  };
  const remote=build(supabaseStore({url:'https://x.supabase.co',key:'clave',fetch:fake}));
  a=await remote('buscar',ana,{name:'Ana'});b=await remote('buscar',luis,{name:'Luis'});
  assert.equal(b.data.id,a.data.id);assert.equal(rows.get(a.data.id).status,'playing');assert.equal(rows.get(a.data.id).version,2);
  clock+=RULES.introMs;a=await remote('responder',ana,{id:a.data.id,guess:5});assert.deepEqual(a.data.round.answered,[true,false]);assert.equal(rows.get(a.data.id).version,3);
  r=await remote('activo',ana);assert.equal(r.data.active.id,a.data.id);assert.equal(r.data.active.status,'playing');assert.equal((await remote('activo',randomUUID())).data.active,null);
  const broken=build(supabaseStore({url:'https://x.supabase.co',key:'clave',fetch:async()=>new Response('{"message":"relation does not exist"}',{status:404})}));
  assert.equal((await broken('buscar',ana,{})).status,503,'Sin la tabla duels, la API responde 503 y no rompe el resto');

  console.log('OK: duelos (emparejamiento, reloj de 60 s y 20 s, vida, K.O., revancha, abandono, reconexión, código, bot, chat, validación, concurrencia, frenos, voz tras el final y Supabase).');
}finally{if(path.resolve(directory).startsWith(path.resolve(os.tmpdir())+path.sep))fs.rmSync(directory,{recursive:true,force:true})}
