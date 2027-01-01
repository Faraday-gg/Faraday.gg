// Idioma del servidor: el de cada petición, sin pasarlo de función en función, y las etiquetas para traducir los textos de lib/.
// Las normas para marcar un texto están en docs/modulos/idiomas.md. El inglés sale de idiomas/en/srv-*.json.
//   idiomaDe(petición)          'es' o 'en': ?idioma= de la dirección, cabecera X-Faraday-Idioma, cookie faraday_idioma y, si no, 'es'
//   conIdioma(idioma, función)  ejecuta la función (y todo lo que espere) en ese idioma
//   idiomaActual() · localeActual()  el de ahora. Fuera de una petición, español
//   de(espacio)                 etiqueta que traduce al llamarla: t`Te faltan ${n} faradios` o t('Texto')
//   marca(espacio)              etiqueta que deja el español: para las tablas que se crean al cargar el módulo
//   traducir(espacio, texto)    traduce al responder lo que se marcó con «marca»
//   apodoVisible(nombre)        «Jugador 746», el apodo automático, como «Player 746» en inglés
import {AsyncLocalStorage} from 'node:async_hooks';
import inglés from './idiomas-en.mjs';

const LOCALES={es:'es-ES',en:'en-US'},COOKIE=/(?:^|;)\s*faraday_idioma=([^;]*)/;
const vale=uno=>Object.hasOwn(LOCALES,uno??'')?uno:null;
const ahora=new AsyncLocalStorage();

export function idiomaDe(request){
  let pedido=null;try{pedido=new URL(request.url).searchParams.get('idioma')}catch{}
  return vale(pedido)||vale(request.headers.get('x-faraday-idioma')?.trim())||vale(COOKIE.exec(request.headers.get('cookie')||'')?.[1].trim())||'es';
}
export const conIdioma=(idioma,función)=>ahora.run(vale(idioma)||'es',función);
export const idiomaActual=()=>ahora.getStore()||'es';
export const localeActual=()=>LOCALES[idiomaActual()];

const juntar=(trozos,huecos)=>String.raw({raw:trozos},...huecos);
const claves=new WeakMap();
function clave(trozos){
  let una=claves.get(trozos);if(una===undefined)claves.set(trozos,una=trozos.reduce((todo,uno,i)=>`${todo}{${i-1}}${uno}`));
  return una;
}
// El texto en inglés de una clave, con sus huecos puestos, o null si no está o si ahora se habla español.
function buscar(espacio,una,huecos=[]){
  if(idiomaActual()==='es')return null;
  const suyos=Object.hasOwn(inglés,espacio)?inglés[espacio]:{},texto=Object.hasOwn(suyos,una)?suyos[una]:'';
  return texto?texto.replace(/\{(\d+)\}/g,(hueco,n)=>n<huecos.length?String(huecos[n]):hueco):null;
}
export const de=espacio=>(trozos,...huecos)=>typeof trozos==='string'?buscar(espacio,trozos)??trozos
  :buscar(espacio,clave(trozos),huecos)??juntar(trozos,huecos);

// Un texto marcado con huecos ya no se parece a su clave: se recuerda de cuál salió. Solo pasa al cargar los módulos, así que son pocos.
const marcados=new Map();
export const marca=espacio=>(trozos,...huecos)=>{
  if(typeof trozos==='string')return trozos;
  const texto=juntar(trozos,huecos);if(huecos.length)marcados.set(espacio+'|'+texto,[clave(trozos),huecos]);
  return texto;
};
export function traducir(espacio,texto){
  if(typeof texto!=='string'||idiomaActual()==='es')return texto;
  const [una,huecos]=marcados.get(espacio+'|'+texto)||[texto];return buscar(espacio,una,huecos)??texto;
}

// El apodo automático se guarda en español y con su número («Jugador 746»): en inglés se enseña «Player 746».
export const apodoVisible=name=>idiomaActual()==='en'&&/^Jugador \d+$/.test(name)?name.replace('Jugador',buscar('srv-duelos','Jugador')??'Jugador'):name;

// Lo que ven como «I18n» los archivos de dist/ que también carga el servidor. Sus etiquetas traducen con el idioma de la petición; las
// tablas que crean al cargarse se quedan en español y las traduce quien responde: traducir('avatar', pieza.name).
export const I18nServidor={de,get idioma(){return idiomaActual()},get locale(){return localeActual()}};
