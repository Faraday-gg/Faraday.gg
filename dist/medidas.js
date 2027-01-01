// Medidas: en qué unidades se puede responder a cada pregunta, y las cuentas para pasar de una a otra. Sin pantalla.
// El servidor siempre recibe la cifra en la unidad original de la pregunta: se convierte aquí antes de enviarla.
//
//   const {familia,opciones}=Medidas.describir(q.unit,q.id);  // opciones: [{id,nombre,largo,sistema,original}, …]
//   opciones.length>1                                         // con una sola no hay nada que elegir
//   Medidas.inicial(q.unit,{sistema},q.id)                    // id de la opción que se marca al entrar
//   Medidas.aOriginal(5,'pie',q.unit,q.id)                    // 5 pies en una pregunta en metros → 1.524: lo que se envía
//   Medidas.desdeOriginal(answer,'pie',q.unit,q.id)           // la respuesta, en la opción elegida
//   Medidas.formatear(cifra)                                  // «1.360», para enseñar una cifra convertida
//   Medidas.sistemaPorIdioma(navigator.languages)             // 'metrico' o 'imperial', si el jugador no lo ha dicho
//
// `nombre` es corto, para el selector («km», «miles»); `largo` se entiende solo («kilómetros», «miles de toallas»).
// Con °F, una cifra pequeña da grados negativos en °C: hay que mirar que lo convertido siga siendo mayor que cero.
//
// Las opciones salen solo del texto de la unidad y, en las excepciones, del id de la pregunta. NUNCA de la respuesta:
// si «millones» saliera solo cuando la cifra es grande, la regalaría. Ninguna función que da opciones la recibe.
// En inglés todo se decide igual, con la unidad en español (q.unitEs, docs/modulos/idiomas.md): la que se lee (q.unit) va
// aparte, de tercer dato de describir, y solo sirve para los nombres. Así ninguna cifra depende del idioma.
// Una pregunta con una unidad nueva: añádela abajo, a la lista que le toque. Lo vigila tests/medidas.test.mjs.
(root=>{
  const t=root.I18n?.de('medidas')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  // Los nombres de las tablas se quedan en español, que es como se reconoce una unidad: m los apunta y `lee` los traduce al enseñarlos.
  const marca=()=>texto=>texto,m=marca('medidas'),lee=texto=>root.I18n?.de('medidas')(texto)??texto;
  // id: [familia, sistema, cuánto vale en la base de su familia, nombre, largo, otras formas de escribirlo]
  const MEDIDAS={
    mm:['longitud','metrico',.001,m('mm'),m('milímetros'),'milímetro'],
    cm:['longitud','metrico',.01,m('cm'),m('centímetros'),'centímetro'],
    m:['longitud','metrico',1,m('metros'),m('metros'),'m|metro'],
    km:['longitud','metrico',1000,m('km'),m('kilómetros'),'kms|kilómetro'],
    pulgada:['longitud','imperial',.0254,m('pulgadas'),m('pulgadas'),'pulgada|in'],
    pie:['longitud','imperial',.3048,m('pies'),m('pies'),'pie|ft'],
    yarda:['longitud','imperial',.9144,m('yardas'),m('yardas'),'yarda|yd'],
    milla:['longitud','imperial',1609.344,m('millas'),m('millas'),'milla|mi'],
    mg:['peso','metrico',.000001,m('mg'),m('miligramos'),'miligramo'],
    g:['peso','metrico',.001,m('gramos'),m('gramos'),'g|gr|gramo'],
    kg:['peso','metrico',1,m('kg'),m('kilos'),'kilo|kgs|kilogramo|kilogramos'],
    t:['peso','metrico',1000,m('toneladas'),m('toneladas'),'t|tonelada|toneladas métricas'],
    onza:['peso','imperial',.028349523125,m('onzas'),m('onzas'),'onza|oz'],
    libra:['peso','imperial',.45359237,m('libras'),m('libras'),'libra|lb|lbs'],
    tcorta:['peso','imperial',907.18474,m('toneladas EE. UU.'),m('toneladas de EE. UU.'),'toneladas cortas'],
    ml:['volumen','metrico',.001,m('ml'),m('mililitros'),'mililitro|cm³|cm3|centímetro cúbico|centímetros cúbicos'],
    l:['volumen','metrico',1,m('litros'),m('litros'),'l|litro'],
    m3:['volumen','metrico',1000,m('m³'),m('metros cúbicos'),'m3|metro cúbico|m cúbicos'],
    onzal:['volumen','imperial',.0295735295625,m('onzas líquidas'),m('onzas líquidas de EE. UU.'),'onzas líquidas|fl oz'],
    galon:['volumen','imperial',3.785411784,m('galones'),m('galones de EE. UU.'),'galón|gal'],
    mps:['velocidad','metrico',3.6,m('m/s'),m('metros por segundo'),''],
    kmh:['velocidad','metrico',1,m('km/h'),m('kilómetros por hora'),'kph|km por hora'],
    kms:['velocidad','metrico',3600,m('km/s'),m('kilómetros por segundo'),'km por segundo'],
    mph:['velocidad','imperial',1.609344,m('mph'),m('millas por hora'),'mi/h|millas/h'],
    cm2:['superficie','metrico',.0001,m('cm²'),m('centímetros cuadrados'),'cm2|centímetro cuadrado|cm cuadrados'],
    m2:['superficie','metrico',1,m('m²'),m('metros cuadrados'),'m2|metro cuadrado|m cuadrados'],
    ha:['superficie','metrico',10000,m('hectáreas'),m('hectáreas'),'ha|hectárea'],
    km2:['superficie','metrico',1000000,m('km²'),m('kilómetros cuadrados'),'km2|kilómetro cuadrado|km cuadrados'],
    pulgada2:['superficie','imperial',.00064516,m('pulgadas²'),m('pulgadas cuadradas'),'pulgadas2'],
    pie2:['superficie','imperial',.09290304,m('pies²'),m('pies cuadrados'),'pies2|ft²|ft2|pie cuadrado'],
    acre:['superficie','imperial',4046.8564224,m('acres'),m('acres'),'acre'],
    milla2:['superficie','imperial',2589988.110336,m('millas²'),m('millas cuadradas'),'millas2|mi²|mi2'],
    ns:['tiempo',null,1e-9,m('nanosegundos'),m('nanosegundos'),'ns|nanosegundo'],
    us:['tiempo',null,1e-6,m('microsegundos'),m('microsegundos'),'µs|microsegundo'],
    ms:['tiempo',null,.001,m('milisegundos'),m('milisegundos'),'ms|milisegundo'],
    s:['tiempo',null,1,m('segundos'),m('segundos'),'s|seg|segundo'],
    min:['tiempo',null,60,m('minutos'),m('minutos'),'min|minuto'],
    h:['tiempo',null,3600,m('horas'),m('horas'),'h|hora'],
    dia:['tiempo',null,86400,m('días'),m('días'),'día'],
    semana:['tiempo',null,604800,m('semanas'),m('semanas'),'semana'],
    mes:['tiempo',null,2629800,m('meses'),m('meses'),'mes'],            // La doceava parte de 365,25 días.
    ano:['tiempo',null,31557600,m('años'),m('años'),'año'],             // 365,25 días.
    decada:['tiempo',null,315576000,m('décadas'),m('décadas'),'década'],
    siglo:['tiempo',null,3155760000,m('siglos'),m('siglos'),'siglo'],
    c:['temperatura','metrico',null,m('°C'),m('grados Celsius'),'ºC|grados centígrados'],
    f:['temperatura','imperial',null,m('°F'),m('grados Fahrenheit'),'ºF'],
    // Ritmos que además son una medida: por eso llevan pareja imperial.
    'm/h':['ritmo','metrico',24,m('metros/h'),m('metros por hora'),''],
    'm/dia':['ritmo','metrico',1,m('metros/día'),m('metros al día'),'m/día'],
    'm/mes':['ritmo','metrico',1/30.4375,m('metros/mes'),m('metros al mes'),'m/mes'],
    'km/h':['ritmo','metrico',24000,m('km/h'),m('kilómetros por hora'),''],
    'km/dia':['ritmo','metrico',1000,m('km/día'),m('kilómetros al día'),''],
    'mph/dia':['ritmo','imperial',1609.344*24,m('mph'),m('millas por hora'),''],
    'pie/dia':['ritmo','imperial',.3048,m('pies/día'),m('pies al día'),''],
    'milla/dia':['ritmo','imperial',1609.344,m('millas/día'),m('millas al día'),'']
  };
  // Lo que se ofrece según la unidad original: sus vecinas de tamaño y lo natural en el otro sistema, de menor a mayor.
  // «millones:ano» son millones de años.
  const OFRECE={
    mm:'mm cm pulgada',cm:'mm cm m pulgada pie',m:'cm m km pie milla',km:'m km milla',
    pulgada:'cm m pulgada pie',pie:'cm m pulgada pie milla',yarda:'m km pie yarda milla',milla:'m km pie milla',
    mg:'mg g onza',g:'g kg onza libra',kg:'g kg t libra',t:'kg t millones:t libra tcorta',
    onza:'g kg onza libra',libra:'g kg onza libra',tcorta:'kg t libra tcorta',
    ml:'ml l onzal',l:'ml l m3 galon',m3:'l m3 galon',onzal:'ml l onzal galon',galon:'l m3 onzal galon',
    mps:'mps kmh mph',kmh:'mps kmh mph',kms:'kmh kms mph',mph:'mps kmh mph',
    cm2:'cm2 m2 pulgada2 pie2',m2:'m2 ha pie2 acre',ha:'m2 ha km2 acre milla2',km2:'ha km2 acre milla2',
    pulgada2:'cm2 m2 pulgada2 pie2',pie2:'m2 ha pie2 acre',acre:'m2 ha pie2 acre milla2',milla2:'ha km2 acre milla2',
    ns:'ns us ms',us:'ns us ms s',ms:'us ms s',s:'ms s min h',min:'s min h dia',h:'min h dia semana',
    dia:'h dia semana mes ano',semana:'dia semana mes ano',mes:'dia semana mes ano',
    ano:'dia mes ano siglo millones:ano',decada:'ano decada siglo',siglo:'ano decada siglo millones:ano',
    'millones:ano':'ano siglo millones:ano',
    c:'c f',f:'c f','m/dia':'m/h m/dia m/mes pie/dia','km/dia':'km/h km/dia mph/dia milla/dia'
  };
  // La natural del otro sistema: la que se marca a quien prefiere el imperial, y la que acompaña a «millones de km» o «millones de millas».
  const PAREJA={mm:'pulgada',cm:'pulgada',m:'pie',km:'milla',pulgada:'cm',pie:'m',yarda:'m',milla:'km',mg:'onza',g:'onza',kg:'libra',t:'tcorta',
    onza:'g',libra:'kg',tcorta:'t',ml:'onzal',l:'galon',m3:'galon',onzal:'ml',galon:'l',mps:'mph',kmh:'mph',kms:'mph',mph:'kmh',
    cm2:'pulgada2',m2:'pie2',ha:'acre',km2:'milla2',pulgada2:'cm2',pie2:'m2',acre:'ha',milla2:'km2',c:'f',f:'c','m/dia':'pie/dia','km/dia':'milla/dia'};
  const ESCALAS=[['miles',1e3,m('miles')],['millones',1e6,m('millones')],['milmillones',1e9,m('miles de millones')]];
  const DE_COSAS={docenas:cosa=>t`docenas de ${cosa}`,miles:cosa=>t`miles de ${cosa}`,millones:cosa=>t`millones de ${cosa}`,milmillones:cosa=>t`miles de millones de ${cosa}`};
  const ESCALA=Object.fromEntries(ESCALAS.map(([id,factor])=>[id,factor]));
  // Ritmos: de qué se ofrece cada uno, y cuántos segundos dura.
  const CADA={s:'s min h dia',min:'s min h dia',h:'min h dia',dia:'dia mes ano',semana:'dia semana mes ano',mes:'dia mes ano',ano:'dia mes ano'};
  const POR={s:[cosa=>t`${cosa}/s`,cosa=>t`${cosa} por segundo`],min:[cosa=>t`${cosa}/min`,cosa=>t`${cosa} por minuto`],h:[cosa=>t`${cosa}/h`,cosa=>t`${cosa} por hora`],dia:[cosa=>t`${cosa}/día`,cosa=>t`${cosa} al día`],
    semana:[cosa=>t`${cosa}/semana`,cosa=>t`${cosa} por semana`],mes:[cosa=>t`${cosa}/mes`,cosa=>t`${cosa} al mes`],ano:[cosa=>t`${cosa}/año`,cosa=>t`${cosa} al año`]};
  // La cosa sin su escala ni su ritmo en la unidad inglesa de una pregunta: «million dollars», «floors per minute», «cookies/s».
  const ESCALA_INGLESA=/^(thousand|million|billion) (?=\S)/i,RITMO_INGLES=/ ?(?:\/ ?| per | an? )\S+$/;

  const limpia=texto=>String(texto??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
  const lista=texto=>new Set(texto.split('|').map(limpia));
  // Cosas que se cuentan: todas llevan la misma escala (la cosa, miles, millones y miles de millones).
  const CUENTAS=lista(`personas|vueltas|bañeras|piscinas|autos|tortillas|pizzas|pisos|monedas|botellas|campos|partidos|canchas|elefantes|pasos
    |viajes a la Luna|autobuses|latidos|balones|maratones|fotos|flores|granos|latas|pelotas|Everest|escalones|torres Eiffel|golpes|globos|vuelos
    |capítulos|hamburguesas|pistas|estadios|jirafas|jornadas|caballos|viajes|taxis|Tierras|tazas|aviones|mensajes|raciones|corazones|rollos
    |pirámides|noches|cuadros|jamones|dientes|hipopótamos|glóbulos|pantallas|sombrillas|ositos|temporadas|baguettes|iPhone|procesadores|Parises
    |equipos|piñatas|cucharillas|fotogramas|jalapeños|hormigas|Torres de Pisa|sábanas|pilas|bombillas|Nocheviejas|aperturas|estatuas|intestinos
    |ordenadores|colchones|coches|travesías|camiones|paraguas|Vaticanos|osos polares|cruceros|Giocondas|cubitos|disquetes|móviles|árboles|códigos
    |promociones|erupciones|tacos|lingotes|rayos|Españas|M&M's|generaciones|tiradas|largos|Burj Khalifa|ovejas|lonchas|Vespas|discos|moáis|vasos
    |nigiris|sellos|hojas|colibríes|manzanas|bicicletas|avellanas|baldosas|cajas|tortugas|mates|niñas|búsquedas|visitas|cepillos|estanterías
    |narices|siestas|satélites|barcos|tabletas|Bomboneras|Chupa Chups|olivos|góndolas|neumáticos|piscinas olímpicas|pasajeros|luces|calcetines
    |sorteos|chihuahuas|choques|polvorones|muñecos|uvas|cuyes|caramelos|ceros|vibraciones|llamas|peticiones|relámpagos|silbadores|maletas|gases
    |muñecas|mosquitos|castells|bacterias|puntitos|albóndigas|millones de pelotas|carreras|ballenas|Mundiales|trenes|rascacielos|nuggets
    |bailarines|huesos|millones de bananas|billetes|fiestas|filas|Estrellas de la Muerte|gallinas|risas|ranas|balas|casillas|humanidades|capas
    |embarazos|aceitunas|hombres|goles|mulas|capullos|ediciones|Grandes Cañones|Vesubios|piñas|páginas|piezas|signos|bellotas|puntos|pasadas
    |amaneceres|fechas|toallas|notas|clips|espressos
    |folios A4|tarjetas bancarias|servilletas de papel|esterillas de yoga|posavasos|fichas de dominó|manteles de restaurante
    |portadas de discos de vinilo|maletas de avión|gatos adultos|paquetes de arroz|bicicletas urbanas|sacos de patatas|tabletas de chocolate
    |bolas de bolera|tapones de corcho|bocadillos|botellas de vino|cajas de zapatos|tazas de café|barajas de cartas|teléfonos móviles
    |botellas de agua|cañas de cerveza|cubos de fregona|tazas de desayuno|ollas de cocina|regaderas|vasos de chupito|garrafas`.replace(/\n\s*/g,''));
  // Lo que en la tienda se pide por docenas: la misma escala y, además, docenas.
  const DOCENAS=lista('huevos|huevos de gallina|churros|empanadas|alfajores|croquetas|tamales|naranjas|lápices|rosas|claveles|medialunas|rosquillas|ostras');
  // Sin cambio de moneda, que pediría un tipo de cambio con fecha: solo la escala.
  const DINERO=lista('dólares|euros|pesetas|centavos|céntimos|pesos|soles|reales|yenes|libras esterlinas|bolívares|€|$');
  const RITMOS=lista(`galletas/s|personas/s|km/día|bloques/h|vueltas/s|tarros/min|personas/min|plátanos/s|viajeros/s|paquetes/s|obras/año|baguettes/s
    |obras/día|pisos/s|películas/s|jarras/min|páginas/día|visitantes/min|correos/s|minutos por año|botellas por segundo|pisos por minuto|panetones/s
    |elefantes/s|casas/s|veces/min|metros al día|pasajeros/min|dólares/min`.replace(/\n\s*/g,''));
  // Proporciones y comparaciones: elegir no tiene sentido.
  const FIJAS=lista('veces|veces más granos|veces el límite|votos de cada 100|personas de cada 100|décimos por habitante|papas/km²|%|por ciento');
  // La unidad parece de contar, pero el enunciado pide una proporción («de cada 100…») o un número de orden.
  const FIJAS_POR_ID=new Set([
    'jornada-2027-01-26-3-v2', // De cada 100 cuadros de Frida Kahlo
    'jornada-2027-01-28-1',    // De cada 100 carreras de Fangio
    'jornada-2027-02-12-1',    // De cada 10 días de Darwin
    'jornada-2027-02-13-2-v2', // De cada 100 fiestas
    'jornada-2027-02-22-1',    // De cada 100 minutos de «Parque Jurásico»
    'jornada-2027-03-23-3',    // ¿En qué piso subterráneo estaría?
    'jornada-2027-01-27-1',    // Días de Júpiter en una semana terrestre
    'archivo-2026-10-21-2'     // Páginas al día de un taller con 300 jornadas al año
  ]);

  // Preguntas cuyo día o cuya hora no son los de siempre: esa opción no se ofrece (la original no se quita nunca).
  // Se decide leyendo el enunciado, jamás la respuesta. Una pregunta nueva que lo parezca la para tests/medidas.test.mjs.
  const SIN_DIA=new Set([
    'archivo-2026-08-29-2',    // Bloques por hora de trabajo
    'archivo-2026-09-23-1',    // Viajeros por segundo de servicio
    'archivo-2026-10-15-1',    // Jarras por minuto, 12 horas de servicio al día
    'archivo-2026-11-02-2',    // Visitantes por minuto de apertura
    'piloto-v3-2026-11-15-2',  // Dólares por minuto de concierto
    'archivo-2026-09-22-1',    // Años de 300 días de trabajo: en días no son 365
    'jornada-2026-12-24-2',    // La noche de Papá Noel dura 31 horas
    'jornada-2027-01-25-1',    // Cada cuántos minutos de juego, no de calendario
    'jornada-2027-02-21-1'     // Minutos al día de lectura: «días al día» no dice nada
  ]);
  const SIN_HORAS=new Set([
    'archivo-2026-08-17-3',    // Días andando 25 km al día
    'archivo-2026-08-28-3',    // Días cruzando tres puentes al día
    'archivo-2026-09-26-2',    // Jornadas de caravana de 30 km
    'archivo-2026-10-20-3',    // Días conduciendo 8 horas
    'archivo-2026-10-22-1',    // Días caminando 25 km al día
    'archivo-2026-10-31-3',    // Días caminando 30 km al día
    'archivo-2026-11-06-2',    // Jornadas de marcha de una legión
    'jornada-2026-12-20-2',    // Días de ocho horas de marcha
    'jornada-2027-03-06-2'     // La Revolución Francesa cambió la hora
  ]);

  // Unidades de la comunidad que no admiten otra escala encima (ya son billones o mil millones, o solo una escala) y
  // superficies o volúmenes, que si no están en la tabla tampoco son cosas que se cuentan: quedan fijas.
  const SIN_ESCALA=/^(miles de )?(billón|billones|trillón|trillones|mil millones)( |$)|^(mil|miles|millón|millones|miles de millones)$/;
  const CUADRADAS=/[²³]|(^|\s)(cuadrad|cúbic)[oa]s?(\s|$)|(^|\s)(mm|cm|dm|m|km)[23](\s|$)/;

  const ALIAS=new Map();
  for(const [id,[,,,nombre,largo,otros]] of Object.entries(MEDIDAS))
    for(const texto of [nombre,largo,...otros.split('|')])if(texto&&!ALIAS.has(limpia(texto)))ALIAS.set(limpia(texto),id);

  const medida=(id,original)=>{
    const [escala,base]=id.includes(':')?id.split(':'):[null,id],[,sistema,factor,nombre,largo]=MEDIDAS[base];
    return escala
      ?{id,nombre:DE_COSAS[escala](lee(nombre)),largo:DE_COSAS[escala](lee(largo)),sistema,original:id===original,factor:factor*ESCALA[escala],escala:true}
      :{id,nombre:lee(nombre),largo:lee(largo),sistema,original:id===original,factor};
  };
  const conMedidas=(ids,original,pareja)=>({familia:MEDIDAS[original.split(':').at(-1)][0],lista:ids.map(id=>medida(id,original)),pareja});
  const fija=texto=>({familia:'fija',lista:[{id:'unidad',nombre:texto,largo:texto,sistema:null,original:true,factor:1}]});
  // `entera`: la unidad de la pregunta tal como se lee en inglés; es el nombre largo de la original.
  function contar(cosa,familia,original='unidad',docenas=false,entera){
    const fila=(id,nombre,factor)=>({id,nombre,largo:id===original&&entera?entera:id==='unidad'?nombre:DE_COSAS[id](cosa),sistema:null,original:id===original,factor,escala:id!=='unidad'});
    return {familia,lista:[fila('unidad',cosa,1),...(docenas?[fila('docenas',t('docenas'),12)]:[]),...ESCALAS.map(([id,factor,nombre])=>fila(id,lee(nombre),factor))]};
  }
  function ritmo(cosa,cada){
    return {familia:'ritmo',lista:CADA[cada].split(' ').map(id=>({id,nombre:POR[id][0](cosa),largo:POR[id][1](cosa),sistema:null,original:id===cada,factor:1/MEDIDAS[id][2]}))};
  }

  // Qué es una unidad. Lo primero que encaje, de lo más concreto a lo más general; al final, una cosa que se cuenta.
  // `leida` es la misma unidad en inglés, si la pregunta está traducida: solo cambia nombres.
  function resolver(texto,leida){
    const crudo=String(texto??'').normalize('NFC').trim().replace(/\s+/g,' '),clave=limpia(crudo),visible=leida||crudo;
    if(!clave||FIJAS.has(clave))return {...fija(visible),conocida:!!clave};
    if(ALIAS.has(clave)&&OFRECE[ALIAS.get(clave)]){const id=ALIAS.get(clave);return {...conMedidas(OFRECE[id].split(' '),id,PAREJA[id]),conocida:true}}
    if(SIN_ESCALA.test(clave))return {...fija(visible),conocida:false};
    // Lo puesto a propósito como cosa o dinero manda sobre lo que parezca por cómo está escrito («viajes a la Luna»).
    const puesta=CUENTAS.has(clave)||DOCENAS.has(clave)||DINERO.has(clave),conocida=puesta||RITMOS.has(clave);
    // «galletas/s», «pisos por minuto», «metros al día»
    const partes=!puesta&&/^(.+?)(?: ?\/ ?| por | al | a la | cada )(\S+)$/.exec(crudo),cada=partes&&ALIAS.get(limpia(partes[2]));
    if(cada&&CADA[cada]){
      const propia=ALIAS.get(limpia(partes[1]))+'/'+cada;
      return {...(OFRECE[propia]?conMedidas(OFRECE[propia].split(' '),propia,PAREJA[propia]):ritmo(leida?leida.replace(RITMO_INGLES,''):partes[1],cada)),conocida};
    }
    // Proporciones: «%», «veces…», «de cada…» y cualquier otro «por habitante», «/km²»…
    if(!puesta&&(/%|(^|\s)veces(\s|$)|(^|\s)de cada\s/.test(clave)||partes))return {...fija(visible),conocida};
    // «millones de dólares», «miles de millones de km»
    const grande=/^(miles de millones|miles|millones) de (.+)$/i.exec(crudo),cosa=grande?limpia(grande[2]):clave;
    if(CUADRADAS.test(cosa)&&!ALIAS.has(cosa.split(' de ')[0]))return {...fija(visible),conocida};
    if(grande){
      const escala=ESCALAS.find(e=>e[2]===grande[1].toLowerCase())[0],id=ALIAS.get(cosa);
      if(!id||!OFRECE[id]||MEDIDAS[id][0]==='temperatura')return {...contar(leida?leida.replace(ESCALA_INGLESA,''):grande[2],DINERO.has(cosa)?'dinero':'cuenta',escala,false,leida),conocida:conocida||DINERO.has(cosa)};
      const propia=`${escala}:${id}`,par=PAREJA[id],ids=OFRECE[propia]?.split(' ')||[id,propia,...(par?[par,`${escala}:${par}`]:[])];
      return {...conMedidas(ids,propia,par&&`${escala}:${par}`),conocida:true};
    }
    if(DINERO.has(clave))return {...contar(visible,'dinero'),conocida};
    // «litros de agua», «metros cúbicos de agua»: una medida con apellido, si no está ya entre las cosas que se cuentan.
    const primera=!conocida&&/^(.+?) de /.exec(clave),id=primera&&ALIAS.get(primera[1]);
    if(id&&OFRECE[id])return {...conMedidas(OFRECE[id].split(' '),id,PAREJA[id]),conocida:false};
    return {...contar(visible,'cuenta','unidad',DOCENAS.has(clave)),conocida};
  }
  function de(unidad,pregunta,leida){
    if(FIJAS_POR_ID.has(pregunta))return {...fija(leida||String(unidad??'').trim()),conocida:true};
    const todo=resolver(unidad,leida),quita=[SIN_DIA.has(pregunta)&&'dia',SIN_HORAS.has(pregunta)&&'h'];
    return quita.some(Boolean)?{...todo,lista:todo.lista.filter(o=>o.original||!quita.includes(o.id))}:todo;
  }

  // `conocida`: la unidad está clasificada a propósito, no por la regla de reserva.
  // `visible`: la unidad como se lee en la pregunta, cuando no es la española.
  function describir(unidad,pregunta,visible){
    const {familia,lista,conocida}=de(unidad,pregunta,visible===unidad?undefined:visible);
    return {familia,conocida,opciones:lista.map(({id,nombre,largo,sistema,original})=>({id,nombre,largo,sistema,original}))};
  }
  // Qué se marca al entrar: la original o, para quien prefiere el imperial, la pareja de una medida métrica. No depende de lo
  // elegido en otras preguntas: una unidad que no se espera es una respuesta mal enviada.
  function inicial(unidad,{sistema}={},pregunta){
    const {lista,pareja}=de(unidad,pregunta),original=lista.find(o=>o.original);
    return sistema==='imperial'&&original.sistema==='metrico'&&lista.some(o=>o.id===pareja)?pareja:original.id;
  }
  const exacta=n=>Number.isFinite(n)?Number(n.toPrecision(14)):n; // Quita la cola: 152,40000000000001.
  const enBase=(n,o)=>o.id==='f'?(n-32)*5/9:o.id==='c'?n:n*o.factor;
  const desdeBase=(n,o)=>o.id==='f'?n*9/5+32:o.id==='c'?n:n/o.factor;
  function convertir(cifra,unidad,opcion,pregunta,vuelta){
    const {lista}=de(unidad,pregunta),original=lista.find(o=>o.original),elegida=lista.find(o=>o.id===opcion);
    if(!elegida)throw new RangeError(`«${opcion}» no es una opción de «${unidad}»`);
    const n=Number(cifra);
    if(elegida===original)return n;
    return exacta(vuelta?desdeBase(enBase(n,original),elegida):desdeBase(enBase(n,elegida),original));
  }
  const aOriginal=(cifra,opcion,unidad,pregunta)=>convertir(cifra,unidad,opcion,pregunta,false);
  const desdeOriginal=(cifra,opcion,unidad,pregunta)=>convertir(cifra,unidad,opcion,pregunta,true);

  // Solo cuenta el primer idioma: mucha gente de fuera de EE. UU. lleva «en-US» detrás del suyo.
  function sistemaPorIdioma(idiomas){
    const primero=String((Array.isArray(idiomas)?idiomas[0]:idiomas)??''),partes=primero.split(/[-_]/).slice(1),corte=partes.findIndex(p=>p.length===1);
    const region=(corte<0?partes:partes.slice(0,corte)).find(p=>/^[a-z]{2}$/i.test(p));
    return /^(US|LR|MM)$/i.test(region||'')?'imperial':'metrico';
  }
  // Tres cifras significativas: una conversión no es más exacta que la estimación.
  const formatear=(cifra,idioma=root.I18n?.locale||'es-ES')=>Number.isFinite(cifra)?new Intl.NumberFormat(idioma,{maximumSignificantDigits:3,useGrouping:'always'}).format(cifra):'';

  root.Medidas={describir,inicial,aOriginal,desdeOriginal,sistemaPorIdioma,formatear};
})(typeof window!=='undefined'?window:globalThis);
