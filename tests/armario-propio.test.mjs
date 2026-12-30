// Todo lo del armario es de Faraday (decisión 0165): ni nombres, ni logotipos, ni personajes de otros.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {PROHIBIDAS} from '../scripts/ios/textos.mjs';
import {MARCAS,simbolo} from '../dist/avatar-logos.js';

const DIST=new URL('../dist/',import.meta.url),leer=nombre=>fs.readFileSync(new URL(nombre,DIST),'utf8');
// La lista de la app, más los nombres que solo saldrían en el código. Lo que va en minúsculas o con guion es un identificador.
const LISTA=PROHIBIDAS.filter(([grupo])=>/ ajen[oa]s$/.test(grupo)).map(([,patrón])=>patrón);
const EXTRA=/\b(?:Swoosh|Jumpman|TNF|Trefoil|Marvel|Disney|Pixar|Tesla|Lacoste|Champion|Carhartt|Stüssy|Louis Vuitton|Prada|Versace|Dior|Chanel|Balmain|Umbro|Kappa|Asics|Crocs|Ugg|Birkenstock|Patagonia|Columbia|Tommy Hilfiger|Ralph Lauren|Calvin Klein|Hogwarts|Star Wars|Hello Kitty|Naruto|Zelda|Lego)\b/;
const ajena=texto=>[...LISTA,EXTRA].map(patrón=>patrón.exec(texto)?.[0]).find(Boolean);
assert.equal(LISTA.length,2,'La lista de marcas y la de personajes siguen en scripts/ios/textos.mjs');
for(const uno of ['Camiseta Nike blanca','Aviador Ray-Ban',"Falda Levi's",'Gorro The North Face','Spiderman','Sudadera Tesla','// el swoosh, en Jumpman'])assert.ok(ajena(uno),'La comprobación reconoce: '+uno);
for(const uno of ['Camiseta Inercia blanca','Gorra Por Poco con dardo','nike-dunk','costume:spiderman'])assert.equal(ajena(uno),undefined,'Y deja pasar: '+uno);

// 1. Los nombres, en la web y en la app. Las piezas con acabado heredan el de la normal.
const abrir=app=>{const page={};page.window=page;if(app)page.FaradayApp={ios:true};vm.runInNewContext(leer('avatar.js'),page);return page.Avatar};
const web=abrir(false),app=abrir(true);
for(const Avatar of [web,app])for(const {slot,id,name} of Avatar.CATALOG)assert.equal(ajena(name),undefined,`${slot}:${id} se llama «${name}»`);
assert.deepEqual(Array.from(app.CATALOG.filter(({name},i)=>name!==web.CATALOG[i].name),({id})=>id),['plus-rayo','mj-plus-rayo'],'Un solo armario: la app solo cambia el nombre de la sudadera de suscriptor');

// 2. Los logotipos: cada prenda de marca lleva una de las seis de la casa, y todas se usan.
assert.deepEqual([...MARCAS].sort(),['calambre','hilo','inercia','leyden','pararrayos','porpoco']);
const usadas=new Set();
for(const {slot,id,set={}} of web.CATALOG)for(const marca of [set.print?.[0]==='@'&&set.print.slice(1).split('/')[0],set.hatBrand,set.bottomLogo,set.shoesLogo].filter(Boolean)){
  assert.ok(MARCAS.includes(marca),`${slot}:${id} lleva el logotipo «${marca}», que no es de la casa`);usadas.add(marca);
}
assert.equal(usadas.size,MARCAS.length,'Hay prendas de las seis marcas');
// Por Poco es un aro abierto con la bola fuera. Un aro cerrado con un punto dentro, o rojo sobre crema, es la diana de otra marca.
{
  const arcos=[],lienzo=new Proxy({},{get:(_,uno)=>uno==='arc'?(...datos)=>arcos.push(datos):()=>{},set:()=>true});simbolo(lienzo,'porpoco','#000');
  const [aro,bola,...más]=arcos;assert.equal(más.length,0);assert.ok(Math.abs(aro[4]-aro[3])<5.2,'El aro deja un hueco');assert.ok(Math.hypot(bola[0]-aro[0],bola[1]-aro[1])>aro[2],'La bola está fuera del centro');
  for(const {slot,id,set={}} of web.CATALOG)if([set.print?.slice(1).split('/')[0],set.hatBrand,set.shoesLogo].includes('porpoco')){
    const colores=[set.topColor,set.trimColor,set.hatColor,set.hatTrim,set.hatLogoColor,set.shoesColor,set.shoesTrim].filter(Boolean);
    assert.ok(!(colores.some(uno=>/^(rojo|coral|burdeos|fucsia)$/.test(uno))&&colores.some(uno=>/^(blanco|crema)$/.test(uno))),`${slot}:${id} junta rojo y blanco: ${colores}`);
  }
}

// 3. El código que dibuja, con sus comentarios: es público y se lee.
const dibujan=['avatar.js','avatar3d.js','avatar-logos.js','avatar-skins.js','armario.js','circuito.js',...fs.readdirSync(new URL('armario/',DIST)).filter(uno=>uno.endsWith('.js')).map(uno=>'armario/'+uno)];
for(const archivo of dibujan.filter(uno=>fs.existsSync(new URL(uno,DIST))))for(const [i,línea] of leer(archivo).split('\n').entries())assert.equal(ajena(línea),undefined,`dist/${archivo}:${i+1}`);

// 4. Lo comprado antes sigue valiendo: los identificadores de siempre existen y se resuelven a algo que se dibuja.
const SIEMPRE={shoes:['nike-dunk','jordan-1','converse-chuck','martens','timberland','mj-nb-530'],top:['cam-nike-blanca','sud-gucci-negra','plu-tnf-negro','mj-top-supreme'],bottom:['cha-adidas','mj-falda-levis'],hat:['plana-supreme','pesca-gucci'],glasses:['aviador','visor'],costume:['sulley','stitch','spiderman','ironman']};
for(const [slot,ids] of Object.entries(SIEMPRE))for(const id of ids){
  const pieza=web.find(slot,id);assert.ok(pieza?.price>0,`Falta ${slot}:${id}`);
  const look=web.preview(pieza,pieza.body||'hombre');assert.equal(web.normalize(look)[slot],id);assert.ok(web.resolve(look));
}
console.log('Armario propio: '+web.CATALOG.length+' piezas sin marcas ni personajes de otros.');
