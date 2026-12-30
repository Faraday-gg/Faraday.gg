// Almacén de denuncias, bloqueos y sanciones (lib/moderacion.mjs). Los dos exponen lo mismo:
//   blocks(player)                    -> bloqueos en los que está el jugador, puestos por él o contra él
//   block({blocker,blocked,name,at})  -> apunta el bloqueo (si ya estaba, no cambia nada)
//   unblock(blocker,id)               -> quita uno suyo y lo devuelve, o null
//   report(row,{max,targetMax})       -> {ok,id} | {ok,repeated} | {ok,full} | {error:'tope'}
//   recent({from,before})             -> [{id,kind,reason,at}] denuncias desde esa hora (ms) con un número menor, de menor a mayor (100 como mucho)
//   open()                            -> [{id,kind,reason,at}] las que están sin revisar, de menor a mayor (1000 como mucho)
//   sanction(player)                  -> hasta cuándo (ms) no puede escribir, o null
//   flagged(kind,minimum)             -> refs con al menos `minimum` denuncias abiertas de jugadores con cuenta
//   keepMark(mark,until,at)           -> guarda la huella del correo de una cuenta sancionada que se borra. Nunca acorta la fecha
//   applyMark(mark,player,at)         -> si hay huella vigente, sanciona al jugador hasta esa fecha (sin acortar otra) y la devuelve; si no, null
//   Las dos borran las huellas caducadas.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const DAY=86400000,copy=value=>structuredClone(value??null);
const brief=rows=>rows.map(({id,kind,reason,at,created_at})=>({id,kind,reason,at:at??Date.parse(created_at)}));
const enough=(rows,minimum)=>{const counts=new Map();for(const row of rows)counts.set(row.ref,(counts.get(row.ref)||0)+1);return [...counts].filter(([,count])=>count>=minimum).map(([ref])=>ref)};

export function fileModeration(file=null){
  let data={reports:[],blocks:[],sanctions:{},marks:{},seq:0};
  if(file){try{data={...data,...JSON.parse(fs.readFileSync(file,'utf8'))}}catch(error){if(error.code!=='ENOENT')throw error}}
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
      if(data.reports.some(one=>one.reporter===row.reporter&&one.kind===row.kind&&one.ref===row.ref))return {ok:true,repeated:true};
      const recent=data.reports.filter(one=>one.at>at-DAY);
      if(recent.filter(one=>one.reporter===row.reporter).length>=max)return {error:'tope'};
      if(recent.filter(one=>one.target===row.target&&one.account===row.account).length>=targetMax)return {ok:true,full:true};
      data.reports.push({id:++data.seq,...copy(row),status:'abierta',at});save();return {ok:true,id:data.seq};
    },
    async recent({from,before}){return brief(data.reports.filter(row=>row.at>=from&&row.id<before).slice(0,100))},
    async open(){return brief(data.reports.filter(row=>row.status==='abierta').slice(0,1000))},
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
      data.blocks=data.blocks.filter(row=>row.blocker!==player&&row.blocked!==player);delete data.sanctions[player];
      for(const row of data.reports){
        if(row.target===player)Object.assign(row,{target:alias,ref:row.ref.replaceAll(player,alias),name:'',body:'',note:'',status:row.status==='abierta'?'cerrada':row.status});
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
  return {
    // En dos consultas: así, por muchos que le bloqueen a él, los que ha puesto él no se quedan fuera del tope de filas.
    blocks:async player=>(await Promise.all(['blocker','blocked'].map(side=>get('player_blocks',{select:'id,blocker,blocked,name,created_at',[side]:'eq.'+player,order:'created_at.desc',limit:'1000'})))).flat(),
    async block({blocker,blocked,name}){await call(url('player_blocks',{on_conflict:'blocker,blocked'}),{method:'POST',headers:{...json,Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({blocker,blocked,name})})},
    async unblock(blocker,id){return (await(await call(url('player_blocks',{blocker:'eq.'+blocker,id:'eq.'+id}),{method:'DELETE',headers:{Prefer:'return=representation'}})).json())[0]??null},
    async report(row,{max,targetMax}){
      return await(await call(endpoint('rpc/report_add'),{method:'POST',headers:json,body:JSON.stringify({p_reporter:row.reporter,p_target:row.target,p_kind:row.kind,p_ref:row.ref,p_reason:row.reason,p_name:row.name,p_body:row.body,p_note:row.note,p_account:row.account,p_max:max,p_target_max:targetMax})})).json();
    },
    recent:async({from,before})=>brief(await get('reports',{select:'id,kind,reason,created_at',created_at:'gte.'+new Date(from).toISOString(),id:'lt.'+before,order:'id.asc',limit:'100'})),
    open:async()=>brief(await get('reports',{select:'id,kind,reason,created_at',status:'eq.abierta',order:'id.asc',limit:'1000'})),
    async sanction(player){const [row]=await get('sanctions',{select:'until',player_hash:'eq.'+player,limit:'1'});return row?Date.parse(row.until):null},
    // Por POST: así la huella no sale en las direcciones que apunta Supabase en sus registros.
    async keepMark(mark,until){await call(endpoint('rpc/sanction_mark_keep'),{method:'POST',headers:json,body:JSON.stringify({p_mark:mark,p_until:new Date(until).toISOString()})})},
    async applyMark(mark,player){const until=await(await call(endpoint('rpc/sanction_mark_apply'),{method:'POST',headers:json,body:JSON.stringify({p_mark:mark,p_player:player})})).json();return until?Date.parse(until):null},
    async flagged(kind,minimum){return enough(await get('reports',{select:'ref',kind:'eq.'+kind,status:'eq.abierta',account:'is.true',order:'id.desc',limit:'1000'}),minimum)}
  };
}
