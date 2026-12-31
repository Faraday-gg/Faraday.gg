// La página privada de las denuncias (/api/denuncias, lib/panel-denuncias.mjs): quién entra, qué enseña y que cada denuncia se resuelva
// una sola vez, con los almacenes de archivo y con un Supabase de mentira antes y después de su migración. No usa red ni credenciales.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createApi} from '../lib/api.mjs';
import {createAuth} from '../lib/auth.mjs';
import {fileStore,supabaseStore} from '../lib/stores.mjs';
import {memoryDuels} from '../lib/duelos.mjs';
import {fresh as freshRank} from '../lib/rangos.mjs';

const SITE='https://faraday.test',BASE='https://base.test',DAY=86400000,hash=text=>createHash('sha256').update(text).digest('hex'),me=id=>hash('moderador:'+id);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-panel-')),reply=(data,status=200)=>Response.json(data,{status});
let clock=Date.parse('2026-12-31T10:00:00Z');

// Supabase Auth de mentira: cada token dice de quién es y cómo se entró, como los de verdad.
function fakeAuth(){
  const users=new Map(),refresh=new Map(),yo={down:false,asked:0};
  yo.token=(id,methods)=>'cab.'+Buffer.from(JSON.stringify({sub:id,...(methods===undefined?{}:{amr:methods})})).toString('base64url')+'.firma';
  yo.user=(email,extra={})=>{const user={id:randomUUID(),email,email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{provider:'email',jugador:randomUUID()},user_metadata:{},...extra};users.set(user.id,user);return user};
  yo.renewable=(user,methods)=>{const key='ref-'+randomUUID();refresh.set(key,{user,methods});return key};
  yo.fetch=async(url,init)=>{
    yo.asked++;if(yo.down==='red')throw Error('sin red');if(yo.down)return reply({},yo.down);
    const {pathname,search}=new URL(url);
    if(pathname.endsWith('/user')){try{const user=users.get(JSON.parse(Buffer.from(init.headers.Authorization.split('.')[1],'base64url')).sub);if(user)return reply(user)}catch{}return reply({msg:'invalid JWT'},401)}
    if(search==='?grant_type=refresh_token'){const one=refresh.get(JSON.parse(init.body).refresh_token);return one?reply({access_token:yo.token(one.user.id,one.methods),refresh_token:'ref-nuevo',expires_in:3600,user:one.user}):reply({},400)}
    return reply({},404);
  };
  return yo;
}
const OTP=[{method:'otp',timestamp:1}],TO=' Persona@Example.com,otra@example.com ; revision@example.com kiko@example.com';
function world(store,options={}){
  const supabase=fakeAuth(),logs=[],log=(...a)=>logs.push(a.join(' '));
  const api=createApi({store,auth:createAuth({url:BASE,key:'clave',fetch:supabase.fetch,log}),now:()=>clock,log,duelLimit:null,panel:{to:TO,review:' Revision@example.com '},...options});
  const raw=(cookie,{method='POST',route='denuncias',body={action:'lista'},headers={}}={})=>api.handle(new Request(SITE+'/api/'+route,{method,headers:{host:'faraday.test',...(cookie?{cookie}:{}),...headers},body:method==='GET'||method==='HEAD'?undefined:typeof body==='string'?body:JSON.stringify(body)}));
  const login=(user,methods=OTP)=>'faraday_sesion='+supabase.token(user.id,methods);
  const [ana,beto]=[supabase.user('persona@example.com'),supabase.user('otra@example.com')];
  const ask=async(user,body)=>{const response=await raw(login(user),{body}),text=await response.text();assert.doesNotMatch(text,/[a-f0-9]{64}|@|"ref"|reporter|target|account/,'Nada de huellas, correos ni ref');return {status:response.status,data:JSON.parse(text)}};
  const list=async(user=ana)=>{const r=await ask(user,{action:'lista'});assert.equal(r.status,200,JSON.stringify(r.data));return r.data};
  const solve=(user,id,decision,days)=>ask(user,{action:'resolver',id,ids:all(id),decision,...(days===undefined?{}:{days})});
  return {supabase,logs,api,raw,login,ana,beto,ask,list,solve};
}
let seq=0;
// Los números de sobra no molestan: solo se cierran los del mismo contenido.
const all=id=>[id,...Array.from({length:60},(_,i)=>i+1).filter(one=>one!==id)];
const list0=w=>w.list(w.ana);
const report=async(store,row)=>(await store.moderation.report({reporter:hash('quien'+ ++seq),target:hash('t'),kind:'lobby',ref:'lobby:1',reason:'acoso',name:'Malo',body:'texto feo',note:'',account:true,...row},{max:99,targetMax:999,at:clock})).id;
const full=async response=>({status:response.status,body:await response.text(),headers:[...response.headers]});

