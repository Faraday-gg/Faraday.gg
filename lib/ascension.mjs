// Ascensión: puntos editoriales, reloj y progreso del lado del servidor.
// El navegador recibe la categoría al arrancar el reloj y solo las respuestas ya resueltas.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {madridDate} from '../content-engine.mjs';
import {createContinuations,AD_SECONDS} from './continuaciones.mjs';
import {de,idiomaActual,localeActual,marca,traducir} from './idioma.mjs';
import {fichaDe,inglésDe,nombreDe} from './juegos-idioma.mjs';
import {PALABRAS_INGLESAS,otroNúmero,sinArtículoInglés} from './ascension-ingles.mjs';

const t=de('srv-ascension'),m=marca('srv-ascension');

export const ASCENSION_ROUNDS=7;
export const ASCENSION_SECONDS=45;
// Lectura sin reloj antes de los 45 s, y margen para que llegue lo que el navegador envía justo al llegar a 0.
export const ASCENSION_READ_MS=3000;
export const ASCENSION_GRACE_MS=1500;
// Con menos gente que esta no se dice cuántos dieron tu respuesta: sería casi señalar a alguien.
export const ASCENSION_POPULAR_MIN=20;
const POPULAR_MEMORY_MS=60000;
export const ASCENSION_METRES=10;
export const ASCENSION_TIERS=[
  {id:'miss',name:m('Otro intento'),points:0},
  {id:'common',name:m('Conocida'),points:10},
  {id:'seen',name:m('Muy vista'),points:15},
  {id:'familiar',name:m('Ingeniosa'),points:30},
  {id:'rare',name:m('Rara'),points:60},
  {id:'deep',name:m('Extraordinaria'),points:85},
  {id:'summit',name:m('De cumbre'),points:100}
];
const allowedPoints=new Set(ASCENSION_TIERS.slice(1).map(tier=>tier.points));
const MILLION_TIER={id:'million',name:m('1 de un millón'),points:100};
const MILLION_BONUS_METRES=500;
const MAX_SCORE=ASCENSION_ROUNDS*100;
const hasMillion=category=>category.answers.some(answer=>answer.million===true);
const digest=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const copy=value=>JSON.parse(JSON.stringify(value));

// Tildes, mayúsculas, signos y espacios no hacen fallar una respuesta. Los demás nombres
// alternativos deben figurar en el banco: nunca se concede una rareza inferida por una IA.
export const ascensionNormalize=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'')
  .toLocaleLowerCase('es').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');

const indexes=new WeakMap();
function categoryIndex(category){
  if(indexes.has(category))return indexes.get(category);
  const index=new Map();
  for(const answer of category.answers)for(const alias of [answer.name,...answer.aliases]){
    const key=ascensionNormalize(alias),previous=index.get(key);
    if(previous&&previous.name!==answer.name)throw new Error(`Alias ambiguo en Ascensión: ${category.id}/${key}`);
    index.set(key,answer);
  }
  indexes.set(category,index);
  return index;
}

