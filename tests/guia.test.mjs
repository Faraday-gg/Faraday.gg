// Prueba la guía con recompensas (decisión 0150): lo que paga el servidor (una vez por capítulo, el cofre final una vez, lo
// cobrado sin cuenta ni se pierde ni se repite), que las cifras son las del navegador, y las reglas de cuándo sale sola
// (dist/guia.js, `decide`). Cuenta falsa; sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {FIRST} from '../lib/comunidad.mjs';
import {GUIDE,GUIDE_CHEST} from '../lib/guia.mjs';

// ---------- Las cifras y los capítulos del navegador son los del servidor.
const page={};page.window=page;vm.createContext(page);
vm.runInContext(fs.readFileSync(new URL('../dist/guia.js',import.meta.url),'utf8'),page);
const {CHAPTERS,PRIZES,CHEST,RULES,clean,decide,after,pendingOf,waiting,ticking,payer,collector}=page.Guia,plain=value=>JSON.parse(JSON.stringify(value)),IDS=Object.keys(GUIDE);
assert.deepEqual(plain(PRIZES),GUIDE,'Los premios de dist/guia.js ya no coinciden con lib/guia.mjs');
assert.equal(CHEST,GUIDE_CHEST);
assert.deepEqual(plain(CHAPTERS.map(one=>one.id)),IDS);
for(const chapter of CHAPTERS){
  assert.ok(chapter.steps.length>=1&&chapter.steps.length<=4,chapter.id+': de 1 a 4 avisos');
  for(const step of chapter.steps)assert.ok(step.text.length<=(step.art?66:84),`${chapter.id}: «${step.text}» no cabe en dos líneas`);
}

