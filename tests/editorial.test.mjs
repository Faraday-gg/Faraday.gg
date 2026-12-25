import assert from 'node:assert/strict';
import fs from 'node:fs';
import {LAST_DAY,calendar,getDay,madridDate,written} from '../content-engine.mjs';
import {ambitos} from '../lib/generar.mjs';
import {buildContent} from '../lib/publicar.mjs';
import {auditQuestions} from '../research/auditar-preguntas.mjs';
const baseline=JSON.parse(fs.readFileSync('content/banco-base.json','utf8'));
assert.equal(baseline.length,21);assert(baseline.every(q=>q.image&&fs.existsSync('dist/'+q.image.src)&&q.reasoning?.steps.length===3&&q.referenceExpression));
// Cuenta por pasos (decisión 0029): las preguntas del piloto la traen escrita a mano.
for(const day of JSON.parse(fs.readFileSync('dist/questions.json','utf8')))for(const q of day.questions)assert(q.calc?.intro&&q.calc.result&&q.calc.rows.length>=2,`${q.id}: falta calc`);
const ids=new Set(),titles=new Set(),writtenIds=new Set(written.map(d=>d.id));
// Del 16 de noviembre a la última jornada escrita: jornadas escritas a mano (content/jornadas/, decisión 0046) o, si falta alguna, el banco.
const total=Math.round((Date.parse(LAST_DAY)-Date.parse('2026-11-16'))/86400000)+1;
for(let i=0;i<total;i++){
 const date=new Date(Date.UTC(2026,10,16+i,12)).toISOString().slice(0,10),day=getDay(date,{persist:false});
 assert.equal(day.questions.length,3);
 if(writtenIds.has(date))assert.deepEqual(day.questions.map(q=>q.ambito),ambitos(date),`${date}: el ámbito de cada pregunta es el del sorteo`);
 else assert.equal(new Set(day.questions.map(q=>q.family)).size,3);
 assert.deepEqual(day,getDay(date,{persist:false}),'La edición de una fecha es estable');
 for(const q of day.questions){assert(!ids.has(q.id));assert(!titles.has(q.title));assert(q.sources.length&&q.reasoning.steps.length&&Number.isFinite(q.answer)&&q.answer>0);assert(q.calc?.intro&&q.calc.result&&q.calc.rows.length>=2&&q.calc.rows.every(r=>r.label&&r.value),'Cuenta por pasos del banco');ids.add(q.id);titles.add(q.title)}
}
assert.equal(LAST_DAY,'2027-03-01');
assert.equal(calendar('2026-12-15',{persist:false}).availableThrough,LAST_DAY,'El calendario llega hasta la última jornada escrita, aunque el banco de plantillas acabe antes');
assert.equal(calendar('2026-12-15',{persist:false}).exhausted,false);
assert(calendar('2026-12-15',{persist:false}).days.every(d=>d.id<='2026-12-15'),'El calendario no enseña jornadas futuras');
assert.equal(getDay('2027-03-02',{persist:false}),null,'No repetir contenido al agotarse las jornadas');
assert.equal(getDay('2026-99-99',{persist:false}),null);
assert.equal(madridDate(new Date('2026-11-09T23:00:00Z')),'2026-11-10');
console.log(`OK: 21 fotos y razonamientos; ${total} ediciones nuevas (${writtenIds.size} escritas a mano), ${total*3} preguntas distintas; estabilidad y medianoche de Madrid.`);

// Jornadas escritas a mano para España y Latinoamérica (decisión 0046): mayoría mundial y español neutro.
{
  const questions=written.flatMap(d=>d.questions),count={mundial:0,espana:0,latam:0};
  for(const q of questions)count[q.ambito]++;
  if(questions.length){
    assert(count.mundial>count.espana+count.latam,'Más preguntas mundiales que de España y Latinoamérica juntas');
    assert(count.latam>0&&count.espana>0,'Hay preguntas de España y de Latinoamérica');
  }
  const local=/(?<!\p{L})(folios?|m[oó]vil(es)?|coches?|ordenador(es)?|cañas|celular(es)?|computadoras?|vosotros)(?!\p{L})/iu;
  for(const q of questions)assert(!local.test(`${q.title} ${q.detail} ${q.unit}`),`${q.id}: palabra de un solo país en el título, el detalle o la unidad`);
  console.log(`OK: ${written.length} jornadas escritas a mano tras el piloto (${count.mundial} mundiales, ${count.espana} de España, ${count.latam} de Latinoamérica), en español neutro.`);
}

