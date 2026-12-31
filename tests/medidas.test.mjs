// Prueba las unidades en las que se puede responder (dist/medidas.js): que cada pregunta tenga la suya clasificada a
// propósito, que las opciones no dependan de la respuesta y que las conversiones sean exactas.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import '../dist/medidas.js';

const M=globalThis.Medidas,leer=f=>JSON.parse(fs.readFileSync(new URL('../'+f,import.meta.url),'utf8'));
const carpeta=dir=>fs.readdirSync(new URL(`../${dir}/`,import.meta.url)).filter(f=>f.endsWith('.json')).map(f=>leer(`${dir}/${f}`));
const preguntas=[...carpeta('content/archivo'),...carpeta('content/jornadas'),...leer('dist/questions.json')].flatMap(d=>d.questions).concat(leer('content/banco-base.json'));
assert(preguntas.length>600&&preguntas.every(q=>q.id&&q.unit),'se leen todas las preguntas');
const ids=(unidad,id)=>M.describir(unidad,id).opciones.map(o=>o.id).join(' ');
const nombres=unidad=>M.describir(unidad).opciones.map(o=>o.nombre).join(' · ');
const casi=(a,b,texto,margen=1e-12*Math.abs(b))=>assert(Math.abs(a-b)<=margen,`${texto}: ${a} en vez de ${b}`);

// Plantillas de reserva de content-engine.mjs.
const plantillas=[...fs.readFileSync(new URL('../content-engine.mjs',import.meta.url),'utf8').matchAll(/\['([^']+)',[\d.*]+,'(?:m²|kg|m|L)'/g)].map(m=>m[1]);
assert.equal(plantillas.length,32,'se leen las plantillas');

const FAMILIAS=['longitud','peso','volumen','velocidad','superficie','tiempo','temperatura','ritmo','dinero','cuenta','fija'];
const casos=[...preguntas,...plantillas.map(unit=>({unit})),
  ...['pulgadas','pies','yardas','millas','mg','libras','onzas','toneladas cortas','ml','m³','onzas líquidas','galones','m/s','km/s','mph','cm²','hectáreas','pulgadas²','pies²','acres','millas²',
    'microsegundos','semanas','meses','décadas','siglos','millones de años','millones de toneladas','miles de km','°F','rosas','pesos','goles/semana','goles al mes'].map(unit=>({unit}))];
const nuevas=new Set();
for(const {unit,id,title} of casos){
  const {familia,conocida,opciones}=M.describir(unit,id),donde=`${unit} (${id||'sin id'})`;
  if(id&&!conocida)nuevas.add(unit);
  assert(FAMILIAS.includes(familia),donde);
  assert(familia==='fija'?opciones.length===1:opciones.length>=2&&opciones.length<=5,`${donde}: ${opciones.length} opciones`);
  assert.equal(opciones.filter(o=>o.original).length,1,`${donde}: una original`);
  for(const campo of ['id','nombre','largo'])assert.equal(new Set(opciones.map(o=>o[campo])).size,opciones.length,`${donde}: ${campo} repetido`);
  for(const o of opciones){
    assert(o.nombre.trim()&&o.largo.trim(),`${donde}: nombre vacío`);
    assert([null,'metrico','imperial'].includes(o.sistema),donde);
    for(const n of [.37,1,12345.678,9e12])casi(M.desdeOriginal(M.aOriginal(n,o.id,unit,id),o.id,unit,id),n,`${donde} ida y vuelta por ${o.id}`,familia==='temperatura'?1e-10+1e-12*n:undefined);
    if(o.original)assert.equal(M.aOriginal(1/3,o.id,unit,id),1/3,'la original no se toca');
  }
  for(const sistema of ['metrico','imperial']){
    const marcada=opciones.find(o=>o.id===M.inicial(unit,{sistema},id));
    assert(marcada,`${donde}: se marca una de las que hay`);
    if(sistema==='metrico'||!marcada.sistema)assert(marcada.original,`${donde}: con el métrico y en lo que no es una medida, la original`);
    else assert.equal(marcada.sistema,'imperial',`${donde}: con el imperial, su pareja`);
  }
  if(/\bde cada \d/i.test(title||''))assert.equal(familia,'fija',`${id}: «de cada N» es una proporción; añádela a FIJAS_POR_ID`);
}
assert.deepEqual([...nuevas],[],'unidades sin clasificar: decide sus opciones en dist/medidas.js');
for(const unit of plantillas)assert(M.describir(unit).conocida,`plantilla sin clasificar: ${unit}`);

// Las excepciones apuntan a preguntas que existen.
const codigo=fs.readFileSync(new URL('../dist/medidas.js',import.meta.url),'utf8');
for(const [,id] of codigo.matchAll(/^ {4}'((?:jornada|archivo|piloto)-[^']+)'/gm)){
  assert(preguntas.some(q=>q.id===id),`${id} no existe`);
  assert.equal(M.describir('cosas',id).familia,'fija');
}
assert.equal(M.describir('cuadros','jornada-2027-02-03-1').familia,'cuenta','la excepción es de la pregunta, no de la unidad');

