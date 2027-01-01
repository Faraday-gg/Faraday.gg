// El núcleo de idiomas: dist/i18n.js (la etiqueta, qué idioma toca y la recarga), scripts/idiomas.mjs (claves, textos sin marcar,
// diccionarios) y que los archivos generados estén al día. Que esté todo traducido lo mira idiomas-completo.test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {analizarHtml,analizarJs,comprobar,extraer,ignorar,juntar,paqueteWeb} from '../scripts/idiomas.mjs';
import {comoInner,piezas} from '../scripts/idiomas-lector.mjs';

const fuente=fs.readFileSync(new URL('../dist/i18n.js',import.meta.url),'utf8');
// ---------- dist/i18n.js en una página mínima ----------
function abrir({url='https://faraday.test/',local={},cookie='',sesión={},app=false,conCookies=true,idiomas='en-US'}={}){
  let galleta=cookie;const escrito=[],clases=new Set(),dice={recargas:0,url:null};
  const caja=datos=>({getItem:uno=>datos[uno]??null,setItem:(uno,valor)=>{datos[uno]=String(valor)},removeItem:uno=>{delete datos[uno]}});
  const document={title:'Hola',documentElement:{lang:'es',dataset:{i18nNs:'index'},classList:{add:uno=>clases.add(uno),remove:uno=>clases.delete(uno)}},addEventListener(){},write:uno=>escrito.push(uno),
    querySelector:()=>null,querySelectorAll:()=>[],get cookie(){if(conCookies==='denegadas')throw Error('Acceso denegado');return galleta},set cookie(valor){if(conCookies===true)galleta=valor.split(';')[0]}};
  const página={document,URL,localStorage:caja(local),sessionStorage:caja(sesión),navigator:{language:idiomas},history:{state:null,replaceState:(a,b,c)=>{dice.url=c}},location:{href:url,reload:()=>{dice.recargas++}},setTimeout(){}};
  página.Headers=Headers;página.fetch=async(ruta,opciones)=>({ruta,opciones,cookie:galleta});
  página.window=página;if(app)página.FaradayApp={ios:true};
  vm.runInNewContext(fuente,página);
  document.readyState='loading';if(!dice.recargas)página.I18n.completarCalendario();
  return {...dice,I18n:página.I18n,fetch:página.fetch,document,escrito:escrito.join(''),clases,local,sesión,get cookie(){return galleta},get recargas(){return dice.recargas}};
}
{
  const es=abrir();
  assert.equal(es.I18n.idioma,'es','sin elegir nada, español, aunque el navegador esté en inglés');
  assert.equal(es.I18n.locale,'es-ES');assert.equal(es.cookie,'faraday_idioma=es');assert.equal(es.recargas,0);assert.equal(es.escrito,'');
  // La etiqueta y el trozo de reserva devuelven lo mismo que la plantilla sin etiqueta.
  const reserva=vm.runInNewContext(/\/\/ {3}const t=(.+);/.exec(fuente)[1],{window:{}}),n=3,nada=undefined,raro={toString:()=>'<b>'};
  for(const t of [es.I18n.de('x'),reserva]){
    assert.equal(t`Quedan ${n} días`,`Quedan ${n} días`);
    assert.equal(t`a\nb\t"c" 'd' \u00e9 \`${nada}\` ${raro}${1}\\`,`a\nb\t"c" 'd' \u00e9 \`${nada}\` ${raro}${1}\\`);
    assert.equal(t``,'');assert.equal(t`${null}`,'null');assert.equal(t('Cofre\n{0}'),'Cofre\n{0}');
  }
  assert.equal(es.I18n.faltan.size,0,'en español no falta nada');
  assert.equal(es.I18n.legal('legal/privacidad.html'),'legal/privacidad.html');
}
{
  const {I18n,...en}=abrir({cookie:'faraday_idioma=en',local:{'faraday-idioma':'en'}});
  assert.equal(I18n.idioma,'en');assert.equal(I18n.locale,'en-US');assert.equal(en.document.documentElement.lang,'en');
  assert.match(en.escrito,/<script src="i18n\/en\.js" defer><\/script>/);assert(en.clases.has('i18n-espera'),'la página espera a estar traducida');
  const t=I18n.de('duel');
  I18n.cargar('en',{duel:{'{0} reta a {1}':'{1}, meet {0} ({9})','Cofre':'Chest','Vacía':''},otro:{'Rival':'Opponent'}});
  assert.equal(t`${'Ana'} reta a ${'$&{0}'}`,'$&{0}, meet Ana ({9})','los huecos van donde dice la traducción y no se vuelven a sustituir');
  assert.equal(t('Cofre'),'Chest');
  assert.equal(t`Rival`,'Rival');assert.equal(t('Vacía'),'Vacía');assert.equal(t`constructor`,'constructor');assert.equal(t`Van ${2}\n`,'Van 2\n');
  assert.deepEqual([...I18n.faltan],['duel|Rival','duel|Vacía','duel|constructor','duel|Van {0}\n']);
  assert.equal(I18n.legal('legal/privacidad.html'),'legal/en/privacidad.html');assert.equal(I18n.legal('legal/en/ayuda.html'),'legal/en/ayuda.html');
  I18n.pagina();assert(!en.clases.has('i18n-espera'));
}
{
  const uno=abrir({url:'https://faraday.test/?duelo=AB12&idioma=en#x'});
  assert.equal(uno.url,'/?duelo=AB12#x','la dirección se queda sin el idioma');
  assert.equal(uno.local['faraday-idioma'],'en');assert.equal(uno.cookie,'faraday_idioma=en');
  assert.equal(uno.recargas,1);assert.match(uno.escrito,/plaintext/,'antes de recargar no corre nada más');assert.doesNotMatch(uno.escrito,/en\.js/);
  assert.equal(abrir({cookie:uno.cookie,local:uno.local,sesión:uno.sesión}).recargas,0,'una sola vez');
  assert.equal(abrir({url:'https://faraday.test/?idioma=es',cookie:'faraday_idioma=en'}).recargas,1,'también al volver al español');
  assert.equal(abrir({url:'https://faraday.test/?idioma=en',conCookies:false}).recargas,0,'sin cookies no hay bucle');
  assert.equal(abrir({url:'https://faraday.test/?idioma=en',app:true}).recargas,0,'la app no usa la cookie');
  // En la app también se elige, y se recuerda aunque allí no se guarden cookies.
  const app=abrir({app:true,conCookies:false});assert.equal(app.I18n.idioma,'es');app.I18n.cambiar('en');assert.equal(app.recargas,1);assert.equal(app.local['faraday-idioma'],'en');
  const vuelve=abrir({app:true,conCookies:false,local:app.local});assert.equal(vuelve.I18n.idioma,'en');assert.match(vuelve.escrito,/i18n\/en\.js/);assert.equal(vuelve.recargas,0);
  assert.equal(abrir({conCookies:'denegadas'}).I18n.idioma,'es');
  assert.equal(abrir({cookie:'otra=x;faraday_idioma=en'}).I18n.idioma,'en');
  for(const valor of ['../x','constructor','__proto__','en%0d%0a','%22%3E'])assert.equal(abrir({url:'https://faraday.test/?idioma='+valor}).escrito,'');
  assert.equal(abrir({url:'https://faraday.test/?idioma=fr'}).I18n.idioma,'es');
  assert.equal(abrir({cookie:'faraday_idioma=en'}).I18n.idioma,'en','al vaciar localStorage, el idioma sigue en la cookie');
  const otro=abrir();otro.I18n.cambiar('fr');otro.I18n.cambiar('es');assert.equal(otro.recargas,0);
  otro.I18n.cambiar('en');assert.equal(otro.recargas,1);assert.equal(otro.cookie,'faraday_idioma=en');
}
// Otra pestaña puede cambiar la cookie con una partida abierta. El idioma de sus peticiones sigue siendo el de su pantalla.
{
  const web=abrir(),opciones={method:'POST',headers:{'Content-Type':'application/json'},body:'{}'};
  web.document.cookie='faraday_idioma=en';
  const pedido=await web.fetch('/api/duelo',opciones);
  assert.equal(pedido.cookie,'faraday_idioma=en');assert.equal(new Headers(pedido.opciones.headers).get('X-Faraday-Idioma'),'es');
  assert.equal(new Headers(pedido.opciones.headers).get('content-type'),'application/json');assert.equal(pedido.opciones.body,'{}');
  assert.equal((await web.fetch('https://otro.test/api/duelo',opciones)).opciones,opciones);
  assert.equal((await abrir({app:true}).fetch('/api/duelo',opciones)).opciones,opciones);
  const sinCookie=abrir({url:'https://faraday.test/?idioma=en',conCookies:false});
  assert.equal(new Headers((await sinCookie.fetch('/api/day')).opciones.headers).get('X-Faraday-Idioma'),'en');
  assert.match(sinCookie.escrito,/daily-content\.js\?idioma=en/,'Sin cookie, el primer calendario también tiene que llegar en inglés');
  for(const caso of [{cookie:'faraday_idioma=en'},{app:true,url:'https://faraday.test/?idioma=en'}])assert.doesNotMatch(abrir(caso).escrito,/daily-content/);
}
// En index.html va el primero y sin defer.
assert.match(fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'),/<head>\s*<meta charset="utf-8">\s*<script src="i18n\.js"><\/script>/);

// ---------- Claves ----------
const claves=(código,archivo)=>analizarJs(código,archivo).claves.map(uno=>`${uno.espacio}|${uno.clave}`);
assert.deepEqual(claves("const t=I18n.de('pase');t`a ${n?t`b ${x} \\n`:t('c \\'d\\'')} e ${f({g:`${1}`})}`;"),['pase|a {0} e {1}','pase|b {0} \n',"pase|c 'd'"]);
assert.deepEqual(claves("const tApp=window.I18n?.de('app')??((s,...v)=>s);const u=de('srv-x'),m=marca('srv-y');tApp('A');u`B`;m('C');x.u('D');"),['app|A','srv-x|B','srv-y|C']);
assert.equal(piezas('a=b/c/d;if(x)/["`]/.test(y);`${{a:1}.a}`').filter(uno=>uno.k==='regex').length,1);
const errores=(código,archivo)=>analizarJs(código,archivo).errores.map(uno=>uno.línea+' '+uno.texto).join('\n');
assert.match(errores("const t=I18n.de('x');\nt(nombre)"),/^2 t\(…\) solo vale/);assert.match(errores("const t=I18n.de('x');t(a?'b':'c')"),/solo vale/);
assert.match(errores('t`Hola`'),/no hay ninguna etiqueta/);
assert.match(errores("const t=I18n.de('x');f(t=>t`Hola`)"),/tapa la etiqueta/);
assert.match(errores("const t=I18n.de('x');function f(a,t){return g(t`Hola`)}"),/tapa la etiqueta/);
assert.match(errores("const t=I18n.de('x');{let a=1,t=2;h(t`Hola`)}"),/tapa la etiqueta/);
assert.equal(errores("const t=I18n.de('x');f(t=>t*2);g(a,t('Hola'));{const b=t('Hola'),c=[t`Hola`]}"),'');
assert.match(errores("const t=I18n.de('x')",'dist/x.js'),/chocaría/);assert.equal(errores("(()=>{const t=I18n.de('x')})()",'dist/x.js'),'');

const html=analizarHtml('<html lang="es" data-i18n-ns="index"><head><title>Faraday</title><meta name="description" content="Una  cosa"></head><body>\n<p data-i18n>\n Hola <b>tú</b>\r\n y <br/>yo&nbsp;&copy; </p><button data-i18n-attrs="title" title="Abrir" aria-label="Cerrar">Suelto</button><b lang="en">English</b><p data-i18n>a <i data-i18n>b</i></p>');
assert.deepEqual(html.claves.map(uno=>uno.clave).slice(0,4),['Faraday','Una cosa','Hola <b>tú</b> y <br>yo&nbsp;©','Abrir']);
assert.deepEqual(html.sueltos.map(uno=>uno.texto),['Cerrar','Suelto']);assert.match(html.errores[0].texto,/dentro de otro/);
assert.equal(comoInner('<path d="M0" hidden/><a href=x>R&D</a>'),'<path d="M0" hidden=""></path><a href="x">R&amp;D</a>');

// ---------- Textos sin marcar ----------
const sueltos=código=>analizarJs(código).sueltos.map(uno=>uno.texto);
const enMedidas=código=>analizarJs(código,'dist/medidas.js').sueltos.map(uno=>uno.texto);
assert.deepEqual(enMedidas("const FIJAS=lista('veces|veces más granos');"),[]);
assert.deepEqual(enMedidas("panel.lista('Elige una unidad'); const título=lista('Tu respuesta');"),['Elige una unidad','Tu respuesta']);
for(const [código,...debe] of [
  ["toast('Premio recogido.')",'Premio recogido.'],["x='Cofre'",'Cofre'],["x=a?' hoy':''",'hoy'],["f(n,'premio','premios')",'premio','premios'],
  ['x.innerHTML=`<b class="${a?"uno":"dos"}" title="Abrir ${n}">${n===1?"queda":"quedan"} ${n}</b>`','Abrir …','queda','quedan'],
  ["x.setAttribute('aria-label','cerrar')",'cerrar'],["x.textContent='abrir'",'abrir'],["c.fillText('real',1,2)",'real'],["x=`<p ${a?'title=\"Hola\"':'hidden'}>`",'Hola'],
  ["const t=I18n.de('x');t`<b>${n} ${n>1?'puntos':'punto'}</b>`",'puntos','punto'],["x='te quedan de la otra'",'te quedan de la otra'],["throw Error('No se pudo')",'No se pudo'],
  ["const r={month:'Cada mes',year:'Cada año',day:'numeric'}",'Cada mes','Cada año'],
  ["const planes={month:'mensual',year:'anual'}",'mensual','anual'],
  ["x.append('abrir',icono,'cerrar');x.insertAdjacentText('beforeend','volver')",'abrir','cerrar','volver'],
  ["x.innerHTML='<i title=abrir>Salir</i>'",'abrir','Salir'],
  ["x.innerHTML='<i title=\"'+(ok?'abrir':'cerrar')+'\">Ver</i>'",'abrir','cerrar','Ver'],
]){assert.deepEqual(sueltos(código).sort(),debe.sort(),código)}
for(const código of ["x.className='Abierto ahora'","if(a==='Hola')b()","x.addEventListener('Hola',f)","console.warn('No se pudo')","c.font='700 12px Space Grotesk'","x={'Content-Type':'application/json'}","q('.home-friends svg, .portal')",
  "x.style.cssText='position:fixed;inset:0'","d='M12 3.5 14 8l4.5.6'","m['Hola']","const t=I18n.de('x');t('Hola');t`Van ${n}`","x=`<i class=\"icon ${a?'Is':'no'}\" style=\"--m:${n}%\"></i>`","y='translate(3px, 4px) scale(2)'","e.key==='Escape'?1:2","z='ease-in-out'","fetch('/api/duelo?id=1')",
  "new Intl.DateTimeFormat('es-ES',{weekday:'long',month:'short',year:'numeric',day:'2-digit',hour:'2-digit',minute:'2-digit'})","x='premios'+'premio'"])
  assert.deepEqual(sueltos(código),[],código);

// ---------- Las órdenes, en un proyecto de mentira ----------
const raíz=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-idiomas-'));
try{
  const pon=(archivo,texto)=>{fs.mkdirSync(path.dirname(path.join(raíz,archivo)),{recursive:true});fs.writeFileSync(path.join(raíz,archivo),texto)},lee=archivo=>JSON.parse(fs.readFileSync(path.join(raíz,archivo),'utf8'));
  pon('dist/pase.js',"(()=>{const t=I18n.de('pase');a(t`Van ${n} <b>de ${m}</b>`,t('Cofre'),t('Nuevo'));b('Falso aviso')})()");pon('lib/duelos.mjs',"const t=de('srv-duelos');t('Rival')");
  pon('idiomas/en/pase.json',JSON.stringify({Vieja:'Old',Cofre:'¡Chest!','Van {0} <b>de {1}</b>':'{1} of {1}'}));pon('idiomas/en/srv-duelos.json','{"Rival":"Opponent"}');pon('idiomas/en/avatar.json','{"Pelo":"Hair"}');
  const tipos=()=>comprobar(['dist/pase.js'],{raíz}).map(uno=>uno.tipo).sort().join(' ');
  assert.equal(tipos(),'etiquetas huecos signos sin marcar sin traducir sobra');
  assert.deepEqual(extraer(['dist/pase.js'],{raíz}),[{espacio:'pase',claves:3,nuevas:1,vacías:1}]);
  assert.deepEqual(Object.keys(lee('idiomas/en/pase.json')),['Van {0} <b>de {1}</b>','Cofre','Nuevo','Vieja']);assert.equal(lee('idiomas/en/pase.json').Vieja,'Old');
  ignorar('dist/pase.js',['Falso aviso'],{raíz});pon('idiomas/en/pase.json',JSON.stringify({'Van {0} <b>de {1}</b>':'<b>{1}</b> in total, {0} done',Cofre:'Chest',Nuevo:'New'}));
  assert.equal(tipos(),'');
  assert.equal(juntar({raíz,soloComprobar:true}).viejos.length,2);assert.equal(juntar({raíz}).viejos.length,2);assert.equal(juntar({raíz}).viejos.length,0,'la misma entrada da la misma salida');
  const web=fs.readFileSync(path.join(raíz,'dist/i18n/en.js'),'utf8');assert.match(web,/"Cofre":"Chest"/);assert.match(web,/Hair/);assert.doesNotMatch(web,/srv-|Opponent/);
  const servidor=(await import('data:text/javascript,'+encodeURIComponent(fs.readFileSync(path.join(raíz,'lib/idiomas-en.mjs'),'utf8')))).default;assert.deepEqual(servidor,{avatar:{Pelo:'Hair'},'srv-duelos':{Rival:'Opponent'}});
  assert.doesNotMatch(paqueteWeb({raíz,sin:['pase']}),/Chest/);
  pon('idiomas/en/pase.json','{roto');assert.equal(juntar({raíz,soloComprobar:true}).avisos.length,1);assert.equal(tipos().includes('error'),true);
}finally{fs.rmSync(raíz,{recursive:true,force:true})}

const {viejos,avisos}=juntar({soloComprobar:true});
assert.deepEqual([...viejos,...avisos],[],'Los diccionarios han cambiado: node scripts/idiomas.mjs juntar');
console.log('Idiomas: etiqueta, claves, textos sin marcar y archivos generados, bien.');
