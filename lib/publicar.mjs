// Publicación del contenido en Supabase: jornadas, preguntas e imágenes.
// Es incremental: compara con lo que ya hay y solo sube lo que ha cambiado.
//   - Imágenes de dist/assets → almacén público «imagenes» de Storage (compara el MD5 con el eTag).
//   - Jornadas (archivo + piloto + banco editorial; el archivo se guarda como «piloto») → «days»; sus preguntas → «questions», con image.src en Storage.
//   - Las jornadas generadas con OpenAI (source «ia», lib/generar.mjs) mandan sobre el banco editorial: no se tocan. Tampoco las
//     que el generador puede estar sustituyendo (decisión 0172): desde el sábado, el lunes siguiente; y la de mañana si es del banco.
//   - Conserva la referencia si un id vuelve con otra respuesta y la misma revisión. Si la revisión es mayor, es una
//     corrección deliberada y se publica, también en las que ya se jugaron (decisión 0151). Conserva también las
//     preguntas que ya se jugaron cuando el repositorio propone un id distinto para su posición.
//   - Las que se conservan se corrigen con content/correcciones-web.json.
// Nunca borra jornadas ni respuestas. La usan scripts/publicar-contenido.mjs y el build de Vercel.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {calendar,getDay,editorialDays,madridDate} from '../content-engine.mjs';

