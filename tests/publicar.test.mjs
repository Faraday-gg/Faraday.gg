// Prueba la publicación incremental del contenido (lib/publicar.mjs y scripts/publicar-contenido.mjs)
// contra una API de Supabase simulada en memoria (REST + Storage). No usa red ni credenciales reales.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {publish,buildContent,waitingDay,BUCKET} from '../lib/publicar.mjs';

const URL_BASE='https://proyecto.supabase.co',KEY='sb_secret_prueba';
function fakeSupabase(){
  const days=new Map(),questions=new Map(),objects=new Map(),answered=new Set(),calls=[];
  async function fetch(input,init={}){
    const url=new URL(input),method=init.method||'GET',headers=new Headers(init.headers);calls.push({method,path:url.pathname});
    if(headers.get('apikey')!==KEY)return new Response('{}',{status:401});
    if(url.pathname===`/storage/v1/object/list/${BUCKET}`)return Response.json([...objects].map(([name,data])=>({name,metadata:{eTag:`"${createHash('md5').update(data).digest('hex')}"`,size:data.length}})));
    if(url.pathname.startsWith(`/storage/v1/object/${BUCKET}/`)){assert.equal(headers.get('x-upsert'),'true');objects.set(decodeURIComponent(url.pathname.split('/').pop()),Buffer.from(init.body));return new Response('{}',{status:200})}
    const table={days,questions}[url.pathname.replace('/rest/v1/','')];if(!table)return new Response('{}',{status:404});
    if(method==='GET'){
      const offset=Number(url.searchParams.get('offset')),limit=Number(url.searchParams.get('limit'));
      const rows=structuredClone([...table.values()].sort((a,b)=>a.id<b.id?-1:1).slice(offset,offset+limit));
      if(table===questions&&url.searchParams.get('select').includes('answers(')){
        for(const row of rows)row.answers=answered.has(row.id)?[{question_id:row.id}]:[];
      }
      return Response.json(rows);
    }
    if(method==='PATCH'){
      const id=url.searchParams.get('id').replace(/^eq\./,'');
      table.set(id,{...table.get(id),...JSON.parse(init.body)});
      return new Response(null,{status:204});
    }
    if(method==='DELETE'){const id=url.searchParams.get('id').replace(/^eq\./,'');if(answered.has(id))return new Response('{"code":"23503"}',{status:409});table.delete(id);return new Response(null,{status:204})}
    assert.match(headers.get('prefer'),/resolution=merge-duplicates/);
    for(const row of JSON.parse(init.body)){
      if(table===questions){assert(days.has(row.day_id),'La jornada existe antes que sus preguntas');for(const q of questions.values())if(q.id!==row.id&&q.day_id===row.day_id&&q.position===row.position)return new Response('{"code":"23505"}',{status:409})}
      // Como Postgres: jsonb no conserva el orden de las claves.
      table.set(row.id,JSON.parse(JSON.stringify(row,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?1:-1)):v)));
    }
    return new Response(null,{status:201});
  }
  return {fetch,days,questions,objects,answered,calls};
}
const quiet=()=>{};
const sb=fakeSupabase(),run=(options={})=>publish({url:URL_BASE+'/',key:KEY,fetch:sb.fetch,log:quiet,...options});
const content=buildContent(URL_BASE);

// 1. Primera publicación: todo.
let result=await run();
// Archivo (92 jornadas) + piloto (7) + escritas a mano después (106). Fotos distintas: las del archivo y el piloto (solo el 15–20 % lleva) y las del banco.
assert.deepEqual(result,{images:108,days:205,questions:615,replaced:[],generated:0});
assert.equal(sb.questions.size,615);assert.equal(sb.objects.size,108);
assert([...sb.questions.values()].every(q=>!q.content.image||q.content.image.src.startsWith(`${URL_BASE}/storage/v1/object/public/${BUCKET}/`)),'Las imágenes (cuando la pregunta lleva) apuntan a Storage');
assert.equal(sb.days.get('2026-11-09').source,'piloto');assert.equal(sb.days.get('2026-12-14').source,'piloto');assert.equal(sb.days.get('2027-03-01').source,'piloto');