// Un ritmo «de apertura» o «de trabajo» no se pasa a «al día»: ese día no tiene 24 horas.
for(const q of preguntas)if(M.describir(q.unit,q.id).familia==='ritmo'&&/\bde (trabajo|apertura|servicio|concierto)\b/i.test(q.title))
  assert(!ids(q.unit,q.id).split(' ').includes('dia'),`${q.id}: añádela a SIN_DIA`);
for(const [,id] of codigo.match(/SIN_DIA=new Set\((.*)\)/)[1].matchAll(/'([^']+)'/g))assert(preguntas.some(q=>q.id===id),`${id} no existe`);

// Opciones de cada familia.
assert.equal(ids('cm'),'mm cm m pulgada pie');
assert.equal(ids('metros'),'cm m km pie milla');
assert.equal(ids('km'),'m km milla');
assert.equal(ids('kg'),'g kg t libra');
assert.equal(ids('años'),'dia mes ano siglo millones:ano');
assert.equal(ids('toallas'),'unidad miles millones milmillones');
assert.equal(ids('huevos'),'unidad docenas miles millones milmillones');
assert.equal(ids('euros'),ids('toallas'),'el dinero no cambia de moneda');
assert.equal(ids('galletas/s'),'s min h dia');
assert.equal(nombres('pisos por minuto'),'pisos/s · pisos/min · pisos/h · pisos/día');
assert.equal(nombres('millones de km'),'km · millones de km · millas · millones de millas');
assert.equal(nombres('miles de millones de dólares'),'dólares · miles · millones · miles de millones');
assert.equal(M.describir('miles de millones de dólares').opciones[3].original,true);
assert.equal(M.describir('toallas').opciones[2].largo,'millones de toallas');
const contables=new Set(preguntas.map(q=>[q,M.describir(q.unit,q.id)]).filter(([,d])=>d.familia==='cuenta').map(([,d])=>d.opciones.slice(1).map(o=>o.nombre).filter(n=>n!=='docenas').join()));
assert.equal(contables.size,1,'todas las cosas que se cuentan llevan la misma escala');

// Factores exactos.
for(const [n,opcion,unidad,real] of [[1,'pulgada','cm',2.54],[5,'pie','metros',1.524],[1,'milla','km',1.609344],[1,'libra','kg',.45359237],[16,'onza','gramos',453.59237],
  [1,'tcorta','toneladas',.90718474],[1,'galon','litros',3.785411784],[128,'onzal','ml',3785.411784],[60,'mph','km/h',96.56064],[1,'mps','km/h',3.6],[1,'pie2','m²',.09290304],
  [640,'acre','km²',2.589988110336],[1,'milla2','km²',2.589988110336],[1,'ha','m²',10000],[2,'siglo','años',200],[1,'ano','días',365.25],[12,'mes','años',1],[90,'min','horas',1.5],
  [3,'docenas','huevos',36],[2,'millones','toallas',2e6],[1,'millones:milla','millones de km',1.609344],[5,'miles','millones de dólares',.005],[60,'min','galletas/s',1],[24,'dia','bloques/h',1],
  [1,'km/h','km/día',24],[1,'mph/dia','km/día',38.624256],[1,'pie/dia','metros al día',.3048],[212,'f','°C',100],[32,'f','°C',0]])casi(M.aOriginal(n,opcion,unidad),real,`${n} ${opcion} en ${unidad}`);
assert.equal(M.aOriginal(500,'pie','cm'),15240,'sin cola de decimales');
assert.equal(M.desdeOriginal(100,'f','°C'),212);
assert.throws(()=>M.aOriginal(1,'milla','kg'),RangeError);

