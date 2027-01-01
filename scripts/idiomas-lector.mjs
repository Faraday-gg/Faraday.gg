// Lector de JavaScript y de HTML para scripts/idiomas.mjs, sin dependencias. No entiende el programa entero: lo parte en piezas y
// sabe con qué cierra cada paréntesis, que es lo que hace falta para saber qué textos hay y dónde está cada uno.

// ---------- JavaScript ----------
const SIGNOS=['>>>=','...','===','!==','**=','<<=','>>=','>>>','&&=','||=','??=','=>','==','!=','<=','>=','&&','||','??','?.','++','--','+=','-=','*=','/=','%=','&=','|=','^=','<<','>>','**'];
const PALABRAS=new Set('return typeof case in of delete void throw new else do yield await instanceof if while for const let var function class extends import export from default switch try catch finally break continue this null true false async'.split(' '));
const ANTES_DE_REGEX=new Set('return typeof case in of delete void throw new else do yield await instanceof'.split(' '));
const CIERRA={'(':')','[':']','{':'}'};
export const esPalabra=texto=>PALABRAS.has(texto);

// Piezas de un programa. Cada una: {k, v, línea, par}, con k = 'id' | 'num' | 'regex' | 'signo' | 'texto' | 'plantilla' | 'fin'.
//   texto      cadena entre comillas: v es lo que vale, ya interpretada.
//   plantilla  abre una plantilla: trozos son sus partes ya interpretadas y huecos, las posiciones de sus «${». par, su «fin».
// Los «${» y «}$» de una plantilla son signos con su par, y lo de dentro va en la misma lista.
export function piezas(código){
  código=código.replace(/\r\n?/g,'\n');
  const lista=[],abiertos=[],saltos=[];for(let k=código.indexOf('\n');k>=0;k=código.indexOf('\n',k+1))saltos.push(k);
  let i=0,salto=0;
  const línea=()=>{while(salto<saltos.length&&saltos[salto]<i)salto++;return salto+1};
  const falla=qué=>{throw Error(`${qué} en la línea ${línea()}`)};
  const pon=(k,v,más)=>{lista.push({k,v,línea:línea(),...más});return lista.length-1};
  const abre=v=>{abiertos.push(pon('signo',v))};
  const cierra=(v,debe)=>{const cuál=abiertos.pop();if(cuál===undefined||lista[cuál].v!==debe)falla(`«${v}» que no cierra nada`);const yo=pon('signo',v,{par:cuál});lista[cuál].par=yo};
  function escape(){
    i++;const c=código[i++];
    if(c==='\n')return '';
    if(c==='x'){const n=código.slice(i,i+2);i+=2;return String.fromCharCode(parseInt(n,16))}
    if(c==='u'){
      if(código[i]==='{'){const fin=código.indexOf('}',i),n=código.slice(i+1,fin);i=fin+1;return String.fromCodePoint(parseInt(n,16))}
      const n=código.slice(i,i+4);i+=4;return String.fromCharCode(parseInt(n,16));
    }
    return {n:'\n',t:'\t',r:'\r',b:'\b',f:'\f',v:'\v',0:'\0'}[c]??c;
  }
  function cabeRegex(){
    const antes=lista.at(-1);if(!antes)return true;
    if(antes.k==='id')return ANTES_DE_REGEX.has(antes.v)&&lista.at(-2)?.v!=='.';
    if(antes.k!=='signo')return false;
    if(antes.v===')'){const delante=lista[antes.par-1];return delante?.k==='id'&&/^(if|while|for)$/.test(delante.v)}
    return ![']','++','--'].includes(antes.v);
  }
  function plantilla(){
    const yo=pon('plantilla','`',{trozos:[],huecos:[]});let texto='';
    for(i++;código[i]!=='`';){
      if(i>=código.length)falla('plantilla sin cerrar');
      if(código[i]==='\\')texto+=escape();
      else if(código[i]==='$'&&código[i+1]==='{'){
        lista[yo].trozos.push(texto);texto='';abre('${');lista[yo].huecos.push(lista.length-1);i+=2;programa(true);
      }else texto+=código[i++];
    }
    lista[yo].trozos.push(texto);lista[yo].par=pon('fin','`',{par:yo});i++;
  }
  function programa(dentro){
    let llaves=0;
    while(i<código.length){
      const c=código[i],d=código[i+1];
      if(/\s/.test(c)){i++;continue}
      if(c==='/'&&d==='/'||c==='#'&&d==='!'&&i===0){i=código.indexOf('\n',i);if(i<0)i=código.length;continue}
      if(c==='/'&&d==='*'){const fin=código.indexOf('*/',i+2);if(fin<0)falla('comentario sin cerrar');i=fin+2;continue}
      if(c==="'"||c==='"'){
        const yo=pon('texto','');let texto='';
        for(i++;código[i]!==c;){if(i>=código.length||código[i]==='\n')falla('cadena sin cerrar');texto+=código[i]==='\\'?escape():código[i++]}
        i++;lista[yo].v=texto;continue;
      }
      if(c==='`'){plantilla();continue}
      if(c==='/'&&cabeRegex()){
        pon('regex','/');let clase=false;
        for(i++;clase||código[i]!=='/';i++){if(i>=código.length||código[i]==='\n')falla('expresión regular sin cerrar');if(código[i]==='\\')i++;else if(código[i]==='[')clase=true;else if(código[i]===']')clase=false}
        for(i++;/[a-z]/.test(código[i]||'');)i++;continue;
      }
      const id=/^[\p{L}_$#][\p{L}\p{N}\p{M}_$]*/u.exec(código.slice(i,i+80))?.[0];
      if(id){pon('id',id);i+=id.length;continue}
      if(/\d/.test(c)||c==='.'&&/\d/.test(d)){const n=/^(?:0[xXbBoO][\da-fA-F_]+|[\d_]*\.?[\d_]*(?:[eE][+-]?\d+)?)n?/.exec(código.slice(i,i+60))[0];pon('num',n);i+=n.length;continue}
      if('([{'.includes(c)){if(c==='{')llaves++;abre(c);i++;continue}
      if(c==='}'&&dentro&&!llaves--){cierra('}$','${');i++;return}
      if(')]}'.includes(c)){if(c==='}'&&!dentro)llaves--;cierra(c,Object.keys(CIERRA).find(uno=>CIERRA[uno]===c));i++;continue}
      const signo=SIGNOS.find(uno=>código.startsWith(uno,i)&&!(uno==='?.'&&/\d/.test(código[i+2])))||c;
      pon('signo',signo);i+=signo.length;
    }
    if(dentro)falla('plantilla sin cerrar');
  }
  programa(false);if(abiertos.length)throw Error(`«${lista[abiertos.at(-1)].v}» sin cerrar en la línea ${lista[abiertos.at(-1)].línea}`);
  return lista;
}

// ---------- HTML ----------
export const VACÍAS=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const ENTIDADES={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0',copy:'©',mdash:'—',ndash:'–',hellip:'…',middot:'·',times:'×',laquo:'«',raquo:'»',euro:'€',rarr:'→',larr:'←',shy:'\u00ad',thinsp:'\u2009'};
export const sinEntidades=texto=>texto.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi,(todo,n,x,nombre)=>n?String.fromCodePoint(+n):x?String.fromCodePoint(parseInt(x,16)):ENTIDADES[nombre]??todo);
export const limpia=texto=>texto.replace(/[ \t\n\r\f]+/g,' ').replace(/^ | $/g,'');
const atributosDe=trozo=>[...trozo.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g)].map(([,nombre,a,b,c])=>[nombre,sinEntidades(a??b??c??'')]);

