// Ascensión v2 en el servidor: lectura y margen, cierre con lo escrito, filas ligeras y antiguas, cambios de banco,
// preguntas abiertas, racha, respuestas repetidas y listas completas.
import assert from 'node:assert/strict';
import {createAscension,ascensionEdition,ascensionStreak,validateAscensionBank,ASCENSION_GRACE_MS} from '../lib/ascension.mjs';
import {createDuelGames,GAME_RULES} from '../lib/duelos-juegos.mjs';
import {fileAscension} from '../lib/ascension-store.mjs';

const sources=[{title:'Fuente',url:'https://example.org/lista'}];
const answers=[{name:'Pera',aliases:['peras'],points:10},{name:'Mango',aliases:[],points:15},{name:'Kiwi',aliases:[],points:30},{name:'Lichi',aliases:[],points:60},
  {name:'Rambután',aliases:[],points:85},{name:'Pitahaya',aliases:[],points:100},{name:'Yangmei',aliases:[],points:100,million:true}];
const category=(i,more={})=>({id:`cat-${i}`,theme:`tema-${i}`,title:`Nombra algo del grupo ${i}`,description:`Descripción ${i}`,sources,answers,...more});
const bank={version:'v2',categories:Array.from({length:14},(_,i)=>category(i))};
const date='2026-12-10',noon=Date.parse(date+'T11:00:00Z');
function setup({store=fileAscension(),using=bank,at=noon,plus=true}={}){
  const box={clock:at,store};
  box.game=createAscension({store,bank:using,now:()=>box.clock,planOf:async()=>({plus})});
  box.call=(action,extra={},player='ana')=>box.game(player,{action,date:new Date(box.clock+3600000).toISOString().slice(0,10),game:0,...extra},true);
  box.play=async(player='ana',words=[],game=0)=>{
    await box.call('estado',{},player);let last;
    for(let round=0;round<7;round++){
      await box.call('empezar',{round,game},player);assert.equal((await box.call('responder',{round,game,answer:words[round]??''},player)).status,200);
      last=await box.call('siguiente',{round,game},player);
    }
    assert.equal(last.body.phase,'finished');return last.body;
  };
  return box;
}

// Lectura, límite y margen.
{
  const box=setup();await box.call('estado');
  const open=await box.call('empezar',{round:0});
  assert.equal(open.body.opensAt,noon+3000);assert.equal(open.body.deadline,open.body.opensAt+45000);assert(open.body.current.title,'La pregunta llega ya, para leerla');
  box.clock+=1200;
  const again=await box.call('estado');assert.equal(again.body.opensAt,open.body.opensAt,'Recargar durante la lectura no la reinicia');assert.equal((await box.call('empezar',{round:0})).body.deadline,open.body.deadline);
  const early=await box.call('responder',{round:0,answer:'mango'});
  assert.equal(early.body.results[0].points,15,'Responder durante la lectura vale');assert.deepEqual(early.body.results[0].tier,{id:'seen',name:'Muy vista',points:15});assert.equal(early.body.results[0].height,150);
  assert.deepEqual(early.body.results[0].discoveries.map(one=>one.points),[10,30,60,85,100]);
  // Con un ejemplo de cada nivel, el de cumbre no se cae de la lista.
  const go=async round=>{await box.call('siguiente',{round:round-1});return (await box.call('empezar',{round})).body.deadline};
  box.clock=await go(1);assert.equal((await box.call('estado')).body.phase,'question','Al llegar a 0 aún espera lo que venga de camino');
  assert.equal((await box.call('responder',{round:1,answer:'nada de nada'})).status,422,'Sin final, un fallo no cierra la ronda ni en el margen');
  box.clock+=ASCENSION_GRACE_MS;
  let result=(await box.call('responder',{round:1,answer:'peras',final:true})).body.results[1];
  assert.equal(result.points,10,'Justo en el último milisegundo del margen');assert.equal(result.reason,'accepted');assert.equal(result.guess,undefined);
  box.clock=await go(2)+ASCENSION_GRACE_MS+1;
  const late=await box.call('responder',{round:2,answer:'pera',final:true});result=late.body.results[2];
  assert.equal(late.status,200);assert.equal(result.points,0);assert.equal(result.reason,'timeout');assert.equal(result.guess,'pera');
  await go(3);result=(await box.call('responder',{round:3,answer:'  zapato ',final:true})).body.results[3];
  assert.equal(result.reason,'timeout');assert.equal(result.answer,null);assert.equal(result.guess,'zapato');
  await go(4);result=(await box.call('responder',{round:4,answer:'',final:true})).body.results[4];
  assert.equal(result.reason,'timeout');assert(!('guess' in result));
  await go(5);const odd=await box.call('responder',{round:5,answer:'a\n'+'x'.repeat(300),final:true});
  assert.equal(odd.status,200,'El envío final siempre cierra');assert(odd.body.results[5].guess.length<=160);
  // Dos pestañas llegan a 0 a la vez con textos distintos.
  box.clock=await go(6);
  const both=await Promise.all([box.call('responder',{round:6,answer:'kiwi',final:true}),box.call('responder',{round:6,answer:'lichi',final:true})]);
  assert.deepEqual(both[0].body.results,both[1].body.results);assert.equal(both[0].body.results.length,7);assert.equal(both.filter(one=>one.body.repeated).length,1);
  assert.equal((await box.call('responder',{round:6,answer:'no vale',final:true})).body.repeated,true);
}

