// La clave de Apple para la web (scripts/apple/clave-web.mjs). Claves creadas al vuelo y portapapeles de mentira: no toca el de verdad ni usa red.
import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {CLIENTE,MAXIMO,ejecutar,leerP8,portapapelesDelSistema} from '../scripts/apple/clave-web.mjs';

const carpeta=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-clave-apple-')),AHORA=Date.UTC(2030,0,10,12),DIA=86400000;
const raiz=path.join(carpeta,'proyecto'),fuera=path.join(carpeta,'documentos'),descargas=path.join(carpeta,'descargas');
for(const uno of [raiz,fuera,descargas])fs.mkdirSync(uno);
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'P-256'}),PEM=privateKey.export({type:'pkcs8',format:'pem'});
const guardar=(donde,nombre,texto=PEM)=>{const f=path.join(donde,nombre);fs.writeFileSync(f,texto);return f};
const p8=guardar(fuera,'AuthKey_CLAVE00001.p8');

// Ejecuta el guion con respuestas ya escritas; una función se ejecuta en ese momento y un Error simula Ctrl+C.
async function correr(args,respuestas,extra={}){
  const salida=[],preguntas=[],copias=[],papel={texto:'lo de antes',copiar(t){copias.push(t);this.texto=t},leer(){return this.texto+'\r\n'},vaciar(){this.texto=''},...extra.papel};
  let error=null;
  try{await ejecutar(args,{preguntar:async texto=>{preguntas.push(texto);assert(respuestas.length,'Pregunta de más: '+texto);let r=respuestas.shift();if(typeof r==='function')r=r(papel);if(r instanceof Error)throw r;return r},escribir:t=>salida.push(t),portapapeles:papel,ahora:()=>AHORA,descargas:extra.descargas||descargas,raiz})}catch(e){error=e}
  return{salida:[...salida,...preguntas,error?.message||''].join('\n'),preguntas,copias,papel,error};
}
const secretos=(texto,jwt)=>{for(const uno of [jwt,...jwt.split('.'),...PEM.split('\n').filter(l=>l&&!l.startsWith('---'))])assert(!texto.includes(uno),'Nada secreto a la vista')};

