// Anuncios laterales (lib/publicidad.mjs): configuración por variables de entorno, /api/publicidad y /ads.txt.
// No usa red: la API se crea con un almacén en archivo temporal y la función de Vercel con un fetch simulado.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {adsConfig,adsTxt} from '../lib/publicidad.mjs';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';

const SITE='https://casi.test',CLIENT='ca-pub-1234567890123456',LEFT='1234567890',RIGHT='987654';
const VALID={ADSENSE_CLIENT:CLIENT,ADSENSE_SLOT_LEFT:LEFT,ADSENSE_SLOT_RIGHT:RIGHT};
const SIMULADO={provider:'simulado',client:null,slots:{left:null,right:null},personalized:false};
const NINGUNO={provider:'ninguno',client:null,slots:{left:null,right:null},personalized:false};
const ADSENSE={provider:'adsense',client:CLIENT,slots:{left:LEFT,right:RIGHT},personalized:false};

// Configuración: simulado por defecto, AdSense solo en producción con las tres variables válidas.
assert.deepEqual(adsConfig(),SIMULADO);
assert.deepEqual(adsConfig({}),SIMULADO);
assert.deepEqual(adsConfig({production:false}),SIMULADO);
assert.deepEqual(adsConfig({production:true}),SIMULADO,'Producción sin variables: simulado');
assert.deepEqual(adsConfig({...VALID,production:false}),SIMULADO,'Preview o local con variables: simulado');
assert.deepEqual(adsConfig({...VALID}),SIMULADO,'Sin production explícito: simulado');
assert.deepEqual(adsConfig({...VALID,production:'true'}),SIMULADO,'production debe ser booleano');
assert.deepEqual(adsConfig({...VALID,production:true}),ADSENSE);
assert.deepEqual(adsConfig({ADSENSE_CLIENT:` ${CLIENT} `,ADSENSE_SLOT_LEFT:`${LEFT}\n`,ADSENSE_SLOT_RIGHT:RIGHT,production:true}),ADSENSE,'Espacios alrededor de las variables');
for(const [name,value] of [['ADSENSE_CLIENT','pub-1234567890123456'],['ADSENSE_CLIENT','ca-pub-123'],['ADSENSE_CLIENT','ca-pub-12345678901234567'],['ADSENSE_CLIENT','ca-pub-123456789012345x'],
  ['ADSENSE_SLOT_LEFT','12345'],['ADSENSE_SLOT_LEFT','1234567890123'],['ADSENSE_SLOT_LEFT','12345a'],['ADSENSE_SLOT_RIGHT',''],['ADSENSE_SLOT_RIGHT',undefined]])
  assert.deepEqual(adsConfig({...VALID,[name]:value,production:true}),SIMULADO,`${name}=${value} mal formada: simulado`);
for(const value of ['1','true','TRUE',' true '])assert.deepEqual(adsConfig({...VALID,ADS_DISABLED:value,production:true}),NINGUNO,`ADS_DISABLED=${value}`);
assert.deepEqual(adsConfig({ADS_DISABLED:'1'}),NINGUNO,'ADS_DISABLED también quita el simulado');
for(const value of ['0','false','','si'])assert.deepEqual(adsConfig({...VALID,ADS_DISABLED:value,production:true}),ADSENSE,`ADS_DISABLED=${value} no desactiva`);
for(const env of [{},{...VALID,production:true},{ADS_DISABLED:'1'},{...VALID,ADSENSE_PERSONALIZED:'1',personalized:true,production:true}])
  assert.equal(adsConfig(env).personalized,false,'Nunca anuncios personalizados: juegan menores');

// ads.txt: la línea de Google en producción en cuanto hay ADSENSE_CLIENT válido, aunque falten los bloques
// (AdSense verifica el sitio con ads.txt antes de que se creen).
const LINE='google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n';
assert.equal(adsTxt({...VALID,production:true}),LINE);
assert.equal(adsTxt({ADSENSE_CLIENT:` ${CLIENT} `,production:true}),LINE,'Solo con el cliente basta');
for(const env of [undefined,{},{...VALID},{...VALID,production:false},{...VALID,production:'true'},{ADSENSE_CLIENT:'ca-pub-123',production:true},{...VALID,ADS_DISABLED:'1',production:true}])assert.equal(adsTxt(env),null);

