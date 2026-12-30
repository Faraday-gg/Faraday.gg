// Crea la clave que Supabase pide para entrar con Apple en la web: node scripts/apple/clave-web.mjs <archivo.p8> [--recordatorio <carpeta>]
// Es un JWT firmado con la clave .p8 de «Iniciar sesión con Apple» y Apple no deja que dure más de seis meses: hay que repetirlo.
// La clave no se enseña ni se guarda: va al portapapeles y se borra de ahí al terminar. Sin dependencias y sin conexión.
// Apple: https://developer.apple.com/documentation/accountorganizationaldatasharing/creating-a-client-secret
import {createPrivateKey,randomUUID,sign} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import {fileURLToPath} from 'node:url';

export const CLIENTE='gg.faraday.web',MAXIMO=15777000;
// Diez minutos menos que el máximo: si el reloj del ordenador va algo adelantado, Apple la rechazaría por durar de más.
const VIDA=MAXIMO-600,DIA=86400000,ID=/^[A-Z0-9]{10}$/,RAIZ=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const USO='Uso: node scripts/apple/clave-web.mjs "C:\\ruta\\AuthKey_XXXXXXXXXX.p8"\nCon --recordatorio "C:\\carpeta" eliges dónde se guarda el recordatorio (si no, en Descargas).';
// Un fallo que se le puede enseñar tal cual a quien lo ejecuta.
class Aviso extends Error{}
const parar=texto=>{throw new Aviso(texto)};

// ---------- La clave
export function leerP8(archivo,raiz=RAIZ){
  if(!/\.p8$/i.test(archivo))parar('Ese archivo no termina en .p8. Es el que descargaste de Apple y se llama AuthKey_ y diez letras o números.');
  let real;try{real=fs.realpathSync.native(archivo)}catch{parar('No encuentro ese archivo. Comprueba la ruta y ponla entre comillas si lleva espacios.')}
  // El repositorio es público. Se mira también cualquier otra copia: basta con que alguna carpeta de encima tenga .git.
  const dentro=path.relative(fs.realpathSync.native(raiz),real);let esta=dentro!=='..'&&!dentro.startsWith('..'+path.sep)&&!path.isAbsolute(dentro);
  for(let c=path.dirname(real);!esta;c=path.dirname(c)){if(fs.existsSync(path.join(c,'.git')))esta=true;if(c===path.dirname(c))break}
  if(esta)parar('Ese archivo está dentro de la carpeta de un proyecto y podría acabar publicado en internet.\nMuévelo a otro sitio, por ejemplo a tu carpeta de Documentos, y vuelve a intentarlo desde ahí.');
  if(!fs.statSync(real).isFile()||fs.statSync(real).size>10000)parar('Ese archivo no parece una clave de Apple.');
  let clave;try{clave=createPrivateKey(fs.readFileSync(real,'utf8'))}catch{parar('Ese archivo no contiene una clave que se pueda leer. Usa el .p8 tal y como lo descargaste de Apple.')} // Sin el detalle de OpenSSL.
  if(clave.asymmetricKeyType!=='ec'||clave.asymmetricKeyDetails?.namedCurve!=='prime256v1')parar('Esa clave no es del tipo que usa Apple (EC P-256). Usa el .p8 tal y como lo descargaste.');
  return clave;
}
export function firmar({clave,kid,equipo,ahora=Date.now()}){
  const iat=Math.floor(ahora/1000),exp=iat+VIDA,b64=dato=>Buffer.from(JSON.stringify(dato)).toString('base64url');
  const base=b64({alg:'ES256',kid})+'.'+b64({iss:equipo,iat,exp,aud:'https://appleid.apple.com',sub:CLIENTE});
  return{jwt:base+'.'+sign('sha256',Buffer.from(base),{key:clave,dsaEncoding:'ieee-p1363'}).toString('base64url'),caduca:new Date(exp*1000)};
}

