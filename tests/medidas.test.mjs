// Prueba las unidades en las que se puede responder (dist/medidas.js): que cada pregunta tenga la suya clasificada a
// propósito, que las opciones no dependan de la respuesta y que las conversiones sean exactas.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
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
const excepciones=nombre=>[...codigo.match(new RegExp(`const ${nombre}=new Set\\(\\[([^\\]]*)\\]\\)`))[1].matchAll(/'((?:jornada|archivo|piloto)-[^']+)'/g)].map(m=>m[1]);
const fijas=excepciones('FIJAS_POR_ID'),sinDia=excepciones('SIN_DIA'),sinHoras=excepciones('SIN_HORAS');
for(const id of [...fijas,...sinDia,...sinHoras])assert(preguntas.some(q=>q.id===id),`${id} no existe`);
for(const id of fijas)assert.equal(M.describir('cosas',id).familia,'fija');
assert.equal(M.describir('cuadros','jornada-2027-02-03-1').familia,'cuenta','la excepción es de la pregunta, no de la unidad');
for(const [ids_,opcion,unidad] of [[sinDia,'dia','minutos'],[sinHoras,'h','días']])for(const id of ids_){
  const q=preguntas.find(q=>q.id===id),d=M.describir(q.unit,id);
  assert(!d.opciones.some(o=>o.id===opcion&&!o.original),`${id}: no se ofrece «${opcion}»`);
  assert(M.describir(unidad).opciones.some(o=>o.id===opcion),`«${unidad}» sin la excepción sí la ofrece`);
}

// Un día, una hora o un año que no son los de siempre (jornadas, «8 horas al día», «25 km al día», otro planeta, una
// noche de 31 horas, minutos de juego): convertir cambiaría lo que se pregunta. Cada pregunta de tiempo o de ritmo que
// lo parezca se lee y se decide, por su enunciado y nunca por la respuesta: excepción en dist/medidas.js o, si la
// conversión vale, a la lista de revisadas de aquí.
const RAROS=[
  /(?<!\p{L})(km|kilómetros|millas|horas|puentes|objetos)( \p{L}+){0,2} (al día|diari[oa]s|por día|por jornada)(?!\p{L})/iu,
  /(?<!\p{L})(jornadas?|laborables?|lectivos?|días al año|de (trabajo|clase|apertura|servicio|concierto|juego|marcha)|minutos al día|una sola noche|cada cuántos (minutos|segundos))(?!\p{L})/iu,
  /(?<!\p{L})(días?|horas?|años?)( \p{L}+)? (en|de) (Mercurio|Venus|Marte|Júpiter|Saturno|Urano|Neptuno|Plutón|la Luna|perro)(?!\p{L})|día sideral|pasan en (Mercurio|Venus|Marte|Júpiter|Saturno|Urano|Neptuno|Plutón)|en 10 horas/iu
];
const REVISADAS=new Set([
  'archivo-2026-08-14-1',     // Nadando 24 horas al día
  'archivo-2026-08-18-1',     // Día sideral de Venus, preguntado en horas: en días terrestres es como se suele contar
  'archivo-2026-08-29-1',     // Segundos de mirada: no se ofrecen días
  'archivo-2026-09-25-2',     // Trabajando 24 horas al día
  'archivo-2026-09-27-1',     // Años que suma durmiendo, con días de 24 horas
  'archivo-2026-10-20-2',     // Años andando cada día: son años de calendario y no se ofrecen horas
  'jornada-2027-01-18-1',     // Lo mismo, con 30 km al día
  'jornada-2027-02-10-1',     // Segundos de partido: no se ofrecen días
  'jornada-2027-03-16-3',     // Lo mismo
  'piloto-v3-2026-11-11-1'    // «Cuarto de servicio» es una habitación
]);
const decididas=new Set([...fijas,...sinDia,...sinHoras,...REVISADAS]);
const porDecidir=preguntas.filter(q=>['tiempo','ritmo'].includes(M.describir(q.unit).familia)&&!decididas.has(q.id)&&RAROS.some(r=>r.test(`${q.title} ${q.detail||''}`)));
assert.deepEqual([...new Set(porDecidir.map(q=>q.id))],[],'¿su día o su hora son los de siempre? Excepción en dist/medidas.js o a REVISADAS');
for(const id of REVISADAS)assert(preguntas.some(q=>q.id===id),`${id} no existe`);

