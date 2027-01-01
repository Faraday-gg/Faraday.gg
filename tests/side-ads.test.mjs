import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// La lógica pura de los anuncios laterales (dist/side-ads.js) se carga sin DOM: solo expone SideAds.decide.
const source=fs.readFileSync(new URL('../dist/side-ads.js',import.meta.url),'utf8');
const context={window:{}};
vm.createContext(context);vm.runInContext(source,context);
const {decide}=context.window.SideAds;
assert.equal(typeof decide,'function');

// Portada a 1920 px: 255 px libres a cada lado.
const base={width:1920,height:1080,free:{left:255,right:255},freeHeight:900,plus:false,pending:false,view:'home',provider:'simulado',dialogOpen:false,desktop:true};
const ok=decide(base);
assert.equal(ok.show,true);assert.deepEqual({...ok.size},{width:160,height:600});assert.deepEqual({...ok.sides},{left:true,right:true});

// Plus no ve anuncios; mientras el plan está pendiente, tampoco.
assert.equal(decide({...base,plus:true}).show,false);assert.equal(decide({...base,plus:true}).reason,'plus');
assert.equal(decide({...base,pending:true}).show,false);assert.equal(decide({...base,pending:true}).reason,'plan-pendiente');

// Proveedor: «ninguno», desconocido o ausente no pinta nada; AdSense y simulado, sí.
for(const provider of ['ninguno','otro',undefined,null,''])assert.equal(decide({...base,provider}).show,false,`proveedor ${provider}`);
assert.equal(decide({...base,provider:'adsense'}).show,true);

// Vistas prohibidas (inmersivas, duelo en curso) o desconocidas, y cualquier diálogo abierto.
for(const view of ['casino','ascension','archivo-vivo','trends','duel','plus','','desconocida'])
  assert.equal(decide({...base,view}).show,false,`vista ${view}`);
for(const view of ['home','daily','league','community','circuit','profile','market','duel-lobby','duel-end'])
  assert.equal(decide({...base,view}).show,true,`vista ${view}`);
assert.equal(decide({...base,dialogOpen:true}).show,false);assert.equal(decide({...base,dialogOpen:true}).reason,'dialogo');

// Móvil, tableta o ventana estrecha: nunca.
assert.equal(decide({...base,desktop:false}).show,false);
assert.equal(decide({...base,width:1024,free:{left:300,right:300}}).show,false);
assert.equal(decide({...base,width:375,free:500}).show,false);

// Sin sitio de verdad: 160 + 16 de tarjeta + 24 de margen al contenido + 12 al borde = 212 px como mínimo.
assert.equal(decide({...base,free:{left:211,right:211}}).show,false);
assert.equal(decide({...base,free:{left:211,right:211}}).reason,'sin-sitio');
assert.equal(decide({...base,free:212}).show,true);
assert.equal(decide({...base,free:{left:24,right:24}}).show,false,'La portada a 1440 px no deja sitio');
// Ni alto suficiente para el hueco de 600 px.
assert.equal(decide({...base,freeHeight:640}).show,false);assert.equal(decide({...base,freeHeight:640}).reason,'alto');
assert.equal(decide({...base,height:650}).show,false);

// Un solo lado con sitio: solo esa columna.
const one=decide({...base,free:{left:118,right:420}});
assert.equal(one.show,true);assert.deepEqual({...one.sides},{left:false,right:true});

// 160 frente a 300: el de 300 exige 300 + 16 + 24 + 12 y 40 px de holgura (392) en todos los lados que se muestran.
assert.equal(decide({...base,free:391}).size.width,160);
assert.equal(decide({...base,free:392}).size.width,300);
assert.equal(decide({...base,free:{left:640,right:640}}).size.width,300);
assert.equal(decide({...base,free:{left:358,right:660}}).size.width,160,'Las dos columnas comparten tamaño');
assert.equal(decide({...base,free:{left:100,right:660}}).size.width,300,'Un lado sin columna no limita el otro');

// AdSense sin bloque configurado en un lado: ese lado no se muestra.
const slots=decide({...base,provider:'adsense',slots:{left:'123',right:null}});
assert.deepEqual({...slots.sides},{left:true,right:false});
assert.equal(decide({...base,provider:'adsense',slots:{left:null,right:null}}).show,false);

// Lo que se mide es lo que se ve: las pestañas del armario que quedan fuera de su barra al desplazarla no quitan el anuncio,
// pero nada que esté a la vista deja de contar.
{
  const {visibleBox}=context.window.SideAds,styleOf=node=>({position:'static',overflowX:'visible',overflowY:'visible',...node.style});
  const node=(box,parentElement,style={},offsetParent=parentElement)=>({getBoundingClientRect:()=>({left:box[0],right:box[1],top:box[2]??100,bottom:box[3]??140}),parentElement,offsetParent,style,localName:'div'});
  const html=node([0,1440,0,900],null),body={...node([0,1440,0,900],html),localName:'body'},panel=node([540,1220,60,900],body);
  const bar=node([570,1220],panel,{overflowX:'auto',overflowY:'auto'}),of=(...args)=>{const box=visibleBox(node(...args),styleOf);return box&&[box.left,box.right]};
  assert.equal(of([188,270],bar),null,'Una pestaña escondida a la izquierda no cuenta');
  assert.equal(of([1300,1400],bar),null,'Ni a la derecha');
  assert.deepEqual(of([540,640],bar),[570,640],'La que asoma cuenta por lo que se ve');
  assert.deepEqual(of([188,270],panel),[188,270],'Un botón que se sale de un contenedor que no recorta cuenta entero');
  assert.deepEqual(of([188,270],bar,{position:'fixed'}),[188,270],'Lo fijo cuenta siempre');
  assert.deepEqual(of([188,270],bar,{position:'absolute'},panel),[188,270],'Lo absoluto que escapa de la barra también');
  const tab=node([188,270],bar,{position:'relative'});
  assert.equal(of([260,275],tab,{position:'absolute'}),null,'El aviso de una pestaña escondida, no');
  assert.equal(of([600,700,20,50],bar),null,'Tampoco lo escondido por arriba');
  // Con las pestañas escondidas fuera de la cuenta, a 1440 px vuelve a haber sitio a la izquierda.
  assert.equal(decide({...base,width:1440,view:'profile',free:{left:220,right:220}}).sides.left,true);
}

// Sin argumentos: no se muestra nada.
assert.equal(decide().show,false);assert.equal(decide({}).show,false);

// Integración en la página y garantías de AdSense del código.
const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
assert.match(html,/<script src="ads\.js" defer><\/script>\s*<script src="side-ads\.js" defer><\/script>/);
assert.match(html,/<link rel="stylesheet" href="side-ads\.css">/);
assert.match(html,/<a href="legal\/cookies\.html" data-privacy-choices hidden data-i18n>/,'El enlace de privacidad empieza oculto y cae a la política de cookies');
assert.ok(source.indexOf('requestNonPersonalizedAds=1')<source.indexOf("document.createElement('script')"),'Solo anuncios no personalizados, fijado antes de cargar el script');
assert.match(source,/crossOrigin='anonymous'/);
assert.match(source,/data-open-plus="anuncios"/);
assert.match(source,/tagForAgeTreatment=AGE_TREATMENT/);
assert.equal((source.match(/\.push\(\{\}\)/g)||[]).length,1,'Una sola petición por hueco, sin refresco');
assert.match(source,/googlefc\.callbackQueue/);

console.log('side-ads: Plus, plan pendiente, proveedor, vistas prohibidas, sitio libre y tamaños 160/300 correctos');
