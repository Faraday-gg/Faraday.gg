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
// Los gestos se consiguen (decisión 0147), pero los que el juego usa de serie, y la rueda de quien no ha elegido, son gratis.
const free=id=>{const item=Avatar.find('emote',id);return !!item&&!item.price&&!Avatar.earned(item)};
for(const mode of C.MODES)for(const {id} of C.cuesOf(mode[0])){const {clip}=C.reaction(C.normalize(),mode[0],id);assert.ok(!clip||free(clip),'El gesto original de '+id+' es gratis')}
for(const {id} of C.wheel())assert.ok(free(id),'La rueda de serie es gratis: '+id);
assert.ok(Array.from(C.EMOTES).filter(item=>item.price>0).length>=7&&!Avatar.SLOTS.some(([slot])=>slot==='emote'),'Hay gestos de pago y no se llevan puestos');
assert.equal(Avatar.wear({top:'cam-blanca'},'emote','robot').emote,undefined);
// Sin favoritos, la rueda son los de serie y detrás los que se hayan conseguido, sin repetir y como mucho diez.
assert.equal(ids(C.wheel()),'saludo,puno,giro,bailar,negar,pensar,hombros,suspiro');assert.equal(ids(C.wheel(['<script>'])),ids(C.wheel([])));
assert.equal(ids(C.wheel([],['robot','saludo'])),ids(C.wheel())+',robot');assert.equal(C.wheel([],Array.from(C.EMOTES,item=>item.id)).length,10);assert.equal(ids(C.wheel(['dab'],['robot'])),'dab');
// Los favoritos: solo emotes del catálogo, sin repetir, en su orden y como mucho WHEEL_MAX.
assert.equal(C.favorites(['robot','robot','<script>',7,null,'dab']).join(),'robot,dab');
assert.equal(C.favorites('robot').length,0);assert.equal(C.favorites().length,0);
assert.equal(C.WHEEL_MAX,10);assert.equal(C.favorites(Array.from(C.EMOTES,item=>item.id)).length,10);
assert.equal(JSON.stringify(C.wheel(['dab','hombros','saludo'])),JSON.stringify([{id:'dab',name:'Dab',icon:'😎'},{id:'hombros',name:'Ni idea',icon:'🤷'},{id:'saludo',name:'Saludar',icon:'👋'}]));
// «En uso»: los gestos que de verdad salen con la selección del jugador, originales incluidos.
const original=C.used(C.normalize());
assert.ok(original.clavada>0&&original.desmayo>0&&original.saludo>0&&original.giro>0,'Los originales cuentan como en uso');assert.equal(original.robot,undefined);
const custom=C.used(C.normalize({all:{clavada:'robot'},duel:{defeat:'none'},ascension:{clavada:'default'}}));
assert.ok(custom.robot>0,'Un gesto elegido está en uso');assert.ok(custom.clavada>0,'Ascensión conserva el original');assert.ok(custom.suspiro<original.suspiro,'«Sin gesto» deja de usar el original');

// Tener o no tener: sin el gesto vuelve el original del juego, sin tocar lo guardado.
{
  const saved=C.normalize({all:{clavada:'robot',victory:'giro'},duel:{clavada:'dab',defeat:'none'},emotes:{}}),has=item=>!item.price;
  const safe=C.allowed(saved,has);
  assert.equal(C.reaction(safe,'daily','clavada').clip,'clavada','Sin el gesto, vuelve el del juego');
  assert.equal(C.reaction(safe,'duel','clavada').clip,'clavada');assert.equal(C.reaction(safe,'duel','victory').clip,'giro','Los gratis siguen');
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
  assert.equal(list(C.keepOnly(['emote:robot','emote:robot','emote:giro','top:cam-blanca',null,...(later?['emote:'+later.id]:[])])),'emote:robot');
  assert.equal(list(C.keepOnly()),'');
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
// El servidor: los gestos que se pueden enseñar salen del catálogo entero, también los de nivel; solo se venden los de pago.
{
  const {SALON_ACTS}=await import('../lib/casino.mjs'),{PIECES,GESTURES,keptItems}=await import('../lib/catalogo.mjs');
  assert.equal([...SALON_ACTS].join(),['jump',...Array.from(C.EMOTES,item=>item.id)].join(),'SALON_ACTS sale del catálogo');
  assert.equal(GESTURES.length,C.EMOTES.length);
  for(const item of C.EMOTES)assert.equal(PIECES.has('emote:'+item.id),item.price>0&&!item.level,'Se venden solo los de pago: '+item.id);
  assert.equal(keptItems({kept:['emote:robot','emote:no-existe','top:x']}).join(),'emote:robot');assert.equal(keptItems({}).length,0);assert.equal(keptItems(null).length,0);
  for(const file of ['casino-chat.js','lobby.js'])assert.match(read(file),/Progress\?\.emoteWheel\?\.\(\)/,'Usa la rueda del jugador: '+file);
}
console.log('celebraciones: OK');
