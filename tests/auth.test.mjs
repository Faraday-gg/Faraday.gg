// Prueba el inicio de sesión (lib/auth.mjs y las rutas /api/auth/ de lib/api.mjs) contra un Supabase Auth simulado.
// No usa red ni credenciales reales.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createApi} from '../lib/api.mjs';
import {createAuth,REVIEW} from '../lib/auth.mjs';
import {fileStore} from '../lib/stores.mjs';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';

const SUPABASE='https://proyecto.supabase.test',KEY='sb_secret_prueba',SITE='https://casi.test';
const base64url=b=>b.toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

// GoTrue mínimo: /settings, /otp, /verify, /user, /token (pkce, refresh_token y password), /admin/users (crear, cambiar y borrar), /logout.
// taken = la función player_taken de la base de datos: 'falta' si su migración aún no está aplicada, 'falla' si no responde.
function fakeAuth({google=true,extra={},taken='si'}={}){
  const users=new Map(),codes=new Map(),tokens=new Map(),refresh=new Map(),pkce=new Map(),calls=[];
  const session=user=>{const access='acc-'+randomUUID(),ref='ref-'+randomUUID();tokens.set(access,user.id);refresh.set(ref,user.id);return {access_token:access,refresh_token:ref,expires_in:3600,user}};
  const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
  async function fetch(url,init={}){
    const target=new URL(url),route=target.pathname.replace('/auth/v1',''),body=init.body?JSON.parse(init.body):{};
    calls.push(route+target.search);
    assert.equal(init.headers.apikey,KEY,'Todas las llamadas llevan la clave');
    const bearer=(init.headers.Authorization||'').replace('Bearer ','');
    if(route==='/rest/v1/rpc/player_taken'){
      if(taken==='falta')return reply(404,{code:'PGRST202',message:'Could not find the function'});
      if(taken==='falla')return reply(500,{});
      return reply(200,[...users.values()].some(u=>u.id!==body.p_except&&u.app_metadata.jugador===body.p_player.toLowerCase()));
    }
    if(route==='/settings')return reply(200,{external:{email:true,google,...extra}});
    if(route==='/otp'){
      if(body.email==='limite@correo.test')return reply(429,{msg:'rate limit'});
      let user=[...users.values()].find(u=>u.email===body.email);
      if(!user){user={id:randomUUID(),email:body.email,app_metadata:{provider:'email'},user_metadata:{}};users.set(user.id,user)}
      codes.set(body.email,'123456');return reply(200,{});
    }
    if(route==='/verify'){
      if(codes.get(body.email)!==body.token)return reply(403,{msg:'Token has expired or is invalid'});
      codes.delete(body.email);return reply(200,session([...users.values()].find(u=>u.email===body.email)));
    }
    if(route==='/user'){const id=tokens.get(bearer);return id?reply(200,users.get(id)):reply(401,{msg:'invalid JWT'})}
    if(route==='/token'&&target.searchParams.get('grant_type')==='refresh_token'){
      const id=refresh.get(body.refresh_token);if(!id)return reply(400,{msg:'Invalid Refresh Token'});
      refresh.delete(body.refresh_token);return reply(200,session(users.get(id)));
    }
    if(route==='/token'&&target.searchParams.get('grant_type')==='pkce'){
      const entry=pkce.get(body.auth_code);
      if(!entry||base64url(createHash('sha256').update(body.code_verifier).digest())!==entry.challenge)return reply(400,{msg:'invalid flow state'});
      pkce.delete(body.auth_code);return reply(200,session(entry.user));
    }
    if(route==='/token'&&target.searchParams.get('grant_type')==='password'){
      const user=[...users.values()].find(u=>u.email===body.email&&u.password&&u.password===body.password);
      return user?reply(200,session(user)):reply(400,{error_code:'invalid_credentials',msg:'Invalid login credentials'});
    }
    if(route==='/admin/users'){
      assert.equal(bearer,KEY);assert.equal(body.email_confirm,true);if([...users.values()].some(u=>u.email===body.email))return reply(422,{msg:'already registered'});
      const user={id:randomUUID(),email:body.email,password:body.password,app_metadata:{provider:'email'},user_metadata:{}};users.set(user.id,user);return reply(200,user);
    }
    if(route.startsWith('/admin/users/')){
      assert.equal(bearer,KEY,'La administración usa la clave secreta');
      if(init.method==='DELETE'){for(const [token,id] of tokens)if(id===route.slice(13))tokens.delete(token);return users.delete(route.slice(13))?reply(200,{}):reply(404,{})}
      const user=users.get(route.slice(13));user.app_metadata=body.app_metadata;return reply(200,user);
    }
    if(route.startsWith('/logout')){for(const [token,id] of tokens)if(token===bearer)tokens.delete(token);return new Response(null,{status:204})}
    return reply(404,{msg:'no existe'});
  }
  // Simula el regreso desde Google: Supabase crea el usuario y entrega un código para el challenge recibido.
  function googleReturns(authorizeUrl,email){
    const params=new URL(authorizeUrl).searchParams,code='code-'+randomUUID();
    const user={id:randomUUID(),email,app_metadata:{provider:'google'},user_metadata:{full_name:'Ana Prueba'}};users.set(user.id,user);
    pkce.set(code,{challenge:params.get('code_challenge'),user});
    return new URL(params.get('redirect_to')+'?code='+code);
  }
  return {fetch,users,tokens,refresh,calls,googleReturns,expire:()=>tokens.clear()};
}

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'casi-auth-'));
try{
  const supabase=fakeAuth(),logs=[];
  const api=createApi({store:fileStore(path.join(directory,'answers.json')),auth:createAuth({url:SUPABASE,key:KEY,fetch:supabase.fetch,log:()=>{}}),log:(...a)=>logs.push(a.join(' '))});
  // Navegador mínimo: guarda las cookies que pone el servidor y las devuelve.
  function browser(){
    const jar=new Map();
    async function call(route,{method='GET',body,origin}={}){
      const headers={host:'casi.test','x-forwarded-proto':'https'};
      if(jar.size)headers.cookie=[...jar].map(([k,v])=>`${k}=${v}`).join('; ');
      if(origin)headers.origin=origin;
      if(body!==undefined)headers['content-type']='application/json';
      const response=await api.handle(new Request(new URL(route,SITE),{method,headers,body:body===undefined?undefined:JSON.stringify(body)}));
      for(const line of response.headers.getSetCookie()){const [pair,...attrs]=line.split('; ');const [k,...v]=pair.split('=');if(attrs.includes('Max-Age=0'))jar.delete(k);else jar.set(k,v.join('='))}
      const text=await response.text();let data=null;try{data=JSON.parse(text)}catch{}
      return {status:response.status,data,headers:response.headers};
    }
    return {call,jar};
  }
  const answer=async(b,player,guess,question)=>b.call('/api/answers',{method:'POST',body:{player,guess,question}});

  // Estado y validaciones.
  const a=browser();
  let r=await a.call('/api/auth/estado',{method:'POST',body:{}});assert.deepEqual(r.data,{providers:{email:true,google:true,apple:false,discord:false,twitch:false}});
  assert.equal((await a.call('/api/auth/codigo',{method:'POST',body:{email:'no-es-correo'}})).status,400);
  assert.equal((await a.call('/api/auth/codigo',{method:'POST',body:{email:'limite@correo.test'}})).status,429);
  assert.equal((await a.call('/api/auth/codigo',{method:'POST',body:{email:'ana@correo.test'},origin:'https://otro.test'})).status,403);
  assert.equal((await a.call('/api/auth/codigo')).status,405);

  // Dispositivo A: juega sin cuenta y después entra con su correo.
  r=await a.call('/api/jugador',{method:'POST',body:{}});const playerA=r.data.player;assert.equal(r.data.account,null,'Sin sesión no hay cuenta');
  assert.equal((await answer(a,playerA,100000,'piloto-v3-2026-11-09-1')).status,200);
  assert.equal((await a.call('/api/auth/codigo',{method:'POST',body:{email:' Ana@Correo.test '}})).status,200);
  assert.equal((await a.call('/api/auth/verificar',{method:'POST',body:{email:'ana@correo.test',code:'000000',player:playerA}})).status,401);
  r=await a.call('/api/auth/verificar',{method:'POST',body:{email:'ana@correo.test',code:'123456',player:playerA}});
  assert.equal(r.status,200);assert.deepEqual(r.data.account,{email:'ana@correo.test',name:null,provider:'email'});
  assert(a.jar.has('faraday_sesion')&&a.jar.has('faraday_refresco'),'La sesión queda en cookies');
  assert.match(r.headers.getSetCookie().join('\n'),/faraday_sesion=[^;]+; Path=\/; Max-Age=3600; HttpOnly; SameSite=Lax; Secure/);
  assert.equal(JSON.stringify(r.data).includes('acc-'),false,'Los tokens no llegan al JavaScript del navegador');
  const ana=[...supabase.users.values()].find(u=>u.email==='ana@correo.test');assert.equal(ana.app_metadata.jugador,playerA,'La cuenta se enlaza con el jugador del dispositivo');
  r=await a.call('/api/jugador',{method:'POST',body:{player:playerA}});
  assert.equal(r.data.player,playerA);assert.equal(r.data.recovered,false);assert.equal(r.data.account.email,'ana@correo.test');

  // Dispositivo B: otro jugador anónimo; al entrar con la misma cuenta recupera el jugador y el progreso de A.
  const b=browser();
  r=await b.call('/api/jugador',{method:'POST',body:{}});const playerB=r.data.player;assert.notEqual(playerB,playerA);
  await b.call('/api/auth/codigo',{method:'POST',body:{email:'ana@correo.test'}});
  r=await b.call('/api/auth/verificar',{method:'POST',body:{email:'ana@correo.test',code:'123456',player:playerB}});assert.equal(r.status,200);
  assert.equal(ana.app_metadata.jugador,playerA,'Una cuenta ya enlazada conserva su jugador');
  r=await b.call('/api/jugador',{method:'POST',body:{player:playerB}});
  assert.equal(r.data.player,playerA);assert.equal(r.data.recovered,true);assert.deepEqual(r.data.progress,{'2026-11-09':[100000]});
  assert.equal(b.jar.get('faraday_jugador'),playerA);

  // El token caduca: se renueva con el de refresco sin que el jugador lo note.
  const oldRefresh=b.jar.get('faraday_refresco');supabase.expire();
  r=await b.call('/api/jugador',{method:'POST',body:{player:playerA}});assert.equal(r.data.account.email,'ana@correo.test');assert.notEqual(b.jar.get('faraday_refresco'),oldRefresh);
  // Una sesión que ya no vale se borra y se sigue jugando sin cuenta.
  supabase.expire();b.jar.set('faraday_refresco','ref-falso');
  r=await b.call('/api/jugador',{method:'POST',body:{player:playerA}});assert.equal(r.data.account,null);assert.equal(b.jar.has('faraday_sesion')||b.jar.has('faraday_refresco'),false);

  // Salir: se borran las cookies de sesión y el dispositivo recibe un jugador anónimo nuevo.
  r=await a.call('/api/auth/salir',{method:'POST',body:{}});assert.equal(r.status,200);assert.match(r.data.player,/^[0-9a-f-]{36}$/);assert.notEqual(r.data.player,playerA);
  assert.equal(a.jar.has('faraday_sesion'),false);assert.equal(a.jar.get('faraday_jugador'),r.data.player);

  // Se acaba la sesión de Ana y, en su dispositivo, entra alguien con un correo nuevo: no se queda con el jugador de Ana.
  {
    const enter=async(b2,email,player)=>{await b2.call('/api/auth/codigo',{method:'POST',body:{email}});return await b2.call('/api/auth/verificar',{method:'POST',body:{email,code:'123456',player}})};
    const shared=browser(),other=browser(),eli=()=>[...supabase.users.values()].find(u=>u.email==='eli@correo.test').app_metadata.jugador;
    await enter(shared,'ana@correo.test',playerA);shared.jar.delete('faraday_sesion');shared.jar.delete('faraday_refresco');
    r=await enter(shared,'eli@correo.test',playerA);assert.equal(r.status,200);
    assert.match(eli(),/^[0-9a-f-]{36}$/);assert.notEqual(eli(),playerA);assert.equal(ana.app_metadata.jugador,playerA);
    r=await shared.call('/api/jugador',{method:'POST',body:{player:playerA}});
    assert.equal(r.data.player,eli());assert.equal(r.data.foreign,true,'Lo que hay en el dispositivo es de otra cuenta');assert.deepEqual(r.data.progress,{});
    r=await shared.call('/api/jugador',{method:'POST',body:{player:eli()}});assert.equal(r.data.foreign,undefined);
    // Quien jugaba sin cuenta y entra en la suya no trae nada de otra.
    r=await other.call('/api/jugador',{method:'POST',body:{}});const guest=r.data.player;await enter(other,'eli@correo.test',guest);
    r=await other.call('/api/jugador',{method:'POST',body:{player:guest}});assert.equal(r.data.player,eli());assert.equal(r.data.foreign,undefined);
    // Sin la función en la base de datos todo sigue como antes; si no contesta, la cuenta se enlaza en la siguiente visita.
    for(const [taken,linked] of [['falta',true],['falla',false]]){
      const fake=fakeAuth({taken}),auth2=createAuth({url:SUPABASE,key:KEY,fetch:fake.fetch,log:()=>{}}),user={id:randomUUID(),app_metadata:{}},own=randomUUID();fake.users.set(user.id,user);
      const done=await auth2.link(auth2.account(user),own).then(one=>one.player,()=>null);assert.equal(done,linked?own:null);assert.equal(user.app_metadata.jugador,linked?own:undefined);
    }
  }

  // Supabase Auth se cae un momento: la sesión se conserva, nada dice «sin cuenta» y, al volver, todo sigue igual.
  {
    const fake=fakeAuth();let down=null;
    const server=createApi({store:fileStore(path.join(directory,'caida.json')),log(){},auth:createAuth({url:SUPABASE,key:KEY,log(){},fetch:async(url,init)=>{
      if(down&&/\/(user|token|verify)(\?|$)/.test(url)){if(down==='red')throw new TypeError('fetch failed');return new Response('{}',{status:down})}return fake.fetch(url,init)}})});
    const jar=new Map(),call=async(route,body)=>{
      const response=await server.handle(new Request(SITE+route,{method:'POST',headers:{host:'casi.test',cookie:[...jar].map(one=>one.join('=')).join('; ')},body:JSON.stringify(body)}));
      for(const line of response.headers.getSetCookie()){const [,name,value]=/^([^=]+)=([^;]*)/.exec(line);if(line.includes('Max-Age=0'))jar.delete(name);else jar.set(name,value)}
      return {status:response.status,data:await response.json()};
    };
    const player=randomUUID(),enter=async()=>{await call('/api/auth/codigo',{email:'nora@correo.test'});return await call('/api/auth/verificar',{email:'nora@correo.test',code:'123456',player})};
    await enter();await call('/api/jugador',{player});
    for(const expired of [false,true])for(down of [503,500,429,408,'red']){
      if(expired)jar.delete('faraday_sesion');
      const before=JSON.stringify([...jar]);
      for(const [route,body] of [['/api/jugador',{player}],['/api/progreso',{action:'leer'}],['/api/social',{action:'estado'}],['/api/lobby',{action:'estado'}],['/api/ascension',{action:'estado'}],['/api/tendencias',{action:'estado'}],['/api/auth/borrar',{preview:true}]]){
        const got=await call(route,body);assert.equal(got.status,503,`${route} con ${down}`);assert(!('account' in got.data));
      }
      assert.equal(JSON.stringify([...jar]),before,'Las cookies no se tocan');
      assert.equal((await call('/api/answers',{player,guess:5,question:'piloto-v3-2026-11-09-1'})).status,200,'El reto se sigue jugando');
      down=null;assert.equal((await call('/api/jugador',{player})).data.account.email,'nora@correo.test');
    }
    // Un fallo al comprobar el código no se cuenta como código equivocado.
    down=503;await call('/api/auth/codigo',{email:'nora@correo.test'});assert.equal((await call('/api/auth/verificar',{email:'nora@correo.test',code:'123456'})).status,503);down=null;

    // La sesión se acaba de verdad (el refresco no vale) y la cuenta existe: se sigue con el mismo jugador, sin cuenta.
    jar.set('faraday_sesion','x');jar.set('faraday_refresco','x');
    assert.equal((await call('/api/social',{action:'estado'})).status,401);assert(!jar.has('faraday_refresco'));assert(jar.has('faraday_fin'));
    let got=await call('/api/jugador',{player});assert.equal(got.data.player,player);assert.equal(got.data.account,null);assert(!got.data.erased);assert(!jar.has('faraday_fin'));
    // Caduca, lo descubre otra ruta y se sale de la cuenta: el jugador nuevo no es de nadie, pero no se ha borrado nada.
    await enter();jar.set('faraday_sesion','x');jar.set('faraday_refresco','x');await call('/api/social',{action:'estado'});assert(jar.has('faraday_fin'));
    const out=(await call('/api/auth/salir',{})).data.player;assert(!jar.has('faraday_fin'));got=await call('/api/jugador',{player:out});assert(!got.data.erased,'Salir no es una cuenta borrada');assert.equal(got.data.player,out);
    // Igual al borrar los datos de un invitado con esa marca puesta: el jugador nuevo se queda.
    jar.set('faraday_fin','1');const clean=(await call('/api/auth/borrar',{confirm:'BORRAR'})).data.player;assert(clean);assert(!jar.has('faraday_fin'));
    // La cuenta se borró desde otro dispositivo: jugador nuevo, aunque lo descubra antes otra ruta.
    for(const first of [false,true]){
      await enter();await call('/api/jugador',{player});for(const [id,user] of fake.users)if(user.email==='nora@correo.test'){fake.users.delete(id);for(const map of [fake.tokens,fake.refresh])for(const [token,owner] of map)if(owner===id)map.delete(token)}
      if(first)assert.equal((await call('/api/social',{action:'estado'})).status,401);
      got=await call('/api/jugador',{player});assert.equal(got.data.erased,true);assert.notEqual(got.data.player,player);assert.equal(got.data.account,null);assert.equal(jar.get('faraday_jugador'),got.data.player);assert(!jar.has('faraday_fin'));
      const next=await call('/api/jugador',{player:got.data.player});assert.equal(next.data.player,got.data.player);assert(!next.data.erased);
    }
  }

  // Google con PKCE.
  const c=browser();await c.call('/api/jugador',{method:'POST',body:{}});const playerC=c.jar.get('faraday_jugador');
  r=await c.call('/api/auth/google');assert.equal(r.status,302);
  const location=r.headers.get('location');assert(location.startsWith(SUPABASE+'/auth/v1/authorize?'));
  const params=new URL(location).searchParams;assert.equal(params.get('provider'),'google');assert.equal(params.get('redirect_to'),SITE+'/api/auth/callback');assert.equal(params.get('code_challenge_method'),'s256');
  assert(c.jar.has('faraday_pkce'),'El verificador PKCE queda en una cookie HttpOnly');
  const back=supabase.googleReturns(location,'luis@gmail.test');
  r=await c.call(back.pathname+back.search);assert.equal(r.status,302);assert.equal(r.headers.get('location'),'/?sesion=ok');
  assert.equal(c.jar.has('faraday_pkce'),false);assert(c.jar.has('faraday_sesion'));
  r=await c.call('/api/jugador',{method:'POST',body:{player:playerC}});assert.deepEqual(r.data.account,{email:'luis@gmail.test',name:'Ana Prueba',provider:'google'});assert.equal(r.data.player,playerC);
  // Un código robado sin el verificador de ese navegador no sirve.
  const d=browser();const stolen=supabase.googleReturns(location,'otra@gmail.test');
  r=await d.call(stolen.pathname+stolen.search);assert.equal(r.headers.get('location'),'/?sesion=error');assert.equal(d.jar.has('faraday_sesion'),false);

  // Sin Google activo en Supabase, el botón no lleva a ninguna parte.
  const noGoogle=createApi({store:fileStore(path.join(directory,'b.json')),auth:createAuth({url:SUPABASE,key:KEY,fetch:fakeAuth({google:false}).fetch})});
  const res=await noGoogle.handle(new Request(SITE+'/api/auth/google',{headers:{host:'casi.test'}}));assert.equal(res.headers.get('location'),'/?sesion=error');
  // Apple, Discord y Twitch usan el mismo flujo, solo si están activados en Supabase.
  const more=createApi({store:fileStore(path.join(directory,'c.json')),auth:createAuth({url:SUPABASE,key:KEY,fetch:fakeAuth({google:false,extra:{discord:true,apple:true}}).fetch})});
  const go=route=>more.handle(new Request(SITE+'/api/auth/'+route,{headers:{host:'casi.test'}}));
  for(const provider of ['discord','apple']){
    const res2=await go(provider);assert.equal(res2.status,302);
    const target=new URL(res2.headers.get('location'));assert.equal(target.pathname,'/auth/v1/authorize');assert.equal(target.searchParams.get('provider'),provider);assert.equal(target.searchParams.get('code_challenge_method'),'s256');
    assert.match(res2.headers.get('set-cookie')||'',/faraday_pkce=/);
  }
  for(const provider of ['twitch','google'])assert.equal((await go(provider)).headers.get('location'),'/?sesion=error');
  assert.notEqual((await go('github')).status,302,'Un proveedor que la app no conoce no redirige');
  // Sin configurar, las rutas responden 503 y /api/jugador no incluye cuenta.
  const plain=createApi({store:fileStore(path.join(directory,'c.json'))});
  assert.equal((await plain.handle(new Request(SITE+'/api/auth/estado',{method:'POST',body:'{}'}))).status,503);
  assert.equal('account' in await(await plain.handle(new Request(SITE+'/api/jugador',{method:'POST',body:'{}'}))).json(),false);
  // Cuenta de revisión de App Store: entra con un código fijo, sin enviar correo, y se crea sola.
  {
    const fake=fakeAuth(),notes=[],review={email:' Revision@Faraday.test ',code:'48213579',password:'una-clave-larga-de-prueba'};let time=1e12;
    const server=(extra={},log=[])=>createApi({store:fileStore(path.join(directory,'revision.json')),auth:createAuth({url:SUPABASE,key:KEY,fetch:fake.fetch,review:{...review,...extra},now:()=>time,log:(...a)=>log.push(a.join(' '))})});
    const on=server({},notes),post=async(api2,route,body,cookies='')=>{const response=await api2.handle(new Request(SITE+'/api/auth/'+route,{method:'POST',headers:{host:'casi.test',cookie:cookies},body:JSON.stringify(body)}));return {status:response.status,data:await response.json(),cookies:response.headers.getSetCookie().map(line=>line.split(';')[0]).join('; ')}};
    assert.deepEqual((await post(on,'codigo',{email:'revision@faraday.test'})).data,{sent:true,digits:8},'La pantalla sabe cuántas cifras esperar');
    assert.deepEqual((await post(on,'codigo',{email:'otra@correo.test'})).data,{sent:true},'Los demás no reciben nada más');
    assert.equal(fake.calls.filter(call=>call==='/otp').length,1,'A la cuenta de revisión no se le envía ningún correo');
    assert.equal((await post(on,'verificar',{email:'revision@faraday.test',code:'123456'})).status,401);
    const enter=()=>post(on,'verificar',{email:'REVISION@faraday.test',code:' 48213579 ',player:randomUUID()});
    let r2=await enter();assert.equal(r2.status,200,JSON.stringify(r2.data));assert.equal(r2.data.account.email,'revision@faraday.test');assert(!JSON.stringify(r2.data).includes(review.password));
    // Quien revisa borra la cuenta y puede volver a entrar.
    assert.equal((await post(on,'borrar',{confirm:'BORRAR'},r2.cookies)).status,200);assert(![...fake.users.values()].some(u=>u.email==='revision@faraday.test'));
    assert.equal((await enter()).status,200,'Se vuelve a crear sola');assert.deepEqual(notes,[]);
    // El código fijo solo vale para ese correo, y a los diez fallos se cierra un rato.
    assert.equal((await post(on,'verificar',{email:'otra@correo.test',code:'48213579'})).status,401);
    for(let i=0;i<REVIEW.tries;i++)assert.equal((await post(on,'verificar',{email:'revision@faraday.test',code:String(10000000+i)})).status,401);
    assert.equal((await enter()).status,429,'Ni con el código bueno');time+=REVIEW.windowMs+1;assert.equal((await enter()).status,200);
    // Apagada si falta algo: el correo funciona como cualquier otro.
    for(const extra of [{code:''},{code:'123456'},{code:'12345678901'},{password:undefined},{password:'corta'},{email:''}]){
      const logs2=[],off=server(extra,logs2),before=fake.calls.length;
      assert.deepEqual((await post(off,'codigo',{email:'revision@faraday.test'})).data,{sent:true});assert.equal(fake.calls[before],'/otp');
      assert.equal((await post(off,'verificar',{email:'revision@faraday.test',code:'48213579'})).status,401);assert.match(logs2[0],/revisión apagada/);assert(!logs2.join().includes('48213579'));
    }
    const silent=[];createAuth({url:SUPABASE,key:KEY,review:{},log:line=>silent.push(line)});assert.deepEqual(silent,[],'Sin variables no avisa de nada');
  }
  console.log('OK: inicio de sesión con código por correo y con Google, Apple, Discord y Twitch (PKCE), enlace con el jugador, recuperación en otro dispositivo, renovación, salida, validaciones y cuenta de revisión de App Store.');
}finally{if(path.resolve(directory).startsWith(path.resolve(os.tmpdir())+path.sep))fs.rmSync(directory,{recursive:true,force:true})}

