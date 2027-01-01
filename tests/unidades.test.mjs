// Prueba la unidad elegida al responder (dist/unidades.js) y cómo la usan el reto (dist/app.js) y los duelos (dist/duel.js): qué sale marcado, qué se
// recuerda, qué cifra se envía con el botón y al acabarse el tiempo, y en qué unidad se enseña el resultado. Sin navegador.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8').replace(/\r/g,''),app=read('app.js');
const cut=(from,to)=>{const a=app.indexOf(from),b=app.indexOf(to,a);assert.ok(a>=0&&b>a,`dist/app.js ya no tiene «${from}» donde se esperaba`);return app.slice(a,b)};
const plano=value=>JSON.parse(JSON.stringify(value));
// Las etiquetas de idioma de cada archivo. En español, lo mismo que sin ellas; en inglés, con el diccionario de verdad.
let INGLES;vm.runInNewContext(read('i18n/en.js'),{I18n:{cargar:(_,todo)=>INGLES=todo,pagina(){}}});
const faltan=new Set(),ETIQUETAS="const tApp=etiqueta('app'),tCommunity=etiqueta('community');";
function idiomaDe(ctx,idioma='es'){
  const de=espacio=>(s,...v)=>{const suelto=typeof s==='string';if(idioma==='es')return suelto?s:String.raw({raw:s},...v);
    const clave=suelto?s:s.reduce((todo,uno,i)=>`${todo}{${i-1}}${uno}`),texto=INGLES[espacio]?.[clave];if(!texto){faltan.add(espacio+'|'+clave);return suelto?s:String.raw({raw:s},...v)}
    return texto.replace(/\{(\d+)\}/g,(_,n)=>v[n])};
  ctx.etiqueta=de;if(idioma!=='es')ctx.I18n={idioma,locale:'en-US',de};
}
// Pasar el mismo `storage` a otra página equivale a recargar.
function page({storage={},languages=['es-ES'],broken=false,idioma='es'}={}){
  const sent=[],toasts=[],help={textContent:''},form={opcion:undefined,querySelector:()=>form.opcion===undefined?null:{dataset:{unidad:form.opcion}}},field={value:'',focus(){}};
  const ctx={Intl,console,navigator:{language:languages[0],languages},sent,toasts,help,form,field,
    localStorage:{getItem:key=>storage[key]??null,setItem(key,value){if(broken)throw Error('lleno');storage[key]=String(value)},removeItem(key){delete storage[key]}},
    document:{addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]},addEventListener(){},
    $:selector=>({'#guess-input':field,'#guess-form':form,'#guess-help':help})[selector]||{hidden:true}};
  ctx.window=ctx;idiomaDe(ctx,idioma);vm.createContext(ctx);vm.runInContext(ETIQUETAS,ctx);
  for(const name of ['medidas.js','unidades.js','pistas.js'])vm.runInContext(read(name),ctx,{filename:'dist/'+name});
  vm.runInContext(`let activeDay=null,activeIndex=0;const clockKey=(day,index)=>day.id+':'+index;let guesses=[];
    const getGuesses=()=>guesses,saveGuesses=(day,list)=>{guesses=list;sent.push(list.at(-1))},syncGame=()=>{},adOpen=()=>false,dailyInFront=()=>true,toggleWorkspace=()=>{},showToast=text=>toasts.push(text);
    const unanswered=guess=>guess==null,showClosed=()=>{},notifyProgress=()=>{},todayKey='',PAUSE_SECONDS=60;
    ${cut('const DRAFTS=','// Se acabó el tiempo')}
    ${cut('function timeUp(','const timeUpNote')}const timeUpNote=(index,guess)=>guess===null?'sin cifra':'se envía';
    ${cut('const claveUnidad=','function sayResult')}
    ${cut('// La casilla de la cifra, la misma','// Las cifras escritas (o el ejemplo)')}
    let sendingGuess=false,finishedNow=null;${cut('async function commitGuess','// Pista de la pregunta')}
    const abre=(q,extra={})=>{activeDay={id:'dia',questions:[q],...extra};activeIndex=0;guesses=[]};`,ctx,{filename:'dist/app.js'});
  ctx.document.querySelector=selector=>selector==='#game-shell'?{hidden:false}:null;
  const shell=ctx.$;ctx.$=selector=>selector==='#game-shell'?{hidden:false}:shell(selector);
  const run=code=>vm.runInContext(code,ctx),open=(q,extra)=>{ctx.q=q;ctx.extra=extra;run('abre(q,extra)')};
  return {U:ctx.Unidades,Pistas:ctx.Pistas,ctx,storage,sent,toasts,help,run,open,
    submit(texto,opcion){field.value=texto;form.opcion=opcion;run('submitGuess({preventDefault(){}})')},
    draft(texto,opcion){ctx.t=texto;ctx.o=opcion;run("setDraft('dia:0',t,o)")},timeUp(){run('timeUp(activeDay,0)')},
    result(guess){ctx.g=guess;return plano(run('enSuUnidad(q,g)'))}};
}
const metros={id:'m',unit:'metros',answer:452},km={id:'k',unit:'km',answer:66},toallas={id:'t',unit:'toallas',answer:33333},anos={id:'a',unit:'años',answer:2549},grados={id:'g',unit:'°C',answer:37},veces={id:'v',unit:'veces',answer:2};

