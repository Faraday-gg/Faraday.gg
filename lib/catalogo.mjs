// Catálogo de la tienda visto desde el servidor (decisión 0062, entrega 4a de la fase 1 de la decisión 0055).
// Las piezas y sus precios están en dist/avatar.js, que es código del navegador: aquí se carga tal cual, sin copiar nada,
// para que el servidor cobre siempre el precio que enseña la tienda. En Vercel ese archivo viaja con la función
// (vercel.json, includeFiles). Si no se puede leer, el catálogo queda vacío y comprar responde que no está disponible.
import fs from 'node:fs';
import vm from 'node:vm';
import {Chests} from './cofres.mjs';
import {I18nServidor} from './idioma.mjs';

// Fundición (decisión 0071): reciclar una pieza devuelve `back` de su precio; fundir `need` piezas de la misma rareza
// da una de la siguiente. max = piezas que se pueden reciclar de una vez. Las mismas cifras que dist/progress.js
// (REWARD.foundry); tests/fundicion.test.mjs comprueba que coinciden.
export const FOUNDRY={need:5,back:.2,max:30};
export const RARITY_ORDER=['comun','especial','rara','epica','legendaria'];
export const recycleValue=price=>Math.round(price*FOUNDRY.back);
// Lo que cuesta una pista (dist/pistas.js, COST; tests/tienda.test.mjs comprueba que coinciden).
export const HINT_COST=100;

function load(){
  const page={I18n:I18nServidor};page.window=page;vm.createContext(page);
  vm.runInContext(fs.readFileSync(new URL('../dist/avatar.js',import.meta.url),'utf8'),page,{filename:'dist/avatar.js'});
  const {Avatar}=page,pieces=new Map(),passOnly=new Map(),editions=new Map(),gestures=Array.from(Avatar.CATALOG).filter(item=>item.slot==='emote');
  // Solo lo que se compra: las piezas de nivel, de «Casi casi», del Circuito, de rango y de medalla se ganan, no se venden.
  for(const item of Avatar.CATALOG)if(item.price>0&&!Avatar.earned(item))pieces.set(item.slot+':'+item.id,{price:item.price,rarity:Avatar.rarity(item),name:item.name,body:item.for||null});
  // Las exclusivas del pase de batalla (pase:'t2'): price es aquí lo que valen (worth), no lo que cuestan, porque no se venden.
  for(const item of Avatar.CATALOG)if(item.pase)passOnly.set(item.slot+':'+item.id,{price:item.worth,rarity:Avatar.rarity(item),name:item.name,body:item.for||null,pase:item.pase});
  // Ediciones de colección (decisión 0067): los datos de cada una y las piezas del catálogo que la llevan (una por cuerpo).
  for(const item of Avatar.CATALOG)if(item.edition){
    const edition=editions.get(item.edition.id)||{...item.edition,name:item.name,keys:[]};
    edition.keys.push(item.slot+':'+item.id);editions.set(edition.id,edition);
  }
  // La pieza normal de una con acabado («hueco:id--or», decisión 0072), o null si esa pieza o ese acabado no existen.
  const plain=key=>{const cut=key.indexOf(':'),item=cut>0?Avatar.find(key.slice(0,cut),key.slice(cut+1)):null;return item?.finish&&pieces.get(item.slot+':'+item.base)||null};
  // conserved = la regla de lo conservado (dist/avatar.js): la misma que aplica el navegador.
  return {pieces,passOnly,editions,gestures:gestures.map(item=>item.id),conserved:keys=>Array.from(Avatar.conserved(keys)),plain};
}
let pieces=new Map(),passOnly=new Map(),editions=new Map(),gestures=[],conserved=()=>[],plain=()=>null,problem=null;
try{({pieces,passOnly,editions,gestures,conserved,plain}=load())}catch(error){problem=error}
// {clave «hueco:id»: {price, rarity, name, body}} de las piezas que se pueden comprar.
export const PIECES=pieces;
// Las que solo da el pase de batalla, con la misma forma: ni se compran, ni salen en cofres, ni se funden.
export const PASS_PIECES=passOnly;
// Una pieza que puede dar el pase: de la tienda o exclusiva suya. undefined si no existe.
export const giftOf=key=>pieces.get(key)||passOnly.get(key);
// Lo mismo que PIECES, y también para las que llevan acabado, que cuentan con el precio y la rareza de la normal. null si no existe.
export const pieceOf=key=>typeof key==='string'?pieces.get(key)||plain(key):null;
// Lo que se vende pero no entra en el sorteo normal ni en la Fundición: los cuatro personajes, que solo salen de un cofre
// con su propia probabilidad (decisión 0165; dist/chests.js, CHARACTERS).
export const NOT_DRAWN=new Set(Chests?.CHARACTERS);
// {id: {id, n, name, total, price, level, from, keys}} de las ediciones de colección.
export const EDITIONS=editions;
// Los gestos del catálogo (decisión 0147), se compren o no: los que se pueden hacer en el Lobby y en el Salón.
export const GESTURES=gestures;
// De las claves que el progreso trae como conservadas (state.kept, decisión 0147, y state.keptBasics, decisión 0149), las que
// valen: lo que fue gratis y, de lo que se lleva puesto, como mucho tres por hueco y cuerpo. No se sortean.
const list=keys=>Array.isArray(keys)?keys:[];
export const keptItems=state=>conserved([...list(state?.kept),...list(state?.keptBasics)]);
export const catalogProblem=problem;
