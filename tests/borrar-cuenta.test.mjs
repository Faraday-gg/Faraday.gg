// Borrar la cuenta o los datos de un invitado (lib/borrado.mjs, POST /api/auth/borrar). Auth, Stripe y Supabase son
// simulados: no usa red ni credenciales. El SQL de la migración se prueba aparte (docs/base-de-datos.md).
import assert from 'node:assert/strict';
import {createHash,createHmac,randomUUID} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createApi} from '../lib/api.mjs';
import {fileStore,supabaseStore} from '../lib/stores.mjs';
import {createAuth,plainEmail} from '../lib/auth.mjs';
import {createErasure} from '../lib/borrado.mjs';
import {createStripe} from '../lib/stripe.mjs';

const SITE='https://faraday.test',hash=player=>createHash('sha256').update(player).digest('hex');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-borrar-'));
// Cuentas simuladas: la cookie `quien` dice qué sesión es. fails = cuántas veces falla el borrado de la cuenta.
function fakeAuth(users,{fails=0,down=false}={}){
  const removed=[];
  return {removed,async current(request,read){if(down)throw Error('Auth no responde');const id=read(request,'quien');return id&&users[id]&&!removed.includes(id)?{account:{id,player:users[id],email:id+'@prueba.test',provider:'email'},cookies:[]}:null},
    async remove(id){if(fails-->0)throw Error('Auth 500');removed.push(id)}};
}
function client(api,jar={}){
  return {jar,async post(route,body={},{method='POST',origin}={}){
    const headers={host:'faraday.test','x-forwarded-proto':'https',cookie:Object.entries(jar).map(([k,v])=>k+'='+v).join('; '),...(origin?{origin}:{})};
    const response=await api.handle(new Request(SITE+route,{method,headers,body:method==='GET'?undefined:JSON.stringify(body)}));
    for(const line of response.headers.getSetCookie()){const [pair]=line.split('; '),[key,...value]=pair.split('=');if(/Max-Age=0/.test(line))delete jar[key];else jar[key]=value.join('=')}
    return {status:response.status,data:await response.json()};
  }};
}
// Todo lo que hay guardado en los archivos de una carpeta.
const saved=dir=>fs.readdirSync(dir).map(file=>fs.readFileSync(path.join(dir,file),'utf8')).join('\n');

