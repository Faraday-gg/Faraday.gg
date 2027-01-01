// Estadísticas del perfil (decisión 0113): cuánto ha jugado cada uno en cada juego, para presumir. Aquí viven las cuentas
// (qué se apunta de cada partida, sin contar dos veces la misma), la comparación de los metros de Ascensión con alturas
// y viajes conocidos, y el dibujo de la pestaña. progress.js guarda las cifras dentro del progreso (state.plays), así que
// viajan con la cuenta igual que las medallas. No hay nada que ganar ni que perder con ellas: solo se enseñan.
(()=>{
  const t=window.I18n?.de('stats')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const KEEP=12; // Partidas recientes que se recuerdan por juego para no apuntarlas dos veces.
  const whole=value=>Number.isFinite(value)&&value>0?Math.round(value):0;
  const DUELS=['duel','ranked','duel3'];
  const freshGame=()=>({played:0,total:0,best:0,top:0,seen:{}});
  const freshDuel=()=>({played:0,won:0,draw:0,lost:0});

  // Deja las cifras guardadas en un estado válido. La primera vez (`old` = lo que ya se sabía del jugador) parte de sus
  // retos completados y de los duelos que recuerda este navegador.
  function normalize(saved,old={}){
    const first=!saved||typeof saved!=='object',from=first?{}:saved,plays={answers:whole(from.answers)};
    for(const game of ['ascension','traza','archivo']){
      const one=from[game]&&typeof from[game]==='object'?from[game]:{},seen={};
      for(const [key,count] of Object.entries(one.seen&&typeof one.seen==='object'?one.seen:{}).slice(-KEEP))if(whole(count))seen[key]=whole(count);
      plays[game]={played:whole(one.played),total:whole(one.total),best:whole(one.best),top:whole(one.top),seen};
    }
    for(const mode of DUELS){const one=from[mode]&&typeof from[mode]==='object'?from[mode]:{};plays[mode]={played:whole(one.played),won:whole(one.won),draw:whole(one.draw),lost:whole(one.lost)}}
    if(first){
      plays.answers=whole(old.days)*3;
      const won=whole(old.wins),draw=whole(old.draws),lost=whole(old.losses);
      plays.duel={played:won+draw+lost,won,draw,lost};
    }
    return plays;
  }

  // Apunta lo nuevo de una partida por rondas. `values` = lo conseguido en cada ronda hasta ahora (puntos o metros), en
  // orden; `per` = rondas de una partida; `tops` = rondas que cuentan como pleno. `key` identifica la partida (o el día,
  // si las partidas de un día comparten lista): lo ya apuntado de esa clave no se repite. Devuelve true si cambió algo.
  function tally(plays,game,key,values,per,tops=[]){
    const one=plays?.[game];
    if(!one||!one.seen||typeof key!=='string'||!key||!Array.isArray(values)||!(per>0))return false;
    const list=values.map(whole),done=Math.min(whole(one.seen[key]),list.length);
    if(list.length<=done)return false;
    for(let i=done;i<list.length;i++){one.total+=list[i];if(tops[i])one.top++}
    one.played+=Math.floor(list.length/per)-Math.floor(done/per);
    for(let start=0;start+per<=list.length;start+=per)one.best=Math.max(one.best,list.slice(start,start+per).reduce((sum,value)=>sum+value,0));
    delete one.seen[key];one.seen[key]=list.length;
    for(const old of Object.keys(one.seen).slice(0,-KEEP))delete one.seen[old];
    return true;
  }
  // Apunta un duelo terminado contra personas (los del bot y los abandonados no cuentan, como en las medallas).
  function duel(plays,{mode,result,bot,abandoned}={}){
    const one=plays?.[DUELS.includes(mode)?mode:'duel'];if(!one||bot||abandoned)return false;
    one.played++;one[result==='win'?'won':result==='draw'?'draw':'lost']++;return true;
  }

  // Con qué comparar los metros subidos. `kind`: 'alto' = algo que se sube; 'viaje' = un trayecto en línea recta. `al` = el nombre
  // con «al», en los que empiezan por «el»; `vuelta` = el viaje se da, no se va.
  const PLACES=[
    {m:104,kind:'alto',name:t('la Giralda de Sevilla')},
    {m:330,kind:'alto',name:t('la Torre Eiffel')},
    {m:828,kind:'alto',name:t('el Burj Khalifa, el edificio más alto del mundo'),al:t('al Burj Khalifa, el edificio más alto del mundo')},
    {m:3715,kind:'alto',name:t('el Teide'),al:t('al Teide')},
    {m:8849,kind:'alto',name:t('el Everest'),al:t('al Everest')},
    {m:39000,kind:'alto',name:t('el salto de Felix Baumgartner desde la estratosfera'),al:t('al salto de Felix Baumgartner desde la estratosfera')},
    {m:100000,kind:'alto',name:t('la frontera del espacio')},
    {m:400000,kind:'alto',name:t('la Estación Espacial Internacional')},
    {m:505000,kind:'viaje',name:t('de Madrid a Barcelona')},
    {m:1053000,kind:'viaje',name:t('de Madrid a París')},
    {m:5770000,kind:'viaje',name:t('de Madrid a Nueva York')},
    {m:10770000,kind:'viaje',name:t('de Madrid a Tokio')},
    {m:40075000,kind:'viaje',name:t('la vuelta al mundo'),vuelta:true},
    {m:384400000,kind:'viaje',name:t('de la Tierra a la Luna')}
  ];
  const number=(value,digits=0)=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:digits,useGrouping:'always'}).format(value);
  // Los metros, en la unidad que mejor se lee: «640 m», «12,4 km», «1.250 km».
  const distance=metres=>metres<1000?`${number(metres)} m`:`${number(metres/1000,metres<100000?1:0)} km`;
  // La frase de la comparación y lo que falta para la siguiente. Sin metros no se compara con nada.
  function compare(metres){
    const total=whole(metres),index=PLACES.findLastIndex(place=>place.m<=total),place=PLACES[index],next=PLACES[index+1];
    const left=next&&distance(next.m-total),far=next&&distance(next.m);
    const goal=!next?'':next.vuelta?t`Te faltan ${left} para dar ${next.name} (${far}).`:next.kind==='viaje'?t`Te faltan ${left} para ir ${next.name} (${far}).`
      :next.al?t`Te faltan ${left} para llegar ${next.al} (${far}).`:t`Te faltan ${left} para llegar a ${next.name} (${far}).`;
    if(!place)return {text:total?t('Cada respuesta válida añade metros al vuelo.'):t('Juega una Ascensión y empieza a sumar metros.'),goal};
    const times=total/place.m,many=times>=1.5?number(Math.floor(times*10)/10,1):'';
    const text=place.kind==='viaje'
      ?place.vuelta?(many?t`Eso es como dar ${many} veces ${place.name}, pero hacia arriba.`:t`Eso es como dar ${place.name}, pero hacia arriba.`)
        :(many?t`Eso es como ir ${many} veces ${place.name}, pero hacia arriba.`:t`Eso es como ir ${place.name}, pero hacia arriba.`)
      :(many?t`Eso es como subir ${many} veces ${place.name}.`:t`Ya has subido más que ${place.name} (${distance(place.m)}).`);
    return {text,goal};
  }

  // Lo que se pinta. `data` = las cifras del resto del progreso que también se enseñan (retos, racha, «Casi casi»…).
  const percent=(part,all)=>all?t`${number(part/all*100)}\u00a0%`:'—';
  const tile=(value,label,strong=false)=>`<li${strong?' class="is-strong"':''}><b>${value}</b><span>${label}</span></li>`;
  const card=(id,name,note,tiles,extra='')=>`<article class="stats-card" data-stats="${id}"><h4>${name}<small>${note}</small></h4><ul class="stats-grid">${tiles.join('')}</ul>${extra}</article>`;
  const counted=(value,one,more,strong)=>tile(number(value),value===1?one:more,strong); // en singular cuando es uno
  function render(plays,data={}){
    const n=key=>whole(data[key]),asc=plays.ascension,traza=plays.traza,archivo=plays.archivo,versus=compare(asc.total);
    const duels=DUELS.reduce((sum,mode)=>({played:sum.played+plays[mode].played,won:sum.won+plays[mode].won,draw:sum.draw+plays[mode].draw,lost:sum.lost+plays[mode].lost}),freshDuel());
    const line=(mode,name)=>plays[mode].played?`<li><span>${name}</span><b>${plays[mode].played===1?t`${number(plays[mode].won)} de ${number(plays[mode].played)} ganado`:t`${number(plays[mode].won)} de ${number(plays[mode].played)} ganados`}</b></li>`:'';
    const modes=line('duel',t('Partida rápida y amigos'))+line('ranked',t('Clasificatorias'))+line('duel3',t('Duelo a tres'));
    const games=n('days')+duels.played+asc.played+traza.played+archivo.played;
    return `<div class="stats-tab"><h3 class="mission-title">${games===1?t`Tus estadísticas <small>${number(games)} partida en total</small>`:t`Tus estadísticas <small>${number(games)} partidas en total</small>`}</h3>
${card('reto',t('Reto del día'),t('Estimaciones diarias y archivo'),[
  counted(n('days'),t('reto completado'),t('retos completados'),true),counted(Math.max(plays.answers,n('days')*3),t('respuesta'),t('respuestas')),
  tile(number(n('casi')),t('«Casi casi»'),true),tile(number(n('near')),t('a menos de 2×')),
  counted(n('round'),t('reto redondo'),t('retos redondos')),tile(number(n('streak')),t('mejor racha de días'))],
  `<p class="stats-note">${t('«Casi casi» es clavarla a menos de 1,1×. Un reto redondo queda por debajo de 1,5× de media.')}</p>`)}
${card('duelos',t('Duelos'),t('Contra otras personas'),[
  counted(duels.played,t('duelo jugado'),t('duelos jugados'),true),counted(duels.won,t('ganado'),t('ganados'),true),
  tile(percent(duels.won,duels.played),t('de victorias')),counted(duels.draw,t('empatado'),t('empatados')),
  counted(duels.lost,t('perdido'),t('perdidos')),tile(number(n('duelStreak')),t('mejor racha'))],
  (modes?`<ul class="stats-lines">${modes}</ul>`:'')+`<p class="stats-note">${t('No cuentan las prácticas con el bot ni los duelos abandonados.')}</p>`)}
${card('ascension',t('Ascensión'),t('Siete preguntas por partida'),[
  tile(number(asc.played),asc.played===1?t('ascensión'):t('ascensiones'),true),tile(distance(asc.total),t('ascendidos'),true),
  tile(distance(asc.best),t('mejor ascensión')),counted(asc.top,t('respuesta de cumbre'),t('respuestas de cumbre'))],
  `<p class="stats-compare"><span aria-hidden="true">↑</span><span><b>${asc.total?t`Has ascendido ${distance(asc.total)}.`:t('Aún no has subido nada.')}</b> ${versus.text}${versus.goal?` <small>${versus.goal}</small>`:''}</span></p>`)}
${card('traza',t('Traza'),t('Dibuja cómo siguió la gráfica'),[
  tile(number(traza.played),traza.played===1?t('partida'):t('partidas'),true),counted(traza.total,t('punto'),t('puntos')),tile(number(traza.best),t('mejor partida'))])}
${card('archivo',t('Archivo Vivo'),t('¿De qué año es la foto?'),[
  tile(number(archivo.played),archivo.played===1?t('partida'):t('partidas'),true),counted(archivo.total,t('punto'),t('puntos')),tile(number(archivo.best),t('mejor partida'))])}
<p class="stats-note">${t('Ascensión, Traza, Archivo Vivo y el desglose de duelos se cuentan desde que existe este apartado.')}</p></div>`;
  }
  window.Stats={normalize,tally,duel,compare,distance,render,PLACES};
})();