// ---------- El recordatorio (.ics)
const dia=fecha=>fecha.toISOString().slice(0,10),compacto=fecha=>dia(fecha).replaceAll('-','');
const enLetra=fecha=>fecha.toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
// Ninguna línea puede pasar de 75 bytes: se parte y la siguiente empieza por un espacio.
function doblar(linea){let salida='',largo=0;for(const c of linea){const n=Buffer.byteLength(c);if(largo+n>75){salida+='\r\n ';largo=1}salida+=c;largo+=n}return salida}
export function recordatorio(caduca,ahora=Date.now()){
  const cuando=new Date(+caduca-14*DIA),texto=s=>s.replace(/[\\;,]/g,'\\$&').replaceAll('\n','\\n');
  const pasos=`La clave que permite entrar con Apple en la web de Faraday caduca el ${enLetra(caduca)}. Si no se renueva, ese botón dejará de funcionar en la web. La app de iPhone no se ve afectada.

1. Busca el archivo .p8 de «Iniciar sesión con Apple» que guardaste.
2. En la carpeta del proyecto, ejecuta: node scripts/apple/clave-web.mjs "ruta del archivo .p8"
3. Pega la clave en Supabase: Authentication > Sign In / Providers > Apple > Secret Key (for OAuth), y guarda.
4. Entra en la web con Apple para comprobar que funciona.`;
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Faraday.gg//Clave de Apple//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT',
    `UID:${randomUUID()}@faraday.gg`,`DTSTAMP:${new Date(ahora).toISOString().replace(/[-:]|\.\d+/g,'')}`,
    `DTSTART;VALUE=DATE:${compacto(cuando)}`,`DTEND;VALUE=DATE:${compacto(new Date(+cuando+DIA))}`,
    `SUMMARY:${texto('Renovar la clave de Apple de la web de Faraday')}`,`DESCRIPTION:${texto(pasos)}`,'TRANSP:TRANSPARENT',
    // A las 9 de la mañana de ese día.
    'BEGIN:VALARM','ACTION:DISPLAY',`DESCRIPTION:${texto('Renovar la clave de Apple de la web de Faraday')}`,'TRIGGER:PT9H','END:VALARM',
    'END:VEVENT','END:VCALENDAR',''].map(doblar).join('\r\n');
}

