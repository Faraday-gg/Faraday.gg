// Lee lo que un jugador puede llegar a ver en los archivos que se empaquetan en la app y busca palabras que allí no pueden
// salir. Mira solo textos: ni comentarios, ni nombres de variables, ni clases, ni identificadores.
// Sin dependencias: un lector de JavaScript de lo justo para separar cadenas, plantillas, comentarios y expresiones regulares.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const VISIBLES=/\s(?:aria-label|aria-description|aria-roledescription|aria-valuetext|title|placeholder|alt|label|content)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
// De un trozo de HTML (o de texto suelto) queda lo que se lee: el texto y los atributos que se ven o se dicen en voz alta.
export function visibleDe(trozo){
  const atributos=[...trozo.matchAll(VISIBLES)].map(uno=>uno[1]??uno[2]??uno[3]);
  const texto=trozo.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style)\b[\s\S]*?<\/\1>/g,' ').replace(/<\/?[a-z!][^<>]*(>|$)/gi,' ').replace(/^[^<>]*"[^<>]*>/,' ');
  return [texto,...atributos].map(uno=>uno.replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean);
}

// Cadenas y plantillas de un programa, con su línea. En las plantillas, cada ${…} deja un hueco «…» y se mira aparte.
export function cadenas(codigo){
  const salida=[];let i=0;
  const línea=hasta=>{let n=1;for(let k=codigo.indexOf('\n');k>=0&&k<hasta;k=codigo.indexOf('\n',k+1))n++;return n};
  const ANTES_DE_REGEX=/(?:^|[=(,;:!&|?{}[+\-*%<>~^]|\b(?:return|typeof|case|in|of|delete|void|throw|new|else|do|yield|await|instanceof))$/;
  function programa(dentro){
    let últimos=''; // Los últimos caracteres que cuentan, para distinguir una división de una expresión regular.
    let llaves=0;
    while(i<codigo.length){
      const c=codigo[i],d=codigo[i+1];
      if(c==='/'&&d==='/'){i=codigo.indexOf('\n',i);if(i<0)i=codigo.length;continue}
      if(c==='/'&&d==='*'){const fin=codigo.indexOf('*/',i+2);if(fin<0)throw Error('comentario sin cerrar');i=fin+2;continue}
      if(c==="'"||c==='"'){const desde=i;let texto='';for(i++;codigo[i]!==c;i++){if(i>=codigo.length||codigo[i]==='\n')throw Error('cadena sin cerrar en la línea '+línea(desde));if(codigo[i]==='\\'){i++;texto+=codigo[i]==='n'?'\n':codigo[i]}else texto+=codigo[i]}
        i++;salida.push({texto,línea:línea(desde)});últimos='"';continue}
      if(c==='`'){plantilla();últimos='"';continue}
      if(c==='/'&&ANTES_DE_REGEX.test(últimos)){let clase=false;for(i++;i<codigo.length&&(clase||codigo[i]!=='/');i++){if(codigo[i]==='\\')i++;else if(codigo[i]==='[')clase=true;else if(codigo[i]===']')clase=false;else if(codigo[i]==='\n')throw Error('expresión regular sin cerrar en la línea '+línea(i))}
        i++;while(/[a-z]/.test(codigo[i]))i++;últimos='"';continue}
      if(c==='{')llaves++;
      if(c==='}'&&dentro&&!llaves--){i++;return}
      if(c==='}'&&!dentro)llaves--;
      if(!/\s/.test(c))últimos=(últimos+c).slice(-12);else if(/\w$/.test(últimos))últimos+=' '.repeat(0);
      i++;
    }
    if(dentro)throw Error('plantilla sin cerrar');
  }
  function plantilla(){
    const desde=i;let texto='';
    for(i++;codigo[i]!=='`';){
      if(i>=codigo.length)throw Error('plantilla sin cerrar en la línea '+línea(desde));
      if(codigo[i]==='\\'){texto+=codigo[i+1]==='n'?'\n':codigo[i+1];i+=2}
      else if(codigo[i]==='$'&&codigo[i+1]==='{'){i+=2;texto+='…';programa(true)}
      else texto+=codigo[i++];
    }
    i++;salida.push({texto,línea:línea(desde)});
  }
  programa(false);return salida;
}

// ---------- Lo que en la app no puede leerse ----------
// Las mayúsculas cuentan: «plus» o «adidas» en minúscula son identificadores del código, y «salón» una habitación cualquiera.
// Pegada a un punto, un guion, una barra o una almohadilla, la palabra es parte de una dirección o de un selector.
const L='(?<![\\p{L}\\p{N}_.#/-])',R='(?![\\p{L}\\p{N}_=-])',palabra=(texto,modo='u')=>new RegExp(L+'(?:'+texto+')'+R,modo);
export const PROHIBIDAS=[
  ['publicidad',palabra('anuncios?|anunciantes?|publicidad|publicitari[oa]s?|AdSense','iu')],
  ['Plus',palabra('Plus|PLUS')],
  ['pagos',palabra('Stripe|suscripci[oó]n(?:es)?|suscriptor(?:es)?|suscribirse|suscríbete','iu')],
  ['Salón y apuestas',palabra('Salón|SALÓN|[Rr]uleta|[Tt]ragaperras|[Pp]óker|[Cc]asinos?|[Aa]puestas?|[Aa]postar|[Cc]rash')],
  // Los avisos de que algo está a medias. «Muestra simulada» o «casa simulada» explican un dato y se quedan.
  ['texto provisional',palabra('anuncio simulado|(?:de|en) pruebas?|muy pronto|próximamente|lorem ipsum|TODO|beta','u')],
  ['voz',palabra('micrófonos?|chat de voz','iu')],
  ['otras cuentas y servicios',palabra('Google|Discord|Twitch|GitHub|Vercel|Supabase','iu')],
  ['marcas ajenas',palabra("Nike|Adidas|Puma|Reebok|Fila|Jordan|Gucci|Balenciaga|Supreme|Suprimo|Under Armour|The North Face|Levi['’]s|Vans|Converse|New Balance|Timberland|Dr\\.? Martens|Ray-?Ban|Oakley|Gazelle|Samba|Superstar|Air Max|Dunk|Air Force")],
  ['personajes ajenos',palabra('Sulley|Stitch|Spider-?[Mm]an|Iron ?[Mm]an|Pok[eé]mon|Pikachu|Mario|Batman|Minion')],
];
// Lo mismo, en inglés: se mira en el diccionario que viaja (i18n/en.js) y en las páginas de legal/en/. Los nombres propios son los de
// arriba. «listing» (lo que alguien vende en el mercado) no es publicidad y vale.
const PROPIOS_IGUAL=['Plus','otras cuentas y servicios','marcas ajenas','personajes ajenos'];
export const PROHIBIDAS_EN=[
  ['publicidad',palabra('ads?|adverts?|advertis\\w*|sponsored|AdSense','iu')],
  ['pagos',palabra('Stripe|(?:un)?subscri\\w*|checkout|credit cards?|billing|billed','iu')],
  ['Salón y apuestas',palabra('lounge|roulette|slots|slot machines?|poker|casinos?|bets?|betting|bettors?|gambl\\w+|wager\\w*|jackpots?|blackjack|crash(?! (?:statistics|reports?|data))|practice farads','iu')],
  ['texto provisional',palabra('(?:simulated|test|sample|placeholder) ads?|(?:for|in) testing|coming (?:very )?soon|very soon|lorem ipsum|to-?do:|beta','iu')],
  ['voz',palabra('microphones?|mics?|voice chats?','iu')],
  ...PROHIBIDAS.filter(([grupo])=>PROPIOS_IGUAL.includes(grupo)),
];
// Restos de código que no deben viajar ni siquiera sin verse. Se miran en el archivo entero.
const CÓDIGO=/adsbygoogle|googlesyndication|doubleclick\.net|js\.stripe\.com|checkout\.stripe\.com|cdn\.jsdelivr\.net/i;

// Excepciones, con su porqué: [archivo, texto que las reconoce, motivo, lo que tiene que seguir en ese archivo]. Lo último es la
// guarda que impide que se vea en la app: si alguien la quita, la excepción deja de valer y la preparación se para.
// El interruptor de Plus en la app: sin esa línea, app-ios-plus.js pintaría sin que el servidor lo haya encendido.
const ENCENDIDO='if(!oferta?.enabled)return apagar();';
const SIN_BETS="if(!window.Bets)return '';",TARJETA="function planCard(){\n    if(window.FaradayApp?.plus===false)return '';";
export const PERMITIDAS=[
  ['legal/privacidad.html',/^(?:Vercel|Supabase) Inc\./,'la política de privacidad tiene que decir quién guarda los datos'],
  ['legal/en/privacidad.html',/^(?:Vercel|Supabase) Inc\./,'la política de privacidad, en inglés'],
  ['app-ios-plus.js',/[\s\S]/,'Plus con la compra de Apple: solo se pinta si el servidor lo enciende (docs/plus-iphone.md)',ENCENDIDO],
  ['avatar.js',/^Sudadera de suscriptor$/,'nombre de la web: en la app se llama de otra manera',"entry.name=t('Sudadera del rayo')"],
  ['duel.js',/no hay apuestas ni faradios en juego|^… Apuestas en el nivel/,'nota de las apuestas de los duelos: bets.js no viaja, así que no hay window.Bets',SIN_BETS],
  ['pase.js',/Pase Plus activo|Desbloquear el Pase Plus|El Pase Plus va con|misiones Plus al día|^Pista Plus con … piezas, a la vista en «Premios»(?:: (?:1 premio te espera|… premios te esperan) ya)?$|^Va con la suscripción Plus\. Lo que ya has ganado se recoge de golpe\.$/,'cabecera del pase: en la app se queda en la rama gratuita',"else if(gratis())cta='';"],
  ['pase.js',/^Misiones Plus|^Las misiones Plus/,'lista de misiones Plus: en la app no se pinta',"if(!view?.season||gratis())return '';"],
  ['pase.js',/^…? ?Plus$|^…? ?Plus … \/|^Te espera con Plus$|Pase Plus/,'etiquetas de lo que es de Plus: la app lo quita de lo que manda el servidor','view=sinPlus(next)'],
  ['progress.js',/^FARADAY PLUS|^Faraday Plus$|^Entrar y descubrir Plus|^Activar Plus|Gestionar mi suscripción|^Suscripción con renovación|^Traza y Ascensión sin anuncios$|^Una partida tras otra, sin anuncios de continuación\.$|^Retos extra sin anuncios$|^Pase Plus$|^La pista Plus del pase de temporada, con misiones e hitos propios\.$|^Piezas de suscriptor y ventas sin tope en el mercado\.$/,'tarjeta de Plus del perfil: en la app no se pinta',TARJETA],
  // Estas cuatro no llevan ninguna palabra prohibida en español, pero su traducción sí («subscribe»).
  ['progress.js',/^Lo contrataste en la app de iPhone|^Pediste la devolución el …|^Todavía no se puede contratar\. Aquí verás el precio|^No se pudo abrir la página de gestión/,'notas de esa misma tarjeta y de su botón',TARJETA],
  ['app.js',/^Próximamente$/,'el botón de la portada un día sin reto: habla del reto que viene, no de algo a medio hacer'],
  ['progress.js',/^¡Suscripción activa!|^El pago está hecho; la suscripción|activando tu suscripción/,'vuelta de la página de pago, que la app no abre nunca',"get('suscripcion')"],
];
// Un texto que comparte línea con su guarda («FaradayApp?.anuncios===false?…:…») es la mitad que se ve en la web. Cada guarda
// vale solo para lo suyo: la de los anuncios no tapa un texto del Salón.
const GUARDAS={publicidad:'anuncios|plus',Plus:'plus|anuncios',pagos:'plus','Salón y apuestas':'salon|apuestas','texto provisional':'anuncios|plus|ios',voz:'voz'};
// También vale con nombre propio: «const gratis=()=>window.FaradayApp?.plus===false;» y, más abajo, «gratis()?'':…».
function guardado(grupo,línea,contenido){
  const cuál=GUARDAS[grupo]||'ios';
  if(new RegExp(`FaradayApp(?:\\?\\.ios\\b|\\?(?!\\.)|\\?\\.(?:${cuál}) ?[!=]==? ?false)`).test(línea))return true;
  return [...contenido.matchAll(new RegExp(`const (\\p{L}+)=(\\(\\)=>)?window\\.FaradayApp\\?\\.(?:${cuál})===false;`,'gu'))].some(([,nombre,función])=>new RegExp(`(?<![\\p{L}\\p{N}_.])${nombre}${función?'\\(\\)':''}\\?`,'u').test(línea));
}

export function revisarArchivo(nombre,contenido,usadas=new Set()){
  const quejas=[],líneas=contenido.split('\n');
  const mirar=(texto,línea,cómo)=>{
    for(const [grupo,patrón] of nombre.startsWith('legal/en/')?PROHIBIDAS_EN:PROHIBIDAS){
      const uno=patrón.exec(texto);if(!uno)continue;
      if(cómo==='código'&&(guardado(grupo,líneas[línea-1],contenido)||/^[a-z0-9-]+$/.test(texto)))continue; // Una sola palabra en minúsculas es un identificador.
      const vale=PERMITIDAS.find(([archivo,señal,,guarda])=>archivo===nombre&&señal.test(texto)&&(!guarda||contenido.includes(guarda)));
      if(vale){usadas.add(vale);continue}
      quejas.push(`${nombre}:${línea} (${grupo}) «${texto.slice(Math.max(0,uno.index-40),uno.index+uno[0].length+40)}»`);
    }
  };
  const resto=CÓDIGO.exec(contenido);if(resto)quejas.push(`${nombre} (código) contiene «${resto[0]}»`);
  if(nombre.endsWith('.html')){líneas.forEach((una,i)=>visibleDe(una).forEach(texto=>mirar(texto,i+1,'html')))}
  else if(nombre.endsWith('.css'))for(const uno of contenido.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/content:\s*(["'])(.*?)\1/g))mirar(uno[2],1,'css');
  else if(nombre.endsWith('.js'))for(const {texto,línea} of cadenas(contenido))for(const uno of visibleDe(texto))mirar(uno,línea,'código');
  return quejas;
}

// ---------- El diccionario inglés ----------
// {espacio: {frase en español: inglés}} de un i18n/en.js.
export function diccionarioDe(contenido){
  const dice={};vm.runInNewContext(contenido,{I18n:{cargar:(_,suyo)=>Object.assign(dice,JSON.parse(JSON.stringify(suyo))),pagina(){}}},{timeout:5000});return dice;
}
// Los espacios que pide un archivo: I18n.de('pase').
export const espaciosDe=contenido=>[...contenido.matchAll(/\bI18n\??\.de\(['"]([\w-]+)['"]\)/g)].map(([,uno])=>uno);
// Cada frase inglesa. Una prohibida solo vale si la española de la que sale no se ve en la app: en todos los sitios donde está
// escrita lleva su guarda en la línea, o es una de las PERMITIDAS. Así una excepción cubre las dos lenguas y ninguna otra frase.
// archivos: los programas que viajan, {nombre: contenido}.
export function revisarDiccionario(contenido,archivos,usadas=new Set()){
  const quejas=[],leídos=new Map(),igual=texto=>texto.replace(/\{\d+\}/g,'…').replace(/\s+/g,' ').trim();
  const frases=nombre=>{if(!leídos.has(nombre))leídos.set(nombre,cadenas(archivos[nombre]));return leídos.get(nombre)};
  for(const [espacio,suyo] of Object.entries(diccionarioDe(contenido))){
    const dónde=Object.keys(archivos).filter(uno=>espaciosDe(archivos[uno]).includes(espacio));
    for(const [clave,inglés] of Object.entries(suyo))for(const [grupo,patrón] of PROHIBIDAS_EN){
      const uno=visibleDe(inglés).map(texto=>patrón.exec(texto)).find(Boolean);if(!uno)continue;
      const sitios=dónde.flatMap(nombre=>frases(nombre).filter(({texto})=>igual(texto)===igual(clave)).map(({línea})=>[nombre,línea]));
      const escondida=([nombre,línea])=>{
        if(guardado(grupo,archivos[nombre].split('\n')[línea-1],archivos[nombre]))return true;
        const vale=PERMITIDAS.find(([archivo,señal,,guarda])=>archivo===nombre&&visibleDe(igual(clave)).some(texto=>señal.test(texto))&&(!guarda||archivos[nombre].includes(guarda)));
        if(vale)usadas.add(vale);return !!vale;
      };
      if(!sitios.length||!sitios.every(escondida))quejas.push(`i18n/en.js, ${espacio} (${grupo}) «${inglés.slice(0,110)}» ← «${clave.slice(0,80)}»`);
    }
  }
  return quejas;
}
// El armario es el mismo en la web y en la app: avatar.js se ejecuta como allí y se miran los nombres de las piezas.
export function revisarArmario(contenido){
  const página={FaradayApp:{ios:true,plus:false},localStorage:{getItem:()=>null,setItem(){}},document:{addEventListener(){}},Intl};página.window=página;
  try{vm.runInNewContext(contenido,página,{timeout:5000})}catch(error){return ['avatar.js no arranca solo, y así no se puede mirar el armario: '+error.message]}
  const piezas=página.Avatar?.CATALOG;if(!(piezas?.length>100))return ['avatar.js no enseña window.Avatar.CATALOG'];
  return [...piezas].filter(({name})=>!PERMITIDAS.some(([archivo,señal])=>archivo==='avatar.js'&&señal.test(name))).flatMap(({id,name})=>PROHIBIDAS.filter(([,patrón])=>patrón.test(name)).map(([grupo])=>`avatar.js (${grupo}) la pieza ${id} se llama «${name}»`));
}
// Repasa la carpeta preparada. quejas: lo que no puede salir. avisos: lo que hay que saber y no para nada, como los datos del
// titular que faltan en los textos legales. vendor/ es three.js; questions.js y daily-content.js son contenido editorial.
export function revisarTextos(destino){
  const EDITORIAL=new Set(['questions.js','daily-content.js']),quejas=[],avisos=[],usadas=new Set(),programas={};
  for(const uno of fs.readdirSync(destino,{recursive:true,withFileTypes:true})){
    const nombre=path.relative(destino,path.join(uno.parentPath,uno.name)).replaceAll('\\','/');
    if(!uno.isFile()||!/\.(js|css|html)$/.test(nombre)||nombre.startsWith('vendor/')||EDITORIAL.has(nombre)||nombre==='i18n/en.js')continue;
    const contenido=fs.readFileSync(path.join(destino,nombre),'utf8');if(nombre.endsWith('.js'))programas[nombre]=contenido;
    quejas.push(...revisarArchivo(nombre,contenido,usadas));
    const huecos=/^legal\/.*\.html$/.test(nombre)&&visibleDe(contenido).join(' ').match(/\[[^\]]{2,60}\]/g);
    if(huecos)avisos.push(`${nombre}: quedan datos sin rellenar: ${[...new Set(huecos)].join(', ')}`);
    if(nombre==='avatar.js')quejas.push(...revisarArmario(contenido));
  }
  const inglés=path.join(destino,'i18n/en.js');if(fs.existsSync(inglés))quejas.push(...revisarDiccionario(fs.readFileSync(inglés,'utf8'),programas,usadas));
  for(const una of PERMITIDAS)if(!usadas.has(una)&&fs.existsSync(path.join(destino,una[0])))avisos.push(`textos.mjs: ya no hace falta la excepción de ${una[0]} ${una[1]}`);
  return {quejas,avisos};
}
