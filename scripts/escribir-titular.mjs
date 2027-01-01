// Prepara dist/legal/*.html y dist/legal/en/*.html (lib/titular.mjs): escribe los datos del titular que haya y descubre los bloques de Plus que tocan. Lo ejecuta Vercel en cada despliegue, antes de publicar
// el contenido (buildCommand de vercel.json): si falla, el despliegue se para, no se publica nada y sigue la web de antes.
// Fuera de Vercel no hace nada, para no dejar esos datos en el repositorio. En local los pone el servidor al vuelo.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {titularFromEnv,rellenarLegales} from '../lib/titular.mjs';
import {bloques,createStripe} from '../lib/stripe.mjs';
import {correoFromEnv} from '../lib/correo.mjs';

// Primero prepara todas las páginas y solo entonces escribe. Devuelve las que han cambiado.
export function escribirTitular({carpeta,titular,...plus}){
  const páginas=fs.readdirSync(carpeta,{recursive:true}).filter(uno=>uno.endsWith('.html')).map(uno=>uno.replaceAll('\\','/')).sort().map(uno=>{
    const archivo=path.join(carpeta,uno),antes=fs.readFileSync(archivo,'utf8').replace(/\r\n/g,'\n');return {uno,archivo,antes,después:rellenarLegales(antes,titular,plus)};
  }).filter(({antes,después})=>antes!==después);
  if(!páginas.length)throw Error('no hay ninguna marca que rellenar en '+path.basename(carpeta)+'/: ¿han cambiado los textos o ya se ha ejecutado?');
  for(const {archivo,después} of páginas)fs.writeFileSync(archivo,después);
  return páginas.map(({uno})=>uno);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const env=process.env;
  if(!env.VERCEL_ENV)console.log('Datos del titular: solo se escriben al desplegar en Vercel. No se ha tocado nada.');
  else try{
    const titular=titularFromEnv(env),stripe=createStripe({secret:env.STRIPE_SECRET_KEY,webhookSecret:env.STRIPE_WEBHOOK_SECRET,price:env.STRIPE_PRICE_ID,priceYear:env.STRIPE_PRICE_ID_YEAR,deVerdad:true});
    const plus=bloques({venta:env.VERCEL_ENV==='production'?env.PLUS_VENTA:'',stripe,titular,correo:correoFromEnv(env)}),hechas=escribirTitular({carpeta:path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist/legal'),titular,...plus});
    if(titular.missing.length)console.warn(`Datos del titular: faltan o no valen ${titular.missing.join(', ')}. Las páginas legales salen sin ellos.`);
    console.log(`Páginas legales preparadas: ${hechas.join(', ')}. Plus: ${plus.venta?'se vende':plus.clientes?'venta cerrada, con desistimiento y reclamaciones':'no se vende'}.`);
  }catch(error){console.error('No se pudieron escribir los datos del titular:',error.message);process.exit(1)}
}
