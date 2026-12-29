// Service worker del simulador: lo que la app pide fuera de sí misma. Las fotos de la web publicada las contesta el simulador con
// las de dist/, y sin conexión fallan. No guarda nada.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',evento=>evento.waitUntil(self.clients.claim()));
self.addEventListener('fetch',evento=>{
  const url=new URL(evento.request.url);if(url.origin===location.origin||evento.request.method!=='GET'||!/^https?:$/.test(url.protocol))return;
  // 421: no es de la web y hay conexión, que siga su camino. 503: el simulador está sin conexión.
  evento.respondWith(fetch('/__simulador/fuera?url='+encodeURIComponent(url.href)).then(uno=>uno.status===421?fetch(evento.request):uno.status===503?Response.error():uno,()=>fetch(evento.request)));
});
