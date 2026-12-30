// Contrato HTTP real y persistencia de Ascensión. Usa un puerto efímero y datos locales;
// no inicia sesiones reales ni llama a Supabase.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import vm from 'node:vm';
import {createApi,PLAYER_COOKIE} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {supabaseAscension} from '../lib/ascension-store.mjs';

const fixture={version:'http-test',protectedWords:['respuesta comuna'],categories:Array.from({length:14},(_,index)=>({
  id:`prueba-http-${index}`,theme:`tema-${index%7}`,title:`Nombra una respuesta válida de prueba ${index}`,
  description:'Banco cerrado para las comprobaciones de HTTP.',sources:[{title:'Catálogo de prueba',url:'https://example.org/catalogo'}],
  answers:[{name:'Respuesta corriente',aliases:['respuesta común'],points:10},
    {name:'Respuesta de cumbre',aliases:['hallazgo secreto'],points:100},
    {name:'Hallazgo extremo de prueba',aliases:['hallazgo infrecuente'],points:100,million:true}]
}))};
const day='2026-11-19',hash=value=>createHash('sha256').update(value).digest('hex');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-ascension-api-'));
const file=path.join(directory,'answers.json');
const accountPlayer=randomUUID(),spoofPlayer=randomUUID();
const mockAuth={async current(request){return request.headers.get('x-test-account')==='signed'
  ?{account:{id:'cuenta-ficticia',player:accountPlayer,email:'prueba@example.test'},cookies:['faraday_sesion=renovada; Path=/; HttpOnly; SameSite=Lax']}:null}};
