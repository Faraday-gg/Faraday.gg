// Las capturas de la App Store, sacadas de la app de verdad en el simulador (scripts/ios/simulador.mjs), con WebKit, que es el
// motor del iPhone. No dibuja nada: ni marco, ni hora, ni batería, ni textos. Cada pantalla es la que sale al tocar lo que toca
// el guion, con cuentas de mentira (nombres inventados) y datos en una carpeta temporal que se borra al acabar.
//
//   PLAYWRIGHT=<carpeta de playwright> node scripts/ios/capturas.mjs --salida <carpeta> --solo 1,2,3
//
//   PLAYWRIGHT         dónde está instalado, por ejemplo C:/…/node_modules/playwright. No es una dependencia del proyecto.
//   --salida <carpeta> donde van 1-portada.png, 2-pregunta.png… (fuera del repositorio)
//   --solo <números>   solo esas pantallas. Las ocho no caben en el tope de 85 s: van en tres tandas, 1,2,3 · 4,5,6 · 7,8.
//   --tamano <nombre>  uno de TAMAÑOS (69 = 1320 × 2868). Para añadir otro iPhone basta con otra línea en esa tabla.
//   --dia <AAAA-MM-DD> qué día es para la app y su servidor (2026-12-30): así salen siempre las mismas preguntas.
//   --puerto <n>       4470, y en el siguiente queda la API local.
//   --ayuda            enseña esto y no arranca nada.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {opciones,preparar} from './preparar-web.mjs';
import {IPHONES} from './simulador/telefono.mjs';

// Medidas en puntos; la imagen sale a ancho × densidad. arriba y abajo son las zonas seguras (la isla y la barra de inicio).
export const TAMAÑOS={
  69:{nombre:'iPhone de 6,9 pulgadas',ancho:440,alto:956,densidad:3,arriba:62,abajo:34,teclado:346},
};
const raiz=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),hash=texto=>createHash('sha256').update(texto).digest('hex');
const dormir=ms=>new Promise(listo=>setTimeout(listo,ms)),TOPE=85000;

// ---------- Quién juega ----------
// Apodos inventados y ropa sin marcas ni personajes ajenos: solo piezas propias de Faraday.
const jugador=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const YO={id:jugador(1),nombre:'Lince',look:{body:'hombre',top:'sud-verde-tag',bottom:'cargo-arena',shoes:'altas-amarillo',hat:'',hair:'rizos',hairColor:'castano',glasses:'gafas',neck:'',extra:'',face:'feliz',skin:'miel',costume:'',outfit:''}};
const RIVALES=[
  {nombre:'Marea',nota:1.42,look:{body:'mujer',top:'mj-top-blanco',bottom:'mj-falda-vaquera',shoes:'mj-altas-menta',hair:'mj-coleta-alta',hairColor:'pelirrojo',face:'mj-risa',skin:'clara'}},
  {nombre:'Búho',nota:1.71,look:{body:'hombre',top:'cha-azul',bottom:'cha-negro',shoes:'altas-blanco',hair:'afro',hairColor:'negro',face:'serio',skin:'cacao'}},
  {nombre:'Cometa',nota:1.93,look:{body:'mujer',top:'mj-top-blanco',bottom:'mj-cargo-rosa',shoes:'mj-plat-lila',hair:'mj-dos-trenzas',hairColor:'negro',face:'mj-feliz',skin:'canela'}},
  {nombre:'Tostada',nota:2.28,look:{body:'hombre',top:'plu-amarillo',bottom:'ancho-indigo',shoes:'skate-rojo',hat:'gorro-crema',hair:'cortina',hairColor:'rubio',face:'sonrison',skin:'tostada'}},
  {nombre:'Nube',nota:2.67,look:{body:'mujer',top:'mj-top-blanco',bottom:'mj-ancho-indigo',shoes:'mj-skate-coral',hair:'mj-bob',hairColor:'castano',face:'mj-chula',skin:'miel'}},
].map((uno,i)=>({...uno,id:jugador(i+2)}));

