// Prueba las pantallas propias de la app de iOS (dist/app-ios-pantallas.js) y lo que cambian en la app los archivos que
// comparte con la web: la recarga con los tiempos del servidor, los avisos sin «anuncio», las respuestas dadas sin conexión,
// y el pase sin Plus. Los avisos programados, en avisos.test.mjs. Sin FaradayApp, todo dice lo de siempre. Página de mentira; sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const leer=ruta=>fs.readFileSync(new URL('../'+ruta,import.meta.url),'utf8');
const vuelta=()=>new Promise(resolver=>setTimeout(resolver,5));
const APP={ios:true,plus:false,anuncios:false,salon:false,apuestas:false,conectada:true};

// Un elemento de mentira: guarda sus oyentes y da siempre el mismo hijo para el mismo selector.
function nodo(){
  const hijos=new Map(),oyentes={},clases=new Set();
  const uno={open:false,hidden:false,textContent:'',innerHTML:'',className:'',value:'',dataset:{},atributos:{},puestos:[],quitado:false,focos:0,
    style:{valores:{},setProperty(nombre,valor){this.valores[nombre]=valor}},
    classList:{add:nombre=>clases.add(nombre),remove:nombre=>clases.delete(nombre),contains:nombre=>clases.has(nombre)},
    setAttribute(nombre,valor){this.atributos[nombre]=String(valor)},addEventListener(nombre,hacer){(oyentes[nombre]??=[]).push(hacer)},
    querySelector(busca){if(!hijos.has(busca))hijos.set(busca,nodo());return hijos.get(busca)},querySelectorAll:()=>[],
    append(...otros){this.puestos.push(...otros)},prepend(otro){this.puestos.unshift(otro)},remove(){this.quitado=true},
    showModal(){this.open=true},close(){this.open=false},focus(){this.focos++},
    emite:(nombre,evento)=>Promise.all((oyentes[nombre]||[]).map(hacer=>hacer(evento)))};
  return uno;
}
// El clic en lo que cumpla ese selector.
const clic=(busca,dataset={})=>({target:{closest:pedido=>pedido===busca?{dataset}:null}});

function pagina({app=APP,storage={},lista=false,respuesta=()=>new Response('{}',{status:200}),...resto}={}){
  const documento=nodo(),porId={},creados=[],latidos=new Map(),avisos=[],menu=nodo();let reloj=1e6,cuenta=0;
  const p={creados,avisos,storage,menu,documento,porId,avanza(ms){reloj+=ms;for(const hacer of [...latidos.values()])hacer()},latidos};
  Object.assign(documento,{head:nodo(),body:nodo(),documentElement:{},activeElement:null,
    createElement:etiqueta=>{const uno=nodo();uno.etiqueta=etiqueta;creados.push(uno);return uno},
    getElementById:id=>porId[id]||null,querySelectorAll:busca=>lista&&busca==='#menu-drawer .menu-list'?[nodo(),menu]:[],
    dispatchEvent:evento=>documento.emite(evento.type,evento)});
  const ctx={document:documento,localStorage:{getItem:clave=>storage[clave]??null,setItem:(clave,valor)=>{storage[clave]=String(valor)},removeItem:clave=>{delete storage[clave]}},
    Date:class extends Date{static now(){return reloj}},setInterval:hacer=>{latidos.set(++cuenta,hacer);return cuenta},clearInterval:id=>latidos.delete(id),
    setTimeout:hacer=>{hacer();return 0},clearTimeout(){},navigator:{},Response,CustomEvent:class{constructor(type,init){this.type=type;this.detail=init?.detail}},
    MutationObserver:class{observe(){}},AbortSignal,showToast:texto=>avisos.push(texto),escapeHtml:String,todayKey:'2026-12-29',
    playerReady:Promise.resolve(),fetch:(recurso,opciones)=>p.respuesta(recurso,opciones),...resto};
  p.respuesta=async(...datos)=>respuesta(...datos);if(app)ctx.FaradayApp={...app};
  ctx.window=ctx;vm.createContext(ctx);p.ctx=ctx;p.carga=(...rutas)=>{for(const ruta of rutas)vm.runInContext(leer(ruta),ctx,{filename:ruta});return p};
  return p;
}
const PANTALLAS='dist/app-ios-pantallas.js';

// 1. En la web, el archivo no hace nada aunque alguien lo cargara.
{
  const p=pagina({app:null}),antes=p.ctx.fetch;p.carga(PANTALLAS);
  assert.equal(p.ctx.Ads,undefined);assert.equal(p.ctx.fetch,antes);assert.equal(p.creados.length,0);
}

