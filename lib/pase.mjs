// Pase de batalla de misiones (decisión 0133). Una temporada con 30 niveles y dos pistas de premios (la gratuita y la
// prémium, que va incluida en Plus), movida por las misiones: no hay un contador de experiencia aparte, el pase sube
// al recoger misiones. Aquí solo hay reglas y cuentas sobre `stats.pass` (player_progress.stats); lib/comunidad.mjs las
// guarda y reparte los premios, y dist/pase.js pinta lo que devuelve `passView`. No hay copia en el navegador.
//
// De dónde salen los puntos del pase (PP):
//   · las misiones de cada día y de cada semana de siempre (lib/misiones.mjs) dan PP al recogerlas;
//   · las misiones Plus, dos al día y dos a la semana, que solo se recogen con Plus (se ven y avanzan para todos);
//   · los hitos: cadenas de cinco pasos que se desbloquean uno tras otro y se miden en toda la temporada.
//
// stats.pass = {s: temporada, pp, free: [niveles recogidos], plus: [niveles recogidos],
//   d / w: {k: día o lunes, c: contadores, claimed: [misiones recogidas]}, c: contadores de la temporada,
//   chains: {hito: pasos recogidos}, gave: {premio: faradios}}. gave = qué se decidió dar por cada pieza (0 = la pieza;
// más = ya se tenía y son faradios), para que repetir la petición no lo cambie (decisión 0163). stats.passOld = [los de temporadas acabadas con algo por recoger], sin d ni w.

import {giftOf,recycleValue} from './catalogo.mjs';
import {de,marca,traducir} from './idioma.mjs';

// Los nombres y las misiones se quedan en español y se traducen al responder; el texto de un hito, al llamarlo.
const t=de('srv-pase'),m=marca('srv-pase');

// levels = niveles de la temporada; step = puntos de pase que pide cada nivel, si la temporada no trae los suyos.
export const PASS={levels:30,step:120};
// PP por recoger una misión de siempre (y por completar las tres del día o de la semana).
export const PP={day:10,daySet:10,week:30,weekSet:30};

// Misiones Plus. count = el contador que mide cada una (los de lib/misiones.mjs); pp = puntos de pase. Nada de Plus da faradios:
// se apuestan en los duelos y no se pueden comprar con dinero, tampoco pagando la suscripción.
export const PLUS_MISSIONS={
  'p-doce':{text:m('Responde 12 preguntas'),goal:12,count:'answers',pp:15},
  'p-clava3':{text:m('Clava 3: a menos de 1,25×'),goal:3,count:'near125',pp:15},
  'p-cerca6':{text:m('Queda a menos de 2× en 6 preguntas'),goal:6,count:'near2',pp:15},
  'p-duelos2':{text:m('Juega 2 duelos'),goal:2,count:'duels',pp:15},
  'p-gana2':{text:m('Gana 2 duelos'),goal:2,count:'wins',pp:15},
  'p-archivo2':{text:m('Completa 2 retos del archivo'),goal:2,count:'archive',pp:15},
  'ps-clava':{text:m('Clava 8: a menos de 1,25×'),goal:8,count:'near125',pp:50},
  'ps-archivo':{text:m('Completa 5 retos del archivo'),goal:5,count:'archive',pp:50},
  'ps-duelos':{text:m('Juega 8 duelos'),goal:8,count:'duels',pp:50},
  'ps-respuestas':{text:m('Responde 60 preguntas'),goal:60,count:'answers',pp:50}
};
const PLUS_DAILY=['p-doce','p-clava3','p-cerca6','p-duelos2','p-gana2','p-archivo2'],PLUS_WEEKLY=['ps-clava','ps-archivo','ps-duelos','ps-respuestas'];

const coins=amount=>({kind:'coins',amount}),chest=type=>({kind:'chest',type});
// Una pieza por cuerpo o, si vale para los dos (gestos y skins), una sola clave.
// repeat = los faradios que se dan si ya se tienen todas: lo que daría reciclar una (decisiones 0071 y 0163).
// Ninguna puede ser gratis ni haberlo sido (freeUntil en dist/avatar.js): quien ya jugaba la conserva y no consta en su inventario.
const item=(...keys)=>({kind:'item',id:keys[0],keys,repeat:recycleValue(giftOf(keys[0])?.price||0)});
// Lo que había en ese nivel antes de ser una pieza: un cofre, hasta la decisión 0163, o faradios (un número), hasta que Plus dejó
// de darlos. Quien ya lo recogió lo sigue viendo como lo que recibió, y no le llega la pieza.
const was=(old,reward)=>({...reward,was:old});

