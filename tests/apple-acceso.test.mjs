// «Iniciar sesión con Apple» en el servidor (lib/apple-acceso.mjs, lib/auth.mjs y las rutas /api/auth/apple-*). Apple y Supabase son
// simulados y las claves se crean al vuelo: no usa red ni credenciales.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomUUID,verify} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createApi} from '../lib/api.mjs';
import {createAppleAccess,appleAccessFromEnv,MAX_FICHA} from '../lib/apple-acceso.mjs';
import {createAuth} from '../lib/auth.mjs';
import {fileStore} from '../lib/stores.mjs';

const SITE='https://faraday.test',SUPABASE='https://proyecto.supabase.test',SECRET='sb_secret_prueba',APP='gg.faraday.app',WEB='gg.faraday.web';
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'P-256'}),PEM=privateKey.export({type:'pkcs8',format:'pem'});
const sha=text=>createHash('sha256').update(text).digest('hex'),part=data=>Buffer.from(JSON.stringify(data)).toString('base64url');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-apple-acceso-'));
const env={APPLE_SIGNIN_KEY:PEM,APPLE_SIGNIN_KEY_ID:'CLAVE00001',APPLE_SIGNIN_TEAM_ID:'EQUIPO0001',SUPABASE_SECRET_KEY:SECRET};

