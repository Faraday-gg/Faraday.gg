// Prueba las pistas (dist/pistas.js, decisión 0039): el rango de potencias de 10 contiene la respuesta de todas las
// preguntas, la pista no se pinta hasta desbloquearla, pagar descuenta faradios solo si llegan, el anuncio solo da pista
// si se ve entero y lo desbloqueado se recuerda.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../dist/pistas.js',import.meta.url),'utf8');
const days=JSON.parse(fs.readFileSync(new URL('../dist/questions.json',import.meta.url),'utf8'));
const questions=days.flatMap(day=>day.questions);
// Todas las del juego: las del piloto, el banco y las jornadas publicadas.
const every=[...questions];
{
  const add=value=>{if(Array.isArray(value))value.forEach(add);else if(value&&typeof value==='object')value.title&&Number.isFinite(value.answer)?every.push(value):Object.values(value).forEach(add)};
  const read=file=>JSON.parse(fs.readFileSync(new URL('../content/'+file,import.meta.url),'utf8'));
  add(read('banco-base.json'));for(const file of fs.readdirSync(new URL('../content/jornadas/',import.meta.url)).filter(name=>name.endsWith('.json')))add(read('jornadas/'+file));
}
const number=text=>{const [n,word]=text.split(' ');const base=Number(n.replace(/\./g,'').replace(',','.'));return base*(word?.startsWith('bill')?1e12:word?.startsWith('mill')?1e6:1)};

// Una página mínima: localStorage en memoria, un <dialog> que guarda sus oyentes y eventos apuntados.
function page({coins=0,storage={},ad=true}={}){
  const events=[],handlers={};let spent=0;
  const dialog={open:false,innerHTML:'',className:'',setAttribute(){},addEventListener:(type,fn)=>{handlers[type]=fn},
    showModal(){this.open=true},close(){this.open=false;handlers.close?.()}};
  const ctx={
    localStorage:{getItem:key=>storage[key]??null,setItem:(key,value)=>{storage[key]=value}},
    document:{createElement:()=>dialog,body:{append(){}},getElementById:()=>null,dispatchEvent:e=>events.push(e)},
    CustomEvent:class{constructor(type,init){this.type=type;this.detail=init?.detail}},
    Progress:{coins:()=>coins,spend:amount=>{if(coins<amount)return false;coins-=amount;spent+=amount;return true}},
    showToast(){},
  };
  if(ad)ctx.Ads={simulated:true,next:true,rewarded(){return Promise.resolve(this.next)}};
  ctx.window=ctx;vm.createContext(ctx);vm.runInContext(source,ctx,{filename:'dist/pistas.js'});
  const click=attr=>handlers.click({target:{closest:selector=>selector===attr?{}:null}});
  return {Pistas:ctx.Pistas,dialog,events,storage,click,coins:()=>coins,spent:()=>spent,ads:ctx.Ads};
}

// El rango contiene la respuesta de todas las preguntas del piloto y mide un factor 10.
{
  const {Pistas}=page();
  assert.ok(questions.length>=20);
  for(const q of questions){
    const [low,high]=Pistas.range(q.answer).map(number);
    assert.ok(low<=q.answer&&q.answer<high,`${q.id}: ${q.answer} entre ${low} y ${high}`);
    assert.equal(Math.round(high/low),10);
  }
  assert.deepEqual([...Pistas.range(1000)],['1.000','10.000'],'Una potencia exacta cae en su propio tramo');
  assert.deepEqual([...Pistas.range(7.3e9)],['1.000 millones','10.000 millones']);
  assert.deepEqual([...Pistas.range(0.35)],['0,1','1']);
  assert.deepEqual([...Pistas.range(2e12)],['1 billón','10 billones']);
}

// La segunda frase dice con qué datos se calcula, nunca cuánto valen: en ninguna pregunta del juego lleva el título del
// razonamiento, ni una cifra que no esté en el enunciado, ni la respuesta. Y la ventana solo la promete si la hay.
{
  const p=page({coins:500}),{Pistas}=p,numbers=text=>(text.match(/\d[\d.]*(?:,\d+)?/g)||[]).map(n=>Number(n.replace(/\.(?=\d{3})/g,'').replace(',','.')));
  assert.ok(every.length>=340);let told=0;
  for(const q of every){
    const names=Pistas.data(q),line=names.join(' · ');told+=names.length>0;
    assert.ok(!q.reasoning?.heading||!line.includes(q.reasoning.heading),q.id);
    for(const n of numbers(line))assert.ok(numbers(q.title).includes(n)||n>=2010&&n<2030&&Math.max(n/q.answer,q.answer/n)>1.1,`${q.id}: «${line}» da el ${n}`);
    assert.doesNotMatch(line,/(^|\s)(dos|tres|cuatro|cinco|seis|siete|ocho|diez|once|doce|veinte|treinta|cien|mil|millones|mitad|doble)(\s|$)/i,q.id);
    for(const row of q.calc?.rows||[])if(/^\s*=/.test(row.value))assert.ok(!names.includes(row.label),q.id+': un resultado intermedio');
    p.Pistas.open(q,()=>{});assert.equal(/con qué datos se calcula/.test(p.dialog.innerHTML),names.length>0,q.id);
  }
  assert.ok(told>every.length*.7,`Solo ${told} de ${every.length} dicen con qué se calcula`);
  const row=(label,value='1')=>({label,value}),data=(...rows)=>[...Pistas.data({title:'¿Cuántos días llovió en 2 años?',answer:1797,calc:{rows}})];
  assert.deepEqual(data(row('Lluvia en 2 años'),row('Total','= 9'),row('Cosecha de 2025')),['Lluvia en 2 años','Cosecha de 2025']);
  for(const label of ['Cuatro años','Una caja de 30 cm','El doble','Obras de 1882 a 2026'])assert.deepEqual(data(row('Bien'),row(label)),[],label);
  assert.deepEqual([...Pistas.data({title:'¿En qué año?',answer:2013,calc:{rows:[row('Final de 2013')]}})],[],'El año que se pregunta no se dice');
}