// Rutas de la API.
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-publicidad-'));
const make=(ads,adsText)=>createApi({store:fileStore(path.join(directory,'answers.json')),persistDays:false,log:()=>{},...(ads===undefined?{}:{ads}),...(adsText===undefined?{}:{adsText})});
async function call(api,target,method='GET'){
  const response=await api.handle(new Request(new URL(target,SITE),{method,headers:{host:'casi.test',origin:SITE}}));
  assert(response,`${target} debe tener respuesta`);
  return {status:response.status,type:response.headers.get('content-type'),cache:response.headers.get('cache-control'),text:await response.text()};
}
try{
  const plain=make(),real=make(ADSENSE,LINE),off=make(NINGUNO);
  for(const target of ['/api/publicidad','/api?route=publicidad']){
    let r=await call(plain,target);
    assert.equal(r.status,200);assert.match(r.type,/^application\/json/);assert.equal(r.cache,'public, max-age=300');
    assert.deepEqual(JSON.parse(r.text),SIMULADO,'Sin ads, createApi usa el simulado');
    assert.deepEqual(JSON.parse((await call(real,target)).text),ADSENSE);
    assert.deepEqual(JSON.parse((await call(off,target)).text),NINGUNO);
    for(const method of ['POST','PUT','DELETE']){r=await call(real,target,method);assert.equal(r.status,405,`${method} ${target}`);assert.match(r.type,/^application\/json/)}
  }
  for(const target of ['/ads.txt','/api?route=ads.txt']){
    let r=await call(real,target);
    assert.equal(r.status,200);assert.equal(r.type,'text/plain; charset=utf-8');assert.equal(r.cache,'public, max-age=300');
    assert.equal(r.text,'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n');
    for(const api of [plain,off]){r=await call(api,target);assert.equal(r.status,404);assert.equal(r.type,'text/plain; charset=utf-8');assert.doesNotMatch(r.text,/google\.com/)}
    assert.equal((await call(real,target,'POST')).status,405);
  }
  // El resto de rutas que no son de la API siguen fuera.
  assert.equal(await plain.handle(new Request(SITE+'/ads.txt.bak')),null);
  assert.equal(await plain.handle(new Request(SITE+'/index.html')),null);
  assert.equal(await plain.handle(new Request(SITE+'/sub/ads.txt')),null);

  // vercel.json lleva /ads.txt a la función antes de la regla genérica de /api/:route.
  const rewrites=JSON.parse(fs.readFileSync('vercel.json','utf8')).rewrites,index=rewrites.findIndex(r=>r.source==='/ads.txt');
  assert(index>=0,'vercel.json debe reescribir /ads.txt');
  assert.equal(rewrites[index].destination,'/api?route=ads.txt');
  assert(index<rewrites.findIndex(r=>r.source==='/api/:route'));

  // Función de Vercel: VERCEL_ENV=production con las variables → AdSense real.
  Object.assign(process.env,{SUPABASE_URL:'https://proyecto.supabase.co/',SUPABASE_SECRET_KEY:'sb_secret_prueba',VERCEL_ENV:'production',...VALID});
  delete process.env.ADS_DISABLED;
  const realFetch=globalThis.fetch;globalThis.fetch=async()=>new Response('[]',{status:200,headers:{'content-type':'application/json'}});
  let handler;
  try{({default:handler}=await import('../api/index.mjs'))}finally{globalThis.fetch=realFetch}
  const config=await handler.fetch(new Request(SITE+'/api?route=publicidad'));
  assert.equal(config.status,200);assert.deepEqual(await config.json(),ADSENSE);
  const txt=await handler.fetch(new Request(SITE+'/api?route=ads.txt'));
  assert.equal(txt.status,200);assert.equal(await txt.text(),'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
console.log('Anuncios laterales: configuración, /api/publicidad y /ads.txt correctos.');