// Un ritmo «de apertura» o «de trabajo» no se pasa a «al día»: ese día no tiene 24 horas.
for(const q of preguntas)if(M.describir(q.unit,q.id).familia==='ritmo'&&/\bde (trabajo|apertura|servicio|concierto)\b/i.test(q.title))
  assert(!ids(q.unit,q.id).split(' ').includes('dia'),`${q.id}: añádela a SIN_DIA`);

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

// Lo puesto a propósito en las listas sale como tal, aunque por cómo está escrito parezca una proporción.
for(const [nombre,familia] of [['CUENTAS','cuenta'],['DOCENAS','cuenta'],['DINERO','dinero']]){
  const [,,crudo]=codigo.match(new RegExp(`const ${nombre}=lista\\((['\u0060])([\\s\\S]*?)\\1[).]`)),puestas=crudo.replace(/\r?\n\s*/g,'').split('|');
  assert(puestas.length>5,`se lee ${nombre}`);
  for(const unidad of puestas){const d=M.describir(unidad);assert.equal(d.familia,familia,`${nombre}: «${unidad}»`);assert.equal(d.conocida,true,unidad)}
  if(nombre==='DOCENAS')for(const unidad of puestas)assert(ids(unidad).split(' ').includes('docenas'),unidad);
}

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

// Unidades raras de la comunidad: ya son billones, mil millones o solo una escala, o son superficies y volúmenes sin tabla.
for(const unidad of ['billones de dólares','billón de litros','miles de billones de euros','mil millones de euros','millones','miles','miles de millones','billones',
  'pies cúbicos','millones de pies cúbicos','yardas cuadradas','mm²','dm³','km3','euros por metro cuadrado','kilómetros cúbicos'])
  assert.equal(M.describir(unidad).familia,'fija',unidad);
for(const [unidad,familia,original] of [['cm³','volumen','ml'],['centímetros cúbicos','volumen','ml'],['m³','volumen','m3'],['metros cúbicos de agua','volumen','m3'],
  ['km cuadrados','superficie','km2'],['metros cuadrados','superficie','m2'],['millas cuadradas','superficie','milla2'],['pies cuadrados de moqueta','superficie','pie2'],
  ['millones de km cuadrados','superficie','millones:km2'],['millones de metros cúbicos','volumen','millones:m3'],['m³/s','ritmo','s']]){
  const d=M.describir(unidad);assert.equal(d.familia,familia,unidad);assert.equal(d.opciones.find(o=>o.original).id,original,unidad);
}
assert.equal(M.describir('miles de millones de dólares').familia,'dinero','las escalas del dinero siguen igual');

