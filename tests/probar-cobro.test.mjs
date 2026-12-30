// Prueba scripts/probar-cobro.mjs por HTTP, sin navegador: el recorrido entero con el Stripe de mentira y con una clave de
// pruebas, que rechaza las claves reales, que ignora las variables de producción y que no sale a la red.
import assert from 'node:assert/strict';
import {PLUS_PRICES} from '../lib/stripe.mjs';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import {arrancar,instrucciones,opciones,CORREO,TITULAR} from '../scripts/probar-cobro.mjs';
import {createSimulado} from '../scripts/stripe/simulado.mjs';

const DAY=86400000,LIVE='sk_live_ClaveDeMentira456',TEST='sk_test_ClaveDePrueba123',GUION='scripts/probar-cobro.mjs';
// Cualquier petición que no sea a este ordenador es un fallo.
const red=globalThis.fetch,fuera=[];
globalThis.fetch=(url,init)=>{const {hostname}=new URL(url?.url||url);if(hostname!=='127.0.0.1'){fuera.push(hostname);throw Error('Sin red en las pruebas')}return red(url,init)};

// Un navegador de mentira: guarda las galletas y no sigue las redirecciones.
function navegador(origen){
  const galletas=new Map();
  async function ir(url,{form,json}={}){
    const post=form||json,res=await fetch(new URL(url,origen),{method:post?'POST':'GET',redirect:'manual',body:json?JSON.stringify(json):undefined,
      headers:{Cookie:[...galletas].map(([a,b])=>`${a}=${b}`).join('; '),...(post?{Origin:origen}:{}),...(json?{'Content-Type':'application/json'}:{})}});
    for(const una of res.headers.getSetCookie()){const [,nombre,valor]=/^([^=]+)=([^;]*)/.exec(una);galletas.set(nombre,valor)}
    const texto=await res.text();return {status:res.status,texto,a:res.headers.get('location'),dato:res.headers.get('content-type')?.includes('json')?JSON.parse(texto):null};
  }
  return {ir,progreso:(action,más={})=>ir('/api/progreso',{json:{action,...más}}),
    async entrar(){assert.equal((await ir('/api/auth/codigo',{json:{email:CORREO}})).status,200);assert.equal((await ir('/api/auth/verificar',{json:{email:CORREO,code:'000000'}})).status,200);
      // Como el juego: al entrar guarda el progreso.
      assert.equal((await this.progreso('guardar',{state:{v:1,xp:0},delta:0})).status,200)},
    async plus(){const {status,dato}=await this.progreso('estado');assert.equal(status,200);return dato}};
}

// Las claves reales se rechazan sin llamar a nadie y sin repetirlas.
{
  let llamadas=0;for(const clave of [LIVE,'rk_live_ClaveDeMentira456'])await assert.rejects(arrancar({clave,puerto:0,fetch:async()=>{llamadas++}}),error=>/REAL/.test(error.message)&&!error.message.includes(clave));
  assert.equal(llamadas,0);await assert.rejects(arrancar({clave:'cualquiera',puerto:0}),/no es una clave/);
  const orden=spawnSync(process.execPath,[GUION],{encoding:'utf8',timeout:20000,env:{...process.env,STRIPE_SECRET_KEY:LIVE}});
  assert.equal(orden.status,1);assert.match(orden.stderr,/REAL/);assert.ok(!(orden.stdout+orden.stderr).includes(LIVE));
  assert.throws(()=>opciones([TEST]),error=>/historial/.test(error.message)&&!error.message.includes(TEST));
  assert.throws(()=>opciones(['--puerto','x']),/puerto/);assert.throws(()=>opciones(['--otra']),/opciones/);
  assert.deepEqual(opciones(['--stripe','--puerto','4451']),{stripe:true,puerto:4451,ayuda:false,venta:'abierta'});assert.equal(opciones(['--cerrada']).venta,'');
  assert.match(instrucciones('http://127.0.0.1:4450',false),/4242 4242 4242 4242[\s\S]*4000 0000 0000 0002[\s\S]*4000 0027 6000 3184/);assert.match(instrucciones('http://127.0.0.1:4450',true),/000000/);
}

