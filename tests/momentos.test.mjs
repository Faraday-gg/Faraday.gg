// El gestor de lo que sale solo al acabar una partida (dist/momentos.js), la media pantalla de Plus (dist/plus-offers.js) y
// el límite al tocar «seguir» (dist/continuations.js). Reloj, pantalla, almacenamiento y pestañas son de mentira.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const leer=nombre=>fs.readFileSync(new URL('../dist/'+nombre,import.meta.url),'utf8');
const FUENTE={momentos:leer('momentos.js'),ofertas:leer('plus-offers.js'),seguir:leer('continuations.js')};
const S=1000,MIN=60*S,H=60*MIN,DIA=24*H,KEY='faraday:momentos';
const T0=Date.parse('2026-12-29T11:00:00Z'); // Mediodía en Madrid.
const vuelta=()=>new Promise(hecho=>setImmediate(hecho));
// Dónde se ve el final de cada juego (lo mismo que mira momentos.js) y el diálogo que es del propio juego.
const VISTA={daily:'#game-shell:not([hidden])[data-view=summary]',trends:'#trends-dialog[open] .trends-review',ascension:'#ascension-dialog[open] [data-continue-slot=ascension]',
  'archivo-vivo':'#archivo-vivo[open] .av-summary',duel:'#duel-shell:not([hidden])[data-screen=end]'};
const PROPIO={trends:'trends-dialog',ascension:'ascension-dialog','archivo-vivo':'archivo-vivo'};
// Un aparato: su reloj y su almacenamiento, que comparten todas sus pestañas. veterano = ya jugaba (no es su primer día).
function aparato({veterano=true}={}){
  const m={ahora:T0,almacen:{},lleno:false,cerrado:false,paginas:[]};
  if(veterano)m.almacen[KEY]=JSON.stringify({desde:'2026-11-01',dias:['2026-12-20','2026-12-21','2026-12-22']});
  m.guardado=()=>JSON.parse(m.almacen[KEY]);
  // El tiempo pasa de 50 en 50 ms, con los relojes de cada pestaña y lo que tengan a medias.
  m.pasa=async ms=>{
    for(const fin=m.ahora+ms;m.ahora<fin;){
      m.ahora=Math.min(fin,m.ahora+50);
      for(const p of m.paginas)for(const [id,uno] of [...p.relojes])if(uno.a<=m.ahora&&p.relojes.has(id)){if(uno.cada)uno.a=m.ahora+uno.cada;else p.relojes.delete(id);uno.hacer()}
      await vuelta();
    }
  };
  // Días enteros: nadie tiene nada en marcha, así que basta con mover el reloj.
  m.salta=async ms=>{m.ahora+=ms;await m.pasa(50)};
  return m;
}
function abrir(m,{app=false,ofertas=true,guia=true,plan={}}={}){
  const p={oyentes:{},relojes:new Map(),hay:new Set(),dialogos:[],hojas:[],abiertos:[],racha:0,preferido:null,
    plan:{plus:false,pending:false,linked:true,enabled:true,...plan},guia:{ronda:false,encima:false,escribe:false,quieta:60000,ocupada:false},
    precios:{enabled:true,saving:58,labels:{year:'9,99 € al año',month:'1,99 € al mes'}}};
  let cuenta=0;
  const oye=(nombre,hacer)=>(p.oyentes[nombre]??=[]).push(hacer);
  p.lanza=(type,detail)=>{for(const hacer of [...p.oyentes[type]||[]])hacer({type,detail,target:{closest:()=>null}});return true};
  const hoja=()=>{
    const suyos={};
    return {open:false,className:'',html:'',view:null,setAttribute(){},addEventListener(nombre,hacer){suyos[nombre]=hacer},showModal(){this.open=true},
      close(){if(!this.open)return;this.open=false;suyos.close?.({})},set innerHTML(valor){this.html=valor},get innerHTML(){return this.html},
      querySelector:()=>({focus(){},set textContent(valor){p.nota=valor}}),
      toca(que,detail){suyos.click({detail,target:{closest:busca=>busca==='[data-hoja]'?{dataset:{hoja:que}}:null}})},fondo(){suyos.click({target:this})},
      escape(){suyos.cancel({preventDefault(){}})},elige(plan){suyos.change({target:{name:'plus-hoja-plan',value:plan}})}};
  };
  const ctx={
    document:{hidden:false,documentElement:{},body:{append(){}},addEventListener:oye,dispatchEvent:evento=>p.lanza(evento.type,evento.detail),
      querySelector:busca=>p.hay.has(busca)||p.botones?.[busca]?p.botones?.[busca]||{}:null,
      querySelectorAll:busca=>busca.startsWith('#profile-shell,')?p.encima||[]:busca==='dialog[open]'?[...p.dialogos.map(id=>({id})),...p.hojas.filter(una=>una.open)]:busca==='[data-continue-slot]'&&p.slot?[p.slot]:[],
      createElement:()=>{const una=hoja();p.hojas.push(una);return una}},
    addEventListener:oye,reloj:()=>m.ahora,
    localStorage:{getItem(clave){if(m.cerrado)throw Error('cerrado');return m.almacen[clave]??null},setItem(clave,valor){if(m.lleno||m.cerrado)throw Error('lleno');m.almacen[clave]=String(valor)},
      key:i=>Object.keys(m.almacen)[i]??null,get length(){return Object.keys(m.almacen).length}},
    setInterval:(hacer,cada)=>{p.relojes.set(++cuenta,{cada,a:m.ahora+cada,hacer});return cuenta},clearInterval:id=>p.relojes.delete(id),
    setTimeout:(hacer,ms=0)=>{p.relojes.set(++cuenta,{a:m.ahora+ms,hacer});return cuenta},clearTimeout:id=>p.relojes.delete(id),
    Event:class{constructor(type){this.type=type}},CustomEvent:class{constructor(type,dado={}){this.type=type;this.detail=dado.detail}},
    MutationObserver:class{observe(){}},console:{warn(){}},
    Progress:{planOffer:()=>p.plan,openPlan:dado=>p.abiertos.push({...dado,plan:p.preferido}),streak:()=>p.racha,REWARD:{freeDuels:5}},
    PlusPage:{precios:async()=>p.precios,avatar:()=>'',prefer:plan=>{p.preferido=plan||null}},
    ...(guia?{Guia:{pantalla:()=>p.guia}}:{}),...(app?{FaradayApp:{plus:false,anuncios:false,conectada:true}}:{})};
  ctx.window=ctx;vm.createContext(ctx);p.ctx=ctx;
  vm.runInContext('{const Real=Date;Date=class extends Real{constructor(...dado){super(...(dado.length?dado:[reloj()]))}static now(){return reloj()}}}',ctx);
  vm.runInContext(FUENTE.momentos,ctx,{filename:'dist/momentos.js'});
  if(ofertas)vm.runInContext(FUENTE.ofertas,ctx,{filename:'dist/plus-offers.js'});
  p.M=ctx.Momentos;p.hoja=()=>p.hojas.find(una=>una.open)||null;
  // El final de una partida, con su resumen delante y nada encima.
  p.ve=modo=>{p.hay.clear();p.dialogos=[];if(modo){p.hay.add(VISTA[modo]);if(PROPIO[modo])p.dialogos=[PROPIO[modo]]}};
  p.final=(modo,id,mas={})=>{p.ve(modo);p.lanza('faraday:final',{modo,id,puntos:1,bueno:true,...mas})};
  // Una ventana de prueba que apunta cuándo le preguntan y cuándo sale. dice: lo que contesta el jugador.
  p.pon=(nombre,orden,{puede=true,dice='visto',espera=null}={})=>{
    const una={puede,dice,espera,preguntas:0,veces:0,ctx:null};
    p.M.registrar(nombre,{orden,familia:nombre,puede(dado){una.preguntas++;return typeof una.puede==='function'?una.puede(dado):una.puede},
      async mostrar(dado){una.veces++;una.ctx=dado;if(una.espera)await una.espera;return una.dice}});
    return una;
  };
  m.paginas.push(p);return p;
}
const cerrada=()=>{let suelta;const espera=new Promise(hecho=>{suelta=hecho});return {espera,suelta}};

