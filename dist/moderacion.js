// Denunciar y bloquear desde cualquier pantalla (POST /api/moderacion, lib/moderacion.mjs). Lo usan el chat del lobby
// (chat-dock.js), el menú del jugador (lobby.js), el chat del duelo (duel-chat.js), los amigos (social.js), el Salón
// (casino.js), las ligas (ligas.js) y las preguntas de la comunidad (comunidad.js). Todos abren el mismo diálogo, con los
// estilos de «Tu cuenta».
//   Moderation.report(target,{name,text,block,friend}) -> Promise<boolean>  target = a qué se refiere ({kind:'lobby',to,n}…);
//                                                  friend = es amigo tuyo: se avisa de lo que se borra y bloquear no viene marcado
//   Moderation.block(target,{name})             -> Promise<boolean>
//   Moderation.pick(title,options,{kicker,then}) -> antes de denunciar (o de lo que diga then), elegir entre varios nombres
//                                                  ({label,target,…lo de report})
//   Moderation.blocked()                        -> abre la lista de bloqueados, con «Desbloquear»
//   Moderation.tools(target,name,{text,only})   -> HTML de «Denunciar» y «Bloquear» para ponerlos junto a lo que ha escrito
//                                                  otro (vitrinas, búsqueda, intercambios, Circuito, clasificación…);
//                                                  only = 'report' o 'block' si allí solo cabe una de las dos cosas
//   Moderation.agree()                          -> Promise<boolean>  las normas de convivencia: se aceptan una vez en cada
//                                                  navegador, antes de escribir algo que lean los demás
// Al bloquear o desbloquear se avisa con «faraday:bloqueo» ({target,on}) para que cada pantalla se refresque.
(()=>{
  const t=window.I18n?.de('moderacion')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const apodo=name=>name==='Jugador'?t('Jugador'):window.I18n?.apodo?.(name)??name;
  const REASONS={insultos:t('Insultos u odio'),acoso:t('Acoso o amenazas'),sexual:t('Contenido sexual'),spam:t('Spam'),datos:t('Comparte datos personales'),otro:t('Otra cosa')};
  const el=(tag,props={},...children)=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(props)){if(key==='text')node.textContent=value;else if(value!==false&&value!=null)node.setAttribute(key,value===true?'':value)}node.append(...children.filter(child=>child!=null));return node};
  const toast=text=>{if(typeof showToast==='function')showToast(text)};
  async function call(action,extra={}){
    try{
      const response=await fetch('/api/moderacion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(8000)});
      return {ok:response.ok,...await response.json()};
    }catch{return {ok:false,error:t('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.')}}
  }
  // El servidor cambia por «Jugador» un apodo retirado por una denuncia y dice cuál era en esta cabecera: aquí se cambia también, para
  // que se vea el mismo en todas partes. Si entre tanto se ha puesto otro, no se toca.
  const NICK='casi-casi:duelo:perfil',plain=name=>String(name).replace(/\s+/g,' ').trim(),send=window.fetch;
  window.fetch=async(...args)=>{
    const response=await send.apply(window,args),said=response.headers?.get('x-faraday-apodo');
    if(said)try{
      const old=decodeURIComponent(said),profile=JSON.parse(localStorage.getItem(NICK))||{};
      if(typeof profile.name==='string'&&profile.name!=='Jugador'&&plain(profile.name)===plain(old)){
        localStorage.setItem(NICK,JSON.stringify({...profile,name:'Jugador'}));
        document.dispatchEvent(new CustomEvent('faraday:apodo',{detail:{name:'Jugador'}}));
        toast(t('Tu apodo se ha retirado por una denuncia. Ahora eres «Jugador»: puedes elegir otro en tu perfil.'));
      }
    }catch{}
    return response;
  };
  // Un diálogo nuevo cada vez: se quita del documento al cerrarse y devuelve el resultado.
  function dialog(kicker,title,build){
    return new Promise(resolve=>{
      let result=false;
      const shut=el('button',{class:'game-back auth-close',type:'button','aria-label':t('Cerrar')},el('i',{class:'icon-x','aria-hidden':'true'}));
      const message=el('p',{class:'auth-message',role:'alert'}),step=el('section',{class:'auth-step'},el('p',{class:'section-kicker',text:kicker}),el('h2',{id:'mod-title',tabindex:'-1',autofocus:true,text:title}));
      const box=el('dialog',{class:'auth-dialog mod-dialog','aria-labelledby':'mod-title'},shut,step,message);
      // calm = no es un error (algo en marcha): sin el rojo.
      const api={say:(text,calm=false)=>{message.textContent=text||'';message.classList.toggle('is-calm',calm)},close:value=>{result=value??result;box.close()}};
      step.append(...build(api));
      shut.addEventListener('click',()=>box.close());box.addEventListener('click',event=>{if(event.target===box)box.close()});
      // Las pantallas de debajo escuchan el teclado en captura (Escape las cierra y el lobby se mueve con WASD): mientras
      // este diálogo está abierto, Escape solo lo cierra a él y el resto de las teclas no sale de aquí.
      const keys=event=>{if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();box.close()}};
      addEventListener('keydown',keys,true);box.addEventListener('keydown',event=>event.stopPropagation());
      box.addEventListener('close',()=>{removeEventListener('keydown',keys,true);box.remove();resolve(result)});
      document.body.append(box);box.showModal();
    });
  }
  const changed=(target,on)=>document.dispatchEvent(new CustomEvent('faraday:bloqueo',{detail:{target,on}}));
  async function doBlock(target){const done=await call('bloquear',target);if(done.ok)changed(target,true);return done}

  function report(target,{name=t('este jugador'),text='',block=true,friend=false}={}){
    name=apodo(name);
    return dialog(t('DENUNCIAR'),target.kind==='pregunta'?t('¿Qué le pasa a esta pregunta?'):target.kind==='liga'&&!target.name?t('¿Qué le pasa al nombre de la liga?'):t`¿Qué ha hecho ${name}?`,({say,close})=>{
      const form=el('form',{class:'auth-form mod-form'}),send=el('button',{class:'auth-submit',type:'submit',text:t('Enviar denuncia')});
      const also=block?el('input',{type:'checkbox',id:'mod-block',checked:!friend}):null;
      form.append(
        el('fieldset',{class:'mod-reasons'},el('legend',{class:'sr-only',text:t('Motivo')}),...Object.entries(REASONS).map(([id,label])=>el('label',{},el('input',{type:'radio',name:'reason',value:id}),el('span',{text:label})))),
        el('label',{for:'mod-note',text:t('Algo más que debamos saber (opcional)')}),el('input',{id:'mod-note',type:'text',maxlength:'300',autocomplete:'off'}),
        ...(also?[el('label',{class:'mod-also',for:'mod-block'},also,el('span',{text:friend?t`Bloquear también a ${name}: dejaréis de ser amigos y se borrará vuestra conversación`:t`Bloquear también a ${name}: no os emparejaremos ni podréis escribiros y, si sois amigos, se borrará vuestra conversación`}))]:[]),send);
      form.addEventListener('change',()=>say());
      form.addEventListener('submit',async event=>{
        event.preventDefault();const reason=new FormData(form).get('reason');
        if(!reason){say(t('Elige un motivo.'));return}
        send.disabled=true;say(t('Enviando…'),true);
        const done=await call('denunciar',{...target,reason,note:form.querySelector('#mod-note').value});
        if(!done.ok){send.disabled=false;say(done.error||t('No se ha podido enviar.'));return}
        const blocked=also?.checked?await doBlock(target):null;
        toast(blocked?.ok?t`Gracias, lo revisaremos en 24 horas. Has bloqueado a ${name}.`:t('Gracias, lo revisaremos en 24 horas.'));close(true);
      });
      return [text?el('blockquote',{class:'mod-quote',text}):null,form].filter(Boolean);
    });
  }
  function block(target,{name=t('este jugador')}={}){
    name=apodo(name);
    return dialog(t('BLOQUEAR'),t`¿Bloquear a ${name}?`,({say,close})=>{
      const yes=el('button',{class:'auth-submit auth-logout',type:'button',text:t('Bloquear')});
      yes.addEventListener('click',async()=>{yes.disabled=true;say(t('Bloqueando…'),true);const done=await doBlock(target);if(!done.ok){yes.disabled=false;say(done.error||t('No se ha podido bloquear.'));return}toast(t`Has bloqueado a ${name}.`);close(true)});
      return [el('p',{class:'auth-lead',text:t('No os emparejaremos en duelos, no podréis escribiros y, si sois amigos, se borrará vuestra conversación. Si compartís una liga, seguiréis en su clasificación. Puedes deshacerlo en «Jugadores bloqueados».')}),yes];
    });
  }
  function blocked(){
    return dialog(t('TU CUENTA'),t('Jugadores bloqueados'),({say})=>{
      const list=el('ul',{class:'mod-list'}),again=el('button',{class:'auth-submit',type:'button','data-reintentar':true,text:t('Reintentar')});
      const load=async()=>{
        again.hidden=true;list.replaceChildren(el('li',{text:t('Cargando…')}));say();
        const data=await call('bloqueados');if(!data.ok){list.replaceChildren();again.hidden=false;say(data.error);return}
        const paint=rows=>list.replaceChildren(...(rows.length?rows.map(row=>{
          const button=el('button',{class:'auth-link',type:'button','aria-label':t`Desbloquear a ${apodo(row.name)}`,text:t('Desbloquear')});
          button.addEventListener('click',async()=>{button.disabled=true;const done=await call('desbloquear',{id:row.id});if(!done.ok){button.disabled=false;say(done.error);return}changed(null,false);paint(rows.filter(one=>one!==row))});
          return el('li',{},el('b',{text:apodo(row.name)}),button);
        }):[el('li',{text:t('No has bloqueado a nadie.')})]));
        paint(data.blocked);
      };
      again.addEventListener('click',load);load();
      return [list,again];
    });
  }
  async function pick(title,options,{kicker=t('DENUNCIAR'),then=report}={}){
    const one=await dialog(kicker,title,({close})=>[el('ul',{class:'mod-list'},...options.map(option=>{
      const button=el('button',{class:'mod-pick',type:'button',text:apodo(option.label)});button.addEventListener('click',()=>close(option));return el('li',{},button)}))]);
    return one?then(one.target,one):false;
  }

  // Normas de convivencia. Salen solas al ir a escribir en un campo que verán los demás (apodo, chat, pregunta o nombre de
  // liga) y las pantallas las piden también antes de enviar. La letra que se estaba escribiendo no se pierde.
  const NORMAS='casi-casi:normas',VERSION='1',PUBLICO='input[autocomplete=nickname],#league-new,#social-message,#chat-input,#casino-chat-input,#community-form input[type=text],#community-form textarea';
  let agreed=false,asking=null;try{agreed=localStorage.getItem(NORMAS)===VERSION}catch{}
  function agree(){
    if(agreed)return Promise.resolve(true);
    return asking??=dialog(t('ANTES DE ESCRIBIR'),t('Aquí se juega limpio'),({close})=>{
      const yes=el('button',{class:'auth-submit',type:'button',text:t('De acuerdo')});
      const condiciones=el('p',{class:'auth-fine mod-terms'}),ruta='legal/terminos.html';
      condiciones.innerHTML=t`Al aceptar cumples también los <a href="${window.I18n?.legal?.(ruta)||ruta}"${window.FaradayApp?'':' target="_blank"'}>términos de uso</a>.`;
      yes.addEventListener('click',()=>{agreed=true;try{localStorage.setItem(NORMAS,VERSION)}catch{}close(true)});
      return [el('ul',{class:'auth-erase-list'},...[t('Nada de insultos, odio, acoso, amenazas ni contenido sexual: tolerancia cero.'),t('No compartas datos personales, ni tuyos ni de nadie.'),t('Quien no lo cumple pierde lo que ha escrito y puede perder la cuenta.'),t('Si ves algo así, denúncialo o bloquea a quien lo escribe. Lo revisamos en 24 horas.')].map(text=>el('li',{text}))),
        yes,condiciones];
    }).finally(()=>{asking=null});
  }
  document.addEventListener('beforeinput',async event=>{
    const field=event.target,text=event.data;
    if(agreed||!field.matches?.(PUBLICO)||!text&&!/paste|drop|replacement/i.test(event.inputType))return;
    event.preventDefault();
    if(!await agree()||!field.isConnected)return;
    field.focus();if(!text||field.maxLength>0&&field.value.length+text.length>field.maxLength)return;
    field.setRangeText(text,field.selectionStart,field.selectionEnd,'end');field.dispatchEvent(new Event('input',{bubbles:true}));
  },true);

  // Los dos botones listos para pegar en cualquier pantalla. Lo que hacen viaja en el propio botón y se atiende aquí, en
  // captura: así la pantalla de debajo no toma el toque por suyo.
  const escapar=text=>String(text).replace(/[&<>"']/g,sign=>`&#${sign.charCodeAt(0)};`);
  function tools(target,name=t('este jugador'),{text='',only=''}={}){
    const about=escapar(JSON.stringify({target,name,text,block:only!=='report'}));
    const button=(what,label,title)=>only&&only!==what?'':`<button type="button" data-mod-do="${what}" data-mod-about="${about}" aria-label="${escapar(title)}">${label}</button>`;
    const quien=apodo(name),denuncia=target.kind==='liga'?t`Denunciar el nombre de la liga «${text}»`:t`Denunciar a ${quien}`;
    return `<span class="mod-tools">${button('report',t('Denunciar'),denuncia)}${button('block',t('Bloquear'),t`Bloquear a ${quien}`)}</span>`;
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-mod-do]');if(!button)return;
    event.preventDefault();event.stopPropagation();
    const {target,...about}=JSON.parse(button.dataset.modAbout);(button.dataset.modDo==='block'?block:report)(target,about);
  },true);

  document.addEventListener('click',event=>{if(event.target.closest?.('[data-mod-blocked]'))blocked()});
  window.Moderation={report,block,blocked,pick,agree,tools};
})();
