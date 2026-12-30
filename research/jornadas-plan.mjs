// Genera research/jornadas-plan.json: el plan de las jornadas escritas a mano (decisión 0046). Aquí están el del 16 de noviembre
// al 14 de diciembre de 2026, repartido con semilla, y el del 2 al 28 de marzo de 2027, elegido a mano. El ámbito de cada posición sale del mismo sorteo que usa el generador diario (ambitos() de lib/generar.mjs);
// aquí se reparte cada referente en un hueco de su ámbito, con tres categorías distintas por día.
//   node research/jornadas-plan.mjs
import fs from 'node:fs';
import {ambitos,addDays} from '../lib/generar.mjs';

// [categoría, referente e idea, lleva foto]
const pools={
  latam:[
    ['naturaleza','Aconcagua (Argentina): alfajores apilados hasta su cumbre',1],
    ['arquitectura','Obelisco de Buenos Aires: personas subidas a hombros hasta la punta',1],
    ['historia','Pirámide del Sol de Teotihuacan (México): piscinas olímpicas de tierra que caben en su volumen',1],
    ['deportes','«Gol del siglo» de Maradona en México 86: velocidad media de la carrera comparada con algo cotidiano',0],
    ['cultura','«Despacito» (Luis Fonsi y Daddy Yankee): si cada reproducción en YouTube durara un segundo, cuántos años',0],
    ['naturaleza','Cataratas del Iguazú: bañeras por segundo de caudal medio',1],
    ['lugares','Salto Ángel (Venezuela): jirafas apiladas para igualar su caída',1],
    ['espacio','Telescopio ELT en Atacama (Chile): pizzas familiares que cubrirían su espejo de 39 m',0],
    ['lugares','Hundimiento de Ciudad de México: años que tarda en hundirse lo que mide una persona',0],
    ['naturaleza','Tortugas gigantes de Galápagos (Ecuador): cuántas pesan lo mismo que un auto pequeño',0],
    ['comida','Tequila: botellas que salen de una piña de agave azul',0],
    ['comida','Aguacates de México: guacamole que se come en EE. UU. el fin de semana del Super Bowl, en piscinas olímpicas',0],
    ['hogar','Yerba mate en Argentina: kilos al año por persona, en mates cebados',0],
    ['deportes','Festejo de Argentina campeona del mundo 2022 en Buenos Aires: cuántas Bomboneras llenas',0],
    ['transporte','Mi Teleférico de La Paz y El Alto (Bolivia): kilómetros de la red y viajes al día',1],
    ['transporte','TransMilenio de Bogotá (Colombia): pasajeros al día comparados con la población de un país',0],
    ['historia','Colibrí de las líneas de Nazca (Perú): cuántos colibríes reales en fila miden lo que el geoglifo',1],
    ['lugares','Murallas de Cartagena de Indias (Colombia): personas de la mano para rodearlas',1],
    ['cultura','Día de Muertos: flores de cempasúchil que se cosechan en México, comparadas con algo cotidiano',0],
    ['cuerpo','Corredores rarámuri (México): pasos en una carrera de 100 km con sandalias',0]
  ],
  espana:[
    ['cultura','Las Meninas de Velázquez: cuántas hojas de papel o teléfonos cubren el cuadro',1],
    ['deportes','Pau Gasol en la NBA: puntos totales convertidos en algo cotidiano',0],
    ['arquitectura','Mezquita-catedral de Córdoba: columnas del bosque de columnas en fila',1],
    ['lugares','Gran Vía de Madrid: churros puestos en fila de punta a punta',0],
    ['cultura','Rosalía: reproducciones de una canción famosa convertidas en algo cotidiano',0],
    ['dinero','Zara (Inditex): prendas vendidas por segundo',0],
    ['transporte','AVE Madrid-Barcelona: cuántas veces más rápido que ir caminando',0],
    ['naturaleza','Olivos de España: olivos por habitante',0],
    ['espacio','Gran Telescopio Canarias (La Palma): espejo de 10,4 m cubierto de algo cotidiano',0],
    ['comida','Chupa Chups (logotipo de Dalí): chupetines vendidos al día',0],
    ['dinero','Lotería de Navidad, «El Gordo»: décimos emitidos apilados o en fila',0],
    ['transporte','SEAT 600: unidades fabricadas puestas en fila',0],
    ['cultura','Encierro de San Fermín (875 m): velocidad de los toros comparada con algo cotidiano',0]
  ],
  mundial:[
    ['arquitectura','Burj Khalifa (Dubái): hamburguesas apiladas hasta la punta',0],
    ['arquitectura','Taj Mahal (India): baldosas de mármol o algo cotidiano en su superficie',0],
    ['arquitectura','Big Ben (Londres): campanadas al año',0],
    ['arquitectura','Empire State Building: escalones de la carrera anual y pisos por minuto',0],
    ['arquitectura','Puente de Brooklyn: cables o personas que lo cruzan',0],
    ['historia','Ciudad Prohibida (Pekín): años durmiendo una noche en cada habitación',1],
    ['historia','Muro de Berlín: personas de la mano a lo largo de su recorrido',0],
    ['historia','Monte Rushmore: narices humanas que caben en la nariz de un presidente',1],
    ['historia','Cleopatra: más cerca en el tiempo del primer iPhone que de la Gran Pirámide, años de diferencia',0],
    ['cultura','Obras completas de Shakespeare: horas leyendo en voz alta',0],
    ['cultura','Canciones de los Beatles: horas de escucha seguida',0],
    ['cultura','«Thriller» de Michael Jackson: discos vendidos apilados',0],
    ['cultura','Pokémon: horas para atrapar a todas las especies a un ritmo fijo',0],
    ['cultura','Obras de Mozart: minutos de música compuestos por cada año de vida',0],
    ['tecnologia','Búsquedas en Google por segundo',0],
    ['tecnologia','Mensajes de WhatsApp al día por persona del planeta',0],
    ['tecnologia','Cables submarinos de internet: vueltas a la Tierra',0],
    ['tecnologia','Horas de video que se suben a YouTube por minuto',0],
    ['tecnologia','Satélites Starlink en órbita: cuántos por país del mundo',0],
    ['deportes','Kipchoge y la maratón en menos de 2 horas: ritmo frente a algo cotidiano',0],
    ['deportes','Pelé y sus goles: minutos de celebración',0],
    ['deportes','Parada en boxes de Fórmula 1: neumáticos cambiados en el tiempo de algo cotidiano',0],
    ['deportes','Maratón de Nueva York: corredores en fila',0],
    ['dinero','Anuncios del Super Bowl: dólares por segundo',0],
    ['dinero','Billetes de Monopoly impresos frente a billetes reales',0],
    ['dinero','Billetes de 100 dólares en circulación apilados',0],
    ['naturaleza','Monte Fuji: escalones de escalera hasta la cima',0],
    ['naturaleza','Gran Barrera de Coral: canchas de fútbol que caben en ella',1],
    ['naturaleza','Secuoya General Sherman: lápices que saldrían de su madera',1],
    ['naturaleza','Elefante africano: comida al día en algo cotidiano',0],
    ['naturaleza','Guepardo: velocidad punta frente a un auto o una persona',0],
    ['espacio','Júpiter: cuántas Tierras caben',0],
    ['espacio','Telescopio James Webb: parasol del tamaño de una cancha de tenis, toallas que lo cubren',1],
    ['espacio','Starship de SpaceX: personas apiladas hasta su punta',0],
    ['espacio','Asteroide de los dinosaurios: tamaño frente a algo cotidiano o una ciudad',0],
    ['espacio','Día en Marte: minutos de más frente al día terrestre, sumados en un año',0],
    ['transporte','Bicicletas en Ámsterdam: bicis por habitante',0],
    ['transporte','Ruta 66: días en bicicleta',0],
    ['transporte','Canal de Suez: barcos al día',0],
    ['transporte','Ascensores Otis: personas que transportan al día frente a la población mundial',0],
    ['comida','Nutella: frascos al año en fila',0],
    ['comida','Fideos instantáneos (ramen): raciones al año por persona',0],
    ['comida','Kétchup Heinz: botellas al año',0],
    ['comida','Bananas producidas en el mundo al año, en fila',0],
    ['hogar','Estantería Billy de IKEA: cada cuántos segundos se vende una',0],
    ['hogar','Papel higiénico: rollos que usa una persona al año, desenrollados',0],
    ['hogar','Cepillarse los dientes: días enteros cepillándose en toda una vida',0],
    ['cuerpo','Piel muerta que suelta una persona en toda su vida',0],
    ['cuerpo','Vasos sanguíneos de una persona: vueltas a la Tierra',0],
    ['cuerpo','Encogemos durante el día: cuánto más alto eres al despertar, en hojas de papel apiladas',0],
    ['lugares','Times Square: visitantes al día comparados con una ciudad',0],
    ['lugares','Venecia: puentes que cruzarías en un paseo por todos',0],
    ['lugares','Central Park: campos de fútbol que caben',0],
    ['lugares','Palm Jumeirah (Dubái): camiones de arena',1]
  ]
};