// ---------- Un turno por final, orden, 24 h y «nada» ----------
{
  const m=aparato(),p=abrir(m,{ofertas:false});
  // Se registran al revés: manda el orden, no quién llegó antes.
  const pago=p.pon('pago',3),valorar=p.pon('valorar',2),avisos=p.pon('avisos',1,{dice:'si'});
  p.final('daily','2026-12-29');
  await m.pasa(900);assert.equal(avisos.veces,0,'Antes de un segundo de quietud no sale nada');
  await m.pasa(600);assert.equal(avisos.veces,1);assert.equal(valorar.preguntas+pago.preguntas,0,'Una sola por final: a las demás ni se les pregunta');
  assert.deepEqual({...avisos.ctx},{modo:'daily',id:'2026-12-29',puntos:1,bueno:true,hoy:'2026-12-29',app:false});
  let e=p.M.estado();assert.equal(e.ultimos.avisos.veces,1);assert.equal(e.ultimos.avisos.noSeguidos,0);assert.ok(e.ultimaAuto>=T0+S&&e.ultimaAuto<=m.ahora,'Apunta cuándo se vio');assert.equal(e.diasJugados,4);
  await m.pasa(5*S);assert.equal(avisos.veces,1,'El mismo final no da otro turno');

  // Reabrir o refrescar el resumen vuelve a avisar del mismo final: no cuenta.
  await m.salta(25*H);p.final('daily','2026-12-29');await m.pasa(3*S);assert.equal(avisos.veces,1);
  // A las 23 h de la última, nada, sea del tipo que sea; pasadas 24 h, la siguiente.
  avisos.puede=false;p.final('trends','2026-12-30:0');await m.pasa(3*S);assert.equal(valorar.veces,1,'Sin avisos que enseñar, le toca a valorar');assert.equal(pago.preguntas,0);
  await m.salta(23*H);p.final('duel','d1');await m.pasa(3*S);assert.equal(valorar.veces+pago.veces,1,'Faltan 24 h entre dos automáticas');
  await m.salta(H+MIN);valorar.puede=false;p.final('duel','d2');await m.pasa(3*S);assert.equal(pago.veces,1);
  assert.equal(p.M.estado().ultimos.pago.veces,1);

  // «nada» = no llegó a verse: prueba la siguiente y, si ninguna sale, el turno sigue libre.
  await m.salta(25*H);avisos.puede=valorar.puede=true;avisos.dice=valorar.dice=pago.dice='nada';const antes=p.M.estado().ultimaAuto;
  p.final('ascension','a1');await m.pasa(3*S);
  assert.deepEqual([avisos.veces,valorar.veces,pago.veces],[2,2,2]);assert.equal(p.M.estado().ultimaAuto,antes,'Nada visto, nada apuntado');assert.equal(p.M.estado().ultimos.avisos.veces,1);
  valorar.dice='no';p.final('archivo-vivo','v1');await m.pasa(3*S);
  assert.deepEqual([avisos.veces,valorar.veces,pago.veces],[3,3,2],'La que sí se ve gasta el turno y corta');
  e=p.M.estado();assert.equal(e.ultimos.valorar.noSeguidos,1);assert.equal(e.ultimos.valorar.veces,2);
  // Un «sí» pone a cero los «no» seguidos; «visto» los deja como están.
  await m.salta(25*H);avisos.puede=false;p.final('daily','x1');await m.pasa(3*S);assert.equal(p.M.estado().ultimos.valorar.noSeguidos,2);
  await m.salta(25*H);valorar.dice='visto';p.final('daily','x2');await m.pasa(3*S);assert.equal(p.M.estado().ultimos.valorar.noSeguidos,2);
  await m.salta(25*H);valorar.dice='si';p.final('daily','x3');await m.pasa(3*S);assert.equal(p.M.estado().ultimos.valorar.noSeguidos,0);
  // Un aviso sin juego o sin partida no es un final, y una ventana que falla no rompe nada ni gasta el turno.
  await m.salta(25*H);p.lanza('faraday:final',{modo:'daily'});p.lanza('faraday:final',{id:'z'});p.lanza('faraday:final',null);await m.pasa(3*S);assert.equal(valorar.veces,6);
  valorar.puede=()=>{throw Error('rota')};pago.dice='no';pago.puede=true;p.final('daily','x4');await m.pasa(3*S);assert.equal(pago.veces,3);
  assert.throws(()=>p.M.registrar('Mal nombre',{}),/válido/);
}