// Las variables de Supabase apuntan a un servidor trampa: nadie lo llama en todo el recorrido.
let trampa=0;const cepo=http.createServer((req,res)=>{trampa++;res.end('{}')});await new Promise(listo=>cepo.listen(0,'127.0.0.1',listo));
const ponerVariables=()=>Object.assign(process.env,{SUPABASE_URL:`http://127.0.0.1:${cepo.address().port}`,SUPABASE_SECRET_KEY:'mentira',STRIPE_SECRET_KEY:LIVE,STRIPE_PRICE_ID:'price_de_produccion',LEGAL_NOMBRE:'De producción',BREVO_API_KEY:'de-produccion'});

// Con el Stripe de mentira: alta anual, ya soy Plus, renovar, cobro fallido, arreglarlo, baja y final, devolver y desistir.
{
  ponerVariables();
  const prueba=await arrancar({puerto:0,decir(){}}),yo=navegador(prueba.origen),{falso}=prueba;
  assert.ok(fs.existsSync(prueba.datos));for(const una of ['SUPABASE_URL','SUPABASE_SECRET_KEY','STRIPE_SECRET_KEY','LEGAL_NOMBRE','BREVO_API_KEY'])assert.equal(process.env[una],undefined);
  assert.equal((await yo.ir('/')).status,200);
  const panel=async()=>(await yo.ir('/prueba')).texto,pulsar=async nombre=>{const r=await yo.ir('/prueba/'+nombre,{form:true});assert.deepEqual([r.status,r.a],[303,'/prueba']);return await panel()};
  assert.match(await panel(),/DE MENTIRA[\s\S]*Todavía no hay suscripción/);assert.match(await pulsar('baja'),/No hay ninguna suscripción en marcha/);assert.match(await pulsar('devolver'),/ningún cobro/);

  await yo.entrar();const antes=await yo.plus();assert.deepEqual([antes.plus,antes.billing.enabled,antes.billing.managed,antes.billing.prices.year.amount],[false,true,false,999]);
  const abierta=await yo.progreso('suscribirse',{plan:'year',acepto:true}),pago=abierta.dato.url;assert.ok(pago.startsWith(prueba.origen+'/simulado/pago/'),pago);
  assert.match((await yo.ir(pago)).texto,/DE MENTIRA[\s\S]*9,99 €[\s\S]*cada año/);
  // Rechazada y confirmación sin aceptar: no se cobra y la página sigue abierta.
  const no=await yo.ir(pago+'/rechazada',{form:true});assert.match((await yo.ir(no.a)).texto,/Pago rechazado/);assert.equal((await yo.plus()).plus,false);
  const banco=await yo.ir(pago+'/autenticar',{form:true});assert.match((await yo.ir(banco.a)).texto,/confirmar el pago/);assert.equal((await yo.plus()).plus,false);
  const sí=await yo.ir(pago+'/buena',{form:true});assert.deepEqual([sí.status,sí.a],[303,prueba.origen+'/?suscripcion=ok']);
  const alta=await yo.plus();assert.deepEqual([alta.plus,alta.billing.managed],[true,true]);assert.ok(alta.plusUntil>falso.ahora()+365*DAY);
  assert.match((await yo.ir(pago)).texto,/ya está cerrada/);assert.equal((await yo.progreso('suscribirse',{plan:'year',acepto:true})).status,409);
  assert.match(await panel(),/activa, 9,99 € al año[\s\S]*tiene Plus hasta/);
  // El correo de confirmación se ve en el panel, con el titular de mentira, que sale también en los términos. No se manda.
  assert.deepEqual(prueba.correos.map(uno=>[uno.to[0].email,uno.subject]),[[CORREO,'Ya tienes Faraday Plus']]);assert.ok(prueba.correos[0].textContent.includes(prueba.origen+'/')&&prueba.correos[0].textContent.includes(TITULAR.domicilio));
  assert.match(await panel(),/<iframe sandbox title="Ya tienes Faraday Plus"/);assert.ok((await yo.ir('/legal/terminos.html')).texto.includes(TITULAR.nombre));

  assert.match(await pulsar('periodo'),/ha tocado renovar/);const renovada=await yo.plus();assert.ok(renovada.plus&&renovada.plusUntil>alta.plusUntil+360*DAY);
  assert.match(prueba.correos.at(-1).subject,/^Tu Plus anual se renueva el/);assert.equal(prueba.correos.length,2);

  // Cobro fallido: tres días de margen, y al pagar vuelve el periodo entero.
  assert.match(await pulsar('fallo'),/ha fallado/);const margen=await yo.plus();assert.ok(margen.plus&&margen.plusUntil<=falso.ahora()+3*DAY);
  const portal=(await yo.progreso('gestionar-suscripcion')).dato.url;assert.ok(portal.startsWith(prueba.origen+'/simulado/portal/'),portal);
  assert.match((await yo.ir(portal)).texto,/sin pagar[\s\S]*Cambiar la tarjeta y pagar/);assert.equal((await yo.ir(portal+'/tarjeta',{form:true})).status,303);
  assert.ok((await yo.plus()).plusUntil>falso.ahora()+300*DAY);

  // Baja en el portal: sigue hasta el final pagado, se puede deshacer y, al llegar la fecha, se acaba.
  await yo.ir(portal+'/baja',{form:true});assert.match((await yo.ir(portal)).texto,/De baja: termina[\s\S]*No cancelar/);assert.equal((await yo.plus()).plus,true);
  await yo.ir(portal+'/seguir',{form:true});assert.match((await yo.ir(portal)).texto,/Se renueva el/);
  await yo.ir(portal+'/baja',{form:true});assert.match(await pulsar('fallo'),/ya no hay cobro/);assert.equal((await yo.plus()).plus,true);
  assert.match(await pulsar('periodo'),/ya no debe tener Plus[\s\S]*no tiene Plus/);assert.equal((await yo.plus()).plus,false);

  // Quien vuelve paga con el mismo cliente. Si nadie arregla la tarjeta, tras los reintentos se queda sin Plus.
  const otra=(await yo.progreso('suscribirse',{plan:'month',acepto:true})).dato.url;await yo.ir(otra+'/buena',{form:true});assert.equal(falso.ver('customer').length,1);assert.equal((await yo.plus()).plus,true);
  await pulsar('fallo');await pulsar('dias3');assert.match(await pulsar('mes'),/no tiene Plus/);assert.equal((await yo.plus()).plus,false);

  // Devolver el cobro en Stripe quita Plus y cancela. Desistir, con la cuenta o con el enlace del correo, también.
  const contratar=async()=>{const {url}=(await yo.progreso('suscribirse',{plan:'year',acepto:true})).dato;await yo.ir(url+'/buena',{form:true});assert.equal((await yo.plus()).plus,true)};
  await contratar();assert.match(await pulsar('devolver'),/Devueltos 9,99 €[\s\S]*terminada[\s\S]*no tiene Plus/);assert.equal((await yo.plus()).plus,false);assert.equal(falso.ver('refund').length,1);
  await contratar();assert.ok((await yo.plus()).billing.desistir.hasta>falso.ahora());const enlace=/#t=(\S+)/.exec(prueba.correos.at(-1).textContent)[1];
  assert.equal((await yo.progreso('desistir-ver')).dato.estado,'abierto');const hecho=await yo.progreso('desistir',{enlace,nombre:'Nombre de Mentira',correo:CORREO});
  assert.deepEqual([hecho.dato.estado,hecho.dato.terminado,hecho.dato.enviado],['hecho',true,true]);assert.equal((await yo.plus()).plus,false);await prueba.leer();
  assert.equal(falso.ver('refund').length,2);assert.equal(prueba.correos.filter(uno=>/desistimiento/.test(uno.subject)).length,1);assert.equal((await yo.ir('/legal/desistir.html')).status,200);

  // Los botones solo valen desde estas páginas; un aviso sin firma no entra.
  assert.equal((await fetch(prueba.origen+'/prueba/ya',{method:'POST',headers:{Origin:'https://otra.example.test'}})).status,403);
  assert.equal((await fetch(prueba.origen+'/api/stripe',{method:'POST',body:'{}'})).status,400);
  assert.equal((await yo.ir('/simulado/pago/no-existe')).status,404);
  await prueba.cerrar();assert.equal(fs.existsSync(prueba.datos),false,'Al cerrar se borran los datos');
}

