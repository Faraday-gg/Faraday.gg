import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {GAME_IDS} from './duelos-juegos.mjs';
import {filterWords,cleanText} from './palabras.mjs';
import {apodoVisible,de,marca,traducir} from './idioma.mjs';

const t=de('srv-social'),m=marca('srv-social');
// Los nombres que pone el servidor se guardan en español y se traducen al enseñarlos; los que escribe un jugador, nunca.
const DE_SERIE=[m('Jugador')],nombre=name=>DE_SERIE.includes(name)?traducir('srv-social',name):apodoVisible(name);
// Lo que dice en el chat un reto, según su juego. También se guarda en español.
const RETOS={estimacion:m('Te reto a un duelo de Estimación.'),ascension:m('Te reto a un duelo de Ascensión.'),traza:m('Te reto a un duelo de Traza la tendencia.'),archivo:m('Te reto a un duelo de Archivo Vivo.')};
const HEARTBEAT=60_000,ONLINE=150_000,RECENT=7*86_400_000,CHAT_LIMIT=60;
// RETO: cuánto tiempo sigue vivo un reto enviado por el chat. SENT_MAX: solicitudes de amistad pendientes que puede
// tener abiertas cada jugador. FOUND: resultados de una búsqueda por apodo.
const RETO=10*60_000,SENT_MAX=30,FOUND=8;
const DUEL_CODE=/^[A-Z2-9]{6}$/;
const CODE=/^[a-f0-9]{32}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const ok=body=>({status:200,body});
const fail=(status,error)=>({status,body:{error}});
const makeCode=()=>randomBytes(16).toString('hex');
const clean=(value,max)=>cleanText(value,max);
const exposes=(entry,player)=>({id:entry.id,text:entry.kind==='reto'?traducir('srv-social',entry.text):entry.text,at:entry.at,mine:entry.by===player,
  ...(entry.kind==='reto'?{kind:'reto',game:entry.game,code:entry.code}:{})});
// Lo que se busca por apodo: letras, números, espacios y . _ - (nada que PostgREST lea como comodín o separador).
const queryOf=value=>clean(value,24).replace(/[^\p{L}\p{N} ._-]/gu,'').trim();
// Identificador público de un jugador en la búsqueda. No es su invitación (que haría amigos al instante) ni su hash:
// solo sirve para pedirle amistad volviendo a buscar su apodo.
export const tokenOf=(scope,player)=>createHash('sha256').update('amigo:'+scope+':'+player).digest('hex').slice(0,24);
// Aspecto del avatar: solo pares clave-valor cortos con forma de identificador de pieza (como el Salón), ordenados por
// clave para poder compararlos aunque la base de datos devuelva el JSON en otro orden.
export function lookOf(look){
  if(!look||typeof look!=='object'||Array.isArray(look))return {};
  return Object.fromEntries(Object.entries(look).filter(([key,value])=>
    /^[a-z][a-zA-Z]{0,24}$/.test(key)&&typeof value==='string'&&/^[a-z0-9-]{1,60}$/.test(value)).sort(([a],[b])=>a<b?-1:1).slice(0,24));
}
export const sameLook=(a,b)=>JSON.stringify(lookOf(a))===JSON.stringify(lookOf(b));
// Fila de un perfil social nuevo. El Lobby la usa al aceptar una amistad de alguien que aún no tenía perfil.
export const newProfile=({scope,player,name,stamp})=>({scope,player_hash:player,name,invite:makeCode(),seen_at:stamp,played_at:null,show_activity:true});