// ---------- Solo con el final a la vista, la pantalla libre y un segundo de quietud ----------
{
  const m=aparato(),p=abrir(m,{ofertas:false}),una=p.pon('avisos',1);
  const estorbos=[['una ronda con reloj',()=>{p.guia.ronda=true},()=>{p.guia.ronda=false}],['un cofre, una medalla o un aviso',()=>{p.guia.encima=true},()=>{p.guia.encima=false}],
    ['alguien escribiendo',()=>{p.guia.escribe=true},()=>{p.guia.escribe=false}],['la guía',()=>{p.guia.ocupada=true},()=>{p.guia.ocupada=false}],
    ['la cuenta, la moderación o un anuncio',()=>p.dialogos.push('auth-dialog'),()=>p.dialogos.pop()],['la página de pago',()=>p.hay.add('.plus-page:not([hidden]),#workspace-panel:not([hidden]),.reto-aviso:not([hidden]),#duel-alert.show'),()=>p.ve('trends')],
    ['la pestaña oculta',()=>{p.ctx.document.hidden=true},()=>{p.ctx.document.hidden=false}],['el resumen ya cerrado',()=>p.ve(null),()=>p.ve('trends')]];
  let n=0;
  for(const [que,pone,quita] of estorbos){
    p.final('trends','t'+n);pone();await m.pasa(10*S);assert.equal(una.veces,n,'No sale con '+que);
    quita();await m.pasa(800);assert.equal(una.veces,n,'Ni nada más quitarse: '+que);
    await m.pasa(700);assert.equal(una.veces,++n,'Sale un segundo después de quitarse: '+que);
    await m.salta(25*H);
  }
  // El jugador sigue tocando: la quietud la mide la guía (toques, teclas y desplazamiento).
  p.final('daily','q1');p.guia.quieta=200;await m.pasa(8*S);assert.equal(una.veces,n);p.guia.quieta=1200;await m.pasa(300);assert.equal(una.veces,++n);
  // Si la pantalla no queda libre en 45 s, ese final pasa sin ventana y sin gastar el turno.
  await m.salta(25*H);const antes=p.M.estado().ultimaAuto;
  p.final('daily','q2');p.guia.ronda=true;await m.pasa(46*S);p.guia.ronda=false;await m.pasa(5*S);assert.equal(una.veces,n);assert.equal(p.M.estado().ultimaAuto,antes);
  p.final('daily','q3');await m.pasa(2*S);assert.equal(una.veces,++n,'El siguiente final sí');
  // Cambia la cuenta mientras esperaba: aquel final era de otra persona.
  await m.salta(25*H);p.final('daily','q4');await m.pasa(500);p.lanza('faraday:cuenta',{account:null});await m.pasa(5*S);assert.equal(una.veces,n);
  // Un juego que el gestor no conoce: basta con la pantalla libre. Y sin la guía cargada, también funciona.
  p.lanza('faraday:final',{modo:'nuevo-modo',id:'1'});await m.pasa(2*S);assert.equal(una.veces,++n);
  const m2=aparato(),p2=abrir(m2,{ofertas:false,guia:false}),otra=p2.pon('avisos',1);p2.final('duel','d');await m2.pasa(2*S);assert.equal(otra.veces,1);
  // Lo que se pide tocando algo ni espera ni gasta el turno, y se adelanta a lo que iba a salir solo.
  await m.salta(25*H);const pedidos=[];p.M.registrar('pago',{orden:3,puede:()=>true,mostrar:async()=>'no',pedido:dado=>pedidos.push(dado)});
  const auto=p.M.estado().ultimaAuto;p.final('daily','q5');await m.pasa(300);
  assert.equal(p.M.pedido('pago',{modo:'daily',motivo:'tarjeta'}),true);assert.deepEqual(pedidos.map(dado=>({...dado})),[{modo:'daily',motivo:'tarjeta'}]);
  await m.pasa(5*S);assert.equal(una.veces,n,'Lo que iba a salir solo ya no sale en este final');
  assert.equal(p.M.estado().ultimaAuto,auto);assert.equal(p.M.estado().ultimos.pago.pedido,m.ahora-5*S);assert.equal(p.M.estado().ultimos.pago.veces,0);
  assert.equal(p.M.pedido('no-existe',{}),false);assert.equal(p.M.pedido('avisos',{}),false,'Sin nada que abrir, no hay pedido');
}

// ---------- La hoja del límite: una al día, las dos salidas y el plan elegido ----------
{
  const m=aparato(),p=abrir(m);
  let dicho=p.M.limite({modo:'ascension',gratis:{texto:'Ver anuncio de prueba · 15 s y jugar otra ascensión'}});await m.pasa(100);
  const hoja=p.hoja();assert.ok(hoja,'Sale la hoja');
  assert.match(hoja.html,/Ascensión/);assert.match(hoja.html,/Cada práctica empieza con un anuncio\. Con Plus despegas al momento\./);
  assert.match(hoja.html,/data-hoja="plus">Seguir sin esperas con Plus</);assert.match(hoja.html,/data-hoja="gratis">Ver anuncio de prueba · 15 s y jugar otra ascensión</,'La salida gratis lleva su texto real');
  assert.match(hoja.html,/9,99 € al año/);assert.match(hoja.html,/1,99 € al mes/);assert.match(hoja.html,/ahorra 58/);assert.match(hoja.html,/data-hoja="cerrar" aria-label="Cerrar"/);
  assert.doesNotMatch(hoja.html,/solo hoy|última oportunidad|oferta|descuento|undefined|NaN/i);
  hoja.toca('gratis');assert.equal(await dicho,'gratis');assert.equal(hoja.open,false);assert.deepEqual(p.abiertos,[]);
  let e=p.M.estado();assert.equal(e.ultimos.limite.veces,1);assert.equal(e.ultimaAuto,m.ahora);
  // El mismo día, en este juego o en otro: directo a lo gratis, sin hoja. Quien no lo ha pedido en ese botón, ni eso.
  await m.salta(2*H);
  assert.equal(await p.M.limite({modo:'duel',gratis:{texto:'x'}}),'gratis');assert.equal(await p.M.limite({modo:'duel',gratis:{texto:'x'},sinHoja:'cerrar'}),'cerrar');assert.equal(p.hoja(),null);
  // Tras la hoja, ninguna otra automática en 24 h.
  const otra=p.pon('avisos',1);p.final('daily','l1');await m.pasa(3*S);assert.equal(otra.veces,0);

  // Al día siguiente, aunque no hayan pasado 24 h: es una al día. Elige el plan mensual y Plus.
  await m.salta(20*H);dicho=p.M.limite({modo:'duel3',gratis:{texto:'Ver anuncio de prueba · 60 s y jugar otro duelo de tres'}});await m.pasa(100);
  assert.match(p.hoja().html,/Gratis tienes 5 duelos al día/);p.hoja().elige('month');assert.match(p.nota,/1,99 € al mes, IVA incluido/);
  p.hoja().toca('plus');assert.equal(await dicho,'plus');
  assert.deepEqual(p.abiertos,[{mode:'duel3',plan:'month'}],'A la página de Plus, con el titular de ese juego y el plan elegido');assert.equal(p.preferido,null,'La preferencia no se queda para otra vez');
  assert.equal(p.M.estado().ultimos.plus.pedido,m.ahora,'Abrir la página queda apuntado como pedido');
  // Cerrar es fácil: Escape, la X y el fondo. No pasa nada más.
  for(const cerrar of [hoja=>hoja.escape(),hoja=>hoja.toca('cerrar'),hoja=>hoja.fondo()]){
    await m.salta(DIA);dicho=p.M.limite({modo:'trends',gratis:{texto:'x'}});await m.pasa(100);cerrar(p.hoja());assert.equal(await dicho,'cerrar');assert.equal(p.abiertos.length,1);
  }
  // Medianoche: a las 23:50 sale; diez minutos después ya es otro día, pero no otra hoja. A la tarde siguiente, sí.
  await m.salta(DIA);m.ahora=Date.parse('2027-01-05T22:50:00Z');dicho=p.M.limite({modo:'daily',gratis:{texto:'x'}});await m.pasa(100);p.hoja().toca('gratis');await dicho;
  await m.salta(20*MIN);assert.equal(p.M.estado().hoy,'2027-01-06');assert.equal(await p.M.limite({modo:'daily',gratis:{texto:'x'}}),'gratis');assert.equal(p.hoja(),null);
  await m.salta(20*H);dicho=p.M.limite({modo:'daily',gratis:{texto:'x'}});await m.pasa(100);assert.ok(p.hoja());p.hoja().toca('gratis');await dicho;
  // El mismo día en que otra automática ya salió (avisos, valorar), tampoco.
  await m.salta(2*DIA);otra.dice='si';p.final('daily','l2');await m.pasa(3*S);assert.equal(otra.veces,1);
  await m.salta(H);assert.equal(await p.M.limite({modo:'daily',gratis:{texto:'x'}}),'gratis');assert.equal(p.hoja(),null);
  // Sin precio a tiempo no hay hoja: nadie espera para ver una oferta. Y no gasta la del día.
  await m.salta(2*DIA);p.ctx.PlusPage.precios=()=>new Promise(()=>{});dicho=p.M.limite({modo:'daily',gratis:{texto:'x'}});await m.pasa(1600);assert.equal(await dicho,'gratis');assert.equal(p.hoja(),null);
  p.ctx.PlusPage.precios=async()=>p.precios;dicho=p.M.limite({modo:'daily',gratis:{texto:'x'}});await m.pasa(100);assert.ok(p.hoja(),'En cuanto hay precio, sale');
  // Mientras está abierta resulta que ya tiene Plus (lo activó en otra pestaña): se quita sola y no sigue nada.
  p.plan.plus=true;p.lanza('faraday:plan');assert.equal(await dicho,'cerrar');assert.equal(p.hoja(),null);p.plan.plus=false;
  // Todavía no se puede contratar: en la web publicada no sale; en local sí, para verla, lo dice y no promete seguir ya.
  await m.salta(2*DIA);p.precios={...p.precios,enabled:false};p.ctx.location={hostname:'www.faraday.gg'};
  dicho=p.M.limite({modo:'daily',gratis:{texto:'x'}});await m.pasa(100);assert.equal(await dicho,'gratis');assert.equal(p.hoja(),null);
  p.ctx.location={hostname:'localhost'};dicho=p.M.limite({modo:'daily',gratis:{texto:'x'}});await m.pasa(100);
  assert.match(p.hoja().html,/data-hoja="plus">Ver Plus</);assert.match(p.hoja().html,/Todavía no se puede contratar/);assert.doesNotMatch(p.hoja().html,/Seguir sin esperas con Plus/);p.hoja().toca('cerrar');await dicho;
}

