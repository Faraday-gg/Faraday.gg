// Prueba los datos del titular (lib/titular.mjs) en las páginas legales: qué variables hacen falta, que van escapados, el guion
// del despliegue, el servidor local y la copia de la app. Sin red, y sin tocar dist/.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {titularFromEnv,rellenarLegales} from '../lib/titular.mjs';
import {escribirTitular} from '../scripts/escribir-titular.mjs';

const ENV={LEGAL_NOMBRE:'Nombre <b>de</b> "Mentira" & Cía $& $1',LEGAL_NIF:'00000000-FALSO',LEGAL_DOMICILIO:"Calle D'Inventada 0,\n 00000 Ningún Sitio",LEGAL_CORREO:'contacto@example.test',LEGAL_TELEFONO:'000 000 000'};
const LEGAL='dist/legal',PÁGINAS=fs.readdirSync(LEGAL).filter(uno=>uno.endsWith('.html')),leer=(carpeta,uno)=>fs.readFileSync(path.join(carpeta,uno),'utf8');
const sin=(...quita)=>Object.fromEntries(Object.entries(ENV).filter(([uno])=>!quita.includes(uno)));

// Cada variable que falta se dice por su nombre. Sin teléfono se publica; sin cualquier otra, no se toca nada.
assert.deepEqual([titularFromEnv(ENV).missing,titularFromEnv(ENV).publicable],[[],true]);assert.equal(titularFromEnv({}).missing.length,5);
for(const una of Object.keys(ENV)){
  for(const env of [sin(una),{...ENV,[una]:'  '}]){const t=titularFromEnv(env);assert.deepEqual([t.missing,t.publicable],[[una],una==='LEGAL_TELEFONO'],una)}
  for(const página of PÁGINAS){const antes=leer(LEGAL,página),después=rellenarLegales(antes,titularFromEnv(sin(una)));if(una==='LEGAL_TELEFONO')assert.deepEqual([...new Set(después.match(/<span class="legal-pending">[^<]*<\/span>/g))],página==='terminos.html'?['<span class="legal-pending">[teléfono]</span>']:[]);else assert.equal(después,antes)}
}
assert.deepEqual(titularFromEnv({...ENV,LEGAL_CORREO:'sin arroba',LEGAL_TELEFONO:'luego'}).missing,['LEGAL_CORREO','LEGAL_TELEFONO'],'Lo que no vale, como si faltara');

// Escapado, tal cual (los «$&» no son nada especial) y sin huecos.
const hecho=rellenarLegales(leer(LEGAL,'terminos.html'),titularFromEnv(ENV));
assert.ok(hecho.includes('Nombre &#60;b&#62;de&#60;/b&#62; &#34;Mentira&#34; &#38; Cía $&#38; $1'));assert.ok(hecho.includes('Calle D&#39;Inventada 0, 00000 Ningún Sitio'));assert.ok(!/legal-pending/.test(hecho));
assert.ok(hecho.includes('000 000 000')&&!rellenarLegales(leer(LEGAL,'privacidad.html'),titularFromEnv(ENV)).includes('000 000 000'),'El teléfono solo sale donde hay hueco para él');
const hueco='<span class="legal-pending">[teléfono]</span>';
assert.equal(rellenarLegales(hueco,titularFromEnv(ENV)),'000 000 000');assert.equal(rellenarLegales(hueco,titularFromEnv(sin('LEGAL_TELEFONO'))),hueco);
assert.throws(()=>rellenarLegales('<span class="legal-pending">[otra cosa]</span>',titularFromEnv(ENV)),/otra cosa/);

const carpeta=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-titular-'));
try{
  // El guion: escribe solo con los cuatro datos y, si una página tiene un hueco que no conoce, no escribe ninguna.
  const copiar=()=>PÁGINAS.forEach(uno=>fs.copyFileSync(path.join(LEGAL,uno),path.join(carpeta,uno)));copiar();
  assert.deepEqual(escribirTitular({carpeta,titular:titularFromEnv({})}),[]);
  assert.deepEqual(escribirTitular({carpeta,titular:titularFromEnv(ENV)}),['privacidad.html','terminos.html']);assert.equal(leer(carpeta,'terminos.html'),hecho);
  assert.throws(()=>escribirTitular({carpeta,titular:titularFromEnv(ENV)}),/ningún hueco/);
  copiar();fs.appendFileSync(path.join(carpeta,'terminos.html'),'<span class="legal-pending">[raro]</span>');
  assert.throws(()=>escribirTitular({carpeta,titular:titularFromEnv(ENV)}),/raro/);assert.equal(leer(carpeta,'privacidad.html'),leer(LEGAL,'privacidad.html'));
}finally{fs.rmSync(carpeta,{recursive:true,force:true})}

// En el despliegue va antes que el contenido. Fuera de Vercel no toca el repositorio; en Vercel dice qué falta, sin valores.
assert.match(JSON.parse(fs.readFileSync('vercel.json','utf8')).buildCommand,/^node scripts\/escribir-titular\.mjs && node scripts\/publicar-contenido\.mjs --vercel$/);
const antes=PÁGINAS.map(uno=>leer(LEGAL,uno)),limpio=Object.fromEntries(Object.entries(process.env).filter(([uno])=>!/^(LEGAL_|VERCEL|SUPABASE|STRIPE|BREVO|CORREO_)/.test(uno)));
const guion=env=>spawnSync(process.execPath,['scripts/escribir-titular.mjs'],{encoding:'utf8',env:{...limpio,...env}});
assert.match(guion(ENV).stdout,/No se ha tocado nada/);
const falta=guion({...sin('LEGAL_NIF'),VERCEL_ENV:'production'});assert.equal(falta.status,0);assert.match(falta.stderr,/LEGAL_NIF/);assert.ok(!(falta.stdout+falta.stderr).includes('Inventada'));
assert.deepEqual(PÁGINAS.map(uno=>leer(LEGAL,uno)),antes);

// En local los pone el servidor al vuelo.
{
  const puerto=4454,servidor=spawn(process.execPath,['preview-server.mjs'],{env:{...limpio,...ENV,PORT:String(puerto),ANSWERS_FILE:path.join(os.tmpdir(),`faraday-titular-${process.pid}.json`)},stdio:['ignore','pipe','pipe']});
  try{
    await new Promise((sí,no)=>{servidor.stdout.once('data',sí);servidor.once('exit',()=>no(Error('El servidor no arranca')))});
    const página=await (await fetch(`http://127.0.0.1:${puerto}/legal/terminos.html`)).text();assert.equal(página,hecho);
    assert.equal(await (await fetch(`http://127.0.0.1:${puerto}/legal/legal.css`)).text(),leer(LEGAL,'legal.css'));
  }finally{servidor.removeAllListeners('exit');servidor.kill()}
  assert.deepEqual(PÁGINAS.map(uno=>leer(LEGAL,uno)),antes,'Sin tocar los archivos');
}
console.log('titular: OK');
