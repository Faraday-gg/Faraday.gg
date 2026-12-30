// Función única de Vercel para toda la API. vercel.json reescribe aquí /api/<ruta>, /daily-content.js y /ads.txt.
// Variables de entorno (Vercel → Settings → Environment Variables):
//   SUPABASE_URL         URL del proyecto de Supabase
//   SUPABASE_SECRET_KEY  clave secreta sb_secret_... (solo servidor; nunca en el navegador)
//   OPENAI_API_KEY       clave de la API de OpenAI para generar la jornada de cada día (solo Production)
//   OPENAI_MODEL         opcional; modelo de OpenAI (por defecto, el de lib/generar.mjs)
//   OPENAI_MODERATION_MODEL opcional; modelo que filtra las preguntas de la comunidad (por defecto, gpt-5-mini)
//   STRIPE_SECRET_KEY    clave secreta de Stripe (sk_...), para cobrar la suscripción (decisión 0077; solo Production)
//   STRIPE_WEBHOOK_SECRET secreto del aviso de pago de Stripe (whsec_...), para comprobar su firma
//   STRIPE_PRICE_ID      el precio de la suscripción en Stripe (price_...)
//   STRIPE_PRICE_ID_YEAR el precio anual (price_...): el mismo plan, cobrado una vez al año (decisión 0139)
//   LEGAL_NOMBRE, LEGAL_NIF, LEGAL_DOMICILIO, LEGAL_CORREO y LEGAL_TELEFONO datos públicos del titular (lib/titular.mjs)
//   BREVO_API_KEY y CORREO_REMITENTE clave y dirección del correo propio de Plus (lib/correo.mjs; solo Production)
//   PLUS_VENTA           «abierta» abre la venta de Plus en la web. Sin ella, o con otro valor, no se puede contratar (solo Production)
//   Plus solo se puede contratar con PLUS_VENTA, todas las de Stripe, las del titular y las del correo. Con STRIPE_SECRET_KEY y
//   STRIPE_WEBHOOK_SECRET se sigue atendiendo a quien ya paga (docs/plus-web.md)
//   APPLE_IAP            1 enciende Plus con la compra de Apple en la app de iPhone (docs/plus-iphone.md). Sin ella, la app no lo enseña
//   APPLE_IAP_ENTORNOS   opcional; entornos de Apple que se aceptan: Production (por defecto) o Production,Sandbox mientras Apple revisa
//   APPLE_APP_ID         opcional; el número de la app en la tienda: los avisos de Apple de producción tienen que traerlo
//   APPLE_SIGNIN_KEY, APPLE_SIGNIN_KEY_ID y APPLE_SIGNIN_TEAM_ID opcionales; «Iniciar sesión con Apple» en la app de iPhone y retirar
//                        el permiso al borrar la cuenta (lib/apple-acceso.mjs): el texto del .p8, su identificador y el del equipo.
//                        Sin las tres, o sin Apple activado en Supabase, la app no lo enseña
//   APPLE_SIGNIN_APP y APPLE_SIGNIN_WEB opcionales; identificadores en Apple de la app (gg.faraday.app) y de la web (gg.faraday.web)
//   MODERATION_WEBHOOK_URL opcional; webhook (Discord o Slack) que avisa de cada denuncia nueva, sin datos de jugadores
//   MODERATION_EMAILS    opcional; direcciones separadas por comas que reciben un correo por las denuncias nuevas, sin datos de
//                        jugadores. Necesita BREVO_API_KEY y CORREO_REMITENTE, nada más (docs/plus-web.md; solo Production).
//                        También son las únicas que entran en /api/denuncias, la página donde se resuelven (lib/panel-denuncias.mjs):
//                        con la cuenta de Faraday de ese correo y el código que llega a él. Sin la variable, la página no existe
//   VERCEL_PROJECT_PRODUCTION_URL la pone Vercel: el dominio de producción, para el enlace de esos correos
//   REVIEW_EMAIL, REVIEW_CODE y REVIEW_PASSWORD opcionales; cuenta de revisión de App Store: ese correo entra con un código fijo
//                        de 8 a 10 cifras, sin enviar ningún mensaje. Si falta alguna, está apagada. Solo mientras Apple revisa.
//                        REVIEW_EMAIL nunca entra en /api/denuncias, aunque esté en MODERATION_EMAILS
//   CRON_SECRET          secreto compartido con pg_cron y el cron de Vercel para llamar a /api/generar-dia y /api/repasar-devoluciones
//   PUSH_VAPID_PUBLIC_KEY, PUSH_VAPID_PRIVATE_KEY y PUSH_VAPID_SUBJECT opcionales; avisos push de la web (docs/avisos.md)
//   APNS_KEY, APNS_KEY_ID y APNS_TEAM_ID opcionales; avisos push de la app de iPhone. Sin unas ni otras, están apagados
//   ADSENSE_CLIENT       opcional; editor de Google AdSense (ca-pub- y 16 cifras) para los anuncios laterales (solo Production)
//   ADSENSE_SLOT_LEFT    opcional; bloque de anuncios de la columna izquierda (solo cifras, de 6 a 12)
//   ADSENSE_SLOT_RIGHT   opcional; bloque de anuncios de la columna derecha (solo cifras, de 6 a 12)
//   ADS_DISABLED         opcional; 1 o true quita las columnas de anuncios. Sin las tres de AdSense (o en Preview) se ve un anuncio simulado
// Esquema de la base de datos: docs/base-de-datos.md
import {createApi,json} from '../lib/api.mjs';
import {supabaseStore} from '../lib/stores.mjs';
import {generateDay} from '../lib/generar.mjs';
import {createAuth} from '../lib/auth.mjs';
import {communityDay,openaiModerator} from '../lib/comunidad.mjs';
import {createStripe} from '../lib/stripe.mjs';
import {titularFromEnv} from '../lib/titular.mjs';
import {correoFromEnv} from '../lib/correo.mjs';
import {appleFromEnv} from '../lib/apple-compras.mjs';
import {appleAccessFromEnv} from '../lib/apple-acceso.mjs';
import {adsConfig,adsTxt} from '../lib/publicidad.mjs';
import {MODERATION,mailNotice,webhookNotice} from '../lib/moderacion.mjs';
import {pushFromEnv} from '../lib/push.mjs';

