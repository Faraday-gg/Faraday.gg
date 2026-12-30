// Almacén de los avisos push (lib/avisos.mjs). Los dos exponen lo mismo. `tipos` = {duelo, amistad, superado}, cada uno con la fecha
// (ISO) en que se encendió o null.
//   ready()                          -> falla si faltan las tablas
//   prefs(scope,player)              -> {duelo, amistad, superado} o null
//   setPrefs(scope,player,tipos,texto) -> guarda los tipos que lleguen; texto = versión de lo que se leyó al encenderlos
//   devices(scope,player)            -> [{id, tipo, destino, p256dh, auth, zona, visto}], el último usado primero
//   register(scope,player,row,max)   -> apunta o renueva un aparato propio y quita los que pasen de max
//   remove(id) · removeAll(scope,player) · keepOnly(vinculo,player) -> baja por la cookie de esa instalación
//   reserve(row,limits)              -> apunta un aviso si cabe en los topes y no se ha mandado ya: su número, o null
//   release(id,attempted)            -> libera el cupo y conserva los intentos fallidos para limitar los reintentos
//   wait(scope,player,on) · waiting(scope,desc) -> páginas de jugadores con solicitudes por avisar
//   overtaken(scope,desc)            -> páginas de [{player, zona}] de quien quiere saber si le han superado
//   purge(before,unseen)             -> borra los apuntes y los aparatos viejos
//   erase(player)
import fs from 'node:fs';
import path from 'node:path';

export const TYPES=['duelo','amistad','superado'];
const copy=value=>structuredClone(value??null);

export function fileAvisos(file=null){
  let data={prefs:{},devices:{},sent:[],seq:0};
  if(file){try{data={...data,...JSON.parse(fs.readFileSync(file,'utf8'))}}catch(error){if(error.code!=='ENOENT')throw error}}
  const save=()=>{if(!file)return;fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file)};
  const key=(scope,player)=>scope+':'+player,own=(scope,player)=>Object.values(data.devices).filter(row=>row.scope===scope&&row.player===player).sort((a,b)=>b.visto-a.visto);
  const before=(dia,days)=>new Date(Date.parse(dia)-days*86400000).toISOString().slice(0,10);
  return {
    async ready(){},
    async prefs(scope,player){return copy(data.prefs[key(scope,player)]?.tipos)},
    async setPrefs(scope,player,tipos,texto){const row=data.prefs[key(scope,player)]??={scope,player,tipos:{duelo:null,amistad:null,superado:null},espera:false};Object.assign(row.tipos,tipos);row.texto=texto;save()},
    async devices(scope,player){return copy(own(scope,player))},
    async register(scope,player,row,max){
      const old=data.devices[row.id];if(old&&(old.scope!==scope||old.player!==player))return false;
      data.devices[row.id]={...row,scope,player};for(const extra of own(scope,player).slice(max))delete data.devices[extra.id];save();return true;
    },
    async remove(id){delete data.devices[id];save()},
    async removeAll(scope,player){for(const row of own(scope,player))delete data.devices[row.id];save()},
    async keepOnly(vinculo,player){for(const row of Object.values(data.devices))if(row.vinculo===vinculo&&row.player!==player){delete data.devices[row.id];save()}},
    async reserve({scope,player,tipo,ref,dia},{day,week,typeDay,typeWeek}){
      const recent=data.sent.filter(row=>row.scope===scope&&row.player===player&&row.dia>before(dia,7));
      if(recent.filter(row=>row.fallido&&row.dia===dia&&row.tipo===tipo).length>=3)return null;
      const mine=recent.filter(row=>!row.fallido),same=mine.filter(row=>row.tipo===tipo),today=rows=>rows.filter(row=>row.dia===dia).length;
      if(ref&&same.some(row=>row.ref===ref)||mine.length>=week||today(mine)>=day||same.length>=typeWeek||today(same)>=typeDay)return null;
      const id=++data.seq;data.sent.push({id,scope,player,tipo,ref:ref??null,dia});save();return id;
    },
    async release(id,attempted){
      if(attempted){const row=data.sent.find(row=>row.id===id);if(row){row.fallido=true;row.ref=null}}
      else data.sent=data.sent.filter(row=>row.id!==id);
      save();
    },
    async wait(scope,player,on){const row=data.prefs[key(scope,player)];if(row){row.espera=on;save()}},
    async *waiting(scope){yield Object.values(data.prefs).filter(row=>row.scope===scope&&row.espera).map(row=>row.player)},
    async *overtaken(scope){yield Object.values(data.devices).filter(row=>row.scope===scope&&data.prefs[key(scope,row.player)]?.tipos.superado).sort((a,b)=>b.visto-a.visto).map(({player,zona})=>({player,zona}))},
    async purge(day,unseen){data.sent=data.sent.filter(row=>row.dia>=day);for(const row of Object.values(data.devices))if(row.visto<unseen)delete data.devices[row.id];save()},
    async erase(player){
      data.sent=data.sent.filter(row=>row.player!==player);
      for(const table of ['prefs','devices'])data[table]=Object.fromEntries(Object.entries(data[table]).filter(([,row])=>row.player!==player));
      save();
    }
  };
}

