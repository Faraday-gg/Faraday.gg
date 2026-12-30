// Denunciar y bloquear (POST /api/moderacion). Norma 1.2 del App Store: filtro, denuncia, bloqueo y contacto.
//   denunciar   {kind, reason, note?, ...a qué se refiere}
//   bloquear    {kind, ...a quién se refiere}   vale para el lobby, los duelos, los amigos y la comunidad
//   desbloquear {id}
//   bloqueados  -> {blocked:[{id, name, at}]}
// A qué se refiere (kind). El navegador nunca manda ni recibe el identificador interno de otro jugador, y el texto
// denunciado lo copia el servidor del original, así que nadie puede inventarse una prueba:
//   lobby     {to, n?}        to = identificador público del jugador; n = número del mensaje. Sin n, es su apodo
//   duelo     {id, seat?, n?} id = el duelo; seat = asiento (solo en los de tres). Sin n, es su apodo
//   amigo     {id, message?}  id = la amistad; message = el mensaje. Sin message, es su apodo
//   salon     {n}             un mensaje del chat del Salón (solo se ven los de los amigos)
//   perfil    {name, token}   un resultado de la búsqueda de amigos: su apodo
//   vitrina   {code}          el apodo de una vitrina pública
//   liga      {code, name?, avatar?}  el nombre de la liga; con name, el apodo de uno de sus miembros
//   pregunta  {id}            una propuesta de la comunidad (hace falta cuenta)
//   intercambio {id}          el apodo de la otra persona de un intercambio propio
//   circuito  {id}            el apodo de quien te invitó o de un invitado; id = el del vínculo, que no deja ver quién es
//   cumbre    {name, position?}  un apodo de la clasificación de la cumbre
import {tokenOf,sameLook} from './social.mjs';
import {linkId} from './referidos.mjs';
import {correoDenuncias,uuidDe} from './correo.mjs';
import {CORREO_VALIDO} from './titular.mjs';

export const REASONS=['insultos','acoso','sexual','spam','datos','otro'];
export const MODERATION={
  day:10,          // denuncias por jugador en 24 horas
  target:20,       // denuncias que se guardan contra un mismo jugador en 24 horas (las demás responden igual, sin guardarse). Las
                   // de invitados y las de cuentas se cuentan aparte: nadie puede llenar su cupo con identidades de usar y tirar
  blocks:200,      // bloqueos por jugador
  hide:3,          // denunciantes con cuenta que ocultan una pregunta hasta que se revise
  cacheMs:30000,   // bloqueos, sanciones y preguntas ocultas se recuerdan este tiempo en cada instancia
  retryMs:300000   // sin la migración, se vuelve a probar a los 5 minutos
};
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ok=body=>({status:200,body}),fail=(status,error,code)=>({status,body:{error,...(code?{code}:{})}});
const gone='Eso ya no está disponible.';
// Recorta por caracteres, como los cuenta la base de datos: medio emoji al final haría que rechazara la denuncia.
const cut=(text,max)=>Array.from(String(text).toWellFormed()).slice(0,max).join('');
// La tabla o la función todavía no existe en Supabase (la migración no está aplicada).
export const missing=error=>/PGRST20[25]|42P01|42883/.test(String(error?.message));