// 2. La recarga cumple el contrato de ads.js con los segundos que manda el servidor.
{
  const vibra=[],p=pagina({app:{...APP,vibrar:tipo=>vibra.push(tipo)}}).carga(PANTALLAS),{Ads}=p.ctx;
  assert.equal(Ads.SECONDS,15);assert.equal(Ads.simulated,false);
  let espera=Ads.rewarded({kind:'continuation',seconds:15,doneLabel:'Continuar jugando →'});
  const d=p.creados.find(uno=>uno.etiqueta==='dialog'),listo=d.querySelector('.ad-done');
  assert.match(d.className,/\bad-dialog\b/,'app.js para el reloj de la pregunta con esta clase');
  assert.equal(d.open,true);assert.equal(listo.hidden,true);assert.equal(d.querySelector('.recarga-cifra b').textContent,15);
  assert.equal(await Ads.rewarded({kind:'pista'}),false,'Dos recargas a la vez, no');
  p.avanza(14999);assert.equal(listo.hidden,true);await d.emite('click',clic('.ad-done'));assert.equal(d.open,true,'El botón escondido no cobra antes de tiempo');
  assert.deepEqual(vibra,[]);p.avanza(1);assert.equal(listo.hidden,false);assert.equal(listo.textContent,'Continuar jugando →');assert.deepEqual(vibra,['suave']);
  assert.equal(p.latidos.size,0);await d.emite('click',clic('.ad-done'));assert.equal(await espera,true);assert.equal(d.open,false);

  espera=Ads.rewarded({kind:'continuation',seconds:60});assert.equal(listo.hidden,true);
  p.avanza(15000);assert.equal(listo.hidden,true);assert.equal(d.querySelector('.recarga-cifra b').textContent,45);
  assert.equal(d.querySelector('.recarga-pila').style.valores['--p'],'0.25');
  await d.emite('cancel');assert.equal(await espera,false,'Con Escape no hay premio');assert.equal(p.latidos.size,0);
  espera=Ads.rewarded();p.avanza(3000);await d.emite('click',clic('[data-recarga-cerrar]'));assert.equal(await espera,false);
  espera=Ads.rewarded({kind:'continuation',seconds:60});p.avanza(61000);assert.equal(listo.hidden,false,'Si se sale de la app, cuenta el tiempo que ha pasado');
  await d.emite('click',clic('.ad-done'));assert.equal(await espera,true);
  // Cerrar con la X una recarga completa no la tira: la pista se ve y la partida queda esperando, y así lo dice.
  const equis=d.querySelector('[data-recarga-cerrar]'),cerrar=()=>d.emite('click',clic('[data-recarga-cerrar]'));
  espera=Ads.rewarded({kind:'pista'});assert.equal(equis.atributos['aria-label'],'Cerrar sin recargar');p.avanza(15000);assert.equal(equis.atributos['aria-label'],'Cerrar y ver la pista');await cerrar();assert.equal(await espera,true);
  espera=Ads.rewarded({kind:'continuation',seconds:60});assert.equal(equis.atributos['aria-label'],'Cerrar sin recargar');p.avanza(60000);assert.equal(equis.atributos['aria-label'],'Cerrar y jugar luego');
  assert.match(d.querySelector('.recarga-nota').textContent,/Si cierras, te espera/);await cerrar();assert.equal(await espera,false);
  // Con el foco ya en el título, volver a enfocarlo no dice nada: el final lo dice la región viva, una sola vez.
  const titulo=d.querySelector('h2'),focos=titulo.focos;p.documento.activeElement=titulo;
  espera=Ads.rewarded({kind:'pista'});p.avanza(15000);assert.equal(d.querySelector('[role=status]').textContent,'¡Recarga completa!');assert.equal(titulo.focos,focos);
  await cerrar();await espera;p.documento.activeElement=null;
  p.ctx.Progress={plus:()=>true};assert.equal(await Ads.rewarded({kind:'pista'}),true);assert.equal(d.open,false);
}

