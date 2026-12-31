// Los documentos siguen la norma de docs/README.md: tamaño, enlaces, índice de decisiones y cada archivo, variable y
// migración descritos. Las comprobaciones están en scripts/documentos.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {anclas,revisar} from '../scripts/documentos.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

assert.deepEqual([...anclas('# Uno\n## Lobby público (migración `2026_lobby`)\n```\n# no\n```\n## Uno')],['uno','lobby-público-migración-2026_lobby','uno-1']);

// En un proyecto de mentira, cada descuido se nota.
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-docs-'));
try{
  const put=(file,text)=>{fs.mkdirSync(path.dirname(path.join(tmp,file)),{recursive:true});fs.writeFileSync(path.join(tmp,file),text)};
  put('dist/nuevo.js','');put('scripts/x.mjs','');put('lib/a.mjs','const a=env.CLAVE_NUEVA,b=read(\'CLAVE_LEIDA\')');put('supabase/migrations/20270101000000_algo.sql','');
  put('lib/fotos.mjs','');put('scripts/comprobar-fotos.mjs','');put('scripts/ios/nuevo.mjs','');put('ARQUITECTURA.md','`scripts/comprobar-fotos.mjs`');put('.env.example','CLAVE_EJEMPLO=\n');
  put('docs/base-de-datos.md','| x | [y](../supabase/migrations/20270101000000_algo_mas.sql) | z | sin aplicar |\n');
  put('docs/README.md','[roto](no-existe.md) [ancla](estado.md#nada) [mayúscula](Estado.md) [d](decisiones/README.md)');put('docs/estado.md','# Estado\n\n**Repasado:** 2027-02-30\n');
  put('docs/uno.md','[dos](dos.md) hola@github.net');put('docs/dos.md','[uno](uno.md)');put('docs/suelto.md','x'.repeat(41*1024));
  put('docs/bitacora/2027-01.md','persona@correo.es');put('docs/historial.md','- '+'x'.repeat(400));
  put('docs/decisiones/0001-una.md','# 0001. Una\n\n- **Estado:** propuesta (rama x)\n- **Fecha:** 2027-01-01\n- **Quién:** Luis\n- **Tema:** duelos\n');
  put('docs/decisiones/0003-tres.md','# 0003. Tres\n\n- **Estado:** sustituida\n- **Fecha:** 2026-18-75\n- **Quién:** Luis\n- **Tema:** duelos\n- **Cambiada por:** [0001](0003-tres.md), [0002]\n');
  put('docs/decisiones/0002-dos.md','# 0002. Dos\n\n- **Estado:** sustituida\n- **Fecha:** 2027-01-01\n- **Quién:** Luis\n- **Tema:** duelos\n');
  const fallos=revisar(tmp).join('\n');
  for(const pista of ['no-existe.md no lleva','ningún apartado «nada»','docs/suelto.md: ocupa','docs/suelto.md: no se llega','docs/uno.md: no se llega','enlace a Estado.md no lleva','docs/uno.md: lleva un correo','lib/fotos.mjs: no sale','scripts/ios/nuevo.mjs: no sale',
    'variable CLAVE_LEIDA','variable CLAVE_EJEMPLO','fecha «2026-18-75»','cita mal la 0001','cita mal la 0002','la bitácora se cerró','lleva un correo','línea demasiado larga',
    'estado «propuesta (rama x)»','0002-dos.md: falta «Cambiada por»','dist/nuevo.js: no sale','variable CLAVE_NUEVA','fila para la migración 20270101000000_algo','AGENTS.md: falta','falta la línea «**Repasado'])
    assert(fallos.includes(pista),`No avisa de: ${pista}\n${fallos}`);
}finally{fs.rmSync(tmp,{recursive:true,force:true})}

const fallos=revisar(root);
assert.equal(fallos.length,0,`Documentos por arreglar (la norma está en docs/README.md):\n- ${fallos.join('\n- ')}`);
console.log('Documentos correctos.');