try{
  // --- Acceso: a quien le falta una sola condición le sale lo mismo, byte a byte, que en una ruta inventada.
  {
    const store=fileStore(path.join(root,'acceso','answers.json')),{supabase,raw,login,ana,logs}=world(store);await report(store);
    const same=async(name,cookie,headers={},ask=raw)=>{
      for(const one of [{method:'GET'},{method:'HEAD'},{method:'POST'},{method:'PUT'},{method:'DELETE'},{method:'POST',body:'{roto'},{method:'POST',body:'x'.repeat(9000)},{method:'POST',headers:{origin:'https://otra.test'}},{method:'POST',body:{action:'resolver',id:1,decision:'retirada'}}]){
        const options={...one,headers:{...headers,...one.headers}},[got,wanted]=[await full(await ask(cookie,options)),await full(await ask(cookie,{...options,route:'inventada'}))];
        assert.deepEqual(got,wanted,name+' '+one.method);assert.equal(got.status,404);assert.equal(got.body,'{"error":"Ruta no disponible"}');assert(!got.headers.some(([key])=>key==='set-cookie'),name);
      }
    };
    const enters=async(cookie,name)=>{const r=await raw(cookie,{method:'GET'});assert.equal(r.status,200,name);assert.match(r.headers.get('content-type'),/text\/html/)};
    await enters(login(ana),'La de la lista');
    await same('Sin sesión',null);await same('Sesión inventada','faraday_sesion=nada');await same('Refresco inventado','faraday_refresco=nada');
    await same('Otro correo',login(supabase.user('nadie@example.com')));await same('Un alias no se funde',login(supabase.user('persona+1@example.com')));await same('Sin correo',login(supabase.user(null)));
    for(const email_confirmed_at of [null,undefined,''])await same('Sin confirmar',login(supabase.user('persona@example.com',{email_confirmed_at})));
    await same('Cuenta de revisión',login(supabase.user('revision@example.com')));await same('Cuenta de revisión en mayúsculas',login(supabase.user('REVISION@example.com')));
    for(const name of ['password','oauth','recovery','anonymous','totp','sso/saml','OTP'])await same(name,login(ana,[{method:name,timestamp:1}]));
    await same('Código y contraseña',login(ana,[...OTP,{method:'password',timestamp:2}]));
    for(const amr of [null,[],{},'otp',[null],[{}]])await same('amr '+JSON.stringify(amr),login(ana,amr));await same('Sin amr','faraday_sesion='+supabase.token(ana.id));
    await same('La app de iPhone',login(ana),{'x-faraday-app':'ios'});await same('La app, vacía',login(ana),{'x-faraday-app':''});
    // «K» (U+212A) en minúsculas es una «k» normal.
    assert.equal('\u212Aiko@example.com'.toLowerCase(),'kiko@example.com');await same('Letra que parece otra',login(supabase.user('\u212Aiko@example.com')));await enters(login(supabase.user('kiko@example.com')),'La k de verdad');
    await enters(login(supabase.user(' PERSONA@Example.COM ')),'Mayúsculas y espacios');for(const method of ['magiclink','email/signup'])await enters(login(ana,[{method,timestamp:1}]),method);
    // Token ilegible: Auth lo da por bueno, pero no se sabe cómo entró.
    {
      const auth=createAuth({url:BASE,key:'clave',fetch:async()=>reply(ana)}),read=(request,name)=>name==='faraday_sesion'?request.token:null;
      for(const token of ['x','a.b.c','a.'+Buffer.from('null').toString('base64url')+'.c'])assert.deepEqual((await auth.current({token},read)).methods,[]);
    }
    // Sesión renovada: vale lo que diga el token nuevo. Quien entra recibe sus cookies; a quien no, ni eso.
    const renewed=await raw('faraday_refresco='+supabase.renewable(ana,OTP));assert.equal(renewed.status,200);assert.equal(renewed.headers.getSetCookie().length,2);
    assert.equal((await raw('faraday_refresco='+supabase.renewable(ana,OTP),{method:'GET'})).headers.getSetCookie().length,2);
    await same('Renovada con contraseña','faraday_refresco='+supabase.renewable(ana,[{method:'password',timestamp:1}]));await same('Renovada de otro','faraday_refresco='+supabase.renewable(supabase.user('nadie@example.com'),OTP));
    for(const down of ['red',500,429]){supabase.down=down;await same('Auth caído '+down,login(ana))}supabase.down=false;
    // Sin la variable, con basura, con solo la de revisión o sin Auth: apagado, y ni se pregunta quién es.
    for(const panel of [null,undefined,{},{to:''},{to:' , nada'},{to:'revision@example.com',review:'REVISION@example.com'}]){
      const off=world(store,{panel}),before=off.supabase.asked;await same('Apagado',off.login(off.ana),{},off.raw);assert.equal(off.supabase.asked,before);
    }
    const none=world(store,{auth:null});await same('Sin Auth',none.login(none.ana),{},none.raw);
    assert.equal((await store.moderation.list())[0].status,'abierta','Ninguno de esos intentos ha tocado nada');assert.doesNotMatch(logs.join(),/example\.com|[a-f0-9]{64}/);
  }
  // --- La página y sus cabeceras, y lo que se contesta a quien sí entra.
  {
    const store=fileStore(path.join(root,'pagina','answers.json')),{raw,login,ana,solve,ask}=world(store),nonces=new Set();
    for(let i=0;i<2;i++){
      const response=await raw(login(ana),{method:'GET'}),html=await response.text(),csp=response.headers.get('content-security-policy'),nonce=/script-src 'nonce-([^']+)'/.exec(csp)[1];nonces.add(nonce);
      assert.equal(csp,`default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
      assert(!html.includes('__NONCE__')&&html.includes(`<script nonce="${nonce}">`)&&html.includes(`<style nonce="${nonce}">`));
      for(const [key,value] of [['cache-control','no-store'],['x-robots-tag','noindex, nofollow'],['referrer-policy','no-referrer'],['x-content-type-options','nosniff'],['x-frame-options','DENY']])assert.equal(response.headers.get(key),value);
    }
    assert.equal(nonces.size,2,'Uno nuevo por respuesta');
    assert.equal((await raw(login(ana),{headers:{origin:'https://otra.test'}})).status,403);assert.equal((await raw(login(ana),{headers:{origin:SITE}})).status,200);assert.equal((await raw(login(ana),{method:'PUT'})).status,405);
    assert.equal((await raw(login(ana),{body:'{roto'})).status,400);assert.equal((await raw(login(ana),{body:'x'.repeat(40000)})).status,413);
    const id=await report(store);
    for(const body of [{},{action:'otra'},{action:'__proto__'},[]])assert.equal((await ask(ana,body)).status,400);
    for(const bad of [0,-1,1.5,'1',null,[1],{},1e300])assert.equal((await solve(ana,bad,'retirada')).status,400);
    for(const decision of ['cerrada','abierta','constructor',null,['retirada']])assert.equal((await solve(ana,id,decision)).status,400);
    for(const days of [undefined,0,2,31,365,-7,'7',7.5,null,[7]])assert.equal((await ask(ana,{action:'resolver',id,ids:[id],decision:'sancionada',days})).status,400,'días '+days);
    assert.deepEqual([(await solve(ana,99,'retirada')).status,(await solve(ana,99,'retirada')).data.code],[410,'no-existe']);assert.equal((await store.moderation.list())[0].status,'abierta');
    // En la función de Vercel la página viaja, y nunca en dist/, que es lo público y lo que lleva la app.
    assert.match(fs.readFileSync('vercel.json','utf8'),/includeFiles": "\{[^}]*lib\/panel-denuncias\.html/);assert(!fs.readdirSync('dist').some(name=>/panel-denuncias/.test(name)));assert.doesNotMatch(fs.readFileSync('preview-server.mjs','utf8'),/panel/);
  }
  // --- La lista: agrupada, de la más antigua a la más nueva, y las resueltas con quién lo hizo.
  {
    const store=fileStore(path.join(root,'lista','answers.json')),{ana,beto,list,solve}=world(store),start=clock,player=hash('apodo');
    assert.deepEqual(await list(),{now:clock,total:0,more:false,open:[],done:[]});
    const apodo={kind:'apodo',ref:'apodo:'+player,target:player},first=await report(store,{...apodo,name:'Viejo',body:'Viejo',note:'nota uno'});clock+=1000;
    const other=await report(store,{note:''});clock+=1000;await report(store,{...apodo,name:'Nuevo',body:'Nuevo',reason:'spam',note:'nota dos'});await report(store,{...apodo,name:'Nuevo',body:'Nuevo',reason:'spam'});
    // La misma referencia contra otra persona es otro contenido.
    const third=await report(store,{target:hash('otro')});
    let view=await list();assert.equal(view.total,3);assert.deepEqual(view.open.map(one=>one.id),[first,other,third]);
    assert.deepEqual(view.open[0],{id:first,ids:[1,3,4],kind:'apodo',at:start,due:start+DAY,count:3,reasons:[{reason:'spam',count:2},{reason:'acoso',count:1}],name:'Nuevo',texts:['Nuevo','Viejo'],moreTexts:0,notes:['nota dos','nota uno'],moreNotes:0});
    clock+=1000;const done=await solve(ana,first,'sancionada',30);assert.deepEqual(done,{status:200,data:{resolved:true,action:'sancionada',count:3,until:clock+30*DAY}});const at=clock;
    clock+=1000;await solve(beto,other,'descartada');
    view=await list();assert.deepEqual(view.done.map(one=>[one.id,one.by,one.action,one.until]),[[other,'otra','descartada',null],[first,'yo','sancionada',at+30*DAY]]);
    assert.deepEqual(view.done[1],{id:first,kind:'apodo',name:'Nuevo',texts:['Nuevo','Viejo'],action:'sancionada',at,until:at+30*DAY,by:'yo'});assert.deepEqual((await list(beto)).done.map(one=>one.by),['yo','otra']);
    // Al borrar la cuenta denunciada, la suya se cierra sola: no sale, y resolverla dice cómo quedó.
    await store.moderation.erase(hash('otro'),hash('alias'));view=await list();assert.deepEqual([view.total,view.done.length],[0,2]);const late=await solve(ana,third,'retirada');assert.deepEqual([late.status,late.data.action,late.data.by],[409,'cerrada',null]);
    // Topes: 50 grupos, 10 notas y 20 resueltas.
    for(let i=0;i<60;i++)await report(store,{ref:'lobby:'+(100+i),target:hash('p'+i)});for(let i=0;i<12;i++)await report(store,{ref:'lobby:100',target:hash('p0'),note:'n'+i});
    view=await list();assert.deepEqual([view.total,view.open.length,view.open[0].count,view.open[0].notes.length,view.open[0].moreNotes],[60,50,13,10,2]);assert(view.open[0].notes.includes('n0')&&view.open[0].notes.includes('n11'),'La primera nota y la última');
    for(const one of view.open.slice(0,25)){clock+=10;await solve(ana,one.id,'descartada')}assert.equal((await list()).done.length,20);
  }
  // --- Dos a la vez con botones distintos, repetir y resolver otra denuncia del mismo grupo: un solo efecto.
  {
    const store=fileStore(path.join(root,'dos','answers.json')),{ana,beto,solve}=world(store),target=hash('t');
    const [a,b]=[await report(store),await report(store)];
    const both=await Promise.all([solve(ana,a,'descartada'),solve(beto,b,'sancionada',7)]),lost=both.find(one=>one.status===409);
    assert.deepEqual(both.map(one=>one.status).sort(),[200,409]);const won=both.find(one=>one.status===200).data.action;
    assert.equal(lost.data.action,won);assert.equal(lost.data.by,'otra');assert.equal(lost.data.code,'resuelta');assert.equal(await store.moderation.sanction(target),won==='sancionada'?clock+7*DAY:null);
    const c=await report(store,{ref:'lobby:2'}),d=await report(store,{ref:'lobby:2'});await solve(ana,c,'sancionada',7);const until=clock+7*DAY;clock+=5000;
    for(const [who,id] of [[ana,c],[ana,d],[beto,d]]){const again=await solve(who,id,'sancionada',30);assert.equal(again.status,409);assert.deepEqual([again.data.action,again.data.until,again.data.by],['sancionada',until,who===ana?'yo':'otra'])}
    assert.equal(await store.moderation.sanction(target),until,'Repetir no suma');
    // Una sanción nunca acorta otra mayor.
    await store.moderation.setSanction(target,clock+90*DAY);const e=await report(store,{ref:'lobby:3'});assert.equal((await solve(ana,e,'sancionada',1)).data.until,clock+90*DAY);
  }
  // report_add no es security definer: todo lo que cambia tiene que poder cambiarlo service_role, o no se guarda ninguna denuncia.
  {
    const sql=fs.readFileSync(new URL('../supabase/migrations/20261231110000_denuncias_una_vez.sql',import.meta.url),'utf8').replaceAll('\r\n','\n'),add=sql.slice(sql.indexOf('function public.report_add('));
    assert.match(add.slice(0,add.indexOf('as $$')),/language plpgsql set search_path/);assert.deepEqual([...add.matchAll(/update public\.reports set (\w+)/g)].map(one=>one[1]),['ref']);assert.match(sql,/^grant update \(ref\) on table public\.reports to service_role;$/m);
  }
  // --- Lo que llega después de cargar la lista sigue abierto, y las inventadas por invitados no esconden las demás.
  {
    const store=fileStore(path.join(root,'vistas','answers.json')),{ana,ask,list}=world(store);
    const a=await report(store,{note:'una'}),[card]=(await list()).open;await report(store,{note:'¡amenaza!'});
    assert.deepEqual((await ask(ana,{action:'resolver',id:a,ids:card.ids,decision:'descartada'})).data.count,1);assert.deepEqual((await list()).open.map(one=>[one.count,one.notes]),[[1,['¡amenaza!']]]);
    for(const ids of [undefined,0,'9',[],[a+1],[a,'2'],[a,0],[a,null],Array(2001).fill(a)])assert.equal((await ask(ana,{action:'resolver',id:a,ids,decision:'descartada'})).status,400);
    // Tampoco una con un número más bajo que las vistas, que se guardó después de cargar la lista.
    const [low,mid,high]=[await report(store,{ref:'lobby:7'}),await report(store,{ref:'lobby:7'}),await report(store,{ref:'lobby:7'})];assert.equal((await ask(ana,{action:'resolver',id:low,ids:[low,high],decision:'descartada'})).data.count,2);assert.equal((await store.moderation.list()).find(one=>one.id===mid).status,'abierta');
    for(let i=0;i<1100;i++)await store.moderation.report({reporter:hash('falso'+i),target:hash('f'+i),kind:'liga',ref:'liga:'+i,reason:'spam',name:'x',body:'x',note:'',account:false},{max:9,targetMax:9,at:clock});
    clock+=1000;const real=await report(store,{ref:'lobby:real'}),view=await list();assert(view.open.some(one=>one.id===real),'La de una cuenta sale aunque haya mil de invitados delante');assert.deepEqual([view.open.length,view.more],[50,true]);
    assert.deepEqual(view.open.map(one=>one.at),view.open.map(one=>one.at).sort((x,y)=>x-y));assert(!JSON.stringify(view).includes('account'));
  }
  // --- Un apodo retirado no vuelve por ninguna ruta, con y sin cuenta; cualquier otro sí. Otro apodo de la misma persona se denuncia aparte.
  {
    const files=fileStore(path.join(root,'apodos','answers.json'));let reads=0,broken=false;
    const store={...files,moderation:{...files.moderation,retiredNames:async player=>{reads++;if(broken)throw Error('caído');return files.moderation.retiredNames(player)}}},w=world(store),{supabase,raw,login,ana}=w;
    const bad=supabase.user('jugador@example.com'),uuid=bad.app_metadata.jugador,guest=randomUUID(),as={cuenta:login(bad),invitado:'faraday_jugador='+guest};
    const post=async(who,route,body)=>{const r=await raw(as[who]??who,{route,body});return {status:r.status,name:r.headers.get('x-faraday-apodo'),data:await r.json()}};
    const pulse=async(who,name)=>{clock+=5000;const r=await post(who,'lobby',{action:'pulso',name});assert.equal(r.status,200);return {...r,saved:(await store.lobby.presence('publico',hash(who==='cuenta'?uuid:guest))).name}};
    for(const [who,id] of [['cuenta',uuid],['invitado',guest]]){
      await pulse(who,'Señor Grave');const seen='faraday_jugador='+randomUUID(),other=(await post(seen,'lobby',{action:'pulso',name:'Testigo'})).data,target=other.players.find(one=>one.name==='Señor Grave').id;
      await post(seen,'moderacion',{action:'denunciar',kind:'lobby',to:target,reason:'insultos'});const report=(await list0(w)).open.at(-1);
      assert.equal((await w.solve(ana,report.id,'retirada')).status,200);assert.equal((await store.lobby.presence('publico',hash(id))).name,'Jugador');
      for(const again of ['Señor Grave','SEÑOR  grave','  señor gravé ','ＳＥÑＯＲ ＧＲＡＶＥ','señorgrave']){const r=await pulse(who,again);assert.equal(r.saved,'Jugador',again);assert.equal(decodeURIComponent(r.name),again)}
      for(const fine of ['Grave','Senor Grave','Señor Graves','Señora Grave','Jugador']){const r=await pulse(who,fine);assert.deepEqual([r.saved,r.name],[fine,null])}
      // El mismo denunciante puede denunciar el apodo siguiente, y sale en su propia tarjeta.
      await pulse(who,'Otro Peor');await post(seen,'moderacion',{action:'denunciar',kind:'lobby',to:target,reason:'insultos'});assert.deepEqual((await list0(w)).open.at(-1).texts,['Otro Peor']);await w.solve(ana,(await list0(w)).open.at(-1).id,'descartada');
      assert.equal((await pulse(who,'Otro Peor')).saved,'Otro Peor','Si no pasa nada, el apodo se queda');
    }
    // Las demás rutas que guardan el apodo.
    const league=await post('cuenta','liga',{action:'crear',player:uuid,name:'Señor Grave',leagueName:'Amigos'});assert.equal(league.status,200,JSON.stringify(league.data));assert.equal((await store.leagues.byCode(league.data.code)).members[0].name,'Jugador');assert(league.name);
    assert.equal((await post('cuenta','referido',{action:'estado',player:uuid,name:'Señor Grave'})).name,encodeURIComponent('Señor Grave'));assert.equal((await post('cuenta','duelo',{action:'crear',player:uuid,name:'Señor Grave'})).name,encodeURIComponent('Señor Grave'));
    await post('cuenta','social',{action:'activar',name:'Señor Grave'});assert.equal((await store.social.profile('publico',hash(uuid))).name,'Jugador');
    const saved=await post('cuenta','progreso',{action:'guardar',state:{coins:0,nick:'señor grave'},delta:0});assert.equal(decodeURIComponent(saved.name),'señor grave');
    // Con sesión manda la cuenta: decir otro jugador en el cuerpo o en la cookie no lo salta.
    assert.equal((await post(as.cuenta+'; faraday_jugador='+randomUUID(),'lobby',{action:'pulso',name:'Señor Grave',player:randomUUID()})).name,encodeURIComponent('Señor Grave'));
    // A otra persona con ese apodo no le afecta.
    assert.equal((await post('faraday_jugador='+randomUUID(),'lobby',{action:'pulso',name:'Señor Grave'})).name,null);
    // Un `token` de más no lo salta, y la cabecera lleva el apodo tal como lo tiene el navegador, sin tapar.
    assert.equal((await post('cuenta','lobby',{action:'pulso',name:'Señor Grave',token:'x'})).name,encodeURIComponent('Señor Grave'));
    // Lo que se retiró y ha vuelto se puede denunciar otra vez; lo descartado, no.
    const again={reporter:hash('r'),target:hash('t'),kind:'apodo',ref:'apodo:t:1',reason:'otro',name:'Vuelve',body:'Vuelve',note:'',account:true},put=()=>store.moderation.report(again,{max:10,targetMax:20,at:clock});
    const first=await put();assert((await put()).repeated);await store.moderation.resolve({id:first.id,action:'retirada',at:clock},store);const second=await put();assert(second.id>first.id);assert((await put()).repeated);
    await store.moderation.resolve({id:second.id,action:'descartada',at:clock});assert((await put()).repeated);assert.deepEqual(await store.moderation.retiredNames(hash('t')),['Vuelve']);
    // Un mensaje o una pregunta retirados no vuelven: la misma denuncia no abre otra.
    for(const kind of ['pregunta','lobby','duelo','amigo','salon']){const send=()=>store.moderation.report({...again,kind,ref:kind+':9',target:hash('otra')},{max:99,targetMax:99,at:clock}),{id}=await send();await store.moderation.resolve({id,action:'retirada',at:clock},{...store,duels:memoryDuels()});assert.deepEqual(await send(),{ok:true,repeated:true},kind)}
    // Lo guardado en la cuenta antes de retirarlo tampoco vuelve al leerlo, ni al rechazar un guardado atrasado.
    {const row=await store.community.progress(hash(uuid));assert.equal(row.state.nick,'Jugador');const get=store.community.progress;store.community.progress=async who=>{const one=await get(who);if(who===hash(uuid)&&one)one.state.nick='Señor Grave';return one};
      assert.equal((await post('cuenta','progreso',{action:'leer'})).data.state.nick,'Jugador');const late=await post('cuenta','progreso',{action:'guardar',rev:'vieja',next:'otra',state:{coins:0,nick:'Grave'},delta:0});assert.deepEqual([late.status,late.data.state?.nick],[409,'Jugador']);store.community.progress=get}
    // Es el mismo solo si lo es entero, con las letras que guarda cada sitio.
    {const me2=randomUUID(),cookie='faraday_jugador='+me2,retire=async name=>{const {id}=await store.moderation.report({...again,reporter:hash(name),target:hash(me2),ref:'apodo:'+name,name},{max:99,targetMax:99,at:clock});await w.solve(ana,id,'retirada')};await retire('MarAzulBonito12');await retire('Mar Azul Muy Bonito 1');
      const says=async(route,name,extra)=>(await post(cookie,route,{action:'pulso',name,player:me2,...extra})).name!==null;clock+=5000;
      assert.deepEqual([await says('lobby','MarAzulBonito123'),await says('duelo','MarAzulBonito123',{action:'crear'})],[false,false]);clock+=5000;
      assert.deepEqual([await says('lobby','MarAzulBonito12'),await says('duelo','MarAzulBonito12',{action:'crear'})],[true,true]);clock+=5000;
      assert.deepEqual([await says('lobby','Mar Azul Muy Bonito 2'),await says('duelo','Mar Azul Muy Bonito 2',{action:'crear'})],[false,true],'En el lobby son distintos; en un duelo, cortados a 16, se verían iguales')}
    // Un duelo empezado antes y una solicitud de amistad anterior tampoco lo devuelven.
    {
      const one=randomUUID(),two=randomUUID(),as=id=>'faraday_jugador='+id,made=await post(as(one),'duelo',{action:'crear',player:one,name:'Mi ano'}),joined=await post(as(two),'duelo',{action:'unirse',player:two,code:made.data.code,name:'Rival'});assert.equal(joined.status,200,JSON.stringify(joined.data));
      const seen=async()=>JSON.stringify((await post(as(two),'duelo',{action:'estado',player:two,id:made.data.id})).data.players);assert((await seen()).includes('Mi ano'));
      const row=await store.moderation.report({...again,target:hash(one),ref:'apodo:x',name:'Mi ano'},{max:99,targetMax:99,at:clock});await w.solve(ana,row.id,'retirada');assert(!(await seen()).includes('Mi ano'));assert((await seen()).includes('"Jugador"'));
      assert.equal((await post(as(one),'lobby',{action:'pulso',name:'Mi año'})).name,null,'La eñe es otra letra');
    }
    // Una lectura cada 30 s, no una por latido; y si falla, se juega.
    clock+=60000;await post('cuenta','lobby',{action:'pulso',name:'Grave'});const before=reads;for(let i=0;i<20;i++){clock+=500;await post('cuenta','lobby',{action:'pulso',name:'Grave'})}assert.equal(reads,before);
    broken=true;clock+=60000;assert.equal((await post('faraday_jugador='+randomUUID(),'lobby',{action:'pulso',name:'Libre'})).status,200);
  }
  // --- «Retirada» en cada tipo de contenido, y «descartada» no toca nada.
  {
    const make=async name=>{
      const store={...fileStore(path.join(root,name,'answers.json')),duels:memoryDuels()},w=world(store),bad=hash('malo'),good=hash('bueno'),iso=new Date(clock).toISOString(),scope='publico',ids=[randomUUID(),randomUUID(),randomUUID(),randomUUID()];
      const say=(from,body)=>store.lobby.addEvent({scope,kind:'chat',room:1,from_hash:from,from_id:ids[0],from_name:'x',to_hash:null,body,created_at:iso}),[feo,bien]=[await say(bad,'feo'),await say(good,'bien')];
      await store.lobby.enter({scope,player_hash:bad,id:ids[0],name:'Malo',room:1,seen_at:iso,joined_at:iso});
      await store.duels.create({id:ids[1],code:'ABCDEF',status:'playing',public:false,seenAt:clock,createdAt:clock,questions:[],players:[{hash:bad,name:'Malo'},{hash:good,name:'Bueno'}],chat:[{n:1,from:0,kind:'text',value:'feo'},{n:2,from:1,kind:'text',value:'bien'}]});
      for(const [player,label] of [[bad,'Malo'],[good,'Bueno']])await store.social.createProfile({scope,player_hash:player,name:label,invite:label,seen_at:iso});
      await store.social.createContact({id:ids[2],scope,first_player:bad,second_player:good,version:1,messages:[{id:ids[0],by:bad,text:'feo'},{id:ids[1],by:good,text:'bien'}]});
      await store.casino.put({scope,version:1,state:{chat:[{n:1,from:bad,text:'feo'},{n:2,from:good,text:'bien'}],wallets:{}}},null);
      await store.leagues.create({id:ids[3],code:'LIGA22',name:'Fea',createdAt:clock,members:[{hash:bad,name:'Malo',avatar:{a:1},joinedAt:clock},{hash:good,name:'Bueno',avatar:{},joinedAt:clock}]});
      await store.referrals.createCode({player:bad,code:'REFER2',name:'Malo',avatar:{},createdAt:clock});await store.community.showcaseSave(bad,{code:'VITRINA2',public:true,name:'Malo',avatar:{}});
      await store.ranks.settle(bad,'semilla',()=>({record:{...freshRank(),rating:2300,games:99},outcome:{}}),{name:'Malo',avatar:{}});
      await store.community.credit(bad,1000,'premio','alta');for(const id of ['p1','p2'])await store.community.propose({id,round:'2027-01-04',player:bad,title:id,unit:'u',note:'nota',name:'Malo',avatar:{a:1},createdAt:clock},0,9);await store.community.setStatus('p2','publicada','q');
      const trade=await store.community.tradeCreate(bad,'Malo',{},'TRATO2',clock);await store.community.tradeJoin('TRATO2',good,'Bueno',{},clock);
      const look=async()=>({lobby:(await store.lobby.chat(scope,{room:1,after:new Date(0).toISOString()})).map(one=>one.body),presencia:(await store.lobby.presence(scope,bad)).name,duelo:(await store.duels.get(ids[1])).state.chat.map(one=>one.value),
        amigo:(await store.social.contact(scope,ids[2],good)).messages.map(one=>one.text),salon:(await store.casino.get(scope)).state.chat.map(one=>one.text),perfil:(await store.social.profile(scope,bad)).name,liga:(await store.leagues.byCode('LIGA22')).name,miembros:(await store.leagues.byCode('LIGA22')).members.map(one=>one.name),
        circuito:(await store.referrals.codeOf(bad)).name,vitrina:(await store.community.showcaseOf(bad)).name,cumbre:(await store.ranks.top(1))[0].name,preguntas:(await Promise.all(['p1','p2'].map(id=>store.community.proposal(id)))).map(one=>[one.status,one.name,one.note]),trato:[(await store.community.tradeGet(trade.id)).aName,(await store.community.tradeGet(trade.id)).bName]});
      const refs={lobby:'lobby:'+feo.n,duelo:`duelo:${ids[1]}:1`,amigo:`amigo:${ids[2]}:${ids[0]}`,salon:`salon:${scope}:1`,liga:'liga:LIGA22',pregunta:'p1',apodo:'apodo:'+bad};
      return {...w,store,look,refs,bad,cerrada:'p2',ajeno:'lobby:'+bien.n};
    };
    const changed={lobby:{lobby:['bien']},duelo:{duelo:['bien']},amigo:{amigo:['bien']},salon:{salon:['bien']},liga:{liga:'Liga'},pregunta:{preguntas:[['descartada','Retirada',''],['publicada','Malo','nota']]},
      apodo:{presencia:'Jugador',perfil:'Jugador',miembros:['Jugador','Bueno'],circuito:'Jugador',vitrina:'Jugador',cumbre:'Jugador',preguntas:[['abierta','Jugador','nota'],['publicada','Jugador','nota']],trato:['Jugador','Bueno']}};
    // El nombre de una liga no se sanciona, ni con la petición hecha a mano.
    {const {store,look,refs,bad,ana,solve,list}=await make('liga-sancion'),before=await look(),id=await report(store,{kind:'liga',ref:refs.liga,target:bad});assert.equal((await solve(ana,id,'sancionada',7)).status,400);assert.deepEqual(await look(),before);assert.equal(await store.moderation.sanction(bad),null);assert.deepEqual([(await list()).open.length,(await list()).open[0].name],[1,''])}
    // Al retirar un apodo, donde ya hay otro no se toca nada.
    {const {store,look,refs,bad,ana,solve}=await make('apodo-nuevo');await store.community.showcaseSave(bad,{code:'VITRINA2',public:true,name:'Nube',avatar:{}});await store.lobby.rename(bad,'Nube');await store.leagues.rename(bad,'MALO');const before=await look(),id=await report(store,{kind:'apodo',ref:refs.apodo,target:bad});await solve(ana,id,'retirada');
      assert.deepEqual(await look(),{...before,...changed.apodo,presencia:'Nube',vitrina:'Nube'})}
    for(const kind of Object.keys(changed))for(const decision of ['retirada','sancionada','descartada']){
      if(kind==='liga'&&decision==='sancionada')continue;
      const {store,look,refs,bad,ana,solve}=await make(kind+'-'+decision),before=await look(),id=await report(store,{kind,ref:refs[kind],target:bad});
      const done=await solve(ana,id,decision,decision==='sancionada'?1:undefined);assert.equal(done.status,200);
      assert.deepEqual(await look(),decision==='descartada'?before:{...before,...changed[kind]},kind+' '+decision);assert.equal(await store.moderation.sanction(bad),decision==='sancionada'?clock+DAY:null);
    }
    // Un mensaje de otro con el mismo número, o una pregunta ya cerrada, no se tocan. Si el contenido ya no está, se resuelve igual.
    const {store,look,bad,cerrada,ajeno,ana,solve}=await make('limites'),before=await look();
    for(const [kind,ref] of [['lobby',ajeno],['pregunta',cerrada],['duelo',`duelo:${randomUUID()}:1`],['amigo',`amigo:${randomUUID()}:x`],['salon','salon:otro:1'],['liga','liga:NADA22']])assert.equal((await solve(ana,await report(store,{kind,ref,target:bad}),'retirada')).status,200,ref);
    assert.deepEqual(await look(),before);
  }
  // --- La sanción calla al momento en el chat, y una pregunta oculta por tres denuncias vuelve a verse al descartarlas.
  {
    const store=fileStore(path.join(root,'calla','answers.json')),{supabase,raw,login,ana,solve}=world(store),bad=supabase.user('malo@example.com'),target=hash(bad.app_metadata.jugador);
    const lobby=async body=>{const response=await raw(login(bad),{route:'lobby',body});return {status:response.status,data:await response.json()}};
    await lobby({action:'pulso',name:'Malo'});assert.equal((await lobby({action:'chat',text:'uno'})).status,200);
    await solve(ana,await report(store,{target}),'sancionada',1);clock+=3000;const stop=await lobby({action:'chat',text:'dos'});assert.deepEqual([stop.status,stop.data.code],[403,'sancion']);
    await store.community.credit(target,1000,'premio','alta');
    const community=async(user,body)=>(await raw(login(user),{route:'comunidad',body})).json(),autor=supabase.user('autor@example.com');await store.community.credit(hash(autor.app_metadata.jugador),1000,'premio','alta');
    await community(autor,{action:'proponer',openai:true,title:'¿Cuántos gatos caben en un tren?',unit:'gatos',name:'Autor'});const seen=async()=>(await community(bad,{action:'ronda'})).proposals.map(one=>one.id),[ref]=await seen();assert(ref);
    let id;for(let i=0;i<3;i++)id=await report(store,{kind:'pregunta',ref,target:hash(autor.app_metadata.jugador)});clock+=31000;assert.deepEqual(await seen(),[]);await solve(ana,id,'descartada');assert.deepEqual(await seen(),[ref]);
  }
  // --- Supabase: qué se pide exactamente, y antes y después de pegar la migración en la misma instancia.
  {
    const db={migrated:false,rows:[],sanctions:[],asked:[],effects:0,fail:null,race:false},target=hash('t'),at=new Date(clock).toISOString();
    const add=(id,extra={})=>db.rows.push({id,target_hash:target,reporter_hash:hash('secreto'),kind:'lobby',ref:'lobby:1',reason:'acoso',name:'Malo',body:'feo',note:'',account:true,status:'abierta',created_at:at,resolved_at:null,resolved_by:null,...extra});
    const fetch=async(url,init={})=>{
      const {pathname,searchParams:query}=new URL(url),route=pathname.replace('/rest/v1/',''),body=init.body?JSON.parse(init.body):null;db.asked.push([init.method||'GET',route,body||Object.fromEntries(query)]);
      if(db.fail?.(route,body))return reply({code:'XX000',message:'fallo con '+target},503);
      if(route==='reports'){
        const columns=query.get('select').split(',');if(columns.includes('resolved_by')&&!db.migrated)return reply({code:'42703',details:null,hint:null,message:'column reports.resolved_by does not exist'},400);
        const wanted=query.get('status'),id=query.get('id'),rows=db.rows.filter(row=>(!id||'eq.'+row.id===id)&&(!wanted||wanted==='eq.abierta'&&row.status==='abierta'||wanted.startsWith('in.')&&wanted.slice(4,-1).split(',').includes(row.status))&&(!query.get('account')||query.get('account')==='is.'+row.account));
        if(wanted?.startsWith('in.'))rows.sort((a,b)=>Date.parse(b.resolved_at)-Date.parse(a.resolved_at)||b.id-a.id);
        return reply(rows.map(row=>Object.fromEntries(columns.map(key=>[key,row[key]]))));
      }
      if(route==='sanctions')return reply(db.sanctions.filter(row=>query.get('reason').includes(`"${row.reason}"`)));
      if(route==='rpc/report_resolve'){
        if('p_by' in body&&!db.migrated)return reply({code:'PGRST202',details:'Searched for the function public.report_resolve with parameters p_action, p_by, p_report',hint:null,message:'Could not find the function'},404);
        const row=db.rows.find(one=>one.id===body.p_report);if(db.race){db.race=false;Object.assign(row,{status:'descartada',resolved_at:new Date(clock).toISOString(),resolved_by:db.migrated?me('otra'):null})}
        if(db.migrated&&row.status!=='abierta')return reply({error:'resuelta',status:row.status,at:row.resolved_at,by:row.resolved_by});
        db.effects++;const same=db.rows.filter(one=>one.status==='abierta'&&one.ref===row.ref);for(const one of same)Object.assign(one,{status:body.p_action,resolved_at:new Date(clock).toISOString(),resolved_by:body.p_by??null});
        if(body.p_action==='sancionada')db.sanctions.push({reason:'denuncia '+row.id,until:new Date(clock+body.p_days*DAY).toISOString()});
        if(db.cut){db.cut=false;throw Error('corte de red')}
        return reply({ok:true,target,reports:same.length});
      }
      return reply({},404);
    };
    const w=world(supabaseStore({url:BASE,key:'clave',fetch})),{ana,beto,list,solve,logs}=w,rpc=()=>db.asked.filter(one=>one[1]==='rpc/report_resolve').map(one=>one[2]),clear=()=>{db.asked=[]};
    const OPEN={select:'id,target_hash,kind,ref,reason,name,body,note,account,created_at',status:'eq.abierta',account:'is.true',order:'created_at.asc,id.asc',limit:'1000'},PAST='id,target_hash,kind,ref,name,body,status,resolved_at',DONE={status:'in.(descartada,retirada,sancionada)',order:'resolved_at.desc,id.desc',limit:'500'};
    for(let id=1;id<=9;id++)add(id,{ref:'lobby:'+Math.ceil(id/2)});
    // Antes.
    assert.equal((await list()).total,5);const pide=(...wanted)=>assert.deepEqual(db.asked.map(one=>one[2]).map(one=>JSON.stringify(one)).sort(),wanted.map(one=>JSON.stringify(one)).sort());
    assert.deepEqual(db.asked.map(one=>one.slice(0,2)),[['GET','reports'],['GET','reports'],['GET','reports'],['GET','reports']]);pide(OPEN,{...OPEN,account:'is.false'},{select:PAST+',resolved_by',...DONE},{select:PAST,...DONE});assert(!JSON.stringify(db.asked).includes('reporter'));
    clear();const first=await solve(ana,1,'sancionada',7);assert.deepEqual(first,{status:200,data:{resolved:true,action:'sancionada',count:2,until:clock+7*DAY}});
    assert.deepEqual(rpc(),[{p_report:1,p_action:'sancionada',p_days:7,p_by:me(ana.id),p_seen:all(1)},{p_report:1,p_action:'sancionada',p_days:7}]);assert.deepEqual(db.asked.at(-1),['GET','sanctions',{select:'until,reason',reason:'in.("denuncia 1")'}]);
    // Ya resuelta, también desde otra denuncia del grupo: no se llama a la función.
    clear();for(const id of [1,2]){const again=await solve(beto,id,'retirada');assert.deepEqual([again.status,again.data.action,again.data.at,again.data.until,again.data.by],[409,'sancionada',clock,clock+7*DAY,null])}assert.deepEqual(rpc(),[]);assert.equal(db.effects,1);
    assert.deepEqual((await list()).done.map(one=>[one.id,one.by,one.until]),[[1,null,clock+7*DAY]]);
    // Otro fallo no se repite, y no se sabe si se ha guardado: al volver, lo dice.
    clear();db.fail=route=>route.startsWith('rpc/');clock+=1000;assert.equal((await solve(ana,3,'retirada')).status,503);assert.equal(rpc().length,1);db.fail=null;assert.equal(db.effects,1);
    db.cut=true;clear();assert.equal((await solve(ana,3,'retirada')).status,503);assert.equal(rpc().length,2);clear();assert.deepEqual([(await solve(ana,3,'retirada')).data.action,rpc().length,db.effects],['retirada',0,2]);
    // La función de antes contesta que ha resuelto cero si otra persona se adelanta: se dice cómo quedó.
    db.race=true;const raced=await solve(ana,5,'retirada');db.rows.find(one=>one.id===6).status='descartada';assert.deepEqual([raced.status,raced.data.action],[200,'retirada'],'Quedaba otra abierta del grupo');
    db.race=true;const lost=await solve(ana,9,'retirada');assert.deepEqual([lost.status,lost.data.action,lost.data.by],[409,'descartada',null]);
    // Se pega la migración: la misma instancia empieza a guardar y a enseñar quién, sin volver a desplegar.
    db.migrated=true;clock+=1000;clear();const effects=db.effects;assert.deepEqual((await solve(ana,7,'descartada')).data,{resolved:true,action:'descartada',count:2,until:null});assert.deepEqual(rpc(),[{p_report:7,p_action:'descartada',p_by:me(ana.id),p_seen:all(7)}]);
    assert.deepEqual([(await list(ana)).done[0].by,(await list(beto)).done[0].by,(await list(ana)).done.at(-1).by],['yo','otra',null]);
    clear();assert.deepEqual((await solve(beto,8,'retirada')).data,{code:'resuelta',error:'Esa denuncia ya estaba resuelta.',action:'descartada',at:clock,until:null,by:'otra'});assert.deepEqual(rpc(),[]);assert.equal(db.effects,effects+1);
    // Se adelantan entre la lectura y la función: contesta «resuelta» y no hay efecto.
    add(20,{ref:'lobby:20'});db.race=true;const beaten=await solve(ana,20,'sancionada',30);assert.deepEqual([beaten.status,beaten.data.action,beaten.data.by],[409,'descartada','otra']);assert.equal(db.effects,effects+1);
    assert.equal((await solve(ana,999,'retirada')).status,410);
    // Supabase caído: 503, sin datos de la fila en la respuesta ni en el registro.
    db.fail=()=>true;assert.equal((await w.ask(ana,{action:'lista'})).status,503);assert(logs.some(line=>/Página de denuncias: respondió 503/.test(line)),logs.join('\n'));assert.doesNotMatch(logs.join(),/[a-f0-9]{64}|example\.com|Malo|feo/);
  }
  console.log('OK: página de denuncias: acceso idéntico al de una ruta inventada, cabeceras, lista, cada tipo de contenido, una sola resolución, y Supabase antes y después de la migración.');
}finally{fs.rmSync(root,{recursive:true,force:true})}
