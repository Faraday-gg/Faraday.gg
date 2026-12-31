// Genera docs/decisiones/README.md a partir de la cabecera de cada decisión y comprueba que los documentos siguen la norma
// de docs/README.md. Uso: node scripts/documentos.mjs (escribe el índice y enseña los avisos). La prueba es
// tests/documentos.test.mjs, que GitHub pasa en cada PR.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

export const ESTADOS=['vigente','vigente en parte','sin encender','propuesta','sustituida','retirada'];
export const TEMAS={reto:'Reto diario y resultado',traza:'Traza la tendencia',ascension:'Ascensión','archivo-vivo':'Archivo Vivo',
  duelos:'Duelos, clasificatorias y apuestas',social:'Amigos, ligas, circuito, chat y comunidad',avatar:'Avatar, armario y celebraciones',
  economia:'Faradios, misiones, cofres, pase y mercado',plus:'Plus y anuncios',salon:'Salón',interfaz:'Portada, menú y aspecto general',
  contenido:'Preguntas, jornadas e imágenes',cuentas:'Cuentas, seguridad y moderación','app-iphone':'App de iPhone',
  plataforma:'Supabase, Vercel, GitHub y forma de trabajar'};
// Tamaño máximo de cada documento, en KB. Lo que se lee siempre, corto; lo demás, que quepa en una lectura.
const TOPES={'AGENTS.md':10,'CLAUDE.md':2,'README.md':8,'ARQUITECTURA.md':22,'docs/README.md':8,'docs/estado.md':8,'docs/decisiones/README.md':40};
const TOPE=40,LINEA_HISTORIAL=320;

const leer=file=>fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
const listar=(root,dir,test)=>fs.existsSync(path.join(root,dir))?fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>
  e.isDirectory()?listar(root,dir+'/'+e.name,test):test(e.name)?[dir+'/'+e.name]:[]):[];
const campo=(text,name)=>text.match(new RegExp('^- \\*\\*'+name+':\\*\\* (.+)$','m'))?.[1].trim();

export function decisiones(root){
  return listar(root,'docs/decisiones',n=>/^\d{4}-.+\.md$/.test(n)).sort().map(file=>{
    const text=leer(path.join(root,file)),name=path.basename(file),head=text.split(/^## /m)[0];
    return {file,name,n:name.slice(0,4),title:text.match(/^# (\d{4})\. (.+)$/m)?.[2]?.trim(),titleN:text.match(/^# (\d{4})\./m)?.[1],
      estado:campo(head,'Estado'),fecha:campo(head,'Fecha'),tema:campo(head,'Tema'),quien:campo(head,'Quién'),cambiada:campo(head,'Cambiada por')};
  });
}

export function indice(root){
  const all=decisiones(root),viva=d=>!['sustituida','retirada'].includes(d.estado),
    otras=d=>(d.cambiada?.match(/\[\d{4}\]\([^)]+\)/g)||[]).join(', '),
    fila=d=>`| [${d.n}](${d.name}) | ${d.title} | ${d.estado}${otras(d)?` · ${otras(d)}`:''} | ${d.fecha} |`,
    tabla=rows=>['| Nº | Decisión | Estado | Fecha |','| --- | --- | --- | --- |',...rows.map(fila)].join('\n');
  return `# Decisiones

Por qué el juego es como es. Busca el tema que vas a tocar y lee sus decisiones **vigentes**: mandan. Si una se queda corta, se escribe otra y se marca la anterior; el texto no se reescribe.

Este índice se genera con \`node scripts/documentos.mjs\` a partir de la cabecera de cada archivo ([formato](../README.md#cabecera-de-una-decisión)). No se edita a mano.

- **vigente en parte:** sigue valiendo salvo lo que cambian las que se citan al lado.
- **sin encender:** está hecha y espera una cuenta o una variable ([estado](../estado.md)).
- **propuesta:** no está hecha.

${Object.entries(TEMAS).map(([id,name])=>[name,all.filter(d=>d.tema===id&&viva(d))]).filter(([,rows])=>rows.length).map(([name,rows])=>`## ${name}\n\n${tabla(rows)}`).join('\n\n')}

## Ya no valen

Se conservan porque explican qué se probó.

${tabla(all.filter(d=>!viva(d)))}
`;
}

// Como las hace GitHub: minúsculas, sin signos y con guiones. Las repetidas llevan -1, -2…
export function anclas(text){
  const seen={},out=new Set();let code=false;
  for(const line of text.split('\n')){
    if(/^\s*```/.test(line))code=!code;
    const h=!code&&line.match(/^#{1,6} (.+)$/);if(!h)continue;
    const base=h[1].replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').trim().replace(/\s/g,'-');
    out.add(seen[base]?`${base}-${seen[base]}`:base);seen[base]=(seen[base]||0)+1;
  }
  return out;
}

