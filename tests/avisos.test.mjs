// Avisos de la app (dist/avisos.js): qué avisos se programan, con qué frase y a qué hora, y lo que hacen la pantalla del menú y
// la invitación. Reloj y teléfono de mentira; sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const código=fs.readFileSync(new URL('../dist/avisos.js',import.meta.url),'utf8'),MADRID='Europe/Madrid',MÉXICO='America/Mexico_City';
const llano=dato=>JSON.parse(JSON.stringify(dato)),vuelta=()=>new Promise(listo=>setTimeout(listo,5));
const solo=(()=>{const ctx={};ctx.window=ctx;vm.runInNewContext(código,ctx);return ctx.Avisos})(); // Sin app: solo el planificador.
const {planificar,mediana,FRASES}=solo,H=60;
const plan=(ahora,resto={})=>llano(planificar({ahora:Date.parse(ahora),zona:MADRID,tipos:{reto:true,racha:true},...resto}));
const horas=lista=>lista.map(uno=>`${uno.dia} ${Math.floor(uno.min/60)}:${String(uno.min%60).padStart(2,'0')}`),días=lista=>lista.map(uno=>uno.dia);
const más=(dia,n)=>new Date(Date.parse(dia)+n*864e5).toISOString().slice(0,10),hora=(ms,zona)=>new Intl.DateTimeFormat('es-ES',{timeZone:zona,hour:'2-digit',minute:'2-digit'}).format(ms);
assert.equal(solo.push,false);assert.equal(solo.encender,undefined,'En la web no programa nada');

