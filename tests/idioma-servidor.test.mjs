// El idioma en el servidor: lib/idioma.mjs, las preguntas en inglés (lib/contenido-idioma.mjs), por dónde salen y el idioma de quien
// no está. Con la API de verdad y el almacén de archivo; sin red ni credenciales.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createApi} from '../lib/api.mjs';
import {PHRASES,createAvisos} from '../lib/avisos.mjs';
import {createContinuations,fileContinuations} from '../lib/continuaciones.mjs';
import {cifrasEnInglés,crearContenido,traducirDía,traducirPregunta} from '../lib/contenido-idioma.mjs';
import {RULES,memoryDuels} from '../lib/duelos.mjs';
import {I18nServidor,conIdioma,de,idiomaActual,idiomaDe,localeActual,marca,traducir} from '../lib/idioma.mjs';
import inglés from '../lib/idiomas-en.mjs';
import {createCasino} from '../lib/casino.mjs';
import {createLeagues,memoryLeagues} from '../lib/ligas.mjs';
import {createMarket} from '../lib/mercado.mjs';
import {createModeration} from '../lib/moderacion.mjs';
import {passBox,passView} from '../lib/pase.mjs';
import {RANKS,TOP,createRanked,fresh,memoryRanks,rangoVisto,rankOf} from '../lib/rangos.mjs';
import {createSocial} from '../lib/social.mjs';
import {fileSocial} from '../lib/social-store.mjs';
import {fileStore} from '../lib/stores.mjs';
import {editorialDays} from '../content-engine.mjs';
import {revisarSoloWeb} from '../scripts/idiomas-contenido.mjs';

