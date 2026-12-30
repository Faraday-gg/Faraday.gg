// Perfiles sociales y amistades. Cada conversación se actualiza con control de versión.
// Una amistad con requested_by es una solicitud por nombre aún sin aceptar: no cuenta como amistad (friends) y sale en
// requests. La columna llega con la migración 20261201120000_amigos_solicitudes.
import fs from 'node:fs';
import path from 'node:path';

const membership=(row,player)=>row.first_player===player||row.second_player===player;
const copy=value=>structuredClone(value??null);
// Para buscar por apodo sin distinguir mayúsculas ni acentos.
const fold=value=>String(value).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();

export function fileSocial(file=null){
  let rows={profiles:{},contacts:{}};
  if(file){try{rows=JSON.parse(fs.readFileSync(file,'utf8'))}catch(error){if(error.code!=='ENOENT')throw error}}
  const profileKey=(scope,player)=>scope+':'+player;
  function save(table,key,row){
    const next={...rows,[table]:{...rows[table],[key]:copy(row)}};
    if(file){
      fs.mkdirSync(path.dirname(file),{recursive:true});
      fs.writeFileSync(file+'.tmp',JSON.stringify(next));
      fs.renameSync(file+'.tmp',file);
    }
    rows=next;
  }
  return {
    async profile(scope,player){return copy(rows.profiles[profileKey(scope,player)])},
    async profiles(scope,players){return players.map(player=>copy(rows.profiles[profileKey(scope,player)])).filter(Boolean)},
    async invite(scope,code){return copy(Object.values(rows.profiles).find(row=>row.scope===scope&&row.invite===code))},
    async createProfile(row){
      const key=profileKey(row.scope,row.player_hash);
      if(!rows.profiles[key])save('profiles',key,row);
    },
    async updateProfile(scope,player,patch,condition={}){
      const key=profileKey(scope,player),row=rows.profiles[key];
      if(!row||condition.seenBefore&&row.seen_at>=condition.seenBefore)return;
      save('profiles',key,{...row,...patch});
    },
    async setLook(scope,player,look){
      const key=profileKey(scope,player),row=rows.profiles[key];
      if(!row)return false;
      save('profiles',key,{...row,look});return true;
    },
    async friends(scope,player,{messages=false}={}){return Object.values(rows.contacts).filter(row=>row.scope===scope&&!row.blocked_by&&!row.requested_by&&membership(row,player)).map(({id,first_player,second_player,messages:list})=>({id,first_player,second_player,...(messages?{messages:copy(list)}:{})}))},
    async requests(scope,player){return Object.values(rows.contacts).filter(row=>row.scope===scope&&!row.blocked_by&&row.requested_by&&membership(row,player)).map(({id,first_player,second_player,requested_by})=>({id,first_player,second_player,requested_by}))},
    async search(scope,query,limit){
      const wanted=fold(query);
      return Object.values(rows.profiles).filter(row=>row.scope===scope&&fold(row.name).includes(wanted))
        .sort((a,b)=>Number(fold(b.name)===wanted)-Number(fold(a.name)===wanted)||a.name.localeCompare(b.name,'es')).slice(0,limit).map(copy);
    },
    async pair(scope,first,second){return copy(Object.values(rows.contacts).find(row=>row.scope===scope&&row.first_player===first&&row.second_player===second))},
    async contact(scope,id,player){
      const row=rows.contacts[id];
      return copy(row?.scope===scope&&membership(row,player)?row:null);
    },
    async createContact(row){
      if(Object.values(rows.contacts).some(other=>other.scope===row.scope&&other.first_player===row.first_player&&other.second_player===row.second_player))return;
      save('contacts',row.id,row);
    },
    async updateContact(row,patch){
      const current=rows.contacts[row.id];
      if(current?.version!==row.version)return false;
      save('contacts',row.id,{...current,...patch,version:row.version+1});
      return true;
    },
    // Al resolver una denuncia (lib/moderacion-store.mjs): quita un mensaje, y cambia un apodo en todos los entornos.
    async removeMessage(id,message){const row=rows.contacts[id];if(row)save('contacts',id,{...row,messages:(row.messages||[]).filter(one=>one.id!==message),version:row.version+1})},
    async rename(player,name,same=()=>true){for(const [key,row] of Object.entries(rows.profiles))if(row.player_hash===player&&same(row.name,24))save('profiles',key,{...row,name})},
    // Borra el perfil y todas las conversaciones de un jugador en todos los entornos (lib/borrado.mjs).
    async erase(player){
      const keep=(table,test)=>Object.fromEntries(Object.entries(rows[table]).filter(([,row])=>test(row)));
      rows={...rows,profiles:keep('profiles',row=>row.player_hash!==player),contacts:keep('contacts',row=>!membership(row,player))};
      if(file){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(rows));fs.renameSync(file+'.tmp',file)}
    },
    async friendsCount(player){return Object.values(rows.contacts).filter(row=>membership(row,player)&&!row.blocked_by&&!row.requested_by).length},
    async deleteContact(row){
      const current=rows.contacts[row.id];
      if(current?.version!==row.version)return false;
      const {[row.id]:gone,...rest}=rows.contacts;
      rows={...rows,contacts:rest};
      if(file){fs.writeFileSync(file+'.tmp',JSON.stringify(rows));fs.renameSync(file+'.tmp',file)}
      return true;
    }
  };
}

