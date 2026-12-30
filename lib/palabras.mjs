// Filtro básico de palabras para todo lo que otros jugadores pueden leer: apodos, chat del lobby, de los duelos, del
// Salón y de los amigos, y preguntas de la comunidad. Es una lista corta de insultos, odio, sexo y amenazas, en español y
// en inglés: la primera defensa, no la única (después están denunciar, bloquear y las sanciones de lib/moderacion.mjs).
// Se compara sin mayúsculas ni tildes, con las cifras más usadas como letras (put0, put4), con letras repetidas (puuuta),
// de fantasía (ｐｕｔａ) o con caracteres invisibles en medio. En los textos largos, palabra a palabra (así «computadora» o
// «disputa» no saltan) y unas pocas frases. En los apodos y los nombres de liga, además, ver filterName.
// No detecta letras cirílicas que se parecen ni otros idiomas.
const WORDS=['puta','puto','putas','putos','putita','puton','hijoputa','hijaputa','hijueputa','joputa','hdp','gilipollas','gilipolla',
  'subnormal','subnormales','maricon','maricones','maricona','marica','maricas','bollera','bolleras','bujarra','travelo','zorra','zorras',
  'guarra','guarras','furcia','ramera','cabron','cabrona','cabrones','mongolo','mongola','mongolico','mongolica','sudaca','sudacas',
  'negrata','negratas','moromierda','malparido','malparida','suicidate','matate','nigger','niggers','nigga','faggot','faggots',
  'polla','pollas','porno','porn','conchatumadre','chingatumadre','fuck','fucks','fucked','fucker','fuckers','fucking','fuckyou',
  'motherfucker','shit','bullshit','bitch','bitches','cunt','cunts','whore','slut','sluts','asshole','assholes','dickhead',
  'pussy','retard','wanker','kys'];
// Frases que se tapan enteras, palabra a palabra: amenazas y odio que sueltos no dicen nada.
const PHRASES=['te voy a matar','os voy a matar','voy a matarte','voy a mataros','ojala te mueras','chupame la polla','comeme la polla',
  'kill yourself','i will kill you','i ll kill you','heil hitler','sieg heil','white power'].map(phrase=>phrase.split(' '));
// Solo en apodos y nombres de liga. NAMES = una de sus palabras; ALONE = solo si es el apodo entero, porque acompañadas
// son nombres o palabras corrientes (Moby Dick, «al rape»); INSIDE = también dentro de una palabra más larga.
const NAMES=['nazi','nazis','neonazi','supernazi','elnazi','kkk','fuhrer','gestapo','pornos','pornhub','pornstar','pene','penes','penis',
  'verga','vergas','vagina','clitoris','culo','culos','tetas','sexo','mamada','mamadas','mamon','mamona','pajero','pajera','violador',
  'pederasta','orgasmo','fag','fags','chink','spic','retarded','twat','wank','shitty','shithead','cocks','rapist','muerete','dildo',
  'boobs','tits','horny','pendejo','pendeja','pelotudo','pelotuda','culero','culera','chinga','chingada','chingar','chingas',
  'malnacido','bastard','putamadre','tuputamadre','putero','putisima','follar','follador','follame','1488'];
const ALONE=['rape','sex','ass','anal','cock','dick','semen'];
const INSIDE=['fuck','hitler','nigger','nigga','faggot','bitch','whore','pussy','mierda','gilipoll','maricon','subnormal','mongolic',
  'negrata','hijoputa','hijodeputa','hijadeputa','conchatumadre','conchadetumadre','chingatumadre','pedofil','pedophil','masturb',
  'blowjob','handjob','cumshot','cocksuck','killyourself','tevoyamatar','voyamatarte','heilhitler','siegheil','whitepower'];
// Cada letra puede alargarse (p+u+t+a+); una doble (ll, rr) tiene que seguir siendo al menos doble, para no tachar «bolera»,
// y una ele sola no vale por dos, para no tachar «Cullera».
const stretch=word=>word.replace(/(.)\1*/g,(run,letter)=>run.length>1?`${letter}{${run.length},}`:letter==='l'?'(?:l|l{3,})':letter+'+');
const any=words=>words.map(stretch).join('|'),exact=words=>new RegExp(`^(?:${any(words)})$`);
const BANNED=exact(WORDS),NAMED=exact([...WORDS,...NAMES]),LONE=exact(ALONE),WITHIN=new RegExp(any(INSIDE));
const LEET={0:'o',1:'i',3:'e',4:'a',5:'s',7:'t','@':'a',$:'s'};
const fold=token=>token.normalize('NFKD').toLowerCase().replace(/[\p{M}\p{Cf}]/gu,'').replace(/[013457@$]/g,sign=>LEET[sign]);
// Limpieza única de lo que leen otros (apodos, ligas, preguntas y chats): fuera los caracteres de control, los invisibles
// y los que cambian la dirección (U+202E pone del revés lo que viene detrás). Se quedan los que dibujan algo: las variantes
// de un carácter, la unión de los emojis compuestos, las banderas con etiquetas y las uniones de los alfabetos que las usan.
const JOINING=`[${['Arabic','Syriac','Nko','Mongolian','Devanagari','Bengali','Gurmukhi','Gujarati','Oriya','Tamil','Telugu','Kannada','Malayalam','Sinhala','Myanmar','Khmer']
  .map(script=>`\\p{Script_Extensions=${script}}`).join('')}]`;