// La fila es ligera y no lleva las listas; el formato antiguo sigue vivo, también con la ronda a medias.
{
  const long={version:'largo',categories:bank.categories.map(one=>({...one,answers:[...answers,...Array.from({length:400},(_,i)=>({name:`Respuesta larga número ${i}`,aliases:[`Otra forma ${i}`],points:60}))]}))};
  const box=setup({using:long});await box.play('ana',['pera']);
  const row=await box.store.get('publico',date,'ana',0);
  assert(JSON.stringify(row).length<9000,`La fila terminada ocupa ${JSON.stringify(row).length}`);assert(!JSON.stringify(row).includes('Otra forma'));
  assert.equal(row.state.ids.length,7);assert.equal(row.state.prompts,undefined);

  const old=setup();await old.call('estado');const fresh=await old.store.get('publico',date,'ana',0),{ids,...state}=fresh.state;
  const prompts=validateAscensionBank({categories:ascensionEdition(date,bank)}).categories.map(one=>({...one,id:'retirada-'+one.id,title:'Antigua '+one.title}));
  await old.store.put({...fresh,version:1,state:{...state,v:1,prompts,phase:'question',startedAt:noon-10000,deadline:noon+35000}},0);
  const seen=(await old.call('estado')).body;
  assert.equal(seen.opensAt,noon-10000,'Empezada sin lectura: el reloj ya contaba');assert.equal(seen.current.title,prompts[0].title);assert.equal(seen.edition,fresh.edition);
  const done=await old.play('ana',['pera','mango','kiwi']);
  assert.equal(done.score,55);assert.equal(done.results[1].title,prompts[1].title,'Juega con la copia que guardó');
  const list=await old.call('lista',{round:1});assert.equal(list.body.title,prompts[1].title);assert.equal(done.streak.current,1);
  assert.equal((await old.store.get('publico',date,'ana',0)).edition,fresh.edition);
}

// El banco cambia a mitad de partida y retira categorías.
{
  const store=fileAscension(),before=setup({store});
  for(const player of ['ana','luis']){await before.call('estado',{},player);await before.call('empezar',{round:0},player);}
  await before.call('responder',{round:0,answer:'pera'},'ana');
  const edition=(await before.call('estado')).body.edition,ids=ascensionEdition(date,bank).map(one=>one.id),gone=new Set([ids[0],ids[2],ids[5]]);
  const reduced={version:'v3',categories:bank.categories.filter(one=>!gone.has(one.id))},after=setup({store,using:reduced});
  const kept=(await after.call('estado')).body;
  assert.equal(kept.current.title,bank.categories.find(one=>one.id===ids[0]).title,'Lo ya resuelto se sigue viendo');assert.equal(kept.edition,edition);
  // Luis tenía abierta una pregunta retirada: se le da otra y la lee entera.
  const moved=await after.call('responder',{round:0,answer:'pera'},'luis');
  assert.equal(moved.status,409);assert.equal(moved.body.code,'round');assert.equal(moved.body.phase,'ready');
  const ana=await after.play('ana',Array(7).fill('kiwi')),luis=await after.play('luis',Array(7).fill('kiwi'));
  assert.equal(ana.results.length,7);assert.equal(ana.results[0].category,ids[0]);assert(!gone.has(luis.results[0].category));
  assert.deepEqual(ana.results.slice(1).map(one=>one.category),luis.results.slice(1).map(one=>one.category),'La sustituta es la misma para todos');
  assert.deepEqual([1,3,4,6].map(i=>ana.results[i].category),[1,3,4,6].map(i=>ids[i]),'Las demás no se mueven');
  assert.equal(new Set(luis.results.map(one=>one.category)).size,7);assert.equal(luis.edition,edition);assert.equal(luis.ranking.total,2,'La clasificación del día no se parte');
  const list=(await after.call('lista',{round:0})).body;assert.equal(list.title,ana.results[0].title);assert(list.answers.some(one=>one.name==='Pera'));
  // Banco entero nuevo, con lo mínimo: también se puede seguir.
  await before.call('estado',{},'eva');const last=setup({store,using:{version:'v4',categories:Array.from({length:7},(_,i)=>category('nueva-'+i))}});
  assert.equal((await last.play('eva',Array(7).fill('pera'))).score,70);
}