// Validar recorre miles de alias: un banco que ya salió de aquí se devuelve tal cual.
const validated=new WeakSet();
export function validateAscensionBank(raw){
  if(validated.has(raw))return raw;
  if(!raw||!Array.isArray(raw.categories)||raw.categories.length<ASCENSION_ROUNDS)throw new Error('Ascensión necesita al menos siete categorías');
  const ids=new Set();
  const categories=raw.categories.map(category=>{
    if(typeof category.id!=='string'||!/^[a-z0-9-]{1,80}$/.test(category.id)||ids.has(category.id))throw new Error('Categoría de Ascensión no válida o repetida');
    ids.add(category.id);
    if(typeof category.title!=='string'||category.title.length<5||!Array.isArray(category.answers)||!category.answers.length)throw new Error(`Categoría vacía de Ascensión: ${category.id}`);
    const sources=category.sources||category.source;
    if(!Array.isArray(sources)||!sources.length||sources.some(source=>!source.title||!/^https:\/\//.test(source.url||'')))throw new Error(`Faltan fuentes de Ascensión: ${category.id}`);
    const answers=category.answers.map(answer=>{
      if(typeof answer.name!=='string'||!ascensionNormalize(answer.name)||!allowedPoints.has(answer.points))throw new Error(`Respuesta de Ascensión no válida: ${category.id}`);
      if(answer.aliases!==undefined&&(!Array.isArray(answer.aliases)||answer.aliases.some(alias=>typeof alias!=='string'||!ascensionNormalize(alias))))throw new Error(`Alias de Ascensión no válido: ${category.id}`);
      if(answer.million!==undefined&&(answer.million!==true||answer.points!==MILLION_TIER.points))throw new Error(`Rareza extrema de Ascensión no válida: ${category.id}`);
      return {name:answer.name,aliases:[...new Set(answer.aliases||[])],points:answer.points,...(answer.million?{million:true}:{})};
    });
    if(new Set(answers.map(answer=>ascensionNormalize(answer.name))).size!==answers.length)throw new Error(`Respuesta repetida en Ascensión: ${category.id}`);
    const result={id:category.id,theme:typeof category.theme==='string'?category.theme:category.id,title:category.title,description:typeof category.description==='string'?category.description:'',sources:copy(sources),answers};
    if(category.audience!==undefined){
      if(!['familiar','discovery','challenge'].includes(category.audience))throw new Error('Dificultad editorial de Ascensión no válida');
      result.audience=category.audience;
    }
    if(category.connection===true)result.connection=true;
    if(category.open===true)result.open=true;
    if(Array.isArray(category.excludedGuesses))result.excludedGuesses=category.excludedGuesses.map(ascensionNormalize);
    categoryIndex(result);
    if(!answers.some(answer=>answer.points===100&&!answer.million))throw new Error(`Categoría de Ascensión sin respuesta de cumbre: ${category.id}`);
    if(answers.filter(answer=>answer.million).length>1)throw new Error(`Categoría de Ascensión con más de una respuesta extrema: ${category.id}`);
    return result;
  }).sort((a,b)=>a.id.localeCompare(b.id));
  const bank={version:String(raw.version||digest(categories).slice(0,16)),categories,protectedWords:raw.protectedWords||[]};
  validated.add(bank);return bank;
}

// La versión editorial, el día y el número de práctica fijan la selección para todos.
export function ascensionEdition(date,bank,game=0){
  return selectEdition(date,validateAscensionBank(bank),game);
}

const editorialSlots=['familiar','familiar','discovery','familiar','discovery','challenge','familiar'];
// Reserva temas para descubrimiento y reto antes de elegir las cuatro familiares.
const selectionOrder=['discovery','challenge','familiar'].flatMap(audience=>
  editorialSlots.flatMap((slot,i)=>slot===audience?[i]:[]));
const lastDiscovery=editorialSlots.lastIndexOf('discovery');
const scienceThemes=new Set(['ciencia','cuerpo','espacio','naturaleza']);

function orderedFor(bank,date,game,avoid=new Set()){
  return bank.categories.map(category=>({
    category,
    family:category.audience?digest(`${bank.version}/${date}/${game}/tema/${category.theme}`):'',
    rank:digest(`${bank.version}/${date}/${game}/${category.id}`)
  })).sort((a,b)=>Number(avoid.has(a.category.id))-Number(avoid.has(b.category.id))||
    a.family.localeCompare(b.family)||a.rank.localeCompare(b.rank)).map(({category})=>category);
}

function diverseEdition(ordered,requireBonus=false){
  const byAudience=new Map(['familiar','discovery','challenge'].map(audience=>
    [audience,ordered.filter(category=>category.audience===audience)]));
  const connections=byAudience.get('discovery').filter(category=>category.connection);
  const millionCategories=new Set(ordered.filter(hasMillion));
  const lastMillion=selectionOrder.findLastIndex(slot=>byAudience.get(editorialSlots[slot]).some(category=>millionCategories.has(category)));
  const themes=new Set(),selected=[];
  function choose(position,requireMillion,scienceCount=0,hasConnection=false,hasBonus=false){
    if(position===editorialSlots.length)return true;
    const slot=selectionOrder[position];
    // Reservamos el último descubrimiento para un cruce si aún no ha salido ninguno.
    const choices=slot===lastDiscovery&&!hasConnection&&connections.length
      ?connections:byAudience.get(editorialSlots[slot]);
    for(const category of choices){
      const offersBonus=millionCategories.has(category);
      if(requireMillion&&position===lastMillion&&!hasBonus&&!offersBonus)continue;
      const science=scienceThemes.has(category.theme)?1:0;
      if(themes.has(category.theme)||scienceCount+science>2)continue;
      selected[slot]=category;themes.add(category.theme);
      if(choose(position+1,requireMillion,scienceCount+science,hasConnection||category.connection,hasBonus||offersBonus))return true;
      themes.delete(category.theme);
    }
    return false;
  }
  if(lastMillion!==-1&&choose(0,true))return selected;
  return !requireBonus&&choose(0,false)?selected:null;
}

// Con bastantes abiertas manda la rotación: cada día salen las que más tiempo llevan sin salir y el azar solo desempata.
const OPEN_ENOUGH=20,OPEN_PLENTY=30,OPEN_THEMES=4,SHORT_LIST=20;
const openQuota=bank=>{
  const open=bank.categories.filter(category=>category.open);
  return open.length<OPEN_ENOUGH||new Set(open.map(category=>category.theme)).size<OPEN_THEMES?0:open.length<OPEN_PLENTY?4:5;
};
const dayStamp=day=>new Date(day*86400000).toISOString().slice(0,10);
const dayNumberOf=date=>Date.parse(date+'T00:00:00Z')/86400000;
// La rotación se reconstruye entera desde este día, así que sale igual en cualquier instancia y no se corta en semanas
// ni en meses. Un día se calcula en microsegundos y lo ya calculado se queda en memoria.
const ROTATION_START=dayNumberOf('2026-12-01'),ROTATION_SPAN=364;
// Huecos de las cerradas, por orden: el reto va al final y la partida empieza siempre con abiertas.
const closedSlots=[5,2,4,3,6,1,0];
const scramble=(seed,step)=>{let x=Math.imul(seed^Math.imul(step+1,0x9e3779b1),0x85ebca6b);x^=x>>>13;x=Math.imul(x,0xc2b2ae35);return (x^x>>>16)>>>0};

function rotationOf(bank){
  const quota=openQuota(bank);if(!quota)return null;
  const items=bank.categories.map((category,index)=>({index,category,open:!!category.open,theme:category.theme,science:scienceThemes.has(category.theme),
    million:hasMillion(category),short:category.answers.length<SHORT_LIST,challenge:category.audience==='challenge',connection:!!category.connection,
    seed:parseInt(digest(`${bank.version}/${category.id}`).slice(0,8),16)}));
  const kinds=[items.filter(item=>item.open),items.filter(item=>!item.open)];
  const someMillion=items.some(item=>item.million);
  // Las de un grupo, por antigüedad. Entre las que aún no han salido van antes las de un tema al que le quedan tantas
  // listas como días: si no, al final de la vuelta solo quedarían de ese tema.
  function queue(kind,last,step,count){
    const unseen=kind.filter(item=>last[item.index]<0),days=Math.ceil(unseen.length/Math.max(1,count)),left=new Map();
    for(const item of unseen)left.set(item.theme,(left.get(item.theme)||0)+1);
    return kind.map(item=>({item,last:last[item.index],urgent:last[item.index]<0&&left.get(item.theme)>=days-1?left.get(item.theme):0,luck:scramble(item.seed,step)}))
      .sort((a,b)=>a.last-b.last||b.urgent-a.urgent||a.luck-b.luck);
  }
  // Primera combinación válida en orden de antigüedad. steps acota la búsqueda cuando no hay ninguna.
  function search(queues,counts,rules){
    const chosen=[];let steps=3000;
    const pools=queues.map((list,i)=>list.filter(one=>one.last<0||one.last<=rules.before[i]).map(one=>one.item));
    if(pools.some((pool,i)=>pool.length<counts[i]))return null;
    const fits=item=>{
      const same=chosen.filter(one=>one.theme===item.theme).length;
      if(same>=(rules.themes||(rules.nature&&item.theme==='naturaleza'&&item.open?2:1)))return false;
      if(item.science&&chosen.filter(one=>one.science).length>=2)return false;
      if(rules.loose)return true;
      return !(item.short&&chosen.some(one=>one.short)||item.challenge&&chosen.some(one=>one.challenge)||item.connection&&chosen.some(one=>one.connection));
    };
    function choose(kind,from,taken){
      if(taken===counts[kind])return kind?!someMillion||rules.loose||chosen.some(item=>item.million):choose(1,0,0);
      for(let i=from;i<=pools[kind].length-(counts[kind]-taken);i++){
        if(--steps<0)return false;
        const item=pools[kind][i];if(!fits(item))continue;
        chosen.push(item);if(choose(kind,i+1,taken+1))return true;chosen.pop();
      }
      return false;
    }
    return choose(0,0,0)?chosen:null;
  }
  // Orden de la partida: las cerradas en sus huecos y ninguna junto a otra del mismo tema.
  function arrange(chosen,step){
    const closed=chosen.filter(item=>!item.open).sort((a,b)=>Number(b.challenge)-Number(a.challenge)||scramble(a.seed,step)-scramble(b.seed,step));
    const slots=closedSlots.slice(0,closed.length),free=editorialSlots.map((_,i)=>i).filter(i=>!slots.includes(i));
    let placed;
    for(let attempt=0;attempt<30;attempt++){
      placed=[];slots.forEach((slot,i)=>{placed[slot]=closed[(i+attempt)%closed.length]});
      if(attempt===0||!closed.some(item=>item.challenge))slots.forEach((slot,i)=>{placed[slot]=closed[i]});
      chosen.filter(item=>item.open).sort((a,b)=>scramble(a.seed,step+attempt*7919)-scramble(b.seed,step+attempt*7919)).forEach((item,i)=>{placed[free[i]]=item});
      if(placed.every((item,i)=>!i||item.theme!==placed[i-1].theme))break;
    }
    return placed;
  }
  function take(last,step,mark,ladder){
    for(const {counts,...rules} of ladder){
      const chosen=search(kinds.map((kind,i)=>queue(kind,last,step,counts[i])),counts,rules);
      if(chosen){for(const item of chosen)last[item.index]=mark;return arrange(chosen,step).map(item=>item.category)}
    }
    return null;
  }
  const rotation=[quota,ASCENSION_ROUNDS-quota],turns=kinds.map((kind,i)=>Math.floor(kind.length/rotation[i]));
  const daily=new Map(),practices=new Map();
  function dailyOf(day){
    const start=day>=ROTATION_START?ROTATION_START:ROTATION_START-Math.ceil((ROTATION_START-day)/ROTATION_SPAN)*ROTATION_SPAN;
    if(!daily.has(start))daily.set(start,{last:new Int32Array(items.length).fill(-1),editions:[]});
    const chain=daily.get(start);
    while(chain.editions.length<=day-start){
      const step=chain.editions.length,ladder=[];
      // Se cede por este orden: dos de naturaleza, y solo después volver a sacar una categoría algo antes.
      for(let gap=turns[0];gap>0;gap--){
        const before=[step-gap,step-Math.max(1,Math.floor(turns[1]*(gap===turns[0]?.75:gap/turns[0]/2)))];
        ladder.push({counts:rotation,before},{counts:rotation,before,nature:true});
      }
      ladder.push({counts:rotation,before:[step,step],loose:true,themes:2});
      chain.editions.push(take(chain.last,start+step,step,ladder));
    }
    return chain.editions[day-start];
  }
  // Las prácticas de un día gastan el banco entero, empezando por lo que no es la diaria, antes de repetir nada.
  function practiceOf(day,game){
    const today=dailyOf(day);if(!today)return null;
    if(!practices.has(day)){
      if(practices.size>=4)practices.delete(practices.keys().next().value);
      const last=new Int32Array(items.length).fill(-1);
      for(const item of items)if(today.includes(item.category))last[item.index]=0;
      practices.set(day,{last,editions:[today]});
    }
    const chain=practices.get(day);
    while(chain.editions.length<=game){
      const step=chain.editions.length,ladder=[],unused=[-1,-1];
      const counts=Array.from({length:quota+1},(_,i)=>[quota-i,ASCENSION_ROUNDS-quota+i]);
      for(const nature of [false,true])ladder.push({counts:rotation,before:unused,nature});
      for(const one of counts.slice(1))ladder.push({counts:one,before:unused,nature:true});
      for(const one of counts)ladder.push({counts:one,before:unused,loose:true,themes:2});
      for(let gap=turns[0];gap>=0;gap--)ladder.push({counts:rotation,before:[step-gap,step-gap],nature:true});
      ladder.push({counts:rotation,before:[step,step],loose:true,themes:2});
      chain.editions.push(take(chain.last,day*1009+step,step,ladder));
    }
    return chain.editions[game];
  }
  return (day,game)=>game?practiceOf(day,game):dailyOf(day);
}

function practiceEdition(bank,date,game,avoid){
  const ordered=orderedFor(bank,date,game,avoid);
  const fresh=ordered.filter(category=>!avoid.has(category.id));
  return diverseEdition(fresh,ordered.some(hasMillion))||diverseEdition(ordered);
}

// Lo ya elegido se guarda por banco (cada versión es otro objeto), día y partida.
const memories=new WeakMap();
function selectEdition(date,bank,game){
  let memory=memories.get(bank);if(!memory)memories.set(bank,memory={rotation:rotationOf(bank),editions:new Map()});
  const key=date+'/'+game;
  if(!memory.editions.has(key)){
    if(memory.editions.size>=200)memory.editions.delete(memory.editions.keys().next().value);
    memory.editions.set(key,memory.rotation?.(dayNumberOf(date),game)||steadyEdition(date,bank,game));
  }
  return [...memory.editions.get(key)];
}

// Sin bastantes abiertas: siete huecos por dificultad y variedad dentro de cada semana.
function steadyEdition(date,bank,game){
  if(bank.categories.some(category=>category.audience)){
    if(game){
      const avoid=new Set(selectEdition(date,bank,0).map(category=>category.id));
      if(game>1)for(const category of practiceEdition(bank,date,game-1,avoid)||[])avoid.add(category.id);
      const practice=practiceEdition(bank,date,game,avoid);
      if(practice)return practice;
    }else{
      // Semanas fijas para poder reconstruir la rotación en cualquier instancia.
      const dayNumber=dayNumberOf(date);
      const start=dayNumber-((dayNumber%7)+7)%7;
      let selected;const recent=[];
      for(let day=start;day<=dayNumber;day++){
        selected=diverseEdition(orderedFor(bank,dayStamp(day),0,new Set(recent.flat())));
        if(!selected)break;
        recent.push(selected.map(category=>category.id));
        if(recent.length>2)recent.shift();
      }
      if(selected)return selected;
    }
  }
  const ordered=orderedFor(bank,date,game);
  const picked=[],themes=new Map();
  for(const category of ordered){
    if((themes.get(category.theme)||0)>=2)continue;
    picked.push(category);themes.set(category.theme,(themes.get(category.theme)||0)+1);
    if(picked.length===ASCENSION_ROUNDS)return picked;
  }
  // Bancos pequeños de pruebas o ediciones antiguas pueden tener menos de cuatro temas.
  return [...picked,...ordered.filter(category=>!picked.includes(category))].slice(0,ASCENSION_ROUNDS);
}

const flexibleKey=key=>key.replace(/^(?:el|la|los|las|un|una|unos|unas) /,'').replace(/ /g,'');
const numberTokens=key=>(key.match(/\p{N}+/gu)||[]).join(',');

function typoDistance(a,b,limit){
  if(Math.abs(a.length-b.length)>limit)return Infinity;
  let previous=Array.from({length:b.length+1},(_,i)=>i),beforePrevious;
  for(let i=1;i<=a.length;i++){
    const current=[i];
    for(let j=1;j<=b.length;j++){
      current[j]=Math.min(current[j-1]+1,previous[j]+1,previous[j-1]+Number(a[i-1]!==b[j-1]));
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]){
        current[j]=Math.min(current[j],beforePrevious[j-2]+1);
      }
    }
    beforePrevious=previous;
    previous=current;
  }
  return previous[b.length];
}

