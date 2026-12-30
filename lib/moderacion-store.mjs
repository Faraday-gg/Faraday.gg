// Almacén de denuncias, bloqueos y sanciones (lib/moderacion.mjs). Los dos exponen lo mismo:
//   blocks(player)                    -> bloqueos en los que está el jugador, puestos por él o contra él
//   block({blocker,blocked,name,at})  -> apunta el bloqueo (si ya estaba, no cambia nada)
//   unblock(blocker,id)               -> quita uno suyo y lo devuelve, o null
//   report(row,{max,targetMax})       -> {ok,id} | {ok,repeated} | {ok,full} | {error:'tope'}. repeated = ya la mandó esa persona (si es un apodo o una liga retirados, puede volver a mandarla). La primera abierta de cada contenido, y las tres primeras
//                                        de cada pregunta, se guardan siempre: full = ya estaban y son demasiadas contra esa persona
//   recent({from,before})             -> [{id,kind,reason,at}] una denuncia desde esa hora (ms) con un número menor, si la hay
//   open()                            -> [{id,kind,reason,at}] las que están sin revisar, de menor a mayor (1000 como mucho)
//   openReports()                     -> las abiertas con su detalle, de la más antigua a la más nueva: 1000 de cuentas y 1000 de invitados
//                                        como mucho, para que las de invitados no tapen a las otras. account dice de cuáles es
//   doneReports()                     -> las resueltas a mano, de la última a la primera (500 como mucho)
//   sanctionsBy(reasons)              -> {motivo: hasta cuándo (ms)} de las sanciones con uno de esos motivos («denuncia 12»)
//   resolve({id,action,days,at,by,ids},sources) -> {ok,count,target} | {error:'no-existe'} | {error:'accion'} (el nombre de una liga no se sanciona) | {error:'resuelta',status,at,by,target}.
//                                        Una sola vez, con las demás abiertas del mismo contenido que estén en ids, las que se han leído (sin ids, todas). sources = los otros almacenes (solo los usa el de archivos)
//   Las filas son {id,target,kind,ref,reason,name,body,note,at} y, resueltas, {…,status,resolvedAt,resolvedBy}. Nunca llevan quién denunció.
//   retiredNames(player)              -> los apodos que se le han retirado
//   sanction(player)                  -> hasta cuándo (ms) no puede escribir, o null
//   flagged(kind,minimum)             -> refs con al menos `minimum` denuncias abiertas de jugadores con cuenta
//   keepMark(mark,until,at)           -> guarda la huella (del correo o de Apple) de una cuenta sancionada que se borra. Nunca acorta la fecha
//   applyMark(mark,player,at)         -> si hay huella vigente, sanciona al jugador hasta esa fecha (sin acortar otra) y la devuelve; si no, null
//   Las dos borran las huellas caducadas.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {sameName} from './palabras.mjs';

const DAY=86400000,copy=value=>structuredClone(value??null);
const brief=rows=>rows.map(({id,kind,reason,at,created_at})=>({id,kind,reason,at:at??Date.parse(created_at)}));
const enough=(rows,minimum)=>{const counts=new Map();for(const row of rows)counts.set(row.ref,(counts.get(row.ref)||0)+1);return [...counts].filter(([,count])=>count>=minimum).map(([ref])=>ref)};

const DONE=['descartada','retirada','sancionada'];
// Lo que puede volver después de retirado. Un mensaje o una pregunta, no.
const RETURNS=['apodo','liga'];

// Lo mismo que hace report_resolve en la base de datos al retirar, con los almacenes de archivo.
async function withdraw({lobby,social,duels,leagues,casino,community,referrals,ranks},{kind,ref,target},names){
  const [,where,which]=ref.split(':');
  // Quita un mensaje de un estado con versión: si alguien lo cambia a la vez, se vuelve a leer.
  const clean=async(read,write)=>{
    for(let attempt=0;attempt<5;attempt++){
      const row=await read();if(!Array.isArray(row?.state?.chat))return;
      if(await write({...row.state,chat:row.state.chat.filter(one=>String(one.n)!==which)},row.version))return;
    }
    throw Error('No se ha podido quitar el mensaje');
  };
  if(kind==='lobby')await lobby.removeMessage(Number(where),target);
  else if(kind==='duelo')await clean(()=>duels.get(where),(state,version)=>duels.save(state,version));
  else if(kind==='amigo')await social.removeMessage(where,which);
  else if(kind==='salon')await clean(()=>casino.get(where),(state,version)=>casino.put({scope:where,version:version+1,state},version));
  else if(kind==='liga')await leagues.retitle(where,'Liga');
  else if(kind==='pregunta')await community.withdraw(ref);
  // Solo donde siga puesto el apodo denunciado: si ya tiene otro, ese no se toca.
  else if(kind==='apodo')for(const one of [social,leagues,referrals,community,ranks,lobby])await one.rename(target,'Jugador',(now,max)=>names.some(name=>sameName(name,now,max)));
}

