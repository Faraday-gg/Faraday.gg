// Preguntas doradas (decisión 0080). De vez en cuando (un 2 %) aparece una pregunta más difícil que las demás, de
// ámbito mundial, y quien se acerca a menos de 1,2× de la cifra real gana un cofre épico (80 %) o legendario (20 %).
// Salen en el reto diario (y por tanto en las ligas) y en los duelos 1 vs 1, normales y clasificatorios.
//
// La cifra real no viaja al navegador: el servidor corrige. Si se falla, nunca se enseña (así no se puede aprender y
// repetir); solo se enseña al acertar. Cada acierto genera un «billete» firmado (HMAC) con el hueco y el cofre que toca:
// con él se cobra el cofre una sola vez (progress.js en el navegador, «cobrar-dorada» en lib/comunidad.mjs con cuenta).
import fs from 'node:fs';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {madridDate} from '../content-engine.mjs';

export const GOLDEN={
  chance:.02,          // probabilidad de que un hueco (una pregunta del reto, una ronda de duelo) sea dorado
  hit:1.2,             // acierto: a menos de 1,2× de la cifra real (el multiplicador del juego, no un porcentaje)
  retries:1,           // un reintento por pregunta, tras ver 2 anuncios (en el navegador)
  prizes:{tormenta:.8,faraday:.2},  // cofre épico (Tormenta) 80 %, cofre legendario (Faraday) 20 %
  dailyCap:3,          // con cuenta, como mucho tres cofres dorados al día
  ticketMs:7*86400000  // un billete se puede cobrar durante una semana
};

const hash=value=>createHash('sha256').update(value).digest('hex');
function load(){
  try{
    const file=JSON.parse(fs.readFileSync(new URL('../content/doradas.json',import.meta.url),'utf8'));
    return Array.isArray(file.questions)?file.questions.filter(q=>q&&typeof q.id==='string'&&Number.isFinite(q.answer)&&q.answer>0):[];
  }catch{return []}
}
export const goldenQuestions=load();
export const goldenById=new Map(goldenQuestions.map(q=>[q.id,q]));

export const factorOf=(guess,answer)=>Math.max(guess/answer,answer/guess);
export const isHit=(guess,answer)=>Number.isFinite(guess)&&guess>0&&factorOf(guess,answer)<GOLDEN.hit;
// Lo que ve el navegador de una pregunta dorada: nunca la cifra real.
export const publicQuestion=q=>({id:q.id,title:q.title,unit:q.unit,category:q.category,golden:true});
// Lo que se enseña al acertar, como en cualquier pregunta: la cifra, el cálculo y las fuentes.
export const revealQuestion=q=>({answer:q.answer,explain:{calc:null,reasoning:null,referenceExpression:q.referenceExpression||'',math:q.math||'',assumptions:q.assumptions||'',
  sources:(q.sources||[]).map(({title,url})=>({title,url}))}});

// Secreto de los sorteos y de los billetes. En Vercel, el mismo que usa el servidor para hablar con Supabase.
const secret=()=>process.env.DORADA_SECRET||process.env.SUPABASE_SECRET_KEY||'faraday-dorada-local';
// Número estable en [0, 1) para (jugador, hueco, motivo): recargar la página no cambia lo que toca.
function unit(player,slot,reason){
  return parseInt(createHmac('sha256',secret()).update(`${reason}|${player}|${slot}`).digest('hex').slice(0,12),16)/2**48;
}
// La pregunta dorada de un hueco para un jugador (hash), o null si ese hueco no es dorado.
export function slotQuestion(player,slot){
  if(!goldenQuestions.length||unit(player,slot,'tirar')>=GOLDEN.chance)return null;
  return goldenQuestions[Math.floor(unit(player,slot,'pregunta')*goldenQuestions.length)];
}
// El cofre que da un acierto en ese hueco: fijo para (jugador, hueco), así no se puede volver a tirar.
export function prizeOf(player,slot){
  return unit(player,slot,'premio')<GOLDEN.prizes.tormenta?'tormenta':'faraday';
}

// Billete firmado: {p: jugador, s: hueco, t: cofre, e: caducidad}. Se cobra una vez por hueco.
const b64=value=>Buffer.from(value).toString('base64url');
const mac=body=>createHmac('sha256',secret()).update(body).digest('base64url');
export function sign(player,slot,now=Date.now()){
  const body=b64(JSON.stringify({p:player,s:slot,t:prizeOf(player,slot),e:now+GOLDEN.ticketMs}));
  return `${body}.${mac(body)}`;
}
export function verify(ticket,now=Date.now()){
  if(typeof ticket!=='string'||ticket.length>400)return null;
  const [body,given]=ticket.split('.');if(!body||!given)return null;
  const wanted=mac(body),a=Buffer.from(given),b=Buffer.from(wanted);
  if(a.length!==b.length||!timingSafeEqual(a,b))return null;
  try{
    const data=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));
    if(typeof data.p!=='string'||typeof data.s!=='string'||!Object.hasOwn(GOLDEN.prizes,data.t)||!(data.e>now))return null;
    return data;
  }catch{return null}
}

// Huecos del reto diario: «reto:AAAA-MM-DD:N» (N = 0, 1 o 2, la pregunta del día que está a punto de salir).
const SLOT=/^reto:(\d{4}-\d{2}-\d{2}):([0-2])$/,PLAYER=/^[a-f0-9-]{36}$/i;
// Ruta POST /api/dorada. Sin estado entre peticiones: lo que decide el servidor sale de (jugador, hueco).
//   tirar     {player, slots:[…]}        → qué huecos son dorados, con su pregunta
//   responder {player, slot, guess}      → si has acertado; si sí, la cifra real, el cálculo y el billete del cofre
export function createGolden({now=Date.now}={}){
  const fail=(status,error)=>({status,body:{error}});
  const today=()=>madridDate(new Date(now()));
  async function handle(data){
    if(typeof data.player!=='string'||!PLAYER.test(data.player))return fail(400,'Jugador no válido');
    const player=hash(data.player.toLowerCase());
    if(data.action==='tirar'){
      const slots=Array.isArray(data.slots)?data.slots.slice(0,3):[],out={};
      for(const slot of slots){
        const match=typeof slot==='string'?SLOT.exec(slot):null;
        // Solo el reto de hoy: el archivo no tiene preguntas doradas.
        if(!match||match[1]!==today())continue;
        const q=slotQuestion(player,slot);if(q)out[slot]=publicQuestion(q);
      }
      return {status:200,body:{golden:out,hit:GOLDEN.hit,prizes:GOLDEN.prizes}};
    }
    if(data.action==='responder'){
      const match=typeof data.slot==='string'?SLOT.exec(data.slot):null;
      if(!match||match[1]!==today())return fail(409,'Esa pregunta dorada ya no está disponible');
      if(!Number.isFinite(data.guess)||data.guess<=0||data.guess>1e30)return fail(400,'Respuesta no válida');
      const q=slotQuestion(player,data.slot);if(!q)return fail(404,'Ahí no hay pregunta dorada');
      if(!isHit(data.guess,q.answer))return {status:200,body:{hit:false}};
      return {status:200,body:{hit:true,prize:prizeOf(player,data.slot),ticket:sign(player,data.slot,now()),...revealQuestion(q)}};
    }
    return fail(400,'Acción no válida');
  }
  return {handle};
}
