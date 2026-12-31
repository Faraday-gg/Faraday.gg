// Prueba la casilla de la cifra del reto y de los duelos (dist/app.js): el punto como coma decimal, los puntos de miles al
// pegar, borrar y escribir en medio, el tope de cifras y qué número se envía. Un campo de mentira con su cursor; sin navegador.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync(new URL('../dist/app.js',import.meta.url),'utf8'),duel=fs.readFileSync(new URL('../dist/duel.js',import.meta.url),'utf8');
const from=app.indexOf('// La casilla de la cifra, la misma'),to=app.indexOf('function submitGuess');
assert.ok(from>0&&to>from,'dist/app.js ya no tiene la casilla de la cifra donde se esperaba');

const etiqueta=(s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v); // La de dist/i18n.js cuando se juega en español.
function page(language='es-ES',idioma='es'){
  const listeners=[],ctx={navigator:{language},I18n:{idioma},Intl,Event:class{constructor(type){this.type=type}},document:{addEventListener:(type,run)=>listeners.push(run)}};
  vm.createContext(ctx);vm.runInContext(app.slice(from,to),ctx,{filename:'dist/app.js'});
  // Un campo que se porta como el del navegador: avisa antes de cambiar (beforeinput), cambia y avisa después (input).
  function field(){
    const input={value:'',selectionStart:0,selectionEnd:0,matches:()=>true,setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b},
      setRangeText(text,a,b){this.value=this.value.slice(0,a)+text+this.value.slice(b);this.setSelectionRange(a+text.length,a+text.length)},
      dispatchEvent(){ctx.formatEstimateInput(input)}};
    const act=(inputType,text,a,b)=>{let stop=false;for(const run of listeners)run({target:input,inputType,preventDefault(){stop=true}});if(!stop){input.setRangeText(text,a,b);ctx.formatEstimateInput(input)}return me};
    const me={input,get shown(){return input.value},get at(){return input.selectionStart},get number(){return ctx.parseGuess(input.value)},
      type(text){for(const c of text)act('insertText',c,input.selectionStart,input.selectionEnd);return me},
      paste:text=>act('insertFromPaste',text,input.selectionStart,input.selectionEnd),
      back(times=1){while(times--){const {selectionStart:a,selectionEnd:b}=input;if(a||b)act('deleteContentBackward','',a===b?a-1:a,b)}return me},
      del(){const {selectionStart:a,selectionEnd:b}=input;return act('deleteContentForward','',a,a===b?a+1:b)},
      go(a,b=a){input.setSelectionRange(a,b);return me},all:()=>me.go(0,input.value.length)};
    return me;
  }
  return {field,parse:ctx.parseGuess,format:ctx.formatEstimateInput};
}
const spain=page(),mexico=page('es-MX');
const typed=(text,where=spain)=>{const one=where.field().type(text);return [one.shown,one.number]},pasted=text=>{const one=spain.field().paste(text);return [one.shown,one.number]};

// El punto tecleado es la coma decimal: antes se borraba y 739.9 valía 7.399.
for(const where of [spain,mexico]){
  assert.deepEqual(typed('739.9',where),['739,9',739.9]);assert.deepEqual(typed('28.5',where),['28,5',28.5]);assert.deepEqual(typed('1.5',where),['1,5',1.5]);
  assert.deepEqual(typed('1.',where),['1,',1]);assert.deepEqual(typed('0.125',where),['0,125',.125]);assert.deepEqual(typed('.5',where),[',5',.5]);
  assert.deepEqual(typed('1234.5',where),['1.234,5',1234.5]);assert.deepEqual(typed('1234.567',where),['1.234,567',1234.567]);assert.deepEqual(typed('3.1416',where),['3,1416',3.1416]);
  assert.deepEqual(typed('1500,75',where),['1.500,75',1500.75]);assert.deepEqual(typed('1.500.000',where),['1.500.000',1500000],'Dos puntos no pueden ser decimales');
  assert.deepEqual(typed('1.500,5',where),['1.500,5',1500.5]);assert.deepEqual(typed('1,5.3',where),['1,53',1.53],'Una sola coma');assert.deepEqual(typed('1500000',where),['1.500.000',1500000]);
}
// Con tres cifras detrás, un punto solo son miles para quien usa la coma; para quien usa el punto, decimales.
assert.deepEqual(typed('1.500'),['1.500',1500]);assert.deepEqual(typed('1.500',mexico),['1,500',1.5]);assert.deepEqual(typed('2.375',mexico),['2,375',2.375]);