// Supabase por REST, con el `call` y el `endpoint` de lib/stores.mjs. Tablas: migración 20261230130000_avisos.
export function supabaseAvisos({call,endpoint,pageSize=1000}){
  const json={'Content-Type':'application/json'},url=(table,params)=>endpoint(table)+'?'+new URLSearchParams(params);
  const get=async(table,params)=>(await call(url(table,params))).json(),PREFS='avisos_preferencias',DEVICES='avisos_aparatos';
  const send=(table,params,method,body,prefer='return=minimal')=>call(url(table,params),{method,headers:{...json,Prefer:prefer},...(body&&{body:JSON.stringify(body)})});
  const owner=(scope,player)=>({scope:'eq.'+scope,player_hash:'eq.'+player});
  // Al avisar se vacía la espera. Con offset se saltarían filas. De los aparatos del último jugador
  // solo importa el más reciente, que ya ha salido en esta página aunque los demás queden en la siguiente.
  async function* pages(table,params,desc){
    const limit=Math.min(pageSize,500),order='player_hash.'+(desc?'desc':'asc')+(table===DEVICES?',visto.desc,id':'');
    let cursor;
    for(;;){
      const page=await get(table,{...params,order,limit:String(limit),...(cursor&&{player_hash:(desc?'lt.':'gt.')+cursor})});
      if(page.length)yield page;
      if(page.length<limit)return;
      cursor=page.at(-1).player_hash;
    }
  }
  return {
    async ready(){await get(PREFS,{select:'scope',limit:'1'})},
    async prefs(scope,player){return (await get(PREFS,{...owner(scope,player),select:TYPES.join(','),limit:'1'}))[0]??null},
    async setPrefs(scope,player,tipos,texto){await send(PREFS,{on_conflict:'scope,player_hash'},'POST',{scope,player_hash:player,...tipos,texto},'resolution=merge-duplicates,return=minimal')},
    async devices(scope,player){return (await get(DEVICES,{...owner(scope,player),select:'id,vinculo,tipo,destino,p256dh,auth,zona,visto',order:'visto.desc,id',limit:'20'})).map(row=>({...row,visto:Date.parse(row.visto)}))},
    async register(scope,player,{visto,...row},max){
      const fields={...row,visto:new Date(visto).toISOString()},mine=owner(scope,player);
      // El conflicto nunca cambia de dueño. También si dos altas llegan a la vez.
      const added=await (await send(DEVICES,{on_conflict:'id',select:'id'},'POST',{...fields,scope,player_hash:player},'resolution=ignore-duplicates,return=representation')).json();
      if(!added.length&&!(await (await send(DEVICES,{...mine,id:'eq.'+row.id,select:'id'},'PATCH',fields,'return=representation')).json()).length)return false;
      const old=(await get(DEVICES,{...mine,select:'id',order:'visto.desc,id',offset:String(max),limit:'50'})).map(one=>one.id);
      if(old.length)await send(DEVICES,{...mine,id:`in.(${old.join(',')})`},'DELETE');
      return true;
    },
    async remove(id){await send(DEVICES,{id:'eq.'+id},'DELETE')},
    async removeAll(scope,player){await send(DEVICES,owner(scope,player),'DELETE')},
    async keepOnly(vinculo,player){await send(DEVICES,{vinculo:'eq.'+vinculo,...(player?{player_hash:'neq.'+player}:{})},'DELETE')},
    // Todo en una función, con cerrojo por jugador: dos avisos a la vez no se saltan los topes.
    async reserve({scope,player,tipo,ref,dia},{day,week,typeDay,typeWeek}){
      return (await call(endpoint('rpc/aviso_reservar'),{method:'POST',headers:json,body:JSON.stringify({p_scope:scope,p_player:player,p_tipo:tipo,p_ref:ref??null,p_dia:dia,p_max_dia:day,p_max_semana:week,p_tipo_dia:typeDay,p_tipo_semana:typeWeek})})).json();
    },
    async release(id,attempted){await send('avisos_enviados',{id:'eq.'+id},attempted?'PATCH':'DELETE',attempted?{fallido:true,ref:null}:null)},
    async wait(scope,player,on){await send(PREFS,owner(scope,player),'PATCH',{amistad_espera:on})},
    async *waiting(scope,desc){
      for await(const rows of pages(PREFS,{scope:'eq.'+scope,amistad_espera:'is.true',select:'player_hash'},desc))yield rows.map(row=>row.player_hash);
    },
    async *overtaken(scope,desc){
      const params={scope:'eq.'+scope,select:`player_hash,zona,${PREFS}!inner(superado)`,[PREFS+'.superado']:'not.is.null'};
      for await(const rows of pages(DEVICES,params,desc))yield rows.map(row=>({player:row.player_hash,zona:row.zona}));
    },
    async purge(day,unseen){await send('avisos_enviados',{dia:'lt.'+day},'DELETE');await send(DEVICES,{visto:'lt.'+new Date(unseen).toISOString()},'DELETE')},
    async erase(){} // account_erase
  };
}
