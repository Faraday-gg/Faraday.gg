// La letra grande del iPhone, sin iPhone. En la app, app-ios.js pone -webkit-text-size-adjust, que en el ordenador no hace
// nada: con --letra, el simulador reescribe las hojas de estilo para que cada tamaño (y cada alto de línea en píxeles) se
// multiplique por --letra, que es lo que hace Safari. Lo que va en em o en % ya hereda. El texto de las gráficas (SVG) no crece.
const FACTOR='var(--letra,1)',HEREDA=/^(inherit|initial|unset|revert|smaller|larger|0|[\d.]+(em|%))$/;
const por=valor=>`calc((${valor}) * ${FACTOR})`;
// Parte por un separador, sin entrar en los paréntesis ni en las comillas.
function partir(texto,separador){
  const trozos=[''];let dentro=0,comilla='';
  for(const letra of texto){
    if(comilla){if(letra===comilla)comilla=''}else if(letra==='"'||letra==="'")comilla=letra;else if(letra==='(')dentro++;else if(letra===')')dentro--;
    if(!dentro&&!comilla&&separador.test(letra))trozos.push('');else trozos[trozos.length-1]+=letra;
  }
  return trozos.filter(Boolean);
}
const sin=valor=>[valor.replace(/\s*!important/,'').trim(),/!important/.test(valor)?' !important':''];
const alto=valor=>/^[\d.]+px$/.test(valor)?por(valor):valor;
function atajo(valor){ // font: 800 12px/1.2 var(--font)
  const trozos=partir(valor.replace(/\s*\/\s*/g,'/'),/\s/),i=trozos.findIndex(uno=>/^(\.?\d[\d.]*(px|r?em|v[wh]|dvh|svh|cq[wi]|%)|clamp\(|min\(|max\(|calc\()/.test(uno));
  if(i<0)return valor;
  const [tamaño,línea]=partir(trozos[i],/\//);trozos[i]=(HEREDA.test(tamaño)?tamaño:por(tamaño))+(línea?'/'+alto(línea):'');return trozos.join(' ');
}
export const conLetra=css=>css.replace(/@font-face\s*{[^}]*}|(?<=[;{\s]|\*\/)(font-size|line-height|font)(\s*:\s*)([^;{}]+)/g,(todo,propiedad,medio,suyo)=>{
  if(!propiedad)return todo;
  const [valor,importa]=sin(suyo);return propiedad+medio+(propiedad==='font'?atajo(valor):propiedad==='line-height'?alto(valor):HEREDA.test(valor)?valor:por(valor))+importa;
});
// Los tamaños que pone el navegador por su cuenta.
export const BASE=`<style>:where(body){font-size:${por('16px')}}:where(button,input,select,textarea){font-size:${por('13.333px')}}svg *{--letra:1}</style>`;