// Hitos: cada uno son cinco pasos con metas cada vez más altas, medidas en toda la temporada. El siguiente paso se
// desbloquea al recoger el anterior. last = la pieza del último paso, en los de Plus. track = en qué pista está: los de Plus se ven bloqueados, pero avanzan para todos.
// Estos son los de siempre: una temporada puede traer los suyos (chains).
export const CHAINS=[
  {id:'estimador',track:'free',name:m('Estimador'),count:'answers',text:n=>t`Responde ${n} preguntas`,goals:[20,60,150,300,600]},
  {id:'francotirador',track:'free',name:m('Francotirador'),count:'near125',text:n=>t`Clava ${n} preguntas a menos de 1,25×`,goals:[3,10,25,50,100]},
  {id:'constante',track:'free',name:m('Constante'),count:'today',text:n=>t`Completa ${n} retos del día`,goals:[3,7,14,28,45]},
  {id:'duelista',track:'free',name:m('Duelista'),count:'duels',text:n=>t`Juega ${n} duelos`,goals:[2,6,12,25,40]},
  {id:'campeon',track:'plus',name:m('Campeón'),count:'wins',text:n=>n===1?t`Gana ${n} duelo`:t`Gana ${n} duelos`,goals:[1,4,10,20,35],last:item('top:uni-roja','top:mj-uni-roja')},
  {id:'archivista',track:'plus',name:m('Archivista'),count:'archive',text:n=>t`Completa ${n} retos del archivo`,goals:[3,8,15,25,40],last:item('glasses:glaciar','glasses:mj-aurora')},
  {id:'afinado',track:'plus',name:m('Afinado'),count:'near2',text:n=>t`Queda a menos de 2× en ${n} preguntas`,goals:[10,30,80,160,300],last:item('shoes:botas-lunares','shoes:mj-botines-iman')}
];
// Lo que da cada paso de un hito, por pista: pp y, en los gratuitos, faradios o un cofre. Los de Plus, solo pp, y el último la pieza del hito (last).
export const CHAIN_REWARDS={
  free:[{pp:20,coins:15},{pp:30,coins:25},{pp:40,coins:35},{pp:60,coins:50},{pp:100,chest:'rayo'}],
  plus:[{pp:30},{pp:45},{pp:60},{pp:90},{pp:150}]
};
// El premio del paso `index` de un hito.
export const stepReward=(chain,index)=>({...CHAIN_REWARDS[chain.track][index],...(index===chain.goals.length-1?chain.last:null)});

