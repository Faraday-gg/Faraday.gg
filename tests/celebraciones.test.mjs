import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=file=>fs.readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),sources=['avatar.js','celebrations.js'].map(read);
function page(saved){
  const context={CasiCasi:{LIMIT:1.1}};context.window=context;vm.createContext(context);for(const source of sources)vm.runInContext(source,context);
  return {Avatar:context.Avatar,rules:context.Celebrations,settings:context.Celebrations.normalize(saved)};
}
const {rules:C,settings,Avatar}=page();
for(const [factor,id] of [[1,'clavada'],[1.099,'clavada'],[1.1,'acierto'],[1.9,'cerca'],[5,'lejos'],[10,'fallo'],[20,'desastre'],[100,'ko'],[Infinity,'ko'],[NaN,'ko']])assert.equal(C.tierOf(factor).id,id);
for(const [score,id] of [[1000,'clavada'],[950,'clavada'],[949,'acierto'],[800,'acierto'],[799,'cerca'],[600,'cerca'],[350,'lejos'],[349,'fallo'],[0,'fallo']])assert.equal(C.trendTier(score).id,id);
// El ejemplo que se lee en «Celebraciones» («Es 100 y dices 300») cae en el resultado que explica.
const examples=C.CUES.filter(cue=>/^Es 100 y dices /.test(cue.when));assert.equal(examples.length,6);
for(const cue of examples){const said=Number(cue.when.slice(15).replaceAll('.',''));assert.equal(C.tierOf(Math.max(said/100,100/said)).id,cue.id,cue.when)}
assert.equal(C.reaction(settings,'daily','ko').clip,'desmayo');
assert.equal(C.reaction(settings,'trends','cerca').clip,'puno','Conserva el gesto original de Traza');
assert.equal(C.reaction(settings,'ascension','cerca').clip,'puno','Una respuesta rara de Ascensión tiene celebración positiva');
assert.equal(C.reaction(settings,'ascension','fallo').clip,'saludo','Una respuesta conocida sigue siendo válida');

settings.all.clavada='robot';settings.archive.clavada='dab';settings.ranked.clavada='default';
assert.equal(C.reaction(settings,'daily','clavada').clip,'robot');
assert.equal(C.reaction(settings,'duel3','clavada').clip,'robot');
assert.equal(C.reaction(settings,'ascension','clavada').clip,'robot','Ascensión hereda el emote general');
settings.ascension.clavada='dab';
assert.equal(C.reaction(settings,'ascension','clavada').clip,'dab','Ascensión permite elegir un emote propio');
assert.equal(C.reaction(settings,'archive','clavada').clip,'dab');
assert.equal(C.reaction(settings,'ranked','clavada').clip,'clavada','Un modo puede recuperar el original aunque haya selección general');
settings.daily.ko='disco';
assert.equal(C.reaction(settings,'daily','ko').then,'cheer','Un baile elegido para un fallo no acaba tumbado');
assert.equal(C.reaction(settings,'daily','ko').repeat,'disco');
assert.equal(C.reaction(settings,'daily','ko',{animate:false}).clip,undefined,'Repasar un resultado no repite el baile');
assert.equal(C.reaction(settings,'daily','ko',{animate:false}).repeat,'');
assert.equal(C.reaction(settings,'daily','ko',{animate:false}).quiet,true,'El repaso no sortea otros bailes después');
settings.duel.defeat='none';assert.equal(C.reaction(settings,'duel','defeat').mood,'still');
settings.all.reward='desmayo';assert.equal(C.reaction(settings,'all','reward').repeat,'','El desmayo no se repite');

const again=page(JSON.parse(JSON.stringify(settings)));
assert.equal(again.rules.reaction(again.settings,'archive','clavada').clip,'dab','Persiste al recargar o recuperar la cuenta');
const invalid=C.normalize({all:{clavada:'<script>',acierto:{},ko:'desmayo',unknown:'robot'},unknown:{clavada:'robot'},daily:null});
assert.equal(invalid.all.ko,'desmayo');assert.equal(Object.keys(invalid.all).length,1);assert.equal(invalid.unknown,undefined);
assert.equal(C.reaction(invalid,'daily','clavada').clip,'clavada');
assert.equal(C.loadout(settings,'daily').clavada,'robot');