const SITE='https://faraday.test',en=función=>conIdioma('en',función),carpeta=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-idioma-')),plano=dato=>JSON.parse(JSON.stringify(dato));
const espera=ms=>new Promise(hecho=>setTimeout(hecho,ms));
try{
  // ---------- De dónde sale el idioma ----------
  const pide=(query='',headers={})=>idiomaDe(new Request(SITE+'/api/day'+query,{headers}));
  assert.equal(pide(),'es');assert.equal(pide('?idioma=en'),'en');assert.equal(pide('',{'X-Faraday-Idioma':'en'}),'en');
  assert.equal(pide('',{cookie:'a=1; faraday_idioma=en; b=2'}),'en');assert.equal(pide('',{cookie:'otra_faraday_idioma=en'}),'es');
  assert.equal(pide('?idioma=es',{'X-Faraday-Idioma':'en',cookie:'faraday_idioma=en'}),'es','La dirección manda');
  assert.equal(pide('',{'X-Faraday-Idioma':'es',cookie:'faraday_idioma=en'}),'es','La cabecera manda sobre la cookie');
  for(const malo of ['fr','EN','constructor','__proto__','']){assert.equal(pide('?idioma='+malo),'es');assert.equal(pide('?idioma='+malo,{cookie:'faraday_idioma=en'}),'en','Lo que no vale no cuenta');assert.equal(pide('',{cookie:'faraday_idioma='+malo}),'es')}

  // ---------- La etiqueta ----------
  inglés['srv-prueba']={'Te faltan {0} faradios de {1}':'{1}: {0} faradios short','Hola':'Hi','Máximo {0}':'Up to {0}'};
  const t=de('srv-prueba'),m=marca('srv-prueba'),MÁXIMO=m`Máximo ${5}`,HOLA=m('Hola');
  assert.equal(idiomaActual(),'es');assert.equal(localeActual(),'es-ES');assert.equal(conIdioma('fr',idiomaActual),'es');assert.equal(en(localeActual),'en-US');
  const frase=(a,b)=>t`Te faltan ${a} faradios de ${b}`;
  assert.equal(frase(3,null),`Te faltan ${3} faradios de ${null}`);assert.equal(t`a\n${1}\t«b»`,`a\n${1}\t«b»`);assert.equal(t('Hola'),'Hola');
  assert.equal(en(()=>frase(3,'$& {0}')),'$& {0}: 3 faradios short','Lo que va en un hueco no se interpreta');assert.equal(en(()=>t('Hola')),'Hi');
  assert.equal(en(()=>t`Sin ${1} clave`),'Sin 1 clave');assert.equal(en(()=>t('constructor')),'constructor');assert.equal(en(()=>de('srv-no-existe')('Hola')),'Hola');
  assert.equal(MÁXIMO,'Máximo 5');assert.equal(traducir('srv-prueba',MÁXIMO),'Máximo 5');
  en(()=>{assert.equal(traducir('srv-prueba',MÁXIMO),'Up to 5');assert.equal(traducir('srv-prueba',HOLA),'Hi');assert.equal(traducir('srv-prueba','Otra'),'Otra');assert.equal(traducir('srv-prueba',undefined),undefined);assert.equal(I18nServidor.idioma,'en');assert.equal(I18nServidor.de('srv-prueba')('Hola'),'Hi')});
  // Dos peticiones a la vez no se mezclan.
  const lenta=async veces=>{const dichos=[];for(let i=0;i<veces;i++){await espera(1);dichos.push(t('Hola'))}return dichos.join()};
  assert.deepEqual(await Promise.all([en(()=>lenta(4)),conIdioma('es',()=>lenta(4)),en(()=>lenta(3)),lenta(2)]),['Hi,Hi,Hi,Hi','Hola,Hola,Hola,Hola','Hi,Hi,Hi','Hola,Hola']);
  let soltar;const común=new Promise(resuelve=>{soltar=resuelve});
  const simultáneas=['en','es'].map(idioma=>conIdioma(idioma,async()=>{await común;return t('Hola')}));
  soltar();assert.deepEqual(await Promise.all(simultáneas),['Hi','Hola'],'Promesa compartida resuelta fuera de la petición');

  // ---------- Una pregunta y un día ----------
  const pregunta={id:'p-1',revision:2,category:'lugares',tag:'Playa',title:'¿Cuántas toallas?',detail:'',unit:'toallas',answer:12.5,math:'1.200 × 0,5',referenceExpression:'1.234.567,5 × (4/3 × 0,08) ÷ 1000',assumptions:'Uno',confidence:'Dato',
    sources:[{title:'Web',url:'https://a.test/es',fact:'Mide 1.200 m'}],reasoning:{heading:'Así',steps:['Uno','Dos']},calc:{intro:'Vamos',rows:[{label:'Largo',value:'1.200 m',source:1},{label:'Ancho',value:'× 0,5',assumed:true}],result:'Toallas'},
    image:{src:'assets/p.jpg',alt:'Una playa',credit:'Ana',url:'https://foto.test',license:'CC BY'}};
  const suya={revision:2,tag:'Beach',title:'How many towels?',unit:'towels',math:'1,200 × 0.5',assumptions:'One',confidence:'Fact',answer:99,sources:[{title:'Site',fact:'It is 1,200 m',url:'https://malo.test'}],reasoning:{heading:'Like so',steps:['One','Two']},
    calc:{intro:"Let's go",rows:[{label:'Length',value:'1,200 m'},{label:'Width',value:'× 0.5'}],result:'Towels'},image:{alt:'A beach',src:'malo.jpg'}};
  const día={id:'2020-01-06',name:'Lunes',theme:'Arena',questions:[pregunta,{...pregunta,id:'p-2'}]},vieja={...pregunta,revision:1,title:'¿Cuántas toallas caben?'};
  const raíz=path.join(carpeta,'en');fs.mkdirSync(path.join(raíz,'jornadas'),{recursive:true});fs.mkdirSync(path.join(raíz,'archivo'));
  fs.writeFileSync(path.join(raíz,'jornadas','2020-01-06.json'),JSON.stringify({id:día.id,theme:'Sand',questions:{'p-1':suya}}));fs.writeFileSync(path.join(raíz,'jornadas','index.json'),'{}');
  fs.writeFileSync(path.join(raíz,'archivo','2020-01-07.json'),'{roto');fs.writeFileSync(path.join(raíz,'banco-base.json'),JSON.stringify({questions:{'p-1':{...suya,revision:1,title:'How many towels fit?'}}}));
  // Lo que solo está en la web: el mismo identificador y el mismo día con otra pregunta y otro tema, y una pregunta que no está en ningún sitio más.
  const deWeb={...pregunta,title:'¿Cuántas sombrillas?'},plantilla={...pregunta,id:'daily-v1-0-0-abc',revision:undefined,title:'¿Cuántos folios?'};
  fs.writeFileSync(path.join(raíz,'solo-web.json'),JSON.stringify({days:{[día.id]:{es:'Playa · Papel',en:'Beach · Paper'}},questions:{'p-1':{es:{revision:2,title:deWeb.title},en:{...suya,title:'How many umbrellas?'}},[plantilla.id]:{es:{revision:1,title:plantilla.title},en:{...suya,revision:1,title:'How many sheets?'}}}}));
  const avisado=[],contenido=crearContenido({carpeta:pathToFileURL(raíz+path.sep),días:[día,{id:'2020-01-07',questions:[]}],base:[vieja],log:(...todo)=>avisado.push(todo.join(' '))}),antes=JSON.stringify(día);
  assert.equal(contenido.traducirPregunta(pregunta),pregunta,'En español, la misma');assert.equal(contenido.traducirDía(día),día);
  en(()=>{
    const q=contenido.traducirPregunta(pregunta);
    assert.deepEqual(q,{...pregunta,tag:'Beach',title:'How many towels?',unit:'towels',unitEs:pregunta.unit,math:'1,200 × 0.5',referenceExpression:'1,234,567.5 × (4/3 × 0.08) ÷ 1000',assumptions:'One',confidence:'Fact',
      sources:[{title:'Site',url:'https://a.test/es',fact:'It is 1,200 m'}],reasoning:suya.reasoning,calc:{intro:"Let's go",rows:[{label:'Length',value:'1,200 m',source:1},{label:'Width',value:'× 0.5',assumed:true}],result:'Towels'},image:{...pregunta.image,alt:'A beach'}});
    assert.equal(contenido.traducirPregunta(vieja).title,'How many towels fit?','La versión del banco base tiene su propia traducción');
    for(const otra of [{...pregunta,revision:3},{...pregunta,title:'¿Otra pregunta con el mismo id?'},{...pregunta,sources:[]},{...pregunta,id:'p-9'}])assert.equal(contenido.traducirPregunta(otra),otra,'Sin su traducción, en español');
    for(const [es,título] of [[deWeb,'How many umbrellas?'],[plantilla,'How many sheets?']]){
      const q=contenido.traducirPregunta(es);assert.deepEqual([q.title,q.unit,q.unitEs,q.answer],[título,'towels','toallas',es.answer],'Solo en la web');
      for(const otra of [{...es,id:es.id+'-x'},{...es,revision:7},{...es,title:es.title+' '}])assert.equal(contenido.traducirPregunta(otra),otra,'Si cambia el identificador, la revisión o el título, en español');
    }
    assert.equal(contenido.traducirPregunta(pregunta).title,'How many towels?','La del repositorio sigue con la suya');
    const suDía={id:día.id,name:'Lunes',theme:'Playa · Papel',questions:[plantilla]};assert.deepEqual([contenido.traducirDía(suDía).theme,contenido.traducirDía(suDía).questions[0].title],['Beach · Paper','How many sheets?']);
    assert.equal(contenido.traducirDía({...suDía,id:'2020-01-08'}).theme,'Playa · Papel','El tema solo vale para su día');
    const d=contenido.traducirDía(día);assert.deepEqual([d.id,d.name,d.theme,d.questions[0].title,d.questions[1].title],['2020-01-06','Monday','Sand','How many towels?','¿Cuántas toallas?']);
    assert.equal(contenido.traducirDía({...día,theme:'Otro',name:'lunes'}).theme,'Otro','El tema de una jornada sustituida no se cambia');assert.equal(contenido.traducirDía({...día,name:'lunes'}).name,'Monday');
    assert.deepEqual(contenido.traducirCalendario({date:'x',days:[día],archive:[{id:día.id,name:'Lunes',theme:'Arena',categories:['a']}]}).archive,[{id:día.id,name:'Monday',theme:'Sand',categories:['a']}]);
  });
  assert.equal(JSON.stringify(día),antes,'El original no se toca');assert.equal(avisado.length,1,'Un archivo roto se dice y se salta');
  assert.equal(cifrasEnInglés('7e12 × 2,05 ÷ 1000 ÷ 5,9e9 − 365'),'7e12 × 2.05 ÷ 1000 ÷ 5.9e9 − 365');

  // Las de verdad: todas las de content/en/solo-web.json salen en inglés partiendo de su español, y el comprobador se entera de una corrección nueva.
  const web=JSON.parse(fs.readFileSync(new URL('../content/en/solo-web.json',import.meta.url),'utf8'));
  en(()=>{for(const [id,una] of Object.entries(web.questions)){const q=traducirPregunta({...una.es,id});assert.deepEqual([q.title,q.unit,q.unitEs],[una.en.title,una.en.unit,una.es.unit],id)}
    for(const [id,tema] of Object.entries(web.days))assert.equal(traducirDía({id,name:'Lunes',theme:tema.es}).theme,tema.en,id)});
  assert.deepEqual(revisarSoloWeb(web).errores,[]);
  const primera=Object.keys(web.questions)[0];
  assert.match(revisarSoloWeb(web,[{id:primera,title:web.questions[primera].es.title,revision:9,fields:{math:'Otra'}}]).errores.join(),/revisión 1 y la corrección, de la 9.*math no es/);
  assert.match(revisarSoloWeb(web,[{id:'no-esta',title:'¿?',revision:2,fields:{}}]).errores.join(),/falta no-esta/);

  // ---------- La API ----------
  // Un día de los de verdad que ya esté traducido entero.
  const leído=editorialDays.filter(uno=>uno.id<'2026-12-31').map(uno=>({uno,ruta:new URL(`../content/en/jornadas/${uno.id}.json`,import.meta.url)})).findLast(({uno,ruta})=>{
    if(!fs.existsSync(ruta))return false;let suyo;try{suyo=JSON.parse(fs.readFileSync(ruta,'utf8'))}catch{return false}
    return uno.questions.every(q=>suyo.questions?.[q.id]?.revision===(q.revision??1))});
  assert(leído,'Hace falta algún día traducido en content/en/jornadas/');
  const real=leído.uno,traducido=JSON.parse(fs.readFileSync(leído.ruta,'utf8')),títulos=real.questions.map(q=>q.title),titles=real.questions.map(q=>traducido.questions[q.id].title);
  let ahora=Date.parse(real.id+'T10:00:00Z');
  const jugadores={ana:randomUUID(),beto:randomUUID()},hash=uno=>createHash('sha256').update(uno).digest('hex');
  const auth={async current(request,read){const player=jugadores[read(request,'quien')];return player?{account:{id:player,player,email:'x@y.z'},cookies:[]}:null}};
  const store={...fileStore(path.join(carpeta,'answers.json')),duels:memoryDuels()},api=createApi({store,persistDays:false,now:()=>ahora,auth,log:()=>{}});
  const trae=async(ruta,cookie='')=>{const r=await api.handle(new Request(SITE+ruta,{headers:{cookie}}));assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');return ruta.startsWith('/api')?r.json():r.text()};
  const manda=async(ruta,body,cookie='')=>{const r=await api.handle(new Request(SITE+ruta,{method:'POST',headers:{cookie},body:JSON.stringify(body)}));assert.equal(r.headers.get('cache-control'),'no-store');return {status:r.status,data:await r.json()}};
  const EN='faraday_idioma=en',esteDía=await trae('/api/day');
  assert.deepEqual(esteDía,plano(real),'En español, tal cual');
  for(const inglesa of [await trae('/api/day','a=b; '+EN),await trae('/api/day?idioma=en'),await trae('/api?route=day&idioma=en&date='+real.id)]){
    assert.deepEqual(inglesa.questions.map(q=>q.title),titles);assert.equal(inglesa.theme,traducido.theme);assert.match(inglesa.name,/day$/);
    for(const [i,q] of inglesa.questions.entries()){const es=real.questions[i];assert.deepEqual([q.id,q.answer,q.revision,q.category,q.image?.src,q.sources.map(una=>una.url)],[es.id,es.answer,es.revision,es.category,es.image?.src,es.sources.map(una=>una.url)]);assert.deepEqual([q.unit,q.unitEs],[traducido.questions[q.id].unit,es.unit],'Con la unidad española se convierte la respuesta')}
  }
  const deGuion=texto=>new Function('window',texto+';return window.DAILY_CALENDAR')({}),hoy=datos=>datos.days.find(uno=>uno.id===real.id).questions.map(q=>q.title);
  const unidadesOriginales=lista=>{for(const q of lista)assert.equal(q.unitEs,real.questions.find(una=>una.id===q.id).unit,q.id)};
  for(const [ruta,cookie,debe] of [['/daily-content.js',EN,titles],['/daily-content.js?idioma=en','',titles],['/daily-content.js','',títulos],['/daily-content.js?idioma=es',EN,títulos]]){
    const datos=deGuion(await trae(ruta,cookie));assert.deepEqual(hoy(datos),debe);
    if(debe===titles)unidadesOriginales(datos.days.find(d=>d.id===real.id).questions);
  }
  const calendario=await trae('/api/calendar',EN);assert.deepEqual(hoy(calendario),titles);unidadesOriginales(calendario.days.find(d=>d.id===real.id).questions);
  assert(calendario.archive.length>0&&calendario.archive.every(uno=>/day$/.test(uno.name)));
  const cabecera=await api.handle(new Request(SITE+'/api/day',{headers:{'X-Faraday-Idioma':'es',cookie:EN}}));
  assert.deepEqual((await cabecera.json()).questions.map(q=>q.title),títulos,'La cabecera de la pestaña prevalece sobre la cookie compartida');
  assert.deepEqual((await trae('/api/day')).questions.map(q=>q.title),títulos,'Pedirlo en inglés no cambia lo guardado');
  // Las dos a la vez.
  const juntas=await Promise.all([trae('/api/day',EN),trae('/api/day'),trae('/api/calendar',EN),trae('/api/calendar')]);assert.deepEqual([juntas[0].questions[0].title,juntas[1].questions[0].title,hoy(juntas[2])[0],hoy(juntas[3])[0]],[titles[0],títulos[0],titles[0],títulos[0]]);

  // ---------- Un duelo con un jugador en cada idioma ----------
  {
    const [ana,beto]=[randomUUID(),randomUUID()],duelo=(quién,action,más={})=>manda('/api/duelo',{action,player:quién,...más},quién===beto?EN:'');
    const {id,code}=(await duelo(ana,'crear',{name:'Ana'})).data;assert.equal((await duelo(beto,'unirse',{code,name:'Beto'})).status,200);
    const fila=await store.duels.get(id);fila.state.questions=real.questions.map(q=>q.id);assert(await store.duels.save(fila.state,fila.version));
    ahora+=RULES.introMs+10;
    const ve=async quién=>(await duelo(quién,'estado',{id})).data;
    assert.deepEqual([(await ve(ana)).round.question.title,(await ve(beto)).round.question.title],[títulos[0],titles[0]]);
    assert.deepEqual([(await ve(ana)).round.question.unitEs,(await ve(beto)).round.question.unitEs],[undefined,real.questions[0].unit],'La unidad española, solo a quien juega en inglés');
    for(const quién of [ana,beto])assert.equal((await duelo(quién,'responder',{id,guess:real.questions[0].answer})).status,200);
    const [a,b]=[await ve(ana),await ve(beto)],q=real.questions[0],suyo=traducido.questions[q.id];
    assert.deepEqual([a.round.answer,b.round.answer],[q.answer,q.answer]);assert.deepEqual([a.round.source.title,b.round.source.title,b.round.source.url],[q.sources[0].title,suyo.sources[0].title,q.sources[0].url]);
    assert.deepEqual([a.round.explain.math,b.round.explain.math],[q.math,suyo.math]);
    await duelo(ana,'salir',{id});assert.deepEqual([(await ve(ana)).rounds[0].question.title,(await ve(beto)).rounds[0].question.title,(await ve(beto)).rounds[0].explain.math],[títulos[0],titles[0],suyo.math],'El repaso, también');assert.equal((await ve(beto)).rounds[0].question.unitEs,q.unit);
    assert(!JSON.stringify((await store.duels.get(id)).state).includes(titles[0]),'El duelo no guarda nada en inglés');
    const final=await store.duels.get(id);final.state.mode='ranked';final.state.rankSettled=true;
    for(const jugador of final.state.players)jugador.rank=rankOf(0);
    final.state.rankResult=final.state.players.map(()=>({rank:rankOf(300)}));assert(await store.duels.save(final.state,final.version));
    const finEn=await ve(beto),finEs=await ve(ana);
    assert.deepEqual([finEn.players[0].rank.name,finEn.rankResult.rank.name,finEs.players[0].rank.name,finEs.rankResult.rank.name],['Bronze','Silver','Bronce','Plata']);
    assert.equal((await store.duels.get(id)).state.rankResult[1].rank.name,'Plata');
  }

  // ---------- El reto extra se guarda en español ----------
  {
    const guardado=fileContinuations(),extra=createContinuations({store:guardado,now:()=>ahora,planOf:async()=>({plus:true}),questions:()=>real.questions});
    const jugada=await en(()=>extra.handle('ana',{action:'reto-extra',mode:'daily'},true));assert.deepEqual(jugada.questions.map(q=>q.title).sort(),[...titles].sort());unidadesOriginales(jugada.questions);
    const [fila]=await guardado.list('publico',jugada.date,'ana','daily:');assert.deepEqual(fila.state.questions.map(q=>q.title).sort(),[...títulos].sort());
    assert.deepEqual((await en(()=>extra.handle('ana',{action:'responder-extra',id:jugada.id,index:0,guess:5},true))).questions,jugada.questions);
    assert.deepEqual((await extra.handle('ana',{action:'reto-extra',mode:'daily',id:jugada.id},true)).questions.map(q=>q.title).sort(),[...títulos].sort());
  }

  // ---------- El piloto y el idioma de quien no está ----------
  {
    const progreso=(quién,action,idioma,más={})=>manda('/api/progreso',{action,...más},`quien=${quién}; faraday_idioma=${idioma}`);
    assert.equal((await progreso('ana','vitrina','es',{code:'x'})).data.error,'Ese enlace de vitrina no es válido.');assert.equal((await progreso('ana','vitrina','en',{code:'x'})).data.error,"That showcase link isn't valid.");
    const guardado=async quién=>(await store.community.stats(hash(jugadores[quién])));
    for(const quién of ['ana','beto'])assert.equal((await progreso(quién,'guardar','es',{state:{v:1},delta:0})).status,200);
    assert.equal((await progreso('ana','estado','es')).status,200);assert.equal((await guardado('ana')).stats.idioma,undefined,'En español no se apunta nada');
    await progreso('ana','estado','en');const uno=await guardado('ana');assert.equal(uno.stats.idioma,'en');
    await progreso('ana','estado','en');assert.equal((await guardado('ana')).version,uno.version,'Sin cambios no se vuelve a guardar');
    // El aviso va en el idioma de quien lo recibe, lo provoque quien lo provoque.
    // Las frases son de mentira: dicen en qué idioma se rellenan.
    PHRASES.amistad.fill([{replace:idiomaActual},{replace:idiomaActual}]);const vistos=[],aparato={id:'a',vinculo:'v',tipo:'ios',zona:'Europe/Madrid',visto:ahora};
    const avisos=createAvisos({scope:'publico',now:()=>ahora,log:error=>{throw Error(error)},idiomaDeJugador:async quién=>quién==='ana'?'en':'es',push:{ios:true,send:async(todos,{texto})=>{vistos.push(texto);return todos.map(()=>'ok')}},
      moderation:{silenced:async()=>false,blocked:async()=>new Set()},social:{requests:async()=>[{requested_by:'x'}]},
      store:{prefs:async()=>({amistad:'sí'}),devices:async()=>[aparato],wait:async()=>{},reserve:async()=>1,release:async()=>{}}});
    await avisos.request({to:'ana'});await en(()=>avisos.request({to:'beto'}));assert.deepEqual(vistos,['en','es']);
    await progreso('ana','estado','es');assert.equal((await guardado('ana')).stats.idioma,'es');
  }
  // ---------- Los textos de juego y social ----------
  {
    const quién=randomUUID(),error=async(ruta,body,cookie='')=>(await manda(ruta,body,cookie)).data.error;
    const inglésYEspañol=async(ruta,body,es,suyo,cookie='')=>{assert.equal(await error(ruta,body,cookie),es);assert.equal(await error(ruta,body,cookie+'; '+EN),suyo)};
    await inglésYEspañol('/api/duelo',{action:'unirse',player:quién,code:'?'},'El código tiene 6 letras o números','The code is 6 letters or numbers');
    await inglésYEspañol('/api/comunidad',{action:'otra'},'Acción no válida','Invalid action');
    await inglésYEspañol('/api/progreso',{action:'comprar-edicion',edition:'x'},'Esa edición no existe.',"That edition doesn't exist.",'quien=ana');
    await inglésYEspañol('/api/no-existe',{},'Ruta no disponible','Route not available');
    const juegos=async cookie=>(await manda('/api/duelo',{action:'juegos',player:quién},cookie)).data.games.map(uno=>uno.name);
    assert.deepEqual(await juegos(''),['Estimación','Ascensión','Traza la tendencia','Archivo Vivo']);assert.deepEqual(await juegos(EN),['Estimation','Ascent','Trace the Trend','Living Archive']);
    // Sin apodo, el duelo guarda «Jugador» y cada uno lo lee en su idioma. El apodo que escribe un jugador no se toca.
    const {id,code}=(await manda('/api/duelo',{action:'crear',player:quién},EN)).data,otro=randomUUID();await manda('/api/duelo',{action:'unirse',player:otro,code,name:'Estimación'});
    assert.deepEqual((await store.duels.get(id)).state.players.map(uno=>uno.name),['Jugador','Estimación']);
    const nombres=async cookie=>(await manda('/api/duelo',{action:'estado',player:otro,id},cookie)).data.players.map(uno=>uno.name);
    assert.deepEqual(await nombres(''),['Jugador','Estimación']);assert.deepEqual(await nombres(EN),['Player','Estimación']);
  }
  {
    // Un reto del chat se guarda igual lo mande quien lo mande, y cada amigo lo lee en su idioma.
    const social=createSocial({store:fileSocial(),scope:'publico',now:()=>ahora}),chats=[];
    for(const [uno,otro,idioma] of [['a','b','es'],['c','d','en']]){
      for(const alguien of [uno,otro])await social(alguien,{action:'activar',name:alguien});
      const {invite}=(await social(otro,{action:'amigos'})).body,{friend}=(await social(uno,{action:'agregar',code:invite})).body;
      const reto=await conIdioma(idioma,()=>social(uno,{action:'retar',id:friend.id,message:randomUUID(),game:'traza',code:'ABC234'}));assert.equal(reto.status,200);
      const lee=async suyo=>(await conIdioma(suyo,()=>social(otro,{action:'chat',id:friend.id}))).body.messages[0].text;
      chats.push([await lee('es'),await lee('en')]);
    }
    for(const uno of chats)assert.deepEqual(uno,['Te reto a un duelo de Traza la tendencia.','I challenge you to a Trace the Trend duel.']);
    // Los avisos enteros: el de un reto y el del resumen, en el idioma de quien los recibe.
    const vistos=[],tardes=[],aparato={id:'a',vinculo:'v',tipo:'ios',zona:'Europe/Madrid',visto:ahora},perfil=(player_hash,name)=>({player_hash,name,show_activity:true});
    const avisos=createAvisos({scope:'publico',now:()=>ahora,log:error=>{throw Error(error)},idiomaDeJugador:async uno=>uno==='ana'?'en':'es',push:{ios:true,send:async(todos,{titulo,texto,idioma,tarde})=>{vistos.push(titulo+' / '+texto);tardes.push([idioma,tarde]);return todos.map(()=>'ok')}},
      moderation:{silenced:async()=>false,blocked:async()=>new Set()},leagues:{results:async quienes=>Object.fromEntries(quienes.map(uno=>[uno,Object.fromEntries([-1,0].map(n=>[new Date(ahora+n*86400000).toISOString().slice(0,10),['ana','beto'].includes(uno)?2:1]))]))},
      social:{friends:async()=>['x','y','z'].map(uno=>({first_player:'ana',second_player:uno})),profiles:async()=>[perfil('x','Caro'),perfil('y','Dani'),perfil('z','Eva')]},
      store:{ready:async()=>{},purge:async()=>{},prefs:async()=>({duelo:'sí',superado:'sí'}),devices:async()=>[aparato],wait:async()=>{},reserve:async()=>1,release:async()=>{},waiting:async function*(){},overtaken:async function*(){yield [{player:'ana',zona:'Europe/Madrid'}]}}});
    const turno=PHRASES.duelo[Date.parse(real.id)/86400000%7],rellena=(frase,n,j)=>frase.replace('{n}',n).replace('{j}',j);
    await avisos.challenge({from:'x',to:'ana',name:'',game:'traza',code:'ABC234'});await en(()=>avisos.challenge({from:'x',to:'beto',name:'',game:'traza',code:'ABC234'}));
    const suyas=inglés['srv-avisos'];
    assert.deepEqual(vistos.splice(0),[turno.map(una=>rellena(suyas[una],'A friend','Trace the Trend')).join(' / '),turno.map(una=>rellena(una,'Un amigo','Traza la tendencia')).join(' / ')]);
    // Y lo que enseña el navegador si el reto llega tarde.
    assert.deepEqual(tardes.splice(0),[['en',{titulo:"You've been challenged to a duel",texto:'That challenge has expired. You can send one back.'}],['es',{titulo:'Te han retado a un duelo',texto:'Ese reto ya ha caducado. Puedes devolverlo.'}]]);
    const hora=ahora;ahora=[17,18].map(h=>Date.parse(`${real.id}T${h}:10:00Z`)).find(uno=>new Intl.DateTimeFormat('es-ES',{hour:'numeric',timeZone:'Europe/Madrid'}).format(uno)==='19');aparato.visto=ahora;
    await avisos.tick();ahora=hora;assert.equal(vistos.length,1);assert.match(vistos[0],/Caro and 2 more friends finished ahead/);assert.deepEqual(tardes,[['en',undefined]]);
    // La misma cantidad de huecos con nombre en las dos lenguas.
    for(const [es,suya] of Object.entries(suyas))assert.deepEqual((suya.match(/\{\w+\}/g)||[]).sort(),(es.match(/\{\w+\}/g)||[]).sort(),es);
    // Una sanción lleva la fecha en su idioma, y a quien juega en inglés le vale el nombre que ha visto.
    const moderación=createModeration({store:{sanction:async()=>Date.parse('2027-01-05T12:00:00Z'),blocks:async()=>[{blocker:'a',blocked:'b',id:'1',name:'Jugador'}]},now:()=>Date.parse('2027-01-01T12:00:00Z')});
    assert.equal((await moderación.silenced('a')).body.error,'No puedes escribir hasta el 5 de enero de 2027 por incumplir las normas.');assert.equal((await en(()=>moderación.silenced('a'))).body.error,"You broke the rules, so you can't write until January 5, 2027.");
    const lista=()=>moderación.handle({player:'a'},{action:'bloqueados'});assert.equal((await lista()).body.blocked[0].name,'Jugador');assert.equal((await en(lista)).body.blocked[0].name,'Player');
    // Bloquear desde el Circuito a quien no tiene código ni apodo guarda «Jugador» y devuelve el nombre en el idioma del jugador.
    const link={invitee:'a',inviter:'b',linkedAt:0},guardado=[];
    const modCircuito=createModeration({store:{blocks:async()=>[],block:async row=>{guardado.push(row)},report:async()=>({id:1})},sources:{referrals:{linkOf:async()=>link,linksOf:async()=>[],profiles:async()=>({})}}});
    const bloq=await en(()=>modCircuito.handle({player:'a',account:true},{action:'bloquear',kind:'circuito',id:createHash('sha256').update('circuito:a:b').digest('hex').slice(0,12)}));
    assert.deepEqual([guardado[0].name,bloq.body.name],['Jugador','Player']);
  }
  // ---------- La economía, los rangos, las ligas y el Salón ----------
  {
    const dos=async(pide,es,suyo)=>{assert.deepEqual(await conIdioma('es',pide),es);assert.deepEqual(await en(pide),suyo)};
    const {market}=createMarket({community:{},now:()=>ahora,today:()=>'2027-01-10',standingOf:async uno=>uno==='nueva'?{level:20,wait:3}:{level:20,wait:0}}),yo={player:'a',account:{email:'a@b.es'}};
    const falla=async(data,quién=yo)=>(await market(data,quién)).body.error;
    await dos(()=>falla({action:'retirar'}),'Anuncio no válido','Invalid listing');
    await dos(()=>falla({action:'comprar-anuncio',listing:1},{...yo,player:'nueva'}),'Se puede comprar a otros jugadores con 7 días de cuenta: faltan 3 días.','You can buy from other players once your account is 7 days old: 3 days to go.');
    // El pase: un error de siempre, los nombres y los hitos en cada idioma, y lo guardado, igual en los dos.
    const premio=async cookie=>(await manda('/api/progreso',{action:'pase-recoger',level:30,track:'free',season:'t1'},cookie)).data.error,pedido=[await premio('quien=ana'),await premio('quien=ana; '+EN)];
    assert.equal(typeof pedido[0],'string');assert.equal(pedido[1],inglés['srv-comunidad'][pedido[0]]);
    const pase=()=>{const stats={};passBox(stats,'2027-02-10');stats.pass.c.wins=1;const vista=passView(stats,{today:'2027-02-10',plus:true}),hito=vista.chains.find(uno=>uno.id==='numero-estrella');return [vista.season.name,hito.name,hito.text,JSON.stringify(stats)]};
    const guardadoAsí=pase()[3];
    await dos(async()=>pase(),['La feria del buen ojo','Número estrella','Gana 1 duelo. Faraday-bot también vale',guardadoAsí],['The Keen Eye Fair','Star act','Win 1 duel. Faraday-bot counts too',guardadoAsí]);
    // Los rangos, con los nombres del glosario. Dentro del duelo se guardan en español.
    assert.deepEqual(await en(async()=>RANKS.map((_,i)=>rangoVisto(rankOf(i*300)).name)),['Bronze','Silver','Gold','Number Cruncher','Estimator','PhD Candidate','Eminence','Scientist']);
    const ranks=memoryRanks(),clasificatorias=createRanked({ranks});await ranks.settle('a','d',()=>({record:{...fresh(),rating:TOP+5,games:9},outcome:{}}),{name:'Jugador',avatar:{}});await ranks.settle('b','d',()=>({record:{...fresh(),rating:450,games:9},outcome:{}}),{name:'Bea',avatar:{}});
    const suRango=async uno=>{const {rank,top}=(await clasificatorias.mine(uno)).body;return [rank.label,top[0].name]};
    await dos(()=>suRango('a'),['Científico','Jugador'],['Scientist','Player']);await dos(()=>suRango('b'),['Plata II','Jugador'],['Silver II','Player']);await dos(()=>suRango('c'),['Sin clasificar','Jugador'],['Unranked','Player']);
    await dos(async()=>(await clasificatorias.snapshot('b')).label,'Plata II','Plata II');
    // Una liga guarda «Jugador» y «Liga» (retirada por una denuncia) y cada uno los lee en su idioma.
    const almacén=memoryLeagues(),ligas=createLeagues({leagues:almacén,now:()=>ahora}),player=randomUUID(),creada=(await en(()=>ligas.handle({action:'crear',player,leagueName:'Los Rayo'}))).body;
    assert.deepEqual([creada.name,creada.rows[0].name],['Los Rayo','Player']);await almacén.retitle(creada.code,'Liga');
    const liga=await almacén.byCode(creada.code);assert.deepEqual([liga.name,liga.members[0].name],['Liga','Jugador']);
    await dos(async()=>{const vista=(await ligas.handle({action:'ver',player,code:creada.code})).body;return [vista.name,vista.rows[0].name]},['Liga','Jugador'],['League','Player']);
    await dos(async()=>(await ligas.handle({action:'crear',player})).body.error,'Ponle un nombre a la liga','Give the league a name');
    // El apodo automático lleva número: se guarda en español y cada uno lo lee en su idioma.
    const número=(await ligas.handle({action:'crear',player:randomUUID(),name:'Jugador 746',leagueName:'Voltios'})).body.code;assert.equal((await almacén.byCode(número)).members[0].name,'Jugador 746');
    await dos(async()=>(await ligas.handle({action:'crear',player:randomUUID(),name:'Jugador 746',leagueName:'Voltios'})).body.rows[0].name,'Jugador 746','Player 746');
    // La pantalla del Salón reconoce este error por su código, no por su texto.
    const salón=createCasino({store:{},social:{profile:async()=>null},scope:'publico'}),{status,body}=await salón('a',{action:'pulse'});assert.deepEqual([status,body.error.startsWith('Activa'),body.code],[409,true,'perfil-amigos']);
    await dos(async()=>(await salón('a',{action:'pulse'})).body,body,{error:'Turn on your friends profile to enter the shared Lounge.',code:'perfil-amigos'});
    // El lunes de la comunidad: el tema y el autor sin apodo, traducidos; el que tiene apodo y la pregunta, como están.
    const autores=['Jugador','Cuenta borrada','Ana'],lunes={id:'2027-01-04',name:'lunes',theme:'Preguntas de la comunidad',questions:autores.map((name,i)=>({id:'comunidad-'+i,title:'¿Cuántos?',author:{name,avatar:{}}}))},copia=structuredClone(lunes);
    const lee=async()=>{const día=traducirDía(lunes);return [día.theme,...día.questions.map(q=>q.author.name),día.questions[0].title]};
    await dos(lee,['Preguntas de la comunidad',...autores,'¿Cuántos?'],['Community questions','Player','Deleted account','Ana','¿Cuántos?']);assert.deepEqual(lunes,copia);
  }
  // Lo que se lee en marcha viaja con la función de Vercel, y el campo no pasa de lo que admite.
  const {includeFiles}=JSON.parse(fs.readFileSync(new URL('../vercel.json',import.meta.url),'utf8')).functions['api/index.mjs'];
  assert(includeFiles.includes('content/en/**/*.json'));assert(includeFiles.length<=256);
  console.log('Idioma del servidor: petición, etiquetas, preguntas, duelos, reto extra y avisos, bien.');
}finally{fs.rmSync(carpeta,{recursive:true,force:true})}
