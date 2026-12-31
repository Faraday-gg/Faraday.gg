// Avisos push que provoca otra persona: te retan a un duelo, te piden amistad o un amigo te ha superado (POST /api/avisos).
// Los del propio jugador (reto del día, racha…) los programa el teléfono (dist/avisos.js) y no pasan por aquí.
//   GET                                 -> {web: clave pública o null, ios: bool}. Todo apagado si faltan las claves o las tablas
//   POST estado                         -> {tipos:{duelo,amistad,superado}, aparato: bool}
//   POST alta  {aparato, zona, tipos?}  -> apunta este aparato y enciende esos tipos
//   POST tipos {tipos:{duelo:false…}}   -> enciende o apaga; con todos apagados se borran los aparatos
//   POST baja                           -> olvida este aparato
// Reglas (informe de avisos, apartados 5.3 a 5.5): todo apagado de entrada, silencio de 21:00 a 9:00 en la hora del aparato, dos
// al día y siete a la semana, y en el aviso solo el nombre público de un amigo: nunca mensajes, edad ni pagos.
import {createHash,randomBytes} from 'node:crypto';
import {madridDate} from '../content-engine.mjs';
import {cleanText,filterWords} from './palabras.mjs';
import {GAME_NAMES,gameName} from './duelos-juegos.mjs';
import {missing} from './moderacion.mjs';
import {apodoVisible,conIdioma,de,idiomaActual,marca,traducir} from './idioma.mjs';
import {TYPES} from './avisos-store.mjs';
import {deviceId,readDevice} from './push.mjs';

const t=de('srv-avisos'),m=marca('srv-avisos');
export const DEVICE_COOKIE='faraday_aparato';
export const RULES={
  day:2,week:7,                                    // avisos por jugador, entre todos los tipos
  types:{duelo:[1,3],amistad:[1,3],superado:[1,2]}, // por tipo: al día y a la semana
  wake:9*60,quiet:21*60,                           // minutos del día entre los que puede sonar
  overtaken:[19*60,19*60+30],                      // el resumen; media hora, por si una llamada del reloj se pierde
  duelMs:5*60000,                                  // un reto deja de valer
  devices:5,unseenDays:90,sentDays:30,
  textVersion:1,                                   // súbela si cambia lo que se lee al encenderlos (dist/avisos.js)
  retryMs:300000,readyMs:300000
};
// Siete por tipo: con el día como turno, ninguna se repite en una semana. {n} = el amigo, {j} = el juego.
export const PHRASES={
  duelo:[
    [m('{n} te reta a un duelo'),m('{j}. Te espera unos minutos.')],
    [m('Duelo a la vista: {n}'),m('Ha elegido {j}. Se admite entrar en zapatillas.')],
    [m('{n} quiere medirse contigo'),m('{j}, ahora mismo. Ojo de buen cubero, a tu puesto.')],
    [m('{n} acaba de lanzar el guante'),m('{j}. Recogerlo es cosa de unos minutos.')],
    [m('Alguien ha dicho tu nombre: {n}'),m('Te reta a un duelo de {j}.')],
    [m('{n} contra ti'),m('{j}. La sala está abierta unos minutos.')],
    [m('Saltan chispas: te reta {n}'),m('Duelo de {j}. Sin calculadora, claro.')]],
  amistad:[
    [m('Tienes {s}'),m('Mira quién es antes de aceptar.')],
    [m('Alguien quiere jugar contigo'),m('Tienes {s}.')],
    [m('Llaman al timbre'),m('Tienes {s}. Tú decides si abres.')],
    [m('Tu círculo puede crecer'),m('Tienes {s}.')],
    [m('Un cable nuevo por conectar'),m('Tienes {s}.')],
    [m('Se busca rival de confianza'),m('Y te han elegido. Tienes {s}.')],
    [m('Tienes {s} en Faraday'),m('Te esperan en «Amigos y ligas». Sin prisa.')]],
  superado:[
    [m('{n} por delante'),m('En el reto de hoy. Mañana, otras tres cifras.')],
    [m('El reto de hoy ya tiene novedades'),m('{n} por delante de ti.')],
    [m('Resumen del día'),m('{n} por delante en el reto. Hasta mañana hay tiempo de afinar el ojo.')],
    [m('Más cerca que tú, y mira que era difícil'),m('{n} por delante en el reto de hoy.')],
    [m('Hoy la intuición tenía otro dueño'),m('{n} por delante en el reto.')],
    [m('Por un pelo o por un millón'),m('{n} por delante en el reto de hoy.')],
    [m('Te han pasado por la izquierda'),m('{n} por delante en el reto de hoy. Mañana se empieza de cero.')]]
};
// Lo que enseña el navegador (dist/sw.js) si el reto llega cuando ya no vale.
const LATE=[m('Te han retado a un duelo'),m('Ese reto ya ha caducado. Puedes devolverlo.')];
const clocks=new Map();
// Fecha y minuto del día en una zona, o null si no existe.
export function localTime(ms,zona){
  try{
    if(!clocks.has(zona)){
      if(clocks.size>600)clocks.clear();
      clocks.set(zona,new Intl.DateTimeFormat('en-CA',{timeZone:zona,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}));
    }
    const p=Object.fromEntries(clocks.get(zona).formatToParts(ms).map(({type,value})=>[type,value]));
    return {dia:`${p.year}-${p.month}-${p.day}`,min:p.hour*60+ +p.minute};
  }catch{return null}
}
const zoneOf=value=>typeof value==='string'&&/^[A-Za-z][\w+/-]{1,63}$/.test(value)&&localTime(0,value)?value:null;
const awake=(ms,zona)=>{const time=localTime(ms,zona);return !!time&&time.min>=RULES.wake&&time.min<RULES.quiet};
const ok=body=>({status:200,body}),fail=(status,error,code)=>({status,body:{error,...(code?{code}:{})}});
const publicName=name=>apodoVisible(filterWords(cleanText(name,24)))||t('Un amigo');

