// Plus comprado en la app de iPhone con la compra de Apple (StoreKit 2). Sin dependencias: comprueba a mano la firma de Apple
// con node:crypto. Quién tiene Plus sigue en `subscriptions` (lib/suscripcion.mjs), que es lo único que mira el juego; aquí
// se guarda además cada compra de Apple (tabla `apple_purchases`), para saber de qué cuenta es y no aplicar un aviso viejo.
//   createApple: la configuración y la comprobación de lo que firma Apple (transacciones y avisos).
//   createPurchases: lo que pide la app («apple-compra»), el aviso de Apple (/api/apple) y lo que se enseña en la app.
// Variables de entorno (docs/plus-iphone.md): APPLE_IAP=1 lo enciende todo; sin ella, nada de esto existe para la app.
import {X509Certificate,createHash,verify as checkSignature} from 'node:crypto';
import {BILLING} from './stripe.mjs';
import {de,marca,traducir} from './idioma.mjs';

const t=de('srv-apple-compras'),m=marca('srv-apple-compras');

// El paquete de la app y los dos planes, en el mismo grupo de suscripción. Tienen que llamarse igual en App Store Connect.
export const APPLE=Object.freeze({bundle:'gg.faraday.app',products:Object.freeze({month:'gg.faraday.app.plus.mensual',year:'gg.faraday.app.plus.anual'}),
  manage:'https://apps.apple.com/account/subscriptions'});
// Huella SHA-256 de «Apple Root CA - G3» (https://www.apple.com/certificateauthority/), la raíz de todo lo que firma la tienda.
export const APPLE_ROOTS=Object.freeze(['63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179']);
// Las marcas que Apple pone en sus certificados: la del que firma lo de la tienda y la de su autoridad intermedia.
const OID_STORE=Buffer.from('060a2a864886f76364060b01','hex'),OID_AUTHORITY=Buffer.from('060a2a864886f763640602'+'01','hex');
const MAX_JWS=64*1024,SKEW=5*60000,ENDED=new Set(['EXPIRED','GRACE_PERIOD_EXPIRED','REFUND','REVOKE']),RETURNED=new Set(['REFUND','REVOKE']);

// El identificador que viaja con la compra (appAccountToken): un UUID fijo de cada cuenta, que no dice nada de ella.
export function tokenOf(player){
  const hex=[...createHash('sha256').update('faraday:apple:'+player).digest('hex').slice(0,32)];
  hex[12]='4';hex[16]='89ab'[parseInt(hex[16],16)&3];
  const text=hex.join('');return [text.slice(0,8),text.slice(8,12),text.slice(12,16),text.slice(16,20),text.slice(20)].join('-');
}

// X509Certificate valida el DER, pero Node no expone las extensiones privadas. Recorremos solo los hijos directos
// del contenedor indicado. El identificador debe ser el primer campo de una Extension de TBSCertificate.extensions.
function* fields(der){
  for(let pos=0;pos<der.length;){
    const start=pos,tag=der[pos++];let size=der[pos++];
    if(size>=128){
      const bytes=size&127;if(!bytes||bytes>3)throw Error('Longitud DER');
      size=der.readUIntBE(pos,bytes);pos+=bytes;
    }
    if(!Number.isInteger(size)||pos+size>der.length)throw Error('Campo DER');
    yield {tag,value:der.subarray(pos,pos+size),raw:der.subarray(start,pos+size)};
    pos+=size;
  }
}
function hasExtension(cert,oid){
  const [outer]=fields(cert.raw),[tbs]=fields(outer.value);
  const extensions=[...fields(tbs.value)].find(field=>field.tag===0xa3);
  if(!extensions)return false;
  const [list]=fields(extensions.value);
  return list.tag===0x30&&[...fields(list.value)].some(ext=>ext.tag===0x30&&fields(ext.value).next().value.raw.equals(oid));
}

