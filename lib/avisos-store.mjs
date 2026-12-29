// Almacén de los avisos push (lib/avisos.mjs). Los dos exponen lo mismo. `tipos` = {duelo, amistad, superado}, cada uno con la fecha
// (ISO) en que se encendió o null.
//   ready()                          -> falla si faltan las tablas
//   prefs(scope,player)              -> {duelo, amistad, superado} o null
//   setPrefs(scope,player,tipos,texto) -> guarda los tipos que lleguen; texto = versión de lo que se leyó al encenderlos
//   devices(scope,player)            -> [{id, tipo, destino, p256dh, auth, zona, visto}], el último usado primero
//   register(scope,player,row,max)   -> apunta el aparato (si era de otro jugador, cambia de dueño) y quita los que pasen de max
//   remove(id) · removeAll(scope,player) · keepOnly(id,player) -> borra el aparato si no es de ese jugador (null = siempre)
//   reserve(row,limits)              -> apunta un aviso si cabe en los topes y no se ha mandado ya: su número, o null
//   release(id)                      -> lo quita, si al final no ha salido
//   wait(scope,player,on) · waiting(scope) -> quién tiene solicitudes de amistad por avisar
//   overtaken(scope)                 -> [{player, zona}] de quien quiere saber si le han superado; un jugador puede salir varias veces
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
    async register(scope,player,row,max){data.devices[row.id]={...data.devices[row.id],...row,scope,player};for(const old of own(scope,player).slice(max))delete data.devices[old.id];save()},
    async remove(id){delete data.devices[id];save()},
    async removeAll(scope,player){for(const row of own(scope,player))delete data.devices[row.id];save()},
    async keepOnly(id,player){if(data.devices[id]&&data.devices[id].player!==player){delete data.devices[id];save()}},
    async reserve({scope,player,tipo,ref,dia},{day,week,typeDay,typeWeek}){
      const mine=data.sent.filter(row=>row.scope===scope&&row.player===player&&row.dia>before(dia,7)),same=mine.filter(row=>row.tipo===tipo),today=rows=>rows.filter(row=>row.dia===dia).length;
      if(ref&&same.some(row=>row.ref===ref)||mine.length>=week||today(mine)>=day||same.length>=typeWeek||today(same)>=typeDay)return null;
      const id=++data.seq;data.sent.push({id,scope,player,tipo,ref:ref??null,dia});save();return id;
    },
    async release(id){data.sent=data.sent.filter(row=>row.id!==id);save()},
    async wait(scope,player,on){const row=data.prefs[key(scope,player)];if(row){row.espera=on;save()}},
    async waiting(scope){return Object.values(data.prefs).filter(row=>row.scope===scope&&row.espera).map(row=>row.player)},
    async overtaken(scope){return Object.values(data.devices).filter(row=>row.scope===scope&&data.prefs[key(scope,row.player)]?.tipos.superado).sort((a,b)=>b.visto-a.visto).map(({player,zona})=>({player,zona}))},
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
  const pages=async(table,params)=>{const rows=[];for(let offset=0;;offset+=pageSize){const page=await get(table,{...params,limit:String(pageSize),offset:String(offset)});rows.push(...page);if(page.length<pageSize)return rows}};
  return {
    async ready(){await get(PREFS,{select:'scope',limit:'1'})},
    async prefs(scope,player){return (await get(PREFS,{...owner(scope,player),select:TYPES.join(','),limit:'1'}))[0]??null},
    async setPrefs(scope,player,tipos,texto){await send(PREFS,{on_conflict:'scope,player_hash'},'POST',{scope,player_hash:player,...tipos,texto},'resolution=merge-duplicates,return=minimal')},
    async devices(scope,player){return (await get(DEVICES,{...owner(scope,player),select:'id,tipo,destino,p256dh,auth,zona,visto',order:'visto.desc',limit:'20'})).map(row=>({...row,visto:Date.parse(row.visto)}))},
    async register(scope,player,{visto,...row},max){
      await send(DEVICES,{on_conflict:'id'},'POST',{...row,scope,player_hash:player,visto:new Date(visto).toISOString()},'resolution=merge-duplicates,return=minimal');
      const old=(await get(DEVICES,{...owner(scope,player),select:'id',order:'visto.desc',offset:String(max),limit:'50'})).map(one=>one.id);
      if(old.length)await send(DEVICES,{id:`in.(${old.join(',')})`},'DELETE');
    },
    async remove(id){await send(DEVICES,{id:'eq.'+id},'DELETE')},
    async removeAll(scope,player){await send(DEVICES,owner(scope,player),'DELETE')},
    async keepOnly(id,player){await send(DEVICES,{id:'eq.'+id,...(player?{player_hash:'neq.'+player}:{})},'DELETE')},
    // Todo en una función, con cerrojo por jugador: dos avisos a la vez no se saltan los topes.
    async reserve({scope,player,tipo,ref,dia},{day,week,typeDay,typeWeek}){
      return (await call(endpoint('rpc/aviso_reservar'),{method:'POST',headers:json,body:JSON.stringify({p_scope:scope,p_player:player,p_tipo:tipo,p_ref:ref??null,p_dia:dia,p_max_dia:day,p_max_semana:week,p_tipo_dia:typeDay,p_tipo_semana:typeWeek})})).json();
    },
    async release(id){await send('avisos_enviados',{id:'eq.'+id},'DELETE')},
    async wait(scope,player,on){await send(PREFS,owner(scope,player),'PATCH',{amistad_espera:on})},
    async waiting(scope){return (await pages(PREFS,{scope:'eq.'+scope,amistad_espera:'is.true',select:'player_hash',order:'player_hash'})).map(row=>row.player_hash)},
    async overtaken(scope){return (await pages(DEVICES,{scope:'eq.'+scope,select:`player_hash,zona,${PREFS}!inner(superado)`,[PREFS+'.superado']:'not.is.null',order:'visto.desc,id'})).map(row=>({player:row.player_hash,zona:row.zona}))},
    async purge(day,unseen){await send('avisos_enviados',{dia:'lt.'+day},'DELETE');await send(DEVICES,{visto:'lt.'+new Date(unseen).toISOString()},'DELETE')},
    async erase(){} // account_erase
  };
}
