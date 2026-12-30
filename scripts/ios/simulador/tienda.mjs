// Una tienda de Apple de mentira, para las pruebas y para el simulador: crea su propia raíz, su autoridad intermedia y su
// certificado de firma (con las mismas marcas que los de Apple) y firma transacciones y avisos como los de StoreKit 2 y
// App Store Server Notifications V2. Sin dependencias: los certificados se escriben a mano en DER.
// Nada de esto vale en producción: el servidor solo se fía de la raíz de Apple (lib/apple-compras.mjs), salvo que se le dé esta.
import {generateKeyPairSync,sign,randomBytes,createHash,X509Certificate} from 'node:crypto';

// ---------- DER, lo justo para un certificado ----------
const largo=n=>n<128?Buffer.from([n]):n<256?Buffer.from([0x81,n]):Buffer.from([0x82,n>>8,n&255]);
const pieza=(tipo,...trozos)=>{const cuerpo=Buffer.concat(trozos);return Buffer.concat([Buffer.from([tipo]),largo(cuerpo.length),cuerpo])};
const serie=(...trozos)=>pieza(0x30,...trozos),entero=bytes=>pieza(0x02,bytes[0]&0x80?Buffer.concat([Buffer.from([0]),bytes]):bytes);
function oid(texto){
  const [a,b,...resto]=texto.split('.').map(Number),bytes=[40*a+b];
  for(let n of resto){const grupo=[n&127];while(n>>=7)grupo.unshift(n&127|128);bytes.push(...grupo)}
  return pieza(0x06,Buffer.from(bytes));
}
const nombre=cn=>serie(pieza(0x31,serie(oid('2.5.4.3'),pieza(0x0c,Buffer.from(cn)))));
const fecha=ms=>pieza(0x18,Buffer.from(new Date(ms).toISOString().replace(/[-:T]|\.\d+/g,''))); // GeneralizedTime: 20261229120000Z
const extensión=(cuál,valor,crítica=false)=>serie(oid(cuál),...(crítica?[pieza(0x01,Buffer.from([255]))]:[]),pieza(0x04,valor));
const ECDSA=serie(oid('1.2.840.10045.4.3.2')),nueva=()=>generateKeyPairSync('ec',{namedCurve:'prime256v1'});

// Un certificado: de quién es, quién lo firma, si puede firmar otros (ca) y qué marca de Apple lleva.
function certificado({cn,emisor,clave,firma,desde,hasta,ca=false,marca=null}){
  const extras=[...(ca?[extensión('2.5.29.19',serie(pieza(0x01,Buffer.from([255]))),true)]:[]),...(marca?[extensión(marca,pieza(0x05))]:[])];
  const cuerpo=serie(pieza(0xa0,entero(Buffer.from([2]))),entero(Buffer.concat([Buffer.from([1]),randomBytes(7)])),ECDSA,nombre(emisor),serie(fecha(desde),fecha(hasta)),nombre(cn),
    clave.publicKey.export({type:'spki',format:'der'}),...(extras.length?[pieza(0xa3,serie(...extras))]:[]));
  return serie(cuerpo,ECDSA,pieza(0x03,Buffer.from([0]),sign('sha256',cuerpo,firma.privateKey)));
}
const MARCA_TIENDA='1.2.840.113635.100.6.11.1',MARCA_AUTORIDAD='1.2.840.113635.100.6.2.1',AÑO=365*86400000;
const huella=der=>createHash('sha256').update(der).digest('hex'),b64=dato=>Buffer.from(JSON.stringify(dato)).toString('base64url');

// bundle = el paquete de la app. ahora() = el reloj. opciones: sinMarca quita la marca de la tienda al certificado que firma;
// caducado lo deja caducado hace un año.
export function tiendaFalsa({bundle='gg.faraday.app',ahora=Date.now,entorno='Sandbox',sinMarca=false,caducado=false}={}){
  const t=ahora(),raíz=nueva(),media=nueva(),hoja=nueva();
  const cadena=[
    certificado({cn:'Tienda de mentira',emisor:'Autoridad de mentira',clave:hoja,firma:media,desde:t-AÑO*2,hasta:caducado?t-AÑO:t+AÑO,marca:sinMarca?null:MARCA_TIENDA}),
    certificado({cn:'Autoridad de mentira',emisor:'Raíz de mentira',clave:media,firma:raíz,desde:t-AÑO*3,hasta:t+AÑO*5,ca:true,marca:MARCA_AUTORIDAD}),
    certificado({cn:'Raíz de mentira',emisor:'Raíz de mentira',clave:raíz,firma:raíz,desde:t-AÑO*5,hasta:t+AÑO*10,ca:true}),
  ];
  for(const uno of cadena)new X509Certificate(uno); // Si alguno está mal escrito, que falle aquí.
  let número=2000000000000000+Math.floor(Math.random()*1e9);
  // Firma lo que sea como lo firma Apple: ES256 y los tres certificados en la cabecera.
  function firmar(dato,{clave=hoja,certificados=cadena}={}){
    const texto=b64({alg:'ES256',x5c:certificados.map(uno=>uno.toString('base64'))})+'.'+b64(dato);
    return texto+'.'+sign('sha256',Buffer.from(texto),{key:clave.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
  }
  // Una transacción de suscripción. Lo que se pase en `más` pisa lo de siempre (para las pruebas de lo que no debe valer).
  function transacción({producto,cuenta=null,original=null,compra=ahora(),caduca=compra+30*86400000,...más}={}){
    const id=String(++número);
    return {transactionId:id,originalTransactionId:original||id,bundleId:bundle,productId:producto,type:'Auto-Renewable Subscription',inAppOwnershipType:'PURCHASED',
      purchaseDate:compra,originalPurchaseDate:compra,expiresDate:caduca,quantity:1,environment:entorno,signedDate:ahora(),...(cuenta?{appAccountToken:cuenta}:{}),...más};
  }
  // El cuerpo de un aviso del servidor de Apple, listo para mandarlo a /api/apple.
  function aviso({tipo,subtipo,transacción:tx,renovación=null,...más}){
    const data={bundleId:bundle,environment:tx?.environment||entorno,...(tx?{signedTransactionInfo:firmar(tx)}:{}),
      ...(renovación?{signedRenewalInfo:firmar({originalTransactionId:tx.originalTransactionId,productId:tx.productId,autoRenewProductId:tx.productId,autoRenewStatus:1,environment:tx.environment,signedDate:ahora(),...renovación})}:{})};
    return JSON.stringify({signedPayload:firmar({notificationType:tipo,...(subtipo?{subtype:subtipo}:{}),notificationUUID:randomBytes(16).toString('hex'),version:'2.0',signedDate:ahora(),data,...más})});
  }
  return {bundle,entorno,raíz:huella(cadena[2]),cadena,claves:{raíz,media,hoja},firmar,transacción,aviso,certificado,MARCA_TIENDA,MARCA_AUTORIDAD};
}
