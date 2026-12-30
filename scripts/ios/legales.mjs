// Los datos del titular en los textos legales de la app que se sube a la tienda (.github/workflows/testflight.yml). El repositorio
// lleva huecos a propósito (<span class="legal-pending">[…]</span>) y los rellena el despliegue de la web: aquí se toman de ella.
//
//   node scripts/ios/legales.mjs --publicadas <carpeta> [--legal dist/legal]   copia a dist/legal las páginas bajadas de la web
//   node scripts/ios/legales.mjs --faltan <carpeta>                             escribe los datos que faltan en esas páginas; nada, si no falta ninguno
//
// Una página bajada solo vale si es la del repositorio con los huecos rellenos. Si dice otra cosa (la web publicada va por detrás o
// por delante de esta versión), se para y no copia ninguna. No escribe ningún dato del titular en el registro.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {opciones} from './preparar-web.mjs';

const HUECO=/<span class="legal-pending">\[[^\]<]*\]<\/span>/g,leer=archivo=>fs.readFileSync(archivo,'utf8').replace(/\r\n/g,'\n');
const páginas=carpeta=>fs.readdirSync(carpeta).filter(uno=>uno.endsWith('.html')).sort();
// ¿Es «publicada» la página «nuestra» con sus huecos rellenos (o sin rellenar todavía)? Un dato no puede llevar etiquetas ni pasar de
// 200 caracteres. Sin expresión regular: con varios huecos seguidos, un texto hecho a propósito la dejaría pensando sin fin. Aquí se
// lleva la lista de sitios donde puede acabar cada trozo y cada letra se mira una vez por hueco.
const LARGO=200;
export function coincide(nuestra,publicada){
  const fijos=nuestra.split(HUECO),huecos=nuestra.match(HUECO)||[];let sitios=publicada.startsWith(fijos[0])?[fijos[0].length]:[];
  huecos.forEach((hueco,i)=>{
    const fines=new Set();let puesto=0,etiqueta=-1;
    for(const p of sitios){
      if(publicada.startsWith(hueco,p))fines.add(p+hueco.length);
      if(etiqueta<p)for(etiqueta=p;etiqueta<publicada.length&&!'<>'.includes(publicada[etiqueta]);)etiqueta++;
      const tope=Math.min(p+LARGO,etiqueta);for(let fin=Math.max(p,puesto)+1;fin<=tope;fin++)fines.add(fin);
      puesto=Math.max(puesto,tope);
    }
    sitios=[...fines].filter(fin=>publicada.startsWith(fijos[i+1],fin)).map(fin=>fin+fijos[i+1].length).sort((a,b)=>a-b);
  });
  return sitios.includes(publicada.length);
}
// Mira todas antes de copiar ninguna. Devuelve las copiadas.
export function traer({publicadas,legal}){
  const todas=páginas(legal);if(!todas.length)throw Error('no hay páginas en '+legal);
  const mal=todas.filter(uno=>!fs.existsSync(path.join(publicadas,uno))||!coincide(leer(path.join(legal,uno)),leer(path.join(publicadas,uno))));
  if(mal.length)throw Error(`la web publicada no tiene los mismos textos que esta versión: ${mal.join(', ')}`);
  for(const uno of todas)fs.writeFileSync(path.join(legal,uno),leer(path.join(publicadas,uno)));
  return todas;
}
// Los nombres de los huecos que quedan, sin repetir.
export const faltan=carpeta=>[...new Set(páginas(carpeta).flatMap(uno=>[...leer(path.join(carpeta,uno)).matchAll(/legal-pending[^>]*>([^<]*)/g)].map(([,nombre])=>nombre.replace(/^\[|\]$/g,''))))];

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const dichas=opciones(fileURLToPath(import.meta.url),['publicadas','legal','faltan'],[]);
    if(!!dichas.publicadas===!!dichas.faltan)throw Error('hace falta --publicadas o --faltan. Con --ayuda salen las opciones.');
    if(dichas.faltan)process.stdout.write(faltan(dichas.faltan).join(', '));
    else console.log('Textos legales de la web publicada: '+traer({publicadas:dichas.publicadas,legal:dichas.legal||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../dist/legal')}).join(', '));
  }catch(error){console.error('legales: '+error.message);process.exit(1)}
}
