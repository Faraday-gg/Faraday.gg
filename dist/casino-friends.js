// Presencia y mesa compartida de Texas Hold'em. El servidor reparte, guarda las cartas de cada uno, lleva los
// turnos y liquida el bote; aquí solo se enseña la mesa y se envían las jugadas. Por el mismo camino van el chat
// y los gestos: cada latido lleva el último gesto y trae los mensajes de los amigos.
import {pokerTable,pokerActions,runClocks} from './casino-tables.js';
import {casinoSound as sfx} from './casino-sound.js';

const t=globalThis.I18n?.de('casino-friends')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));

export function casinoFriends({panel,shell,onPresence,position,closeSalon,onChat,onNotice}){
  let enabled=false,active=false,working=false,state=null,error='',raise=0,turnKey='',signature='',epoch=0,timer,flight,receivedAt=0;
  // Reloj del turno: cuándo se acaba (en tiempo de este navegador), cuánto dura y el último segundo que sonó.
  let deadline=0,ticker=0,second=0;
  const turnTime=()=>state?.table?.round?.turnTime||30000;
  // Chat y gestos: el último gesto propio, el número del último mensaje ya enseñado y si es la primera respuesta.
  let act=null,heard=0,first=true;
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const money=n=>new Intl.NumberFormat(globalThis.I18n?.locale||'es-ES',{useGrouping:'always'}).format(n)+' ≈';
  const button=(action,label,disabled=false,kind='casino-option')=>`<button type="button" class="${kind}" data-casino-action="${action}" ${disabled?'disabled':''}>${label}</button>`;
  const actions=(...buttons)=>`<div class="stage-actions">${buttons.join('')}</div>`;
  async function request(action,extra={}){
    const response=await fetch('/api/casino',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(5500)
    }).catch(()=>null);
    if(!response)return {ok:false,status:0,error:t('Se ha ido la corriente. Revisa tu conexión e inténtalo de nuevo.')};
    return {ok:response.ok,status:response.status,...await response.json()};
  }
  // Lo que se ve: la mesa (para pokerTable) y la barra de abajo.
  function view(){
    const alone={seats:[{name:t('Tú'),look:window.Progress?.look?.()}],say:t('Mesa de amigos')};
    if(!enabled)return {...alone,center:`<p>${t('Comparte tu avatar y tu posición con tus amigos mientras estés en el Salón y sentaos a jugar juntos.')}</p>`,
      bar:actions(button('enable',t('Entrar con amigos'),working,'casino-play'),button('profile',t('Abrir el panel de amigos')))};
    if(!state)return {...alone,center:`<p>${t('Conectando con el Salón…')}</p>`,bar:actions(button('exit',t('Cancelar')))};
    const {table,tables,players,coins,small,big,cap}=state;
    const balance=`<p class="casino-shared-balance">${t`Monedero compartido <strong>${money(coins)}</strong>`}</p>`;
    if(!table)return {...alone,
      center:`<p>${players.length?t`En el Salón: ${players.map(peer=>escape(peer.name)).join(', ')}.`:t('Tus amigos aparecerán aquí cuando entren en el Salón compartido.')}</p>
        <p>${t`Texas Hold'em para 2 a 4 amigos. Ciegas ${small} y ${big}. Cada uno juega la mano con lo que tenga, hasta ${money(cap)}.`}</p>
        ${tables.length?`<ul class="casino-seats">${tables.map(room=>`<li><span>${t`Mesa de ${escape(room.name)} · ${room.seats}/4`}</span><button class="casino-option" type="button" data-casino-action="join" data-room="${escape(room.id)}">${t('Sentarme')}</button></li>`).join('')}</ul>`:''}`,
      bar:balance+actions(button('create',t('Abrir mi mesa'),false,'casino-play'),button('exit',t('Dejar de compartir')))};
    const {round,seats,host}=table,me=seats.find(seat=>seat.mine),live=!!round&&round.stage!=='done';
    const mine=round?round.seats.findIndex(seat=>seat.mine):-1;
    const stand=button('stand',t('Levantarme'));
    // La última mano se sigue viendo hasta que se reparte la siguiente; quien acaba de llegar ve los asientos.
    if(round&&(live||mine>=0)){
      const list=round.seats.map((seat,i)=>({...seat,bet:live?seat.bet:0,button:i===round.button,turn:i===round.turn,clock:live&&i===round.turn,allin:seat.allin&&live,
        cards:seat.cards||(seat.folded&&!live?undefined:null)}));
      const at=Math.max(0,mine),turn=round.seats[round.turn];
      return {seats:[...list.slice(at),...list.slice(0,at)],board:round.board,pot:live?round.pot:0,
        say:!live?t('Mano terminada'):round.turn===mine?t('Tú hablas'):t`Habla ${turn?.name||''}`,
        mine:live&&round.turn!==mine?t`A ${escape(turn?.name||'')} le quedan <strong><span data-clock-text></span> s</strong>`:'',
        bar:round.legal?pokerActions(round.legal,raise,big,{pot:round.pot,current:Math.max(0,...round.seats.map(seat=>seat.bet||0)),stack:round.seats[mine]?.stack,clock:true})
          :live?`<div class="stage-actions"><p class="pk-wait">${mine>=0&&!round.seats[mine].folded?t`Habla ${escape(turn?.name||'')}…`:t('Esperando a la siguiente mano.')}</p>${stand}</div>`
          :balance+actions(button('ready',me?.ready?t('Mejor espero'):t('Quiero otra mano'),!me?.ready&&coins<big,'casino-play'),
            host?button('deal',t('Repartir'),seats.length<2||seats.some(seat=>!seat.ready)):'',stand)};
    }
    const at=Math.max(0,seats.indexOf(me)),list=seats.map(seat=>({...seat,note:seat.ready?t('Dentro'):t('Esperando')}));
    return {seats:[...list.slice(at),...list.slice(0,at)],say:t('Hagan juego'),
      center:`<p>${seats.length<2?t('Esperando a que se siente algún amigo.'):t`Ciegas ${small} y ${big}. Cuando estéis todos listos, quien abrió la mesa reparte.`}</p>`,
      bar:balance+actions(button('ready',me?.ready?t('Mejor espero'):t('Quiero jugar'),!me?.ready&&coins<big,'casino-play'),
        host?button('deal',t('Repartir'),seats.length<2||seats.some(seat=>!seat.ready)):'',stand)};
  }
  function render(){
    if(!active)return;
    const {bar,...table}=view();
    // En móvil, corto: tiene que caber en una línea junto al saldo.
    const html=shell(window.matchMedia('(max-width: 760px)').matches?t('Con amigos'):t('Póker con amigos'),t("Salón compartido · Texas Hold'em"),pokerTable(table),`<p class="casino-shared-error" role="status">${escape(error)}</p>${bar}`);
    if(html===signature)return;
    const focus=document.activeElement;
    const field=panel.contains(focus)?[...focus.attributes].find(attr=>attr.name==='data-poker'||attr.name==='data-casino-action'||attr.name==='data-casino-leave'):null;
    signature=html;
    panel.innerHTML=html;
    updateClock();
    if(field){
      const replacement=[...panel.querySelectorAll('button:not(:disabled)')].find(item=>
        item.getAttribute(field.name)===field.value&&item.dataset.room===focus.dataset.room);
      (replacement||panel.querySelector('[data-casino-leave]'))?.focus({preventScroll:true});
    }
  }
  // Barras y segundos del turno. Con el turno propio, los últimos cinco segundos suenan.
  function updateClock(){
    const round=state?.table?.round;
    if(!active||!round||round.stage==='done'||round.turn===null||!deadline)return;
    runClocks(panel,deadline,turnTime());
    const left=Math.ceil((deadline-performance.now())/1000);
    if(round.legal&&left!==second&&left>0&&left<=5)sfx.tick(left<=3);
    second=left;
  }
  // Los sonidos de la mesa salen de comparar lo que había con lo que llega: reparto, cartas comunes, la jugada de
  // quien tenía el turno, tu turno y quién se lleva el bote. Si entre dos latidos pasan varias jugadas, suena la última.
  function cue(before,after){
    if(!after)return;
    if(!before||before.id!==after.id){if(after.stage!=='done'){sfx.chips(10);sfx.deal(after.seats.length)}return}
    if(after.board.length>before.board.length)setTimeout(()=>sfx.board(after.board.length-before.board.length),300);
    const who=before.turn,was=before.seats[who],now=after.seats[who];
    if(who!==null&&was&&now&&(who!==after.turn||before.stage!==after.stage)){
      if(now.folded&&!was.folded)sfx.fold();
      else if(now.allin&&!was.allin)sfx.allIn();
      else if(now.stack<was.stack)sfx[after.board.length===before.board.length&&now.bet>Math.max(...before.seats.map(seat=>seat.bet||0))?'raise':'call']();
      else sfx.check();
    }
    if(after.legal&&!before.legal)sfx.turn();
    if(after.stage==='done'&&before.stage!=='done'){
      const me=after.seats.findIndex(seat=>seat.mine);
      setTimeout(()=>me>=0&&after.seats[me].won>0?sfx.win():sfx.gather(),450);
    }
  }
  function update(data){
    receivedAt=performance.now();
    if(active)cue(state?.table?.round,data.table?.round);
    state=data;
    // La cantidad elegida para subir solo vale para el turno en que se eligió.
    const round=data.table?.round,key=round?`${round.id}:${round.stage}:${round.turn}`:'';
    if(key!==turnKey){turnKey=key;raise=0;second=0}
    deadline=round&&round.ends?receivedAt+round.ends-data.serverTime:0;
    onPresence(data.players,data.table?.seat??null);
    // Mensajes nuevos de los amigos. Los que ya estaban al entrar, o los viejos, van al registro sin bocadillo.
    for(const message of data.chat||[]){
      if(message.n<=heard)continue;
      heard=message.n;
      if(!message.mine)onChat?.({...message,old:first||data.serverTime-message.at>8000});
    }
    first=false;
    render();
  }
  function send(action,extra={}){
    const generation=epoch;
    if(working){
      if(action!=='pulse')return flight.then(()=>{if(generation===epoch)return send(action,extra)});
      return;
    }
    flight=perform(action,extra,generation);
    return flight;
  }
  async function perform(action,extra,generation){
    working=true;
    try{
      const data=await request(action,extra);
      if(generation!==epoch)return;
      if(!data.ok){
        if(action==='chat'){onNotice?.(data.error);return}
        error=data.error;
        if(data.status===401||(action==='pulse'&&data.status===409&&(data.code==='perfil-amigos'||data.error.startsWith('Activa')))){
          enabled=false;state=null;onPresence(null);clearInterval(timer);
        }
        return;
      }
      error='';
      update(data);
    }catch{
      if(generation===epoch)error=t('No se ha podido completar. Inténtalo de nuevo.');
    }finally{
      if(generation===epoch){working=false;render()}
    }
  }
  const pulse=()=>{
    updateClock();
    return send('pulse',{...position(),look:window.Progress?.look?.(),...(act?{act}:{})});
  };
  function stop(){
    const wasEnabled=enabled;
    epoch++;working=false;enabled=false;state=null;error='';first=true;clearInterval(timer);onPresence(null);render();
    if(wasEnabled)Promise.resolve(flight).then(()=>{
      if(!enabled)fetch('/api/casino',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"action":"exit"}',keepalive:true}).catch(()=>{});
    });
  }
  function click(event){
    const item=event.target.closest('button');
    if(!item||!active)return;
    const move=item.dataset.poker,round=state?.table?.round;
    if(move){
      if(!round?.legal)return;
      const {minTo,maxTo}=round.legal;
      return send('act',{id:round.id,move,...(move==='raise'?{to:Math.min(maxTo,Math.max(minTo,raise||minTo))}:{})});
    }
    const action=item.dataset.casinoAction;
    if(action==='enable'){
      if(enabled)return;
      enabled=true;error='';render();
      pulse();timer=setInterval(pulse,1200);
    }else if(action==='exit')stop();
    else if(action==='profile'){
      closeSalon();
      document.querySelector('.portal-social-open')?.click();
    }else if(action==='join')send(action,{id:item.dataset.room});
    else if(action==='ready')send(action,{ready:!state.table.seats.find(seat=>seat.mine).ready,previous:state.table.round?.id??null});
    else if(action==='deal')send(action,{id:state.table.id,previous:state.table.round?.id??null});
    else if(action==='stand'||action==='create')send(action);
  }
  return {
    open(){active=true;signature='';render();clearInterval(ticker);ticker=setInterval(updateClock,250)},
    hide(){active=false;clearInterval(ticker)},stop,click,raise(to){raise=to},
    // Un gesto o un salto: sale con el siguiente latido, que se adelanta para que los amigos lo vean pronto.
    act(value){act=value;if(enabled)pulse()},
    // Un mensaje para los amigos. Devuelve false si el Salón compartido no está abierto.
    say(text){if(!enabled)return false;send('chat',{text});return true}
  };
}
