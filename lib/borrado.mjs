// Borrar la cuenta o los datos de un invitado (POST /api/auth/borrar). Norma 5.1.1(v) del App Store.
//   {preview:true}      -> lo que se pierde, sin tocar nada
//   {confirm:'BORRAR'}  -> borra
// Orden, para que un fallo a medias no deje a nadie pagando por una cuenta que no existe:
//   1. Se comprueba que el almacén sabe borrar (la migración está aplicada). Si no, no se toca nada.
//      Si la cuenta está sancionada, se guarda una huella de su correo (y de su Apple) hasta que acabe la sanción (lib/moderacion.mjs). Si falla, tampoco.
//   2. Se sale del duelo y del Salón, para que el rival gane y la clasificatoria se apunte con normalidad.
//   3. Se cierran las páginas de pago abiertas y se cancelan las suscripciones de Stripe. Si no se pueden cancelar, no se borra nada.
//   4. Se borran los datos, en una sola transacción (función account_erase de la base de datos).
//   5. Se borra la cuenta de Supabase Auth. Si esto falla, la sesión sigue y se puede repetir: borrar dos veces no hace daño.
// Una suscripción de Apple no se puede cancelar desde el servidor: se avisa y se enlaza a los ajustes de Apple.
import {missing} from './moderacion.mjs';

export const APPLE_SUBSCRIPTIONS='https://apps.apple.com/account/subscriptions';
const fail=(status,error,code)=>({status,body:{error,code}});

// erase(player,{guest,dry}) borra o resume; leave(uuid) sale de lo que esté jugando; cancel(row) cancela Stripe;
// close({player,email,customer}) cierra sus páginas de pago abiertas;
// sanction(player) dice hasta cuándo está sancionado; keep(account,fecha) guarda sus huellas; restore(account,player) vuelve a poner la sanción;
// remove(id) borra la cuenta; revoke(account) (opcional) retira el permiso de «Iniciar sesión con Apple». Si no puede (false o un error)
// se borra igual, porque Apple no debe impedir que alguien se vaya, y la respuesta lleva apple:true para decirle cómo retirarlo.
export function createErasure({hash,erase,leave,cancel,close=async()=>0,remove,revoke=null,sanction=async()=>null,keep=async()=>{},restore=async()=>{},now=Date.now,log=console.error}){
  return async function erasure({player,account},data){
    const preview=data.preview===true;
    if(!preview&&data.confirm!=='BORRAR')return fail(400,'Confirma que quieres borrar tus datos.','confirmar');
    const target=player&&hash(player),guest=!account;
    let summary={coins:0,units:0,listings:0,leagues:0,friends:0,subscription:null},shared=false;
    if(target){
      try{summary=await erase(target,{guest,dry:true})}
      catch(error){
        if(!missing(error))throw error;
        log('Borrar cuenta: falta la migración 20261230110000_borrar_cuenta');
        return fail(503,'Ahora mismo no podemos borrar la cuenta desde aquí. Escríbenos al correo de contacto y la borramos nosotros.','sin-migracion');
      }
      if(summary?.error==='con-cuenta')return fail(409,'Este progreso es de una cuenta. Entra en ella para poder borrarla.','con-cuenta');
      // Dos cuentas con el mismo jugador: se borra solo la cuenta que lo pide. El progreso (y su suscripción) es también de la otra.
      if(summary?.error==='compartido'){shared=true;summary={coins:0,units:0,listings:0,leagues:0,friends:0,subscription:null}}
      if(summary?.error)return fail(400,'Jugador no válido','jugador');
    }
    const plan=summary.subscription,active=!!plan&&Date.parse(plan.until)>now(),apple=active&&plan.source==='apple';
    const {coins,units,listings,leagues,friends}=summary;
    // Sin correo ni Apple (un invitado) no hay de qué guardar la huella.
    const until=target&&(account?.email||account?.appleId)?await sanction(target):null;
    if(preview)return {status:200,body:{account:!guest,...(until?{sanction:new Date(until).toISOString()}:{}),...(shared?{shared}:{}),coins,units,listings,leagues,friends,subscription:active?{source:plan.source,until:plan.until,manage:apple?APPLE_SUBSCRIPTIONS:null}:null}};
    if(until)await keep(account,until);
    // Al borrar los datos se va la sanción: si la cuenta se queda a medias, se le vuelve a poner.
    const undo=async()=>{if(until)await Promise.resolve(restore(account,target)).catch(()=>{})};
    if(target&&!shared)await Promise.resolve(leave(player)).catch(error=>log('Borrar cuenta, salir:',error?.message||error));
    // Si no se puede cerrar una página de pago, se sigue: caduca sola en un día.
    if(target&&account&&!shared)await Promise.resolve(close({player:target,email:account.email,customer:plan?.customer})).catch(error=>log('Borrar cuenta, páginas de pago:',error?.message||error));
    if(plan?.customer){
      try{await cancel(plan)}
      catch(error){log('Borrar cuenta, Stripe:',error?.message||error);return fail(502,'No hemos podido cancelar tu suscripción, así que no hemos borrado nada. Inténtalo de nuevo en unos minutos.','cobro')}
    }
    if(target&&!shared){
      const done=await erase(target,{guest,dry:false}).catch(async error=>{await undo();throw error});
      if(!done?.erased)return fail(409,'No se ha podido borrar. Inténtalo de nuevo.','jugador');
    }
    let pending=false;
    if(account){
      if(revoke)try{pending=await revoke(account)===false}catch(error){pending=true;log('Borrar cuenta, Apple:',error?.message||error)}
      try{await remove(account.id)}
      catch(error){log('Borrar cuenta, Auth:',error?.message||error);await undo();return fail(502,'Tus datos ya están borrados, pero no hemos podido cerrar la cuenta. Pulsa otra vez para terminar.','cuenta')}
    }
    return {status:200,erased:true,body:{erased:true,manage:apple?APPLE_SUBSCRIPTIONS:null,...(pending?{apple:true}:{})}};
  };
}