const INVISIBLE=new RegExp('(\\u{1F3F4}[\\u{E0020}-\\u{E007E}]+\\u{E007F}|[\\uFE00-\\uFE0F\\u180B-\\u180D\\u180F\\u{E0100}-\\u{E01EF}]'+
  '|(?<=[\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\uFE0F])\\u200D(?=\\p{Extended_Pictographic})'+
  `|(?<=${JOINING})[\\u200C\\u200D](?=${JOINING}))`+
  '|[\\p{Cf}\\p{Default_Ignorable_Code_Point}\\p{Cs}\\u2800]','gu');
export const MARKUP=/[<>&"'`]/g;
// max se cuenta en caracteres (como la base de datos) y drop son los signos que además no admite quien llama. Si no queda
// nada que se vea, devuelve ''.
export function cleanText(value,max=Infinity,drop=null){
  if(typeof value!=='string')return '';
  const hide=text=>text.replace(INVISIBLE,(found,keep)=>keep||'');
  let text=hide(value);
  if(drop)text=text.replace(drop,'');
  text=text.replace(/(?!\s)\p{Cc}/gu,'').replace(/\s+/g,' ').trim();
  if(max<text.length)text=hide(Array.from(text).slice(0,max).join('')).trim(); // el corte no deja una unión suelta
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(text)?text:'';
}
const WORD=/[\p{L}\p{M}\p{N}\p{Cf}@$]+/gu,stars=text=>'*'.repeat(Array.from(text.replace(/\p{Cf}/gu,'')).length);
export function filterWords(text){
  if(typeof text!=='string')return '';
  const words=(text.match(WORD)||[]).map(fold),bad=words.map(word=>BANNED.test(word));
  for(const phrase of PHRASES)words.forEach((_,i)=>{if(phrase.every((word,j)=>words[i+j]===word))bad.fill(true,i,i+phrase.length)});
  let n=0;return text.replace(WORD,token=>bad[n++]?stars(token):token);
}
// Las formas en que se lee una palabra de un apodo: tal cual, con las cifras como letras, sin las cifras de los extremos
// (nazi88; las de en medio son letras: Anal1a) y cortada donde una minúscula pasa a mayúscula (SuperNazi).
const forms=word=>[word,word.replace(/^\p{N}+|\p{N}+$/gu,''),...word.split(/(?<=\p{Ll})(?=\p{Lu})/u)].filter(Boolean)
  .flatMap(part=>[fold(part),part.toLowerCase()]);
const rude=word=>forms(word).some(form=>NAMED.test(form)||WITHIN.test(form))||/^c+o+ñ+[oa]*s?$/.test(word.normalize('NFC').toLowerCase());
// Palabra a palabra, y además juntando las letras sueltas o de dos en dos (p u t a, n.a.z.i, fu_ck).
const NAMEWORD=/[\p{L}\p{M}\p{N}\p{Cf}@$]+/gu;
function rudeName(text){
  const words=text.match(NAMEWORD)||[],glued=[''];
  for(const word of words)if(Array.from(word).length<3)glued[glued.length-1]+=word;else glued.push('');
  return glued.some(run=>run&&rude(run))||words.length===1&&forms(words[0]).some(form=>LONE.test(form));
}
// En un apodo o un nombre de liga se tapa la palabra que no vale; si solo se lee juntando, se tapa entero.
function hideRude(name){
  const clean=name.replace(/[^\s]+/g,part=>(part.match(NAMEWORD)||[]).some(rude)?stars(part):part);
  return rudeName(clean)?stars(clean):clean;
}
// Los apodos y los nombres de liga pierden después caracteres (<, >, &, comillas) y se recortan a 16 o 24 letras: se
// miran también así, para que «pu<ta» o una palabra más larga cortada justo a tiempo no vuelvan a formar el insulto.
// Se mira solo el principio (NAME_MAX): buscar dentro de una palabra cuesta el cuadrado de su largo, y en /api/progreso caben 120.000 letras.
const NAME_MAX=2000;
// Un apodo sin mayúsculas, tildes, espacios ni letras de fantasía (la eñe se queda: «año» es otra palabra; las marcas
// de otros alfabetos, también). Tiene que dar lo mismo que report_same_name en la base de datos. Sirve para saber si dos son el mismo (lib/moderacion.mjs).
export const nameKey=name=>cleanText(typeof name==='string'?name.slice(0,NAME_MAX):'',Infinity,MARKUP).normalize('NFKD').toLowerCase().replace(/n\u0303/g,'ñ').replace(/ς/g,'σ').replace(/[\u0300-\u036f\u200b-\u200d\ufe00-\ufe0f\s]/g,'');
// ¿Es el mismo apodo tal como se guarda en un sitio que lo corta a max letras (24 en el lobby y en Amigos, 16 en casi todo lo demás)?
export function sameName(one,other,max=24){
  const [a,b]=[one,other].map(name=>nameKey(cleanText(name,max,MARKUP)));return !!a&&a===b;
}
export function filterName(text){
  const safe=filterWords(cleanText(typeof text==='string'?text.slice(0,NAME_MAX):text));let plain=cleanText(safe,Infinity,MARKUP),caught=false;
  for(const size of [Infinity,24,16]){const head=cleanText(plain,size),next=hideRude(filterWords(head));if(next!==head){plain=next;caught=true}}
  return caught?plain:safe;
}