function spellingBudget(a,b){
  const shorter=Math.min(a.length,b.length),longer=Math.max(a.length,b.length);
  // En cuatro letras solo permitimos un intercambio adyacente: COOC → COCO.
  if(shorter===4&&longer===4&&[...a].sort().join('')===[...b].sort().join(''))return 1;
  if(longer>=10&&shorter>=8)return 2;
  return longer>=5&&shorter>=4?1:0;
}

// Todas las palabras del banco. Lo que ya es una palabra («águila») no es una errata de otra («anguila»).
// Depende del idioma de la petición: se pide al ir a comparar, no al arrancar. En inglés cuentan las de los dos idiomas.
const wordLists=new WeakMap();
export function ascensionWords(bank){
  const language=idiomaActual();
  if(!wordLists.has(bank))wordLists.set(bank,{});
  return wordLists.get(bank)[language]??=language==='en'?englishWords(bank):spanishWords(bank);
}
function englishWords(bank){
  const words=new Set(spanishWords(bank));
  const add=key=>{words.add(sinArtículoInglés(key));for(const form of otroNúmero(key))words.add(sinArtículoInglés(form))};
  PALABRAS_INGLESAS.forEach(add);
  for(const category of bank.categories)for(const {name,aliases} of inglésDe(category)?.nombres.values()||[])for(const text of [name,...aliases])add(englishKey(text));
  return words;
}
function spanishWords(bank){
  const words=new Set((bank.protectedWords||[]).map(word=>flexibleKey(ascensionNormalize(word))));
  for(const category of bank.categories)for(const answer of category.answers){
    for(const alias of [answer.name,...answer.aliases])words.add(flexibleKey(ascensionNormalize(alias)));
  }
  return words;
}