const store=supabaseStore({url:process.env.SUPABASE_URL,key:process.env.SUPABASE_SECRET_KEY});
// Solo genera en producción: las Preview comparten base de datos con producción.
const generator=process.env.VERCEL_ENV==='production'&&process.env.CRON_SECRET&&process.env.OPENAI_API_KEY
  // Los lunes salen las 3 preguntas más votadas por la comunidad (lib/comunidad.mjs, decisión 0052).
  ?{secret:process.env.CRON_SECRET,run:date=>{
    const apiKey=process.env.OPENAI_API_KEY,model=process.env.OPENAI_MODEL||undefined;
    return generateDay({date,store,apiKey,model,community:async monday=>communityDay({date:monday,community:store.community,apiKey,model,
      // Una pregunta con varias denuncias sin revisar no sale en el reto. Sin la tabla de denuncias, salen todas.
      hidden:await store.moderation.flagged('pregunta',MODERATION.hide).catch(()=>[])})});
  }}
  :undefined;
// Inicio de sesión (decisión 0018): usa la misma URL y clave secreta; los proveedores se activan en Supabase.
const auth=createAuth({url:process.env.SUPABASE_URL,key:process.env.SUPABASE_SECRET_KEY,apple:appleAccessFromEnv(),
  review:{email:process.env.REVIEW_EMAIL,code:process.env.REVIEW_CODE,password:process.env.REVIEW_PASSWORD}});
// Filtro de las preguntas que proponen los jugadores. Sin OPENAI_API_KEY (Preview) solo hay comprobaciones básicas.
const moderate=openaiModerator({apiKey:process.env.OPENAI_API_KEY});
// El cobro de la suscripción (decisión 0077). Si falta algo no se puede contratar; lo demás funciona. En Vercel, solo claves reales.
const stripe=createStripe({secret:process.env.STRIPE_SECRET_KEY,webhookSecret:process.env.STRIPE_WEBHOOK_SECRET,price:process.env.STRIPE_PRICE_ID,priceYear:process.env.STRIPE_PRICE_ID_YEAR,deVerdad:true});
// Anuncios laterales (lib/publicidad.mjs): AdSense real solo en producción y con sus variables; si no, simulados.
const adsEnv={...process.env,production:process.env.VERCEL_ENV==='production'},ads=adsConfig(adsEnv),adsText=adsTxt(adsEnv);
// waitUntil sin el paquete @vercel/functions: lee el contexto de la petición del mismo sitio que él. Mantiene viva la función hasta que
// acaba la promesa, dentro de su maxDuration. false = no hay contexto, y lib/api.mjs espera un momento antes de responder.
function later(promise){
  const context=globalThis[Symbol.for('@vercel/request-context')]?.get?.();if(typeof context?.waitUntil!=='function')return false;
  context.waitUntil(promise);return true;
}
// La venta solo se abre en producción: las Preview comparten su base de datos.
const correo=correoFromEnv(process.env),venta=process.env.VERCEL_ENV==='production'?process.env.PLUS_VENTA:'';
const api=createApi({push:pushFromEnv(process.env),pushSecret:process.env.CRON_SECRET,cronSecret:process.env.CRON_SECRET,later,persistDays:false,store,generator,auth,moderate,stripe,titular:titularFromEnv(process.env),correo,venta,apple:appleFromEnv(),ads,adsText,notify:webhookNotice(process.env.MODERATION_WEBHOOK_URL),mail:mailNotice({correo,to:process.env.MODERATION_EMAILS,store:store.moderation,host:process.env.VERCEL_PROJECT_PRODUCTION_URL}),panel:{to:process.env.MODERATION_EMAILS,review:process.env.REVIEW_EMAIL},trendScope:process.env.VERCEL_ENV==='production'?'publico':'preview'});

export default {
  async fetch(request){return await api.handle(request)??json(404,{error:'Ruta no disponible'})}
};
