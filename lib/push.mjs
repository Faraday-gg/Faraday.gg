// Envío de avisos push, sin dependencias: Web Push (RFC 8030, 8188, 8291 y 8292) y APNs de Apple (HTTP/2 y token .p8).
// Aquí solo se firma, se cifra y se manda. A quién, cuándo y cuántas veces lo decide lib/avisos.mjs. Las claves van solo en
// variables de entorno (docs/avisos.md). Sin ellas createPush devuelve null y no hay avisos.
import {createCipheriv,createECDH,createHash,createPrivateKey,hkdfSync,randomBytes,sign} from 'node:crypto';
import http2 from 'node:http2';

const b64=data=>Buffer.from(data).toString('base64url'),raw=text=>Buffer.from(text,'base64url');
// `ieee-p1363` da la firma de 64 bytes que pide un JWT ES256; sin eso Node firma en DER y la rechazan.
function jwt(header,data,key){
  const base=`${b64(JSON.stringify(header))}.${b64(JSON.stringify(data))}`;
  return `${base}.${b64(sign('sha256',Buffer.from(base),{key,dsaEncoding:'ieee-p1363'}))}`;
}

// ---------- Web ----------
// La dirección la manda el navegador del jugador: solo valen los servicios de push conocidos, para que nadie use este
// servidor contra otros. Chrome, Edge y Android (Google), Firefox (Mozilla), Safari (Apple) y Edge en Windows (Microsoft).
const HOSTS=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'];
export function pushEndpoint(value){
  if(typeof value!=='string'||value.length>1024)return null;
  let url;try{url=new URL(value)}catch{return null}
  if(url.protocol!=='https:'||url.port||url.username||url.password||url.hash)return null;
  return HOSTS.includes(url.hostname)||/^[a-z0-9-]+\.notify\.windows\.com$/.test(url.hostname)?url.href:null;
}
const point=value=>typeof value==='string'&&/^[\w-]{87}=?$/.test(value)&&raw(value).length===65&&raw(value)[0]===4;
// Lo que manda el navegador (o la app) al apuntarse, comprobado. null = no vale.
export function readDevice(data){
  if(data?.tipo==='ios')return typeof data.destino==='string'&&/^[a-f0-9]{64,200}$/i.test(data.destino)?{tipo:'ios',destino:data.destino.toLowerCase(),p256dh:null,auth:null}:null;
  if(data?.tipo!=='web')return null;
  const destino=pushEndpoint(data.destino);
  if(!destino||!point(data.p256dh)||typeof data.auth!=='string'||!/^[\w-]{22}(==)?$/.test(data.auth))return null;
  // Un punto que no está en la curva haría fallar el cifrado en cada envío: se mira ahora.
  try{const own=createECDH('prime256v1');own.generateKeys();own.computeSecret(raw(data.p256dh))}catch{return null}
  return {tipo:'web',destino,p256dh:data.p256dh.replace(/=+$/,''),auth:data.auth.replace(/=+$/,'')};
}
export const deviceId=({tipo,destino})=>createHash('sha256').update(tipo+':'+destino).digest('hex');

// Cuerpo aes128gcm. salt y privada solo se fijan en las pruebas, con el ejemplo del RFC 8291.
export function encrypt(text,{p256dh,auth},{salt=randomBytes(16),privada}={}){
  const own=createECDH('prime256v1');if(privada)own.setPrivateKey(privada);else own.generateKeys();
  const theirs=raw(p256dh),mine=own.getPublicKey(),hkdf=(key,salt,info,size)=>Buffer.from(hkdfSync('sha256',key,salt,info,size));
  const ikm=hkdf(own.computeSecret(theirs),raw(auth),Buffer.concat([Buffer.from('WebPush: info\0'),theirs,mine]),32);
  const cipher=createCipheriv('aes-128-gcm',hkdf(ikm,salt,'Content-Encoding: aes128gcm\0',16),hkdf(ikm,salt,'Content-Encoding: nonce\0',12));
  const size=Buffer.alloc(4);size.writeUInt32BE(4096);
  return Buffer.concat([salt,size,Buffer.from([mine.length]),mine,cipher.update(Buffer.from(text)),cipher.update(Buffer.from([2])),cipher.final(),cipher.getAuthTag()]);
}
function vapidKey(publica,privada){
  const own=createECDH('prime256v1');own.setPrivateKey(raw(privada));
  if(!own.getPublicKey().equals(raw(publica)))throw Error('la clave pública y la privada no son pareja');
  const p=raw(publica);return createPrivateKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:b64(p.subarray(1,33)),y:b64(p.subarray(33)),d:b64(raw(privada))}});
}

