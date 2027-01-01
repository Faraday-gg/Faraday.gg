// Los datos del titular en los textos legales de la app que se sube a la tienda (.github/workflows/testflight.yml). El repositorio
// no los lleva: los pone el despliegue de la web (scripts/escribir-titular.mjs), y aquí se toman de ella.
//
//   node scripts/ios/legales.mjs --publicadas <carpeta> [--legal dist/legal]   copia a dist/legal las páginas bajadas de la web (las inglesas, en <carpeta>/en)
//   node scripts/ios/legales.mjs --faltan <carpeta>                             escribe qué variables faltan en esas páginas; nada, si no falta ninguna
//
//   node scripts/ios/legales.mjs --huellas <carpeta>                            escribe, en JSON, la huella (SHA-256) de cada página tal como tiene que ir en la app
//
// Una página bajada solo vale si es, letra a letra, la del repositorio preparada con los datos que ella misma enseña. Si dice otra cosa
// (la web publicada va por detrás o por delante de esta versión), se para y no copia ninguna. No escribe ningún dato en el registro.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {rellenarLegales,titularFromEnv} from '../../lib/titular.mjs';
import {FUERA,opciones,páginaLegal} from './preparar-web.mjs';

const leer=archivo=>fs.readFileSync(archivo,'utf8').replace(/\r\n/g,'\n');
// Las españolas y las inglesas («en/ayuda.html»). Las de Plus que no viajan en la app no se miran.
const páginas=carpeta=>['','en/'].flatMap(dentro=>fs.existsSync(path.join(carpeta,dentro))?fs.readdirSync(path.join(carpeta,dentro)).map(uno=>dentro+uno):[]).filter(uno=>uno.endsWith('.html')&&!FUERA.includes('legal/'+uno)).sort();
// Los tres estados de Plus en la web (lib/stripe.mjs, bloques). En la app se quita todo lo suyo, pero la página publicada lo lleva.
const PLUS=[{},{clientes:true},{clientes:true,venta:true}];
// Lo que hay entre dos textos, si no lleva etiquetas ni pasa de 300 caracteres. Sin expresión regular: un texto hecho a propósito no la cuelga.
function entre(texto,abre,...cierra){
  const desde=texto.indexOf(abre);if(desde<0)return '';
  const trozo=texto.slice(desde+abre.length,desde+abre.length+320),fin=Math.min(...cierra.map(uno=>trozo.indexOf(uno)).filter(uno=>uno>=0));
  const dato=trozo.slice(0,Number.isFinite(fin)?fin:0);return dato.length>300||/[<>]/.test(dato)?'':dato.replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(n));
}
// Los datos que enseñan la política de privacidad y los términos en español (las inglesas llevan los mismos), sacados de las frases de lib/titular.mjs. Si se leyera uno mal, la
// página no saldría igual al volver a prepararla.
export function datosDe({privacidad='',terminos=''}){
  const FIN=['. Puedes escribirnos a ','.</p>'];
  const nombre=entre(privacidad,'El responsable del tratamiento es ',', con NIF ',', con domicilio en ',...FIN),con=nombre&&!nombre.startsWith('el titular de Faraday.gg');
  return {nombre:con?nombre:'',
    nif:con?entre(privacidad,', con NIF ',' y domicilio en ',...FIN):entre(privacidad,' NIF del titular: ','. Domicilio del titular: ',...FIN),
    domicilio:con?entre(privacidad,' domicilio en ',...FIN):entre(privacidad,' Domicilio del titular: ',...FIN),
    correo:entre(privacidad,'Puedes escribirnos a ',' para cualquier asunto'),telefono:entre(terminos,', llama al ',' o usa ')};
}
const datosEn=carpeta=>datosDe(Object.fromEntries(['privacidad','terminos'].map(uno=>[uno,leer(path.join(carpeta,uno+'.html'))])));
// Mira todas antes de copiar ninguna. Devuelve las copiadas.
export function traer({publicadas,legal}){
  const todas=páginas(legal);if(!todas.length)throw Error('no hay páginas en '+legal);
  let mal=todas.filter(uno=>!fs.existsSync(path.join(publicadas,uno)));
  if(!mal.length){
    const datos=datosEn(publicadas),casos=PLUS.map(plus=>todas.filter(uno=>rellenarLegales(leer(path.join(legal,uno)),datos,plus)!==leer(path.join(publicadas,uno))));
    mal=casos.reduce((menos,uno)=>uno.length<menos.length?uno:menos);
  }
  if(mal.length)throw Error(`la web publicada no tiene los mismos textos que esta versión: ${mal.join(', ')}`);
  for(const uno of todas)fs.writeFileSync(path.join(legal,uno),leer(path.join(publicadas,uno)));
  return todas;
}
// Las variables que hay que poner en Vercel para que esas páginas digan quién está detrás. El teléfono solo hace falta para vender Plus.
export function faltan(carpeta){
  const datos=datosEn(carpeta);return ['nombre','nif','domicilio','correo'].filter(uno=>!datos[uno]).map(uno=>'LEGAL_'+uno.toUpperCase());
}
// Lo que tiene que llevar el archivo que se firma. Se calcula antes de ejecutar código de fuera y se compara justo antes de firmar.
export function huellas(carpeta,titular=titularFromEnv()){
  return Object.fromEntries(páginas(carpeta).map(uno=>[uno,createHash('sha256').update(páginaLegal(leer(path.join(carpeta,uno)),'legal/'+uno,titular)).digest('hex')]));
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const dichas=opciones(fileURLToPath(import.meta.url),['publicadas','legal','faltan','huellas'],[]);
    if([dichas.publicadas,dichas.faltan,dichas.huellas].filter(Boolean).length!==1)throw Error('hace falta --publicadas, --faltan o --huellas, y solo una. Con --ayuda salen las opciones.');
    if(dichas.faltan)process.stdout.write(faltan(dichas.faltan).join(', '));
    else if(dichas.huellas)process.stdout.write(JSON.stringify(huellas(dichas.huellas)));
    else console.log('Textos legales de la web publicada: '+traer({publicadas:dichas.publicadas,legal:dichas.legal||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../dist/legal')}).join(', '));
  }catch(error){console.error('legales: '+error.message);process.exit(1)}
}