// ---------- El portapapeles del sistema. La clave entra por la entrada estándar: como argumento la vería cualquier programa.
// En Windows va marcada para que no entre en el historial (Windows + V) ni se mande a otros aparatos:
// https://learn.microsoft.com/windows/win32/dataxchg/clipboard-formats#cloud-clipboard-and-clipboard-history-formats
const COPIAR=`$d=New-Object Windows.Forms.DataObject;$d.SetText([Console]::In.ReadToEnd());
foreach($f in 'ExcludeClipboardContentFromMonitorProcessing','CanIncludeInClipboardHistory','CanUploadToCloudClipboard'){$d.SetData($f,(New-Object IO.MemoryStream(,[byte[]](0,0,0,0))))}
[Windows.Forms.Clipboard]::SetDataObject($d,$true,10,100)`;
const lanzar=(orden,args,input='',salida='pipe')=>{const r=spawnSync(orden,args,{input,encoding:'utf8',windowsHide:true,timeout:15000,stdio:['pipe',salida,'ignore']});if(r.error||r.status!==0)throw Error('portapapeles');return r.stdout||''};
export function portapapelesDelSistema(plataforma=process.platform,lanza=lanzar){
  if(plataforma==='win32'){
    const ps=(orden,texto)=>lanza(path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-STA','-Command',"$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Windows.Forms;"+orden],texto);
    return{copiar:texto=>ps(COPIAR,texto),leer:()=>ps('[Console]::Out.Write([Windows.Forms.Clipboard]::GetText())'),vaciar:()=>ps('[Windows.Forms.Clipboard]::Clear()')};
  }
  if(plataforma==='darwin')return{copiar:texto=>lanza('pbcopy',[],texto),leer:()=>lanza('pbpaste',[]),vaciar:()=>lanza('pbcopy',[])};
  // xclip se queda vivo guardando el texto: si heredara la salida, no terminaríamos nunca.
  const xclip=texto=>lanza('xclip',['-selection','clipboard','-in'],texto,'ignore');
  return{copiar:xclip,leer:()=>lanza('xclip',['-selection','clipboard','-out']),vaciar:()=>xclip('')};
}
// Preguntas por la consola. Si se cierra o se pulsa Ctrl+C, la pregunta falla y da tiempo a vaciar el portapapeles.
function consola(){
  const rl=readline.createInterface({input:process.stdin,output:process.stdout}),lineas=[];let espera=null,cerrada=false;
  rl.on('line',linea=>{if(espera){const e=espera;espera=null;e.si(linea)}else lineas.push(linea)});
  rl.on('SIGINT',()=>rl.close());rl.on('close',()=>{cerrada=true;espera?.no(new Aviso('Cancelado.'));espera=null});
  return{preguntar:texto=>new Promise((si,no)=>{process.stdout.write(texto);if(lineas.length)si(lineas.shift());else if(cerrada)no(new Aviso('Cancelado.'));else espera={si,no}}),cerrar:()=>rl.close()};
}

// ---------- El guion. Todo lo de fuera se puede cambiar para probarlo sin tocar el portapapeles real.
export async function ejecutar(args,{preguntar,escribir=console.log,portapapeles=portapapelesDelSistema(),ahora=Date.now,descargas=path.join(os.homedir(),'Downloads'),raiz=RAIZ}){
  let archivo,donde=descargas;args=[...args];
  while(args.length){const uno=args.shift();
    if(uno==='--recordatorio')donde=args.shift()||parar('Detrás de --recordatorio va la carpeta donde guardarlo.\n'+USO);
    else if(uno.startsWith('--')||archivo)parar('No entiendo «'+uno+'». Si la ruta lleva espacios, ponla entre comillas.\n'+USO);
    else archivo=uno}
  if(!archivo)parar('Falta decir dónde está el archivo .p8.\n'+USO);
  const clave=leerP8(archivo,raiz);
  const pedir=async(texto,nombre)=>{for(let i=0;i<3;i++){const valor=(await preguntar(texto)).trim().toUpperCase();if(ID.test(valor))return valor;escribir(`El ${nombre} son 10 letras y números, sin espacios.`)}parar(`Sin el ${nombre} no se puede seguir.`)};
  // El navegador añade « (1)» si se descarga dos veces.
  let kid=/^AuthKey_([A-Z0-9]{10})(?: ?\(\d+\))?\.p8$/i.exec(path.basename(archivo))?.[1].toUpperCase();
  if(kid)escribir('Key ID: '+kid+' (sale del nombre del archivo)');
  else kid=await pedir('Key ID de la clave (Apple lo enseña en Certificates, Identifiers & Profiles > Keys): ','Key ID');
  const equipo=await pedir('Team ID (en developer.apple.com/account, apartado Membership details): ','Team ID');
  const {jwt,caduca}=firmar({clave,kid,equipo,ahora:ahora()});

  escribir('\nLa clave está lista. Usa la .p8 de «Iniciar sesión con Apple»: la de App Store Connect se llama igual, pero aquí no sirve.');
  if(process.platform==='win32')escribir('\nAl copiarla le pido a Windows que no la guarde en el historial (teclas Windows + V) ni la mande a tus otros aparatos.\nSi usas otro programa que guarda lo que copias, ciérralo antes.');
  await preguntar('\nPulsa Intro para copiar la clave. ');
  try{portapapeles.copiar(jwt)}catch{parar('No he podido copiar la clave al portapapeles. No se ha guardado en ningún sitio.'+(process.platform==='linux'?' Instala xclip y repite.':' Vuelve a intentarlo.'))}
  let limpio=false;
  try{
    escribir('\nCopiada. No la enseño aquí a propósito. Ahora:\n  1. Entra en Supabase > tu proyecto > Authentication > Sign In / Providers > Apple.\n  2. Pégala en «Secret Key (for OAuth)» y guarda. No toques «Client IDs».\n  3. No la pegues en ningún otro sitio.');
    escribir(`\nCaduca el ${enLetra(caduca)}.`);
    const cuando=new Date(+caduca-14*DIA),ruta=path.join(donde,`renovar-clave-apple-${dia(cuando)}.ics`);
    try{fs.writeFileSync(ruta,recordatorio(caduca,ahora()),{flag:'wx'});escribir(`Recordatorio para el ${enLetra(cuando)}: ${ruta}\nÁbrelo con doble clic para añadirlo a tu calendario.`)}
    catch(e){escribir(e.code==='EEXIST'?`El recordatorio ya estaba creado: ${ruta}`:`No he podido guardar el recordatorio en ${donde}. Apunta tú la fecha: ${enLetra(cuando)}.`)}
    await preguntar('\nCuando la hayas pegado y guardado, pulsa Intro y vacío el portapapeles. ');
  }finally{
    // Si mientras tanto se ha copiado otra cosa, no se toca.
    try{if(portapapeles.leer().trim()===jwt){portapapeles.vaciar();limpio=portapapeles.leer().trim()!==jwt;if(limpio)escribir('\nPortapapeles vacío.')}else{limpio=true;escribir('\nEn el portapapeles ya había otra cosa y no lo he tocado.')}}catch{}
    if(!limpio)escribir('\nNo he podido vaciar el portapapeles: copia cualquier otra cosa para que la clave desaparezca.');
  }
  if(process.platform==='win32')escribir('Por si acaso, pulsa Windows + V: si la clave aparece en el historial, bórrala de ahí.');
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {preguntar,cerrar}=consola();
  try{await ejecutar(process.argv.slice(2),{preguntar})}
  catch(e){console.error('\n'+(e instanceof Aviso?e.message:'Algo ha fallado y no se ha terminado ('+(e.code||e.name)+').'));process.exitCode=1}
  finally{cerrar()}
}
