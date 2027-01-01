// Lógica de la API, compartida por el servidor local (preview-server.mjs) y la función de Vercel (api/index.mjs).
// Recibe un Request estándar y devuelve un Response; devuelve null si la ruta no es de la API.
import {createHash,randomUUID,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {calendar,getDay,madridDate,editorialDays} from '../content-engine.mjs';
import {createDuels,memoryDuels} from './duelos.mjs';
import {createRanked,memoryRanks} from './rangos.mjs';
import {createLeagues,memoryLeagues} from './ligas.mjs';
import {createReferrals,memoryReferrals,RULES as REFERRAL_RULES} from './referidos.mjs';
import {createCommunity,memoryCommunity,RULES as COMMUNITY_RULES} from './comunidad.mjs';
import {createPrizes,createDuelPrizes,todayPrize,PRIZES} from './premios.mjs';
import {PLAN} from './suscripcion.mjs';
import {createBilling} from './stripe.mjs';
import {createPurchases} from './apple-compras.mjs';
import {createTrends,createTrendPrizes,fileTrends} from './tendencias.mjs';
import {createContinuations,fileContinuations} from './continuaciones.mjs';
import {createArchivoVivo} from './archivo-vivo.mjs';
import {createAscension} from './ascension.mjs';
import {createCasino} from './casino.mjs';
import {fileCasino} from './casino-store.mjs';
import {createSocial} from './social.mjs';
import {fileSocial} from './social-store.mjs';
import {createLobby} from './lobby.mjs';
import {filterName} from './palabras.mjs';
import {fileLobby} from './lobby-store.mjs';
import {fileAscension} from './ascension-store.mjs';
import {VERIFIER_COOKIE,APPLE_COOKIE,OAUTH_PROVIDERS,AuthDown,cookie,clearCookies} from './auth.mjs';
import {adsConfig} from './publicidad.mjs';
import {createModeration} from './moderacion.mjs';
import {fileModeration} from './moderacion-store.mjs';
import {createErasure} from './borrado.mjs';
import {createPanel} from './panel-denuncias.mjs';
import {createAvisos,DEVICE_COOKIE} from './avisos.mjs';
import {fileAvisos} from './avisos-store.mjs';
import {MARKET} from './mercado.mjs';
import {conIdioma,de,idiomaDe} from './idioma.mjs';
import {traducirDía,traducirCalendario} from './contenido-idioma.mjs';

const t=de('srv-api');

// Jornadas escritas a mano: archivo (content/archivo/), piloto (dist/questions.json) y jornadas (content/jornadas/).
const pilot=editorialDays;
const MAX_BODY=2048,MAX_PANEL=32768,MAX_APPLE=8192,PLAYER=/^[a-f0-9-]{36}$/i;
// /api/duelo admite hasta 16 KB porque la voz de los duelos manda la descripción de la conexión (SDP), que no cabe en 2 KB.
// /api/lobby, 4 KB: el pulso lleva el aspecto completo del avatar.
const DUEL_BODY=16384,LOBBY_BODY=4096;

// cookies: lista de cabeceras Set-Cookie (puede haber varias en una misma respuesta).
export function json(status,data,extra={},cookies=[]){
  const headers=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra});
  for(const value of cookies)headers.append('Set-Cookie',value);
  return new Response(JSON.stringify(data),{status,headers});
}
function redirect(location,cookies=[]){
  const headers=new Headers({Location:location,'Cache-Control':'no-store'});for(const value of cookies)headers.append('Set-Cookie',value);
  return new Response(null,{status:302,headers});
}
// Cookie propia con el identificador anónimo del jugador (decisión 0009): sin registro, sin IP ni huella del dispositivo.
// La pone el servidor (HttpOnly) para que sobreviva aunque el navegador vacíe localStorage, como hace Safari a los 7 días.
export const PLAYER_COOKIE='faraday_jugador';
const PLAYER_COOKIE_MAX_AGE=60*60*24*365;
export function readCookie(request,name){
  for(const part of (request.headers.get('cookie')||'').split(';')){const index=part.indexOf('=');if(index>0&&part.slice(0,index).trim()===name)return part.slice(index+1).trim()}
  return null;
}
const playerCookie=(request,player)=>cookie(request,PLAYER_COOKIE,player,PLAYER_COOKIE_MAX_AGE);
const hash=player=>createHash('sha256').update(player).digest('hex');
// Tamaño máximo de un aviso de Stripe (los avisos de suscripción ocupan unos pocos kilobytes).
const MAX_STRIPE=512*1024;
// La API de Supabase devuelve los double con 15 cifras significativas: una respuesta repetida
// con más decimales no coincide exactamente, así que se compara con tolerancia relativa.
const same=(stored,guess)=>stored!==undefined&&Math.abs(stored-guess)<=Math.abs(guess)*1e-12;

export function distribution(rows,player,answer,guess){
  const others=Object.entries(rows).filter(([id])=>id!==player).map(([,value])=>value);
  const logs=others.map(value=>Math.log10(value/answer)),own=Math.log10(guess/answer);
  const low=Math.min(-1,own-.15,...logs.map(x=>x-.1)),high=Math.max(1,own+.15,...logs.map(x=>x+.1));
  const bins=Array(32).fill(0);for(const value of logs)bins[Math.min(31,Math.max(0,Math.floor((value-low)/(high-low)*32)))]++;
  const factor=Math.max(guess/answer,answer/guess),farther=others.filter(value=>Math.max(value/answer,answer/value)>factor).length;
  // near = cuántos de los demás lo clavaron (a menos de 1,1× de la real): el momento «¡Casi casi!» (decisión 0030).
  const near=others.filter(value=>Math.max(value/answer,answer/value)<1.1).length;
  return {count:others.length,bins,low,high,closerPercent:others.length?Math.round(farther/others.length*100):null,near};
}

export function dailyDistribution(day,rows,player){
  const total=id=>day.questions.reduce((sum,q,i)=>sum+Math.max(rows[i][id]/q.answer,q.answer/rows[i][id]),0)/3;
  const own=total(player),others=Object.keys(rows[0]).filter(id=>id!==player&&rows.every(row=>Number.isFinite(row[id]))).map(total);
  const low=0,high=Math.max(1,Math.log10(own)+.15,...others.map(n=>Math.log10(n)+.1)),bins=Array(32).fill(0);
  for(const value of others)bins[Math.min(31,Math.floor(Math.log10(value)/high*32))]++;
  return {count:others.length,own,bins,low,high,closerPercent:others.length?Math.round(others.filter(n=>n>own).length/others.length*100):null};
}