// Millones y billones llevan «de», también en singular.
for(const [answer,text] of [[124000,'1 millón</b> de fotos.'],[7.3e9,'10.000 millones</b> de fotos.'],[3e11,'1 billón</b> de fotos.'],[400,'1.000</b> fotos.']]){
  const {Pistas}=page({storage:{'casi-casi:pistas':'{"x":{"via":"coins"}}'}});assert.ok(Pistas.markup({id:'x',answer,unit:'fotos'}).includes(text),text);
}

const q={...questions[0],unit:'toallas <b>'};

// Sin desbloquear: botón sí, pista no.
{
  const {Pistas}=page();
  assert.equal(Pistas.used(q.id),null);assert.equal(Pistas.markup(q),'');
  assert.match(Pistas.button(q),/id="hint-toggle"/);
}

// Pagar sin faradios suficientes no descuenta ni desbloquea.
{
  const p=page({coins:99});let got=null;
  p.Pistas.open(q,html=>{got=html});assert.ok(p.dialog.open);
  assert.match(p.dialog.innerHTML,/disabled/);assert.match(p.dialog.innerHTML,/te faltan 1/);
  p.click('[data-hint-pay]');
  assert.equal(got,null);assert.equal(p.spent(),0);assert.equal(p.Pistas.used(q.id),null);
}

// Pagar con faradios: descuenta el precio, desbloquea, avisa y se recuerda al volver a cargar.
{
  const p=page({coins:250});let got=null,via=null;
  p.Pistas.open(q,(html,how)=>{got=html;via=how});p.click('[data-hint-pay]');
  assert.equal(p.spent(),p.Pistas.COST);assert.equal(p.coins(),250-p.Pistas.COST);assert.equal(via,'coins');
  assert.ok(!p.dialog.open,'La ventana se cierra');
  assert.match(got,/entre 10\.000 y 100\.000/);assert.match(got,/toallas &lt;b&gt;/,'La unidad se escapa');
  assert.match(got,/Se calcula con: Superficie total del recinto · Superficie de una toalla</);assert.ok(!got.includes(q.reasoning.heading));
  assert.equal(p.events.at(-1).type,'faraday:hint');assert.equal(p.events.at(-1).detail.via,'coins');
  assert.equal(p.Pistas.button(q),'');
  p.click('[data-hint-pay]');assert.equal(p.spent(),p.Pistas.COST,'No se cobra dos veces');
  const again=page({storage:p.storage});
  assert.equal(again.Pistas.used(q.id),'coins');assert.equal(again.Pistas.markup(q),got);
}

// Anuncio: cerrado antes de tiempo no da pista; visto entero, sí, y sin gastar faradios.
{
  const p=page({coins:0});let got=null;
  p.ads.next=false;p.Pistas.open(q,html=>{got=html});p.click('[data-hint-ad]');await new Promise(r=>setTimeout(r));
  assert.equal(got,null);assert.equal(p.Pistas.used(q.id),null);
  p.ads.next=true;p.Pistas.open(q,(html,how)=>{got=how});p.click('[data-hint-ad]');await new Promise(r=>setTimeout(r));
  assert.equal(got,'ad');assert.equal(p.Pistas.used(q.id),'ad');assert.equal(p.spent(),0);
}

// La recarga de la app: completa, la pista queda guardada antes de tocar el botón (por si iOS la cierra); a medias, nada.
{
  const p=page({coins:0});let shown=0,full,close;
  p.ads.rewarded=({alCompletar})=>{full=alCompletar;return new Promise(r=>{close=r})};
  p.Pistas.open(q,()=>{shown++});p.click('[data-hint-ad]');
  assert.equal(page({storage:p.storage}).Pistas.used(q.id),null,'Cerrada a medias: no hay pista');
  full();
  assert.equal(page({storage:p.storage}).Pistas.used(q.id),'ad','Cerrada sin tocar «Ver la pista»: ya está puesta');
  assert.equal(shown,0,'La enseña el botón');
  close(true);await new Promise(r=>setTimeout(r));
  assert.equal(shown,1);assert.equal(p.events.filter(e=>e.type==='faraday:hint').length,1,'Una sola pista');assert.equal(p.spent(),0);
}

// Sin anuncios disponibles solo se ofrece pagar.
{
  const p=page({ad:false,coins:500});p.Pistas.open(q,()=>{});
  assert.doesNotMatch(p.dialog.innerHTML,/data-hint-ad/);assert.match(p.dialog.innerHTML,/data-hint-pay/);
}

// El saldo lleva el separador de millares, y al salir de la cuenta las pistas desbloqueadas se olvidan.
{
  const p=page({coins:18060,storage:{'casi-casi:pistas':'{"otra":{"via":"coins"}}'}});p.Pistas.open(q,()=>{});
  // El signo se ve; el lector de pantalla oye «faradios».
  assert.match(p.dialog.innerHTML,/Tienes 18\.060 <span aria-hidden="true">≈<\/span><span class="sr-only"> faradios<\/span>\./);assert.equal(p.Pistas.used('otra'),'coins');
  p.Pistas.forget();assert.equal(p.Pistas.used('otra'),null);
}

console.log('pistas: OK');