const SEMILLA=4200;
const más=(día,n)=>new Date(Date.parse(día+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
// Azar con semilla: cada vez salen los mismos datos.
const azar=semilla=>()=>parseInt(hash(String(semilla++)).slice(0,8),16)/2**32;

// Lo que habría en el servidor tras unas semanas de juego. Se escribe antes de arrancar, en los archivos de lib/stores.mjs.
function sembrar(datos,día,motor){
  const guardar=(nombre,dato)=>fs.writeFileSync(path.join(datos,nombre),JSON.stringify(dato)),r=azar(7),respuestas={};
  const cerca=(real,ancho)=>Number((real*Math.exp((r()+r()+r()-1.5)*ancho)).toPrecision(2)),yo=hash(YO.id),jugados=[];
  for(let n=0;n<13;n++){
    const uno=motor.getDay(más(día,-n));if(!uno)continue;if(n)jugados.push(uno.id);
    for(const pregunta of uno.questions){
      const filas=respuestas[pregunta.id]={};for(let i=0;i<64;i++)filas[hash('gente-'+i)]=cerca(pregunta.answer,1.9);
      if(n)filas[yo]=cerca(pregunta.answer,.7);
    }
  }
  const hoy=motor.getDay(día);respuestas[hoy.questions[0].id][yo]=primera(hoy);
  guardar('respuestas.json',respuestas);
  const lunes=más(día,-((new Date(día+'T12:00:00Z').getUTCDay()+6)%7)),notas={},desde=Date.parse(más(día,-24));
  for(const {id,nota} of [...RIVALES,{id:YO.id,nota:1.58}]){
    const suyas=notas[hash(id)]={};
    for(let n=-14;más(lunes,n)<=día;n++)if(id!==YO.id||más(lunes,n)<día)suyas[más(lunes,n)]=Number((nota*(.9+r()*.2)).toFixed(3));
  }
  guardar('ligas.json',{leagues:[{id:jugador(90),code:'FARO42',name:'Los del café',createdAt:desde,members:[YO,...RIVALES].map(({id,nombre,look},i)=>({hash:hash(id),name:nombre,avatar:look,joinedAt:desde+i*36e5}))}],results:notas});
  const piezas=Object.entries(YO.look).filter(([hueco,pieza])=>pieza&&!['body','skin','hairColor'].includes(hueco)).map(([hueco,pieza])=>hueco+':'+pieza);
  const estado={v:1,xp:5620,coins:1240,look:YO.look,owned:piezas,days:jugados,streak:{count:12,last:más(día,-1)},chests:{chispa:0},welcome:true,cofres:true,savedAt:desde,
    guia:{paid:['bienvenida'],chest:true},medals:{got:{},fresh:[],pin:''}};
  guardar('comunidad.json',{progress:{[yo]:{state:estado,coins:1240,gainDay:null,gained:0}},proposals:[],votes:[],ledger:[],items:{[yo]:piezas.map(item=>({item,source:'compra'}))},editions:{},collectibles:[]});
  return estado;
}
const primera=día=>redonda(día.questions[0].answer*1.18);
// Como escribiría la cifra una persona: dos números y ceros.
const redonda=n=>Number(n.toPrecision(2));

// ---------- Pantallas ----------
// Cada una deja la app en la pantalla que se quiere, partiendo siempre de la portada recién abierta.
const PANTALLAS=[
  ['portada',async()=>{}],
  ['pregunta',async({p,hoy})=>{await abrirReto(p);await escribir(p,'#guess-input',hoy.questions[1].answer*.87)}],
  ['resultado',async({p,hoy})=>{await abrirReto(p);await escribir(p,'#guess-input',hoy.questions[1].answer*.87);await p.getByRole('button',{name:/Confirmar/}).tap();await dormir(3500);
    // Sin confeti sobre las cifras: se espera a que su lienzo quede vacío.
    await p.waitForFunction(()=>{const uno=document.querySelector('.game-fx');return !uno||!uno.getContext('2d').getImageData(0,0,uno.width,uno.height).data.some(Boolean)},null,{timeout:25000,polling:500});
  }],
  ['ascension',async({p,ascension})=>{
    await tocar(p,'[data-open-ascension]');await tocar(p,'[data-ascension=start]');
    const título=await p.locator('.ascension-question').innerText(),suya=ascension.find(una=>una.title===título);
    const buenas=suya.answers.filter(una=>una.points===85&&!una.million),{name}=buenas.find(una=>una.name==='Tronchón')??buenas[0];
    await p.waitForFunction(()=>document.activeElement?.closest('dialog')&&document.querySelector('dialog[open]').dataset.stage==='answer');
    await p.keyboard.type(name,{delay:40});await p.getByRole('button',{name:'Confirmar'}).tap();
    await p.waitForFunction(()=>document.querySelector('dialog[open]')?.dataset.stage==='land',null,{timeout:20000});await dormir(2200);
  }],
  ['tendencia',async({p})=>{
    await tocar(p,'[data-open-trends]');await p.locator('.trends-plot .trends-pin').waitFor();await dormir(1200);
    const caja=nombre=>p.locator('.trends-plot '+nombre).first().boundingBox(),pin=await caja('.trends-pin'),todo=await caja('.trends-history'),marco=await p.locator('.trends-plot').boundingBox();
    // Un trazo a mano: sube deprisa, afloja y tiembla un poco, hasta el último año.
    const x=pin.x+pin.width/2,y=pin.y+pin.height/2,fin=marco.x+marco.width-3,sube=todo.height*1.15,pasos=46;
    await p.mouse.move(x,y);await p.mouse.down();
    for(let i=1;i<=pasos;i++){const t=i/pasos;await p.mouse.move(x+(fin-x)*t,y-sube*(1-(1-t)**1.9)+Math.sin(t*17)*2.5);await dormir(12)}
    await p.mouse.up();await dormir(900);
  }],
  ['duelo',async({p,api,semilla})=>{await duelo(p,api,semilla)}],
  ['personaje',async({p})=>{await tocar(p,'.avatar-edit');await dormir(2500);await p.mouse.move(2,2);
    // Hasta que las piezas queden bajo el personaje, que se queda arriba.
    await p.evaluate(()=>{let caja=document.querySelector('.wardrobe-tools');while(caja&&!(caja.scrollHeight>caja.clientHeight+2&&/auto|scroll/.test(getComputedStyle(caja).overflowY)))caja=caja.parentElement;(caja??document.scrollingElement).scrollBy({top:562,behavior:'instant'})});await dormir(2000)}],
  ['liga',async({p})=>{await tocar(p,'#home-menu-toggle');await dormir(700);await tocar(p,'.menu-panel [data-open-league]');await tocar(p,'.league-item');await dormir(2500)}],
];
const tocar=(p,busca)=>p.locator(busca).locator('visible=true').first().tap();
async function escribir(p,busca,valor){const campo=p.locator(busca);await campo.tap();await campo.fill('');await campo.pressSequentially(String(redonda(valor)).replace('.',','),{delay:60});await dormir(600)}
async function abrirReto(p){await tocar(p,'#home-daily-cta');await p.locator('#guess-input').waitFor();await dormir(1200)}
// Un rival de mentira entra a buscar duelo, la app lo encuentra y los dos responden a la primera ronda.
async function duelo(p,api,semilla){
  const rival=RIVALES[0],pedir=dato=>fetch(api+'/api/duelo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({player:rival.id,...dato})}).then(dicho=>dicho.json());
  semilla();let suyo=await pedir({action:'buscar',name:rival.nombre,avatar:rival.look,level:9});
  await tocar(p,'#home-duel-card');await dormir(1200);semilla();await tocar(p,'.lobby-play');
  const hasta=async fase=>{for(let i=0;i<40&&suyo.phase!==fase;i++){await dormir(500);suyo=await pedir({action:'estado',id:suyo.id})}};
  await hasta('question');console.log('  duelo: '+suyo.round.question.title);
  const real=REALES.get(suyo.round.question.title);if(!real)throw Error('no sé la respuesta de la pregunta del duelo');
  await p.locator('#duel-guess').waitFor();await pedir({action:'responder',id:suyo.id,guess:redonda(real*2.6)});
  await escribir(p,'#duel-guess',real*1.12);await p.locator('#duel-form button[type=submit]').tap();
  await hasta('reveal');await dormir(2600);
}
const REALES=new Map();

// ---------- La foto ----------
// Todo quieto: tipografías cargadas, imágenes a la vista descargadas y ni un diálogo de aviso encima.
async function lista(p){
  await p.evaluate(async()=>{
    await document.fonts.ready;
    const vista=[...document.images].filter(una=>una.checkVisibility()&&una.getBoundingClientRect().top<innerHeight);
    await Promise.all(vista.map(una=>una.complete&&una.naturalWidth?una.decode().catch(()=>{}):new Promise(listo=>{una.onload=una.onerror=listo;setTimeout(listo,5000)})));
    document.activeElement?.blur?.(); // Sin cursor parpadeando ni cerco del foco.
  });
  await dormir(400);
}
// Cabecera de un PNG: ancho, alto y si lleva transparencia (tipos de color 4 y 6, o un trozo tRNS).
export function mirarPng(bytes){
  if(bytes.toString('latin1',1,4)!=='PNG')throw Error('no es un PNG');
  return {ancho:bytes.readUInt32BE(16),alto:bytes.readUInt32BE(20),transparente:[4,6].includes(bytes[25])||bytes.includes('tRNS',33,'latin1')};
}

// Playwright guarda los PNG con canal alfa, aunque todo sea opaco, y Apple no lo admite: se vuelve a escribir solo con rojo, verde y azul.
export function sinAlfa(bytes){
  if(bytes[25]!==6)return bytes;
  if(bytes[24]!==8||bytes[28])throw Error('solo sé quitar el alfa de un PNG de 8 bits sin entrelazar');
  const ancho=bytes.readUInt32BE(16),alto=bytes.readUInt32BE(20),trozos=[];
  for(let i=8;i<bytes.length;){const largo=bytes.readUInt32BE(i);if(bytes.toString('latin1',i+4,i+8)==='IDAT')trozos.push(bytes.subarray(i+8,i+8+largo));i+=largo+12}
  const crudo=zlib.inflateSync(Buffer.concat(trozos)),fila=ancho*4,salida=Buffer.alloc((ancho*3+1)*alto);let antes=Buffer.alloc(fila),previa=Buffer.alloc(ancho*3);
  for(let y=0;y<alto;y++){
    const filtro=crudo[y*(fila+1)],una=crudo.subarray(y*(fila+1)+1,(y+1)*(fila+1));
    for(let x=0;x<fila;x++){
      const a=x>3?una[x-4]:0,b=antes[x],c=x>3?antes[x-4]:0;
      if(filtro===1)una[x]+=a;else if(filtro===2)una[x]+=b;else if(filtro===3)una[x]+=(a+b)>>1;
      else if(filtro===4){const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c);una[x]+=pa<=pb&&pa<=pc?a:pb<=pc?b:c}
    }
    const limpia=Buffer.alloc(ancho*3),pone=y*(ancho*3+1);
    for(let x=0,i=0;x<fila;x+=4){if(una[x+3]!==255)throw Error('la captura tiene píxeles transparentes de verdad');limpia[i++]=una[x];limpia[i++]=una[x+1];limpia[i++]=una[x+2]}
    salida[pone]=2;for(let i=0;i<limpia.length;i++)salida[pone+1+i]=limpia[i]-previa[i]; // Filtro «arriba»: comprime bien pantallas planas.
    antes=una;previa=limpia;
  }
  const trozo=(tipo,dato)=>{const todo=Buffer.alloc(dato.length+12);todo.writeUInt32BE(dato.length);todo.write(tipo,4,'latin1');dato.copy(todo,8);todo.writeUInt32BE(zlib.crc32(todo.subarray(4,dato.length+8)),dato.length+8);return todo};
  const cabeza=Buffer.from(bytes.subarray(16,29));cabeza[9]=2;
  return Buffer.concat([bytes.subarray(0,8),trozo('IHDR',cabeza),trozo('sRGB',Buffer.from([0])),trozo('IDAT',zlib.deflateSync(salida,{level:9})),trozo('IEND',Buffer.alloc(0))]);
}

async function principal(){
  const dichas=opciones(fileURLToPath(import.meta.url),['salida','solo','tamano','dia','puerto'],[]);
  const tamaño=TAMAÑOS[dichas.tamano??69],día=dichas.dia??'2026-12-30',puerto=Number(dichas.puerto??4470);
  if(!tamaño)throw Error(`--tamano solo puede ser ${Object.keys(TAMAÑOS).join(' o ')}`);
  if(!dichas.salida)throw Error('falta --salida <carpeta>');
  if(!process.env.PLAYWRIGHT)throw Error('falta la variable PLAYWRIGHT con la carpeta donde está instalado');
  const salida=path.resolve(dichas.salida),solo=dichas.solo?.split(',').map(Number)??PANTALLAS.map((_,i)=>i+1);
  // El azar del servidor también se puede fijar: así el duelo saca siempre la misma pregunta.
  let sorteo=azar(1);const semilla=()=>{sorteo=azar(SEMILLA)};Math.random=()=>sorteo();
  const {webkit}=(await import(pathToFileURL(path.join(process.env.PLAYWRIGHT,'index.mjs')))),desfase=Date.parse(día+'T18:30:00+01:00')-Date.now();
  // El día elegido vale para el servidor (corre en este proceso) y para la página. El reloj sigue andando.
  const mover=desfase=>{const De=Date;globalThis.Date=class extends De{constructor(...a){a.length?super(...a):super(De.now()+desfase)}static now(){return De.now()+desfase}}};
  mover(desfase);
  const temporal=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-capturas-')),datos=path.join(temporal,'datos'),www=path.join(temporal,'www');fs.mkdirSync(datos);fs.mkdirSync(salida,{recursive:true});
  let simulador,navegador,cerrado=false;
  const cerrar=async()=>{if(cerrado)return;cerrado=true;await navegador?.close().catch(()=>{});await simulador?.cerrar().catch(()=>{});fs.rmSync(temporal,{recursive:true,force:true,maxRetries:5})};
  const reloj=setTimeout(async()=>{console.error(`capturas: más de ${TOPE/1000} s. Repite las que faltan con --solo`);await cerrar();process.exit(1)},TOPE);
  try{
    const motor=await import('../../content-engine.mjs'),hoy=motor.getDay(día);if(!hoy)throw Error('no hay reto para '+día);
    for(const uno of motor.editorialDays)for(const {title,answer} of uno.questions)REALES.set(title,answer);
    const ascension=JSON.parse(fs.readFileSync(path.join(raiz,'content/ascension.json'),'utf8')).categories;
    const estado=sembrar(datos,día,motor);
    await preparar({raiz,destino:www,three:path.join(raiz,'ios-app/node_modules/three/build/three.module.min.js'),sinRed:true});
    IPHONES.captura=tamaño;const {arrancar}=await import('./simulador.mjs');
    simulador=await arrancar({puerto,iphone:'captura',cuentas:true,datos,www,decir(){}});
    navegador=await webkit.launch();
    const vista={width:tamaño.ancho,height:tamaño.alto},contexto=await navegador.newContext({viewport:vista,screen:vista,deviceScaleFactor:tamaño.densidad,isMobile:true,hasTouch:true,locale:'es-ES',timezoneId:'Europe/Madrid'});
    await contexto.addInitScript(`(${mover})(${desfase})`);
    await contexto.addInitScript(([id,nombre,progreso,día,guía,primera])=>{
      if(localStorage.getItem('casi-casi:anonymous-player'))return;
      const poner=(clave,valor)=>localStorage.setItem(clave,JSON.stringify(valor));
      localStorage.setItem('casi-casi:anonymous-player',id);poner('casi-casi:duelo:perfil',{name:nombre});poner('casi-casi:guia',guía);poner('casi-casi:v2:'+día,[primera]);
    },[YO.id,YO.nombre,estado,día,{kind:'veterano',auto:false,hello:true,told:true},primera(hoy)]);
    const p=await contexto.newPage(),fallos=[];p.setDefaultTimeout(9000);p.on('pageerror',error=>fallos.push(error.message));p.on('console',uno=>uno.type()==='error'&&fallos.push(uno.text().slice(0,200)));
    const abrir=async()=>{await p.goto(simulador.url);await dormir(3500)};
    await abrir();
    const entrada=await p.evaluate(async()=>{const q=(ruta,dato)=>fetch(ruta,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dato)});await q('/api/auth/codigo',{email:'lince@example.com'});return (await q('/api/auth/verificar',{email:'lince@example.com',code:'000000'})).status});
    if(entrada!==200)throw Error('no se pudo entrar con la cuenta de prueba: '+entrada);
    // Lo primero que ve una cuenta al entrar son avisos («Hemos recuperado…», medallas nuevas): se ven y se dejan atrás.
    await abrir();await tocar(p,'#home-profile');await dormir(1200);
    for(let i=0;i<20;i++){const una=p.locator('.medal-stage button').locator('visible=true').last();if(!await una.count())break;await una.tap({timeout:2500}).catch(()=>{});await dormir(500)}
    for(const n of solo){
      const [nombre,llegar]=PANTALLAS[n-1]??[];if(!nombre)throw Error('no hay pantalla '+n);
      const archivo=path.join(salida,`${n}-${nombre}.png`);
      try{
        await abrir();await llegar({p,hoy,ascension,semilla,api:simulador.local});await lista(p);
        const bytes=sinAlfa(await p.screenshot({scale:'device'})),{ancho,alto,transparente}=mirarPng(bytes);
        if(transparente||ancho!==tamaño.ancho*tamaño.densidad||alto!==tamaño.alto*tamaño.densidad)throw Error(`la imagen no vale: ${ancho} × ${alto}${transparente?', con transparencia':''}`);
        fs.writeFileSync(archivo,bytes);
        console.log(`${path.basename(archivo)}  ${ancho} × ${alto}  sin transparencia  ${Math.round(bytes.length/1024)} KB`);
      }catch(error){process.exitCode=1;console.error(`${n}-${nombre}: ${error.message.split('\n').slice(0,3).join(' ')}`);await p.screenshot({path:path.join(salida,`fallo-${n}.png`)}).catch(()=>{})}
    }
    if(fallos.length)console.log('Errores de la página:\n  '+[...new Set(fallos)].join('\n  '));
  }finally{clearTimeout(reloj);await cerrar()}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))principal().then(()=>process.exit(),error=>{console.error('capturas: '+error.message.split('\n')[0]);process.exit(1)});
