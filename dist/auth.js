// Inicio de sesión opcional (decisión 0018): código por correo o Google, Apple, Discord y Twitch, siempre a través de /api/auth/.
// El navegador no habla con Supabase ni ve los tokens: la sesión vive en cookies HttpOnly del servidor.
// Usa syncPlayer, leaveAccount, currentAccount y playerId de community.js, y showToast de app.js.
(()=>{
  const $id=id=>document.getElementById(id),dialog=$id('auth-dialog'),message=$id('auth-message');
  let email='',digits=6,providers=null,account=typeof currentAccount!=="undefined"?currentAccount:null,busy=false;
  const post=(route,body={})=>fetch('/api/auth/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'same-origin',signal:AbortSignal.timeout(12000)});
  // calm = no es un error (algo en marcha, o que ha ido bien): sin el rojo.
  const say=(text='',calm=false)=>{message.textContent=text;message.classList.toggle('is-calm',calm)};
  // El código pedido hace poco: si se cierra el diálogo, o iOS cierra la app mientras se mira el correo, «Entrar» vuelve a la
  // pantalla del código. Se guardan el correo, la hora y cuántas cifras tiene, nunca el código; al entrar o salir se borra.
  const NO_APPLE='No se ha podido entrar con Apple. Prueba con tu correo.';
  const SENT='faraday:codigo-pedido',SENT_MS=15*60_000;
  const forget=()=>{try{localStorage.removeItem(SENT)}catch{}};
  function waiting(){
    try{const sent=JSON.parse(localStorage.getItem(SENT)),age=Date.now()-sent?.at;if(typeof sent?.email==='string'&&age>=0&&age<SENT_MS)return sent}catch{}
    forget();return null;
  }
  // El diálogo se llama como el título que se ve: cada paso tiene el suyo.
  const TITLES={start:'auth-title',code:'auth-code-title',account:'auth-account-title',borrar:'auth-erase-title',borrada:'auth-erased-title'};
  // Sesión caducada (la avisa progress.js): aunque aún se recuerde la cuenta, se enseña como sin entrar y se pide entrar.
  const lost=()=>!!window.Progress?.expired?.(),lead=dialog.querySelector('#auth-step-start .auth-lead'),usual=lead?.textContent;
  function step(name){for(const id in TITLES)$id('auth-step-'+id).hidden=id!==name;dialog.setAttribute('aria-labelledby',TITLES[name]);say()}
  function render(){
    const gone=lost(),mine=gone?null:account,label=mine?(mine.name||mine.email||'Tu cuenta'):'Entrar';
    const home=$id('home-account');home.classList.toggle('is-signed',Boolean(mine));
    home.querySelector('.home-account-label').textContent=mine?label.charAt(0).toUpperCase():'Entrar';
    home.setAttribute('aria-label',mine?'Mi cuenta':'Entrar o crear cuenta');home.title=mine?'Mi cuenta':'';
    $id('menu-account-label').textContent=mine?(mine.email||label):'Entrar o crear cuenta';
    $id('menu-account-hint').textContent=mine?'Sesión iniciada':gone?'Tu sesión ha caducado':'Guarda tu progreso';
  }
  async function loadProviders(){
    if(providers)return providers;
    try{const r=await post('estado');if(r.status===503){providers={off:true};return providers}if(!r.ok)throw Error();providers=(await r.json()).providers}catch{providers=null;return {email:true}}
    return providers;
  }
  // why = para qué se pide entrar, cuando se llega desde un enlace («para ver este intercambio»).
  function open({why=''}={}){
    if(typeof toggleMenu==='function')toggleMenu(false);
    say();if(!dialog.open)dialog.showModal();
    const gone=lost();if(account&&!gone){accountStep();$id('auth-logout').focus();return}
    $id('auth-title').textContent=gone?'Tu sesión ha caducado':why?`Entra ${why}`:'Guarda tu progreso';
    if(lead)lead.textContent=gone?'Entra otra vez con tu cuenta. Lo que juegues mientras tanto se conserva y se cobra al entrar.':usual;
    const sent=waiting();if(sent){codeStep(sent);return}
    return start();
  }
  function accountStep(){$id('auth-account-email').textContent=account.email||'tu cuenta';$id('auth-account-title').textContent=account.name?`Hola, ${account.name.split(' ')[0]}`:'Sesión iniciada';step('account')}
  function codeStep(sent){email=sent.email;digits=sent.digits||6;$id('auth-sent-to').textContent=email;$id('auth-code').value='';step('code');$id('auth-code').focus()}
  async function start(){
    step('start');
    const p=await loadProviders();
    let any=false;
    document.querySelectorAll('.auth-provider').forEach(link=>{link.hidden=!p[link.dataset.provider]||window.FaradayApp?.entrar?.includes(link.dataset.provider)===false;any||=!link.hidden});
    $id('auth-apple-note').hidden=$id('auth-apple').hidden;
    $id('auth-providers').hidden=!any;$id('auth-or').hidden=!any;
    if(p.off){say('El inicio de sesión aún no está disponible en este servidor.');$id('auth-email-form').querySelector('button').disabled=true}
    else $id('auth-email').focus();
  }
  async function sendCode(){
    if(busy)return;const value=$id('auth-email').value.trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)){say('Escribe un correo válido.');$id('auth-email').focus();return}
    busy=true;say('Enviando…',true);
    try{
      const r=await post('codigo',{email:value}),data=await r.json().catch(()=>({}));
      if(!r.ok){say(data.error||'No hemos podido enviar el código.');return}
      // Las cifras del código: 6 siempre, menos en la cuenta de revisión de App Store, que lo tiene más largo (lib/auth.mjs).
      const again=!$id('auth-step-code').hidden,sent={email:value,at:Date.now(),digits:data.digits||6};
      try{localStorage.setItem(SENT,JSON.stringify(sent))}catch{}
      codeStep(sent);if(again)say('Te hemos enviado otro código. El anterior ya no vale.',true);
    }catch{say('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.')}finally{busy=false}
  }
  async function entered(data){
    forget();await syncPlayer();account=currentAccount||data.account;render();dialog.close();
    showToast('Sesión iniciada.'); // Lo que se ha guardado o recuperado lo dice progress.js.
  }
  // Solo en la app: allí el botón de Apple no es un enlace y abre la hoja del iPhone (app-ios.js). El valor de apple-inicio sirve
  // una vez: cada intento pide otro. Cerrar la hoja no es un error.
  async function withApple(){
    if(busy)return;busy=true;say('Abriendo Apple…',true);
    try{
      let r=await post('apple-inicio'),data=await r.json().catch(()=>({}));
      if(!r.ok){say(data.error||NO_APPLE);return}
      const sheet=await window.FaradayApp.apple(data.nonce).catch(()=>null);
      if(!sheet){say(NO_APPLE);return}
      if(sheet.estado!=='dentro'){say();return}
      say('Comprobando…',true);
      r=await post('apple-app',{token:sheet.token,code:sheet.codigo,player:playerId()});data=await r.json().catch(()=>({}));
      if(!r.ok){say(data.error||NO_APPLE);return}
      await entered(data);
    }catch{say('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.')}finally{busy=false}
  }
  async function verify(){
    if(busy)return;const input=$id('auth-code'),code=input.value.replace(/\D/g,'');
    if(code.length<digits){say(`El código tiene ${digits===6?'al menos 6':digits} cifras.`);input.focus();return}
    busy=true;say('Comprobando…',true);
    try{
      const r=await post('verificar',{email,code,player:playerId()}),data=await r.json().catch(()=>({}));
      if(!r.ok){
        // Si mientras tanto ha seguido escribiendo (el código era más largo), no se le borra nada ni se le corrige.
        if(input.value!==code){say();return}
        say(data.error||'El código no es correcto.');input.select();return;
      }
      await entered(data);
    }catch{say('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.')}finally{busy=false}
  }
  async function logout(){
    if(busy)return;busy=true;say('Cerrando sesión…',true);
    try{
      const r=await post('salir'),data=await r.json().catch(()=>({}));if(!r.ok)throw Error();
      forget();leaveAccount(data.player);account=null;render();dialog.close();showToast('Has cerrado la sesión.');
    }catch{say('No se pudo cerrar la sesión. Inténtalo de nuevo.');if(!dialog.open)showToast('No se pudo cerrar la sesión. Inténtalo de nuevo.')}finally{busy=false}
  }
  // Borrar la cuenta o, sin cuenta, los datos de este jugador (lib/borrado.mjs). Primero se enseña qué se pierde: hasta
  // saberlo no hay ni lista ni botón de borrar.
  let sanctionNote; // Solo si quien borra está sancionado: qué se guarda y hasta cuándo.
  let armed; // «Borrar para siempre» no responde hasta un segundo después de verse: hay que leer qué se pierde.
  const many=(count,one,more)=>`${count.toLocaleString('es-ES',{useGrouping:'always'})} ${count===1?one:more}`;
  async function askErase(){
    const list=$id('auth-erase-list'),plan=$id('auth-erase-plan'),now=$id('auth-erase-now'),what=$id('auth-erase-what'),retry=$id('auth-erase-retry');
    step('borrar');what.hidden=retry.hidden=true;$id('auth-erase-title').textContent=account?'Borrar tu cuenta':'Borrar tus datos';list.replaceChildren();plan.hidden=true;now.disabled=true;clearTimeout(armed);say('Mirando qué tienes guardado…',true);
    let data={},ok=false;try{const r=await post('borrar',{preview:true});data=await r.json();ok=r.ok}catch{data={error:'Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.'}}
    if($id('auth-step-borrar').hidden)return;
    if(!ok){retry.hidden=false;say(data.error||'No se ha podido comprobar.');return}
    // shared = otra cuenta usa este mismo progreso: se borra la cuenta y el progreso se queda con ella.
    const kept=$id('auth-erase-kept');kept.hidden=!!data.shared;sanctionNote?.remove();sanctionNote=null;
    if(data.sanction){
      sanctionNote=document.createElement('p');sanctionNote.className='auth-lead';kept.after(sanctionNote);
      sanctionNote.textContent=`No puedes escribir hasta el ${new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Madrid'}).format(new Date(data.sanction))}, y borrar la cuenta no lo cambia. Hasta ese día guardamos una huella de tu correo (y de tu cuenta de Apple, si entras con ella), que no deja leerlos, por si vuelves.`;
    }
    const lines=data.shared?['Tu cuenta y tu correo.','El progreso no: también es de otra cuenta que entró en este dispositivo, y se queda en ella.']:[data.account?'Tu cuenta, tu correo, tu nombre y tu avatar.':'Tu nombre, tu avatar y tu progreso en este dispositivo.',
      [data.coins?many(data.coins,'faradio','faradios'):'',data.units?many(data.units,'pieza de colección','piezas de colección'):'','tu nivel, tus cofres y tus medallas'].filter(Boolean).join(', ')+'.',
      [data.friends?many(data.friends,'amistad','amistades')+' y sus mensajes':'',data.leagues?many(data.leagues,'liga','ligas'):''].filter(Boolean).join(' y ')];
    list.replaceChildren(...lines.filter(Boolean).map(text=>{const item=document.createElement('li');item.textContent=text.charAt(0).toUpperCase()+text.slice(1);return item}));
    if(data.subscription){
      plan.hidden=false;plan.replaceChildren(data.subscription.manage?'Tu suscripción es de Apple y seguirá cobrándose hasta que la canceles tú. ':`Tu suscripción ${window.FaradayApp?'de la web':'a Faraday Plus'} se cancela ahora mismo y no se devuelve lo ya pagado.`);
      if(data.subscription.manage){const link=document.createElement('a');link.href=data.subscription.manage;link.target='_blank';link.rel='noopener';link.textContent='Cancelarla en Apple';plan.append(link)}
    }
    what.hidden=false;say();armed=setTimeout(()=>{now.disabled=false},1000);$id('auth-erase-back').focus();
  }
  async function eraseNow(){
    if(busy)return;busy=true;const now=$id('auth-erase-now');now.disabled=true;say('Borrando…',true);
    try{
      const r=await fetch('/api/auth/borrar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:'BORRAR'}),signal:AbortSignal.timeout(45000)}),data=await r.json().catch(()=>({}));
      if(!r.ok){say(data.error||'No se ha podido borrar.');now.disabled=false;return}
      // Fuera también el recordatorio de la app y lo que guarda el navegador (wipeDevice, community.js).
      await Promise.race([Promise.resolve(window.FaradayApp?.recordatorio?.quitar?.()).catch(()=>{}),new Promise(done=>setTimeout(done,1500))]);
      wipeDevice(data.player,data.apple?'apple':'ok'); // apple = queda retirar el permiso a mano: se explica al volver a cargar.
    }catch{say('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.');now.disabled=false}finally{busy=false}
  }
  document.querySelectorAll('[data-auth-erase]').forEach(button=>button.addEventListener('click',askErase));
  $id('auth-erase-now').addEventListener('click',eraseNow);
  $id('auth-erase-back').addEventListener('click',()=>step(account?'account':'start'));
  document.querySelectorAll('[data-auth-open]').forEach(button=>button.addEventListener('click',()=>open()));
  $id('auth-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
  $id('auth-email-form').addEventListener('submit',event=>{event.preventDefault();sendCode()});
  $id('auth-code-form').addEventListener('submit',event=>{event.preventDefault();verify()});
  $id('auth-code').addEventListener('input',event=>{const code=event.target.value.replace(/\D/g,'');event.target.value=code;if(busy)return;if(code.length===digits)verify();else say()});
  $id('auth-email').addEventListener('input',()=>{if(!busy&&!providers?.off)say()});
  $id('auth-back').addEventListener('click',()=>{forget();start()});
  $id('auth-resend').addEventListener('click',()=>{$id('auth-email').value=email;sendCode()});
  $id('auth-logout').addEventListener('click',logout);
  if(window.FaradayApp)$id('auth-apple')?.addEventListener('click',withApple);
  $id('auth-erased-ok').addEventListener('click',()=>dialog.close());
  document.addEventListener('faraday:cuenta',event=>{account=event.detail.account;if(account)forget();render()});
  // Vuelta desde Google, Apple, Discord o Twitch: /api/auth/callback redirige a /?sesion=ok o /?sesion=error.
  const params=new URLSearchParams(location.search),result=params.get('sesion');
  if(result){
    params.delete('sesion');history.replaceState(null,'',location.pathname+(params.size?'?'+params:'')+location.hash);
    playerReady.then(()=>showToast(result==='ok'&&currentAccount?'Sesión iniciada.':'No se pudo iniciar sesión. Inténtalo de nuevo.'));
  }
  const erased=params.get('borrada');
  if(erased){
    params.delete('borrada');history.replaceState(null,'',location.pathname+(params.size?'?'+params:'')+location.hash);
    if(erased==='apple')playerReady.then(()=>{step('borrada');if(!dialog.open)dialog.showModal();$id('auth-erased-ok').focus()});
    else playerReady.then(()=>showToast(erased==='otro'?'Esta cuenta se borró desde otro dispositivo. Puedes seguir jugando desde cero.':'Hemos borrado tus datos. Puedes seguir jugando desde cero.',5000));
  }
  // El panel del personaje (progress.js) abre la cuenta y cierra la sesión desde su pestaña «Perfil».
  // erase = directo a «Borrar tu cuenta».
  waiting(); // Si el código que se pidió ya ha caducado, se olvida también el correo.
  document.addEventListener('faraday:sesion',render);
  window.Auth={open,logout,erase(){open();askErase()}};
  render();
})();