// ---------- Cuándo sale sola.
{
  const T=1e12,day='2026-12-26',base={ready:true,quiet:1500,place:'portada',paid:[],today:day,shown:0,last:0};
  const fresh=clean({kind:'nuevo',since:day}),told=(state,context={},now=T)=>{const out=decide(state,now,{...base,...context});return out&&plain(out)};
  const chapter=id=>({type:'chapter',id}),card=name=>({type:'card',card:name});
  // Jugador nuevo: la bienvenida, cuando la portada lleva un segundo quieta. Con una invitación, espera.
  assert.deepEqual(told(fresh),chapter('bienvenida'));
  assert.equal(told(fresh,{quiet:900}),null);
  assert.equal(told(fresh,{invited:true}),null);
  for(const place of ['amigos','duelos','armario'])assert.equal(told(after.shown(fresh,'bienvenida'),{place,invited:true}),null,'La pantalla abierta por una invitación no se tapa');
  assert.equal(told(fresh,{ready:false}),null,'Sin saber si hay cuenta no sale nada');
  // Nunca con una ronda o un reloj en marcha, algo encima, escribiendo o con la pestaña oculta. Tampoco lo que se acaba de tocar.
  for(const block of ['round','over','typing','hidden'])for(const extra of [{},{wants:'reto'},{place:'armario'}])assert.equal(told(fresh,{...extra,[block]:true}),null,block);
  assert.equal(told(fresh,{place:null}),null,'En un sitio desconocido (una partida) no sale');
  // Cada sección, su capítulo, una sola vez; el mercado tiene su propia bienvenida.
  const seen=after.shown(fresh,'bienvenida');
  for(const place of ['armario','misiones','duelos','amigos']){
    assert.deepEqual(told(seen,{place}),chapter(place));
    assert.equal(told(after.shown(seen,place),{place}),null,'La segunda vez ya no');
    assert.equal(told(seen,{place,paid:[place]}),null,'Lo cobrado no vuelve a salir');
  }
  assert.equal(told(seen,{place:'mercado'}),null);
  // En una sección sale nada más entrar o no sale: si ya ha tocado algo o ha pasado un momento, le cortaría lo que hace.
  for(const place of ['armario','misiones','duelos','amigos']){
    assert.deepEqual(told(seen,{place,quiet:RULES.enter,entered:RULES.enter}),chapter(place),'Enseguida, sin esperar el segundo de la portada');
    assert.equal(told(seen,{place,quiet:RULES.enter-50,entered:100}),null,'Mientras entra la pantalla, no');
    assert.equal(told(seen,{place,entered:400,touched:true}),null,'Con un toque dentro, no');
    assert.equal(told(seen,{place,entered:RULES.late+1}),null,'Pasado un momento, no');
  }
  assert.deepEqual(told(fresh,{entered:60000,touched:true}),chapter('bienvenida'),'La portada espera a que esté quieta');
  // Los juegos con reloj, antes de abrirlos: no hace falta que la pantalla esté quieta.
  assert.deepEqual(told(seen,{wants:'reto',quiet:0}),chapter('reto'));
  assert.deepEqual(told(seen,{wants:'juegos',quiet:0}),chapter('juegos'));
  // A quien ya ha jugado a ese juego no se le explica: su partida se abre sin más y el capítulo sigue contando como pendiente.
  for(const wants of ['reto','juegos'])assert.equal(told(seen,{wants,played:true}),null);
  assert.deepEqual(told(seen,{today:'2026-12-27',played:true}),card('vuelta'));
  // Topes: tres por visita y 30 segundos entre dos apariciones.
  assert.equal(told(seen,{place:'duelos',shown:3}),null);assert.ok(told(seen,{place:'duelos',shown:2}));
  assert.equal(told(seen,{place:'duelos',last:T-29000}),null);assert.ok(told(seen,{place:'duelos',last:T-30000}));
  // Lo que toca el jugador no espera a los topes: quien acaba la bienvenida y toca el reto ve antes su capítulo, con el reloj
  // aún sin correr. Si acaba de saltarse uno, no se le encadena otro.
  for(const wants of ['reto','juegos']){
    assert.deepEqual(told(seen,{wants,quiet:0,last:T-1000,shown:1}),chapter(wants));assert.deepEqual(told(seen,{wants,quiet:0,last:T-1000,shown:3}),chapter(wants));
    const jumped=after.skipped(seen,true);assert.equal(told(jumped,{wants,quiet:0,last:T-1000,shown:1}),null);
    assert.deepEqual(told(jumped,{wants,quiet:0,last:T-30000,shown:1}),chapter(wants));assert.equal(told(after.skipped(jumped,true),{wants}),null,'Dos saltos: silencio');
  }

  // Al volver otro día: una tarjeta, no la guía. A 1, 3, 7 y 14 días de la anterior, y después nunca.
  let state=seen,at=0;const date=n=>new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
  assert.equal(told(state),null,'El mismo día no');
  for(const gap of [1,3,7,14]){
    assert.equal(told(state,{today:date(at+gap-1)}),null,`Antes de ${gap} días no`);
    at+=gap;assert.deepEqual(told(state,{today:date(at)}),card('vuelta'));
    state=after.card(state,'vuelta',date(at));
    assert.equal(told(state,{today:date(at)}),null,'Una al día como mucho');
  }
  assert.equal(told(state,{today:date(at+400)}),null,'Después de la cuarta, nunca más');
  assert.equal(told(seen,{today:date(1),paid:IDS}),null,'Con todo cobrado no hay nada que recordar');
  assert.equal(told(seen,{today:date(1),place:'armario',paid:['armario']}),null,'La tarjeta solo sale en la portada');

  // Dos saltos seguidos: silencio. Terminar uno, o encenderla otra vez, vuelve a contar de cero.
  const once=after.skipped(fresh,true);assert.equal(once.auto,true);
  const twice=after.skipped(once,true);assert.equal(twice.auto,false);
  // Lo dice una vez, en la portada y nunca con un juego abierto o en marcha.
  for(const extra of [{place:'armario'},{place:null},{round:true},{over:true},{quiet:100},{wants:'reto'}])assert.equal(told(twice,extra),null);
  assert.deepEqual(told(twice),card('silencio'));
  const quiet=after.card(twice,'silencio',day);
  assert.equal(told(quiet),null);assert.equal(told(quiet,{today:date(30)}),null);
  assert.equal(told(after.turn(fresh,false)),null,'Quien la apaga a mano no recibe el aviso');
  assert.equal(after.skipped(after.finished(once),true).auto,true);
  assert.equal(after.skipped(once,false).auto,true,'Cerrar uno abierto a mano no cuenta');
  const undone=after.turn(twice,true);assert.ok(told(undone));assert.equal(after.skipped(undone,true).auto,true);

  // Quien ya jugaba: solo la tarjeta «Nuevo», una vez.
  const old=clean({kind:'veterano',since:day});
  assert.deepEqual(told(old),card('nuevo'));
  for(const extra of [{place:'armario'},{wants:'reto'}])assert.equal(told(old,extra),null);
  const greeted=after.card(old,'nuevo',day);
  assert.equal(told(greeted),null);assert.equal(told(greeted,{today:date(30)}),null);
  // Entrar en una cuenta que ya había jugado, aunque aquí se empezara de nuevo: no se le trata como nuevo.
  assert.equal(after.entered(fresh,{xp:900,paid:[]}).kind,'veterano');assert.equal(after.entered(fresh,{days:4}).kind,'veterano');
  assert.equal(after.entered(fresh,{xp:900,paid:['reto']}).kind,'nuevo','Si ya cobró capítulos, conoce la guía');
  assert.equal(after.entered(fresh,{}).kind,'nuevo');
  // Cerrar sesión y volver a entrar en el mismo navegador, con la guía ya empezada, no convierte a nadie en veterano.
  for(const started of [after.shown(fresh,'bienvenida'),after.skipped(fresh,true),after.begun(fresh)])assert.equal(after.entered(clean(plain(started)),{xp:45,days:1,paid:[]}).kind,'nuevo');

  // El reloj de la guía solo anda mientras pueda salir algo solo.
  const alive=(state,context={})=>waiting(state,{paid:[],today:day,shown:0,...context}),places=['bienvenida','armario','misiones','duelos','amigos'];
  assert.equal(alive(fresh),true);assert.equal(alive(fresh,{paid:IDS}),false,'Completa');assert.equal(alive(after.turn(fresh,false)),false,'Apagada');
  assert.equal(alive(twice),true);assert.equal(alive(quiet),false);
  assert.equal(alive(old),true);assert.equal(alive(greeted),false);
  assert.equal(alive(clean({...plain(fresh),seen:places})),false);assert.equal(alive(clean({...plain(fresh),seen:places}),{today:date(1)}),true);
  assert.equal(alive(clean({...plain(fresh),seen:['bienvenida']}),{shown:3}),false);

  // Una cuenta atrás viva bloquea; una pausa abandonada hace días o un plazo vencido, no.
  assert.equal(ticking({a:{end:T+1,total:90000}},T),true);assert.equal(ticking({a:{end:T-1,total:90000}},T),false);
  const pause=(ago,held=0)=>ticking({a:{since:T-ago,left:30000,held,end:T-ago+30000,total:90000}},T);
  assert.equal(pause(1000),true);assert.equal(pause(89000),true);assert.equal(pause(91000),false);assert.equal(pause(5*86400000),false);
  assert.equal(pause(40000,50000),false,'El margen de pausa ya gastado cuenta');
  for(const bad of [null,[],{a:null},{a:5},{a:{}}])assert.equal(ticking(bad,T),false);
  // Un estado estropeado no rompe nada.
  for(const bad of [null,7,'x',[],{seen:3,due:{},nudges:-1,since:'ayer'}])assert.equal(told(clean(bad)),null);
  assert.equal(pendingOf([]).length,IDS.length);assert.deepEqual(plain(RULES.gaps),[1,3,7,14]);
}