// Premios de la temporada 1, nivel a nivel: [gratis, prémium]. null = ese nivel no da nada en esa pista.
//   coins = faradios; chest = un cofre de ese tipo (dist/chests.js); item = una pieza del catálogo (la de hombre y la
//   de mujer; se dan las dos). Las piezas se quedan para siempre, también si luego se acaba la suscripción.
// La pista prémium no lleva cofres, porque quien paga ve antes lo que recibe (decisión 0163), ni faradios (0167). Ninguna pieza
// lleva marcas ajenas: los identificadores de algunas las nombran, pero su nombre y su dibujo son de la casa (0165).
// Es la tabla con la que empezó la temporada, con piezas donde Plus daba faradios (was). Una pieza ya publicada no se cambia por
// otra: quien la recogió vería una que no tiene, y un reintento le entregaría las dos.
const T1=[
  [coins(30),was(50,item('emote:nube-propia'))],
  [chest('chispa'),was(40,item('hairColor:lavanda'))],
  [coins(30),was('iman',item('outfit:lab-probetas','outfit:mj-lab-matraz'))],
  [null,was(60,item('emote:aplauso'))],
  [chest('iman'),was(80,item('emote:confeti'))],
  [coins(40),item('top:plu-menta','top:mj-plu-menta')],
  [null,was('rayo',item('hat:plana-jordan','hat:mj-plana-jordan'))],
  [chest('chispa'),was(70,item('hairColor:cereza'))],
  [coins(40),was(80,item('hairColor:limon-electrico'))],
  [item('shoes:nb-574','shoes:mj-nb-530'),was('iman',item('bottom:cha-adidas','bottom:mj-mallas-adidas'))],
  [null,was(90,item('emote:yoyo'))],
  [chest('rayo'),was(70,item('emote:acercate'))],
  [coins(50),was('rayo',item('glasses:aviador','glasses:mj-redondas'))],
  [null,item('shoes:nike-airmax','shoes:mj-nike-airmax')],
  [chest('iman'),was('dinamo',item('outfit:paseo-espacial','outfit:mj-comandante-luna'))],
  [coins(50),was(100,item('emote:pasacalles'))],
  [null,was(80,item('hairColor:mango-mora'))],
  [chest('chispa'),was('rayo',item('shoes:patines-linea','shoes:mj-patines-hielo'))],
  [coins(60),was(100,item('hairColor:atardecer'))],
  [chest('rayo'),item('shoes:jordan-1','shoes:mj-jordan-1')],
  [coins(60),was(120,item('emote:despertador'))],
  [item('shoes:martens','shoes:mj-martens'),was('dinamo',item('neck:pectoral','neck:mj-zafiros'))],
  [null,was(100,item('hairColor:arcoiris-nube'))],
  [coins(70),was('tormenta',item('extra:capa-tormenta','extra:mj-capa-estrellas'))],
  [chest('rayo'),was(150,item('hairColor:volcan'))],
  [coins(80),was('rayo',item('top:sud-tnf-oliva','top:mj-sud-tnf'))],
  [null,was(120,item('emote:chiton'))],
  [chest('dinamo'),was(200,item('hairColor:aurora'))],
  [coins(80),was('tormenta',item('top:plu-tnf-negro','top:mj-plu-tnf-negro'))],
  [chest('dinamo'),item('top:uni-oro','top:mj-uni-oro')]
];
// Temporada 2. Las piezas de extras y gafas del buen ojo y el traje de pregón son nuevas y solo salen aquí (pase:'t2' en
// dist/avatar.js). Los gestos, los colores de pelo y la skin valen para los dos cuerpos.
const T2=[
  [item('neck:silbato','neck:mj-metro'),item('extra:globo-estrella','extra:mj-globo-corazon')],
  [coins(20),item('hairColor:menta')],
  [chest('chispa'),item('shoes:zapatones-payaso','shoes:mj-claque')],
  [coins(20),item('hairColor:raices-frambuesa')],
  [chest('iman'),item('emote:palomitas')],
  [coins(20),item('hairColor:platino')],
  [coins(30),item('shoes:patines-pista','shoes:mj-patines-disco')],
  [chest('chispa'),item('hairColor:violeta')],
  [coins(30),item('glasses:carnaval','glasses:mj-relojera')],
  [item('outfit:chef','outfit:mj-repostera'),item('emote:bandera')],
  [coins(30),item('extra:camaleon','extra:mj-pulpito')],
  [chest('rayo'),item('hairColor:turquesa')],
  [coins(30),item('emote:cabezada')],
  [coins(30),item('emote:martillo')],
  [chest('iman'),item('outfit:zorro-mullido','outfit:mj-ajolote-mullido')],
  [coins(30),item('hairColor:naranja')],
  [coins(30),item('outfit:esmoquin','outfit:mj-gala-marfil')],
  [chest('chispa'),item('emote:gallina')],
  [coins(40),item('extra:tarro-caramelos','extra:mj-globo-cesta')],
  [item('emote:cocos'),item('neck:cencerro','neck:mj-cascabel')],
  [coins(40),item('emote:globo')],
  [chest('rayo'),item('emote:malabares')],
  [coins(40),item('hairColor:nacar')],
  [coins(40),item('costume:derretina')],
  [chest('rayo'),item('emote:zombi')],
  [coins(40),item('neck:serpiente-peluche','neck:mj-boa-plumas')],
  [coins(50),item('outfit:levita-bobinas','outfit:mj-dama-relampago')],
  [chest('dinamo'),item('emote:cangrejo')],
  [coins(70),item('hairColor:oro-liquido')],
  [item('glasses:doble-diana','glasses:mj-doble-noria'),item('outfit:pregonero','outfit:mj-pregonera')]
];
// Quien entra a diario los acaba jugando solo contra Faraday-bot. El cuarto paso queda al alcance de quien entra tres días por
// semana. Las metas y el step salen de «node scripts/simular-economia.mjs pase t2».
const CHAINS2=[
  {id:'buen-ojo',track:'free',name:m('Buen ojo'),count:'answers',text:n=>t`Responde ${n} preguntas`,goals:[15,40,65,95,190]},
  {id:'diana',track:'free',name:m('En la diana'),count:'near125',text:n=>t`Clava ${n} preguntas a menos de 1,25×`,goals:[3,7,11,15,36]},
  {id:'dia-de-feria',track:'free',name:m('Día de feria'),count:'today',text:n=>t`Completa ${n} retos del día`,goals:[3,7,13,19,24]},
  {id:'pista-central',track:'free',name:m('Pista central'),count:'duels',text:n=>t`Juega ${n} duelos. Faraday-bot también vale`,goals:[2,6,12,20,30]},
  {id:'numero-estrella',track:'plus',name:m('Número estrella'),count:'wins',text:n=>n===1?t`Gana ${n} duelo. Faraday-bot también vale`:t`Gana ${n} duelos. Faraday-bot también vale`,goals:[1,4,8,14,20],last:item('extra:guitarra','extra:mj-ukelele-pina')},
  {id:'todas-las-casetas',track:'plus',name:m('Todas las casetas'),count:'archive',text:n=>t`Completa ${n} retos del archivo`,goals:[2,5,8,12,20],last:item('neck:camara-turista','neck:mj-capelina')},
  {id:'casi-casi',track:'plus',name:m('A ojo de buen cubero'),count:'near2',text:n=>t`Queda a menos de 2× en ${n} preguntas`,goals:[8,25,40,55,110],last:item('emote:fuegos')}
];
// Temporadas, por fechas de Madrid (las dos incluidas). Fuera de temporada el pase no suma.
// Cada una puede traer su step y sus chains; un pase guardado se cuenta siempre con los de SU temporada (stepOf y chainsOf).
// Las fechas y el número van también en PASES (dist/avatar.js), que es lo que mira el armario.
export const SEASONS=[{id:'t1',n:1,name:m('Pioneros de la ciencia'),from:'2026-12-01',to:'2027-01-31',rewards:T1},
  {id:'t2',n:2,name:m('La feria del buen ojo'),from:'2027-02-01',to:'2027-03-28',step:85,chains:CHAINS2,rewards:T2}];
