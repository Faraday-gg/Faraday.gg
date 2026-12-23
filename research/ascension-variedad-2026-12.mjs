// Ampliación y revisión editorial de Ascensión (diciembre de 2026).
// Uso: node research/ascension-variedad-2026-12.mjs
// Es idempotente: reescribe los textos revisados y sustituye las categorías nuevas por su id.
import fs from 'node:fs';

const file=new URL('../content/ascension.json',import.meta.url);
const bank=JSON.parse(fs.readFileSync(file,'utf8'));
const slug=text=>text.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
// [nombre, puntos, ...aliases]
const answers=rows=>rows.map(([name,points,...aliases])=>({id:slug(name),name,aliases,points}));
const byId=id=>{const one=bank.categories.find(c=>c.id===id);if(!one)throw new Error(id);return one};

// ── 1. Textos más claros para un jugador medio ──────────────────────────────
const regionDescription=region=>`Vale cualquier país o territorio que Unicode CLDR 46 agrupa en ${region}. No es una lista de Estados soberanos: también cuentan territorios con nombre propio. Se aceptan nombres habituales y variantes regionales.`;
byId('territorios-europa').description=regionDescription('Europa')+' Incluye Vaticano y Kosovo.';
byId('territorios-asia').description=regionDescription('Asia')+' Incluye Palestina.';
byId('territorios-africa').description=regionDescription('África')+' Incluye Sáhara Occidental.';
byId('territorios-america').description=regionDescription('América');
byId('territorios-oceania').description=regionDescription('Oceanía')+' Incluye islas pequeñas del Pacífico.';

const nobel='Cuentan laureados de 1901 a 2025, aunque hayan fallecido. El apellido solo vale cuando identifica a una única persona de la lista.';
for(const id of ['nobel-physics','nobel-chemistry','nobel-medicine','nobel-literature','nobel-peace'])byId(id).description=nobel;
byId('nobel-economics').description=nobel+' Es el premio del Banco de Suecia en memoria de Alfred Nobel, desde 1969.';

const emoji='Vale cualquier concepto que tenga emoji en Unicode 16.0 (2024), con su nombre en español o una variante regional. Las variantes del mismo emoji cuentan como una sola respuesta.';
for(const id of ['emoji-animales','emoji-comida','emoji-transportes','emoji-ropa','emoji-musica','emoji-deportes','emoji-oficina','emoji-herramientas','emoji-casa','emoji-tecnologia'])byId(id).description=emoji;
byId('emoji-herramientas').title='¿Qué herramienta tiene su propio emoji?';

byId('idiomas').title='Nombra un idioma del mundo';
byId('idiomas').description='Valen las 183 lenguas con código ISO 639-1, que cubren los idiomas más hablados, el latín y el esperanto. Escribe su nombre en español; no hace falta saber el código.';
byId('monedas').title='Nombra la moneda oficial de algún país';
byId('monedas').description='Cuenta cualquier moneda de curso legal el 1 de enero de 2024, según Unicode CLDR 46. Di la moneda concreta: «peso», «dólar» o «franco» sin país no bastan. Vale el código ISO. No cuentan criptomonedas ni monedas retiradas, como la peseta.';