// sources = {lobby, social, duels, leagues, casino, community, referrals, ranks}: los almacenes donde está lo que se denuncia. notify = aviso al responsable.
export function createModeration({store,sources={},scope,now=Date.now,notify=null,log=console.error}){
  const uuid=value=>typeof value==='string'&&UUID.test(value)?value.toLowerCase():null;
  let off=0;
  // Lee algo de la moderación sin que un fallo pare el juego: si la tabla no existe o Supabase falla, vale `empty`.
  function remembered(read,empty){
    const cache=new Map();
    return {
      async get(key=''){
        const time=now(),hit=cache.get(key);
        if(hit&&time>=hit.at&&time-hit.at<MODERATION.cacheMs)return hit.value;
        if(time<off)return empty;
        let value=empty;
        try{value=await read(key)}
        catch(error){if(missing(error))off=time+MODERATION.retryMs;else log('Moderación:',error?.message||error);if(hit)value=hit.value}
        if(cache.size>=2000)cache.clear();
        cache.set(key,{at:time,value});return value;
      },
      drop(...keys){for(const key of keys)cache.delete(key)}
    };
  }
  const NONE=new Set();
  // all = con quien hay un bloqueo, en cualquier sentido; own = solo a quien ha bloqueado él (lo único que se le marca).
  const blocks=remembered(async player=>{const rows=await store.blocks(player);return {all:new Set(rows.map(row=>row.blocker===player?row.blocked:row.blocker)),own:new Set(rows.filter(row=>row.blocker===player).map(row=>row.blocked))}},{all:NONE,own:NONE});
  const sanctions=remembered(player=>store.sanction(player),null);
  const hidden=remembered(async()=>new Set(await store.flagged('pregunta',MODERATION.hide)),NONE);

  // Resuelve de qué habla el navegador: {target, name, kind, ref, body} o null.
  async function find(player,data){
    if(data.kind==='lobby'){
      const id=uuid(data.to);if(!id)return null;
      if(data.n!=null){
        const mine=await sources.lobby.presence(scope,player),event=Number.isSafeInteger(data.n)?await sources.lobby.message(scope,data.n):null;
        if(!mine||!event||event.from_id!==id||event.room!==mine.room)return null;
        return {target:event.from_hash,name:event.from_name,kind:'lobby',ref:'lobby:'+event.n,body:event.body};
      }
      const row=await sources.lobby.byId(scope,id);
      return row&&{target:row.player_hash,name:row.name};
    }
    if(data.kind==='duelo'){
      const state=uuid(data.id)?(await sources.duels.get(uuid(data.id)))?.state:null,me=state?state.players.findIndex(one=>one.hash===player):-1;
      if(me<0)return null;
      const text=data.n!=null?(state.chat||[]).find(one=>one.n===data.n&&one.kind==='text'&&one.from!==me):null;
      if(data.n!=null&&!text)return null;
      const seat=text?text.from:state.players.length===2?1-me:data.seat,rival=Number.isInteger(seat)&&seat!==me?state.players[seat]:null;
      if(!rival||rival.bot||!/^[a-f0-9]{64}$/.test(rival.hash))return null;
      return {target:rival.hash,name:rival.name,...(text?{kind:'duelo',ref:`duelo:${state.id}:${text.n}`,body:text.value}:{})};
    }
    if(data.kind==='amigo'){
      const row=uuid(data.id)?await sources.social.contact(scope,uuid(data.id),player):null;if(!row)return null;
      const target=row.first_player===player?row.second_player:row.first_player,profile=await sources.social.profile(scope,target);
      if(data.message==null)return {target,name:profile?.name||'Jugador'};
      const text=(row.messages||[]).find(one=>one.id===data.message&&one.by===target);
      return text?{target,name:profile?.name||'Jugador',kind:'amigo',ref:`amigo:${row.id}:${text.id}`,body:text.text}:null;
    }
    if(data.kind==='salon'){
      const text=Number.isSafeInteger(data.n)?((await sources.casino.get(scope))?.state?.chat||[]).find(one=>one.n===data.n):null;
      if(!text||!(await sources.social.friends(scope,player)).some(row=>row.first_player===text.from||row.second_player===text.from))return null;
      return {target:text.from,name:text.name,kind:'salon',ref:`salon:${scope}:${text.n}`,body:text.text};
    }
    if(data.kind==='perfil'){
      if(typeof data.name!=='string'||typeof data.token!=='string'||!sources.social.search)return null;
      // Se busca por el trozo más largo que admite la búsqueda: con un emoji o un paréntesis en medio, el apodo entero no saldría.
      const name=(cut(data.name,24).match(/[\p{L}\p{N} ._-]+/gu)||[]).map(part=>part.trim()).reduce((long,part)=>part.length>long.length?part:long,'');if(!name)return null;
      const row=(await sources.social.search(scope,name,50)).find(one=>tokenOf(scope,one.player_hash)===data.token);
      return row&&{target:row.player_hash,name:row.name};
    }
    if(data.kind==='vitrina'){
      const row=typeof data.code==='string'&&/^[A-Z2-9]{8}$/.test(data.code)?await sources.community.showcaseByCode(data.code):null;
      return row?.public?{target:row.player,name:row.name}:null;
    }
    if(data.kind==='intercambio'){
      const row=Number.isSafeInteger(data.id)&&data.id>0?await sources.community.tradeGet(data.id):null;
      if(!row||row.a!==player&&row.b!==player)return null;
      const host=row.a===player,target=host?row.b:row.a;
      return target?{target,name:host?row.bName:row.aName}:null;
    }
    if(data.kind==='circuito'){
      const [own,mine]=await Promise.all([sources.referrals.linkOf(player),sources.referrals.linksOf(player)]);
      const link=[own,...mine].find(row=>row&&linkId(row)===data.id);if(!link)return null;
      const target=link.invitee===player?link.inviter:link.invitee;
      return {target,name:(await sources.referrals.profiles([target]))[target]?.name};
    }
    if(data.kind==='cumbre'){
      if(typeof data.name!=='string'||!sources.ranks?.top)return null;
      // A quien está bloqueado le llega «Jugador» en lugar del apodo (lib/rangos.mjs): entonces vale el puesto.
      const top=await sources.ranks.top(10),there=top[data.position-1],row=there&&(there.name===data.name||data.name==='Jugador'&&(await blocks.get(player)).all.has(there.hash))?there:top.find(one=>one.name===data.name);
      return row?{target:row.hash,name:row.name}:null;
    }
    if(data.kind==='liga'){
      const league=typeof data.code==='string'&&/^[A-Z2-9]{6}$/.test(data.code)?await sources.leagues.byCode(data.code):null;if(!league)return null;
      const members=[...league.members].sort((a,b)=>a.joinedAt-b.joinedAt);
      // El nombre lo ve cualquiera que tenga el código y responde de él quien lleva más tiempo dentro. No sirve para
      // bloquear: la respuesta diría quién es a alguien de fuera.
      if(data.name==null)return data.action==='denunciar'&&members[0]?{target:members[0].hash,name:members[0].name,kind:'liga',ref:'liga:'+league.code,body:league.name}:null;
      if(!members.some(one=>one.hash===player))return null;
      // La clasificación no lleva identificadores: se busca por lo que se ve, el apodo y, si se repite, también el avatar.
      let same=members.filter(one=>one.hash!==player&&one.name===data.name);if(same.length>1)same=same.filter(one=>sameLook(one.avatar,data.avatar));
      return same.length===1||same.length&&data.action==='denunciar'?{target:same[0].hash,name:same[0].name}:null;
    }
    if(data.kind==='pregunta'){
      const row=uuid(data.id)?await sources.community.proposal(uuid(data.id)):null;
      return row&&{target:row.player,name:row.name,kind:'pregunta',ref:row.id,body:[row.title,row.unit,row.note].filter(Boolean).join(' · ')};
    }
    return null;
  }
  // Un bloqueo corta también la amistad y borra la conversación, como el botón de siempre del panel de amigos.
  async function unfriend(player,target){
    const [first,second]=[player,target].sort();
    for(let attempt=0;attempt<4;attempt++){
      const row=await sources.social.pair(scope,first,second);
      if(!row||row.blocked_by||await sources.social.updateContact(row,{blocked_by:player,messages:[]}))return;
    }
  }
  async function block(player,target,name){
    if((await store.blocks(player)).filter(row=>row.blocker===player).length>=MODERATION.blocks)return fail(409,'Has llegado al máximo de jugadores bloqueados. Desbloquea a alguno.');
    await store.block({blocker:player,blocked:target,name:cut(name||'Jugador',40),at:now()});
    blocks.drop(player,target);return ok({blocked:true,name});
  }

  async function handle({player,account},data){
    try{
      if(data.action==='bloqueados')return ok({blocked:(await store.blocks(player)).filter(row=>row.blocker===player).map(row=>({id:row.id,name:row.name,at:row.created_at}))});
      if(data.action==='desbloquear'){
        const row=uuid(data.id)?await store.unblock(player,uuid(data.id)):null;if(!row)return fail(404,gone);
        blocks.drop(player,row.blocked);
        // La conversación bloqueada se quita para que puedan volver a hacerse amigos.
        const [first,second]=[player,row.blocked].sort(),link=await sources.social?.pair(scope,first,second).catch(()=>null);
        if(link?.blocked_by===player)await sources.social.deleteContact(link).catch(()=>false);
        return ok({ok:true});
      }
      if(data.action!=='bloquear'&&data.action!=='denunciar')return fail(400,'Acción no válida.');
      if(data.kind==='pregunta'&&data.action==='denunciar'&&!account)return fail(401,'Entra con tu cuenta para denunciar una pregunta.','cuenta');
      if(data.action==='denunciar'&&!REASONS.includes(data.reason))return fail(400,'Elige un motivo.');
      const found=await find(player,data);
      if(found?.target===player&&found.kind==='liga')return fail(409,'Esta liga es tuya: si no te gusta su nombre, puedes salir y crear otra.');
      if(!found||found.target===player)return fail(404,gone);
      if(data.action==='bloquear'){
        // En el Circuito y la cumbre, quien está bloqueado solo ve «Jugador»: ni la respuesta ni su lista le dan otro apodo.
        const veiled=(data.kind==='circuito'||data.kind==='cumbre')&&(await store.blocks(player)).some(row=>row.blocker===found.target&&row.blocked===player);
        const done=await block(player,found.target,veiled?'Jugador':found.name);
        if(done.status===200&&sources.social)await unfriend(player,found.target).catch(error=>log('Moderación, amistad:',error?.message||error));
        return done;
      }
      const note=typeof data.note==='string'?cut(data.note.replace(/\s+/g,' ').trim(),300):'';
      const row={reporter:player,target:found.target,kind:found.kind||'apodo',ref:found.ref||'apodo:'+found.target,reason:data.reason,name:cut(found.name||'',40),body:cut(found.body??found.name??'',600),note,account:!!account};
      const result=await store.report(row,{max:MODERATION.day,targetMax:MODERATION.target,at:now()});
      if(result.error)return fail(429,'Has enviado muchas denuncias hoy. Mañana podrás enviar más.');
      if(result.id){if(row.kind==='pregunta')hidden.drop('');await Promise.resolve(notify?.({id:result.id,kind:row.kind,reason:row.reason})).catch(error=>log('Moderación, aviso:',error?.message||error))}
      return ok({sent:true});
    }catch(error){
      if(!missing(error))throw error;
      return fail(503,'Las denuncias y los bloqueos no están disponibles todavía. Inténtalo más tarde.','sin-migracion');
    }
  }
  return {
    handle,
    // Jugadores que no deben verse con este, los haya bloqueado él o le hayan bloqueado.
    blocked:async player=>(await blocks.get(player)).all,
    // Solo los que ha bloqueado este.
    ownBlocks:async player=>(await blocks.get(player)).own,
    // null si puede escribir; si no, la respuesta de error.
    async silenced(player){
      const until=await sanctions.get(player);
      if(!until||until<=now())return null;
      return fail(403,`No puedes escribir hasta el ${new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Madrid'}).format(until)} por incumplir las normas.`,'sancion');
    },
    // Borrar la cuenta no quita la sanción (lib/borrado.mjs y lib/auth.mjs). mark = huella del correo, nunca el correo. Los fallos se
    // cuentan sin el detalle de Supabase, que podría llevar la huella.
    // Hasta cuándo está sancionado ahora mismo, sin memoria, o null.
    async sanctioned(player){
      try{const until=await store.sanction(player);return until>now()?until:null}
      catch(error){if(missing(error))return null;throw error}
    },
    async keepMark(mark,until){
      try{await store.keepMark(mark,until,now())}
      catch(error){if(!missing(error))throw Error('no se ha podido guardar la huella de la sanción')}
    },
    // Pone al jugador la sanción guardada con esa huella, si la hay. false = no se ha podido mirar.
    async inherit(mark,player){
      try{if(await store.applyMark(mark,player,now()))sanctions.drop(player);return true}
      catch(error){if(missing(error))return true;log('Moderación: no se ha podido mirar si había una sanción anterior');return false}
    },
    hiddenQuestions:()=>hidden.get(''),
    // Bloqueo hecho desde el panel de amigos (/api/social): se apunta también aquí. Si falla, la amistad ya está cortada.
    async note(player,target,name){try{await block(player,target,name)}catch(error){if(!missing(error))log('Moderación, bloqueo:',error?.message||error)}},
    drop(player){blocks.drop(player);sanctions.drop(player)}
  };
}

