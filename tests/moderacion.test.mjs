// Denunciar y bloquear (lib/moderacion.mjs, POST /api/moderacion) en el lobby, los duelos, los amigos y la comunidad,
// con los almacenes de archivo y, para la migración sin aplicar, con un Supabase simulado. No usa red ni credenciales.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {MODERATION,createModeration,missing,webhookNotice} from '../lib/moderacion.mjs';
import {supabaseModeration} from '../lib/moderacion-store.mjs';
import {filterWords,filterName} from '../lib/palabras.mjs';
import {communityDay} from '../lib/comunidad.mjs';
import {memoryRanks,fresh as freshRank,RULES} from '../lib/rangos.mjs';

const SITE='https://faraday.test',hash=player=>createHash('sha256').update(player).digest('hex');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-moderacion-'));
let clock=Date.parse('2026-12-29T10:00:00Z');const wait=ms=>{clock+=ms};
const names=['Ana','Beto','Clara','Dani','Eva'],uuids=Object.fromEntries([...names,'guest','guest2'].map(name=>[name,randomUUID()]));
const auth={async current(request,read){const name=read(request,'quien');return names.includes(name)?{account:{id:name,player:uuids[name],email:name+'@prueba.test'},cookies:[]}:null}};
function world(name,extra={}){
  const store={...fileStore(path.join(root,name,'answers.json')),...extra.store},notices=[],logs=[];
  const api=createApi({store,auth,now:()=>clock,duelLimit:null,log:(...a)=>logs.push(a.join(' ')),notify:notice=>{notices.push(notice)}});
  const call=async(who,route,body={},headers={})=>{
    const response=await api.handle(new Request(SITE+'/api/'+route,{method:'POST',headers:{host:'faraday.test',cookie:names.includes(who)?'quien='+who:'faraday_jugador='+uuids[who],...headers},body:JSON.stringify(route==='duelo'?{player:uuids[who],...body}:body)}));
    return {status:response.status,data:await response.json()};
  };
  const good=async(...args)=>{const r=await call(...args);assert.equal(r.status,200,args.slice(0,2).join(' ')+' '+JSON.stringify(r.data));return r.data};
  return {store,call,good,notices,logs};
}
try{
  // --- Búsqueda: un punto, un emoji o un paréntesis en el apodo no impiden denunciarlo ni bloquearlo. La nota se corta sin partir un
  // emoji: la base de datos rechazaría la denuncia.
  {
    const {store,good}=world('apodos'),odd={Beto:'Marta.B',Clara:'Marta😀B',Dani:'Marta (Ma)'};await good('Ana','social',{action:'activar',name:'Ana'});
    for(const [who,name] of Object.entries(odd)){
      await good(who,'social',{action:'activar',name});const {token}=(await good('Ana','social',{action:'buscar',q:'Marta'})).results.find(one=>one.name===name),about={kind:'perfil',name,token};
      await good('Ana','moderacion',{action:'denunciar',...about,reason:'spam',note:'a'+'😀'.repeat(300)});const row=(await store.moderation.list()).at(-1);
      assert.deepEqual([row.target,row.body,Array.from(row.note).length],[hash(uuids[who]),name,300]);assert.ok(row.note.isWellFormed());await good('Ana','moderacion',{action:'bloquear',...about});
    }
  }
  // --- Lobby: denunciar un mensaje, un apodo y bloquear, con y sin cuenta.
  {
    const {store,call,good,notices}=world('lobby'),ids={};
    for(const who of ['Ana','Beto','guest'])ids[who]=(await good(who,'lobby',{action:'pulso',name:who})).you.id;
    await good('Beto','lobby',{action:'chat',text:'eres un subnormal, tonta'});wait(500);await good('Ana','lobby',{action:'chat',text:'hola'});
    const view=await good('guest','lobby',{action:'pulso'}),message=view.chat.find(one=>one.name==='Beto');assert.equal(message.text,'eres un *********, tonta');
    const report={action:'denunciar',kind:'lobby',to:ids.Beto,n:message.n,reason:'insultos',note:'  me ha   insultado '};
    assert.deepEqual(await good('guest','moderacion',report),{sent:true});assert.deepEqual(await good('guest','moderacion',report),{sent:true},'Repetirla no se nota');
    const [saved,...rest]=await store.moderation.list();assert.equal(rest.length,0);
    assert.deepEqual([saved.target,saved.name,saved.body,saved.kind,saved.ref,saved.account,saved.note],[hash(uuids.Beto),'Beto','eres un *********, tonta','lobby','lobby:'+message.n,false,'me ha insultado']);
    assert.deepEqual(notices,[{id:1,kind:'lobby',reason:'insultos'}],'El aviso no lleva datos de nadie');
    // El texto lo pone el servidor: no se puede denunciar lo que otro no ha dicho.
    assert.equal((await call('guest','moderacion',{...report,to:ids.Ana})).status,404,'El mensaje no es de Ana');
    assert.equal((await call('guest','moderacion',{...report,n:999})).status,404);assert.equal((await call('guest','moderacion',{...report,reason:'porque-si'})).status,400);assert.equal((await call('Beto','moderacion',report)).status,404,'Nadie se denuncia a sí mismo');
    await good('Ana','moderacion',{action:'denunciar',kind:'lobby',to:ids.Beto,reason:'otro'});assert.equal((await store.moderation.list()).at(-1).kind,'apodo');
    // Bloquear: ninguno de los dos ve al otro; los demás, sí.
    assert.deepEqual(await good('guest','moderacion',{action:'bloquear',kind:'lobby',to:ids.Beto}),{blocked:true,name:'Beto'});
    let seen=await good('guest','lobby',{action:'pulso'});assert.deepEqual(seen.players.map(one=>one.name),['Ana']);assert.deepEqual(seen.chat.map(one=>one.name),['Ana']);
    seen=await good('Beto','lobby',{action:'pulso'});assert.deepEqual(seen.players.map(one=>one.name),['Ana']);assert.equal((await good('Ana','lobby',{action:'pulso'})).players.length,2);
    assert.equal((await call('Beto','lobby',{action:'retar',to:ids.guest,code:'ABCDEF'})).status,404);
    const [entry]=(await good('guest','moderacion',{action:'bloqueados'})).blocked;assert.equal(entry.name,'Beto');assert(!JSON.stringify(entry).includes(hash(uuids.Beto)),'El navegador no recibe el identificador interno');
    assert.equal((await call('Beto','moderacion',{action:'desbloquear',id:entry.id})).status,404,'Solo desbloquea quien bloqueó');
    await good('guest','moderacion',{action:'desbloquear',id:entry.id});assert.equal((await good('guest','lobby',{action:'pulso'})).players.length,2);
    // En la aplicación, un invitado lee el chat pero para escribir necesita cuenta.
    wait(20000);await good('guest','lobby',{action:'pulso'});await good('Ana','lobby',{action:'pulso'});
    assert.equal((await call('guest','lobby',{action:'chat',text:'hola'},{'x-faraday-app':'ios'})).data.code,'cuenta');await good('guest','lobby',{action:'chat',text:'hola'});await good('Ana','lobby',{action:'chat',text:'hola'},{'x-faraday-app':'ios'});
    // Sanción: no puede escribir, pero sí jugar.
    await store.moderation.setSanction(hash(uuids.Ana),clock+3*86400000);wait(MODERATION.cacheMs+1);await good('Ana','lobby',{action:'pulso'});
    const stop=await call('Ana','lobby',{action:'chat',text:'hola'});assert.equal(stop.status,403);assert.equal(stop.data.code,'sancion');assert.match(stop.data.error,/hasta el 1 de enero de 2027/);
    wait(3*86400000);await good('Ana','lobby',{action:'pulso'});await good('Ana','lobby',{action:'chat',text:'ya puedo'});
  }
  // --- Huellas de cuentas sancionadas que se borran: a Supabase van por POST, y sin la tabla no pasa nada.
  {
    const sent=[],mark='a'.repeat(64),until=clock+86400000,make=reply=>supabaseModeration({endpoint:name=>'https://base.test/'+name,call:async(url,init)=>{sent.push([init.method,url,JSON.parse(init.body)]);return reply()}});
    const real=make(()=>Response.json(new Date(until).toISOString()));await real.keepMark(mark,until,clock);assert.equal(await real.applyMark(mark,hash('x'),clock),until);
    assert.deepEqual(sent,[['POST','https://base.test/rpc/sanction_mark_keep',{p_mark:mark,p_until:new Date(until).toISOString()}],['POST','https://base.test/rpc/sanction_mark_apply',{p_mark:mark,p_player:hash('x')}]]);
    assert.equal(await make(()=>Response.json(null)).applyMark(mark,hash('x'),clock),null);
    const logs=[],with_=error=>createModeration({store:make(()=>{throw Error(error)}),now:()=>clock,log:(...a)=>logs.push(a.join(' '))}),off=with_('404 PGRST202'),down=with_('500 '+mark);
    assert.equal(await off.inherit(mark,hash('x')),true);await off.keepMark(mark,until);assert.equal(await down.inherit(mark,hash('x')),false);await assert.rejects(down.keepMark(mark,until),error=>!error.message.includes(mark));assert(!logs.join().includes(mark));
  }
  // --- Supabase no da permisos solo a las tablas nuevas: cada migración que crea una los da a service_role.
  {
    const dir=new URL('../supabase/migrations/',import.meta.url);let tables=0;
    for(const file of fs.readdirSync(dir).filter(name=>name>='20261119')){
      const sql=fs.readFileSync(new URL(file,dir),'utf8').replace(/--.*$/gm,''),grants=(sql.match(/^grant [^;]*to service_role;/gm)||[]).join(' ');
      for(const [,name] of sql.matchAll(/create (?:unlogged )?table (?:if not exists )?(public\.\w+)/g)){tables++;assert(new RegExp(name.replace('.','\\.')+'\\b').test(grants),file+': falta el permiso de service_role en '+name)}
    }
    assert(tables>=12,'Ha encontrado las tablas: '+tables);
  }
  // --- Topes: por quien denuncia y por denunciado.
  {
    const {store,call,good}=world('topes');const beto=(await good('Beto','lobby',{action:'pulso',name:'Beto'})).you.id;await good('Ana','lobby',{action:'pulso',name:'Ana'});
    const sent=[];for(let i=0;i<MODERATION.day+1;i++){await good('Beto','lobby',{action:'chat',text:'mensaje '+i});sent.push((await good('Ana','lobby',{action:'pulso'})).chat.at(-1).n);wait(2500);await good('Beto','lobby',{action:'pulso'})}
    for(const n of sent.slice(0,MODERATION.day))await good('Ana','moderacion',{action:'denunciar',kind:'lobby',to:beto,n,reason:'spam'});
    assert.equal((await call('Ana','moderacion',{action:'denunciar',kind:'lobby',to:beto,n:sent.at(-1),reason:'spam'})).status,429);
    const row=(reporter,ref)=>({reporter,target:hash(uuids.Beto),kind:'lobby',ref,reason:'spam',name:'',body:'',note:'',account:true});
    for(let i=0;i<MODERATION.target;i++)await store.moderation.report(row(hash('r'+i),'x'+i),{max:10,targetMax:MODERATION.target,at:clock});
    assert.equal((await store.moderation.list()).length,MODERATION.target,'Una campaña contra alguien no llena la tabla');
    // Quien llena su cupo denunciándose con invitados de usar y tirar no tapa las denuncias de las cuentas.
    const self=(who,account)=>({...row(hash(who),'apodo:x'+who),target:hash(uuids.Clara),account});
    for(let i=0;i<=MODERATION.target;i++)await store.moderation.report(self('falso'+i,false),{max:10,targetMax:MODERATION.target,at:clock});
    assert((await store.moderation.report(self('de-verdad',true),{max:10,targetMax:MODERATION.target,at:clock})).id,'La denuncia de una cuenta se guarda');
  }
  // --- Duelos: denunciar un mensaje escrito, bloquear y no volver a emparejarse.
  {
    const {store,call,good}=world('duelos');
    const duel=await good('Ana','duelo',{action:'crear',name:'Ana'});await good('Beto','duelo',{action:'unirse',code:duel.code,name:'puta'});wait(4000);
    await good('Beto','duelo',{action:'chat',id:duel.id,kind:'text',value:'vaya gilipollas'});const state=await good('Ana','duelo',{action:'estado',id:duel.id});
    const text=state.chat.at(-1);assert.equal(text.value,'vaya **********');
    await good('Ana','moderacion',{action:'denunciar',kind:'duelo',id:duel.id,n:text.n,reason:'acoso'});const [saved]=await store.moderation.list();
    assert.deepEqual([saved.target,saved.name,saved.body,saved.ref],[hash(uuids.Beto),'****','vaya **********',`duelo:${duel.id}:${text.n}`]);
    assert.equal((await call('Clara','moderacion',{action:'denunciar',kind:'duelo',id:duel.id,n:text.n,reason:'acoso'})).status,404,'Solo quien está en el duelo');
    await good('Ana','moderacion',{action:'bloquear',kind:'duelo',id:duel.id});wait(2000);
    // Bloquear a mitad de partida cierra el chat entero a los dos (también reacciones y frases) y la voz, y la vista lo dice.
    for(const who of ['Ana','Beto']){
      for(const [kind,value] of [['text','hola'],['phrase','gg'],['reaction','risa']])assert.equal((await call(who,'duelo',{action:'chat',id:duel.id,kind,value})).status,409,kind);
      assert.equal((await call(who,'duelo',{action:'voz',id:duel.id,op:'opt',on:true})).status,409);
      const seen=await good(who,'duelo',{action:'estado',id:duel.id});assert.deepEqual([seen.closed,seen.voice.available,seen.status,seen.chat.length],[true,false,'playing',1],'La partida sigue');
    }
    await good('Ana','duelo',{action:'salir',id:duel.id});wait(1000);
    // Sin revancha para ninguno de los dos: ni se crea ni se ofrece, y el motivo no delata el bloqueo.
    for(const who of ['Beto','Ana']){const stop=await call(who,'duelo',{action:'revancha',id:duel.id,name:who});assert.equal(stop.status,409);assert.equal(stop.data.error,'Ese duelo ya no está disponible');assert.equal((await good(who,'duelo',{action:'estado',id:duel.id})).next,null)}
    // Tampoco entra con el código, en los dos sentidos.
    const again=await good('Ana','duelo',{action:'crear',name:'Ana'}),stop=await call('Beto','duelo',{action:'unirse',code:again.code,name:'Beto'});assert.equal(stop.status,409);assert.equal(stop.data.error,'Ese duelo ya no está disponible');
    // Una revancha pedida antes del bloqueo deja de ofrecerse.
    {
      const one=await good('Dani','duelo',{action:'crear',name:'Dani'});await good('Eva','duelo',{action:'unirse',code:one.code,name:'Eva'});await good('Dani','duelo',{action:'salir',id:one.id});
      const next=await good('Dani','duelo',{action:'revancha',id:one.id,name:'Dani'});assert.equal((await good('Eva','duelo',{action:'estado',id:one.id})).next,next.code);
      await good('Eva','moderacion',{action:'bloquear',kind:'duelo',id:one.id});
      for(const who of ['Dani','Eva']){const seen=await good(who,'duelo',{action:'estado',id:one.id});assert.deepEqual([seen.next,seen.closed],[null,true])}
      await good('Dani','duelo',{action:'salir',id:next.id});wait(1000);
    }
    // En un duelo de tres, los dos dejan de leerse y el tercero sigue hablando con ambos.
    {
      const three=await good('Clara','duelo',{action:'crear',name:'Clara',size:3});
      for(const who of ['Dani','guest'])await good(who,'duelo',{action:'unirse',code:three.code,name:who});
      await good('Dani','moderacion',{action:'bloquear',kind:'duelo',id:three.id,seat:2});wait(1000);
      for(const who of ['Clara','Dani','guest'])await good(who,'duelo',{action:'chat',id:three.id,kind:'reaction',value:'risa'});
      const seats=async who=>(await good(who,'duelo',{action:'estado',id:three.id})).chat.map(m=>m.seat);
      assert.deepEqual([await seats('Clara'),await seats('Dani'),await seats('guest')],[[0,1,2],[0,1],[0,2]]);
      for(const who of ['Clara','Dani','guest'])await good(who,'duelo',{action:'salir',id:three.id});wait(1000);
    }
    const his=await good('Beto','duelo',{action:'crear',name:'Beto',size:3});assert.equal((await call('Ana','duelo',{action:'unirse',code:his.code,name:'Ana'})).status,409);await good('Clara','duelo',{action:'unirse',code:his.code,name:'Clara'});
    for(const [who,id] of [['Ana',again.id],['Clara',his.id],['Beto',his.id]])await good(who,'duelo',{action:'salir',id});wait(1000);
    const waiting=await good('Beto','duelo',{action:'buscar',name:'Beto'}),mine=await good('Ana','duelo',{action:'buscar',name:'Ana'});assert.notEqual(mine.id,waiting.id,'No se empareja con quien ha bloqueado');
    assert.equal((await good('Clara','duelo',{action:'buscar',name:'Clara'})).id,waiting.id);
    const bot=await good('Dani','duelo',{action:'crear',name:'Dani'});await good('Dani','duelo',{action:'bot',id:bot.id});assert.equal((await call('Dani','moderacion',{action:'bloquear',kind:'duelo',id:bot.id})).status,404,'Al bot no se le bloquea');
  }
  // --- Amigos: denunciar un mensaje privado; bloquear corta la amistad y desbloquear permite volver a pedirla.
  {
    const {store,call,good}=world('amigos');for(const who of ['Ana','Beto','Clara'])await good(who,'social',{action:'activar',name:who});
    const connect=async(a,b)=>(await good(a,'social',{action:'agregar',code:(await good(b,'social',{action:'amigos'})).invite})).friend.id;
    const link=await connect('Ana','Beto'),message=randomUUID();await good('Beto','social',{action:'enviar',id:link,message,text:'eres una zorra'});
    assert.equal((await good('Ana','social',{action:'chat',id:link})).messages[0].text,'eres una *****');
    await good('Ana','moderacion',{action:'denunciar',kind:'amigo',id:link,message,reason:'acoso'});assert.equal((await store.moderation.list())[0].body,'eres una *****');
    assert.equal((await call('Beto','moderacion',{action:'denunciar',kind:'amigo',id:link,message,reason:'acoso'})).status,404,'El mensaje es suyo');
    // Salón: solo se ven, y por tanto solo se denuncian, los mensajes de los amigos.
    for(const who of ['Ana','Beto','Clara'])await good(who,'casino',{action:'pulse',x:0,z:0,heading:0});
    await good('Beto','casino',{action:'chat',text:'menuda zorra'});const said=(await good('Ana','casino',{action:'pulse',x:0,z:0,heading:0})).chat[0];assert.equal(said.text,'menuda *****');
    await good('Ana','moderacion',{action:'denunciar',kind:'salon',n:said.n,reason:'insultos'});const salon=(await store.moderation.list()).at(-1);assert.deepEqual([salon.kind,salon.target,salon.body],['salon',hash(uuids.Beto),'menuda *****']);
    for(const who of ['Beto','Clara'])assert.equal((await call(who,'moderacion',{action:'denunciar',kind:'salon',n:said.n,reason:'insultos'})).status,404,'Ni el suyo ni el de quien no es su amigo');
    await good('Ana','social',{action:'bloquear',id:link});assert.equal((await good('Ana','moderacion',{action:'bloqueados'})).blocked[0].name,'Beto','El botón de siempre también cuenta');
    assert.equal((await good('Beto','social',{action:'buscar',q:'Ana'})).results.length,0);assert.equal((await call('Beto','social',{action:'agregar',code:(await good('Ana','social',{action:'amigos'})).invite})).status,404);
    await good('Ana','moderacion',{action:'desbloquear',id:(await good('Ana','moderacion',{action:'bloqueados'})).blocked[0].id});assert(await connect('Beto','Ana'),'Se pueden volver a hacer amigos');
    const found=(await good('Ana','social',{action:'buscar',q:'Clara'})).results[0];await good('Ana','moderacion',{action:'denunciar',kind:'perfil',name:found.name,token:found.token,reason:'sexual'});assert.equal((await store.moderation.list()).at(-1).body,'Clara');
    await good('Ana','moderacion',{action:'bloquear',kind:'perfil',name:found.name,token:found.token});assert.equal((await good('Ana','social',{action:'buscar',q:'Clara'})).results.length,0);
  }
  // --- Ligas: denunciar el nombre de la liga o el de un miembro, y bloquear a un miembro.
  {
    const {store,call,good}=world('ligas'),league=(who,body)=>good(who,'liga',{player:uuids[who],...body});
    const {code}=await league('Beto',{action:'crear',leagueName:'Los del curro',name:'Beto'});for(const [who,name] of [['Ana','Ana'],['Clara','Repe'],['Dani','Repe']])await league(who,{action:'unirse',code,name,avatar:{hair:who==='Dani'?'corto':'largo'}});
    const report={action:'denunciar',kind:'liga',code,reason:'otro'},last=async()=>(await store.moderation.list()).at(-1);
    // El nombre lo puede denunciar quien ha recibido el código, sin llegar a saber quién la creó.
    assert.deepEqual(await good('Eva','moderacion',report),{sent:true});let saved=await last();assert.deepEqual([saved.kind,saved.ref,saved.body,saved.target],['liga','liga:'+code,'Los del curro',hash(uuids.Beto)]);
    assert.equal((await call('Beto','moderacion',report)).status,409,'Es la suya');assert.equal((await call('Eva','moderacion',{action:'bloquear',kind:'liga',code})).status,404);
    assert.equal((await call('Eva','moderacion',{...report,name:'Beto'})).status,404,'A los miembros solo los ve quien está dentro');
    const rows=(await league('Ana',{action:'ver',code})).rows;assert(!JSON.stringify(rows).includes(hash(uuids.Beto)));
    const beto=rows.find(one=>one.name==='Beto');await good('Ana','moderacion',{...report,name:beto.name,avatar:beto.avatar});saved=await last();assert.deepEqual([saved.kind,saved.body,saved.target],['apodo','Beto',hash(uuids.Beto)]);
    // Con dos apodos iguales decide el avatar; si no se distinguen, no se bloquea a ciegas.
    const dani=rows.find(one=>one.avatar.hair==='corto');assert.equal((await call('Ana','moderacion',{action:'bloquear',kind:'liga',code,name:'Repe'})).status,404);
    await good('Ana','moderacion',{action:'bloquear',kind:'liga',code,name:dani.name,avatar:dani.avatar});assert.deepEqual([...await store.moderation.blocks(hash(uuids.Ana))].map(one=>one.blocked),[hash(uuids.Dani)]);
    // Un apodo feo que ya estaba guardado se puede denunciar tal como se ve.
    await store.leagues.updateProfile(hash(uuids.Clara),{name:'puta',avatar:{}});await good('Ana','moderacion',{...report,name:'puta',avatar:{}});assert.equal((await last()).body,'puta');
  }
  // --- Preguntas de la comunidad: con tres denuncias de cuentas distintas se oculta hasta que se revise.
  {
    const {store,call,good}=world('preguntas');for(const who of names)await store.community.credit(hash(uuids[who]),1000,'premio','alta');
    await good('Beto','comunidad',{action:'proponer',title:'¿Cuántos gatos caben en un autobús?',unit:'gatos',name:'Beto'});await good('Clara','comunidad',{action:'proponer',title:'¿Cuántos perros caben en un tren?',unit:'perros',name:'Clara'});
    assert.equal((await call('Dani','comunidad',{action:'proponer',title:'¿Cuántos gilipollas caben en un tren?',unit:'personas',name:'Dani'})).data.code,'rechazada');
    const list=async who=>(await good(who,'comunidad',{action:'ronda'})).proposals,target=(await list('Ana')).find(one=>one.name==='Beto');
    const report={action:'denunciar',kind:'pregunta',id:target.id,reason:'otro'};assert.equal((await call('guest','moderacion',report)).data.code,'cuenta');
    for(const who of ['Ana','Clara']){await good(who,'moderacion',report);assert.equal((await list(who)).length,2)}
    await good('Dani','moderacion',report);assert.deepEqual((await list('Eva')).map(one=>one.name),['Clara']);assert.equal((await list('Beto')).length,2,'Su autor la sigue viendo');
    // Y tampoco sale en el reto del lunes, aunque sea la más votada.
    const day={date:(await good('Eva','comunidad',{action:'ronda'})).round,community:store.community,resolve:async rows=>{asked.push(...rows.map(one=>one.id));return []},log:()=>{}},asked=[];
    await store.community.vote(target.id,day.date,hash(uuids.Eva),10);await communityDay(day);assert.deepEqual(asked,[target.id]);asked.length=0;
    await communityDay({...day,hidden:await store.moderation.flagged('pregunta',MODERATION.hide)});assert.deepEqual(asked,[]);
    // Bloquear desde la pregunta también oculta las suyas.
    const clara=(await list('Eva'))[0];await good('Eva','moderacion',{action:'bloquear',kind:'pregunta',id:clara.id});assert.equal((await list('Eva')).length,0);assert.equal((await list('Ana')).length,1);
  }
  // --- Sin la migración en Supabase: denunciar responde 503 y todo lo demás sigue igual.
  {
    const calls=[],off=supabaseModeration({endpoint:table=>'https://base.test/rest/v1/'+table,call:async url=>{calls.push(url);throw Error(`Supabase respondió 404: {"code":"${url.includes('/rpc/')?'PGRST202':'PGRST205'}","message":"Could not find"}`)}});
    const {call,good,logs}=world('sin-migracion',{store:{moderation:off}});const beto=(await good('Beto','lobby',{action:'pulso',name:'Beto'})).you.id;
    assert.equal((await good('Ana','lobby',{action:'pulso',name:'Ana'})).players.length,1);await good('Ana','lobby',{action:'chat',text:'hola'});
    for(const body of [{action:'denunciar',kind:'lobby',to:beto,reason:'spam'},{action:'bloquear',kind:'lobby',to:beto},{action:'bloqueados'}]){const r=await call('Ana','moderacion',body);assert.equal(r.status,503);assert.equal(r.data.code,'sin-migracion')}
    const before=calls.length;wait(10000);await good('Ana','lobby',{action:'pulso'});await good('Beto','lobby',{action:'pulso'});assert.equal(calls.length,before,'No insiste en cada pulso');assert.deepEqual(logs,[]);
    assert(missing(Error('42P01'))&&!missing(Error('Supabase respondió 500')));
  }
  // --- Aviso por webhook y filtro.
  {
    let sent;await webhookNotice('https://aviso.test',async(url,init)=>{sent=JSON.parse(init.body)})({id:7,kind:'duelo',reason:'acoso'});assert.match(sent.content,/Denuncia 7 \(duelo, acoso\)/);assert.equal(webhookNotice(''),null);
    assert.equal(filterWords('la computadora disputa'),'la computadora disputa');
    // Ni con caracteres invisibles, letras de fantasía, símbolos que después se quitan o recortes a medida.
    assert.equal(filterWords('pu\u200bta y ｐｕｔａ'),'**** y ****');assert.equal(filterWords('familia 👨\u200d👩\u200d👧 y 🏴'),'familia 👨\u200d👩\u200d👧 y 🏴');
    assert.equal(filterName('pu<ta'),'****');assert.equal(filterName('eres la más putaza'),'eres la más ****');assert.equal(filterName("D'Artagnan & Co"),"D'Artagnan & Co");
    const {good}=world('apodos');const {code}=await good('Ana','liga',{player:uuids.Ana,action:'crear',leagueName:'Los <put&a>',name:'pu"to'});
    const view=await good('Ana','liga',{player:uuids.Ana,action:'ver',code});assert.equal(view.name,'Los ****');assert.equal(view.rows[0].name,'****');
  }
  // --- Intercambios, Circuito y cumbre: también se denuncia y se bloquea, y con quien hay un bloqueo deja de verse (vitrinas incluidas).
  {
    const {store,call,good}=world('resto');for(const who of ['Ana','Beto'])await store.community.credit(hash(uuids[who]),1,'premio','alta');
    const prog=(who,body)=>good(who,'progreso',body);
    const mine=(await prog('Ana',{action:'vitrina-publicar',public:true,name:'Ana'})).showcase,his=(await prog('Beto',{action:'vitrina-publicar',public:true,name:'Beto'})).showcase;
    const trade=await store.community.tradeCreate(hash(uuids.Beto),'Beto',{},'ABCDEF',clock),about={kind:'intercambio',id:trade.id};
    await store.community.tradeJoin('ABCDEF',hash(uuids.Ana),'Ana',{},clock);
    assert.equal((await call('Clara','moderacion',{action:'denunciar',...about,reason:'otro'})).status,404,'Solo quien está en el intercambio');
    await good('Ana','moderacion',{action:'denunciar',...about,reason:'acoso'});assert.equal((await store.moderation.list()).at(-1).body,'Beto');
    const referido=(who,body)=>good(who,'referido',{player:uuids[who],...body});
    const {code}=await referido('Beto',{action:'codigo',name:'Beto'}),opened=await referido('Ana',{action:'abrir',code,name:'Ana'});
    const link=(await referido('Ana',{action:'estado'})).sponsor.id;assert.equal(opened.sponsor.id,link);assert.equal((await referido('Beto',{action:'estado'})).friends[0].id,link);
    await good('Ana','moderacion',{action:'denunciar',kind:'circuito',id:link,reason:'sexual'});assert.equal((await store.moderation.list()).at(-1).target,hash(uuids.Beto));
    assert.equal((await call('Clara','moderacion',{action:'bloquear',kind:'circuito',id:link})).status,404,'El vínculo es de otros');
    assert.equal((await prog('Ana',{action:'vitrina',code:his.code})).showcase.name,'Beto');
    assert.deepEqual(await good('Ana','moderacion',{action:'bloquear',kind:'vitrina',code:his.code}),{blocked:true,name:'Beto'});wait(MODERATION.cacheMs+1);
    assert.equal((await call('Ana','progreso',{action:'vitrina',code:his.code})).status,404);assert.equal((await call('Beto','progreso',{action:'vitrina',code:mine.code})).status,404,'En los dos sentidos');
    // El que sigue abierto le sale a quien bloquea, para que pueda cancelarlo; cerrado, deja de verlo.
    assert.equal((await prog('Ana',{action:'intercambios'})).trades.length,1);await prog('Ana',{action:'intercambio-cancelar',id:trade.id});
    assert.equal((await prog('Ana',{action:'intercambios'})).trades.length,0);assert.equal((await referido('Ana',{action:'estado'})).sponsor.name,'Jugador bloqueado');
    // A Beto, que está bloqueado, nada se lo dice: sus intercambios siguen ahí y en el Circuito le sale «Jugador», sin marca.
    assert.equal((await prog('Beto',{action:'intercambios'})).trades.length,1);
    const [friend]=(await referido('Beto',{action:'estado'})).friends;
    assert.deepEqual([friend.name,friend.avatar,'blocked' in friend],['Jugador',{},false]);
    assert.deepEqual(await good('Beto','moderacion',{action:'bloquear',kind:'circuito',id:link}),{blocked:true,name:'Jugador'},'Tampoco al bloquear se le da otro apodo');
    assert.equal((await good('Beto','moderacion',{action:'bloqueados'})).blocked[0].name,'Jugador');
  }
  // --- Cumbre: «Jugador bloqueado» solo para quien bloquea; la otra persona ve «Jugador» y puede denunciarlo sin que falle.
  {
    const {store,good}=world('cumbre',{store:{ranks:memoryRanks()}});
    for(const [who,rating] of [['Ana',2300],['Clara',2200]])await store.ranks.settle(hash(uuids[who]),'semilla',()=>({record:{...freshRank(),rating,games:RULES.placement,peak:rating},outcome:{}}),{name:who,avatar:{top:'sud-gris'}});
    const top=async who=>(await good(who,'duelo',{action:'rango'})).top;
    await good('Ana','moderacion',{action:'bloquear',kind:'cumbre',name:'Clara',position:2});
    assert.deepEqual((await top('Ana'))[1],{position:2,name:'Jugador bloqueado',avatar:{},blocked:true,pr:100,you:false});
    assert.deepEqual((await top('Clara'))[0],{position:1,name:'Jugador',avatar:{},pr:200,you:false});
    assert.deepEqual((await top('Beto')).map(row=>row.name),['Ana','Clara'],'Los demás no notan nada');
    assert.deepEqual(await good('Clara','moderacion',{action:'denunciar',kind:'cumbre',name:'Jugador',position:1,reason:'otro'}),{sent:true});
    assert.deepEqual([(await store.moderation.list()).at(-1).target,(await store.moderation.list()).at(-1).body],[hash(uuids.Ana),'Ana'],'A quien revisa le llega el apodo de verdad');
  }
  // --- Quien tenía un apodo que ahora no pasa sigue jugando en todo: se le ve tapado.
  {
    const {good}=world('tapado'),name='Nazi88';
    await good('Ana','lobby',{action:'pulso',name});assert.equal((await good('Beto','lobby',{action:'pulso',name:'Beto'})).players[0].name,'******');await good('Ana','social',{action:'activar',name});
    assert.equal((await good('Ana','duelo',{action:'crear',name})).players[0].name,'******');
    const league=await good('Ana','liga',{player:uuids.Ana,action:'crear',leagueName:'Los del curro',name});assert.equal(league.rows[0].name,'******');
  }
  // --- Nadie actúa por otro: manda la sesión, y desde otra web no se puede.
  {
    const {store,call,good}=world('ajeno');for(const who of ['Ana','Beto'])await good(who,'social',{action:'activar',name:who});
    const found=(await good('Ana','social',{action:'buscar',q:'Beto'})).results[0],body={action:'bloquear',kind:'perfil',name:found.name,token:found.token};
    assert.equal((await call('Ana','moderacion',body,{origin:'https://otra.test'})).status,403);assert.equal((await store.moderation.blocks(hash(uuids.Ana))).length,0);
    const done=await good('Ana','moderacion',{...body,player:uuids.Clara,blocker:hash(uuids.Clara)});assert.deepEqual(done,{blocked:true,name:'Beto'});assert.equal((await store.moderation.blocks(hash(uuids.Clara))).length,0);
    assert.deepEqual((await good('Beto','moderacion',{action:'bloqueados'})).blocked,[],'Al bloqueado no se le dice nada');
    for(const data of [{},{action:'denunciar',kind:'__proto__',reason:'otro'},{action:'bloquear',kind:'liga',code:{}},{action:'bloquear',kind:'duelo',id:['x']},{action:'desbloquear',id:null}])assert([400,404].includes((await call('Ana','moderacion',data)).status),JSON.stringify(data));
  }
  console.log('OK: denuncias, bloqueos, sanciones y preguntas ocultas en el lobby, los duelos, los amigos, las ligas, el Salón y la comunidad; topes, invitados, aplicación de iOS y migración sin aplicar.');
}finally{fs.rmSync(root,{recursive:true,force:true})}