// El navegador (dist/auth.js): el código pedido se recuerda un cuarto de hora, aunque se cierre la app, y nunca se guarda el código.
{
  const run=(name,web)=>vm.runInContext(fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8'),web,{filename:'dist/'+name});
  const node=()=>{const on={};return {hidden:true,open:false,value:'',textContent:'',dataset:{},on,classList:{add(){},remove(){},toggle(){}},addEventListener(type,f){on[type]=f},querySelector(){return this},setAttribute(key,value){this[key]=value},focus(){},select(){},showModal(){this.open=true},close(){this.open=false}}};
  const saved=new Map(),KEY='faraday:codigo-pedido';let now=1e12;
  const localStorage={getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,String(value)),removeItem:key=>saved.delete(key)};
  const load=()=>{
    const nodes={},events={},id=name=>nodes[name]??=node();
    const web={document:{getElementById:id,querySelectorAll:()=>[],addEventListener:(type,f)=>{events[type]=f}},localStorage,location:{search:'',pathname:'/',hash:''},history:{replaceState(){}},URLSearchParams,AbortSignal,setTimeout,
      Date:class extends Date{static now(){return now}},currentAccount:null,playerId:()=>randomUUID(),showToast(){},syncPlayer:async()=>{},leaveAccount(){},playerReady:Promise.resolve(),
      fetch:async route=>Response.json(route.endsWith('verificar')?{account:{email:'ana@correo.test'}}:route.endsWith('estado')?{providers:{email:true}}:{sent:true})};
    web.window=web;vm.createContext(web);run('auth.js',web);
    const step=()=>['start','code','account','borrar'].filter(one=>!id('auth-step-'+one).hidden).join(),settle=()=>new Promise(done=>setTimeout(done,5));
    return {id,web,step,events,settle,async ask(email){web.Auth.open();await settle();id('auth-email').value=email;id('auth-email-form').on.submit({preventDefault(){}});await settle()}};
  };
  let app=load();app.web.Auth.open({why:'para ver este intercambio'});await app.settle();
  assert.equal(app.step(),'start');assert.equal(app.id('auth-title').textContent,'Entra para ver este intercambio');
  const named=()=>app.id('auth-dialog')['aria-labelledby'];assert.equal(named(),'auth-title');
  await app.ask('ana@correo.test');assert.equal(app.step(),'code');assert.equal(named(),'auth-code-title');assert.deepEqual(Object.keys(JSON.parse(saved.get(KEY))),['email','at','digits']);
  app.id('auth-dialog').close();app.web.Auth.open();assert.equal(app.step(),'code','Al volver a «Entrar» sigue donde estaba');
  app=load();app.web.Auth.open();assert.equal(app.step(),'code','También si la app se cerró del todo');assert.equal(app.id('auth-sent-to').textContent,'ana@correo.test');
  app.id('auth-back').on.click();assert.equal(app.step(),'start');assert(!saved.has(KEY),'«Usar otro correo» lo olvida');
  await app.ask('ana@correo.test');now+=16*60_000;app=load();assert(!saved.has(KEY),'Caducado, ni el correo se queda');app.web.Auth.open();await app.settle();assert.equal(app.step(),'start');
  await app.ask('ana@correo.test');app.id('auth-code').value='123456';app.id('auth-code-form').on.submit({preventDefault(){}});await app.settle();assert(!saved.has(KEY),'Al entrar se borra');

  // Al salir (leaveAccount, dist/community.js) no se queda nada de la cuenta: ni ligas, ni días, ni mensajes leídos, ni apodo.
  const kept=['casi-casi:sonido','faraday:tema'],gone=['casi-casi:v2:2026-12-29','casi-casi:workspace:2026-12-29:0','casi-casi:ligas:mias','casi-casi:ligas:perfil','casi-casi:circuito:perfil','casi-casi:comunidad:borrador','casi-casi:borradores','faraday:relojes','faraday:amigos-leido','casi-casi:pistas'];
  const store=Object.create({getItem(key){return Object.hasOwn(this,key)?this[key]:null},setItem(key,value){this[key]=String(value)},removeItem(key){delete this[key]}});
  for(const key of [...kept,...gone])store[key]='1';store['casi-casi:duelo:perfil']='{"name":"Ana"}';
  const said=[],page={localStorage:store,crypto:globalThis.crypto,sessionGuesses:new Map(),fetch:()=>new Promise(()=>{}),AbortSignal,setInterval(){},setTimeout(){},CustomEvent:class{constructor(type,init){Object.assign(this,{type,...init})}},document:{addEventListener(){},dispatchEvent:event=>said.push(event.type)}};
  let forgotten=0;page.Pistas={forget:()=>forgotten++};
  page.window=page;vm.createContext(page);run('community.js',page);page.leaveAccount(randomUUID());assert.equal(forgotten,1,'Las pistas que hay en memoria también');
  for(const key of gone)assert(!Object.hasOwn(store,key),key);for(const key of kept)assert(Object.hasOwn(store,key),key);
  assert.match(store['casi-casi:duelo:perfil'],/"Jugador \d{3}"/);assert.deepEqual(said.slice(-2),['faraday:cuenta','faraday:apodo']);

  // El servidor falla al comprobar la sesión: no se vacía nada, no se avisa de «sin cuenta» y se reintenta hasta que contesta.
  {
    const waits=[],own=randomUUID();let fail=true;store['casi-casi:anonymous-player']=own;store['casi-casi:v2:2026-12-29']='[1]';store['faraday:relojes']='{}';
    page.setTimeout=(f,ms)=>waits.push([f,ms]);said.length=0;
    page.fetch=async()=>{if(fail==='red')throw new TypeError('sin red');return fail?Response.json({error:'x'},{status:503}):Response.json({player:own,account:{email:'ana@correo.test'},progress:{}})};
    await page.syncPlayer();fail='red';await waits[0][0]();await new Promise(done=>setTimeout(done,5));
    assert.deepEqual(waits.map(([,ms])=>ms),[2000,4000]);assert.deepEqual(said,[]);assert.equal(store['casi-casi:v2:2026-12-29'],'[1]');assert.equal(store['casi-casi:anonymous-player'],own);
    fail=false;waits[1][0]();await new Promise(done=>setTimeout(done,5));assert.deepEqual(said,['faraday:cuenta']);assert.equal(waits.length,2);
    // Borrada desde otro dispositivo: fuera todo, identificador nuevo y recarga con su aviso.
    const fresh=randomUUID(),went=[];page.sessionStorage={clear(){}};page.location={replace:to=>went.push(to)};page.fetch=async()=>Response.json({player:fresh,erased:true,account:null});
    const session=new Map();page.sessionStorage={clear:()=>session.clear(),getItem:key=>session.get(key)??null,setItem:(key,value)=>session.set(key,value),removeItem:key=>session.delete(key)};
    page.syncPlayer();await new Promise(done=>setTimeout(done,5));
    assert.deepEqual(went,['/?borrada=otro']);assert.deepEqual(Object.keys(store),['casi-casi:anonymous-player']);assert.equal(store['casi-casi:anonymous-player'],fresh);
    // Una petición a medias guarda algo antes de que la página se vaya: al recargar tampoco queda. Y solo se barre esa vez.
    const reload=()=>{const next={...page,fetch:()=>new Promise(()=>{})};next.window=next;vm.createContext(next);run('community.js',next)};
    store['casi-casi:progreso']='{"coins":900}';store['casi-casi:anonymous-player']=own;reload();
    assert.deepEqual(Object.keys(store),['casi-casi:anonymous-player']);assert.equal(store['casi-casi:anonymous-player'],fresh);
    store['casi-casi:progreso']='{}';reload();assert.equal(store['casi-casi:progreso'],'{}');delete store['casi-casi:progreso'];
    // Dos preguntas a la vez y la vieja contesta la última («sin cuenta», de antes de entrar): no se le hace caso.
    const replies=[];page.fetch=()=>new Promise(done=>replies.push(done));said.length=0;
    const first=page.syncPlayer(),second=page.syncPlayer();
    replies[1](Response.json({player:fresh,account:{email:'ana@correo.test'},progress:{}}));await second;replies[0](Response.json({player:fresh,account:null}));await first;
    assert.deepEqual(said,['faraday:cuenta'],'La respuesta vieja no cierra la cuenta');
    // Se sale mientras viajaba la pregunta: al llegar no vuelve a abrir la cuenta.
    const late=page.syncPlayer();page.leaveAccount(randomUUID());said.length=0;replies[2](Response.json({player:fresh,account:{email:'ana@correo.test'},progress:{}}));await late;assert.deepEqual(said,[]);
  }

  // Entra una cuenta donde se había acabado la sesión de otra (foreign): los días y el apodo de aquella no pasan a esta. En cambio,
  // lo jugado sin cuenta sí se sube a la que entra.
  const [uuid,mine]=[randomUUID(),randomUUID()];
  // «local» = el servidor no lo dice (la primera se borró, o falta la función), pero aquí consta de qué cuenta era.
  for(const foreign of [true,'local',undefined]){
    if(foreign==='local')store['casi-casi:progreso:cuenta']=JSON.stringify({owner:uuid});else delete store['casi-casi:progreso:cuenta'];
    store['casi-casi:anonymous-player']=uuid;store['casi-casi:v2:2026-12-29']='[1,2,3]';store['casi-casi:duelo:perfil']='{"name":"Ana"}';const sent=[];
    page.DAYS=[{id:'2026-12-29',questions:[{id:'q1'},{id:'q2'},{id:'q3'}]}];
    page.fetch=async(route,{body})=>{sent.push([route,JSON.parse(body)]);return Response.json(route==='/api/jugador'?{player:mine,account:{email:'eli@correo.test'},progress:{'2026-12-20':[4,5,6]},...(foreign===true?{foreign}:{})}:{})};
    await page.syncPlayer();const answers=sent.filter(([route])=>route==='/api/answers');
    assert.equal(store['casi-casi:anonymous-player'],mine);assert.equal(store['casi-casi:v2:2026-12-20'],'[4,5,6]');
    if(foreign){assert.equal(answers.length,0);assert(!Object.hasOwn(store,'casi-casi:v2:2026-12-29'));assert.match(store['casi-casi:duelo:perfil'],/"Jugador \d{3}"/)}
    else{assert.deepEqual(answers.map(([,one])=>[one.player,one.guess]),[[mine,1],[mine,2],[mine,3]]);assert.equal(store['casi-casi:duelo:perfil'],'{"name":"Ana"}')}
    delete store['casi-casi:v2:2026-12-20'];
  }
}