// moderation (opcional, lib/moderacion.mjs): bloqueos que valen en todo el juego y quién no puede escribir.
// duels (opcional, el almacén de duelos): para no ofrecer un reto cuyo duelo ya no espera rival (cancelado o jugado).
// tell (opcional, lib/avisos.mjs): {challenge, request}, para avisar en el teléfono de un reto o de una solicitud. No falla nunca.
export function createSocial({store,scope,now=Date.now,moderation=null,duels=null,tell=null}){
  const hiddenFor=async player=>await moderation?.blocked(player)||new Set();
  // De esos códigos, los que siguen esperando rival, con una sola consulta. null = nada que mirar o no se sabe (sin almacén
  // o si falla): el reto se ofrece como antes y, si ya no vale, lo dice el duelo al entrar.
  const waitingAmong=async codes=>{
    if(!duels?.waiting||!codes.length)return null;
    try{return new Set(await duels.waiting(codes))}catch{return null}
  };
  return async function social(player,data){
    const time=now(),stamp=new Date(time).toISOString();
    const profile=await store.profile(scope,player);
    const status=()=>ok({enabled:!!profile});
    switch(data.action){
      case 'estado': return status();
      case 'activar': {
        if(profile)return status();
        const name=filterWords(clean(data.name,24));
        if(!name)return fail(400,t('Escribe un apodo para que tus amigos te reconozcan.'));
        await store.createProfile(newProfile({scope,player,name,stamp}));
        return ok({enabled:true});
      }
      case 'pulso': {
        // El aspecto del avatar no es actividad: se guarda aunque el jugador oculte cuándo se conecta, y solo si cambia.
        // Si no se puede guardar (la columna aún no existe en Supabase), el pulso sigue.
        if(profile&&data.look&&typeof data.look==='object'){
          const look=lookOf(data.look);
          if(Object.keys(look).length&&!sameLook(profile.look,look))await Promise.resolve(store.setLook?.(scope,player,look)).catch(()=>false);
        }
        if(!profile?.show_activity)return status();
        const fresh=Date.parse(profile.seen_at)>time-HEARTBEAT;
        const seenBefore=new Date(time-HEARTBEAT).toISOString();
        if(data.played===true){
          await store.updateProfile(scope,player,{played_at:stamp});
        }
        if(!fresh)await store.updateProfile(scope,player,{seen_at:stamp},{seenBefore});
        return status();
      }
    }
    if(!profile)return fail(409,t('Activa tu perfil para usar el panel de amigos.'));

    if(data.action==='amigos'){
      const [rows,pending]=await Promise.all([store.friends(scope,player,{messages:true}),Promise.resolve(store.requests?.(scope,player)??[])]);
      const other=row=>row.first_player===player?row.second_player:row.first_player;
      const profiles=new Map((await store.profiles(scope,[...rows,...pending].map(other))).map(row=>[row.player_hash,row]));
      const lookIn=peer=>peer.look&&typeof peer.look==='object'?lookOf(peer.look):null;
      const friends=[];
      for(const row of rows){
        const peer=profiles.get(other(row));
        if(!peer)continue;
        // look es null mientras ese amigo no haya enviado su aspecto (o la columna no exista todavía).
        const entry={id:row.id,name:nombre(peer.name),look:lookIn(peer),
          online:peer.show_activity&&Date.parse(peer.seen_at)>time-ONLINE,
          played:peer.show_activity&&Date.parse(peer.played_at)>time-RECENT?peer.played_at:null,activity:peer.show_activity};
        // last: el último mensaje del amigo (para marcar lo no leído); reto: su reto de los últimos 10 minutos, si es
        // lo último que ha mandado y el duelo sigue esperando rival.
        const theirs=Array.isArray(row.messages)?row.messages.findLast(message=>message.by!==player):null;
        if(theirs){
          entry.last=theirs.at;
          if(theirs.kind==='reto'&&Date.parse(theirs.at)>time-RETO)entry.reto={id:theirs.id,game:theirs.game,code:theirs.code,at:theirs.at};
        }
        friends.push(entry);
      }
      const open=await waitingAmong(friends.flatMap(entry=>entry.reto?[entry.reto.code]:[]));
      if(open)for(const entry of friends)if(entry.reto&&!open.has(entry.reto.code))delete entry.reto;
      friends.sort((a,b)=>Number(b.online)-Number(a.online)||a.name.localeCompare(b.name,'es'));
      const requests={recibidas:[],enviadas:[]};
      for(const row of pending){
        const peer=profiles.get(other(row));
        if(peer)requests[row.requested_by===player?'enviadas':'recibidas'].push({id:row.id,name:nombre(peer.name),look:lookIn(peer)});
      }
      return ok({friends,requests,invite:profile.invite,activity:profile.show_activity});
    }
    if(data.action==='privacidad'){
      if(typeof data.activity!=='boolean')return fail(400,t('Preferencia no válida.'));
      await store.updateProfile(scope,player,{show_activity:data.activity});
      return ok({activity:data.activity});
    }
    if(data.action==='renovar'){
      const invite=makeCode();await store.updateProfile(scope,player,{invite});
      return ok({invite});
    }
    if(data.action==='buscar'){
      const q=queryOf(data.q);
      if(Array.from(q).length<2)return fail(400,t('Escribe al menos dos letras del nombre de usuario.'));
      if(!store.search)return ok({results:[]});
      const hidden=await hiddenFor(player);
      const found=(await store.search(scope,q,FOUND*2)).filter(row=>row.player_hash!==player&&!hidden.has(row.player_hash));
      const results=[];
      for(const row of found){
        const [first,second]=[player,row.player_hash].sort(),link=await store.pair(scope,first,second);
        if(link?.blocked_by)continue;
        const status=!link?'':link.requested_by?(link.requested_by===player?'enviada':'recibida'):'amigo';
        results.push({token:tokenOf(scope,row.player_hash),name:row.name,look:row.look&&typeof row.look==='object'?lookOf(row.look):null,status,...(link?{id:link.id}:{})});
        if(results.length>=FOUND)break;
      }
      return ok({results});
    }
    if(data.action==='solicitar'){
      const name=queryOf(data.name),token=typeof data.token==='string'?data.token:'';
      const target=name&&store.search?(await store.search(scope,name,50)).find(row=>tokenOf(scope,row.player_hash)===token):null;
      if(!target||target.player_hash===player||(await hiddenFor(player)).has(target.player_hash))return fail(404,t('Ese jugador ya no está disponible.'));
      const [first_player,second_player]=[player,target.player_hash].sort();
      for(let attempt=0;attempt<3;attempt++){
        const link=await store.pair(scope,first_player,second_player);
        if(link?.blocked_by)return fail(404,t('Ese jugador ya no está disponible.'));
        if(link&&!link.requested_by)return fail(409,t('Ya sois amigos.'));
        if(link?.requested_by===player)return ok({sent:true,id:link.id});
        // Él ya te la había pedido: pedírsela tú es aceptarla.
        if(link){
          if(await store.updateContact(link,{requested_by:null}))return ok({friend:{id:link.id,name:nombre(target.name)}});
          continue;
        }
        if(!store.requests)return fail(503,t('Las solicitudes por nombre aún no están disponibles.'));
        const mine=(await store.requests(scope,player)).filter(row=>row.requested_by===player);
        if(mine.length>=SENT_MAX)return fail(429,t('Tienes demasiadas solicitudes sin respuesta. Espera a que te contesten.'));
        const created=await store.createContact({scope,id:randomUUID(),first_player,second_player,blocked_by:null,requested_by:player,messages:[],version:1});
        if(created===false)return fail(503,t('Las solicitudes por nombre aún no están disponibles.'));
        await tell?.request({to:target.player_hash});
      }
      const link=await store.pair(scope,first_player,second_player);
      if(link?.requested_by===player)return ok({sent:true,id:link.id});
      return fail(409,t('No se ha podido enviar la solicitud. Inténtalo de nuevo.'));
    }
    if(data.action==='aceptar'||data.action==='rechazar'){
      if(typeof data.id!=='string'||!UUID.test(data.id))return fail(404,t('Esa solicitud ya no está disponible.'));
      for(let attempt=0;attempt<3;attempt++){
        const row=await store.contact(scope,data.id,player);
        // Aceptar solo puede quien la recibe; rechazar (o cancelar la propia), cualquiera de los dos.
        if(!row||row.blocked_by||!row.requested_by||data.action==='aceptar'&&row.requested_by===player)return fail(404,t('Esa solicitud ya no está disponible.'));
        if(data.action==='rechazar'){
          if(await store.deleteContact(row))return ok({removed:true});
          continue;
        }
        if(await store.updateContact(row,{requested_by:null})){
          const peer=(await store.profiles(scope,[row.first_player===player?row.second_player:row.first_player]))[0];
          return ok({friend:{id:row.id,name:nombre(peer?.name||'')}});
        }
      }
      return fail(409,t('La solicitud se está actualizando. Inténtalo de nuevo.'));
    }
    if(data.action==='agregar'){
      const invite=typeof data.code==='string'&&CODE.test(data.code)?await store.invite(scope,data.code):null;
      if(!invite||invite.player_hash===player||(await hiddenFor(player)).has(invite.player_hash))return fail(404,t('Este enlace de amistad no está disponible.'));
      const [first_player,second_player]=[player,invite.player_hash].sort();
      let row=await store.pair(scope,first_player,second_player);
      if(!row){
        await store.createContact({scope,id:randomUUID(),first_player,second_player,blocked_by:null,messages:[],version:1});
        row=await store.pair(scope,first_player,second_player);
      }
      if(!row||row.blocked_by)return fail(404,t('Este enlace de amistad no está disponible.'));
      // Había una solicitud por nombre entre los dos: el enlace la da por aceptada.
      if(row.requested_by&&!await store.updateContact(row,{requested_by:null}))return fail(409,t('La amistad se está actualizando. Inténtalo de nuevo.'));
      return ok({friend:{id:row.id,name:nombre(invite.name)}});
    }

    // Antes de entrar desde un aviso o un botón se pregunta si ese duelo sigue esperando rival.
    if(data.action==='reto'){
      const code=typeof data.code==='string'&&DUEL_CODE.test(data.code)?data.code:'';
      if(!code)return fail(400,t('Reto no válido.'));
      const open=await waitingAmong([code]);
      return ok({open:!open||open.has(code)});
    }

    if(!['chat','enviar','bloquear','retar'].includes(data.action))return fail(400,t('Acción no válida.'));
    if(typeof data.id!=='string'||!UUID.test(data.id))return fail(404,t('Conversación no disponible.'));
    for(let attempt=0;attempt<5;attempt++){
      const row=await store.contact(scope,data.id,player);
      if(!row||row.blocked_by||row.requested_by)return fail(404,t('Conversación no disponible.'));
      if(data.action==='chat'){
        // closed: un reto recibido, aún en plazo, cuyo duelo ya no espera rival: su botón «Aceptar reto» no vale.
        const recent=row.messages.filter(entry=>entry.kind==='reto'&&entry.by!==player&&Date.parse(entry.at)>time-RETO);
        const open=await waitingAmong(recent.map(entry=>entry.code));
        return ok({messages:row.messages.map(entry=>({...exposes(entry,player),...(open&&recent.includes(entry)&&!open.has(entry.code)?{closed:true}:{})}))});
      }
      if(data.action==='bloquear'){
        if(!await store.updateContact(row,{blocked_by:player,messages:[]}))continue;
        // El bloqueo se apunta también en player_blocks: así vale en el lobby y en los duelos, y se puede deshacer.
        const other=row.first_player===player?row.second_player:row.first_player;
        if(moderation)await moderation.note(player,other,(await store.profile(scope,other).catch(()=>null))?.name);
        return ok({blocked:true});
      }
      // Un reto es un mensaje más, con el juego y el código del duelo que ha creado quien reta (Duel.create).
      const reto=data.action==='retar';
      const game=reto?(data.game===undefined?'estimacion':data.game):null,code=reto&&typeof data.code==='string'?data.code.trim().toUpperCase():'';
      if(reto&&(!GAME_IDS.includes(game)||!DUEL_CODE.test(code)))return fail(400,t('Reto no válido.'));
      const text=reto?RETOS[game]:filterWords(clean(data.text,300));
      if(!text||typeof data.message!=='string'||!UUID.test(data.message))return fail(400,t('Escribe un mensaje válido.'));
      const stop=reto?null:await moderation?.silenced(player);if(stop)return stop;
      const previous=row.messages.find(entry=>entry.id===data.message&&entry.by===player);
      if(previous)return ok({message:exposes(previous,player)});
      const latest=row.messages.findLast(entry=>entry.by===player);
      if(latest&&Date.parse(latest.at)>time-1500)return fail(429,t('Espera un momento antes de enviar otro mensaje.'));
      const entry={id:data.message,by:player,at:stamp,text,...(reto?{kind:'reto',game,code}:{})};
      if(await store.updateContact(row,{messages:[...row.messages,entry].slice(-CHAT_LIMIT)})){
        if(reto)await tell?.challenge({from:player,to:row.first_player===player?row.second_player:row.first_player,name:profile.name,game,code,at:time});
        return ok({message:exposes(entry,player)});
      }
    }
    return fail(409,t('La conversación se está actualizando. Inténtalo de nuevo.'));
  };
}
