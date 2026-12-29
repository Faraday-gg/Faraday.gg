// La protección contra dos toques seguidos (dist/app.js): el segundo no cuenta si llega enseguida, en el mismo sitio, y ahí ya
// hay otra cosa (otra pantalla, un diálogo o un «Confirmar»). Todo lo demás pasa.
import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const app=fs.readFileSync(new URL('../dist/app.js',import.meta.url),'utf8').replace(/\r/g,'');
const from=app.indexOf('// Dos toques seguidos no pueden cobrar'),to=app.indexOf('// Safari de iPhone solo aplica :active');
assert.ok(from>0&&to>from,'dist/app.js ya no tiene la protección contra dos toques donde se esperaba');
let now=0,encima=null,oye=null;
vm.runInNewContext(app.slice(from,to),{performance:{now:()=>now},document:{elementFromPoint:()=>encima},addEventListener:(type,fn,capture)=>{assert.equal(type,'click');assert.equal(capture,true,'Se escucha antes que nadie');oye=fn}});
const boton=(texto,dataset={})=>({tagName:'BUTTON',textContent:texto,dataset,getAttribute:()=>null,closest(){return this}});
// Toca en (x,y) a los `ms`; lo que queda debajo del dedo es lo tocado. Devuelve si el toque cuenta.
function toca(ms,que,{x=100,y=500,detail=1}={}){
  now=ms;const antes=encima;encima=que;let cuenta=true;
  oye({detail,clientX:x,clientY:y,target:que,preventDefault(){cuenta=false},stopImmediatePropagation(){}});
  if(!cuenta)encima=que??antes;return cuenta;
}
const listo=boton('Listo'),comprar=boton('320',{buyChest:'iman'});
assert.ok(toca(1000,listo));
assert.equal(toca(1280,comprar),false,'«Listo» y debajo un precio: el segundo toque no compra');
assert.equal(toca(1500,comprar),false,'Un tercer toque encadenado tampoco');
assert.ok(toca(2000,comprar),'Con calma, sí');
const cambiar=boton('Cambiar',{swap:'a'});
assert.ok(toca(3000,cambiar));
assert.equal(toca(3280,boton('Confirmar · 30 ≈',{swap:'a'})),false,'Un doble toque no confirma');
assert.ok(toca(3900,boton('Confirmar · 30 ≈',{swap:'a'})));
const mas=boton('Guardar punto');
assert.ok(toca(5000,mas)&&toca(5080,mas)&&toca(5160,boton('Guardar punto')),'Repetir el mismo botón pasa, aunque se haya vuelto a dibujar');
assert.ok(toca(6000,boton('Jugar'))&&toca(6100,boton('Volver'),{x:100,y:300}),'Otro botón en otro sitio pasa');
// Dos teclas vecinas, tocadas junto al borde: la primera sigue donde estaba.
const uno=boton('1'),dos=boton('2');
assert.ok(toca(7000,uno));now=7090;encima=uno;let cuenta=true;
oye({detail:1,clientX:118,clientY:500,target:dos,preventDefault(){cuenta=false},stopImmediatePropagation(){}});
assert.ok(cuenta,'Teclear deprisa no pierde cifras');
// El toque en una etiqueta llega otra vez, repetido por el navegador, en su casilla: no cuenta como otra cosa.
const activar={...boton('Avisarme'),tagName:'LABEL'},interruptor={...boton(''),tagName:'INPUT'};activar.control=interruptor;
for(const ms of [8000,8200]){assert.ok(toca(ms,activar),'Dos toques en la etiqueta quitan y ponen la marca');encima=activar;oye({detail:1,clientX:100,clientY:500,target:interruptor,preventDefault(){assert.fail()},stopImmediatePropagation(){}})}
// El mismo botón, que cuenta en su texto lo que se le va poniendo (una casilla de la ruleta con sus fichas): cada toque vale.
const casilla=boton('17',{spot:'n17'});let fichas=0;
for(let ms=9000;ms<9600;ms+=120){assert.ok(toca(ms,casilla),'Tocar deprisa la misma casilla no pierde fichas');casilla.textContent='17'+(fichas+=5)}
const borrar=boton('Borrar');
assert.ok(toca(10000,borrar));borrar.textContent='Confirmar';
assert.equal(toca(10200,borrar),false,'Si el mismo botón pasa a pedir «Confirmar», el segundo toque no confirma');
assert.ok(toca(11000,cambiar)&&toca(11100,boton('Confirmar'),{detail:0}),'El teclado y los toques desde código pasan siempre');
console.log('OK: dos toques seguidos no confirman, compran ni atraviesan una pantalla nueva; jugar deprisa no pierde toques.');
