// Que no quede nada en español cuando se juega en inglés: todo dist/ y lib/ marcado y traducido, y todas las preguntas con su inglés.
// El detalle de un archivo: node scripts/idiomas.mjs comprobar dist/pase.js
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {comprobar,resumen} from '../scripts/idiomas.mjs';

const problemas=comprobar(),raíz=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
if(problemas.length)console.error(`Textos: ${problemas.length} por arreglar\n  ${resumen(problemas).join('\n  ')}`);
const contenido=spawnSync(process.execPath,['scripts/idiomas-contenido.mjs','--todo'],{cwd:raíz,encoding:'utf8',maxBuffer:64*1024*1024});
if(contenido.status!==0)console.error(`Preguntas (node scripts/idiomas-contenido.mjs --todo):\n  ${`${contenido.stdout}${contenido.stderr}`.trim().split('\n').slice(-4).join('\n  ')}`);
if(problemas.length||contenido.status!==0)process.exit(1);
console.log('Todo el juego está en inglés.');