try{
  // 1. Un invitado: vista previa, confirmación y borrado de todo lo suyo.
  {
    const dir=path.join(root,'invitado'),store=fileStore(path.join(dir,'answers.json')),api=createApi({store}),guest=randomUUID(),me=client(api,{faraday_jugador:guest});
    await me.post('/api/answers',{player:guest,guess:100000,question:'piloto-v3-2026-11-09-1'});
    await me.post('/api/lobby',{action:'pulso',name:'Ana Invitada'});await me.post('/api/lobby',{action:'chat',text:'hola a todos'});
    assert.equal((await me.post('/api/liga',{player:guest,action:'crear',leagueName:'Mi liga',name:'Ana Invitada'})).status,200);
    assert(saved(dir).includes(hash(guest)));
    assert.equal((await me.post('/api/auth/borrar',{},{method:'GET'})).status,405);
    assert.equal((await me.post('/api/auth/borrar',{confirm:'BORRAR'},{origin:'https://otra.test'})).status,403,'No se puede borrar desde otra web');
    assert.equal((await me.post('/api/auth/borrar',{})).data.code,'confirmar');
    const preview=await me.post('/api/auth/borrar',{preview:true});
    assert.equal(preview.status,200);assert.equal(preview.data.account,false);assert.equal(preview.data.leagues,1);assert.equal(preview.data.subscription,null);
    assert(saved(dir).includes(hash(guest)),'La vista previa no borra');
    const done=await me.post('/api/auth/borrar',{confirm:'BORRAR'});
    assert.equal(done.status,200);assert.equal(done.data.erased,true);assert.notEqual(done.data.player,guest);assert.equal(me.jar.faraday_jugador,done.data.player,'El dispositivo sigue con un jugador nuevo');
    const left=saved(dir);assert(!left.includes(hash(guest)));assert(!left.includes('Ana Invitada'));assert(!left.includes('hola a todos'));assert(!left.includes('Mi liga'));
    assert.equal(Object.keys((await store.read(['piloto-v3-2026-11-09-1']))['piloto-v3-2026-11-09-1']).length,1,'La respuesta sigue contando para la media');
    assert.equal((await client(api).post('/api/auth/borrar',{confirm:'BORRAR'})).status,404,'Sin jugador no hay nada que borrar');
  }
  // 2. Una cuenta con suscripción, en mitad de un duelo, con amigos, mercado y preguntas votadas.
  {
    const dir=path.join(root,'cuenta'),store=fileStore(path.join(dir,'answers.json')),users={ana:randomUUID(),beto:randomUUID(),clara:randomUUID()},auth=fakeAuth(users,{fails:1});
    const calls=[],subs={sub_1:{id:'sub_1',status:'active',customer:'cus_1',metadata:{player:hash(users.ana)},current_period_end:Date.now()/1000+9e5},sub_0:{id:'sub_0',status:'canceled',customer:'cus_1',metadata:{player:hash(users.ana)},current_period_end:1}};
    // Ana tiene dos páginas de pago abiertas: una como clienta y otra de antes de serlo. La tercera es de otra persona.
    const pages={cs_1:{id:'cs_1',client_reference_id:hash(users.ana)},cs_2:{id:'cs_2',client_reference_id:hash(users.ana)},cs_3:{id:'cs_3',client_reference_id:hash(users.beto)}},expired=[];
    let broken=true;
    const stripe=createStripe({secret:'sk',price:'price_1',webhookSecret:'whsec',fetch:async(url,init)=>{
      const route=new URL(url),id=route.pathname.split('/').at(-1);calls.push(init.method+' '+route.pathname.slice(3));
      if(broken)return Response.json({error:{message:'caído'}},{status:500});
      if(route.pathname.endsWith('/checkout/sessions')){assert.equal(route.searchParams.get('status'),'open');return Response.json({data:Object.values(pages)})}
      if(route.pathname.endsWith('/expire')){expired.push(route.pathname.split('/').at(-2));return Response.json({})}
      if(route.pathname.endsWith('/subscriptions')||route.pathname.endsWith('/search'))return Response.json({data:Object.values(subs)});
      if(init.method==='POST'){assert.equal(init.body,'metadata%5Bplayer%5D=');subs[id].metadata={}}
      if(init.method==='DELETE')subs[id].status='canceled';
      return Response.json(subs[id]);
    }});
    const api=createApi({store,auth,stripe,duelLimit:null,log:()=>{}}),A=hash(users.ana),B=hash(users.beto),C=hash(users.clara);
    const ana=client(api,{quien:'ana',faraday_jugador:users.ana}),beto=client(api,{quien:'beto',faraday_jugador:users.beto}),clara=client(api,{quien:'clara',faraday_jugador:users.clara});
    for(const player of [A,B,C])await store.community.credit(player,5000,'premio','alta');
    await store.community.setSubscription(A,Date.now()+9e8,'stripe','sub_1','cus_1');
    // Amigos con un mensaje, y un duelo a medias.
    for(const [who,name] of [[ana,'Ana'],[beto,'Beto']])await who.post('/api/social',{action:'activar',name});
    const invite=(await beto.post('/api/social',{action:'amigos'})).data.invite,friend=(await ana.post('/api/social',{action:'agregar',code:invite})).data.friend;
    await ana.post('/api/social',{action:'enviar',id:friend.id,message:randomUUID(),text:'mensaje privado de Ana'});
    const duel=(await ana.post('/api/duelo',{player:users.ana,action:'crear',name:'Ana'})).data;await beto.post('/api/duelo',{player:users.beto,action:'unirse',code:duel.code,name:'Beto'});
    await ana.post('/api/duelo',{player:users.ana,action:'chat',id:duel.id,kind:'text',value:'texto de Ana'});await beto.post('/api/duelo',{player:users.beto,action:'chat',id:duel.id,kind:'reaction',value:'risa'});
    // Una pregunta de Ana votada por Beto y una subasta de Ana con puja de Clara.
    const asked=await ana.post('/api/comunidad',{action:'proponer',openai:true,title:'¿Cuántos gatos caben en un autobús?',unit:'gatos',name:'Ana'});assert.equal(asked.status,200,JSON.stringify(asked.data));
    const question=(await beto.post('/api/comunidad',{action:'ronda'})).data.proposals[0];await beto.post('/api/comunidad',{action:'votar',id:question.id});
    await store.community.addCollectible('oro',1,A);await store.community.addCollectible('oro',2,A);
    const {id:listing}=await store.community.marketList(A,'oro',1,{startBid:100,hours:24},5);await store.community.marketBid(listing,C,250,{percent:10,step:5,snipe:60000});
    const coins=async player=>(await store.community.progress(player)).coins;
    assert.equal(await coins(C),4750);const betoBefore=await coins(B);
    const preview=(await ana.post('/api/auth/borrar',{preview:true})).data;
    assert.deepEqual([preview.account,preview.units,preview.listings,preview.friends,preview.subscription.source],[true,2,1,1,'stripe']);assert(!JSON.stringify(preview).includes('cus_1'),'El cliente de Stripe no sale al navegador');
    // Stripe caído: no se borra nada.
    let r=await ana.post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(r.status,502);assert.equal(r.data.code,'cobro');assert.equal(await coins(A)>0,true);assert.deepEqual(auth.removed,[]);
    broken=false;calls.length=0;
    // Auth falla al final: los datos ya no están, la sesión sigue y al repetir se termina.
    r=await ana.post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(r.status,502);assert.equal(r.data.code,'cuenta');assert.equal(ana.jar.quien,'ana');
    assert.deepEqual(expired,['cs_1','cs_2'],'Cierra sus páginas de pago abiertas y ninguna de otra persona');
    assert.deepEqual(calls.filter(call=>!call.includes('/checkout/')),['GET /subscriptions','GET /subscriptions','GET /subscriptions/search','DELETE /subscriptions/sub_1','POST /subscriptions/sub_1','POST /subscriptions/sub_0'],'Primero se cancela y después se quita el jugador');
    r=await ana.post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(r.status,200);assert.deepEqual(auth.removed,['ana']);
    const left=saved(dir);assert(!left.includes(A));for(const text of ['"Ana"','mensaje privado de Ana','gatos caben'])assert(!left.includes(text),text);
    // El rival gana el duelo y conserva lo suyo; del que se ha ido no queda nada.
    const view=(await beto.post('/api/duelo',{player:users.beto,action:'estado',id:duel.id})).data;
    assert.equal(view.status,'finished');assert.equal(view.winner,'you','El rival gana por abandono');assert(!JSON.stringify(view).includes('Ana'));assert.deepEqual(view.chat.map(message=>message.kind),['reaction']);
    assert.equal(await coins(C),5000,'La puja de Clara se devuelve');assert.equal(await coins(B),betoBefore+10,'El voto de Beto se devuelve');
    const data=JSON.parse(fs.readFileSync(path.join(dir,'comunidad.json'),'utf8')),sums={};for(const entry of data.ledger)sums[entry.player]=(sums[entry.player]||0)+entry.amount;
    for(const [player,sum] of Object.entries(sums))assert.equal(sum,data.progress[player]?.coins??0,'El libro cuadra con el saldo');
    assert.equal((await beto.post('/api/social',{action:'amigos'})).data.friends.length,0);
    // El aviso de la cancelación llega después y no vuelve a crear la suscripción.
    const raw=JSON.stringify({type:'customer.subscription.deleted',data:{object:{id:'sub_1'}}}),t=Math.floor(Date.now()/1000);
    const hook=await api.handle(new Request(SITE+'/api/stripe',{method:'POST',headers:{'stripe-signature':`t=${t},v1=${createHmac('sha256','whsec').update(t+'.'+raw).digest('hex')}`},body:raw}));
    assert.equal((await hook.json()).ignored,true);assert.equal(await store.community.subscriptionOf(A),null);
  }
  // 3. Suscripción comprada en la aplicación: no se puede cancelar desde aquí, se avisa con el enlace de Apple.
  {
    const store=fileStore(path.join(root,'apple','answers.json')),users={ana:randomUUID()},auth=fakeAuth(users),
      red={cae:true},stripe=createStripe({secret:'sk',price:'p',fetch:async()=>{if(red.cae)throw Error('sin red');return Response.json({data:[]})}}),api=createApi({store,auth,stripe,log:()=>{}}),ana=client(api,{quien:'ana'});
    // Con Stripe caído y una suscripción de la web en vigor, no se borra nada.
    await store.community.setSubscription(hash(users.ana),Date.now()+9e8,'stripe','sub_1','cus_1');
    assert.equal((await ana.post('/api/auth/borrar',{confirm:'BORRAR'})).data.code,'cobro');assert.deepEqual(auth.removed,[]);assert.ok(await store.community.subscriptionOf(hash(users.ana)));red.cae=false;
    await store.community.setSubscription(hash(users.ana),Date.now()+9e8,'apple','200000','');
    assert.equal((await ana.post('/api/auth/borrar',{preview:true})).data.subscription.manage,'https://apps.apple.com/account/subscriptions');
    const done=await ana.post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(done.status,200);assert.equal(done.data.manage,'https://apps.apple.com/account/subscriptions');
  }
  // Con Stripe caído, quien no tiene nada de la web en vigor se borra igual, y queda en el registro (sin su correo).
  for(const [caso,fila,dice] of [['nunca',null,/se borra sin poder mirarlo:/],['acabada',['stripe','sub_1','cus_1',-1],/Comprueba en Stripe el cliente cus_1/],['apple',['apple','200000','',9e8],/se borra sin poder mirarlo:/]]){
    const store=fileStore(path.join(root,'caido-'+caso,'answers.json')),users={ana:randomUUID()},auth=fakeAuth(users),logs=[],A=hash(users.ana);
    const api=createApi({store,auth,stripe:createStripe({secret:'sk',price:'p',fetch:async()=>{throw Error('sin red')}}),log:(...a)=>logs.push(a.join(' '))}),ana=client(api,{quien:'ana'});
    await store.community.credit(A,100,'premio','alta');if(fila)await store.community.setSubscription(A,Date.now()+fila[3],...fila.slice(0,3));
    const done=await ana.post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(done.status,200,caso);assert.deepEqual(auth.removed,['ana'],caso);assert.match(logs.join('\n'),dice,caso);assert.doesNotMatch(logs.join(),/@/);
  }
  // Quien paga en Apple y en la web: manda la fecha de la de la web.
  for(const [web,status] of [[Date.now()+9e8,502],[Date.now()-1,200]]){
    const plan={source:'apple',until:new Date(Date.now()+9e8).toISOString(),customer:'cus_1',web:new Date(web).toISOString()},erasure=createErasure({hash,erase:async(_,{dry})=>dry?{coins:0,units:0,listings:0,leagues:0,friends:0,subscription:plan}:{erased:true},leave:async()=>{},cancel:async()=>{throw Error('caído')},remove:async()=>{},log(){}});
    assert.equal((await erasure({player:randomUUID(),account:{id:'x',email:'x@example.test'}},{confirm:'BORRAR'})).status,status);
  }
  // 4. Supabase: la llamada, la migración sin aplicar, el invitado con cuenta y Auth caído.
  {
    const users={ana:randomUUID()},auth=fakeAuth(users),seen=[];let reply=()=>Response.json({code:'PGRST202',message:'Could not find the function public.account_erase'},{status:404});
    const store=supabaseStore({url:'https://base.test',key:'clave',fetch:async(url,init={})=>{const route=new URL(url).pathname;if(route.endsWith('/rpc/account_erase')){seen.push(JSON.parse(init.body));return reply(seen.at(-1))}return Response.json([])}});
    let stripeCalls=0;const stripe=createStripe({secret:'sk',price:'p',fetch:async()=>{stripeCalls++;return Response.json({data:[]})}});
    const logs=[],api=createApi({store,auth,stripe,log:(...a)=>logs.push(a.join(' '))}),ana=client(api,{quien:'ana'});
    let r=await ana.post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(r.status,503);assert.equal(r.data.code,'sin-migracion');assert.deepEqual(auth.removed,[]);assert.equal(stripeCalls,0);assert.equal(seen.length,1);assert.match(logs.join(),/falta la migración/);
    assert.deepEqual(seen[0],{p_player:hash(users.ana),p_guest:false,p_fee_percent:10,p_dry:true});
    reply=args=>Response.json(args.p_guest?{error:'con-cuenta'}:{coins:5,units:0,listings:0,leagues:0,friends:0,subscription:null,...(args.p_dry?{}:{erased:true})});
    r=await client(api,{faraday_jugador:users.ana}).post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(r.status,409);assert.equal(r.data.code,'con-cuenta');
    seen.length=0;r=await ana.post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(r.status,200);assert.deepEqual(seen.map(args=>args.p_dry),[true,false]);assert.deepEqual(auth.removed,['ana']);
    seen.length=0;r=await client(createApi({store,auth:fakeAuth(users,{down:true}),log:()=>{}}),{quien:'ana',faraday_jugador:users.ana}).post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(r.status,503);assert.equal(seen.length,0,'Sin poder comprobar la sesión no se borra nada');
  }
  // 5. Nadie borra por otro: manda la sesión, no lo que diga el cuerpo ni la cookie del jugador.
  {
    const dir=path.join(root,'ajeno'),store=fileStore(path.join(dir,'answers.json')),users={ana:randomUUID(),beto:randomUUID()},auth=fakeAuth(users),api=createApi({store,auth}),A=hash(users.ana);
    await store.community.credit(A,700,'premio','alta');await store.community.credit(hash(users.beto),50,'premio','alta');
    const beto=client(api,{quien:'beto',faraday_jugador:users.ana});
    let r=await beto.post('/api/auth/borrar',{preview:true,player:users.ana,p_player:A});assert.equal(r.data.coins,50,'Ve lo suyo, no lo de la cookie ni lo del cuerpo');
    r=await beto.post('/api/auth/borrar',{confirm:'BORRAR',player:users.ana});assert.equal(r.status,200);assert.deepEqual(auth.removed,['beto']);
    assert.equal((await store.community.progress(A)).coins,700);assert.equal((await store.community.progress(hash(users.beto))),null);
    assert.equal((await client(api,{faraday_jugador:'no-vale'}).post('/api/auth/borrar',{confirm:'BORRAR'})).status,404);
    assert.equal((await client(api,{quien:'ana'}).post('/api/auth/borrar',{confirm:true})).data.code,'confirmar');
  }
  // 6. Dos cuentas con el mismo jugador (una entró por primera vez en el dispositivo de la otra): se borra solo la que lo pide.
  {
    const same=randomUUID(),users={ana:same,beto:same},auth=fakeAuth(users),seen=[];let stripeCalls=0;
    const store=supabaseStore({url:'https://base.test',key:'clave',fetch:async(url,init={})=>{if(!new URL(url).pathname.endsWith('/rpc/account_erase'))return Response.json([]);seen.push(JSON.parse(init.body).p_dry);return Response.json({error:'compartido'})}});
    const beto=client(createApi({store,auth,stripe:createStripe({secret:'sk',price:'p',fetch:async()=>{stripeCalls++;return Response.json({data:[]})}})}),{quien:'beto',faraday_jugador:same});
    assert.deepEqual((await beto.post('/api/auth/borrar',{preview:true})).data,{account:true,shared:true,coins:0,units:0,listings:0,leagues:0,friends:0,subscription:null});
    const done=await beto.post('/api/auth/borrar',{confirm:'BORRAR'});assert.equal(done.status,200);assert.deepEqual([seen,auth.removed,stripeCalls],[[true,true],['beto'],0],'No toca los datos ni la suscripción');assert.notEqual(done.data.player,same);
  }
  // 7. Borrar la cuenta no quita una sanción: vuelve con el mismo correo y sigue sin poder escribir hasta la misma fecha.
  {
    const DAY=86400000;let clock=Date.parse('2026-12-29T10:00:00Z');
    const world=name=>{
      const users=new Map(),tokens=new Map(),logs=[],fail={remove:0},reply=(status,data={})=>Response.json(data,{status});
      const enter=user=>{const token=randomUUID();tokens.set(token,user.id);return reply(200,{access_token:token,refresh_token:'r'+token,expires_in:3600,user})};
      const login=email=>{let user=[...users.values()].find(one=>one.email===email);if(!user){user={id:randomUUID(),email,app_metadata:{}};users.set(user.id,user)}return structuredClone(user)};
      const auth=createAuth({url:'https://base.test',key:'clave',log:()=>{},now:()=>clock,review:{email:'revision@prueba.test',code:'12345678',password:'una-clave-larga'},fetch:async(url,init={})=>{
        const {pathname}=new URL(url),route=pathname.replace('/auth/v1',''),data=init.body?JSON.parse(init.body):{},id=route.split('/')[3];
        if(route==='/otp')return reply(200);
        if(route==='/verify'||route==='/token')return enter(login(data.auth_code||data.email));
        if(route==='/user'){const user=users.get(tokens.get(init.headers.Authorization.slice(7)));return user?reply(200,user):reply(403)}
        if(init.method==='PUT'){const user=users.get(id);user.app_metadata={...user.app_metadata,...data.app_metadata};return reply(200,user)}
        if(init.method==='DELETE'){if(fail.remove-->0)return reply(500);users.delete(id);return reply(200)}
        return reply(404); // player_taken: sin su migración
      }});
      const store=fileStore(path.join(root,name,'answers.json')),api=createApi({store,auth,now:()=>clock,log:(...a)=>logs.push(a.join(' '))}),marks=()=>JSON.parse(fs.readFileSync(path.join(root,name,'moderacion.json'),'utf8')).marks;
      // way: 'codigo' o 'google'. Devuelve el cliente y el jugador que le ha tocado.
      const come=async(email,{way='codigo',player=randomUUID(),code='123456'}={})=>{
        const me=client(api,{faraday_jugador:player});
        if(way==='codigo')assert.equal((await me.post('/api/auth/verificar',{email,code,player})).status,200);
        else{const response=await api.handle(new Request(SITE+'/api/auth/callback?code='+encodeURIComponent(email),{headers:{host:'faraday.test',cookie:'faraday_pkce=x; faraday_jugador='+player}}));assert.match(response.headers.get('location'),/sesion=ok/);for(const line of response.headers.getSetCookie()){const [key,value]=line.split('; ')[0].split('=');me.jar[key]=value}}
        me.player=(await me.post('/api/jugador',{player})).data.player;await me.post('/api/lobby',{action:'pulso',name:'Ana'});return me;
      };
      return {store,logs,fail,users,marks,come};
    };
    const says=async(me,text='hola')=>{const r=await me.post('/api/lobby',{action:'chat',text});return r.status===200?'libre':r.data.code+' '+(/hasta el (.+) por/.exec(r.data.error)||[])[1]},stuck='sancion 5 de enero de 2027',bye=me=>me.post('/api/auth/borrar',{confirm:'BORRAR'});
    const {store,logs,fail,users,marks,come}=world('huella'),until=clock+7*DAY;
    let ana=await come('ana.perez@gmail.com');assert.equal(await says(ana),'libre');
    // Sin sanción no se guarda nada ni se avisa de nada.
    assert.equal((await ana.post('/api/auth/borrar',{preview:true})).data.sanction,undefined);assert.equal((await bye(ana)).status,200);assert.deepEqual(marks(),{});
    ana=await come('ana.perez@gmail.com');assert.equal(await says(ana),'libre');
    await store.moderation.setSanction(hash(ana.player),until);
    assert.equal((await ana.post('/api/auth/borrar',{preview:true})).data.sanction,new Date(until).toISOString());assert.deepEqual(marks(),{},'La vista previa no guarda nada');
    // Si no se puede guardar la huella, no se borra nada.
    const keep=store.moderation.keepMark;store.moderation.keepMark=async mark=>{throw Error('Supabase respondió 500: '+mark)};
    let r=await bye(ana);assert.equal(r.status,503);assert.match(r.data.error,/No se ha podido borrar ahora mismo/);assert.equal(users.size,1);assert.equal(await store.moderation.sanction(hash(ana.player)),until);
    store.moderation.keepMark=keep;
    // La cuenta no se cierra a la primera: mientras tanto sigue sancionada, y repetir no acorta la fecha.
    fail.remove=1;assert.equal((await bye(ana)).status,502);assert.equal(await store.moderation.sanction(hash(ana.player)),until);
    assert.equal((await bye(ana)).status,200);assert.equal(users.size,0);assert.deepEqual(Object.values(marks()),[until]);assert.match(Object.keys(marks())[0],/^[a-f0-9]{64}$/);
    await store.moderation.keepMark(Object.keys(marks())[0],until-DAY,clock);assert.deepEqual(Object.values(marks()),[until]);
    // Vuelve: el mismo correo escrito de otras formas, con Google y con un jugador anónimo que ya había jugado.
    const guest=randomUUID();await store.community.credit(hash(guest),50,'premio','alta');
    for(const [email,options] of [['ana.perez@gmail.com'],['Ana.Perez@Gmail.com'],['anaperez+otra@googlemail.com'],['ana.perez@gmail.com',{way:'google'}],['ana.perez@gmail.com',{player:guest}]]){
      const back=await come(email,options);assert.equal(await says(back),stuck,email);assert.equal((await bye(back)).status,200);
    }
    // Dos entradas a la vez con jugadores distintos: la cuenta se queda con uno y ese lleva la sanción.
    const both=await Promise.all([come('ana.perez@gmail.com'),come('ana.perez@gmail.com')]);for(const one of both)assert.equal(await says(one),stuck);
    // Una sanción mayor no se acorta.
    const other=randomUUID();await store.moderation.setSanction(hash(other),until+DAY);await bye(both[0]);await come('ana.perez@gmail.com',{player:other});assert.equal(await store.moderation.sanction(hash(other)),until+DAY);
    // Otra persona, libre. La cuenta de revisión entra por el mismo camino.
    assert.equal(await says(await come('beto@prueba.test')),'libre');
    const reviewer=await come('revision@prueba.test',{code:'12345678'});await store.moderation.setSanction(hash(reviewer.player),until);await bye(reviewer);assert.equal(await says(await come('revision@prueba.test',{code:'12345678'})),stuck);
    // Si no se puede mirar, entra igual y se mira en la siguiente visita. Nada de esto deja el correo ni la huella en los registros.
    for(const user of [...users.values()])if(user.email.startsWith('ana'))users.delete(user.id);
    const apply=store.moderation.applyMark;store.moderation.applyMark=async mark=>{throw Error('Supabase respondió 500: '+mark)};
    const late=await come('ana.perez@gmail.com');assert.equal(await says(late),'libre');store.moderation.applyMark=apply;
    assert.equal((await late.post('/api/jugador',{player:late.player})).data.player,late.player);clock+=1000;assert.equal(await says(late),stuck);
    assert(!JSON.stringify([...users.values()]).includes('"sancion_sin_mirar":true'));
    assert(!/ana|gmail|[a-f0-9]{64}/i.test(logs.join(' ').replaceAll('ha podido','')),logs.join(' | '));assert(!saved(path.join(root,'huella')).includes('gmail'));
    // Caducada: vuelve libre y la huella ya no está.
    await bye(late);clock=until+1;assert.equal(await says(await come('ana.perez@gmail.com')),'libre');assert.deepEqual(marks(),{});
    // Sin la tabla, todo funciona como antes.
    const bare=world('sin-huella'),gone=async()=>{throw Error('Supabase respondió 404: {"code":"PGRST202"}')};Object.assign(bare.store.moderation,{keepMark:gone,applyMark:gone});
    const eva=await bare.come('eva@prueba.test');await bare.store.moderation.setSanction(hash(eva.player),clock+DAY);assert.equal((await bye(eva)).status,200);assert.equal(await says(await bare.come('eva@prueba.test')),'libre');
    assert.deepEqual(['  A.B+c@GMAIL.com ','a.b+c@otro.es','+x@otro.es','','sin-arroba'].map(plainEmail),['ab@gmail.com','a.b@otro.es','+x@otro.es',null,null]);
    const key=(key,email='a@b.es')=>createAuth({url:'https://base.test',key}).mark(email);assert.notEqual(key('una'),key('otra'),'La huella depende de la clave');assert.notEqual(key('una'),createHash('sha256').update('a@b.es').digest('hex'));
  }
  console.log('OK: borrar los datos de un invitado y una cuenta (vista previa, confirmación, duelo, mercado, votos, amigos, Stripe, Apple, Auth), reintentos, migración sin aplicar, intentos de borrar lo ajeno, cuentas que comparten jugador y sanciones que siguen al volver con el mismo correo.');
}finally{fs.rmSync(root,{recursive:true,force:true})}