export function fileModeration(file=null){
  let data={reports:[],blocks:[],sanctions:{},reasons:{},marks:{},seq:0};
  if(file){try{data={...data,...JSON.parse(fs.readFileSync(file,'utf8'))}}catch(error){if(error.code!=='ENOENT')throw error}}
  const detail=({reporter,account,...row})=>row;
  const sweep=at=>{for(const [mark,until] of Object.entries(data.marks))if(until<=at)delete data.marks[mark]};
  const save=()=>{if(!file)return;fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file)};
  return {
    async blocks(player){return copy(data.blocks.filter(row=>row.blocker===player||row.blocked===player))},
    async block({blocker,blocked,name,at}){
      if(data.blocks.some(row=>row.blocker===blocker&&row.blocked===blocked))return;
      data.blocks.push({id:randomUUID(),blocker,blocked,name,created_at:new Date(at).toISOString()});save();
    },
    async unblock(blocker,id){
      const row=data.blocks.find(one=>one.blocker===blocker&&one.id===id);if(!row)return null;
      data.blocks=data.blocks.filter(one=>one!==row);save();return copy(row);
    },
    async report(row,{max,targetMax,at}){
      const before=data.reports.find(one=>one.reporter===row.reporter&&one.kind===row.kind&&one.ref===row.ref),again=RETURNS.includes(row.kind)&&['retirada','sancionada'].includes(before?.status);
      if(before&&!again)return {ok:true,repeated:true};
      const recent=data.reports.filter(one=>one.at>at-DAY);
      if(recent.filter(one=>one.reporter===row.reporter).length>=max)return {error:'tope'};
      if(recent.filter(one=>one.target===row.target&&one.account===row.account).length>=targetMax&&data.reports.filter(one=>one.status==='abierta'&&one.target===row.target&&one.kind===row.kind&&one.ref===row.ref).length>=(row.kind==='pregunta'?3:1))return {ok:true,full:true};
      if(again)before.ref=before.ref.slice(0,99)+'#'+before.id; // se retiró y ha vuelto: es otra denuncia
      data.reports.push({id:++data.seq,...copy(row),status:'abierta',at});save();return {ok:true,id:data.seq};
    },
    async recent({from,before}){return brief(data.reports.filter(row=>row.at>=from&&row.id<before).slice(0,1))},
    async open(){return brief(data.reports.filter(row=>row.status==='abierta').slice(0,1000))},
    async openReports(){return copy(data.reports.filter(row=>row.status==='abierta').sort((a,b)=>a.at-b.at||a.id-b.id).filter((seen=>row=>++seen[+row.account]<=1000)([0,0])).map(({reporter,...row})=>row))},
    async doneReports(){return copy(data.reports.filter(row=>DONE.includes(row.status)).sort((a,b)=>b.resolvedAt-a.resolvedAt||b.id-a.id).slice(0,500).map(detail))},
    async sanctionsBy(reasons){return Object.fromEntries(Object.entries(data.reasons).filter(([player,reason])=>reasons.includes(reason)&&data.sanctions[player]).map(([player,reason])=>[reason,data.sanctions[player]]))},
    // Mirar y apuntar va seguido, sin await en medio: dos a la vez no pueden encontrarla abierta.
    async resolve({id,action,days=7,at,by=null,ids=null},sources={}){
      const row=data.reports.find(one=>one.id===id);if(!row)return {error:'no-existe'};
      if(row.status!=='abierta')return {error:'resuelta',status:row.status,at:row.resolvedAt??null,by:row.resolvedBy??null,target:row.target};
      if(action==='sancionada'&&row.kind==='liga')return {error:'accion'};
      const {kind,ref,target}=row,same=data.reports.filter(one=>one.status==='abierta'&&one.kind===kind&&one.ref===ref&&one.target===target&&(!ids||one.id===id||ids.includes(one.id)));
      if(action==='sancionada'){data.sanctions[target]=Math.max(at+days*DAY,data.sanctions[target]||0);data.reasons[target]='denuncia '+id}
      for(const one of same)Object.assign(one,{status:action,resolvedAt:at,resolvedBy:by});
      save();if(action!=='descartada')await withdraw(sources,{kind,ref,target},same.map(one=>one.name));
      return {ok:true,count:same.length,target};
    },
    async retiredNames(player){return data.reports.filter(row=>row.target===player&&row.kind==='apodo'&&['retirada','sancionada'].includes(row.status)).map(row=>row.name).filter(Boolean)},
    async sanction(player){return data.sanctions[player]??null},
    async setSanction(player,until){data.sanctions[player]=until;save()},
    async keepMark(mark,until,at){sweep(at);if(until>at)data.marks[mark]=Math.max(until,data.marks[mark]||0);save()},
    async applyMark(mark,player,at){
      sweep(at);const until=data.marks[mark]??null;
      if(until)data.sanctions[player]=Math.max(until,data.sanctions[player]||0);
      save();return until;
    },
    async flagged(kind,minimum){return enough(data.reports.filter(row=>row.kind===kind&&row.status==='abierta'&&row.account),minimum)},
    async list(){return copy(data.reports)},
    async erase(player,alias){
      data.blocks=data.blocks.filter(row=>row.blocker!==player&&row.blocked!==player);delete data.sanctions[player];delete data.reasons[player];
      for(const row of data.reports){
        if(row.target===player)Object.assign(row,{target:alias,ref:row.ref.replaceAll(player,alias),name:'',body:'',note:'',resolvedAt:row.resolvedAt??Date.now(),status:row.status==='abierta'?'cerrada':row.status});
        if(row.reporter===player)Object.assign(row,{reporter:alias,note:'',account:false});
      }
      save();
    }
  };
}