// Apple firma la transacción y los avisos con ES256. Comprobamos los certificados en la fecha de la firma.
export function verifyJws(jws,{roots=APPLE_ROOTS,now=Date.now()}={}){
  if(typeof jws!=='string'||jws.length>MAX_JWS)return null;
  const parts=jws.split('.');if(parts.length!==3)return null;
  try{
    const decoded=parts.map(part=>Buffer.from(part,'base64url'));
    if(decoded.some((bytes,i)=>bytes.toString('base64url')!==parts[i]))return null;
    const header=JSON.parse(decoded[0]),payload=JSON.parse(decoded[1]),signature=decoded[2];
    if(header?.alg!=='ES256'||header.crit!==undefined||!Array.isArray(header.x5c)||header.x5c.length!==3||!payload||typeof payload!=='object')return null;
    const [leaf,middle,root]=header.x5c.map(one=>new X509Certificate(Buffer.from(one,'base64'))),at=payload.signedDate;
    if([leaf,middle,root].some((cert,i)=>cert.raw.toString('base64')!==header.x5c[i]))return null;
    if(!Number.isSafeInteger(at)||at>now+SKEW)return null;
    if(!roots.includes(root.fingerprint256.replaceAll(':','').toLowerCase()))return null;
    for(const cert of [leaf,middle,root])if(!(Date.parse(cert.validFrom)<=at&&at<=Date.parse(cert.validTo)))return null;
    if(!middle.ca||!middle.checkIssued(root)||!middle.verify(root.publicKey)||!hasExtension(middle,OID_AUTHORITY))return null;
    if(leaf.ca||!leaf.checkIssued(middle)||!leaf.verify(middle.publicKey)||!hasExtension(leaf,OID_STORE))return null;
    if(leaf.publicKey.asymmetricKeyType!=='ec'||leaf.publicKey.asymmetricKeyDetails?.namedCurve!=='prime256v1')return null;
    if(signature.length!==64||!checkSignature('sha256',Buffer.from(parts[0]+'.'+parts[1]),{key:leaf.publicKey,dsaEncoding:'ieee-p1363'},signature))return null;
    return payload;
  }catch{return null}
}

// enabled = el interruptor (APPLE_IAP). environments = de qué entornos de Apple se aceptan compras: en producción solo
// «Production»; mientras Apple revisa la app hay que añadir «Sandbox», porque sus revisores compran ahí (docs/plus-iphone.md).
// appId = el número de la app en la tienda (opcional): si está, los avisos de producción tienen que traerlo.
export function createApple({enabled=false,bundle=APPLE.bundle,products=APPLE.products,environments=['Production'],appId='',roots=APPLE_ROOTS,now=Date.now}={}){
  return {enabled:!!enabled,bundle,products,environments,appId:String(appId||''),verify:jws=>verifyJws(jws,{roots,now:now()})};
}
// La configuración a partir de las variables de entorno.
export function appleFromEnv(env=process.env){
  const environments=String(env.APPLE_IAP_ENTORNOS||'Production').split(',').map(one=>one.trim()).filter(one=>one==='Production'||one==='Sandbox');
  const apple=createApple({enabled:env.APPLE_IAP==='1',environments:environments.length?environments:['Production'],appId:/^\d+$/.test(env.APPLE_APP_ID||'')?env.APPLE_APP_ID:''});
  // Vercel y sus previews comparten la base de producción. Solo la cuenta de revisión puede reclamar Sandbox.
  const reviewer=String(env.REVIEW_EMAIL||'').trim().toLowerCase();
  apple.allowSandbox=account=>!!reviewer&&account?.email?.trim().toLowerCase()===reviewer;
  return apple;
}

// Las compras de Apple del almacén en memoria (servidor local y pruebas): {identificador: {id, player, product, environment,
// until, signedAt, state, renews}}. id = la primera transacción de la suscripción (originalTransactionId), que no cambia al renovar.
export function memoryApple(data,{save}){
  // Como el disparador de PostgreSQL, guarda compra y suscripción en la misma escritura.
  function savePurchase(row,at){
    data.applePurchases??={};
    data.applePurchases[row.id]={...row};
    if(row.player){
      const sub=data.subscriptions[row.player];
      if(!sub||sub.source==='apple'||sub.until<=at){
        const best=Object.values(data.applePurchases).filter(one=>one.player===row.player).sort((a,b)=>b.until-a.until)[0];
        data.subscriptions[row.player]={until:best.until,source:'apple',ref:best.id,customer:sub?.customer||null};
      }
    }
    save();return true;
  }
  return {
    async subscriptionRef(player){return data.subscriptions[player]?.ref||null},
    async applePurchase(id){const row=data.applePurchases?.[id];return row?{...row}:null},
    async applePurchasesOf(player){return Object.values(data.applePurchases||{}).filter(one=>one.player===player).map(one=>({...one}))},
    async applePurchaseAdd(row,at=Date.now()){if(data.applePurchases?.[row.id])return false;return savePurchase(row,at)},
    async applePurchaseSet(row,{owner=row.player,version,at=Date.now()}={}){
      const old=data.applePurchases?.[row.id];
      if(!old||old.player!==owner||(version!=null?old.version!==version:old.signedAt>row.signedAt))return false;
      return savePurchase(row,at);
    }
  };
}

const MESSAGES={app:m('Esta compra no es de Faraday.'),producto:m('Esta compra no es de Faraday Plus.'),entorno:m('Esta compra es de un entorno de pruebas y aquí no vale.'),tipo:m('Esta compra no se puede usar aquí.')};