// 2. Sin cambios: no escribe nada (aunque Postgres haya reordenado las claves de jsonb).
sb.calls.length=0;result=await run();
assert.deepEqual(result,{images:0,days:0,questions:0,replaced:[],generated:0});
assert(sb.calls.every(c=>c.method==='GET'||c.path.startsWith('/storage/v1/object/list/')),'Solo lecturas');

// 3. Prueba en seco: cuenta, pero no escribe.
sb.questions.get('piloto-v2-2').title='editado a mano';sb.calls.length=0;
assert.equal((await run({dryRun:true})).questions,1);assert.equal(sb.questions.get('piloto-v2-2').title,'editado a mano');

// 4. Lo que cambia se vuelve a publicar: una pregunta y una imagen.
sb.objects.set([...sb.objects.keys()][0],Buffer.from('otra imagen'));
result=await run();assert.equal(result.questions,1);assert.equal(result.images,1);
assert.notEqual(sb.questions.get('piloto-v2-2').title,'editado a mano');

// 5. Una pregunta antigua en la misma fecha y posición se retira si no tiene respuestas…
const slot=content.questions[5],old={...structuredClone(sb.questions.get(slot.id)),id:'pregunta-antigua'};
sb.questions.delete(slot.id);sb.questions.set(old.id,old);
result=await run();assert.deepEqual(result.replaced,['pregunta-antigua']);
assert(!sb.questions.has('pregunta-antigua')&&sb.questions.has(slot.id));

// 6. Una pregunta jugada y un id reutilizado con otro objetivo se conservan.
sb.questions.delete(slot.id);sb.questions.set(old.id,old);sb.answered.add(old.id);
const reuse=content.questions[0],published={...sb.questions.get(reuse.id),answer:reuse.answer*2};
published.content={...published.content,answer:published.answer};
sb.questions.set(reuse.id,published);
const sameScore=sb.questions.get('piloto-v2-2');
sameScore.answer=Number(sameScore.answer.toPrecision(15));
sameScore.title='explicación anterior';
result=await run();
assert.deepEqual(new Set(result.preserved),new Set([old.id,reuse.id]));
assert(sb.questions.has(old.id)&&!sb.questions.has(slot.id));
assert.equal(sb.questions.get(reuse.id).answer,published.answer);
assert.equal(sb.questions.get('piloto-v2-2').answer,sameScore.answer);
assert.notEqual(sb.questions.get('piloto-v2-2').title,'explicación anterior','Se aplica la corrección compatible');
sb.questions.set(reuse.id,structuredClone(reuse));

// 6b. Una revisión mayor corrige la cifra de una pregunta publicada, aunque ya se haya jugado (decisión 0151). Con la misma
// revisión o con otra unidad, se conserva la publicada.
for(const [change,fixed] of [[{revision:reuse.revision-1},true],[{},false],[{revision:reuse.revision-1,unit:'otra unidad'},false]]){
  const before={...structuredClone(reuse),answer:reuse.answer*2,...change};before.content={...before.content,answer:before.answer,unit:before.unit};
  sb.questions.set(reuse.id,before);sb.answered.add(reuse.id);sb.answered.delete(old.id);
  assert.deepEqual((await run({dryRun:true})).corrected,fixed?[reuse.id]:undefined);assert.equal(sb.questions.get(reuse.id).answer,before.answer,'La prueba en seco no escribe');
  result=await run();const after=sb.questions.get(reuse.id);
  assert.equal(after.answer,fixed?reuse.answer:before.answer);assert.equal(after.content.answer,after.answer);assert.equal(after.revision,fixed?reuse.revision:before.revision);
  assert.equal(result.preserved?.includes(reuse.id)??false,!fixed);
  if(fixed)assert.deepEqual((await run()).questions,0,'Una vez corregida, no se vuelve a escribir');
}
{ // La del día no se corrige hasta que acaba el día.
  const before={...structuredClone(reuse),answer:reuse.answer*2,revision:reuse.revision-1};sb.questions.set(reuse.id,before);
  result=await run({today:reuse.day_id});assert.equal(result.corrected,undefined);assert(result.preserved.includes(reuse.id));assert.equal(sb.questions.get(reuse.id).answer,before.answer);
  assert.deepEqual((await run({today:'2099-01-01'})).corrected,[reuse.id]);assert.equal(sb.questions.get(reuse.id).answer,reuse.answer);
  // --corregir-hoy no espera, y solo vale para esa fecha.
  const args=['--vercel','--corregir-hoy='+reuse.day_id];sb.questions.set(reuse.id,before);
  assert.equal(waitingDay(['--vercel'],reuse.day_id),reuse.day_id);assert.equal(waitingDay(args,'2099-01-01'),'2099-01-01');
  assert.deepEqual((await run({today:waitingDay(args,reuse.day_id)})).corrected,[reuse.id]);assert.equal(sb.questions.get(reuse.id).answer,reuse.answer);
}
sb.questions.set(reuse.id,structuredClone(reuse));