// Pegado: los puntos son miles solo si agrupan de tres en tres.
for(const [text,shown,number] of [['739.9','739,9',739.9],['1.500','1.500',1500],['1.234.567','1.234.567',1234567],['1.234.567,8','1.234.567,8',1234567.8],['1,234.56','1.234,56',1234.56],['1,234,567','1.234.567',1234567],
  ['12.3456','12,3456',12.3456],['1234.567','1.234,567',1234.567],['0.500','0,500',.5],[' ≈ 28,3 veces','28,3',28.3],['3 200 000','3.200.000',3200000],['3.14159265358979','3,141592',3.141592]])
  assert.deepEqual(pasted(text),[shown,number],'Pegar '+text);
{
  const one=spain.field().type('12').paste('3.5');assert.equal(one.shown,'123,5');
  assert.equal(one.all().paste('1.5').shown,'1,5','Pegar encima de todo');assert.equal(one.all().type('.').type('25').shown,',25');
  const other=spain.field().type('1500');assert.equal(other.all().paste('1.5').shown,'1,5','Lo pegado empieza igual que lo que había');
}

// Una cifra ya formateada (el borrador al volver a la pregunta) se queda como está.
for(const shown of ['1.500','1.500,5','0,5','400,','253.995.433.789.954']){const one=spain.field();one.input.value=shown;one.go(shown.length);spain.format(one.input);assert.equal(one.shown,shown);if(shown.length<9)assert.equal(one.type('7').shown.replace(/\D/g,''),shown.replace(/\D/g,'')+'7')}

// Borrar: de una en una por el final, y un punto de miles se lleva la cifra de su lado sin que el cursor se atasque.
{
  const one=spain.field().type('12.3456');assert.equal(one.shown,'12,3456');
  assert.equal(one.back().shown,'12.345');assert.equal(one.back().shown,'12,34');assert.equal(one.back(3).shown,'12');assert.equal(one.back(2).shown,'');
  const plain=spain.field().type('1500');for(const shown of ['150','15','1',''])assert.equal(plain.back().shown,shown);
  const middle=spain.field().type('1234567');middle.go(4).back();assert.equal(middle.shown,'124.567','Entre el 3 y el 4, borra el 3');assert.equal(middle.at,2);
  const dot=spain.field().type('1234567');dot.go(6).back();assert.equal(dot.shown,'123.567','Detrás del punto, borra el 4');assert.equal(dot.number,123567);assert.equal(dot.at,3);
  const ahead=spain.field().type('1234567');ahead.go(1).del();assert.equal(ahead.shown,'134.567','Delante del punto, borra el 2');assert.equal(ahead.at,1);
  assert.equal(spain.field().type('007').shown,'7');assert.equal(spain.field().type('007').back().shown,'');
  const zero=spain.field().type('1,5').go(1).back();assert.equal(zero.shown,',5');assert.equal(zero.type('2').shown,'2,5');assert.equal(zero.at,1);
}