// ---------- El calendario de avisos ----------
{
  // 21 días sin entrar: hoy si falta el reto, los 7 siguientes, el 10, el 14 y el 21. Y se acaba.
  const uno=plan('2027-01-13T10:00:00+01:00');
  assert.deepEqual(días(uno),[0,1,2,3,4,5,6,7,10,14,21].map(n=>más('2027-01-13',n)));assert.ok(uno.every(uno=>uno.min===20*H));
  assert.equal(new Set(uno.map(uno=>uno.id)).size,11);assert.deepEqual(plan('2027-01-13T10:00:00+01:00',{tipos:{}}),[],'Todo apagado, nada');
  // Ya jugado, justo antes del aviso, o el aviso ya ha sonado.
  const falta=plan('2027-01-13T19:59:00+01:00'),jugado=plan('2027-01-13T19:59:30+01:00',{juego:{jugados:['2027-01-13'],ultima:'2027-01-13'}});
  assert.equal(falta[0].dia,'2027-01-13');assert.equal(jugado[0].dia,'2027-01-14');
  assert.equal(plan('2027-01-13T19:59:30+01:00',{juego:{jugados:['2027-01-13']}})[0].dia,'2027-01-14','También si lo jugó en la web');
  assert.equal(plan('2027-01-13T20:30:00+01:00',{min:22*H,manual:true,historial:[{dia:'2027-01-13',tipo:'reto',frase:0}]})[0].dia,'2027-01-14','Uno al día, aunque se cambie la hora');
}
{
  // Silencio de 21:00 a 9:00, salvo la hora elegida a mano.
  assert.equal(plan('2027-01-13T10:00:00+01:00',{min:23*H,manual:true})[0].min,23*H);assert.equal(plan('2027-01-13T10:00:00+01:00',{min:23*H})[0].min,20*H+30);
  assert.equal(plan('2027-01-13T06:00:00+01:00',{min:7*H})[0].min,9*H);assert.equal(plan('2027-01-13T10:00:00+01:00',{min:10})[0].min,20*H+30);
  // Medianoche: a las 0:10 ya es otro día, con otro reto; el de las 0:00 en punto que ya pasó no vuelve.
  const tarde=plan('2027-01-13T23:59:00+01:00',{min:0,manual:true,juego:{jugados:['2027-01-13'],ultima:'2027-01-13'}});assert.deepEqual(horas(tarde)[0],'2027-01-14 0:00');
  assert.equal(plan('2027-01-14T00:00:00+01:00',{min:0,manual:true})[0].dia,'2027-01-15');assert.equal(plan('2027-01-14T00:10:00+01:00',{juego:{jugados:['2027-01-13'],ultima:'2027-01-13'}})[0].dia,'2027-01-14');
}
{
  // Los cambios de hora de marzo y octubre no mueven el aviso.
  for(const [ahora,cambio,antes,después] of [['2027-03-26T10:00:00+01:00','2027-03-28','19:00','18:00'],['2027-10-29T10:00:00+02:00','2027-10-31','18:00','19:00']]){
    const uno=plan(ahora);for(const {cuando} of uno)assert.equal(hora(cuando,MADRID),'20:00');
    for(const {dia,cuando} of uno)assert.equal(hora(cuando,'UTC'),dia<cambio?antes:después,dia);
  }
  // Al adelantar el reloj falta una hora. El calendario nativo debe recibir la hora que sí existe.
  const raro=plan('2027-03-27T10:00:00+01:00',{min:2*H+30,manual:true}).find(uno=>uno.dia==='2027-03-28');
  assert.equal(hora(raro.cuando,MADRID),'03:30');assert.equal(raro.min,210);
  const doble=plan('2027-10-31T02:45:00+02:00',{min:150,manual:true});
  assert.equal(doble[0].dia,'2027-11-01','La primera de las dos 2:30 ya pasó');
}
{
  // Racha: desde 3 días, en el hueco del reto y solo el día que la puede salvar.
  const con=count=>plan('2027-01-13T10:00:00+01:00',{juego:{racha:{count,last:'2027-01-12'}}});
  assert.deepEqual(con(2).map(uno=>uno.tipo),Array(11).fill('reto'));assert.deepEqual(con(3).map(uno=>uno.tipo),['racha',...Array(10).fill('reto')]);
  assert.match(con(3)[0].titulo+con(3)[0].texto,/\b3 días/);assert.equal(días(con(3)).length,new Set(días(con(3))).size);
  assert.equal(plan('2027-01-13T10:00:00+01:00',{juego:{jugados:['2027-01-13'],ultima:'2027-01-13',racha:{count:4,last:'2027-01-13'}}})[0].tipo,'racha','Hoy jugado: mañana es cuando peligra');
  assert.ok(plan('2027-01-13T10:00:00+01:00',{juego:{racha:{count:9,last:'2027-01-11'}}}).every(uno=>uno.tipo==='reto'),'Perdida no se menciona');
  assert.equal(plan('2027-01-13T10:00:00+01:00',{min:23*H,manual:true,juego:{racha:{count:3,last:'2027-01-12'}}})[0].min,23*H);
}
{
  // De viaje en México: el reloj es el de allí y los días del reto, los de Madrid (cambian a las 17:00 de allí).
  const allí=(ahora,juego)=>plan(ahora,{zona:MÉXICO,juego}),libre=allí('2027-01-13T10:00:00-06:00',{});for(const {cuando} of libre)assert.equal(hora(cuando,MÉXICO),'20:00');
  // Jugó por la mañana: esa tarde ya hay otro reto, pero hoy ya ha jugado. La racha se salva antes de las 17:00 del día siguiente.
  const viaje=allí('2027-01-13T10:05:00-06:00',{jugados:['2027-01-13'],ultima:'2027-01-13',racha:{count:5,last:'2027-01-13'}});
  assert.deepEqual([horas(viaje)[0],viaje[0].tipo],['2027-01-14 15:00','racha']);
  // Jugó a las 19:00, que en Madrid ya es mañana: a las 20:00 no suena.
  assert.equal(allí('2027-01-13T19:00:00-06:00',{jugados:['2027-01-14']})[0].dia,'2027-01-14');
  const liga=llano(planificar({ahora:Date.parse('2027-01-14T10:00:00-06:00'),zona:MÉXICO,tipos:{liga:true},juego:{liga:true}}));assert.deepEqual(horas(liga),['2027-01-17 15:00','2027-01-24 15:00']);
  for(const [zona,cuándo] of [['Pacific/Honolulu','2027-01-17 11:00'],['America/New_York','2027-01-17 16:00'],['Asia/Tokyo','2027-01-17 18:00'],['Pacific/Auckland','2027-01-17 18:00']])assert.deepEqual(horas(llano(planificar({ahora:Date.parse('2027-01-14T12:00:00Z'),zona,tipos:{liga:true},juego:{liga:true}}))).filter(uno=>uno<'2027-01-20'),[cuándo],zona);
}
{
  // Liga: el domingo a las 18:00, en vez del reto. Premio: al día siguiente, una vez. Ascensión: tres partidas en 14 días.
  const todo={reto:true,racha:true,liga:true,premio:true,ascension:true},base='2027-01-14T10:00:00+01:00';
  const liga=plan(base,{tipos:todo,juego:{liga:true}}),domingos=liga.filter(uno=>uno.tipo==='liga');assert.deepEqual(horas(domingos),['2027-01-17 18:00','2027-01-24 18:00']);
  assert.match(domingos[0].titulo+domingos[0].texto,/el domingo a medianoche/);assert.ok(plan(base,{tipos:todo}).every(uno=>uno.tipo==='reto'),'Sin liga no hay cierre');
  assert.equal(plan('2027-01-16T10:00:00+01:00',{tipos:todo,juego:{liga:true,racha:{count:8,last:'2027-01-16'}}}).find(uno=>uno.dia==='2027-01-17').tipo,'racha');
  const premio=plan(base,{tipos:todo,juego:{cofre:{n:1,desde:'2027-01-14',avisado:false}}}).filter(uno=>uno.tipo==='premio');assert.deepEqual(horas(premio),['2027-01-15 18:00']);
  assert.ok(plan(base,{tipos:todo,juego:{cofre:{n:1,desde:'2027-01-10',avisado:true}}}).every(uno=>uno.tipo==='reto'));
  const asc=ascension=>plan(base,{tipos:{ascension:true},juego:{ascension}});assert.deepEqual(asc(['2027-01-12','2027-01-13']),[]);
  const tres=asc(['2027-01-11','2027-01-12','2027-01-13']);assert.deepEqual(horas(tres),['2027-01-14 18:00','2027-01-17 18:00','2027-01-21 18:00','2027-01-24 18:00'].slice(0,tres.length));assert.ok(tres.length>=2);
  assert.notEqual(asc(['2027-01-12','2027-01-13','2027-01-14'])[0].dia,'2027-01-14','Hoy ya ha subido');
  for(const {dia} of tres)assert.ok(tres.filter(otro=>otro.dia<=dia&&otro.dia>más(dia,-7)).length<=2);
}
{
  // Frases: seis o más por tipo y ninguna repetida en 7 días, ni dentro del plan ni jugando a diario durante dos meses.
  for(const [tipo,lista] of Object.entries(FRASES)){assert.ok(lista.length>=6,tipo);assert.equal(new Set(lista.map(uno=>uno[0])).size,lista.length);
    for(const una of lista)assert.doesNotMatch(una.join(' '),/te falta|te espera|no has jugado|vas a perder|última oportunidad|anuncio|\bPlus\b/i)}
  for(const racha of [false,true]){
    const historial=[];
    for(let n=0;n<60;n++){
      const dia=más('2027-02-01',n),[uno]=plan(dia+'T10:00:00Z',{historial,juego:racha?{racha:{count:3+n,last:más(dia,-1)}}:{}});
      assert.equal(uno.dia,dia);assert.equal(uno.tipo,racha?'racha':'reto');assert.ok(!historial.slice(-6).some(otro=>otro.frase===uno.frase),`${uno.tipo} ${dia}`);historial.push(uno);
    }
  }
  const largo=plan('2027-01-13T10:00:00+01:00');for(const a of largo)for(const b of largo)if(a!==b&&Math.abs(Date.parse(a.dia)-Date.parse(b.dia))<7*864e5)assert.notEqual(a.frase,b.frase);
  // La hora propuesta: la mediana, en cuartos y de día.
  assert.equal(mediana([]),20*H);assert.equal(mediana([13*H+7]),13*H);assert.equal(mediana([13*H,13*H+10,20*H]),13*H+15);assert.equal(mediana([23*H+50,10,20]),20*H+30);assert.equal(mediana([7*H]),9*H);
}

