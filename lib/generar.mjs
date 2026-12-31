// Generación automática de jornadas con la API de OpenAI (Responses API con búsqueda web).
// Cada noche, a las 00:01 de Madrid, se crea la jornada del día siguiente con 3 preguntas nuevas
// (ver docs/decisiones/0017-jornada-diaria-generada-con-openai.md). Un día de cada dos, una de
// las tres es de actualidad. Si la jornada ya existe, no hace nada: se puede ejecutar varias veces.
// Los lunes son de la comunidad (decisión 0172): su jornada sale de lib/comunidad.mjs y sustituye también a la escrita a mano.
// La usan la ruta /api/generar-dia (lib/api.mjs) y scripts/generar-jornada.mjs.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {editorialDays,madridDate} from '../content-engine.mjs';
import {cleanText,filterWords} from './palabras.mjs';

export const SOURCE='ia';
export const DEFAULT_MODEL='gpt-6.2-sol';
const OPENAI_URL='https://api.openai.com/v1/responses';
const dayMs=86400000;
export const categories=Object.fromEntries([...fs.readFileSync(new URL('../dist/categories.js',import.meta.url),'utf8').matchAll(/^  (\w+):\{label:'([^']+)'/gm)].map(m=>[m[1],m[2]]));
const handWritten=new Set(editorialDays.map(day=>day.id));
// Vercel corta la función a los 300 s. TOTAL deja sitio para guardar; hasta dónde llega la comunidad depende de si detrás hay
// un reto a mano (no queda nada más que hacer) o hay que poder generar todavía la jornada de siempre.
const TOTAL=285000,COMMUNITY={manual:235000,normal:140000};

export const addDays=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*dayMs).toISOString().slice(0,10);
export const tomorrow=(now=new Date())=>addDays(madridDate(now),1);
// Un día de cada dos lleva una pregunta de actualidad.
export const wantsCurrent=date=>Math.round(Date.parse(date+'T12:00:00Z')/dayMs)%2===0;
// Ámbito del referente de cada pregunta (decisión 0046): se sortea por pregunta, de forma estable para cada fecha,
// sin fórmula fija. Mayoría mundial; España y Latinoamérica aparecen unos días sí y otros no, a veces dos a la vez.
export const AMBITOS={mundial:'mundial',espana:'España',latam:'Latinoamérica'};
export const PESOS={mundial:.6,espana:.18,latam:.22};
export function ambitos(date){
  const bytes=createHash('sha256').update('ambito:'+date).digest();
  return [0,1,2].map(i=>{const r=bytes.readUInt16BE(i*2)/65536;return r<PESOS.mundial?'mundial':r<PESOS.mundial+PESOS.espana?'espana':'latam'});
}
const describeAmbito={
  mundial:'referente mundial o general, que se conozca en cualquier país (sin que sea de España ni de Latinoamérica)',
  espana:'referente de España muy conocido también en Latinoamérica',
  latam:'referente latinoamericano muy conocido por cualquier hispanohablante, también en España. Varía el país (México, Argentina, Colombia, Chile, Perú, Cuba, Venezuela, Uruguay, Centroamérica, el Caribe…) y no repitas el de las preguntas recientes'
};
// Desde las 16:00 (Madrid) de la víspera ya no se espera más a la comunidad: se guarda lo que haya o se genera la de siempre.
const LAST_CALL=16;
export function lastCall(date,now=new Date()){
  const eve=addDays(date,-1),today=madridDate(now);
  return today>eve||today===eve&&Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Europe/Madrid'}).format(now))>=LAST_CALL;
}
const isMonday=date=>new Date(date+'T12:00:00Z').getUTCDay()===1;
const weekday=date=>new Intl.DateTimeFormat('es-ES',{weekday:'long',timeZone:'Europe/Madrid'}).format(new Date(date+'T12:00:00Z')).replace(/^./,c=>c.toUpperCase());

// Evalúa referenceExpression sin eval: números sin separador de miles, + − × ÷ ^, π y √(…).
export function evaluate(expression){
  const input=String(expression).replace(/\s+/g,'').replace(/[×x·]/g,'*').replace(/÷/g,'/').replace(/−/g,'-');
  const tokens=input.match(/\d+(?:[.,]\d+)?(?:e[+-]?\d+)?|[-+*/^()π√]/gi);
  if(!tokens||tokens.join('')!==input)return NaN;
  let i=0;
  const peek=()=>tokens[i],next=()=>tokens[i++];
  function primary(){
    const t=next();
    if(t==='('){const v=sum();if(next()!==')')return NaN;return v}
    if(t==='π')return Math.PI;
    if(t==='√'&&peek()==='(')return Math.sqrt(primary());
    if(t==='-')return -power();
    if(t==='+')return power();
    return t&&/^\d/.test(t)?Number(t.replace(',','.')):NaN;
  }
  function power(){const base=primary();if(peek()==='^'){next();return base**power()}return base}
  function product(){let v=power();while(peek()==='*'||peek()==='/'){const op=next(),r=power();v=op==='*'?v*r:v/r}return v}
  function sum(){let v=product();while(peek()==='+'||peek()==='-'){const op=next(),r=product();v=op==='+'?v+r:v-r}return v}
  const value=sum();return i===tokens.length?value:NaN;
}

const text={type:'string'};
export const questionSchema={
  type:'object',additionalProperties:false,
  required:['category','ambito','tag','title','detail','unit','answer','math','referenceExpression','assumptions','confidence','sources','reasoning','calc','actualidad'],
  properties:{
    category:{type:'string',enum:Object.keys(categories)},
    ambito:{type:'string',enum:Object.keys(AMBITOS)},
    tag:text,title:text,detail:text,unit:text,answer:{type:'number'},math:text,referenceExpression:text,assumptions:text,confidence:text,
    sources:{type:'array',items:{type:'object',additionalProperties:false,required:['title','url','fact'],properties:{title:text,url:text,fact:text}}},
    reasoning:{type:'object',additionalProperties:false,required:['heading','steps'],properties:{heading:text,steps:{type:'array',items:text}}},
    calc:{type:'object',additionalProperties:false,required:['intro','rows','result'],properties:{intro:text,rows:{type:'array',items:{type:'object',additionalProperties:false,required:['label','value'],properties:{label:text,value:text}}},result:text}},
    actualidad:{type:'boolean'}
  }
};
export const schema={type:'object',additionalProperties:false,required:['theme','questions'],properties:{theme:text,questions:{type:'array',items:questionSchema}}};

export function prompt({date,today,current,recent,slots=ambitos(date)}){
  const system=`Eres el editor de «Casi Casi», un juego diario de estimación en español neutro, para jugadores de España y de toda Latinoamérica. Cada día hay 3 preguntas cuya respuesta es un número positivo; el jugador estima y se puntúa por la distancia multiplicativa a la cifra de referencia.

Reglas editoriales (obligatorias):
1. Cada pregunta mezcla dos ideas de cultura general que conoce todo el mundo: un objeto cotidiano o una comida y un referente famoso, con humor. Ejemplo: «¿Cuántos ositos de gominola mide la Estatua de la Libertad?».
2. Referentes muy conocidos. Cada pregunta tiene un ámbito (ambito): «mundial» (lo conoce cualquiera, en cualquier país), «espana» o «latam» (España o Latinoamérica, pero solo lo que conoce cualquier hispanohablante a ambos lados del Atlántico). Nada de sitios o eventos locales poco conocidos.
3. Cada cifra sale de una fuente que hayas consultado con la búsqueda web: organismos oficiales, fabricantes, federaciones, museos, agencias espaciales, prensa seria; Wikipedia como último recurso. Nunca inventes datos, URL ni citas. Fecha los datos que cambian con el tiempo.
4. Las tres preguntas son de categorías distintas. Categorías posibles: ${Object.entries(categories).map(([k,v])=>`${k} (${v})`).join(', ')}.
5. Tono: títulos con gracia que acaban en «?»; «detail» explica las condiciones del juego con una broma; razonamiento en 3 pasos que el jugador pueda repetir: explica qué representa cada dato y quién lo midió, desarrolla la operación y termina con una comprobación independiente de escala o con cómo cambia el resultado si varía un supuesto. No repitas la misma división con números redondos ni inventes estimaciones sin justificarlas.
6. Español neutro, que se entienda igual en Madrid, en Ciudad de México y en Buenos Aires: evita palabras de un solo país (caña, folio, móvil, coche, ordenador, patata; celular, carro, computadora, papa) y elige otra común a todos («teléfono», «auto», «hoja de papel», «portátil»). Sin vosotros ni modismos locales. Sistema métrico. Si hay dinero, en dólares estadounidenses (o con su equivalencia en dólares).

Formato de cada pregunta:
- ambito: el que te pido para esa posición.
- tag: 2 o 3 palabras. title: la pregunta. detail: 1 o 2 frases. unit: unidad de la respuesta en plural («tazas», «veces», «km»).
- answer: la cifra de referencia (número). math: el cálculo explicado con las cifras de las fuentes, con números en formato español.
- referenceExpression: la cuenta que da answer, solo con números sin separador de miles (coma decimal), ×, ÷, +, − y paréntesis. Ej.: «13670000 × 60000 ÷ 7». Debe dar exactamente answer.
- assumptions: supuestos del modelo y lo que no se cuenta. confidence: «Dato documentado», «Dato documentado + cálculo» o «Dato documentado + modelo».
- sources: 1 a 3 fuentes con title («Organismo · Título de la página»), url (https, la página exacta que consultaste) y fact (el dato que sacas de ella, en español, con valor, unidad, año y alcance si procede). La página debe respaldar ese valor y qué mide: evita portadas genéricas. Los valores elegidos para el modelo van en assumptions: no los atribuyas a una fuente que no los midió.
- reasoning: heading corto y exactamente 3 steps.
- calc: la cuenta por pasos que se enseña tras responder. intro: una sola frase corta con la idea del cálculo. rows: de 2 a 6 filas, cada una con label (lo que representa la cifra, no el nombre de la operación: «Masa de la ISS», «Minutos en un año», nunca «Partimos de» o «Dividido entre») y value (la cifra con su unidad, en formato español; desde la segunda fila empieza por la operación: «× 182», «÷ 7 kg»; un subtotal opcional empieza por «=»). result: el nombre del resultado («Jamones», «Años»); la cifra final la pone el juego.
- actualidad: true solo si la pregunta trata un tema de actualidad.
theme: lema del día que une las tres preguntas en pocas palabras («Café, Andes y cielo»).`;
  const user=`Escribe la jornada del ${weekday(date).toLowerCase()} ${date}. Hoy es ${today}.
Ámbito de cada pregunta, en este orden:
${slots.map((a,i)=>`- Pregunta ${i+1}: ambito «${a}», ${describeAmbito[a]}.`).join('\n')}
${current?'Una de las tres preguntas (y solo una) debe ser de actualidad, respetando su ámbito: un tema del que se esté hablando estos últimos días en el mundo, en España o en Latinoamérica (deporte, ciencia, tecnología, cultura, economía…), buscado en noticias recientes y con la cifra bien fechada. Evita tragedias, política partidista y temas que puedan ofender. Márcala con actualidad: true y las otras con false.':'Hoy ninguna pregunta es de actualidad: las tres llevan actualidad: false.'}
${recent.length?`No repitas referentes ni ideas de estas preguntas recientes:\n${recent.map(t=>'- '+t).join('\n')}`:''}`;
  return {system,user};
}

// Lo que escriben un jugador y una IA que lee páginas de fuera no entra tal cual (decisión 0172): fuera los signos de HTML y los
// caracteres de control, solo los campos que se conocen y las direcciones, solo https y sin comillas ni espacios.
const line=value=>cleanText(value,Infinity,/[<>]/g);
export function safeUrl(value){
  if(typeof value!=='string'||value.length>500||!/^https:\/\/[^\s"'<>`\\]+$/.test(value))return '';
  try{const url=new URL(value);return !url.username&&!url.password&&/\.[a-z][a-z0-9-]+$/i.test(url.hostname)&&!/\.(local|internal)$/i.test(url.hostname)?url.href:''}catch{return ''}
}
const list=value=>Array.isArray(value)?value:[];
export function cleanQuestion(q){
  const texts=Object.fromEntries(Object.keys(MAX).map(key=>[key,line(q?.[key])]));
  return {category:q?.category,ambito:q?.ambito,...texts,answer:q?.answer,
    sources:list(q?.sources).map(s=>({title:line(s?.title),url:safeUrl(s?.url),fact:line(s?.fact)})),
    reasoning:{heading:line(q?.reasoning?.heading),steps:list(q?.reasoning?.steps).map(line)},
    calc:{intro:line(q?.calc?.intro),rows:list(q?.calc?.rows).map(r=>({label:line(r?.label),value:line(r?.value)})),result:line(q?.calc?.result)},
    actualidad:q?.actualidad===true};
}
// Lo más largo que se admite en cada texto: bastante más que lo que hay escrito a mano.
const MAX={tag:40,title:200,detail:500,unit:40,math:900,referenceExpression:250,assumptions:900,confidence:60};

// Errores de una pregunta suelta (también la usan las preguntas de la comunidad, lib/comunidad.mjs).
export function validateQuestion(q){
  const errors=[],p=m=>errors.push(m);
  if(!Object.hasOwn(categories,q.category))p('categoría no válida: '+q.category);
  for(const k of ['tag','title','detail','unit','math','referenceExpression','assumptions','confidence'])if(typeof q[k]!=='string'||!q[k].trim())p('falta '+k);
  const texts=[...Object.entries(MAX).map(([k,max])=>[k,q[k],max]),...(q.sources||[]).flatMap(s=>[['fuente',s?.title,200],['dato de la fuente',s?.fact,500]]),
    ['heading',q.reasoning?.heading,120],...(q.reasoning?.steps||[]).map(step=>['paso',step,700]),['intro',q.calc?.intro,300],['result',q.calc?.result,60],
    ...(q.calc?.rows||[]).flatMap(r=>[['fila',r?.label,100],['valor',r?.value,60]])];
  for(const [k,text,max] of texts)if(typeof text==='string'){if(text.length>max)p(k+' demasiado largo');if(filterWords(text)!==text)p(k+' con una palabra que no se publica')}
  if(!/\?\s*$/.test(q.title||''))p('el título debe ser una pregunta');
  if(!Number.isFinite(q.answer)||q.answer<=0||q.answer>1e30)p('answer debe ser un número positivo');
  const value=evaluate(q.referenceExpression);
  if(!Number.isFinite(value)||Math.abs(value-q.answer)>Math.abs(q.answer)*.005)p(`referenceExpression (${q.referenceExpression}) no da answer (${q.answer})`);
  if(!Array.isArray(q.sources)||!q.sources.length||q.sources.length>3||!q.sources.every(s=>s.title&&s.fact&&safeUrl(s.url)))p('fuentes incompletas (title, url https, fact)');
  if(q.reasoning?.steps?.length!==3||!q.reasoning.heading)p('reasoning necesita heading y 3 steps');
  if(!q.calc?.intro?.trim()||!q.calc.result?.trim()||!Array.isArray(q.calc.rows)||q.calc.rows.length<2||q.calc.rows.length>6||!q.calc.rows.every(r=>r?.label?.trim()&&r.value?.trim()))p('calc necesita intro, result y de 2 a 6 filas con label y value');
  return errors;
}

// Valida la jornada como research/validar-archivo.mjs. Devuelve la lista de errores (vacía si es válida).
export function validate(day,{current,slots}={}){
  const errors=[],e=m=>errors.push(m);
  if(!day?.theme?.trim())e('falta theme');
  if(day?.questions?.length!==3)return [...errors,'debe tener 3 preguntas'];
  if(new Set(day.questions.map(q=>q.category)).size!==3)e('categorías repetidas');
  const currents=day.questions.filter(q=>q.actualidad).length;
  if(current!==undefined&&currents!==(current?1:0))e(current?'falta la pregunta de actualidad (exactamente una)':'hoy no toca pregunta de actualidad');
  day.questions.forEach((q,i)=>{
    if(slots&&q.ambito!==slots[i])e(`P${i+1} el ámbito debe ser «${slots[i]}» (es «${q.ambito}»)`);
    for(const m of validateQuestion(q))e(`P${i+1} ${m}`);
  });
  return errors;
}

// Comprueba que las URL de las fuentes existen. Muchas webs, también oficiales, rechazan a los robots (ROBOTS): eso cuenta como
// que se abre. Descarta una página que no existe o que da cualquier otro error (404, 410, 400…), y la que no responde. Un fallo
// del servidor (5xx) solo descarta si ninguna otra fuente de esa pregunta se abre.
const ROBOTS=[401,403,405,406,429,451];
export async function brokenSources(day,request){
  const urls=[...new Set(day.questions.flatMap(q=>q.sources.map(s=>s.url)))];
  const results=new Map(await Promise.all(urls.map(async url=>[url,await probe(url,request)])));
  const errors=day.questions.flatMap(q=>{
    const open=q.sources.some(s=>!results.get(s.url).bad&&!results.get(s.url).down);
    return q.sources.flatMap(({url})=>{const {bad,down}=results.get(url);return bad||down&&!open?[`${url} → ${bad||down}`]:[]});
  });
  return [...new Set(errors)];
}
// {} si se abre, {down} si el servidor falla y {bad} si no sirve. Las redirecciones se siguen a mano, como mucho tres, y cada
// salto tiene que ser una dirección admitida (safeUrl): la URL la ha dado la IA y puede llevar a cualquier sitio.
async function probe(url,request){
  const signal=AbortSignal.timeout(10000);
  try{
    for(let hops=0,next=url;;){
      const response=await request(next,{method:'GET',redirect:'manual',headers:{'User-Agent':'Mozilla/5.0 (compatible; CasiCasi/1.0)'},signal});response.body?.cancel?.();
      const to=response.status>=300&&response.status<400?response.headers?.get('location'):null;
      if(!to)return response.status>=500?{down:response.status}:response.status>=400&&!ROBOTS.includes(response.status)?{bad:response.status}:{};
      if(++hops>3)return {bad:'demasiadas redirecciones'};
      next=safeUrl(new URL(to,next).href.replaceAll("'",'%27'));
      if(!next)return {bad:'redirige a una dirección no admitida'};
    }
  }catch(error){return {bad:error?.name==='TimeoutError'?'sin respuesta':'no se puede abrir'}}
}

export async function askOpenAI({apiKey,model,request,system,user,format={name:'jornada',schema},search=true,timeout=170000,effort='medium',searches=12}){
  const response=await request(OPENAI_URL,{
    method:'POST',
    headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':'application/json'},
    // store:false = OpenAI no guarda la respuesta. searches pone tope a las búsquedas, que se cobran una a una.
    body:JSON.stringify({model,store:false,reasoning:{effort},input:[{role:'developer',content:system},{role:'user',content:user}],...(search?{tools:[{type:'web_search'}],max_tool_calls:searches}:{}),text:{format:{type:'json_schema',name:format.name,strict:true,schema:format.schema}}}),
    signal:AbortSignal.timeout(timeout)
  });
  if(!response.ok)throw Error(`OpenAI respondió ${response.status}: ${(await response.text()).slice(0,300)}`);
  const data=await response.json();
  if(data.status&&data.status!=='completed')throw Error(`OpenAI no terminó la respuesta (${data.status}${data.incomplete_details?.reason?': '+data.incomplete_details.reason:''})`);
  const output=(data.output||[]).filter(o=>o.type==='message').flatMap(o=>o.content||[]);
  const refusal=output.find(c=>c.type==='refusal');if(refusal)throw Error('OpenAI rechazó la petición: '+refusal.refusal);
  // Sin búsqueda no hay cifra: lo escrito de memoria es un fallo pasajero, nunca una pregunta ni un descarte.
  if(search&&!(data.output||[]).some(o=>o.type==='web_search_call'&&o.status==='completed'))throw Error('OpenAI respondió sin buscar en la web');
  const raw=output.filter(c=>c.type==='output_text').map(c=>c.text).join('');
  try{return JSON.parse(raw)}catch{throw Error('OpenAI no devolvió un JSON válido')}
}

// Crea la jornada de `date`. Devuelve {status:'creada'|'omitida'|'pendiente'|'prueba', date, reason?, day?}. «pendiente» = el
// lunes de la comunidad se ha quedado sin resolver (un fallo pasajero, o las elegidas cambiaban) y se volverá a intentar.
//   store: supabaseStore (dayInfo, days, saveGeneratedDay, generatedReady). Puede ser null con save:false.
//   save:false genera y valida sin guardar (scripts/generar-jornada.mjs --prueba).
//   community (opcional): (date, {until, solved, fill}) => {day, prize} | {pending, hold?} | {retry, reason} | null. Los lunes se
//   prueba antes con las 3 preguntas más votadas (communityDay en lib/comunidad.mjs). null = no hay ninguna válida: sale el
//   reto a mano o se genera la de siempre. fill() genera esta, para los huecos.
//   clock (opcional, pruebas): el reloj con el que se reparte el tiempo. started: desde cuándo se cuenta.
export async function generateDay({date,store,apiKey,model=DEFAULT_MODEL,fetch:request=globalThis.fetch,save=true,now=new Date(),checkUrls=true,attempts=2,log=console.log,community=null,clock=Date.now,started=clock()}){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))throw Error('Fecha no válida: '+date);
  if(!apiKey)throw Error('Falta OPENAI_API_KEY');
  if(save&&!store?.saveGeneratedDay)throw Error('Para guardar la jornada hace falta Supabase (SUPABASE_URL y SUPABASE_SECRET_KEY)');
  // Las jornadas escritas a mano no se tocan, salvo los lunes, que son de la comunidad (decisión 0172).
  const left=()=>TOTAL-(clock()-started),monday=community&&isMonday(date);let manual=handWritten.has(date);
  if(manual&&!monday)return {status:'omitida',date,reason:'jornada escrita a mano'};
  // Antes de gastar en OpenAI: sin su función en la base de datos no se podría guardar.
  if(save&&store.generatedReady&&!await store.generatedReady())throw Error('Falta aplicar en Supabase la migración jornadas_de_la_comunidad: no se puede guardar la jornada');
  if(store?.dayInfo){
    const info=await store.dayInfo(date);
    if(info?.source===SOURCE&&info.questions===3)return {status:'omitida',date,reason:'ya estaba generada'};
    if(info?.source==='piloto'){if(!monday)return {status:'omitida',date,reason:'jornada escrita a mano'};manual=true}
    // Una jornada se sustituye solo si nadie la ha jugado todavía.
    if(info?.answered)return {status:'omitida',date,reason:'la jornada ya tiene respuestas'};
  }
  if(manual&&date<=madridDate(now))return {status:'omitida',date,reason:'el día ya ha empezado'};
  // La jornada de siempre, generada y validada, sin guardar.
  async function write(){
    const today=madridDate(now),current=wantsCurrent(date);
    const recent=store?.days?(await store.days(addDays(date,-60),addDays(date,-1)).catch(()=>[])).flatMap(d=>d.questions.map(q=>q.title)):[];
    const slots=ambitos(date),{system,user}=prompt({date,today,current,recent,slots});
    // Solo se reintenta si queda tiempo para otra respuesta entera.
    let errors=[],day;
    for(let attempt=1;attempt<=attempts;attempt++){
      if(attempt>1&&left()<120000)break;
      const generated=await askOpenAI({apiKey,model,request,timeout:Math.max(1000,Math.min(170000,left()-25000)),system,user:attempt===1?user:`${user}\n\nEl intento anterior no era válido: ${errors.join('; ')}. Corrígelo.`});
      day={
        id:date,name:weekday(date),theme:line(generated.theme).slice(0,120),
        questions:(generated.questions||[]).map((q,i)=>({id:`ia-${date}-${i+1}`,revision:1,verifiedAt:today,...cleanQuestion(q),generated:{by:'openai',model,at:now.toISOString()}}))
      };
      errors=validate(day,{current,slots});
      if(!errors.length&&checkUrls)errors=(await brokenSources(day,request)).map(m=>'fuente que no existe: '+m);
      if(!errors.length)break;
      log(`Jornada ${date}, intento ${attempt} no válido: ${errors.join('; ')}`);
    }
    if(errors.length)throw Error(`No se pudo generar una jornada válida para ${date}: ${errors.join('; ')}`);
    return day;
  }
  if(monday){
    // Lo resuelto y lo generado para los huecos se conserva por si al guardar hay que volver a elegir.
    const until=started+(manual?COMMUNITY.manual:COMMUNITY.normal),solved=new Map();let filled;
    const fill=async()=>filled??=(await write()).questions;
    for(let turn=1;;turn++){
      const chosen=await community(date,{until,solved,fill}).catch(error=>({pending:error?.message||String(error)}));
      let again=chosen?.retry?chosen.reason:null;
      if(chosen?.day){
        if(!save)return {status:'prueba',date,day:chosen.day};
        const kept=await store.saveGeneratedDay(chosen.day,SOURCE,chosen.prize);
        if(kept?.retry)again=kept.reason;
        else if(kept?.saved===false)return {status:'omitida',date,reason:kept.reason};
        else{
          log(`Jornada ${date} de la comunidad: ${chosen.day.questions.map(q=>q.title).join(' | ')}`);
          return {status:'creada',date,day:chosen.day,reason:'preguntas de la comunidad'};
        }
      }
      // Una elegida ha cambiado (denuncia, cuenta borrada…): se vuelve a elegir en esta misma llamada si queda tiempo.
      if(again){
        log(`Preguntas de la comunidad (${date}), hay que volver a elegir: ${again}`);
        if(turn<3&&left()>30000)continue;
        return {status:'pendiente',date,reason:again};
      }
      if(chosen?.pending){
        log(`Preguntas de la comunidad (${date}), sin resolver: ${chosen.pending}`);
        if(manual||chosen.hold||!lastCall(date,now))return {status:'pendiente',date,reason:chosen.pending};
      }
      if(manual)return {status:'omitida',date,reason:'jornada escrita a mano: no hay preguntas válidas de la comunidad'};
      break;
    }
  }
  const day=await write();
  if(!save)return {status:'prueba',date,day};
  const kept=await store.saveGeneratedDay(day,SOURCE);if(kept?.saved===false)return {status:'omitida',date,reason:kept.reason};
  log(`Jornada ${date} generada con ${model}: ${day.questions.map(q=>q.title).join(' | ')}`);
  return {status:'creada',date,day};
}
