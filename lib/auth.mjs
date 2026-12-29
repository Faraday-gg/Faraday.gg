// Inicio de sesión opcional con Supabase Auth, hecho desde el servidor (decisión 0018).
// El navegador nunca habla con Supabase: la API llama a la API REST de Auth (/auth/v1) con la clave
// secreta y guarda la sesión en cookies HttpOnly. Sin SDK ni dependencias.
//
// - Correo: Supabase envía un código de un solo uso (/otp) que el jugador escribe en la app (/verify).
// - Google, Apple, Discord y Twitch: OAuth con PKCE. /api/auth/<proveedor> redirige a Supabase, que vuelve a /api/auth/callback.
//
// La cuenta guarda en app_metadata.jugador el identificador del jugador (el UUID anónimo de siempre).
// Así las respuestas siguen en answers con el mismo player_hash y el progreso se recupera en cualquier dispositivo.
import {createHash,createHmac,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';

// Proveedores OAuth que la app sabe usar. Cada uno solo aparece si está activado en Supabase.
export const OAUTH_PROVIDERS=['google','apple','discord','twitch'];
export const SESSION_COOKIE='faraday_sesion',REFRESH_COOKIE='faraday_refresco',VERIFIER_COOKIE='faraday_pkce';
const REFRESH_MAX_AGE=60*60*24*60,PLAYER=/^[a-f0-9-]{36}$/i,EMAIL=/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

const base64url=buffer=>buffer.toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export function cookie(request,name,value,maxAge){
  const secure=new URL(request.url).protocol==='https:'||request.headers.get('x-forwarded-proto')==='https';
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure?'; Secure':''}`;
}
// Comparación en tiempo constante: se comparan las huellas, que miden siempre lo mismo.
const huella=text=>createHash('sha256').update(text).digest(),same=(a,b)=>timingSafeEqual(huella(a),huella(b));
// Cuenta de revisión: fallos seguidos que se admiten en cada instancia y cuánto se tarda en volver a admitirlos.
export const REVIEW={tries:10,windowMs:15*60000};
// Huella de un correo, para que borrar la cuenta no quite una sanción (lib/moderacion.mjs). Los alias del mismo buzón dan la misma:
// sin lo que va tras «+» y, en Gmail, sin puntos.
export function plainEmail(email){
  const text=String(email??'').trim().toLowerCase(),at=text.lastIndexOf('@');if(at<1||!text.slice(at+1))return null;
  const full=text.slice(0,at),domain=text.slice(at+1),gmail=domain==='gmail.com'||domain==='googlemail.com',name=full.split('+')[0];
  return ((gmail?name.replaceAll('.',''):name)||full)+'@'+(gmail?'gmail.com':domain);
}
// En app_metadata: al crear la cuenta no se pudo mirar si había una sanción. Se mira en la siguiente entrada.
const PENDING='sancion_sin_mirar';
// Supabase Auth no contesta (red, 429, 5xx): no se sabe si la sesión vale, así que ni se cierra ni se toca nada. lib/api.mjs responde 503.
export class AuthDown extends Error{}
export const clearCookies=request=>[SESSION_COOKIE,REFRESH_COOKIE].map(name=>cookie(request,name,'',0));

export function createAuth({url,key,review,fetch:request=globalThis.fetch,log=console.error,now=Date.now}){
  if(!url||!key)return null;
  const site=url.replace(/\/+$/,''),root=site+'/auth/v1';
  async function call(path,{method='GET',body,token,admin,base=root}={}){
    const headers={apikey:key};
    if(body)headers['Content-Type']='application/json';
    if(token||admin)headers.Authorization='Bearer '+(token||key);
    const response=await request(base+path,{method,headers,body:body&&JSON.stringify(body),signal:AbortSignal.timeout(8000)});
    const text=await response.text();let data=null;try{data=text?JSON.parse(text):null}catch{}
    return {ok:response.ok,status:response.status,data};
  }
  // Proveedores activos en Supabase. Se guarda un minuto para no preguntarlo en cada visita.
  let settings,settingsAt=0;
  async function providers(){
    if(Date.now()-settingsAt>60000){
      const r=await call('/settings').catch(()=>null);
      if(r?.ok){settings=r.data;settingsAt=Date.now()}
    }
    const external=settings?.external||{};
    return {email:external.email!==false,...Object.fromEntries(OAUTH_PROVIDERS.map(name=>[name,external[name]===true]))};
  }
  // Cuenta de revisión de App Store (review = {email, code, password}): quien revisa no puede leer un correo, así que entra
  // con un código fijo de 8 a 10 cifras. Si falta algo está apagada, y ese correo funciona como cualquier otro.
  const demo=Object.fromEntries(['email','code','password'].map(one=>[one,String(review?.[one]??'').trim()]));demo.email=demo.email.toLowerCase();
  const reviewing=EMAIL.test(demo.email)&&/^\d{8,10}$/.test(demo.code)&&demo.password.length>=12;
  if(!reviewing&&(demo.email||demo.code||demo.password))log('Cuenta de revisión apagada: hacen falta el correo, un código de 8 a 10 cifras y una contraseña de 12 caracteres o más');
  const reviewer=email=>reviewing&&same(email.trim().toLowerCase(),demo.email);
  let misses=[];
  async function reviewLogin(code){
    misses=misses.filter(at=>at>now()-REVIEW.windowMs);
    if(misses.length>=REVIEW.tries)return {status:429,error:'Demasiados intentos. Espera 15 minutos y vuelve a probar.'};
    if(!same(code,demo.code)){misses.push(now());return {status:401,error:'El código no es correcto o ha caducado'}}
    misses=[];
    const enter=()=>call('/token?grant_type=password',{method:'POST',body:{email:demo.email,password:demo.password}});
    let r=await enter();
    // Quien revisa también prueba a borrar la cuenta: si no existe, se crea aquí con la misma contraseña.
    if(r.status===400&&(await call('/admin/users',{method:'POST',admin:true,body:{email:demo.email,password:demo.password,email_confirm:true}})).ok)r=await enter();
    if(r.ok&&r.data?.access_token)return {status:200,session:r.data};
    log('Auth cuenta de revisión:',r.status,r.data?.msg||r.data?.error_description||'');
    return {status:502,error:'No hemos podido iniciar sesión. Inténtalo más tarde.'};
  }
  const markKey=createHmac('sha256',key).update('faraday:huella-de-sancion').digest();
  const account=user=>({id:user.id,pending:user.app_metadata?.[PENDING]===true,meta:user.app_metadata||{},email:user.email||null,name:user.user_metadata?.full_name||user.user_metadata?.name||user.user_metadata?.custom_claims?.global_name||user.user_metadata?.nickname||null,provider:user.app_metadata?.provider||'email',player:PLAYER.test(user.app_metadata?.jugador||'')?user.app_metadata.jugador.toLowerCase():null});
  // ¿Es ese jugador de otra cuenta? Lo dice la base de datos (función player_taken, migración 20261230110000_borrar_cuenta).
  // Mientras no esté aplicada se responde que no, y todo sigue como antes.
  const taken=async(player,id)=>await owned(player,id)===true;
  // Lo mismo sin descontar ninguna cuenta: true, false o null (no se sabe, porque falta la migración).
  async function owned(player,id='00000000-0000-0000-0000-000000000000'){
    const r=await call('/rest/v1/rpc/player_taken',{method:'POST',base:site,body:{p_player:player,p_except:id}});
    if(r.ok)return r.data===true;
    if(r.status===404)return null;
    log('Auth jugador de otra cuenta:',r.status,r.data?.message||'');throw Error('No se pudo comprobar el jugador');
  }
  const sessionCookies=(req,session)=>[cookie(req,SESSION_COOKIE,session.access_token,Math.max(60,Number(session.expires_in)||3600)),cookie(req,REFRESH_COOKIE,session.refresh_token,REFRESH_MAX_AGE)];

  return {
    providers,
    // Pide a Supabase que envíe el código al correo. Crea la cuenta si no existe.
    async sendCode(email){
      if(typeof email!=='string'||!EMAIL.test(email.trim()))return {status:400,error:'Escribe un correo válido'};
      if(reviewer(email))return {status:200,digits:demo.code.length}; // La pantalla envía el código al llegar a esas cifras.
      const r=await call('/otp',{method:'POST',body:{email:email.trim().toLowerCase(),create_user:true}});
      if(r.ok)return {status:200};
      if(r.status===429)return {status:429,error:'Has pedido demasiados códigos. Espera un poco y vuelve a intentarlo.'};
      log('Auth /otp:',r.status,r.data?.msg||r.data?.error_description||'');
      return {status:502,error:'No hemos podido enviar el código. Inténtalo más tarde.'};
    },
    async verifyCode(email,code){
      if(typeof email!=='string'||!EMAIL.test(email.trim())||typeof code!=='string'||!/^\d{6,10}$/.test(code.trim()))return {status:400,error:'Escribe el código que te hemos enviado'};
      if(reviewer(email))return await reviewLogin(code.trim());
      const r=await call('/verify',{method:'POST',body:{type:'email',email:email.trim().toLowerCase(),token:code.trim()}});
      if(r.ok&&r.data?.access_token)return {status:200,session:r.data};
      if(r.ok||r.status===429||r.status>=500)return {status:503,error:'No hemos podido comprobar el código. Espera un momento y vuelve a intentarlo.'};
      return {status:401,error:'El código no es correcto o ha caducado'};
    },
    // OAuth con PKCE: el verificador va en una cookie HttpOnly de 10 minutos.
    oauthStart(provider,req,origin){
      if(!OAUTH_PROVIDERS.includes(provider))throw Error('Proveedor no admitido');
      const verifier=base64url(randomBytes(48)),challenge=base64url(createHash('sha256').update(verifier).digest());
      const params=new URLSearchParams({provider,redirect_to:origin+'/api/auth/callback',code_challenge:challenge,code_challenge_method:'s256'});
      return {location:`${root}/authorize?${params}`,cookie:cookie(req,VERIFIER_COOKIE,verifier,600)};
    },
    async exchange(code,verifier){
      if(typeof code!=='string'||!code||typeof verifier!=='string'||!verifier)return null;
      const r=await call('/token?grant_type=pkce',{method:'POST',body:{auth_code:code,code_verifier:verifier}});
      return r.ok&&r.data?.access_token?r.data:null;
    },
    // Sesión de la petición: valida el token y, si caducó, lo renueva con el de refresco.
    // Devuelve {account, cookies} (cookies nuevas si se renovó; las de borrado si ya no vale) o null si no hay sesión.
    // Solo la cierra un rechazo de verdad (400, 401 o 403). Con cualquier otro fallo lanza AuthDown y la sesión sigue como estaba.
    async current(req,read){
      const access=read(req,SESSION_COOKIE),refresh=read(req,REFRESH_COOKIE);
      if(!access&&!refresh)return null;
      const ask=async(path,options)=>{
        const r=await call(path,options).catch(error=>{throw new AuthDown(error?.message||'sin red')});
        if(!r.ok&&![400,401,403].includes(r.status))throw new AuthDown(`${path} ${r.status}`);
        return r;
      };
      if(access){const r=await ask('/user',{token:access});if(r.ok){if(!r.data?.id)throw new AuthDown('/user ilegible');return {account:account(r.data),cookies:[]}}}
      if(refresh){
        const r=await ask('/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:refresh}});
        if(r.ok){if(!r.data?.user)throw new AuthDown('/token ilegible');return {account:account(r.data.user),cookies:sessionCookies(req,r.data)}}
      }
      return {account:null,cookies:clearCookies(req)};
    },
    sessionCookies,
    account,
    // HMAC del correo con una clave derivada de la de Supabase, o null si no hay correo. Si se cambia esa clave, las huellas de antes dejan de valer.
    mark(email){const plain=plainEmail(email);return plain&&createHmac('sha256',markKey).update(plain).digest('hex')},
    taken,
    owned,
    // Enlaza la cuenta con un jugador. Solo la primera vez: después la cuenta conserva el suyo.
    // Si ese jugador ya es de otra cuenta (alguien entra con un correo nuevo donde se acabó la sesión de otro), empieza con uno propio.
    // Recibe una cuenta (de account() o current()) y devuelve la cuenta ya enlazada.
    // inherit(correo, jugador) le pone la sanción que tuviera una cuenta borrada con ese correo; false = no se ha podido mirar. Va
    // antes de enlazar: si se entra dos veces a la vez, gane el jugador que gane, ya la lleva.
    async link(current,player,inherit=async()=>true){
      const save=meta=>call('/admin/users/'+encodeURIComponent(current.id),{method:'PUT',admin:true,body:{app_metadata:meta}});
      if(current.player&&current.pending&&await inherit(current.email,current.player)){
        const meta={...current.meta,[PENDING]:null},r=await save(meta).catch(()=>null);
        return r?.ok?{...current,meta,pending:false}:current; // Si no se apunta, se vuelve a mirar: no hace daño.
      }
      if(current.player||!PLAYER.test(player||''))return current;
      const own=await taken(player,current.id)?randomUUID():player.toLowerCase(),seen=await inherit(current.email,own);
      const meta={...current.meta,jugador:own,...(seen?{}:{[PENDING]:true})};
      const r=await save(meta);
      if(!r.ok){log('Auth enlazar jugador:',r.status,r.data?.msg||'');throw Error('No se pudo enlazar la cuenta')}
      return {...current,meta,player:meta.jugador};
    },
    // Borra la cuenta para siempre (lib/borrado.mjs). Si ya no existe, también vale.
    async remove(id){
      const r=await call('/admin/users/'+encodeURIComponent(id),{method:'DELETE',admin:true});
      if(!r.ok&&r.status!==404){log('Auth borrar cuenta:',r.status,r.data?.msg||'');throw Error('No se pudo borrar la cuenta')}
    },
    async logout(req,read){
      const access=read(req,SESSION_COOKIE);
      if(access)await call('/logout?scope=local',{method:'POST',token:access}).catch(()=>{});
    }
  };
}
