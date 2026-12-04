// Mercado de demostración: un servidor local con cuentas simuladas y un mercado lleno de anuncios, subastas, ventas,
// órdenes de compra, vitrinas e intercambios inventados. Sirve para ver y probar dist/market.js sin Supabase (en local
// no hay inicio de sesión, así que con preview-server.mjs el mercado solo enseña «Entra para usar el mercado»).
// No toca runtime/ ni la base de datos: cada cuenta vive en su propia carpeta temporal, que se crea de cero al arrancar.
//
//   node scripts/mercado-demo.mjs               → http://localhost:4600 (cuenta «Demo») y una cuenta más en cada puerto siguiente
//   PORT=4700 node scripts/mercado-demo.mjs     → lo mismo desde el 4700
//
// Cada puerto es un jugador distinto, con su nivel, su saldo y sus artículos, y un mercado propio que nadie más toca.
// Los demás «jugadores» son de guion y reaccionan a lo que hace la cuenta, para poder probar cada caso sin otra persona:
//   - Superan una vez su puja en cada subasta, medio minuto después.
//   - Compran lo que anuncia si el precio es razonable, y pujan en sus subastas.
//   - Cumplen su orden de compra si es la más alta del artículo.
//   - En los intercambios: «Vega» espera con el código FARA22 y confirma cuando la cuenta confirma; si es la cuenta la que
//     crea el intercambio, Vega entra sola al cabo de unos segundos.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {MARKET,feeOf} from '../lib/mercado.mjs';
import {EDITIONS} from '../lib/catalogo.mjs';

const MIN=60000,HOUR=60*MIN,DAY=24*HOUR;
const hash=player=>createHash('sha256').update(player).digest('hex');
const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
// Experiencia con la que se está a mitad de un nivel (levelOf de lib/misiones.mjs).
const xpOf=level=>12.5*((2*level-1)**2-1)+50*level;
// Azar con semilla, para que el mercado sea el mismo cada vez que se arranca.
function seeded(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}

// Las cuentas de demostración, una por puerto. units = artículos de colección que tiene [edición, número de serie].
const ACCOUNTS=[
  {id:'demo',name:'Demo',level:14,coins:6400,units:[['voltio',37],['amperio',12]],extra:'completo'},
  {id:'nico',name:'Nico',level:6,coins:2300,units:[]},
  {id:'sergio',name:'Sergio',level:18,coins:5200,units:[['voltio',88]],extra:'superado'},
  {id:'carmen',name:'Carmen',level:4,coins:1600,units:[]},
  {id:'dani',name:'Dani',level:22,coins:12000,units:[['voltio',5],['voltio',141],['amperio',33]],extra:'completo'},
  {id:'lucia',name:'Lucía',level:11,coins:450,units:[['voltio',64],['amperio',20]]},
  {id:'marta',name:'Marta',level:12,coins:3000,units:[['amperio',51]]},
  {id:'hugo',name:'Hugo',level:13,coins:2000,units:[['voltio',70],['amperio',44]]}
];
const NAMES=['Vega','Leo','Aitana','Bruno','Noa','Izan','Carla','Marcos','Julia','Adrián','Paula','Hugo M.','Sara','Álex','Irene','Pablo','Nora','Iker','Elena','Dario','Vera','Unai','Olivia','Rubén','Lola','Gael','Emma','Saúl','Alma','Teo','Mía','Jon','Abril','Eric','Inés','Nil','Zoe','Biel','Luna','Rayan'];
const LOOKS=[{body:'hombre',top:'cam-blanca',bottom:'ancho-lavado',shoes:'skate-blanco',hair:'puntas',hairColor:'negro',face:'chulo',skin:'miel'},
  {body:'mujer',top:'mj-top-blanco',bottom:'mj-ancho-lavado',shoes:'mj-skate-blanco',hair:'mj-liso',hairColor:'castano',face:'mj-chula',skin:'miel'}];
const bots=NAMES.map((name,i)=>({uuid:uuid(100+i),player:hash(uuid(100+i)),name,avatar:{...LOOKS[i%2],top:i%3===0?(i%2?'mj-ed-voltio':'ed-voltio'):i%3===1?(i%2?'mj-ed-amperio':'ed-amperio'):LOOKS[i%2].top}}));
const VEGA=bots[0],TRADE_CODE='FARA22';
// Precio de referencia de cada edición (el más bajo que se anuncia), para decidir qué compra el guion.
const FAIR={voltio:1450,amperio:1350},MINTED={voltio:148,amperio:96};