// Piezas de un HTML: {k:'texto'|'abre'|'cierra'|'nota', desde, hasta, línea, nombre, atributos, sola}.
export function etiquetas(html){
  const lista=[],busca=/<!--[\s\S]*?-->|<!doctype[^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/gi;let último=0,línea=1,contado=0,uno;
  const en=hasta=>{for(;contado<hasta;contado++)if(html[contado]==='\n')línea++;return línea};
  const texto=hasta=>{if(hasta>último)lista.push({k:'texto',desde:último,hasta,línea:en(último+/^\s*/.exec(html.slice(último,hasta))[0].length)})};
  while(uno=busca.exec(html)){
    texto(uno.index);último=busca.lastIndex;
    const base={desde:uno.index,hasta:último,línea:en(uno.index)};
    if(!uno[2]){lista.push({k:'nota',...base});continue}
    const nombre=uno[2];
    lista.push(uno[1]?{k:'cierra',nombre,...base}:{k:'abre',nombre,sola:VACÍAS.has(nombre)?'vacía':/\/$/.test(uno[3])?'cerrada':'',atributos:atributosDe(uno[3].replace(/\/$/,'')),...base});
    if(!uno[1]&&/^(script|style)$/.test(nombre)){const fin=html.toLowerCase().indexOf(`</${nombre}`,último);if(fin>último){lista.push({k:'nota',desde:último,hasta:fin,línea});último=busca.lastIndex=fin}}
  }
  texto(html.length);return lista;
}
// El HTML tal como lo devuelve innerHTML en el navegador: de ahí sale la clave de un data-i18n.
export function comoInner(html){
  const texto=uno=>sinEntidades(uno).replaceAll('&','&amp;').replaceAll('\u00a0','&nbsp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  return limpia(etiquetas(html).map(uno=>uno.k==='texto'?texto(html.slice(uno.desde,uno.hasta)):uno.k==='nota'?html.slice(uno.desde,uno.hasta):uno.k==='cierra'?`</${uno.nombre}>`
    :`<${uno.nombre}${uno.atributos.map(([nombre,valor])=>` ${nombre}="${valor.replaceAll('&','&amp;').replaceAll('\u00a0','&nbsp;').replaceAll('"','&quot;')}"`).join('')}>${uno.sola==='cerrada'?`</${uno.nombre}>`:''}`).join(''));
}
