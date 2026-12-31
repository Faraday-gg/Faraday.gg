// Ascensión y Traza en el idioma de quien juega. El español está en content/; el inglés, en content/en/ascension/<categoría>.json y
// content/en/tendencias*.json, que viajan con la función de Vercel. Se pone encima justo al responder: lo que se guarda, se cuenta y se
// puntúa va siempre con el nombre en español. Lo que no tenga su inglés, o lo tenga de otro título, sale en español.
//   inglésDe(categoría)            lo traducido de esa categoría, o null (también si ahora se habla español)
//   fichaDe(categoría)             {title, description, sources} para enseñar
//   nombreDe(categoría, nombre)    cómo se enseña una respuesta guardada
//   traducirGráfica(gráfica)       la gráfica de Traza con sus textos
import fs from 'node:fs';
import {idiomaActual} from './idioma.mjs';

// Categorías en las que cuenta cómo se escribe el nombre en español. La edición es la misma para todos y no se pueden quitar solo a quien
// juega en inglés: su título en inglés tiene que decir «Spanish» (lo mira scripts/idiomas-contenido.mjs) y sus respuestas se enseñan con
// el nombre en español al lado. Para añadir otra basta con ponerla aquí.
export const DEPENDEN_DEL_ESPAÑOL=new Set(['territorios-misma-letra']);

const texto=uno=>typeof uno==='string'&&uno.trim()?uno:null;
let carpeta,categorías,gráficas;
// De dónde se lee. Solo lo cambian las pruebas.
export function leerInglésDe(url=new URL('../content/en/',import.meta.url)){carpeta=url;categorías=new Map();gráficas=null}
leerInglésDe();
function abrir(ruta){
  try{return JSON.parse(fs.readFileSync(new URL(ruta,carpeta),'utf8'))}
  catch(error){if(error.code!=='ENOENT')console.error('Juegos en inglés:',ruta,error.message);return null}
}

// Cada categoría se lee la primera vez que alguien la pide en inglés.
function categoría(id){
  if(!categorías.has(id)){
    const una=/^[a-z0-9-]{1,80}$/.test(id)?abrir(`ascension/${id}.json`):null,nombres=new Map();
    for(const [es,en] of Object.entries(una?.answers||{})){
      const name=texto(en)||texto(en?.name);if(name)nombres.set(es,{name,aliases:Array.isArray(en.aliases)?en.aliases.filter(texto):[]});
    }
    categorías.set(id,texto(una?.title)?{es:una.es,title:una.title,description:texto(una.description),nombres,
      excluidas:Array.isArray(una.excludedGuesses)?una.excludedGuesses.filter(texto):[],sources:Array.isArray(una.sources)?una.sources:[]}:null);
  }
  return categorías.get(id);
}
export function inglésDe({id,title}){
  if(idiomaActual()!=='en')return null;
  const una=categoría(id);return una?.es===title?una:null;
}
export function fichaDe(category){
  const {title,description,sources=[]}=category,en=inglésDe(category);if(!en)return {title,description,sources};
  return {title:en.title,description:description&&en.description||description,
    sources:en.sources.length===sources.length?sources.map((una,i)=>({...una,title:texto(en.sources[i])||una.title})):sources};
}
export function nombreDe(category,nombre){
  const en=nombre?inglésDe(category)?.nombres.get(nombre)?.name:null;if(!en)return nombre;
  return DEPENDEN_DEL_ESPAÑOL.has(category.id)&&en!==nombre?`${en} (${nombre})`:en;
}

function deTraza(id){
  if(!gráficas){
    gráficas=new Map();let archivos=[];try{archivos=fs.readdirSync(carpeta).filter(nombre=>/^tendencias[\w-]*\.json$/.test(nombre))}catch{}
    // Hay gráficas que están en dos bancos: valen las dos traducciones y elige el título en español.
    for(const nombre of archivos)for(const [clave,una] of Object.entries(abrir(nombre)||{}))gráficas.set(clave,[...(gráficas.get(clave)||[]),una]);
  }
  return gráficas.get(id)||[];
}
export function traducirGráfica(chart){
  if(!chart||idiomaActual()!=='en')return chart;
  const en=deTraza(chart.id).find(una=>una?.es===chart.title&&(chart.labels?.length||0)===(Array.isArray(una.labels)?una.labels.length:0));if(!en)return chart;
  const encima=(es,suya,campos)=>{const una={...es};for(const campo of campos)if(es[campo]&&texto(suya?.[campo]))una[campo]=suya[campo];return una};
  return {...encima(chart,en,['title','detail','unit']),...(chart.labels?{labels:en.labels}:{}),
    ...(chart.source?{source:encima(chart.source,en.source,['title','provider','license'])}:{}),...(chart.context?{context:encima(chart.context,en.context,['story'])}:{})};
}
