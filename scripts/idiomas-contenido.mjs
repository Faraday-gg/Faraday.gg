// Comprueba las preguntas traducidas al inglés (content/en/) contra las preguntas en español de las que salen.
// La forma de cada archivo está en docs/modulos/idiomas.md.
//
//   node scripts/idiomas-contenido.mjs [archivo…] [--todo] [--estricto]
//
// Sin archivos mira todos los que haya en content/en/jornadas, content/en/archivo, content/en/piloto y content/en/banco-base.json.
// --todo: además da por error cada día en español que todavía no tiene su archivo en inglés.
// --estricto: una cifra que no cuadra entre el español y el inglés cuenta como error. Sin ella solo se avisa.
// Sale con 1 si hay errores.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const raíz=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),leer=ruta=>JSON.parse(fs.readFileSync(path.join(raíz,ruta),'utf8'));
// De dónde sale el español de cada carpeta de content/en/.
export const ORÍGENES={jornadas:'content/jornadas',archivo:'content/archivo',piloto:'dist/questions.json'};
const SUELTOS=['tag','title','detail','unit','math','assumptions','confidence'];
const PERMITIDOS=new Set(['revision',...SUELTOS,'sources','reasoning','calc','image']);

// ---------- Cifras ----------
const ESCALA_ES=[[/^mil millones\b/,1e9],[/^(?:millones|millón)\b/,1e6],[/^(?:billones|billón)\b/,1e12],[/^mil\b/,1e3]];
const ESCALA_EN=[[/^billion\b/,1e9],[/^million\b/,1e6],[/^trillion\b/,1e12],[/^thousand\b/,1e3]];
// Las cifras de un texto, como números y ordenadas. «1.234,5» en español y «1,234.5» en inglés dan lo mismo; «2,5 millones» y «2.5 million», también.
export function cifras(texto,inglés){
  const salida=[],miles=inglés?/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/:/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/;
  for(const uno of String(texto).matchAll(/\d[\d.,]*\d|\d/g)){
    let n=uno[0];
    if(miles.test(n))n=inglés?n.replaceAll(',',''):n.replaceAll('.','').replace(',','.');
    else if(!inglés&&/^\d+,\d+$/.test(n))n=n.replace(',','.');
    let valor=Number(n);
    if(Number.isNaN(valor)){salida.push(uno[0]);continue}
    const sigue=String(texto).slice(uno.index+uno[0].length).replace(/^[\s\u00a0]+/,'').toLowerCase();
    for(const [palabra,veces] of inglés?ESCALA_EN:ESCALA_ES)if(palabra.test(sigue)){valor*=veces;break}
    salida.push(Number(valor.toPrecision(12)));
  }
  return salida.map(String).sort();
}
const distintas=(es,en)=>{const a=cifras(es,false),b=cifras(en,true);return a.join('|')===b.join('|')?null:`es [${a.join(' ')}] · en [${b.join(' ')}]`};

// ---------- Una pregunta ----------
export function revisarPregunta(es,en,donde){
  const errores=[],avisos=[],mal=texto=>errores.push(`${donde}: ${texto}`);
  if(!en||typeof en!=='object'){mal('falta la pregunta');return {errores,avisos}}
  for(const clave of Object.keys(en))if(!PERMITIDOS.has(clave))mal(`campo que no puede ir: ${clave}`);
  if(en.revision!==(es.revision??1))mal(`revision ${en.revision} y en español es ${es.revision??1}`);
  const texto=(nombre,a,b)=>{
    if(a==null){if(b!=null)mal(`${nombre} no existe en español`);return}
    if(typeof b!=='string'||!b.trim()){mal(`falta ${nombre}`);return}
    if(/[¿¡«»]/.test(b))mal(`${nombre} lleva signos del español (¿ ¡ « »)`);
    if(b.trim()===String(a).trim()&&/\p{L}{3,} \p{L}{3,} \p{L}{3,}/u.test(b))avisos.push(`${donde}: ${nombre} está igual que en español`);
    const cuenta=distintas(a,b);if(cuenta)avisos.push(`${donde}: cifras de ${nombre} · ${cuenta}`);
  };
  const lista=(nombre,a,b,cada)=>{
    if(!Array.isArray(a)){if(b!=null)mal(`${nombre} no existe en español`);return}
    if(!Array.isArray(b)||b.length!==a.length){mal(`${nombre} tiene ${Array.isArray(b)?b.length:0} y en español son ${a.length}`);return}
    a.forEach((uno,i)=>cada(uno,b[i],`${nombre}[${i+1}]`));
  };
  for(const campo of SUELTOS)texto(campo,es[campo],en[campo]);
  lista('sources',es.sources,en.sources,(a,b,nombre)=>{texto(nombre+'.title',a.title,b?.title);texto(nombre+'.fact',a.fact,b?.fact)});
  if(es.reasoning||en.reasoning){texto('reasoning.heading',es.reasoning?.heading,en.reasoning?.heading);lista('reasoning.steps',es.reasoning?.steps,en.reasoning?.steps,(a,b,nombre)=>texto(nombre,a,b))}
  if(es.calc||en.calc){
    texto('calc.intro',es.calc?.intro,en.calc?.intro);texto('calc.result',es.calc?.result,en.calc?.result);
    lista('calc.rows',es.calc?.rows,en.calc?.rows,(a,b,nombre)=>{texto(nombre+'.label',a.label,b?.label);texto(nombre+'.value',a.value,b?.value)});
  }
  if(es.image?.alt||en.image)texto('image.alt',es.image?.alt,en.image?.alt);
  return {errores,avisos};
}