// Un día del calendario de verdad: 2026-02-30 no vale.
const fecha=text=>/^20\d\d-\d\d-\d\d$/.test(text||'')&&new Date(text+'T00:00:00Z').toJSON()?.startsWith(text)===true;

export function revisar(root){
  // Con las mayúsculas exactas: Windows las perdona, y GitHub y Vercel no.
  const carpetas=new Map(),dentro=dir=>{if(!carpetas.has(dir))carpetas.set(dir,new Set(fs.existsSync(path.join(root,dir))&&fs.statSync(path.join(root,dir)).isDirectory()?fs.readdirSync(path.join(root,dir)):[]));return carpetas.get(dir)},
    existe=f=>f.replace(/\/$/,'').split('/').every((part,i,all)=>part==='.'||dentro(all.slice(0,i).join('/')||'.').has(part));
  const fallos=[],mal=(file,why)=>fallos.push(`${file}: ${why}`),
    raiz=['AGENTS.md','CLAUDE.md','README.md','ARQUITECTURA.md'],docs=[...raiz,...listar(root,'docs',n=>n.endsWith('.md'))],
    texto=Object.fromEntries(docs.filter(existe).map(f=>[f,leer(path.join(root,f))]));
  for(const f of [...raiz,'docs/README.md','docs/estado.md','docs/servicios.md','docs/trampas.md','docs/historial.md','docs/base-de-datos.md'])if(!existe(f))mal(f,'falta');
  if(existe('docs/bitacora'))mal('docs/bitacora','la bitácora se cerró: mira en docs/README.md dónde va cada cosa');

  const enlaces={};
  for(const [f,text] of Object.entries(texto)){
    const kb=Buffer.byteLength(text)/1024,tope=TOPES[f]||TOPE;
    if(kb>tope)mal(f,`ocupa ${kb.toFixed(1)} KB y el tope son ${tope}. Quita lo que ya no sirva o pártelo`);
    if(/[A-Z]:[\\/]Users[\\/]/i.test(text))mal(f,'lleva la ruta de un ordenador');
    const correo=(text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi)||[]).find(c=>!/@example\.(com|org|net)$/i.test(c));
    if(correo)mal(f,'lleva un correo');
    if(/\b(sb_secret_|sk_live_|rk_live_|whsec_|ghp_|xkeysib-)[A-Za-z0-9]{12,}/.test(text)||/\b\d{8}[A-HJ-NP-TV-Z]\b/.test(text))mal(f,'lleva algo que parece una clave o un DNI');
    const limpio=text.replace(/```[\s\S]*?```/g,'').replace(/`[^`\n]*`/g,'');
    for(const [,url,ancla] of limpio.matchAll(/\]\(<?([^)#\s>]*)(?:#([^)\s>]*))?>?\)/g)){
      if(/^[a-z]+:/i.test(url))continue;
      const dest=url?path.posix.normalize(path.posix.join(path.posix.dirname(f),decodeURIComponent(url))):f;
      if(!existe(dest)){mal(f,`el enlace a ${url} no lleva a ningún sitio`);continue}
      (enlaces[f]??=[]).push(texto[dest]?dest:dest.replace(/\/$/,'')+'/README.md');
      if(ancla&&texto[dest]&&!anclas(texto[dest]).has(decodeURIComponent(ancla)))mal(f,`en ${dest} no hay ningún apartado «${ancla}»`);
    }
  }
  // Se llega a todos siguiendo enlaces desde el índice. Dos sueltos que se enlazan entre ellos no cuentan.
  const vistos=new Set(['docs/README.md']);
  for(const f of vistos)for(const otro of enlaces[f]||[])if(texto[otro])vistos.add(otro);
  for(const f of docs)if(f.startsWith('docs/')&&!vistos.has(f))mal(f,'no se llega a él desde docs/README.md');

  const all=decisiones(root);
  for(const d of all){
    if(!d.title||d.titleN!==d.n)mal(d.file,'el título tiene que empezar por «# '+d.n+'. »');
    if(all.some(o=>o!==d&&o.n===d.n))mal(d.file,'hay otra decisión con el mismo número');
    if(!ESTADOS.includes(d.estado))mal(d.file,`estado «${d.estado}»: usa ${ESTADOS.join(', ')}`);
    if(!fecha(d.fecha))mal(d.file,`fecha «${d.fecha}»`);
    if(!d.quien)mal(d.file,'falta «Quién»');
    if(!TEMAS[d.tema])mal(d.file,`tema «${d.tema}»: usa ${Object.keys(TEMAS).join(', ')}`);
    if(['vigente en parte','sustituida'].includes(d.estado)&&!/\[\d{4}\]/.test(d.cambiada||''))mal(d.file,'falta «Cambiada por» con la decisión nueva');
    for(const [,n,url] of (d.cambiada||'').matchAll(/\[(\d{4})\](?:\(([^)]*)\))?/g))
      if(n===d.n||!all.some(o=>o.n===n&&o.name===url))mal(d.file,`«Cambiada por» cita mal la ${n}: va como [NNNN](NNNN-titulo.md)`);
  }
  if(!fallos.some(f=>f.startsWith('docs/decisiones/'))&&texto['docs/decisiones/README.md']!==indice(root))mal('docs/decisiones/README.md','no está al día: ejecuta node scripts/documentos.mjs');

  // Cada archivo del código, variable y migración, descrito en su sitio.
  const mapa=(texto['ARQUITECTURA.md']||'')+Object.entries(texto).filter(([f])=>f.startsWith('docs/modulos/')).map(([,t])=>t).join('\n');
  const nombrado=name=>new RegExp('(^|[^\\w-])'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\w-])','m').test(mapa);
  // Los de una subcarpeta pueden ir por su carpeta: `dist/armario/`.
  for(const f of [...listar(root,'dist',n=>n.endsWith('.js')),...listar(root,'lib',n=>n.endsWith('.mjs')),...listar(root,'scripts',n=>n.endsWith('.mjs'))]){
    const dir=path.posix.dirname(f);
    if(!nombrado(path.posix.basename(f))&&!(dir.includes('/')&&mapa.includes('`'+dir+'/`')))mal(f,'no sale en ARQUITECTURA.md ni en docs/modulos/');
  }
  // Variables: las que el código lee por su nombre, con read('…') o desde una lista, y las del ejemplo de .env.
  const codigo=[...listar(root,'lib',n=>n.endsWith('.mjs')),...listar(root,'api',n=>n.endsWith('.mjs')),...listar(root,'scripts',n=>n.endsWith('.mjs')),...listar(root,'ios-app/herramientas',n=>n.endsWith('.mjs')),'preview-server.mjs','content-engine.mjs'].filter(existe).map(f=>leer(path.join(root,f))).join('\n'),
    vars=new Set([/\b(?:process\.env|env)\??\.([A-Z][A-Z0-9_]{3,})/g,/\bread\('([A-Z][A-Z0-9_]{3,})'\)/g,/'(LEGAL_[A-Z]+)'/g].flatMap(uno=>[...codigo.matchAll(uno)].map(m=>m[1])));
  if(existe('.env.example'))for(const [,v] of leer(path.join(root,'.env.example')).matchAll(/^#? ?([A-Z][A-Z0-9_]{3,})=/gm))vars.add(v);
  for(const v of vars)if(!(texto['docs/servicios.md']||'').includes('`'+v+'`'))mal('docs/servicios.md',`no explica la variable ${v}`);
  for(const f of listar(root,'supabase/migrations',n=>n.endsWith('.sql'))){
    const id=path.basename(f,'.sql'),fila=(texto['docs/base-de-datos.md']||'').split('\n').find(l=>l.startsWith('|')&&l.includes('/'+id+'.sql)'));
    if(!fila)mal('docs/base-de-datos.md',`no tiene fila para la migración ${id}`);
    else if(!/^(aplicada el \d{4}-\d\d-\d\d|sin aplicar|no hace falta)/i.test(fila.split('|').at(-2).trim()))mal('docs/base-de-datos.md',`no dice si ${id} está aplicada`);
  }
  if(!fecha((texto['docs/estado.md']||'').match(/^\*\*Repasado:\*\* (.+)$/m)?.[1].trim()))mal('docs/estado.md','falta la línea «**Repasado:** AAAA-MM-DD»');
  for(const line of (texto['docs/historial.md']||'').split('\n'))if(line.startsWith('- ')&&line.replace(/\]\([^)]*\)/g,']').length>LINEA_HISTORIAL)mal('docs/historial.md',`línea demasiado larga: «${line.slice(0,60)}…»`);
  return [...new Set(fallos)];
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
  // Solo si cambia: en Windows, reescribirlo igual lo deja como «modificado» en Git por los finales de línea.
  const donde=path.join(root,'docs/decisiones/README.md'),nuevo=indice(root),antes=fs.existsSync(donde)?fs.readFileSync(donde,'utf8').replaceAll('\r\n','\n'):'';
  if(antes!==nuevo)fs.writeFileSync(donde,nuevo);
  const fallos=revisar(root);
  console.log(fallos.length?`${fallos.length} cosas por arreglar:\n- ${fallos.join('\n- ')}`:'Documentos al día.');
  process.exitCode=fallos.length?1:0;
}
