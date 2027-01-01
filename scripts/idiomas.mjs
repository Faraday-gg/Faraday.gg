// Textos en inglés del juego y del servidor: comprueba lo que falta, crea los diccionarios y los junta.
// Las normas para marcar un texto están en docs/modulos/idiomas.md. Sin dependencias.
//
//   node scripts/idiomas.mjs comprobar [archivo…]            sin archivos, todos los de dist/ y lib/. Sale con 1 si hay algo
//   node scripts/idiomas.mjs extraer <archivo…>              añade a idiomas/en/<espacio>.json las claves que falten, vacías
//   node scripts/idiomas.mjs pares <espacio…>                español e inglés, uno debajo de otro
//   node scripts/idiomas.mjs ignorar <archivo> <texto…>      apunta en idiomas/ignorar.json textos que no son para el jugador
//   node scripts/idiomas.mjs juntar [--comprobar]            rehace dist/i18n/en.js y lib/idiomas-en.mjs (o mira si están al día)
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {comoInner,esPalabra,etiquetas,limpia,piezas,sinEntidades} from './idiomas-lector.mjs';

const RAÍZ=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
// Espacios de la web que también lee el servidor, porque carga el mismo archivo.
export const COMPARTIDOS=['avatar','chests','categories','casino-rules','bets-rules','archivo-vivo-rondas'];
// Lo que no se traduce, con su porqué.
const NO_SE_MIRAN={
  'dist/i18n.js':'es quien traduce','dist/questions.js':'copia de respaldo','dist/lobby.js':'no se carga','dist/lobby-world.js':'no se carga',
  'lib/idioma.mjs':'es quien traduce','lib/idiomas-en.mjs':'generado','lib/panel-denuncias.mjs':'página privada de denuncias',
  'lib/palabras.mjs':'listas del filtro de palabras','lib/generar.mjs':'instrucciones para OpenAI: esos retos salen en español','lib/publicar.mjs':'guion de despliegue','lib/lobby.mjs':'la plaza no se carga','lib/fotos.mjs':'guion de despliegue',
};

// Funciones cuyos textos sirven para reconocer lo escrito en español, no para enseñarlo. Apuntarlos con «ignorar» obligaría a repetir la lista entera con cada palabra nueva.
const RECONOCEN={'dist/medidas.js':'lista'};

