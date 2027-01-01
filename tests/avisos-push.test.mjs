// Avisos push de amigos y duelos: lib/push.mjs, lib/avisos.mjs, sus rutas y dist/sw.js. Google y Apple
// son dos receptores locales de mentira que descifran lo que les llega. Las claves se crean aquí y no salen de aquí.
import assert from 'node:assert/strict';
import {createDecipheriv,createECDH,createHash,createPublicKey,generateKeyPairSync,hkdfSync,randomBytes,randomUUID,verify} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import http2 from 'node:http2';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {createApi} from '../lib/api.mjs';
import {fileStore,supabaseStore} from '../lib/stores.mjs';
import {newProfile} from '../lib/social.mjs';
import {createPush,deviceId,encrypt,pushEndpoint,pushFromEnv,readDevice} from '../lib/push.mjs';
import {createAvisos,PHRASES,RULES,localTime} from '../lib/avisos.mjs';

const SITE='https://faraday.test',b64=data=>Buffer.from(data).toString('base64url'),raw=text=>Buffer.from(text,'base64url'),hash=text=>createHash('sha256').update(text).digest('hex');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-push-')),wait=ms=>new Promise(done=>setTimeout(done,ms)),MIN=60000,HOUR=60*MIN,DAY=24*HOUR;

// ---------- El cifrado, con el ejemplo del RFC 8291 ----------
assert.equal(b64(encrypt('When I grow up, I want to be a watermelon',
  {p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',auth:'BTBZMqHH6r4Tts7J_aSIgg'},
  {salt:raw('DGv6ra1nlYgDCS1FRnbzlw'),privada:raw('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw')})),
  'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
// El otro lado: lo que hace el navegador con el cuerpo.
function decrypt(body,{own,auth}){
  const salt=body.subarray(0,16),size=body[20],theirs=body.subarray(21,21+size),sealed=body.subarray(21+size);
  const hkdf=(key,salt,info,length)=>Buffer.from(hkdfSync('sha256',key,salt,info,length));
  const ikm=hkdf(own.computeSecret(theirs),auth,Buffer.concat([Buffer.from('WebPush: info\0'),own.getPublicKey(),theirs]),32);
  const open=createDecipheriv('aes-128-gcm',hkdf(ikm,salt,'Content-Encoding: aes128gcm\0',16),hkdf(ikm,salt,'Content-Encoding: nonce\0',12));
  open.setAuthTag(sealed.subarray(-16));const text=Buffer.concat([open.update(sealed.subarray(0,-16)),open.final()]);
  assert.equal(text.at(-1),2);return JSON.parse(text.subarray(0,-1));
}

// ---------- Direcciones y aparatos ----------
for(const good of ['https://fcm.googleapis.com/fcm/send/abc','https://updates.push.services.mozilla.com/wpush/v2/x','https://web.push.apple.com/Q','https://wns2-par02p.notify.windows.com/w/?token=x'])assert.equal(pushEndpoint(good),good);
for(const bad of ['http://fcm.googleapis.com/a','https://fcm.googleapis.com.malo.test/a','https://malo.test/fcm.googleapis.com','https://fcm.googleapis.com:8443/a','https://yo:x@fcm.googleapis.com/a','https://notify.windows.com.malo.test/','https://malonotify.windows.com/','https://127.0.0.1/','https://fcm.googleapis.com/'+'a'.repeat(1100),7,null])assert.equal(pushEndpoint(bad),null,String(bad).slice(0,60));
let serial=0;
for(const invalid of ['https://api.push.apple.com/','https://api.sandbox.push.apple.com/','https://[::1]/','https://fcm.googleapis.com:444/','https://otro.push.services.mozilla.com/'])assert.equal(pushEndpoint(invalid),null);
function browser(name='ok'){
  const own=createECDH('prime256v1');own.generateKeys();const auth=randomBytes(16);
  return {own,auth,tipo:'web',destino:`https://fcm.googleapis.com/fcm/send/${name}-${++serial}`,p256dh:b64(own.getPublicKey()),auth64:b64(auth),data(){return {tipo:'web',destino:this.destino,p256dh:this.p256dh,auth:this.auth64}}};
}
const phone=(start='aa')=>{const destino=(start+randomBytes(32).toString('hex')).slice(0,64);return {destino,data:()=>({tipo:'ios',destino})}};
assert(readDevice(browser().data()));assert(readDevice(phone().data()));
assert.equal(readDevice({...browser().data(),p256dh:b64(Buffer.concat([Buffer.from([4]),Buffer.alloc(64,1)]))}),null,'Un punto fuera de la curva no vale');
assert.equal(readDevice({...browser().data(),auth:'corto'}),null);assert.equal(readDevice({tipo:'ios',destino:'../../otra'}),null);assert.equal(readDevice({tipo:'otro'}),null);assert.equal(readDevice(null),null);

// ---------- Los dos receptores ----------
const inbox=[],devices=new Map();let slow=0;
const webServer=http.createServer(async(request,response)=>{
  const parts=[];for await(const part of request)parts.push(part);if(slow)await wait(slow);
  const status=/muerto/.test(request.url)?410:/perdido/.test(request.url)?404:/roto/.test(request.url)?500:201,one=devices.get(request.url);
  inbox.push({de:'web',status,url:request.url,headers:request.headers,body:one?decrypt(Buffer.concat(parts),one):null});response.writeHead(status).end();
});
const appleServer=http2.createServer();let sessions=0;appleServer.on('session',()=>sessions++);
appleServer.on('stream',(stream,headers)=>{
  let text='';stream.setEncoding('utf8');stream.on('data',part=>text+=part).on('end',()=>{
    const token=headers[':path'].split('/').at(-1),status=token.startsWith('dead')?410:token.startsWith('bad')?400:200;
    inbox.push({de:'ios',status,url:token,headers,body:JSON.parse(text)});stream.respond({':status':status});stream.end(status===200?'':JSON.stringify({reason:status===410?'Unregistered':'BadDeviceToken'}));
  });
});
await Promise.all([webServer,appleServer].map(server=>new Promise(done=>server.listen(0,'127.0.0.1',done))));
const local=server=>'http://127.0.0.1:'+server.address().port;
const toLocal=(url,options)=>{const to=new URL(url);assert.equal(to.protocol,'https:');return fetch(local(webServer)+to.pathname,options)};

// ---------- Las claves ----------
const vapidOwn=createECDH('prime256v1');vapidOwn.generateKeys();
const vapid={publica:b64(vapidOwn.getPublicKey()),privada:b64(vapidOwn.getPrivateKey()),contacto:'mailto:avisos@faraday.test'};
const apple=generateKeyPairSync('ec',{namedCurve:'P-256'}),p8=apple.privateKey.export({type:'pkcs8',format:'pem'});
let now=Date.parse('2026-12-16T12:00:00Z'); // Miércoles, 13:00 en Madrid.
const silent=()=>{},apns={clave:p8,kid:'KID1234567',equipo:'TEAM123456',host:local(appleServer)};
const newPush=()=>createPush({vapid,apns,fetch:toLocal,now:()=>now,log:silent});
assert.equal(createPush({}),null);assert.equal(pushFromEnv({}),null,'Sin claves no hay avisos');
{
  const said=[],log=(...parts)=>said.push(parts.join(' '));
  const half=createPush({vapid:{...vapid,publica:b64(createECDH('prime256v1').generateKeys())},apns,log});
  assert.equal(half.web,null);assert.equal(half.ios,true,'Una clave mal puesta apaga solo lo suyo');
  assert.equal(createPush({vapid:{...vapid,contacto:''},apns:{...apns,clave:'no es una clave'},log}),null);
  assert(!said.join().includes(vapid.privada));
  const env=pushFromEnv({PUSH_VAPID_PUBLIC_KEY:vapid.publica+'\n',PUSH_VAPID_PRIVATE_KEY:vapid.privada,PUSH_VAPID_SUBJECT:vapid.contacto,APNS_KEY:p8.replaceAll('\n','\\n'),APNS_KEY_ID:'K',APNS_TEAM_ID:'T'});
  assert.equal(env.web,vapid.publica);assert.equal(env.ios,true,'La clave .p8 vale también en una sola línea');
}
function readJwt(token,key){
  const [head,data,mark]=token.split('.');assert(verify('sha256',Buffer.from(head+'.'+data),{key,dsaEncoding:'ieee-p1363'},raw(mark)),'La firma es buena');
  return [JSON.parse(raw(head)),JSON.parse(raw(data))];
}

// ---------- El servidor entero ----------
const people=['ana','beto','clara','dani'],players=Object.fromEntries(people.map(name=>[name,randomUUID()])),h=name=>hash(players[name]);
let place=0;
async function world({push=newPush(),later,friends=[['ana','beto']],patch={}}={}){
  const base=fileStore(path.join(root,'mundo'+(++place),'answers.json')),waiting=new Set(),store={...base,duels:{...base.duels,waiting:async codes=>codes.filter(code=>waiting.has(code))},...patch};
  const auth={async current(request,read){const name=read(request,'quien');return players[name]&&!gone.has(name)?{account:{id:name,player:players[name],email:name+'@prueba.test',provider:'email'},cookies:[]}:null},async logout(){},async remove(id){gone.add(id)}},gone=new Set();
  const logs=[],api=createApi({store,auth,push,pushSecret:'reloj',later,now:()=>now,trendScope:'publico',log:(...parts)=>logs.push(parts.join(' '))});
  const link=async(a,b,extra={})=>{const [first_player,second_player]=[h(a),h(b)].sort(),id=randomUUID();await base.social.createContact({scope:'publico',id,first_player,second_player,blocked_by:null,messages:[],version:1,...extra});return id};
  for(const name of people)await base.social.createProfile(newProfile({scope:'publico',player:h(name),name:name[0].toUpperCase()+name.slice(1),stamp:new Date(now).toISOString()}));
  const links={};for(const [a,b] of friends)links[a+b]=await link(a,b);
  const client=(name,jar={quien:name})=>({jar,async post(route,body={},{method='POST',origin=SITE,authorization}={}){
    const headers={host:'faraday.test','x-forwarded-proto':'https',cookie:Object.entries(jar).map(pair=>pair.join('=')).join('; '),origin,...(authorization?{authorization}:{})};
    const response=await api.handle(new Request(SITE+route,{method,headers,body:method==='GET'?undefined:JSON.stringify(body)}));
    for(const line of response.headers.getSetCookie()){const [pair]=line.split('; '),[key,...value]=pair.split('=');if(/Max-Age=0/.test(line))delete jar[key];else jar[key]=value.join('=');if(key==='faraday_aparato')assert.match(line,/HttpOnly/)}
    return {status:response.status,data:await response.json()};
  }});
  const on=async(user,tipos,device=browser(),zona='Europe/Madrid')=>{
    if(device.own)devices.set(new URL(device.destino).pathname,device);
    const result=await user.post('/api/avisos',{action:'alta',aparato:device.data(),zona,tipos});assert.equal(result.status,200,JSON.stringify(result.data));return result.data;
  };
  let codes=0;
  const challenge=async(user,id,{game='traza',open=true}={})=>{
    now+=2000;const code='ABCD'+'23456789'[codes>>3]+'23456789'[codes++&7];if(open)waiting.add(code);
    const result=await user.post('/api/social',{action:'retar',id,message:randomUUID(),game,code});assert.equal(result.status,200,JSON.stringify(result.data));return code;
  };
  const tick=()=>client(null,{}).post('/api/avisos-enviar',{},{authorization:'Bearer reloj'});
  return {api,store,base,client,on,challenge,link,links,tick,logs,waiting,play:(name,day,score)=>base.leagues.record(h(name),day,score)};
}
// Lo que ha llegado desde la última vez. Los envíos van después de responder: se espera a que se calmen.
async function arrived(){for(let last=-1,quiet=0;quiet<3;){await wait(12);if(inbox.length===last)quiet++;else{quiet=0;last=inbox.length}}return inbox.splice(0)}

try{
  {
    const browser1=browser(),calls=[];
    const push=createPush({vapid,now:()=>now,log:silent,fetch:async(url,init)=>{
      calls.push(init.redirect);return new Response(null,{status:307,headers:{Location:'https://otro.test/'}});
    }});
    assert.deepEqual(await push.send([browser1.data()],{tipo:'amistad',caduca:()=>now+MIN}),['fallo']);
    assert.deepEqual(calls,['manual']);
  }
  {
    let attempts=0;
    const w=await world(),store=w.base.avisos,api=createAvisos({store,scope:'publico',now:()=>now,log:silent,
      push:{ios:true,send:async()=>{attempts++;return ['fallo']}},social:{requests:async()=>{throw Error('sin red')}}});
    await w.on(w.client('ana'),['duelo','amistad'],phone());
    for(let i=0;i<10;i++)await api.challenge({from:h('beto'),to:h('ana'),code:'ABC234',name:'Beto'});
    assert.equal(attempts,3);now+=DAY;
    await api.challenge({from:h('beto'),to:h('ana'),code:'ABC234',name:'Beto'});assert.equal(attempts,4);now-=DAY;
    await api.request({to:h('ana')});const queue=[];for await(const page of store.waiting('publico'))queue.push(...page);
    assert.deepEqual(queue,[h('ana')]);
  }
  // Una sesión que caduca en la propia pantalla y una pestaña que conserva la cuenta anterior.
  {
    const w=await world(),ana=w.client('ana');await w.on(ana,['duelo']);
    delete ana.jar.quien;
    assert.equal((await ana.post('/api/avisos',{action:'estado'})).status,401);
    assert.equal((await w.base.avisos.devices('publico',h('ana'))).length,0);assert(!ana.jar.faraday_aparato);
    const beto=w.client('beto');await w.on(beto,['duelo']);
    assert.equal((await beto.post('/api/avisos',{action:'tipos',player:players.ana,tipos:{duelo:false}})).status,409);
    assert.equal((await beto.post('/api/avisos',{action:'estado'})).data.tipos.duelo,true);
  }
  // 1. Un reto llega cifrado y firmado, con el nombre del amigo y nada más.
  {
    const w=await world(),ana=w.client('ana'),beto=w.client('beto');
    assert.deepEqual((await ana.post('/api/avisos',{},{method:'GET'})).data,{web:vapid.publica,ios:true});
    assert.equal((await w.client(null,{}).post('/api/avisos',{action:'estado'})).status,401,'Solo con cuenta');
    assert.equal((await ana.post('/api/avisos',{action:'estado'},{origin:'https://otra.test'})).status,403);
    assert.deepEqual((await ana.post('/api/avisos',{action:'estado'})).data,{tipos:{duelo:false,amistad:false,superado:false},aparato:false},'Todo apagado de entrada');
    await w.challenge(beto,w.links.anabeto);assert.deepEqual(await arrived(),[],'Sin encenderlo no llega nada');
    for(const bad of [{aparato:{...browser().data(),destino:'https://malo.test/'},zona:'Europe/Madrid'},{aparato:browser().data(),zona:'Marte/Olimpo'}])assert.equal((await ana.post('/api/avisos',{action:'alta',tipos:['duelo'],...bad})).status,400);
    assert.deepEqual(await w.on(ana,[]),{tipos:{duelo:false,amistad:false,superado:false},aparato:false},'Sin ningún aviso encendido no se guarda el aparato');
    const device=browser();assert.deepEqual(await w.on(ana,['duelo'],device),{tipos:{duelo:true,amistad:false,superado:false},aparato:true});
    assert.notEqual(ana.jar.faraday_aparato,deviceId(device));
    assert.equal(hash(ana.jar.faraday_aparato),(await w.base.avisos.devices('publico',h('ana')))[0].vinculo);
    const code=await w.challenge(beto,w.links.anabeto),[got,...more]=await arrived();assert.equal(more.length,0);
    assert.deepEqual(Object.keys(got.body).sort(),['caduca','idioma','tarde','texto','tipo','titulo','url']);
    assert.equal(got.body.idioma,'es');assert.deepEqual(got.body.tarde,{titulo:'Te han retado a un duelo',texto:'Ese reto ya ha caducado. Puedes devolverlo.'});
    assert.equal(got.body.tipo,'duelo');assert.equal(got.body.url,'/?duelo='+code);assert.equal(got.body.caduca,now+5*MIN);
    assert.match(got.body.titulo+got.body.texto,/Beto/);assert.match(got.body.texto,/Traza la tendencia/);
    assert.equal(got.headers['content-encoding'],'aes128gcm');assert.equal(got.headers.ttl,'300');assert.equal(got.headers.urgency,'high');assert.equal(got.headers.topic,'duelo');
    const [,token,key]=got.headers.authorization.match(/^vapid t=([^,]+), k=(.+)$/);assert.equal(key,vapid.publica);
    const p=vapidOwn.getPublicKey(),[head,claims]=readJwt(token,createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:b64(p.subarray(1,33)),y:b64(p.subarray(33))}}));
    assert.equal(head.alg,'ES256');assert.equal(claims.aud,'https://fcm.googleapis.com');assert.equal(claims.sub,vapid.contacto);assert(claims.exp-now/1000<=24*3600&&claims.exp>now/1000);
    // Ni un mensaje normal ni un segundo reto el mismo día avisan.
    now+=2000;await beto.post('/api/social',{action:'enviar',id:w.links.anabeto,message:randomUUID(),text:'secreto'});await w.challenge(beto,w.links.anabeto);assert.deepEqual(await arrived(),[]);
    // En el disco no queda ni el nombre ni el texto.
    const saved=fs.readFileSync(path.join(root,'mundo'+place,'avisos.json'),'utf8');assert(!/Beto|reta/.test(saved));
  }

  // 2. Topes del reto: 1 al día y 3 a la semana, que se cuentan por siete días seguidos.
  {
    const w=await world(),ana=w.client('ana'),beto=w.client('beto');await w.on(ana,['duelo']);const got=[];
    for(let day=0;day<8;day++){await w.challenge(beto,w.links.anabeto);got.push((await arrived()).length);now+=DAY}
    assert.deepEqual(got,[1,1,1,0,0,0,0,1]);now=Date.parse('2026-12-16T12:00:00Z');
  }

  // 3. Quién no recibe ni provoca avisos: bloqueados, sancionados y retos que ya no esperan.
  {
    const w=await world(),ana=w.client('ana'),beto=w.client('beto');await w.on(ana,['duelo']);
    await w.challenge(beto,w.links.anabeto,{open:false});assert.equal((await arrived()).length,0,'Un reto ya cancelado no avisa');
    for(const name of ['beto','ana']){
      const t=await world(),me=t.client('ana'),you=t.client('beto');await t.on(me,['duelo']);await t.base.moderation.setSanction(h(name),now+DAY);
      await t.challenge(you,t.links.anabeto);assert.equal((await arrived()).length,0,'Sanción de '+name);
    }
    const t=await world(),me=t.client('ana'),you=t.client('beto');await t.on(me,['duelo','amistad','superado']);
    await t.base.moderation.block({blocker:h('ana'),blocked:h('beto'),name:'Beto',at:now});
    await t.challenge(you,t.links.anabeto);assert.equal((await arrived()).length,0,'Bloqueado');
    await t.play('ana','2026-12-16',50);await t.play('beto','2026-12-16',10);now=Date.parse('2026-12-16T18:05:00Z');await t.tick();assert.equal((await arrived()).length,0,'Bloqueado, en el resumen');
    now=Date.parse('2026-12-16T12:00:00Z');
  }

  // 4. Silencio de 21:00 a 9:00 en la hora de cada aparato, y nada llega después de las 21:00 aunque el teléfono estuviera apagado.
  {
    const w=await world(),ana=w.client('ana'),beto=w.client('beto');
    await w.on(ana,['duelo'],browser('madrid'));const other=w.client('ana');await w.on(other,[],browser('mexico'),'America/Mexico_City');
    now=Date.parse('2026-12-16T19:58:00Z');await w.challenge(beto,w.links.anabeto); // 20:58 en Madrid, 13:58 en México
    let got=await arrived();assert.equal(got.length,2);assert(+got.find(one=>/madrid/.test(one.url)).headers.ttl<=118,'Caduca antes de las 21:00');assert.equal(got.find(one=>/mexico/.test(one.url)).headers.ttl,'300');
    now=Date.parse('2026-12-17T20:30:00Z');await w.challenge(beto,w.links.anabeto);got=await arrived();assert.deepEqual(got.map(one=>/mexico/.test(one.url)),[true],'En Madrid son las 21:30');
    now=Date.parse('2026-12-18T07:59:00Z');await w.challenge(beto,w.links.anabeto);assert.equal((await arrived()).length,0,'8:59 en Madrid y 1:59 en México');
    now=Date.parse('2026-12-18T08:00:00Z');await w.challenge(beto,w.links.anabeto);assert.equal((await arrived()).length,1,'A las 9:00 ya suena, y lo de antes no gastó el tope');
    assert.equal(localTime(Date.parse('2026-07-01T10:00:00Z'),'Atlantic/Canary').min,11*60);
    now=Date.parse('2026-12-16T12:00:00Z');
  }

  // 5. Aparatos muertos: 404 y 410 los borran; un fallo suelto no, y no gasta el tope. Apple, con un token para todos.
  {
    const w=await world(),beto=w.client('beto');
    for(const name of ['muerto','perdido','roto'])await w.on(w.client('ana'),['duelo'],browser(name));
    await w.challenge(beto,w.links.anabeto);assert.equal((await arrived()).length,3);
    const left=await w.base.avisos.devices('publico',h('ana'));assert.equal(left.length,1);assert.match(left[0].destino,/roto/);
    sessions=0;const good=phone('aa');await w.on(w.client('ana'),[],good);await w.on(w.client('ana'),[],phone('dead'));await w.on(w.client('ana'),[],phone('bad'));
    const code=await w.challenge(beto,w.links.anabeto),got=(await arrived()).filter(one=>one.de==='ios');assert.equal(got.length,3);assert.equal(sessions,1,'Una sola conexión');
    assert.equal(new Set(got.map(one=>one.headers.authorization)).size,1,'El mismo token');
    const one=got.find(item=>item.url===good.destino);assert.equal(one.headers['apns-topic'],'gg.faraday.app');assert.equal(one.headers['apns-push-type'],'alert');assert.equal(one.headers['apns-collapse-id'],'duelo');assert.equal(+one.headers['apns-expiration'],Math.floor((now+5*MIN)/1000));
    assert.equal(one.body.url,'/?duelo='+code);assert.match(one.body.aps.alert.title+one.body.aps.alert.body,/Beto/);
    const [head,claims]=readJwt(one.headers.authorization.replace('bearer ',''),apple.publicKey);assert.deepEqual(head,{alg:'ES256',kid:'KID1234567'});assert.equal(claims.iss,'TEAM123456');assert(now/1000-claims.iat<1800&&claims.iat<=now/1000);
    const ids=(await w.base.avisos.devices('publico',h('ana'))).map(row=>row.destino);assert(!ids.some(id=>id.startsWith('dead')));assert(ids.some(id=>id.startsWith('bad')),'BadDeviceToken no borra');
    // Otra copia del servidor firma con la misma hora: Apple no ve un token nuevo por copia.
    const device={tipo:'ios',destino:good.destino},notice={titulo:'a',texto:'b',tipo:'duelo',url:'/',grupo:'x',caduca:()=>now+MIN};
    const iats=[];for(const push of [newPush(),newPush()]){assert.deepEqual(await push.send([device],notice),['ok']);iats.push(readJwt((await arrived())[0].headers.authorization.slice(7),apple.publicKey)[1].iat)}
    assert.equal(iats[0],iats[1]);
    assert.deepEqual(await newPush().send([device],{...notice,caduca:()=>now-1}),['fallo'],'Caducado no sale');assert.equal((await arrived()).length,0);
    const down=createPush({apns:{...apns,host:'http://127.0.0.1:1'},now:()=>now,log:silent});assert.deepEqual(await down.send([device],notice),['fallo'],'Apple caída no rompe nada');
  }

  // 6. Solicitudes de amistad: agrupadas, sin nombre, y las de la noche esperan a la mañana.
  {
    const w=await world({friends:[]}),ana=w.client('ana');await w.on(ana,['amistad']);
    const ask=async name=>{const user=w.client(name),found=(await user.post('/api/social',{action:'buscar',q:'Ana'})).data.results[0];const result=await user.post('/api/social',{action:'solicitar',name:'Ana',token:found.token});assert.equal(result.status,200,JSON.stringify(result.data));return result.data.id};
    now=Date.parse('2026-12-16T22:30:00Z');const ids=[await ask('beto'),await ask('clara')];await arrived();assert.equal(inbox.length,0);
    await w.tick();assert.equal((await arrived()).length,0,'De noche no');
    now=Date.parse('2026-12-17T08:02:00Z');assert.deepEqual((await w.tick()).data,{amistad:1,superado:0});
    let [got,...more]=await arrived();assert.equal(more.length,0);assert.match(got.body.titulo+got.body.texto,/2 solicitudes de amistad/);assert(!/Beto|Clara/.test(JSON.stringify(got.body)));assert.equal(got.body.url,'/?aviso=amistad');
    await w.tick();assert.equal((await arrived()).length,0,'No se repite');
    await ask('dani');assert.equal((await arrived()).length,0,'La segunda del día espera');
    for(const id of ids)await ana.post('/api/social',{action:'aceptar',id});
    now+=DAY;await w.tick();[got]=await arrived();assert.match(got.body.titulo+got.body.texto,/una solicitud de amistad/,'Solo cuenta las que siguen');
    // Una retirada antes de avisar no avisa.
    const t=await world({friends:[]}),me=t.client('ana');await t.on(me,['amistad']);now=Date.parse('2026-12-18T22:00:00Z');
    const beto=t.client('beto'),token=(await beto.post('/api/social',{action:'buscar',q:'Ana'})).data.results[0].token,{id}=(await beto.post('/api/social',{action:'solicitar',name:'Ana',token})).data;
    await beto.post('/api/social',{action:'rechazar',id});now=Date.parse('2026-12-19T08:02:00Z');await t.tick();assert.equal((await arrived()).length,0);
    now=Date.parse('2026-12-16T12:00:00Z');
  }

  // 7. «Te ha superado»: un resumen a las 19:00 de cada uno, solo si ha jugado hoy.
  {
    const w=await world({friends:[['ana','beto'],['ana','clara'],['ana','dani']]}),ana=w.client('ana'),day='2026-12-16';await w.on(ana,['superado']);
    const at=async time=>{now=Date.parse(day+'T'+time+':00Z');await w.tick();return await arrived()};
    await w.play('beto',day,10);assert.equal((await at('18:00')).length,0,'Hoy no ha jugado');
    await w.play('ana',day,50);await w.play('clara',day,20);await w.play('dani',day,90);
    assert.equal((await at('17:59')).length,0,'Aún no son las 19:00');
    const [got,...more]=await at('18:00');assert.equal(more.length,0);assert.match(got.body.titulo+got.body.texto,/Beto y un amigo más/i);assert(!/Clara|Dani|\d/.test(got.body.titulo+got.body.texto));assert.equal(got.body.url,'/?aviso=superado');
    assert.equal((await at('18:15')).length,0,'Uno al día');
    // Quien esconde su actividad no sale; quien empata tampoco. Y en México son las 19:00 cuando en Madrid es ya mañana.
    const t=await world({friends:[['ana','beto'],['ana','clara'],['ana','dani']]});await t.on(t.client('ana'),['superado'],browser(),'America/Mexico_City');
    await t.base.social.updateProfile('publico',h('beto'),{show_activity:false});await t.play('ana',day,50);await t.play('beto',day,10);await t.play('clara',day,50);
    now=Date.parse('2026-12-17T01:05:00Z');await t.tick();assert.equal((await arrived()).length,0);
    await t.play('dani',day,40);await t.tick();assert.match(JSON.stringify((await arrived())[0].body),/Dani ha quedado/);
    now=Date.parse('2026-12-16T12:00:00Z');
  }

  // 8. Dos al día y siete a la semana entre todos los tipos, también si llegan a la vez.
  {
    const w=await world(),limits={day:RULES.day,week:RULES.week,typeDay:9,typeWeek:9},row={scope:'publico',player:h('ana'),dia:'2026-12-16'};
    const ids=await Promise.all(['duelo','amistad','superado'].map(tipo=>w.base.avisos.reserve({...row,tipo},limits)));assert.equal(ids.filter(Boolean).length,2);
    let sum=2;for(let i=17;i<=22;i++)for(const tipo of ['duelo','amistad'])if(await w.base.avisos.reserve({...row,tipo,dia:'2026-12-'+i},limits))sum++;
    assert.equal(sum,7);assert(await w.base.avisos.reserve({...row,tipo:'duelo',dia:'2026-12-23'},limits),'El día 16 ya no cuenta');
  }

  // 9. El aparato se olvida al apagarlo todo, salir, cambiar de jugador o borrar la cuenta. Las preferencias son de la cuenta.
  {
    const w=await world(),count=async name=>(await w.base.avisos.devices('publico',h(name))).length;
    let ana=w.client('ana');await w.on(ana,['duelo','amistad']);assert.equal((await ana.post('/api/avisos',{action:'tipos',tipos:{duelo:false}})).data.aparato,true);
    assert.equal((await ana.post('/api/avisos',{action:'tipos',tipos:{amistad:false}})).data.aparato,false);assert.equal(await count('ana'),0);assert(!ana.jar.faraday_aparato);
    await w.on(ana,['duelo']);await ana.post('/api/auth/salir');assert.equal(await count('ana'),0);assert(!ana.jar.faraday_aparato);
    ana=w.client('ana');assert.equal((await ana.post('/api/avisos',{action:'estado'})).data.tipos.duelo,true,'Al volver, sus preferencias siguen');
    await w.on(ana,[]);assert.equal(await count('ana'),1);ana.jar.quien='beto';await ana.post('/api/jugador',{});assert.equal(await count('ana'),0,'Ha entrado otra cuenta');
    ana=w.client('ana');await w.on(ana,[]);delete ana.jar.quien;await ana.post('/api/jugador',{});assert.equal(await count('ana'),0,'La sesión se ha acabado');
    // Otra instalación no puede reasignarse una suscripción activa. El mismo navegador sí puede salir y volver a entrar.
    const shared=browser(),one=w.client('ana'),other=w.client('beto');await w.on(one,['duelo'],shared);
    assert.equal((await other.post('/api/avisos',{action:'alta',aparato:shared.data(),zona:'UTC',tipos:['duelo']})).status,409);
    assert.deepEqual([await count('ana'),await count('beto')],[1,0]);await one.post('/api/auth/salir');
    await w.on(other,['duelo'],shared);assert.deepEqual([await count('ana'),await count('beto')],[0,1]);
    for(let i=0;i<RULES.devices+2;i++){now+=1000;await w.on(w.client('ana'),[])}assert.equal(await count('ana'),RULES.devices);
    ana=w.client('ana',{quien:'ana',faraday_jugador:players.ana});await w.on(ana,['duelo']);
    const done=await ana.post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(done.status,200,JSON.stringify(done.data)+w.logs.join());assert.equal(await count('ana'),0);assert(!ana.jar.faraday_aparato);
    assert(!fs.readFileSync(path.join(root,'mundo'+place,'avisos.json'),'utf8').includes(h('ana')));
    // Lo viejo se va solo.
    now+=(RULES.unseenDays+1)*DAY;await w.tick();assert.equal(await count('beto'),0);now=Date.parse('2026-12-16T12:00:00Z');
  }

  // 10. No se espera al envío para responder, y Vercel no lo corta (waitUntil).
  {
    const pending=[];let w=await world({later:promise=>{pending.push(promise);return true}});await w.on(w.client('ana'),['duelo']);slow=400;
    let start=performance.now();await w.challenge(w.client('beto'),w.links.anabeto);assert(performance.now()-start<300,'Responde antes de que acabe');assert.equal(pending.length,1);await pending[0];assert.equal(inbox.splice(0).length,1);
    w=await world({later:()=>false});await w.on(w.client('ana'),['duelo']);await w.challenge(w.client('beto'),w.links.anabeto);assert.equal(inbox.splice(0).length,1,'Sin waitUntil espera un momento');
    w=await world({later:()=>false});await w.on(w.client('ana'),['duelo']);slow=3200;start=performance.now();await w.challenge(w.client('beto'),w.links.anabeto);const took=performance.now()-start;assert(took>2300&&took<3000,'Pero no más de 2,5 s: '+took);await wait(900);inbox.splice(0);slow=0;
  }

  // 11. Sin claves y sin tablas, el juego sigue igual. El reloj, solo con su secreto.
  {
    let w=await world({push:null});const ana=w.client('ana'),beto=w.client('beto');
    assert.deepEqual((await ana.post('/api/avisos',{},{method:'GET'})).data,{web:null,ios:false});assert.equal((await ana.post('/api/avisos',{action:'estado'})).status,503);
    await w.challenge(beto,w.links.anabeto);assert.deepEqual((await w.tick()).data,{apagado:true});assert.equal((await arrived()).length,0);
    assert.equal((await w.client(null,{}).post('/api/avisos-enviar',{},{authorization:'Bearer otro'})).status,401);assert.equal((await w.client(null,{}).post('/api/avisos-enviar')).status,401);
    let asked=0;const real=supabaseStore({url:'https://base.test',key:'k',fetch:async()=>{asked++;return new Response(JSON.stringify({code:'PGRST205',message:"Could not find the table 'public.avisos_preferencias' in the schema cache"}),{status:404})}});
    w=await world({patch:{avisos:real.avisos}});const me=w.client('ana',{quien:'ana',faraday_aparato:'c'.repeat(64)});
    await w.challenge(w.client('beto'),w.links.anabeto);assert.deepEqual((await me.post('/api/avisos',{},{method:'GET'})).data,{web:null,ios:false});
    assert.equal((await me.post('/api/avisos',{action:'estado'})).status,503);await me.post('/api/auth/salir');assert.equal(asked,1,'Una sola pregunta cada cinco minutos');assert(!me.jar.faraday_aparato);
  }

  // 12. Lo que se pide a Supabase.
  {
    const calls=[],answer=[];const {avisos}=supabaseStore({url:'https://base.test',key:'k',fetch:async(url,options={})=>{calls.push([options.method||'GET',decodeURIComponent(String(url)).replace(/^.*\/v1\//,''),options.body&&JSON.parse(options.body)]);return Response.json(answer.shift()??[])}});
    const device={id:'i',vinculo:'v',tipo:'ios',destino:'d',p256dh:null,auth:null,zona:'Europe/Madrid',visto:now};
    answer.push([{id:'i'}]);assert(await avisos.register('publico','p',device,5));
    assert.equal(calls[0][1],'avisos_aparatos?on_conflict=id&select=id');assert.deepEqual(calls[0][2],{...device,scope:'publico',player_hash:'p',visto:new Date(now).toISOString()});assert.match(calls[1][1],/offset=5/);
    assert.equal(await avisos.register('publico','q',device,5),false);assert.match(calls.at(-1)[1],/player_hash=eq.q&id=eq.i/);
    answer.push(41);assert.equal(await avisos.reserve({scope:'publico',player:'p',tipo:'duelo',ref:'C',dia:'2026-12-16'},{day:2,week:7,typeDay:1,typeWeek:3}),41);
    const sql=fs.readFileSync(new URL('../supabase/migrations/20261230130000_avisos.sql',import.meta.url),'utf8'),names=[...sql.match(/function public\.aviso_reservar\(([^)]+)\)/)[1].matchAll(/(p_\w+)/g)].map(([one])=>one);
    assert.deepEqual(Object.keys(calls.at(-1)[2]),names,'Los mismos parámetros que la función');
  }

  {
    const w=await world(),ana=w.client('ana'),store=w.base.avisos;await w.on(ana,['duelo','amistad']);
    const options={scope:'publico',store,push:newPush(),now:()=>now},event={from:h('beto'),to:h('ana'),code:'ABC234',name:'Beto'};
    const delayed=createAvisos({...options,store:{...store,async reserve(...args){
      const id=await store.reserve(...args);await ana.post('/api/avisos',{action:'tipos',tipos:{duelo:false}});return id;
    }}});
    assert.equal(await delayed.challenge(event),'no');
    await ana.post('/api/avisos',{action:'tipos',tipos:{duelo:true}});
    now+=91*DAY;assert.notEqual(await createAvisos(options).challenge(event),'enviado');now-=91*DAY;
    assert.equal((await arrived()).length,0);
    const broken=await world({patch:{avisos:{ready:async()=>{throw Error('detalle privado')}}}});
    await broken.client('ana').post('/api/avisos',{action:'estado'});assert.doesNotMatch(broken.logs.join(),/detalle privado/);
  }
  {
    // La cola cambia al enviarse: 1.205 filas sin saltos y ninguna lectura de colas fuera de plazo.
    const ids=Array.from({length:1205},(_,i)=>String(i+1).padStart(64,'0')),calls=[];
    const {avisos}=supabaseStore({url:'https://base.test',key:'k',fetch:async(url,init)=>{
      const {pathname,searchParams:q}=new URL(url);
      if(init.method==='DELETE'||q.get('select')==='scope')return Response.json([]);
      calls.push(pathname);
      const after=q.get('player_hash')?.slice(3)||'',rows=ids.filter(id=>id>after).slice(0,+q.get('limit'));
      return Response.json(rows.map(player_hash=>({player_hash,zona:'Europe/Madrid'})));
    }});
    await createAvisos({scope:'publico',store:avisos,push:newPush(),now:()=>now}).tick({budgetMs:0});
    assert.equal(calls.length,0);
    for(const type of ['waiting','overtaken']){
      const all=[];for await(const batch of avisos[type]('publico')){assert(batch.length<=500);all.push(...batch.map(row=>row.player??row))}
      assert.deepEqual(all,ids);
    }
  }
  // 13. Las frases: siete por tipo, sin huecos y sin prometer ni presionar.
  for(const [tipo,all] of Object.entries(PHRASES)){
    assert.equal(all.length,7);assert.equal(new Set(all.map(String)).size,7);
    for(const [title,text] of all){assert((title+text).includes(tipo==='amistad'?'{s}':'{n}'),title);assert(title.length<=45&&text.length<=90,title);assert.doesNotMatch(title+text,/última|corre|pierd|gratis|Plus|anuncio|!/i)}
  }

  // 14. dist/sw.js: enseña el aviso y abre su sitio, sin tocar ninguna petición.
  {
    const code=fs.readFileSync(new URL('../dist/sw.js',import.meta.url),'utf8'),on={},shown=[],opened=[],posted=[];let tabs=[];
    const self={location:{origin:SITE},addEventListener:(name,run)=>{on[name]=run},skipWaiting(){},registration:{showNotification:async(...args)=>{shown.push(args)}},clients:{claim:async()=>{},matchAll:async()=>tabs,openWindow:async url=>{opened.push(url)}}};
    vm.runInNewContext(code,{self,URL,Date,String});assert.deepEqual(Object.keys(on).sort(),['activate','install','notificationclick','push']);assert.doesNotMatch(code,/caches\.|fetch\(/);
    const run=async(name,event)=>{let work;on[name]({...event,waitUntil:promise=>{work=promise}});await work};
    await run('push',{data:{json:()=>({titulo:'T',texto:'X',tipo:'duelo',url:'/?duelo=ABC234',caduca:Date.now()+9999})}});assert.equal(shown[0][0],'T');assert.equal(shown[0][1].tag,'duelo');
    await run('push',{data:{json:()=>({titulo:'T',tipo:'duelo',url:'/?duelo=ABC234',caduca:Date.now()-1})}});assert.match(shown[1][1].body,/caducado/);assert.doesNotMatch(shown[1][1].data.url,/duelo=/);
    await run('push',{data:null});assert.equal(shown[2][0],'Faraday','Siempre se enseña algo');
    assert.equal(shown[1][0],'Te han retado a un duelo','Sin frases en el aviso, las de reserva');assert.equal(shown[1][1].lang,'es');
    const tardío=caduca=>run('push',{data:{json:()=>({titulo:'T',texto:'X',idioma:'en',tarde:{titulo:'Late',texto:'Gone'},tipo:'duelo',url:'/?duelo=ABC234',caduca})}});
    await tardío(Date.now()-1);assert.deepEqual([shown[3][0],shown[3][1].body,shown[3][1].lang],['Late','Gone','en']);await tardío(Date.now()+9999);assert.deepEqual([shown[4][0],shown[4][1].body],['T','X']);
    const click=url=>run('notificationclick',{notification:{close(){},data:{tipo:'duelo',url}}});
    await click('/?duelo=ABC234');await click('https://malo.test/');assert.deepEqual(opened,[SITE+'/?duelo=ABC234',SITE+'/']);
    tabs=[{visibilityState:'visible',focus:async()=>{},postMessage:data=>posted.push(data)}];await click('/?duelo=ABC234');assert.equal(opened.length,2);assert.equal(posted[0].url,'/?duelo=ABC234');
  }
  console.log('avisos push: cifrado y firmas, topes, silencio, bloqueos, caducidad, aparatos muertos, borrado, sin claves, sin tablas y sw.js correctos');
}finally{webServer.close();webServer.closeAllConnections();appleServer.close();fs.rmSync(root,{recursive:true,force:true})}
