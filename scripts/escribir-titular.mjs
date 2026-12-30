// Escribe los datos del titular (lib/titular.mjs) en dist/legal/*.html. Lo ejecuta Vercel en cada despliegue, antes de publicar
// el contenido (buildCommand de vercel.json): si falla, el despliegue se para, no se publica nada y sigue la web de antes.
// Fuera de Vercel no hace nada, para no dejar esos datos en el repositorio. En local los pone el servidor al vuelo.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {titularFromEnv,rellenarLegales} from '../lib/titular.mjs';

// Primero prepara todas las páginas y solo entonces escribe. Devuelve las que han cambiado.
export function escribirTitular({carpeta,titular}){
  const páginas=fs.readdirSync(carpeta).filter(uno=>uno.endsWith('.html')).map(uno=>{
    const archivo=path.join(carpeta,uno),antes=fs.readFileSync(archivo,'utf8');return {uno,archivo,antes,después:rellenarLegales(antes,titular)};
  }).filter(({antes,después})=>antes!==después);
  if(titular.publicable&&!páginas.length)throw Error('no hay ningún hueco del titular en '+path.basename(carpeta)+'/: ¿han cambiado los textos?');
  for(const {archivo,después} of páginas)fs.writeFileSync(archivo,después);
  return páginas.map(({uno})=>uno);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(!process.env.VERCEL_ENV)console.log('Datos del titular: solo se escriben al desplegar en Vercel. No se ha tocado nada.');
  else try{
    const titular=titularFromEnv(process.env),hechas=escribirTitular({carpeta:path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist/legal'),titular});
    if(titular.missing.length)console.warn(`Datos del titular: faltan o no valen ${titular.missing.join(', ')}.${titular.publicable?'':' Las páginas legales se quedan con los huecos.'}`);
    if(hechas.length)console.log('Datos del titular escritos en '+hechas.join(', '));
  }catch(error){console.error('No se pudieron escribir los datos del titular:',error.message);process.exit(1)}
}
