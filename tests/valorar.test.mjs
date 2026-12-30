// Cuándo pide la app de iOS la valoración de la App Store (dist/app-ios-valorar.js), con reloj, teléfono y Momentos de mentira.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const leer=ruta=>fs.readFileSync(new URL('../'+ruta,import.meta.url),'utf8'),GUION=leer('dist/app-ios-valorar.js');
const vuelta=()=>new Promise(listo=>setImmediate(listo)),mas=(dia,n)=>new Date(Date.parse(dia)+n*864e5).toISOString().slice(0,10);
const HOY='2027-03-10';

async function abrir({app={},guion=GUION,estado={},momentos=true,storage={},version='1.0.0',pedir=async()=>({pedida:true}),racha=0,hoy=HOY,plugin=true,lleno=false}={}){
  const oyentes={},puestos=[],plazos=new Map();let cuenta=0;
  const p={hoy,storage,puestos,pedidas:0,registros:[],version,racha,estado:{desde:'2027-01-01',primerDia:false,diasJugados:20,ultimos:{},anuncios7:{veces:0,segundos:0},falloHoy:false,...estado},
    emite(donde,nombre,evento={}){for(const hacer of oyentes[donde+nombre]||[])hacer(evento)},plazos(){for(const [id,hacer] of [...plazos]){plazos.delete(id);hacer()}}};
  const oir=donde=>(nombre,hacer)=>(oyentes[donde+nombre]??=[]).push(hacer),Momentos={registrar:(id,uno)=>p.registros.push([id,uno]),estado:()=>p.estado};
  class Reloj extends Date{constructor(...datos){super(...(datos.length?datos:[p.hoy+'T12:00:00Z']))}}
  const ctx={Date:Reloj,Intl,console,localStorage:{getItem:clave=>storage[clave]??null,setItem(clave,valor){if(lleno)throw Error('lleno');storage[clave]=String(valor)}},
    document:{readyState:'interactive',addEventListener:oir('d:'),querySelectorAll:()=>[{append(){assert.fail('La lista del menú es la última')}},{append:uno=>puestos.push(uno)}],createElement:()=>({innerHTML:''})},addEventListener:oir('w:'),
    setTimeout:(hacer,_,...datos)=>{plazos.set(++cuenta,()=>hacer(...datos));return cuenta},clearTimeout:id=>plazos.delete(id),Progress:{streak:()=>p.racha},
    Capacitor:{Plugins:{App:{getInfo:async()=>({version:p.version})},...(plugin&&{Valorar:{pedir:()=>{p.pedidas++;return pedir()}}})}}};
  if(app)ctx.FaradayApp={ios:true,conectada:true,...app};if(momentos)ctx.Momentos=Momentos;
  ctx.window=ctx;vm.runInNewContext(guion,ctx);await vuelta();
  p.ctx=ctx;p.llegaMomentos=()=>{ctx.Momentos=Momentos};
  p.puede=(mas={})=>p.registros[0][1].puede({modo:'duel',id:'x',bueno:true,puntos:0,hoy:p.hoy,app:true,...mas});p.mostrar=()=>p.registros[0][1].mostrar({modo:'duel',bueno:true,hoy:p.hoy});
  return p;
}
const intentos=(...lista)=>({'faraday:valorar':JSON.stringify({intentos:lista.map(([dia,version])=>({dia,version}))})});

