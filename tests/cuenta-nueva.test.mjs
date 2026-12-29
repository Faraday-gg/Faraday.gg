// Lo hecho sin cuenta que se recoge al crearla, el margen de 10 minutos tras la medianoche, las jornadas futuras y lo que
// deja de contar al borrar la cuenta (votos y denuncias).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {memoryCommunity} from '../lib/comunidad.mjs';
import {fileModeration} from '../lib/moderacion-store.mjs';
import {memoryDuels} from '../lib/duelos.mjs';
import {dailyIds,MISSIONS,DAY_SET,mondayOf} from '../lib/misiones.mjs';
import {getDay} from '../content-engine.mjs';

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-alta-'));
let clock=0;const at=(date,time='10:00')=>Date.parse(`${date}T${time}:00+01:00`);
const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const store=fileStore(path.join(directory,'answers.json'));store.duels=memoryDuels();
const api=createApi({store,persistDays:false,now:()=>clock,auth,log:()=>{}});
async function call(route,body,player){
  const headers={'Content-Type':'application/json'};if(player)headers.cookie='faraday_sesion='+player;
  const response=await api.handle(new Request('http://casi.test/api/'+route,body?{method:'POST',headers,body:JSON.stringify(body)}:{headers}));
  return {status:response.status,data:await response.json()};
}
const progress=(action,player,extra={})=>call('progreso',{action,...extra},player);
const questions=date=>getDay(date,{persist:false}).questions;
async function play(player,date,list=questions(date)){for(const q of list)assert.equal((await call('answers',{question:q.id,player,guess:q.answer})).status,200)}
const mission=async(player,id)=>(await progress('estado',player)).data.missions.find(one=>one.id===id);
const coins=async player=>(await progress('leer',player)).data.coins;

try{
  // Un día cuyas tres misiones son reto, archivo y «a menos de 1,25×».
  let day='2026-11-20';while(!['reto-hoy','archivo','cerca-125'].every(id=>dailyIds(day).includes(id)))day=new Date(Date.parse(day+'T12:00:00Z')+86400000).toISOString().slice(0,10);
  const before=new Date(Date.parse(day+'T12:00:00Z')-86400000).toISOString().slice(0,10),old='2026-11-10';
  const browser=claimed=>({v:1,missions:{day:{key:day,ids:dailyIds(day),progress:{},claimed},week:{key:mondayOf(day),ids:[],progress:{},claimed:[]}}});
  // Sin cuenta: una jornada antigua hace días (no cuenta para hoy) y, hoy, el reto y uno del archivo.
  const ana=randomUUID(),eva=randomUUID();
  for(const player of [ana,eva]){clock=at(old);await play(player,'2026-11-09');clock=at(day);await play(player,day);await play(player,before)}
  assert.equal((await progress('guardar',ana,{state:browser([]),delta:100})).status,200);
  const start=await coins(ana);
  for(const id of dailyIds(day))assert.equal((await mission(ana,id)).done,true,'Hecha sin cuenta: '+id);
  let paid=0;
  for(const id of dailyIds(day)){const r=await progress('mision',ana,{id});assert.equal(r.status,200,id);paid+=r.data.amount+(r.data.bonus||0);assert.equal((await progress('mision',ana,{id})).status,409,'Una sola vez')}
  assert.equal(paid,dailyIds(day).reduce((sum,id)=>sum+MISSIONS[id].coins,DAY_SET));assert.equal(await coins(ana),start+paid);
  // Con dos ya recogidas sin cuenta: esas no se pagan otra vez y la tercera trae el premio de las tres.
  const [one,two,three]=dailyIds(day);
  assert.equal((await progress('guardar',eva,{state:browser([one,two]),delta:100})).status,200);
  assert.equal((await progress('mision',eva,{id:one})).status,409);assert.equal((await progress('mision',eva,{id:two})).status,409);
  const last=await progress('mision',eva,{id:three});assert.equal(last.data.amount,MISSIONS[three].coins);assert.equal(last.data.bonus,DAY_SET);
  // Lo de otro día no cuenta para hoy.
  const leo=randomUUID();clock=at(old);await play(leo,'2026-11-09');clock=at(day);await progress('guardar',leo,{state:browser([]),delta:100});
  assert.ok((await progress('estado',leo)).data.missions.filter(m=>m.scope==='day').every(m=>m.progress===0));

  // Medianoche: empezado antes y acabado en los 10 primeros minutos, es el reto de su día.
  const next=new Date(Date.parse(day+'T12:00:00Z')+86400000).toISOString().slice(0,10),tres=questions(next);
  const sol=randomUUID(),tarde=randomUUID();
  clock=at(day);for(const player of [sol,tarde])await progress('guardar',player,{state:{v:1},delta:0});
  for(const player of [sol,tarde]){clock=at(next,'23:59');await play(player,next,tres.slice(0,2))}
  const after=new Date(Date.parse(next+'T12:00:00Z')+86400000).toISOString().slice(0,10);
  clock=at(after,'00:05');await play(sol,next,tres.slice(2));
  let r=await progress('premio',sol,{day:next});assert.equal(r.data.reason,'reto');assert.ok(r.data.amount>20);
  const today=(await progress('estado',sol)).data;
  assert.equal(today.missions.find(m=>m.id==='reto-hoy').progress,0,'El reto de ayer no marca la misión de hoy');assert.equal(today.streak,1);
  clock=at(after,'00:11');await play(tarde,next,tres.slice(2));
  assert.equal((await progress('premio',tarde,{day:next})).data.reason,'archivo','Pasado el margen');
  // Empezado después de medianoche no tiene margen.
  const noa=randomUUID();clock=at(after,'00:01');await progress('guardar',noa,{state:{v:1},delta:0});await play(noa,next);
  assert.equal((await progress('premio',noa,{day:next})).data.reason,'archivo');

  // Las jornadas que aún no han salido no se sirven.
  clock=at(day);assert.equal((await call('day?date='+day)).status,200);assert.equal((await call('day?date='+next)).status,404);

  // Borrar la cuenta: su voto se resta y sus denuncias dejan de contar para ocultar sin revisión.
  const community=memoryCommunity(),voter='a'.repeat(64),author='b'.repeat(64),alias='c'.repeat(64);
  await community.saveProgress(author,{},100,day,0,100);await community.saveProgress(voter,{},100,day,0,100);
  await community.propose({id:'p1',round:'2027-01-04',player:author,name:'A',avatar:{},title:'¿Cuántas?',unit:'x',note:'',createdAt:1},50,3,day);
  await community.vote('p1','2027-01-04',voter,10,day);await community.erase(voter,alias,{dry:false});
  assert.equal((await community.proposal('p1')).votes,0);
  const moderation=fileModeration();
  for(const reporter of ['d','e','f']){
    await moderation.report({reporter:reporter.repeat(64),target:author,kind:'pregunta',ref:'p1',reason:'x',name:'',body:'',note:'',account:true},{max:9,targetMax:9,at:1});
    await moderation.erase(reporter.repeat(64),alias.slice(1)+reporter);
  }
  assert.deepEqual(await moderation.flagged('pregunta',3),[]);
  console.log('OK: misiones de antes de la cuenta, margen de medianoche, jornadas futuras y borrado de votos y denuncias.');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