try{
  // ---------- La clave: firma, contenido y fechas
  let r=await correr([p8],['equipo0001','','']);
  assert.equal(r.error,null);assert.equal(r.preguntas.length,3,'El Key ID sale del nombre y no se pregunta');assert.equal(r.copias.length,1);
  const jwt=r.copias[0],[cabeza,cuerpo,firma]=jwt.split('.'),datos=JSON.parse(Buffer.from(cuerpo,'base64url'));
  assert(verify('sha256',Buffer.from(cabeza+'.'+cuerpo),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(firma,'base64url')));
  assert.deepEqual(JSON.parse(Buffer.from(cabeza,'base64url')),{alg:'ES256',kid:'CLAVE00001'});
  assert.deepEqual({iss:datos.iss,aud:datos.aud,sub:datos.sub},{iss:'EQUIPO0001',aud:'https://appleid.apple.com',sub:'gg.faraday.web'});assert.equal(CLIENTE,'gg.faraday.web');
  assert.equal(datos.iat,AHORA/1000);assert(datos.exp-datos.iat<=MAXIMO&&datos.exp-datos.iat>MAXIMO-3600,'Casi seis meses, sin pasarse');assert.equal(MAXIMO,15777000);
  secretos(r.salida,jwt);assert.equal(r.papel.texto,'','Al terminar no queda en el portapapeles');assert.match(r.salida,/Supabase.*Apple/);

  // ---------- El recordatorio
  const aviso=new Date(datos.exp*1000-14*DIA).toISOString().slice(0,10),ics=path.join(descargas,`renovar-clave-apple-${aviso}.ics`),texto=fs.readFileSync(ics,'utf8');
  assert(r.salida.includes(ics));secretos(texto,jwt);assert(!/CLAVE00001|EQUIPO0001/.test(texto));assert(!fs.readdirSync(descargas).some(f=>f!==path.basename(ics)),'No guarda nada más');
  assert(!/[^\r]\n/.test(texto)&&texto.endsWith('END:VCALENDAR\r\n'));assert(texto.split('\r\n').every(l=>Buffer.byteLength(l)<=75),'Líneas de 75 bytes como mucho');
  const llano=texto.replaceAll('\r\n ','');
  assert.match(llano,new RegExp(`^DTSTART;VALUE=DATE:${aviso.replaceAll('-','')}\r$`,'m'));assert.match(llano,/^DTSTAMP:20300110T120000Z\r$/m);assert.match(llano,/^UID:\S+\r$/m);
  assert.match(llano,/clave-web\.mjs/);assert.match(llano,/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  for(const uno of ['VEVENT','VALARM'])assert.equal(llano.split('BEGIN:'+uno).length,2);
  const antes=fs.readFileSync(ics,'utf8');r=await correr([p8],['EQUIPO0001','','']);assert.equal(fs.readFileSync(ics,'utf8'),antes,'No pisa uno que ya existe');assert.match(r.salida,/ya estaba/);
  r=await correr([p8,'--recordatorio',fuera],['EQUIPO0001','','']);assert(fs.existsSync(path.join(fuera,path.basename(ics))));
  r=await correr([p8],['EQUIPO0001','',''],{descargas:path.join(carpeta,'no-existe')});assert.equal(r.error,null);assert.match(r.salida,/Apunta tú la fecha/);assert.equal(r.papel.texto,'');

  // ---------- El portapapeles
  r=await correr([p8],['EQUIPO0001','',papel=>{papel.texto='otra cosa';return ''}]);assert.equal(r.papel.texto,'otra cosa','No borra lo que se haya copiado después');
  r=await correr([p8],['EQUIPO0001','',Error('Ctrl+C')]);assert(r.error);assert.equal(r.papel.texto,'','También se vacía si se cancela');
  r=await correr([p8],['EQUIPO0001','',''],{papel:{vaciar(){}}});assert.match(r.salida,/No he podido vaciar/);secretos(r.salida,r.copias[0]);
  r=await correr([p8],['EQUIPO0001',''],{papel:{copiar(t){throw Error('fallo con '+t)}}});assert.match(r.error.message,/No he podido copiar/);assert(!r.salida.includes('eyJ'),'El fallo tampoco la enseña');

  // En Windows la clave entra por la entrada estándar, nunca como argumento, y va marcada fuera del historial y de la nube.
  const órdenes=[],windows=portapapelesDelSistema('win32',(orden,args,entrada)=>{órdenes.push({orden,args,entrada});return ''});windows.copiar(jwt);windows.leer();windows.vaciar();
  assert.equal(órdenes.length,3);assert.equal(órdenes[0].entrada,jwt);assert(!JSON.stringify(órdenes.map(o=>[o.orden,o.args])).includes(jwt));
  for(const marca of ['ExcludeClipboardContentFromMonitorProcessing','CanIncludeInClipboardHistory','CanUploadToCloudClipboard'])assert(órdenes[0].args.at(-1).includes(`'${marca}'`),marca);

  // ---------- Los identificadores
  r=await correr([guardar(fuera,'AuthKey_CLAVE00002 (1).p8')],['EQUIPO0001','','']);assert.match(r.salida,/CLAVE00002/);
  r=await correr([guardar(fuera,'mi clave.p8')],['corto',' clave00003 ','EQUIPO0001','','']);assert.equal(JSON.parse(Buffer.from(r.copias[0].split('.')[0],'base64url')).kid,'CLAVE00003');
  r=await correr([p8],['EQUIPO001','EQUIPO00011','EQUIPO 001']);assert.match(r.error.message,/Team ID/);assert.equal(r.copias.length,0);

  // ---------- Lo que se rechaza
  const rechaza=async(args,motivo)=>{const x=await correr(args,[]);assert.match(x.error?.message||'',motivo);assert.equal(x.copias.length,0);assert.equal(x.papel.texto,'lo de antes');assert(!/PRIVATE KEY|OSSL|asn1/i.test(x.error.message))};
  await rechaza([],/Falta decir/);await rechaza([p8,'otro'],/comillas/);await rechaza([p8,'--nada'],/No entiendo/);await rechaza([p8,'--recordatorio'],/carpeta/);
  await rechaza([path.join(fuera,'AuthKey_NOEXISTE00.p8')],/No encuentro/);await rechaza([guardar(fuera,'AuthKey_CLAVE00004.txt')],/\.p8/);
  await rechaza([guardar(fuera,'AuthKey_CLAVE00005.p8','no es una clave')],/que se pueda leer/);
  const pem=k=>k.privateKey.export({type:'pkcs8',format:'pem'});
  await rechaza([guardar(fuera,'AuthKey_CLAVE00006.p8',pem(generateKeyPairSync('ec',{namedCurve:'P-384'})))],/P-256/);
  await rechaza([guardar(fuera,'AuthKey_CLAVE00007.p8',pem(generateKeyPairSync('rsa',{modulusLength:2048})))],/P-256/);
  fs.mkdirSync(path.join(raiz,'dentro'));await rechaza([guardar(path.join(raiz,'dentro'),'AuthKey_CLAVE00008.p8')],/Muévelo/);
  // Otra copia de cualquier repositorio (en un worktree, .git es un archivo). «proyecto-2» empieza igual que la raíz, pero no está dentro.
  const copia=path.join(carpeta,'proyecto-2');fs.mkdirSync(copia);const otra=guardar(copia,'AuthKey_CLAVE00009.p8');assert(leerP8(otra,raiz));
  fs.writeFileSync(path.join(copia,'.git'),'gitdir: x');await rechaza([otra],/Muévelo/);

  // ---------- Por la consola: error en llano, sin trazas y con código 1
  const guion=fileURLToPath(new URL('../scripts/apple/clave-web.mjs',import.meta.url)),x=spawnSync(process.execPath,[guion],{encoding:'utf8',input:''});
  assert.equal(x.status,1);assert.match(x.stderr,/Falta decir/);assert(!/\n\s+at /.test(x.stderr));
  // Sin nadie que conteste, se cancela antes de copiar.
  const y=spawnSync(process.execPath,[guion,p8],{encoding:'utf8',input:''});assert.equal(y.status,1);assert.match(y.stderr,/Cancelado/);assert(!/Copiada/.test(y.stdout));

  // ---------- Y el .p8 no entra en Git
  assert.match(fs.readFileSync(new URL('../.gitignore',import.meta.url),'utf8'),/^\*\.p8\r?$/m);
}finally{fs.rmSync(carpeta,{recursive:true,force:true})}
console.log('clave-apple: firma, fechas, portapapeles, recordatorio, rechazos y nada secreto a la vista, correctos');