// Racha.
{
  assert.deepEqual(ascensionStreak([],date),{current:0,best:0,today:false});
  assert.deepEqual(ascensionStreak(['2026-12-08','2026-12-09'],date),{current:2,best:2,today:false},'Sin terminar hoy cuenta hasta ayer');
  assert.deepEqual(ascensionStreak(['2026-12-10','2026-12-09','2026-12-05','2026-12-04','2026-12-03','2026-12-08'],date),{current:3,best:3,today:true});
  assert.deepEqual(ascensionStreak(['2026-12-07','2026-12-06'],date),{current:0,best:2,today:false});
  assert.deepEqual(ascensionStreak(['2026-12-31','2027-01-01'],'2027-01-01'),{current:2,best:2,today:true});
  assert.equal(ascensionStreak(['2027-03-27','2027-03-28','2027-03-29'],'2027-03-29').current,3,'El cambio de hora no la rompe');
  const box=setup();
  for(let day=0;day<3;day++){box.clock=noon+day*86400000;const end=await box.play('ana');assert.deepEqual(end.streak,{current:day+1,best:day+1,today:true});assert.equal(end.popular,null)}
  await box.call('practica');const practice=await box.play('ana',[],1);
  assert.deepEqual(practice.streak,{current:3,best:3,today:true},'Practicar no suma días');assert.equal(practice.popular,null);
  box.clock+=2*86400000;assert.deepEqual((await box.play('ana')).streak,{current:1,best:3,today:true});
  await box.store.erase('ana','alias');assert.deepEqual((await box.play('ana')).streak,{current:1,best:1,today:true},'La cuenta borrada empieza de cero');
}

// Cuántas otras personas dieron tu respuesta.
{
  let reads=0;const store=fileAscension(),read=store.answers;store.answers=(...args)=>{reads++;return read(...args)};
  const box=setup({store});
  for(let i=0;i<18;i++)await box.play('p'+i,[i<12?'pera':'peras','kiwi',i<3?'lichi':'']);
  assert.equal((await box.play('p18',['pera'])).popular,null,'Con 19 no se dice');assert.equal(reads,0,'Ni se lee');
  const twenty=await box.play('ana',['pera','mango','lichi','']);
  assert.deepEqual(twenty.popular,{total:20,rounds:[19,0,3,0,0,0,0]});assert.equal(reads,1);
  for(let i=0;i<5;i++)await box.call('estado',{},'p'+i);assert.equal(reads,1,'Se recuerda un minuto');
  const next=await box.play('eva',['pera']);assert.deepEqual(next.popular,{total:21,rounds:[20,0,0,0,0,0,0]},'Quien no estaba en la lectura no se resta');
  assert(!/p1\d|"ana"/.test(JSON.stringify(next)),'No sale nada de otras personas');
  await store.erase('p0','alias-p0');box.clock+=60000;
  assert.deepEqual((await box.call('estado',{},'eva')).body.popular,{total:20,rounds:[19,0,0,0,0,0,0]});assert.equal(reads,2);
  store.answers=async()=>{throw Error('caída')};box.clock+=60000;
  const down=await box.call('estado',{},'eva');assert.equal(down.status,200);assert.equal(down.body.popular,null,'Si falla, el final se ve igual');
  store.days=async()=>{throw Error('racha sin conexión')};
  const noDays=await box.call('estado',{},'eva');
  assert.equal(noDays.status,200);assert.equal(noDays.body.streak,null);assert.deepEqual(noDays.body.ranking,down.body.ranking);
}