// Categorías «Celebraciones» y «Emotes» del armario: momentos de cada modo, catálogo de emotes y rueda de favoritos.
// Los gestos se dibujan en avatar3d.js o en los dos archivos de la ampliación del armario.
const skeleton=['avatar3d.js','armario/celebraciones.js','armario/emotes.js'].map(read).join('\n'),ids=list=>Array.from(list,item=>item.id).join(',');
assert.equal(ids(C.cuesOf('all')),ids(C.CUES),'La selección general tiene todos los momentos');
assert.equal(ids(C.cuesOf('daily')),ids(C.TIERS));assert.equal(ids(C.cuesOf('archive')),ids(C.TIERS));
for(const mode of ['duel','duel3','ranked'])assert.equal(ids(C.cuesOf(mode)),ids(C.TIERS)+',victory,draw,defeat','Los duelos añaden su final');
assert.equal(ids(C.cuesOf('trends')),'clavada,acierto,cerca,lejos,fallo');
assert.equal(ids(C.cuesOf('ascension')),'clavada,acierto,cerca,lejos,fallo,ko');
for(const cue of C.CUES)assert.ok(Array.from(C.GROUPS).some(([,,list])=>list.includes(cue.id)),'Cada momento está en un grupo');
assert.equal(new Set(Array.from(C.EMOTES,item=>item.id)).size,C.EMOTES.length,'No hay emotes repetidos');
for(const cue of [...C.TIERS,...C.CUES])if(cue.when)assert.ok(!/×/.test(cue.when),'Cuándo pasa, en lenguaje llano');
for(const item of C.EMOTES){
  assert.match(skeleton,new RegExp('\\b'+item.id+"'?:(\\{d:|clip\\()"),'Cada emote existe en el esqueleto');
  assert.ok(Array.from(C.KINDS).some(([id])=>id===item.kind)&&item.icon&&item.name&&item.label,'Cada emote tiene tipo, icono y nombre');
  assert.ok(['cheer','sad','meh','ko',''].includes(item.rest),'Cada emote dice cómo se queda el avatar');
}
assert.equal(new Set(Array.from(C.EMOTES,item=>item.icon)).size,C.EMOTES.length,'Cada emote tiene su propio icono');
// Los gestos se consiguen (decisiones 0147 y 0149) y gratis solo hay tres, pero el avatar reacciona igual para todos: el gesto
// original de cada momento sale se tenga o no. La rueda de quien no ha elegido ni conseguido nada son los tres gratis.
const free=id=>{const item=Avatar.find('emote',id);return !!item&&!item.price&&!Avatar.earned(item)};
assert.equal(Array.from(C.EMOTES).filter(item=>free(item.id)).map(item=>item.id).sort().join(),'encoger,salto,saludo');
for(const [mode] of C.MODES)for(const {id} of C.cuesOf(mode)){
  const bare=C.reaction(C.allowed(C.normalize(),()=>false),mode,id);assert.deepEqual({...bare},{...C.reaction(C.normalize(),mode,id)});assert.ok(bare.clip,'Sin tener nada, «'+id+'» sigue haciendo su gesto');
}
for(const {id} of C.wheel())assert.ok(free(id),'La rueda de serie es gratis: '+id);
assert.ok(Array.from(C.EMOTES).filter(item=>item.price>0).length>=7&&!Avatar.SLOTS.some(([slot])=>slot==='emote'),'Hay gestos de pago y no se llevan puestos');
assert.equal(Avatar.wear({top:'cam-blanca'},'emote','robot').emote,undefined);
// Sin favoritos, la rueda son los de serie y detrás los que se hayan conseguido, sin repetir y como mucho diez.
assert.equal(ids(C.wheel()),'saludo,salto,encoger');assert.equal(ids(C.wheel(['<script>'])),ids(C.wheel([])));
assert.equal(ids(C.wheel([],['robot','saludo'])),ids(C.wheel())+',robot');assert.equal(C.wheel([],Array.from(C.EMOTES,item=>item.id)).length,10);assert.equal(ids(C.wheel(['dab'],['robot'])),'dab');
// Los favoritos: solo emotes del catálogo, sin repetir, en su orden y como mucho WHEEL_MAX.
assert.equal(C.favorites(['robot','robot','<script>',7,null,'dab']).join(),'robot,dab');
assert.equal(C.favorites('robot').length,0);assert.equal(C.favorites().length,0);
assert.equal(C.WHEEL_MAX,10);assert.equal(C.favorites(Array.from(C.EMOTES,item=>item.id)).length,10);
assert.equal(JSON.stringify(C.wheel(['dab','hombros','saludo'])),JSON.stringify([{id:'dab',name:'Dab',icon:'😎'},{id:'hombros',name:'Ni idea',icon:'🤷'},{id:'saludo',name:'Saludar',icon:'👋'}]));
// «En uso» (no se funde): solo los gestos que el jugador ha puesto. Los originales salen igual aunque se reciclen (0149).
assert.equal(Object.keys(C.used(C.normalize())).length,0,'Los originales no bloquean la fundición');
const custom=C.used(C.normalize({all:{clavada:'robot'},duel:{defeat:'none',victory:'giro'},ascension:{clavada:'default'}}));
assert.ok(custom.robot>0&&custom.giro>0,'Un gesto elegido está en uso');assert.equal(custom.clavada,undefined);assert.equal(custom.none,undefined);assert.equal(custom.default,undefined);