// ---------- A quién no: Plus activo o por confirmar, primer día, racha rota, valoración y derrota ----------
{
  const m=aparato(),p=abrir(m,{plan:{plus:true}});
  const sinHoja=async()=>{const dicho=await p.M.limite({modo:'daily',gratis:{texto:'x'}});await m.pasa(100);assert.equal(p.hoja(),null);return dicho};
  for(let i=0;i<3;i++)p.M.anuncio(60);
  assert.equal(await sinHoja(),'gratis','Con Plus no hay hoja');p.final('daily','p1');await m.pasa(3*S);assert.equal(p.hoja(),null);
  // Con cuenta guardada y sin saber aún si es Plus: tampoco, ni se gasta la del día.
  p.plan={plus:false,pending:true,linked:true,enabled:true};assert.equal(await sinHoja(),'gratis');p.final('daily','p2');await m.pasa(3*S);assert.equal(p.hoja(),null);
  assert.equal(p.M.estado().ultimaAuto,0,'Nada se ha visto, nada se ha gastado');
  p.plan.pending=false;p.final('daily','p3');await m.pasa(3*S);assert.ok(p.hoja(),'Sabido que no es Plus, sale');p.hoja().toca('gratis');await m.pasa(100);

  // El primer día en este aparato no sale nada de Plus; las demás ventanas tienen sus propias reglas.
  const m2=aparato({veterano:false}),p2=abrir(m2);
  assert.equal(p2.M.estado().primerDia,true);for(let i=0;i<3;i++)p2.M.anuncio(60);
  for(const id of ['a','b','c']){p2.final('trends',id);await m2.pasa(3*S)}
  assert.equal(await p2.M.limite({modo:'trends',gratis:{texto:'x'}}),'gratis');assert.equal(p2.hoja(),null);
  const avisos=p2.pon('avisos',1,{dice:'si'});p2.final('daily','2026-12-29');await m2.pasa(3*S);assert.equal(avisos.veces,1,'La invitación a los avisos sí puede salir el primer día');
  await m2.salta(DIA+H);assert.equal(p2.M.estado().primerDia,false);
  const dicho=p2.M.limite({modo:'trends',gratis:{texto:'x'}});await m2.pasa(100);assert.ok(p2.hoja(),'Al día siguiente ya puede');p2.hoja().toca('cerrar');await dicho;
  // Quien ya jugaba antes de existir el gestor no es nuevo: lo dicen sus retos guardados y su guía.
  const m3=aparato({veterano:false});m3.almacen['casi-casi:v2:2026-12-01']='[1,2,3]';m3.almacen['casi-casi:v2:2026-12-02']='[1,2]';m3.almacen['casi-casi:v2:2026-12-03']='roto';
  m3.almacen['casi-casi:guia']=JSON.stringify({since:'2026-11-15'});
  const e3=abrir(m3).M.estado();assert.equal(e3.desde,'2026-11-15');assert.equal(e3.primerDia,false);assert.equal(e3.diasJugados,1,'Solo cuentan los retos con sus tres respuestas');

  // El día que se rompe la racha no es momento.
  const m4=aparato(),p4=abrir(m4);for(let i=0;i<3;i++)p4.M.anuncio(60);
  p4.racha=6;p4.lanza('faraday:racha');assert.equal(p4.M.estado().rachaRotaHoy,false);p4.racha=0;p4.lanza('faraday:racha');assert.equal(p4.M.estado().rachaRotaHoy,true);
  p4.final('daily','r1');await m4.pasa(3*S);assert.equal(p4.hoja(),null);assert.equal(await p4.M.limite({modo:'daily',gratis:{texto:'x'}}),'gratis');assert.equal(p4.hoja(),null);
  await m4.salta(DIA);assert.equal(p4.M.estado().rachaRotaHoy,false);p4.M.anuncio(60);p4.M.anuncio(60);p4.M.anuncio(60);
  // Tras perder un duelo, tampoco; tras ganarlo o empatarlo, sí.
  p4.final('duel','d1',{resultado:'loss',bueno:false});await m4.pasa(3*S);assert.equal(p4.hoja(),null);
  p4.final('duel','d2',{resultado:'draw',bueno:false,variante:'ranked'});await m4.pasa(3*S);assert.ok(p4.hoja());p4.hoja().toca('plus');await m4.pasa(100);
  assert.deepEqual(p4.abiertos,[{mode:'ranked',plan:'year'}],'El anual, elegido de entrada, y el titular de esa modalidad');
  // El mismo día que la valoración no sale Plus, ni en el límite.
  const m5=aparato(),p5=abrir(m5);for(let i=0;i<3;i++)p5.M.anuncio(60);
  const valorar=p5.pon('valorar',2);p5.final('daily','v1');await m5.pasa(3*S);assert.equal(valorar.veces,1);assert.equal(p5.hoja(),null);
  await m5.salta(6*H);assert.equal(await p5.M.limite({modo:'daily',gratis:{texto:'x'}}),'gratis');assert.equal(p5.hoja(),null);
}

