// Solo para los avisos push de la web (lib/avisos.mjs): enseña el aviso y abre su sitio. No guarda páginas ni toca ninguna petición,
// así que la web carga igual con él que sin él. Lo registra avisos.js cuando alguien enciende un aviso, nunca antes.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
  let aviso={};try{aviso=event.data.json()}catch{}
  // Hay que enseñar siempre algo: si no, Safari retira la suscripción. Un reto que llega tarde ya no reta.
  const tarde=aviso.tipo==='duelo'&&aviso.caduca<Date.now(),tipo=String(aviso.tipo||'faraday');
  // El servidor manda las frases en el idioma de quien lo recibe; las de aquí son la reserva de un aviso de un servidor anterior.
  const dice=tarde?aviso.tarde||{titulo:'Te han retado a un duelo',texto:'Ese reto ya ha caducado. Puedes devolverlo.'}:aviso;
  event.waitUntil(self.registration.showNotification(dice.titulo||'Faraday',{body:dice.texto||'',
    tag:tipo,icon:'/favicon.svg',lang:aviso.idioma||'es',data:{tipo,url:tarde?'/?aviso=amistad':aviso.url}}));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const {tipo,url}=event.notification.data||{};let destino=new URL('/',self.location.origin);
  try{const suyo=new URL(url||'/',self.location.origin);if(suyo.origin===self.location.origin)destino=suyo}catch{}
  event.waitUntil((async()=>{
    // Con Faraday ya abierto se va a esa pestaña y decide la página (avisos.js): puede haber una partida en marcha.
    const abiertas=await self.clients.matchAll({type:'window',includeUncontrolled:true}),una=abiertas.find(uno=>uno.visibilityState==='visible')||abiertas[0];
    if(una){await una.focus().catch(()=>{});una.postMessage({faraday:'aviso',tipo,url:destino.pathname+destino.search});return}
    await self.clients.openWindow(destino.href);
  })());
});
