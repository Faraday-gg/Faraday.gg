// El mercado en el navegador: solo se confirma lo que se ha leído, y cada subasta deja una sola novedad. Carga
// dist/market.js con una página de mentira y un servidor de mentira; sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const node=()=>{const listeners={};return {listeners,content:{querySelectorAll:()=>[],querySelector:()=>({innerHTML:''})},click(){},hidden:false,innerHTML:'',textContent:'',dataset:{},scrollTop:0,scrollHeight:0,children:[],
  classList:{add(){},remove(){},toggle(){},contains(){return false}},addEventListener:(type,fn)=>(listeners[type]??=[]).push(fn),setAttribute(){},removeAttribute(){},
  querySelector:()=>null,querySelectorAll:()=>[],contains:()=>true,focus(){},insertBefore:el=>el,getClientRects:()=>[],closest:()=>null}};
const ids={},$=id=>ids[id]??=node();
const sent=[],timers=[],toasts=[];let trade,board,ticks=0;
const edition={id:'voltio',serial:1};
const reply={
  mercado:()=>structuredClone(board),intercambios:()=>({trades:[trade],units:[],rules:{minutes:30}}),
  intercambio:()=>({trade:structuredClone(trade),units:[]}),'intercambio-confirmar':()=>({trade:structuredClone(trade)})
};
const Progress={linked:()=>true,coins:()=>0,look:()=>({body:'hombre'}),serverCoins(){},syncItems(){},ask:async(action,extra)=>{sent.push([action,extra]);return null},
  cloud:async(action,extra)=>{sent.push([action,extra]);return reply[action]()}};
const document={getElementById:$,addEventListener(){},createElement:node,activeElement:null,body:node(),querySelector:()=>null,querySelectorAll:()=>[],hidden:false};
const context={document,window:{Progress},Avatar:{CATALOG:[],EDITIONS:{},render:()=>'',preview:()=>({})},localStorage:{getItem:()=>null,setItem(){}},matchMedia:()=>({matches:false,addEventListener(){}}),
  location:{origin:'http://x',search:'',pathname:'/',hash:''},history:{replaceState(){}},showToast:text=>toasts.push(text),CSS:{escape:String},URLSearchParams,Intl,Date,console,navigator:{},
  setTimeout:fn=>{timers.push(fn);return 0},setInterval:fn=>{timers.push(fn);return 0},clearInterval(){},clearTimeout(){},getComputedStyle:()=>({})};
context.window.addEventListener=()=>{};
vm.runInNewContext(fs.readFileSync(new URL('../dist/market.js',import.meta.url),'utf8'),context);

const layout=$('market-shell'),sheet=$('market-sheet'),wait=()=>new Promise(resolve=>setImmediate(resolve));
// El mercado cuelga sus toques de la zona con «.market-layout», que aquí es la propia página.
async function tap(dataset){const button={dataset,disabled:false,closest:()=>null};for(const fn of layout.listeners.click||[])fn({target:{closest:()=>button},preventDefault(){}});for(let i=0;i<5;i++)await wait()}

board={now:Date.now(),coins:0,rules:{fee:10,level:10,max:3,orders:5,step:5,maxPrice:9999999,hours:[24]},level:10,verified:true,stats:{editions:[],global:{}},orders:[],sellNow:{voltio:1200},wishes:[],listings:[],
  units:[{...edition,listing:null}],mine:[],bids:[],sales:[],notices:{sold:[],won:[],outbid:[],expired:[]}};
trade={id:1,code:'ABCDEF',status:'abierto',version:1,updatedAt:Date.now(),host:true,me:{name:'Ana',avatar:{},offer:[edition],ok:false},other:{name:'Carla',avatar:{},offer:[{edition:'amperio',serial:1}],ok:false}};
$('profile-shell').hidden=true;$('market-sheet').hidden=true;context.window.Market.open();await wait();await wait();
const run=async()=>{for(const fn of timers.splice(0))fn();for(let i=0;i<5;i++)await wait()};
const sends=action=>sent.filter(([one])=>one===action),confirmable=()=>/data-confirm(?![^>]*disabled)/.test(sheet.innerHTML);