const englishKey=value=>ascensionNormalize(String(value??'').replace(/&/g,' and '));
// Jugando en inglés se mira primero lo inglés (nombres y alias, sin artículo y en singular o plural) y luego todo lo que vale en español:
// quien escribe «pants» quiere decir Trousers, aunque «pants» sea también un alias español del chándal. Una forma inglesa que sirva para
// dos respuestas no rompe nada: se la queda la primera, y lo escrito en el banco va antes que un plural deducido.
const englishIndexes=new WeakMap();
function englishIndex(category,en){
  const kept=englishIndexes.get(category);if(kept?.en===en)return kept;
  const exact=new Map(),loose=new Map(),derived=[],put=(map,key,one)=>{if(key&&!map.has(key))map.set(key,one)};
  for(const answer of category.answers){
    const own=en.nombres.get(answer.name);if(!own)continue;
    for(const text of [own.name,...own.aliases]){
      const key=englishKey(text),one={answer,text,words:key.split(' ').length};
      put(exact,key,one);put(loose,sinArtículoInglés(key),one);
      for(const form of otroNúmero(key))derived.push([sinArtículoInglés(form),one]);
    }
  }
  for(const [key,one] of derived)put(loose,key,one);
  for(const [key,one] of loose)loose.set(key,{...one,digits:numberTokens(key)});
  const index={en,exact,loose,excluded:new Set(en.excluidas.map(guess=>sinArtículoInglés(englishKey(guess)))),
    excludedForms:new Set(en.excluidas.flatMap(guess=>otroNúmero(englishKey(guess)).map(sinArtículoInglés)))};
  englishIndexes.set(category,index);return index;
}
function englishAnswer(category,en,value,words){
  const key=englishKey(value),input=sinArtículoInglés(key),{exact,loose,excluded,excludedForms}=englishIndex(category,en);
  if(exact.has(key))return {answer:exact.get(key).answer};
  if(excluded.has(input))return {answer:null};
  if(loose.has(input))return {answer:loose.get(input).answer};
  // Lo que en español está bien escrito gana a lo que en inglés solo se parece.
  const spanish=spanishAnswer(category,value,words),flexible=flexibleKey(ascensionNormalize(value));
  if(spanish.answer&&!spanish.corrected)return spanish;
  if(!input||excludedForms.has(input)||category.excludedGuesses?.some(guess=>flexibleKey(guess)===flexible))return {answer:null};
  let best=Infinity;const closest=new Map(),digits=numberTokens(input);
  for(const [candidate,one] of loose){
    if(one.digits!==digits)continue;
    const limit=spellingBudget(input,candidate),distance=limit?typoDistance(input,candidate,limit):Infinity;
    if(distance>limit||distance>best)continue;
    if(distance<best){best=distance;closest.clear()}
    if(!closest.has(one.answer))closest.set(one.answer,one);
  }
  if(!closest.size)return spanish;
  if(closest.size>1)return {answer:null};
  const [{answer,text,words:length}]=closest.values(),clear=best===1||key.split(' ').length===length;
  return clear&&!words?.has(input)?{answer,corrected:true}:{answer:null,doubt:answer,suggest:text};
}