// Lista completa de una categoría, solo al acabar.
{
  const box=setup();
  assert.equal((await box.call('lista',{round:0})).body.code,'daily');await box.call('estado');
  const closed=await box.call('lista',{round:0});assert.equal(closed.status,409);assert(!JSON.stringify(closed.body).includes('Pera'));
  const end=await box.play('ana'),list=await box.call('lista',{round:2});
  assert.equal((await box.call('lista',{round:2,player:'ana'},'otra')).status,409);
  assert.deepEqual(Object.keys(list.body),['round','title','description','sources','answers']);assert.equal(list.body.round,2);assert.equal(list.body.title,end.results[2].title);
  assert.deepEqual(list.body.answers.map(one=>one.name),['Yangmei','Pitahaya','Rambután','Lichi','Kiwi','Mango','Pera']);
  assert.deepEqual(list.body.answers[0],{name:'Yangmei',points:100,million:true});assert.deepEqual(list.body.answers[6],{name:'Pera',points:10});
  assert.equal((await box.call('lista',{round:7})).status,400);assert.equal((await box.call('lista',{round:0,date:'2026-12-09'})).status,409);
  await box.call('practica');assert.equal((await box.call('lista',{round:0,game:1})).status,409,'La práctica sin acabar no enseña sus listas');
}

// La sugerencia no puntúa, ni aunque se acabe el tiempo. Tampoco incluye el objeto privado de la respuesta.
{
  const using={...bank,categories:bank.categories.map((c,i)=>({...c,answers:[...answers,{name:i?'Anguila':'Águila',points:85}]}))};
  const box=setup({using}),open=await box.call('empezar',{round:0});
  const answer=open.body.current.id==='cat-0'?'Anguila':'Águila';
  const retry=await box.call('responder',{round:0,answer,doubt:true,suggest:true});
  assert.equal(retry.status,422);assert.equal(retry.body.code,'suggest');assert.equal(typeof retry.body.suggest,'string');
  assert.equal(retry.body.deadline,open.body.deadline);assert.deepEqual(retry.body.results,[]);
  assert(!/"(?:tier|points|doubt|aliases|sources|ids)":/.test(JSON.stringify(retry.body)));
  const final=await box.call('responder',{round:0,answer,final:true});
  assert.equal(final.body.results[0].guess,answer);assert.equal(final.body.results[0].points,0);
  assert.equal((await box.call('responder',{round:0,answer:retry.body.suggest})).body.score,0);
}

