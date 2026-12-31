// Ascensión, Traza y Archivo Vivo en inglés: lo que se enseña, lo que se acepta y que lo guardado siga en español.
// Con un content/en/ de mentira: no depende de lo que haya traducido.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createAscension,ascensionAnswer,ascensionWords,validateAscensionBank} from '../lib/ascension.mjs';
import {otroNúmero} from '../lib/ascension-ingles.mjs';
import {fileAscension} from '../lib/ascension-store.mjs';
import {createArchivoVivo} from '../lib/archivo-vivo.mjs';
import {createDuelGames} from '../lib/duelos-juegos.mjs';
import {RULES,createDuels,memoryDuels} from '../lib/duelos.mjs';
import {fileContinuations} from '../lib/continuaciones.mjs';
import {conIdioma} from '../lib/idioma.mjs';
import inglés from '../lib/idiomas-en.mjs';
import {DEPENDEN_DEL_ESPAÑOL,leerInglésDe,traducirGráfica} from '../lib/juegos-idioma.mjs';
import {createTrends,fileTrends,trendEdition} from '../lib/tendencias.mjs';
import {revisarCategoría} from '../scripts/idiomas-contenido.mjs';
import * as archivo from '../dist/archivo-vivo-rondas.js';

const en=función=>conIdioma('en',función),carpeta=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-juegos-'));
const escribe=(ruta,dato)=>fs.writeFileSync(path.join(carpeta,ruta),typeof dato==='string'?dato:JSON.stringify(dato));
try{
  fs.mkdirSync(path.join(carpeta,'ascension'));
  const sources=[{title:'Fuente',url:'https://example.org/lista'}];
  const answers=[{name:'Caballo',aliases:['rocín'],points:10},{name:'Baya',aliases:[],points:15},{name:'Chándal',aliases:['pants','cherry'],points:30},{name:'Pantalón',aliases:[],points:60},
    {name:'Zorro',aliases:[],points:85},{name:'Caja',aliases:[],points:100},{name:'Cereza',aliases:[],points:100},{name:'Vaso',aliases:[],points:10},{name:'Sin traducir',aliases:[],points:10},{name:'Lobo',aliases:[],points:100,million:true}];
  const dependiente=[...DEPENDEN_DEL_ESPAÑOL][0];
  const ids=[dependiente,...Array.from({length:7},(_,i)=>`cat-${i}`)],title=i=>`Nombra algo del grupo ${i}`;
  const bank=validateAscensionBank({version:'v',protectedWords:[],categories:ids.map((id,i)=>({id,theme:`tema-${i}`,title:title(i),description:`Descripción ${i}`,sources,answers,excludedGuesses:['mula']}))});
  const nombres={'Caballo':{name:'Horse',aliases:['steed']},'Baya':'Berry','Chándal':'Tracksuit','Pantalón':{name:'Trousers',aliases:['Pants']},'Zorro':'Fox','Caja':'Box','Cereza':'Cherry','Vaso':'Glass','Lobo':{name:'Wolf',aliases:['Fox']},'No existe':'Nothing'};
  // La última categoría se queda sin archivo; la penúltima lleva el inglés de otro título.
  nombres.Zorro={name:'Fox',aliases:['Darts','Sunglasses']};
  ids.slice(0,7).forEach((id,i)=>escribe(`ascension/${id}.json`,{es:i===6?'Otro título':title(i),title:`Name something in group ${i}`,description:`Description ${i}`,answers:nombres,excludedGuesses:['pony'],sources:['Source']}));
  leerInglésDe(pathToFileURL(carpeta+path.sep));
  const una=bank.categories.find(category=>category.id==='cat-0');

  // ---------- Singular y plural ----------
  for(const [uno,varios] of [['apple','apples'],['berry','berries'],['box','boxes'],['tomato','tomatoes'],['knife','knives'],['fireman','firemen'],['foot','feet'],['cup of tea','cups of tea'],['toy box','toy boxes']]){
    assert(otroNúmero(uno).includes(varios),varios);assert(otroNúmero(varios).includes(uno),uno);
  }
  assert(!otroNúmero('glasses').includes('glass'),'Unas gafas no son un vaso');assert.deepEqual(otroNúmero('he'),[],'Un símbolo no tiene plural');assert(!otroNúmero('tennis').includes('tenni'));

  // ---------- Qué se acepta ----------
  const di=(texto,category=una)=>{const {answer,corrected,suggest}=ascensionAnswer(category,texto,ascensionWords(bank));return answer?answer.name+(corrected?' (corregida)':''):suggest?`¿${suggest}?`:null};
  en(()=>{
    for(const texto of ['horse','HORSES','the horse','a horse',' The  Horses ','steeds','caballo','el caballo','rocin'])assert.equal(di(texto),'Caballo',texto);
    for(const [texto,nombre] of [['berries','Baya'],['an berry','Baya'],['boxes','Caja'],['wolves','Lobo'],['glasses','Vaso'],['Sin traducir','Sin traducir'],['horze','Caballo (corregida)'],['trouserz','Pantalón (corregida)'],['caballa','Caballo (corregida)']])assert.equal(di(texto),nombre,texto);
    // Gana lo inglés: «pants» y «cherry» son también alias españoles del chándal.
    assert.equal(di('pants'),'Pantalón');assert.equal(di('the pants'),'Pantalón');assert.equal(di('cherry'),'Cereza');assert.equal(di('cherries'),'Cereza');assert.equal(di('tracksuit'),'Chándal');
    assert.equal(di('fox'),'Zorro','Una forma repetida no rompe nada: gana la primera');assert.equal(di('foxes'),'Zorro');
    assert.equal(di('house'),'¿Horse?','Una palabra corriente se pregunta, no se corrige');
    for(const intento of ['dart','the dart','sunglass'])assert.equal(ascensionAnswer(una,intento,ascensionWords(bank)).answer,null,'La autocorrección no debe volver a admitir el singular descartado de '+intento);
    for(const nada of ['pony','ponies','mula','the','a','','🦊','zzz'])assert.equal(di(nada),null,nada);
    assert.equal(di('horse',bank.categories.find(category=>category.id==='cat-6')),null,'Sin archivo, solo español');assert.equal(di('horse',bank.categories.find(category=>category.id==='cat-5')),null,'Con el inglés de otro título, también');
  });
  assert.equal(di('horse'),null,'En español no se mira el inglés');assert.equal(di('pants'),'Chándal');assert.equal(di('caballo'),'Caballo');
  // Lo exacto en español gana a lo que en inglés solo se parece.
  {
    const casi=validateAscensionBank({categories:ids.map((id,i)=>({id,title:title(i),sources,answers:[{name:'Horsa',points:100},{name:'Caballo',points:10}]}))}).categories.find(category=>category.id==='cat-0');
    en(()=>{assert.equal(ascensionAnswer(casi,'horsa').answer.name,'Horsa');assert.equal(ascensionAnswer(casi,'horse').answer.name,'Caballo')});
  }

  // ---------- Una partida de Ascensión ----------
  const noche=Date.parse('2026-12-10T11:00:00Z'),date='2026-12-10';
  const monta=()=>{const box={clock:noche,store:fileAscension()};const juego=createAscension({store:box.store,bank,now:()=>box.clock,planOf:async()=>({plus:true})});
    box.pide=(idioma,action,más={},quién='ana')=>conIdioma(idioma,()=>juego(quién,{action,date,game:0,...más},true));return box};
  const juega=async(box,idioma,palabra,quién)=>{
    await box.pide(idioma,'estado',{},quién);let última;
    for(let round=0;round<7;round++){
      última=await box.pide(idioma,'empezar',{round},quién);const {id}=última.body.current;
      última=await box.pide(idioma,'responder',{round,answer:palabra(id)},quién);assert.equal(última.status,200,id);última=await box.pide(idioma,'siguiente',{round},quién);
    }
    return última.body;
  };
  {
    const traducida=id=>!['cat-5','cat-6'].includes(id),box=monta();
    const inglesa=await juega(box,'en',id=>traducida(id)?'the horses':'caballo','ana'),española=await juega(box,'es',()=>'caballo','beto');
    const filas=await Promise.all(['ana','beto'].map(quién=>box.store.get('publico',date,quién,0)));
    assert.deepEqual(filas[0].state,filas[1].state,'Se guarda lo mismo en los dos idiomas');assert.equal(inglesa.score,española.score);assert.equal(inglesa.ranking.total,1);assert.equal(española.ranking.tied,2);assert.equal(inglesa.edition,española.edition);
    for(const [i,uno] of inglesa.results.entries()){
      const es=española.results[i];assert.equal(es.answer,'Caballo');assert.equal(es.tier.name,'Conocida');assert.equal(uno.tier.name,'Well-known');assert.equal(uno.tier.id,'common');
      if(!traducida(uno.category)){assert.equal(uno.answer,'Caballo');assert.equal(uno.title,es.title);continue}
      assert.equal(uno.answer,uno.category===dependiente?'Horse (Caballo)':'Horse');assert.match(uno.title,/^Name something/);assert.deepEqual(uno.sources,[{...sources[0],title:'Source'}]);
      assert(uno.discoveries.length&&uno.discoveries.every(one=>!/[áóé]|Zorro|Caja/.test(one.name)||uno.category===dependiente),'Los ejemplos, en inglés');
    }
    const round=inglesa.results.findIndex(uno=>/^cat-[0-4]$/.test(uno.category)),lista=(await box.pide('en','lista',{round})).body,suya=(await box.pide('es','lista',{round})).body;
    assert.match(lista.title,/^Name/);assert.equal(lista.answers[0].name,'Wolf');assert.deepEqual(lista.answers.map(one=>one.points),suya.answers.map(one=>one.points));
    assert.deepEqual(lista.answers.filter(one=>one.points===10).map(one=>one.name),['Glass','Horse','Sin traducir'],'Por orden alfabético inglés');
    assert.equal((await box.pide('es','estado')).body.results[round].answer,'Caballo','La misma partida, vista en español');
  }
  // Dos personas a la vez, cada una en su idioma, y la sugerencia.
  {
    const box=monta();await Promise.all(['ana','beto'].map(quién=>box.pide('es','estado',{},quién)));
    for(let round=0;;round++){
      const [a,b]=await Promise.all([box.pide('en','empezar',{round},'ana'),box.pide('es','empezar',{round},'beto')]);assert.equal(a.body.current.id,b.body.current.id);
      if(!/^cat-[0-4]$/.test(a.body.current.id)){for(const quién of ['ana','beto']){await box.pide('es','responder',{round,answer:''},quién);await box.pide('es','siguiente',{round},quién)}continue}
      assert.match(a.body.current.title,/^Name/);assert.match(a.body.current.description,/^Description/);assert.match(b.body.current.title,/^Nombra/);
      const duda=await box.pide('en','responder',{round,answer:'house'},'ana');assert.equal(duda.status,422);assert.equal(duda.body.suggest,'Horse');assert.equal(duda.body.error,'Did you mean “Horse”?');
      const [c,d]=await Promise.all([box.pide('en','responder',{round,answer:'boxes'},'ana'),box.pide('es','responder',{round,answer:'caja'},'beto')]);
      assert.deepEqual([c.body.results.at(-1).answer,d.body.results.at(-1).answer],['Box','Caja']);break;
    }
    assert.equal((await box.pide('en','volar')).body.error,'Invalid action');
  }

  // ---------- Traza ----------
  {
    const día=trendEdition(date),[primera,segunda]=día;
    escribe('tendencias-estables.json',{[primera.id]:{es:primera.title,title:'A chart',detail:'Some detail',unit:'units',labels:primera.labels,source:{title:'A source',provider:'Someone',license:'Open'},context:{story:'A story'},values:[1]},[segunda.id]:{es:'Otro',title:'Mal'}});
    escribe('tendencias-pop.json','{roto');const {error}=console;let avisos=0;console.error=()=>avisos++;leerInglésDe(pathToFileURL(carpeta+path.sep));en(()=>traducirGráfica(primera));console.error=error;assert.equal(avisos,1,'Un archivo roto se dice y se salta');
    const antes=JSON.stringify(primera),traza=createTrends({store:fileTrends(),now:()=>noche}),pide=(idioma,quién,más)=>conIdioma(idioma,()=>traza(quién,{date,...más}));
    const [a,b]=await Promise.all([pide('en','ana',{action:'estado'}),pide('es','beto',{action:'estado'})]);
    assert.equal(a.body.current.title,'A chart');assert.equal(a.body.current.unit,'units');assert.equal(b.body.current.title,primera.title);
    const textos=['title','detail','unit','labels'],sin=vista=>Object.fromEntries(Object.entries(vista).filter(([clave])=>!textos.includes(clave)));assert.deepEqual(sin(a.body.current),sin(b.body.current),'Lo demás no cambia');
    const guess=primera.values.slice(primera.cut+1),[c,d]=await Promise.all([pide('en','ana',{action:'revelar',chart:primera.id,guess}),pide('es','beto',{action:'revelar',chart:primera.id,guess})]);
    assert.equal(c.body.results[0].score,1000);assert.deepEqual(c.body.results[0].source,{...primera.source,title:'A source',provider:'Someone',...(primera.source.license?{license:'Open'}:{})});
    if(primera.context)assert.equal(c.body.results[0].context.story,'A story');assert.deepEqual(d.body.results[0].source,primera.source);assert.equal(c.body.current.title,segunda.title,'Con el inglés de otro título, en español');
    assert.equal((await pide('en','ana',{action:'x'})).body.error,'Invalid action');assert.equal(JSON.stringify(primera),antes);
    const juego=createDuelGames().traza;en(()=>{assert.equal(juego.question(primera).title,'A chart');assert.equal(juego.solved(primera,[guess]).reveal.source.title,'A source');assert.equal(juego.review(primera,[guess]).question.unit,'units')});
    assert.equal(juego.question(primera).title,primera.title);
  }

  // ---------- Archivo Vivo ----------
  {
    const foto=archivo.scenes[0],antes=inglés['archivo-vivo-rondas'];inglés['archivo-vivo-rondas']={...antes,[foto.title]:'A title',[foto.detail]:'A detail',[foto.alt]:'An alt',[foto.story]:'A story'};
    const juego=createDuelGames().archivo;
    en(()=>{const q=juego.question(foto),r=juego.solved(foto,[foto.year]).reveal;assert.deepEqual([q.alt,q.detail,r.title,r.story,r.year,r.source],['An alt','A detail','A title','A story',foto.year,foto.source]);assert.equal(juego.review(foto,[null]).question.alt,'An alt')});
    assert.equal(juego.question(foto).alt,foto.alt);inglés['archivo-vivo-rondas']=antes;if(!antes)delete inglés['archivo-vivo-rondas'];
    const vivo=createArchivoVivo({store:fileContinuations(),now:()=>noche});await assert.rejects(en(()=>vivo('ana',{action:'archivo-ver'},false)),{message:'Invalid photo.'});
  }

  // ---------- Un duelo de Ascensión con un jugador en cada idioma ----------
  {
    let ahora=noche;const duels=memoryDuels(),motor=createDuels({duels,questions:new Map(),pool:()=>[],now:()=>ahora,games:createDuelGames({ascensionBank:bank})});
    const [ana,beto]=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
    const pide=async(quién,action,más={})=>(await conIdioma(quién===ana?'en':'es',()=>motor.handle({action,player:quién,...más}))).body;
    const {id,code}=await pide(ana,'crear',{name:'Ana',game:'ascension'});await pide(beto,'unirse',{code,name:'Beto'});
    const fila=await duels.get(id);fila.state.questions=ids.slice(1,6);assert(await duels.save(fila.state,fila.version));ahora+=RULES.introMs+10;
    assert.match((await pide(ana,'estado',{id})).round.question.title,/^Name/);
    assert.equal((await pide(ana,'responder',{id,guess:'berries'})).round.yourGuess,'Berry');await pide(beto,'responder',{id,guess:'pants'});
    const [a,b]=[await pide(ana,'estado',{id}),await pide(beto,'estado',{id})];
    assert.deepEqual(a.round.guesses,['Berry','Tracksuit']);assert.deepEqual(b.round.guesses,['Baya','Chándal']);assert.deepEqual(a.round.points,b.round.points);assert.equal(a.round.marks[0].label,'Very common');assert.equal(b.round.marks[0].label,'Muy vista');
    assert(a.round.reveal.examples.some(one=>one.name==='Fox'));assert.equal(a.round.reveal.sources[0].title,'Source');assert.deepEqual((await duels.get(id)).state.rounds[0].guesses,['Baya','Chándal']);
    await pide(ana,'salir',{id});const repaso=(await pide(ana,'estado',{id})).rounds[0];assert.deepEqual(repaso.guesses,['Berry','Tracksuit']);assert.match(repaso.question.title,/^Name/);
  }

  // ---------- El comprobador ----------
  {
    const real=JSON.parse(fs.readFileSync(new URL('../content/ascension.json',import.meta.url),'utf8')).categories.find(category=>category.id==='ropa-accesorios');
    const revisa=cambios=>revisarCategoría('content/en/ascension/ropa-accesorios.json',{es:real.title,title:'T',description:'D',answers:{...Object.fromEntries(real.answers.map((una,i)=>[una.name,`Thing ${i}`])),...cambios}});
    const pantalón=real.answers.find(una=>una.name==='Pantalón'),choque=revisa({[pantalón.name]:'Pants'});
    assert.deepEqual(choque.errores,[]);assert(choque.avisos.some(aviso=>aviso.includes('«Pants» es «Pantalón»')),'Con un nombre español de otra respuesta, solo avisa');
    assert.match(revisa({'Pantalón':'Same','Falda':'same'}).errores.join(),/vale para/,'Dos respuestas inglesas iguales siguen siendo un error');
    assert.match(revisa({'Pantalón':'Salt & Pepper','Falda':'Salt and Pepper'}).errores.join(),/vale para/,'El juego lee & como and');
    assert.match(revisa({'Falda':{name:'Skirt',aliases:{}}}).errores.join(),/aliases/,'Una lista inválida da un diagnóstico sin parar la revisión');
    assert(revisa({'Pantalón':'Leaf','Falda':'Leave'}).avisos.some(aviso=>/«leaves» sale de/.test(aviso)));
    assert.match(revisarCategoría(`content/en/ascension/${dependiente}.json`,{title:'T'}).errores.join(),/Spanish/);
  }
  console.log('Juegos en inglés: Ascensión, Traza, Archivo Vivo, duelos y comprobador, bien.');
}finally{fs.rmSync(carpeta,{recursive:true,force:true})}