// 3. Ningún aviso del servidor llega con la palabra «anuncio», y se entienden.
{
  const {sinAnuncios}=pagina().carga(PANTALLAS).ctx.FaradayPantallas;
  for(const [dicho,esperado] of [
    ['Completa un anuncio para jugar otra partida.','Completa una recarga para jugar otra partida.'],
    ['Completa el anuncio de prueba para abrir otra ascensión.','Completa la recarga para abrir otra ascensión.'],
    ['Ese anuncio ya desbloqueó otra partida.','Esa recarga ya desbloqueó otra partida.'],
    ['Anuncio no válido.','Recarga no válida.'],['Acción de anuncio no válida.','Acción de recarga no válida.'],
    ['Los anuncios para continuar no están disponibles ahora.','Las recargas para continuar no están disponibles ahora.']])assert.equal(sinAnuncios(dicho),esperado);
  // En el mercado, un anuncio es lo que alguien vende; «oferta» ya es la de quien compra.
  assert.equal(sinAnuncios('Ya tienes 6 anuncios activos.',true),'Ya tienes 6 lotes activos.');
  assert.equal(sinAnuncios('Ese artículo está anunciado: retira antes el anuncio.',true),'Ese artículo está en venta: retira antes el lote.');
  let vistos=0;
  // El diccionario generado mezcla todos los módulos y las comillas del inglés. Los textos se comprueban en su módulo de origen.
  for(const archivo of fs.readdirSync(new URL('../lib',import.meta.url)).filter(uno=>uno.endsWith('.mjs')&&uno!=='idiomas-en.mjs'))
    for(const [,texto] of leer('lib/'+archivo).matchAll(/['`]([^'`\n]*anunci[^'`\n]*)['`]/gi)){
      if(!/ /.test(texto)||/^Sin anuncios conf|^Mercado \(/.test(texto))continue; // Claves, ads.txt y registros: no salen en pantalla.
      vistos++;assert.doesNotMatch(sinAnuncios(texto,/^(mercado|intercambios)/.test(archivo)),/anunci|\b(un|el|ese|otro|los) recarga/i,archivo+': '+texto);
    }
  assert.ok(vistos>=15,'Se han leído los avisos de lib/');
  // En inglés, lo mismo; en el mercado un anuncio ya se llama «listing».
  const inglés=pagina({I18n:{idioma:'en',de:()=>(s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v)}}).carga(PANTALLAS).ctx.FaradayPantallas.sinAnuncios;
  assert.equal(inglés('Watch an ad to play another game.'),'Watch a recharge to play another game.');assert.equal(inglés('You already have 6 active listings.',true),'You already have 6 active listings.');
  let leídos=0;
  for(const archivo of fs.readdirSync(new URL('../idiomas/en',import.meta.url)).filter(uno=>/^srv-/.test(uno)&&uno!=='srv-stripe.json'))
    for(const texto of Object.values(JSON.parse(leer('idiomas/en/'+archivo))).flatMap(uno=>typeof uno==='string'?[uno]:Object.values(uno))){
      const queda=inglés(texto,/^srv-(mercado|intercambios)/.test(archivo));if(queda!==texto)leídos++;assert.doesNotMatch(queda,/\bads?\b|\ban recharge/i,archivo+': '+texto);
    }
  assert.ok(leídos>=5,'Se han leído los avisos en inglés');
}

// 4. Solo se tocan los fallos de /api/, y la respuesta conserva su código.
{
  let toca=()=>new Response('{"error":"Completa un anuncio para jugar otra partida."}',{status:403,headers:{'content-type':'application/json'}});
  const p=pagina({respuesta:(...datos)=>toca(...datos)}).carga(PANTALLAS);
  const mal=await p.ctx.fetch('/api/duelo',{method:'POST'});assert.equal(mal.status,403);assert.match(mal.headers.get('content-type'),/json/);
  assert.equal((await mal.json()).error,'Completa una recarga para jugar otra partida.');
  assert.match(await (await p.ctx.fetch('/otra.json')).text(),/un anuncio/);
  toca=()=>new Response('{"error":"Ese anuncio es tuyo."}',{status:409});assert.equal((await (await p.ctx.fetch('/api/progreso')).json()).error,'Ese lote es tuyo.','El mercado va por /api/progreso');
  toca=()=>new Response('{"nota":"un anuncio"}',{status:200});assert.match(await (await p.ctx.fetch('/api/pregunta')).text(),/un anuncio/);
  toca=()=>new Response(null,{status:304});assert.equal((await p.ctx.fetch('/api/calendar')).status,304);
}

// 5. Lo respondido sin conexión se apunta y se manda al volver, con lo que ya tiene la web para subir días.
{
  const DAYS=[{id:'2026-12-28',questions:[{id:'a'}]},{id:'2026-12-29',questions:[{id:'b'},{id:'c'}]}],subidas=[];let red=false,jugador=0;
  const p=pagina({app:{...APP,conectada:false},DAYS,currentDay:DAYS[1],activeDay:DAYS[1],getGuesses:()=>[],playerId:()=>'yo',
    respuesta:()=>{if(!red)throw new TypeError('Load failed');return new Response('{}',{status:200})},
    syncPlayer:async()=>{jugador++;await p.ctx.fetch('/api/jugador',{method:'POST'})},
    uploadLocalDays:async hechos=>subidas.push(Object.keys(hechos)),loadDailyDistribution(){}});
  const busca=p.documento.querySelector;let partida=null;p.documento.querySelector=cuál=>cuál.startsWith('dialog[open]')?partida:busca(cuál);p.carga(PANTALLAS);
  assert.match(p.avisos[0],/Sin conexión\. El reto de hoy se puede jugar igual/);
  for(const question of ['b','c'])await assert.rejects(p.ctx.fetch('/api/answers',{method:'POST',body:JSON.stringify({player:'yo',question,guess:3})}),/Load failed/);
  assert.equal(p.storage['faraday:app:por-enviar'],'["2026-12-29"]','Un día se apunta una vez');
  p.documento.emite('faraday:red',{detail:{conectada:false}});red=true;p.ctx.FaradayApp.conectada=true;
  p.documento.emite('faraday:red',{detail:{conectada:true}});await vuelta();
  assert.match(p.avisos.at(-1),/Vuelve la corriente/);
  // En otra partida no se habla del reto: solo en la portada o dentro de él.
  partida=nodo();p.documento.emite('faraday:red',{detail:{conectada:false}});assert.equal(p.avisos.at(-1),'Sin conexión. Lo jugado está guardado.');
  partida=null;p.documento.emite('faraday:red',{detail:{conectada:true}});await vuelta();assert.equal(jugador,1,'La app arrancó sin red: antes hace falta la identidad');
  assert.deepEqual(subidas,[['2026-12-28']],'Solo se manda el día apuntado');assert.equal(p.storage['faraday:app:por-enviar'],undefined);
  // Un fallo del servidor también se apunta; una respuesta que rechaza, no.
  p.respuesta=async()=>new Response('{}',{status:503});await p.ctx.fetch('/api/answers',{method:'POST',body:'{"question":"a"}'});assert.equal(p.storage['faraday:app:por-enviar'],'["2026-12-28"]');
  p.documento.emite('faraday:cuenta',{detail:{available:false,account:null}});assert.equal(p.storage['faraday:app:por-enviar'],undefined,'Al salir de la cuenta no queda nada pendiente');
  p.respuesta=async()=>new Response('{}',{status:409});await p.ctx.fetch('/api/answers',{method:'POST',body:'{"question":"a"}'});assert.equal(p.storage['faraday:app:por-enviar'],undefined);
}

// 6. La oferta de seguir jugando y la de la pista: anuncio en la web, recarga en la app.
{
  const oferta=async(app,estado)=>{
    const slot={dataset:{continueSlot:'trends'},innerHTML:''},p=pagina({app,respuesta:()=>{if(!estado)throw new TypeError('Load failed');return Response.json(estado)}});
    p.documento.querySelectorAll=busca=>busca==='[data-continue-slot]'?[slot]:[];p.carga('dist/continuations.js');await vuelta();return {texto:slot.innerHTML,slot,p};
  };
  const primera={date:'2026-12-29',seconds:60,plus:false};
  const web=(await oferta(null,primera)).texto,movil=(await oferta(APP,primera)).texto;
  assert.match(web,/También puedes seguir gratis/);assert.match(web,/Ver anuncio de prueba · 60&nbsp;s y jugar otras tres gráficas/);assert.match(web,/Sin límite de anuncios/);assert.match(web,/Duración de prueba/);
  assert.match(movil,/Recargar 60&nbsp;s y jugar otras tres gráficas/);assert.doesNotMatch(movil,/anuncio|Plus|prueba|undefined/i);
  for(const estado of [{...primera,plus:true},{...primera,free:true},{...primera,id:'x'},{...primera,ready:true}]){
    assert.doesNotMatch((await oferta(APP,estado)).texto,/anuncio|Plus|prueba|undefined/i);assert.doesNotMatch((await oferta(null,estado)).texto,/recarga|undefined/i);
  }
  assert.match((await oferta(null,null)).texto,/Los anuncios para continuar no están disponibles ahora/);
  // Sin red se dice, y al volver se pregunta otra vez sin tocar nada.
  const corte=await oferta({...APP,conectada:false},null);assert.match(corte.texto,/hace falta conexión/);
  corte.p.respuesta=async()=>Response.json(primera);corte.p.documento.emite('faraday:red',{detail:{conectada:true}});await vuelta();assert.match(corte.slot.innerHTML,/Recargar 60/);

  const pista=app=>{const p=pagina({app,Ads:{SECONDS:15,simulated:!app,rewarded:async()=>false}}).carga('dist/pistas.js');p.ctx.Pistas.open({id:'q',answer:5,unit:'x'},()=>{});return p};
  assert.match(pista(null).creados[0].innerHTML,/Ver un anuncio.*De momento el anuncio es de prueba/s);
  const p=pista(APP);assert.match(p.creados[0].innerHTML,/Gratis: espera 15&nbsp;s/);assert.doesNotMatch(p.creados[0].innerHTML,/anuncio|prueba/i);
  p.creados[0].emite('click',clic('[data-hint-ad]'));await vuelta();assert.deepEqual(p.avisos,['Sin recarga completa no hay pista.']);
}

// 7. El pase: en la app solo está la pista gratuita, también para quien tenga Plus en la web.
{
  const hito=(id,track)=>({id,track,name:id,step:0,steps:5,goal:5,progress:5,done:true,locked:false,complete:false,text:'Juega 5 retos',reward:{coins:10,pp:20}});
  const premio=(state,amount)=>({kind:'coins',amount,state});
  const vista={season:{id:'t1',n:1,name:'Pioneros',days:33},account:true,plus:true,level:2,levels:2,into:0,step:120,earn:{day:30,daySet:10,week:90,weekSet:30},waiting:0,todo:3,ready:3,previous:null,
    missions:[{id:'m1',scope:'day',text:'Misión extra',goal:1,progress:1,done:true,claimed:false,locked:false,pp:30}],chains:[hito('constante','free'),{...hito('leyenda','plus'),reward:{pp:30}},{...hito('leyenda-dos','plus'),done:false,reward:{pp:30}}],
    track:[{level:1,free:premio('ready',20),plus:premio('ready',50)},{level:2,free:null,plus:premio('ready',80)}]};
  const pase=async(app,offer={},cambios={})=>{
    const p=pagina({app,Progress:{cloud:async()=>({...structuredClone(vista),...cambios}),redraw(){},look:()=>({body:'hombre'}),planOffer:()=>offer}}).carga('dist/pase.js');p.porId['profile-main']={contains:()=>true};
    await p.ctx.Pase.load(true);
    // Las tres vistas del pase, como si se tocaran sus pestañas.
    const ver=paseSub=>{p.documento.emite('click',{target:{closest:()=>({dataset:{paseSub}})}});return p.ctx.Pase.body()};
    return Object.assign(p.ctx.Pase,{hitos:ver('hitos'),premios:ver('premios')});
  };
  const movil=await pase(APP),web=await pase(null);
  assert.equal(movil.todo(),2,'Un hito y un premio: lo de Plus no se cuenta');assert.equal(web.todo(),6);
  assert.equal(movil.plusMissions(),'');assert.match(web.plusMissions(),/Misiones Plus/);
  // Plus da puntos, no faradios: ni «+0 ≈» ni huecos raros en sus misiones y sus hitos.
  assert.match(web.plusMissions(),/Recoger \+30 PP/);assert.doesNotMatch(web.plusMissions(),/≈|faradios|NaN|undefined/);
  assert.match(web.hitos,/mission-prize">\+30&nbsp;PP</);assert.doesNotMatch(web.hitos,/≈|NaN|undefined/);
  assert.doesNotMatch(movil.header()+movil.tabs()+movil.hitos+movil.premios,/Plus|suscripción|leyenda|undefined/);assert.match(web.header(),/Pase Plus activo/);
  assert.match(movil.header(),/Recoger 1 premio del pase/);assert.match(movil.hitos,/constante/);assert.match(movil.premios,/Nivel 1, gratis: 20 faradios\. Listo para recoger/);
  assert.match(web.hitos,/leyenda/);assert.match(web.premios,/Nivel 2, Plus: 80 faradios/);assert.match(web.premios,/👑 Plus/);
  // Sin Plus y con la venta cerrada: ni precio (aunque se sepa) ni botón de compra. Con la venta abierta, los dos. En las dos temporadas.
  for(const season of [vista.season,{id:'t2',n:2,name:'La feria del buen ojo',days:33}]){
    const step=season.id==='t2'?85:120;
    const avance=async into=>(await pase(null,{},{season,step,into,level:1})).header();
    assert.ok((await avance(17)).includes(`faltan ${step-17} para el nivel 2`));
    assert.match(await avance(step-1),/· falta 1 para el nivel 2/);
    const fin=(await pase(null,{},{season,step,into:step})).header();
    assert.match(fin,/¡Pase completado!/);assert.doesNotMatch(fin,/falta|para el nivel/);
    const cerrada=(await pase(null,{enabled:false,price:'1,99 €/mes'},{plus:false,season})).header(),abierta=(await pase(null,{enabled:true,price:'1,99 €/mes'},{plus:false,season})).header();
    assert.match(cerrada,/todavía no se puede contratar/);assert.doesNotMatch(cerrada,/€|data-subscribe|Desbloquear/);assert.match(abierta,/data-subscribe.*1,99 €/s);
  }
  // Lo ganado en temporadas acabadas: un aviso arriba con su botón, haya temporada o no. En la app cuenta solo lo gratis y no nombra Plus.
  const previous={names:['Pioneros'],pending:9,free:4},dos={...previous,names:['Pioneros','La feria']};
  for(const cambios of [{previous},{season:null,previous,todo:0,ready:0}]){
    const app=await pase(APP,{},cambios),pc=await pase(null,{},cambios);
    assert.match(app.header(),/«Pioneros» ha terminado\. Te quedan <b>4<\/b> premios por recoger.*Recoger todo/s);assert.doesNotMatch(app.header(),/Plus/);assert.match(pc.header(),/<b>9<\/b> premios/);
    assert.equal(pc.header().split('data-pase-old').length,2);assert.equal(app.todo(),(cambios.season===null?0:2)+4);
    assert.doesNotMatch((await pase(APP,{},{...cambios,previous:{...previous,free:0}})).header(),/data-pase-old/,'Si solo queda lo de Plus, en la app no sale');
  }
  assert.match((await pase(null,{},{previous:dos})).header(),/De las temporadas anteriores te quedan/);
  assert.match((await pase(null,{},{previous:{...previous,pending:1}})).header(),/Te queda <b>1<\/b> premio por recoger/);
  assert.doesNotMatch(web.header()+movil.header(),/data-pase-old/);assert.equal((await pase(null,{},{season:null})).header(),'');
  const sinRed=pagina({app:{...APP,conectada:false}}).carga('dist/pase.js').ctx.Pase;assert.match(sinRed.header(),/Sin conexión\. Tu pase vuelve/);
}

// 7 bis. Un gesto del pase vale para los dos cuerpos: se ve al jugador haciéndolo, en la celda y en la ventana de recogida.
{
  const gesto={kind:'item',id:'emote:cocos',keys:['emote:cocos'],repeat:140,state:'ready'},figura=/gesture%22%3A%22cocos/;
  for(const body of ['hombre','mujer']){
    const vista={season:{id:'t2',n:2,name:'Feria',days:9},account:true,plus:false,level:1,levels:1,into:0,step:120,earn:{},waiting:0,todo:0,ready:1,missions:[],chains:[],track:[{level:1,free:gesto,plus:null}]};
    const p=pagina({app:null,Progress:{cloud:async()=>structuredClone(vista),redraw(){},look:()=>({body}),planOffer:()=>({}),serverCoins(){},syncItems(){},
      ask:async()=>({coins:0,rewards:[{...gesto,level:1,track:'free'}],pass:vista})}}).carga('dist/avatar.js','dist/pase.js');p.porId['profile-main']={contains:()=>true};
    const pulsa=dataset=>p.documento.emite('click',{target:{closest:()=>({dataset})}});
    await p.ctx.Pase.load(true);await pulsa({paseSub:'premios'});const celda=p.ctx.Pase.body();
    assert.match(celda,figura);assert.match(celda,/<small>Gesto<\/small>/);assert.match(celda,new RegExp('body%22%3A%22'+body));
    await pulsa({paseLevel:'1',track:'free'});await vuelta();
    const ventana=p.creados.find(uno=>uno.className==='pase-reveal');assert.match(ventana.innerHTML,figura);assert.match(ventana.innerHTML,/Ritmo de coco/);
  }
}

// 7 ter. Recoger manda la temporada que se está viendo. Si entre medias ha cambiado, lo dice y enseña la nueva, sin dar nada por recogido.
{
  const vista=(id,state,previous)=>({season:{id,n:1,name:id,days:0},account:true,plus:false,level:1,levels:2,into:0,step:85,earn:{},waiting:0,todo:0,ready:state==='ready'?1:0,missions:[],chains:[],previous,track:[{level:1,free:{kind:'coins',amount:30,state},plus:null},{level:2,free:null,plus:null}]});
  for(const boton of [{paseLevel:'1',track:'free'},{paseAll:''}])for(const corte of [false,true]){
    let ahora=vista('t1','ready'),pedido;
    const p=pagina({app:null,Progress:{cloud:async()=>structuredClone(ahora),redraw(){},look:()=>({body:'hombre'}),planOffer:()=>({}),serverCoins(){throw Error('No se ha cobrado nada')},
      ask:async(_,body,fail,notYet,other,cut)=>{pedido=body;ahora=vista('t2','claimed',{names:['t1'],pending:1,free:1});return corte?cut():other()}}}).carga('dist/pase.js');p.porId['profile-main']={contains:()=>true};
    await p.ctx.Pase.load(true);await p.documento.emite('click',{target:{closest:()=>({dataset:boton})}});await vuelta();
    assert.equal(pedido.season,'t1');assert.deepEqual(p.avisos,['La temporada ha cambiado. Lo que te quedaba por recoger está arriba.']);assert.match(p.ctx.Pase.header(),/«t1» ha terminado/);
  }
}

// 7 quater. «Recoger todo» en la app pide solo la pista gratis, también en la temporada en marcha; en la web, las dos.
for(const [app,pista] of [[APP,'free'],[null,undefined]]){
  let pedido;const ahora={season:{id:'t1',n:1,name:'t1',days:0},account:true,plus:true,level:1,levels:1,into:0,step:85,earn:{},waiting:0,todo:0,ready:2,missions:[],chains:[],track:[{level:1,free:{kind:'coins',amount:30,state:'ready'},plus:{kind:'coins',amount:30,state:'ready'}}]};
  const p=pagina({app:app&&{...app,plus:false},Progress:{cloud:async()=>structuredClone(ahora),redraw(){},look:()=>({body:'hombre'}),planOffer:()=>({}),ask:async(_,body)=>{pedido=body;return null}}}).carga('dist/pase.js');p.porId['profile-main']={contains:()=>true};
  await p.ctx.Pase.load(true);await p.documento.emite('click',{target:{closest:()=>({dataset:{paseAll:''}})}});await vuelta();
  assert.deepEqual([pedido.all,pedido.season,pedido.track],[true,'t1',pista]);
}

// 8. «Continuar con Apple» (dist/auth.js): en la app abre la hoja del iPhone; en la web, el botón sigue siendo un enlace.
{
  const FALLO='No se ha podido entrar con Apple. Prueba con tu correo.';
  function cuenta({app=true,encendido=true,hoja=async()=>({estado:'dentro',token:'t',codigo:'c'}),servidor={},search=''}={}){
    const pedidos=[],hojas=[],irse=[],enlace=nodo(),conApple=encendido;Object.assign(enlace,{dataset:{provider:'apple'}});let hechas=0;
    const p=pagina({app:app&&{...APP,entrar:conApple?['email','apple']:['email'],apple:valor=>{hojas.push(valor);return hoja()}},currentAccount:null,playerId:()=>'yo',syncPlayer:async()=>{hechas++},leaveAccount(){},wipeDevice:(...datos)=>irse.push(datos),
      location:{search,pathname:'/',hash:''},history:{replaceState(){}},URLSearchParams,setTimeout:(hacer,ms)=>setTimeout(hacer,Math.min(ms,5)),
      respuesta:async(ruta,{body})=>{const cual=ruta.split('/').at(-1);pedidos.push([cual,JSON.parse(body)]);const dicho=servidor[cual];if(dicho instanceof Error)throw dicho;
        return Response.json(...(dicho||[cual==='estado'?{providers:{email:true,...(conApple&&{apple:true})}}:cual==='apple-inicio'?{nonce:'v'+pedidos.length}:{account:{email:'ana@correo.test'}}]))}});
    for(const uno of ['auth-dialog','auth-message','home-account','menu-account-label','menu-account-hint','auth-title','auth-email','auth-email-form','auth-code','auth-code-form','auth-providers','auth-or','auth-apple-note','auth-back','auth-resend','auth-logout','auth-close','auth-erase-now','auth-erase-back','auth-erased-ok',
      'auth-erase-list','auth-erase-plan','auth-erase-what','auth-erase-retry','auth-erase-title','auth-erase-kept',...['start','code','account','borrar','borrada'].map(uno=>'auth-step-'+uno)])p.porId[uno]=nodo();
    for(const uno of Object.values(p.porId)){uno.classList.toggle=()=>{};uno.replaceChildren=()=>{}}
    p.porId['auth-apple']=enlace;p.documento.querySelectorAll=busca=>busca==='.auth-provider'?[enlace]:[];p.carga('dist/auth.js');
    const id=uno=>p.porId[uno];return Object.assign(p,{pedidos,hojas,irse,id,enlace,hechas:()=>hechas,dice:()=>id('auth-message').textContent,async abre(){p.ctx.Auth.open();await vuelta()},toca:()=>enlace.emite('click',{})});
  }
  const intentos=p=>p.pedidos.map(([cual])=>cual).filter(cual=>cual!=='estado');
  // Apagado: ni botón, ni nota, ni «o con tu correo».
  let p=cuenta({encendido:false});await p.abre();assert.deepEqual(['auth-providers','auth-or','auth-apple-note'].map(uno=>p.id(uno).hidden),[true,true,true]);assert.equal(p.enlace.hidden,true);
  // Encendido: entra con lo que da la hoja, como con un código correcto.
  p=cuenta();await p.abre();assert.deepEqual(['auth-providers','auth-or','auth-apple-note'].map(uno=>p.id(uno).hidden),[false,false,false]);
  await p.toca();assert.deepEqual(p.hojas,['v2']);assert.deepEqual(JSON.parse(JSON.stringify(p.pedidos.at(-1))),['apple-app',{token:'t',code:'c',player:'yo'}]);assert.equal(p.hechas(),1);assert.equal(p.id('auth-dialog').open,false);assert.deepEqual(p.avisos,['Sesión iniciada.']);
  // Dos toques seguidos: una sola hoja.
  let cierra;p=cuenta({hoja:()=>new Promise(listo=>{cierra=listo})});await p.abre();const primero=p.toca();await vuelta();await p.toca();assert.equal(p.hojas.length,1);
  // Cancelar no enseña nada, y el siguiente intento pide otro valor.
  cierra({estado:'cancelada'});await primero;assert.equal(p.dice(),'');assert.deepEqual(intentos(p),['apple-inicio']);assert.equal(p.id('auth-dialog').open,true);
  const segundo=p.toca();await vuelta();cierra({estado:'cancelada'});await segundo;assert.equal(new Set(p.hojas).size,2);
  // Lo que falla se dice, y se puede volver a intentar.
  p=cuenta({hoja:async()=>{throw Error('APPLE_1000')}});await p.abre();await p.toca();assert.equal(p.dice(),FALLO);await p.toca();assert.equal(p.hojas.length,2);
  p=cuenta({servidor:{'apple-app':[{error:'No hemos podido entrar con Apple. Vuelve a intentarlo.'},{status:401}]}});await p.abre();await p.toca();assert.match(p.dice(),/Vuelve a intentarlo/);assert.equal(p.hechas(),0);assert.equal(p.id('auth-dialog').open,true);
  p=cuenta({servidor:{'apple-inicio':[{},{status:503}]}});await p.abre();await p.toca();assert.equal(p.dice(),FALLO);assert.equal(p.hojas.length,0);
  p=cuenta({servidor:{'apple-app':new TypeError('Load failed')}});await p.abre();await p.toca();assert.match(p.dice(),/corriente/);
  // En la web, tocarlo no lo atiende nadie: es un enlace.
  p=cuenta({app:false});await p.abre();assert.equal(p.id('auth-apple-note').hidden,false);await p.toca();assert.deepEqual(intentos(p),[]);
  // Cuenta borrada sin poder retirar el permiso: se explica en pantalla y no en un aviso que se va.
  for(const [dicho,motivo] of [[{player:'n',apple:true},'apple'],[{player:'n'},'ok']]){p=cuenta({servidor:{borrar:[dicho]}});await p.id('auth-erase-now').emite('click',{});assert.deepEqual(p.irse,[['n',motivo]])}
  p=cuenta({search:'?borrada=apple'});await vuelta();assert.equal(p.id('auth-step-borrada').hidden,false);assert.equal(p.id('auth-dialog').open,true);assert.deepEqual(p.avisos,[]);await p.id('auth-erased-ok').emite('click',{});assert.equal(p.id('auth-dialog').open,false);
}

// 9. La hoja de estilos respeta «reducir movimiento».
assert.match(leer(PANTALLAS),/@media\(prefers-reduced-motion:reduce\)\{\.recarga/);
console.log('pantallas de la app: recarga 15/60 s, avisos sin anuncios, respuestas sin conexión y pase sin Plus correctos');