// El mercado de partida de una cuenta: lo escribe en comunidad.json antes de crear el almacén.
function seed(directory,account,t0){
  const random=seeded(7),me=hash(account.uuid),pick=list=>list[Math.floor(random()*list.length)];
  const data={progress:{},proposals:[],votes:[],ledger:[],items:{},editions:{...MINTED},collectibles:[],listings:[],bids:[],orders:[],wishes:{}};
  data.progress[me]={state:{v:1,xp:xpOf(account.level),welcome:true,cofres:true,savedAt:t0},coins:account.coins,gainDay:null,gained:0};
  for(const bot of bots)data.progress[bot.player]={state:{v:1,xp:xpOf(12+bots.indexOf(bot)%9),look:bot.avatar},coins:60000,gainDay:null,gained:0};
  // Las unidades emitidas: las de la cuenta y, el resto, repartidas entre los jugadores de guion.
  const mine=new Set(account.units.map(([edition,serial])=>edition+':'+serial));
  for(const [edition,minted] of Object.entries(MINTED))for(let serial=1;serial<=minted;serial++){
    const owner=mine.has(edition+':'+serial)?me:bots[(serial*7+(edition==='voltio'?0:3))%bots.length].player;
    data.collectibles.push({edition,serial,owner,mintedBy:owner});
  }
  const ownerOf=(edition,serial)=>data.collectibles.find(one=>one.edition===edition&&one.serial===serial).owner;
  const other=player=>{let bot;do bot=pick(bots);while(bot.player===player);return bot.player};
  const listing=fields=>{const one={id:data.listings.length+1,buyNow:null,startBid:null,topBid:null,topBidder:null,bids:0,endsAt:null,status:'activo',soldPrice:null,soldBy:null,fee:0,buyer:null,sellerSeen:false,buyerSeen:false,closedAt:null,...fields};data.listings.push(one);return one};
  // Ventas pasadas: el precio sube poco a poco desde el de salida, con altibajos.
  const history=(edition,count,days,from,to)=>{
    for(let i=0;i<count;i++){
      const progress=i/(count-1),price=Math.round((from+(to-from)*progress)*(.94+random()*.12)/10)*10,at=t0-Math.round((1-progress)*days*DAY)-Math.floor(random()*3*HOUR)-20*MIN;
      let serial;do serial=1+Math.floor(random()*MINTED[edition]);while(mine.has(edition+':'+serial));
      const seller=other(ownerOf(edition,serial)),by=random()<.3?'puja':random()<.15?'orden':'compra';
      listing({edition,serial,seller,buyNow:by==='puja'?null:price,startBid:by==='puja'?Math.round(price*.8):null,topBid:by==='puja'?price:null,bids:by==='puja'?3:0,endsAt:by==='puja'?at:null,status:'vendido',soldPrice:price,soldBy:by,fee:feeOf(price),buyer:ownerOf(edition,serial),sellerSeen:true,buyerSeen:true,at:at-2*HOUR,closedAt:at});
    }
  };
  history('voltio',34,17,1240,1490);history('amperio',16,10,1170,1360);
  data.listings.sort((a,b)=>a.closedAt-b.closedAt).forEach((one,i)=>{one.id=i+1});
  // Anuncios activos de los jugadores de guion. Con pujas, las anteriores quedan superadas y la última va ganando.
  const offer=(edition,serial,{buyNow=null,startBid=null,ends=null,bids=[]},age)=>{
    const one=listing({edition,serial,seller:ownerOf(edition,serial),buyNow,startBid,endsAt:ends==null?null:t0+ends,at:t0-age});
    bids.forEach((amount,i)=>{const bidder=other(one.seller);data.bids.push({id:data.bids.length+1,listing:one.id,bidder,amount,status:i===bids.length-1?'activa':'superada',seen:true,at:one.at+(i+1)*20*MIN});Object.assign(one,{topBid:amount,topBidder:bidder,bids:i+1})});
    return one;
  };
  offer('voltio',112,{buyNow:1450},5*HOUR);offer('voltio',43,{buyNow:1520},26*HOUR);offer('voltio',131,{buyNow:1590},2*DAY);
  offer('voltio',7,{buyNow:1890},3*DAY);offer('voltio',1,{buyNow:9500},9*DAY);
  offer('voltio',95,{startBid:900,ends:12*MIN,bids:[900,980,1060,1160]},11*HOUR);
  offer('voltio',58,{startBid:1000,ends:3*HOUR},3*HOUR);
  const both=offer('voltio',23,{startBid:1100,buyNow:1700,ends:26*HOUR,bids:[1100,1215]},22*HOUR);
  offer('amperio',61,{buyNow:1350},3*HOUR);offer('amperio',9,{buyNow:1400},30*HOUR);offer('amperio',84,{buyNow:1480},4*DAY);
  offer('amperio',30,{startBid:800,ends:35*MIN,bids:[800,910,1020]},23*HOUR);
  const quiet=offer('amperio',72,{startBid:1200,ends:2*DAY},DAY);
  // Órdenes de compra y listas de deseos de los jugadores de guion.
  const order=(edition,price,buyer,age=DAY)=>data.orders.push({id:data.orders.length+1,edition,buyer,price,status:'abierta',at:t0-age,closedAt:null});
  [1300,1300,1250,1200,1200,1200,1100].forEach((price,i)=>order('voltio',price,bots[5+i].player,(i+1)*7*HOUR));
  [1200,1150,1150,1000].forEach((price,i)=>order('amperio',price,bots[15+i].player,(i+1)*9*HOUR));
  bots.forEach((bot,i)=>{const list=[...(i<23?['voltio']:[]),...(i%3!==1&&i<21?['amperio']:[])];if(list.length)data.wishes[bot.player]=list});
  // Lo que ya tenía en marcha la cuenta, para ver cada estado sin esperar.
  const spend=amount=>{data.progress[me].coins-=amount},winning=[];
  if(account.extra==='superado'||account.extra==='completo'){
    // Pujó en la subasta de la Voltio n.º 23 y le superaron: se le devolvió, y aún no ha visto el aviso.
    data.bids.push({id:data.bids.length+1,listing:both.id,bidder:me,amount:1157,status:'superada',seen:false,at:t0-3*HOUR});both.bids++;
  }
  if(account.extra==='completo'){
    const [edition,serial]=account.units.at(-1);
    // Un anuncio suyo a precio fijo, una orden de compra abierta, una puja con la que va ganando y una venta sin ver.
    listing({edition,serial,seller:me,buyNow:FAIR[edition]+290,at:t0-8*HOUR});
    order('voltio',1280,me,5*HOUR);spend(1280);
    data.bids.push({id:data.bids.length+1,listing:quiet.id,bidder:me,amount:1200,status:'activa',seen:true,at:t0-2*HOUR});Object.assign(quiet,{topBid:1200,topBidder:me,bids:1});spend(1200);winning.push(quiet.id);
    listing({edition:'amperio',serial:90,seller:me,buyNow:1330,status:'vendido',soldPrice:1330,soldBy:'compra',fee:feeOf(1330),buyer:bots[3].player,sellerSeen:false,buyerSeen:true,at:t0-2*DAY,closedAt:t0-50*MIN});
    listing({edition:'voltio',serial:account.units[0][1],seller:me,startBid:2400,endsAt:t0-3*DAY,status:'caducado',sellerSeen:true,at:t0-4*DAY,closedAt:t0-3*DAY});
  }
  fs.mkdirSync(directory,{recursive:true});fs.writeFileSync(path.join(directory,'comunidad.json'),JSON.stringify(data));
  // Las subastas en las que la cuenta ya va ganando: el guion no la supera en ellas nada más arrancar.
  return winning;
}