// Solo en la app, y una sola vez, llegue Momentos antes, después o nunca.
{
  for(const app of [null,{ios:false}])assert.equal((await abrir({app})).registros.length,0);
  let p=await abrir();const [id,{orden,familia}]=p.registros[0];assert.deepEqual([id,orden,familia],['valorar',2,'valorar']);p.emite('w:','load');p.emite('w:','faraday:final');assert.equal(p.registros.length,1);
  p=await abrir({momentos:false});p.emite('w:','load');assert.equal(p.registros.length,0);p.llegaMomentos();p.emite('w:','faraday:final');assert.equal(p.registros.length,1);assert.equal(p.puede(),true);
}
// El final: bueno, o la racha que cumple semana con el reto.
{
  let p=await abrir();assert.equal(p.puede(),true);assert.equal(p.puede({bueno:false}),false);
  for(const [racha,vale] of [[0,false],[6,false],[7,true],[8,false],[14,true]]){p.racha=racha;assert.equal(p.puede({modo:'daily',bueno:false}),vale,`racha de ${racha}`)}
  p.racha=7;assert.equal(p.puede({modo:'trends',bueno:false}),false,'La racha es del reto');
}
// Cada condición, por separado.
for(const [que,estado,vale] of [
  ['4 días jugados',{diasJugados:4},false],['5 días jugados',{diasJugados:5},true],['6 días desde el primero',{desde:mas(HOY,-6)},false],['7 días desde el primero',{desde:mas(HOY,-7)},true],
  ['sin saber el primero',{desde:''},false],['un fallo hoy',{falloHoy:true},false],['Plus hoy',{ultimos:{plus:{ultimo:HOY}}},false],['Plus hoy, en milisegundos',{ultimos:{plus:{ultimo:Date.parse(HOY+'T09:00:00Z')}}},false],
  ['la página de Plus abierta hoy',{ultimos:{plus:{ultimo:0,pedido:Date.parse(HOY+'T09:00:00Z')}}},false],
  ['Plus ayer',{ultimos:{plus:{ultimo:mas(HOY,-1)}}},true],['valorar hace 119 días según Momentos',{ultimos:{valorar:{ultimo:mas(HOY,-119)}}},false],['hace 120',{ultimos:{valorar:{ultimo:mas(HOY,-120)}}},true]])
  assert.equal((await abrir({estado:{desde:'2026-01-01',...estado}})).puede(),vale,que);
for(const [que,mio,vale] of [['119 días',[[mas(HOY,-119),'0.9']],false],['120 días',[[mas(HOY,-120),'0.9']],true],['la misma versión',[[mas(HOY,-300),'1.0.0']],false],
  ['un intento con fecha futura',[[mas(HOY,900),'0.9']],true],['tres en un año',[[mas(HOY,-364),'0.7'],[mas(HOY,-244),'0.8'],[mas(HOY,-124),'0.9']],false],['la primera ya tiene un año',[[mas(HOY,-365),'0.7'],[mas(HOY,-244),'0.8'],[mas(HOY,-124),'0.9']],true]])
  assert.equal((await abrir({storage:intentos(...mio)})).puede(),vale,que);
assert.equal((await abrir({app:{conectada:false}})).puede(),false,'Sin conexión');assert.equal((await abrir({plugin:false})).puede(),false,'Una app sin el complemento');assert.equal((await abrir({version:''})).puede(),false,'Sin saber la versión');
for(const roto of ['{','null','[]','{"intentos":7}','{"intentos":[null,{"dia":"x"}]}'])assert.equal((await abrir({storage:{'faraday:valorar':roto}})).puede(),true,roto);

// Un fallo o un cobro apagan ese día y nada más. Un corte de un instante no cuenta.
for(const [que,pasa,vale] of [['sin red',p=>{p.emite('d:','faraday:red',{detail:{conectada:false}});p.plazos();p.emite('d:','faraday:red',{detail:{conectada:true}})},false],
  ['un instante sin red',p=>{p.emite('d:','faraday:red',{detail:{conectada:false}});p.emite('d:','faraday:red',{detail:{conectada:true}});p.plazos()},true],
  ['un error',p=>p.emite('w:','error',{error:Error('x')}),false],['una foto que no carga',p=>p.emite('w:','error',{}),true],['un cobro',p=>p.emite('d:','faraday:cobro'),false]]){
  const p=await abrir();pasa(p);assert.equal(p.puede(),vale,que);
  assert.equal((await abrir({storage:p.storage})).puede(),vale,que+', al volver a abrir');p.hoy=mas(HOY,1);assert.equal(p.puede(),true,que+', al día siguiente');
}