// ---------- El teléfono ----------
function nodo(){
  const hijos=new Map(),oyentes={};
  return {hidden:false,open:false,textContent:'',innerHTML:'',className:'',value:'',dataset:{},atributos:{},puestos:[],quitado:false,
    setAttribute(uno,valor){this.atributos[uno]=String(valor)},addEventListener(uno,hacer){(oyentes[uno]??=[]).push(hacer)},removeEventListener(uno,hacer){oyentes[uno]=(oyentes[uno]||[]).filter(otro=>otro!==hacer)},
    querySelector(busca){if(!hijos.has(busca))hijos.set(busca,nodo());return hijos.get(busca)},querySelectorAll:()=>[],append(...otros){this.puestos.push(...otros)},prepend(otro){this.puestos.unshift(otro)},
    remove(){this.quitado=true},showModal(){this.open=true},close(){this.open=false},focus(){},click(){this.clics=(this.clics||0)+1},emite:(uno,suceso)=>Promise.all((oyentes[uno]||[]).map(hacer=>hacer(suceso)))};
}
const clic=(busca,dataset={})=>({target:{closest:pedido=>pedido===busca?{dataset}:null}});
function abrir({ahora='2027-01-13T10:00:00+01:00',permiso='prompt',concede=true,almacén={},puestos=[],momentos=false,search=''}={}){
  const p={ahora:Date.parse(ahora),permiso,avisos:puestos,almacén,llamadas:[],respuestas:{},menú:nodo(),extra:nodo(),registrados:[],zona:MADRID,racha:0,documento:nodo(),botones:{},direcciones:[]};
  p.extra.querySelector=()=>p.extra.puestos.find(uno=>!uno.quitado)||null;
  const {documento}=p;Object.assign(documento,{body:nodo(),readyState:'complete',activeElement:null,createElement:()=>nodo(),getElementById:id=>id==='summary-extra'?p.extra:null,
    querySelector:busca=>p.botones[busca]??=nodo(),querySelectorAll:busca=>busca==='#menu-drawer .menu-list'?[p.menú]:[],dispatchEvent:uno=>documento.emite(uno.type,uno)});
  const Local={checkPermissions:async()=>({display:p.permiso}),requestPermissions:async()=>{p.llamadas.push('permiso');if(p.permiso==='prompt')p.permiso=concede?'granted':'denied';return {display:p.permiso}},
    getPending:async()=>({notifications:[...p.avisos]}),removeAllDeliveredNotifications:async()=>{},cancel:async({notifications})=>{p.llamadas.push('cancel');p.avisos=p.avisos.filter(({id})=>!notifications.some(uno=>uno.id===id))},
    schedule:async({notifications})=>{assert.ok(notifications.length);p.llamadas.push('schedule');p.avisos=[...p.avisos.filter(({id})=>!notifications.some(uno=>uno.id===id)),...notifications]}};
  const ctx={document:documento,Capacitor:{Plugins:{LocalNotifications:Local}},FaradayApp:{ios:true,vibrar(){},abrirWeb:url=>p.direcciones.push(url)},Progress:{streak:()=>p.racha,open:tab=>p.direcciones.push(tab)},
    localStorage:{getItem:uno=>almacén[uno]??null,setItem(uno,valor){almacén[uno]=String(valor)},removeItem(uno){delete almacén[uno]}},Date:class extends Date{constructor(...uno){super(...(uno.length?uno:[p.ahora]))}static now(){return p.ahora}},
    Intl:{DateTimeFormat:function(idioma,opciones){return idioma?new Intl.DateTimeFormat(idioma,opciones):{resolvedOptions:()=>({timeZone:p.zona})}}},CustomEvent:class{constructor(type,{detail}={}){Object.assign(this,{type,detail})}},
    getGuesses:({id})=>p.respuestas[id]||[],todayKey:'2027-01-13',activeDay:{id:'2027-01-13'},currentAccount:null,URLSearchParams,location:{search,pathname:'/',hash:''},history:{state:null,replaceState:(a,b,url)=>p.direcciones.push(url)},
    setTimeout:hacer=>{const vivo={sí:true};queueMicrotask(()=>vivo.sí&&hacer());return vivo},clearTimeout:vivo=>{if(vivo)vivo.sí=false},...(momentos&&{Momentos:{registrar:(...uno)=>p.registrados.push(uno)}})};
  ctx.window=ctx;vm.runInNewContext(código,ctx);p.ctx=ctx;p.Avisos=ctx.Avisos;p.guardado=()=>JSON.parse(almacén['faraday:avisos']||'null');
  p.emite=async(nombre,detail={})=>{documento.emite('faraday:'+nombre,{detail});await vuelta()};
  p.juega=async(dia='2027-01-13')=>{ctx.todayKey=dia;ctx.activeDay={id:dia};p.respuestas[dia]=[1,2,3];await p.emite('view',{view:'result',fresh:true,mode:'daily'})};
  p.resumen=async()=>{await p.emite('view',{view:'summary',mode:'daily'});return p.extra.puestos.filter(uno=>!uno.quitado)};
  p.horas=()=>p.avisos.map(({schedule:{on}})=>`${on.year}-${on.month}-${on.day} ${on.hour}:${on.minute}`);
  return p;
}
{
  // Recién instalada: ni permiso, ni avisos, ni nada guardado. Al encender, el plan; al jugar, fuera el de hoy.
  const p=abrir();await vuelta();assert.deepEqual([p.llamadas,p.almacén],[[],{}]);
  assert.equal(await p.Avisos.encender(['reto','racha']),true);assert.equal(p.avisos.length,11);assert.equal(p.horas()[0],'2027-1-13 20:0');
  assert.ok(p.avisos.every(uno=>uno.foreground===false&&uno.extra.tipo==='reto'&&uno.schedule.at===undefined&&uno.id>=100));
  p.ahora=Date.parse('2027-01-13T19:59:50+01:00');await p.juega();assert.equal(p.horas()[0],'2027-1-14 20:0');assert.equal(p.avisos.length,10);
  await p.Avisos.ponerHora(23*H);assert.equal(p.horas()[0],'2027-1-14 23:0','Hoy ya ha jugado');
  // De viaje: el aviso va por el reloj del teléfono, y al volver a la app el plan se rehace.
  p.zona=MÉXICO;p.ahora=Date.parse('2027-01-14T08:00:00-06:00');await p.emite('app',{activa:true});assert.equal(p.horas()[0],'2027-1-14 23:0');
  // Permiso retirado: se quitan, pero no se olvida lo encendido.
  p.permiso='denied';await p.emite('app',{activa:true});assert.equal(p.avisos.length,0);assert.deepEqual(p.guardado().tipos,{reto:true,racha:true});
  p.permiso='granted';await p.emite('app',{activa:true});assert.ok(p.avisos.length>=10);
  await p.Avisos.apagar(['reto','racha']);assert.equal(p.avisos.length,0);
}
{
  // 21 días sin entrar y vuelta: lo que ha sonado queda apuntado y el plan empieza de nuevo.
  const p=abrir({permiso:'granted'});await p.Avisos.encender(['reto']);p.ahora+=21*864e5+12*36e5;await p.emite('app',{activa:true});
  assert.equal(p.guardado().historial.length,11);assert.equal(p.avisos[0].schedule.on.day,4);assert.equal(p.avisos.length,10,'El de hoy ya ha sonado');
}
{
  // El recordatorio antiguo se conserva con su hora, sin preguntar y sin avisos dobles.
  const viejos=[1,2,3,4,5,6,7].map(id=>({id,extra:{hora:23,minuto:15}})),p=abrir({permiso:'granted',puestos:viejos,almacén:{'faraday:app:hora':'{"hora":23,"minuto":15}','faraday:app:recordatorio':'no'}});await vuelta();
  assert.ok(p.avisos.length&&p.avisos.every(({id})=>id>=100));assert.equal(p.horas()[0],'2027-1-13 23:15');assert.ok(!p.llamadas.includes('permiso'));assert.deepEqual(p.guardado().tipos,{reto:true,racha:true});
  assert.ok(!('faraday:app:hora' in p.almacén)&&!('faraday:app:recordatorio' in p.almacén));await p.juega();assert.equal((await p.resumen()).length,0,'No se le vuelve a invitar');
  const quitado=abrir({almacén:{'faraday:app:hora':'{"hora":9,"minuto":30}','faraday:app:recordatorio':'no'}});await vuelta();assert.deepEqual([quitado.guardado().tipos,quitado.guardado().min,quitado.guardado().invita.veces],[{},9*H+30,1]);
}
{
  // Cuenta: al salir se va lo suyo y queda lo del teléfono; al borrarla, todo.
  const almacén={'casi-casi:anonymous-player':'ana','casi-casi:progreso':JSON.stringify({streak:{count:6,last:'2027-01-12'},chests:{chispa:1}}),'casi-casi:ligas:mias':'["AAA"]'},p=abrir({permiso:'granted',almacén});p.ctx.currentAccount={};
  await p.Avisos.encender(['reto','racha','liga','premio']);assert.deepEqual([...new Set(p.avisos.map(uno=>uno.extra.tipo))].sort(),['liga','premio','racha','reto']);
  for(const uno of ['casi-casi:progreso','casi-casi:ligas:mias'])delete almacén[uno];almacén['casi-casi:anonymous-player']='nadie';p.ctx.currentAccount=null;await p.emite('cuenta',{account:null});
  assert.deepEqual([...new Set(p.avisos.map(uno=>uno.extra.tipo))],['reto']);assert.equal(JSON.parse(almacén['faraday:avisos:cuenta']).cofre,null);
  // Otra cuenta en el mismo teléfono no hereda la hora de la anterior; lo jugado sin cuenta, sí.
  almacén['faraday:avisos:cuenta']=JSON.stringify({de:'ana',con:true,horas:[{dia:'2027-01-12',min:600}]});almacén['casi-casi:anonymous-player']='luz';p.ctx.currentAccount={};await p.emite('cuenta',{account:{},available:true});assert.deepEqual(JSON.parse(almacén['faraday:avisos:cuenta']).horas,[]);
  almacén['faraday:avisos:cuenta']=JSON.stringify({de:'nadie',con:false,horas:[{dia:'2027-01-12',min:600}]});await p.emite('cuenta',{account:{},available:true});assert.equal(JSON.parse(almacén['faraday:avisos:cuenta']).horas.length,1);
  await p.Avisos.olvidar();assert.equal(p.avisos.length,0);assert.ok(!Object.keys(almacén).some(uno=>uno.startsWith('faraday:avisos')));
}
{
  // La invitación: el primer día, tras 7 retos más y a los 7 días de racha. Tres en total. Enseñarla no pide permiso.
  const p=abrir({ahora:'2027-01-13T17:07:00+01:00'});await p.juega();let [tarjeta]=await p.resumen();assert.match(tarjeta.innerHTML,/a las 17:00/);assert.deepEqual(p.llamadas,[]);
  assert.equal(p.guardado().invita.veces,1);await tarjeta.emite('click',clic('[data-aviso]',{aviso:'no'}));assert.equal((await p.resumen()).length,0,'Hoy no vuelve a salir');
  const vistas=[];for(let n=1;n<40;n++){const dia=más('2027-01-13',n);p.ahora=Date.parse(dia+'T17:07:00+01:00');p.racha=n>=20?n-13:0;await p.juega(dia);[tarjeta]=await p.resumen();if(tarjeta){vistas.push(n);await tarjeta.emite('click',clic('[data-aviso]',{aviso:'no'}))}}
  assert.deepEqual(vistas,[7,14]);
  const racha=abrir();for(let n=0;n<7;n++){const dia=más('2027-01-13',n);racha.ahora=Date.parse(dia+'T17:07:00+01:00');racha.racha=n+1;await racha.juega(dia);[tarjeta]=await racha.resumen();assert.equal(!!tarjeta,n===0||n===6,'día '+n);await tarjeta?.emite('click',clic('[data-aviso]',{aviso:'no'}))}
  // Sin contestar, sigue ahí al volver al resumen y no cuenta dos veces. «Avísame» enciende reto y racha.
  const q=abrir();await q.juega();[tarjeta]=await q.resumen();tarjeta.quitado=true;[tarjeta]=await q.resumen();assert.ok(tarjeta);assert.equal(q.guardado().invita.veces,1);
  await tarjeta.emite('click',clic('[data-aviso]',{aviso:'si'}));assert.deepEqual(q.guardado().tipos,{reto:true,racha:true});assert.equal(tarjeta.querySelector('h3').textContent,'Hecho');
  const no=abrir({concede:false});await no.juega();[tarjeta]=await no.resumen();await tarjeta.emite('click',clic('[data-aviso]',{aviso:'si'}));assert.match(tarjeta.querySelector('p').textContent,/Menú › Avisos/);assert.equal(no.avisos.length,0);
  const negado=abrir({permiso:'denied'});await negado.juega();assert.equal((await negado.resumen()).length,0);
  const archivo=abrir();await archivo.juega();archivo.ctx.activeDay={id:'2027-01-02'};assert.equal((await archivo.resumen()).length,0);
  // Con el gestor de momentos, espera su turno. Si no llega a verse, no gasta.
  const m=abrir({momentos:true}),[[nombre,suyo]]=m.registrados;assert.deepEqual([nombre,suyo.orden,suyo.familia],['avisos',1,'avisos']);await m.juega();assert.equal((await m.resumen()).length,0);
  assert.equal(suyo.puede({modo:'daily'}),true);assert.equal(suyo.puede({modo:'duel'}),false);assert.equal(await suyo.mostrar({modo:'daily'}),'visto');assert.equal(m.guardado().invita.veces,1);
  const oculta=abrir({momentos:true});let mirar;oculta.ctx.IntersectionObserver=class{constructor(hacer){mirar=hacer}observe(){}disconnect(){}};await oculta.juega();
  const dicho=oculta.registrados[0][1].mostrar({modo:'daily'});await vuelta();mirar([{isIntersecting:false}]);await oculta.emite('view',{view:'closed'});assert.equal(await dicho,'nada');assert.equal(oculta.guardado().invita.veces,0);
}
{
  // La pantalla del menú.
  const p=abrir(),[fila]=p.menú.puestos;await fila.emite('click',{});await vuelta();const d=p.ctx.document.body.puestos[0],ver=busca=>d.querySelector(busca);
  assert.equal(d.open,true);assert.equal(ver('.avisos-amigos').hidden,true,'Los de amigos, cuando existan');assert.equal(ver('.avisos-negado').hidden,true);assert.equal(ver('.avisos-todos').hidden,true);
  await d.emite('click',clic('[data-tipo]',{tipo:'reto'}));assert.equal(ver('.avisos-hora').hidden,false);assert.equal(ver('input').value,'20:00');assert.match(ver('.avisos-proximo').textContent,/hoy a las 20:00/);
  ver('input').value='22:45';await ver('input').emite('input',{});await vuelta();assert.equal(p.horas()[0],'2027-1-13 22:45');
  await d.emite('click',clic('[data-todos]'));assert.deepEqual([p.avisos.length,p.guardado().tipos],[0,{}]);
  p.Avisos.push=true;await p.Avisos.abrir();assert.equal(ver('.avisos-amigos').hidden,false);
  const no=abrir({concede:false});await no.Avisos.abrir();const n=no.ctx.document.body.puestos[0];await n.emite('click',clic('[data-tipo]',{tipo:'reto'}));assert.equal(n.querySelector('.avisos-negado').hidden,false);assert.deepEqual(no.guardado()?.tipos??{},{});
  await n.emite('click',clic('[data-ajustes]'));assert.deepEqual(no.direcciones,['app-settings:']);
}
{
  // Tocar un aviso abre su sitio.
  const p=abrir({search:'?aviso=liga&x=1'});await vuelta();assert.deepEqual(p.direcciones,['/?x=1']);assert.equal(p.botones['[data-open-league]'].clics,1);
  p.Avisos.ir('ascension');assert.equal(p.botones['[data-open-ascension]'].clics,1);p.Avisos.ir('premio');assert.equal(p.direcciones.at(-1),'cofres');
}
{
  // Si no se pueden cancelar los avisos del iPhone, no se confirma el apagado al jugador.
  const p=abrir({permiso:'granted'});await p.Avisos.encender(['reto']);await p.Avisos.abrir();
  const dialog=p.documento.body.puestos[0];p.ctx.Capacitor.Plugins.LocalNotifications.cancel=async()=>{throw Error('sin respuesta')};
  await dialog.emite('click',clic('[data-todos]'));assert(p.avisos.length);
  assert.doesNotMatch(dialog.querySelector('[role=status]').textContent,/están apagados/);assert.equal(dialog.querySelector('.avisos-todos').hidden,false);
  const lleno=abrir({permiso:'granted'});await lleno.Avisos.encender(['reto']);await lleno.Avisos.abrir();
  lleno.ctx.localStorage.setItem=()=>{throw Error('sin espacio')};
  const pantalla=lleno.documento.body.puestos[0];await pantalla.emite('click',clic('[data-todos]'));
  assert.equal(lleno.avisos.length,0,'Aunque no quepa el ajuste, el teléfono cancela lo pendiente');
  await lleno.emite('app',{activa:true});assert.equal(lleno.avisos.length,0,'Al volver no se recupera el plan cancelado');
  assert.doesNotMatch(pantalla.querySelector('[role=status]').textContent,/están apagados/);
}
{
  // Otro dispositivo tiene avisos. En este navegador no hay suscripción y no se pide permiso para apagarlos.
  const document=nodo(),menu=nodo(),storage=new Map([['casi-casi:anonymous-player','ana']]),calls=[],sw=nodo();
  Object.assign(document,{body:nodo(),createElement:nodo,querySelectorAll:()=>[menu],querySelector:()=>null});
  let expired=false,enabled=true,web='clave',registered=false;
  const ctx={document,URLSearchParams,location:{search:''},navigator:{serviceWorker:sw},PushManager:{},Notification:{permission:'default'},AbortSignal,
    localStorage:{getItem:key=>storage.get(key),removeItem:key=>storage.delete(key)},fetch:async(url,opts)=>{
      if(!opts.body)return Response.json({web});
      const data=JSON.parse(opts.body);calls.push(data);
      if(expired)return Response.json({error:'Entra de nuevo'},{status:401});
      if(data.action==='tipos')enabled=false;
      if(data.action==='baja')registered=false;
      return Response.json({aparato:registered,tipos:{duelo:enabled}});
    }};
  ctx.window=ctx;vm.runInNewContext(código,ctx);
  const login=async()=>{await document.emite('faraday:cuenta',{detail:{account:{}}});await vuelta()};
  await login();await ctx.Avisos.abrir();
  const d=document.body.puestos[0];assert.equal(d.querySelector('.avisos-todos').hidden,false);
  await d.emite('click',clic('[data-todos]'));assert.equal(enabled,false);assert.equal(calls.at(-1).player,'ana');
  assert.deepEqual(calls.at(-1).tipos,{duelo:false,amistad:false,superado:false});
  // Puede quedar la cookie del aparato aunque el navegador haya limpiado el almacenamiento local.
  registered=true;enabled=true;ctx.Notification.permission='denied';await ctx.Avisos.abrir();
  assert.equal(registered,false,'Permiso revocado');assert.equal(d.querySelector('.avisos-todos').hidden,false);ctx.Notification.permission='default';
  // El diálogo del sistema puede seguir abierto mientras se cambia de cuenta.
  let aceptar;ctx.Notification.requestPermission=()=>new Promise(resolve=>{aceptar=resolve});
  sw.register=async()=>({pushManager:{getSubscription:async()=>({toJSON:()=>({endpoint:'url',keys:{}})})}});ctx.atob=()=>'';ctx.Uint8Array=Uint8Array;
  const alta=d.emite('click',clic('[data-tipo]',{tipo:'duelo'}));
  storage.set('casi-casi:anonymous-player','beto');await login();aceptar('granted');await alta;
  assert(!calls.some(row=>row.action==='alta'),'El permiso anterior no autoriza la cuenta nueva');
  expired=true;await login();assert.equal(ctx.Avisos.push,false);assert.equal(d.open,false);
}
console.log('avisos: plan, horas, frases, viaje, cuentas, permiso, recordatorio antiguo, invitación y pantalla correctos');