export const TRACKS=['free','plus'];
export const seasonAt=day=>SEASONS.find(season=>season.from<=day&&day<=season.to)||null;
export const seasonOf=id=>SEASONS.find(season=>season.id===id)||null;
export const stepOf=season=>season?.step||PASS.step;
export const chainsOf=season=>season?.chains||CHAINS;
// Nivel del pase con esos puntos en esa temporada: se empieza en el 1, y cada `step` sube uno, hasta `levels`.
export const passLevel=(pp,season)=>Math.min(PASS.levels,1+Math.floor(Math.max(0,pp||0)/stepOf(season)));
// El premio de un nivel en una pista, o null.
export const rewardOf=(season,level,track)=>season?.rewards[level-1]?.[track==='plus'?1:0]||null;

// De qué pista es un premio, por su referencia: «temporada:pista:nivel» o «temporada:hito:paso».
export const trackOf=ref=>{const [id,what]=ref.split(':');return TRACKS.includes(what)?what:chainsOf(seasonOf(id)).find(chain=>chain.id===what)?.track};

// El mismo sorteo que lib/misiones.mjs (se repite aquí para que este archivo no dependa de él).
function pick(pool,count,seed){let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);const list=[...pool];for(let i=list.length-1;i>0;i--){h=Math.imul(h^h>>>13,1274126177);const j=(h>>>0)%(i+1);[list[i],list[j]]=[list[j],list[i]]}return list.slice(0,count)}
const shift=(day,days)=>new Date(Date.parse(day+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
const monday=day=>shift(day,-((new Date(day+'T12:00:00Z').getUTCDay()+6)%7));
// Las misiones Plus de cada día y de cada semana salen de la fecha: iguales para todo el mundo.
export const plusDailyIds=day=>pick(PLUS_DAILY,2,'plus:'+day);
export const plusWeeklyIds=day=>pick(PLUS_WEEKLY,2,'plus:'+monday(day));

const levels=list=>Array.isArray(list)?[...new Set(list.filter(level=>Number.isInteger(level)&&level>=1&&level<=PASS.levels))]:[];
const counters=value=>{const out={};if(value&&typeof value==='object')for(const [key,amount] of Object.entries(value))if(Number.isInteger(amount)&&amount>0)out[key]=amount;return out};
const gifts=value=>value&&typeof value==='object'?Object.fromEntries(Object.entries(value).filter(([,amount])=>Number.isInteger(amount)&&amount>=0)):{};
const period=(value,key)=>value&&value.k===key&&Array.isArray(value.claimed)?{k:key,c:counters(value.c),claimed:value.claimed.filter(id=>typeof id==='string')}:{k:key,c:{},claimed:[]};
const tidy=(pass,id,today)=>({s:id,pp:Number.isFinite(pass?.pp)&&pass.pp>0?Math.floor(pass.pp):0,free:levels(pass?.free),plus:levels(pass?.plus),
  d:period(pass?.d,today),w:period(pass?.w,monday(today)),c:counters(pass?.c),
  gave:gifts(pass?.gave),chains:Object.fromEntries(chainsOf(seasonOf(id)).map(chain=>[chain.id,Number.isInteger(pass?.chains?.[chain.id])?Math.max(0,Math.min(chain.goals.length,pass.chains[chain.id])):0]))});
// Los pases de temporadas acabadas. Antes de la 0167 se guardaba uno solo, sin lista: vale como lista de uno.
export const olds=stats=>[].concat(stats?.passOld||[]).filter(one=>seasonOf(one?.s));
// Deja en `stats` el pase de la temporada de `today` y sus contadores de hoy y de esta semana. Al acabar una temporada, haya
// otra o no, su pase deja de sumar y pasa a stats.passOld si le queda algo ganado por recoger, también lo que espera a Plus.
// Lo ganado no caduca. De quien no jugó nada no se guarda, aunque el nivel 1 tenga premio. Devuelve la temporada en curso o null.
export function passBox(stats,today){
  const season=seasonAt(today);
  if(stats.passOld&&!Array.isArray(stats.passOld))stats.passOld=olds(stats);
  if(stats.pass&&stats.pass.s!==season?.id){
    if(seasonOf(stats.pass.s)){
      const {d,w,...ended}=tidy(stats.pass,stats.pass.s,today);
      if((ended.pp||Object.keys(ended.c).length)&&oldClaimables(ended,true).length)stats.passOld=[...olds(stats).filter(one=>one.s!==ended.s),ended];
    }
    stats.pass=null;
  }
  if(!season)return null;
  stats.pass=tidy(stats.pass,season.id,today);
  return season;
}
// Suma 1 (o `amount`) a un contador de misiones, en el día, la semana y la temporada. Lo llama lib/misiones.mjs.
export function passBump(stats,counter,amount=1){
  const pass=stats?.pass;if(!pass)return;
  for(const box of [pass.d,pass.w,pass])box.c[counter]=(box.c[counter]||0)+amount;
}
// Suma puntos al pase. Devuelve lo sumado (0 fuera de temporada).
export function passGain(stats,pp,today){
  if(!(pp>0)||!passBox(stats,today))return 0;
  stats.pass.pp+=pp;return pp;
}

// Misiones Plus de hoy y de la semana: [{id, scope, text, goal, pp, progress, done, claimed}].
function plusMissions(pass,today){
  const list=(ids,box,scope)=>ids.map(id=>{const mission=PLUS_MISSIONS[id],progress=Math.min(mission.goal,box.c[mission.count]||0);
    return {id,scope,text:traducir('srv-pase',mission.text),goal:mission.goal,pp:mission.pp,progress,done:progress>=mission.goal,claimed:box.claimed.includes(id)}});
  return [...list(plusDailyIds(today),pass.d,'day'),...list(plusWeeklyIds(today),pass.w,'week')];
}
// Recoge una misión Plus completada. Devuelve {pp, ref} o null: hace falta Plus, que sea de hoy o de esta semana,
// que esté completa y que no se haya recogido.
export function claimPlusMission(stats,id,{today,plus}){
  const season=passBox(stats,today);if(!season||!plus||!Object.hasOwn(PLUS_MISSIONS,id))return null;
  const mission=plusMissions(stats.pass,today).find(one=>one.id===id);
  if(!mission||!mission.done||mission.claimed)return null;
  const box=mission.scope==='day'?stats.pass.d:stats.pass.w;box.claimed.push(id);stats.pass.pp+=mission.pp;
  return {pp:mission.pp,ref:`${box.k}:${id}`};
}

// Decide qué se da por una pieza y lo apunta en el pase: las que falten o, si ya se tienen todas, `repeat` faradios
// (repeated en la respuesta). Lo apuntado manda: al repetir la petición la pieza ya está en el armario, pero es la misma
// entrega. `reward` trae su ref («temporada:pista:nivel» o «temporada:hito:paso»); los demás premios salen igual.
export function settle(pass,reward,owned){
  if(reward.kind!=='item')return reward;
  pass.gave??={};pass.gave[reward.ref]??=reward.keys.every(key=>owned.has(key))?reward.repeat:0;
  return {...reward,...(pass.gave[reward.ref]?{repeated:pass.gave[reward.ref]}:{})};
}

// Los hitos: [{id, name, track, step, steps, text, goal, progress, done, complete, reward, locked}]. step = el paso en
// el que está (los ya recogidos); al completar los cinco, complete.
function chains(pass,plus){
  return chainsOf(seasonOf(pass.s)).map(chain=>{
    const taken=pass.chains[chain.id],complete=taken>=chain.goals.length,at=Math.min(taken,chain.goals.length-1),goal=chain.goals[at];
    const count=pass.c[chain.count]||0,progress=complete?goal:Math.min(goal,count);
    return {id:chain.id,name:traducir('srv-pase',chain.name),track:chain.track,locked:chain.track==='plus'&&!plus,step:taken,steps:chain.goals.length,text:chain.text(goal),goal,progress,
      done:!complete&&progress>=goal,complete,reward:{...stepReward(chain,at),...(complete&&pass.gave[`${pass.s}:${chain.id}:${chain.goals.length}`]?{repeated:pass.gave[`${pass.s}:${chain.id}:${chain.goals.length}`]}:{})},
      ...(chain.last?{last:chain.last}:{}),goals:chain.goals};
  });
}
// Recoge el paso en el que está un hito. Devuelve {pp, faradios, cofre o pieza, ref, step} o null.
export function claimChain(stats,id,{today,plus}){
  const season=passBox(stats,today),chain=chainsOf(season).find(one=>one.id===id);if(!season||!chain||(chain.track==='plus'&&!plus))return null;
  const view=chains(stats.pass,plus).find(one=>one.id===id);if(!view.done)return null;
  stats.pass.chains[id]++;stats.pass.pp+=view.reward.pp;
  return {...view.reward,ref:`${season.id}:${id}:${view.step+1}`,step:view.step+1};
}

// Si un premio del nivel se puede recoger: el nivel está alcanzado, la pista da algo, no está recogido y, en la prémium, hay Plus.
export function claimable(pass,level,track,plus){
  const season=seasonOf(pass?.s);
  return !!season&&TRACKS.includes(track)&&Number.isInteger(level)&&level>=1&&level<=passLevel(pass.pp,season)&&!!rewardOf(season,level,track)&&!pass[track].includes(level)&&(track==='free'||plus);
}
// Todo lo que se puede recoger ahora: [{level, track}], por orden de nivel.
export function claimables(pass,plus){
  const list=[];
  for(let level=1;level<=PASS.levels;level++)for(const track of TRACKS)if(claimable(pass,level,track,plus))list.push({level,track});
  return list;
}
// Recoge un premio del nivel: lo apunta y devuelve {level, track, ref, ...premio}, o null si no se puede.
export function passClaim(pass,level,track,{plus}){
  if(!claimable(pass,level,track,plus))return null;
  pass[track].push(level);
  const {was:_,...reward}=rewardOf(seasonOf(pass.s),level,track);
  return {level,track,ref:`${pass.s}:${track}:${level}`,...reward};
}

// Lo ganado en una temporada acabada: los premios de los niveles alcanzados y los de los pasos de hito que se cumplieron a tiempo.
// Esos pasos dan sus faradios, su cofre o su pieza, pero ya no sus puntos: una temporada acabada no sube de nivel.
// Los pasos que solo daban puntos se saltan.
export const oldPass=(stats,id)=>olds(stats).find(one=>one.s===id)||null;
const stepPrize=(chain,index)=>{const {pp,coins:amount,chest:type,...piece}=stepReward(chain,index);return amount?coins(amount):type?chest(type):piece.kind?piece:null};
// Recoge el siguiente paso con premio de un hito: {chain, name, step, track, ref, ...premio} o null.
function claimOldStep(pass,id,plus){
  const chain=chainsOf(seasonOf(pass.s)).find(one=>one.id===id);if(!chain||(chain.track==='plus'&&!plus))return null;
  for(let index=pass.chains[id]||0;index<chain.goals.length&&(pass.c[chain.count]||0)>=chain.goals[index];index++){
    const prize=stepPrize(chain,index);if(!prize)continue;
    pass.chains[id]=index+1;
    return {chain:id,name:traducir('srv-pase',chain.name),step:index+1,track:chain.track,ref:`${pass.s}:${id}:${index+1}`,...prize};
  }
  return null;
}
// Todo lo que queda por recoger: [{level, track}] de los niveles y [{chain}], uno por paso con premio.
export function oldClaimables(pass,plus){
  const steps=chainsOf(seasonOf(pass.s)).flatMap(chain=>{const copy=structuredClone(pass),list=[];while(claimOldStep(copy,chain.id,plus))list.push({chain:chain.id});return list});
  return [...claimables(pass,plus),...steps];
}
// Recoge un premio de los de arriba, de nivel o de hito.
export const claimAny=(pass,{level,track,chain},{plus})=>chain?claimOldStep(pass,chain,plus):passClaim(pass,level,track,{plus});

const DAY=86400000;
// Lo que pinta el navegador. stats = null para quien no tiene cuenta: la temporada y sus premios, sin avance.
export function passView(stats,{today,plus=false}){
  const season=seasonAt(today);
  // Lo que queda de todas las temporadas acabadas, junto: {names, pending, free}. free = cuántos son de la pista gratis, que es
  // lo que se enseña y se recoge en la app de iPhone.
  const left=olds(stats).map(one=>({name:traducir('srv-pase',seasonOf(one.s).name),pending:oldClaimables(one,plus).length,free:oldClaimables(one,false).length})).filter(one=>one.pending);
  const previous=left.length?{names:left.map(one=>one.name),pending:left.reduce((sum,one)=>sum+one.pending,0),free:left.reduce((sum,one)=>sum+one.free,0)}:null;
  if(!season)return {season:null,...(previous?{account:true,previous}:{})};
  const pass=stats&&typeof stats==='object'?(stats.pass?.s===season.id?tidy(stats.pass,season.id,today):tidy(null,season.id,today)):tidy(null,season.id,today);
  const step=stepOf(season),level=passLevel(pass.pp,season),top=level>=PASS.levels;
  const cell=(number,track)=>{
    const found=rewardOf(season,number,track);if(!found)return null;
    const {was:old,...reward}=found,gave=pass.gave[`${pass.s}:${track}:${number}`];
    const state=pass[track].includes(number)?'claimed':!stats||number>level?'locked':track==='plus'&&!plus?'waiting':'ready';
    // Recogido sin nada apuntado: es de cuando ese nivel daba un cofre o faradios.
    if(old&&state==='claimed'&&gave===undefined)return {...(typeof old==='number'?coins(old):chest(old)),state};
    return {...reward,...(gave?{repeated:gave}:{}),state};
  };
  const track=season.rewards.map((_,index)=>({level:index+1,free:cell(index+1,'free'),plus:cell(index+1,'plus')}));
  const count=(name,state)=>track.filter(row=>row[name]?.state===state).length;
  const missions=plusMissions(pass,today).map(mission=>({...mission,locked:!plus}));
  const hitos=chains(pass,plus);
  return {
    season:{id:season.id,n:season.n,name:traducir('srv-pase',season.name),from:season.from,to:season.to,
      // days = días que quedan después de hoy (0 = termina hoy).
      days:Math.max(0,Math.round((Date.parse(season.to+'T12:00:00Z')-Date.parse(today+'T12:00:00Z'))/DAY))},
    account:!!stats,plus,levels:PASS.levels,step,pp:pass.pp,level,into:top?step:pass.pp-(level-1)*step,
    // ready = premios de nivel para recoger ya; waiting = niveles alcanzados de la pista prémium que esperan a Plus;
    // todo = misiones Plus e hitos listos para recoger (solo cuenta lo que se puede recoger ya).
    ready:count('free','ready')+count('plus','ready'),waiting:count('plus','waiting'),
    todo:missions.filter(one=>one.done&&!one.claimed&&!one.locked).length+hitos.filter(one=>one.done&&!one.locked).length,
    earn:{day:PP.day,daySet:PP.daySet,week:PP.week,weekSet:PP.weekSet},
    missions,chains:hitos,track,...(previous?{previous}:{})
  };
}
