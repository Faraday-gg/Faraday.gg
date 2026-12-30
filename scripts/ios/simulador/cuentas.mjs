// La API y la web de siempre, con un inicio de sesión de mentira: cualquier correo con forma de correo y el código 000000. Lo único
// falso es Supabase Auth, que se contesta aquí: no se manda ningún correo ni se sale a internet. Cada correo es una cuenta,
// y se guardan en <datos>/cuentas.json para que la sesión siga al volver a arrancar.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createApi} from '../../../lib/api.mjs';
import {createAuth} from '../../../lib/auth.mjs';
import {fileStore} from '../../../lib/stores.mjs';
import {rellenarLegales} from '../../../lib/titular.mjs';
import {bloques} from '../../../lib/stripe.mjs';

export const CÓDIGO='000000';
const TIPOS={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2'};
// Los topes de tamaño son los de preview-server.mjs.
const TOPES={'/api/progreso':65536,'/api/duelo':16384,'/api/lobby':4096,'/api/apple':65536,'/api/auth/apple-app':8192};

// conApple: tiene encendido el acceso con Apple. La identidad la da apple.mjs y aquí solo se mira su valor de un solo uso.
export function supabaseFalso(archivo,conApple=false){
  let guardado={};try{guardado=JSON.parse(fs.readFileSync(archivo,'utf8'))}catch{}
  const usuarios=new Map(guardado.usuarios),fichas=new Map(guardado.fichas);
  const guardar=()=>{fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(archivo,JSON.stringify({usuarios:[...usuarios],fichas:[...fichas]},null,1))};
  const con=correo=>[...usuarios.values()].find(uno=>uno.email===correo),crear=correo=>{const id=randomUUID(),uno={id,email:correo,app_metadata:{provider:'email'},user_metadata:{}};usuarios.set(id,uno);return uno};
  const sesión=usuario=>{const ficha='ficha-'+randomUUID();fichas.set(ficha,usuario.id);return {access_token:ficha,refresh_token:'r-'+ficha,expires_in:86400,user:usuario}};
  async function pedir(url,{method='GET',headers={},body}={}){
    const {pathname,searchParams}=new URL(url),ruta=pathname.replace('/auth/v1',''),dato=body?JSON.parse(body):{},ficha=String(headers.Authorization||'').slice(7);
    const decir=(status,cuerpo={})=>{if(method!=='GET')guardar();return new Response(JSON.stringify(cuerpo),{status})};
    if(ruta==='/settings')return decir(200,{external:{email:true,...(conApple&&{apple:true})}});
    if(ruta==='/otp'){if(!con(dato.email))crear(dato.email);return decir(200)}
    if(ruta==='/verify'){const uno=con(dato.email);return uno&&dato.token===CÓDIGO?decir(200,sesión(uno)):decir(401)}
    if(ruta==='/user'){const uno=usuarios.get(fichas.get(ficha));return uno?decir(200,uno):decir(401)}
    if(ruta==='/token'&&searchParams.get('grant_type')==='refresh_token'){const uno=usuarios.get(fichas.get(String(dato.refresh_token).slice(2)));return uno?decir(200,sesión(uno)):decir(401)}
    if(conApple&&ruta==='/token'&&searchParams.get('grant_type')==='id_token'){
      const {nonce,email}=JSON.parse(Buffer.from(dato.id_token.split('.')[1],'base64url'));if(nonce!==createHash('sha256').update(dato.nonce).digest('hex'))return decir(400,{error_code:'bad_jwt'});
      const uno=con(email)||crear(email);uno.app_metadata.providers=[...new Set([...uno.app_metadata.providers||[],'apple'])];return decir(200,sesión(uno));
    }
    if(ruta==='/logout'){fichas.delete(ficha);return decir(200)}
    if(ruta==='/rest/v1/rpc/player_taken')return decir(200,[...usuarios.values()].some(uno=>uno.id!==dato.p_except&&uno.app_metadata.jugador===String(dato.p_player).toLowerCase()));
    const id=/^\/admin\/users\/(.+)$/.exec(ruta)?.[1],suyo=id&&usuarios.get(decodeURIComponent(id));
    if(id&&!suyo)return decir(404);
    if(id&&method==='PUT'){Object.assign(suyo.app_metadata,dato.app_metadata);return decir(200,suyo)}
    if(id&&method==='DELETE'){usuarios.delete(suyo.id);for(const [una,dueño] of fichas)if(dueño===suyo.id)fichas.delete(una);return decir(200)}
    return decir(404);
  }
  return {pedir,jugadorDe:ficha=>usuarios.get(fichas.get(ficha))?.app_metadata.jugador||null};
}

// stripe, titular, correo, venta, ahora y extra son de scripts/probar-cobro.mjs: el cobro, quien vende, su correo y si se vende, el reloj y sus páginas, extra(req,res,url), que devuelve true si
// ha respondido. El servidor lleva colgado su almacén.
// apple: la compra de Apple de mentira del simulador (--plus). Sin ella, Plus está apagado, como en la app publicada.
// acceso: lo mismo para «Iniciar sesión con Apple» (--apple).
export async function servirCuentas({raiz,datos,puerto,servidor='127.0.0.1',díasReales=false,apple=null,acceso=null,stripe=null,titular=null,correo=null,venta='',ahora,extra=null}){
  const dist=path.join(raiz,'dist'),supabase=supabaseFalso(path.join(datos,'cuentas.json'),!!acceso),almacén=fileStore(path.join(datos,'respuestas.json'));
  // playedDays: como quien lleva meses jugando, para no toparse con lo que pide días de juego. Con díasReales, los de verdad.
  const api=createApi({store:almacén,apple,stripe,titular,correo,venta,now:ahora,trendScope:'preview',playedDays:díasReales?null:async()=>200,auth:createAuth({url:'http://supabase.falso',key:'falsa',fetch:supabase.pedir,apple:acceso})});
  // Nivel 12 y 9.000 faradios para la cuenta de esa cookie, sin esperar a los topes diarios: para probar tienda, mercado y cofres.
  async function rico(galletas){
    const jugador=supabase.jugadorDe(/faraday_sesion=([^;]+)/.exec(galletas||'')?.[1]);if(!jugador)return [401,{error:'Entra antes con tu cuenta'}];
    const id=createHash('sha256').update(jugador).digest('hex'),antes=await almacén.community.progress(id);
    return [200,{coins:await almacén.community.saveProgress(id,{v:1,...antes?.state,xp:5500},9000,'prueba',1e6,1e6),xp:5500}];
  }
  const atiende=http.createServer(async(req,res)=>{
    const json=(status,dato)=>{res.writeHead(status,{'Content-Type':TIPOS['.json'],'Cache-Control':'no-store'});res.end(JSON.stringify(dato))};
    try{
      const url=new URL(req.url,`http://${req.headers.host||'localhost'}`);
      if(extra&&await extra(req,res,url))return;
      if(url.pathname==='/prueba/rico'){json(...await rico(req.headers.cookie));return}
      if(url.pathname==='/daily-content.js'||url.pathname==='/ads.txt'||url.pathname==='/api'||url.pathname.startsWith('/api/')){
        let body;
        if(!['GET','HEAD'].includes(req.method)){
          const trozos=[],tope=TOPES[url.pathname]||2048;let suma=0;
          for await(const uno of req){suma+=uno.length;if(suma>tope){json(413,{error:'Solicitud demasiado grande'});return}trozos.push(uno)}
          body=Buffer.concat(trozos);
        }
        const dicho=await api.handle(new Request(url,{method:req.method,headers:Object.entries(req.headers).filter(([,valor])=>typeof valor==='string'),body}));
        const cabeceras=Object.fromEntries([...dicho.headers].filter(([nombre])=>nombre!=='set-cookie')),galletas=dicho.headers.getSetCookie();if(galletas.length)cabeceras['Set-Cookie']=galletas;
        res.writeHead(dicho.status,cabeceras);res.end(Buffer.from(await dicho.arrayBuffer()));return;
      }
      const archivo=path.resolve(dist,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
      if(!archivo.startsWith(dist+path.sep)||!fs.existsSync(archivo)||!fs.statSync(archivo).isFile()){res.writeHead(404);res.end('No encontrado');return}
      res.writeHead(200,{'Content-Type':TIPOS[path.extname(archivo)]||'application/octet-stream','Cache-Control':'no-cache'});
      if(/^\/legal\/[^/]+\.html$/.test(url.pathname))res.end(rellenarLegales(fs.readFileSync(archivo,'utf8'),titular,bloques({venta,stripe,titular,correo})));else fs.createReadStream(archivo).pipe(res);
    }catch(error){console.error(error);if(!res.headersSent)json(500,{error:'No se pudo procesar la solicitud'})}
  });
  await new Promise((sí,no)=>{atiende.once('error',no);atiende.listen(puerto,servidor,sí)});
  return Object.assign(atiende,{almacén});
}