// push = lib/push.mjs, o null sin claves. social, duels y leagues: los almacenes de los que sale lo que se cuenta.
export function createAvisos({store,push,social,duels,leagues,moderation,idiomaDeJugador=async()=>'es',scope,now=Date.now,log=console.error}){
  let off=0,readyAt=0;
  // Sin las tablas no hay avisos y el juego sigue igual: se vuelve a mirar a los 5 minutos.
  function down(error){if(missing(error)){off=now()+RULES.retryMs;readyAt=0}else log('Avisos: fallo del servicio')}
  const live=()=>!!push&&now()>=off;
  async function ready(){
    if(!live())return false;
    if(readyAt&&now()-readyAt<RULES.readyMs)return true;
    try{await store.ready();readyAt=now();return true}catch(error){down(error);return false}
  }
  // Un aviso nunca estropea lo que lo provoca.
  const quietly=work=>async(...args)=>{if(!live())return 'apagado';try{return await work(...args)}catch(error){down(error);return 'fallo'}};
  const muted=async player=>!!await moderation?.silenced(player);
  const hidden=async player=>await moderation?.blocked(player)||new Set();

  // Manda un aviso a los aparatos de un jugador que no están en silencio. fill rellena la frase del día y corre ya en el
  // idioma de quien lo recibe: lo que se monte dentro sale en el suyo.
  async function deliver(player,tipo,{ref=null,until,url,fill}){
    const time=now(),all=await store.devices(scope,player);if(!all.length)return 'sin-aparatos';
    const devices=all.filter(one=>one.visto>time-RULES.unseenDays*86400000&&(one.tipo==='web'?push.web:push.ios)&&awake(time,one.zona)).slice(0,RULES.devices);if(!devices.length)return 'silencio';
    const {dia}=localTime(time,devices[0].zona),[typeDay,typeWeek]=RULES.types[tipo];
    const id=await store.reserve({scope,player,tipo,ref,dia},{day:RULES.day,week:RULES.week,typeDay,typeWeek});if(!id)return 'tope';
    const {idioma,titulo,texto,tarde}=conIdioma(await idiomaDeJugador(player),()=>{
      const say=text=>traducir('srv-avisos',text),[titulo,texto]=PHRASES[tipo][Date.parse(dia)/86400000%PHRASES[tipo].length].map(text=>fill(say(text)));
      return {idioma:idiomaActual(),titulo,texto,...(tipo==='duelo'?{tarde:{titulo:say(LATE[0]),texto:say(LATE[1])}}:{})};
    });
    // Un teléfono apagado lo recibe al encenderse: el aviso caduca antes de que empiece su silencio.
    const caduca=device=>Math.min(until,time-time%60000+(RULES.quiet-localTime(time,device.zona).min)*60000);
    let results=[],attempted=false;
    try{
      // Se ha podido apagar un tipo, salir o cambiar de cuenta mientras se preparaba el envío.
      const [prefs,current]=await Promise.all([store.prefs(scope,player),store.devices(scope,player)]);
      if(!prefs?.[tipo]||until<=now())return 'no';
      const active=devices.filter(one=>current.some(row=>row.id===one.id&&row.vinculo===one.vinculo)&&awake(now(),one.zona));
      if(!active.length)return 'sin-aparatos';
      attempted=true;
      results=await push.send(active,{titulo,texto,idioma,tarde,tipo,url,grupo:'amigos',urgente:tipo==='duelo',caduca});
      for(const [i,result] of results.entries())if(result==='muerto')await store.keepOnly(active[i].vinculo,null);
    }
    finally{if(!results.includes('ok'))await store.release(id,attempted)}
    return results.includes('ok')?'enviado':results.every(result=>result==='muerto')?'sin-aparatos':'fallo';
  }

  // Un amigo te reta desde el panel de amigos (lib/social.mjs). Solo mientras el duelo siga esperando rival.
  const challenge=quietly(async({from,to,name,game,code,at=now()})=>{
    const until=at+RULES.duelMs;if(until<=now()||!(await store.prefs(scope,to))?.duelo)return 'no';
    if((await hidden(to)).has(from)||await muted(from)||await muted(to))return 'no';
    if(duels?.waiting&&!(await duels.waiting([code])).includes(code))return 'no';
    const who=()=>publicName(name);
    return await deliver(to,'duelo',{ref:code,until,url:'/?duelo='+code,fill:text=>text.replace('{n}',who).replace('{j}',gameName(Object.hasOwn(GAME_NAMES,game)?game:'estimacion'))});
  });

  // Solicitudes de amistad: un solo aviso con las que haya. Lo que no puede salir ahora (de noche o por el tope) espera al reloj.
  async function pending(player){
    await store.wait(scope,player,false);
    try{return await notifyPending(player)}
    catch(error){await store.wait(scope,player,true);throw error}
  }
  async function notifyPending(player){
    if(!(await store.prefs(scope,player))?.amistad||await muted(player))return 'no';
    const gone=await hidden(player);let count=0;
    for(const row of await social.requests?.(scope,player)??[])if(row.requested_by!==player&&!gone.has(row.requested_by)&&!await muted(row.requested_by))count++;
    if(!count)return 'no';
    // Sin el nombre: quien la manda aún no es amigo y su apodo puede ser cualquiera.
    const what=()=>count===1?t('una solicitud de amistad'):t`${count} solicitudes de amistad`;
    const result=await deliver(player,'amistad',{until:now()+4*3600000,url:'/?aviso=amistad',fill:text=>text.replace('{s}',what)});
    if(result!=='enviado'&&result!=='sin-aparatos')await store.wait(scope,player,true);
    return result;
  }
  const request=quietly(async({to})=>{
    if(!(await store.prefs(scope,to))?.amistad)return 'no';
    await store.wait(scope,to,true);return await pending(to);
  });

  // Quién ha quedado por delante en el reto de hoy. Siete horas atrás, a las 19:00 de cualquier sitio, es el mediodía de su día: el
  // día de Madrid de entonces es el reto que ha jugado hoy, también en América.
  async function summary(player){
    const time=now(),day=madridDate(new Date(time-7*3600000));if(await muted(player))return 'no';
    const own=(await leagues.results([player],day,day))[player]?.[day];if(!Number.isFinite(own))return 'no';
    const gone=await hidden(player),friends=(await social.friends(scope,player)).map(row=>row.first_player===player?row.second_player:row.first_player).filter(one=>!gone.has(one)),ahead=[];
    for(let i=0;i<friends.length;i+=50)for(const [one,days] of Object.entries(await leagues.results(friends.slice(i,i+50),day,day)))if(days[day]<own)ahead.push([one,days[day]]);
    if(!ahead.length)return 'no';
    // Quien ha escondido cuándo juega no sale.
    const profiles=new Map((await social.profiles(scope,ahead.map(([one])=>one))).filter(row=>row.show_activity).map(row=>[row.player_hash,row])),names=[];
    for(const [one] of ahead.sort((a,b)=>a[1]-b[1]))if(profiles.has(one)&&!await muted(one))names.push(profiles.get(one).name);
    if(!names.length)return 'no';
    const who=()=>names.length===1?t`${publicName(names[0])} ha quedado`:names.length===2?t`${publicName(names[0])} y un amigo más han quedado`:t`${publicName(names[0])} y ${names.length-1} amigos más han quedado`;
    return await deliver(player,'superado',{ref:day,until:time+2*3600000,url:'/?aviso=superado',fill:text=>text.replace('{n}',who)});
  }

  // El reloj da dos oportunidades al resumen. La segunda empieza por el otro extremo de la lista.
  async function tick({budgetMs=120000}={}){
    if(!await ready())return {apagado:true};
    const end=Date.now()+budgetMs,done={amistad:0,superado:0},desc=!!(Math.floor(now()/900000)%2);
    const due=rows=>{
      const zones=new Map();for(const {player,zona} of rows)if(!zones.has(player))zones.set(player,zona);
      const [from,to]=RULES.overtaken;
      return [...zones].filter(([,zona])=>{const time=localTime(now(),zona);return time&&time.min>=from&&time.min<to}).map(([player])=>player);
    };
    const each=async(tipo,pages,work)=>{
      if(Date.now()>=end)return;
      for await(const rows of pages){
        const players=tipo==='superado'?due(rows):rows;
        for(let i=0;i<players.length&&Date.now()<end;i+=5)
          done[tipo]+=(await Promise.all(players.slice(i,i+5).map(quietly(work)))).filter(result=>result==='enviado').length;
        if(Date.now()>=end)break;
      }
    };
    try{
      await Promise.all([each('amistad',store.waiting(scope,desc),pending),each('superado',store.overtaken(scope,desc),summary)]
        .map(job=>job.catch(error=>{down(error);done.error=true})));
      const ago=days=>now()-days*86400000;await store.purge(new Date(ago(RULES.sentDays)).toISOString().slice(0,10),ago(RULES.unseenDays));
    }catch(error){down(error);return {...done,error:true}}
    return done;
  }

  // device = el aparato que dice la cookie, o null. Devuelve además `device`: el que hay que dejar apuntado (null = quitar la cookie).
  async function handle(player,data,device){
    if(!await ready())return fail(503,t('Los avisos de amigos no están disponibles ahora mismo.'),'apagado');
    try{
      const state=async()=>{
        const [prefs,devices]=await Promise.all([store.prefs(scope,player),store.devices(scope,player)]);
        return {tipos:Object.fromEntries(TYPES.map(tipo=>[tipo,!!prefs?.[tipo]])),aparato:!!device&&devices.some(one=>one.vinculo===device)};
      };
      // Encender lo ya encendido no cambia la fecha: es la del sí del jugador.
      const change=async wanted=>{
        const prefs=await store.prefs(scope,player),next={};
        for(const tipo of TYPES)if(typeof wanted?.[tipo]==='boolean'&&wanted[tipo]!==!!prefs?.[tipo])next[tipo]=wanted[tipo]?new Date(now()).toISOString():null;
        if(Object.keys(next).length||!prefs)await store.setPrefs(scope,player,next,RULES.textVersion);
        if(next.amistad===null)await store.wait(scope,player,false);
      };
      if(data.action==='estado')return ok(await state());
      if(data.action==='alta'){
        const row=readDevice(data.aparato),zona=zoneOf(data.zona);if(!row||!(row.tipo==='web'?push.web:push.ios))return fail(400,t('Este aparato no puede recibir avisos.'));
        if(!zona)return fail(400,t('Zona horaria no válida.'));
        const types=Array.isArray(data.tipos)?data.tipos.filter(tipo=>TYPES.includes(tipo)):[];
        if(types.length)await change({});
        // Sin nada encendido no hay motivo para guardar el aparato.
        else{const body=await state();if(!Object.values(body.tipos).some(Boolean))return {...ok({...body,aparato:false}),device:null}}
        const id=deviceId(row),token=randomBytes(32).toString('hex'),vinculo=createHash('sha256').update(token).digest('hex');
        if(!await store.register(scope,player,{id,vinculo,...row,zona,visto:now()},RULES.devices))return fail(409,t('No se ha podido apuntar este aparato.'));
        if(device)await store.keepOnly(device,null); // La dirección anterior ya no recibe avisos.
        device=vinculo;
        if(types.length)await change(Object.fromEntries(types.map(tipo=>[tipo,true])));
        return {...ok(await state()),device:token};
      }
      if(data.action==='tipos'){
        await change(data.tipos);const body=await state();
        if(Object.values(body.tipos).some(Boolean))return ok(body);
        await store.removeAll(scope,player);return {...ok({...body,aparato:false}),device:null};
      }
      if(data.action==='baja'){if(device)await store.keepOnly(device,null);device=null;return {...ok(await state()),device:null}}
      return fail(400,t('Acción no válida.'));
    }catch(error){
      if(!missing(error))throw error;
      down(error);return fail(503,t('Los avisos de amigos no están disponibles ahora mismo.'),'sin-migracion');
    }
  }
  return {
    handle,tick,challenge,request,
    async config(){return await ready()?{web:push.web,ios:push.ios}:{web:null,ios:false}},
    // Este aparato ya no es de quien era: ha salido, ha entrado otro o se ha borrado la cuenta. player = quién lo usa ahora (hash) o null.
    // Vale también sin claves: puede quedar algo guardado de cuando las había.
    async leave(device,player=null){if(now()<off)return;try{await store.keepOnly(device,player)}catch(error){down(error)}}
  };
}
