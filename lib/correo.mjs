// El correo propio, con Brevo por HTTP y sin dependencias. De Plus: la confirmación al contratar, el acuse del desistimiento y
// el aviso de renovación del plan anual. Al equipo: las denuncias (lib/moderacion.mjs). Sin BREVO_API_KEY y CORREO_REMITENTE está apagado.
//   createCorreo: el envío. correoAlta, correoDesistimiento, correoRenovacion y correoDenuncias: el asunto, el texto y el HTML.
// Ningún error lleva la dirección, la clave ni lo que conteste Brevo: solo el estado y su código.
import {createHash} from 'node:crypto';
import {CORREO_VALIDO,escapar} from './titular.mjs';

const API='https://api.brevo.com/v3/smtp/email',LOTE=API+'/',DÍA=86400000;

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
    // para = una dirección o una lista. cuando (ms) = que Brevo lo guarde y lo mande a esa hora, hasta 72 horas después; lote (un
    // UUID) sirve para cancelarlo antes.
    async enviar({para,responder,asunto,texto,html,unico,cuando,lote}){
      const direcciones=[para].flat();
      if(!enabled)throw Error('El correo no está configurado');
      if(!direcciones.length||!direcciones.every(una=>CORREO_VALIDO.test(una||'')))throw Error('Falta la dirección o no vale');
      let respuesta;
      try{respuesta=await pedir(API,{method:'POST',headers:{'api-key':clave,'Content-Type':'application/json',Accept:'application/json'},signal:AbortSignal.timeout(10000),
        body:JSON.stringify({sender:{name:'Faraday.gg',email:remitente},to:direcciones.map(email=>({email})),...(responder?{replyTo:{email:responder}}:{}),...(cuando?{scheduledAt:new Date(cuando).toISOString(),batchId:lote}:{}),subject:asunto,htmlContent:html,textContent:texto,headers:{idempotencyKey:uuidDe(unico)}})})}
      catch(error){throw Error(`No se pudo hablar con Brevo (${error?.name||'Error'})`)}
      if(respuesta.ok)return {enviado:true,repetido:false};
      const código=String((await respuesta.json().catch(()=>null))?.code||'').replace(/[^\w -]/g,'').slice(0,60);
      if(código==='duplicate_parameter')return {enviado:true,repetido:true};
      throw Error(`Brevo respondió ${respuesta.status}${código?` (${código})`:''}`);
    },
    // Cancela un envío programado. false = no se ha podido, o ya había salido.
    async cancelar(lote){
      try{return (await pedir(LOTE+lote,{method:'DELETE',headers:{'api-key':clave,Accept:'application/json'},signal:AbortSignal.timeout(10000)})).ok}catch{return false}
    }
  };
}
export const correoFromEnv=(env=process.env)=>createCorreo({clave:String(env.BREVO_API_KEY||'').trim(),remitente:String(env.CORREO_REMITENTE||'').trim()});

