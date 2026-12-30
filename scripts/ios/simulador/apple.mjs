// La hoja de «Iniciar sesión con Apple» y el servidor de Apple, de mentira, para el simulador (--apple) y las pruebas. El código del
// servidor es el de verdad (lib/apple-acceso.mjs), con una clave creada al vuelo: solo es falso quien contesta por Apple.
// Nada de esto vale en producción: allí la identidad la comprueba Supabase con las claves públicas de Apple.
import {generateKeyPairSync,randomUUID} from 'node:crypto';
import {createAppleAccess} from '../../../lib/apple-acceso.mjs';

const parte=dato=>Buffer.from(JSON.stringify(dato)).toString('base64url');
// La cuenta de Apple de quien usa el simulador. Con el correo oculto, Apple da siempre la misma dirección a la misma app.
export const CORREO='apple@correo.test',OCULTO='oculto@privaterelay.appleid.com';

export function appleFalso(){
  const códigos=new Set(),uno={revoca:true,revocadas:[]};
  async function pedir(url,{body}){
    const ruta=new URL(url).pathname,datos=new URLSearchParams(body);
    if(ruta==='/auth/token')return códigos.delete(datos.get('code'))?Response.json({refresh_token:'ficha-'+randomUUID(),id_token:['',parte({sub:'000000.simulador'}),''].join('.')}):Response.json({error:'invalid_grant'},{status:400});
    if(ruta!=='/auth/revoke'||!uno.revoca)return Response.json({error:'server_error'},{status:500});
    uno.revocadas.push(datos.get('token'));return new Response(null,{status:200});
  }
  const acceso=createAppleAccess({clave:generateKeyPairSync('ec',{namedCurve:'P-256'}).privateKey.export({type:'pkcs8',format:'pem'}),kid:'SIMULADOR0',equipo:'SIMULADOR0',secreto:'falsa',fetch:pedir});
  // Lo que da la hoja del iPhone: la identidad, con el valor de un solo uso dentro, y el código para canjear.
  function entrar(nonce,oculto=false){
    const código='codigo-'+randomUUID();códigos.add(código);
    return {token:[parte({alg:'RS256',kid:'falsa'}),parte({iss:'https://appleid.apple.com',aud:acceso.app,sub:'000000.simulador',nonce,email:oculto?OCULTO:CORREO,email_verified:true}),'firma'].join('.'),codigo:código};
  }
  return Object.assign(uno,{acceso,entrar});
}