// En medio: el cursor se queda detrás de lo escrito y el punto también es la coma. Con coma puesta, otra no entra.
{
  const one=spain.field().type('1500').go(3).type('.');assert.equal(one.shown,'15,00');assert.equal(one.at,3);
  assert.equal(one.type('7').shown,'15,700');assert.equal(one.at,4);
  assert.equal(one.go(1).type('.').shown,'15,700');assert.equal(one.at,1);assert.equal(one.go(1).type(',').shown,'15,700');
  const two=spain.field().type('12.345').go(2).type('9');assert.equal(two.shown,'129.345');assert.equal(two.at,3);assert.equal(two.go(7).type('.5').shown,'129.345,5');
  const swap=spain.field().type('1500000').go(2,5).type('7');assert.equal(swap.shown,'17.000');assert.equal(swap.at,2);
}

// Tope de cifras: cabe la mayor respuesta del juego y mil veces más, y lo que enseña la casilla es justo el número que se envía.
{
  const answers=JSON.parse(fs.readFileSync(new URL('../dist/questions.json',import.meta.url),'utf8')).flatMap(day=>day.questions).map(q=>q.answer);
  for(const file of fs.readdirSync(new URL('../content/jornadas/',import.meta.url)))answers.push(...(JSON.stringify(JSON.parse(fs.readFileSync(new URL('../content/jornadas/'+file,import.meta.url),'utf8'))).match(/"answer":[\d.e+]+/g)||[]).map(text=>Number(text.slice(9))));
  const top=Math.max(...answers);assert.ok(top>2e14);
  assert.equal(spain.field().type(String(Math.round(top))).number,Math.round(top));assert.equal(spain.field().type('250000000000000000').number,2.5e17);
  const many=spain.field().type('9'.repeat(30));assert.equal(many.shown,'999.999.999.999.999');assert.equal(many.type('0000').shown,'999.999.999.999.999.000');
  assert.equal(spain.field().paste('9'.repeat(30)).shown,'999.999.999.999.999');
  assert.equal(many.go(1).type('5').shown,'999.999.999.999.999.000','En medio de una cifra llena no se empuja lo de detrás');assert.equal(many.at,1);
  assert.equal(spain.field().type('0,1234567').shown,'0,123456');assert.equal(spain.field().type('12345678901234,567').shown,'12.345.678.901.234,5');
}
// Lo mismo tecleado que pegado, y lo que se envía es lo que se ve, con cifras al azar.
{
  let seed=7;const random=()=>(seed=seed*16807%2147483647)/2147483647,show=n=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:6,useGrouping:'always'}).format(n);
  for(let i=0;i<4000;i++){
    const text=Array.from({length:1+Math.floor(random()*9)},()=>random()<.18?'.':random()<.06?',':String(Math.floor(random()*10))).join('');
    const one=spain.field().type(text);if(/^(0|[1-9]\d*)([.,]\d+)?$/.test(text))assert.equal(one.shown,spain.field().paste(text).shown,text);
    for(let k=0;k<6;k++){
      const at=Math.floor(random()*(one.shown.length+1)),to=random()<.2?Math.min(one.shown.length,at+2):at,what=random();one.go(at,to);
      const before=one.shown;if(what<.4)one.type(String(Math.floor(random()*10)));else if(what<.55)one.type('.');else if(what<.85)one.back();else one.del();
      assert.match(one.shown,/^(\d{1,3}(\.\d{3})*)?(,\d*)?$/,`${text}: ${before} → ${one.shown}`);assert.ok(one.at>=0&&one.at<=one.shown.length);
      const n=one.number;if(n!==null)assert.equal(show(n),show(Number(one.shown.replace(/\./g,'').replace(',','.').replace(/^\./,'0.'))));
    }
  }
}

// Lo que se envía: la coma final sobra, y sin una cifra mayor que cero no hay respuesta.
for(const [text,number] of [['400,',400],['12,',12],['1.500,5',1500.5],['739.9',739.9],['0,5',.5],['',null],[',',null],['0',null],['0,00',null],['   ',null]])assert.equal(spain.parse(text),number,`«${text}»`);
// El duelo usa la misma casilla y la misma cuenta.
assert.match(duel,/formatEstimateInput\(event\.target\)/);assert.match(duel,/parseGuess\(\$\('#duel-guess'\)\.value\)/);