// persistDays: guardar las jornadas generadas en disco (runtime/days). En Vercel debe ser false.
// generator (opcional): {secret, run(date)} para /api/generar-dia, que crea la jornada de mañana con OpenAI (lib/generar.mjs).
// now y random (opcionales): reloj y azar de los duelos, para poder probarlos sin esperar.
// auth (opcional): inicio de sesión con Supabase Auth (lib/auth.mjs). Sin él, el juego sigue sin cuentas.
// moderate (opcional): filtro de las preguntas de la comunidad (lib/comunidad.mjs, openaiModerator).
// playedDays (opcional, pruebas): jugador => días que jugó el reto del día. Por defecto se cuentan en daily_results.
// ads (opcional): configuración de los anuncios laterales ya calculada con adsConfig (lib/publicidad.mjs). Sin ella, simulados.
// adsText (opcional): contenido de /ads.txt ya calculado con adsTxt. Sin él, /ads.txt responde 404.
// push y pushSecret (opcionales): los avisos push (lib/push.mjs) y el secreto de quien llama a /api/avisos-enviar. Sin push, apagados.
// cronSecret (opcional): el secreto del cron que llama a /api/repasar-devoluciones (lib/stripe.mjs, review). Sin él, la ruta está apagada.
// notify y mail (opcionales): el aviso de cada denuncia por webhook y por correo (lib/moderacion.mjs, webhookNotice y mailNotice).
// panel (opcional): {to, review}: la página privada de las denuncias, /api/denuncias (lib/panel-denuncias.mjs). Sin ella, esa ruta no existe.
// later (opcional): later(promesa) deja que acabe después de responder (waitUntil de Vercel) y dice si ha podido. Si no puede, se
// espera un momento: Vercel congela la función al responder y el aviso se quedaría a medias. Sin later (en local), nada se corta.
// Margen tras la medianoche de Madrid para acabar como reto del día la jornada empezada antes (decisión 0058).
const MARGIN=10*60000;
export function createApi({store,persistDays=true,generator,auth=null,log=console.error,now,random,moderate=null,playedDays=null,duelLimit=PLAN.duels,stripe=null,titular=null,correo=null,venta='',apple=null,trendScope='publico',ascensionBank,ads,adsText=null,notify=null,mail=null,push=null,pushSecret=null,cronSecret=null,later=null,panel=null}){
  const options={persist:persistDays};
  ads??=adsConfig({production:false});
  // Duelos 1 vs 1 (lib/duelos.mjs): salen preguntas escritas a mano de días ya pasados, para no destripar el reto de hoy.
  const duelQuestions=new Map(pilot.flatMap(day=>day.questions.map(question=>[question.id,question])));
  // Clasificatorias (lib/rangos.mjs, decisión 0043): los PR se guardan en store.ranks (rangos.json en local, tabla ranks en Supabase).
  const duelStore=store.duels||memoryDuels();
  // El plan gratuito da un tope de duelos al día; con la suscripción no hay tope (decisión 0076). `community` se crea más abajo.
  // duelLimit = duelos al día del plan gratuito (null = sin tope, para las pruebas que juegan muchos seguidos).
  const allowance=async player=>{
    const {plus}=await community.planOf(player);
    return {plus,limit:plus||duelLimit==null?duelLimit:duelLimit+await continuations.duelBonus(player).catch(()=>0)};
  };
  // Denuncias, bloqueos y sanciones (lib/moderacion.mjs). Sin su migración, no hay bloqueos y denunciar responde 503.
  const socialStore=store.social||fileSocial(),lobbyStore=store.lobby||fileLobby(),leagueStore=store.leagues||memoryLeagues(),communityStore=store.community||memoryCommunity(),casinoStore=store.casino||fileCasino();
  const rankStore=store.ranks||memoryRanks(),referralStore=store.referrals||memoryReferrals();
  const moderationStore=store.moderation||fileModeration(),sources={lobby:lobbyStore,social:socialStore,duels:duelStore,leagues:leagueStore,casino:casinoStore,community:communityStore,referrals:referralStore,ranks:rankStore};
  const moderation=createModeration({store:moderationStore,scope:trendScope,now:now||Date.now,log,
    // Cada aviso va por su lado, después de guardar la denuncia, y su fallo solo queda en el registro.
    notify:report=>after(Promise.all([notify,mail?.notify].filter(Boolean).map(async tell=>{try{await tell(report)}catch(error){log('Moderación, aviso:',error?.message||error)}}))),
    sources});
  // Sanción de una cuenta borrada con el mismo correo o la misma cuenta de Apple: pasa al jugador de la nueva (auth.link). false = no se ha podido mirar.
  const inheritHash=async(account,player)=>{let seen=true;for(const mark of auth.marks?.(account)||[])seen=await moderation.inherit(mark,player)&&seen;return seen},inherit=(account,uuid)=>inheritHash(account,hash(uuid));
  const hides={blocked:player=>moderation.blocked(player),ownBlocks:player=>moderation.ownBlocks(player)};
  const duels=createDuels({duels:duelStore,questions:duelQuestions,now,random,allowance,moderation,levelOf:(player,declared)=>community.levelAt(player,declared),ranked:createRanked({ranks:rankStore,...hides}),
    pool:()=>{const today=madridDate();return pilot.filter(day=>day.id<today).flatMap(day=>day.questions.map(question=>question.id))}});
  // Ligas de amigos (lib/ligas.mjs, decisión 0031): clasificación semanal con el reto diario jugado el mismo día.
  const trendStore=store.trends||fileTrends();
  const trends=createTrends({store:trendStore,now,scope:trendScope,planOf:player=>community.planOf(player),continuations:()=>continuations});
  const ascension=createAscension({store:store.ascension||fileAscension(),now,scope:trendScope,planOf:player=>community.planOf(player),
    bank:ascensionBank||JSON.parse(readFileSync(new URL('../content/ascension.json',import.meta.url),'utf8'))});
  const avisos=createAvisos({store:store.avisos||fileAvisos(),push,social:socialStore,duels:duelStore,leagues:leagueStore,moderation,idiomaDeJugador:player=>community.idiomaDeJugador(player),scope:trendScope,now:now||Date.now,log});
  const after=work=>{if(!later||later(work))return;let timer;return Promise.race([work,new Promise(done=>{timer=setTimeout(done,2500)})]).then(()=>clearTimeout(timer))};
  const social=createSocial({store:socialStore,scope:trendScope,now,moderation,duels:duelStore,tell:push?{challenge:data=>after(avisos.challenge(data)),request:data=>after(avisos.request(data))}:null});
  const casino=createCasino({store:casinoStore,social:socialStore,scope:trendScope,now,moderation});
  // Lobby público (lib/lobby.mjs): presencia, chat, retos y peticiones de amistad entre quienes están conectados.
  const lobby=createLobby({store:lobbyStore,social:socialStore,scope:trendScope,now,moderation,levelAt:(player,said)=>community.levelAt(player,said)});
  const clock=now||Date.now,leagues=createLeagues({leagues:leagueStore,now:clock,random});
  // Referidos, el «Circuito» de amigos (lib/referidos.mjs, decisión 0038): usa los mismos resultados diarios que las ligas.
  const referrals=createReferrals({referrals:referralStore,now:clock,random,...hides,
    results:(players,from,to)=>leagueStore.results(players,from,to),
    accounts:players=>communityStore.withAccount(players).catch(error=>{log('Circuito (cuentas):',error?.message||error);return []}),
    answered:async player=>typeof store.byPlayer==='function'&&Object.keys(await store.byPlayer(player)).length>0});
  // Preguntas de la comunidad y progreso con cuenta (lib/comunidad.mjs, decisión 0052).
  // Los premios del reto del día y del archivo los calcula el servidor (lib/premios.mjs, decisión 0058).
  const dayResults=async(player,from,to)=>(await leagueStore.results([player],from,to))[player]||{};
  const prize=createPrizes({loadDay:date=>loadDay(date),today:()=>madridDate(new Date(clock())),
    guesses:async player=>typeof store.byPlayer==='function'?await store.byPlayer(player):{},
    results:dayResults,onTime:(player,day)=>onTime(player,day),
    record:(player,date,score)=>leagueStore.record(player,date,score)});
  // Y los de los duelos (decisión 0059): se leen del duelo guardado; lo ya cobrado hoy sale del libro contable.
  const duelPrize=(player,id,paid)=>createDuelPrizes({duel:async duelId=>(await duelStore.get(duelId))?.state||null,paid})(player,id);
  // El cobro de la suscripción con Stripe (lib/stripe.mjs, decisión 0077). Sin `stripe`, no se puede contratar.
  // Plus comprado en la app de iPhone (lib/apple-compras.mjs). Sin `apple` encendido, la app no lo enseña ni se puede comprar.
  const purchases=createPurchases({apple,community:communityStore,now:clock,log});
  const plans=purchases.enabled?{...communityStore,subscriptionOf:purchases.subscriptionOf}:communityStore;
  const billing=createBilling({stripe,idiomaDeJugador:player=>community.idiomaDeJugador(player),titular,correo,venta,community:plans,exists:async player=>typeof store.owned==='function'?await store.owned(player):null,now:clock,log});
  // ¿Puede salir de verdad el lunes de la comunidad? Hacen falta el generador (solo en producción) y su función en la base de datos.
  // Si no, proponer y votar están en pausa. En local, sin Supabase, está siempre en marcha. Para enseñarlo se recuerda 5
  // minutos; antes de cobrar (fresh) se pregunta otra vez, porque la función puede haber desaparecido.
  let probe=null,again=0;
  const running=async({fresh=false}={})=>{
    if(typeof store.generatedReady!=='function')return true;
    if(!generator?.secret)return false;
    if(fresh||!probe||clock()>=again){again=clock()+300000;probe=store.generatedReady().catch(error=>{log('Comunidad, en pausa:',error?.message||error);return false})}
    return probe;
  };
  const community=createCommunity({running,community:plans,moderation,billingInfo:player=>billing.info(player),now:clock,moderate,log,prize,duelPrize,random,dayResults,
    trendPrize:createTrendPrizes({store:trendStore,scope:trendScope,today:()=>madridDate(new Date(clock()))}),
    // Días que el jugador completó el reto del día el mismo día (decisión 0065): lo que limita lo que trae la primera vez.
    playedDays:playedDays||(async player=>{const day=madridDate(new Date(clock())),from=new Date(Date.parse(day+'T12:00:00Z')-730*86400000).toISOString().slice(0,10);return Object.keys((await leagueStore.results([player],from,day))[player]||{}).length}),
    past:guestPast,
    duelState:async id=>(await duelStore.get(id))?.state||null});
  const continuationStore=store.continuations||fileContinuations();
  const archivoVivo=createArchivoVivo({store:continuationStore,now:clock,scope:trendScope,planOf:player=>community.planOf(player)});
  const continuations=createContinuations({store:continuationStore,now:clock,scope:trendScope,
    planOf:player=>community.planOf(player),canDaily:async player=>!!await prize(player,madridDate(new Date(clock()))),
    questions:date=>pilot.filter(day=>day.id<date).flatMap(day=>day.questions)});
  // Cada pregunta conocida guarda su jornada: Supabase necesita publicarla antes de aceptar respuestas.
  const pilotDays=new Set(pilot.map(day=>day.id)),known=new Map();
  const remember=day=>{for(const question of day.questions)known.set(question.id,{question,day});return day};
  pilot.forEach(remember);
  // Contenido: si el almacén lo guarda (Supabase), manda la base de datos; si una fecha no está publicada
  // allí o Supabase falla, se usa content-engine.mjs como respaldo para no dejar la web sin preguntas.
  const fromDb=typeof store.days==='function',validDate=date=>{if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;const t=Date.parse(date+'T12:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===date};
  // publishedQuestions y lastRead: lo último leído de cada día ya salido. Uno futuro aún puede cambiar y no se recuerda.
  const publishedQuestions=new Map(),lastRead=new Map(),todayDate=()=>madridDate(new Date(clock()));
  // Desde el 4-1-2027 un lunes puede estar sustituido en la base de datos por el de la comunidad, con otros identificadores: si no
  // se puede leer, el del repositorio no vale, aunque el generador ya esté apagado. Los demás días lo siguen usando de respaldo.
  const replaceable=date=>date>='2027-01-04'&&new Date(date+'T12:00:00Z').getUTCDay()===1;
  const unread=()=>Object.assign(Error(t('No hemos podido cargar ese reto. Inténtalo de nuevo en un momento.')),{status:503,code:'sin-lectura'});
  // null = no se ha podido leer, que no es lo mismo que no haber ninguna.
  async function storedDays(from,to){
    if(!fromDb)return [];
    try{return await store.days(from,to)}
    catch(error){log('Contenido (Supabase no disponible):',error?.message||error);return null}
  }
  function playableDay(day,local){
    if(!day?.questions.length)return local;
    if(!local||day.questions.length>=local.questions.length)return day;

    const questions=new Array(local.questions.length).fill(null);
    const published=new Map(day.questions.map(q=>[q.id,q]));
    for(const [i,q] of local.questions.entries()){
      if(published.has(q.id)){
        questions[i]=published.get(q.id);
        published.delete(q.id);
      }
    }
    for(const q of published.values()){
      const storedIndex=day.positions?.get(q.id);
      const index=questions[storedIndex]===null?storedIndex:questions.indexOf(null);
      if(index>=0)questions[index]=q;
    }
    return {...local,questions:questions.map((q,i)=>q||local.questions[i])};
  }
  // El día que se juega, con lo que se acaba de leer de él: sus identificadores de antes dejan de valer.
  function readDay(stored,local){
    const day=playableDay(stored,local);
    if(!stored?.questions.length||stored.id>todayDate())return day;
    lastRead.set(stored.id,stored);
    for(const [id,found] of publishedQuestions)if(found.day.id===stored.id)publishedQuestions.delete(id);
    for(const question of stored.questions)publishedQuestions.set(question.id,{question,day});
    return day;
  }
  async function loadDay(date){
    if(!validDate(date))return null;
    const days=await storedDays(date,date);
    let stored=days?.[0];
    // Sin lectura, de un lunes solo vale lo último que se leyó de él.
    if(!days&&replaceable(date)){stored=lastRead.get(date);if(!stored)throw unread()}
    const found=readDay(stored,getDay(date,options));
    return found?remember(found):null;
  }
  let bank;
  // Sin estado entre peticiones (Vercel): se calcula una vez el banco completo, que es determinista.
  function banked(id){
    if(!bank){bank=new Map();const last=calendar(madridDate(),{persist:false}).availableThrough;for(let t=Date.parse(pilot[0].id+'T12:00:00Z');t<=Date.parse(last+'T12:00:00Z');t+=86400000){const day=getDay(new Date(t).toISOString().slice(0,10),{persist:false});if(day)for(const question of day.questions)bank.set(question.id,{question,day})}}
    return bank.get(id);
  }
  // Con base de datos, una pregunta existe si está en su día: saber de qué fecha era no basta. Lanza unread() si no se sabe.
  async function findQuestion(id){
    if(typeof id!=='string')return undefined;
    if(publishedQuestions.has(id))return publishedQuestions.get(id);
    if(!fromDb)return known.get(id)||banked(id);
    let date=known.get(id)?.day.id,failed=false;
    if(!date)try{date=await store.dayOfQuestion(id)}catch(error){log('Pregunta, de qué día es:',error?.message||error);failed=true}
    date||=banked(id)?.day.id;
    if(!date){if(failed)throw unread();return undefined}
    const day=await loadDay(date),question=day?.questions.find(one=>one.id===id);
    return question&&{question,day};
  }
  async function currentCalendar(){
    const today=madridDate(new Date(clock())),data=calendar(today,options);
    if(fromDb){
      // Mismo rango que content-engine: los 30 días que terminan hoy (o el último día del piloto).
      const end=data.date>'2026-11-15'?data.date:'2026-11-15',from=new Date(Date.parse(end+'T12:00:00Z')-29*86400000).toISOString().slice(0,10);
      // El archivo de más de 30 días sale del repositorio, que no conoce las jornadas generadas ni las de la comunidad.
      const [stored,generated]=await Promise.all([storedDays(from,end),typeof store.generatedDays==='function'?store.generatedDays(from).catch(error=>{log('Archivo de jornadas generadas:',error?.message||error);return []}):[]]);
      if(generated.length)data.archive=[...new Map([...data.archive,...generated].map(day=>[day.id,day])).values()].sort((a,b)=>a.id<b.id?-1:1);
      const byId=new Map(data.days.map(day=>[day.id,day])),missing=[];
      for(const day of stored||[])if(day.questions.length)byId.set(day.id,readDay(day,byId.get(day.id)));
      // Sin lectura, cada lunes va con lo último que se leyó de él; si no hay nada, se queda fuera y va en `unread` para
      // que el navegador lo vuelva a pedir.
      if(!stored)for(let t=Date.parse(from+'T12:00:00Z');t<=Date.parse(end+'T12:00:00Z');t+=86400000){
        const date=new Date(t).toISOString().slice(0,10);if(!replaceable(date))continue;
        if(lastRead.has(date))byId.set(date,playableDay(lastRead.get(date),byId.get(date)));else{byId.delete(date);missing.push(date)}
      }
      if(missing.length)data.unread=missing;
      data.days=[...byId.values()].sort((a,b)=>a.id<b.id?-1:1);
      if(stored?.length){
        const last=await store.lastDay().catch(()=>null);if(last&&last>data.availableThrough)data.availableThrough=last;
        data.exhausted=!data.days.some(day=>day.id===today)&&data.exhausted;
        data.source='supabase';
      }
    }
    data.days.forEach(remember);return data;
  }
  function foreign(request){
    const origin=request.headers.get('origin');if(!origin)return false;
    const host=request.headers.get('x-forwarded-host')||request.headers.get('host')||new URL(request.url).host;
    try{return new URL(origin).host!==host}catch{return true}
  }
  // names: true = quien juega es el de la sesión o la cookie; 'cuerpo' = el que dice el cuerpo (data.player); false = sin tocar apodos.
  async function body(request,max=MAX_BODY,names=true){
    const text=await request.text();
    if(text.length>max)return {error:json(413,{error:t('Solicitud demasiado grande')})};
    // Los apodos y los nombres de liga pasan por el filtro de palabras aquí, para que valga en todas las rutas. Al
    // denunciar (names=false) no: ahí el apodo es el que ya se ve, y taparlo impediría encontrarlo.
    let read=null;
    try{
      const data=JSON.parse(text);
      if(data&&typeof data==='object'){if(names)sent.set(data,data.name);if(names)for(const key of ['name','leagueName'])if(typeof data[key]==='string')data[key]=filterName(data[key]);read=data}
    }catch{}
    if(read){if(names)await retireNames(request,read,names);return {data:read}}
    return {error:json(400,{error:t('JSON no válido')})};
  }
  // Un apodo retirado por una denuncia no vuelve aunque el navegador lo siga mandando: por aquí pasan todas las rutas que lo guardan.
  // Llega en `name` o, con el progreso, en `state.nick`. Al pedir amistad con `token`, `name` es el de otra persona (lib/social.mjs).
  // sent = el apodo tal como llegó, sin pasar por el filtro de palabras: es el que tiene guardado el navegador.
  const renamed=new WeakMap(),sent=new WeakMap();
  async function retireNames(request,data,names){
    const state=data.state&&typeof data.state==='object'?data.state:null,places=[[data,'name'],[state,'nick']].filter(([where,key])=>where&&typeof where[key]==='string'&&!(key==='name'&&data.token&&data.action==='solicitar'));
    if(!places.length)return;
    const player=names==='cuerpo'?validPlayer(data.player):(await session(request))?.account?.player||validPlayer(readCookie(request,PLAYER_COOKIE));if(!player)return;
    // Lo que se compara es lo que se va a guardar: el lobby, Amigos, las vitrinas y los intercambios cortan a 24 letras; lo demás, a 16.
    const url=new URL(request.url),long=/(^|\/)(lobby|social)$/.test(url.searchParams.get('route')||url.pathname)||/^(vitrina|intercambio)-/.test(data.action);
    for(const [where,key] of places)if(await moderation.nameRetired(hash(player),key==='nick'?filterName(where[key]):where[key],key==='name'&&long?24:16)){renamed.set(request,String(key==='name'?sent.get(data):where[key]).slice(0,100));where[key]='Jugador'}
  }
  // Vale como reto del día si es el de hoy o, durante MARGIN tras la medianoche de Madrid, el de ayer empezado antes (con
  // alguna respuesta guardada en su día). Es el mismo margen que da la pantalla (dist/progress.js).
  async function onTime(player,day){
    const now=clock();if(day.id===madridDate(new Date(now)))return true;
    if(day.id!==madridDate(new Date(now-MARGIN))||typeof store.answeredAt!=='function')return false;
    const at=await store.answeredAt(player);
    return day.questions.some(q=>at[q.id]!==undefined&&madridDate(new Date(at[q.id]))<=day.id);
  }
  async function answers(data){
    const found=await findQuestion(data.question),q=found?.question;
    if(!q||typeof data.player!=='string'||!PLAYER.test(data.player)||!Number.isFinite(data.guess)||data.guess<=0||data.guess>1e30)return json(400,{error:t('Respuesta no válida')});
    // Un reto que aún no ha salido no se puede contestar: se cobraría el día que sale sin haberlo jugado.
    if(found.day.id>madridDate(new Date(clock())))return json(400,{error:t('Ese reto todavía no ha salido.'),code:'futuro'});
    const player=hash(data.player);
    const fresh=await store.add(q.id,player,data.guess,{day:found.day,source:pilotDays.has(found.day.id)?'piloto':'banco-editorial',at:clock()});
    const rows=(await store.read([q.id]))[q.id];
    if(!same(rows[player],data.guess))return json(409,{error:t('Ya has respondido esta pregunta'),code:'respondida'});
    // En cuanto están las tres, en el orden que sea, se apunta: si no, una jornada de ayer acabada en el margen se cobraría
    // como archivo antes de apuntarla y otra vez como reto.
    await leagueResult(found.day,player);
    // Con cuenta, la respuesta cuenta para la experiencia y las misiones que lleva el servidor (decisión 0061), una sola vez:
    // la web manda otra vez las de un día al volver a abrirlo.
    if(fresh)await community.answered(player,q.id,Math.max(data.guess/q.answer,q.answer/data.guess),found.day.id);
    return json(200,distribution(rows,player,q.answer,data.guess));
  }
  // Al completar el reto de HOY (las tres respuestas o el resumen del día) se apunta la distancia media para las ligas.
  // El archivo (días pasados) no cuenta. Un fallo aquí no impide guardar la respuesta.
  async function leagueResult(day,player,guesses){
    try{
      if(!await onTime(player,day))return;
      if(!guesses){
        // Solo las respuestas de este jugador (pocas filas), no las de todo el mundo.
        const ids=day.questions.map(q=>q.id),own=typeof store.byPlayer==='function'?await store.byPlayer(player):Object.fromEntries(Object.entries(await store.read(ids)).map(([id,rows])=>[id,rows[player]]));
        guesses=ids.map(id=>own[id]);
      }
      if(guesses.every(Number.isFinite))await leagues.record(player,day.id,day.questions.reduce((sum,q,i)=>sum+Math.max(guesses[i]/q.answer,q.answer/guesses[i]),0)/day.questions.length);
    }catch(error){log('Ligas (resultado del día):',error?.message||error)}
  }
  async function dailyScores(data){
    const day=await loadDay(data.date);
    if(!day||typeof data.player!=='string'||!PLAYER.test(data.player))return json(400,{error:t('Edición o participante no válido')});
    const player=hash(data.player),stored=await store.read(day.questions.map(q=>q.id)),rows=day.questions.map(q=>stored[q.id]||{});
    if(!rows.every(row=>Number.isFinite(row[player])))return json(409,{error:t('Completa las tres preguntas para comparar tu puntuación')});
    await leagueResult(day,player,rows.map(row=>row[player]));
    return json(200,dailyDistribution(day,rows,player));
  }
  const allowed=(request,secret)=>{const given=Buffer.from(request.headers.get('authorization')||''),wanted=Buffer.from('Bearer '+secret);return given.length===wanted.length&&timingSafeEqual(given,wanted)};
  // «pendiente» responde 502 para que se vea en los registros: quedan más intentos.
  // Lo llaman pg_cron (Supabase, 00:01 de Madrid y varias veces cada domingo) y el cron de Vercel como respaldo, con Authorization: Bearer CRON_SECRET.
  async function generateTomorrow(request,url){
    if(!generator?.secret)return json(503,{error:'Generación automática no configurada'});
    if(!allowed(request,generator.secret))return json(401,{error:t('No autorizado')});
    if(request.method!=='GET'&&request.method!=='POST')return json(405,{error:t('Usa GET o POST')});
    const date=url.searchParams.get('date')||new Date(Date.parse(madridDate(new Date(clock()))+'T12:00:00Z')+86400000).toISOString().slice(0,10);
    if(!validDate(date))return json(400,{error:t('Fecha no válida')});
    try{const {status,reason,day}=await generator.run(date);return json(status==='pendiente'?502:200,{status,date,reason,titles:day?.questions.map(q=>q.title)})}
    catch(error){log('Generación de jornada:',error?.message||error);return json(502,{error:error?.message||'No se pudo generar la jornada'})}
  }
  // Lo llama una vez al día el cron de Vercel, con el mismo secreto: termina las devoluciones de Plus que se quedaron a medias y
  // recuerda por correo las denuncias sin revisar, aunque Plus esté apagado.
  async function reviewRefunds(request){
    if(!cronSecret)return json(503,{error:'Repaso no configurado'});
    if(!allowed(request,cronSecret))return json(401,{error:t('No autorizado')});
    if(request.method!=='GET'&&request.method!=='POST')return json(405,{error:t('Usa GET o POST')});
    // A la vez: ninguno espera al otro ni tapa su fallo.
    const [reports,done]=await Promise.all([mail?.remind(),billing.review().catch(error=>{log('Repaso de devoluciones:',error?.message||error);return {status:502,body:{error:'No se pudo repasar'}}})]);
    return json(reports==='pendiente'?502:done.status,{...done.body,...(reports?{denuncias:reports}:{})});
  }
  // Lo que jugó sin cuenta quien la acaba de crear, según lo que el servidor guardó entonces: respuestas, jornadas completas y
  // sus últimos duelos, con los faradios que tocaban (decisión 0154; las cuentas están en pastWorth, lib/comunidad.mjs).
  // counted = las jornadas completas y las respuestas sueltas que entran en esa cuenta: no se vuelven a cobrar.
  async function guestPast(player){
    const answers=[],full=new Map(),dates=new Map(),dayOf=time=>madridDate(new Date(time)),since=clock()-730*86400000;
    const at=typeof store.answeredAt==='function'?await store.answeredAt(player):{},last=new Map();
    for(const [id,guess] of Object.entries(typeof store.byPlayer==='function'?await store.byPlayer(player):{})){
      const found=await findQuestion(id);if(!found)continue;const {question,day}=found,on=at[id]===undefined?null:dayOf(at[id]);
      answers.push({question:id,factor:Math.max(guess/question.answer,question.answer/guess),on});
      dates.set(id,day.id);full.set(day.id,(full.get(day.id)??day.questions.length)-1);
      // El día en que se completó la jornada: el de su última respuesta.
      if(on&&!(last.get(day.id)>on))last.set(day.id,on);
    }
    const own=await dayResults(player,dayOf(since),dayOf(clock())),days=[...full].filter(([,left])=>left<=0).map(([date])=>own[date]===undefined?{kind:'archivo',coins:PRIZES.archiveCoins,on:last.get(date)}:{kind:'reto',coins:todayPrize(own[date],1),on:date});
    const states=(await duelStore.recent(player,since,40)).map(row=>row.state).sort((a,b)=>a.createdAt-b.createdAt),paid={},duels=[];
    for(const state of states){
      const day=dayOf(state.createdAt),won=await createDuelPrizes({duel:async()=>state,paid:async(who,reasons)=>reasons.reduce((sum,reason)=>sum+(paid[day+reason]||0),0)})(player,state.id);
      if(!won)continue;
      if(won.amount)paid[day+won.reason]=(paid[day+won.reason]||0)+1;
      duels.push({id:state.id,day,...won});
    }
    return {answers,days,duels,counted:{days:[...full].filter(([,left])=>left<=0).map(([date])=>date),answers:[...dates].filter(([,date])=>full.get(date)>0).map(([id])=>id)}};
  }
  // Una pista se cobra solo si la pregunta está hoy en su día, como al responder, o en una partida extra de hoy: esas
  // salen de retos pasados escritos a mano, sustituidos o no.
  async function hintable(player,id){
    let found,failed;try{found=await findQuestion(id)}catch(error){failed=error}
    if(found&&found.day.id<=todayDate())return true;
    const games=await continuationStore.list(trendScope,todayDate(),player,'daily:').catch(()=>[]);
    if(games.some(game=>game.state.questions.some(question=>question.id===id)))return true;
    if(failed)throw failed;
    return false;
  }
  // Respuestas guardadas de un jugador, agrupadas por jornada y en el orden de las preguntas: {fecha: [cifra, ...]}.
  async function progress(player){
    if(typeof store.byPlayer!=='function')return {};
    const answered=await store.byPlayer(player),result={};
    for(const [id,guess] of Object.entries(answered)){
      // Lo de un lunes que ahora no se puede leer llegará la próxima vez.
      const found=await findQuestion(id).catch(error=>{if(error.code!=='sin-lectura')throw error});if(!found)continue;
      const position=found.day.questions.findIndex(q=>q.id===id);if(position<0)continue;
      (result[found.day.id]??=[])[position]=guess;
    }
    // El juego avanza pregunta a pregunta: solo vale el tramo inicial sin huecos.
    for(const [date,guesses] of Object.entries(result)){const gap=[...guesses.keys()].find(i=>!Number.isFinite(guesses[i]));const valid=gap===undefined?guesses:guesses.slice(0,gap);if(valid.length)result[date]=valid;else delete result[date]}
    return result;
  }
  // El aparato apuntado a los avisos (lib/avisos.mjs), por su huella: así se borra al salir aunque el navegador no lo pida.
  const deviceOf=request=>{const id=readCookie(request,DEVICE_COOKIE);return /^[a-f0-9]{64}$/.test(id||'')?hash(id):null};
  const validPlayer=value=>typeof value==='string'&&PLAYER.test(value)?value.toLowerCase():null;
  const publicAccount=account=>account&&{email:account.email,name:account.name,provider:account.provider};
  // Sesión iniciada (decisión 0018). Si Supabase Auth no contesta lanza AuthDown y la ruta responde 503 sin tocar las cookies:
  // decir «sin cuenta» vaciaría el dispositivo. Si la sesión ya no vale, ENDED lo recuerda hasta el próximo /api/jugador.
  const ENDED='faraday_fin';
  // Una sola pregunta a Auth por petición, aunque la hagan el filtro de apodos y la ruta.
  const sessions=new WeakMap();
  function session(request){if(!sessions.has(request))sessions.set(request,readSession(request));return sessions.get(request)}
  async function readSession(request){
    if(!auth)return null;
    const current=await auth.current(request,readCookie);
    if(current&&!current.account)current.cookies.push(cookie(request,ENDED,'1',60*60*24*60));
    return current;
  }
  // El navegador manda su identificador si lo tiene; si no, se recupera de la cookie (con su progreso) o se crea uno nuevo.
  // Con sesión iniciada manda el jugador de la cuenta: y sus días van siempre: pueden haberse jugado en otro dispositivo.
  async function identify(request,data){
    const sent=validPlayer(data.player),cookies=[];
    let player=sent,recovered=false,account=null,shared=false;
    const current=await session(request);
    if(current){
      cookies.push(...current.cookies);account=current.account;
      if(account&&(!account.player||account.pending)){
        try{account=await auth.link(account,sent||validPlayer(readCookie(request,PLAYER_COOKIE))||randomUUID(),inherit)}catch{account={...account,player:null}}
      }
      if(account?.player&&account.player!==sent){
        player=account.player;recovered=true;
        // Si lo que había en el dispositivo es de otra cuenta (a la que se le acabó la sesión), el navegador no lo mezcla con esta.
        if(sent)shared=await auth.taken?.(sent,account.id).catch(()=>false)||false;
      }
    }
    // La sesión de este dispositivo se acabó y su jugador ya no es de ninguna cuenta: la borraron desde otro sitio. Se empieza de cero.
    const ended=readCookie(request,ENDED)||(current&&!account);
    // Los avisos de este aparato son de la cuenta que tiene abierta: si es otra o ninguna, deja de recibirlos.
    const device=deviceOf(request);
    if(device&&!(account&&!account.player)){await after(avisos.leave(device,account?hash(account.player):null));if(!account)cookies.push(cookie(request,DEVICE_COOKIE,'',0))}
    if(ended){
      const old=validPlayer(readCookie(request,PLAYER_COOKIE)),gone=!account&&old&&(!sent||sent===old)?await auth?.owned?.(old).catch(()=>undefined):null;
      if(gone!==undefined)cookies.push(cookie(request,ENDED,'',0));
      if(gone===false){const fresh=randomUUID();return json(200,{player:fresh,recovered:false,erased:true,account:null},{},[...cookies,playerCookie(request,fresh)])}
    }
    if(!player){const stored=validPlayer(readCookie(request,PLAYER_COOKIE));if(stored){player=stored;recovered=true}}
    player??=randomUUID();
    const body={player,recovered};if(recovered||account?.player)body.progress=await progress(hash(player));
    if(shared)body.foreign=true;
    if(auth)body.account=publicAccount(account);
    return json(200,body,{},[playerCookie(request,player),...cookies]);
  }
  // Borrar la cuenta o los datos de un invitado (lib/borrado.mjs): POST /api/auth/borrar.
  const erasure=createErasure({hash,log,now:clock,cancel:who=>billing.cancel(who),remove:id=>auth.remove(id),revoke:account=>auth.appleRevoke?.(account),
    sanction:player=>moderation.sanctioned(player),keep:async(account,until)=>{for(const mark of auth.marks?.(account)||[])await moderation.keepMark(mark,until)},restore:inheritHash,
    erase:async(player,options)=>{if(typeof store.erase!=='function')throw Error('42883: este almacén no sabe borrar');const out=await store.erase(player,{...options,fee:MARKET.fee,duels:store.duels?null:duelStore});return options.dry?await purchases.warn(player,out):out},
    // Sale de los duelos abiertos y del Salón antes de borrar, para que el rival gane y todo se apunte con normalidad.
    leave:async uuid=>{
      const player=hash(uuid);
      for(const row of await duelStore.recent(player,clock()-86400000).catch(()=>[]))if(row.state.status!=='finished'&&row.state.players.some(one=>one.hash===player&&!one.left))await duels.handle({action:'salir',player:uuid,id:row.state.id});
      await casino(player,{action:'exit'});
    }});
  async function eraseRoute(request){
    if(request.method!=='POST')return json(405,{error:t('Usa POST')});
    if(foreign(request))return json(403,{error:t('Origen no permitido')});
    const {data,error}=await body(request);if(error)return error;
    // Si Auth no responde no se sigue como invitado: se podría borrar a medias una cuenta.
    let current=null;if(auth){try{current=await auth.current(request,readCookie)}catch{return json(503,{error:t('No podemos comprobar tu sesión ahora mismo. Inténtalo de nuevo.')})}}
    const account=current?.account||null,player=account?account.player||null:validPlayer(readCookie(request,PLAYER_COOKIE)),cookies=current?.cookies||[];
    if(!account&&!player)return json(404,{error:t('No hay datos que borrar en este dispositivo.')},{},cookies);
    try{
      const result=await erasure({player,account},data);
      if(!result.erased)return json(result.status,result.body,{},cookies);
      const fresh=randomUUID(),device=deviceOf(request);if(player)moderation.drop(hash(player));
      if(device)await avisos.leave(device); // Con dos cuentas en el mismo jugador, sus datos siguen: el aparato no.
      return json(200,{...result.body,player:fresh},{},[...clearCookies(request),...(device?[cookie(request,DEVICE_COOKIE,'',0)]:[]),cookie(request,ENDED,'',0),playerCookie(request,fresh)]);
    }catch(error){log('API /api/auth/borrar:',error?.message||error);return json(503,{error:t('No se ha podido borrar ahora mismo. Inténtalo de nuevo en unos minutos.')},{},cookies)}
  }
  // La cuenta de una sesión recién abierta, enlazada con el jugador del dispositivo. Si no se puede enlazar, se entra igual.
  // appleId: quien ha entrado con Apple en la app, por si Supabase no lo trae en esta respuesta.
  async function enter(request,session,player,appleId){
    const account=auth.account(session.user);if(appleId)account.appleId=appleId;
    try{return await auth.link(account,validPlayer(player)||validPlayer(readCookie(request,PLAYER_COOKIE))||randomUUID(),inherit)}catch{return account}
  }
  // Rutas de /api/auth/: borrar, estado, codigo, verificar, apple-inicio, apple-app, salir (POST) y google, apple, discord, twitch, callback (GET, con redirección).
  async function authRoute(request,url,action){
    if(action==='borrar')return await eraseRoute(request);
    if(!auth)return json(503,{error:t('El inicio de sesión no está configurado en este servidor')});
    const origin=url.origin;
    if(OAUTH_PROVIDERS.includes(action)){
      if(request.method!=='GET')return json(405,{error:t('Usa GET')});
      if(!(await auth.providers())[action])return redirect('/?sesion=error');
      const {location,cookie:verifier}=auth.oauthStart(action,request,origin);return redirect(location,[verifier]);
    }
    if(action==='callback'){
      if(request.method!=='GET')return json(405,{error:t('Usa GET')});
      const done=[cookie(request,VERIFIER_COOKIE,'',0)];
      const tokens=await auth.exchange(url.searchParams.get('code'),readCookie(request,VERIFIER_COOKIE)).catch(()=>null);
      if(!tokens)return redirect('/?sesion=error',done);
      let account=auth.account(tokens.user);
      try{account=await auth.link(account,validPlayer(readCookie(request,PLAYER_COOKIE))||randomUUID(),inherit)}catch{}
      if(tokens.appleToken!==undefined)await after(auth.appleKeep(account,{token:tokens.appleToken}));
      return redirect('/?sesion=ok',[...done,...auth.sessionCookies(request,tokens)]);
    }
    if(request.method!=='POST')return json(405,{error:t('Usa POST')});
    if(foreign(request))return json(403,{error:t('Origen no permitido')});
    if(action==='estado')return json(200,{providers:await auth.providers(),...(await auth.appleReady?.()?{apple_app:true}:{})});
    // Entrar con Apple desde la app de iPhone. En la web se usa GET /api/auth/apple, así que aquí estas rutas no existen.
    if(action==='apple-inicio'||action==='apple-app'){
      if(request.headers.get('x-faraday-app')!=='ios')return json(404,{error:t('Ruta no disponible')});
      const used=[cookie(request,APPLE_COOKIE,'',0)]; // Se quita salga bien o mal: la app pide otro para cada intento.
      if(!await auth.appleReady?.())return json(503,{error:t('Entrar con Apple no está disponible ahora mismo.')},{},used);
      if(action==='apple-inicio'){const start=auth.appleStart(request);return json(200,{nonce:start.nonce},{},[start.cookie])}
      const {data,error}=await body(request,MAX_APPLE);if(error){error.headers.append('Set-Cookie',used[0]);return error}
      const {token,code}=data,given=code!==undefined&&code!==null; // Apple puede no dar el código: se entra igual, sin ficha.
      if(given&&!(typeof code==='string'&&/^[\x21-\x7e]{1,1024}$/.test(code)))return json(400,{error:t('No hemos podido entrar con Apple. Vuelve a intentarlo.')},{},used);
      const r=await auth.appleEnter(token,readCookie(request,APPLE_COOKIE));if(r.status!==200)return json(r.status,{error:r.error},{},used);
      const account=await enter(request,r.session,data.player,r.sub);
      await after(auth.appleKeep(account,{code,sub:r.sub}));
      return json(200,{account:publicAccount(account)},{},[...used,...auth.sessionCookies(request,r.session)]);
    }
    const {data,error}=await body(request);if(error)return error;
    if(action==='codigo'){const r=await auth.sendCode(data.email);return r.status===200?json(200,{sent:true,...(r.digits?{digits:r.digits}:{})}):json(r.status,{error:r.error})}
    if(action==='verificar'){
      const r=await auth.verifyCode(data.email,data.code);if(r.status!==200)return json(r.status,{error:r.error});
      const account=await enter(request,r.session,data.player);
      return json(200,{account:publicAccount(account)},{},auth.sessionCookies(request,r.session));
    }
    if(action==='salir'){
      await auth.logout(request,readCookie);
      const device=deviceOf(request);if(device)await avisos.leave(device);
      // El dispositivo vuelve a ser anónimo con un identificador nuevo: el progreso queda en la cuenta.
      const player=randomUUID();
      // Sin ENDED: el jugador nuevo no es de ninguna cuenta, y parecería que la han borrado.
      return json(200,{player},{},[...clearCookies(request),...(device?[cookie(request,DEVICE_COOKIE,'',0)]:[]),cookie(request,ENDED,'',0),playerCookie(request,player)]);
    }
    return json(404,{error:t('Ruta no disponible')});
  }
  const reportsPage=createPanel({...panel,auth,store:moderationStore,sources,moderation,now:clock,log,readCookie,foreign,json,body:request=>body(request,MAX_PANEL,false)});
  // La dirección desde la que se ha pedido, para volver a ella o enlazarla.
  function originOf(request){
    const url=new URL(request.url),host=request.headers.get('x-forwarded-host')||request.headers.get('host')||url.host,scheme=request.headers.get('x-forwarded-proto')||url.protocol.replace(':','');
    return `${scheme}://${host}`;
  }
  // /api/comunidad y /api/progreso: la cuenta (si hay sesión) y el hash de su jugador. Puede renovar las cookies.
  async function withAccount(request,route,data){
    const current=await session(request),account=current?.account||null;
    const player=account?.player?hash(account.player):null;
    try{
      // Los precios de Plus, también sin cuenta: la página de Plus los enseña antes de pedir que se entre (decisión 0138).
      // Con la compra de Apple encendida va además `apple`: es el interruptor que mira la app de iPhone.
      if(route==='progreso'&&data.action==='plan-precios'){
        const offer=await billing.offer(),inApp=await purchases.offer(player);
        // La app va a abrir la compra de Apple: antes se cierran las páginas de pago de Stripe que esa cuenta tenga abiertas.
        // Si no se puede, responde 503 y la app no abre la compra.
        if(player&&inApp&&!inApp.plus&&data.prepararApple===inApp.account)await billing.closeCheckouts({player});
        return json(200,inApp?{...offer,apple:inApp}:offer,{},current?.cookies||[]);
      }
      // La app trae una compra de Apple para que se apunte en la cuenta.
      if(route==='progreso'&&data.action==='apple-compra'){
        if(!player)return json(401,{error:t('Entra con tu cuenta para usar Plus.'),code:'cuenta'},{},current?.cookies||[]);
        const done=await purchases.claim(data.jws,player,account);return json(done.status,done.body,{},current?.cookies||[]);
      }
      // Contratar o gestionar la suscripción: necesita saber desde qué dirección se pide, para volver a ella al pagar.
      if(route==='progreso'&&player&&(data.action==='suscribirse'||data.action==='gestionar-suscripcion')){
        const done=await billing.action(data,{account,player,origin:originOf(request)});
        return json(done.status,done.body,{},current?.cookies||[]);
      }
      // Desistir de Plus (decisión 0164): con la cuenta o, sin ella, con el enlace firmado del correo de confirmación.
      if(route==='progreso'&&(data.action==='desistir-ver'||data.action==='desistir')){
        const done=await billing.withdraw(data,{player});return json(done.status,done.body,{},current?.cookies||[]);
      }
      if(route==='progreso'&&data.action==='pista'&&player&&typeof data.question==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(data.question)&&!await hintable(player,data.question))
        return json(409,{error:t('Esa pregunta ya no es de este reto. No se te ha cobrado.'),code:'sustituida'},{},current?.cookies||[]);
      const result=route==='progreso'?await community.progress(data,{account,player}):await community.handle(data,{account,player});
      return json(result.status,result.body,{},current?.cookies||[]);
    }catch(error){
      log(`API /api/${route}:`,error?.message||error);
      if(error.code==='sin-lectura')return json(503,{error:error.message,code:error.code},{},current?.cookies||[]);
      return json(503,{error:t('Las preguntas de la comunidad no están disponibles ahora mismo')},{},current?.cookies||[]);
    }
  }
  // Todo lo que se hace por una petición corre en el idioma de quien la manda (lib/idioma.mjs).
  const handle=request=>conIdioma(idiomaDe(request),()=>attend(request));
  // El navegador se entera por esta cabecera de que su apodo ya no vale (dist/moderacion.js): lleva cuál, por si entre tanto lo ha cambiado.
  async function attend(request){
    const response=await route(request),name=renamed.get(request);
    if(name!==undefined)response?.headers.set('X-Faraday-Apodo',encodeURIComponent(name.toWellFormed()));
    return response;
  }
  async function route(request){
    const url=new URL(request.url);
    // En Vercel, vercel.json reescribe /api/<ruta>, /daily-content.js y /ads.txt hacia /api?route=<ruta>.
    const route=url.searchParams.get('route');
    const path=route?(route==='daily-content.js'||route==='ads.txt'?'/'+route:`/api/${route}`):url.pathname;
    if(path!=='/daily-content.js'&&path!=='/ads.txt'&&path!=='/api'&&!path.startsWith('/api/'))return null;
    // Anuncios laterales (lib/publicidad.mjs): la configuración pública y el ads.txt que pide AdSense en la raíz del dominio.
    if(path==='/api/publicidad')return request.method==='GET'||request.method==='HEAD'?json(200,ads,{'Cache-Control':'public, max-age=300'}):json(405,{error:t('Usa GET')});
    if(path==='/ads.txt'){
      if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Usa GET\n',{status:405,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
      const text=adsText||null;
      return new Response(text??'Sin anuncios configurados\n',{status:text?200:404,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
    }
    try{
      if(path==='/api/generar-dia')return await generateTomorrow(request,url);
      if(path==='/api/repasar-devoluciones')return await reviewRefunds(request);
      if(path==='/api/comunidad'||path==='/api/progreso'){
        if(request.method!=='POST')return json(405,{error:t('Usa POST')});
        if(foreign(request))return json(403,{error:t('Origen no permitido')});
        const {data,error}=await body(request,path==='/api/progreso'?COMMUNITY_RULES.stateBytes:MAX_BODY);if(error)return error;
        return await withAccount(request,path.slice(5),data);
      }
      if(path==='/api/social'||path==='/api/casino'){
        if(request.method!=='POST')return json(405,{error:t('Usa POST')});
        if(foreign(request))return json(403,{error:t('Origen no permitido')});
        const {data,error}=await body(request);if(error)return error;
        const current=await session(request),cookies=current?.cookies||[];
        if(!current?.account?.player)return json(401,{error:t('Entra con tu cuenta para conectar con tus amigos.')},{},cookies);
        try{
          const handler=path==='/api/casino'?casino:social;
          const result=await handler(hash(current.account.player),data);
          return json(result.status,result.body,{},cookies);
        }catch{
          log('API '+path+': almacén no disponible');
          if(path==='/api/casino')return json(503,{error:t('El Salón compartido no está disponible ahora mismo.')},{},cookies);
          return json(503,{error:t('El panel de amigos no está disponible ahora mismo.')},{},cookies);
        }
      }
      // Avisos push de amigos y duelos (lib/avisos.mjs): solo con cuenta. El reloj de Supabase llama a avisos-enviar cada 15 minutos.
      if(path==='/api/avisos-enviar'){
        if(!pushSecret)return json(503,{error:'Avisos no configurados'});
        if(!allowed(request,pushSecret))return json(401,{error:t('No autorizado')});
        return request.method==='POST'?json(200,await avisos.tick()):json(405,{error:t('Usa POST')});
      }
      if(path==='/api/avisos'){
        if(request.method==='GET')return json(200,await avisos.config());
        if(request.method!=='POST')return json(405,{error:t('Usa POST')});
        if(foreign(request))return json(403,{error:t('Origen no permitido')});
        const {data,error}=await body(request);if(error)return error;
        const current=await session(request),cookies=current?.cookies||[];
        if(!current?.account?.player){
          const device=deviceOf(request);
          if(device&&!current?.account){await avisos.leave(device);cookies.push(cookie(request,DEVICE_COOKIE,'',0))}
          return json(401,{error:t('Entra con tu cuenta para recibir avisos de tus amigos.')},{},cookies);
        }
        if(data.player&&data.player!==current.account.player)return json(409,{error:t('La cuenta ha cambiado. Vuelve a abrir el juego.')},{},cookies);
        try{
          const result=await avisos.handle(hash(current.account.player),data,deviceOf(request));
          if('device' in result)cookies.push(cookie(request,DEVICE_COOKIE,result.device||'',result.device?PLAYER_COOKIE_MAX_AGE:0));
          return json(result.status,result.body,{},cookies);
        }catch{log('API /api/avisos: fallo al guardar');return json(503,{error:t('No se ha podido guardar ahora mismo. Inténtalo de nuevo.')},{},cookies)}
      }
      // Lobby: vale la cuenta de la sesión o, sin ella, la cookie del jugador (invitados). Sin ninguna de las dos, 401.
      if(path==='/api/lobby'){
        if(request.method!=='POST')return json(405,{error:t('Usa POST')});
        if(foreign(request))return json(403,{error:t('Origen no permitido')});
        const {data,error}=await body(request,LOBBY_BODY);if(error)return error;
        const current=await session(request),cookies=current?.cookies||[];
        const own=current?.account?.player||null,player=own||validPlayer(readCookie(request,PLAYER_COOKIE));
        if(!player)return json(401,{error:t('Entra al juego para acceder al lobby.')},{},cookies);
        // Si el almacén falla (por ejemplo, las tablas del lobby aún no existen en Supabase), el resto del juego sigue funcionando.
        try{
          const result=await lobby({player:hash(player),account:!!own,app:request.headers.get('x-faraday-app')==='ios'},data);
          return json(result.status,result.body,{},cookies);
        }catch(error){log('API /api/lobby:',error?.message||error);return json(503,{error:t('El lobby no está disponible ahora mismo.')},{},cookies)}
      }
      // Denunciar y bloquear (lib/moderacion.mjs): también sin cuenta, porque un invitado puede estar en el lobby y en un duelo.
      if(path==='/api/moderacion'){
        if(request.method!=='POST')return json(405,{error:t('Usa POST')});
        if(foreign(request))return json(403,{error:t('Origen no permitido')});
        const {data,error}=await body(request,MAX_BODY,false);if(error)return error;
        const current=await session(request),cookies=current?.cookies||[];
        const own=current?.account?.player||null,player=own||validPlayer(readCookie(request,PLAYER_COOKIE));
        if(!player)return json(401,{error:t('Entra al juego para denunciar o bloquear.')},{},cookies);
        try{const result=await moderation.handle({player:hash(player),account:!!own},data);return json(result.status,result.body,{},cookies)}
        catch(error){log('API /api/moderacion:',error?.message||error);return json(503,{error:t('No se ha podido enviar ahora mismo. Inténtalo de nuevo.')},{},cookies)}
      }
      // La página de las denuncias. A quien no puede entrar no le contesta nada propio: acaba en el 404 de abajo, como una ruta inventada.
      if(path==='/api/denuncias'){const page=await reportsPage?.(request);if(page)return page}
      if(path==='/api/ascension'){
        if(request.method!=='POST')return json(405,{error:t('Usa POST')});
        if(foreign(request))return json(403,{error:t('Origen no permitido')});
        const {data,error}=await body(request);if(error)return error;
        const current=await session(request),guest=validPlayer(readCookie(request,PLAYER_COOKIE));
        const player=current?.account?.player||guest||randomUUID(),cookies=[...(current?.cookies||[])];
        if(player!==guest)cookies.push(playerCookie(request,player));
        try{
          const result=await ascension(hash(player),data,Boolean(current?.account?.player));
          return json(result.status,result.body,{},cookies);
        }catch(error){log('API /api/ascension:',error?.message||error);return json(503,{error:t('Ascensión no está disponible ahora mismo. Inténtalo de nuevo en unos minutos.')},{},cookies)}
      }
      if(path==='/api/tendencias'||path==='/api/continuacion'){
        if(request.method!=='POST')return json(405,{error:t('Usa POST')});
        if(foreign(request))return json(403,{error:t('Origen no permitido')});
        const {data,error}=await body(request);if(error)return error;
        const current=await session(request);
        const guest=validPlayer(readCookie(request,PLAYER_COOKIE));
        const player=current?.account?.player||guest||randomUUID();
        const cookies=[...(current?.cookies||[])];
        if(player!==guest)cookies.push(playerCookie(request,player));
        try{
          if(path==='/api/continuacion'){
            const handler=data.mode==='archivo-vivo'?archivoVivo:data.mode==='ascension'?ascension.continuation:continuations.handle;
            const dataBody=await handler(hash(player),data,Boolean(current?.account?.player));
            return json(200,dataBody,{},cookies);
          }
          const result=await trends(hash(player),data,Boolean(current?.account?.player));
          return json(result.status,result.body,{},cookies);
        }catch(error){
          if(path==='/api/continuacion'){
            log('API /api/continuacion:',error?.message||error);
            return json(error.status||503,{error:error.status?error.message:t('Los anuncios para continuar no están disponibles ahora.')},{},cookies);
          }
          log('API /api/tendencias:',error?.message||error);
          if(error.status)return json(error.status,{error:error.message},{},cookies);
          return json(503,{error:t('Traza la tendencia no está disponible ahora mismo')}, {},cookies);
        }
      }
      // El aviso de Stripe se comprueba por firma y no por origen.
      if(path==='/api/stripe'){
        if(request.method!=='POST')return json(405,{error:t('Usa POST')});
        const raw=await request.text();if(raw.length>MAX_STRIPE)return json(413,{error:t('Solicitud demasiado grande')});
        const done=await billing.webhook(raw,request.headers.get('stripe-signature'),originOf(request));return json(done.status,done.body);
      }
      // Lo mismo el de Apple (App Store Server Notifications): lo firma Apple.
      if(path==='/api/apple'){
        if(request.method!=='POST')return json(405,{error:t('Usa POST')});
        const raw=await request.text();if(raw.length>65536)return json(413,{error:t('Solicitud demasiado grande')});
        const done=await purchases.webhook(raw);return json(done.status,done.body);
      }
      if(path.startsWith('/api/auth/'))return await authRoute(request,url,path.slice(10));
      if(path==='/api/calendar')return json(200,traducirCalendario(await currentCalendar()));
      if(path==='/daily-content.js')return new Response('window.DAILY_CALENDAR = '+JSON.stringify(traducirCalendario(await currentCalendar()))+'; window.PILOT_DAYS = window.DAILY_CALENDAR.days;',{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'}});
      // Las jornadas que aún no han salido no se sirven: llevan la cifra. La generación y la publicación no pasan por aquí.
      if(path==='/api/day'){const today=madridDate(new Date(clock())),date=url.searchParams.get('date')||today,day=date>today?null:await loadDay(date);return day?json(200,traducirDía(day)):json(404,{error:t('No hay una edición verificada para esta fecha')})}
      if(path==='/api/answers'||path==='/api/daily-scores'||path==='/api/jugador'||path==='/api/duelo'||path==='/api/liga'||path==='/api/referido'){
        if(request.method!=='POST')return json(405,{error:t('Usa POST')});
        if(foreign(request))return json(403,{error:t('Origen no permitido')});
        const {data,error}=await body(request,path==='/api/duelo'?DUEL_BODY:MAX_BODY,'cuerpo');if(error)return error;
        if(path==='/api/duelo'){
          // Si el almacén falla (por ejemplo, la tabla duels aún no existe en Supabase), el resto del juego sigue funcionando.
          try{const result=await duels.handle(data);return json(result.status,result.body)}
          catch(error){log('API /api/duelo:',error?.message||error);return json(503,{error:t('Los duelos no están disponibles ahora mismo')})}
        }
        if(path==='/api/liga'){
          // Igual que los duelos: si la tabla aún no existe en Supabase, las ligas se apagan y el resto sigue.
          try{const result=await leagues.handle(data);return json(result.status,result.body)}
          catch(error){log('API /api/liga:',error?.message||error);return json(503,{error:t('Las ligas no están disponibles ahora mismo')})}
        }
        if(path==='/api/referido'){
          // Igual que las ligas: si las tablas aún no existen en Supabase, el Circuito se apaga y el resto sigue.
          try{
            const result=await referrals.handle(data);let cookies=[];
            // Con cuenta, los premios del Circuito los reparte el servidor (decisión 0064): faradios, cofres y batería.
            if(result.status===200&&(data.action==='estado'||data.action==='reclamar')){
              const current=await session(request).catch(()=>null),own=current?.account?.player;cookies=current?.cookies||[];
              if(own&&typeof data.player==='string'&&own.toLowerCase()===data.player.toLowerCase()){
                const paid=await community.referral(hash(own),{prizes:result.body.prizes||[],connections:result.body.connections,current:result.body.current||[],boost:REFERRAL_RULES.currentCharge,friends:REFERRAL_RULES.currentFriends});
                if(paid)result.body.server=paid;
              }
            }
            return json(result.status,result.body,{},cookies);
          }
          catch(error){log('API /api/referido:',error?.message||error);return json(503,{error:t('El Circuito de amigos no está disponible ahora mismo')})}
        }
        if(path==='/api/jugador')return await identify(request,data);
        return path==='/api/answers'?await answers(data):await dailyScores(data);
      }
      return json(404,{error:t('Ruta no disponible')});
    }catch(error){
      log(`API ${path}:`,error?.message||error);
      if(error instanceof AuthDown)return json(503,{error:t('No podemos comprobar tu sesión ahora mismo. Inténtalo de nuevo.')});
      if(error.code==='sin-lectura')return json(503,{error:error.message,code:error.code});
      return json(500,{error:t('No se pudo procesar la solicitud')})
    }
  }
  return {handle,store};
}
