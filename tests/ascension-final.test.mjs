// Lo que se ve al terminar Ascensión (dist/ascension-final.js): rangos, texto para compartir, respuestas, racha y lista.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const saved=new Map(),page={window:{},Intl,Date,localStorage:{getItem:key=>saved.get(key)??null}};vm.createContext(page);
vm.runInContext(read('app.js').match(/^function escapeHtml.*$/m)[0],page);
vm.runInContext(read('ascension-chart.js'),page);vm.runInContext(read('ascension-final.js'),page);
const NOW=Date.parse('2026-12-29T20:00:00Z');
page.window.cambioDeDia=date=>({fin:Date.parse(date+'T23:00:00Z'),hora:'medianoche'});
const {rank,shareText,markup,listMarkup}=page.window.AscensionFinal;
const text=html=>html.replace(/<svg.*?<\/svg>/gs,'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();

// ---------- Rangos ----------
const names=[0,150,151,250,251,350,351,449,450,700].map(score=>rank(score).name);
for(let i=0;i<names.length;i+=2)assert.equal(names[i],names[i+1],'Los dos límites de cada rango');
assert.equal(new Set(names).size,5);assert.equal(new Set([0,200,300,400,500].map(score=>rank(score).line)).size,5);

// ---------- Compartir ----------
const LEVELS=[['miss',0],['common',10],['seen',15],['familiar',30],['rare',60],['deep',85],['summit',100],['million',100]];
const one=(id,points,more={})=>({round:0,title:'¿Una pregunta?',answer:points?'Secreta '+id:null,points,tier:{id,name:'Nivel '+id,points},height:points*10,reason:points?'accepted':'pass',sources:[],...(id==='million'?{bonusHeight:500}:{}),...more});
const run=(more={})=>({date:'2026-12-29',game:0,now:NOW,score:355,maxScore:700,height:4050,results:LEVELS.slice(1).map(level=>one(...level)),ranking:null,streak:{current:3,best:3,today:true},popular:null,...more});
const shared=shareText(run()),lines=shared.split('\n');
assert.equal(lines.length,3);assert.match(lines[0],/^Faraday · Ascensión · 29 dic/);assert.equal(lines[1],'355 de 700 puntos');
const symbols=value=>[...new Intl.Segmenter('es',{granularity:'grapheme'}).segment(value)].map(({segment})=>segment);
assert.equal(symbols(lines[2]).length,7);
const marks=LEVELS.map(level=>shareText(run({results:[one(...level)]})).split('\n')[2]);
assert.equal(new Set(marks).size,8,'Un símbolo distinto por nivel, también para 85, 100 y «1 de un millón»');
assert.doesNotMatch(shared,/Secreta|https?:|práctica/);assert.match(shareText(run({game:3})),/^Faraday · Ascensión · práctica 3 · 29 dic/);

// ---------- Primera pantalla ----------
const daily=markup(run());
assert.ok(text(daily).includes(rank(355).name));assert.match(daily,/Has abierto camino|data-part="standing"><\/div>/);
assert.match(markup(run({ranking:{others:0,total:1,position:1,tied:1,percentile:null}})),/Has abierto camino/);
const ranked=markup(run({ranking:{others:57,total:58,position:16,tied:1,percentile:72,bins:Array(14).fill(1),normal:null}}));
assert.match(ranked,/Mejor que el 72\u00a0%/);assert.match(ranked,/ascension-distribution/,'La curva sigue ahí, plegada');
assert.equal((daily.match(/class="asf-climb"/g)||[]).length,7);
const rises=[...daily.matchAll(/--rise:([\d.]+)/g)].map(found=>Number(found[1]));
assert.deepEqual(rises,[...rises].sort((a,b)=>a-b));assert.ok(rises[6]>rises[5],'La de un millón llega más alto que la de cumbre');
const order=['asf-score','data-part="standing"','asf-climbs','data-final="share"','data-part="answers"','data-part="streak"','data-part="countdown"','data-continue-slot="ascension"','data-plus-slot="ascension"'].map(piece=>daily.indexOf(piece));
assert.ok(order.every((at,i)=>at>=0&&(!i||at>order[i-1])),'En el orden pedido');
assert.match(text(daily),/Próxima Ascensión en 3 h Cambia a medianoche/);
assert.match(text(markup(run({now:NOW+3*3600000-90*1000}))),/Próxima Ascensión en 2 min/);assert.match(text(markup(run({now:NOW+3*3600000}))),/Ya hay una Ascensión nueva/);

// ---------- Tus respuestas ----------
assert.doesNotMatch(daily,/eligieron|eligió/,'Con «popular» nulo no se dice nada');
const popular=text(markup(run({popular:{total:57,rounds:[1234,1,0,2,null,-3,'x']}})));
assert.match(popular,/Otras 1\.234 personas eligieron esto/);assert.match(popular,/Otra persona eligió esto/);assert.match(popular,/Nadie más eligió esto/);assert.match(popular,/Otras 2 personas eligieron esto/);
assert.equal((popular.match(/eligi/g)||[]).length,4,'Un dato que no vale no se enseña');assert.doesNotMatch(popular,/null|undefined|NaN/);
const missed=text(markup(run({results:[one('miss',0,{reason:'timeout',guess:'Portugál'}),one('miss',0,{reason:'timeout'}),one('miss',0)],popular:{total:30,rounds:[5,5,5]}})));
assert.match(missed,/«Portugál» No puntuó/);assert.match(missed,/Sin tiempo/);assert.match(missed,/Pregunta pasada/);assert.doesNotMatch(missed,/eligi/,'Sin respuesta no hay coincidencias');

// ---------- Práctica ----------
const practice=markup(run({game:2,streak:null}));
assert.match(practice,/Práctica 2 completada/);assert.match(practice,/Un camino para practicar/);assert.doesNotMatch(practice,/Racha de Ascensión|asf-crew/);

// ---------- Racha ----------
const streak=(current,best=current)=>markup(run({streak:{current,best,today:true}})).split('data-part="streak">')[1].split('</section>')[0];
assert.match(text(streak(0)),/Empieza con tu próxima Ascensión diaria\./);assert.doesNotMatch(text(streak(0)),/perd|roto|\b0 días/i);
assert.match(text(streak(1)),/^Racha de Ascensión 1 día Próximo acompañante: Avión de papel\. Te faltan 4 días\./);assert.doesNotMatch(text(streak(1)),/\b1 días/);
assert.match(text(streak(4)),/4 días seguidos .*Te falta 1 día\./);
assert.match(text(streak(5)),/Has ganado un acompañante: Avión de papel\. Próximo acompañante: Farolillo\. Te faltan 9 días\./);
const broken=streak(1,31);
assert.match(text(broken),/Tu mejor racha: 31 días/);assert.equal((broken.match(/<button/g)||[]).length,3,'Los ganados con la mejor racha no se pierden');assert.equal((broken.match(/is-locked/g)||[]).length,2);
assert.match(text(streak(100)),/Los cinco acompañantes ya son tuyos/);assert.doesNotMatch(streak(100),/is-locked/);
saved.set('faraday:ascension:acompanante','14');assert.match(streak(1,31),/data-companion="14" aria-pressed="true"/);assert.match(text(streak(1,31)),/Farolillo vuela contigo/);
assert.doesNotMatch(streak(1,5),/aria-pressed="true"/,'Uno que esta cuenta no ha ganado no sale elegido');saved.clear();
assert.doesNotMatch(streak('<b>','x'),/NaN|<b><\/b>/);

// ---------- Lista completa ----------
const nasty='<img src=x onerror=alert(1)> & "Ñandú" \'s';
const list=(answers,result=one('rare',60,{answer:nasty}))=>listMarkup({round:2,title:nasty,description:nasty,sources:[{title:nasty,url:'https://a.example/?q="><script>'}],answers},result);
const few=[{name:'Uno',points:100,million:true},{name:'Dos',points:100},{name:nasty,points:60},{name:'Tres',points:60},{name:'Cuatro',points:15},{name:'Cinco',points:10}],html=list(few);
assert.deepEqual([...html.matchAll(/asf-group" data-tier="(\w+)"/g)].map(found=>found[1]),['million','summit','rare','seen','common'],'De más a menos rara y sin niveles vacíos');
assert.equal((html.match(/is-own/g)||[]).length,1);assert.match(text(html),/Entre 6 respuestas, había 2 más raras que la tuya\./);
assert.doesNotMatch(html,/type="search"/);assert.match(html,/Fuentes/);assert.match(html,/Pregunta 3/);
const filler=n=>Array.from({length:n},(_,i)=>({name:'R'+i,points:10}));
assert.doesNotMatch(list(filler(100)),/type="search"/);assert.match(list(filler(101)),/type="search"/);
assert.match(text(list(few,one('miss',0))),/Valían 6 respuestas/);assert.match(text(list(few,one('million',100,{answer:'Uno'}))),/ninguna más rara que la tuya/);
for(const page of [html,markup(run({results:[one('rare',60,{answer:nasty,tier:{id:'rare',name:nasty}}),one('miss',0,{guess:nasty})]}))]){assert.doesNotMatch(page,/<img|<script/);assert.match(page,/&lt;img src=x onerror=alert\(1\)&gt; &amp; &quot;Ñandú&quot; &#39;s/)}

// ---------- Aviso de final ----------
{
  const seen=[],node=()=>({isConnected:true,innerHTML:'',focus(){},addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]});
  const content=()=>({...node(),querySelector:node,closest:()=>null});
  Object.assign(page,{setTimeout:()=>0,clearTimeout(){},CustomEvent:class{constructor(type,{detail}){Object.assign(this,{type,detail})}},document:{dispatchEvent:event=>seen.push(event)}});
  page.localStorage.setItem=(key,value)=>saved.set(key,value);
  const {render}=page.window.AscensionFinal,first=content();
  render(first,run());render(first,run());render(content(),run());
  assert.equal(seen.length,1,'Ni refrescar ni reabrir repiten el aviso');assert.equal(seen[0].type,'faraday:final');
  assert.deepEqual({...seen[0].detail},{modo:'ascension',id:'2026-12-29:0',puntos:355,bueno:true});
  render(content(),run({game:1,score:350}));assert.deepEqual([seen[1].detail.id,seen[1].detail.bueno],['2026-12-29:1',false]);
  render(content(),run());assert.equal(seen.length,2,'Volver a la diaria tampoco');
}
console.log('Final de Ascensión: rangos, compartir, respuestas, racha, lista y textos escapados: OK');