// Categorías y archivo editorial (content/archivo/AAAA-MM-DD.json).
{
  const {archive,editorialDays,FIRST_DAY}=await import('../content-engine.mjs');
  const source=fs.readFileSync('dist/categories.js','utf8'),categories=new Set([...source.matchAll(/^  (\w+):\{label:/gm)].map(m=>m[1]));
  assert(categories.size>=10,'Hay categorías definidas en dist/categories.js');
  const seen=new Set(),titles=new Set();
  for(const day of editorialDays){
    assert.equal(day.questions.length,3,`${day.id}: tres preguntas`);
    assert.equal(new Set(day.questions.map(q=>q.category)).size,3,`${day.id}: tres categorías distintas`);
    assert.equal(day.name,new Intl.DateTimeFormat('es-ES',{weekday:'long',timeZone:'Europe/Madrid'}).format(new Date(day.id+'T12:00:00Z')).replace(/^./,c=>c.toUpperCase()),`${day.id}: nombre del día`);
    for(const q of day.questions){
      assert(categories.has(q.category),`${q.id}: categoría válida (${q.category})`);
      assert(!seen.has(q.id)&&!titles.has(q.title),`${q.id}: id y título únicos`);seen.add(q.id);titles.add(q.title);
      assert(Number.isFinite(q.answer)&&q.answer>0,`${q.id}: cifra positiva`);
      assert(q.title&&q.unit&&q.tag&&q.math&&q.assumptions&&q.confidence&&q.referenceExpression,`${q.id}: campos editoriales`);
      assert(q.sources.length&&q.sources.every(s=>/^https:\/\//.test(s.url)&&s.title&&s.fact),`${q.id}: fuentes con enlace`);
      assert.equal(q.reasoning?.steps?.length,3,`${q.id}: razonamiento en tres pasos`);
      if(q.image)assert(fs.existsSync('dist/'+q.image.src)&&q.image.alt&&q.image.credit&&q.image.license&&/^https:\/\//.test(q.image.url),`${q.id}: foto con atribución`);
    }
  }
  // Solo llevan foto las preguntas en las que ayuda a imaginar la escala.
  const all=editorialDays.flatMap(d=>d.questions),photos=all.filter(q=>q.image).length/all.length;
  assert(photos>=.15&&photos<=.20,`Entre el 15 y el 20 % de las preguntas escritas a mano llevan foto (ahora, ${Math.round(photos*100)} %)`);
  for(const day of archive){assert(day.id<'2026-11-09',`${day.id}: el archivo va antes del piloto`);assert(fs.existsSync(`content/archivo/${day.id}.json`))}
  for(let i=1;i<editorialDays.length;i++)assert.equal(Date.parse(editorialDays[i].id)-Date.parse(editorialDays[i-1].id),86400000,'Jornadas editoriales consecutivas');
  console.log(`OK: ${editorialDays.length} jornadas editoriales desde ${FIRST_DAY} (${archive.length} de archivo), con categoría válida; ${Math.round(photos*100)} % con foto.`);
}

// Las cuentas se pueden reproducir con sus unidades normalizadas. La auditoría separa
// los errores aritméticos de las referencias que todavía necesitan revisión humana.
{
  const {questions}=buildContent('https://local.invalid');
  for(const q of auditQuestions(questions)){
    assert(q.relativeError!==null&&q.relativeError<=.0005,`${q.id}: ${q.expression} da ${q.calculated}, esperaba ${q.answer}`);
  }
  const example=auditQuestions([{id:'ejemplo',day_id:'2026-08-09',content:{answer:120,referenceExpression:'100 ÷ 2'}}])[0];
  assert(example.issues.includes('operación y respuesta difieren más del 0,05 %'));
  for(const {id,content:q} of questions)for(const r of q.calc?.rows||[]){
    if(r.source!==undefined)assert(Number.isInteger(r.source)&&q.sources[r.source-1]&&!r.assumed,`${id}: la fila «${r.label}» apunta a una fuente existente`);
  }
  console.log(`OK: operaciones reproducibles y citas de las filas válidas en ${questions.length} preguntas.`);
}

// La plantilla antigua de las fichas de dominó redondeaba 0,00125 m² a 0,001,
// lo que daba 155 millones de piezas frente a los 124 millones con que puntuaba.
{
  const {refreshTemplateExplanation}=await import('../content-engine.mjs');
  const published={id:'daily-v1-0-5-243683bb',revision:1,unit:'fichas de dominó',answer:124000000,referenceExpression:'155.000 ÷ 0,001'};
  const corrected=refreshTemplateExplanation(published);
  assert.equal(corrected.id,published.id);
  assert.equal(corrected.answer,published.answer);
  assert.equal(auditQuestions([{id:published.id,content:corrected}])[0].relativeError,0);
  assert(corrected.calc.rows.some(row=>row.assumed&&row.value.includes('0,00125')));
  const different={...published,answer:155000000};
  assert.equal(refreshTemplateExplanation(different),different,'No explica una pregunta con otra referencia');
}