// Tener o no tener: sin el gesto vuelve el original del juego, sin tocar lo guardado.
{
  const saved=C.normalize({all:{clavada:'robot',victory:'encoger'},duel:{clavada:'dab',defeat:'none'},emotes:{}}),has=item=>!item.price;
  const safe=C.allowed(saved,has);
  assert.equal(C.reaction(safe,'daily','clavada').clip,'clavada','Sin el gesto, vuelve el del juego');
  assert.equal(C.reaction(safe,'duel','clavada').clip,'clavada');assert.equal(C.reaction(safe,'duel','victory').clip,'encoger','Los gratis siguen');
  assert.equal(C.reaction(safe,'duel','defeat').mood,'still','«Sin gesto» sigue');
  assert.equal(C.loadout(safe,'duel').clavada,'default','A los duelos no viaja un gesto que no se tiene');
  assert.equal(saved.all.clavada,'robot','Lo guardado no cambia: si lo consigue, vuelve');
  assert.equal(C.loadout(C.allowed(saved,()=>true),'duel').clavada,'dab');
}
// Gestos conservados (state.kept): los de pago que ya usaba quien viene de antes, menos los comprados; nunca los nuevos.
{
  const list=value=>Array.from(value).join();
  assert.equal(list(C.kept({celebrations:{all:{clavada:'robot',acierto:'giro'},daily:{ko:'disco'}},emotes:['dab','robot','saludo']})),'emote:robot,emote:disco,emote:dab');
  assert.equal(list(C.kept({celebrations:{all:{clavada:'robot'}},emotes:['dab'],owned:['emote:robot']})),'emote:dab','Lo comprado no se conserva aparte: se puede fundir');
  assert.equal(list(C.kept({})),'');assert.equal(list(C.kept({celebrations:'x',emotes:7,owned:null})),'');
  const later=Array.from(C.EMOTES).find(item=>item.wide&&item.price>0);
  if(later)assert.equal(list(C.kept({emotes:[later.id,'robot']})),'emote:robot','Un gesto que nunca fue gratis no se regala');
  assert.equal(list(C.keepOnly(['emote:robot','emote:robot','emote:giro','emote:salto','top:cam-blanca',null,7,...(later?['emote:'+later.id]:[])])),'emote:robot,emote:giro');
  assert.equal(list(C.keepOnly()),'');
}
// Lo básico (state.keptBasics, decisión 0149): lo que llevaba puesto en los dos cuerpos y los gestos que tenía elegidos.
{
  const list=value=>Array.from(value).sort().join(),of=keys=>[...keys].sort().join();
  const man={body:'hombre',top:'cam-negra',bottom:'corto-negro',shoes:'chanclas-pisci',hair:'tazon',face:'serio',glasses:'cine',neck:'vaquero',extra:'lapiz',outfit:'peto-huerta',hairColor:'caoba',skin:'pecas',hat:''};
  const woman={body:'mujer',bottom:'mj-mallas-negras',hair:'mj-bob',face:'mj-risa',skin:'nata',hairColor:'cobrizo'};
  const saved={look:man,closet:{mujer:woman,hombre:{body:'hombre',hair:'cortina'}},celebrations:{all:{clavada:'clavada',victory:'salto'},daily:{ko:'robot'}},emotes:['puno','saludo']};
  assert.equal(list(C.keptBasics(saved)),of(['bottom:corto-negro','shoes:chanclas-pisci','hair:tazon','face:serio','glasses:cine','neck:vaquero','extra:lapiz','outfit:peto-huerta',
    'hairColor:caoba','skin:pecas','bottom:mj-mallas-negras','hair:mj-bob','face:mj-risa','emote:clavada','emote:puno']),'Del otro cuerpo, ni la piel ni el color de pelo; lo gratis y lo de la 0147 no van aquí');
  assert.equal(list(C.keptBasics({look:man,owned:['hair:tazon','face:serio']})).includes('tazon'),false,'Lo que ya es suyo no se conserva aparte');
  assert.equal(list(C.keptBasics({})),'');assert.equal(list(C.keptBasics({look:Avatar.defaults('mujer')})),'');assert.equal(list(C.keptBasics({look:'x',closet:7,emotes:'y'})),'');
  // Como mucho tres piezas por hueco y cuerpo (las primeras), y los gestos sin tope. Lo que nunca fue gratis no vale, tampoco
  // con acabado.
  const some=['hair:tazon','hair:cortina','hair:mj-bob','hairColor:caoba','hair:raya-lado','hair:ola-lado','hairColor:cobrizo','hairColor:rubio-ceniza','hairColor:castano-claro','emote:giro','emote:puno'];
  assert.equal(list(C.keepOnly(some)),of(['hair:tazon','hair:cortina','hair:raya-lado','hair:mj-bob','hairColor:caoba','hairColor:cobrizo','hairColor:rubio-ceniza','emote:giro','emote:puno']));
  assert.equal(list(C.keepOnly(['bottom:cargo-oliva','bottom:ancho-vaquero--or','skin:miel','top:cam-negra-logo','__proto__','constructor:x'])),'');
  const everything=Array.from(Avatar.CATALOG,item=>item.slot+':'+item.id),most=C.keepOnly(everything);
  const places=new Map();for(const item of Array.from(Avatar.CATALOG))if(item.freeUntil&&item.slot!=='emote'){const place=item.slot+':'+(item.for||'');places.set(place,(places.get(place)||0)+1)}
  assert.equal(most.length,[...places.values()].reduce((sum,n)=>sum+Math.min(3,n),0)+20,'Declarándolo todo: tres por hueco y cuerpo, y los 20 gestos');
}
// progress.js lo aplica en todos los sitios: lo que se enseña, lo que viaja a los duelos, la rueda y la fundición.
{
  const progress=read('progress.js');
  assert.match(progress,/state\.kept\.includes\(/);
  assert.match(progress,/mine=\(\)=>Celebrations\.allowed\(state\.celebrations,owns\)/);
  assert.match(progress,/Celebrations\.reaction\(mine\(\),/);assert.match(progress,/Celebrations\.loadout\(mine\(\),/);assert.match(progress,/Celebrations\.used\(mine\(\)\)/);
  assert.match(progress,/Celebrations\.kept\(/);assert.match(progress,/Celebrations\.keepOnly\(/);
  assert.doesNotMatch(progress,/Celebrations\.(reaction|loadout|used)\(state\.celebrations/);
}
// Lo básico entre dispositivos (decisión 0149), ejecutando progress.js de verdad. Cada «carga» es una pestaña nueva sobre el
// almacenamiento de un dispositivo, con la pantalla y la red simuladas; el reloj es común y siempre avanza.
{
  const engine=['avatar.js','casi.js','chests.js','celebrations.js','medals.js','stats.js','progress.js'].map(read);
  const hook='window.Progress={',probe='window.Probe={attach,owns:key=>{const [slot,id]=key.split(":");return !!owns(Avatar.find(slot,id))},state:()=>state};'+hook;
  assert.equal(engine.at(-1).split(hook).length,2);engine[engine.length-1]=engine.at(-1).replace(hook,()=>probe);
  // Un elemento de pantalla que vale para todo: cualquier propiedad es otro y cualquier llamada devuelve otro.
  const node=()=>{const own=new Map();return new Proxy(function(){},{
    get:(_,key)=>key===Symbol.toPrimitive?()=>'':key===Symbol.iterator?function*(){}:key==='then'?undefined:key==='length'?0:own.has(key)?own.get(key):own.set(key,node()).get(key),
    set:(_,key,value)=>{own.set(key,value);return true},apply:()=>node()})};
  let clock=Date.parse('2026-12-26T12:00:00Z');
  const account=()=>({state:null,coins:0,items:[]}),told=[];
  async function load(storage,server,owner='p1'){
    const shell=node();shell.hidden=true;
    const context={console,URLSearchParams,playerReady:Promise.resolve(),playerId:()=>owner,location:{search:'',pathname:'/'},history:node(),ChestOpen:node(),showToast(text){told.push(text)},
      localStorage:{getItem:key=>storage.has(key)?storage.get(key):null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
      document:Object.assign(node(),{hidden:false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},dispatchEvent(){}}),
      $:selector=>selector==='#profile-shell'?shell:selector==='#auth-dialog'?null:node(),CustomEvent:class{},setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,
      requestAnimationFrame:()=>0,matchMedia:()=>({matches:true,addEventListener(){}}),IntersectionObserver:class{observe(){}disconnect(){}},AbortSignal:{timeout:()=>undefined},
      fetch:async(_,{body})=>{
        const {action,state,delta}=JSON.parse(body),copy=value=>JSON.parse(JSON.stringify(value));let answer={};
        if(action==='leer')answer={state:copy(server.state),coins:server.state?server.coins:null};
        if(action==='guardar'){server.state=state;server.coins+=delta;answer={coins:server.coins,...(server.saved?{saved:server.saved}:{})}}
        if(action==='inventario')answer={items:server.items.map(item=>item.item?item:{item}),collectibles:[]};
        return {ok:true,json:async()=>answer};
      }};
    context.window=context;context.addEventListener=()=>{};vm.createContext(context);context.clock=()=>++clock;vm.runInContext('Date.now=clock',context);
    for(const source of engine)vm.runInContext(source,context);
    const {Probe,Progress}=context;
    return {
      kept:()=>Array.from(Probe.state().keptBasics).sort(),owns:Probe.owns,look:()=>({...Progress.look()}),
      async connect(){await Probe.attach();for(let i=0;i<5;i++)await new Promise(setImmediate);return this}
    };
  }
  const KEY='casi-casi:progreso',LINK=KEY+':cuenta';
  // Un dispositivo que ya jugaba antes del cambio: su progreso no trae la lista. owner = la cuenta que ya tenía enlazada.
  const veteran=(look,{owner='p1',closet={}}={})=>{
    const storage=new Map([[KEY,JSON.stringify({v:1,coins:0,welcome:true,cofres:true,owned:[],look:{...Avatar.DEFAULT,...look},closet,savedAt:1})]]);
    if(owner)storage.set(LINK,JSON.stringify({owner,acked:0}));
    return storage;
  };
  const edit=(storage,change)=>{const state=JSON.parse(storage.get(KEY));change(state);storage.set(KEY,JSON.stringify(state))};

  // Dos dispositivos con piezas distintas en el mismo hueco: los dos conservan la suya.
  {
    const server=account(),computer=veteran({hair:'tazon'}),phone=veteran({hair:'cortina'},{closet:{mujer:{body:'mujer',hair:'mj-bob'}}});
    let pc=await(await load(computer,server)).connect();
    assert.deepEqual(pc.kept(),['hair:tazon']);
    let mobile=await(await load(phone,server)).connect();
    assert.deepEqual(mobile.kept(),['hair:cortina','hair:mj-bob','hair:tazon']);
    assert.equal(mobile.look().hair,'cortina','El móvil no pierde lo que lleva puesto');assert.ok(mobile.owns('hair:tazon'));
    pc=await(await load(computer,server)).connect();
    assert.equal(pc.look().hair,'cortina','Sin haber cambiado nada aquí, se ve lo último de la cuenta (0155)');assert.ok(pc.owns('hair:tazon')&&pc.owns('hair:cortina'));assert.deepEqual(pc.kept(),mobile.kept());
    assert.deepEqual(Array.from(server.state.keptBasics).sort(),mobile.kept(),'La cuenta se queda con la unión');
    // Aunque mande la cuenta (su progreso es más nuevo), lo del dispositivo sigue siendo suyo.
    server.state={...server.state,keptBasics:['hair:cortina'],look:{...server.state.look,hair:'cortina'},savedAt:clock+1e9};
    pc=await(await load(computer,server)).connect();
    assert.equal(pc.look().hair,'cortina','Se ve el aspecto de la cuenta, entero');assert.ok(pc.owns('hair:tazon'));
  }
  // Un jugador nuevo no conserva nada: ni al crear la cuenta ni al entrar desde otro dispositivo, aunque haya comprado.
  {
    const server=account(),first=new Map();
    let one=await load(first,server);assert.deepEqual(one.kept(),[]);
    await one.connect();assert.deepEqual(one.kept(),[]);assert.deepEqual(Array.from(server.state.keptBasics),[]);
    server.items=['hair:tazon'];server.state.owned=['hair:tazon'];server.state.look.hair='tazon';
    const other=await(await load(new Map(),server)).connect();
    assert.deepEqual(other.kept(),[],'Lo comprado no se conserva aparte: se puede fundir');assert.equal(other.look().hair,'tazon');
  }
  // Una pestaña que ya estaba abierta borra la lista al guardar: la carga siguiente la calcula con lo que se lleve puesto.
  {
    const server=account(),storage=veteran({hair:'tazon'});
    await(await load(storage,server)).connect();
    edit(storage,state=>{delete state.keptBasics;state.look.hair='cortina';state.savedAt=clock+1});delete server.state.keptBasics;
    const again=await(await load(storage,server)).connect();
    assert.deepEqual(again.kept(),['hair:cortina']);assert.equal(again.look().hair,'cortina');assert.ok(!again.owns('hair:tazon'),'Se acepta (0149)');
    assert.deepEqual(Array.from(server.state.keptBasics),['hair:cortina']);
    delete server.state.keptBasics;
    const fresh=await(await load(new Map(),server)).connect();
    assert.deepEqual(fresh.kept(),['hair:cortina'],'Otro dispositivo también la calcula si la cuenta no la trae');
  }
  // El tope es de tres por hueco y cuerpo, y nunca quita la que se lleva puesta.
  {
    const {keptItems}=await import('../lib/catalogo.mjs'),server=account();
    for(const hair of ['tazon','cortina','raya-lado','ola-lado']){
      const device=await(await load(veteran({hair}),server)).connect();
      assert.equal(device.look().hair,hair);assert.ok(device.owns('hair:'+hair),'La suya entra siempre');assert.ok(device.kept().length<=3);
    }
    assert.equal(server.state.keptBasics.length,3);assert.ok(server.state.keptBasics.includes('hair:ola-lado'));
    assert.equal(keptItems(server.state).length,3);
    assert.equal(keptItems({keptBasics:['hair:tazon','hair:cortina','hair:raya-lado','hair:ola-lado']}).join(),'hair:tazon,hair:cortina,hair:raya-lado','El servidor pone el mismo tope');
    // Con la cuenta llena y mandando ella: primero la de este dispositivo y la que queda puesta, después las de la cuenta.
    const storage=veteran({hair:'patillas'});
    server.state={...server.state,keptBasics:['hair:tazon','hair:cortina','hair:raya-lado'],look:{...server.state.look,hair:'raya-lado'},savedAt:clock+1e9};
    const device=await(await load(storage,server)).connect();
    assert.deepEqual(device.kept(),['hair:patillas','hair:raya-lado','hair:tazon']);assert.equal(device.look().hair,'raya-lado');
  }
  // Al entrar en otra cuenta no se arrastra lo del navegador.
  {
    const server=account();await(await load(veteran({hair:'cortina'},{owner:'p2'}),server,'p2')).connect();
    const device=await(await load(veteran({hair:'tazon'}),server,'p2')).connect();
    assert.deepEqual(device.kept(),['hair:cortina']);assert.equal(device.look().hair,'cortina');
  }
  // El apodo, el historial de duelos y la ropa van con la cuenta, y abrir el juego en otro dispositivo no los pisa (decisión 0154).
  {
    const NICK='casi-casi:duelo:perfil',DUELS='casi-casi:duelo:progreso',read=(storage,key)=>JSON.parse(storage.get(key)??'null'),duels=wins=>JSON.stringify({wins,losses:1,draws:0,streak:0,best:wins});
    const server=account(),computer=new Map([[NICK,'{"name":"Berta"}'],[DUELS,duels(2)]]),phone=new Map([[NICK,'{"name":"Jugador 512"}']]);
    server.saved={coins:260,level:2,pieces:3,out:{coins:1,pieces:2}};await(await load(computer,server)).connect();delete server.saved;
    assert.equal(server.state.nick,'Berta');assert.equal(server.state.duelo.wins,2);
    assert.equal(told.at(-1),'Guardado en tu cuenta: 260 faradios, nivel 2 y 3 piezas. No ha cabido todo: faltan 1 faradio y 2 piezas.');
    server.items=[{item:'hair:tazon',source:'invitado'},'hair:cortina'];server.coins=1200;await(await load(phone,server)).connect();
    assert.equal(read(phone,NICK).name,'Berta');assert.equal(read(phone,DUELS).wins,2);assert.equal(told.at(-1),'Hemos recuperado tu cuenta: 1.200 faradios, nivel 1 y 2 piezas.');
    // Se cambia en uno (el apodo, un duelo más y el pelo) y el otro, que tenía lo de antes, lo recibe al abrirse.
    phone.set(NICK,'{"name":"Berta Rayo"}');phone.set(DUELS,duels(3));edit(phone,state=>{state.look.hair='tazon';state.savedAt=clock+1});await(await load(phone,server)).connect();
    const again=await(await load(computer,server)).connect();
    assert.equal(read(computer,NICK).name,'Berta Rayo');assert.equal(read(computer,DUELS).wins,3);assert.equal(again.look().hair,'tazon');assert.equal(server.state.look.hair,'tazon');
    // El que se pone solo no borra uno escrito, y lo que no pasa el filtro se cambia por lo que guarda el servidor.
    server.state.nick='Jugador 700';await(await load(computer,server)).connect();assert.equal(read(computer,NICK).name,'Berta Rayo');assert.equal(server.state.nick,'Berta Rayo');
    server.state.nick='****';await(await load(computer,server)).connect();assert.equal(read(computer,NICK).name,'****');
    // Una cuenta que aún no lo ha subido enseña los duelos que cuentan sus estadísticas, y otra cuenta no hereda los de esta.
    const old=account();old.state={v:1,look:{...Avatar.DEFAULT},plays:{duel:{played:4,won:3,draw:0,lost:1},ranked:{played:1,won:1}},stats:{duelStreak:2},savedAt:1};
    await(await load(computer,old,'p9')).connect();assert.deepEqual(read(computer,DUELS),{wins:4,draws:0,losses:1,streak:0,best:2});
    const blank=account();await(await load(computer,blank,'p10')).connect();assert.equal(read(computer,DUELS),null);assert.equal(blank.state.duelo,undefined);
  }
}
// El servidor: los gestos que se pueden enseñar salen del catálogo entero, también los de nivel; solo se venden los de pago.
{
  const {SALON_ACTS}=await import('../lib/casino.mjs'),{PIECES,GESTURES,keptItems}=await import('../lib/catalogo.mjs');
  assert.equal([...SALON_ACTS].join(),['jump',...Array.from(C.EMOTES,item=>item.id)].join(),'SALON_ACTS sale del catálogo');
  assert.equal(GESTURES.length,C.EMOTES.length);
  for(const item of C.EMOTES)assert.equal(PIECES.has('emote:'+item.id),item.price>0&&!item.level,'Se venden solo los de pago: '+item.id);
  assert.equal(keptItems({kept:['emote:robot','emote:no-existe','top:x']}).join(),'emote:robot');assert.equal(keptItems({}).length,0);assert.equal(keptItems(null).length,0);
  assert.equal(keptItems({kept:'x',keptBasics:7}).length,0);
  assert.equal(keptItems({kept:['emote:robot'],keptBasics:['hair:tazon','hair:mj-bob','top:cam-negra-logo','emote:giro']}).join(),'emote:robot,hair:tazon,hair:mj-bob,emote:giro');
  const declared=keptItems({keptBasics:Array.from(Avatar.CATALOG,item=>item.slot+':'+item.id)}),basics=Array.from(Avatar.CATALOG).filter(item=>item.freeUntil===149);
  const clothes=list=>list.filter(key=>!key.startsWith('emote:')).length;
  assert.ok(clothes(declared)<clothes(basics.map(item=>item.slot+':'+item.id)),'Ni declarándolo todo entra toda la ropa básica');for(const key of declared)assert.ok(PIECES.has(key));
  for(const file of ['casino-chat.js','lobby.js'])assert.match(read(file),/Progress\?\.emoteWheel\?\.\(\)/,'Usa la rueda del jugador: '+file);
}
console.log('celebraciones: OK');