// ---------- Tres anuncios esperados en siete días, una cada siete y, con dos «no», treinta de descanso ----------
{
  const m=aparato(),p=abrir(m);
  const final=async id=>{p.final('daily',id);await m.pasa(3*S);return p.hoja()};
  p.M.anuncio(15);p.M.anuncio(60);p.M.anuncio(0);p.M.anuncio(NaN);p.M.anuncio(-5);
  assert.deepEqual({...p.M.estado().anuncios7},{veces:2,segundos:75},'Solo cuenta lo que de verdad se ha esperado');
  assert.equal(await final('f1'),null,'Con dos esperas, un final normal: la tarjeta de siempre');
  p.M.anuncio(60);let hoja=await final('f2');assert.ok(hoja,'Con tres, sale con su dato');
  assert.match(hoja.html,/Esta semana has esperado 2\u00a0min 15\u00a0s de anuncios\./);assert.match(hoja.html,/Con Plus, nada/);assert.match(hoja.html,/Reto diario/);
  assert.match(hoja.html,/data-hoja="gratis">Seguir gratis</);assert.match(hoja.html,/data-hoja="plus">Ver Plus</);assert.match(hoja.html,/9,99 € al año/);
  hoja.toca('gratis');await m.pasa(100);
  let e=p.M.estado();assert.equal(e.ultimos.plus.veces,1);assert.equal(e.ultimos.plus.noSeguidos,1);assert.deepEqual(p.abiertos,[]);
  // Una cada siete días, aunque siga esperando anuncios.
  await m.salta(6*DIA);for(let i=0;i<3;i++)p.M.anuncio(60);assert.equal(await final('f3'),null);
  await m.salta(DIA+H);hoja=await final('f4');assert.ok(hoja);assert.match(hoja.html,/3\u00a0min de anuncios/);hoja.escape();await m.pasa(100);
  assert.equal(p.M.estado().ultimos.plus.noSeguidos,2);
  // Dos «no» seguidos: treinta días de descanso.
  await m.salta(8*DIA);for(let i=0;i<3;i++)p.M.anuncio(60);assert.equal(await final('f5'),null);
  await m.salta(21*DIA);for(let i=0;i<3;i++)p.M.anuncio(60);assert.equal(await final('f6'),null,'A los 29 días, todavía no');
  await m.salta(DIA+H);hoja=await final('f7');assert.ok(hoja,'A los 30, sí');hoja.toca('plus');await m.pasa(100);
  assert.equal(p.M.estado().ultimos.plus.noSeguidos,0);assert.deepEqual(p.abiertos,[{mode:'daily',plan:'year'}]);
  // Las esperas de hace más de siete días ya no cuentan.
  await m.salta(8*DIA);assert.deepEqual({...p.M.estado().anuncios7},{veces:0,segundos:0});assert.equal(await final('f8'),null);
  // Hacen falta tres días jugados.
  const m2=aparato({veterano:false});m2.almacen[KEY]=JSON.stringify({desde:'2026-12-01',dias:['2026-12-28']});
  const p2=abrir(m2);for(let i=0;i<3;i++)p2.M.anuncio(60);p2.final('daily','g1');await m2.pasa(3*S);assert.equal(p2.M.estado().diasJugados,2);assert.equal(p2.hoja(),null);
  await m2.salta(DIA);for(const id of ['g2','g3']){p2.final('daily',id);await m2.pasa(3*S)}
  assert.equal(p2.M.estado().diasJugados,3);assert.ok(p2.hoja(),'El tercer día jugado, sí');
}

// ---------- Almacenamiento roto, cerrado o lleno ----------
{
  // Roto: se empieza de cero sin romper nada y, por si acaso, como si acabara de salir una ventana.
  for(const roto of ['{{{','null','[1,2]','"hola"','7']){
    const m=aparato();m.almacen[KEY]=roto;const p=abrir(m,{ofertas:false}),una=p.pon('avisos',1);
    const e=p.M.estado();assert.equal(e.ultimaAuto,m.ahora,roto);assert.equal(e.primerDia,true);assert.equal(e.guarda,true);
    p.final('daily','1');await m.pasa(3*S);assert.equal(una.veces,0,'Roto: ese día no sale nada');
    await m.salta(25*H);p.final('daily','2');await m.pasa(3*S);assert.equal(una.veces,1,'Al día siguiente ya va');assert.equal(typeof m.guardado().auto,'number');
  }
  // Datos retocados: nada de fuera se da por bueno. Una hora del futuro (reloj cambiado) cuenta como ahora.
  const mm=aparato();mm.almacen[KEY]=JSON.stringify({desde:'2999-01-01',dias:['x',3,'2026-12-01','2026-12-01','2999-01-01'],auto:T0+9*DIA,ultimos:{'<b>':{veces:9},valorar:{veces:-3,ultimo:'ayer',noSeguidos:1.5}},
    anuncios:[[T0-H,60],[T0-9*DIA,60],[T0,-1],'x',[T0+DIA,30]],limite:7,finales:[1,'a:b'],turno:{t:'x'}});
  const em=abrir(mm,{ofertas:false}).M.estado();
  assert.equal(em.desde,'2026-12-29');assert.equal(em.diasJugados,1);assert.equal(em.ultimaAuto,T0);assert.deepEqual(Object.keys(em.ultimos),['valorar']);
  assert.deepEqual({...em.ultimos.valorar},{veces:0,ultimo:0,noSeguidos:0});assert.deepEqual({...em.anuncios7},{veces:2,segundos:90});
  // Cerrado (no se puede ni leer) o lleno (no se puede guardar): el juego sigue, pero nada sale solo. Sin memoria no hay 24 h.
  for(const fallo of ['cerrado','lleno']){
    const m=aparato();m[fallo]=true;const p=abrir(m),una=p.pon('avisos',1);
    for(let i=0;i<3;i++)p.M.anuncio(60);p.M.fallo();
    p.final('daily','1');await m.pasa(3*S);assert.equal(una.veces,0,fallo);assert.equal(p.hoja(),null);
    assert.equal(await p.M.limite({modo:'daily',gratis:{texto:'x'}}),'gratis',fallo+': lo gratis sigue como siempre');assert.equal(p.hoja(),null);
    const e=p.M.estado();assert.equal(e.guarda,false);assert.equal(e.anuncios7.veces,3,'Lo de esta visita se recuerda en memoria');assert.equal(e.falloHoy,true);
    p.final('daily','1');p.final('daily','2');await m.pasa(3*S);assert.equal(p.M.estado().diasJugados,fallo==='lleno'?4:1);
  }
  // Se llena justo al ir a enseñar: no llega a salir, así que no puede repetirse por no haber podido apuntarla.
  const m=aparato(),p=abrir(m,{ofertas:false}),una=p.pon('avisos',1);p.final('daily','1');await m.pasa(500);m.lleno=true;await m.pasa(3*S);assert.equal(una.veces,0);
}