// Pedirla gasta el turno; no poder pedirla, no.
{
  let p=await abrir();assert.equal(await p.mostrar(),'visto');assert.deepEqual(JSON.parse(p.storage['faraday:valorar']).intentos,[{dia:HOY,version:'1.0.0'}]);assert.equal(p.puede(),false);
  for(const pedir of [async()=>({pedida:false}),async()=>{throw Error('no')},async()=>undefined]){p=await abrir({pedir});assert.equal(await p.mostrar(),'nada');assert.equal(p.puede(),true)}
  p=await abrir({lleno:true});assert.equal(await p.mostrar(),'nada');assert.equal(p.pedidas,0,'Si no se puede apuntar, no se pide');
}
// Dos años jugando a diario, con una versión nueva cada semana: nunca más de tres en 365 días ni dos a menos de 120.
{
  const storage={},dias=[];
  for(let n=0;n<730;n++){const p=await abrir({storage,hoy:mas(HOY,n),version:'2.'+Math.floor(n/7)});if(p.puede()&&await p.mostrar()==='visto')dias.push(n)}
  assert.deepEqual(dias,[0,120,240,365,485,605]);
  const quieta={};let veces=0;for(let n=0;n<730;n++){const p=await abrir({storage:quieta,hoy:mas(HOY,n)});if(p.puede()&&await p.mostrar()==='visto')veces++}
  assert.equal(veces,1,'Sin versión nueva, una y no más');
}
// Con el gestor de verdad (dist/momentos.js): los mismos datos, el mismo turno y las mismas 24 h.
{
  const REAL=new vm.Script(leer('dist/momentos.js')),MIO=new vm.Script(GUION),VISTA='#duel-shell:not([hidden])[data-screen=end]',H=36e5;
  // Un teléfono: cada `abre` es entrar otra vez en la app con lo guardado. El reloj solo avanza con pasa().
  const telefono=(almacen={})=>{
    const t={ahora:Date.parse('2027-01-01T10:00:00Z'),almacen,pedidas:[],version:'1.0',plus:0,quierePlus:false};
    t.abre=async()=>{
      const oyentes={},relojes=new Map();let cuenta=0;t.relojes=relojes;
      const oir=(nombre,hacer)=>(oyentes[nombre]??=[]).push(hacer);t.lanza=(type,mas={})=>{for(const hacer of [...oyentes[type]||[]])hacer({type,...mas})};
      class Reloj extends Date{constructor(...datos){super(...(datos.length?datos:[t.ahora]))}static now(){return t.ahora}}
      const pon=(hacer,ms=0,cada=0)=>{relojes.set(++cuenta,{a:t.ahora+ms,cada,hacer});return cuenta},quita=id=>relojes.delete(id);
      const ctx={Date:Reloj,Intl,console:{warn:assert.fail},Event:class{constructor(type){this.type=type}},localStorage:{getItem:clave=>almacen[clave]??null,setItem(clave,valor){almacen[clave]=String(valor)},key:i=>Object.keys(almacen)[i]??null,get length(){return Object.keys(almacen).length}},
        document:{readyState:'complete',hidden:false,addEventListener:oir,dispatchEvent:({type})=>t.lanza(type),querySelector:busca=>busca===VISTA?{}:null,querySelectorAll:()=>[]},addEventListener:oir,
        setTimeout:pon,clearTimeout:quita,setInterval:(hacer,ms)=>pon(hacer,ms,ms),clearInterval:quita,Progress:{streak:()=>0},FaradayApp:{ios:true,conectada:true},
        Capacitor:{Plugins:{App:{getInfo:async()=>({version:t.version})},Valorar:{pedir:async()=>{t.pedidas.push(new Date(t.ahora).toISOString().slice(0,10));return {pedida:true}}}}}};
      ctx.window=ctx;vm.createContext(ctx);REAL.runInContext(ctx);MIO.runInContext(ctx);t.M=ctx.Momentos;
      ctx.Momentos.registrar('plus',{orden:3,puede:()=>t.quierePlus,mostrar:async()=>{t.plus++;return 'no'}});await vuelta();
    };
    t.pasa=async ms=>{for(const fin=t.ahora+ms;t.ahora<fin;){t.ahora+=250;for(const [id,uno] of [...t.relojes])if(uno.a<=t.ahora&&t.relojes.has(id)){if(uno.cada)uno.a+=uno.cada;else t.relojes.delete(id);uno.hacer()}await vuelta()}};
    let n=0;t.duelo=async(bueno=true)=>{t.lanza('faraday:final',{detail:{modo:'duel',id:'d'+Object.keys(almacen).length+t.ahora+n++,puntos:40,bueno}});await t.pasa(2000)};
    t.manana=async(dias=1)=>{t.ahora+=dias*24*H;await t.abre()};
    return t;
  };
  // Cinco días jugados y siete desde el primero; con un final malo no; sale una vez y ese día tampoco sale Plus.
  const jugado=async()=>{const t=telefono();await t.abre();for(let i=0;i<4;i++){await t.duelo();await t.manana()}t.ahora+=3*24*H;await t.abre();return t};
  let t=await jugado();assert.equal(t.pedidas.length,0);await t.duelo(false);assert.equal(t.pedidas.length,0,'Tras perder, no');
  t.quierePlus=true;await t.duelo();assert.deepEqual(t.pedidas,['2027-01-08']);assert.equal(t.plus,0);
  await t.duelo();t.ahora+=6*H;await t.duelo();assert.equal(t.pedidas.length,1);assert.equal(t.plus,0,'El día de la valoración no sale Plus');
  await t.manana();await t.manana();await t.duelo();assert.equal(t.plus,1,'Otro día, sí');assert.equal(t.pedidas.length,1);
  // Un corte de red de verdad, un error o un cobro apagan ese día; un corte de un instante, no.
  for(const [que,pasa,vale] of [['sin red',async()=>{t.lanza('faraday:red',{detail:{conectada:false}});await t.pasa(2000);t.lanza('faraday:red',{detail:{conectada:true}})},false],['un error',async()=>t.lanza('error',{error:Error('x')}),false],
    ['un cobro',async()=>t.lanza('faraday:cobro'),false],['un instante sin red',async()=>{t.lanza('faraday:red',{detail:{conectada:false}});t.lanza('offline');await t.pasa(500);t.lanza('faraday:red',{detail:{conectada:true}});t.lanza('online')},true]]){
    t=await jugado();await pasa();await t.duelo();assert.equal(t.pedidas.length,vale?1:0,que);
    if(!vale){await t.manana();await t.duelo();assert.equal(t.pedidas.length,1,que+', al día siguiente')}
  }
  // Dos años a diario con versión nueva cada mes: tres en cualquier año y nunca dos a menos de 120 días.
  t=telefono();for(let i=0;i<730;i++){if(i%30===0){t.version='1.'+i/30;await t.abre()}await t.duelo();t.ahora+=24*H-2000}
  const dias=t.pedidas.map(dia=>Date.parse(dia)/864e5);assert.equal(dias.length,6);assert.ok(dias.every((dia,i)=>(!i||dia-dias[i-1]>=120)&&(i<3||dia-dias[i-3]>=365)));
}
// El menú: escondida sin número de tienda; con él, abre la ficha para escribir la opinión.
{
  assert.equal(GUION.match(/const TIENDA='\d*';/g).length,1);
  const menu=async numero=>{const p=await abrir({guion:GUION.replace(/const TIENDA='\d*'/,`const TIENDA='${numero}'`)});p.emite('d:','DOMContentLoaded');return p.puestos};
  assert.equal((await menu('')).length,0);const [fila]=await menu('1234567890');assert.match(fila.innerHTML,/href="https:\/\/apps\.apple\.com\/app\/id1234567890\?action=write-review"/);assert.match(fila.innerHTML,/Valorar Faraday/);
}
// El complemento: el mismo nombre en Swift, en la página y en el proyecto, con la API que no está retirada.
{
  const swift=leer('ios-app/ios/App/App/ValorarPlugin.swift');assert.match(swift,/jsName = "Valorar"/);assert.match(swift,/name: "pedir"/);assert.match(swift,/AppStore\.requestReview\(in:/);assert.doesNotMatch(swift,/SKStoreReviewController/);
  assert.match(leer('ios-app/ios/App/App/CapacitorView.swift'),/registerPluginInstance\(ValorarPlugin\(\)\)/);assert.match(leer('ios-app/ios/App/App.xcodeproj/project.pbxproj'),/ValorarPlugin\.swift in Sources/);
}
console.log('valorar: bien');