// Lo que oye quien usa lector de pantalla: la moneda por su nombre y una frase para cuando se queda corto y otra para cuando se pasa.
{
  const ctx={tApp:etiqueta,spotOn:(a,b)=>a===b,score:(a,b)=>Math.max(a/b,b/a),times:f=>String(Math.round(f*10)/10).replace('.',',')+'×'};
  vm.createContext(ctx);
  vm.runInContext(app.slice(app.indexOf('const hablado='),app.indexOf('function announceView'))+';this.hablado=hablado;this.distancia=distancia',ctx);
  assert.equal(ctx.hablado('Pista desbloqueada: −100 ≈'),'Pista desbloqueada: −100 faradios');
  assert.equal(ctx.hablado('+1 ≈ · tienes 1.001 ≈'),'+1 faradio · tienes 1.001 faradios');
  assert.equal(ctx.hablado('Real ≈ 1.500'),'Real ≈ 1.500','«≈» delante de una cifra es «unos», no la moneda');
  // El aviso flotante: el signo se ve y lo que se oye concuerda con la cantidad.
  const line=app.split('\n').find(text=>text.includes('toast.innerHTML=')),said=message=>{const toast={};new Function('toast','message','escapeHtml','tApp',line)(toast,message,String,etiqueta);return toast.innerHTML.replace(/<span aria-hidden="true">≈<\/span>/g,'').replace(/<[^>]+>/g,'').replace(/ +/g,' ')};
  assert.equal(said('+1 ≈ · tienes 1.001 ≈'),'+1 faradio · tienes 1.001 faradios');
  assert.equal(ctx.distancia(300,158),'Te has pasado: 1,9 veces la cifra real.');
  assert.equal(ctx.distancia(79,158),'Por debajo, a 2 veces.');
}

// Las cifras escritas se ven enteras: la letra encoge lo justo sin cambiar el alto de la fila y, si ni así, la unidad baja.
{
  const start=app.indexOf('function fitFigure'),end=app.indexOf('const figureWatch');assert.ok(start>0&&end>start,'dist/app.js ya no tiene fitFigure donde se esperaba');
  const fit=value=>{
    let stacked=false;
    const row={style:{minHeight:''},getBoundingClientRect:()=>({height:62.2}),classList:{add(){stacked=true},remove(){stacked=false},contains:()=>stacked},append(probe){probe.row=this}};
    const input={value,placeholder:'Tu estimación',offsetHeight:52,style:{fontSize:'',height:''},parentElement:row,get clientWidth(){return stacked?320:160},
      cloneNode:()=>({style:{},removeAttribute(){},setAttribute(){},remove(){},get scrollWidth(){const own=/font-size:(\d+)px/.exec(this.style.cssText);return Math.ceil(this.value.length*(own?+own[1]:30)*.5)}})};
    const fitFigure=new Function('getComputedStyle',app.slice(start,end)+';return fitFigure')(()=>({fontSize:'30px'}));
    fitFigure(input);return {size:parseInt(input.style.fontSize)||30,height:input.style.height,stacked,row:row.style.minHeight};
  };
  assert.deepEqual(fit('1.500'),{size:30,height:'',stacked:false,row:''});
  const long=fit('740.000.000');assert.ok(long.size<30&&11*long.size*.5<=160&&!long.stacked);assert.equal(long.height,'52px');assert.equal(long.row,'62.2px','Con la unidad en dos líneas la fila tampoco baila al escribir');
  const huge=fit('999.999.999.999.000');assert.ok(huge.stacked&&huge.row===''&&19*huge.size*.5<=320);
  assert.match(app,/watchFigure\(input\);dicho=''/);assert.match(duel,/watchFigure\?\.\(\$\('#duel-guess'\)\)/);
}