export function createPurchases({apple,community,now=Date.now,log=console.error}){
  const on=!!apple?.enabled,fail=(status,error,code)=>({status,body:{error,...(code?{code}:{})}});
  const off=()=>fail(503,t('Plus todavía no se puede comprar aquí.'),'cobro'),ignored={status:200,body:{received:true,ignored:true}};
  // Por qué no vale una transacción bien firmada, o null si vale: otra app, otro producto, otro entorno o algo que no es una suscripción propia.
  function misfit(tx){
    if(tx.bundleId!==apple.bundle)return 'app';
    if(!Object.values(apple.products).includes(tx.productId))return 'producto';
    if(!apple.environments.includes(tx.environment))return 'entorno';
    if(tx.type!=='Auto-Renewable Subscription'||tx.inAppOwnershipType!=='PURCHASED'||!/^\d{1,40}$/.test(String(tx.originalTransactionId??''))||!Number.isSafeInteger(tx.expiresDate)||!Number.isSafeInteger(tx.purchaseDate)||tx.isUpgraded===true)return 'tipo';
    return null;
  }
  // Hasta cuándo da Plus una transacción. renewal = lo que Apple dice de la renovación (solo en los avisos); type = el aviso.
  // Mientras Apple vaya a renovarla hay un margen tras la fecha, el mismo que con Stripe, para que un aviso que tarda no corte
  // el acceso. Una devolución o una caducidad lo quitan al momento.
  function evaluate(tx,renewal,type,previous){
    const at=now(),expires=Number(tx.expiresDate)||0;
    if(tx.revocationDate!=null)return {until:Math.min(Number(tx.revocationDate)||at,at),state:'devuelta',renews:false};
    if(ENDED.has(type))return {until:Math.min(expires,at),state:RETURNED.has(type)?'devuelta':'caducada',renews:false};
    const renews=renewal?renewal.autoRenewStatus===1:previous?.renews??true,grace=Number(renewal?.gracePeriodExpiresDate)||0;
    // Periodo de gracia: el cobro ha fallado y Apple lo sigue intentando; Plus se mantiene hasta que acabe.
    if(grace>at&&grace>expires)return {until:grace,state:'gracia',renews};
    if(expires>at)return {until:expires+(tx.environment==='Production'&&renews&&!renewal?.isInBillingRetryPeriod?BILLING.grace:0),state:'activa',renews};
    return {until:expires,state:'caducada',renews};
  }
  // La compra de Apple en vigor de una cuenta, o null.
  async function current(player){
    const best=(await community.applePurchasesOf(player)).reduce((top,one)=>one.until>(top?.until??0)?one:top,null);
    return best&&best.until>now()?best:null;
  }
  // La fila de la web o de un regalo no se pisa mientras vale. Al acabar, manda lo que siga pagado en Apple.
  async function subscriptionOf(player){
    const row=await community.subscriptionOf(player);
    if(!on||!row||row.source==='apple'||row.until>now())return row;
    const own=await current(player);
    return own?{until:own.until,source:'apple',customer:row.customer}:row;
  }
  async function planOf(player){
    const row=await subscriptionOf(player),active=!!row&&row.until>now();
    return {plus:active,until:active?row.until:null,source:active?row.source:null};
  }
  // Un periodo anterior puede volver firmado hoy (p. ej. al devolver un mes tras renovar). Dentro del mismo periodo,
  // el teléfono no conoce los cambios de renovación, el margen de gracia ni las devoluciones que ya anunció Apple.
  function advance(row,tx,renewal,type,stamp){
    const purchase=tx.purchaseDate,same=row&&purchase===row.purchasedAt;
    if(row&&purchase<row.purchasedAt)return row;
    if(same){
      if(!type&&tx.revocationDate==null&&tx.expiresDate<=row.expiresAt)return row;
      // La fecha de una restauración no es la del último aviso. Un reintento del mismo aviso no recalcula el
      // estado con el reloj de hoy. A igualdad de fecha prevalece la revocación sobre un alta.
      if(row.notified||row.state==='devuelta'){
        if(stamp<row.signedAt)return row;
        if(stamp===row.signedAt&&!RETURNED.has(type)&&tx.revocationDate==null)return row;
      }
      if(row.state==='devuelta'&&type!=='REFUND_REVERSED'&&tx.revocationDate==null)return row;
    }
    return {...evaluate(tx,renewal,type,same?row:null),id:String(tx.originalTransactionId),product:tx.productId,
      environment:tx.environment,signedAt:stamp,notified:!!type,purchasedAt:purchase,expiresAt:tx.expiresDate,released:row?.released||false};
  }
  // Si cambia la versión o el dueño entre leer y escribir, hay que decidir de nuevo con la fila actual.
  async function save(row,next,player){
    const record={...next,player,version:(row?.version||0)+1};
    if(player)record.released=false;
    const ok=row?await community.applePurchaseSet(record,{owner:row.player,version:row.version,at:now()}):await community.applePurchaseAdd(record,now());
    return ok?record:null;
  }
  return {
    enabled:on,subscriptionOf,
    // Al borrar la cuenta hay que avisar de que Apple sigue cobrando, aunque la fila en vigor sea la de Stripe.
    async warn(player,summary){
      const own=on&&summary&&!summary.error?await current(player).catch(()=>null):null; // Un fallo aquí no impide borrar.
      return own?{...summary,subscription:{...summary.subscription,...(summary.subscription?.source==='stripe'?{web:summary.subscription.until}:{}),source:'apple',until:new Date(own.until).toISOString()}}:summary;
    },
    async offer(player){
      if(!on)return null;
      // Comprobar las columnas de la migración antes de ofrecer un cobro, sin estropear los precios de la web.
      try{
        await community.applePurchase('0');
        return {enabled:true,products:{...apple.products},manage:APPLE.manage,...(player?{account:tokenOf(player),...await planOf(player)}:{})};
      }catch{ return null }
    },
    async claim(jws,player,account){
      if(!on)return off();
      const tx=apple.verify(jws);if(!tx)return fail(400,t('No hemos podido comprobar la compra con Apple.'),'firma');
      const wrong=misfit(tx);if(wrong)return fail(400,traducir('srv-apple-compras',MESSAGES[wrong]),wrong);
      if(tx.environment==='Sandbox'&&apple.allowSandbox&&!apple.allowSandbox(account))return fail(400,traducir('srv-apple-compras',MESSAGES.entorno),'entorno');
      try{
        const id=String(tx.originalTransactionId),token=tx.appAccountToken?.toLowerCase();
        const other=fail(409,t('Esta compra es de otra cuenta de Faraday. Entra con esa cuenta para usar Plus.'),'otra-cuenta');
        for(let turn=0;turn<4;turn++){
          const row=await community.applePurchase(id);
          if(row&&row.environment!==tx.environment)return fail(400,traducir('srv-apple-compras',MESSAGES.entorno),'entorno');
          if(row?.player?row.player!==player:!row?.released&&token&&token!==tokenOf(player))return other;
          const next=advance(row,tx,null,'',tx.signedDate);
          const saved=next===row&&row.player?row:await save(row,next,player);
          if(saved)return {status:200,body:{...await planOf(player),state:saved.state,product:saved.product}};
        }
        return off();
      }catch(error){log('Plus (compra de Apple):',error?.message||error);return off()}
    },
    async webhook(raw){
      if(!on)return off();
      let sent=null;try{sent=JSON.parse(raw)}catch{}
      const note=apple.verify(sent?.signedPayload);
      if(!note||typeof note.notificationType!=='string')return fail(400,'Firma no válida');
      const data=note.data||{};
      if(!data.signedTransactionInfo||!apple.environments.includes(data.environment))return ignored;
      if(data.bundleId!==apple.bundle||apple.appId&&data.environment==='Production'&&String(data.appAppleId)!==apple.appId)return fail(400,'Aviso de otra aplicación');
      const tx=apple.verify(data.signedTransactionInfo),renewal=data.signedRenewalInfo?apple.verify(data.signedRenewalInfo):null;
      if(!tx||data.signedRenewalInfo&&!renewal)return fail(400,'Firma no válida');
      if(misfit(tx))return ignored;
      if(tx.environment!==data.environment||renewal&&(renewal.environment!==tx.environment||renewal.originalTransactionId!==tx.originalTransactionId))
        return fail(400,'El aviso y la compra no coinciden');
      try{
        // Apple puede avisar antes de que llegue el teléfono. Se conserva el estado sin dar Plus ni liberar la cuenta.
        for(let turn=0;turn<4;turn++){
          const row=await community.applePurchase(String(tx.originalTransactionId));
          if(row&&row.environment!==tx.environment)return ignored;
          const next=advance(row,tx,renewal,note.notificationType,note.signedDate);
          if(next===row)return {status:200,body:{received:true,old:true}};
          if(await save(row,next,row?.player||null))return row?.player?{status:200,body:{received:true}}:ignored;
        }
        return fail(500,'No se pudo apuntar el aviso');
      }catch(error){
        log('Plus (aviso de Apple):',error?.message||error);return fail(500,'No se pudo apuntar el aviso');
      }
    }
  };
}