// En inglés: las mismas opciones y las mismas cuentas que en español, con los nombres en inglés (docs/modulos/idiomas.md).
{
  let textos;vm.runInNewContext(fs.readFileSync(new URL('../dist/i18n/en.js',import.meta.url),'utf8'),{I18n:{cargar:(_,todo)=>textos=todo.medidas,pagina(){}}});
  const faltan=new Set(),de=()=>(s,...v)=>{const clave=typeof s==='string'?s:s.reduce((todo,uno,i)=>`${todo}{${i-1}}${uno}`);if(!textos[clave]){faltan.add(clave);return null}return textos[clave].replace(/\{(\d+)\}/g,(_,n)=>v[n])};
  const ctx={Intl,I18n:{idioma:'en',locale:'en-US',de}};vm.createContext(ctx);vm.runInContext(codigo,ctx);const E=ctx.Medidas;
  const inglesas=new Map();for(const q of ['archivo','piloto','jornadas'].flatMap(d=>carpeta('content/en/'+d)).concat(leer('content/en/banco-base.json')))for(const [id,una] of Object.entries(q.questions))inglesas.set(id,una.unit);
  // Las que solo están en la web llevan su español: van aparte, porque alguna comparte identificador con otra del repositorio.
  const web=Object.entries(leer('content/en/solo-web.json').questions).map(([id,{es,en}])=>({id,unit:es.unit,leida:en.unit}));
  const suyas=[...preguntas.filter(q=>inglesas.has(q.id)),...web];assert(new Set(suyas.map(q=>q.id)).size>=696,'se leen las preguntas en inglés');
  // Palabras españolas que salen en los nombres, menos las que en inglés se escriben igual o están en la unidad inglesa de la pregunta.
  const palabras=texto=>texto.toLowerCase().match(/\p{L}+/gu)||[],españolas=new Set(['de','al','por','miles de','millones','docenas','día','mes','año','semana',...Object.keys(textos).flatMap(palabras)]);
  for(const ingles of Object.values(textos))for(const una of palabras(ingles))españolas.delete(una);
  for(const q of suyas){
    const leida=q.leida||inglesas.get(q.id),es=M.describir(q.unit,q.id),en=E.describir(q.unit,q.id,leida),donde=`${q.id}: ${q.unit} → ${leida}`,forma=d=>JSON.stringify([d.familia,d.conocida,d.opciones.map(o=>[o.id,o.sistema,o.original])]);
    assert.equal(forma(en),forma(es),donde);
    for(const campo of ['nombre','largo'])assert.equal(new Set(en.opciones.map(o=>o[campo])).size,en.opciones.length,`${donde}: ${campo} repetido`);
    const deLaPregunta=new Set(palabras(leida)),cosa=new Set(palabras(q.unit).filter(una=>!deLaPregunta.has(una)));
    for(const [i,o] of en.opciones.entries()){
      for(const nombre of [o.nombre,o.largo]){assert(nombre.trim()&&!/undefined|null|\{/.test(nombre),`${donde}: «${nombre}»`);for(const una of palabras(nombre))assert(deLaPregunta.has(una)||!españolas.has(una)&&(!cosa.has(una)||Object.values(textos).some(t=>palabras(t).includes(una))),`${donde}: «${nombre}» lleva «${una}»`)}
      for(const n of [.37,1,12345.678]){assert.equal(E.aOriginal(n,o.id,q.unit,q.id),M.aOriginal(n,o.id,q.unit,q.id),donde);assert.equal(E.desdeOriginal(n,o.id,q.unit,q.id),M.desdeOriginal(n,o.id,q.unit,q.id),donde)}
      if(o.original&&['cuenta','dinero','fija'].includes(en.familia))assert.equal(o.largo,leida,`${donde}: la original, como la escribe la pregunta`);
      if(/^(unidad)$/.test(o.id)===false&&['cuenta','dinero'].includes(en.familia))assert.match(o.largo,/^(dozen|thousand|million|billion) (?!thousand|million|billion)\S/,donde);
    }
    for(const sistema of ['metrico','imperial'])assert.equal(E.inicial(q.unit,{sistema},q.id),M.inicial(q.unit,{sistema},q.id));
  }
  const nombres=(unidad,leida,campo='largo')=>E.describir(unidad,undefined,leida).opciones.map(o=>o[campo]).join(' · ');
  assert.equal(nombres('huevos','eggs'),'eggs · dozen eggs · thousand eggs · million eggs · billion eggs');
  assert.equal(nombres('miles de millones de dólares','billion dollars'),'dollars · thousand dollars · million dollars · billion dollars');
  assert.equal(nombres('millones de km','million km','nombre'),'km · million km · miles · million miles');
  assert.equal(nombres('pisos por minuto','floors per minute','nombre'),'floors/s · floors/min · floors/h · floors/day');
  assert.equal(nombres('pisos por minuto','floors per minute'),'floors per second · floors per minute · floors per hour · floors per day');
  assert.equal(nombres('metros al día','meters a day','nombre'),'meters/h · meters/day · meters/month · feet/day');
  assert.equal(nombres('toneladas','metric tons','nombre'),'kg · metric tons · million metric tons · pounds · US tons');
  assert.equal(nombres('toallas'),'toallas · thousand toallas · million toallas · billion toallas','Sin traducir, la cosa como la escribió su autor');
  // El resto de la tabla, aunque hoy no haya preguntas: ningún nombre sin su inglés.
  for(const {unit} of casos)E.describir(unit);assert.deepEqual([...faltan],[]);
  assert.equal(E.formatear(1357.6),'1,360');
}

// Las opciones no pueden depender de la respuesta: ninguna función que las da la recibe.
assert(!/answer/.test(codigo.replace(/^\s*\/\/.*$/gm,'')),'dist/medidas.js no mira la respuesta');
console.log(`Medidas: ${preguntas.length} preguntas, ${new Set(preguntas.map(q=>q.unit)).size} unidades clasificadas y conversiones exactas.`);