// Sinónimos.
for(const [a,b] of [['km','kilómetros'],['kg','kilos'],['kg','Kilogramos'],['cm','centímetros'],['ms','milisegundos'],['metros','m'],['litros','L'],['m²','metros cuadrados'],['m²','m2'],['km/h','kilómetros por hora'],['°C','ºC'],['km/día','kilómetros al día'],['metros al día','m/día']])
  assert.deepEqual(M.describir(a),M.describir(b),`${a} y ${b}`);

// Qué se marca al entrar.
assert.equal(M.inicial('km'),'km');
assert.equal(M.inicial('km',{sistema:'metrico'}),'km');
assert.equal(M.inicial('km',{sistema:'imperial'}),'milla');
assert.equal(M.inicial('millas',{sistema:'metrico'}),'milla','con el métrico, siempre la original');
for(const unidad of ['toallas','huevos','años','millones de dólares','galletas/s','veces'])
  assert(M.describir(unidad).opciones.find(o=>o.id===M.inicial(unidad,{sistema:'imperial'})).original,`${unidad}: no es una medida, la original`);
// La pareja natural de cada medida de las preguntas de hoy. Si una pregunta nueva trae otra, se decide aquí.
const NATURAL={mm:'pulgadas',cm:'pulgadas',metros:'pies',km:'millas','millones de km':'millones de millas',gramos:'onzas',kg:'libras',toneladas:'toneladas EE. UU.',
  centímetros:'pulgadas',kilómetros:'millas',kilos:'libras',litros:'galones','km/h':'mph','m²':'pies²','km²':'millas²','°C':'°F','metros al día':'pies/día','km/día':'millas/día'};
const natural=unidad=>M.describir(unidad).opciones.find(o=>o.id===M.inicial(unidad,{sistema:'imperial'})).nombre;
for(const [unidad,pareja] of Object.entries(NATURAL))assert.equal(natural(unidad),pareja,unidad);
const medidas=new Set(preguntas.filter(q=>M.describir(q.unit,q.id).opciones.some(o=>o.original&&o.sistema==='metrico')).map(q=>q.unit));
assert.deepEqual([...medidas].filter(unidad=>!NATURAL[unidad]),[],'medidas sin pareja comprobada');

// Sistema por el primer idioma.
for(const [idiomas,sistema] of [[['en-US','es'],'imperial'],[['es-US'],'imperial'],['en-LR','imperial'],[['my-MM'],'imperial'],['en-Latn-US','imperial'],['en_us','imperial'],
  [['es','es-ES','en-US'],'metrico'],[['en-GB','en-US'],'metrico'],['en','metrico'],['en-GB-u-rg-uszzzz','metrico'],[[],'metrico'],[undefined,'metrico'],[null,'metrico']])
  assert.equal(M.sistemaPorIdioma(idiomas),sistema,String(idiomas));

// Formato.
for(const [n,texto] of [[1357.6,'1.360'],[129166.67,'129.000'],[1.524,'1,52'],[.0123456,'0,0123'],[5,'5'],[0,'0'],[2.5e12,'2.500.000.000.000'],[NaN,''],[undefined,'']])assert.equal(M.formatear(n),texto);
assert.equal(M.formatear(1357.6,'en-US'),'1,360');

// Unidades que no están en la tabla: nunca falla.
for(const [unidad,familia] of [['ascensores','cuenta'],['tazas de té','cuenta'],['% de la población','fija'],['veces más alto','fija'],['alumnos de cada 30','fija'],['goles por partido','fija'],['coches por habitante','fija'],
  ['litros de agua','volumen'],['kilos de arroz','peso'],['millones de litros','volumen'],['miles de abejas','cuenta'],['millones de pesos','dinero'],['abejas/h','ritmo'],['saltos por semana','ritmo'],['veces al día','ritmo'],
  ['constructor','cuenta'],['','fija'],[null,'fija'],[undefined,'fija'],[7,'cuenta']])assert.equal(M.describir(unidad).familia,familia,String(unidad));
assert.equal(M.describir('ascensores').conocida,false);

// Las opciones no pueden depender de la respuesta: ninguna función que las da la recibe.
assert(!/answer/.test(codigo.replace(/^\s*\/\/.*$/gm,'')),'dist/medidas.js no mira la respuesta');
console.log(`Medidas: ${preguntas.length} preguntas, ${new Set(preguntas.map(q=>q.unit)).size} unidades clasificadas y conversiones exactas.`);