// `corrected`: había una errata y está clara. `doubt`: se parece, pero puede ser otra cosa; se propone `suggest` y decide el jugador.
// Sigue el idioma de la petición. La respuesta es siempre la del banco, con su nombre en español.
export function ascensionAnswer(category,value,words=null){
  const en=inglésDe(category);
  return en?englishAnswer(category,en,value,words):spanishAnswer(category,value,words);
}
function spanishAnswer(category,value,words){
  const key=ascensionNormalize(value),index=categoryIndex(category),exact=index.get(key);
  if(exact)return {answer:exact};
  const input=flexibleKey(key);
  if(!input||category.excludedGuesses?.some(guess=>flexibleKey(guess)===input))return {answer:null};
  const digits=numberTokens(input);
  let best=Infinity;
  const closest=new Map();
  for(const [alias,answer] of index){
    const candidate=flexibleKey(alias);
    if(numberTokens(candidate)!==digits)continue;
    const limit=spellingBudget(input,candidate);
    const distance=input===candidate?0:limit?typoDistance(input,candidate,limit):Infinity;
    if(!Number.isFinite(distance)||distance>limit||distance>best)continue;
    if(distance<best){best=distance;closest.clear()}
    if(!closest.has(answer))closest.set(answer,alias);
  }
  if(closest.size!==1)return {answer:null};
  const [[answer,alias]]=closest;
  if(best===0)return {answer};
  // Con dos letras cambiadas, además, las mismas palabras: «queso vegano» no es «queso de mano».
  const clear=best===1||key.split(' ').length===alias.split(' ').length;
  return clear&&!words?.has(input)?{answer,corrected:true}
    :{answer:null,doubt:answer,suggest:[answer.name,...answer.aliases].find(one=>ascensionNormalize(one)===alias)};
}

// El orden es fijo por categoría. Calcularlo una vez evita repetir miles de hashes en cada consulta del duelo.
const exampleOrders=new WeakMap();
export function ascensionExamples(category){
  if(!exampleOrders.has(category)){
    const sorted=category.answers.filter(answer=>!answer.million).map(answer=>({answer,key:digest(`${category.id}/${answer.name}`)}))
      .sort((a,b)=>a.key.localeCompare(b.key)).map(one=>one.answer);
    exampleOrders.set(category,sorted);
  }
  return exampleOrders.get(category);
}
function discoveries(category,accepted){
  const candidates=ascensionExamples(category).filter(answer=>answer.name!==accepted?.name);
  const selected=[];
  // Una muestra de cada nivel disponible, sin aliases ni el catálogo de la categoría.
  for(const tier of ASCENSION_TIERS.slice(1)){
    const sample=candidates.find(answer=>answer.points===tier.points);
    if(sample)selected.push(sample);
  }
  for(const answer of candidates){if(selected.length>=5)break;if(!selected.includes(answer))selected.push(answer)}
  return selected.map(({name,points})=>({name,points}));
}

// Racha: días seguidos con la diaria terminada. Si hoy aún no lo está, la de ahora cuenta hasta ayer.
export function ascensionStreak(days,today){
  const number=day=>Date.parse(day+'T00:00:00Z')/86400000,done=[...new Set(days.map(number))].sort((a,b)=>a-b),now=number(today);
  let best=0,run=0,last=null,current=0;
  for(const day of done){
    run=last!==null&&day===last+1?run+1:1;last=day;best=Math.max(best,run);
    if(day===now||day===now-1)current=run;
  }
  return {current,best,today:done.includes(now)};
}