// ---------- Los cobros en el navegador.
{
  // Con cuenta sin enlazar no se paga en este navegador: se perdería al recargar.
  assert.equal(payer({linked:true,account:true,owner:'x'}),'servidor');assert.equal(payer({linked:false,account:false}),'navegador');
  assert.equal(payer({linked:false,account:true}),'luego');assert.equal(payer({linked:false,account:false,owner:'x'}),'luego');
  let state=clean({kind:'nuevo'}),online=true;const paid=[],shown=[],gates=[];
  const till=collector({read:()=>state,write:next=>{state=next},done:(result,job)=>shown.push(job.id),
    pay:id=>new Promise(done=>gates.push(()=>{if(online)paid.push(id);done(online?{amount:30}:null)}))}),turn=()=>new Promise(done=>setTimeout(done));
  // Terminar otro capítulo mientras se cobra uno: queda apuntado al momento y se cobra después, una vez cada uno.
  const first=till.add('reto');till.add('juegos');till.add('juegos');till.add('reto');
  assert.deepEqual(plain(state.due),['reto','juegos']);assert.equal(gates.length,1,'De uno en uno');
  gates.shift()();await turn();assert.deepEqual(plain(state.due),['juegos']);gates.shift()();await first;
  assert.deepEqual(paid,['reto','juegos']);assert.deepEqual(shown,['reto','juegos']);assert.deepEqual(plain(state.due),[]);assert.equal(till.busy(),false);
  // Si no se puede cobrar, todo sigue pendiente y se cobra al volver a intentarlo.
  online=false;const failing=till.add('armario');till.add('duelos');gates.shift()();await failing;
  assert.deepEqual(plain(state.due),['armario','duelos']);assert.equal(till.busy(),false);assert.equal(gates.length,0);
  online=true;const again=till.add('armario');till.add('duelos');gates.shift()();await turn();gates.shift()();await again;
  assert.deepEqual(plain(state.due),[]);assert.deepEqual(paid,['reto','juegos','armario','duelos']);
}