// ---------- Los dos juntos ----------
// vapid = {publica, privada, contacto} · apns = {clave (texto del .p8), kid, equipo, tema, host}. Una clave mal puesta apaga solo lo suyo.
// send(aparatos, aviso) → un resultado por aparato: 'ok', 'muerto' (hay que borrarlo) o 'fallo'.
//   aviso = {titulo, texto, idioma, tarde: {titulo, texto} (solo un reto, para la web), tipo, url, grupo, urgente, caduca(aparato) → ms}
const APPLE='https://api.push.apple.com',TOKEN_MS=30*60000,WAIT_MS=5000;
export function createPush({vapid,apns,fetch:request=globalThis.fetch,now=Date.now,log=console.error}={}){
  let web=null,ios=null;
  if(vapid?.publica&&vapid.privada){
    try{if(!/^(mailto:|https:)/.test(vapid.contacto||''))throw Error('falta el contacto (mailto: o https:)');web={publica:vapid.publica,contacto:vapid.contacto,key:vapidKey(vapid.publica,vapid.privada)}}
    catch(error){log('Avisos web apagados, claves VAPID:',error.message)}
  }
  if(apns?.clave&&apns.kid&&apns.equipo){
    try{ios={kid:apns.kid,equipo:apns.equipo,tema:apns.tema||'gg.faraday.app',host:apns.host||APPLE,key:createPrivateKey(apns.clave.replaceAll('\\n','\n'))}}
    catch{log('Avisos de iPhone apagados: la clave .p8 no se puede leer')} // El detalle de OpenSSL no hace falta y podría llevar trozos.
  }
  if(!web&&!ios)return null;

  // Un token por origen, válido 12 horas y reutilizado durante una.
  const signed=new Map();
  function vapidHeader(origin){
    const time=now(),hit=signed.get(origin);if(hit&&time-hit.at<3600000&&time>=hit.at)return hit.value;
    const value=`vapid t=${jwt({typ:'JWT',alg:'ES256'},{aud:origin,exp:Math.floor(time/1000)+12*3600,sub:web.contacto},web.key)}, k=${web.publica}`;
    if(signed.size>50)signed.clear();
    signed.set(origin,{at:time,value});return value;
  }
  // Apple rechaza a quien cambia de token a menudo, y Vercel tiene varias copias del servidor a la vez. Por eso la hora del token
  // va en tramos de 30 minutos: todas las copias firman con la misma.
  let apple=null;
  function appleToken(){
    const at=Math.floor(now()/TOKEN_MS)*TOKEN_MS;
    if(apple?.at!==at)apple={at,value:jwt({alg:'ES256',kid:ios.kid},{iss:ios.equipo,iat:at/1000},ios.key)};
    return apple.value;
  }

  async function sendWeb(device,notice){
    const url=pushEndpoint(device.destino);if(!url)return 'muerto';
    const ttl=Math.floor((notice.caduca(device)-now())/1000);if(ttl<=0)return 'fallo';
    const body=encrypt(JSON.stringify({titulo:notice.titulo,texto:notice.texto,idioma:notice.idioma,tarde:notice.tarde,tipo:notice.tipo,url:notice.url,caduca:notice.caduca(device)}),device);
    const response=await request(url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(WAIT_MS),body,
      headers:{Authorization:vapidHeader(new URL(url).origin),'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:String(ttl),Urgency:notice.urgente?'high':'normal',Topic:notice.tipo}});
    await response.body?.cancel().catch(()=>{});
    if(response.status===404||response.status===410)return 'muerto';
    if(!response.ok)log('Avisos web:',new URL(url).host,response.status);
    return response.ok?'ok':'fallo';
  }
  function sendApple(session,device,notice){
    const until=notice.caduca(device);if(until<=now())return 'fallo';
    const body=JSON.stringify({aps:{alert:{title:notice.titulo,body:notice.texto},sound:'default','thread-id':notice.grupo,'interruption-level':'active'},tipo:notice.tipo,url:notice.url});
    return new Promise(done=>{
      const stream=session.request({':method':'POST',':path':'/3/device/'+device.destino,authorization:'bearer '+appleToken(),'apns-topic':ios.tema,'apns-push-type':'alert',
        'apns-priority':'10','apns-expiration':String(Math.floor(until/1000)),'apns-collapse-id':notice.tipo,'content-type':'application/json'});
      let status=0,text='';
      stream.setTimeout(WAIT_MS,()=>stream.close(http2.constants.NGHTTP2_CANCEL));stream.setEncoding('utf8');
      stream.on('response',headers=>{status=headers[':status']}).on('data',part=>{if(text.length<500)text+=part}).on('error',()=>{});
      stream.on('close',()=>{
        if(status===200)return done('ok');
        if(status===404||status===410)return done('muerto');
        // BadDeviceToken no borra: también sale si la clave es del entorno de pruebas, y se irían todos de golpe.
        let reason='';try{reason=JSON.parse(text).reason}catch{}
        log('Avisos de iPhone:',status||'sin respuesta',reason);
        // ExpiredProviderToken: se firma otro en el siguiente envío.
        if(status===403)apple=null;
        done('fallo');
      });
      stream.end(body);
    });
  }
  return {
    web:web?.publica||null,ios:!!ios,
    async send(devices,notice){
      const phones=devices.some(one=>one.tipo==='ios')&&ios;let session=null;
      if(phones){session=http2.connect(ios.host);session.on('error',error=>log('Avisos de iPhone, conexión:',error?.code||error?.message));session.setTimeout(WAIT_MS,()=>session.destroy())}
      try{
        return await Promise.all(devices.map(async device=>{
          try{return device.tipo==='ios'?session?await sendApple(session,device,notice):'fallo':web?await sendWeb(device,notice):'fallo'}
          catch(error){log('Avisos, envío:',error?.name||'error');return 'fallo'} // Sin el detalle: llevaría la dirección del aparato.
        }));
      }finally{session?.close()}
    }
  };
}
// Las variables de Vercel (docs/avisos.md).
export const pushFromEnv=(env,options={})=>createPush({...options,
  vapid:{publica:env.PUSH_VAPID_PUBLIC_KEY?.trim(),privada:env.PUSH_VAPID_PRIVATE_KEY?.trim(),contacto:env.PUSH_VAPID_SUBJECT?.trim()},
  apns:{clave:env.APNS_KEY?.trim(),kid:env.APNS_KEY_ID?.trim(),equipo:env.APNS_TEAM_ID?.trim(),tema:env.APNS_TOPIC?.trim(),host:env.APNS_SANDBOX==='1'?'https://api.sandbox.push.apple.com':undefined}});