// ---------- Medianoche, fallos de red y lo que se apunta de cada día ----------
{
  const m=aparato({veterano:false}),p=abrir(m,{ofertas:false});
  m.ahora=Date.parse('2026-12-29T22:58:00Z'); // 23:58 en Madrid.
  let e=p.M.estado();assert.equal(e.hoy,'2026-12-29');assert.equal(e.primerDia,true);assert.equal(e.falloHoy,false);
  p.lanza('faraday:red',{conectada:true});assert.equal(p.M.estado().falloHoy,false);p.lanza('faraday:red',{conectada:false});await m.pasa(500);p.lanza('faraday:red',{conectada:true});await m.pasa(2*S);assert.equal(p.M.estado().falloHoy,false,'Un corte de un instante no cuenta');
  p.lanza('faraday:red',{conectada:false});await m.pasa(1600);assert.equal(p.M.estado().falloHoy,true);
  p.final('daily','2026-12-29');await m.pasa(S);assert.equal(p.M.estado().diasJugados,1);
  await m.salta(3*MIN); // 00:01 del día 30.
  e=p.M.estado();assert.equal(e.hoy,'2026-12-30');assert.equal(e.primerDia,false);assert.equal(e.falloHoy,false,'El fallo era de ayer');assert.equal(e.desde,'2026-12-29');
  p.final('daily','extra-1');await m.pasa(S);assert.equal(p.M.estado().diasJugados,2,'Otro día jugado');
  p.lanza('offline');await m.pasa(1600);assert.equal(p.M.estado().falloHoy,true);
  await m.salta(DIA);p.lanza('error',{});assert.equal(p.M.estado().falloHoy,false,'Un aviso del navegador sin error de verdad no cuenta');
  p.oyentes.error.forEach(hacer=>hacer({error:vm.runInContext('new Error("algo")',p.ctx)}));assert.equal(p.M.estado().falloHoy,true);
  assert.equal(p.M.dia(Date.parse('2026-03-29T00:30:00Z')),'2026-03-29');assert.equal(p.M.dia(Date.parse('2026-10-24T22:30:00Z')),'2026-10-25','El día es el de Madrid, también con el cambio de hora');
}

// ---------- Dos pestañas ----------
{
  const m=aparato(),a=abrir(m,{ofertas:false}),b=abrir(m,{ofertas:false});
  const abierta=cerrada(),enA=a.pon('avisos',1,{dice:'no',espera:abierta.espera}),enB=b.pon('avisos',1);
  // La pestaña A tiene su ventana delante; B acaba otra partida: no saca una segunda.
  a.final('daily','2026-12-29');await m.pasa(2*S);assert.equal(enA.veces,1);
  b.final('trends','2026-12-29:0');await m.pasa(3*S);assert.equal(enB.veces,0,'Con una abierta en otra pestaña, ninguna más');
  abierta.suelta();await m.pasa(100);assert.equal(a.M.estado().ultimos.avisos.noSeguidos,1);
  // Lo apuntado en una vale para la otra: ni 24 h después por separado, ni el mismo final dos veces.
  await m.salta(23*H);b.final('duel','d1');await m.pasa(3*S);assert.equal(enB.veces,0);
  await m.salta(2*H);a.final('duel','d2');b.final('duel','d2');enA.espera=null;await m.pasa(3*S);assert.equal(enA.veces+enB.veces,2,'El mismo final en las dos pestañas da un solo turno');
  assert.equal(b.M.estado().ultimos.avisos.veces,2);assert.equal(a.M.estado().diasJugados,b.M.estado().diasJugados);
  // Una pestaña se cierra con la ventana delante y nunca contesta: se da por vista.
  const m2=aparato(),c=abrir(m2,{ofertas:false}),d=abrir(m2,{ofertas:false});
  c.pon('avisos',1,{espera:new Promise(()=>{})});const enD=d.pon('avisos',1);
  c.final('daily','1');await m2.pasa(2*S);m2.paginas.splice(m2.paginas.indexOf(c),1);
  await m2.salta(10*MIN);d.final('daily','2');await m2.pasa(3*S);assert.equal(enD.veces,0);assert.equal(d.M.estado().ultimaAuto,T0+1250);
  await m2.salta(24*H);d.final('daily','3');await m2.pasa(3*S);assert.equal(enD.veces,1);
  // La hoja del límite, igual: una al día entre todas las pestañas.
  const m3=aparato(),f=abrir(m3),g=abrir(m3);
  const dicho=f.M.limite({modo:'daily',gratis:{texto:'x'}});await m3.pasa(100);assert.ok(f.hoja());
  assert.equal(await g.M.limite({modo:'daily',gratis:{texto:'x'}}),'gratis');assert.equal(g.hoja(),null,'Mientras está abierta en la otra');
  f.hoja().toca('gratis');await dicho;assert.equal(await g.M.limite({modo:'trends',gratis:{texto:'x'}}),'gratis');assert.equal(g.hoja(),null,'Y después, ese día');
}

// ---------- Recargar o cerrar la pestaña con la ventana delante: cuenta como vista también en su familia ----------
{
  const m=aparato(),recarga=()=>{m.paginas.pop();return abrir(m)};let p=abrir(m);for(let i=0;i<3;i++)p.M.anuncio(60);
  p.final('daily','1');await m.pasa(3*S);assert.ok(p.hoja());p=recarga();
  await m.salta(25*H);assert.equal(p.M.estado().ultimos.plus.veces,1);p.final('daily','2');await m.pasa(3*S);assert.equal(p.hoja(),null,'La semanal no vuelve al día siguiente');
  // La del límite de ayer deja paso a la de hoy a las 8 h; si se recarga con la de hoy delante, hoy ya no sale otra.
  const m2=aparato();m2.ahora=Date.parse('2026-12-28T20:00:00Z');p=abrir(m2);let dicho=p.M.limite({modo:'daily'});await m2.pasa(100);p.hoja().toca('gratis');await dicho;
  await m2.salta(10*H);p.M.limite({modo:'daily'});await m2.pasa(100);assert.ok(p.hoja());m2.paginas.pop();p=abrir(m2);
  await m2.salta(9*H);assert.equal(p.M.estado().hoy,'2026-12-29');assert.equal(await p.M.limite({modo:'daily'}),'gratis');assert.equal(p.hoja(),null,'Una al día, también tras recargar');
  // Abierta más de dos minutos: aunque otra pestaña ya la haya dado por vista, al contestar no cuenta dos veces.
  const m3=aparato(),a=abrir(m3,{ofertas:false}),b=abrir(m3,{ofertas:false}),larga=cerrada();a.pon('avisos',1,{dice:'no',espera:larga.espera});
  a.final('daily','1');await m3.pasa(2*S);await m3.salta(5*MIN);b.final('trends','x');assert.equal(m3.guardado().ultimos.avisos.veces,1);
  larga.suelta();await m3.pasa(100);assert.deepEqual([a.M.estado().ultimos.avisos.veces,a.M.estado().ultimos.avisos.noSeguidos],[1,1]);
}