// ── 2. Categorías nuevas ────────────────────────────────────────────────────
const fresh=[
  {
    id:'comunidades-autonomas',title:'Nombra una comunidad o ciudad autónoma de España',theme:'geografia',audience:'familiar',
    description:'Valen las 17 comunidades autónomas y las ciudades autónomas de Ceuta y Melilla, con su nombre oficial o el habitual. Las provincias no cuentan por separado.',
    sources:[{title:'INE: relación de comunidades y ciudades autónomas con sus códigos',url:'https://www.ine.es/daco/daco42/codmun/cod_ccaa.htm'}],
    excludedGuesses:['Bilbao','Barcelona','Sevilla','Valencia capital','Gibraltar'],
    answers:answers([
      ['Andalucía',10],['Cataluña',10,'Catalunya'],['Comunidad de Madrid',10,'Madrid'],['Galicia',10],['País Vasco',10,'Euskadi','Euskal Herria'],['Canarias',10,'Islas Canarias'],
      ['Comunidad Valenciana',30,'Valencia','País Valenciano','Comunitat Valenciana'],['Castilla y León',30],['Castilla-La Mancha',30,'Castilla la Mancha'],['Islas Baleares',30,'Baleares','Illes Balears'],['Asturias',30,'Principado de Asturias'],['Aragón',30],
      ['Extremadura',60],['Región de Murcia',60,'Murcia'],['Navarra',60,'Comunidad Foral de Navarra','Nafarroa'],['Cantabria',60],
      ['La Rioja',85,'Rioja'],['Ceuta',85],
      ['Melilla',100]
    ])
  },
  {
    id:'capitales-sudamerica',title:'¿Qué ciudad es capital de un país de Sudamérica?',theme:'geografia',audience:'familiar',
    description:'Cuentan las capitales de los 12 países soberanos de América del Sur. Bolivia tiene dos: La Paz, sede del Gobierno, y Sucre, capital constitucional. Río de Janeiro ya no es capital de Brasil.',
    sources:[{title:'CIA World Factbook: capitales de los países',url:'https://www.cia.gov/the-world-factbook/field/capital/'}],
    excludedGuesses:['Río de Janeiro','Rio de Janeiro','São Paulo','Sao Paulo','Cayena','Medellín','Córdoba'],
    answers:answers([
      ['Buenos Aires',10],['Lima',10],['Bogotá',10,'Santa Fe de Bogotá'],['Santiago de Chile',10,'Santiago'],['Caracas',10],
      ['Montevideo',30],['Quito',30],['Brasilia',30,'Brasília'],['La Paz',30],
      ['Asunción',60],
      ['Sucre',85],['Georgetown',85],
      ['Paramaribo',100]
    ])
  },
  {
    id:'paises-hispanohablantes',title:'¿En qué país o territorio es oficial el español?',theme:'lengua',audience:'familiar',
    description:'Valen los 20 países con el español como lengua oficial y Puerto Rico. No cuentan los países donde se habla mucho sin ser oficial, como Estados Unidos o Andorra.',
    sources:[{title:'Instituto Cervantes: El español, una lengua viva. Informe 2024',url:'https://cvc.cervantes.es/lengua/espanol_lengua_viva/'}],
    excludedGuesses:['Estados Unidos','Brasil','Filipinas','Andorra','Belice','Gibraltar','Sáhara Occidental'],
    answers:answers([
      ['España',10],['México',10,'Mexico'],['Argentina',10],['Colombia',10],['Chile',10],['Perú',10],
      ['Venezuela',30],['Cuba',30],['Uruguay',30],['Ecuador',30],['Bolivia',30],
      ['Paraguay',60],['Costa Rica',60],['Panamá',60],['República Dominicana',60,'Dominicana'],['Guatemala',60],
      ['Honduras',85],['El Salvador',85,'Salvador'],['Nicaragua',85],['Puerto Rico',85],
      ['Guinea Ecuatorial',100]
    ])
  },
  {
    id:'dioses-olimpo',title:'Nombra uno de los dioses del Olimpo griego',theme:'mitologia',audience:'familiar',
    description:'Valen los doce olímpicos de la mitología griega, contando a Hestia y a Dioniso, que se alternan en las listas. Escribe el nombre griego; los romanos, como Júpiter o Venus, no cuentan. Hades vive en el inframundo y no se incluye.',
    sources:[{title:'Encyclopaedia Britannica: Twelve Olympians',url:'https://www.britannica.com/topic/Twelve-Olympians'}],
    excludedGuesses:['Hades','Júpiter','Venus','Marte','Neptuno','Minerva','Baco','Cupido','Eros','Hércules','Heracles','Cronos','Gea','Perséfone'],
    answers:answers([
      ['Zeus',10],['Poseidón',10,'Poseidon'],['Afrodita',10],
      ['Atenea',30,'Palas Atenea','Atena'],['Hera',30],['Apolo',30],['Ares',30],
      ['Hermes',60],['Artemisa',60,'Ártemis','Artemis'],['Dioniso',60,'Dionisio','Dionysos'],
      ['Hefesto',85],['Deméter',85,'Demeter'],
      ['Hestia',100]
    ])
  },
  {
    id:'campeones-mundial-euro',title:'¿Qué selección masculina ha ganado un Mundial o una Eurocopa?',theme:'deporte',audience:'discovery',
    description:'Cuentan las campeonas de la Copa del Mundo masculina hasta 2022 y de la Eurocopa hasta 2024. Alemania incluye los títulos de la RFA. La URSS y Checoslovaquia cuentan por su nombre histórico.',
    sources:[{title:'FIFA: historial de la Copa Mundial',url:'https://www.fifa.com/es/tournaments/mens/worldcup'},{title:'UEFA: historial de la Eurocopa',url:'https://www.uefa.com/uefaeuro/history/'}],
    excludedGuesses:['Croacia','México','Rusia','Bélgica','Hungría','Suecia','República Checa','Chequia','Eslovaquia','Escocia'],
    answers:answers([
      ['Brasil',10],['Argentina',10],['España',10],['Alemania',10,'RFA','Alemania Federal','Alemania Occidental'],['Francia',10],['Italia',10],
      ['Portugal',30],['Uruguay',30],['Inglaterra',30],
      ['Grecia',60],['Países Bajos',60,'Holanda'],
      ['Dinamarca',85],['Unión Soviética',85,'URSS'],
      ['Checoslovaquia',100]
    ])
  },
  {
    id:'laliga-2026-27',title:'¿Qué equipo juega en Primera División esta temporada?',theme:'deporte',audience:'discovery',
    description:'Cuentan los 20 clubes de LaLiga EA Sports en la temporada 2026-27, incluidos los ascendidos Racing de Santander, Deportivo y Málaga. Basta el nombre habitual del club.',
    sources:[{title:'LaLiga: clubes de LaLiga EA Sports',url:'https://www.laliga.com/laliga-easports/clubes'}],
    excludedGuesses:['Girona','Mallorca','Real Oviedo','Oviedo','Valladolid','Real Valladolid','Las Palmas','Leganés','Zaragoza','Real Zaragoza','Granada','Cádiz','Almería','Sporting','Sporting de Gijón'],
    answers:answers([
      ['Real Madrid',10],['FC Barcelona',10,'Barcelona','Barça','Barca'],['Atlético de Madrid',10,'Atlético','Atleti','Atletico'],
      ['Sevilla',30,'Sevilla FC'],['Real Betis',30,'Betis'],['Valencia',30,'Valencia CF'],['Athletic Club',30,'Athletic','Athletic de Bilbao'],['Real Sociedad',30],['Villarreal',30,'Villarreal CF'],
      ['Celta',60,'Celta de Vigo','RC Celta'],['Osasuna',60,'CA Osasuna'],['Getafe',60,'Getafe CF'],['Espanyol',60,'RCD Espanyol'],['Rayo Vallecano',60,'Rayo'],['Deportivo de La Coruña',60,'Deportivo','Dépor','Depor','RC Deportivo'],['Málaga',60,'Málaga CF'],
      ['Deportivo Alavés',85,'Alavés'],['Levante',85,'Levante UD'],['Racing de Santander',85,'Racing','Real Racing Club'],
      ['Elche',100,'Elche CF']
    ])
  },
  {
    id:'parques-nacionales-espana',title:'Nombra un parque nacional de España',theme:'naturaleza',audience:'discovery',
    description:'Cuentan los 16 parques de la Red de Parques Nacionales, de Picos de Europa (1918) a Sierra de las Nieves (2021). Basta con la parte reconocible del nombre, como «Ordesa».',
    sources:[{title:'MITECO: Red de Parques Nacionales',url:'https://www.miteco.gob.es/es/parques-nacionales-oapn/red-parques-nacionales.html'}],
    excludedGuesses:['Covadonga','Montseny','Cazorla','Sierra de Cazorla','Albufera','Delta del Ebro','Urdaibai','Gredos','Sierra de Gredos','Montes de Toledo'],
    answers:answers([
      ['Doñana',10],['Teide',10,'El Teide','Cañadas del Teide'],['Picos de Europa',10],
      ['Sierra Nevada',30],['Ordesa y Monte Perdido',30,'Ordesa','Monte Perdido'],['Timanfaya',30],
      ['Garajonay',60],['Monfragüe',60],['Caldera de Taburiente',60,'Taburiente'],['Sierra de Guadarrama',60,'Guadarrama'],['Islas Atlánticas de Galicia',60,'Islas Atlánticas','Islas Cíes','Cíes'],
      ['Cabañeros',85],['Tablas de Daimiel',85,'Daimiel'],['Aigüestortes i Estany de Sant Maurici',85,'Aigüestortes','Aiguestortes'],['Archipiélago de Cabrera',85,'Cabrera'],
      ['Sierra de las Nieves',100]
    ])
  },
  {
    id:'novelas-ejemplares',title:'Nombra una de las Novelas ejemplares de Cervantes',theme:'literatura',audience:'challenge',
    description:'Cuentan las doce novelas de la colección de 1613. «El casamiento engañoso» y «El coloquio de los perros» se publican juntas, pero cada una cuenta por separado. El Quijote no forma parte de ellas.',
    sources:[{title:'Biblioteca Virtual Miguel de Cervantes: portal de Miguel de Cervantes',url:'https://www.cervantesvirtual.com/portales/miguel_de_cervantes/'}],
    excludedGuesses:['Don Quijote','El Quijote','La Galatea','Persiles','Los trabajos de Persiles y Sigismunda','La tía fingida','Lazarillo de Tormes'],
    answers:answers([
      ['Rinconete y Cortadillo',10,'Rinconete'],
      ['El coloquio de los perros',30,'Coloquio de los perros'],['El licenciado Vidriera',30,'Licenciado Vidriera'],['La gitanilla',30,'Gitanilla'],
      ['El celoso extremeño',60,'Celoso extremeño'],['La ilustre fregona',60,'Ilustre fregona'],['El casamiento engañoso',60,'Casamiento engañoso'],
      ['La española inglesa',85,'Española inglesa'],['El amante liberal',85,'Amante liberal'],['La fuerza de la sangre',85,'Fuerza de la sangre'],
      ['La señora Cornelia',100,'Señora Cornelia'],['Las dos doncellas',100,'Dos doncellas']
    ])
  },
  {
    id:'beatles-albumes',title:'¿Qué álbum de estudio publicaron los Beatles?',theme:'musica',audience:'challenge',
    description:'Cuentan los doce LP del catálogo británico de 1963 a 1970 y «Magical Mystery Tour», incluido en el catálogo oficial. No cuentan sencillos, recopilatorios ni directos.',
    sources:[{title:'The Beatles: discografía oficial',url:'https://www.thebeatles.com/'}],
    excludedGuesses:['1','Anthology','Love','Hey Jude','Yesterday','Past Masters','Live at the BBC','Imagine','Let It Be... Naked'],
    answers:answers([
      ['Abbey Road',10],['Let It Be',10],["Sgt. Pepper's Lonely Hearts Club Band",10,'Sgt Pepper','Sargento Pimienta',"Sgt. Pepper's"],
      ['Revolver',30],['Help!',30,'Help'],['Yellow Submarine',30,'Submarino amarillo'],['The Beatles',30,'White Album','Álbum blanco','Disco blanco'],["A Hard Day's Night",30,'A Hard Days Night'],
      ['Rubber Soul',60],['Magical Mystery Tour',60],['Please Please Me',60],
      ['With the Beatles',85],
      ['Beatles for Sale',100]
    ])
  }
];
const ids=new Set(fresh.map(c=>c.id));
bank.categories=[...bank.categories.filter(c=>!ids.has(c.id)),...fresh];
bank.version='2026-12-01-1';
bank.date='2026-12-01';
fs.writeFileSync(file,JSON.stringify(bank,null,2)+'\n');
console.log(`Banco ${bank.version}: ${bank.categories.length} categorías, ${bank.categories.reduce((s,c)=>s+c.answers.length,0)} respuestas`);