// Barajado con semilla fija, para que el plan sea reproducible.
let seed=20261116;const random=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
for(const key in pools)pools[key].sort(()=>random()-.5);

const dates=[...Array(29)].map((_,i)=>addDays('2026-11-16',i)),plan=[];
function solve(d){
  if(d===dates.length)return true;
  const slots=ambitos(dates[d]);
  const pick=(i,used,chosen)=>{
    if(i===3){plan.push({date:dates[d],questions:chosen});if(solve(d+1))return true;plan.pop();return false}
    const pool=pools[slots[i]];
    for(let j=0;j<pool.length;j++){
      const item=pool[j];if(used.has(item[0]))continue;
      pool.splice(j,1);used.add(item[0]);
      if(pick(i+1,used,[...chosen,{position:i+1,ambito:slots[i],category:item[0],idea:item[1],photo:!!item[2]}]))return true;
      used.delete(item[0]);pool.splice(j,0,item);
    }
    return false;
  };
  return pick(0,new Set(),[]);
}
if(!solve(0))throw Error('No hay reparto posible con tres categorías distintas por día');
// Del 2 al 28 de marzo de 2027 (decisión 0145): el referente de cada día se elige a mano, para que los guiños de calendario caigan
// en su fecha. El ámbito sigue saliendo del sorteo. [categoría, referente e idea, lleva foto]
const marzo={
  '2027-03-02':[
    ['tecnologia','Primera cámara digital (Kodak, 1975): cuántas de sus fotos caben en una de un teléfono de 12 megapíxeles',0],
    ['comida','Teocintle, el abuelo mexicano del maíz: cuántas veces más granos tiene una mazorca de hoy',1],
    ['espacio','Australia y la Luna: cuántos kilómetros más ancha es Australia que la Luna',0]],
  '2027-03-03':[
    ['cultura','Mafalda, de Quino (Argentina): años que lleva sin tiras nuevas por cada año que se publicó',0],
    ['cuerpo','Dientes: cuántos dientes les salen en toda la vida a los 22 jugadores de un partido, contando los de leche',0],
    ['historia','Guerra de Huéscar (Granada) contra Dinamarca, 1809-1981, sin un solo disparo: años que duró',0]],
  '2027-03-04':[
    ['deportes','Shizo Kanaguri, el maratonista que tardó 54 años en acabar el maratón de Estocolmo 1912: metros por día',0],
    ['lugares','Lago Ness: cuántas humanidades enteras cabrían sumergidas en su agua',1],
    ['hogar','Grifo que gotea una gota por segundo: bañeras o duchas que pierde en un año',0]],
  '2027-03-05':[
    ['espacio','Si el sistema solar entero pesara 1.000 kg: cuántos gramos serían la Tierra',0],
    ['comida','Cruasán: capas de mantequilla tras doblar la masa en tres, tres veces',0],
    ['lugares','Isla de los Faisanes (Irún y Hendaya): días al año que es de Francia',1]],
  '2027-03-06':[
    ['naturaleza','Embarazo de una elefanta: cuántas camadas seguidas de hámster dorado caben en él',0],
    ['historia','Hora decimal de la Revolución Francesa: minutos de los nuestros que duraba cada una de sus diez horas',0],
    ['transporte','Primera multa por exceso de velocidad (Walter Arnold, 1896): cuántas veces superaba el límite',0]],
  '2027-03-07':[
    ['cultura','«La, la, la», la canción de Massiel que ganó Eurovisión 1968: cuántos de cada 100 votos se llevó',0],
    ['tecnologia','Direcciones de internet IPv4: de cada 100 personas del mundo, cuántas se quedarían sin una',0],
    ['comida','Aceite de oliva: aceitunas que hacen falta para una botella de un litro',0]],
  '2027-03-08':[
    ['historia','Premios Nobel: hombres premiados por cada mujer (Día de la Mujer)',0],
    ['espacio','Cámara del Observatorio Vera Rubin (Chile): fotos de teléfono que caben en una de las suyas',1],
    ['deportes','Marta (Brasil), máxima goleadora de los Mundiales: goles en una liga de 38 partidos a ese ritmo',0]],
  '2027-03-09':[
    ['historia','Cruce de los Andes de San Martín (1817): mulas por cada soldado',0],
    ['naturaleza','Gusano de seda: capullos cuyo hilo, estirado, llegaría de la orilla del mar a la cima del Everest',1],
    ['deportes','Cesta punta (pelota vasca): segundos que tardaría su pelota más rápida en cruzar una cancha de fútbol',0]],
  '2027-03-10':[
    ['dinero','Tesoro de la fragata Mercedes: días contando sus monedas a una por segundo',0],
    ['arquitectura','Castillo de Neuschwanstein, el refugio de Luis II: visitantes al día',1],
    ['cuerpo','Riñones: cuántas veces filtran al día toda la sangre (o el plasma) del cuerpo',0]],
  '2027-03-11':[
    ['transporte','Bertha Benz y el primer viaje largo en auto (1888): velocidad media',0],
    ['naturaleza','Krakatoa (1883): horas que tardó su estruendo en llegar a la isla Rodrigues',0],
    ['hogar','Nudos de corbata: años para estrenar todos los posibles, uno por día',0]],
  '2027-03-12':[
    ['deportes','Juegos Olímpicos antiguos: ediciones que hubo entre el 776 a. C. y el 393 d. C.',0],
    ['lugares','Bogotá, «2.600 metros más cerca de las estrellas»: microsegundos antes que le llega su luz',0],
    ['espacio','Valles Marineris de Marte: cuántas veces más largo es que el Gran Cañón',1]],
  '2027-03-13':[
    ['naturaleza','Ojos del Salado (Chile y Argentina), el volcán más alto del mundo: cuántos Vesubios apilados mide',1],
    ['cultura','Walt Disney, la persona con más premios Óscar: kilos que pesan todas sus estatuillas',0],
    ['dinero','Moneda de un centavo de Estados Unidos: centavos que costaba fabricar cada una',0]],
  '2027-03-14':[
    ['lugares','Mitad del Mundo (Ecuador), día de pi: cuerda alrededor del ecuador con un metro de más, centímetros que se separa del suelo',0],
    ['comida','Piñas de Costa Rica: cuántas exporta cada segundo',0],
    ['arquitectura','Muralla romana de Lugo: vueltas por encima para completar un maratón',1]],
  '2027-03-15':[
    ['tecnologia','«Toy Story» (1995): años que habría tardado una sola computadora en dibujarla',0],
    ['lugares','Mar Muerto: kilos de sal en una bañera de 150 litros de su agua',0],
    ['cuerpo','Robert Wadlow, la persona más alta de la historia: centímetros que tenía que agacharse para pasar por una puerta',0]],
  '2027-03-16':[
    ['transporte','Tren Chepe (México): cada cuántos kilómetros pasa por un túnel',1],
    ['cultura','«Los viajes de Gulliver»: raciones de liliputiense que hacen falta para un gigante doce veces más alto',0],
    ['deportes','Los 100 puntos de Wilt Chamberlain en un partido: cada cuántos segundos de juego caía un punto',0]],
  '2027-03-17':[
    ['naturaleza','San Patricio: tréboles que hay que mirar de media para encontrar uno de cuatro hojas',0],
    ['historia','Juego de pelota mesoamericano: balones de fútbol que pesan lo mismo que una pelota de hule',0],
    ['cultura','Fallas de València: horas para ver todas las fallas plantadas a cinco minutos cada una',0]],
  '2027-03-18':[
    ['historia','Tapiz de Bayeux: segundos para recorrerlo caminando, u otra comparación con un cómic',1],
    ['naturaleza','Cristales gigantes de Naica (México): años que tardaban en engordar un centímetro',0],
    ['espacio','Sonda Parker, el objeto más rápido: segundos para ir de Nueva York a Londres',0]],
  '2027-03-19':[
    ['cultura','«Rayuela», de Cortázar (Argentina): de cada 100 capítulos, cuántos te puedes saltar con permiso del autor',0],
    ['naturaleza','Árbol del Tule (Oaxaca, México): personas tomadas de la mano para abrazar su tronco',1],
    ['dinero','Dolarización de Ecuador (2000): dólares que daban por una maleta o un fajo de billetes de sucres',0]],
  '2027-03-20':[
    ['espacio','Equinoccio: días de más que hay del equinoccio de marzo al de septiembre frente al camino de vuelta',0],
    ['hogar','Rompecabezas de 1.000 piezas (40 × 25): cuántas piezas son del borde',0],
    ['naturaleza','Balanza de mamíferos: cuántas veces pesa la humanidad más que todos los mamíferos salvajes de tierra firme',0]],
  '2027-03-21':[
    ['historia','Calendarios mayas de 260 y 365 días: cada cuántos años vuelven a coincidir',0],
    ['lugares','Fosa de las Marianas: metros de agua que quedarían encima del Everest si lo metieras dentro',0],
    ['arquitectura','Atomium de Bruselas: tamaño de algo diminuto (un glóbulo rojo) ampliado tanto como su cristal de hierro',0]],
  '2027-03-22':[
    ['naturaleza','Termiteros: metros que mediría el equivalente humano del más alto',1],
    ['comida','Récord de Joey Chestnut comiendo perritos calientes: segundos por cada uno',0],
    ['tecnologia','Deep Blue contra Kaspárov (1997): años que tardaría una persona en mirar las jugadas que veía en un segundo',0]],
  '2027-03-23':[
    ['transporte','Lindbergh y el Spirit of St. Louis (1927): velocidad media de Nueva York a París',1],
    ['cuerpo','Randy Gardner, el estudiante que pasó más tiempo despierto (1964): partidos de fútbol seguidos que caben',0],
    ['arquitectura','Catedral de Sal de Zipaquirá (Colombia): pisos de profundidad, o bolsas de sal que salieron de ella',0]],
  '2027-03-24':[
    ['dinero','Monedas de piedra de la isla de Yap: monedas de un euro que pesan lo mismo que la mayor',0],
    ['deportes','Portería de fútbol: balones pegados que hacen falta para taparla',0],
    ['lugares','Islas de Indonesia: años para visitarlas todas a una por día',0]],
  '2027-03-25':[
    ['arquitectura','Puente de Londres vendido a Arizona (1968): dólares por cada bloque de granito',0],
    ['tecnologia','Braille: signos distintos que se pueden hacer con seis puntos',0],
    ['cultura','Semana Santa de Sevilla: kilos que lleva encima cada costalero de un paso',0]],
  '2027-03-26':[
    ['naturaleza','Cerdo ibérico en montanera: bellotas que come al día',0],
    ['hogar','Dominó cubano del doble nueve: puntos que suman todas las fichas',0],
    ['lugares','Botafumeiro de la catedral de Santiago: metros que recorre, o algo que pesa lo mismo',0]],
  '2027-03-27':[
    ['transporte','Puente colgante de Vizcaya: vueltas a la Tierra, u otra distancia, que ha hecho su barquilla',1],
    ['espacio','Valeri Poliakov, el viaje espacial más largo: amaneceres que vio en 437 días',0],
    ['comida','Huevos de gallina: cuántos se ponen en el mundo cada segundo',0]],
  '2027-03-28':[
    ['cultura','Domingo de Pascua: en cuántas fechas distintas puede caer',0],
    ['naturaleza','La liebre y la tortuga: minutos de siesta que se puede echar la liebre en una carrera de un kilómetro',0],
    ['dinero','Economía mundial: dólares que produce mientras dices «dinero»',0]]
};
const fijas=Object.entries(marzo).map(([date,questions])=>{
  const slots=ambitos(date);
  if(questions.length!==3||new Set(questions.map(q=>q[0])).size!==3)throw Error(`${date}: hacen falta tres categorías distintas`);
  return {date,questions:questions.map(([category,idea,photo],i)=>({position:i+1,ambito:slots[i],category,idea,photo:!!photo}))};
});

// Lo que ya está en el archivo y no sale de aquí (del 15 de diciembre al 1 de marzo) se conserva tal cual.
const file=new URL('./jornadas-plan.json',import.meta.url);
const days=new Map([...plan,...JSON.parse(fs.readFileSync(file,'utf8')),...fijas].map(d=>[d.date,d]));
const result=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date));
fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n');
const all=result.flatMap(d=>d.questions);
console.log(`Plan: ${result.length} jornadas, ${all.length} preguntas, ${all.filter(q=>q.photo).length} con foto.`);