export function createAscension({store,bank,now=Date.now,scope='publico',log=()=>{},planOf=async()=>({plus:false})}){
  const editorial=validateAscensionBank(bank||JSON.parse(fs.readFileSync(new URL('../content/ascension.json',import.meta.url),'utf8')));
  const byId=new Map(editorial.categories.map(category=>[category.id,category]));
  const totalAnswers=editorial.categories.reduce((sum,category)=>sum+category.answers.length,0);
  const fail=(status,error,code)=>({status,body:{error,...(code?{code}:{})}});
  const tierOf=points=>ASCENSION_TIERS.find(tier=>tier.points===points)||ASCENSION_TIERS[0];
  const scoreOf=state=>state.results.reduce((sum,result)=>sum+result.points,0);
  const heightOf=state=>state.results.reduce((sum,result)=>sum+result.height,0);
  function initial(day,player,game,time){
    const prompts=selectEdition(day,editorial,game),edition=digest({day,game,version:editorial.version,prompts}).slice(0,24);
    return {scope,day,player_hash:player,game,version:0,edition,score:0,finished_at:null,
      state:{v:2,bankVersion:editorial.version,edition,ids:prompts.map(category=>category.id),round:0,phase:'ready',startedAt:null,deadline:null,results:[],createdAt:time,finishedAt:null}};
  }
  // Las siete categorías de una partida. La fila guarda solo sus ids; las de antes (v:1) llevan la copia entera y mandan.
  // Si una ya no está en el banco, ocupa su sitio otra que solo depende de la edición: la misma para todos.
  function promptsOf(row){
    const {prompts,ids=[]}=row.state;if(Array.isArray(prompts))return prompts;
    const chosen=ids.map(id=>byId.get(id)||null);
    ids.forEach((id,round)=>{
      if(chosen[round])return;
      const used=new Set(chosen.filter(Boolean).map(category=>category.id)),themes=new Set(chosen.filter(Boolean).map(category=>category.theme));
      chosen[round]=editorial.categories.filter(category=>!used.has(category.id)).map(category=>({category,
        order:Number(themes.has(category.theme))*2+Number((category.audience||'familiar')!==editorialSlots[round]),rank:digest(`${row.edition}/${round}/${category.id}`)}))
        .sort((a,b)=>a.order-b.order||a.rank.localeCompare(b.rank))[0].category;
    });
    return chosen;
  }
  // La pregunta abierta ha desaparecido del banco con el reloj en marcha: esa ronda vuelve a empezar con la nueva.
  const orphan=state=>state.phase==='question'&&!state.prompts&&!byId.has(state.ids[state.round]);
  const reopened=row=>updated(row,{...row.state,phase:'ready',startedAt:null,deadline:null});
  const expired=(state,time)=>state.phase==='question'&&time>state.deadline+ASCENSION_GRACE_MS;
  // Lo que se resolvió con una categoría retirada se enseña con lo que guardó su resultado.
  function playedCategory(row,round){
    const {prompts,ids,results}=row.state,result=results.find(one=>one.round===round);
    if(prompts||!result||byId.has(ids[round]))return promptsOf(row)[round];
    return {id:result.category,theme:'',title:result.title,description:'',sources:result.sources||[],
      answers:[...(result.answer?[{name:result.answer,points:result.points,...(result.bonusHeight?{million:true}:{})}]:[]),...(result.discoveries||[])]};
  }
  // Cuántas personas dieron cada respuesta en la diaria. Se relee como mucho cada minuto por edición y no sale de aquí:
  // al jugador solo le llegan los números de sus propias respuestas, sin contarse a sí mismo.
  const memory=new Map(),answerKey=(round,{category,answer})=>JSON.stringify([round,category,answer]);
  function crowd(day,edition){
    const key=day+'/'+edition,time=now(),kept=memory.get(key);
    if(kept&&time-kept.at<POPULAR_MEMORY_MS)return kept.data;
    for(const [other,one] of memory)if(time-one.at>=POPULAR_MEMORY_MS)memory.delete(other);
    const data=store.answers(scope,day,edition).then(rows=>{
      const counts=new Map(),players=new Set();
      for(const row of rows){
        if(!row.answers.some(one=>one.category))continue; // Cuenta borrada: queda la nota, no las respuestas.
        players.add(row.player);
        row.answers.forEach((one,round)=>{if(one.answer){const id=answerKey(round,one);counts.set(id,(counts.get(id)||0)+1)}});
      }
      return {counts,players};
    });
    memory.set(key,{at:time,data});
    data.catch(()=>{if(memory.get(key)?.data===data)memory.delete(key)});
    return data;
  }
  async function popularOf(row,finished){
    if(row.game!==0||finished<ASCENSION_POPULAR_MIN)return null;
    try{
      const {counts,players}=await crowd(row.day,row.edition),mine=players.has(row.player_hash),total=players.size+(mine?0:1);
      if(total<ASCENSION_POPULAR_MIN)return null;
      return {total,rounds:row.state.results.map(result=>result.answer?Math.max(0,(counts.get(answerKey(result.round,result))||0)-(mine?1:0)):0)};
    }catch(error){log('Ascensión, respuestas repetidas:',error?.message||error);return null} // Es un adorno: el final se ve igual.
  }
  function updated(row,state){
    return {...row,version:row.version+1,state,score:scoreOf(state),finished_at:state.finishedAt===null?null:new Date(state.finishedAt).toISOString()};
  }
  async function ensureDaily(day,player,time){
    const row=await store.get(scope,day,player,0);if(row)return row;
    const candidate=initial(day,player,0,time);
    if(await store.put(candidate,null))return candidate;
    return store.get(scope,day,player,0);
  }
  // El servicio común guarda sus recibos en el JSON privado existente de Ascensión.
  // Así conserva sus recibos junto a la partida y no depende del almacén general.
  const ads=createContinuations({scope,now,planOf,store:{
    async get(_scope,day,player,key){
      if(key!=='ad:ascension')throw Object.assign(new Error(t('Modalidad de anuncio no válida.')),{status:400});
      const row=await ensureDaily(day,player,now());
      return {state:copy(row.state.continuationAds||{grants:[],pending:null}),version:row.version};
    },
    async put(_scope,day,player,key,value,version){
      if(key!=='ad:ascension')throw Object.assign(new Error(t('Modalidad de anuncio no válida.')),{status:400});
      const row=await store.get(scope,day,player,0);
      if(!row||row.version!==version)return false;
      return store.put(updated(row,{...row.state,continuationAds:copy(value)}),version);
    },
    async list(){return []}
  }});
  function settle(row,answer,reason,time,{corrected=false,guess=''}={}){
    const state=copy(row.state),category=promptsOf(row)[state.round],points=answer?.points||0;
    const bonusHeight=answer?.million?MILLION_BONUS_METRES:0;
    const height=points*ASCENSION_METRES+bonusHeight;
    const result={round:state.round,category:category.id,title:category.title,answer:answer?.name||null,points,tier:bonusHeight?MILLION_TIER:tierOf(points),
      ...(corrected?{corrected:true}:{}),...(guess?{guess}:{}),...(bonusHeight?{bonusHeight}:{}),height,totalHeight:heightOf(state)+height,reason,sources:category.sources,discoveries:discoveries(category,answer),acceptedAt:time};
    state.results.push(result);state.phase='result';
    if(state.results.length===ASCENSION_ROUNDS)state.finishedAt=time;
    return updated(row,state);
  }
  // Lo guardado está en español: aquí se pone en el idioma de quien mira.
  function shown(result){
    if(idiomaActual()==='es')return result;
    const category={id:result.category,title:result.title,description:'',sources:result.sources},{title,sources}=fichaDe(category);
    return {...result,title,sources,answer:nombreDe(category,result.answer),tier:{...result.tier,name:traducir('srv-ascension',result.tier?.name)},
      discoveries:(result.discoveries||[]).map(one=>({...one,name:nombreDe(category,one.name)}))};
  }
  async function view(row,time,extra={}){
    const state=row.state,category=playedCategory(row,state.round),sheet=fichaDe(category),finished=state.phase==='finished';
    let ranking=null;
    if(row.game===0&&state.results.length===ASCENSION_ROUNDS){
      const scores=await store.scores(scope,row.day,row.edition);
      if(scores.length){
        const below=scores.filter(score=>score<row.score).length,above=scores.filter(score=>score>row.score).length;
        const peers=[...scores],ownIndex=peers.indexOf(row.score);
        if(ownIndex>=0)peers.splice(ownIndex,1);
        const bins=Array(14).fill(0);
        for(const score of peers)bins[Math.min(13,Math.max(0,Math.floor(score/50)))]++;
        const mean=peers.length?peers.reduce((sum,score)=>sum+score,0)/peers.length:0;
        const deviation=peers.length?Math.sqrt(peers.reduce((sum,score)=>sum+(score-mean)**2,0)/peers.length):0;
        ranking={total:scores.length,others:peers.length,position:above+1,tied:scores.filter(score=>score===row.score).length,
          percentile:peers.length?Math.round(below/peers.length*100):null,bins,top:[...scores].sort((a,b)=>b-a).slice(0,10),
          normal:peers.length>=2&&deviation>0?{mean,deviation}:null};
      }
    }
    const end={};
    if(finished){
      try{end.streak=ascensionStreak(await store.days(scope,row.player_hash),row.day)}
      catch(error){log('Ascensión, racha:',error?.message||error);end.streak=null}
      end.popular=await popularOf(row,ranking?.total||0);
    }
    return {date:row.day,game:row.game,edition:row.edition,bankVersion:state.bankVersion,round:state.round,rounds:ASCENSION_ROUNDS,
      seconds:ASCENSION_SECONDS,metresPerPoint:ASCENSION_METRES,phase:state.phase,now:now(),startedAt:state.startedAt,opensAt:state.deadline===null?null:state.deadline-ASCENSION_SECONDS*1000,deadline:state.deadline,
      current:['question','result'].includes(state.phase)?{id:category.id,theme:category.theme,title:sheet.title,description:sheet.description,count:category.answers.length}:null,
      results:copy(state.results).map(shown),score:row.score,height:heightOf(state),maxScore:MAX_SCORE,
      maxHeight:MAX_SCORE*ASCENSION_METRES+promptsOf(row).filter((one,round)=>hasMillion(one)||state.results[round]?.bonusHeight).length*MILLION_BONUS_METRES,
      bank:{version:state.bankVersion,categories:editorial.categories.length,answers:totalAnswers},catalog:{categories:editorial.categories.length,answers:totalAnswers},ranking,...end,...extra};
  }
  const handle=async function handle(player,data={},signedIn=false){
    if(!player||typeof player!=='string')return fail(400,t('Jugador no válido'));
    if(!data||typeof data!=='object'||Array.isArray(data))return fail(400,t('Solicitud no válida'));
    const action=data.action,game=data.game??0;
    if(!['estado','empezar','responder','siguiente','preparar-practica','practica','lista'].includes(action))return fail(400,t('Acción no válida'));
    if(!Number.isSafeInteger(game)||game<0||game>100000)return fail(400,t('Partida no válida'));
    const time=now(),day=madridDate(new Date(time));
    if((action!=='estado'&&data.date!==day)||(data.date!==undefined&&data.date!==day))return fail(409,t('Ha empezado una edición nueva. Abre la partida de hoy.'),'edition');
    if(['empezar','responder','siguiente','lista'].includes(action)&&(!Number.isInteger(data.round)||data.round<0||data.round>=ASCENSION_ROUNDS))return fail(400,t('Ronda no válida'));
    // El envío del final del tiempo siempre cierra la ronda: no se rechaza por la forma del texto.
    const final=action==='responder'&&data.final===true;
    if(final)data={...data,answer:String(data.answer??'').replace(/[\u0000-\u001f]+/g,' ').slice(0,160)};
    if(action==='responder'&&(typeof data.answer!=='string'||data.answer.length>160||/[\u0000-\u001f]/.test(data.answer)))return fail(400,t('Escribe una respuesta de hasta 160 caracteres.'));
    try{
      if(action==='lista'){
        const row=await store.get(scope,day,player,game);
        if(!row||row.state.results.length<ASCENSION_ROUNDS)return fail(409,t('Completa las siete preguntas para ver las listas.'),'daily');
        const category=playedCategory(row,data.round),{title,description,sources}=fichaDe(category);
        return {status:200,body:{round:data.round,title,description,sources:copy(sources),answers:category.answers
          .map(({name,points,million})=>({name:nombreDe(category,name),points,...(million?{million:true}:{})}))
          .sort((a,b)=>Number(!!b.million)-Number(!!a.million)||b.points-a.points||a.name.localeCompare(b.name,localeActual()))}};
      }
      const plus=Boolean(signedIn&&(await planOf(player)).plus);
      async function viewWithAccess(row,time,extra={}){
        let resume=false,fromGame=row.game,seconds=AD_SECONDS.first;
        if(row.state.results.length===ASCENSION_ROUNDS){
          const latest=await store.latest(scope,day,player);
          fromGame=Math.max(row.game,latest);
          if(latest>row.game){const active=await store.get(scope,day,player,latest);resume=!!active&&active.state.results.length<ASCENSION_ROUNDS}
          seconds=(await ads.status(player,'ascension',signedIn)).seconds;
        }
        return view(row,time,{...extra,continuation:{plus,resume,fromGame,requiresAd:!plus&&!resume,adSeconds:seconds,simulated:true}});
      }
      const ok=async(row,time,extra)=>({status:200,body:await viewWithAccess(row,time,extra)});
      const daily=await ensureDaily(day,player,time);
      if(!daily)return fail(503,t('No se pudo recuperar la partida. Inténtalo otra vez.'));
      if(action==='practica'||action==='preparar-practica'){
        if(daily.state.results.length<ASCENSION_ROUNDS)return fail(409,t('Completa la ascensión diaria antes de practicar.'),'daily');
        for(let attempt=0;attempt<8;attempt++){
          const latest=Math.max(0,await store.latest(scope,day,player));
          if(game>latest)return fail(409,t('Recupera tu última partida antes de continuar.'),'game');
          const previous=await store.get(scope,day,player,latest);
          if(!previous)return fail(503,t('No se pudo recuperar la partida.'));
          if(orphan(previous.state)){await store.put(reopened(previous),previous.version);continue}
          if(expired(previous.state,time)){
            await store.put(settle(previous,null,'timeout',previous.state.deadline),previous.version);
            continue;
          }
          if(game<latest||previous.state.results.length<ASCENSION_ROUNDS)return ok(previous,time);
          if(!plus){
            const purpose='ascension:'+(latest+1);
            const ticket=await ads.available(player,'ascension',purpose);
            if(action==='preparar-practica'){
              const offer=ticket?{...await ads.status(player,'ascension',signedIn),ticket,watch:false}:await ads.prepare(player,'ascension',signedIn);
              return ok(previous,time,{...offer,activate:true});
            }
            if(!data.ticket&&!ticket)return fail(409,t('Completa el anuncio de prueba para abrir otra ascensión.'),'ad');
            await ads.consume(player,'ascension',data.ticket||ticket,purpose);
          }
          const next=initial(day,player,latest+1,time);
          if(await store.put(next,null))return ok(next,time);
        }
        return fail(409,t('La partida está cambiando en otra pestaña. Vuelve a abrirla.'),'conflict');
      }
      for(let attempt=0;attempt<8;attempt++){
        const row=await store.get(scope,day,player,game);
        if(!row)return fail(404,t('Esta partida no existe. Empieza desde la ascensión diaria.'),'game');
        const state=row.state;
        // La caducidad se resuelve en la siguiente petición, sin temporizadores en memoria:
        // funciona también al cerrar la pestaña y entre instancias de Vercel.
        if(orphan(state)){
          const next=reopened(row);
          if(!await store.put(next,row.version))continue;
          if(action==='responder')return {status:409,body:{...await viewWithAccess(next,time),error:t('Esta pregunta se ha retirado. Tienes otra en su lugar.'),code:'round'}};
          continue;
        }
        if(expired(state,time)){
          // Lo que llega tarde no puntúa, pero se apunta para que se vea que no se perdió.
          const guess=action==='responder'&&data.round===state.round?data.answer.trim():'';
          await store.put(settle(row,null,'timeout',state.deadline,{guess}),row.version);
          continue;
        }
        if(action==='estado')return ok(row,time);
        if(data.round!==state.round){
          if(action==='responder'&&state.results.some(result=>result.round===data.round))return ok(row,time,{repeated:true});
          return {status:409,body:{...await viewWithAccess(row,time),error:t('La ronda ya cambió. Recupera la partida actual.'),code:'round'}};
        }
        if(action==='empezar'){
          if(state.phase!=='ready')return ok(row,time,{repeated:true});
          // Se fija la categoría que se va a jugar: si era la sustituta de una retirada, ya no puede cambiar.
          const next=updated(row,{...state,...(state.ids?{ids:state.ids.map((id,round)=>round===state.round?promptsOf(row)[round].id:id)}:{}),
            phase:'question',startedAt:time,deadline:time+ASCENSION_READ_MS+ASCENSION_SECONDS*1000});
          if(await store.put(next,row.version))return ok(next,time);
          continue;
        }
        if(action==='responder'){
          if(state.phase==='result'||state.phase==='finished')return ok(row,time,{repeated:true});
          if(state.phase!=='question')return fail(409,t('Empieza la ronda antes de responder.'),'start');
          const guess=data.answer.trim(),found=guess?ascensionAnswer(promptsOf(row)[state.round],guess,ascensionWords(editorial)):{answer:null};
          if(!final&&found.suggest)return {status:422,body:{...await viewWithAccess(row,time),error:t`¿Querías decir «${found.suggest}»?`,suggest:found.suggest,code:'suggest'}};
          if(!final&&guess&&!found.answer)return {status:422,body:{...await viewWithAccess(row,time),error:t('No encontramos una coincidencia clara. Prueba otra mientras quede tiempo.'),code:'unknown'}};
          const next=settle(row,found.answer,found.answer?'accepted':final?'timeout':'pass',time,{corrected:found.corrected,guess:found.answer?'':guess});
          if(await store.put(next,row.version))return ok(next,time);
          continue;
        }
        if(action==='siguiente'){
          if(state.phase==='finished'||state.phase==='ready')return ok(row,time,{repeated:true});
          if(state.phase!=='result')return fail(409,t('Responde o espera a que termine el tiempo.'),'answer');
          const last=state.round===ASCENSION_ROUNDS-1;
          const next=updated(row,{...state,round:last?state.round:state.round+1,phase:last?'finished':'ready',startedAt:null,deadline:null});
          if(await store.put(next,row.version))return ok(next,time);
        }
      }
      return fail(409,t('La partida está cambiando en otra pestaña. Vuelve a abrirla.'),'conflict');
    }catch(error){
      if(error.status)return fail(error.status,error.message,'ad');
      log('Ascensión:',error?.message||error);
      return fail(503,t('Ascensión no está disponible ahora mismo. Inténtalo de nuevo en unos minutos.'),'unavailable');
    }
  };
  handle.continuation=async(player,data,signedIn=false)=>{
    if(data.mode!=='ascension'||!['estado','preparar','completar','cancelar'].includes(data.action))throw Object.assign(new Error(t('Acción de anuncio no válida.')),{status:400});
    const day=madridDate(new Date(now())),daily=await ensureDaily(day,player,now());
    if(daily.state.results.length<ASCENSION_ROUNDS)throw Object.assign(new Error(t('Completa la ascensión diaria antes de practicar.')),{status:409});
    if(data.action==='preparar'){
      const latest=await store.latest(scope,day,player);
      const result=await handle(player,{action:'preparar-practica',date:data.date||day,game:latest},signedIn);
      if(result.status!==200)throw Object.assign(new Error(result.body.error),{status:result.status});
      return result.body;
    }
    const result=await ads.handle(player,data,signedIn);
    if(data.action==='estado'){
      const latest=await store.latest(scope,day,player),active=latest>0?await store.get(scope,day,player,latest):null;
      if(active&&active.state.results.length<ASCENSION_ROUNDS)return {...result,id:String(latest),ready:true};
    }
    return result;
  };
  return handle;
}
