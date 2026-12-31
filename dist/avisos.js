// Los avisos. Los del propio jugador (reto, racha…) solo existen en la app: los programa el teléfono y nada sale de él. Los de amigos y
// duelos los manda el servidor (lib/avisos.mjs) y valen también en la web, donde esta pantalla solo aparece si el servidor los tiene
// encendidos, hay cuenta y el navegador puede recibirlos.
// Primero va el planificador, sin página ni teléfono (entra el estado y la hora, salen los avisos: tests/avisos.test.mjs); después, lo
// que los programa, los de amigos, la pantalla «Avisos» del menú y la invitación al acabar el reto.
(()=>{
  const t=window.I18n?.de('avisos')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const MADRID='Europe/Madrid',H=60,MAÑANA=9*H,NOCHE=21*H,TARDE=20*H+30,SEIS=18*H,DOS_HORAS=72e5;
  // Los días sin entrar en los que se avisa. Después del 21, silencio hasta que se vuelva a abrir la app.
  const DÍAS=[0,1,2,3,4,5,6,7,10,14,21];
  // Quién se queda el hueco del día. El reto va el último: los demás salen de vez en cuando y, si no, no saldrían nunca.
  const ORDEN=['racha','liga','premio','ascension','reto'];
  // Las frases tienen que ser ciertas aunque lleguen tarde o el reto ya esté jugado en la web: ni «te falta» ni «te espera».
  const FRASES={
    reto:[
      [t('El reto del día está servido'),t('Tres preguntas. La calculadora no ayuda, lo hemos mirado.')],
      [t('Hora de calcular a ojo'),t('El reto del día trae tres cifras que nadie se sabe de memoria.')],
      [t('¿Cuánto te acercas?'),t('Tres preguntas y mucha intuición. El reto del día no pide más.')],
      [t('Faraday sabía pocas matemáticas'),t('Y mira hasta dónde llegó. El reto del día va de eso.')],
      [t('Tres cifras buscan a alguien con ojo'),t('El reto del día se juega sin fórmulas.')],
      [t('Se admite contar con los dedos'),t('En el reto del día lo importante es acercarse.')],
      [t('Tu instinto tiene trabajo'),t('Tres preguntas en el reto del día. Perfeccionistas, respirad hondo.')],
      [t('¿Miles o millones?'),t('El reto del día suele empezar por esa duda.')],
      [t('Un chispazo al día'),t('Tres preguntas, minuto y medio como mucho para cada una.')],
      [t('Equivocarse también tiene su gracia'),t('En el reto del día, sobre todo si es por mil.')],
      [t('Aquí nadie pide decimales'),t('El reto del día se conforma con que andes cerca.')],
      [t('Todos conocemos a alguien que lo sabe todo'),t('El reto del día trae tres cifras para comprobarlo.')]],
    racha:[
      [t('{n} días con la luz encendida'),t('El reto del día mantiene la corriente.')],
      [t('Dejaste la racha en {n} días'),t('Tres cifras y sigue dando chispas.')],
      [t('{n} días seguidos: corriente continua'),t('El reto del día es el siguiente tramo de cable.')],
      [t('Tu contador marcó {n} días'),t('Con el reto del día se suma otro.')],
      [t('{n} días sin apagones'),t('El reto del día se hace en lo que tarda un café.')],
      [t('Una racha de {n} días no se improvisa'),t('Las respuestas del reto del día, en cambio, sí.')],
      [t('{n} días: Faraday tomaría apuntes'),t('El reto del día trae tres cifras más para la libreta.')],
      [t('Batería de la racha: {n} días'),t('Se recarga con el reto del día.')],
      [t('{n} días afinando el ojo'),t('El reto del día es buen sitio para seguir.')]],
    liga:[
      [t('Tu liga echa el cierre'),t('La clasificación se apaga {cierre}. El reto del día cuenta.')],
      [t('Final de semana en la liga'),t('Gana la media más baja, y se decide {cierre}.')],
      [t('Jornada de liga'),t('Sin césped ni árbitro, solo el reto del día. Cierra {cierre}.')],
      [t('Recuento en tu liga'),t('Se cierra {cierre} y la semana siguiente empieza de cero.')],
      [t('La liga baja la persiana'),t('Será {cierre}. El último reto de la semana también puntúa.')],
      [t('Último cable de la semana'),t('La liga cierra {cierre}. Las remontadas no necesitan enchufe.')]],
    premio:[
      [t('¿Queda algún cofre cerrado?'),t('En tu perfil se ve. Ellos solos no se abren.')],
      [t('Los cofres no caducan'),t('Pero dentro está muy oscuro. Mira si te queda alguno.')],
      [t('Un cofre cerrado es un misterio'),t('Por si te queda alguno, están en tu perfil.')],
      [t('Schrödinger tenía un gato. Tú, cofres'),t('Hasta que no se abren, no se sabe qué hay.')],
      [t('Se oyen ruiditos en tu perfil'),t('Puede ser un cofre sin abrir. O el avatar bailando.')],
      [t('Revisión de cofres'),t('Pasa por tu perfil, por si quedó alguno cerrado.')]],
    ascension:[
      [t('Hay Ascensión del día'),t('El vértigo va incluido.')],
      [t('Hoy también se puede subir'),t('La Ascensión del día está abierta. No hace falta casco.')],
      [t('Ascensión nueva cada día'),t('La de hoy ya tiene las escaleras puestas.')],
      [t('Las alturas han cambiado de preguntas'),t('Hay Ascensión del día. Las respuestas obvias suben poco.')],
      [t('Se busca respuesta que no se le ocurra a nadie'),t('En la Ascensión del día, eso es lo que más sube.')],
      [t('Ascensor averiado. Ascensión, no'),t('La del día está lista para quien quiera subir.')]],
  };

  // ---------- Fechas ----------
  // Un día es «AAAA-MM-DD» y una hora, los minutos desde las 0:00. El reto, la racha y las ligas van con el día de Madrid; los
  // avisos, con el reloj del teléfono.
  const relojes={};
  function partes(ms,zona){
    const dicho=(relojes[zona]??=new Intl.DateTimeFormat('en-CA',{timeZone:zona,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})).formatToParts(ms);
    const de=tipo=>dicho.find(uno=>uno.type===tipo).value;return {dia:`${de('year')}-${de('month')}-${de('day')}`,min:+de('hour')*H+ +de('minute')};
  }
  const utc=(dia,min=0)=>Date.parse(dia+'T00:00:00Z')+min*6e4,sumar=(dia,n)=>new Date(utc(dia)+n*864e5).toISOString().slice(0,10),semana=dia=>new Date(utc(dia)).getUTCDay();
  const entre=(a,b)=>Math.round((utc(b)-utc(a))/864e5);
  function instante(dia,min,zona){
    const quiero=utc(dia,min),desfase=ms=>{const {dia:d,min:m}=partes(ms,zona);return utc(d,m)-Math.floor(ms/6e4)*6e4};
    // Si se repite una hora, cuenta la primera. Si se salta, se retrasa el aviso lo que dure el salto.
    const antes=quiero-desfase(quiero-864e5),después=quiero-desfase(quiero+864e5);
    if(antes===después)return antes;
    for(const ms of [antes,después])if(ms+desfase(ms)===quiero)return ms;
    return Math.max(antes,después);
  }
  const reloj=min=>`${Math.floor(min/H)}:${String(min%H).padStart(2,'0')}`,aLas=min=>{
    const hora=window.I18n?.idioma==='en'?new Intl.DateTimeFormat(window.I18n.locale,{hour:'numeric',minute:'2-digit',timeZone:'UTC'}).format(min*6e4):reloj(min);
    return Math.floor(min/H)===1?t`a la ${hora}`:t`a las ${hora}`;
  };
  // Una hora que nadie ha elegido a mano no suena de noche. Quien juega de madrugada es de los tardíos, no de los madrugadores.
  const deDía=min=>min<4*H||min>TARDE?TARDE:Math.max(MAÑANA,min);
  // La hora a la que suele jugar: la mediana, en cuartos. El día se corta a las 4:00 para que las 23:50 y las 0:10 vayan juntas.
  function mediana(horas){
    if(!horas?.length)return 20*H;
    const lista=horas.map(min=>(min+20*H)%(24*H)).sort((a,b)=>a-b),medio=lista.length>>1,suya=lista.length%2?lista[medio]:(lista[medio-1]+lista[medio])/2;
    return deDía((Math.round(suya/15)*15+4*H)%(24*H));
  }

  // ---------- El plan ----------
  // tipos: {reto:true…} · min y manual: la hora y si se eligió a mano · historial: lo que ya ha sonado, [{dia,tipo,frase}]
  // juego: {jugados:[días de Madrid], ultima:día del teléfono en que jugó por última vez, racha:{count,last}, liga:bool,
  //         cofre:{desde,avisado}, ascension:[días de Madrid]}
  function planificar({ahora,zona,tipos={},min=20*H,manual=false,historial=[],juego={}}){
    const {jugados=[],ultima,racha,liga,cofre,ascension=[]}=juego,hoy=partes(ahora,zona).dia,suya=manual?min:deDía(min),plan=[];
    const enSuDía=(ms,dia)=>{const uno=partes(ms,zona);return uno.dia===dia&&uno.min>=MAÑANA&&uno.min<NOCHE?uno.min:null};
    const cierreLiga=dia=>{const m=partes(instante(dia,MAÑANA,zona),MADRID).dia;return instante(sumar(m,(8-semana(m))%7||7),0,MADRID)};
    const TOCA={
      reto:()=>suya,
      // Solo el día que la puede salvar. Lejos de Madrid ese día se acaba antes que la tarde: entonces, dos horas antes.
      racha(dia){
        if(!(racha?.count>=3)||!racha.last)return null;
        const salva=sumar(racha.last,1),fin=instante(sumar(salva,1),0,MADRID),normal=instante(dia,suya,zona);
        if(normal<fin)return partes(normal,MADRID).dia===salva?suya:null;
        return enSuDía(fin-DOS_HORAS,dia);
      },
      liga(dia){
        if(!liga)return null;
        // A las 18:00 de la última tarde antes del cierre o, donde ese día cierra antes, dos horas antes. Una vez por semana en todo el mundo.
        const cierra=cierreLiga(dia),cerca=ms=>cierra-ms<=18*36e5,tarde=instante(dia,SEIS,zona);
        if(tarde<=cierra-DOS_HORAS)return cerca(tarde)?SEIS:null;
        return cerca(instante(sumar(dia,-1),SEIS,zona))?null:enSuDía(cierra-DOS_HORAS,dia);
      },
      premio:dia=>cofre&&!cofre.avisado&&dia>cofre.desde&&!plan.some(uno=>uno.tipo==='premio')?SEIS:null,
      ascension(dia){
        const antes=[...historial,...plan].filter(uno=>uno.tipo==='ascension').map(uno=>entre(uno.dia,dia));
        if(antes.some(n=>n<3)||antes.filter(n=>n<7).length>1||ascension.filter(uno=>{const n=entre(uno,dia);return n>=0&&n<14}).length<3)return null;
        return ascension.includes(partes(instante(dia,SEIS,zona),MADRID).dia)?null:SEIS;
      },
    };
    const frase=(tipo,dia)=>{
      const lista=FRASES[tipo],usadas=new Set([...historial,...plan].filter(uno=>uno.tipo===tipo&&Math.abs(entre(uno.dia,dia))<7).map(uno=>uno.frase)),turno=utc(dia)/864e5;
      for(let i=0;i<lista.length;i++)if(!usadas.has((turno+i)%lista.length))return (turno+i)%lista.length;
      return -1;
    };
    for(const [i,salto] of DÍAS.entries()){
      const dia=sumar(hoy,salto);
      if(dia===ultima||historial.some(uno=>uno.dia===dia))continue; // Ya ha jugado hoy, o ya ha sonado el de hoy.
      for(const tipo of ORDEN){
        const suyo=tipos[tipo]?TOCA[tipo](dia):null;if(suyo===null)continue;
        const cuando=instante(dia,suyo,zona);if(cuando<=ahora||jugados.includes(partes(cuando,MADRID).dia))continue;
        const cuál=frase(tipo,dia);if(cuál<0)continue;
        const fin=tipo==='liga'?partes(cierreLiga(dia),zona):null,día=uno=>new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{weekday:'long',timeZone:'UTC'}).format(utc(uno));
        const cierre=fin&&(fin.min?t`el ${día(fin.dia)} ${aLas(fin.min)}`:t`el ${día(sumar(fin.dia,-1))} a medianoche`);
        const días=window.I18n?.idioma==='en'?racha?.count?.toLocaleString(window.I18n.locale):racha?.count;
        const [titulo,texto]=FRASES[tipo][cuál].map(una=>una.replace('{n}',días).replace('{cierre}',cierre));
        const real=partes(cuando,zona);if(real.dia!==dia)continue;
        plan.push({id:100+i,tipo,dia,min:real.min,cuando,frase:cuál,titulo,texto});break;
      }
    }
    return plan;
  }

  // ---------- Lo que se guarda ----------
  // «faraday:avisos» es del teléfono: qué ha encendido, a qué hora, qué ha sonado y las invitaciones. «faraday:avisos:cuenta» es de
  // quien juega (a qué hora lo hace, sus cofres) y se va al salir de la cuenta. Al borrarla, community.js se lleva las dos.
  const TELÉFONO='faraday:avisos',CUENTA='faraday:avisos:cuenta',HORA_VIEJA='faraday:app:hora',VISTO_VIEJO='faraday:app:recordatorio';
  const objeto=dato=>dato&&typeof dato==='object'&&!Array.isArray(dato)?dato:{},lista=dato=>Array.isArray(dato)?dato.filter(Boolean):[];
  const leer=clave=>{try{return JSON.parse(localStorage.getItem(clave))}catch{return null}},guardar=(clave,dato)=>{try{localStorage.setItem(clave,JSON.stringify(dato))}catch{}},tirar=clave=>{try{localStorage.removeItem(clave)}catch{}};
  const zona=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||MADRID,esHora=min=>Number.isInteger(min)&&min>=0&&min<24*H,esDía=dia=>/^\d{4}-\d\d-\d\d$/.test(dia);
  function prefs(){
    const suyo=objeto(leer(TELÉFONO)),deLista=dato=>lista(dato).filter(uno=>esDía(uno.dia)&&typeof uno.tipo==='string');
    return {tipos:objeto(suyo.tipos),min:esHora(suyo.min)?suyo.min:null,manual:suyo.manual===true,historial:deLista(suyo.historial),plan:deLista(suyo.plan).filter(uno=>esHora(uno.min)),
      retos:+suyo.retos||0,invita:{veces:0,retos:0,dia:'',racha7:false,fin:false,...objeto(suyo.invita)}};
  }
  const cambiar=hacer=>{const suyo=prefs();hacer(suyo);guardar(TELÉFONO,suyo);return suyo};
  function cuenta(){
    let de=null;try{de=localStorage.getItem('casi-casi:anonymous-player')}catch{}
    const suya=objeto(leer(CUENTA)),ajena=suya.con&&suya.de!==de,buena=ajena?{}:suya; // Lo jugado sin cuenta sigue valiendo al entrar en una.
    return {de,con:!ajena&&!!suya.con||typeof currentAccount!=='undefined'&&!!currentAccount,horas:lista(buena.horas).filter(uno=>esHora(uno.min)),ultima:buena.ultima||'',cofre:buena.cofre&&esDía(buena.cofre.desde)?buena.cofre:null};
  }
  const progreso=()=>objeto(leer('casi-casi:progreso')),propuesta=()=>mediana(cuenta().horas.map(uno=>uno.min)),horaDe=suyo=>suyo.min??propuesta();
  const encendidos=suyo=>ORDEN.some(tipo=>suyo.tipos[tipo]);
  function juego(ahora){
    const suya=cuenta(),{streak,chests,plays}=progreso(),hoy=partes(ahora,MADRID).dia,cofres=Object.values(objeto(chests)).reduce((suma,n)=>suma+(n>0?n:0),0);
    // Un cofre más es un premio nuevo, y desde ese día se cuenta.
    suya.cofre=!cofres?null:!suya.cofre||cofres>suya.cofre.n?{n:cofres,desde:partes(ahora,zona()).dia,avisado:false}:{...suya.cofre,n:cofres};guardar(CUENTA,suya);
    const entero=dia=>{try{return getGuesses({id:dia}).length===3}catch{return false}}; // app.js
    return {jugados:[-1,0,1].map(n=>sumar(hoy,n)).filter(entero),ultima:suya.ultima,racha:streak,liga:lista(leer('casi-casi:ligas:mias')).length>0,cofre:suya.cofre,
      ascension:[...new Set(Object.keys(objeto(plays?.ascension?.seen)).map(clave=>clave.slice(0,10)).filter(esDía))]};
  }

  const Avisos=window.Avisos={push:false,planificar,mediana,FRASES,ir};
  // El sitio del que habla cada aviso. El del reto es la portada, con su botón delante: abrir la pregunta echaría a andar su reloj.
  function ir(tipo){
    const toca=busca=>document.querySelector(busca)?.click();
    if(tipo==='liga')toca('[data-open-league]');
    else if(tipo==='ascension')toca('[data-open-ascension]');
    else if(tipo==='premio')window.Progress?.open?.('cofres');
    else if(tipo==='duelo')toca('[data-open-duel]');
    else if(tipo==='amistad'||tipo==='superado')toca('[data-open-social]');
    else{const reto=[...document.querySelectorAll('[data-play]')].find(uno=>uno.getClientRects().length);reto?.scrollIntoView({block:'center'});reto?.focus({preventScroll:true})}
  }

  const App=window.FaradayApp,Local=window.Capacitor?.Plugins?.LocalNotifications,Remoto=window.Capacitor?.Plugins?.PushNotifications;
  // En un iPhone, Safari solo tiene PushManager si la web está en la pantalla de inicio.
  const Web=!App&&typeof navigator!=='undefined'&&!!navigator.serviceWorker&&!!window.PushManager&&!!window.Notification;
  if(!Web&&!(App&&Local))return;

  // ---------- El teléfono ----------
  // Se programan con la hora del reloj («on», con su fecha) y no con un instante: si se viaja sin abrir la app, las 20:00 siguen
  // siendo las 20:00. Del 1 al 7 son los del recordatorio antiguo, que se repetían cada semana sin fin.
  const nuestro=({id})=>id>=1&&id<=7||id>=100&&id<200,GRUPO={racha:'reto'};
  let cola=Promise.resolve();const enOrden=hacer=>cola=cola.then(hacer).catch(()=>false); // Que un repaso no reponga lo que se está quitando.
  const permiso=async()=>Web?Notification.permission.replace('default','prompt'):(await Local.checkPermissions()).display,puestos=async()=>(await Local.getPending()).notifications.filter(nuestro);
  async function quitar(ids){if(ids.length)await Local.cancel({notifications:ids.map(id=>({id}))})}
  // Quien ya tenía el recordatorio lo conserva con su hora, y el que dijo «Ahora no» ya ha visto una invitación.
  async function migrar(){
    if(leer(TELÉFONO))return;
    const viejo=(await puestos()).find(({id})=>id<=7),antes=objeto(viejo?.extra),hora=objeto(leer(HORA_VIEJA)),de=uno=>uno.hora*H+(uno.minuto||0);
    let visto=null;try{visto=localStorage.getItem(VISTO_VIEJO)}catch{}
    if(!viejo&&!esHora(de(hora))&&!visto)return;
    cambiar(suyo=>{
      const min=[de(antes),de(hora)].find(esHora);if(min!==undefined){suyo.min=min;suyo.manual=true}else if(viejo){suyo.min=20*H;suyo.manual=true}
      if(viejo)suyo.tipos={reto:true,racha:true};
      if(visto&&!viejo)suyo.invita.veces=1;
    });
    tirar(HORA_VIEJA);tirar(VISTO_VIEJO);
  }
  async function aplicar(){
    const ahora=Date.now(),suyo=prefs(),hoy=partes(ahora,zona()).dia,sonó=suyo.plan.filter(uno=>instante(uno.dia,uno.min,zona())<=ahora);
    if(sonó.some(uno=>uno.tipo==='premio')){const suya=cuenta();if(suya.cofre){suya.cofre.avisado=true;guardar(CUENTA,suya)}}
    suyo.historial=[...suyo.historial,...sonó.map(({dia,tipo,frase})=>({dia,tipo,frase}))].filter(uno=>entre(uno.dia,hoy)<30);
    const puede=await permiso()==='granted',plan=puede&&encendidos(suyo)?planificar({ahora,zona:zona(),tipos:suyo.tipos,min:horaDe(suyo),manual:suyo.manual,historial:suyo.historial,juego:juego(ahora)}):[];
    const había=await puestos();await quitar(había.map(({id})=>id).filter(id=>!plan.some(uno=>uno.id===id)));
    if(plan.length)await Local.schedule({notifications:plan.map(({id,tipo,dia,min,titulo,texto})=>{
      const [year,month,day]=dia.split('-').map(Number);
      return {id,title:titulo,body:texto,sound:'default',foreground:false,threadIdentifier:GRUPO[tipo]||tipo,extra:{tipo},schedule:{on:{year,month,day,hour:Math.floor(min/H),minute:min%H}}};
    })});
    // Lo que se haya tocado mientras tanto en la pantalla manda: aquí solo se apunta el plan.
    if(leer(TELÉFONO)||plan.length)cambiar(ahoraMismo=>{ahoraMismo.historial=suyo.historial;ahoraMismo.plan=plan.map(({dia,min,tipo,frase})=>({dia,min,tipo,frase}))});
    if(puede&&encendidos(suyo))await Local.removeAllDeliveredNotifications();
    if(pantalla?.open)pintar();
    return true;
  }
  let espera=0;
  const repasar=()=>{clearTimeout(espera);espera=0;return enOrden(aplicar)},pronto=()=>{clearTimeout(espera);espera=setTimeout(repasar,400)};
  // Encender pide el permiso, y solo entonces. false = el teléfono no deja.
  function encender(tipos,min){
    return enOrden(async()=>{
      if((await Local.requestPermissions()).display!=='granted')return false;
      cambiar(suyo=>{for(const uno of tipos)suyo.tipos[uno]=true;suyo.min=min??horaDe(suyo);suyo.invita.fin=true});await aplicar();return true;
    });
  }
  async function apagar(tipos){
    const previos=prefs().tipos;
    const nuevo=cambiar(suyo=>{for(const uno of tipos)delete suyo.tipos[uno];suyo.invita.fin=true});
    const leídos=prefs().tipos;
    if(tipos.some(tipo=>leídos[tipo])){
      // Al apagar todo con el almacenamiento lleno, retirar también el plan que se leería al volver.
      if(!encendidos(nuevo)){
        clearTimeout(espera);
        await enOrden(async()=>{await quitar((await puestos()).map(({id})=>id));tirar(TELÉFONO);guardar(TELÉFONO,{...nuevo,plan:[]})});
      }
      throw Error(t('No se ha podido guardar el cambio. Libera espacio y vuelve a intentarlo.'));
    }
    if(await repasar())return true;
    cambiar(suyo=>{for(const uno of tipos)if(previos[uno])suyo.tipos[uno]=true});
    throw Error(t('El iPhone no ha confirmado el cambio. Inténtalo de nuevo.'));
  }
  const ponerHora=min=>{cambiar(suyo=>{suyo.min=min;suyo.manual=true});return repasar()};
  // Al borrar la cuenta (auth.js, por FaradayApp.recordatorio): ni un aviso ni un dato.
  const olvidar=()=>{clearTimeout(espera);soltar();return enOrden(async()=>{tirar(TELÉFONO);tirar(CUENTA);await quitar((await puestos()).map(({id})=>id));return true})};
  Object.assign(Avisos,{repasar,encender,apagar,ponerHora,olvidar,abrir,estado:async()=>({permiso:await permiso(),tipos:{...prefs().tipos},min:horaDe(prefs()),plan:prefs().plan})});

  // ---------- Los de amigos y duelos ----------
  // Qué tipos quiere lo guarda el servidor, para todos los aparatos de la cuenta. Aquí, en «faraday:avisos:push», solo que este está
  // apuntado, de quién, a dónde llegan y en qué zona: si algo cambia, se vuelve a apuntar.
  const AMIGAS=['duelo','amistad','superado'],PUSH='faraday:avisos:push';
  let amigas={},otros=false,servidor=null,turno=0,cuentaActiva=null;
  const quién=()=>{try{return localStorage.getItem('casi-casi:anonymous-player')}catch{return null}};
  async function pedir(action,resto={}){
    const player=cuentaActiva;
    if(!player||player!==quién())throw Error(t('La cuenta ha cambiado. Vuelve a abrir el juego.'));
    const r=await fetch('/api/avisos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,player,...resto}),signal:AbortSignal.timeout(8000)}),dicho=await r.json().catch(()=>({}));
    if(player!==cuentaActiva||player!==quién())throw Error(t('La cuenta ha cambiado. Vuelve a abrir el juego.'));
    if(r.status===401){await mirar(false);if(Web)pantalla?.close()}
    if(!r.ok)throw Error(dicho.error||t('No se ha podido guardar. Inténtalo de nuevo.'));return dicho;
  }
  const suscripción=async()=>(await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();
  const enBytes=texto=>Uint8Array.from(atob(texto.replaceAll('-','+').replaceAll('_','/')),uno=>uno.charCodeAt(0));
  // Apunta el aparato en su servicio de avisos (el del navegador o el de Apple) y dice a dónde hay que mandarlos.
  async function apuntar(){
    if(Web){
      const registro=await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
      const clave=enBytes(servidor.web);let una=await registro.pushManager.getSubscription();
      const suya=una?.options?.applicationServerKey;
      if(suya&&String(new Uint8Array(suya))!==String(clave)){await una.unsubscribe();una=null} // Han cambiado las claves del servidor.
      una??=await registro.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:clave});
      const {endpoint,keys}=una.toJSON();return {tipo:'web',destino:endpoint,p256dh:keys.p256dh,auth:keys.auth};
    }
    return await new Promise((bien,mal)=>{
      const oídos=[],fin=(hacer,dato)=>{clearTimeout(plazo);for(const uno of oídos)Promise.resolve(uno).then(oído=>oído?.remove?.()).catch(()=>{});hacer(dato)};
      const plazo=setTimeout(()=>fin(mal,Error(t('El iPhone no contesta. Inténtalo de nuevo.'))),10000);
      oídos.push(Remoto.addListener('registration',({value})=>fin(bien,{tipo:'ios',destino:value})),Remoto.addListener('registrationError',()=>fin(mal,Error(t('El iPhone no ha podido activar los avisos.')))));
      Promise.resolve(Remoto.register()).catch(error=>fin(mal,error));
    });
  }
  async function alta(tipos,cuenta=cuentaActiva){
    if(!cuenta||cuenta!==cuentaActiva)return false;
    const aparato=await apuntar();
    if(cuenta!==cuentaActiva)return false;
    const dicho=await pedir('alta',{aparato,zona:zona(),...(tipos&&{tipos})});
    otros=false;amigas=dicho.aparato?dicho.tipos:{};
    if(dicho.aparato)guardar(PUSH,{de:quién(),destino:aparato.destino,zona:zona(),dia:partes(Date.now(),zona()).dia});else await soltar();
    return dicho.aparato;
  }
  // Este aparato deja de recibirlos: al salir, al borrar la cuenta, si entra otra o con todo apagado. En el servidor ya se ha borrado
  // con la cookie del aparato; aquí se corta también en el navegador.
  async function soltar(){
    amigas={};tirar(PUSH);
    try{if(Web)await (await suscripción())?.unsubscribe();else await Remoto?.unregister?.()}catch{}
  }
  // El permiso se pide en el mismo toque, antes de esperar a nada: Safari no lo admite después.
  function encenderAmigas(tipos){
    const cuenta=cuentaActiva;turno++;
    const dado=Web?Notification.requestPermission():Promise.resolve(Remoto.requestPermissions()).then(({receive})=>receive);
    return Promise.resolve(dado).then(puede=>puede==='granted'&&alta(tipos,cuenta));
  }
  async function apagarAmigas(tipos){
    if(!Avisos.push||!tipos.some(tipo=>amigas[tipo])&&tipos!==AMIGAS)return;
    turno++;
    const dicho=await pedir('tipos',{tipos:Object.fromEntries(tipos.map(tipo=>[tipo,false]))});
    otros=!dicho.aparato&&Object.values(dicho.tipos).some(Boolean);
    if(dicho.aparato)amigas=dicho.tipos;else await soltar();
  }
  // Al saber quién juega: si aquí puede haber avisos de amigos y si este aparato está apuntado a su nombre.
  async function mirar(conCuenta){
    const mío=++turno,suyo=leer(PUSH);if(!Web&&!Remoto)return;
    cuentaActiva=conCuenta?quién():null;otros=false;
    if(!conCuenta||suyo&&suyo.de!==cuentaActiva){amigas={};if(suyo)await soltar()}
    if(conCuenta&&!servidor)try{const r=await fetch('/api/avisos',{signal:AbortSignal.timeout(8000)});if(r.ok)servidor=await r.json()}catch{}
    if(mío!==turno)return;
    Avisos.push=!!conCuenta&&!!(Web?servidor?.web:servidor?.ios);enMenú();
    const apuntado=leer(PUSH);
    if(Avisos.push&&(apuntado||pantalla?.open))try{
      await actualizar(mío,apuntado);
    }catch{} // Sin red: se mira en la próxima visita.
    if(pantalla?.open)pintar();
  }
  async function actualizar(mío,apuntado){
    const permitido=await permiso()==='granted';if(mío!==turno)return;
    let dicho=await pedir(apuntado&&!permitido?'baja':'estado');if(mío!==turno)return;
    if(!permitido&&dicho.aparato){dicho=await pedir('baja');if(mío!==turno)return}
    otros=!dicho.aparato&&Object.values(dicho.tipos).some(Boolean);
    if(!dicho.aparato){if(apuntado)await soltar();else amigas={};return}
    amigas=dicho.tipos;
    if(!permitido||!apuntado)return;
    const sub=Web&&await suscripción(),clave=sub?.options?.applicationServerKey;
    const vale=apuntado.zona===zona()&&entre(apuntado.dia,partes(Date.now(),zona()).dia)<7&&(!Web||sub?.endpoint===apuntado.destino&&(!clave||String(new Uint8Array(clave))===String(enBytes(servidor.web))));
    if(!vale&&mío===turno)await alta();
  }
  // community.js guarda el nuevo jugador justo después de emitir el evento.
  document.addEventListener('faraday:cuenta',({detail})=>{Promise.resolve().then(()=>mirar(!!detail.account)).catch(()=>{})});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cuentaActiva&&cuentaActiva===quién())mirar(true).catch(()=>{})});
  // community.js puede haberlo sabido antes de cargarse esto. Con syncTries no ha contestado aún: no se toca nada.
  if(typeof playerReady!=='undefined')playerReady.then(()=>{if(!turno&&!syncTries)return mirar(!!currentAccount)}).catch(()=>{});
  if(!Web){enOrden(migrar);repasar()}

  if(!Web){
  document.addEventListener('faraday:app',repasar); // Al volver y al irse: también se entera ahí del cambio de zona horaria.
  for(const nombre of ['faraday:progreso','faraday:dia','faraday:liga'])document.addEventListener(nombre,pronto);
  document.addEventListener('faraday:cuenta',({detail})=>{if(!detail.account&&!detail.available)tirar(CUENTA);pronto()}); // Sin «available» es que ha salido.
  document.addEventListener('faraday:view',({detail})=>{
    if(detail.view!=='result'||!detail.fresh||detail.mode!=='daily'||activeDay?.practice||getGuesses(activeDay).length<3)return;
    const {dia,min}=partes(Date.now(),zona()),suya=cuenta();
    suya.horas=[...suya.horas.filter(uno=>uno.dia!==dia),{dia,min}].slice(-14);suya.ultima=dia;guardar(CUENTA,suya);
    cambiar(suyo=>{suyo.retos++});repasar();
  });
  }

  // ---------- La pantalla «Avisos» ----------
  const RAYO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.6 2 4.8 13.4h5.9L9.4 22l9.2-12h-6.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  const CAMPANA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V10.5a6 6 0 0 1 12 0V16l1.6 2H4.4z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg>';
  const MÍOS=[['reto',t('Reto del día'),t('A tu hora, si aún no has jugado')],['racha',t('Racha en peligro'),t('Desde 3 días seguidos')],['liga',t('Tu liga cierra'),t('El domingo por la tarde')],['premio',t('Cofres sin abrir'),t('Una vez por premio, al día siguiente')],['ascension',t('Ascensión nueva'),t('Dos por semana, si sueles jugarla')]];
  const AMIGOS=[['duelo',t('Te retan a un duelo'),t('Solo tus amigos')],['amistad',t('Solicitudes de amistad'),t('Todas juntas en un aviso')],['superado',t('Te han superado'),t('Un resumen, si ya has jugado')]];
  const caja=(etiqueta,clase,html)=>{const uno=document.createElement(etiqueta);uno.className=clase;uno.innerHTML=html;return uno};
  const fila=([tipo,nombre,nota])=>`<button type="button" class="avisos-fila" role="switch" aria-checked="false" data-tipo="${tipo}"><span><b>${nombre}</b><small>${nota}</small></span><span class="app-interruptor" aria-hidden="true"><i>${RAYO}</i></span></button>`;
  const NEGADO=Web?t('Este navegador tiene apagados los avisos de Faraday.'):t('El iPhone tiene apagados los avisos de Faraday.');
  let pantalla=null,calma=0;
  function montar(){
    if(pantalla)return pantalla;
    const míos=`<h3>${t('Mi juego')}</h3><div class="avisos-grupo">${MÍOS.slice(0,2).map(fila).join('')}<label class="avisos-hora" hidden><span><b>${t('A qué hora')}</b><small></small></span><input type="time" required></label>${MÍOS.slice(2).map(fila).join('')}</div>`;
    pantalla=caja('dialog','avisos',`<button type="button" class="avisos-cerrar" data-cerrar aria-label="${t('Cerrar')}"><i class="icon-x" aria-hidden="true"></i></button>
<header><span class="app-aviso-icono">${CAMPANA}</span><div><h2 id="avisos-titulo" tabindex="-1" autofocus>${t('Avisos')}</h2><p class="avisos-proximo"></p></div></header>
<section class="avisos-negado" tabindex="-1" hidden><p><b>${NEGADO}</b> ${Web?t('Ábrelos en los permisos de esta página, junto a la dirección, y vuelve a intentarlo.</p>'):t('Toca «Abrir Ajustes», entra en Notificaciones y activa «Permitir notificaciones».</p><button type="button" data-ajustes>Abrir Ajustes</button>')}</section>
${Web?'':míos}<div class="avisos-amigos" hidden><h3>${t('Amigos y duelos')}</h3><div class="avisos-grupo">${AMIGOS.map(fila).join('')}</div><p class="avisos-nota">${t('Dos de amigos al día, como mucho, en todos los aparatos donde los enciendas. Verás el nombre de tu amigo, nunca sus mensajes. Para mandarlos guardamos la dirección de avisos de este aparato y su zona horaria.')}</p></div>
<p class="avisos-nota">${Web?t('De 21:00 a 9:00, silencio.'):t('Uno de tu juego al día, como mucho. De 21:00 a 9:00, silencio, salvo que elijas tú esa hora.')}</p>
<button type="button" class="avisos-todos" data-todos>${t('Apagar todos')}</button><p class="sr-only" role="status"></p>`);
    pantalla.setAttribute('aria-labelledby','avisos-titulo');document.body.append(pantalla);
    const hora=pantalla.querySelector('input'),decir=texto=>{pantalla.querySelector('[role=status]').textContent=texto};
    const avisar=error=>{const nota=pantalla.querySelector('.avisos-proximo');nota.textContent=error?.name==='Error'&&error.message||t('No se ha podido guardar. Inténtalo de nuevo.');decir(nota.textContent)};
    pantalla.addEventListener('click',async({target})=>{
      if(target===pantalla||target.closest('[data-cerrar]'))return pantalla.close();
      if(target.closest('[data-ajustes]'))return App.abrirWeb('app-settings:');
      if(target.closest('[data-todos]')){
        if(pantalla.inert)return;
        pantalla.inert=true;
        const resultados=await Promise.allSettled([Web||apagar(MÍOS.map(([tipo])=>tipo)),apagarAmigas(AMIGAS)]);
        pantalla.inert=false;
        const fallo=resultados.find(uno=>uno.status==='rejected');
        if(fallo){await pintar();avisar(fallo.reason);return}
        await pintar();decir(t('Todos los avisos están apagados.'));pantalla.querySelector('h2').focus({preventScroll:true});return;
      }
      const tipo=target.closest('[data-tipo]')?.dataset.tipo;if(!tipo||pantalla.inert)return;
      pantalla.inert=true;let puede=true,fallo=null;const deAmigos=AMIGAS.includes(tipo);
      try{
        if(deAmigos?amigas[tipo]:prefs().tipos[tipo])await (deAmigos?apagarAmigas:apagar)([tipo]);
        else if(puede=await (deAmigos?encenderAmigas:encender)([tipo]))App?.vibrar?.('suave');
      }catch(error){fallo=error}
      try{await pintar()}finally{
        // Quien cierra la pregunta del navegador sin contestar puede volver a tocar: el recuadro solo sale si lo ha negado.
        const cerrado=!puede&&!pantalla.querySelector('.avisos-negado').hidden;
        pantalla.inert=false;pantalla.querySelector(cerrado?Web?'.avisos-negado':'[data-ajustes]':`[data-tipo="${tipo}"]`).focus({preventScroll:!cerrado});
      }
      if(fallo)avisar(fallo);else if(!puede)decir(NEGADO);
    });
    pantalla.addEventListener('keydown',suceso=>{if(suceso.key==='Escape')suceso.stopPropagation()}); // Cierra la pantalla, no el menú de debajo.
    if(Web)return pantalla;
    // La rueda de la hora avisa en cada parada: se espera a que se quede quieta.
    hora.addEventListener('input',()=>{clearTimeout(calma);calma=setTimeout(async()=>{const [h,m]=hora.value.split(':').map(Number);if(esHora(h*H+m)){await ponerHora(h*H+m);await pintar()}},600)});
    hora.addEventListener('blur',()=>{if(!hora.value)pintar()});
    return pantalla;
  }
  function cuándo(uno){
    const falta=entre(partes(Date.now(),zona()).dia,uno.dia),día=falta===0?t('hoy'):falta===1?t('mañana'):new Intl.DateTimeFormat(window.I18n?.locale||'es-ES',{weekday:'long',...(falta>6&&{day:'numeric',month:'long'}),timeZone:'UTC'}).format(utc(uno.dia));
    return falta>1?t`el ${día} ${aLas(uno.min)}`:t`${día} ${aLas(uno.min)}`;
  }
  async function pintar(){
    const puede=await permiso(),suyo=prefs(),ver=busca=>pantalla.querySelector(busca),mío=encendidos(suyo),alguna=puede==='granted'&&AMIGAS.some(tipo=>amigas[tipo]),alguno=mío||alguna;
    ver('.avisos-negado').hidden=puede!=='denied';ver('.avisos-amigos').hidden=Avisos.push===false;ver('.avisos-todos').hidden=!alguno&&!otros;
    for(const uno of pantalla.querySelectorAll('[data-tipo]'))uno.setAttribute('aria-checked',AMIGAS.includes(uno.dataset.tipo)?alguna&&!!amigas[uno.dataset.tipo]:!!suyo.tipos[uno.dataset.tipo]);
    ver('.avisos-proximo').textContent=puede==='denied'?t('Ahora no puede sonar ninguno.'):!alguno?t('Todos apagados. Enciende solo los que quieras.'):!mío?t('Encendidos. Suenan cuando pasa algo.'):suyo.plan.length?t`El próximo, ${cuándo(suyo.plan[0])}, si no has jugado.`:t('Encendidos. Ahora no hay ninguno pendiente.');
    if(otros)ver('.avisos-proximo').textContent=(mío?ver('.avisos-proximo').textContent+' ':'')+t('Hay avisos de amigos activos en tu cuenta. «Apagar todos» los quita en todos los aparatos.');
    if(Web)return;
    const min=horaDe(suyo),hora=ver('input'),conHora=suyo.tipos.reto||suyo.tipos.racha;
    ver('.avisos-hora').hidden=!conHora;ver('.avisos-hora small').textContent=suyo.manual?t('La has elegido tú'):cuenta().horas.length>2?t('Cuando sueles jugar'):t('Cámbiala cuando quieras');
    if(document.activeElement!==hora)hora.value=reloj(min).padStart(5,'0');
  }
  async function abrir(){
    montar();await pintar().catch(()=>{});if(!pantalla.open)pantalla.showModal();pantalla.scrollTop=0;
    if(Avisos.push&&cuentaActiva)try{await actualizar(++turno,leer(PUSH));await pintar()}catch(error){if(pantalla.open)pantalla.querySelector('.avisos-proximo').textContent=error.message}
  }
  // En la web, la puerta está solo mientras pueda haber avisos de amigos.
  let puerta=null;
  function enMenú(){
    const listaTú=[...document.querySelectorAll('#menu-drawer .menu-list')].at(-1);if(Web&&!Avisos.push){puerta?.remove();puerta=null;return}
    if(!listaTú||puerta)return;
    const suya=puerta=caja('li','app-avisos',`<button type="button" class="menu-link" data-tone="coral" data-open-avisos aria-haspopup="dialog"><span class="menu-ico" aria-hidden="true">${CAMPANA}</span><span class="menu-text"><b>${t('Avisos')}</b><small>${Web?t('Retos y solicitudes de amigos'):t('Elige cuáles y a qué hora')}</small></span><svg class="menu-chev" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg></button>`);
    suya.addEventListener('click',abrir);listaTú.append(suya);
  }
  enMenú();

  // ---------- La invitación ----------
  // Sale al acabar el reto de hoy: la primera vez, tras 7 retos más y al llegar a 7 días de racha. Tres en total, y solo cuenta la
  // que se ha llegado a ver. Es una tarjeta del resumen: no tapa nada ni hay que contestarla.
  const hoyAquí=()=>partes(Date.now(),zona()).dia,racha=()=>window.Progress?.streak?.()||0;
  const leToca=({tipos,invita,retos})=>!tipos.reto&&!invita.fin&&invita.veces<3&&(!invita.veces||retos-invita.retos>=7||racha()>=7&&!invita.racha7);
  const enResumen=()=>typeof activeDay!=='undefined'&&activeDay?.id===todayKey&&!activeDay.practice;
  let sinContestar=false; // Vista hoy y sin tocar: si se repasa una pregunta y se vuelve al resumen, sigue ahí.
  function puede(ctx){return (!ctx?.modo||ctx.modo==='daily')&&enResumen()&&leToca(prefs())}
  async function mostrar(){
    await cola;const extra=document.getElementById('summary-extra');
    if(!extra||extra.querySelector('.app-aviso')||!enResumen()||await permiso()==='denied')return 'nada';
    const min=horaDe(prefs()),conoce=cuenta().horas.length>2;
    const tarjeta=caja('section','sum-card app-aviso',`<span class="app-aviso-icono">${CAMPANA}</span><div class="app-aviso-texto"><h3>${t('¿Te aviso cuando haya reto nuevo?')}</h3><p role="status">${conoce?t`Uno al día como mucho, ${aLas(min)}, que es cuando sueles jugar, y ninguno si ya has jugado. La hora se cambia cuando quieras.`:t`Uno al día como mucho, ${aLas(min)}, y ninguno si ya has jugado. La hora se cambia cuando quieras.`}</p></div>
<div class="app-aviso-botones"><button type="button" class="sum-dark" data-aviso="si">${t('Avísame')}</button><button type="button" class="sum-link" data-aviso="no">${t('Ahora no')}</button></div>`);
    return new Promise(resolver=>{
      let plazo=0,mira=null;
      const fin=qué=>{clearTimeout(plazo);mira?.disconnect();document.removeEventListener('faraday:view',seVa);resolver(qué)},seVa=()=>fin('nada');
      const vista=()=>{if(sinContestar)return;sinContestar=true;cambiar(({invita,retos})=>{Object.assign(invita,{veces:invita.veces+1,retos,dia:hoyAquí(),racha7:invita.racha7||racha()>=7})})};
      tarjeta.addEventListener('click',async({target})=>{
        const elige=target.closest('[data-aviso]')?.dataset.aviso;if(!elige)return;
        vista();sinContestar=false;fin(elige);if(elige==='no'){tarjeta.remove();return}
        const botones=tarjeta.querySelector('.app-aviso-botones');botones.inert=true;
        const puesto=await encender(['reto','racha'],min);botones.remove();
        tarjeta.querySelector('h3').textContent=puesto?t('Hecho'):NEGADO;
        tarjeta.querySelector('p').textContent=puesto?t`Te avisaré ${aLas(min)} si aún no has jugado, también cuando tu racha esté en juego. Lo cambias en Menú › Avisos.`:t('Para activarlos, entra en Menú › Avisos.');
        if(puesto)App.vibrar?.('suave');
      });
      extra.prepend(tarjeta);document.addEventListener('faraday:view',seVa);
      const quieta=()=>{plazo=setTimeout(()=>{vista();fin('visto')},1000)};
      if(typeof IntersectionObserver==='undefined')return quieta();
      mira=new IntersectionObserver(([{isIntersecting}])=>{clearTimeout(plazo);if(isIntersecting)quieta()},{threshold:.6});mira.observe(tarjeta);
    });
  }
  if(!Web)document.addEventListener('faraday:view',({detail})=>{
    if(detail.view!=='summary'||detail.mode==='archive')return;
    if(sinContestar&&prefs().invita.dia===hoyAquí()||!window.Momentos&&puede())setTimeout(()=>mostrar().catch(()=>{}));
  });
  if(!Web)window.Momentos?.registrar?.('avisos',{orden:1,familia:'avisos',puede,mostrar});

  // Se ha tocado un aviso con la web ya abierta (sw.js). Con un juego o una ventana delante no se mueve nada: el reto de un amigo ya
  // sale en la portada al volver.
  if(Web)navigator.serviceWorker.addEventListener('message',({data})=>{
    if(data?.faraday!=='aviso'||document.querySelector('body.modal-open,dialog[open]'))return;
    if(data.tipo==='duelo'&&/^\/\?duelo=[A-Z2-9]{6}$/.test(data.url))location.assign(data.url);else ir(data.tipo);
  });
  // Se ha llegado tocando un aviso (app-ios.js o sw.js lo dejan en la dirección).
  const dirección=new URLSearchParams(location.search),tocado=dirección.get('aviso');
  if(tocado){
    dirección.delete('aviso');history.replaceState(history.state,'',location.pathname+(dirección.size?'?'+dirección:'')+location.hash);
    const listo=()=>setTimeout(()=>ir(tocado));if(document.readyState==='complete')listo();else addEventListener('load',listo,{once:true});
  }
})();