// En inglés, los signos al revés: la coma agrupa y el punto es el decimal. El número que se envía es el mismo.
{
  const usa=page('en-US','en'),madrid=page('es-ES','en');
  for(const where of [usa,madrid]){
    for(const [text,shown,number] of [['739.9','739.9',739.9],['1500000','1,500,000',1500000],['1234.5','1,234.5',1234.5],['1,500,000','1,500,000',1500000],['1,500.5','1,500.5',1500.5],['1.500','1.500',1.5],['.5','.5',.5],['1.','1.',1]])assert.deepEqual(typed(text,where),[shown,number],text);
    for(const [text,shown,number] of [['1,500','1,500',1500],['1,234,567.8','1,234,567.8',1234567.8],['1.234,56','1,234.56',1234.56],['28.3 times','28.3',28.3]]){const one=where.field().paste(text);assert.deepEqual([one.shown,one.number],[shown,number],'Pegar '+text)}
    const dot=where.field().type('1234567');dot.go(6).back();assert.equal(dot.shown,'123,567','Detrás de la coma de miles, borra el 4');assert.equal(dot.at,3);
  }
  assert.deepEqual(typed('1,500',usa),['1,500',1500]);assert.deepEqual(typed('1,500',madrid),['1.500',1.5],'Quien solo tiene la coma en el teclado la usa de decimal');
  // Con las mismas teclas (el punto por la coma), el mismo número que en español.
  let seed=11;const random=()=>(seed=seed*16807%2147483647)/2147483647,turn=text=>text.replace(/[.,]/g,sign=>sign==='.'?',':'.');
  for(let i=0;i<1500;i++){const text=Array.from({length:1+Math.floor(random()*9)},()=>random()<.15?'.':random()<.15?',':String(Math.floor(random()*10))).join(''),es=spain.field().type(text),en=usa.field().type(turn(text));assert.equal(en.shown,turn(es.shown),text);assert.equal(en.number,es.number,text)}
}
// La calculadora: en inglés entiende y enseña «800,000 × 2.5», y guarda la operación a la española.
{
  const start=app.indexOf('function calcCompact'),end=app.indexOf('function insertInNote'),signs=app.slice(app.indexOf('const INGLÉS='),app.indexOf('const DOT_THOUSANDS')),paste=app.match(/^const calcPasted=.*$/m)[0];assert.ok(start>0&&end>start&&signs);
  const calculator=idioma=>{
    const input={value:'',selectionStart:0,selectionEnd:0,focus(){},setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b}},output={replaceChildren(){}},ctx={I18n:{idioma},Intl,tApp:etiqueta,workspaceData:{history:[]},saveWorkspace(){},renderHistory(){},matchMedia:()=>({matches:false}),document:{createElement:()=>({})},$:selector=>selector==='#scratch-expression'?input:output};
    vm.createContext(ctx);vm.runInContext(signs+app.slice(start,end)+paste+';this.pega=text=>pressCalcKey(calcPasted(otraForma(text)))',ctx);
    return {input,output,ctx,press(keys){for(const key of keys)ctx.pressCalcKey(key);return input.value}};
  };
  const es=calculator('es'),en=calculator('en'),keys=[...'800000×2,5'];
  assert.equal(es.press(keys),'800.000 × 2,5');assert.equal(en.press(keys),'800,000 × 2.5');
  assert.equal(es.press('='),'2.000.000');assert.equal(en.press('='),'2,000,000');
  for(const one of [es,en])assert.equal(JSON.stringify(one.ctx.workspaceData.history),'[{"expression":"800.000 × 2,5","result":2000000}]');
  assert.equal(en.press(['C',...'10÷4=']),'2.5');assert.equal(es.press(['C',...'10÷4=']),'2,5');
  for(const [text,shown] of [['1,500.5','1,500.5'],['1,500','1,500'],['2.5','2.5']]){en.press('C');en.ctx.pega(text);assert.equal(en.input.value,shown)}
  en.press('C');en.press('1234567');en.input.setSelectionRange(6,6);assert.equal(en.press('⌫'),'123,567');
}

console.log('cifra: OK');
