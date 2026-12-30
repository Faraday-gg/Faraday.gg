// La página privada de las denuncias, /api/denuncias: GET da la página (lib/panel-denuncias.html) y POST, los datos.
//   {action:'lista'}                                -> {now, total, open:[…], done:[…]}, con las horas en milisegundos
//   {action:'resolver', id, ids, decision, days?}   -> {resolved:true, action, count, until}, o 409 si ya estaba resuelta. ids = las que se han
//                                                      visto de ese contenido, tal como llegaron en la lista: solo se cierran esas
// Solo entra quien ha abierto su sesión con el código que llega a un correo de MODERATION_EMAILS. A los demás no se les contesta nada
// propio (null): lib/api.mjs da el mismo 404 que en una ruta inventada, y ni siquiera se les renueva la sesión.
// Al navegador nunca llegan huellas, correos, a qué se refiere por dentro (ref) ni quién denunció. Al registro, tampoco.
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {readEmails} from './moderacion.mjs';

const DAY=86400000,GROUPS=50,DONE=20,NOTES=10,TEXTS=20,READ=1000,DECISIONS=['descartada','retirada','sancionada'],DAYS=[1,7,30];
// Entrar con el código deja «otp» en el token (Supabase, internal/api/verify.go); las otras dos son también de un correo recibido.
const BY_EMAIL=['otp','magiclink','email/signup'],ASCII=/^[\x21-\x7e]+$/;
// En minúsculas y sin espacios, o null si lleva algo que no sea ASCII: «K» (U+212A) en minúsculas es una «k» normal.
const plain=email=>{const text=String(email??'').trim();return ASCII.test(text)?text.toLowerCase():null};
const cause=id=>'denuncia '+id;
// Junta las filas por la clave, en el orden en que aparecen.
function groupBy(rows,key){const groups=new Map();for(const row of rows){const name=JSON.stringify(key(row));groups.has(name)?groups.get(name).push(row):groups.set(name,[row])}return [...groups.values()]}
const unique=list=>[...new Set(list.filter(Boolean))];
// Con demasiados, los primeros y los últimos: así nadie esconde el que importa mandando otros detrás.
const ends=(list,max)=>list.length>max?[...list.slice(0,max/2),...list.slice(-max/2)]:list;

