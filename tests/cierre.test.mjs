// Prueba el cierre de la economía en el servidor (decisión 0065): el navegador ya no puede declarar ganancias y lo que un
// jugador trae la primera vez queda limitado por los días que el servidor sabe que jugó el reto del día.
// Aquí los días jugados salen de verdad de daily_results (las demás pruebas los fijan en 200 para no chocar con el tope).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {RULES,REASONS,FIRST,firstBudget} from '../lib/comunidad.mjs';
import {PIECES,NOT_DRAWN,pieceOf} from '../lib/catalogo.mjs';
import {memoryDuels} from '../lib/duelos.mjs';
import {levelOf,mondayOf} from '../lib/misiones.mjs';
import {getDay,madridDate} from '../content-engine.mjs';

assert.equal(RULES.dailyGain,0,'El servidor no acepta ganancias declaradas');
assert.equal(RULES.firstGain,undefined);assert.deepEqual(REASONS,['bienvenida','otros']);
assert.deepEqual(firstBudget(0),{days:0,coins:100,xp:0,pieces:300,chests:2,opened:1});
assert.deepEqual(firstBudget(10),{days:10,coins:100+10*FIRST.coinsPerDay,xp:10*FIRST.xpPerDay,pieces:300+10*FIRST.piecesPerDay,chests:12,opened:11});

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-cierre-'));
const at=date=>Date.parse(date+'T09:00:00Z'),hash=uuid=>createHash('sha256').update(uuid).digest('hex');
let clock=at('2026-11-14');
const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const store=fileStore(path.join(directory,'answers.json'));store.duels=memoryDuels();
const api=createApi({store,persistDays:false,now:()=>clock,auth,log:()=>{}});
async function post(route,body,player){
  const headers={'Content-Type':'application/json'};if(player)headers.cookie='faraday_sesion='+player;
  const response=await api.handle(new Request('http://casi.test/api/'+route,{method:'POST',headers,body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
const progress=(action,player,extra={})=>post('progreso',{action,...extra},player);
const state=async player=>(await progress('estado',player)).data,coinsOf=async player=>(await progress('leer',player)).data.coins;
const items=async player=>(await progress('inventario',player)).data.items.map(one=>one.item);
const worth=keys=>keys.reduce((sum,key)=>sum+PIECES.get(key).price,0);
async function play(player,date){clock=at(date);for(const question of getDay(date,{persist:false}).questions)assert.equal((await post('answers',{question:question.id,player,guess:question.answer})).status,200)}
// Un navegador que dice tenerlo todo: mucho saldo, mucha experiencia, cofres de los caros, racha larga y las piezas más caras.
const dear=[...PIECES].sort((a,b)=>b[1].price-a[1].price).map(([key])=>key),cheap=[...dear].reverse();
const greedy=()=>({v:1,xp:44000,look:{body:'hombre'},chests:{chispa:30,faraday:30},streak:{count:99,last:'2026-11-16'},owned:[...dear.slice(0,20),...cheap.slice(0,20)]});

try{
  // Cuenta nueva que no ha jugado nunca: la bienvenida y poco más, declare lo que declare.
  const nuevo=randomUUID();
  let r=await progress('guardar',nuevo,{state:greedy(),delta:999999});
  assert.equal(r.data.coins,FIRST.coins);
  let s=await state(nuevo);
  assert.equal(s.xp,0);assert.equal(s.level,1);assert.equal(s.streak,0);
  assert.deepEqual(s.chests,{chispa:2,iman:0,rayo:0,dinamo:0,tormenta:0,faraday:0},'Dos cofres como mucho, de los más baratos');
  let own=await items(nuevo);
  assert.ok(worth(own)<=FIRST.pieces&&own.length>0&&own.every(key=>cheap.slice(0,20).includes(key)),'Solo las piezas que caben en 300 ≈');
  // Y después, nada: el navegador ya no suma faradios, ni hoy ni mañana. Lo que intenta sumar queda apuntado.
  assert.equal((await progress('guardar',nuevo,{state:greedy(),delta:500,moves:{otros:500}})).data.coins,FIRST.coins);
  clock=at('2026-11-15');
  assert.equal((await progress('guardar',nuevo,{state:greedy(),delta:500,moves:{bienvenida:500}})).data.coins,FIRST.coins);
  let moves=(await progress('movimientos',nuevo)).data.moves;
  assert.equal(moves.filter(move=>move.reason==='tope'&&move.amount===-500).length,2);
  assert.equal(moves.reduce((sum,move)=>sum+move.amount,0),FIRST.coins);
  // Volver a declarar el progreso no cambia lo que el servidor ya tiene.
  s=await state(nuevo);assert.equal(s.xp,0);assert.equal(s.chests.faraday,0);assert.deepEqual(await items(nuevo),own);

  // Quien jugó tres días sin cuenta (el servidor los tiene apuntados) conserva lo que dan tres días.
  const veterano=randomUUID();
  for(const date of ['2026-11-14','2026-11-15','2026-11-16'])await play(veterano,date);
  r=await progress('guardar',veterano,{state:greedy(),delta:999999});
  const budget=firstBudget(3);
  assert.equal(r.data.coins,budget.coins);assert.equal(budget.coins,1000);
  s=await state(veterano);
  assert.equal(s.xp,budget.xp);assert.equal(s.streak,3,'La racha declarada no pasa de los días jugados');
  assert.equal(Object.values(s.chests).reduce((a,b)=>a+b,0),budget.chests);
  own=await items(veterano);assert.ok(worth(own)<=budget.pieces&&worth(own)>FIRST.pieces);
  // Lo que jugó antes de tener el progreso en el servidor ya va en lo que trajo: no se cobra otra vez.
  assert.equal((await progress('premio',veterano,{day:'2026-11-15'})).data.code,'anterior');
  assert.equal((await progress('premio',veterano,{day:'2026-11-14'})).data.code,'anterior');
  assert.equal(await coinsOf(veterano),budget.coins);
  // Un jugador honrado, que declara menos de lo que le toca, se queda con lo suyo.
  const honrado=randomUUID();
  for(const date of ['2026-11-14','2026-11-15','2026-11-16'])await play(honrado,date);
  r=await progress('guardar',honrado,{state:{v:1,xp:300,chests:{chispa:1},streak:{count:3,last:'2026-11-16'},owned:[cheap[0]]},delta:420});
  assert.equal(r.data.coins,420);s=await state(honrado);assert.equal(s.xp,300);assert.equal(s.chests.chispa,1);assert.deepEqual(await items(honrado),[cheap[0]]);

  // A partir de ahí, lo que se gana lo da el servidor.
  await play(honrado,'2026-11-17');
  r=await progress('premio',honrado,{day:'2026-11-17'});assert.equal(r.data.reason,'reto');
  assert.equal(await coinsOf(honrado),420+r.data.amount);
  s=await state(honrado);assert.equal(s.xp,300+15+30);assert.equal(s.streak,4);

  // Quien crea la cuenta antes de acabar su primer reto (decisión 0154) conserva lo que de verdad ganó. Las piezas que no caben
  // en 300 ≈ se quedan fijas: son suyas, pero no se convierten en faradios ni en otra pieza.
  clock=at('2026-11-18');
  const claves=(rarity,min,max)=>[...PIECES].filter(([,piece])=>piece.rarity===rarity&&piece.price>=min&&piece.price<=max).map(([key])=>key);
  const [rara]=claves('rara',301,600),[epica]=claves('epica',600,1000),estreno=randomUUID();
  r=await progress('guardar',estreno,{state:{v:1,owned:[rara,epica,rara],chests:{}},delta:100});
  assert.deepEqual(r.data,{coins:100,saved:{coins:100,level:1,pieces:2}},'El cofre de bienvenida puede traer dos piezas y no se pierde ninguna');
  assert.deepEqual((await progress('inventario',estreno)).data.items,[{item:rara,source:'invitado'},{item:epica,source:'invitado'}]);
  assert.equal((await progress('reciclar',estreno,{items:[rara]})).data.code,'fija');
  assert.equal((await progress('comprar',estreno,{item:rara})).data.code,'tienes');
  assert.deepEqual(await items(estreno),[rara,epica]);assert.equal(await coinsOf(estreno),100);
  // Los acabados se guardan con su pieza y cuentan con su precio; los inventados, no.
  const camiseta='top:cam-puma-roja',precio=PIECES.get(camiseta).price,dorada=randomUUID();assert.equal(pieceOf(camiseta+'--or').price,precio);
  for(const falsa of [camiseta+'--zz',camiseta+'--',camiseta+'--or--or','top:nada--or',rara+'--or','--or',null,7])assert.equal(pieceOf(falsa),null,String(falsa));
  await progress('guardar',dorada,{state:{v:1,owned:[camiseta,camiseta+'--or',camiseta+'--zz','top:nada--or']},delta:0});
  assert.deepEqual((await progress('inventario',dorada)).data.items,[{item:camiseta,source:'inicial'},{item:camiseta+'--or',source:'invitado'}]);
  const variasDoradas=randomUUID();for(const date of ['2026-11-17','2026-11-18'])await play(variasDoradas,date);
  await progress('guardar',variasDoradas,{state:{v:1,owned:[camiseta,camiseta+'--or']},delta:0});
  assert.deepEqual((await progress('inventario',variasDoradas)).data.items.map(one=>one.source),['inicial','inicial'],'Caben por su precio');
  // Declararlo todo da, como mucho, lo que cabe en los cofres que pudo abrir; y nada de cofres caros ni de mala suerte acumulada.
  const avaro=randomUUID();
  r=await progress('guardar',avaro,{state:{v:1,xp:44000,owned:dear.slice(0,30),chests:{faraday:2,tormenta:2,dinamo:2,iman:2},pity:10,stats:{chests:500}},delta:999999});
  assert.equal(r.data.coins,FIRST.coins+FIRST.lot);assert.equal(r.data.saved.pieces,FIRST.perChest);
  // Decir que además ha acabado la guía suma sus premios, pero no otro lote de faradios por su cofre.
  const {GUIDE}=await import('../lib/guia.mjs'),guia=randomUUID();
  assert.equal((await progress('guardar',guia,{state:{v:1,guia:{paid:Object.keys(GUIDE),chest:true},stats:{chests:500}},delta:999999})).data.coins,FIRST.coins+FIRST.lot+Object.values(GUIDE).reduce((a,b)=>a+b,0));assert.equal(r.data.saved.level,1);
  assert.deepEqual(r.data.saved.out,{coins:999999-FIRST.coins-FIRST.lot,levels:levelOf(44000)-1,pieces:30-FIRST.perChest,chests:8});
  s=await state(avaro);assert.equal(Object.values(s.chests).reduce((a,b)=>a+b,0),0,'Un cofre Faraday pide un mes de retos');
  assert.ok((await progress('inventario',avaro)).data.items.every(one=>one.source==='invitado'));
  assert.equal((await store.community.stats(hash(avaro))).stats.pity,1);
  // Una pieza que no sale en ningún cofre y no cabe por precio no se acepta. Hoy no hay ninguna: se aparta una para probarlo.
  const ajena='costume:ironman',copia=randomUUID();NOT_DRAWN.add(ajena);r=await progress('guardar',copia,{state:{v:1,owned:[ajena]},delta:0});assert.deepEqual(r.data.saved,{coins:0,level:1,pieces:0,out:{pieces:1}});assert.deepEqual(await items(copia),[]);NOT_DRAWN.delete(ajena);
  // Cinco piezas fijas de la misma rareza tampoco se funden.
  const cinco=randomUUID();for(const date of ['2026-11-17','2026-11-18'])await play(cinco,date);
  await progress('guardar',cinco,{state:{v:1,owned:claves('epica',700,9999).slice(0,7)},delta:0});
  const fijas=(await progress('inventario',cinco)).data.items.filter(one=>one.source==='invitado').map(one=>one.item);assert.ok(fijas.length>=5);
  assert.equal((await progress('fundir',cinco,{items:fijas.slice(0,5)})).data.code,'fija');assert.equal((await items(cinco)).length,7);

  // Lo jugado sin cuenta vale lo mismo que con ella: dos jugadores con los mismos duelos y las mismas respuestas, uno con cuenta
  // desde el principio y otro que la crea al final, acaban con el mismo nivel y los mismos faradios.
  const antes=randomUUID(),siempre=randomUUID(),archivo=getDay('2026-11-10',{persist:false}).questions,duelos=[];
  const duelo=(uuid,result,bot,n)=>({id:randomUUID(),code:'C'+uuid.slice(0,6)+n,status:'finished',size:2,createdAt:clock+n,seenAt:clock+n,questions:[],rounds:[{},{},{}],reason:'ko',
    players:[{hash:hash(uuid)},{hash:bot?'bot':hash(randomUUID()),bot}],winner:result==='win'?0:result==='draw'?'draw':1});
  await progress('guardar',siempre,{state:{v:1},delta:100});
  for(const uuid of [antes,siempre]){
    for(const [n,[result,bot]] of [['win',false],['loss',false],['win',true],['draw',false],['win',true]].entries()){const one=duelo(uuid,result,bot,n);await store.duels.create(one);duelos.push([uuid,one.id]);if(uuid===siempre)await progress('premio',uuid,{duel:one.id})}
    for(const question of archivo)await post('answers',{question:question.id,player:uuid,guess:question.answer},uuid===siempre?uuid:null);
    if(uuid===siempre)await progress('premio',uuid,{day:'2026-11-10'});
  }
  for(const mission of (await state(siempre)).missions)if(mission.done&&!mission.claimed)await progress('mision',siempre,{id:mission.id});
  const con=await state(siempre),total=await coinsOf(siempre);assert.ok(con.level>=3&&total>250,JSON.stringify([con.level,total]));
  clock+=60000;
  // Su navegador ya había recogido las mismas misiones: no se le vuelven a ofrecer ni se le quitan del saldo que trae.
  const hoy=madridDate(new Date(clock)),recogidas=(key,scope)=>{const list=con.missions.filter(one=>one.scope===scope);return {key,ids:list.map(one=>one.id),claimed:list.filter(one=>one.claimed).map(one=>one.id)}};
  r=await progress('guardar',antes,{state:{v:1,xp:con.xp,chests:{chispa:con.chests.chispa+1},missions:{day:recogidas(hoy,'day'),week:recogidas(mondayOf(hoy),'week')}},delta:total});
  assert.deepEqual(r.data,{coins:total,saved:{coins:total,level:con.level,pieces:0}},'Se conserva todo');
  s=await state(antes);assert.equal(s.xp,con.xp);assert.equal(s.chests.chispa,con.chests.chispa+1);
  // Y no se cobra otra vez.
  for(const [uuid,id] of duelos)if(uuid===antes)assert.equal((await progress('premio',antes,{duel:id})).data.code,'anterior');
  assert.equal(await coinsOf(antes),total);
  // La web manda otra vez las respuestas de un día al volver a abrirlo, y el premio se puede pedir a mano: lo de antes de la
  // cuenta ya se contó y no suma nada, tampoco para las misiones. Pasa igual con más días de los que recuerda `seen`.
  const repite=randomUUID(),dias=Array.from({length:60},(_,i)=>new Date(clock-(i+3)*86400000).toISOString().slice(0,10)).filter(date=>getDay(date,{persist:false}));
  const responde=async(date,cuenta,hasta=3)=>{for(const question of getDay(date,{persist:false}).questions.slice(0,hasta))assert.equal((await post('answers',{question:question.id,player:repite,guess:question.answer},cuenta?repite:null)).status,200)};
  for(const date of dias.slice(1))await responde(date);await responde(dias[0],false,2);await responde('2026-11-18');
  await progress('guardar',repite,{state:{v:1,xp:99999},delta:99999});
  const quieto=await state(repite),suma=await coinsOf(repite);assert.ok(dias.length>=50&&quieto.xp>=15*(dias.length-1),String(quieto.xp));
  for(const date of [...dias.slice(1),'2026-11-18']){await responde(date,true);assert.equal((await progress('premio',repite,{day:date})).data.code,'anterior')}
  await responde(dias[0],true,2);s=await state(repite);
  assert.deepEqual([s.xp,s.charge,s.chests,s.missions],[quieto.xp,quieto.charge,quieto.chests,quieto.missions]);assert.equal(await coinsOf(repite),suma);
  // El día que quedó a medias se termina con cuenta: se pagan la respuesta que faltaba y la jornada.
  await responde(dias[0],true);assert.equal((await progress('premio',repite,{day:dias[0]})).data.reason,'archivo');assert.equal((await state(repite)).xp,quieto.xp+5+10);

  // Un duelo se paga según cuándo termina, no según cuándo se creó la sala: quien recibe una invitación, crea la cuenta y luego
  // acepta cobra su primer duelo. También quien lo tenía a medias al crearla.
  const amigo=randomUUID(),otra=randomUUID(),reta=player=>post('duelo',{action:'crear',player,name:'Ana'}),entra=async code=>(await post('duelo',{action:'unirse',code,player:amigo,name:'Beto'},amigo)).data.id;
  const sala=(await reta(otra)).data,medias=await entra((await reta(randomUUID())).data.code);clock+=60000;
  await progress('guardar',amigo,{state:{v:1},delta:100});clock+=5000;assert.equal(await entra(sala.code),sala.id);clock+=30000;
  await post('duelo',{action:'salir',id:sala.id,player:otra});r=await progress('premio',amigo,{duel:sala.id});
  assert.equal(r.data.amount,15,JSON.stringify(r.data));assert.equal(r.data.xp,160);assert.equal(r.data.level,2);
  await post('duelo',{action:'salir',id:medias,player:amigo});assert.equal((await progress('premio',amigo,{duel:medias})).data.reason,'duelos');

  // Decir más de lo que se ganó no sirve.
  const exagera=randomUUID(),suyo=duelo(exagera,'win',false,9);await store.duels.create(suyo);
  r=await progress('guardar',exagera,{state:{v:1,xp:9000,stats:{chests:0}},delta:9000});
  s=await state(exagera);assert.ok(s.xp>=180&&s.xp<=230,String(s.xp));assert.equal(s.level,2);assert.ok(r.data.coins<=100+15+30+25+15,String(r.data.coins));

  // El apodo viaja con la cuenta, limpio.
  const apodo=async nick=>{const uuid=randomUUID();await progress('guardar',uuid,{state:{v:1,nick},delta:0});return (await progress('leer',uuid)).data.state.nick};
  assert.equal(await apodo('  Eli   <Pérez> '),'Eli Pérez');assert.equal(await apodo('puta'),'****');assert.equal(await apodo('x'.repeat(40)),'x'.repeat(16));
  assert.equal(await apodo({a:1}),undefined);assert.equal(await apodo('  '),undefined);

  console.log('cierre: OK');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
