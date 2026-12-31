// Comunidad de demostración: un servidor local con una cuenta simulada, propuestas inventadas y un reto de HOY hecho con preguntas de
// la comunidad, como los que salen los lunes. Sirve para verlo sin Supabase ni OpenAI (con preview-server.mjs no hay inicio de sesión
// ni jornadas generadas). No toca runtime/ ni la base de datos: todo vive en una carpeta temporal que se crea de cero al arrancar.
//
//   node scripts/comunidad-demo.mjs             → http://localhost:4650 (en marcha) y http://localhost:4651 (en pausa)
//   PORT=4750 node scripts/comunidad-demo.mjs   → lo mismo desde el 4750
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createApi} from '../lib/api.mjs';
import {fileStore} from '../lib/stores.mjs';
import {madridDate} from '../content-engine.mjs';
import {communityDay,memoryCommunity,openRound,shiftDate} from '../lib/comunidad.mjs';

const hash=player=>createHash('sha256').update(player).digest('hex'),uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const today=madridDate(),ME={player:uuid(1),name:'Demo'};

// Las tres del reto de hoy. Las cifras son de ejemplo, para ver la pantalla: no son preguntas del juego.
const sample=(category,tag,title,unit,answer,rows,result)=>({category,ambito:'mundial',tag,title,detail:'Pregunta de ejemplo de la demostración.',unit,answer,math:rows.map(row=>row.value).join(' ')+' = '+answer.toLocaleString('es-ES'),
  referenceExpression:rows.map(row=>row.value.replaceAll('.','')).join(' '),assumptions:'Es un ejemplo inventado para ver cómo queda la pantalla.',confidence:'Dato documentado + cálculo',
  sources:[{title:'Demostración · Fuente de ejemplo',url:'https://example.com/',fact:'Dato inventado para la demostración'}],
  reasoning:{heading:'De una parte al total',steps:['Empieza por lo que cabe en una sola.','Mira cuántas hay.','Multiplica las dos cifras.']},calc:{intro:'Se multiplica lo que hay en una por el número total.',rows,result},actualidad:false});
const TODAY=[
  ['Marta',41,sample('naturaleza','En el jardín','¿Cuántas patas suman todas las hormigas de un hormiguero de 10.000?','patas',60000,[{label:'Patas de una hormiga',value:'6'},{label:'Hormigas',value:'× 10.000'}],'patas en todo el hormiguero')],
  ['Leo_82',33,sample('tecnologia','De viaje','¿Cuántas ventanillas suman 200 aviones con 90 ventanillas cada uno?','ventanillas',18000,[{label:'Ventanillas de un avión',value:'90'},{label:'Aviones',value:'× 200'}],'ventanillas entre todos')],
  ['Nombre muy largo',27,sample('cultura','En casa','¿Cuántas horas dura una colección de 300 películas de dos horas?','horas',600,[{label:'Horas de una película',value:'2'},{label:'Películas',value:'× 300'}],'horas seguidas delante de la pantalla')]
];
const OPEN=[['¿Cuántas croquetas se comen en España en un año?','croquetas','Sara',18],['¿Cuántos pasos hay de Madrid a Barcelona?','pasos','Iker',12],['¿Cuántas gotas caben en una piscina olímpica?','gotas','Noa',7],['¿Cuántas palabras tiene el Quijote?','palabras','Pau',0]];