// ---------- Qué es un texto para el jugador ----------
const LEGIBLES=new Set(['aria-label','aria-description','aria-roledescription','aria-valuetext','title','placeholder','alt','label']);
const NEUTRAS=/^(?:Faraday(?:\.gg)?|Plus|PLUS|Google|Discord|Twitch|GitHub|Apple|iPhone|PP|XP|VS|OK|DM|AM|PM|px|km|kg|cm|mm|ms|m|s|h|x|X|gg|https?)$/;
const CORRIENTES=new Set('de la el los las un una unos unas en y o e u que se te tu tus su sus mi mis no ni si con por para sin sobre es son ha han hay del al lo le les más ya muy hoy ayer todo toda todos todas este esta esto ese esa cada otro otra como cuando solo aún aquí te me nos entre hasta desde pero'.split(' '));
const JUEGO=new Set('hoy ayer faradio faradios premio premios día días punto puntos nivel partida partidas pregunta preguntas hora horas minuto minutos segundo segundos rival rivales jugador jugadores ronda rondas victoria victorias derrota derrotas amigo amigos mes meses semana semanas vez veces pieza piezas reto retos duelo duelos voto votos gratis activo activa activos activas nuevo nueva nuevos nuevas'.split(' '));
const TECLAS=new Set('NFD NFC NFKD NFKC Escape Enter Tab Space Backspace Delete Home End Shift Control Alt Meta Unidentified GET POST PUT HEAD PATCH DELETE BUTTON INPUT TEXTAREA SELECT CANVAS DIALOG DOM Bearer Basic Infinity NaN None UTF Lax Strict Path Secure Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split(' '));
const HUECO='\uFFFC';
const TÉCNICO=/^(?:https?:|data:|blob:|\.{0,2}\/|[#.[]\S)|[{};]\s*(?:$|[\w-]+\s*:)|(?:rgba?|hsla?|calc|translate\w*|scale\w*|rotate\w*|var|url|cubic-bezier|drop-shadow|blur|matrix\w*|\w*-gradient|clamp|min|max|repeat|steps|inset)\(|\b(?:\d|\uFFFC)(?:px|rem|em|vh|vw|deg|ms|fr)\b|gl_|^(?:prefers-|\(m(?:ax|in)-|\(prefers)|^[MmLlHhVvCcSsQqTtAaZz\d\s,.\uFFFC-]+$/;
const DE_CSS=new Set('solid dashed dotted auto none center left right top bottom ease linear infinite both forwards bold normal inherit sans serif system'.split(' '));

// Parte un trozo de HTML (o un texto suelto) en lo que se lee, y dice dónde cae cada hueco: en el texto, dentro de una etiqueta o en
// un atributo. El trozo puede empezar o acabar a mitad de una etiqueta.
export function escanear(crudo,inicio){
  const partes=[],huecos=[];let hay=false,estado=inicio||{en:'texto'},desde=0,i=0;
  if(!inicio){
    if(/^\s*[\w:-]+\s*=\s*["']/.test(crudo))estado={en:'etiqueta'};
    else if(/^[^<>"]*"[^<>]*>/.test(crudo))estado={en:'atributo',nombre:'',cierre:'"'};
    else if(/^[^<>"']*>[^<]*<\//.test(crudo)&&/^[\s\w-]*>/.test(crudo))estado={en:'etiqueta'};
  }
  const guarda=(hasta,nombre)=>{const texto=crudo.slice(desde,hasta);if(texto)partes.push({texto,desde,nombre})};
  for(;i<crudo.length;i++){
    const c=crudo[i];
    if(c===HUECO)huecos.push({en:estado.en,nombre:estado.nombre});
    if(estado.en==='texto'){
      if(c!=='<'||!/[a-zA-Z/!]/.test(crudo[i+1]||''))continue;
      guarda(i);hay=true;
      const salta=/^<!--[\s\S]*?(?:-->|$)|^<(style|script)\b[\s\S]*?(?:<\/\1>|$)/.exec(crudo.slice(i));
      if(salta){for(const uno of salta[0])if(uno===HUECO)huecos.push({en:'atributo',nombre:''});i+=salta[0].length-1;desde=i+1;continue}
      estado={en:'etiqueta'};
    }else if(estado.en==='etiqueta'){
      if(c==='>'){hay=true;estado={en:'texto'};desde=i+1}
      else if(c==='='){
        const valor=/^\s*([^\s"'=<>\x60]+)/.exec(crudo.slice(i+1)),nombre=/([\w:-]+)\s*$/.exec(crudo.slice(0,i))?.[1];
        if(valor&&LEGIBLES.has(nombre)){
          desde=i+1+valor[0].length-valor[1].length;guarda(desde+valor[1].length,nombre);
          for(const uno of valor[1])if(uno===HUECO)huecos.push({en:'atributo',nombre});
          i+=valor[0].length;
        }
      }
      else if(c==='"'||c==="'"){estado={en:'atributo',nombre:/([\w:-]+)\s*=\s*$/.exec(crudo.slice(0,i))?.[1]||'',cierre:c};desde=i+1}
    }else if(c===estado.cierre){hay=true;if(LEGIBLES.has(estado.nombre))guarda(i,estado.nombre);estado={en:'etiqueta'}}
  }
  if(estado.en==='texto'||estado.en==='atributo'&&LEGIBLES.has(estado.nombre))guarda(i,estado.nombre);
  return {partes,huecos,hay};
}
const palabrasDe=texto=>(texto.replaceAll(HUECO,' ').match(/\p{L}[\p{L}\p{M}'’.]*/gu)||[]).map(uno=>uno.replace(/\.$/,''));
// Un texto que seguro que se ve: basta con que tenga alguna letra que no sea una marca o una unidad.
const fuerte=texto=>palabrasDe(sinEntidades(texto)).some(uno=>!NEUTRAS.test(uno));
// Un texto del que no se sabe adónde va.
export function sospechoso(crudo){
  const texto=sinEntidades(crudo);
  if(/[áéíóúüñÁÉÍÓÚÜÑ¿¡«»]/.test(texto))return !/^[.#[]|^\S*[_/=]\S*$/.test(texto);
  if(!fuerte(texto)||TÉCNICO.test(texto))return false;
  const sueltas=texto.split(/\s+/).filter(uno=>/^[("'“]*\p{L}[\p{L}'’]*[)"'”\].,:;!?…%]*$/u.test(uno)),letras=sueltas.map(uno=>uno.replace(/[^\p{L}'’]/gu,''));
  if(!letras.length)return false;
  const conHueco=texto.includes(HUECO),primera=palabrasDe(texto)[0]||'',mayúscula=/^\p{Lu}/u.test(primera);
  if(letras.length>1)return letras.some(uno=>CORRIENTES.has(uno.toLowerCase()))||mayúscula&&letras.includes(primera)||sueltas.some(uno=>/[.:!?…,;]$/.test(uno))&&!letras.every(uno=>DE_CSS.has(uno));
  const una=letras[0];
  if(TECLAS.has(una)||NEUTRAS.test(una)||/^[a-z-]+:$/.test(texto))return false; // «duelo:» es el principio de una clave guardada.
  if(/^\p{Lu}[\p{Ll}'’]+$/u.test(una)||/^\p{Lu}{3,}$/u.test(una))return true;
  if(/[:!?…]$/.test(sueltas[0])&&una.length>2)return true;
  return (/^\s|\s$/.test(texto)||conHueco)&&(JUEGO.has(una)||CORRIENTES.has(una));
}

// ---------- Un archivo de JavaScript ----------
const COMPARA=new Set(['===','!==','==','!=']);
const LLAMADA_NO=new Set('addEventListener removeEventListener querySelector querySelectorAll closest matches getElementById getElementsByClassName getItem setItem removeItem createElement createElementNS getContext dispatchEvent CustomEvent Event KeyboardEvent getAttribute hasAttribute removeAttribute toggleAttribute split startsWith endsWith includes indexOf lastIndexOf has get delete matchMedia setProperty getPropertyValue import fetch Symbol RegExp URL Date NumberFormat DateTimeFormat PluralRules RelativeTimeFormat ListFormat toLocaleString toLocaleDateString toLocaleTimeString localeCompare require Worker FontFace animate execCommand $ $$ $id byId de marca traducir log'.split(' '));
const LLAMADA_VISIBLE=new Set('showToast toast alert confirm prompt fillText strokeText createTextNode insertAdjacentText'.split(' '));
const NOMBRE_NO=new Set('className id type font fillStyle strokeStyle shadowColor cssText href src method mode cache credentials textAlign textBaseline role rel target autocomplete inputMode class event icon color background transform transition easing timeZone lineCap lineJoin globalCompositeOperation'.split(' '));
const NOMBRE_VISIBLE=new Set('textContent innerText innerHTML outerHTML title placeholder alt ariaLabel text label description heading subtitle'.split(' '));

export function analizarJs(código,archivo=''){
  const lista=piezas(código),claves=[],errores=[],sueltos=[],marcas=new Map(),declaradas=new Set(),cubiertos=new Set(),usos=[];
  const mal=(i,texto)=>errores.push({línea:lista[i].línea,texto});
  // Qué paréntesis, llave o hueco encierra a cada pieza (-1: ninguno).
  const dentro=[],pila=[-1];lista.forEach((uno,i)=>{if(uno.par<i)pila.pop();dentro.push(pila.at(-1));if(uno.par>i)pila.push(i)});
  const v=i=>lista[i]?.k==='texto'||lista[i]?.k==='plantilla'?undefined:lista[i]?.v;
  const esId=i=>lista[i]?.k==='id'&&!esPalabra(lista[i].v);
  const fin=i=>lista[i].par>i?lista[i].par:i; // Última pieza de lo que empieza en i.
  const atrás=i=>lista[i]?.par<i?lista[i].par:i; // Primera pieza de lo que acaba en i.

  // 1. Las etiquetas: nombre=I18n.de('x'), nombre=window.I18n?.de('x')??…, nombre=de('x') o nombre=marca('x').
  lista.forEach((uno,i)=>{
    if(uno.k!=='id'||!/^(de|marca)$/.test(uno.v)||v(i+1)!=='('||lista[i+2]?.k!=='texto'||v(i+3)!==')')return;
    let k=i-1;if(v(k)==='.'||v(k)==='?.'){if(v(k-1)!=='I18n')return;k-=2;if(v(k)==='.'||v(k)==='?.')k-=2}
    if(v(k)!=='='||!esId(k-1))return;
    const nombre=lista[k-1].v,espacio=lista[i+2].v;declaradas.add(k-1);
    if(marcas.has(nombre)&&marcas.get(nombre)!==espacio)mal(i,`la etiqueta «${nombre}» ya es la de «${marcas.get(nombre)}»: ponle otro nombre a la de «${espacio}»`);
    else marcas.set(nombre,espacio);
    // Los guiones clásicos comparten sus nombres de fuera: dos «const t» en dos archivos paran la web.
    if(dentro[k-1]===-1&&nombre.length<3&&/^dist\//.test(archivo)&&!lista.some((otro,n)=>dentro[n]===-1&&/^(import|export)$/.test(otro.v)&&otro.k==='id'&&v(n+1)!=='('))mal(k-1,`«${nombre}» está fuera de toda función y chocaría con la de otro archivo: llámala, por ejemplo, tApp`);
  });

  // 2. Sus usos, que son las claves.
  lista.forEach((uno,i)=>{
    if(uno.k==='plantilla'&&lista[i-1]?.k==='id'&&!esPalabra(lista[i-1].v)&&!['.','?.'].includes(v(i-2))){
      const nombre=lista[i-1].v;if(!marcas.has(nombre)){mal(i,`«${nombre}\`…\`»: en este archivo no hay ninguna etiqueta «${nombre}»`);return}
      cubiertos.add(i);usos.push([nombre,i-1]);claves.push({espacio:marcas.get(nombre),clave:uno.trozos.reduce((todo,otro,n)=>`${todo}{${n-1}}${otro}`),línea:uno.línea});
    }
    if(uno.k==='id'&&marcas.has(uno.v)&&!declaradas.has(i)&&v(i+1)==='('&&!['.','?.','function'].includes(v(i-1))&&v(lista[i+1].par+1)!=='{'&&v(lista[i+1].par+1)!=='=>'){
      usos.push([uno.v,i]);
      if(lista[i+2].k==='texto'&&i+3===lista[i+1].par){cubiertos.add(i+2);claves.push({espacio:marcas.get(uno.v),clave:lista[i+2].v,línea:uno.línea})}
      else mal(i,`${uno.v}(…) solo vale con un texto escrito ahí: ${uno.v}('texto') o ${uno.v}\`texto \${hueco}\``);
    }
  });

  // 3. Un parámetro o una variable con el nombre de la etiqueta la tapa: t`…` ahí dentro no traduce, falla.
  const finDe=i=>{if(v(i)==='{')return lista[i].par;for(;i<lista.length;i=fin(i)+1)if([',',';'].includes(v(i))||lista[i].par<i)return i;return i};
  lista.forEach((uno,i)=>{
    if(uno.k!=='id'||!marcas.has(uno.v)||declaradas.has(i)||['.','?.'].includes(v(i-1))||!usos.some(([nombre])=>nombre===uno.v))return;
    let zona=null,abre=dentro[i],antes=v(i-1);
    if(v(i+1)==='=>')zona=[i,finDe(i+2)];
    else if(['(',',','...','{','[',':','const','let','var'].includes(antes)){
      while(abre>=0&&['{','['].includes(v(abre))&&['(',',',':','{','[','const','let','var'].includes(v(abre-1))&&!/^(const|let|var)$/.test(antes)){antes=v(abre-1);abre=dentro[abre]}
      const cierre=lista[abre]?.par;
      if(v(abre)==='('&&v(cierre+1)==='=>')zona=[i,finDe(cierre+2)];
      else if(v(abre)==='('&&v(cierre+1)==='{'&&!/^(if|while|switch|for|with)$/.test(v(abre-1)||''))zona=[i,lista[cierre+1].par];
      else{
        let k=i-1;for(;k>abre&&![';','}','{'].includes(v(k))&&!/^(const|let|var)$/.test(v(k)||'');k=atrás(k)-1);
        if(/^(const|let|var)$/.test(v(k)||'')&&['const','let','var',','].includes(antes)&&(v(i+1)!=='('))zona=v(abre)==='('?[abre,finDe(cierre+1)]:[abre,lista[abre]?.par??lista.length];
      }
    }
    if(zona&&usos.some(([nombre,n])=>nombre===uno.v&&n!==i&&n>zona[0]&&n<zona[1]))mal(i,`aquí «${uno.v}» es otra cosa y tapa la etiqueta que se usa más abajo: cambia el nombre de uno de los dos`);
  });

  // 4. Los textos sin marcar. Primero, adónde va cada uno: 'no' (no se lee), 'sí' (se ve seguro), 'duda' o 'etiqueta' (atributos).
  const escaneos=new Map(),sitios=new Map();
  function sitio(i){if(!sitios.has(i)){sitios.set(i,'duda');sitios.set(i,mirarSitio(i))}return sitios.get(i)}
  function deNombre(nombre,deEstilo){return deEstilo||NOMBRE_NO.has(nombre)?'no':NOMBRE_VISIBLE.has(nombre)?'sí':'duda'}
  function mirarSitio(i){
    const antes=v(i-1),después=v(fin(i)+1),abre=dentro[i];
    if(COMPARA.has(antes)||COMPARA.has(después)||['case','in','from','import'].includes(antes)||después==='in')return 'no';
    if(después===':'&&['{',','].includes(antes)&&v(abre)==='{')return 'no';
    if(antes===';'&&después===';')return 'no';
    // Hacia atrás, dentro de la misma expresión, hasta lo que la recibe: «nombre =», «nombre :» o el principio.
    let k=i-1,recibe=null;
    for(;k>abre;k=atrás(k)-1){
      const uno=v(k);if([',',';','=>','return'].includes(uno)||lista[k].k==='id'&&uno==='return')break;
      if(uno==='='||uno==='+='||uno==='??='||uno==='||='){recibe=[v(k-1),v(k-3)==='style'||v(k-1)==='style'];break}
      if(uno===':'&&(lista[k-1].k==='id'||lista[k-1].k==='texto')&&['{',','].includes(v(k-2))&&v(abre)==='{'){recibe=[lista[k-1].v,false];break}
    }
    // «month» y «year» también llevan los nombres de los planes. Solo se omiten los formatos de Intl y las claves técnicas.
    if(recibe&&!recibe[1]&&/^(weekday|month|year|day|hour|minute)$/.test(recibe[0])){
      const valor=crudoDe(i);
      if(/^\p{Ll}+$/u.test(valor)&&!/^(numeric|short|long|narrow|weekday|month|year|day|hour|minute)$/.test(valor))return 'sí';
    }
    if(recibe)return deNombre(...recibe);
    if(abre<0||k>abre&&v(k)!==','&&v(abre)!=='(')return 'duda';
    if(v(abre)==='${'){
      const madre=dentro[abre],plantilla=lista[madre],suyo=sitio(madre);if(suyo==='no'&&!cubiertos.has(madre))return 'no';
      const {huecos,hay}=escaneo(madre),hueco=huecos[plantilla.huecos.indexOf(abre)]||{en:'texto'};
      if(hueco.en==='etiqueta')return 'etiqueta';
      if(hueco.en==='atributo')return LEGIBLES.has(hueco.nombre)?'sí':'no';
      return hay||cubiertos.has(madre)||suyo==='sí'||sospechoso(plantilla.trozos.join(HUECO))?'sí':'duda';
    }
    if(v(abre)==='['){
      if(esId(abre-1)||[')',']','?.'].includes(v(abre-1)))return 'no';
      return sitio(abre)==='no'?'no':'duda';
    }
    if(v(abre)!=='(')return 'duda';
    const quién=v(abre-1);
    if(!(lista[abre-1]?.k==='id'&&!esPalabra(quién)||quién==='import'||[')',']','?.'].includes(quién)))return ['if','while','for','switch'].includes(quién)?'duda':sitio(abre);
    let n=0;for(let k=abre+1;k<i;k=fin(k)+1)if(v(k)===',')n++;
    let objeto=abre-2;if(v(objeto)==='.'||v(objeto)==='?.')objeto=v(objeto-1);else objeto='';
    // Solo «const … = lista('una|otra')», no un método de pantalla llamado lista ni sus otros argumentos.
    if(RECONOCEN[archivo]===quién&&v(abre-2)==='='&&v(abre-4)==='const'&&i===abre+1&&!lista[i].huecos?.length&&crudoDe(i).includes('|'))return 'no';
    if(objeto==='console'||objeto==='classList'||LLAMADA_NO.has(quién))return 'no';
    if(/^replace(All)?$/.test(quién))return n?'duda':'no';
    if(quién==='setAttribute')return !n?'no':lista[abre+1].k==='texto'?LEGIBLES.has(lista[abre+1].v)?'sí':'no':'duda';
    if(quién==='insertAdjacentHTML'||quién==='insertAdjacentText')return n?'sí':'no';
    // headers.append('Set-Cookie',…) y params.append('id',…) no pintan nada en la pantalla.
    if(quién==='append'&&/^(headers|params|searchParams)$/.test(objeto))return 'no';
    if(LLAMADA_VISIBLE.has(quién)||/^(append|prepend|replaceChildren)$/.test(quién))return 'sí';
    return 'duda';
  }
  const crudoDe=i=>lista[i].k==='texto'?lista[i].v:lista[i].trozos.join(HUECO);
  function escaneo(i){if(!escaneos.has(i))escaneos.set(i,escanear(crudoDe(i),sitio(i)==='etiqueta'?{en:'etiqueta'}:undefined));return escaneos.get(i)}
  const líneaDe=(i,desde)=>{
    if(lista[i].k==='texto')return lista[i].línea;
    const antes=crudoDe(i).slice(0,desde),n=antes.split(HUECO).length-1;
    return (n?lista[lista[lista[i].huecos[n-1]].par].línea:lista[i].línea)+antes.slice(antes.lastIndexOf(HUECO)+1).split('\n').length-1;
  };
  // «faradio» y «faradios» uno al lado del otro: un singular y su plural.
  const pareja=i=>{const a=lista[i].v;return lista[i].k==='texto'&&/^\p{Ll}{3,}$/u.test(a)&&[i-2,i+2].some(n=>{const b=lista[n]?.k==='texto'&&lista[n].v;return b&&[',',':'].includes(v((i+n)/2))&&([a+'s',a+'es'].includes(b)||[b+'s',b+'es'].includes(a)&&b.length>2)})};
  lista.forEach((uno,i)=>{
    if(uno.k!=='texto'&&uno.k!=='plantilla'||cubiertos.has(i))return;
    const cuál=sitio(i);if(cuál==='no')return;
    if(uno.k==='texto'&&uno.v==='use strict')return;
    const {partes,hay}=escaneo(i);
    for(const una of partes){
      if(cuál==='etiqueta'&&!una.nombre)continue;
      const texto=limpia(una.texto);
      if(una.nombre||hay||cuál==='sí'?fuerte(una.texto)&&!/^[^\s\p{Lu}]*[_/=][^\s]*$/u.test(texto):sospechoso(una.texto)||pareja(i))sueltos.push({línea:líneaDe(i,una.desde+/^\s*/.exec(una.texto)[0].length),texto:texto.replaceAll(HUECO,'…')});
    }
  });
  return {espacios:[...new Set(marcas.values())],claves,errores,sueltos};
}

// ---------- Un archivo HTML ----------
export function analizarHtml(html){
  html=html.replace(/\r\n?/g,'\n');
  const lista=etiquetas(html),claves=[],errores=[],sueltos=[],pila=[];let espacio='index',título=false;
  const clave=(línea,texto)=>{if(texto)claves.push({espacio,clave:texto,línea})};
  const abierta=busca=>pila.find(busca);
  for(let i=0;i<lista.length;i++){
    const uno=lista[i];
    if(uno.k==='texto'){
      const texto=limpia(sinEntidades(html.slice(uno.desde,uno.hasta)));
      if(pila.at(-1)?.nombre==='title'&&!abierta(otro=>otro.nombre==='svg')){if(!título){título=true;clave(uno.línea,texto)}continue}
      if(fuerte(texto)&&!abierta(otro=>otro.marcada||otro.ajena))sueltos.push({línea:uno.línea,texto});
      continue;
    }
    if(uno.k==='cierra'){while(pila.length&&pila.pop().nombre!==uno.nombre);continue}
    if(uno.k!=='abre')continue;
    const tiene=nombre=>uno.atributos.find(([otro])=>otro===nombre)?.[1];
    if(uno.nombre==='html')espacio=tiene('data-i18n-ns')||espacio;
    if(uno.nombre==='meta'&&tiene('name')==='description')clave(uno.línea,limpia(tiene('content')||''));
    // Lo que lleva su propio «lang» está en ese idioma a propósito: el nombre de cada idioma en el selector.
    const madre=abierta(otro=>otro.marcada),ajena=uno.nombre!=='html'&&tiene('lang')!==undefined;
    const pedidos=(tiene('data-i18n-attrs')||'').split(/\s+/).filter(Boolean);
    if(madre&&(pedidos.length||tiene('data-i18n')!==undefined))errores.push({línea:uno.línea,texto:`<${uno.nombre}> marcado dentro de otro elemento con data-i18n: al traducir el de fuera se sustituye entero`});
    for(const nombre of pedidos){const valor=limpia(tiene(nombre)??'');if(valor)clave(uno.línea,valor);else errores.push({línea:uno.línea,texto:`data-i18n-attrs nombra «${nombre}» y el elemento no lo tiene`})}
    if(!madre&&!ajena)for(const [nombre,valor] of uno.atributos)if(LEGIBLES.has(nombre)&&!pedidos.includes(nombre)&&fuerte(valor))sueltos.push({línea:uno.línea,texto:limpia(valor)});
    const marcada=tiene('data-i18n')!==undefined;
    if(marcada){
      let n=i+1,hondo=uno.sola?0:1;
      for(;hondo&&n<lista.length;n++)if(lista[n].nombre===uno.nombre)hondo+=lista[n].k==='cierra'?-1:lista[n].k==='abre'&&!lista[n].sola?1:0;
      if(hondo||uno.sola)errores.push({línea:uno.línea,texto:`<${uno.nombre} data-i18n> no se cierra`});
      else{
        const interior=html.slice(uno.hasta,lista[n-1].desde),una=comoInner(interior);
        if(una)clave(uno.línea,una);else errores.push({línea:uno.línea,texto:`<${uno.nombre} data-i18n> está vacío`});
      }
    }
    if(!uno.sola)pila.push({nombre:uno.nombre,marcada,ajena});
  }
  return {espacios:[espacio],claves,errores,sueltos};
}

// ---------- Archivos ----------
const leer=(raíz,archivo)=>fs.readFileSync(path.join(raíz,archivo),'utf8');
const existe=(raíz,archivo)=>fs.existsSync(path.join(raíz,archivo));
const guardados=new Map();
export function analizar(raíz,archivo){
  const ruta=path.join(raíz,archivo),sello=fs.statSync(ruta).mtimeMs,antes=guardados.get(ruta);if(antes?.sello===sello)return antes.dice;
  let dice;try{dice=archivo.endsWith('.html')?analizarHtml(leer(raíz,archivo)):analizarJs(leer(raíz,archivo),archivo)}
  catch(error){dice={espacios:[],claves:[],errores:[{línea:1,texto:'no se puede leer: '+error.message}],sueltos:[]}}
  guardados.set(ruta,{sello,dice});return dice;
}
export function archivosDelJuego(raíz=RAÍZ){
  const en=(carpeta,patrón)=>existe(raíz,carpeta)?fs.readdirSync(path.join(raíz,carpeta)).filter(uno=>patrón.test(uno)).sort().map(uno=>`${carpeta}/${uno}`):[];
  return [...(existe(raíz,'dist/index.html')?['dist/index.html']:[]),...en('dist',/\.js$/),...en('dist/armario',/\.js$/),...en('lib',/\.mjs$/)].filter(uno=>!Object.hasOwn(NO_SE_MIRAN,uno));
}
const normal=(raíz,archivo)=>path.relative(raíz,path.resolve(raíz,archivo)).replaceAll('\\','/');
const esperar=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);
// Varios agentes escriben a la vez: archivo temporal y renombrar. En Windows, renombrar falla si otro lo está leyendo: se repite.
function escribir(raíz,archivo,texto){
  const final=path.join(raíz,archivo),temporal=`${final}.${process.pid}.tmp`;fs.mkdirSync(path.dirname(final),{recursive:true});
  if(fs.existsSync(final)&&fs.readFileSync(final,'utf8').replace(/\r\n/g,'\n')===texto)return false;
  fs.writeFileSync(temporal,texto);
  for(let n=0;;n++)try{fs.renameSync(temporal,final);return true}catch(error){if(n>40){fs.rmSync(temporal,{force:true});throw error}esperar(50)}
}
const enJson=dato=>JSON.stringify(dato,null,2)+'\n';
function diccionario(raíz,espacio){
  const archivo=`idiomas/en/${espacio}.json`;if(!existe(raíz,archivo))return {};
  const dato=JSON.parse(leer(raíz,archivo));if(!dato||typeof dato!=='object'||Array.isArray(dato))throw Error('tiene que ser un objeto');
  return dato;
}
// Todas las claves de un espacio, en el orden en que salen, miren al archivo que miren: dos pueden compartirlo.
function clavesDe(raíz,espacio,todos=archivosDelJuego(raíz)){
  const señal=new RegExp(`['"]${espacio.replace(/[^\w-]/g,'')}['"]`),suyas=new Map();
  for(const archivo of todos)if(guardados.has(path.join(raíz,archivo))||señal.test(leer(raíz,archivo))||archivo.endsWith('.html'))for(const una of analizar(raíz,archivo).claves)if(una.espacio===espacio&&!suyas.has(una.clave))suyas.set(una.clave,{archivo,línea:una.línea});
  return suyas;
}

// ---------- Órdenes ----------
const huecosDe=texto=>[...new Set(texto.match(/\{\d+\}/g))].sort().join(' ');
// Las etiquetas de un texto, sin mirar el orden ni lo que dicen los atributos que se leen: eso sí se traduce.
const etiquetasDe=texto=>etiquetas(texto).filter(uno=>uno.k==='abre'||uno.k==='cierra').map(uno=>uno.k==='cierra'?`</${uno.nombre}>`:`<${[uno.nombre,...uno.atributos.map(([nombre,valor])=>LEGIBLES.has(nombre)?nombre:`${nombre}="${valor}"`)].join(' ')}>`).sort().join('');
export function comprobar(archivos,{raíz=RAÍZ}={}){
  const todos=archivosDelJuego(raíz),pedidos=archivos?.length?archivos.map(uno=>normal(raíz,uno)):todos,problemas=[],espacios=new Set();
  let ignorados={};try{if(existe(raíz,'idiomas/ignorar.json'))ignorados=JSON.parse(leer(raíz,'idiomas/ignorar.json'))}catch(error){problemas.push({archivo:'idiomas/ignorar.json',línea:1,tipo:'error',texto:error.message})}
  const pon=(archivo,línea,tipo,texto)=>problemas.push({archivo,línea,tipo,texto});
  for(const archivo of pedidos){
    if(!existe(raíz,archivo)){pon(archivo,1,'error','no existe');continue}
    const {errores,sueltos,espacios:suyos}=analizar(raíz,archivo);suyos.forEach(uno=>espacios.add(uno));
    for(const uno of errores)pon(archivo,uno.línea,'error',uno.texto);
    const calla=new Set(ignorados[archivo]||[]);for(const uno of sueltos)if(!calla.has(uno.texto))pon(archivo,uno.línea,'sin marcar',uno.texto);
  }
  if(!archivos?.length&&existe(raíz,'idiomas/en'))for(const uno of fs.readdirSync(path.join(raíz,'idiomas/en')))if(uno.endsWith('.json'))espacios.add(uno.slice(0,-5));
  for(const espacio of espacios){
    const json=`idiomas/en/${espacio}.json`,usadas=clavesDe(raíz,espacio,todos);let dice;
    try{dice=diccionario(raíz,espacio)}catch(error){pon(json,1,'error','no se puede leer: '+error.message);continue}
    for(const [clave,{archivo,línea}] of usadas)if((!archivos?.length||pedidos.includes(archivo))&&!(typeof dice[clave]==='string'&&dice[clave].trim()))pon(archivo,línea,'sin traducir',clave);
    if(!Object.keys(dice).length)continue;
    const líneas=leer(raíz,json).split('\n'),en=clave=>1+Math.max(0,líneas.findIndex(una=>una.trimStart().startsWith(JSON.stringify(clave)+':')));
    for(const [clave,texto] of Object.entries(dice)){
      if(!usadas.has(clave)){pon(json,en(clave),'sobra',clave);continue}
      if(typeof texto!=='string'||!texto.trim())continue;
      if(huecosDe(clave)!==huecosDe(texto))pon(json,en(clave),'huecos',`${clave} → ${texto}`);
      if(etiquetasDe(clave)!==etiquetasDe(texto))pon(json,en(clave),'etiquetas',`${clave} → ${texto}`);
      if(/[¿¡«»]/.test(texto))pon(json,en(clave),'signos',texto);
      if(/^\s/.test(clave)!==/^\s/.test(texto)||/\s$/.test(clave)!==/\s$/.test(texto))pon(json,en(clave),'espacios',`«${clave}» → «${texto}»`);
    }
  }
  return problemas;
}
export function extraer(archivos,{raíz=RAÍZ}={}){
  const hechos=[],espacios=new Set(archivos.flatMap(uno=>analizar(raíz,normal(raíz,uno)).espacios));
  for(const espacio of espacios){
    const antes=diccionario(raíz,espacio),usadas=clavesDe(raíz,espacio),nuevo={};
    for(const clave of usadas.keys())nuevo[clave]=antes[clave]??'';
    for(const clave in antes)nuevo[clave]??=antes[clave];
    if(Object.keys(nuevo).length)escribir(raíz,`idiomas/en/${espacio}.json`,enJson(nuevo));
    hechos.push({espacio,claves:usadas.size,nuevas:[...usadas.keys()].filter(uno=>!Object.hasOwn(antes,uno)).length,vacías:Object.values(nuevo).filter(uno=>!uno).length});
  }
  return hechos;
}
function espaciosEscritos(raíz){
  const dice={},avisos=[],carpeta=path.join(raíz,'idiomas/en');
  for(const archivo of fs.existsSync(carpeta)?fs.readdirSync(carpeta).filter(uno=>uno.endsWith('.json')).sort():[]){
    const espacio=archivo.slice(0,-5);
    try{const suyo=Object.fromEntries(Object.entries(diccionario(raíz,espacio)).filter(([,texto])=>typeof texto==='string'&&texto.trim()));if(Object.keys(suyo).length)dice[espacio]=suyo}
    catch(error){avisos.push(`idiomas/en/${archivo} no se puede leer y se salta: ${error.message}`)}
  }
  return {dice,avisos};
}
const enBloques=dice=>`{\n${Object.entries(dice).map(([espacio,suyo])=>`${JSON.stringify(espacio)}:${JSON.stringify(suyo,null,0).replace(/[\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16))}`).join(',\n')}\n}`;
const GENERADO='// Lo genera «node scripts/idiomas.mjs juntar» con idiomas/en/*.json. No se edita a mano.\n';
// El paquete de la web, dist/i18n/en.js. sin: espacios que se dejan fuera (la app de iPhone no lleva los del Salón, por ejemplo).
export function paqueteWeb({raíz=RAÍZ,sin=[]}={}){
  const {dice}=espaciosEscritos(raíz),fuera=new Set(sin);
  return `${GENERADO}I18n.cargar('en',${enBloques(Object.fromEntries(Object.entries(dice).filter(([uno])=>!uno.startsWith('srv-')&&!fuera.has(uno))))});\nI18n.pagina();\n`;
}
export function paqueteServidor({raíz=RAÍZ}={}){
  const {dice}=espaciosEscritos(raíz);
  return `${GENERADO}export default ${enBloques(Object.fromEntries(Object.entries(dice).filter(([uno])=>uno.startsWith('srv-')||COMPARTIDOS.includes(uno))))};\n`;
}
const GENERADOS={'dist/i18n/en.js':paqueteWeb,'lib/idiomas-en.mjs':paqueteServidor};
export function juntar({raíz=RAÍZ,soloComprobar=false}={}){
  const {avisos}=espaciosEscritos(raíz),viejos=[];
  for(const [archivo,hacer] of Object.entries(GENERADOS)){
    const bien=()=>existe(raíz,archivo)&&leer(raíz,archivo).replace(/\r\n/g,'\n')===hacer({raíz});
    if(bien())continue;viejos.push(archivo);
    // Si otro agente ha cambiado un diccionario mientras tanto, se rehace: el último que escribe los lleva todos.
    if(!soloComprobar)for(let n=0;n<8&&!bien();n++)escribir(raíz,archivo,hacer({raíz}));
  }
  return {viejos,avisos};
}
export function ignorar(archivo,textos,{raíz=RAÍZ}={}){
  const cerrojo=path.join(raíz,'idiomas/ignorar.cerrojo'),json='idiomas/ignorar.json';fs.mkdirSync(path.join(raíz,'idiomas'),{recursive:true});
  for(let n=0;;n++)try{fs.mkdirSync(cerrojo);break}catch(error){if(n>100)throw Error(`idiomas/ignorar.cerrojo lleva ahí demasiado: bórralo si nadie está escribiendo (${error.code})`);esperar(50)}
  try{
    const dice=existe(raíz,json)?JSON.parse(leer(raíz,json)):{},cuál=normal(raíz,archivo);
    dice[cuál]=[...new Set([...(dice[cuál]||[]),...textos])];
    escribir(raíz,json,enJson(Object.fromEntries(Object.entries(dice).sort(([a],[b])=>a<b?-1:1))));
  }finally{fs.rmdirSync(cerrojo)}
}
export function resumen(problemas){
  const por=new Map();for(const {archivo,tipo} of problemas){const suyo=por.get(archivo)||por.set(archivo,{}).get(archivo);suyo[tipo]=(suyo[tipo]||0)+1}
  return [...por].map(([archivo,suyo])=>`${archivo}: ${Object.entries(suyo).map(([tipo,n])=>`${n} ${tipo}`).join(', ')}`);
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [orden,...resto]=process.argv.slice(2),falta=qué=>{console.error(qué);process.exit(1)};
  if(orden==='comprobar'){
    const problemas=comprobar(resto),EXPLICA={'sin marcar':'SIN MARCAR','sin traducir':'SIN TRADUCIR',sobra:'SOBRA (el código ya no la usa)',huecos:'HUECOS DISTINTOS',etiquetas:'ETIQUETAS HTML DISTINTAS',signos:'SIGNOS DEL ESPAÑOL',espacios:'ESPACIOS DISTINTOS AL PRINCIPIO O AL FINAL',error:'ERROR'};
    for(const {archivo,línea,tipo,texto} of problemas)console.log(`${archivo}:${línea}  ${EXPLICA[tipo]}  ${texto.replace(/\n/g,'⏎')}`);
    console.log(problemas.length?`\n${resumen(problemas).join('\n')}`:'Todo marcado y traducido.');process.exitCode=problemas.length?1:0;
  }else if(orden==='extraer'){
    if(!resto.length)falta('Di qué archivo: node scripts/idiomas.mjs extraer dist/pase.js');
    const hechos=extraer(resto);if(!hechos.length)falta('Ese archivo no tiene ninguna etiqueta.');
    for(const uno of hechos)console.log(`idiomas/en/${uno.espacio}.json: ${uno.claves} claves, ${uno.nuevas} nuevas, ${uno.vacías} sin traducir`);
  }else if(orden==='pares'){
    if(!resto.length)falta('Di qué espacio: node scripts/idiomas.mjs pares pase');
    for(const espacio of resto)for(const [clave,texto] of Object.entries(diccionario(RAÍZ,espacio)))console.log(`es  ${clave.replace(/\n/g,'⏎')}\nen  ${texto.replace(/\n/g,'⏎')||'(sin traducir)'}\n`);
  }else if(orden==='ignorar'){
    if(resto.length<2)falta('Di el archivo y el texto: node scripts/idiomas.mjs ignorar dist/pase.js "Texto exacto"');
    ignorar(resto[0],resto.slice(1));console.log(`Apuntado en idiomas/ignorar.json: ${resto.length-1}`);
  }else if(orden==='juntar'){
    const soloComprobar=resto.includes('--comprobar'),{viejos,avisos}=juntar({soloComprobar});avisos.forEach(uno=>console.error('Aviso: '+uno));
    if(soloComprobar){console.log(viejos.length?`No está al día: ${viejos.join(', ')}. Ejecuta node scripts/idiomas.mjs juntar`:'Los archivos generados están al día.');process.exitCode=viejos.length||avisos.length?1:0}
    else console.log(viejos.length?`Rehecho: ${viejos.join(', ')}`:'Ya estaba al día.');
  }else falta('Órdenes: comprobar, extraer, pares, ignorar y juntar. Están explicadas al principio de scripts/idiomas.mjs.');
}