// 6c. Una pregunta que solo sigue en la web se corrige con content/correcciones-web.json: cambia esos campos y nada más.
sb.questions.set(old.id,{...old,revision:1});sb.questions.delete(slot.id);sb.answered.add(old.id);
const web=[{id:old.id,title:old.title,revision:2,fields:{answer:old.answer*2,math:'cuenta corregida'}},{id:'no-esta-en-la-web',title:'otra',revision:2,fields:{answer:1}}];
assert.equal((await run({web:[{...web[0],title:'Otra pregunta con el mismo id'}],dryRun:true})).questions,0,'Si el enunciado publicado es otro, no se toca');
result=await run({web});const fixedWeb=sb.questions.get(old.id);
assert.deepEqual(result.corrected,[old.id]);assert.equal(result.questions,1);assert(!sb.questions.has('no-esta-en-la-web')&&!sb.questions.has(slot.id));
assert.equal(fixedWeb.answer,old.answer*2);assert.equal(fixedWeb.revision,2);assert.equal(fixedWeb.title,old.title);
assert.deepEqual(fixedWeb.content,{...JSON.parse(JSON.stringify(old.content)),answer:old.answer*2,math:'cuenta corregida',revision:2});
assert.equal((await run({web})).questions,0,'Una vez corregida, no se vuelve a escribir');
{ // Si el publicador no la conserva, manda el repositorio y la corrección de la web no actúa.
  const q=content.questions.find(q=>q.id==='piloto-v2-15');
  assert.equal((await run({web:[{id:q.id,title:q.title,revision:q.revision+1,fields:{math:'otra'}}]})).questions,0);assert.equal(sb.questions.get(q.id).revision,q.revision);
}
sb.answered.delete(old.id);sb.questions.set(old.id,old);

// 7. Las jornadas generadas con OpenAI (source «ia») no se tocan: ni la jornada ni sus preguntas.
sb.answered.clear();sb.questions.delete(old.id);await run();
const iaDay='2026-12-14';sb.days.get(iaDay).source='ia';
for(const q of [...sb.questions.values()])if(q.day_id===iaDay)sb.questions.delete(q.id);
for(const position of [1,2,3])sb.questions.set(`ia-${iaDay}-${position}`,{id:`ia-${iaDay}-${position}`,day_id:iaDay,position,revision:1,title:'generada',unit:'u',answer:1,content:{}});
result=await run();
assert.deepEqual(result,{images:0,days:0,questions:0,replaced:[],generated:1});
assert.equal(sb.days.get(iaDay).source,'ia');assert(sb.questions.has(`ia-${iaDay}-1`),'Las preguntas generadas siguen ahí');

// 8. En Vercel solo publica en producción, y sin claves no bloquea el despliegue.
const script=env=>spawnSync(process.execPath,['scripts/publicar-contenido.mjs','--vercel'],{env:{PATH:process.env.PATH,...env},encoding:'utf8'});
let r=script({VERCEL_ENV:'preview',SUPABASE_URL:'http://127.0.0.1:9',SUPABASE_SECRET_KEY:KEY});assert.equal(r.status,0);assert.match(r.stdout,/solo se publica en producción/);
r=script({VERCEL_ENV:'production'});assert.equal(r.status,0);assert.match(r.stderr,/faltan SUPABASE_URL o SUPABASE_SECRET_KEY/);
r=script({VERCEL_ENV:'production',SUPABASE_URL:'http://127.0.0.1:9',SUPABASE_SECRET_KEY:KEY});assert.equal(r.status,1,'Si Supabase falla en producción, el despliegue falla');

console.log('OK: publicación incremental (primera carga, sin cambios, prueba en seco, cambios, sustitución segura, jornadas generadas intactas) y build de Vercel solo en producción.');