// competir-8: tres pujas en la misma subasta son una sola novedad, con la última cifra.
const auction={id:7,...edition,status:'activo',startBid:100,buyNow:null,mine:true};
for(const [bids,topBid] of [[0,null],[1,1000],[2,1050],[3,1103]]){board.mine=[{...auction,bids,topBid}];await tap({retry:''})}
assert.match($('market-fresh').innerHTML,/1 novedad ·/);
board.mine=[];await tap({retry:''});

// competir-1: el intercambio cambia con la hoja abierta. Ese toque no confirma: se avisa y hay que revisarlo.
await tap({tab:'intercambios'});await tap({tradeOpen:'1'});await tap({tradeReview:''});assert.ok(confirmable());
const intervals=timers.splice(0);trade={...trade,version:2,other:{...trade.other,offer:[]}};for(const fn of intervals)fn();for(let i=0;i<5;i++)await wait();
assert.match(sheet.innerHTML,/ha cambiado lo que da/);assert.match(sheet.innerHTML,/data-reread/);assert.ok(!confirmable());
await tap({confirm:''});assert.equal(sends('intercambio-confirmar').length,0);
// Al revisarlo, «Confirmar» tarda un momento en encenderse (un doble toque no vale) y manda la versión leída.
await tap({reread:''});assert.ok(!confirmable());await tap({confirm:''});assert.equal(sends('intercambio-confirmar').length,0);
await run();assert.ok(confirmable());await tap({confirm:''});assert.deepEqual(sends('intercambio-confirmar').map(([,extra])=>extra.version),[2]);

// Aceptar una oferta: si la oferta ya no es la leída (aunque la página aún no lo supiera), no se vende.
board.units=[{edition:'voltio',serial:50,listing:null}];await tap({retry:''});await tap({sellnow:'voltio:50'});assert.ok(confirmable());
board.sellNow.voltio=900;await tap({confirm:''});assert.equal(sends('vender-ya').length,0);assert.match(sheet.innerHTML,/La oferta ha cambiado/);assert.match(sheet.innerHTML,/data-reread/);
await tap({reread:''});await run();await tap({confirm:''});assert.deepEqual(sends('vender-ya').map(([,extra])=>extra.price),[900]);

// Con el nivel y los días de cuenta por cumplir, Vender dice las dos cosas, como Comprar: si solo dijera el nivel, al
// llegar a él seguiría sin poder vender.
board.level=3;board.wait=1;board.rules.days=7;await tap({retry:''});await tap({tab:'vender'});
assert.match($('market-main').innerHTML,/nivel 10 \(tienes el 3\) y tu cuenta tenga 7 días \(te falta 1\)/);
await tap({sell:'voltio:50'});assert.match(sheet.innerHTML,/nivel 10.*7 días/);
board.wait=0;await tap({retry:''});await tap({tab:'vender'});assert.doesNotMatch($('market-main').innerHTML,/te falta/);

// Una oferta que compra en el momento, con la respuesta perdida: no queda abierta, así que se mira la unidad nueva. Si lo
// nuevo llegó por otro lado (una subasta), no se dice que la oferta se ha hecho.
context.window.Avatar=context.Avatar;Progress.coins=()=>5000;board.level=10;board.coins=5000;board.wait=0;board.stats.editions=[{edition:'voltio',id:'voltio',topOrder:null,last:null,wishes:0,orders:0}];
const offer=async sale=>{
  let seen;Progress.ask=async(action,extra,failed,conflict,other,cut)=>{board.units=[{edition:'voltio',serial:9,listing:null}];board.sales=[{edition:'voltio',serial:9,at:board.now,...sale}];seen=await cut();return seen};
  board.units=[];board.sales=[];await tap({retry:''});await tap({offer:'voltio'});
  await tap({for:'price',set:'350'});
  await run();await tap({confirm:''});return seen;
};
assert.deepEqual({...await offer({by:'compra',price:300})},{bought:true,edition:'voltio',serial:9,price:300});assert.match(sheet.innerHTML,/¡Es tuya!/);
assert.equal(await offer({by:'puja',price:300}),null);

console.log('confirmar: OK');
