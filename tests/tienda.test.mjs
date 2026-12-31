// Prueba la tienda y las pistas cobradas por el servidor (lib/catalogo.mjs y lib/comunidad.mjs, decisión 0062), a través
// de la API, con una cuenta falsa. No usa red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {PIECES,HINT_COST,catalogProblem} from '../lib/catalogo.mjs';
import {REASONS} from '../lib/comunidad.mjs';

// El catálogo del servidor es el del navegador: mismas piezas de pago y mismos precios.
assert.equal(catalogProblem,null);
{
  const page={};page.window=page;vm.createContext(page);vm.runInContext(fs.readFileSync(new URL('../dist/avatar.js',import.meta.url),'utf8'),page);
  const paid=page.Avatar.CATALOG.filter(item=>item.price>0&&!item.level&&!item.casi&&!item.circuito);
  assert.equal(PIECES.size,paid.length);assert.ok(PIECES.size>300);
  for(const item of paid)assert.equal(PIECES.get(item.slot+':'+item.id).price,item.price);
  for(const item of page.Avatar.CATALOG.filter(item=>item.level||item.casi||item.circuito||item.pase||!item.price))assert.equal(PIECES.has(item.slot+':'+item.id),false,'Lo que se gana o es gratis no se vende');
}
// La ampliación del armario (decisión 0146): avisa si alguien añade mal una pieza. GRID = la rejilla acordada por apartado, con la
// que está medida la economía: cuántas gratis, a qué niveles y a qué precios. pack = archivo de dist/armario con los dibujos.
// Desde la decisión 0149 la ampliación no tiene ninguna gratis: las que lo eran cuestan 50–80 (trajes 150; pieles 80–100).
{
  const page={};page.window=page;vm.createContext(page);vm.runInContext(fs.readFileSync(new URL('../dist/avatar.js',import.meta.url),'utf8'),page);
  const all=Array.from(page.Avatar.CATALOG),wide=all.filter(item=>item.wide),gestures=wide.filter(item=>item.slot==='emote');
  const shared=[60,80,100,120,150,180,220,260,320,400,500,600,700,900,1200,1500,2000],both=['hombre','mujer'],any=[null];
  const GRID=[
    ['skins','costume',any,0,[14,24,40,60],[700,700,900,900,1000,1000,1200,1200,1400,1400,1600,1600,1800,2000,2400,3000]],
    ['trajes','outfit',both,0,[7,20,36],[150,150,150,200,250,300,350,400,450,500,600,700,800,900,1200,1500,2000]],
    ['zapatillas','shoes',both,0,[4,16,32],[50,60,80,100,120,150,180,200,250,280,320,380,450,550,700,900,1500]],
    ['peinados','hair',both,0,[9,28],[50,50,60,60,80,80,80,80,100,120,140,160,180,200,240,280,320,380]],
    ['tintes','hairColor',any,0,[12,45],[50,50,50,50,60,60,60,60,60,80,80,80,100,120,150,180,220,300]],
    ['gafas','glasses',both,0,[6,22,38],[60,60,60,60,60,80,100,120,140,160,180,220,260,320,400,550,800]],
    ['cuello','neck',both,0,[11,26,43],[50,60,60,60,60,80,100,120,140,160,180,220,260,320,400,550,800]],
    ['extras','extra',both,0,[13,30,50],[50,50,60,60,80,100,120,150,180,220,260,320,400,500,650,900,1400]],
    ['caras','face',both,0,[21,35],[50,50,50,60,60,60,60,60,80,100,120,150,180,220,260,320,400,550]],
    ['pieles','skin',any,0,[18,34,55],[80,80,80,80,80,80,80,80,100,100,120,150,200,250,300,400,600]],
    ['celebraciones','emote',any,0,[17,29,42],shared],['emotes','emote',any,0,[19,33,48],shared]
  ];
  // Los dibujos, sin 3D: cada archivo recibe unas herramientas de mentira y solo se mira qué piezas trae.
  const fake=()=>new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>1:key===Symbol.iterator?function*(){}:fake(),apply:()=>fake(),construct:()=>fake(),set:()=>true}),made={};
  for(const [pack] of GRID)made[pack]=(await import('../dist/armario/'+pack+'.js')).default(fake());
  // Las del pase de batalla van fuera de la rejilla: no pasan nunca a la tienda (pase(), en dist/avatar.js).
  const sorted=list=>[...list].sort((a,b)=>a-b).join(),grid=wide.filter(item=>!item.pase);let count=0;
  for(const [pack,slot,bodies,free,levels,prices] of GRID)for(const body of bodies){
    const list=grid.filter(item=>item.slot===slot&&(!body||item.for===body)&&(slot!=='emote'||Object.hasOwn(made[pack].clips,item.id))),where=pack+(body?' de '+body:'');count+=list.length;
    assert.equal(sorted(list.filter(item=>item.price).map(item=>item.price)),sorted(prices),'Precios fuera de la rejilla en '+where);
    assert.equal(sorted(list.filter(item=>item.level).map(item=>item.level)),sorted(levels),'Niveles fuera de la rejilla en '+where);
    assert.equal(list.filter(item=>!item.price&&!item.level).length,free,'Piezas gratis de más o de menos en '+where);
  }
  assert.equal(count,grid.length,'Hay una pieza de la ampliación en un hueco que no está en la rejilla o un gesto sin dibujo');
  const ids=new Set(),names=new Map();
  for(const item of all){
    const key=item.slot+':'+item.id,name=item.name.toLowerCase();
    assert.ok(!ids.has(key),'Identificador repetido: '+key);ids.add(key);
    // Entre las de siempre sí hay nombres compartidos (la misma prenda en los dos cuerpos); los de la ampliación son únicos.
    if(names.has(name))assert.ok(!item.wide&&!names.get(name).wide,'Nombre repetido: «'+item.name+'» en '+key);names.set(name,item);
  }
  for(const item of wide){
    const key=item.slot+':'+item.id;
    assert.match(item.id,/^[a-z0-9-]{1,28}$/,'Identificador no válido (el servidor lo descartaría): '+key);
    assert.ok([...item.name].length<=26,'Nombre de más de 26 letras: '+item.name);
    const drawings=[...Object.values(item.set||{}),...(item.extras||[])].filter(value=>typeof value==='string'&&value.includes('/'));
    if(item.slot!=='emote')assert.ok(drawings.length||(['hairColor','skin'].includes(item.slot)&&item.color),'Pieza sin dibujo: '+key);
    for(const one of drawings){const [pack,id]=one.split('/');assert.ok(made[pack]&&Object.hasOwn(made[pack],id),'Falta el dibujo '+one+' de '+key)}
  }
  for(const item of gestures){
    const clip=(made.celebraciones.clips[item.id]||made.emotes.clips[item.id]);
    assert.ok(clip.d>0&&typeof clip.f==='function','Gesto sin movimiento: '+item.id);
    assert.ok(clip.still>=0&&clip.still<=1,'Gesto sin foto fija (still, de 0 a 1): '+item.id);
    assert.ok([...(item.label||item.name)].length<=12,'El nombre corto pasa de 12 letras: '+(item.label||item.name));
  }
  // Los dibujos se piden sueltos y a destiempo: guardarlos mucho tiempo mezclaría los de una versión con el catálogo de otra.
  const {headers}=JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
  for(const {source,headers:list} of headers)if(new RegExp('^'+source+'$').test('/armario/trajes.js'))for(const one of list)assert.doesNotMatch(one.value,/immutable|stale|max-age=[1-9]/,'dist/armario no se guarda en caché sin preguntar');
}
// El armario casi todo de pago (decisión 0149): solo el aspecto de salida, unas pocas variaciones, los colores de pelo y de piel
// básicos y tres gestos. «Nada» y «Ninguno» (sin id) no son piezas; lo que se gana, las ediciones y la de Plus van aparte.
{
  const page={};page.window=page;vm.createContext(page);vm.runInContext(fs.readFileSync(new URL('../dist/avatar.js',import.meta.url),'utf8'),page);
  const {Avatar}=page,all=Array.from(Avatar.CATALOG),pieces=all.filter(item=>item.id&&!Avatar.earned(item)&&!item.edition&&!item.plus);
  const free=pieces.filter(item=>!item.price).map(item=>item.slot+':'+item.id);
  const expected=['top:cam-blanca','top:cam-negra','bottom:ancho-lavado','shoes:skate-blanco','hair:puntas','hair:rizos','hair:calvo','face:chulo','face:feliz',
    'top:mj-top-blanco','top:mj-top-negro','bottom:mj-ancho-lavado','shoes:mj-skate-blanco','hair:mj-liso','hair:mj-ondas','hair:mj-calva','face:mj-chula','face:mj-feliz',
    ...['negro','castano','rubio','pelirrojo','gris'].map(id=>'hairColor:'+id),...['clara','miel','tostada','canela','cacao','ebano'].map(id=>'skin:'+id),
    'emote:saludo','emote:salto','emote:encoger'];
  assert.equal(expected.length,32);assert.deepEqual([...free].sort(),[...expected].sort(),'Lo único que sigue gratis');
  // El aspecto de salida de cada cuerpo es el de siempre y está entero entre lo gratis.
  for(const body of ['hombre','mujer']){
    const look=Avatar.defaults(body);
    for(const [slot] of Avatar.SLOTS){const item=Avatar.find(slot,look[slot]);assert.ok(item&&!item.price&&!Avatar.earned(item),`El aspecto de salida de ${body} usa una pieza que no es gratis: ${slot}:${look[slot]}`)}
  }
  assert.equal(Avatar.DEFAULT.top,'cam-blanca');assert.equal(Avatar.defaults('mujer').hair,'mj-liso');
  // Lo que dejó de ser gratis: 93 piezas baratas, ninguna por encima de la más barata que ya se pagaba en su apartado.
  const basic=all.filter(item=>item.freeUntil===149),before=all.filter(item=>item.price>0&&item.freeUntil!==149&&!Avatar.earned(item));
  assert.equal(basic.length,93);assert.equal(all.filter(item=>item.freeUntil===147).length,7);
  for(const item of basic){
    const key=item.slot+':'+item.id,cheapest=Math.min(...before.filter(one=>one.slot===item.slot&&one.for===item.for).map(one=>one.price));
    assert.ok(item.price>0&&item.price<=cheapest,`${key} cuesta ${item.price} y lo más barato de su apartado, ${cheapest}`);
    if(item.slot==='outfit')assert.equal(item.price,150);
    else if(item.slot==='skin')assert.ok(item.price>=80&&item.price<=120,key);
    else assert.ok([50,60,80].includes(item.price)&&Avatar.rarity(item)==='comun',key);
    assert.ok(PIECES.has(key),'Se vende y sale en cofres: '+key);
  }
  // Las filas con pareja cuestan lo mismo en los dos cuerpos.
  const bySlot=body=>basic.filter(item=>item.for===body).map(item=>item.slot+' '+item.price).sort();
  assert.deepEqual(bySlot('hombre'),bySlot('mujer'));
}
assert.ok(fs.readFileSync(new URL('../dist/pistas.js',import.meta.url),'utf8').includes(`COST=${HINT_COST}`));
assert.ok(JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url),'utf8')).functions['api/index.mjs'].includeFiles.includes('dist/avatar.js'),'En Vercel la función necesita dist/avatar.js');
assert.ok(!REASONS.includes('tienda')&&!REASONS.includes('pistas'));

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-tienda-'));
const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const api=createApi({playedDays:async()=>200,store:fileStore(path.join(directory,'answers.json')),persistDays:false,now:()=>Date.parse('2026-11-16T09:00:00Z'),auth,log:()=>{}});
async function post(body,player){
  const headers={'Content-Type':'application/json'};if(player)headers.cookie='faraday_sesion='+player;
  const response=await api.handle(new Request('http://casi.test/api/progreso',{method:'POST',headers,body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
try{
  const luis=randomUUID(),ana=randomUUID();
  const [cheap,price]=[...PIECES].map(([key,piece])=>[key,piece.price]).sort((a,b)=>a[1]-b[1])[0];
  const [dear,dearPrice]=[...PIECES].map(([key,piece])=>[key,piece.price]).sort((a,b)=>b[1]-a[1])[0];
  await post({action:'guardar',state:{v:1},delta:price+HINT_COST+10},luis);
  const buy=(player,item)=>post({action:'comprar',item},player),coinsOf=async player=>(await post({action:'leer'},player)).data.coins;

  // Comprar: cobra el precio del catálogo, apunta la pieza y no deja comprarla dos veces.
  assert.equal((await buy(null,cheap)).status,401);
  for(const bad of ['top:no-existe','x',null,42,'hat:corona'])assert.equal((await buy(luis,bad)).status,400,'Solo piezas de pago del catálogo: '+bad);
  assert.equal((await buy(luis,dear)).data.code,'saldo');assert.ok(dearPrice>price+HINT_COST+10);
  let r=await buy(luis,cheap);
  assert.deepEqual(r.data,{coins:HINT_COST+10,item:cheap,price});
  assert.equal((await buy(luis,cheap)).data.code,'tienes');
  assert.deepEqual((await post({action:'inventario'},luis)).data.items,[{item:cheap,source:'tienda'}]);
  assert.deepEqual((await post({action:'inventario'},ana)).data.items,[],'El inventario es de cada jugador');
  assert.equal(await coinsOf(luis),HINT_COST+10,'El navegador no decide el precio: lo pone el servidor');

  // Un gesto se compra como cualquier pieza; los que se ganan por nivel y los gratis no se venden.
  const eva=randomUUID(),dance=PIECES.get('emote:robot').price;await post({action:'guardar',state:{v:1},delta:dance+5},eva);
  assert.equal((await buy(eva,'emote:salto')).status,400);
  assert.deepEqual((await buy(eva,'emote:robot')).data,{coins:5,item:'emote:robot',price:dance});
  assert.equal((await buy(eva,'emote:robot')).data.code,'tienes');assert.equal((await buy(eva,'emote:dab')).data.code,'saldo');

  // Pista: 100 ≈, una vez por pregunta.
  assert.equal((await post({action:'pista',question:'piloto-v2-2'},null)).status,401);
  assert.equal((await post({action:'pista',question:'no vale'},luis)).status,400);
  r=await post({action:'pista',question:'piloto-v2-2'},luis);assert.deepEqual(r.data,{coins:10});
  assert.deepEqual((await post({action:'pista',question:'piloto-v2-2'},luis)).data,{coins:10},'La misma pista no se cobra dos veces');
  assert.equal((await post({action:'pista',question:'piloto-v2-5'},luis)).data.code,'saldo');

  // El libro lo cuenta todo y suma el saldo.
  const moves=(await post({action:'movimientos'},luis)).data.moves;
  assert.deepEqual(moves.slice(0,2).map(move=>[move.reason,move.amount,move.source,move.ref]),[['pistas',-HINT_COST,'servidor','piloto-v2-2'],['tienda',-price,'servidor',cheap]]);
  assert.equal(moves.reduce((sum,move)=>sum+move.amount,0),10);

  console.log('tienda: OK');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