// ---------- Un archivo ----------
// El día en español que corresponde a un archivo de content/en/, o las preguntas sueltas del banco base.
function origenDe(relativa){
  const partes=relativa.replaceAll('\\','/').split('/'),nombre=partes.at(-1);
  if(relativa.replaceAll('\\','/')==='content/en/banco-base.json')return {preguntas:leer('content/banco-base.json')};
  const carpeta=partes.at(-2);
  if(!ORÍGENES[carpeta])return null;
  if(carpeta==='piloto')return {día:leer(ORÍGENES.piloto).find(día=>día.id===nombre.replace('.json',''))};
  const ruta=`${ORÍGENES[carpeta]}/${nombre}`;
  return fs.existsSync(path.join(raíz,ruta))?{día:leer(ruta)}:{};
}
export function revisarArchivo(relativa){
  const errores=[],avisos=[];let en;
  try{en=leer(relativa)}catch(fallo){return {errores:[`${relativa}: no es JSON válido (${fallo.message})`],avisos}}
  const origen=origenDe(relativa);
  if(!origen)return {errores:[`${relativa}: no sé de dónde sale; va en content/en/jornadas, archivo o piloto, o es content/en/banco-base.json`],avisos};
  const preguntas=origen.preguntas||origen.día?.questions;
  if(!preguntas)return {errores:[`${relativa}: no hay un día en español con ese nombre`],avisos};
  if(origen.día){
    if(en.id!==origen.día.id)errores.push(`${relativa}: id «${en.id}» y el día es «${origen.día.id}»`);
    if(origen.día.theme&&(typeof en.theme!=='string'||!en.theme.trim()))errores.push(`${relativa}: falta theme`);
    for(const clave of Object.keys(en))if(!['id','theme','questions'].includes(clave))errores.push(`${relativa}: campo que no puede ir: ${clave}`);
  }
  const traducidas=en.questions&&typeof en.questions==='object'&&!Array.isArray(en.questions)?en.questions:{};
  if(traducidas!==en.questions)errores.push(`${relativa}: questions tiene que ser un objeto con el id de cada pregunta`);
  for(const id of Object.keys(traducidas))if(!preguntas.some(una=>una.id===id))errores.push(`${relativa}: la pregunta ${id} no existe en español`);
  for(const es of preguntas){const uno=revisarPregunta(es,traducidas[es.id],`${relativa} · ${es.id}`);errores.push(...uno.errores);avisos.push(...uno.avisos)}
  return {errores,avisos};
}

// Los archivos de content/en/ que hay y los días en español que todavía no tienen el suyo.
export function repaso(){
  const hay=[],faltan=[];
  for(const [carpeta,origen] of Object.entries(ORÍGENES)){
    const días=carpeta==='piloto'?leer(origen).map(día=>día.id+'.json'):fs.readdirSync(path.join(raíz,origen)).filter(nombre=>nombre.endsWith('.json'));
    for(const nombre of días){const ruta=`content/en/${carpeta}/${nombre}`;(fs.existsSync(path.join(raíz,ruta))?hay:faltan).push(ruta)}
  }
  (fs.existsSync(path.join(raíz,'content/en/banco-base.json'))?hay:faltan).push('content/en/banco-base.json');
  return {hay,faltan};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const opciones=process.argv.slice(2).filter(uno=>uno.startsWith('--')),dichos=process.argv.slice(2).filter(uno=>!uno.startsWith('--'));
  const {hay,faltan}=repaso(),archivos=dichos.length?dichos.map(uno=>path.relative(raíz,path.resolve(uno)).replaceAll('\\','/')):hay;
  let errores=[],avisos=[];
  for(const uno of archivos){const visto=revisarArchivo(uno);errores.push(...visto.errores);avisos.push(...visto.avisos)}
  if(opciones.includes('--todo'))errores.push(...faltan.map(uno=>`${uno}: falta`));
  if(opciones.includes('--estricto')){errores.push(...avisos);avisos=[]}
  for(const uno of avisos)console.log('AVISO  '+uno);
  for(const uno of errores)console.log('ERROR  '+uno);
  console.log(`\n${archivos.length} archivos mirados · ${errores.length} errores · ${avisos.length} avisos${dichos.length?'':` · ${faltan.length} días sin traducir`}`);
  process.exitCode=errores.length?1:0;
}