{ // Qué sale marcado: la original o su pareja, según el idioma o el sistema elegido antes. La unidad no se recuerda.
  assert.equal(page().U.abrir(metros),'m');
  const us=page({languages:['en-US','es']});assert.equal(us.U.abrir(metros),'pie');assert.equal(us.U.abrir(km),'milla');assert.equal(us.U.abrir(toallas),'unidad');
  const one=page();one.U.elegir(metros,'pie');
  assert.deepEqual(JSON.parse(one.storage['casi-casi:unidades']),{sistema:'imperial'});
  const again=page({storage:one.storage});assert.equal(again.U.abrir(metros),'pie');assert.equal(again.U.abrir(km),'milla','La pareja de cada una, no la última');assert.equal(again.U.abrir(anos),'ano');
  again.U.elegir(km,'milla');assert.equal(again.U.abrir(metros),'pie','Tras unas millas, los metros salen en pies');
  again.U.elegir(anos,'siglo');assert.equal(again.U.abrir(anos),'ano','Los siglos no se recuerdan');assert.equal(again.U.sistema(),'imperial','Un siglo no es de ningún sistema');
  again.U.elegir(km,'m');assert.deepEqual(JSON.parse(one.storage['casi-casi:unidades']),{sistema:'metrico'});assert.equal(again.U.abrir(km),'km','Vuelve a la original, no a los metros elegidos');assert.equal(again.U.abrir(metros),'m');
  const vieja=page({storage:{'casi-casi:unidades':'{"sistema":"metrico","ultimas":{"longitud":"milla"}}'}});assert.equal(vieja.U.abrir(km),'km','Lo que guardaba la regla de antes no cuenta');
  again.U.elegir(toallas,'millones');assert.equal(again.U.abrir(toallas),'unidad','Las escalas no se recuerdan');
  again.U.elegir(metros,'docenas');assert.equal(again.U.sistema(),'metrico','Una opción que no es de la pregunta no hace nada');
  for(const roto of ['no es json','[]','{"sistema":"x","ultimas":7}','null'])assert.equal(page({storage:{'casi-casi:unidades':roto}}).U.abrir(metros),'m',roto);
  const lleno=page({broken:true});lleno.U.elegir(metros,'pie');assert.equal(lleno.U.abrir(metros),'pie','Sin sitio donde guardar, dura hasta cerrar');
}

{ // Al confirmar se envía la cifra en la unidad de la pregunta.
  const p=page();
  p.open(metros);p.submit('5','pie');assert.deepEqual(p.sent,[1.524]);const {real,...rest}=p.result(1.524);assert.deepEqual(rest,{opcion:'pie',tu:{cifra:5,unidad:'pies'},original:{cifra:452,unidad:'metros'}});
  assert.equal(real.unidad,'pies');assert.ok(Math.abs(real.cifra-452/.3048)<1e-6);
  p.open(toallas);p.submit('40','miles');assert.equal(p.sent.at(-1),40000);assert.equal(p.result(40000).tu.unidad,'miles de toallas');
  p.open(veces);p.submit('3',undefined);assert.equal(p.sent.at(-1),3,'Sin selector, tal cual');assert.equal(p.result(3).original,null);
  p.open(grados);p.submit('20','f');assert.equal(p.sent.length,3,'20 °F son grados bajo cero: no se envía');assert.match(p.help.textContent,/cifra mayor/);
  p.submit('0','f');assert.match(p.help.textContent,/mayor que cero/);p.submit('98,6','f');assert.equal(p.sent.at(-1),37);
}

{ // Al acabarse el tiempo se envía el borrador, en la unidad en la que se escribió.
  const p=page();p.open(metros);p.draft('5','milla');
  const later=page({storage:p.storage});later.open(metros);later.timeUp();assert.deepEqual(later.sent,[8046.72]);assert.deepEqual(later.toasts,['se envía']);
  assert.equal(later.result(8046.72).tu.cifra,5);assert.equal(later.run("getDraft('dia:0').texto"),'','El borrador se borra al enviarse');
  // Un borrador de antes de poder elegir era de la unidad original, aunque ahora la preferida sea otra.
  const old=page({storage:{'casi-casi:borradores':'{"dia:0":"5"}'},languages:['en-US']});old.open(metros);old.timeUp();assert.deepEqual(old.sent,[5]);
  const cold=page();cold.open(grados);cold.draft('20','f');cold.timeUp();assert.deepEqual(cold.sent,[null],'Bajo cero queda sin respuesta');
  const blank=page();blank.open(metros);blank.draft('','pie');assert.deepEqual(plano(blank.run("getDraft('dia:0')")),{texto:'',opcion:'pie'},'La unidad elegida se recuerda sin cifra');blank.timeUp();assert.deepEqual(blank.sent,[null]);
  blank.run("setDraft('x','');setDraft('x','7')");assert.deepEqual(plano(blank.run("getDraft('x')")),{texto:'7'});
}

{ // El resultado: si no se sabe la unidad, o la respuesta guardada ya no es esa, todo en la original.
  const p=page();p.open(metros);p.submit('5','pie');
  assert.deepEqual(p.result(300),{opcion:'m',tu:{cifra:300,unidad:'metros'},real:{cifra:452,unidad:'metros'},original:null});
  assert.equal(p.result(null).original,null);assert.equal(p.result(1.5240000000001).opcion,'pie','El redondeo del servidor no cuenta');
  p.open(metros,{practice:true});assert.equal(p.result(1.524).original,null,'La práctica se apunta aparte');
  p.open(metros);p.submit('7','m');assert.equal(p.storage['casi-casi:respondido-en'],'{}','En la original no hace falta apuntar nada');
  for(let i=0;i<950;i++)p.U.apuntar('n'+i,metros,'pie',5,1.524);const all=Object.keys(JSON.parse(p.storage['casi-casi:respondido-en']));assert.equal(all.length,900);assert.equal(all.at(-1),'n949');
}