// Con clave de pruebas: la dirección de pago es la de Stripe y los avisos se leen con GET /v1/events. Hace de Stripe el simulado.
{
  ponerVariables();
  const stripe=createSimulado({clave:TEST}),dicho=[];let caído=false;
  const prueba=await arrancar({clave:TEST,puerto:0,cada:20,decir:línea=>dicho.push(línea),fetch:async(url,init)=>{assert.equal(new URL(url).hostname,'api.stripe.com');if(caído)throw Error('sin red con '+TEST);return stripe.fetch(url,init)}}),yo=navegador(prueba.origen);
  const esperar=async mira=>{for(let i=0;i<150;i++){if(await mira())return;await new Promise(listo=>setTimeout(listo,20))}assert.fail('No ha llegado')};
  assert.equal(stripe.ver('price').length,2);assert.equal(stripe.ver('webhook_endpoint').length,0);
  await yo.entrar();const {url}=(await yo.progreso('suscribirse',{plan:'year',acepto:true})).dato;assert.match(url,/^https:\/\/checkout\.stripe\.test\//);
  const {subscription}=stripe.pagar(url.split('/').pop());await esperar(async()=>(await yo.plus()).plus);
  assert.ok(stripe.llamadas.some(una=>una.method==='GET'&&una.path==='/events'));
  await esperar(()=>dicho.some(línea=>/checkout\.session\.completed/.test(línea)));
  const panel=(await yo.ir('/prueba')).texto;assert.match(panel,/PRUEBAS[\s\S]*activa/);assert.ok(!panel.includes('/prueba/periodo'));assert.equal((await yo.ir('/prueba/periodo',{form:true})).status,404);
  assert.equal((await yo.ir('/simulado/pago/x')).status,404,'Sin páginas de mentira');
  // Cada aviso se entrega una vez; un corte se dice una vez, sin la clave, y se sigue.
  caído=true;await esperar(()=>dicho.some(línea=>/se sigue intentando/.test(línea)));await new Promise(listo=>setTimeout(listo,100));caído=false;
  assert.equal(dicho.filter(línea=>/se sigue intentando/.test(línea)).length,1);
  await yo.ir('/prueba/devolver',{form:true});assert.equal(stripe.ver('refund').length,1);
  await esperar(()=>stripe.ver('subscription',subscription).status==='canceled');await esperar(async()=>!(await yo.plus()).plus);
  assert.equal(dicho.filter(línea=>/checkout\.session\.completed/.test(línea)).length,1);assert.ok(!dicho.join('\n').includes(TEST));
  await prueba.cerrar();
}

// Con la venta cerrada (--cerrada): precios de referencia y sin alta, pero los términos siguen con el formulario para quien ya compró.
{
  const prueba=await arrancar({puerto:0,venta:'',decir(){}}),yo=navegador(prueba.origen);await yo.entrar();
  assert.deepEqual([(await yo.progreso('plan-precios')).dato,(await yo.plus()).billing],[{enabled:false,prices:{...PLUS_PRICES}},{enabled:false,price:null,prices:{...PLUS_PRICES},managed:false}]);const r=await yo.progreso('suscribirse',{plan:'year',acepto:true});assert.deepEqual([r.status,r.dato.code],[503,'cobro']);
  const términos=(await yo.ir('/legal/terminos.html')).texto;assert.match(términos,/Ahora mismo Plus no se vende/);assert.match(términos,/Formulario de desistimiento/);await prueba.cerrar();
}

// El puerto ocupado se dice claro.
await assert.rejects(arrancar({puerto:cepo.address().port,decir(){}}),/está ocupado/);
assert.equal(trampa,0,'Nadie ha llamado a Supabase');assert.deepEqual(fuera,[]);
await new Promise(listo=>cepo.close(listo));globalThis.fetch=red;
console.log('ok: probar el cobro en local, con Stripe de mentira y con clave de pruebas');