// ---------- Lo que paga el servidor.
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-guia-'));
const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const store=fileStore(path.join(directory,'answers.json'));
let days=0;
const api=createApi({playedDays:async()=>days,store,persistDays:false,now:()=>Date.parse('2026-12-26T09:00:00Z'),auth,log:()=>{}});
async function progress(action,player,extra={}){
  const headers={'Content-Type':'application/json'};if(player)headers.cookie='faraday_sesion='+player;
  const response=await api.handle(new Request('http://casi.test/api/progreso',{method:'POST',headers,body:JSON.stringify({action,...extra})}));
  return {status:response.status,data:await response.json()};
}
const total=IDS.reduce((sum,id)=>sum+GUIDE[id],0);
const sumMoves=async player=>(await progress('movimientos',player)).data.moves.reduce((sum,move)=>sum+move.amount,0);
try{
  assert.equal((await progress('guia',null,{id:'reto'})).status,401,'Sin cuenta paga el navegador');
  const ana=randomUUID();
  await progress('guardar',ana,{state:{v:1,xp:0,chests:{chispa:1}},delta:100});
  let r=await progress('estado',ana);
  assert.deepEqual(r.data.guide,{paid:[],chest:false});const chests=r.data.chests;

  // Paga una vez y lo apunta en el libro. Repetir no paga.
  r=await progress('guia',ana,{id:'bienvenida'});
  assert.equal(r.status,200);assert.equal(r.data.amount,GUIDE.bienvenida);assert.equal(r.data.coins,150);assert.deepEqual(r.data.guide,{paid:['bienvenida'],chest:false});
  r=await progress('guia',ana,{id:'bienvenida'});
  assert.equal(r.status,200);assert.equal(r.data.amount,0);assert.equal(r.data.coins,150);
  const [move]=(await progress('movimientos',ana)).data.moves;assert.deepEqual([move.reason,move.ref,move.source],['guia','bienvenida','servidor']);
  // Un capítulo desconocido se rechaza.
  for(const id of ['nada','toString','__proto__','',null,7,['reto'],undefined])assert.equal((await progress('guia',ana,{id})).status,400,String(id));
  // Dos a la vez: se paga una.
  const both=await Promise.all([1,2].map(()=>progress('guia',ana,{id:'reto'})));
  assert.equal(both.reduce((sum,one)=>sum+one.data.amount,0),GUIDE.reto);

  // Al completarla, el cofre final, una sola vez. No pasa por el tope diario ni lo gasta.
  let given=0;
  for(const id of IDS.slice(2)){r=await progress('guia',ana,{id});assert.equal(r.data.amount,GUIDE[id]);if(r.data.chest)given++}
  assert.equal(r.data.chest,GUIDE_CHEST);assert.equal(given,1);assert.equal(r.data.chests[GUIDE_CHEST],(chests[GUIDE_CHEST]||0)+1);
  assert.equal(r.data.coins,100+total);assert.deepEqual(r.data.guide,{paid:IDS,chest:true});
  for(const id of IDS){r=await progress('guia',ana,{id});assert.equal(r.data.amount,0);assert.equal(r.data.chest,undefined)}
  assert.equal(r.data.chests[GUIDE_CHEST],(chests[GUIDE_CHEST]||0)+1);
  assert.equal(await sumMoves(ana),100+total,'Los apuntes suman el saldo');

  // Quien crea la cuenta después: lo cobrado sin ella se conserva y no se paga otra vez.
  const eva=randomUUID(),half=['bienvenida','reto','armario'],worth=half.reduce((sum,id)=>sum+GUIDE[id],0);
  r=await progress('guardar',eva,{state:{v:1,xp:0,guia:{paid:half,chest:false}},delta:FIRST.coins+worth});
  assert.equal(r.data.coins,FIRST.coins+worth,'El tope de la primera subida deja pasar lo de la guía');
  assert.deepEqual((await progress('estado',eva)).data.guide,{paid:half,chest:false});
  for(const id of half)assert.equal((await progress('guia',eva,{id})).data.amount,0);
  assert.equal((await progress('guia',eva,{id:'duelos'})).data.amount,GUIDE.duelos);
  // Con la guía entera, su cofre cabe además de los otros y no se da otro.
  const leo=randomUUID();
  r=await progress('guardar',leo,{state:{v:1,xp:0,chests:{chispa:2,rayo:1},guia:{paid:IDS,chest:true}},delta:FIRST.coins+total});
  assert.equal(r.data.coins,FIRST.coins+total);
  r=await progress('estado',leo);assert.equal(r.data.chests.chispa,2);assert.equal(r.data.chests.rayo,1);
  r=await progress('guia',leo,{id:'reto'});assert.equal(r.data.amount,0);assert.equal(r.data.chest,undefined);assert.equal(r.data.chests.rayo,1);

  // Declarar de más no da nada: capítulos inventados o repetidos no cuentan y el total no pasa del de la guía.
  const mal=randomUUID();
  r=await progress('guardar',mal,{state:{v:1,guia:{paid:['nada','reto','reto','reto',5]}},delta:99999});
  assert.equal(r.data.coins,FIRST.coins+GUIDE.reto);
  // Después de la primera subida, declararla no cambia nada.
  r=await progress('guardar',mal,{state:{v:1,guia:{paid:IDS}},delta:5000});assert.equal(r.data.coins,FIRST.coins+GUIDE.reto);
  assert.deepEqual((await progress('estado',mal)).data.guide.paid,['reto']);
  // Borrar lo declarado con otra subida antes de pedir el estado no hace que se pague dos veces.
  const falsa=randomUUID();
  r=await progress('guardar',falsa,{state:{v:1,guia:{paid:IDS,chest:true}},delta:FIRST.coins+total});assert.equal(r.data.coins,FIRST.coins+total);
  await progress('guardar',falsa,{state:{v:1},delta:0});
  for(const id of IDS){r=await progress('guia',falsa,{id});assert.equal(r.data.amount,0);assert.equal(r.data.chest,undefined)}
  assert.equal(r.data.coins,FIRST.coins+total,'620 en vez de 360');assert.ok((r.data.chests.rayo||0)<=1);
  assert.equal(await sumMoves(falsa),FIRST.coins+total);
  // Tampoco si llega todo a la vez.
  for(let i=0;i<8;i++){
    const junta=randomUUID();
    await Promise.all([progress('guardar',junta,{state:{v:1,guia:{paid:IDS}},delta:360}),progress('guardar',junta,{state:{v:1},delta:360}),progress('estado',junta),...IDS.map(id=>progress('guia',junta,{id}))]);
    let gifts=0;for(const id of IDS){r=await progress('guia',junta,{id});gifts=r.data.chests.rayo||0}
    assert.ok(r.data.coins<=FIRST.coins+total,'A la vez: '+r.data.coins);assert.ok(gifts<=1);
  }
  // Las piezas que se aceptan se cuentan con el saldo que trajo, no con el que le queda al comprar después. Las que no caben
  // y se quedan fijas no cuentan: no se convierten en faradios (decisión 0154).
  const {PIECES}=await import('../lib/catalogo.mjs'),priced=[...PIECES].filter(([,piece])=>piece.price===50).map(([key])=>key);
  assert.ok(priced.length>=17);
  const carga=randomUUID(),worthOf=async player=>(await progress('inventario',player)).data.items.filter(one=>one.source!=='invitado').reduce((sum,one)=>sum+PIECES.get(one.item).price,0);
  await progress('guardar',carga,{state:{v:1,owned:priced.slice(0,11),guia:{paid:IDS}},delta:5000});
  let bought=0;for(const item of priced.slice(11,17))if((await progress('comprar',carga,{item})).status===200)bought+=50;
  r=await progress('estado',carga);const purse=(await progress('guia',carga,{id:'reto'})).data.coins;
  assert.equal(bought,300);assert.equal(purse+await worthOf(carga),FIRST.coins+total+FIRST.pieces);
  // Quien sí los gastó en piezas las conserva.
  const gasta=randomUUID();
  await progress('guardar',gasta,{state:{v:1,owned:priced.slice(0,11),guia:{paid:IDS}},delta:60});
  assert.equal(await worthOf(gasta),550);assert.equal((await progress('guia',gasta,{id:'reto'})).data.coins,60);
  // Quien ya tenía cuenta antes de existir la guía la empieza de cero.
  const luis=randomUUID();days=50;
  await progress('guardar',luis,{state:{v:1,xp:900},delta:400});
  assert.deepEqual((await progress('estado',luis)).data.guide,{paid:[],chest:false});
  assert.equal((await progress('guia',luis,{id:'bienvenida'})).data.coins,450);
  console.log('guia: OK');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