// Apple: comprueba el client_secret de verdad y recuerda qué fichas ha dado y cuáles se han revocado.
function fakeApple(){
  const codes=new Map(),live=new Map(),calls=[],state={token:0,revoke:0,calls,codes,live};
  state.fetch=async(url,init)=>{
    const route=new URL(url).pathname,form=new URLSearchParams(init.body);calls.push({route,form});
    assert.equal(new URL(url).origin,'https://appleid.apple.com');assert.equal(init.method,'POST');assert.equal(init.headers['Content-Type'],'application/x-www-form-urlencoded');assert(init.signal,'Con tiempo límite');
    const [head,body,signature]=form.get('client_secret').split('.'),claims=JSON.parse(Buffer.from(body,'base64url'));
    assert(verify('sha256',Buffer.from(head+'.'+body),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64url')));
    assert.deepEqual(JSON.parse(Buffer.from(head,'base64url')),{alg:'ES256',kid:'CLAVE00001'});
    assert.equal(claims.iss,'EQUIPO0001');assert.equal(claims.aud,'https://appleid.apple.com');assert.equal(claims.sub,form.get('client_id'));assert(claims.exp-claims.iat<=300);
    if(route==='/auth/token'){
      assert.equal(form.get('grant_type'),'authorization_code');assert.equal(form.has('redirect_uri'),false,'La hoja nativa no lleva redirect_uri');
      if(state.hold){const wait=state.hold;state.hold=null;await wait}
      if(state.token-->0)throw Error('sin red con '+form.get('code'));
      if(!codes.has(form.get('code')))return Response.json({error:'invalid_grant'},{status:400});
      const ficha=codes.get(form.get('code'));codes.delete(form.get('code'));live.set(ficha.ficha,form.get('client_id'));return Response.json({access_token:'a',refresh_token:ficha.ficha,id_token:`${part({alg:'RS256'})}.${part({sub:ficha.sub})}.x`});
    }
    assert.equal(route,'/auth/revoke');assert.equal(form.get('token_type_hint'),'refresh_token');
    if(state.revoke-->0)return Response.json({error:'server_error'},{status:500});
    if(live.get(form.get('token'))===form.get('client_id'))live.delete(form.get('token'));
    return new Response(null,{status:200});
  };
  return state;
}
// Supabase Auth: mezcla app_metadata como el de verdad y comprueba el valor de un solo uso.
function fakeSupabase({apple=true}={}){
  const users=new Map(),tokens=new Map(),pkce=new Map(),state={users,down:0,put:0,get:0,calls:[]};
  const session=user=>{const access='acc-'+randomUUID();tokens.set(access,user.id);return {access_token:access,refresh_token:'ref-'+randomUUID(),expires_in:3600,user:structuredClone(user)}};
  const find=(email,provider,sub='sub-'+email)=>{let user=[...users.values()].find(one=>one.email===email);if(!user){user={id:randomUUID(),email,app_metadata:{provider,providers:[]},user_metadata:{}};users.set(user.id,user)}if(!user.app_metadata.providers.includes(provider)){user.app_metadata.providers.push(provider);(user.identities??=[]).push({identity_id:randomUUID(),id:provider==='apple'?sub:randomUUID(),provider})}return user};
  state.fetch=async(url,init={})=>{
    const target=new URL(url),route=target.pathname.replace('/auth/v1',''),grant=target.searchParams.get('grant_type'),body=init.body?JSON.parse(init.body):{};state.calls.push({route:route+target.search,body});
    const bearer=(init.headers.Authorization||'').replace('Bearer ','');
    if(route==='/settings')return Response.json({external:{email:true,google:true,apple}});
    if(route==='/rest/v1/rpc/player_taken')return Response.json([...users.values()].some(one=>one.id!==body.p_except&&one.app_metadata.jugador===body.p_player));
    if(route==='/otp'){find(body.email,'email');return Response.json({})}
    if(route==='/verify')return Response.json(session(find(body.email,'email')));
    if(route==='/user')return users.has(tokens.get(bearer))?Response.json(users.get(tokens.get(bearer))):Response.json({},{status:401});
    if(grant==='id_token'){
      if(state.down-->0)return Response.json({},{status:503});
      const claims=JSON.parse(Buffer.from(body.id_token.split('.')[1],'base64url'));assert.equal(body.provider,'apple');
      return claims.nonce===sha(body.nonce)?Response.json(session(find(claims.email,'apple',claims.sub))):Response.json({error_code:'bad_jwt',msg:'Nonces mismatch '+body.nonce},{status:400});
    }
    if(grant==='pkce'){const one=pkce.get(body.auth_code);if(!one||createHash('sha256').update(body.code_verifier).digest('base64url')!==one.challenge)return Response.json({},{status:400});return Response.json({...session(find(one.email,one.provider,one.sub)),...one.extra})}
    if(route.startsWith('/admin/users/')){
      assert.equal(bearer,SECRET);const user=users.get(route.slice(13));
      if(init.method==='DELETE'){users.delete(route.slice(13));return Response.json({})}
      if(!init.method||init.method==='GET')return state.get-->0?Response.json({},{status:500}):Response.json(user);
      if(state.put-->0)return Response.json({},{status:500});
      for(const [key,value] of Object.entries(body.app_metadata))if(value===null)delete user.app_metadata[key];else user.app_metadata[key]=value;
      return Response.json(user);
    }
    return Response.json({},{status:404});
  };
  // La vuelta de una entrada por la web.
  state.back=(location,email,extra,sub)=>{const params=new URL(location).searchParams,code='vuelta-'+randomUUID();pkce.set(code,{challenge:params.get('code_challenge'),provider:params.get('provider'),email,extra,sub});return '/api/auth/callback?code='+code};
  state.user=email=>[...users.values()].find(one=>one.email===email);
  return state;
}
let folder=0;
function world({on=true,active=true,later}={}){
  // El canje sigue después de responder: cada petición de la prueba espera a que acabe, salvo si se pasa otro later.
  const works=[];later??=work=>{works.push(work);return true};
  const time={at:Date.now()},now=()=>time.at,store=fileStore(path.join(root,String(folder++),'answers.json'));
  const apple=fakeApple(),supabase=fakeSupabase({apple:active}),logs=[],seen=[],log=(...all)=>logs.push(all.map(String).join(' '));
  const access=on?appleAccessFromEnv(env,{fetch:apple.fetch,log}):null;
  const auth=createAuth({url:SUPABASE,key:SECRET,fetch:supabase.fetch,log,now,apple:access});
  const api=createApi({store,auth,log,later,now});
  function device(app=true){
    const jar=new Map();
    async function call(route,body={},{method='POST',headers={}}={}){
      const response=await api.handle(new Request(SITE+route,{method,body:method==='GET'?undefined:typeof body==='string'?body:JSON.stringify(body),
        headers:{host:'faraday.test','x-forwarded-proto':'https',...(app?{'x-faraday-app':'ios'}:{}),...(jar.size?{cookie:[...jar].map(one=>one.join('=')).join('; ')}:{}),...headers}}));
      await Promise.all(works.splice(0));const cookies=response.headers.getSetCookie();
      for(const line of cookies){const [pair]=line.split('; '),at=pair.indexOf('=');if(/Max-Age=0/.test(line))jar.delete(pair.slice(0,at));else jar.set(pair.slice(0,at),pair.slice(at+1))}
      const text=await response.text();seen.push(text);let data=null;try{data=JSON.parse(text)}catch{}
      return {status:response.status,data,text,cookies,location:response.headers.get('location')};
    }
    // Lo que hace la app: pide el valor, se lo pasa a Apple y manda lo que Apple devuelve.
    async function enter(email,{aud=APP,sub='sub-'+email,by=sub,code='codigo-'+randomUUID(),ficha='ficha.'+randomUUID(),...extra}={}){
      const {nonce}=(await call('/api/auth/apple-inicio')).data;if(ficha)apple.codes.set(code,{ficha,sub:by});
      const token=identity({email,aud,nonce,sub});return {token,code,ficha,...await call('/api/auth/apple-app',{token,code,player:randomUUID(),...extra})};
    }
    return {jar,call,enter};
  }
  return {apple,supabase,access,auth,logs,seen,device,store,time};
}
const identity=({email,aud=APP,nonce,sub})=>`${part({alg:'RS256',kid:'x'})}.${part({iss:'https://appleid.apple.com',aud,sub,email,nonce})}.firma`;
const cleared=answer=>answer.cookies.some(line=>/^faraday_apple=;.*Max-Age=0/.test(line));

try{
  // 1. La configuración: a medias o con una clave que no vale, apagado y sin enseñar ningún valor.
  {
    const logs=[],make=change=>appleAccessFromEnv({...env,...change},{log:line=>logs.push(line)});
    assert.equal(appleAccessFromEnv({SUPABASE_SECRET_KEY:SECRET},{log:line=>logs.push(line)}),null);assert.deepEqual(logs,[],'Sin variables no avisa de nada');
    for(const change of [{APPLE_SIGNIN_KEY:''},{APPLE_SIGNIN_KEY_ID:''},{APPLE_SIGNIN_TEAM_ID:' '},{SUPABASE_SECRET_KEY:''},{APPLE_SIGNIN_KEY:'no-es-una-clave'},{APPLE_SIGNIN_KEY_ID:'corto'},
      {APPLE_SIGNIN_WEB:APP},{APPLE_SIGNIN_KEY:generateKeyPairSync('ec',{namedCurve:'P-384'}).privateKey.export({type:'pkcs8',format:'pem'})}]){
      const before=logs.length;assert.equal(make(change),null);assert.equal(logs.length,before+1);
    }
    assert(!/no-es-una-clave|corto|BEGIN|CLAVE00001|EQUIPO0001|sb_secret/.test(logs.join('\n')));
    assert(make({APPLE_SIGNIN_KEY:PEM.replaceAll('\n','\\n')}),'Vale el .p8 con \\n escritos');
    const own=make({APPLE_SIGNIN_APP:'gg.otra.app',APPLE_SIGNIN_WEB:'gg.otra.web'});assert.deepEqual([own.app,own.web],['gg.otra.app','gg.otra.web']);
  }
  // 2. El cifrado: ida y vuelta, manipulado, de otro usuario y con otra clave.
  {
    const access=appleAccessFromEnv(env),id=randomUUID(),one={ficha:'ficha-secreta',cliente:WEB},saved=access.guardar(one,id);
    assert.deepEqual(access.leer(saved,id),one);assert(!Buffer.from(saved,'base64url').includes('ficha'));assert.notEqual(access.guardar(one,id),saved);
    assert.equal(access.leer(saved,randomUUID()),null,'Lo de una cuenta no se lee desde otra');
    for(const at of [0,14,30]){const bytes=Buffer.from(saved,'base64url');bytes[at]^=1;assert.equal(access.leer(bytes.toString('base64url'),id),null)}
    for(const bad of ['','abc',null,7,saved.slice(0,30)])assert.equal(access.leer(bad,id),null);
    assert.equal(createAppleAccess({clave:PEM,kid:'CLAVE00001',equipo:'EQUIPO0001',secreto:'otra'}).leer(saved,id),null);
    assert.equal(access.guardar({ficha:'x'.repeat(MAX_FICHA+1),cliente:APP},id),null,'Una ficha enorme no cabe en la cookie');
  }
  // 3. Apagado, por no tener las variables o por no estar Apple en Supabase: como hoy.
  {
    const old='{"providers":{"email":true,"google":true,"apple":true,"discord":false,"twitch":false}}';
    const off=world({on:false}),a=off.device();
    let r=await a.call('/api/auth/estado');assert.equal(r.text,old);
    for(const route of ['apple-inicio','apple-app'])assert.equal((await a.call('/api/auth/'+route)).status,503);
    r=await a.call('/api/auth/apple',{},{method:'GET'});assert.equal(r.status,302);assert.match(a.jar.get('faraday_pkce'),/^[\w-]{64}$/,'La cookie de la web no cambia');
    r=await a.call(off.supabase.back(r.location,'web@prueba.test',{provider_refresh_token:'ficha-web'}),{},{method:'GET'});assert.equal(r.location,'/?sesion=ok');assert.equal(off.supabase.user('web@prueba.test').app_metadata.apple_web,undefined);
    const half=world({active:false}),b=half.device();
    assert.equal((await b.call('/api/auth/estado')).text,old.replace('"apple":true','"apple":false'));assert.equal((await b.call('/api/auth/apple-inicio')).status,503);
    assert.equal((await world().device(false).call('/api/auth/estado')).text,old.slice(0,-1)+',"apple_app":true}');
  }
  // 4. Entrar desde la app.
  {
    const w=world(),{apple,supabase}=w,a=w.device(),web=w.device(false);
    for(const route of ['apple-inicio','apple-app']){
      assert.equal((await web.call('/api/auth/'+route)).status,404,'Sin la cabecera de la app, la ruta no existe');
      assert.equal((await a.call('/api/auth/'+route,{},{headers:{origin:'https://otra.test'}})).status,403);
      assert.equal((await a.call('/api/auth/'+route,{},{method:'GET'})).status,405);
    }
    let r=await a.call('/api/auth/apple-inicio');assert.equal(r.status,200);assert.deepEqual(Object.keys(r.data),['nonce']);assert.equal(r.data.nonce,sha(a.jar.get('faraday_apple')));
    assert.match(r.cookies[0],/^faraday_apple=[\w-]{43}\.[a-z0-9]{6}\.[\w-]{43}; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax; Secure$/);
    const player=randomUUID();r=await a.enter('ana@prueba.test',{player});
    assert.equal(r.status,200);assert.deepEqual(r.data,{account:{email:'ana@prueba.test',name:null,provider:'apple'}});assert(cleared(r)&&a.jar.has('faraday_sesion')&&a.jar.has('faraday_refresco'));
    const ana=supabase.user('ana@prueba.test'),meta=ana.app_metadata;assert.equal(meta.jugador,player);assert.equal(meta.apple_web,undefined);
    assert.deepEqual(w.access.leer(meta.apple_app,ana.id),{ficha:r.ficha,cliente:APP});
    // Un solo uso: repetir lo mismo sin la cookie, o con un valor nuevo, no vale.
    const again={token:r.token,code:r.code,player};assert.equal((await a.call('/api/auth/apple-app',again)).status,400);
    await a.call('/api/auth/apple-inicio');const replay=await a.call('/api/auth/apple-app',again);assert.equal(replay.status,401);assert(cleared(replay));
    // Token de otra app y datos con mala forma: ni se le pregunta a Supabase, y el valor se gasta.
    const asked=()=>supabase.calls.filter(one=>one.route.includes('id_token')).length,before=asked();
    for(const aud of [WEB,'otra.app',[APP],undefined])assert.equal((await a.enter('ana@prueba.test',{aud:aud??null})).status,400);
    for(const bad of [{token:'a.b'},{token:7},{token:'x'.repeat(5000)+'.e30.x'},{token:'e30.no.x'},{code:7},{code:'con espacios'},{code:'x'.repeat(1025)}]){r=await a.enter('ana@prueba.test',bad);assert.equal(r.status,400,JSON.stringify(bad).slice(0,60));assert(cleared(r))}
    for(const [text,status] of [['{',400],['"'+'x'.repeat(9000)+'"',413]]){await a.call('/api/auth/apple-inicio');r=await a.call('/api/auth/apple-app',text);assert.equal(r.status,status);assert(cleared(r))}
    assert.equal(asked(),before);
    supabase.down=1;r=await a.enter('ana@prueba.test');assert.equal(r.status,503);assert(cleared(r));
    // Si el canje, la ficha o el guardado fallan, se entra igual.
    const saved=meta.apple_app;apple.token=1;assert.equal((await a.enter('ana@prueba.test')).status,200);
    assert.equal((await a.enter('ana@prueba.test',{ficha:null})).status,200);assert.equal((await a.enter('ana@prueba.test',{code:null,ficha:null})).status,200);
    supabase.put=1;assert.equal((await a.enter('ana@prueba.test')).status,200);assert.equal(meta.apple_app,saved);
    assert(w.logs.some(line=>/Apple 400 invalid_grant/.test(line))&&w.logs.some(line=>/sin conexión con Apple/.test(line)));
    // Volver a entrar renueva la ficha y no toca el jugador.
    r=await a.enter('ana@prueba.test');assert.equal(w.access.leer(meta.apple_app,ana.id).ficha,r.ficha);assert.equal(meta.jugador,player);
    // Ninguna ruta saca app_metadata, y enlazar otra vez la conserva.
    r=await a.call('/api/jugador',{player});assert.deepEqual(r.data.account,{email:'ana@prueba.test',name:null,provider:'apple'});
    for(const [route,body] of [['social',{action:'activar',name:'Ana'}],['social',{action:'amigos'}],['progreso',{action:'leer'}],['lobby',{action:'pulso',name:'Ana'}],['moderacion',{action:'bloqueados'}]])await a.call('/api/'+route,body);
    meta.sancion_sin_mirar=true;await a.call('/api/jugador',{player});assert.equal(meta.sancion_sin_mirar,undefined);assert(meta.apple_app,'Enlazar no pierde la ficha');
    delete meta.jugador;await a.call('/api/jugador',{player});assert.equal(meta.jugador,player);assert(meta.apple_app);
    const out=w.seen.join('\n')+w.logs.join('\n');
    for(const secret of [SECRET,PEM.split('\n')[1],'CLAVE00001','ficha.','codigo-','sub-','acc-','ref-',meta.apple_app,'Nonces'])assert(!out.includes(secret),'Se escapa '+secret.slice(0,8));
    assert(!w.logs.join('\n').includes('ana@prueba.test')&&!w.logs.join('\n').includes(ana.id));
  }
  // 5. Por la web: solo se guarda si esa entrada ha sido con Apple, aunque la cuenta tenga más proveedores.
  {
    const w=world(),{supabase}=w,b=w.device(false),email='bea@prueba.test',token=extra=>({provider_token:'p',...extra});
    const go=async(provider,extra)=>{const r=await b.call('/api/auth/'+provider,{},{method:'GET'});return await b.call(supabase.back(r.location,email,extra),{},{method:'GET'})};
    assert.equal((await go('apple')).location,'/?sesion=ok');const bea=supabase.user(email);assert(bea.app_metadata.jugador);assert.equal(bea.app_metadata.apple_web,false,'Sin ficha se entra igual y se apunta');
    assert.equal((await go('google',token({provider_refresh_token:'de-google'}))).location,'/?sesion=ok');assert.equal(bea.app_metadata.apple_web,false,'La ficha de Google no se guarda');
    assert.equal((await go('apple',token({provider_refresh_token:'ficha-web'}))).location,'/?sesion=ok');assert.deepEqual(w.access.leer(bea.app_metadata.apple_web,bea.id),{ficha:'ficha-web',cliente:WEB});assert.equal(b.jar.has('faraday_pkce'),false);
    await w.device().enter(email);assert(bea.app_metadata.apple_app&&bea.app_metadata.apple_web,'La de la app y la de la web conviven');
  }
  // 6. Borrar la cuenta.
  {
    const erase=async(w,d)=>{const r=await d.call('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(r.status,200);assert.equal(r.data.erased,true);assert.equal(w.supabase.users.size,0,'La cuenta se borra siempre');return r.data};
    const revoked=w=>w.apple.calls.filter(one=>one.route==='/auth/revoke').map(one=>one.form.get('client_id')).sort();
    // Con las dos fichas: se revoca cada una con su cliente, y la vista previa no toca nada.
    let w=world(),d=w.device();const {ficha}=await d.enter('cris@prueba.test');let user=w.supabase.user('cris@prueba.test');
    w.apple.live.set('ficha-web',WEB);await w.auth.appleKeep(w.auth.account(user),{token:'ficha-web'});assert.equal(w.apple.live.size,2);assert(w.apple.live.has(ficha));
    await d.call('/api/auth/borrar',{preview:true});assert.deepEqual(revoked(w),[]);
    let data=await erase(w,d);assert.deepEqual(Object.keys(data).sort(),['erased','manage','player']);assert.equal(w.apple.live.size,0);assert.deepEqual(revoked(w),[APP,WEB]);
    // Un fallo: se reintenta una vez. Dos: se borra igual y se avisa.
    w=world();d=w.device();await d.enter('dani@prueba.test');w.apple.revoke=1;assert.equal('apple' in await erase(w,d),false);assert.equal(revoked(w).length,2);
    w=world();d=w.device();const e=await d.enter('eva@prueba.test');w.apple.revoke=9;user=w.supabase.user('eva@prueba.test');assert.equal((await erase(w,d)).apple,true);assert.equal(revoked(w).length,2);
    const log=w.logs.join('\n');assert.match(log,/Borrar cuenta, Apple: Apple 500 server_error/);for(const secret of ['eva@prueba.test',user.id,e.ficha])assert(!log.includes(secret));
    // Sin ficha, manipulada o de otra cuenta: se borra y se avisa, sin llamar a Apple.
    for(const change of [meta=>{delete meta.apple_app},meta=>{meta.apple_app='x'+meta.apple_app.slice(1)+'A'},(meta,access)=>{meta.apple_app=access.guardar({ficha:'ajena',cliente:APP},randomUUID())}]){
      w=world();d=w.device();await d.enter('fran@prueba.test');change(w.supabase.user('fran@prueba.test').app_metadata,w.access);assert.equal((await erase(w,d)).apple,true);assert.deepEqual(revoked(w),[]);
    }
    // Una cuenta de correo y un invitado: la respuesta de siempre.
    for(const on of [true,false]){
      w=world({on});d=w.device(false);await d.call('/api/auth/verificar',{email:'gil@prueba.test',code:'123456',player:randomUUID()});assert.deepEqual(Object.keys(await erase(w,d)).sort(),['erased','manage','player']);
      await d.call('/api/jugador');assert.deepEqual(Object.keys(await erase(w,d)).sort(),['erased','manage','player']);
    }
  }
  // 6 bis. El valor de un solo uso lleva la hora firmada: caduca a los 10 minutos aunque se conserve la cookie, y no se puede alterar.
  {
    const w=world(),d=w.device(),email='iris@prueba.test',start=async()=>{const {nonce}=(await d.call('/api/auth/apple-inicio')).data;return {cookie:d.jar.get('faraday_apple'),token:identity({email,nonce,sub:'i'})}};
    const send=async({cookie,token})=>{d.jar.set('faraday_apple',cookie);return (await d.call('/api/auth/apple-app',{token,code:null})).status};
    let one=await start();w.time.at+=599000;assert.equal(await send(one),200);
    one=await start();w.time.at+=601000;assert.equal(await send(one),400,'Caducado');
    one=await start();const [random,at,sign]=one.cookie.split('.'),forged=(cookie)=>({cookie,token:identity({email,nonce:sha(cookie),sub:'i'})});
    for(const cookie of [random,random+'.'+at,[random,(parseInt(at,36)+99999).toString(36),sign].join('.'),[random,at,'A'.repeat(43)].join('.'),one.cookie+'.x','undefined.undefined'])assert.equal(await send(forged(cookie)),400,cookie);
    assert.equal(await send(one),200);
  }
  // 6 ter. El código de otra persona no se guarda: su permiso no se puede retirar borrando esta cuenta.
  {
    const w=world(),d=w.device(),{ficha}=await d.enter('javi@prueba.test',{by:'sub-victima'}),user=w.supabase.user('javi@prueba.test');
    assert.equal(user.app_metadata.apple_app,false);assert(w.logs.some(line=>line.includes('el código es de otra persona')));assert(!w.logs.join().includes('sub-'));
    const r=await d.call('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(r.data.apple,true);assert(w.apple.live.has(ficha),'El de la otra persona sigue');
    assert.equal((await d.enter('javi@prueba.test',{by:null})).status,200);assert.equal(w.supabase.user('javi@prueba.test').app_metadata.apple_app,false,'Sin saber de quién es, tampoco');
  }
  // 6 quater. Falla el canje de un lado y el otro tiene ficha: al borrar se avisa. Si después va bien, ya no.
  {
    const email='kai@prueba.test',erase=async d=>(await d.call('/api/auth/borrar',{confirm:'BORRAR'})).data,web=async(w,d,extra)=>{const r=await d.call('/api/auth/apple',{},{method:'GET'});await d.call(w.supabase.back(r.location,email,extra),{},{method:'GET'})};
    const both=async(steps)=>{const w=world(),d=w.device();for(const step of steps)await step(w,d);const {apple_app:app,apple_web:web}=w.supabase.user(email).app_metadata,meta={app,web};return {meta,data:await erase(d),live:w.apple.live.size}};
    const appOk=(w,d)=>d.enter(email),appBad=(w,d)=>d.enter(email,{ficha:null}),appNone=(w,d)=>d.enter(email,{code:null,ficha:null}),webOk=(w,d)=>web(w,d,{provider_refresh_token:'f'}),webBad=(w,d)=>web(w,d,{}),putBad=(w,d)=>{w.supabase.put=1;return d.enter(email)};
    for(const [steps,side] of [[[webOk,appBad],'app'],[[webOk,appNone],'app'],[[webOk,putBad],'app'],[[appOk,webBad],'web']]){const r=await both(steps);assert.equal(r.meta[side],false);assert.equal(typeof r.meta[side==='app'?'web':'app'],'string');assert.equal(r.data.apple,true);assert.equal(r.live,steps[1]===putBad?1:0)}
    for(const steps of [[webOk,appBad,appOk],[appOk,webBad,webOk],[webOk,appOk,appBad,webBad]]){const r=await both(steps);assert.deepEqual(Object.values(r.meta).map(one=>typeof one),['string','string'],'Una ficha buena no se pierde');assert.equal('apple' in r.data,false)}
  }
  // Dos entradas a la vez: el primer canje de la app se queda esperando mientras termina la otra entrada.
  for(const [first,second,get] of [['bien','web',0],['mal','web',0],['mal','app',0],['mal','nada',0],['mal','nada',1]]){
    const works=[],w=world({later:work=>{works.push(work);return true}}),email='lua@prueba.test',d=w.device(),note=[first,second,get].join();let go;
    await d.enter(email,{sub:'l'});await Promise.all(works);const user=w.supabase.user(email);delete user.app_metadata.apple_app; // La cuenta ya existe y aún no tiene ficha.
    w.apple.live.clear();w.apple.hold=new Promise(done=>{go=done});assert.equal((await d.enter(email,{sub:'l',...(first==='mal'?{ficha:null}:{})})).status,200);const slow=works.at(-1);
    if(second==='web'){const b=w.device(false),r=await b.call('/api/auth/apple',{},{method:'GET'});w.apple.live.set('f',WEB);await b.call(w.supabase.back(r.location,email,{provider_refresh_token:'f'},'l'),{},{method:'GET'});await works.at(-1);assert(user.app_metadata.apple_web,note)}
    if(second==='app'){await w.device().enter(email,{sub:'l'});await works.at(-1);assert(user.app_metadata.apple_app,note)}
    w.supabase.get=get;go();await slow;const {apple_app:app,apple_web:web}=user.app_metadata;
    assert.equal(typeof web,second==='web'?'string':'undefined',note);assert.equal(typeof app,first==='bien'||second==='app'?'string':'boolean',note);
    const erased=(await d.call('/api/auth/borrar',{confirm:'BORRAR'})).data;assert.equal(erased.apple,typeof app==='boolean'?true:undefined,note);assert.equal(w.apple.live.size,0,note);
  }
  // Enlazar el jugador con datos de antes tampoco pisa una ficha recién guardada.
  {
    const w=world(),d=w.device();await d.enter('mar@prueba.test');const user=w.supabase.user('mar@prueba.test'),good=user.app_metadata.apple_app,old=w.auth.account(structuredClone(user));old.meta.apple_app=false;old.pending=true;
    await w.auth.link(old,old.player);assert.equal(user.app_metadata.apple_app,good);
  }
  // 6 quinquies. Una sanción sigue a la cuenta de Apple aunque vuelva con el correo oculto, por la app o por la web.
  {
    const DAY=86400000,digest=player=>sha(player),sub='001234.fija';
    const run=async({on=true,back,first='lia@prueba.test',fails=false})=>{
      const w=world({on}),d=w.device(),until=w.time.at+7*DAY,web=async(email,id)=>{const b=w.device(false),r=await b.call('/api/auth/apple',{},{method:'GET'});await b.call(w.supabase.back(r.location,email,{provider_refresh_token:'f'},id),{},{method:'GET'});return b};
      const come=async(way,email,id)=>{if(way==='web')return await web(email,id);const b=w.device();assert.equal((await b.enter(email,{sub:id})).status,200);return b};
      const one=await come(on?'app':'web',first,sub);await w.store.moderation.setSanction(digest(w.supabase.user(first).app_metadata.jugador),until);
      assert.equal((await one.call('/api/auth/borrar',{preview:true})).data.sanction,new Date(until).toISOString());
      // Si no se puede guardar alguna huella, no se borra nada.
      if(fails){const keep=w.store.moderation.keepMark;let n=0;w.store.moderation.keepMark=async(...all)=>{if(++n===2)throw Error('500');return await keep(...all)};assert.equal((await one.call('/api/auth/borrar',{confirm:'BORRAR'})).status,503);assert.equal(w.supabase.users.size,1);w.store.moderation.keepMark=keep}
      assert.equal((await one.call('/api/auth/borrar',{confirm:'BORRAR'})).status,200);assert.equal(w.supabase.users.size,0);
      const apply=w.store.moderation.applyMark;let n=0;if(fails)w.store.moderation.applyMark=async(...all)=>{if(++n===2)throw Error('500');return await apply(...all)};
      const again=await come(...back);w.store.moderation.applyMark=apply;const user=w.supabase.user(back[1]);
      if(fails){assert.equal(user.app_metadata.sancion_sin_mirar,true);await again.call('/api/jugador',{player:user.app_metadata.jugador});assert.equal(user.app_metadata.sancion_sin_mirar,undefined)}
      assert(!/001234|lia@|[a-f0-9]{64}/.test(w.logs.join('\n')));
      return await w.store.moderation.sanction(digest(user.app_metadata.jugador))===until;
    };
    const hidden='oculto@privaterelay.appleid.com';
    assert.equal(await run({back:['app',hidden,sub]}),true);assert.equal(await run({back:['web',hidden,sub]}),true);assert.equal(await run({back:['app',hidden,sub],fails:true}),true);
    assert.equal(await run({back:['app','lia@prueba.test','otra-cuenta-de-apple']}),true,'La del correo sigue valiendo');
    assert.equal(await run({back:['app',hidden,'otra-persona']}),false,'Otra persona entra libre');
    assert.equal(await run({on:false,back:['web',hidden,sub]}),false,'Sin las variables, como hoy: solo el correo');
    // Una cuenta sin Apple deja una sola huella, la del correo.
    const {auth}=world(),mail=auth.account({id:'x',email:'a@b.es',identities:[{provider:'google',id:'g'}]});assert.deepEqual(auth.marks(mail),[auth.mark('a@b.es')]);
  }
  // 7. En Vercel el canje sigue después de responder: no retrasa la entrada.
  {
    const works=[],w=world({later:work=>{works.push(work);return true}}),d=w.device();
    assert.equal((await d.enter('hugo@prueba.test')).status,200);await Promise.all(works);assert(w.supabase.user('hugo@prueba.test').app_metadata.apple_app);
  }
  // 8. Lo que crece la cookie: app_metadata va en el JWT de Supabase. Con las dos fichas y un token largo tiene que caber en 4096.
  {
    const access=appleAccessFromEnv(env),id=randomUUID(),email='a'.repeat(30)+'@privaterelay.appleid.com',size=length=>{
      const save=cliente=>access.guardar({ficha:'r'.repeat(length),cliente},id),base={iss:SUPABASE+'/auth/v1',sub:id,aud:'authenticated',exp:1,iat:1,email,phone:'',app_metadata:{provider:'apple',providers:['apple','email','google'],jugador:id},
        user_metadata:{email,email_verified:true,full_name:'N'.repeat(40),avatar_url:'u'.repeat(120),picture:'u'.repeat(120),iss:'https://appleid.apple.com',phone_verified:false,provider_id:'0'.repeat(44),sub:'0'.repeat(44),custom_claims:{auth_time:1,is_private_email:true}},role:'authenticated',aal:'aal1',amr:[{method:'oauth',timestamp:1}],session_id:id,is_anonymous:false};
      const cookie=apple=>`faraday_sesion=${part({alg:'ES256',kid:id,typ:'JWT'})}.${part({...base,app_metadata:{...base.app_metadata,...apple}})}.${'s'.repeat(86)}; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax; Secure`.length;
      return [cookie({}),cookie({apple_app:save(APP)}),cookie({apple_app:save(APP),apple_web:save(WEB)})];
    };
    const [none,one,two]=size(64);console.log(`   cookie de sesión: ${none} → ${one} con la ficha de la app → ${two} con las dos (ficha de 64); con fichas de ${MAX_FICHA}: ${size(MAX_FICHA)[2]}`);
    assert(size(MAX_FICHA)[2]<4096);
  }
  console.log('OK: Iniciar sesión con Apple en el servidor');
}finally{fs.rmSync(root,{recursive:true,force:true})}
