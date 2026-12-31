// Pasa todas las pruebas, tres a la vez. Uso: node tests/todas.mjs [parte del nombre…]
//   node tests/todas.mjs              todas
//   node tests/todas.mjs duelos pase  solo las que llevan «duelos» o «pase» en el nombre
// Las claves del entorno no se pasan a las pruebas: con ellas, alguna escribiría en la base de datos de verdad.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const dir=path.dirname(fileURLToPath(import.meta.url)),words=process.argv.slice(2),
  queue=fs.readdirSync(dir).filter(name=>name.endsWith('.test.mjs')&&(!words.length||words.some(w=>name.includes(w)))),total=queue.length,bad=[];
if(!total){console.error('Ninguna prueba con ese nombre.');process.exit(1)}
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^(SUPABASE|OPENAI|STRIPE|BREVO|APNS|PUSH_VAPID|APPLE|REVIEW|LEGAL|MODERATION|ADSENSE|ADS_|PLUS_VENTA|CORREO_|CRON_SECRET|VERCEL)/i.test(key)));
const run=name=>new Promise(done=>{
  let out='';const child=spawn(process.execPath,[path.join('tests',name)],{cwd:path.resolve(dir,'..'),env,windowsHide:true}),add=chunk=>{out+=chunk};
  const timer=setTimeout(()=>{out+='\nMás de 100 segundos: parada.';child.kill()},100000);
  child.stdout.on('data',add);child.stderr.on('data',add);child.on('error',error=>add(error.message));
  child.on('close',code=>{clearTimeout(timer);if(code!==0){bad.push(name);console.error(`\nFALLA ${name}\n${out.trim().split('\n').slice(-25).join('\n')}`)}done()});
});
await Promise.all(Array.from({length:3},async()=>{while(queue.length)await run(queue.shift())}));
console.log(`\n${total-bad.length} de ${total} bien${bad.length?` · fallan: ${bad.join(', ')}`:''}`);
process.exitCode=bad.length?1:0;