async function world(root,on){
  const store=fileStore(path.join(root,on?'marcha':'pausa','answers.json')),{community}=store,me=hash(ME.player);
  // Propone y vota en nombre de jugadores inventados, que antes necesitan saldo.
  let id=0;
  async function add(target,round,title,unit,name,votes){
    const entry={id:uuid(100+ ++id),round,player:hash('autor-'+id),name,avatar:{},title,unit,note:'',createdAt:Date.now()+id};
    await target.credit(entry.player,1,'prueba');await target.propose(entry,0,99);
    for(let i=0;i<votes;i++){await target.credit(hash('voto-'+i),1,'prueba');await target.vote(entry.id,round,hash('voto-'+i),0)}
    return entry;
  }
  await community.credit(me,2000,'prueba');await community.swapState(me,{v:1,xp:3000,welcome:true,cofres:true,savedAt:Date.now()},null);
  for(const one of OPEN)await add(community,openRound(today),...one);
  // La jornada se monta con el mismo código que la de verdad; solo cambia quién resuelve las preguntas.
  const voted=memoryCommunity(),questions=new Map();
  for(const [name,votes,question] of TODAY){questions.set((await add(voted,today,question.title,question.unit,name,votes)).id,question)}
  const {day}=await communityDay({date:today,community:voted,checkUrls:false,resolve:async([proposal])=>[{id:proposal.id,ok:true,question:questions.get(proposal.id)}]});
  // Los ganadores de la ronda anterior, para ver ese apartado.
  for(const [i,[name,votes,question]] of TODAY.entries())await community.setStatus((await add(community,shiftDate(openRound(today),-7),question.title,question.unit,name,votes)).id,'publicada',day.questions[i].id);
  Object.assign(store,{days:async(from,to)=>from<=today&&today<=to?[day]:[],lastDay:async()=>null,dayOfQuestion:async question=>day.questions.some(q=>q.id===question)?today:null});
  if(!on)store.generatedReady=async()=>false;
  const auth={async providers(){return {email:true}},async current(){return {account:{id:'demo',meta:{},email:'demo@demo.faraday.test',name:ME.name,provider:'email',player:ME.player},cookies:[]}},async logout(){},sessionCookies:()=>[],account:user=>user,async link(current){return current},
    async sendCode(){return {status:503,error:'En la demostración no se envían códigos.'}},async verifyCode(){return {status:401,error:'En la demostración no se envían códigos.'}}};
  return createApi({store,auth,persistDays:false,trendScope:'preview',playedDays:async()=>400,log:(...text)=>console.error('API:',...text)});
}

const root=fs.mkdtempSync(path.join(os.tmpdir(),'faraday-comunidad-demo-')),dist=fileURLToPath(new URL('../dist',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.woff2':'font/woff2'};
const base=Number(process.env.PORT||4650),host=process.env.HOST||'127.0.0.1';
for(const [index,on] of [true,false].entries()){
  const api=await world(root,on);
  // El mismo servidor que preview-server.mjs: la API y los archivos de dist/.
  http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,`http://${req.headers.host||'localhost'}`);
      if(url.pathname==='/daily-content.js'||url.pathname.startsWith('/api/')){
        let body;
        if(req.method!=='GET'&&req.method!=='HEAD'){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>65536){res.writeHead(413);res.end();return}chunks.push(chunk)}body=Buffer.concat(chunks)}
        const response=await api.handle(new Request(url,{method:req.method,headers:Object.entries(req.headers).filter(([,value])=>typeof value==='string'),body}));
        const headers=Object.fromEntries([...response.headers].filter(([name])=>name!=='set-cookie')),cookies=response.headers.getSetCookie();if(cookies.length)headers['Set-Cookie']=cookies;
        res.writeHead(response.status,headers);res.end(Buffer.from(await response.arrayBuffer()));return;
      }
      const target=path.resolve(dist,`.${decodeURIComponent(url.pathname)}`),file=target===dist?path.join(dist,'index.html'):target;
      if(!file.startsWith(dist+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end('No encontrado');return}
      res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});fs.createReadStream(file).pipe(res);
    }catch(error){console.error(error);if(!res.headersSent){res.writeHead(500);res.end()}}
  }).listen(base+index,host,()=>console.log(`Comunidad ${on?'en marcha':'en pausa'}: http://localhost:${base+index}`));
}
console.log(`El reto de hoy (${today}) es de la comunidad en los dos. Datos en ${root}.`);