// Un mundo: la cuenta, su almacén y su API. Las peticiones del guion van por la misma API, haciéndose pasar por otro jugador.
function world(account,root){
  const directory=path.join(root,account.id),t0=Date.now(),impersonated=new WeakMap();
  account.uuid=uuid(1+ACCOUNTS.indexOf(account));
  const winning=seed(directory,account,t0);
  const own={id:'demo-'+account.id,meta:{},email:account.id+'@demo.faraday.test',name:account.name,provider:'email',player:account.uuid};
  const auth={async providers(){return {email:true}},async current(request){return {account:impersonated.get(request)||own,cookies:[]}},async logout(){},sessionCookies:()=>[],account:user=>user,async link(current){return current},
    async sendCode(){return {status:503,error:'En la demostración no se envían códigos.'}},async verifyCode(){return {status:401,error:'En la demostración no se envían códigos.'}}};
  const store=fileStore(path.join(directory,'answers.json'));
  const api=createApi({store,auth,persistDays:false,trendScope:'preview',playedDays:async()=>400,log:(...text)=>console.error(`API (${account.id}):`,...text)});
  // Pide algo a /api/progreso como un jugador de guion. Devuelve el cuerpo de la respuesta, o null si falla.
  async function as(bot,body){
    const request=new Request('http://demo.local/api/progreso',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    impersonated.set(request,{id:'demo-'+bot.uuid,meta:{},email:'guion@demo.faraday.test',name:bot.name,provider:'email',player:bot.uuid});
    try{const response=await api.handle(request);return response.ok?await response.json():null}catch{return null}
  }
  return {account,api,store,as,me:hash(account.uuid),since:new Map(),outbid:new Set(winning),bidOn:new Map()};
}

// Lo que hacen los jugadores de guion. Mira cada pocos segundos qué ha hecho la cuenta y responde con retraso.
async function react(one){
  const {store:{community},as,me,since,outbid,bidOn}=one,now=Date.now();
  // Cuánto hace que se vio por primera vez una situación (para responder con retraso, como haría una persona).
  const waited=key=>{if(!since.has(key))since.set(key,now);return now-since.get(key)};
  const open=await community.marketOpen(),orders=await community.marketOrders();
  const freeBot=async(edition,except)=>{for(const bot of bots){if(bot.player===except)continue;const units=(await community.collectiblesOf(bot.player)).filter(unit=>unit.edition===edition&&!open.some(listing=>listing.edition===edition&&listing.serial===unit.serial));if(units.length)return {bot,unit:units[0]}}return null};
  for(const listing of open){
    const live=listing.endsAt==null||listing.endsAt-now>45000,key='anuncio-'+listing.id,next=listing.topBid?listing.topBid+Math.max(1,Math.ceil(listing.topBid*MARKET.step/100)):listing.startBid;
    // La cuenta va ganando una subasta ajena: un jugador de guion la supera, una sola vez por subasta.
    if(listing.topBidder===me&&listing.seller!==me&&live&&!outbid.has(listing.id)&&waited(key+'-puja-'+listing.topBid)>25000){
      const rival=bots.find(bot=>bot.player!==listing.seller);
      if(listing.buyNow==null||next<listing.buyNow){outbid.add(listing.id);await as(rival,{action:'pujar',listing:listing.id,amount:next})}
    }
    if(listing.seller!==me||!live)continue;
    const fair=FAIR[listing.edition]||1400,buyer=bots[4+listing.id%20];
    // La cuenta vende a un precio razonable: se lo compran. Si es una subasta con salida razonable, pujan dos veces.
    if(listing.buyNow!=null&&listing.buyNow<=fair*1.15){if(waited(key)>40000)await as(buyer,{action:'comprar-anuncio',listing:listing.id})}
    else if(listing.startBid!=null&&listing.startBid<=fair&&(bidOn.get(listing.id)||0)<2&&waited(key+'-'+listing.bids)>30000&&(listing.buyNow==null||next<listing.buyNow)){
      const bidder=listing.topBidder===buyer.player?bots[25+listing.id%10]:buyer;
      bidOn.set(listing.id,(bidOn.get(listing.id)||0)+1);await as(bidder,{action:'pujar',listing:listing.id,amount:next});
    }
  }
  // La orden de compra de la cuenta es la más alta de su artículo: alguien le vende ya.
  for(const order of orders.filter(order=>order.buyer===me)){
    const top=Math.max(...orders.filter(other=>other.edition===order.edition&&other.buyer!==me).map(other=>other.price),0);
    if(order.price>top&&waited('orden-'+order.id)>35000){const seller=await freeBot(order.edition,me);if(seller)await as(seller.bot,{action:'vender-ya',edition:seller.unit.edition,serial:seller.unit.serial})}
  }
  // Intercambios: Vega entra en el que crea la cuenta, ofrece una unidad y confirma cuando la cuenta confirma.
  const mine=(await as(VEGA,{action:'intercambios'}))?.trades||[],theirs=await community.tradesOf(me,12);
  for(const trade of theirs)if(trade.status==='abierto'&&!trade.b&&trade.a===me&&waited('intercambio-'+trade.id)>15000){
    const joined=await as(VEGA,{action:'intercambio-unirse',code:trade.code,name:VEGA.name,avatar:VEGA.avatar}),unit=(await community.collectiblesOf(VEGA.player)).find(unit=>!open.some(listing=>listing.edition===unit.edition&&listing.serial===unit.serial));
    if(joined&&unit)await as(VEGA,{action:'intercambio-ofrecer',id:trade.id,units:[unit]});
  }
  for(const trade of mine)if(trade.status==='abierto'&&trade.other){
    if(trade.other.ok&&!trade.me.ok&&waited('confirma-'+trade.id+'-'+trade.version)>3000)await as(VEGA,{action:'intercambio-confirmar',id:trade.id,version:trade.version,ok:true});
  }
  // El intercambio de demostración no caduca mientras nadie entra: Vega lo mantiene con su oferta.
  const waiting=mine.find(trade=>trade.code===TRADE_CODE&&trade.status==='abierto'&&!trade.other);
  if(waiting&&now-waiting.updatedAt>10*MIN)await as(VEGA,{action:'intercambio-ofrecer',id:waiting.id,units:waiting.me.offer});
}

// Lo que no se puede escribir en el archivo de partida: vitrinas a la vista y el intercambio que espera con el código fijo.
async function prepare(one){
  const {store:{community},as}=one;
  for(const bot of bots.slice(0,9))await as(bot,{action:'vitrina-publicar',public:true,name:bot.name,avatar:bot.avatar});
  const unit=(await community.collectiblesOf(VEGA.player)).find(unit=>unit.edition==='amperio')||(await community.collectiblesOf(VEGA.player))[0];
  const trade=await community.tradeCreate(VEGA.player,VEGA.name,VEGA.avatar,TRADE_CODE,Date.now());
  if(unit&&!trade.error)await as(VEGA,{action:'intercambio-ofrecer',id:trade.id,units:[unit]});
}

const root=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-mercado-demo-')),dist=fileURLToPath(new URL('../dist',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.woff2':'font/woff2'};
const base=Number(process.env.PORT||4600),host=process.env.HOST||'127.0.0.1';
if(!EDITIONS.size)throw Error('No se han podido leer las ediciones de dist/avatar.js');
for(const [index,account] of ACCOUNTS.entries()){
  const one=world(account,root);await prepare(one);
  let busy=false;setInterval(async()=>{if(busy)return;busy=true;try{await react(one)}catch(error){console.error(`Guion (${account.id}):`,error?.message||error)}finally{busy=false}},4000);
  // El mismo servidor que preview-server.mjs: la API y los archivos de dist/.
  http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,`http://${req.headers.host||'localhost'}`);
      if(url.pathname==='/daily-content.js'||url.pathname==='/api'||url.pathname.startsWith('/api/')){
        let body;
        if(req.method!=='GET'&&req.method!=='HEAD'){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>65536){res.writeHead(413);res.end();return}chunks.push(chunk)}body=Buffer.concat(chunks)}
        const response=await one.api.handle(new Request(url,{method:req.method,headers:Object.entries(req.headers).filter(([,value])=>typeof value==='string'),body}));
        const headers=Object.fromEntries([...response.headers].filter(([name])=>name!=='set-cookie')),cookies=response.headers.getSetCookie();if(cookies.length)headers['Set-Cookie']=cookies;
        res.writeHead(response.status,headers);res.end(Buffer.from(await response.arrayBuffer()));return;
      }
      if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return}
      const target=path.resolve(dist,`.${decodeURIComponent(url.pathname)}`);
      if(!target.startsWith(dist+path.sep)&&target!==dist){res.writeHead(403);res.end();return}
      const file=target===dist?path.join(dist,'index.html'):target;
      if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end('No encontrado');return}
      res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
      if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
    }catch{if(!res.headersSent){res.writeHead(500,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:'No se pudo procesar la solicitud'}))}}
  }).listen(base+index,host,()=>console.log(`${account.name.padEnd(7)} http://localhost:${base+index} · nivel ${account.level} · ${account.coins} ≈ · ${account.units.length} artículos de colección`));
}
console.log(`Mercado de demostración en ${root} (se borra al reiniciar el equipo). Código de intercambio: ${TRADE_CODE}`);
