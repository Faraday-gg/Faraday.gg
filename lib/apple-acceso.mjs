// «Iniciar sesión con Apple»: lo que Supabase no hace. Sin dependencias.
// Supabase comprueba quién entra (lib/auth.mjs). Aquí se canjea el código de la app por la ficha de Apple (refresh_token), se
// guarda cifrada con la cuenta y se revoca al borrarla, como pide la norma 5.1.1(v) del App Store.
// Variables de entorno: APPLE_SIGNIN_KEY (texto del .p8), APPLE_SIGNIN_KEY_ID y APPLE_SIGNIN_TEAM_ID; opcionales APPLE_SIGNIN_APP
// y APPLE_SIGNIN_WEB. Sin las tres primeras está apagado y nada cambia. En el registro nunca sale ningún valor.
// Apple: https://developer.apple.com/documentation/signinwithapplerestapi
import {createCipheriv,createDecipheriv,createPrivateKey,hkdfSync,randomBytes,sign} from 'node:crypto';

const APPLE='https://appleid.apple.com',WAIT_MS=5000,SECRET_SECONDS=300;
// La ficha viaja cifrada en la cookie de sesión (app_metadata va en el JWT), que no puede pasar de unos 4 KB: una más larga no se guarda.
export const MAX_FICHA=512;
const b64=data=>Buffer.from(data).toString('base64url'),ID=/^[A-Z0-9]{10}$/,CLIENT=/^[A-Za-z0-9.-]{3,100}$/;

// secreto = la clave secreta de Supabase: de ella sale la que cifra. Si se cambia, las fichas de antes dejan de poder leerse.
export function createAppleAccess({clave,kid,equipo,app='gg.faraday.app',web='gg.faraday.web',secreto,fetch:request=globalThis.fetch,now=Date.now,log=console.error}={}){
  if(!clave&&!kid&&!equipo)return null; // Sin configurar no hay nada que avisar.
  const missing=[['APPLE_SIGNIN_KEY',clave],['APPLE_SIGNIN_KEY_ID',kid],['APPLE_SIGNIN_TEAM_ID',equipo],['SUPABASE_SECRET_KEY',secreto]].filter(([,value])=>!value).map(([name])=>name);
  if(missing.length){log('Acceso con Apple apagado: falta '+missing.join(', '));return null}
  const wrong=[['APPLE_SIGNIN_KEY_ID',ID.test(kid)],['APPLE_SIGNIN_TEAM_ID',ID.test(equipo)],['APPLE_SIGNIN_APP',CLIENT.test(app)],['APPLE_SIGNIN_WEB',CLIENT.test(web)&&web!==app]].filter(([,ok])=>!ok).map(([name])=>name);
  if(wrong.length){log('Acceso con Apple apagado: no vale '+wrong.join(', '));return null}
  let key;
  try{key=createPrivateKey(clave.replaceAll('\\n','\n'));if(key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('curva')}
  catch{log('Acceso con Apple apagado: la clave .p8 no se puede leer');return null} // Sin el detalle de OpenSSL: podría llevar trozos.
  const cipherKey=Buffer.from(hkdfSync('sha256',secreto,'','faraday:ficha-de-apple',32)),aad=id=>Buffer.from('faraday:apple:'+id);

  // El client_secret de Apple: un JWT ES256 firmado al momento, que solo dura cinco minutos.
  function firmar(cliente){
    const iat=Math.floor(now()/1000),base=b64(JSON.stringify({alg:'ES256',kid}))+'.'+b64(JSON.stringify({iss:equipo,iat,exp:iat+SECRET_SECONDS,aud:APPLE,sub:cliente}));
    return base+'.'+b64(sign('sha256',Buffer.from(base),{key,dsaEncoding:'ieee-p1363'}));
  }
  // Lanza un error que se puede apuntar tal cual: solo lleva el estado y el código de error de Apple, nunca lo que se ha mandado.
  async function call(route,cliente,fields){
    let response,text;
    try{
      response=await request(APPLE+route,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},signal:AbortSignal.timeout(WAIT_MS),
        body:new URLSearchParams({client_id:cliente,client_secret:firmar(cliente),...fields}).toString()});
      text=await response.text();
    }catch(error){throw Error(error?.name==='TimeoutError'?'Apple no ha contestado a tiempo':'sin conexión con Apple')}
    let data=null;try{data=text?JSON.parse(text):null}catch{}
    if(!response.ok)throw Error(`Apple ${response.status}${/^[a-z_]{1,40}$/.test(data?.error||'')?' '+data.error:''}`);
    return data;
  }
  return {
    app,web,firmar,
    // Código de la app (vale 5 minutos y una vez) → ficha. La hoja del iPhone no usa redirect_uri, así que aquí tampoco va.
    // sub = quien ha entrado: con el código de otra persona, su ficha acabaría en esta cuenta y al borrarla se le retiraría a ella.
    // El id_token llega directo de Apple, así que no hace falta comprobar su firma.
    async canjear(code,sub){
      const data=await call('/auth/token',app,{grant_type:'authorization_code',code});
      if(typeof data?.refresh_token!=='string'||!data.refresh_token)throw Error('Apple no ha dado la ficha');
      let owner=null;try{owner=JSON.parse(Buffer.from(data.id_token.split('.')[1],'base64url').toString('utf8')).sub}catch{}
      if(!sub||owner!==sub)throw Error('el código es de otra persona');
      return data.refresh_token;
    },
    // Apple responde 200 también si la ficha ya no valía.
    async revocar({ficha,cliente}){await call('/auth/revoke',cliente,{token:ficha,token_type_hint:'refresh_token'})},
    // Cifra la ficha con su client_id: sin la pareja correcta Apple no la revoca. El usuario va como dato autenticado, así que lo
    // guardado en una cuenta no se puede leer desde otra. null = no se puede guardar.
    guardar({ficha,cliente},id){
      if(typeof ficha!=='string'||!ficha||ficha.length>MAX_FICHA||!id)return null;
      const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',cipherKey,iv).setAAD(aad(id));
      const body=Buffer.concat([cipher.update(cliente+'\n'+ficha,'utf8'),cipher.final()]);
      return b64(Buffer.concat([iv,cipher.getAuthTag(),body]));
    },
    // {ficha, cliente}, o null si está manipulado, es de otra cuenta o se cifró con otra clave.
    leer(text,id){
      try{
        const all=Buffer.from(text,'base64url'),open=createDecipheriv('aes-256-gcm',cipherKey,all.subarray(0,12),{authTagLength:16}).setAAD(aad(id)).setAuthTag(all.subarray(12,28));
        const plain=Buffer.concat([open.update(all.subarray(28)),open.final()]).toString('utf8'),cut=plain.indexOf('\n');
        return cut>0?{cliente:plain.slice(0,cut),ficha:plain.slice(cut+1)}:null;
      }catch{return null}
    }
  };
}
export const appleAccessFromEnv=(env=process.env,options={})=>createAppleAccess({...options,secreto:env.SUPABASE_SECRET_KEY,
  clave:env.APPLE_SIGNIN_KEY?.trim(),kid:env.APPLE_SIGNIN_KEY_ID?.trim(),equipo:env.APPLE_SIGNIN_TEAM_ID?.trim(),
  app:env.APPLE_SIGNIN_APP?.trim()||undefined,web:env.APPLE_SIGNIN_WEB?.trim()||undefined});