// Supabase por REST, con el `call` y el `endpoint` de lib/stores.mjs. Tablas: migración 20261230100000_moderacion.
export function supabaseModeration({call,endpoint}){
  const json={'Content-Type':'application/json'},url=(table,params)=>endpoint(table)+'?'+new URLSearchParams(params);
  const get=async(table,params)=>(await call(url(table,params))).json();
  // reports.resolved_by llega con la migración 20261231110000_denuncias_una_vez. Sin ella, PostgREST rechaza la columna (42703) y se lee
  // sin saber quién. Se prueba en cada lectura: al pegar la migración empieza a verse sin volver a desplegar.
  const time=value=>value?Date.parse(value):null;
  const reports=async(select,params)=>{
    const rows=await get('reports',{select:select+',resolved_by',...params}).catch(error=>{if(!/42703/.test(String(error?.message)))throw error;return get('reports',{select,...params})});
    return rows.map(({target_hash,created_at,resolved_at,resolved_by,...row})=>({...row,target:target_hash,...(created_at?{at:time(created_at)}:{}),resolvedAt:time(resolved_at),resolvedBy:resolved_by??null}));
  };
  const resolved=row=>({error:'resuelta',status:row.status,at:row.resolvedAt,by:row.resolvedBy,target:row.target});
  const one=async id=>(await reports('id,target_hash,kind,status,resolved_at',{id:'eq.'+id,limit:'1'}))[0];
  return {
    // En dos consultas: así, por muchos que le bloqueen a él, los que ha puesto él no se quedan fuera del tope de filas.
    blocks:async player=>(await Promise.all(['blocker','blocked'].map(side=>get('player_blocks',{select:'id,blocker,blocked,name,created_at',[side]:'eq.'+player,order:'created_at.desc',limit:'1000'})))).flat(),
    async block({blocker,blocked,name}){await call(url('player_blocks',{on_conflict:'blocker,blocked'}),{method:'POST',headers:{...json,Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({blocker,blocked,name})})},
    async unblock(blocker,id){return (await(await call(url('player_blocks',{blocker:'eq.'+blocker,id:'eq.'+id}),{method:'DELETE',headers:{Prefer:'return=representation'}})).json())[0]??null},
    async report(row,{max,targetMax}){
      return await(await call(endpoint('rpc/report_add'),{method:'POST',headers:json,body:JSON.stringify({p_reporter:row.reporter,p_target:row.target,p_kind:row.kind,p_ref:row.ref,p_reason:row.reason,p_name:row.name,p_body:row.body,p_note:row.note,p_account:row.account,p_max:max,p_target_max:targetMax})})).json();
    },
    recent:async({from,before})=>brief(await get('reports',{select:'id,kind,reason,created_at',created_at:'gte.'+new Date(from).toISOString(),id:'lt.'+before,order:'id.asc',limit:'1'})),
    open:async()=>brief(await get('reports',{select:'id,kind,reason,created_at',status:'eq.abierta',order:'id.asc',limit:'1000'})),
    openReports:async()=>(await Promise.all(['is.true','is.false'].map(account=>get('reports',{select:'id,target_hash,kind,ref,reason,name,body,note,account,created_at',status:'eq.abierta',account,order:'created_at.asc,id.asc',limit:'1000'})))).flat()
      .map(({target_hash,created_at,...row})=>({...row,target:target_hash,at:time(created_at)})).sort((a,b)=>a.at-b.at||a.id-b.id),
    doneReports:()=>reports('id,target_hash,kind,ref,name,body,status,resolved_at',{status:`in.(${DONE.join(',')})`,order:'resolved_at.desc,id.desc',limit:'500'}),
    // De cien en cien, para que la dirección no sea demasiado larga.
    async sanctionsBy(reasons){
      const parts=[];for(let i=0;i<reasons.length;i+=100)parts.push(reasons.slice(i,i+100));
      const rows=(await Promise.all(parts.map(part=>get('sanctions',{select:'until,reason',reason:`in.(${part.map(one=>`"${one}"`).join(',')})`})))).flat();
      return Object.fromEntries(rows.map(row=>[row.reason,time(row.until)]));
    },
    // Se mira antes si sigue abierta: hasta que se pegue la migración, la función la resolvería otra vez.
    async resolve({id,action,days=7,by=null,ids=null}){
      const row=await one(id);if(!row)return {error:'no-existe'};
      if(row.status!=='abierta')return resolved(row);
      if(action==='sancionada'&&row.kind==='liga')return {error:'accion'};
      const ask=async more=>(await call(endpoint('rpc/report_resolve'),{method:'POST',headers:json,body:JSON.stringify({p_report:id,p_action:action,...(action==='sancionada'?{p_days:days}:{}),...more})})).json();
      let done;
      // PGRST202 = falta la migración, no hay ninguna función con p_by: no se ha ejecutado nada y se puede repetir. Con otro fallo no se sabe, así que no se repite.
      try{done=await ask({p_by:by,...(ids?{p_seen:ids}:{})})}catch(error){if(!/\b404\b.*PGRST202/s.test(String(error?.message)))throw error;done=await ask({})}
      if(done?.error==='no-existe')return {error:'no-existe'};
      if(done?.error==='resuelta')return {error:'resuelta',status:done.status,at:time(done.at),by:done.by??null,target:row.target};
      if(!done?.ok)throw Error('report_resolve no ha contestado lo esperado');
      // La función de antes no avisa si alguien se ha adelantado entre medias: contesta que ha resuelto cero.
      if(!done.reports){const now=await one(id);return now?resolved(now):{error:'no-existe'}}
      return {ok:true,count:done.reports,target:done.target};
    },
    retiredNames:async player=>(await get('reports',{select:'name',target_hash:'eq.'+player,kind:'eq.apodo',status:'in.(retirada,sancionada)',order:'id.desc',limit:'500'})).map(row=>row.name).filter(Boolean),
    async sanction(player){const [row]=await get('sanctions',{select:'until',player_hash:'eq.'+player,limit:'1'});return row?Date.parse(row.until):null},
    // Por POST: así la huella no sale en las direcciones que apunta Supabase en sus registros.
    async keepMark(mark,until){await call(endpoint('rpc/sanction_mark_keep'),{method:'POST',headers:json,body:JSON.stringify({p_mark:mark,p_until:new Date(until).toISOString()})})},
    async applyMark(mark,player){const until=await(await call(endpoint('rpc/sanction_mark_apply'),{method:'POST',headers:json,body:JSON.stringify({p_mark:mark,p_player:player})})).json();return until?Date.parse(until):null},
    async flagged(kind,minimum){return enough(await get('reports',{select:'ref',kind:'eq.'+kind,status:'eq.abierta',account:'is.true',order:'id.desc',limit:'1000'}),minimum)}
  };
}