{ // El selector y la pista.
  const {U,Pistas,ctx}=page(),html=U.control(metros,'pie','guess-input');
  assert.match(html,/role="combobox"/);assert.equal((html.match(/role="option"/g)||[]).length,5);assert.match(html,/data-opcion="pie" aria-label="pies" aria-selected="true"/);assert.equal((html.match(/aria-selected="true"/g)||[]).length,1);
  assert.equal(U.control(veces,'unidad','guess-input'),'<span class="guess-unit">veces</span>');
  const boton=(q,opcion)=>U.control(q,opcion,'i').match(/unidad-nombre">([^<]*)/)[1],lista=q=>[...U.control(q,'unidad','i').matchAll(/<\/svg>([^<]+)<\/span>/g)].map(m=>m[1]).join();
  assert.equal(boton(toallas,'miles'),'miles de toallas');assert.equal(boton(toallas,'unidad'),'toallas');assert.equal(boton({id:'d',unit:'miles de millones de dólares'},'milmillones'),'miles de millones de dólares');assert.equal(boton(metros,'km'),'km');
  assert.equal(lista(toallas),'toallas,miles,millones,miles de millones','La lista sigue con los nombres cortos');
  assert.match(U.etiqueta(km,'milla','guess-input'),/en <span data-unidad-dicha>millas<\/span>/);assert.ok(!U.control({id:'x',unit:'<b>cosas'},'unidad','i').includes('<b>'));
  ctx.localStorage.setItem('casi-casi:pistas','{}');
  const hint=(q,opcion)=>{const line={};ctx.document.getElementById=()=>line;Pistas.enUnidad(q,opcion);return line.innerHTML};
  assert.equal(hint(metros,'m'),'La respuesta está <b>entre 100 y 1.000</b> metros.');assert.equal(hint(metros,'pie'),'La respuesta está <b>entre 328 y 3.280</b> pies.');
  assert.equal(hint(toallas,'miles'),'La respuesta está <b>entre 10.000 y 100.000</b> toallas.','Las escalas dejan la pista como estaba');
  assert.equal(hint({...km,answer:4e6},'milla'),'La respuesta está <b>entre 621.000 y 6,21 millones</b> de millas.');
}
{ // En los duelos: lo que se envía, lo que queda a medias y las cifras de cada uno en tu unidad.
  const duelo=read('duel.js'),trozo=(from,to)=>{const a=duelo.indexOf(from),b=duelo.indexOf(to,a);assert.ok(a>=0&&b>a,`dist/duel.js ya no tiene «${from}» donde se esperaba`);return duelo.slice(a,b)};
  const mesa=(q,{storage={},pestana={}}={})=>{
    const p=page({storage}),{ctx}=p;ctx.sessionStorage={getItem:key=>pestana[key]??null,setItem(key,value){pestana[key]=value}};
    ctx.casilla=ctx.field;ctx.caja=ctx.form;ctx.q=q;
    vm.runInContext(`{const t=etiqueta('duel'),$=s=>s==='#duel-guess'?casilla:s==='#duel-form'?caja:s==='#duel-help'?help:null,KEY='casi-casi:duelo:',enviado=[];
      const escapeHtml=String,rounded=n=>new Intl.NumberFormat('es-ES',{maximumSignificantDigits:3,useGrouping:'always'}).format(n),format=(n,digits=2)=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:digits,useGrouping:'always'}).format(n);
      let duel={id:'d',you:1,phase:'question',round:{number:2,question:q}},busy=false;const playsGame=()=>false,call=async(action,{guess})=>{enviado.push(guess);return {ok:false,status:0,data:{}}},tell=()=>{},UNSENT='';
      ${trozo('  const claveUnidad=','  function renderAnswerBox(')}${trozo('  const typed=','  async function poll')}${trozo('  async function submit(','  // Chat de la partida')}
      globalThis.D={enviado,typed,submit,apuntaBorrador,leeBorrador,ronda(n){duel.round.number=n},ver:(guess,seat,mia)=>{const suya=enTuUnidad(2,q,q.answer,mia);return {...cifraDe(guess,seat,q,suya),real:suya.real.unidad}}}}`,ctx,{filename:'dist/duel.js'});
    return {...p,D:ctx.D,pestana,pon(texto,opcion){ctx.field.value=texto;ctx.form.opcion=opcion}};
  };
  const m=mesa(metros);m.pon('5','pie');await m.D.submit();assert.deepEqual(plano(m.D.enviado),[1.524]);
  assert.deepEqual(plano(m.D.ver(1.524,1,1.524)),{texto:'5',unidad:'pies',original:'<small class="en-original">1,524 metros</small>',real:'pies'},'La tuya, como la escribiste, aunque se perdiera la respuesta del servidor');
  assert.deepEqual(plano(m.D.ver(500,0,1.524)),{texto:'1.640',unidad:'pies',original:'<small class="en-original">500 metros</small>',real:'pies'},'La del rival, en tu unidad');
  assert.deepEqual(plano(m.D.ver(64.37376,0,null)),{texto:'64,37',unidad:'metros',original:'',real:'metros'},'Sin respuesta tuya, en la de la pregunta');
  const k=mesa(km);k.pon('40','milla');const fin=k.D.typed();assert.equal(fin.guess,64.37376);await k.D.submit(null,fin.guess,fin);assert.deepEqual(plano(k.D.enviado),[64.37376],'Al acabarse el tiempo');assert.equal(k.D.ver(64.37376,1,64.37376).texto,'40');
  const g=mesa(grados);g.pon('20','f');assert.equal(g.D.typed(),null);await g.D.submit();assert.equal(g.D.enviado.length,0);assert.match(g.help.textContent,/no pasa de cero/);
  const b=mesa(metros);b.pon('5','pie');b.D.apuntaBorrador();const otra=mesa(metros,{pestana:b.pestana});assert.equal(otra.U.abrir(metros,otra.D.leeBorrador()),'pie');assert.equal(otra.D.leeBorrador().texto,'5','Al recargar sigue la cifra con su unidad');
  otra.D.ronda(3);assert.equal(otra.D.leeBorrador(),null,'Otra ronda empieza vacía');
  const lleno=page();for(let i=0;i<900;i++)lleno.U.apuntar(i<5?'duelo:d:'+i:'r'+i,metros,'pie',5,1.524);lleno.U.apuntar('duelo:e:1',metros,'pie',5,1.524);const quedan=Object.keys(JSON.parse(lleno.storage['casi-casi:respondido-en']));
  assert.equal(quedan.length,900);assert.ok(!quedan.includes('duelo:d:0')&&quedan.includes('duelo:e:1')&&quedan.includes('r5'),'Sobran antes las rondas viejas de duelos que las del reto');
}
assert.match(read('community.js'),/LEAVING=.*respondido-en\$/,'Al salir de la cuenta no queda en qué unidad respondió');

// ---------- Con pantalla: el HTML que se pinta de verdad, clics y teclas sobre él y los escuchadores de app.js y duel.js.
// Un DOM mínimo, solo con lo que usan esos trozos; no hay navegador.
function dom(){
  const VACIOS=new Set(['input','img','br','wbr']),texto=t=>t.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
  const encaja=(el,simple)=>{
    const trozos=simple.match(/^[a-z0-9]+|[#.][\w-]+|\[[^\]]+\]/gi)||[];
    return trozos.every(t=>{
      if(t[0]==='#')return el.attrs.id===t.slice(1);
      if(t[0]==='.')return el.clases().includes(t.slice(1));
      if(t[0]!=='[')return el.tag===t;
      const [,nombre,valor]=/^\[([\w-]+)(?:="?([^"\]]*)"?)?\]$/.exec(t);return nombre in el.attrs&&(valor===undefined||el.attrs[nombre]===valor);
    });
  };
  class El{
    constructor(tag,attrs={}){Object.assign(this,{tag,attrs,hijos:[],parent:null,style:{},escuchas:{},value:attrs.value||'',selectionStart:null,selectionEnd:null,offsetHeight:0})}
    clases(){return (this.attrs.class||'').split(/\s+/).filter(Boolean)}
    get id(){return this.attrs.id}
    get isConnected(){return this.tag==='body'||!!this.parent?.isConnected}
    get hidden(){return 'hidden' in this.attrs}
    set hidden(v){if(v)this.attrs.hidden='';else delete this.attrs.hidden}
    get classList(){const el=this,pon=(c,si)=>{const set=new Set(el.clases());si?set.add(c):set.delete(c);el.attrs.class=[...set].join(' ')};
      return {add:c=>pon(c,true),remove:c=>pon(c,false),toggle:(c,si=!el.clases().includes(c))=>pon(c,si),contains:c=>el.clases().includes(c)}}
    get dataset(){const attrs=this.attrs,clave=p=>'data-'+p.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());return new Proxy({},{get:(_,p)=>attrs[clave(p)],set:(_,p,v)=>(attrs[clave(p)]=String(v),true)})}
    get textContent(){return this.hijos.map(h=>typeof h==='string'?h:h.textContent).join('')}
    set textContent(v){this.hijos=[String(v)]}
    set innerHTML(html){
      this.hijos=[];let en=this;
      for(const [,cierra,tag,atributos,solo,suelto] of html.matchAll(/<(\/?)([a-zA-Z0-9]+)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g)){
        if(suelto!==undefined){en.hijos.push(texto(suelto));continue}
        if(cierra){if(en.tag===tag)en=en.parent;continue}
        const el=new El(tag,Object.fromEntries([...atributos.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map(m=>[m[1],texto(m[2]??'')])));
        el.parent=en;en.hijos.push(el);if(!solo&&!VACIOS.has(tag))en=el;
      }
    }
    todos(){return this.hijos.flatMap(h=>typeof h==='string'?[]:[h,...h.todos()])}
    matches(selector){return selector.split(',').some(uno=>{const partes=uno.trim().split(/\s+/);if(!encaja(this,partes.pop()))return false;let arriba=this.parent;for(const parte of partes.reverse()){while(arriba&&!encaja(arriba,parte))arriba=arriba.parent;if(!arriba)return false;arriba=arriba.parent}return true})}
    querySelectorAll(selector){return this.todos().filter(el=>el.matches(selector))}
    querySelector(selector){return this.querySelectorAll(selector)[0]||null}
    closest(selector){for(let el=this;el;el=el.parent)if(el.matches(selector))return el;return null}
    setAttribute(n,v){this.attrs[n]=String(v)}removeAttribute(n){delete this.attrs[n]}getAttribute(n){return this.attrs[n]??null}
    addEventListener(tipo,fn){(this.escuchas[tipo]||=[]).push(fn)}
    dispatchEvent(e){return lanza(this,e)}
    focus(){}scrollIntoView(){}setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b}getBoundingClientRect(){return {top:0,bottom:0,left:0,right:0,width:0,height:0}}
  }
  class Evento{
    constructor(type,{detail,key}={}){Object.assign(this,{type,detail,key,defaultPrevented:false,parado:false})}
    preventDefault(){this.defaultPrevented=true}stopImmediatePropagation(){this.parado=true}stopPropagation(){this.parado=true}
  }
  const body=new El('body'),captura={},burbuja={};
  const document={addEventListener(tipo,fn,enCaptura){(((enCaptura?captura:burbuja)[tipo])||=[]).push(fn)},querySelector:s=>body.querySelector(s),querySelectorAll:s=>body.querySelectorAll(s),getElementById:id=>body.querySelector('#'+id)};
  function lanza(destino,e){
    e.target=destino;const llama=lista=>{for(const fn of lista||[]){if(e.parado)return;fn(e)}};
    llama(captura[e.type]);for(let el=destino;el&&!e.parado;el=el.parent)llama(el.escuchas[e.type]);llama(burbuja[e.type]);return !e.defaultPrevented;
  }
  return {document,body,Evento,CustomEvent:class extends Evento{},El};
}
// Una pantalla con el reto o con un duelo corriendo sobre ese DOM.
function pantalla({storage={},pestana={},languages=['es-ES'],broken=false,idioma}={}){
  const D=dom(),ctx={Intl,console,navigator:{language:languages[0],languages},document:D.document,CustomEvent:D.CustomEvent,Event:D.Evento,addEventListener(){},
    localStorage:{getItem:key=>storage[key]??null,setItem(key,value){if(broken)throw Error('lleno');storage[key]=String(value)},removeItem(key){delete storage[key]}},
    sessionStorage:{getItem:key=>pestana[key]??null,setItem(key,value){pestana[key]=value}}};
  ctx.window=ctx;idiomaDe(ctx,idioma);vm.createContext(ctx);vm.runInContext(ETIQUETAS,ctx);
  D.body.innerHTML='<div id="game-shell"><div id="game-content"></div></div><div id="workspace-panel" hidden></div><div id="duel-content"></div>';
  for(const name of ['medidas.js','unidades.js'])vm.runInContext(read(name),ctx,{filename:'dist/'+name});
  const $=s=>D.body.querySelector(s),run=code=>vm.runInContext(code,ctx);
  const clic=s=>{const el=$(s);assert.ok(el,`no se pinta «${s}»`);el.dispatchEvent(new D.Evento('mousedown'));el.dispatchEvent(new D.Evento('click'))};
  return {D,ctx,storage,pestana,$,run,clic,U:ctx.Unidades,
    escribe(s,valor){const input=$(s);input.value=valor;input.selectionStart=valor.length;input.dispatchEvent(new D.Evento('input'))},
    elige(opcion){clic('.unidad-boton');assert.equal($('.unidad-boton').getAttribute('aria-expanded'),'true');clic(`.unidad-opcion[data-opcion="${opcion}"]`)},
    tecla(tipo,s,key){const e=new D.Evento(tipo,{key});$(s).dispatchEvent(e);return e},
    unidad:()=>$('[data-unidad]').dataset.unidad,boton:()=>$('.unidad-nombre').textContent};
}
const trozoDe=(codigo,de,a)=>{const i=codigo.indexOf(de),j=codigo.indexOf(a,i+de.length);assert.ok(i>=0&&j>i,`ya no está «${de}» donde se esperaba`);return codigo.slice(i,j)};
const comunidad=read('community.js'),lineaDe=(codigo,de)=>trozoDe(codigo,de,'\n');
function reto(opciones){
  const p=pantalla(opciones);p.ctx.enviado=[];
  p.run(`let activeDay=null,activeIndex=0,justAnswered=false,dicho='',guesses=[],voz='';
    const $=s=>document.querySelector(s),clockKey=(day,index)=>day.id+':'+index,getGuesses=()=>guesses,saveGuesses=(day,list)=>{guesses=list;enviado.push(list.at(-1))};
    const syncGame=()=>{},adOpen=()=>false,dailyInFront=()=>true,toggleWorkspace=()=>{},showToast=()=>{},showClosed=()=>{},notifyProgress=()=>{},todayKey='',PAUSE_SECONDS=60,unanswered=guess=>guess==null;
    const timerNote=()=>'',questionMedia=()=>'',authorLine=()=>'',awayClock=()=>'',explainMarkup=()=>'',populationMarkup=()=>'',archiveDays=()=>[],animateTimes=()=>0,loadDistribution=()=>{},watchFigure=()=>{},fitFigure=()=>{};
    const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),score=(a,b)=>Math.max(a/b,b/a),decir=(host,text)=>{voz=text},distancia=()=>'';
    ${lineaDe(app,'const format = ')}
    ${cut('const DRAFTS=','// Se acabó el tiempo')}
    ${cut('function timeUp(','const timeUpNote')}const timeUpNote=()=>'';
    ${cut('const claveUnidad=','// Tarjeta de respuesta')}
    ${cut('// Tarjeta de respuesta','// El multiplicador sube')}
    ${cut('// La casilla de la cifra, la misma','// Las cifras escritas (o el ejemplo)')}
    let sendingGuess=false,finishedNow=null;${cut('async function commitGuess','// Pista de la pregunta')}
    ${lineaDe(app,'function renderQuestion(){')}
    ${lineaDe(app,"$('#game-content').addEventListener('submit'")}
    ${lineaDe(app,"$('#game-content').addEventListener('input',")}
    ${lineaDe(app,"$('#game-content').addEventListener('faraday:unidad'")}
    ${trozoDe(comunidad,'// Por debajo de 1','function reasoningMarkup')}
    ${trozoDe(comunidad,'function distributionSvg(',"document.addEventListener('click',event=>{const button=event.target.closest('[data-refresh-distribution]')")}
    const abre=(q,extra={})=>{activeDay={id:'dia',questions:[q],...extra};activeIndex=0;guesses=[]};`);
  const abre=(q,extra)=>{p.ctx.q=q;p.ctx.extra=extra;p.run('abre(q,extra)')};
  return {...p,abre,
    pregunta(q,extra){abre(q,extra);p.run('renderQuestion()')},
    confirma(){p.$('#guess-form').dispatchEvent(new p.D.Evento('submit'))},
    borrador:()=>plano(p.run("getDraft('dia:0')")),
    resultado(guess){p.ctx.g=guess;p.run('guesses=[g];renderResult(guesses)')},
    grafica(q,guess){p.ctx.q=q;p.ctx.g=guess;const caja=p.$('#game-content');caja.innerHTML=p.run('distributionSvg(q,g,{bins:[1,2,3],low:-1,high:1,count:40,simulated:false})');
      const llano=t=>t.replace(/\s/g,' ');return {eje:caja.querySelectorAll('.axis-label').map(t=>llano(t.textContent)),pie:p.$('.axis-caption').textContent,dicho:p.$('.distribution-svg').getAttribute('aria-label')}}};
}
// Lo que dice la tarjeta del resultado, casilla a casilla: cifra y nombre juntos, para que no se cambie uno sin el otro.
const tarjeta=p=>{const [tu,real]=p.$('.ledger').hijos.filter(h=>typeof h!=='string'),de=(el,s)=>el.querySelector(s)?.textContent.replace(/\s/g,' ')??null;
  return {tu:[de(tu,'dd'),de(tu,'.ledger-unit')],real:[de(real,'dd'),de(real,'.ledger-unit')],original:de(real,'.ledger-original')}};

{ // Pulsar una opción de verdad: cambia lo que se envía, queda en el borrador y vuelve al repintar.
  const p=reto();p.pregunta(metros);assert.equal(p.unidad(),'m');assert.equal(p.boton(),'metros');
  p.escribe('#guess-input','5');assert.deepEqual(p.borrador(),{texto:'5',opcion:'m'});
  p.elige('pie');assert.equal(p.unidad(),'pie');assert.equal(p.boton(),'pies');assert.equal(p.$('.unidad-lista').hidden,true);
  assert.equal(p.$('#guess-input').value,'5','La cifra escrita no se toca');assert.deepEqual(p.borrador(),{texto:'5',opcion:'pie'},'La unidad nueva se guarda sin volver a escribir');
  p.confirma();assert.deepEqual(p.ctx.enviado,[1.524]);
  const antes=reto();antes.pregunta(metros);antes.elige('milla');antes.escribe('#guess-input','5');
  const despues=reto({storage:antes.storage});despues.pregunta(metros);assert.equal(despues.unidad(),'milla');assert.equal(despues.boton(),'millas');assert.equal(despues.$('#guess-input').value,'5');
  despues.confirma();assert.deepEqual(despues.ctx.enviado,[8046.72]);
}
{ // El resultado y la gráfica: cada cifra con el nombre de su unidad.
  const p=reto();p.pregunta(metros);p.elige('pie');p.escribe('#guess-input','5');p.confirma();
  p.resultado(1.524);assert.deepEqual(tarjeta(p),{tu:['5','pies'],real:['≈ 1.480','pies'],original:'452 metros'});
  assert.match(p.run('voz'),/La cifra real es 1\.480 pies, que son 452 metros/);
  const g=p.grafica(metros,1.524);assert.deepEqual(g.eje,['148,3','1,5 mil','14,8 mil']);assert.equal(g.pie,'real');assert.match(g.dicho,/Tu estimación 5; referencia 1\.482,94\./);
  const en=(q,opcion,cifra)=>{const otra=reto();otra.pregunta(q);otra.elige(opcion);otra.escribe('#guess-input',cifra);otra.confirma();return otra.grafica(q,otra.ctx.enviado[0])};
  const mil=en(toallas,'miles','30');assert.deepEqual(mil.eje,['3,3','33,3','333,3']);assert.equal(mil.pie,'real');
  const millon=en(toallas,'millones','1');assert.deepEqual(millon.eje,['0,00333','0,0333','0,333'],'Por debajo de 1, cifras significativas y no «0»');assert.equal(millon.pie,'real');assert.match(millon.dicho,/referencia 0,0333\./);
  const latidos={id:'l',unit:'latidos',answer:61920},tiny=en(latidos,'milmillones','3');
  assert.deepEqual(tiny.eje,['6,2 mil','61,9 mil','619,2 mil'],'Una escala que deja la cifra diminuta: el eje en la de la pregunta');assert.equal(tiny.pie,'real · en latidos');assert.match(tiny.dicho,/Tu estimación 3\.000\.000\.000; referencia 61\.920 latidos\./);
  const corto=en({id:'c',unit:'metros',answer:.4},'km','1');assert.deepEqual(corto.eje,['0,00004','0,0004','0,004'],'Una medida no es una escala: se convierte y no sale «0»');assert.equal(corto.pie,'real');
}
{ // Sin respuesta: la cifra real en la unidad que le habría salido marcada, con la original al lado.
  const us=reto({languages:['en-US']});us.abre(metros);us.resultado(null);
  assert.deepEqual(tarjeta(us),{tu:['—',null],real:['≈ 1.480','pies'],original:'452 metros'});assert.match(us.run('voz'),/^Sin respuesta\. La cifra real es 1\.480 pies, que son 452 metros/);
  const es=reto();es.abre(metros);es.resultado(null);assert.deepEqual(tarjeta(es),{tu:['—',null],real:['≈ 452','metros'],original:null});
  const elegido=reto();elegido.U.elegir(metros,'pie');assert.equal(elegido.U.resultado('m',km,null).real.unidad,'millas','Cuenta el sistema, no la unidad elegida');
  assert.equal(us.U.resultado('t',toallas,null).original,null);
}
{ // La práctica apunta en qué unidad se respondió, y su resultado la enseña.
  const p=reto();p.ctx.Continuations={answer:async(id,index,guess)=>({guesses:[guess]})};
  p.pregunta(metros,{practice:true,extraId:'x'});p.elige('pie');p.escribe('#guess-input','5');p.confirma();await new Promise(resolve=>setImmediate(resolve));
  p.resultado(1.524);assert.deepEqual(tarjeta(p).tu,['5','pies']);assert.deepEqual(Object.keys(JSON.parse(p.storage['casi-casi:respondido-en'])),['extra:m']);
}
{ // Con el espacio, Firefox hace el clic del botón al soltarlo: tras elegir, también se anula.
  const p=reto();p.pregunta(metros);
  assert.equal(p.tecla('keyup','.unidad-boton',' ').defaultPrevented,false,'Sin haber elegido, el espacio abre la lista como siempre');
  p.tecla('keydown','.unidad-boton','ArrowDown');p.tecla('keydown','.unidad-boton','ArrowDown');assert.equal(p.tecla('keydown','.unidad-boton',' ').defaultPrevented,true);
  assert.equal(p.unidad(),'km');assert.equal(p.tecla('keyup','.unidad-boton',' ').defaultPrevented,true);assert.equal(p.tecla('keyup','.unidad-boton',' ').defaultPrevented,false,'Solo ese');
}
{ // En inglés: las opciones y las cuentas salen de la unidad española (unitEs) y todo lo que se lee, de la inglesa.
  const meters={...metros,unit:'meters',unitEs:'metros'},towels={...toallas,unit:'towels',unitEs:'toallas'},money={id:'d',unit:'million dollars',unitEs:'millones de dólares',answer:50},heat={...grados,unitEs:'°C'};
  const lista=p=>p.D.body.querySelectorAll('.unidad-opcion').map(o=>[o.textContent,o.getAttribute('aria-label')].join('|'));
  const p=reto({idioma:'en'});p.pregunta(meters);assert.equal(p.boton(),'meters');assert.deepEqual(plano(lista(p)),['cm|centimeters','meters|meters','km|kilometers','feet|feet','miles|miles']);
  p.escribe('#guess-input','1,234.5');p.elige('pie');assert.equal(p.boton(),'feet');assert.equal(p.$('#guess-input').value,'1,234.5');assert.match(p.$('.sr-only[for="guess-input"]').textContent,/^Your estimate in feet$/);
  assert.deepEqual(p.borrador(),{texto:'1.234,5',opcion:'pie'},'El borrador se guarda a la española, como siempre');
  // Con los dos signos el lector reconoce ambos idiomas. Con uno solo, confundir el punto de miles divide la respuesta por mil.
  const fin=page({idioma:'en'});fin.open(meters);fin.draft('1.234','pie');fin.timeUp();assert.deepEqual(fin.sent,[376.1232]);
  const pista={};fin.ctx.document.getElementById=()=>pista;fin.Pistas.enUnidad(meters,'pie');
  assert.equal(pista.innerHTML,'The answer is <b>between 328 and 3,280</b> feet.');
  const libre={id:'comunidad-2',unit:'<b>"&',answer:5};
  for(const html of [fin.U.control(libre,'miles','i'),fin.U.etiqueta(libre,'miles','i')]){
    assert.match(html,/thousand &lt;b&gt;&quot;&amp;/);assert(!html.includes('<b>'));
  }
  // Con la respuesta a medias se cambia al español: ni la cifra ni la unidad cambian.
  const es=reto({storage:p.storage});es.pregunta(metros);assert.equal(es.$('#guess-input').value,'1.234,5');assert.equal(es.boton(),'pies');
  p.confirma();es.confirma();assert.deepEqual(p.ctx.enviado,[376.2756]);assert.deepEqual(es.ctx.enviado,p.ctx.enviado,'La misma cifra en los dos idiomas');
  p.resultado(376.2756);assert.deepEqual(tarjeta(p),{tu:['1,234.5','feet'],real:['≈ 1,480','feet'],original:'452 meters'});assert.match(p.run('voz'),/^The actual number is 1,480 feet, which is 452 meters\. /);
  // Y respondida en inglés, el resultado se lee en español.
  const luego=reto({storage:p.storage});luego.abre(metros);luego.resultado(376.2756);assert.deepEqual(tarjeta(luego),{tu:['1.234,5','pies'],real:['≈ 1.480','pies'],original:'452 metros'});
  const t=reto({idioma:'en'});t.pregunta(towels);assert.deepEqual(plano(lista(t)),['towels|towels','thousand|thousand towels','million|million towels','billion|billion towels']);
  t.elige('miles');assert.equal(t.boton(),'thousand towels');t.escribe('#guess-input','40');t.confirma();assert.deepEqual(t.ctx.enviado,[40000]);t.resultado(40000);assert.deepEqual(tarjeta(t),{tu:['40','thousand towels'],real:['≈ 33.3','thousand towels'],original:'33,300 towels'});
  const d=reto({idioma:'en'});d.pregunta(money);assert.equal(d.boton(),'million dollars');d.elige('milmillones');assert.equal(d.boton(),'billion dollars');d.escribe('#guess-input','1.5');d.confirma();assert.deepEqual(d.ctx.enviado,[1500]);
  const tiny=reto({idioma:'en'}),beats={id:'l',unit:'heartbeats',unitEs:'latidos',answer:61920};tiny.pregunta(beats);tiny.elige('milmillones');tiny.escribe('#guess-input','3');tiny.confirma();assert.equal(tiny.grafica(beats,3e9).pie,'actual · in heartbeats');
  const f=reto({idioma:'en'});f.pregunta(heat);f.elige('f');f.escribe('#guess-input','20');f.confirma();assert.equal(f.ctx.enviado.length,0);assert.equal(f.$('#guess-help').textContent,'Enter a larger number. Your answer must be above 0 °C.');
  // Una pregunta de la comunidad no se traduce: su unidad es la que escribió el autor.
  const c=reto({idioma:'en'});c.pregunta({id:'comunidad-1',unit:'toallas',answer:5});c.elige('miles');assert.equal(c.boton(),'thousand toallas');c.escribe('#guess-input','2');c.confirma();assert.deepEqual(c.ctx.enviado,[2000]);
  const us=reto({idioma:'en',languages:['en-US']});us.pregunta(meters);assert.equal(us.unidad(),'pie');
  assert.deepEqual([...faltan],[],'Textos sin traducir');
}
{ // Al cerrar sesión se olvida también lo que solo estaba en memoria.
  const p=reto({broken:true});p.pregunta(metros);p.elige('pie');p.escribe('#guess-input','5');p.confirma();assert.equal(p.U.resultado('m',metros,1.524).opcion,'pie');
  p.ctx.sessionGuesses=new Map();p.run(`${lineaDe(comunidad,'const LEAVING=')}\n${trozoDe(comunidad,'function forgetDays(){','function newNickname')}forgetDays()`);
  assert.equal(p.U.resultado('m',metros,1.524).original,null);assert.equal(p.U.abrir(metros),'pie','El sistema elegido es del aparato y sigue');
}

{ // El duelo sobre su casilla de verdad: borrador al escribir y al elegir, fin del tiempo y cifras diminutas.
  const duelo=read('duel.js');
  const mesa=(q,opciones)=>{
    const p=pantalla(opciones);p.ctx.q=q;p.ctx.enviado=[];
    p.run(`const t=etiqueta('duel'),$=s=>document.querySelector(s),KEY='casi-casi:duelo:',content=$('#duel-content'),panel={hidden:true},calcIcon='',UNSENT='';
      content.innerHTML='<div id="duel-answer"></div>';
      let duel={id:'d',you:1,phase:'question',round:{number:2,question:q}},busy=false,expired='';
      const three=()=>false,playsGame=()=>false,isOut=()=>false,updateRivalState=()=>{},alertBar=()=>{},tell=()=>{},call=async(action,{guess})=>{enviado.push(guess);return {ok:false,status:0,data:{}}};
      const escapeHtml=String,rounded=n=>new Intl.NumberFormat('es-ES',{maximumSignificantDigits:3,useGrouping:'always'}).format(n),format=(n,digits=2)=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:digits,useGrouping:'always'}).format(n);
      ${cut('// La casilla de la cifra, la misma','// Las cifras escritas (o el ejemplo)')}
      ${trozoDe(duelo,'  const claveUnidad=','  function updateRivalState(')}${trozoDe(duelo,'  const typed=','  async function poll')}${trozoDe(duelo,'  async function submit(','  // Chat de la partida')}
      ${lineaDe(duelo,"  content.addEventListener('input',")}
      ${lineaDe(duelo,"  content.addEventListener('faraday:unidad'")}
      function agotado(left){const round=duel.round,held=false;${trozoDe(duelo,'      // Reloj agotado:',"    }else blocTime('');")}}
      renderAnswerBox();
      globalThis.ver=(guess,mia)=>{const suya=enTuUnidad(2,q,q.answer,mia);return {...cifraDe(guess,0,q,suya),real:suya.real.unidad}};`);
    return p;
  };
  const a=mesa(metros);a.escribe('#duel-guess','5');
  const b=mesa(metros,{pestana:a.pestana});assert.equal(b.$('#duel-guess').value,'5','Escribir guarda el borrador');assert.equal(b.unidad(),'m');
  b.elige('pie');const c=mesa(metros,{pestana:b.pestana});assert.equal(c.unidad(),'pie','Elegir guarda la unidad');assert.equal(c.boton(),'pies');assert.equal(c.$('#duel-guess').value,'5');
  const fin=mesa(km);fin.elige('milla');fin.escribe('#duel-guess','40');fin.run('agotado(500)');await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(plano(fin.ctx.enviado),[64.37376]);assert.deepEqual(JSON.parse(fin.storage['casi-casi:respondido-en'])['duelo:d:2'],['milla',40,64.37376],'Al acabarse el tiempo también se apunta la unidad');
  const dolares=mesa({id:'u',unit:'miles de millones de dólares',answer:300});
  assert.equal(dolares.run('ver(4e-7,null)').texto,'0,0000004');assert.equal(dolares.run('ver(4e-7,null)').original,'');
  dolares.elige('unidad');dolares.escribe('#duel-guess','400');dolares.run('agotado(500)');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(dolares.run('ver(4e-7,4e-7)').original,'<small class="en-original">0,0000004 miles de millones de dólares</small>');
  const us=mesa(metros,{languages:['en-US']});assert.deepEqual(plano(us.run('ver(500,null)')),{texto:'1.640',unidad:'pies',original:'<small class="en-original">500 metros</small>',real:'pies'},'Sin respuesta tuya, en la que te habría salido marcada');
  // En inglés, lo escrito a medias se guarda a la española: al recargar en el otro idioma es la misma cifra.
  const meters={...metros,unit:'meters',unitEs:'metros'},i=mesa(meters,{idioma:'en'});i.escribe('#duel-guess','1,234.5');i.elige('pie');assert.equal(i.boton(),'feet');
  const e=mesa(metros,{pestana:i.pestana});assert.equal(e.$('#duel-guess').value,'1.234,5');assert.equal(e.unidad(),'pie');
  await i.run('submit()');await e.run('submit()');assert.deepEqual(plano(i.ctx.enviado),[376.2756]);assert.deepEqual(plano(e.ctx.enviado),[376.2756]);
  assert.equal(i.run('ver(376.2756,376.2756)').unidad,'feet');assert.deepEqual([...faltan],[]);
  const reloj=mesa(meters,{idioma:'en',pestana:i.pestana});reloj.run('agotado(500)');await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(plano(reloj.ctx.enviado),[376.2756]);
}
console.log('Unidades al responder correctas.');
