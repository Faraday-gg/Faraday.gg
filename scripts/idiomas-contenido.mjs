// Comprueba las preguntas traducidas al inglés (content/en/) contra las preguntas en español de las que salen.
// La forma de cada archivo está en docs/modulos/idiomas.md.
//
//   node scripts/idiomas-contenido.mjs [archivo…] [--todo] [--estricto]
//
// Sin archivos mira todos los que haya en content/en/: los días (jornadas, archivo, piloto y banco-base.json), lo que solo está
// en la web (solo-web.json, que lleva dentro su español), las gráficas de Traza (tendencias*.json) y Ascensión (ascension.json y ascension/<categoría>.json).
// --todo: además da por error cada día, gráfica o categoría en español que todavía no tiene su archivo en inglés.
// --nombres <categoría…> [--alias]: no comprueba nada; enseña lo que hay que traducir de esas categorías de Ascensión.
// --estricto: una cifra que no cuadra entre el español y el inglés cuenta como error. Sin ella solo se avisa.
// Sale con 1 si hay errores.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {otroNúmero} from '../lib/ascension-ingles.mjs';
import {DEPENDEN_DEL_ESPAÑOL} from '../lib/juegos-idioma.mjs';

const raíz=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),leer=ruta=>JSON.parse(fs.readFileSync(path.join(raíz,ruta),'utf8'));
// De dónde sale el español de cada carpeta de content/en/.
export const ORÍGENES={jornadas:'content/jornadas',archivo:'content/archivo',piloto:'dist/questions.json'};
const SUELTOS=['tag','title','detail','unit','math','assumptions','confidence'];
const PERMITIDOS=new Set(['revision',...SUELTOS,'sources','reasoning','calc','image']);

