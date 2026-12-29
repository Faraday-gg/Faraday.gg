// Prueba que en los duelos vale el nivel que lleva el servidor, no el que manda el navegador (decisión 0157): con cuenta, el
// guardado; sin cuenta, hasta el que da lo que el servidor sabe que se ha jugado. Decide las apuestas y las clasificatorias.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-nivel-')),hash=player=>createHash('sha256').update(player).digest('hex');
const days={},store=fileStore(path.join(directory,'answers.json'));
const auth={async current(request,read){const player=read(request,'faraday_sesion');return player?{account:{id:'u-'+player,email:'x@y.z',player},cookies:[]}:null}};
const api=createApi({store,persistDays:false,playedDays:async player=>days[player]||0,duelLimit:null,auth,log:()=>{}});
async function post(route,body,player){
  const headers={'Content-Type':'application/json'};if(player)headers.cookie='faraday_sesion='+player;
  const response=await api.handle(new Request('http://casi.test/api/'+route,{method:'POST',headers,body:JSON.stringify(body)}));
  return {status:response.status,data:await response.json()};
}
const duel=(action,player,extra={})=>post('duelo',{action,player,name:'Jugador',level:99,bet:'alto-voltaje',...extra});
const account=async(played,xp)=>{const player=randomUUID();days[hash(player)]=played;await post('progreso',{action:'guardar',state:{v:1,xp},delta:500},player);return player};
const seen=view=>[view.data.players[0].level,view.data.players[0].bet];
try{
  // Dos cuentas nuevas que dicen ser de nivel 99: ni clasificatoria ni apuesta, y el rival ve su nivel de verdad.
  const nueva=await account(0,0),otra=await account(0,0);
  assert.equal((await duel('buscar',nueva,{mode:'ranked'})).status,403);
  let a=await duel('crear',nueva);assert.deepEqual(seen(a),[1,null]);
  let b=await duel('unirse',otra,{code:a.data.code});assert.deepEqual(b.data.players.map(one=>[one.level,one.bet]),[[1,null],[1,null]]);
  assert.equal((await post('progreso',{action:'apostar',duel:a.data.id},nueva)).data.code,'sin-bote');
  // La revancha tampoco se cree el nivel.
  await duel('salir',otra,{id:a.data.id});assert.deepEqual(seen(await duel('revancha',nueva,{id:a.data.id})),[1,null]);
  // Una cuenta con rodaje usa el suyo, aunque el navegador diga menos.
  const veterana=await account(200,4500);assert.deepEqual(seen(await duel('crear',veterana,{level:1,bet:'chispazo'})),[10,'chispazo']);
  assert.equal((await duel('buscar',veterana,{mode:'ranked'})).status,200);
  // Sin cuenta: lo que dice, hasta lo que ha jugado.
  const invitado=randomUUID();assert.deepEqual(seen(await duel('crear',invitado)),[1,null]);
  days[hash(invitado)]=200;assert.deepEqual(seen(await duel('crear',invitado,{level:12,bet:'calambre'})),[12,'calambre']);
  // Si no se puede comprobar, nivel 1 y se juega igual.
  const stats=store.community?.stats;if(stats){store.community.stats=async()=>{throw Error('sin base')};a=await duel('crear',veterana);assert.equal(a.status,200);assert.deepEqual(seen(a),[1,null]);store.community.stats=stats}
  console.log('nivel-servidor: OK');
}finally{fs.rmSync(directory,{recursive:true,force:true})}