// ---------- Lo tapado, el doble toque y el «atrás» ----------
{
  const m=aparato(),p=abrir(m,{ofertas:false}),una=p.pon('avisos',1);
  p.encima=[{id:'profile-shell',hidden:false}];p.final('daily','1');await m.pasa(5*S);assert.equal(una.veces,0,'Con el perfil encima del resumen, no');
  p.encima[0].hidden=true;await m.pasa(1300);assert.equal(una.veces,1);
  await m.salta(25*H);p.encima=[{id:'duel-shell',hidden:false}];p.final('duel','2');await m.pasa(2*S);assert.equal(una.veces,2,'La pantalla del propio duelo no estorba');
  const m2=aparato(),q=abrir(m2);let dicho=q.M.limite({modo:'daily'});await m2.pasa(100);
  q.hoja().toca('plus',2);assert.ok(q.hoja(),'El segundo toque de uno doble no elige nada');await m2.pasa(400);q.hoja().toca('gratis',1);assert.equal(await dicho,'gratis');
  await m2.salta(DIA);dicho=q.M.limite({modo:'daily'});await m2.pasa(100);q.hoja().toca('cerrar',0);assert.equal(await dicho,'cerrar','Con el teclado no se espera');
  await m2.salta(DIA);dicho=q.M.limite({modo:'daily'});await m2.pasa(100);q.lanza('popstate');assert.equal(await dicho,'cerrar');assert.equal(q.hoja(),null);
  // «Atrás» con un juego debajo que también lo escucha: se cierra solo la hoja y el juego recupera su entrada del historial.
  let parado=0;q.ctx.history={state:{ascension:'game'},pushState(estado){this.state=estado}};
  await m2.salta(DIA);dicho=q.M.limite({modo:'ascension'});await m2.pasa(100);q.ctx.history.state=null;for(const hacer of q.oyentes.popstate)hacer({stopImmediatePropagation(){parado++}});
  assert.equal(await dicho,'cerrar');assert.deepEqual([parado,q.ctx.history.state,q.hoja()],[1,{ascension:'game'},null]);q.ctx.history=undefined;
  // Cerrada por el navegador sin avisar antes (atrás de Android): es un «no», como la X.
  for(let i=0;i<3;i++)q.M.anuncio(60);await m2.salta(2*DIA);q.final('daily','9');await m2.pasa(3*S);q.hoja().close();await m2.pasa(100);assert.equal(q.M.estado().ultimos.plus.noSeguidos,1);
  // Mientras llegaba el precio se ha cerrado el resumen: no sale ni gasta la del día.
  await m2.salta(2*DIA);const auto=q.M.estado().ultimaAuto;dicho=q.M.limite({modo:'daily',vale:()=>false});await m2.pasa(100);assert.equal(await dicho,'gratis');assert.equal(q.hoja(),null);assert.equal(q.M.estado().ultimaAuto,auto);
}

