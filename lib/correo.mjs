// El correo propio, con Brevo por HTTP y sin dependencias. De Plus: la confirmación al contratar, el acuse del desistimiento y
// el aviso de renovación del plan anual. Al equipo: las denuncias (lib/moderacion.mjs). Sin BREVO_API_KEY y CORREO_REMITENTE está apagado.
//   createCorreo: el envío. correoAlta, correoDesistimiento, correoRenovacion y correoDenuncias: el asunto, el texto y el HTML.
// Ningún error lleva la dirección, la clave ni lo que conteste Brevo: solo el estado y su código.
import {createHash} from 'node:crypto';
import {CORREO_VALIDO,escapar} from './titular.mjs';
import {conIdioma,de,idiomaActual,localeActual} from './idioma.mjs';

const API='https://api.brevo.com/v3/smtp/email',DÍA=86400000;
const t=de('srv-correo');

// La clave de idempotencia de Brevo tiene que ser un UUID: sale siempre el mismo del mismo identificador.
export function uuidDe(texto){
  const hex=createHash('sha256').update(texto).digest('hex');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-${'89ab'[parseInt(hex[16],16)%4]}${hex.slice(17,20)}-${hex.slice(20,32)}`;
}

export function createCorreo({clave='',remitente='',fetch:pedir=globalThis.fetch}={}){
  const missing=[...(clave?[]:['BREVO_API_KEY']),...(CORREO_VALIDO.test(remitente)?[]:['CORREO_REMITENTE'])],enabled=!missing.length;
  return {
    enabled,missing,
    // unico = de qué va este envío (una suscripción, un desistimiento). Repetido en menos de 30 minutos, Brevo no lo manda otra
    // vez y contesta duplicate_parameter: vale como enviado. Pasado ese rato, quien llama tiene que saber si ya salió.
    // para = una dirección o una lista. cuando (ms) = que Brevo lo guarde y lo mande a esa hora, hasta 72 horas después.
    async enviar({para,responder,asunto,texto,html,unico,cuando}){
      const direcciones=[para].flat();
      if(!enabled)throw Error('El correo no está configurado');
      if(!direcciones.length||!direcciones.every(una=>CORREO_VALIDO.test(una||'')))throw Error('Falta la dirección o no vale');
      let respuesta;
      try{respuesta=await pedir(API,{method:'POST',headers:{'api-key':clave,'Content-Type':'application/json',Accept:'application/json'},signal:AbortSignal.timeout(10000),
        body:JSON.stringify({sender:{name:'Faraday.gg',email:remitente},to:direcciones.map(email=>({email})),...(responder?{replyTo:{email:responder}}:{}),...(cuando?{scheduledAt:new Date(cuando).toISOString()}:{}),subject:asunto,htmlContent:html,textContent:texto,headers:{idempotencyKey:uuidDe(unico)}})})}
      catch(error){throw Error(`No se pudo hablar con Brevo (${error?.name||'Error'})`)}
      if(respuesta.ok)return {enviado:true,repetido:false};
      const código=String((await respuesta.json().catch(()=>null))?.code||'').replace(/[^\w -]/g,'').slice(0,60);
      if(código==='duplicate_parameter')return {enviado:true,repetido:true};
      throw Error(`Brevo respondió ${respuesta.status}${código?` (${código})`:''}`);
    }
  };
}
export const correoFromEnv=(env=process.env)=>createCorreo({clave:String(env.BREVO_API_KEY||'').trim(),remitente:String(env.CORREO_REMITENTE||'').trim()});

// --- Textos ---
// Cada correo sale en el idioma de quien lo recibe: lo pone quien llama, con conIdioma (lib/stripe.mjs). El del equipo, siempre en español.
const MADRID={timeZone:'Europe/Madrid'};
export const fecha=ms=>new Intl.DateTimeFormat(localeActual(),{...MADRID,day:'numeric',month:'long',year:'numeric'}).format(ms);
const fechaYHora=ms=>t`${new Intl.DateTimeFormat(localeActual(),{...MADRID,day:'numeric',month:'long',year:'numeric',hour:idiomaActual()==='es'?'2-digit':'numeric',minute:'2-digit',second:'2-digit'}).format(ms)} (hora de Madrid)`;
export const dinero=(céntimos,moneda='eur')=>new Intl.NumberFormat(localeActual(),{style:'currency',currency:moneda.toUpperCase()}).format(céntimos/100);
// El último día para desistir: 14 días naturales después del día en que se contrató, en Madrid.
export function últimoDía(desde){
  const [año,mes,día]=new Intl.DateTimeFormat('en-CA',MADRID).format(desde).split('-').map(Number);
  return Date.UTC(año,mes-1,día,12)+14*DÍA;
}
// Si aún se puede desistir de un contrato de esa fecha: hasta que acaba el último día, en Madrid.
const díaDe=ms=>new Intl.DateTimeFormat('en-CA',MADRID).format(ms);
export const enPlazo=(desde,ahora)=>díaDe(ahora)<=díaDe(últimoDía(desde));
// Quien desiste no puede volver a contratar en un año: el primer día que puede, con el mismo día y mes en Madrid.
export function vuelveDesde(pedido){
  const [año,mes,día]=díaDe(pedido).split('-').map(Number);return Date.UTC(año+1,mes-1,día,12);
}
export const enEspera=(pedido,ahora)=>díaDe(ahora)<díaDe(vuelveDesde(pedido));
export const avisoEspera=pedido=>t`Pediste la devolución de Plus el ${fecha(pedido)}. Podrás volver a contratarlo a partir del ${fecha(vuelveDesde(pedido))}.`;
const vende=uno=>t`${uno.nombre}, NIF ${uno.nif}, ${uno.domicilio}. Teléfono: ${uno.telefono}. Correo: ${uno.correo}.`;
// Las páginas legales en inglés están en legal/en/, con el mismo nombre.
export const legal=(web,página)=>`${web}/legal/${idiomaActual()==='es'?'':idiomaActual()+'/'}${página}`;

// partes = párrafos, títulos {título}, botones {botón, url} o pares [nombre, texto]. De ahí salen el texto y el HTML.
function componer(asunto,partes){
  const enlaces=texto=>escapar(texto).replace(/https?:\/\/[^\s<]+/g,url=>`<a href="${url}">${url}</a>`);
  return {asunto,
    texto:partes.map(una=>typeof una==='string'?una:Array.isArray(una)?`${una[0]}: ${una[1]}`:una.botón?`${una.botón}: ${una.url}`:una.título.toUpperCase()).join('\n\n')+'\n',
    html:`<!doctype html><html lang="${idiomaActual()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(asunto)}</title></head><body style="margin:0;padding:20px;font:16px/1.5 Arial,sans-serif;color:#16181d;background:#fff"><div style="max-width:560px;margin:0 auto;overflow-wrap:anywhere">${
      partes.map(una=>typeof una==='string'?`<p>${enlaces(una)}</p>`:Array.isArray(una)?`<p><b>${escapar(una[0])}:</b> ${enlaces(una[1])}</p>`:una.botón?`<p style="margin:24px 0"><a href="${escapar(una.url)}" style="display:inline-block;padding:14px 22px;border-radius:12px;background:#16181d;color:#fff;font-weight:bold;text-decoration:none">${escapar(una.botón)}</a></p>`:`<h2 style="font-size:18px;margin:28px 0 8px">${escapar(una.título)}</h2>`).join('')}</div></body></html>`};
}

// Las condiciones de Plus y el formulario, enteros: la ley pide mandarlos, no basta con enlazarlos. Dicen lo mismo que el
// apartado 7 de dist/legal/terminos.html: si cambia uno, cambia el otro.
export const condiciones=({titular,plan,importe,moneda})=>[
  {título:t('Condiciones de Faraday Plus')},
  [t('Contratar'),t('para contratar Plus tienes que ser mayor de edad o tener permiso de tu madre, padre o tutor. Si un menor contrató sin permiso, escríbenos: lo cancelamos y devolvemos lo pagado.')],
  [t('Precio y duración'),plan==='year'
    ?t`${dinero(importe,moneda)} al año, IVA incluido. Dura un año y se renueva por otro; te avisamos por correo al menos 15 días antes. Si cambia el precio, te lo diremos antes y podrás cancelar.`
    :t`${dinero(importe,moneda)} al mes, IVA incluido. No tiene plazo fijo: se cobra cada mes hasta que canceles. Si cambia el precio, te lo diremos antes y podrás cancelar.`],
  [t('Cancelar'),t('en tu perfil, «Gestionar mi suscripción», cuando quieras y sin coste. Conservas Plus hasta el final de lo pagado.')],
  [t('Desistir'),t('tienes 14 días naturales desde que contratas para arrepentirte, sin explicar por qué. Usa «Desistir del contrato aquí», el formulario de abajo o escríbenos. Te devolvemos todo lo pagado, al mismo medio de pago, en 14 días como máximo, aunque hayas usado Plus. Al desistir, Plus termina y podrás volver a contratarlo pasado un año.')],
  [t('Reclamaciones'),t`escríbenos a ${titular.correo}, llama al ${titular.telefono} o usa ${titular.domicilio}. Respondemos en 15 días como máximo.`],
  {título:t('Formulario de desistimiento')},
  t('Solo tienes que rellenarlo y enviarlo si quieres desistir.'),
  t`A la atención de ${titular.nombre}, ${titular.domicilio}, ${titular.correo}:`,
  t('Por la presente le comunico que desisto de mi contrato de prestación del servicio Faraday Plus.'),
  t('Contratado el: …'),t('Nombre: …'),t('Domicilio: …'),t('Fecha: …'),t('Firma (solo en papel): …')
];

// Al contratar. empieza y renueva en milisegundos; web = la dirección de la web, sin barra final.
// pidióEmpezar: marcó la casilla de empezar hoy. desistir: enlace para hacerlo en la web, si lo hay.
export function correoAlta({titular,plan,importe,moneda='eur',empieza,renueva,web,pidióEmpezar=false,desistir=''}){
  return componer(t('Ya tienes Faraday Plus'),[
    t('Ya tienes Faraday Plus. Guarda este correo: lleva las condiciones completas.'),
    [t('Plan'),plan==='year'?t`anual, ${dinero(importe,moneda)} al año, IVA incluido.`:t`mensual, ${dinero(importe,moneda)} al mes, IVA incluido.`],
    [t('Empieza'),`${fecha(empieza)}.`],
    [t('Se renueva'),t`${fecha(renueva)}, por el mismo precio, hasta que canceles.`],
    [t('Qué incluye'),t('duelos sin tope, sin anuncios y pista Plus del pase.')],
    [t('Cancelar'),t`cuando quieras, en tu perfil, «Gestionar mi suscripción». Conservas Plus hasta el final de lo pagado. ${web}/`],
    [t('Arrepentirte'),desistir?t`tienes hasta el ${fecha(últimoDía(empieza))} y te devolvemos todo. Responde a este correo o hazlo aquí: ${desistir}`:t`tienes hasta el ${fecha(últimoDía(empieza))} y te devolvemos todo. Responde a este correo o usa el formulario de abajo.`],
    ...(pidióEmpezar?[t('Nos pediste empezar hoy, sin esperar a ese plazo.')]:[]),
    [t('Vende'),vende(titular)],
    [t('Reclamaciones'),t('a este correo; respondemos en 15 días como máximo. Tienes la garantía legal de conformidad de los servicios digitales.')],
    [t('Términos completos'),legal(web,'terminos.html')],
    ...condiciones({titular,plan,importe,moneda})]);
}
// Lo que se devuelve al desistir, en céntimos: devuelto = ahora; antes = lo que ya se había devuelto; disputa = lo que devuelve el banco.
export function devolución({devuelto,antes=0,disputa=0,moneda='eur'}){
  return [...(devuelto||!antes&&!disputa?[t`Te devolvemos ${dinero(devuelto,moneda)} al mismo medio de pago, en 14 días como máximo.`]:[]),
    ...(antes?[devuelto?t`Además, ya te habíamos devuelto ${dinero(antes,moneda)}.`:t`Ya te habíamos devuelto ${dinero(antes,moneda)}.`]:[]),
    ...(disputa?[t`Reclamaste ${dinero(disputa,moneda)} a tu banco: ese dinero te lo devuelve el banco, no nosotros.`]:[])].join(' ');
}
// Al desistir. comprado = cuándo contrató; recibido = cuándo lo ha pedido.
export function correoDesistimiento({titular,nombre,plan,devuelto,antes,disputa,moneda='eur',comprado,recibido}){
  return componer(t('Hemos recibido tu desistimiento de Faraday Plus'),[
    plan==='year'?t`Hemos recibido tu desistimiento de Faraday Plus (plan anual, compra del ${fecha(comprado)}) el ${fechaYHora(recibido)}.`
      :t`Hemos recibido tu desistimiento de Faraday Plus (plan mensual, compra del ${fecha(comprado)}) el ${fechaYHora(recibido)}.`,
    [t('Nombre'),nombre],
    t`${devolución({devuelto,antes,disputa,moneda})} Plus ya no está activo y no habrá más cobros.`,
    t`Podrás volver a contratar Plus a partir del ${fecha(vuelveDesde(recibido))}.`,
    [t('Vende'),vende(titular)]]);
}
// Antes de renovar el plan anual.
export function correoRenovacion({titular,importe,moneda='eur',renueva,web}){
  return componer(t`Tu Plus anual se renueva el ${fecha(renueva)}`,[
    t`Tu Plus anual se renueva el ${fecha(renueva)} por ${dinero(importe,moneda)}, IVA incluido.`,
    t`Si no quieres seguir, cancela antes de ese día en tu perfil, «Gestionar mi suscripción»: ${web}/`,
    t('Si no haces nada, se cobrará y tendrás Plus un año más.'),
    [t('Vende'),vende(titular)]]);
}

// Al equipo, por las denuncias. No lleva nada que haya escrito o elegido un jugador ni nada que diga quién es.
//   modo: 'una' (acaba de llegar), 'hora' (ha habido más en la hora que empieza en desde) o 'pendientes' (el repaso diario).
//   denuncias = [{id, kind, reason, at}], de la más antigua a la más nueva; en 'hora' no hacen falta. panel = la página donde se resuelven.
const QUÉ={lobby:'mensaje del lobby',duelo:'mensaje de un duelo',amigo:'mensaje entre amigos',salon:'mensaje del Salón',apodo:'apodo',liga:'nombre de una liga',pregunta:'pregunta de la comunidad'};
const MOTIVO={insultos:'insultos u odio',acoso:'acoso o amenazas',sexual:'contenido sexual',spam:'spam',datos:'comparte datos personales',otro:'otra cosa'};
export const correoDenuncias=datos=>conIdioma('es',()=>denunciasEnEspañol(datos)); // Puede provocarlo quien juega en inglés.
function denunciasEnEspañol({modo,denuncias=[],desde,panel}){
  const n=denuncias.length,una=n===1,qué=fila=>`${QUÉ[fila.kind]||'otro contenido'}, por ${MOTIVO[fila.reason]||MOTIVO.otro}`,cuenta=new Map();
  for(const fila of denuncias)cuenta.set(qué(fila),(cuenta.get(qué(fila))||0)+1);
  const reloj=ms=>new Intl.DateTimeFormat('es-ES',{...MADRID,hour:'2-digit',minute:'2-digit'}).format(ms);
  return componer(modo==='una'?'Denuncia nueva en Faraday.gg':modo==='hora'?'Hay más denuncias en Faraday.gg':`${n} ${una?'denuncia':'denuncias'} sin revisar en Faraday.gg`,[
    modo==='una'?'Ha llegado una denuncia nueva.':modo==='hora'?`Hay más denuncias en esta hora: el ${fecha(desde)}, entre las ${reloj(desde)} y las ${reloj(desde+3600000)} (hora de Madrid). En la lista salen todas.`:`${una?'Hay 1 denuncia':`Hay ${n} denuncias`} sin revisar. Este repaso se manda una vez al día mientras quede alguna.`,
    ...(una?[['Qué',qué(denuncias[0])+'.'],['Número',String(denuncias[0].id)],['Cuándo',fechaYHora(denuncias[0].at)+'.']]
      :n?[...[...cuenta].map(([texto,veces])=>[String(veces),texto+'.']),['La primera',fechaYHora(denuncias[0].at)+'.'],['La última',fechaYHora(denuncias.at(-1).at)+'.']]:[]),
    {botón:'Abrir las denuncias',url:panel},
    'Si pone "Ruta no disponible", entra antes en Faraday con este correo y el código que te llega.',
    'Prometemos revisar cada denuncia en 24 horas.']);
}