// Preguntas abiertas: con pocas todo sigue igual; con bastantes manda la rotación, por antigüedad.
{
  const mixed=(open,themes=9)=>({version:'mezcla',categories:[
    ...Array.from({length:66},(_,i)=>category(i,{theme:['ciencia','cuerpo','espacio','naturaleza','cine','musica','deporte','lengua','cocina','geografia','nobel'][i%11],
      audience:i<23?'familiar':i<53?'discovery':'challenge',...(i>=45&&i<53?{connection:true}:{}),
      answers:[...(i%6?answers.slice(0,6):answers),...(i%3?Array.from({length:20},(_,n)=>({name:`Otra cosa ${n}`,aliases:[],points:60})):[])]})),
    ...Array.from({length:open},(_,i)=>category('abierta-'+i,{theme:i%9===1&&themes===9?'naturaleza':'dia-'+i%themes,audience:'familiar',open:true,
      answers:[...(i%2?answers.slice(0,6):answers),...Array.from({length:150},(_,n)=>({name:`Cosa abierta ${n}`,aliases:[],points:30}))]}))]});
  const few=mixed(6),plain={...few,categories:few.categories.map(({open,...one})=>one)};
  assert.deepEqual(ascensionEdition(date,few).map(one=>one.id),ascensionEdition(date,plain).map(one=>one.id));
  const stampOf=day=>new Date(Date.UTC(2026,11,29+day)).toISOString().slice(0,10),science=['ciencia','cuerpo','espacio','naturaleza'];
  const check=(rounds,quota,label)=>{
    assert.equal(rounds.length,7,label);assert.equal(rounds.filter(one=>one.open).length,quota,label+': abiertas');
    assert.equal(new Set(rounds.map(one=>one.theme)).size,7,label+': un tema por pregunta');assert(rounds.some(one=>one.answers.some(answer=>answer.million)),label+': una extrema');
    assert(rounds.filter(one=>science.includes(one.theme)).length<=2,label+': ciencia');assert(rounds.filter(one=>one.answers.length<20).length<=1,label+': una lista corta como mucho');
    assert(rounds.filter(one=>one.connection).length<=1,label);
  };
  for(const [open,themes,quota,openGap] of [[24,9,4,6],[24,5,4,5],[33,9,5,6],[60,9,5,10]]){
    const checked=validateAscensionBank(mixed(open,themes)),seen=new Map();
    for(let day=0;day<120;day++){
      const label=`${open}/${themes} ${stampOf(day)}`,edition=ascensionEdition(stampOf(day),checked);check(edition,quota,label);
      for(const one of edition){
        if(seen.has(one.id))assert(day-seen.get(one.id)>=(one.open?openGap:12),`${label}: ${one.id} vuelve a los ${day-seen.get(one.id)} días`);
        seen.set(one.id,day);
      }
    }
    assert.equal(seen.size,checked.categories.length,'Salen todas');
  }
  // Otra instancia que arranca un día cualquiera, con el archivo en otro orden, elige lo mismo que la que lleva meses.
  const using=mixed(33),old=validateAscensionBank(using);for(let day=0;day<200;day++)ascensionEdition(stampOf(day),old);
  for(const [day,game] of [[199,0],[60,0],[60,3]])assert.deepEqual(ascensionEdition(stampOf(day),{...using,categories:[...using.categories].reverse()},game),ascensionEdition(stampOf(day),old,game));
  assert.equal(ascensionEdition('2026-11-20',old).length,7,'Antes del primer día de la rotación también hay partida');
  // Las prácticas gastan el banco antes de repetir: ni la diaria de hoy ni las anteriores.
  const used=new Set(ascensionEdition(stampOf(9),old).map(one=>one.id));
  for(let game=1;game<=10;game++){ // Quedan unas veinte, casi todas de los mismos temas.
    const practice=ascensionEdition(stampOf(9),old,game);if(game<=4)check(practice,5,'Práctica '+game);
    for(const one of practice){assert(!used.has(one.id),`Práctica ${game}: repite ${one.id}`);used.add(one.id)}
  }
  assert.equal(ascensionEdition(stampOf(9),old,40).length,7,'Con el banco gastado se sigue jugando');
  // Rápida la primera vez, también dentro de tres años, y de memoria después.
  const fresh=validateAscensionBank(mixed(33)),timed=run=>{const start=performance.now();run();return performance.now()-start};
  assert(timed(()=>ascensionEdition('2029-12-29',fresh))<1000);assert(timed(()=>{for(let i=0;i<1000;i++)ascensionEdition('2029-12-29',fresh)})<200);
  // Abiertas de tan pocos temas que no salen cuatro: se juega como antes y sin quedarse pensando.
  const narrow=mixed(24,3),started=Date.now();assert.equal(ascensionEdition('2027-01-03',narrow).length,7);assert(Date.now()-started<3000);
}

// El duelo usa el mismo banco con su propio reloj y admite el nivel de 15.
{
  const duel=createDuelGames({ascensionBank:bank}).ascension,item=duel.item('cat-1');
  assert.equal(GAME_RULES.ascension.roundMs,45000);assert.equal(duel.score(item,'Mango'),750);assert.equal(duel.metres(item,'Mango'),150);
  const {marks,reveal}=duel.solved(item,['Mango',null]);assert.deepEqual(marks[0],{raw:15,tier:'seen',label:'Muy vista'});
  assert.deepEqual(reveal.examples.map(one=>one.raw),[10,30,60,85,100]);
  const many=category('grande',{answers:[...answers,...Array.from({length:3500},(_,i)=>({name:'Nombre '+i,points:30}))]});
  const large=createDuelGames({ascensionBank:{...bank,categories:[many,...bank.categories]}}).ascension,question=large.item(many.id);
  assert.deepEqual(Object.keys(large.question(question)),['id','title','description','theme','count']);
  assert.equal(large.accept(question,'nombre 3499').guess,'Nombre 3499');
  const first=large.solved(question,[]).reveal.examples;
  assert.equal(first.length,6);
  const second=large.solved(question,first.slice(0,2).map(one=>one.name)).reveal.examples;
  assert(!second.some(one=>first.slice(0,2).some(before=>before.name===one.name)),'Los ejemplos memorizados excluyen las respuestas del duelo actual');
  assert.deepEqual(large.solved(question,[]).reveal.examples,first);
}
console.log('Ascensión v2 servidor: lectura, margen, cierre, filas ligeras y antiguas, banco cambiado, abiertas, racha, repetidas y listas: OK');