// Aviso de una denuncia nueva por un webhook de Discord o Slack (MODERATION_WEBHOOK_URL). No lleva ni el texto ni nada
// de los jugadores: solo el número, para buscarla en Supabase.
export function webhookNotice(url,request=globalThis.fetch){
  if(!url)return null;
  return async({id,kind,reason})=>{const text=`Denuncia ${id} (${kind}, ${reason}). Se revisa en la tabla reports de Supabase.`;await request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:text,text}),signal:AbortSignal.timeout(2500)})};
}

// Aviso por correo al equipo (MODERATION_EMAILS, separadas por comas). Solo necesita Brevo, no Stripe ni el titular.
//   notify(denuncia) la avisa: la primera de cada hora sale enseguida; las demás van juntas en un correo al acabar la hora.
//   remind()         repaso diario: un correo con las que sigan sin revisar. Recoge lo que se haya perdido por el camino.
// El correo de la hora lo guarda Brevo, no el servidor: cada denuncia programa uno con las que van y cancela el anterior. Primero
// programa y luego cancela, así que si algo falla a medias llegan dos correos, pero nunca ninguno. Lo que va ya en la hora se
// cuenta en la tabla, que es lo que comparten todas las instancias.
const HOUR=3600000,AFTER=120000,STEPS=new Set([2,3,4,5,10,25,50,100]);
export function readEmails(text){
  const all=String(text||'').split(/[\s,;]+/).filter(Boolean),good=all.filter(one=>CORREO_VALIDO.test(one));
  return {emails:[...new Set(good.map(one=>one.toLowerCase()))],wrong:all.length-good.length};
}
export function mailNotice({correo,to,store,supabase='',now=Date.now,log=console.error,pause=ms=>new Promise(done=>setTimeout(done,ms))}){
  const {emails,wrong}=readEmails(to);
  if(wrong)log(`MODERATION_EMAILS: hay ${wrong} trozos que no son una dirección y no se usan. Escribe solo direcciones, separadas por comas.`);
  if(!emails.length)return null;
  if(!correo?.enabled){log('MODERATION_EMAILS está puesta, pero las denuncias no se avisan por correo: falta '+(correo?.missing||[]).join(' y '));return null}
  const ref=/^https:\/\/([a-z0-9]+)\.supabase\.co/.exec(supabase)?.[1],panel=ref?`https://supabase.com/dashboard/project/${ref}/sql/new`:'https://supabase.com/dashboard';
  // Un segundo intento con la misma clave: si el primero llegó aunque no lo pareciera, Brevo no lo repite.
  async function send(modo,denuncias,rest){
    const letter={...correoDenuncias({modo,denuncias,panel}),para:emails,...rest};
    try{await correo.enviar(letter)}catch{await pause(3000);await correo.enviar(letter)}
  }
  const batch=id=>uuidDe('denuncias-lote:'+id);
  return {
    async notify({id,kind,reason}){
      const at=now(),from=Math.floor(at/HOUR)*HOUR,own={id,kind,reason,at};let before=[];
      try{before=await store.recent({from,before:id})}catch(error){log('Denuncias, no se ha podido contar las de esta hora:',error?.message||error)}
      const all=[...before,own];
      if(all.length===1)return await send('una',all,{unico:'denuncia:'+id});
      // Con muchas ya hay un correo en camino que dice «al menos»: no se rehace con cada una.
      if(!STEPS.has(all.length))return;
      await send('varias',all,{unico:'denuncias:'+id,cuando:from+HOUR+AFTER,lote:batch(id)});
      // Cualquiera de las anteriores que programara uno. La que hacía el paso puede no ser exacta si llegaron a la vez.
      await Promise.all(before.slice(1).filter((_,i)=>STEPS.has(i+2)).map(row=>correo.cancelar(batch(row.id))));
    },
    // 'nada', 'avisado' o 'pendiente' (no ha salido).
    async remind(){
      try{
        const open=await store.open();if(!open.length)return 'nada';
        await send('pendientes',open,{unico:'denuncias-repaso:'+new Date(now()).toISOString().slice(0,10)});return 'avisado';
      }catch(error){if(missing(error))return 'nada';log('Denuncias, repaso diario:',error?.message||error);return 'pendiente'}
    }
  };
}
