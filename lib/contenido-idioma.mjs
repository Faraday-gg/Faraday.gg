// Las preguntas del reto en el idioma de quien las pide. El español viene de Supabase o del repositorio; el inglés, de content/en/,
// que viaja con la función de Vercel. Se pone encima justo al responder: lo guardado y lo que se calcula va siempre en español.
// Devuelve copias: el día original está en la memoria del servidor y lo comparten otras peticiones.
import fs from 'node:fs';
import {editorialDays} from '../content-engine.mjs';
import {apodoVisible,idiomaActual,marca,traducir} from './idioma.mjs';

const m=marca('srv-contenido-idioma');
const DÍAS=[m('Lunes'),m('Martes'),m('Miércoles'),m('Jueves'),m('Viernes'),m('Sábado'),m('Domingo')];
// Los lunes de la comunidad: el tema y el autor sin apodo se guardan en español (lib/comunidad.mjs). Las preguntas son de jugadores y no se tocan.
const deComunidad=marca('srv-comunidad'),COMUNIDAD=deComunidad('Preguntas de la comunidad'),AUTORES=[deComunidad('Jugador'),deComunidad('Cuenta borrada')];
const autor=q=>AUTORES.includes(q?.author?.name)?{...q,author:{...q.author,name:traducir('srv-comunidad',q.author.name)}}:/^Jugador \d+$/.test(q?.author?.name)?{...q,author:{...q.author,name:apodoVisible(q.author.name)}}:q;
const SUELTOS=['tag','title','detail','unit','math','assumptions','confidence'];
const leer=url=>JSON.parse(fs.readFileSync(url,'utf8'));

// «1.234,5 ÷ 0,08» → «1,234.5 ÷ 0.08». La operación de referencia no lleva palabras: basta con cambiar los signos de las cifras.
export const cifrasEnInglés=texto=>texto.replace(/\d{1,3}(?:\.\d{3})+(?:,\d+)?(?!\d)|\d+,\d+/g,n=>n.replace(/[.,]/g,signo=>signo==='.'?',':'.'));

// La pregunta con los textos en inglés, o null si las listas no son las mismas que se tradujeron.
function encima(es,en){
  const cambia=(a,b,campos)=>{const suyo={...a};for(const campo of campos)if(a[campo]&&typeof b?.[campo]==='string'&&b[campo])suyo[campo]=b[campo];return suyo};
  const iguales=(a,b)=>(a?.length||0)===(b?.length||0);
  if(!iguales(es.sources,en.sources)||!iguales(es.reasoning?.steps,en.reasoning?.steps)||!iguales(es.calc?.rows,en.calc?.rows))return null;
  const q=cambia(es,en,SUELTOS);
  if(es.unit)q.unitEs=es.unit; // Con la española decide el navegador en qué unidades se puede responder y cómo se convierte (dist/medidas.js).
  if(es.referenceExpression)q.referenceExpression=cifrasEnInglés(es.referenceExpression);
  if(es.sources)q.sources=es.sources.map((una,i)=>cambia(una,en.sources?.[i],['title','fact']));
  if(es.reasoning){q.reasoning=cambia(es.reasoning,en.reasoning,['heading']);if(es.reasoning.steps)q.reasoning.steps=es.reasoning.steps.map((paso,i)=>en.reasoning?.steps[i]||paso)}
  if(es.calc){q.calc=cambia(es.calc,en.calc,['intro','result']);if(es.calc.rows)q.calc.rows=es.calc.rows.map((fila,i)=>cambia(fila,en.calc?.rows[i],['label','value']))}
  if(es.image)q.image=cambia(es.image,en.image,['alt']);
  return q;
}

// solo-web.json trae lo que está publicado y el repositorio ya no tiene: cada entrada lleva su propio español (docs/modulos/idiomas.md).
// carpeta = content/en/; días y base = el español del que salió cada traducción. Todo se puede cambiar en las pruebas.
export function crearContenido({carpeta=new URL('../content/en/',import.meta.url),días=editorialDays,base=()=>leer(new URL('../content/banco-base.json',import.meta.url)),log=console.error}={}){
  let todo=null;
  // Se lee una vez, con la primera petición en inglés: quien juega en español no lo paga.
  function cargado(){
    if(todo)return todo;
    const preguntas=new Map(),temas=new Map(),originales=new Map(días.map(día=>[día.id,día]));
    const abrir=ruta=>{try{return leer(new URL(ruta,carpeta))}catch(error){if(error.code!=='ENOENT')log('Preguntas en inglés:',ruta,error.message);return null}};
    const apunta=(lista,en)=>{for(const es of lista||[]){const suya=en?.[es.id];if(suya&&typeof suya==='object')preguntas.set(es.id,[...(preguntas.get(es.id)||[]),{es,en:suya}])}};
    const apuntaTema=(id,es,en)=>{if(es&&typeof en==='string'&&en)temas.set(id,[...(temas.get(id)||[]),{es,en}])};
    for(const una of ['archivo','piloto','jornadas']){
      let nombres=[];try{nombres=fs.readdirSync(new URL(una+'/',carpeta))}catch{}
      for(const nombre of nombres){
        const es=/^\d{4}-\d\d-\d\d\.json$/.test(nombre)&&originales.get(nombre.slice(0,10)),en=es&&abrir(`${una}/${nombre}`);if(!en)continue;
        apunta(es.questions,en.questions);apuntaTema(es.id,es.theme,en.theme);
      }
    }
    const suyo=abrir('banco-base.json');if(suyo)apunta(typeof base==='function'?base():base,suyo.questions);
    const web=abrir('solo-web.json');
    for(const [id,una] of Object.entries(web?.questions||{}))if(una?.es)apunta([{...una.es,id}],{[id]:una.en});
    for(const [id,una] of Object.entries(web?.days||{}))apuntaTema(id,una?.es,una?.en);
    return todo={preguntas,temas};
  }
  // El inglés vale si es de esta revisión y de este enunciado: en la web hay identificadores que llevan otra pregunta que el repositorio.
  function traducirPregunta(q){
    if(!q||idiomaActual()==='es')return q;
    const una=cargado().preguntas.get(q.id)?.find(({es,en})=>en.revision===(q.revision??1)&&es.title===q.title);
    return autor(una&&encima(q,una.en)||q);
  }
  // Vale para un día entero y para su resumen del archivo, que no lleva preguntas.
  function traducirDía(día){
    if(!día||idiomaActual()==='es')return día;
    const tema=cargado().temas.get(día.id)?.find(uno=>uno.es===día.theme),nombre=DÍAS.find(uno=>uno.toLowerCase()===día.name?.toLowerCase());
    return {...día,...(nombre?{name:traducir('srv-contenido-idioma',nombre)}:{}),...(día.theme===COMUNIDAD?{theme:traducir('srv-comunidad',COMUNIDAD)}:tema?{theme:tema.en}:{}),...(día.questions?{questions:día.questions.map(traducirPregunta)}:{})};
  }
  const traducirCalendario=datos=>idiomaActual()==='es'?datos:{...datos,days:datos.days.map(traducirDía),...(datos.archive?{archive:datos.archive.map(traducirDía)}:{})};
  return {traducirPregunta,traducirDía,traducirCalendario};
}
export const {traducirPregunta,traducirDía,traducirCalendario}=crearContenido();