export function supabaseSocial({call,endpoint,pageSize=1000}){
  const url=(table,params={})=>endpoint(table)+'?'+new URLSearchParams(params);
  const get=async(table,params)=>(await call(url(table,params))).json();
  const one=async(table,params)=>(await get(table,{...params,limit:'1'}))[0]||null;
  const write=(table,params,method,body,prefer)=>call(url(table,params),{method,headers:{'Content-Type':'application/json',Prefer:prefer},body:JSON.stringify(body)});
  const profile='social_profiles',contact='social_contacts';
  const scopeOf=scope=>({scope:'eq.'+scope});
  const playerOf=(scope,player)=>({...scopeOf(scope),player_hash:'eq.'+player});
  const member=player=>({or:`(first_player.eq.${player},second_player.eq.${player})`});
  const fields='id,first_player,second_player';
  // social_profiles.look llega con la migración 20261126120100_amigos_aspecto. Mientras no esté aplicada, PostgREST
  // rechaza esa columna (42703 al leerla, PGRST204 al escribirla): se sigue sin aspecto y se vuelve a probar a los 5 minutos.
  const LOOK_RETRY=300_000,base='player_hash,name,seen_at,played_at,show_activity';
  let lookless=0;
  const noLook=error=>{if(!/PGRST204|42703/.test(String(error?.message)))throw error;lookless=Date.now()+LOOK_RETRY};
  // social_contacts.requested_by (solicitudes por nombre) llega con la migración 20261201120000_amigos_solicitudes.
  // Mientras no esté aplicada, las amistades se leen sin ese filtro (no puede haber solicitudes) y pedir amistad por
  // nombre responde que aún no está disponible; se vuelve a probar a los 5 minutos.
  let pendingless=0;
  const noPending=error=>{if(!/PGRST204|PGRST100|42703/.test(String(error?.message)))throw error;pendingless=Date.now()+LOOK_RETRY};
  return {
    profile:(scope,player)=>one(profile,playerOf(scope,player)),
    invite:(scope,invite)=>one(profile,{...scopeOf(scope),invite:'eq.'+invite}),
    async profiles(scope,players){
      const rows=[];
      const batchSize=Math.min(pageSize,45);
      for(let i=0;i<players.length;i+=batchSize){
        const batch=players.slice(i,i+batchSize);
        const read=select=>get(profile,{...scopeOf(scope),player_hash:`in.(${batch.join(',')})`,select});
        if(Date.now()>=lookless){
          try{rows.push(...await read(base+',look'));continue}catch(error){noLook(error)}
        }
        rows.push(...await read(base));
      }
      return rows;
    },
    async setLook(scope,player,look){
      if(Date.now()<lookless)return false;
      try{await write(profile,playerOf(scope,player),'PATCH',{look},'return=minimal');return true}
      catch(error){noLook(error);return false}
    },
    createProfile:row=>write(profile,{on_conflict:'scope,player_hash'},'POST',row,'resolution=ignore-duplicates,return=minimal'),
    updateProfile:(scope,player,patch,{seenBefore}={})=>write(profile,{...playerOf(scope,player),...(seenBefore?{seen_at:'lt.'+seenBefore}:{})},'PATCH',patch,'return=minimal'),
    async friends(scope,player,{messages=false}={}){
      const read=async filter=>{
        const rows=[];
        for(let offset=0;;offset+=pageSize){
          const page=await get(contact,{...scopeOf(scope),...member(player),blocked_by:'is.null',...filter,select:fields+(messages?',messages':''),order:'id.asc',offset:String(offset),limit:String(pageSize)});
          rows.push(...page);
          if(page.length<pageSize)return rows;
        }
      };
      if(Date.now()>=pendingless){try{return await read({requested_by:'is.null'})}catch(error){noPending(error)}}
      return read({});
    },
    async requests(scope,player){
      if(Date.now()<pendingless)return [];
      try{return await get(contact,{...scopeOf(scope),...member(player),blocked_by:'is.null',requested_by:'not.is.null',select:fields+',requested_by',order:'id.asc',limit:'200'})}
      catch(error){noPending(error);return []}
    },
    // Apodos que contienen la búsqueda (ya saneada en lib/social.mjs: sin separadores de PostgREST). El guion bajo, que
    // para ilike vale por cualquier letra, va escapado.
    async search(scope,query,limit){
      const read=select=>get(profile,{...scopeOf(scope),name:`ilike.*${query.replaceAll('_','\\_')}*`,select,order:'name.asc',limit:String(limit)});
      if(Date.now()>=lookless){try{return await read(base+',look')}catch(error){noLook(error)}}
      return read(base);
    },
    // Toda la fila: así trae requested_by cuando la columna existe, y sigue funcionando cuando aún no.
    pair:(scope,first,second)=>one(contact,{...scopeOf(scope),first_player:'eq.'+first,second_player:'eq.'+second}),
    contact:(scope,id,player)=>one(contact,{...scopeOf(scope),...member(player),id:'eq.'+id}),
    async createContact(row){
      if(!row.requested_by){const {requested_by,...plain}=row;row=plain}
      else if(Date.now()<pendingless)return false;
      try{await write(contact,{on_conflict:'scope,first_player,second_player'},'POST',row,'resolution=ignore-duplicates,return=minimal')}
      catch(error){if(!row.requested_by)throw error;noPending(error);return false}
    },
    async deleteContact(row){
      const response=await call(url(contact,{...scopeOf(row.scope),id:'eq.'+row.id,version:'eq.'+row.version}),{method:'DELETE',headers:{Prefer:'return=representation'}});
      return (await response.json()).length===1;
    },
    async updateContact(row,patch){
      const response=await write(contact,{...scopeOf(row.scope),id:'eq.'+row.id,version:'eq.'+row.version},'PATCH',{...patch,version:row.version+1},'return=representation');
      return (await response.json()).length===1;
    }
  };
}