// ---------- Cifras ----------
// (?!\p{L}) y no \b: sin él, «mil» también casaría con «milímetros».
const ESCALA_ES=[[/^mil millones(?!\p{L})/u,1e9],[/^(?:millones|millón)(?!\p{L})/u,1e6],[/^(?:billones|billón)(?!\p{L})/u,1e12],[/^mil(?!\p{L})/u,1e3]];
const ESCALA_EN=[[/^billion(?!\p{L})/u,1e9],[/^million(?!\p{L})/u,1e6],[/^trillion(?!\p{L})/u,1e12],[/^thousand(?!\p{L})/u,1e3]];
// Las cifras de un texto, como números y ordenadas. «1.234,5» en español y «1,234.5» en inglés dan lo mismo; «2,5 millones» y «2.5 million», también.
export function cifras(texto,inglés){
  const salida=[],miles=inglés?/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/:/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/;
  for(const uno of String(texto).matchAll(/\d[\d.,]*\d|\d/g)){
    let n=uno[0];
    if(miles.test(n))n=inglés?n.replaceAll(',',''):n.replaceAll('.','').replace(',','.');
    else if(!inglés&&/^\d+,\d+$/.test(n))n=n.replace(',','.');
    let valor=Number(n);
    if(Number.isNaN(valor)){salida.push(uno[0]);continue}
    const sigue=String(texto).slice(uno.index+uno[0].length).replace(inglés?/^[\s\u00a0-]+/:/^[\s\u00a0]+/,'').toLowerCase(); // «100-trillion-dollar»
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

// ---------- Traza y Ascensión ----------
const TRAZA=/^content\/en\/(tendencias[\w-]*\.json)$/,CATEGORÍA=/^content\/en\/ascension\/([\w-]+)\.json$/;
let banco;const ascensión=()=>banco??=leer('content/ascension.json');
// Como las compara el juego, a grandes rasgos: sin tildes, sin mayúsculas y sin signos.
const llana=texto=>String(texto).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const llanaInglesa=texto=>llana(String(texto).replace(/&/g,' and '));
function revisarTraza(relativa,en){
  const errores=[],avisos=[],es=leer('content/'+TRAZA.exec(relativa)[1]);
  for(const id of Object.keys(en))if(!es.some(una=>una.id===id))errores.push(`${relativa}: la gráfica ${id} no existe en español`);
  for(const una of es){
    const suya=en[una.id],donde=`${relativa} · ${una.id}`,mal=texto=>errores.push(`${donde}: ${texto}`);
    if(!suya||typeof suya!=='object'){mal('falta la gráfica');continue}
    if(suya.es!==una.title)mal('«es» tiene que ser el título en español, tal cual');
    for(const clave of Object.keys(suya))if(!['es','title','detail','unit','labels','source','context'].includes(clave))mal(`campo que no puede ir: ${clave}`);
    const texto=(nombre,a,b,cifrado=true)=>{
      if(a==null){if(b!=null)mal(`${nombre} no existe en español`);return}
      if(typeof b!=='string'||!b.trim()){mal(`falta ${nombre}`);return}
      if(/[¿¡«»]/.test(b))mal(`${nombre} lleva signos del español (¿ ¡ « »)`);
      const cuenta=cifrado&&distintas(a,b);if(cuenta)avisos.push(`${donde}: cifras de ${nombre} · ${cuenta}`);
    };
    texto('title',una.title,suya.title);texto('detail',una.detail,suya.detail);texto('unit',una.unit,suya.unit);
    texto('source.title',una.source?.title,suya.source?.title,false);texto('source.provider',una.source?.provider,suya.source?.provider,false);texto('source.license',una.source?.license,suya.source?.license,false);
    texto('context.story',una.context?.story,suya.context?.story);
    if(una.labels){if(!Array.isArray(suya.labels)||suya.labels.length!==una.labels.length)mal(`labels tiene ${suya.labels?.length??0} y en español son ${una.labels.length}`)}else if(suya.labels)mal('labels no existe en español');
  }
  return {errores,avisos};
}
export function revisarCategoría(relativa,en){
  const errores=[],avisos=[],es=ascensión().categories.find(una=>una.id===CATEGORÍA.exec(relativa)[1]),mal=texto=>errores.push(`${relativa}: ${texto}`);
  if(!es)return {errores:[`${relativa}: no hay una categoría de Ascensión con ese nombre`],avisos};
  if(en.es!==es.title)mal('«es» tiene que ser el título en español, tal cual');
  for(const clave of Object.keys(en))if(!['es','title','description','answers','excludedGuesses','sources'].includes(clave))mal(`campo que no puede ir: ${clave}`);
  for(const campo of ['title','description']){if(typeof en[campo]!=='string'||!en[campo].trim())mal(`falta ${campo}`);else if(/[¿¡«»]/.test(en[campo]))mal(`${campo} lleva signos del español (¿ ¡ « »)`)}
  if(en.excludedGuesses&&(!Array.isArray(en.excludedGuesses)||en.excludedGuesses.some(uno=>typeof uno!=='string'||!uno.trim())))mal('excludedGuesses tiene que ser una lista de textos');
  if(en.sources&&(!Array.isArray(en.sources)||en.sources.length!==es.sources.length))mal(`sources tiene ${en.sources?.length??0} y en español son ${es.sources.length}`);
  const suyas=en.answers&&typeof en.answers==='object'&&!Array.isArray(en.answers)?en.answers:{},nombres=new Set(es.answers.map(una=>una.name));
  if(suyas!==en.answers)mal('answers tiene que ser un objeto con el nombre en español de cada respuesta');
  if(DEPENDEN_DEL_ESPAÑOL.has(es.id)&&!/Spanish/.test(en.title||''))mal('en esta categoría cuenta el nombre en español: title tiene que decirlo («Spanish»)');
  let faltan=0,sobran=0,iguales=0;const vistos=new Map(),españolas=new Map();
  // Jugando en inglés se mira antes lo inglés: si una forma inglesa es también el nombre o un alias en español de otra respuesta, gana la inglesa.
  for(const una of es.answers)for(const forma of [una.name,...una.aliases||[]])if(!españolas.has(llana(forma)))españolas.set(llana(forma),una.name);
  for(const [nombre,valor] of Object.entries(suyas)){
    if(!nombres.has(nombre)){if(sobran++<5)mal(`la respuesta «${nombre}» no existe en español`);continue}
    const inglés=typeof valor==='string'?valor:valor?.name;
    if(typeof inglés!=='string'||!inglés.trim()){mal(`«${nombre}» no tiene nombre en inglés`);continue}
    if(typeof valor!=='string'&&(Object.keys(valor).some(clave=>!['name','aliases'].includes(clave))||(valor.aliases&&(!Array.isArray(valor.aliases)||valor.aliases.some(uno=>typeof uno!=='string'||!uno.trim())))))mal(`«${nombre}»: solo valen name y aliases, y aliases es una lista de textos`);
    if(inglés===nombre)iguales++;
    // Ni el nombre ni un alias pueden servir para dos respuestas en inglés: contaría siempre la primera.
    for(const forma of [inglés,...(Array.isArray(valor.aliases)?valor.aliases:[])]){
      if(typeof forma!=='string')continue;
      const clave=llanaInglesa(forma),otra=vistos.get(clave),española=españolas.get(llana(forma));
      if(!clave){mal(`«${nombre}»: «${forma}» no tiene letras ni cifras`);continue}
      if(otra&&otra!==nombre)mal(`«${forma}» vale para «${nombre}» y para «${otra}»`);else vistos.set(clave,nombre);
      if(española&&española!==nombre)avisos.push(`${relativa}: «${forma}» es «${nombre}» y en español vale para «${española}»; jugando en inglés gana «${nombre}»`);
    }
  }
  // Los plurales y singulares los deduce el juego. Lo escrito gana siempre; entre dos deducidos, el primero.
  const deducidas=new Map();
  for(const [clave,nombre] of vistos)for(const forma of otroNúmero(clave)){
    const otra=deducidas.get(forma);
    if(!vistos.has(forma)&&otra&&otra!==nombre)avisos.push(`${relativa}: «${forma}» sale de «${otra}» y de «${nombre}»; cuenta la primera`);else if(!otra)deducidas.set(forma,nombre);
  }
  for(const guess of Array.isArray(en.excludedGuesses)?en.excludedGuesses:[])if(typeof guess==='string'&&vistos.has(llanaInglesa(guess)))avisos.push(`${relativa}: «${guess}» está en excludedGuesses y también es «${vistos.get(llanaInglesa(guess))}»; se acepta`);
  for(const nombre of nombres)if(!(nombre in suyas)&&faltan++<5)mal(`falta la respuesta «${nombre}»`);
  if(faltan>5)mal(`…y faltan ${faltan-5} respuestas más`);if(sobran>5)mal(`…y sobran ${sobran-5} más`);
  avisos.push(`${relativa}: ${nombres.size} respuestas, ${iguales} se escriben igual que en español`);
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
// Lo publicado que el repositorio no tiene. El español va en el propio archivo; si además hay una corrección en
// content/correcciones-web.json, tiene que ser el de la pregunta ya corregida: con otra revisión saldría en español.
const SOLO_WEB='content/en/solo-web.json';
export function revisarSoloWeb(en,correcciones=leer('content/correcciones-web.json')){
  const errores=[],avisos=[],mal=texto=>errores.push(`${SOLO_WEB}: ${texto}`),objeto=uno=>uno&&typeof uno==='object'&&!Array.isArray(uno);
  for(const clave of Object.keys(en))if(!['days','questions'].includes(clave))mal(`campo que no puede ir: ${clave}`);
  for(const clave of ['days','questions'])if(!objeto(en[clave]))mal(`${clave} tiene que ser un objeto`);
  if(errores.length)return {errores,avisos};
  for(const [id,tema] of Object.entries(en.days)){
    if(!/^\d{4}-\d\d-\d\d$/.test(id))mal(`«${id}» no es una fecha`);
    for(const campo of ['es','en'])if(typeof tema?.[campo]!=='string'||!tema[campo].trim())mal(`${id}: falta el tema (${campo})`);
    if(/[¿¡«»]/.test(tema?.en))mal(`${id}: el tema lleva signos del español (¿ ¡ « »)`);
  }
  for(const [id,una] of Object.entries(en.questions)){
    const donde=`${SOLO_WEB} · ${id}`;
    if(!objeto(una?.es)||!Number.isInteger(una.es.revision)||!una.es.title||!una.es.unit){errores.push(`${donde}: «es» tiene que llevar revision, title, unit y lo demás que se lee`);continue}
    for(const clave of Object.keys(una.es))if(!PERMITIDOS.has(clave))errores.push(`${donde}: campo que no puede ir en «es»: ${clave}`);
    const visto=revisarPregunta(una.es,una.en,donde);errores.push(...visto.errores);avisos.push(...visto.avisos);
  }
  // Lo que se lee de un campo, sin direcciones ni marcas: así se compara una corrección con lo apuntado.
  const leído=valor=>Array.isArray(valor)?valor.map(leído):objeto(valor)?Object.fromEntries(['title','fact','heading','steps','intro','rows','result','label','value','alt'].filter(c=>valor[c]!=null).map(c=>[c,leído(valor[c])])):valor;
  for(const {id,title,revision,fields} of correcciones){
    const es=en.questions[id]?.es;
    if(!es||es.title!==(fields.title??title)){mal(`falta ${id}, que tiene una corrección en content/correcciones-web.json`);continue}
    if(es.revision!==revision)mal(`${id}: «es» es de la revisión ${es.revision} y la corrección, de la ${revision}`);
    for(const campo of Object.keys(fields))if(PERMITIDOS.has(campo)&&JSON.stringify(leído(fields[campo]))!==JSON.stringify(leído(es[campo])))mal(`${id}: ${campo} no es el de content/correcciones-web.json`);
  }
  return {errores,avisos};
}
export function revisarArchivo(relativa){
  const errores=[],avisos=[];let en;
  try{en=leer(relativa)}catch(fallo){return {errores:[`${relativa}: no es JSON válido (${fallo.message})`],avisos}}
  if(relativa===SOLO_WEB)return revisarSoloWeb(en);
  if(TRAZA.test(relativa))return revisarTraza(relativa,en);
  if(CATEGORÍA.test(relativa))return revisarCategoría(relativa,en);
  if(relativa==='content/en/ascension.json'){const faltan=['rarityNote','attribution'].filter(campo=>typeof en[campo]!=='string'||!en[campo].trim());return {errores:faltan.map(campo=>`${relativa}: falta ${campo}`),avisos}}
  const origen=origenDe(relativa);
  if(!origen)return {errores:[`${relativa}: no sé de dónde sale; mira en docs/modulos/idiomas.md dónde va cada archivo`],avisos};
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
  const más=['content/en/banco-base.json',SOLO_WEB,'content/en/ascension.json',...fs.readdirSync(path.join(raíz,'content')).filter(nombre=>/^tendencias[\w-]*\.json$/.test(nombre)).map(nombre=>'content/en/'+nombre),...ascensión().categories.map(una=>`content/en/ascension/${una.id}.json`)];
  for(const ruta of más)(fs.existsSync(path.join(raíz,ruta))?hay:faltan).push(ruta);
  return {hay,faltan};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const opciones=process.argv.slice(2).filter(uno=>uno.startsWith('--')),dichos=process.argv.slice(2).filter(uno=>!uno.startsWith('--'));
  // --nombres <categoría> [--alias]: lo que hay que traducir de una categoría de Ascensión, sin lo demás.
  if(opciones.includes('--nombres')){
    for(const id of dichos){
      const una=ascensión().categories.find(otra=>otra.id===id);
      if(!una){console.log(`No hay una categoría «${id}».`);process.exitCode=1;continue}
      console.log(`# ${una.id}\ntitle: ${una.title}\ndescription: ${una.description}`);
      if(una.excludedGuesses)console.log('excludedGuesses: '+una.excludedGuesses.join(' | '));
      console.log('sources: '+una.sources.map(fuente=>fuente.title+(fuente.attribution?` (${fuente.attribution})`:'')).join(' | ')+`\nanswers (${una.answers.length}):`);
      for(const respuesta of una.answers)console.log(respuesta.name+(opciones.includes('--alias')&&respuesta.aliases.length?'  ← '+respuesta.aliases.join(' | '):''));
    }
    process.exit();
  }
  const {hay,faltan}=repaso(),archivos=dichos.length?dichos.map(uno=>path.relative(raíz,path.resolve(uno)).replaceAll('\\','/')):hay;
  let errores=[],avisos=[];
  for(const uno of archivos){const visto=revisarArchivo(uno);errores.push(...visto.errores);avisos.push(...visto.avisos)}
  if(opciones.includes('--todo'))errores.push(...faltan.map(uno=>`${uno}: falta`));
  if(opciones.includes('--estricto')){errores.push(...avisos);avisos=[]}
  for(const uno of avisos)console.log('AVISO  '+uno);
  for(const uno of errores)console.log('ERROR  '+uno);
  console.log(`\n${archivos.length} archivos mirados · ${errores.length} errores · ${avisos.length} avisos${dichos.length?'':` · ${faltan.length} archivos sin traducir`}`);
  process.exitCode=errores.length?1:0;
}