// ---------- En la app (Plus apagado): el gestor funciona para avisos y valorar, y de Plus no sale nada ----------
{
  // En la app plus-offers.js viaja vacío (scripts/ios/preparar-web.mjs): nadie registra la oferta.
  const m=aparato(),p=abrir(m,{app:true,ofertas:false}),avisos=p.pon('avisos',1,{puede:false}),valorar=p.pon('valorar',2,{dice:'visto'});
  for(let i=0;i<5;i++)p.M.anuncio(60);
  p.final('daily','2026-12-29');await m.pasa(3*S);assert.equal(valorar.veces,1);assert.equal(valorar.ctx.app,true);assert.equal(avisos.preguntas,1);
  assert.equal(await p.M.limite({modo:'daily',gratis:{texto:'Recargar 15 s y jugar'}}),'gratis');assert.equal(p.M.pedido('plus',{modo:'daily'}),false);assert.deepEqual(p.abiertos,[]);assert.equal(p.hojas.length,0);
  assert.equal(p.M.estado().anuncios7.veces,5,'Las esperas se apuntan igual');
  // Y aunque el archivo de la web llegara a cargarse, con Plus apagado no enseña nada.
  const m2=aparato(),p2=abrir(m2,{app:true});for(let i=0;i<5;i++)p2.M.anuncio(60);
  p2.final('daily','1');await m2.pasa(3*S);assert.equal(await p2.M.limite({modo:'daily',gratis:{texto:'x'}}),'gratis');assert.equal(p2.hoja(),null);assert.equal(p2.M.estado().ultimaAuto,0);
  // Ningún texto de la web viaja en el gestor (los nombres del código no los ve nadie; lo vigila entero tests/app-ios.test.mjs).
  for(const texto of FUENTE.momentos.replace(/^\s*\/\/.*$/gm,'').match(/'[^'\n]*'|`[^`]*`/g)||[])assert.doesNotMatch(texto,/Plus|PLUS|[Aa]nuncio|[Pp]ublicidad|Stripe/,texto);
}

// ---------- Al tocar «seguir»: la opción gratis hace lo de siempre, y a quien tiene algo pendiente no se le enseña ----------
{
  // Unos milisegundos y varias vueltas: con el ordenador cargado, una respuesta de mentira puede tardar más de una.
  const tic=async()=>{await new Promise(hecho=>setTimeout(hecho,5));for(let i=0;i<20;i++)await vuelta()};
  // Una página con el gestor, la hoja y las continuaciones, y un servidor que lleva un recibo. Aquí el reloj es el de verdad.
  async function pagina({servidor={},almacen={},gestor=true}={}){
    const m=aparato();Object.assign(m.almacen,almacen);const p=abrir(m);
    Object.assign(servidor,{seconds:15,pending:null,ready:false,free:false,plus:false,...servidor});
    Object.assign(p,{servidor,llamadas:[],anuncios:[],jugadas:0,avisos:[],slot:{dataset:{continueSlot:'ascension'},innerHTML:'',isConnected:true,closest:()=>null}});
    Object.assign(p.ctx,{todayKey:'2026-12-29',playerReady:Promise.resolve(),AbortSignal,setTimeout,clearTimeout,showToast:texto=>p.avisos.push(texto),escapeHtml:String,
      Ads:{rewarded:({seconds})=>new Promise(cierra=>p.anuncios.push({seconds,cierra}))},
      fetch:async(_,{body})=>{
        const {action,ticket}=JSON.parse(body);p.llamadas.push(action);
        const estado={date:'2026-12-29',seconds:servidor.seconds,ready:servidor.ready,waiting:servidor.pending,free:servidor.free,plus:servidor.plus};
        if(action==='estado')return Response.json(estado);
        if(action==='cancelar'){servidor.pending=null;return Response.json({})}
        if(action==='completar'){servidor.pending=null;servidor.ready=true;return Response.json({ticket})}
        if(servidor.ready||servidor.plus||servidor.free)return Response.json({...estado,watch:false});
        servidor.pending??='recibo-'+p.llamadas.length;return Response.json({...estado,watch:true,ticket:servidor.pending});
      }});
    if(!gestor)vm.runInContext('delete globalThis.Momentos;window.Momentos=undefined',p.ctx);
    vm.runInContext(FUENTE.seguir,p.ctx,{filename:'dist/continuations.js'});
    p.ctx.Continuations.register('ascension',()=>{p.jugadas++;servidor.ready=false});
    await tic();await tic();
    const boton={dataset:{watchContinue:'ascension'},textContent:' Ver anuncio de prueba · 15 s y jugar otra ascensión ',closest:busca=>busca==='[data-continue-slot]'?p.slot:null};
    p.botones={'[data-continue-slot="ascension"] [data-watch-continue]':boton};
    p.toca=async()=>{for(const hacer of p.oyentes.click)hacer({target:{closest:busca=>busca==='[data-watch-continue]'?boton:null}});await tic();await tic()};
    return p;
  }
  // Gratis: sale la hoja, se elige lo gratis y pasa exactamente lo de antes (anuncio, cobro y partida). La espera cumplida se apunta.
  let p=await pagina();assert.match(p.slot.innerHTML,/Ver anuncio de prueba · 15&nbsp;s y jugar otra ascensión/);
  await p.toca();assert.ok(p.hoja(),'Al tocar «seguir», la hoja');assert.match(p.hoja().html,/data-hoja="gratis">Ver anuncio de prueba · 15 s y jugar otra ascensión</);
  assert.deepEqual(p.llamadas,['estado'],'Hasta elegir no se pide nada');assert.equal(p.anuncios.length,0);
  await p.toca();assert.equal(p.hojas.length,1,'Un segundo toque no abre otra ni salta la hoja');assert.equal(p.anuncios.length,0);
  p.hoja().toca('gratis');await tic();await tic();assert.equal(p.anuncios.length,1);assert.equal(p.anuncios[0].seconds,15);assert.equal(p.M.estado().anuncios7.veces,0,'Aún no ha esperado nada');
  p.anuncios[0].cierra(true);await tic();await tic();await tic();
  assert.equal(p.jugadas,1);assert.deepEqual({...p.M.estado().anuncios7},{veces:1,segundos:15});assert.deepEqual(p.llamadas.filter(una=>una!=='estado'),['preparar','completar']);
  // El mismo día, otra vez: directo al anuncio, sin hoja.
  await p.toca();assert.equal(p.hoja(),null);assert.equal(p.anuncios.length,2);
  // Cerrarlo antes de tiempo no cuenta como esperado.
  p.anuncios[1].cierra(false);await tic();await tic();await tic();assert.equal(p.jugadas,1);assert.equal(p.M.estado().anuncios7.veces,1);assert.ok(p.llamadas.includes('cancelar'));
  // Cerrar la hoja o ir a Plus: ni anuncio, ni petición, ni partida.
  for(const [que,abre] of [['cerrar',0],['plus',1]]){
    p=await pagina();await p.toca();p.hoja().toca(que);await tic();await tic();
    assert.equal(p.anuncios.length,0,que);assert.deepEqual(p.llamadas,['estado']);assert.equal(p.jugadas,0);assert.equal(p.abiertos.length,abre);
  }
  // Con algo suyo esperando no se enseña la hoja: la partida gratis del día, una ya desbloqueada, un recibo a medias, Plus.
  for(const [que,servidor,almacen] of [['la gratis del día',{free:true}],['una desbloqueada',{ready:true}],['un recibo pendiente en el servidor',{pending:'recibo-x'}],['Plus según el servidor',{plus:true}],
    ['una espera ya cumplida',{pending:'recibo-y'},{'faraday:recibos':JSON.stringify({ascension:{date:'2026-12-29',ticket:'recibo-y',until:T0-MIN}})}]]){
    p=await pagina({servidor,almacen});await p.toca();await tic();
    assert.equal(p.hoja(),null,'Sin hoja con '+que);assert.equal(p.M.estado().ultimaAuto,0);assert.ok(p.jugadas===1||p.anuncios.length===1,que+': sigue como siempre');
  }
  // Duelos sin cupo (nadie ha tocado ese botón): si toca hoja, sale; si no, no se lanza nada solo.
  p=await pagina();p.ctx.Continuations.wanted('ascension');await tic();await tic();assert.ok(p.hoja());p.hoja().toca('gratis');await tic();await tic();assert.equal(p.anuncios.length,1);
  p.anuncios[0].cierra(true);await tic();await tic();await tic();
  p.ctx.Continuations.wanted('ascension');await tic();await tic();await tic();assert.equal(p.hoja(),null);assert.equal(p.anuncios.length,1,'Ya salió hoy: queda el botón, sin anuncio por su cuenta');
  // El resumen se cierra mientras llega el precio: ni hoja ni anuncio. Si se repinta con la hoja abierta, se sigue en el hueco nuevo.
  p=await pagina();let llega;p.ctx.PlusPage.precios=()=>new Promise(done=>{llega=done});await p.toca();p.slot.isConnected=false;llega(p.precios);await tic();await tic();
  assert.equal(p.hoja(),null);assert.equal(p.anuncios.length,0);assert.deepEqual(p.llamadas,['estado']);
  p=await pagina();await p.toca();p.slot.isConnected=false;p.slot={...p.slot,dataset:{continueSlot:'ascension'},isConnected:true};p.botones['[data-continue-slot="ascension"]']=p.slot;
  p.hoja().toca('gratis');await tic();await tic();p.anuncios[0].cierra(true);await tic();await tic();await tic();assert.equal(p.jugadas,1,'La espera cumplida acaba en partida');
  // El hueco del cupo se acaba de repintar y aún no tiene botón: se pinta y la hoja sale igual.
  p=await pagina();{const lleno=p.botones['[data-continue-slot="ascension"] [data-watch-continue]'];p.slot.innerHTML='';delete p.slot.dataset.continueKey;Object.defineProperty(p.botones,'[data-continue-slot="ascension"] [data-watch-continue]',{get:()=>p.slot.innerHTML?lleno:null})}
  p.ctx.Continuations.wanted('ascension');await tic();await tic();assert.ok(p.hoja());p.hoja().toca('cerrar');await tic();assert.equal(p.anuncios.length,0);
  // Si hay algo encima (otra ventana, una ronda), lo que no se ha tocado no sale; ni gasta la del día.
  p=await pagina();p.guia.encima=true;p.ctx.Continuations.wanted('ascension');await tic();await tic();assert.equal(p.hoja(),null);assert.equal(p.anuncios.length,0);assert.equal(p.M.estado().ultimaAuto,0);
  // Sin el gestor (no ha cargado), todo como antes.
  p=await pagina({gestor:false});await p.toca();assert.equal(p.anuncios.length,1);
}

// ---------- Cada juego avisa de su final una vez, y la portada carga el gestor antes que quien lo usa ----------
{
  const portada=leer('index.html'),orden=[...portada.matchAll(/<script[^>]+src="([^"]+)"/g)].map(uno=>uno[1]);
  assert.ok(orden.indexOf('momentos.js')>0&&orden.indexOf('momentos.js')<orden.indexOf('plus-offers.js')&&orden.indexOf('momentos.js')<orden.indexOf('continuations.js'));
  for(const [archivo,modo] of [['app.js',"modo:'daily'"],['tendencias.js',"modo:'trends'"],['archivo-vivo.js','modo: mode'],['duel.js',"modo:'duel'"]]){
    const codigo=leer(archivo);assert.equal(codigo.split("CustomEvent('faraday:final'").length-1,1,archivo+' avisa en un solo sitio');assert.ok(codigo.includes(modo),archivo);
  }
  assert.match(leer('guia.js'),/pantalla:\(\)=>\(\{ronda:clockRunning\(\),encima:/,'El gestor mide la pantalla con la vara de la guía');
}
console.log('momentos: un turno por final, 24 h, orden, «nada», pantalla libre, límite una al día, anuncios esperados, descansos, Plus, primer día, almacenamiento, medianoche, dos pestañas y app correctos');