// --- Textos ---
const MADRID={timeZone:'Europe/Madrid'};
export const fecha=ms=>new Intl.DateTimeFormat('es-ES',{...MADRID,day:'numeric',month:'long',year:'numeric'}).format(ms);
const fechaYHora=ms=>new Intl.DateTimeFormat('es-ES',{...MADRID,day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(ms)+' (hora de Madrid)';
export const dinero=(céntimos,moneda='eur')=>new Intl.NumberFormat('es-ES',{style:'currency',currency:moneda.toUpperCase()}).format(céntimos/100);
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
export const avisoEspera=pedido=>`Pediste la devolución de Plus el ${fecha(pedido)}. Podrás volver a contratarlo a partir del ${fecha(vuelveDesde(pedido))}.`;
const PLAN={month:'mensual',year:'anual'},CADA={month:'al mes',year:'al año'};
const vende=t=>`${t.nombre}, NIF ${t.nif}, ${t.domicilio}. Teléfono: ${t.telefono}. Correo: ${t.correo}.`;

// partes = párrafos, títulos {título} o pares [nombre, texto]. De ahí salen el texto y el HTML.
function componer(asunto,partes){
  const enlaces=texto=>escapar(texto).replace(/https?:\/\/[^\s<]+/g,url=>`<a href="${url}">${url}</a>`);
  return {asunto,
    texto:partes.map(una=>typeof una==='string'?una:Array.isArray(una)?`${una[0]}: ${una[1]}`:una.título.toUpperCase()).join('\n\n')+'\n',
    html:`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(asunto)}</title></head><body style="margin:0;padding:20px;font:16px/1.5 Arial,sans-serif;color:#16181d;background:#fff"><div style="max-width:560px;margin:0 auto;overflow-wrap:anywhere">${
      partes.map(una=>typeof una==='string'?`<p>${enlaces(una)}</p>`:Array.isArray(una)?`<p><b>${escapar(una[0])}:</b> ${enlaces(una[1])}</p>`:`<h2 style="font-size:18px;margin:28px 0 8px">${escapar(una.título)}</h2>`).join('')}</div></body></html>`};
}

// Las condiciones de Plus y el formulario, enteros: la ley pide mandarlos, no basta con enlazarlos. Dicen lo mismo que el
// apartado 7 de dist/legal/terminos.html: si cambia uno, cambia el otro.
export const condiciones=({titular:t,plan,importe,moneda})=>[
  {título:'Condiciones de Faraday Plus'},
  ['Contratar','para contratar Plus tienes que ser mayor de edad o tener permiso de tu madre, padre o tutor. Si un menor contrató sin permiso, escríbenos: lo cancelamos y devolvemos lo pagado.'],
  ['Precio y duración',plan==='year'
    ?`${dinero(importe,moneda)} al año, IVA incluido. Dura un año y se renueva por otro; te avisamos por correo al menos 15 días antes. Si cambia el precio, te lo diremos antes y podrás cancelar.`
    :`${dinero(importe,moneda)} al mes, IVA incluido. No tiene plazo fijo: se cobra cada mes hasta que canceles. Si cambia el precio, te lo diremos antes y podrás cancelar.`],
  ['Cancelar','en tu perfil, «Gestionar mi suscripción», cuando quieras y sin coste. Conservas Plus hasta el final de lo pagado.'],
  ['Desistir','tienes 14 días naturales desde que contratas para arrepentirte, sin explicar por qué. Usa «Desistir del contrato aquí», el formulario de abajo o escríbenos. Te devolvemos todo lo pagado, al mismo medio de pago, en 14 días como máximo, aunque hayas usado Plus. Al desistir, Plus termina y podrás volver a contratarlo pasado un año.'],
  ['Reclamaciones',`escríbenos a ${t.correo}, llama al ${t.telefono} o usa ${t.domicilio}. Respondemos en 15 días como máximo.`],
  {título:'Formulario de desistimiento'},
  'Solo tienes que rellenarlo y enviarlo si quieres desistir.',
  `A la atención de ${t.nombre}, ${t.domicilio}, ${t.correo}:`,
  'Por la presente le comunico que desisto de mi contrato de prestación del servicio Faraday Plus.',
  'Contratado el: …','Nombre: …','Domicilio: …','Fecha: …','Firma (solo en papel): …'
];

// Al contratar. empieza y renueva en milisegundos; web = la dirección de la web, sin barra final.
// pidióEmpezar: marcó la casilla de empezar hoy. desistir: enlace para hacerlo en la web, si lo hay.
export function correoAlta({titular,plan,importe,moneda='eur',empieza,renueva,web,pidióEmpezar=false,desistir=''}){
  return componer('Ya tienes Faraday Plus',[
    'Ya tienes Faraday Plus. Guarda este correo: lleva las condiciones completas.',
    ['Plan',`${PLAN[plan]}, ${dinero(importe,moneda)} ${CADA[plan]}, IVA incluido.`],
    ['Empieza',`${fecha(empieza)}.`],
    ['Se renueva',`${fecha(renueva)}, por el mismo precio, hasta que canceles.`],
    ['Qué incluye','duelos sin tope, sin anuncios y pista Plus del pase.'],
    ['Cancelar',`cuando quieras, en tu perfil, «Gestionar mi suscripción». Conservas Plus hasta el final de lo pagado. ${web}/`],
    ['Arrepentirte',`tienes hasta el ${fecha(últimoDía(empieza))} y te devolvemos todo. Responde a este correo${desistir?` o hazlo aquí: ${desistir}`:' o usa el formulario de abajo.'}`],
    ...(pidióEmpezar?['Nos pediste empezar hoy, sin esperar a ese plazo.']:[]),
    ['Vende',vende(titular)],
    ['Reclamaciones','a este correo; respondemos en 15 días como máximo. Tienes la garantía legal de conformidad de los servicios digitales.'],
    ['Términos completos',`${web}/legal/terminos.html`],
    ...condiciones({titular,plan,importe,moneda})]);
}
// Lo que se devuelve al desistir, en céntimos: devuelto = ahora; antes = lo que ya se había devuelto; disputa = lo que devuelve el banco.
export function devolución({devuelto,antes=0,disputa=0,moneda='eur'}){
  return [...(devuelto||!antes&&!disputa?[`Te devolvemos ${dinero(devuelto,moneda)} al mismo medio de pago, en 14 días como máximo.`]:[]),
    ...(antes?[`${devuelto?'Además, ya':'Ya'} te habíamos devuelto ${dinero(antes,moneda)}.`]:[]),
    ...(disputa?[`Reclamaste ${dinero(disputa,moneda)} a tu banco: ese dinero te lo devuelve el banco, no nosotros.`]:[])].join(' ');
}
// Al desistir. comprado = cuándo contrató; recibido = cuándo lo ha pedido.
export function correoDesistimiento({titular,nombre,plan,devuelto,antes,disputa,moneda='eur',comprado,recibido}){
  return componer('Hemos recibido tu desistimiento de Faraday Plus',[
    `Hemos recibido tu desistimiento de Faraday Plus (plan ${PLAN[plan]}, compra del ${fecha(comprado)}) el ${fechaYHora(recibido)}.`,
    ['Nombre',nombre],
    `${devolución({devuelto,antes,disputa,moneda})} Plus ya no está activo y no habrá más cobros.`,
    `Podrás volver a contratar Plus a partir del ${fecha(vuelveDesde(recibido))}.`,
    ['Vende',vende(titular)]]);
}
// Antes de renovar el plan anual.
export function correoRenovacion({titular,importe,moneda='eur',renueva,web}){
  return componer(`Tu Plus anual se renueva el ${fecha(renueva)}`,[
    `Tu Plus anual se renueva el ${fecha(renueva)} por ${dinero(importe,moneda)}, IVA incluido.`,
    `Si no quieres seguir, cancela antes de ese día en tu perfil, «Gestionar mi suscripción»: ${web}/`,
    'Si no haces nada, se cobrará y tendrás Plus un año más.',
    ['Vende',vende(titular)]]);
}

// Al equipo, por las denuncias. No lleva nada que haya escrito o elegido un jugador ni nada que diga quién es.
//   denuncias = [{id, kind, reason, at}], de la más antigua a la más nueva; panel = dónde se abre el editor SQL.
//   modo: 'una' (acaba de llegar), 'varias' (las de una hora) o 'pendientes' (el repaso diario).
const QUÉ={lobby:'mensaje del lobby',duelo:'mensaje de un duelo',amigo:'mensaje entre amigos',salon:'mensaje del Salón',apodo:'apodo',liga:'nombre de una liga',pregunta:'pregunta de la comunidad'};
const MOTIVO={insultos:'insultos u odio',acoso:'acoso o amenazas',sexual:'contenido sexual',spam:'spam',datos:'comparte datos personales',otro:'otra cosa'};
export function correoDenuncias({modo,denuncias,panel}){
  const n=denuncias.length,una=n===1,qué=fila=>`${QUÉ[fila.kind]||'otro contenido'}, por ${MOTIVO[fila.reason]||MOTIVO.otro}`,cuenta=new Map();
  for(const fila of denuncias)cuenta.set(qué(fila),(cuenta.get(qué(fila))||0)+1);
  // Con muchas, el correo se programa una vez y no se rehace con cada una: el número es el mínimo.
  const cuántas=(n>=5?`Al menos ${n}`:n)+(una?' denuncia':' denuncias');
  return componer(modo==='una'?'Denuncia nueva en Faraday.gg':modo==='varias'?`${cuántas} en la última hora en Faraday.gg`:`${n} ${una?'denuncia':'denuncias'} sin revisar en Faraday.gg`,[
    modo==='una'?'Ha llegado una denuncia nueva.':modo==='varias'?`${cuántas} en la misma hora, contando la primera.`:`${una?'Hay 1 denuncia':`Hay ${n} denuncias`} sin revisar. Este repaso se manda una vez al día mientras quede alguna.`,
    ...(una?[['Qué',qué(denuncias[0])+'.'],['Número',String(denuncias[0].id)],['Cuándo',fechaYHora(denuncias[0].at)+'.']]
      :[...[...cuenta].map(([texto,veces])=>[String(veces),texto+'.']),['La primera',fechaYHora(denuncias[0].at)+'.'],['La última',fechaYHora(denuncias.at(-1).at)+'.']]),
    {título:'Dónde se revisa'},
    `En Supabase, proyecto de Faraday, «SQL Editor»: ${panel}`,
    'Pega esto y pulsa «Run» para ver las que están sin revisar:',
    "select id, created_at, kind, reason, name, body, note from public.reports where status = 'abierta' order by created_at;",
    'Para resolver una, cambia 12 por su número y deja solo la línea que toque:',
    "select public.report_resolve(12, 'descartada'); -- no pasa nada",
    "select public.report_resolve(12, 'retirada'); -- borra el mensaje o la pregunta, o cambia el apodo o el nombre de la liga",
    "select public.report_resolve(12, 'sancionada', 7); -- además, 7 días sin poder escribir",
    'Prometemos revisar cada denuncia en 24 horas.']);
}