export const BUCKET='imagenes';
const GENERATED='ia';
const types={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const root=new URL('..',import.meta.url);
// Correcciones de las preguntas que el publicador conserva: [{id, title, revision, fields}]. title es el enunciado publicado, para no tocar
// otra pregunta que reutilice el id; fields lleva los campos que cambian, enteros.
const webCorrections=JSON.parse(fs.readFileSync(new URL('content/correcciones-web.json',root),'utf8'));

// JSON con las claves ordenadas: Postgres (jsonb) no conserva el orden de las claves.
function canonical(value){
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  return JSON.stringify(value);
}

// La pregunta de hoy espera a la publicación siguiente. Con --corregir-hoy=AAAA-MM-DD no espera, y solo vale para esa fecha (decisión 0151).
export const waitingDay=(args,today=madridDate())=>args.includes('--corregir-hoy='+today)?null:today;

// Todo el contenido del repositorio, ya con las imágenes apuntando a Storage.
export function buildContent(url){
  const pilot=editorialDays,pilotIds=new Set(pilot.map(day=>day.id));
  const last=calendar(pilot[0].id,{persist:false}).availableThrough,days=[],images=new Map();
  for(let t=Date.parse(pilot[0].id+'T12:00:00Z');t<=Date.parse(last+'T12:00:00Z');t+=86400000){const day=getDay(new Date(t).toISOString().slice(0,10),{persist:false});if(day)days.push(structuredClone(day))}
  for(const day of days)for(const q of day.questions){
    if(!q.image?.src?.startsWith('assets/'))continue;
    const name=path.basename(q.image.src);
    images.set(name,new URL('dist/'+q.image.src,root));
    q.image.src=`${url}/storage/v1/object/public/${BUCKET}/${name}`;
  }
  return {
    days:days.map(day=>({id:day.id,name:day.name,theme:day.theme||'',source:pilotIds.has(day.id)?'piloto':'banco-editorial'})),
    questions:days.flatMap(day=>day.questions.map((q,i)=>({id:q.id,day_id:day.id,position:i+1,revision:q.revision??1,title:q.title,unit:q.unit,answer:q.answer,content:q}))),
    images
  };
}

export async function publish({url,key,fetch:request=globalThis.fetch,dryRun=false,log=console.log,web=webCorrections,today=madridDate()}){
  url=(url||'').replace(/\/+$/,'');
  if(!url||!key)throw Error('Faltan SUPABASE_URL o SUPABASE_SECRET_KEY');
  async function call(target,init={}){
    const response=await request(url+target,{...init,headers:{apikey:key,...init.headers},signal:AbortSignal.timeout(60000)});
    if(!response.ok){
      const body=await response.text();
      const error=Error(`${init.method||'GET'} ${target.split('?')[0]} → ${response.status}: ${body.slice(0,300)}`);
      try{error.code=JSON.parse(body).code}catch{}
      throw error;
    }
    return response;
  }
  async function all(table,select,extra={}){
    const rows=[];
    for(let offset=0;;offset+=1000){
      const params=new URLSearchParams({select,order:'id',limit:'1000',offset:String(offset),...extra});
      const page=await(await call(`/rest/v1/${table}?${params}`)).json();
      rows.push(...page);
      if(page.length<1000)return rows;
    }
  }
  const content=buildContent(url);

  // Imágenes: el eTag de Storage es el MD5 del archivo cuando se sube de una vez.
  const stored=new Map((await(await call(`/storage/v1/object/list/${BUCKET}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',limit:1000,offset:0})})).json()).map(o=>[o.name,String(o.metadata?.eTag||'').replace(/"/g,'')]));
  const images=[...content.images].map(([name,file])=>({name,data:fs.readFileSync(file)})).filter(({name,data})=>stored.get(name)!==createHash('md5').update(data).digest('hex'));

  // Filas: solo las nuevas o con algún campo distinto.
  const sameDay=(a,b)=>a.name===b.name&&a.theme===b.theme&&a.source===b.source;
  const sameQuestion=(a,b)=>a.day_id===b.day_id&&a.position===b.position&&a.revision===b.revision&&a.title===b.title&&a.unit===b.unit&&canonical(a.content)===canonical(b.content);
  const dbDays=new Map((await all('days','id,name,theme,source')).map(d=>[d.id,d]));
  const dbQuestions=new Map((await all('questions','id,day_id,position,revision,title,unit,answer,content,answers(question_id)',{'answers.limit':'1'})).map(q=>[q.id,q]));
  const generated=new Set([...dbDays.values()].filter(d=>d.source===GENERATED).map(d=>d.id));
  // El generador escribe la jornada de mañana mientras se puede estar publicando. Desde el sábado el lunes siguiente es de la
  // comunidad, y sustituye al escrito a mano; los demás días solo sustituye a los del banco. Si la jornada está entera no se
  // toca; a medias, se completa.
  const now=today||madridDate(),dayAfter=n=>new Date(Date.parse(now+'T12:00:00Z')+n*86400000).toISOString().slice(0,10),weekDay=new Date(now+'T12:00:00Z').getUTCDay();
  const fromBank=content.days.some(d=>d.id===dayAfter(1)&&d.source==='banco-editorial');
  const held=new Set([weekDay===6&&dayAfter(2),weekDay===0&&dayAfter(1),fromBank&&dayAfter(1)]
    .filter(date=>date&&dbDays.has(date)&&[...dbQuestions.values()].filter(q=>q.day_id===date).length===3));
  const mine=content.questions.filter(q=>!generated.has(q.day_id)&&!held.has(q.day_id));
  const slot=q=>q.day_id+'|'+q.position;
  const occupied=new Map([...dbQuestions.values()].map(q=>[slot(q),q]));
  const preserved=new Set(),preservedSlots=new Set(),replaced=[];
  const preserve=published=>{
    preserved.add(published.id);
    preservedSlots.add(slot(published));
  };
  const scoringCompatible=(old,q)=>old.unit===q.unit&&old.revision===q.revision
    &&Number.isFinite(old.answer)&&Math.abs(old.answer/q.answer-1)<=1e-12;
  // Cifra corregida a propósito: la misma pregunta y unidad, con una revisión mayor (decisión 0151). La del día espera a la
  // publicación siguiente: las ligas cierran con la cifra que haya en ese momento.
  const corrected=(old,q)=>old.unit===q.unit&&q.revision>old.revision&&old.day_id!==today;

  for(const q of mine){
    const published=dbQuestions.get(q.id);
    if(published&&(!(scoringCompatible(published,q)||corrected(published,q))||slot(published)!==slot(q))){
      preserve(published);
      preservedSlots.add(slot(q));
    }
    const previous=occupied.get(slot(q));
    if(previous&&previous.id!==q.id){
      if(previous.answers?.length||dbQuestions.has(q.id))preserve(previous);
      else if(!content.questions.some(candidate=>candidate.id===previous.id))replaced.push(previous);
      else preserve(previous);
    }
  }
  const preservedDays=new Set([...preserved].map(id=>dbQuestions.get(id).day_id));
  const days=content.days.filter(d=>!generated.has(d.id)&&!held.has(d.id)&&!preservedDays.has(d.id)&&(!dbDays.has(d.id)||!sameDay(d,dbDays.get(d.id))));
  const questions=mine.filter(q=>!preservedSlots.has(slot(q))&&(!dbQuestions.has(q.id)||!sameQuestion(q,dbQuestions.get(q.id))));
  // PostgREST puede truncar decimales; la columna de puntuación publicada se
  // conserva al actualizar una explicación compatible.
  const corrections=[];
  for(const q of questions){
    const published=dbQuestions.get(q.id);
    if(published&&corrected(published,q))corrections.push(q.id);
    else if(published)delete q.answer;
  }
  const fixes=web.flatMap(({id,title,revision,fields})=>{
    const published=dbQuestions.get(id);
    if(!preserved.has(id)||published.title!==title||!corrected(published,{unit:fields.unit??published.unit,revision}))return [];
    const content={...published.content,...fields,revision};
    corrections.push(id);
    return [{id,day_id:published.day_id,position:published.position,revision,title:content.title,unit:content.unit,answer:content.answer,content}];
  });
  const removals=replaced.filter(q=>!preservedSlots.has(slot(q)));
  const summary={images:images.length,days:days.length,questions:questions.length+fixes.length,replaced:removals.map(q=>q.id),generated:generated.size};
  if(preserved.size)summary.preserved=[...preserved];
  log(`Contenido: ${content.days.length} jornadas, ${content.questions.length} preguntas y ${content.images.size} imágenes. Cambios: ${images.length} imágenes, ${days.length} jornadas, ${questions.length+fixes.length} preguntas${removals.length?`, ${removals.length} preguntas sustituidas`:''}.`);
  if(held.size)log(`No se toca la jornada del ${[...held].join(' ni la del ')}: el generador puede estar sustituyéndola.`);
  if(corrections.length){summary.corrected=corrections;log(`Se corrige la cifra de ${corrections.length} preguntas publicadas: ${corrections.join(', ')}.`)}
  if(preserved.size)log(`Se conservan referencias publicadas: ${[...preserved].join(', ')}.`);
  if(dryRun)return summary;

  for(const {name,data} of images)await call(`/storage/v1/object/${BUCKET}/${encodeURIComponent(name)}`,{method:'POST',headers:{'Content-Type':types[path.extname(name).toLowerCase()]||'application/octet-stream','x-upsert':'true','Cache-Control':'max-age=31536000'},body:data});
  const upsert=(table,rows)=>rows.length&&call(`/rest/v1/${table}?on_conflict=id`,{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(rows)});
  // El generador puede haber guardado una jornada desde que se leyó: justo antes de escribir se vuelve a mirar cuáles son suyas.
  const late=new Set((await all('days','id,source',{source:`eq.${GENERATED}`})).filter(d=>d.source===GENERATED&&!generated.has(d.id)).map(d=>d.id));
  if(late.size)log(`No se toca la jornada del ${[...late].join(' ni la del ')}: se ha generado mientras se publicaba.`);
  const early=day=>!late.has(day);
  // Si llega una respuesta durante la publicación, la FK mantiene la pregunta
  // original y omitimos su sustitución. Otros errores de escritura se elevan.
  for(const q of removals.filter(q=>early(q.day_id))){
    try{await call(`/rest/v1/questions?id=eq.${encodeURIComponent(q.id)}`,{method:'DELETE'})}
    catch(error){
      if(error.code!=='23503')throw error;
      preserve(q);
      preservedDays.add(q.day_id);
      log(`Se conserva ${q.id}: recibió una respuesta durante la publicación.`);
    }
  }
  await upsert('days',days.filter(d=>!preservedDays.has(d.id)&&early(d.id)));
  const applicable=questions.filter(q=>!preservedSlots.has(slot(q))&&early(q.day_id)),applied=fixes.filter(q=>early(q.day_id));
  await upsert('questions',[...applicable.filter(q=>q.answer!==undefined),...applied]);
  for(const q of applicable.filter(q=>q.answer===undefined)){
    // PATCH evita enviar un upsert sin la columna obligatoria answer.
    await call(`/rest/v1/questions?id=eq.${encodeURIComponent(q.id)}`,{method:'PATCH',headers:{'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(q)});
  }
  if(preserved.size)summary.preserved=[...preserved];
  summary.replaced=removals.filter(q=>!preserved.has(q.id)&&early(q.day_id)).map(q=>q.id);
  summary.days=days.filter(d=>!preservedDays.has(d.id)&&early(d.id)).length;
  summary.questions=applicable.length+applied.length;
  summary.generated+=late.size;
  log('Publicado en Supabase.');
  return summary;
}