export function createPanel({to,review,auth,store,sources,moderation,now,log,readCookie,foreign,json,body}){
  const emails=new Set(readEmails(String(to??'').split(/[\s,;]+/).filter(one=>ASCII.test(one)).join(',')).emails);
  emails.delete(plain(review)); // Aunque la cuenta de revisión esté apagada o a medias.
  if(!auth||!emails.size)return null;
  // La sesión si puede entrar; si no, o si Auth no contesta, null.
  async function enter(request){
    if(request.headers.has('x-faraday-app'))return null;
    const current=await auth.current(request,readCookie).catch(()=>null),account=current?.account,methods=current?.methods;
    if(!account?.id||account.confirmed!==true||!emails.has(plain(account.email)))return null;
    return Array.isArray(methods)&&methods.length&&methods.every(one=>BY_EMAIL.includes(one))?current:null;
  }
  // Del fallo de Supabase, solo el estado y el código: el resto puede llevar datos de la fila.
  const note=error=>{const text=String(error?.message||'');log('Página de denuncias:',/respondió \d+/.exec(text)?.[0]||error?.name||'fallo',/PGRST\d+|"code":"(\w+)"/.exec(text)?.[0]||'')};

  let html;
  function page(method){
    html??=readFileSync(new URL('./panel-denuncias.html',import.meta.url),'utf8');
    const nonce=randomBytes(18).toString('base64');
    return new Response(method==='HEAD'?null:html.replaceAll('__NONCE__',nonce),{headers:{
      'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
      'Content-Security-Policy':`default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`}});
  }

  // Las resueltas a la vez, juntas: la base de datos les pone a todas la misma hora.
  const settled=rows=>groupBy(rows,row=>[row.kind,row.ref,row.target,row.status,row.resolvedAt]);
  const who=(by,me)=>by?by===me?'yo':'otra':null;
  async function list(me){
    const [rows,past]=await Promise.all([store.openReports(),store.doneReports()]),groups=groupBy(rows,row=>[row.kind,row.ref,row.target]),done=settled(past).slice(0,DONE);
    // La sanción lleva el número de la denuncia que se pulsó, que puede ser cualquiera de las del grupo.
    const reasons=done.flatMap(group=>group[0].status==='sancionada'?group.map(row=>cause(row.id)):[]),until=reasons.length?await store.sanctionsBy(reasons):{};
    // Con más de los que caben, la mitad de los sitios es para lo que ha denunciado alguien con cuenta: inventar invitados es gratis.
    const mine=groups.filter(group=>group.some(row=>row.account)),others=groups.filter(group=>!mine.includes(group)),half=Math.max(GROUPS/2,GROUPS-others.length),shown=mine.slice(0,half),chosen=new Set([...shown,...others.slice(0,GROUPS-shown.length)]);
    const more=[true,false].some(account=>rows.filter(row=>row.account===account).length>=READ);
    return {now:now(),total:groups.length,more,
      open:groups.filter(group=>chosen.has(group)).map(group=>{
        const [first]=group,recent=[...group].reverse(),counts=new Map(),texts=unique(recent.map(row=>row.body)),notes=unique(recent.map(row=>row.note));for(const row of group)counts.set(row.reason,(counts.get(row.reason)||0)+1);
        return {id:first.id,ids:group.map(row=>row.id),kind:first.kind,at:first.at,due:first.at+DAY,count:group.length,reasons:[...counts].map(([reason,count])=>({reason,count})).sort((a,b)=>b.count-a.count),
          name:first.kind==='liga'?'':recent[0].name,texts:ends(texts,TEXTS),moreTexts:Math.max(0,texts.length-TEXTS),notes:ends(notes,NOTES),moreNotes:Math.max(0,notes.length-NOTES)};
      }),
      done:done.map(group=>({id:Math.min(...group.map(row=>row.id)),kind:group[0].kind,name:group[0].kind==='liga'?'':group[0].name,texts:ends(unique(group.map(row=>row.body)),TEXTS),action:group[0].status,at:group[0].resolvedAt,
        until:group.map(row=>until[cause(row.id)]).find(Boolean)??null,by:who(group[0].resolvedBy,me)}))};
  }
  // Hasta cuándo dura la sanción de esa denuncia. Es un detalle: si no se puede leer, null.
  async function untilOf(id,settledBefore){
    try{
      const group=settledBefore?settled(await store.doneReports()).find(rows=>rows.some(row=>row.id===id)):null,ids=group?group.map(row=>row.id):[id];
      return Object.values(await store.sanctionsBy(ids.map(cause)))[0]??null;
    }catch(error){note(error);return null}
  }
  async function resolve({id,ids,decision,days},me){
    if(!Array.isArray(ids)||!ids.includes(id)||ids.length>2*READ||!ids.every(one=>Number.isSafeInteger(one)&&one>0)||!DECISIONS.includes(decision)||decision==='sancionada'&&!DAYS.includes(days))return json(400,{error:'Datos no válidos.'});
    const done=await store.resolve({id,action:decision,days:decision==='sancionada'?days:undefined,at:now(),by:me,ids},sources);
    // También si ya estaba: puede ser el segundo intento de quien se quedó sin respuesta.
    if(done.target)moderation.settled(done.target);
    if(done.error==='no-existe')return json(410,{error:'Esa denuncia ya no existe.',code:'no-existe'});
    if(done.error==='accion')return json(400,{error:'El nombre de una liga no se sanciona: no se sabe quién lo puso.'});
    if(done.error)return json(409,{error:'Esa denuncia ya estaba resuelta.',code:'resuelta',action:done.status,at:done.at,until:done.status==='sancionada'?await untilOf(id,true):null,by:who(done.by,me)});
    return json(200,{resolved:true,action:decision,count:done.count,until:decision==='sancionada'?await untilOf(id):null});
  }
  async function answer(request,account){
    if(request.method==='GET'||request.method==='HEAD')return page(request.method);
    if(request.method!=='POST')return json(405,{error:'Usa GET o POST'});
    if(foreign(request))return json(403,{error:'Origen no permitido'});
    const {data,error}=await body(request);if(error)return error;
    // Huella propia de esta página: no es la del jugador, así que no lo señala en las demás tablas.
    const me=createHash('sha256').update('moderador:'+account.id).digest('hex');
    if(data.action==='lista')return json(200,await list(me));
    if(data.action==='resolver')return await resolve(data,me);
    return json(400,{error:'Acción no válida.'});
  }
  return async request=>{
    const current=await enter(request);if(!current)return null;
    let response;
    try{response=await answer(request,current.account)}catch(error){note(error);response=json(503,{error:'No se ha podido hacer ahora mismo. Vuelve a mirar la lista.'})}
    for(const value of current.cookies)response.headers.append('Set-Cookie',value);
    return response;
  };
}