let clock=Date.parse(day+'T11:00:00Z'),server,origin,store,api;
async function start(scope='preview'){
  store=fileStore(file);api=createApi({store,ascensionBank:fixture,now:()=>clock,auth:mockAuth,trendScope:scope,persistDays:false,log:()=>{}});
  server=http.createServer(async(req,res)=>{
    try{
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const headers=new Headers();for(const [name,value] of Object.entries(req.headers))if(typeof value==='string')headers.set(name,value);
      const request=new Request(`http://${req.headers.host}${req.url}`,{method:req.method,headers,
        ...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
      const response=await api.handle(request);
      if(!response){res.writeHead(404);res.end();return}
      for(const [name,value] of response.headers)if(name!=='set-cookie')res.setHeader(name,value);
      const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);
      res.writeHead(response.status);res.end(Buffer.from(await response.arrayBuffer()));
    }catch(error){res.writeHead(500);res.end(String(error))}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  origin=`http://127.0.0.1:${server.address().port}`;
}
async function stop(){
  if(!server)return;
  if(!server.listening){server=null;return}
  const closing=new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  server.closeAllConnections();await closing;server=null;
}
async function post(data,{cookie,headers={},url='/api/ascension',method='POST',body}={}){
  const response=await fetch(origin+url,{method,headers:{'Content-Type':'application/json',Origin:origin,...(cookie?{Cookie:cookie}:{}),...headers},
    ...(!['GET','HEAD'].includes(method)?{body:body??JSON.stringify(data)}:{})});
  return {status:response.status,body:await response.json(),headers:response.headers,cookies:response.headers.getSetCookie()};
}
const playerCookie=response=>response.cookies.find(cookie=>cookie.startsWith(PLAYER_COOKIE+'='))?.split(';')[0];
try{
  await start();
  const initial=await post({action:'estado',player:spoofPlayer,score:700,game:0});
  assert.equal(initial.status,200);assert.equal(initial.body.phase,'ready');assert.equal(initial.body.current,null);assert.equal(initial.body.score,0);
  assert.equal(initial.headers.get('cache-control'),'no-store');assert.equal(initial.headers.get('x-content-type-options'),'nosniff');
  const guestCookie=playerCookie(initial);assert(guestCookie);const guest=guestCookie.split('=')[1];
  assert.notEqual(guest,spoofPlayer,'La API ignora el identificador enviado en el cuerpo');
  assert.match(initial.cookies[0],/HttpOnly; SameSite=Lax/);assert(!initial.cookies[0].includes('; Secure'),'En HTTP local no exige Secure');
  assert(!JSON.stringify(initial.body).includes('hallazgo secreto'),'No filtra aliases del banco');
  assert.equal(await store.ascension.get('preview',day,hash(spoofPlayer),0),null);
  assert(await store.ascension.get('preview',day,hash(guest),0),'La clave persistida es el hash del jugador de la cookie');

  const [left,right]=await Promise.all([
    post({action:'empezar',date:day,game:0,round:0,deadline:clock+1e9},{cookie:guestCookie}),
    post({action:'empezar',date:day,game:0,round:0},{cookie:guestCookie})
  ]);
  assert.equal(left.status,200);assert.equal(right.status,200);assert.equal(left.body.deadline,clock+48000);assert.equal(right.body.deadline,left.body.deadline);
  assert(!('answers' in left.body.current));assert(!('sources' in left.body.current));assert(!JSON.stringify(left.body).includes('Respuesta de cumbre'));
  const invalid=await post({action:'responder',date:day,game:0,round:0,answer:'Texto personal que no pertenece al banco'},{cookie:guestCookie});
  assert.equal(invalid.status,422);assert.equal(invalid.body.deadline,left.body.deadline);assert.equal(invalid.body.results.length,0);
  const answered=await post({action:'responder',date:day,game:0,round:0,answer:'RESPUESTA COMÚN',points:700,score:700,player:spoofPlayer},{cookie:guestCookie});
  assert.equal(answered.status,200);assert.equal(answered.body.score,10);assert.equal(answered.body.height,100);assert.equal(answered.body.results[0].answer,'Respuesta corriente');
  assert(!JSON.stringify(answered.body).includes('Hallazgo extremo de prueba'),'Los ejemplos dejan el hallazgo extremo por descubrir');
  const repeated=await post({action:'responder',date:day,game:0,round:0,answer:'hallazgo secreto',points:100},{cookie:guestCookie});
  assert.equal(repeated.body.score,10);assert.equal(repeated.body.results.length,1);assert.equal(repeated.body.repeated,true);
  const disk=fs.readFileSync(path.join(directory,'ascension.json'),'utf8');
  assert(!disk.includes('Texto personal'),'Los intentos rechazados no se guardan');assert(!disk.includes(guest),'No persiste el UUID sin hash');

  await post({action:'siguiente',date:day,game:0,round:0},{cookie:guestCookie});
  const active=await post({action:'empezar',date:day,game:0,round:1},{cookie:guestCookie});
  clock+=12000;await stop();await start();
  const recovered=await post({action:'estado'},{cookie:guestCookie});
  assert.equal(recovered.body.phase,'question');assert.equal(recovered.body.round,1);assert.equal(recovered.body.deadline,active.body.deadline);assert.equal(recovered.body.score,10);
  assert.equal(recovered.cookies.length,0,'La cookie existente se reutiliza al reiniciar');
  clock=active.body.deadline+1501;
  const timeout=await post({action:'responder',date:day,game:0,round:1,answer:'hallazgo secreto'},{cookie:guestCookie});
  assert.equal(timeout.body.results[1].reason,'timeout');assert.equal(timeout.body.results[1].points,0);

  // Una sesión autenticada prevalece tanto sobre la cookie anónima como sobre el cuerpo.
  const signed=await post({action:'estado',player:spoofPlayer},{cookie:guestCookie,headers:{'x-test-account':'signed','x-forwarded-proto':'https'}});
  assert.equal(signed.body.phase,'ready');assert.equal(signed.body.score,0);
  assert.equal(playerCookie(signed),`${PLAYER_COOKIE}=${accountPlayer}`);assert(signed.cookies.some(cookie=>cookie.startsWith(PLAYER_COOKIE+'=')&&cookie.endsWith('; Secure')));
  assert(signed.cookies.some(cookie=>cookie.startsWith('faraday_sesion=renovada')),'Conserva las cookies de renovación de sesión');
  assert(await store.ascension.get('preview',day,hash(accountPlayer),0));
  assert.equal((await store.ascension.get('preview',day,hash(guest),0)).score,10,'No mezcla el progreso anónimo con el de la cuenta');
  assert(!JSON.stringify(signed.body).includes(accountPlayer));
  await store.community.setSubscription(hash(accountPlayer),clock+60000);
  const subscriber=await post({action:'estado',plus:false},{cookie:guestCookie,headers:{'x-test-account':'signed'}});
  assert.equal(subscriber.body.continuation.plus,true,'La suscripción se consulta desde la identidad de la cuenta');
  assert.equal(subscriber.body.continuation.requiresAd,false);
  const spoof=await post({action:'estado',plus:true},{cookie:guestCookie});
  assert.equal(spoof.body.continuation.plus,false,'La declaración del navegador no evita los anuncios');
  await store.community.setSubscription(hash(accountPlayer),clock-1);
  assert.equal((await post({action:'estado'},{headers:{'x-test-account':'signed'}})).body.continuation.plus,false,'La siguiente respuesta reconoce un plan caducado');
  const replaced=await post({action:'estado',player:spoofPlayer},{cookie:`${PLAYER_COOKIE}=no-valida`});
  assert.equal(replaced.status,200);assert(playerCookie(replaced));assert.notEqual(playerCookie(replaced),`${PLAYER_COOKIE}=${spoofPlayer}`);

  assert.equal((await post({action:'estado'},{headers:{Origin:'https://otro-origen.example'}})).status,403);
  assert.equal((await post({action:'estado'},{headers:{Origin:'no-es-url'}})).status,403);
  assert.equal((await post({action:'estado'},{method:'GET'})).status,405);
  assert.equal((await post({}, {body:'{roto'})).status,400);
  assert.equal((await post([],{})).status,400);
  assert.equal((await post({}, {body:JSON.stringify({action:'estado',padding:'x'.repeat(3000)})})).status,413);
  const rewritten=await post({action:'estado'},{cookie:guestCookie,url:'/api?route=ascension'});
  assert.equal(rewritten.status,200);assert.equal(rewritten.body.score,10,'La reescritura de Vercel conserva la ruta');
  assert.equal((await post({action:'estado',scope:'publico'},{cookie:guestCookie})).body.score,10,'El entorno del cuerpo no modifica la selección del servidor');

  const unavailable=createApi({store:{...store,ascension:{get:async()=>{throw Error('detalle interno secreto')}}},ascensionBank:fixture,now:()=>clock,log:()=>{}});
  const unavailableResponse=await unavailable.handle(new Request('https://prueba.test/api/ascension',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"action":"estado"}'}));
  assert.equal(unavailableResponse.status,503);assert(!JSON.stringify(await unavailableResponse.json()).includes('detalle interno'));

  // La ruta común usa los recibos del JSON de Ascensión aunque no exista la tabla
  // de anuncios de otras modalidades: no necesita una migración nueva para funcionar.
  const daily=await store.ascension.get('preview',day,hash(guest),0);
  const finishedState={...daily.state,phase:'finished',round:6,finishedAt:clock,results:Array.from({length:7},(_,round)=>daily.state.results[round]||{round,points:0,answer:null,height:0,sources:[]})};
  await store.ascension.put({...daily,version:daily.version+1,state:finishedState,finished_at:new Date(clock).toISOString()},daily.version);
  const isolatedApi=createApi({store:{...store,continuations:{get:async()=>{throw Error('tabla general pendiente')}}},ascensionBank:fixture,now:()=>clock,trendScope:'preview',log:()=>{}});
  const isolated=async(route,data)=>{
    const response=await isolatedApi.handle(new Request(origin+'/api/'+route,{method:'POST',headers:{'Content-Type':'application/json',Cookie:guestCookie,Origin:origin},body:JSON.stringify(data)}));
    return {status:response.status,body:await response.json()};
  };
  const adState=await isolated('continuacion',{action:'estado',mode:'ascension'});assert.equal(adState.status,200);assert.equal(adState.body.seconds,15);
  const ad=await isolated('ascension',{action:'preparar-practica',date:day,game:0});assert.equal(ad.body.watch,true);
  assert.equal((await isolated('continuacion',{action:'completar',mode:'ascension',date:day,ticket:ad.body.ticket})).status,409);
  clock+=15000;
  assert.equal((await isolated('continuacion',{action:'completar',mode:'ascension',date:day,ticket:ad.body.ticket})).status,200);
  const next=await isolated('ascension',{action:'practica',date:day,game:0,ticket:ad.body.ticket});assert.equal(next.body.game,1);
  assert.equal((await isolated('continuacion',{action:'estado',mode:'ascension'})).body.id,'1');

  // Siete bonificaciones pueden superar la altura ordinaria y seguir clasificando con 700 puntos.
  const pilotCookie=playerCookie(replaced),pilotRequest=data=>post({date:day,game:0,...data},{cookie:pilotCookie});
  for(let round=0;round<7;round++){
    if(round)assert.equal((await pilotRequest({action:'siguiente',round:round-1})).status,200);
    const question=await pilotRequest({action:'empezar',round});
    assert.equal(question.body.maxHeight,10500);assert.equal(question.body.maxScore,700);
    assert(!JSON.stringify(question.body.current).includes('Hallazgo extremo de prueba'));
    const response=await pilotRequest({action:'responder',round,answer:'Hallazgo infrecuente',bonusHeight:99999});
    assert.equal(response.status,200);
    const result=response.body.results[round];
    assert.deepEqual(result.tier,{id:'million',name:'1 de un millón',points:100});
    assert.equal(result.answer,'Hallazgo extremo de prueba');
    assert.equal(result.bonusHeight,500);assert.equal(result.height,1500);assert.equal(result.totalHeight,(round+1)*1500);
    assert.equal(response.body.score,(round+1)*100);assert.equal(response.body.height,result.totalHeight);
    if(round===0){
      await stop();await start();
      const replay=await pilotRequest({action:'responder',round,answer:'hallazgo infrecuente'});
      assert.equal(replay.body.repeated,true);assert.equal(replay.body.height,1500);
      assert.equal(replay.body.results.length,1);assert.equal(replay.body.results[0].bonusHeight,500);
    }
  }
  const flight=await pilotRequest({action:'siguiente',round:6});
  assert.equal(flight.body.phase,'finished');assert.equal(flight.body.height,10500);
  assert.equal(flight.body.ranking.position,1);assert.equal(flight.body.ranking.top[0],700);
  const persistedPilot=await store.ascension.get('preview',day,hash(pilotCookie.split('=')[1]),0);
  assert.equal(persistedPilot.score,700);assert.equal(persistedPilot.state.results.at(-1).totalHeight,10500);

  await stop();await start('publico');
  const production=await post({action:'estado'},{cookie:guestCookie});
  assert.equal(production.body.phase,'ready');assert.equal(production.body.score,0,'Preview y público no comparten partidas');
  assert(await store.ascension.get('preview',day,hash(guest),0));assert(await store.ascension.get('publico',day,hash(guest),0));
}finally{await stop();fs.rmSync(directory,{recursive:true,force:true})}

// Contrato REST del almacén Supabase: identidad completa, CAS y páginas de puntuaciones
// sin descargar snapshots, respuestas o identificadores de los demás jugadores.
{
  const calls=[],player='a'.repeat(64),edition='edicion-prueba';
  const row={scope:'preview',day,player_hash:player,game:0,version:0,edition,score:0,finished_at:null,state:{phase:'ready'}};
  let operation='get',empty=false;
  const call=async(raw,init={})=>{
    const url=new URL(raw),query=url.searchParams;calls.push({url,init});assert.equal(url.pathname,'/rest/v1/ascension_runs');
    if(operation!=='insert')assert.equal(query.get('scope'),'eq.preview');
    if(operation==='get'){
      assert.equal(query.get('day'),`eq.${day}`);assert.equal(query.get('player_hash'),`eq.${player}`);assert.equal(query.get('game'),'eq.0');assert.equal(query.get('limit'),'1');
      return Response.json(empty?[]:[row]);
    }
    if(operation==='insert'){
      assert.equal(init.method,'POST');assert.equal(query.get('on_conflict'),'scope,day,player_hash,game');
      assert.match(init.headers.Prefer,/resolution=ignore-duplicates/);assert.match(init.headers.Prefer,/return=representation/);
      assert.deepEqual(JSON.parse(init.body),row);return Response.json(empty?[]:[row]);
    }
    if(operation==='update'){
      assert.equal(init.method,'PATCH');assert.equal(query.get('day'),`eq.${day}`);assert.equal(query.get('player_hash'),`eq.${player}`);assert.equal(query.get('game'),'eq.0');assert.equal(query.get('version'),'eq.0');
      const updated=JSON.parse(init.body);assert.equal(updated.version,1);assert.equal(updated.score,100);return Response.json(empty?[]:[updated]);
    }
    if(operation==='latest'){
      assert.equal(query.get('select'),'game');assert.equal(query.get('order'),'game.desc');assert.equal(query.get('limit'),'1');assert.equal(query.get('player_hash'),`eq.${player}`);
      return Response.json(empty?[]:[{game:3}]);
    }
    if(operation==='days'){
      assert.equal(query.get('player_hash'),`eq.${player}`);assert.equal(query.get('select'),'day');assert.equal(query.get('game'),'eq.0');assert.equal(query.get('finished_at'),'not.is.null');
      const all=['2026-11-17','2026-11-18','2026-11-19'],offset=Number(query.get('offset'));return Response.json(all.slice(offset,offset+2).map(day=>({day})));
    }
    if(operation==='answers'){
      assert.equal(query.get('select'),['player_hash',...Array.from({length:7},(_,i)=>[`c${i}:state->results->${i}->>category`,`a${i}:state->results->${i}->>answer`]).flat()].join(','));
      assert.equal(query.get('order'),'player_hash');assert.equal(query.get('limit'),'2');
      assert.equal(query.get('edition'),`eq.${edition}`);assert.equal(query.get('day'),`eq.${day}`);assert.equal(query.get('game'),'eq.0');assert.equal(query.get('finished_at'),'not.is.null');
      const rows=[{player_hash:player,c0:'frutas',a0:'Pera'},{player_hash:'b'},{player_hash:'c',c6:'aves',a6:'Águila'}];
      const from=Number(query.get('offset'));return Response.json(rows.slice(from,from+2));
    }
    assert.equal(operation,'scores');assert.equal(query.get('select'),'score');assert.equal(query.get('edition'),`eq.${edition}`);assert.equal(query.get('day'),`eq.${day}`);
    assert.equal(query.get('game'),'eq.0');assert.equal(query.get('finished_at'),'not.is.null');assert.equal(query.get('order'),'player_hash');assert.equal(query.get('limit'),'2');
    assert.equal(query.has('player_hash'),false,'Consulta toda la edición y no solo al jugador actual');
    const all=[10,30,60,85,100],offset=Number(query.get('offset'));return Response.json(all.slice(offset,offset+2).map(score=>({score})));
  };
  const remote=supabaseAscension({call,endpoint:name=>`https://supabase.test/rest/v1/${name}`,pageSize:2});
  assert.deepEqual(await remote.get('preview',day,player,0),row);empty=true;assert.equal(await remote.get('preview',day,player,0),null);empty=false;
  operation='insert';assert.equal(await remote.put(row,null),true);empty=true;assert.equal(await remote.put(row,null),false);empty=false;
  operation='update';const changed={...row,version:1,score:100};assert.equal(await remote.put(changed,0),true);empty=true;assert.equal(await remote.put(changed,0),false);empty=false;
  operation='latest';assert.equal(await remote.latest('preview',day,player),3);empty=true;assert.equal(await remote.latest('preview',day,player),-1);empty=false;
  operation='scores';const before=calls.length;assert.deepEqual(await remote.scores('preview',day,edition),[10,30,60,85,100]);
  assert.deepEqual(calls.slice(before).map(entry=>entry.url.searchParams.get('offset')),['0','2','4'],'Pagina hasta completar la clasificación');
  operation='days';assert.deepEqual(await remote.days('preview',player),['2026-11-17','2026-11-18','2026-11-19']);
  operation='answers';const [one,,third]=await remote.answers('preview',day,edition);
  assert.deepEqual(third.answers[6],{category:'aves',answer:'Águila'});
  assert.equal(one.player,player);assert.deepEqual(one.answers[0],{category:'frutas',answer:'Pera'});assert.equal(one.answers.length,7);assert.deepEqual(one.answers[6],{category:null,answer:null});
}

// La pantalla (dist/ascension.js) contra el servidor de verdad, con cortes: ya puntuada no promete enviar nada, y si se
// pierde la contestación de «Siguiente», repetirlo pasa a la pregunta sin pedir que se recupere nada.
{
  await stop();await start('pantalla');
  const made=new Map(),events={},net={mode:'on'};let cookie='';
  const wait=()=>new Promise(resolve=>setTimeout(resolve,60));
  const node=id=>made.get(id)||made.set(id,{id,innerHTML:'',textContent:'',value:'',dataset:{},parentNode:{style:{setProperty(){}}},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},add(){},remove(){}},
    addEventListener:(name,run)=>{events[id+':'+name]=run},setAttribute(){},after(){},append(){},focus(){},blur(){},scrollIntoView(){},showModal(){this.open=true},close(){this.open=false},
    querySelector(selector){if(id==='ascension-dialog')return node(selector);const html=node('ascension-content').innerHTML,mark=selector.match(/[a-z0-9-]+(?=(="?[a-z-]+"?)?\]?$)/i)[0];return html.includes(mark)?node(selector):null},
    querySelectorAll:()=>[]}).get(id);
  const nothing=()=>{},page={matchMedia:()=>({matches:true}),addEventListener:(name,run)=>{events['window:'+name]=run},setInterval:()=>0,clearInterval:nothing,setTimeout,clearTimeout,AbortController,URL,URLSearchParams,Intl,Event,
    location:{search:''},escapeHtml:String,playerReady:Promise.resolve(),afterPaint:()=>Promise.resolve(),Sound:{on:false},Progress:{look:()=>({}),reaction:()=>({}),tally:nothing},
    AscensionFlight:{mount:()=>({setState:nothing,setHeight:nothing,refreshLook:nothing,destroy:nothing})},
    document:{getElementById:node,querySelectorAll:()=>[node('abrir')],addEventListener:nothing,dispatchEvent:nothing,activeElement:null,body:null},
    fetch:async(url,options)=>{
      if(net.mode==='off')throw new TypeError('Failed to fetch');
      const response=await fetch(origin+url,{...options,signal:undefined,headers:{...options.headers,Origin:origin,...(cookie?{Cookie:cookie}:{})}});
      cookie=playerCookie({cookies:response.headers.getSetCookie()})||cookie;
      if(net.mode==='lost')throw new TypeError('Failed to fetch'); // El servidor lo ha hecho, pero la contestación se pierde.
      return response;
    }};
  page.window=page;vm.createContext(page);vm.runInContext(fs.readFileSync(new URL('../dist/ascension.js',import.meta.url),'utf8'),page);
  const content=node('ascension-content'),alert=node('ascension-alert');
  const click=async action=>{events['ascension-dialog:click']({target:{closest:()=>({hasAttribute:()=>false,dataset:{ascension:action}})}});await wait()};
  events['abrir:click']();await wait();
  await click('start');assert.match(content.innerHTML,/ascension-ask/);
  node('ascension-answer').value='respuesta común';
  net.mode='off';events['ascension-dialog:submit']({target:{id:'ascension-form'},preventDefault:nothing});await wait();
  assert.match(alert.textContent,/se envía sola al volver/);
  net.mode='on';events['window:online']();await wait();
  assert.match(content.innerHTML,/ascension-result/,'La respuesta se envió sola');
  net.mode='off';await click('next');
  assert.equal(alert.textContent,'Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.');
  net.mode='lost';await click('next');
  net.mode='on';await click('next');
  assert.equal(alert.textContent,'');assert.match(content.innerHTML,/ascension-ask/);assert.match(node('ascension-mode').innerHTML,/2 de 7/);
}

// La respuesta confirmada sin red se apunta en el teléfono: si iOS cierra la app, al volver a la misma ronda se envía sola,
// una vez. Nunca en otra ronda, con otro jugador, ya contestada, cambiada ni fuera de plazo (decisión 0158).
{
  await stop();await start('pendiente');
  const HELD='faraday:ascension:pendiente',storage=new Map(),net={mode:'on',sent:[]},wait=()=>new Promise(resolve=>setTimeout(resolve,60));
  let cookie='';
  // Una carga de la app: memoria nueva; el teléfono (storage) y la cookie siguen. El reloj de la página es el del servidor.
  async function open(player='jugador-1'){
    const made=new Map(),events={},nothing=()=>{};
    const node=id=>made.get(id)||made.set(id,{id,innerHTML:'',textContent:'',value:'',dataset:{},parentNode:{style:{setProperty(){}}},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},add(){},remove(){}},
      addEventListener:(name,run)=>{events[id+':'+name]=run},setAttribute(){},after(){},append(){},focus(){},blur(){},scrollIntoView(){},showModal(){this.open=true},close(){this.open=false},
      querySelector(selector){if(id==='ascension-dialog')return node(selector);const html=node('ascension-content').innerHTML,mark=selector.match(/[a-z0-9-]+(?=(="?[a-z-]+"?)?\]?$)/i)[0];return html.includes(mark)?node(selector):null},
      querySelectorAll:()=>[]}).get(id);
    const page={matchMedia:()=>({matches:true}),addEventListener:(name,run)=>{events['window:'+name]=run},setInterval:run=>{events.tick=run;return 1},clearInterval:nothing,setTimeout,clearTimeout,AbortController,URL,URLSearchParams,Intl,Event,
      performance:{now:()=>clock},
      location:{search:''},escapeHtml:String,playerReady:Promise.resolve(),afterPaint:()=>Promise.resolve(),Sound:{on:false},Progress:{look:()=>({}),reaction:()=>({}),tally:nothing},
      AscensionFlight:{mount:()=>({setState:nothing,setHeight:nothing,refreshLook:nothing,destroy:nothing})},
      document:{getElementById:node,querySelectorAll:()=>[node('abrir')],addEventListener:(name,run)=>{events['document:'+name]=run},dispatchEvent:nothing,activeElement:null,body:null},
      localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
      clock:()=>clock,fetch:async(url,options)=>{
        if(net.mode==='off')throw new TypeError('Failed to fetch');
        const body=JSON.parse(options.body);if(body.action==='responder')net.sent.push(body);
        const response=await fetch(origin+url,{...options,signal:undefined,headers:{...options.headers,Origin:origin,...(cookie?{Cookie:cookie}:{})}});
        cookie=playerCookie({cookies:response.headers.getSetCookie()})||cookie;
        if(net.mode==='lost')throw new TypeError('Failed to fetch');
        return response;
      }};
    page.window=page;vm.createContext(page);vm.runInContext('{const Real=Date;Date=class extends Real{static now(){return clock()}}}let anonymousPlayer='+JSON.stringify(player),page);
    vm.runInContext(fs.readFileSync(new URL('../dist/ascension.js',import.meta.url),'utf8'),page);
    const app={content:node('ascension-content'),events,page,
      async click(action){events['ascension-dialog:click']({target:{closest:()=>({hasAttribute:()=>false,dataset:{ascension:action}})}});await wait()},
      async confirm(text){node('ascension-answer').value=text;events['ascension-dialog:submit']({target:{id:'ascension-form'},preventDefault:nothing});await wait()},
      type(){events['ascension-dialog:input']({target:node('ascension-answer')})}};
    events['abrir:click']();await wait();await wait();
    return app;
  }
  const held=()=>storage.has(HELD)?JSON.parse(storage.get(HELD)):null;
  // Deja una respuesta confirmada sin red en la pregunta abierta y «cierra la app» (se abandona la página).
  async function lose(text='respuesta común'){
    net.mode='on';const app=await open();
    if(/data-ascension="next"/.test(app.content.innerHTML))await app.click('next');
    else if(/data-ascension="start"/.test(app.content.innerHTML))await app.click('start');
    assert.match(app.content.innerHTML,/ascension-ask/);net.sent.length=0;net.mode='off';await app.confirm(text);
    assert.equal(held()?.answer,text,'Queda en el teléfono');return app;
  }
  await lose();clock+=5000;net.mode='on';let app=await open();
  assert.equal(net.sent.length,1,'Se envía sola al volver');assert.match(app.content.innerHTML,/ascension-result/);assert.equal(held(),null);
  await open();assert.equal(net.sent.length,1,'Y no dos veces');

  // El servidor la recibió, la contestación se perdió y la app se cerró: ya está puntuada, no se repite.
  app=await open();await app.click('next');net.sent.length=0;net.mode='lost';await app.confirm('respuesta común');assert(held());
  net.mode='on';app=await open();assert.equal(net.sent.length,1);assert.match(app.content.innerHTML,/ascension-result/);assert.equal(held(),null);

  // Lo apuntado de una ronda no vale para la siguiente.
  await lose();const old=storage.get(HELD);net.mode='on';app=await open();await app.click('next');assert.match(app.content.innerHTML,/ascension-ask/);
  storage.set(HELD,old);net.sent.length=0;app=await open();assert.equal(net.sent.length,0,'Otra ronda: no se envía');assert.equal(held(),null);

  // Fuera de plazo: no se envía, se dice que no llegó y se borra.
  await lose();clock+=60000;net.mode='on';app=await open();
  assert.equal(net.sent.length,0);assert.match(app.content.innerHTML,/no llegó a tiempo/);assert.equal(held(),null);

  // Cambiar lo escrito o pasar la pregunta la borran.
  app=await lose();app.type();assert.equal(held(),null);net.mode='on';await open();assert.equal(net.sent.length,0,'Cambiada: ya no se envía');
  app=await lose();net.mode='on';net.sent.length=0;await app.click('pass');assert.equal(held(),null);assert.deepEqual(net.sent.map(one=>one.answer),['']);

  // Rechazada por el servidor: fuera. Y la de otro jugador, o al cerrar sesión, ni se envía ni se guarda.
  app=await open();await app.click('next');net.sent.length=0;await app.confirm('esto no está en ninguna lista');assert.equal(net.sent.length,1);assert.equal(held(),null);
  await lose();net.mode='on';net.sent.length=0;await open('jugador-2');assert.equal(net.sent.length,0,'De otro jugador: no se envía');assert.equal(held(),null);
  app=await lose();vm.runInContext("anonymousPlayer='jugador-3'",app.page);app.events['document:faraday:cuenta']({detail:{account:null}});await wait();
  assert.equal(held(),null,'Al salir de la cuenta se borra');
  await stop();await start('reloj');cookie='';net.mode='on';net.sent.length=0;
  app=await open();await app.click('start');
  await app.confirm('respuesta comuna');
  const input=app.page.document.getElementById('ascension-answer');
  assert.equal(input.value,'respuesta común','El servidor ofrece una propuesta');
  vm.runInContext('Date.now=()=>clock()+3600000',app.page);app.events.tick();await wait();
  assert.equal(net.sent.length,1,'Adelantar el móvil una hora no cierra la ronda');
  clock+=48000;app.events.tick();await wait();
  assert.equal(net.sent[1].final,true);assert.equal(net.sent[1].answer,'respuesta comuna','La sugerencia requiere confirmación');
  assert.match(app.content.innerHTML,/No puntuó/);
  await app.click('next');input.value='respuesta común';clock+=50000;
  app.events['document:visibilitychange']();await wait();
  assert.equal(net.sent.at(-1).answer,'respuesta común','Al volver del segundo plano se envía antes de consultar el estado');
  assert.match(app.content.innerHTML,/No puntuó/,'El servidor conserva el texto, pero ya se agotó el margen');
  await stop();fs.rmSync(directory,{recursive:true,force:true});
}

console.log('Ascensión HTTP: cookies, cuenta, origen, persistencia, puntos servidor y contrato Supabase correctos');
