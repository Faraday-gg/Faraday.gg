// Apuestas en los duelos (decisión 0044), lado del servidor. Aquí solo se guarda qué nivel de apuesta trae cada jugador,
// para que su rival lo vea junto al nombre, y se anula en los duelos contra Faraday-bot. Con cuenta, el bote se cobra y se
// paga en lib/comunidad.mjs (decisión 0060); sin cuenta, en el navegador. Las cantidades y el cobro están en dist/bets-rules.js; la prueba
// tests/apuestas.test.mjs comprueba que esta lista y la del navegador coinciden.
export const BET_LEVELS={chispazo:10,calambre:12,'alto-voltaje':15};

// Nivel de apuesta que trae el jugador, o null si no es válido o aún no tiene nivel para él.
export function betTier(value,level){
  return typeof value==='string'&&Object.hasOwn(BET_LEVELS,value)&&Number.isInteger(level)&&level>=BET_LEVELS[value]?value:null;
}
// Juegos cuyos duelos no mueven faradios: ni apuesta, ni bote, ni premio por el resultado (la experiencia y las misiones
// siguen). Archivo Vivo, mientras los años de sus fotos estén en un archivo público (dist/archivo-vivo-rondas.js) y el
// banco sea de unas diez fotos: quien los lea gana siempre. La acción «juegos» de /api/duelo lo dice en `stakes`.
export const NO_STAKES=['archivo'];
export const gameStakes=game=>!NO_STAKES.includes(game);
// Lo que se enseña: contra el bot no se apuesta, y en un juego sin faradios tampoco.
export const visibleBet=(state,player)=>!gameStakes(state.game)||state.players.some(p=>p.bot)?null:player.bet||null;

// Apuestas en bote (decisión 0060): con cuenta, la apuesta ya no es contra la banca, sino entre los dos jugadores, y la
// cobra y la paga el servidor. Se juega la más baja de las dos apuestas; quien gana se lleva el bote menos BET_RAKE, que
// se destruye. Las cantidades son las de dist/bets-rules.js (tests/apuestas.test.mjs comprueba que coinciden).
export const BET_AMOUNTS={chispazo:25,calambre:60,'alto-voltaje':150};
export const BET_RAKE=.1;   // parte del bote que se destruye
export const BET_CAP=5;     // duelos con apuesta al día
// Lo que pone cada jugador en el bote de un duelo: la apuesta más baja de las dos, o 0 si alguno no apuesta o hay bot.
// En un duelo de tres (decisión 0082) ponen los tres: la más baja de las tres apuestas, o 0 si alguno no apuesta.
// En un juego sin faradios (NO_STAKES) nunca hay bote, aunque el duelo guardado traiga apuestas.
export function betStake(state){
  if(!state||!gameStakes(state.game)||state.players.length<(state.size||2)||state.players.some(player=>player.bot))return 0;
  const amounts=state.players.map(player=>BET_AMOUNTS[player.bet]||0);
  return amounts.every(Boolean)?Math.min(...amounts):0;
}
// Solo se puede entrar en el bote mientras se juega la primera pregunta: después ya se sabe cómo va el duelo.
export const betOpen=state=>state.status==='playing'&&state.rounds.length===1&&state.rounds[0].resolvedAt==null;
// Resultado de un duelo terminado para el jugador `me` (0 o 1): 'won', 'lost', 'draw' o 'void' (cancelado). Abandonar es perder.
// En tres: gana el bote quien queda arriba (o los que empatan arriba, que lo reparten); si empatan los tres, cada uno recupera lo suyo.
export function betResult(state,me){
  if(state.reason==='cancelado'||state.winner===null)return 'void';
  if(state.size===3&&state.winners)return state.winners.length>=state.players.length?'draw':state.winners.includes(me)?'won':'lost';
  return state.winner==='draw'?'draw':state.winner===me?'won':'lost';
}
// Lo que cobra un jugador que puso `stake` en el bote: ganando, el bote menos la comisión; en empate o anulado, lo suyo.
// size = jugadores en el bote (2 o 3) y winners = cuántos se reparten el bote (más de uno si empatan arriba).
export function betPayout(result,stake,{size=2,winners=1}={}){
  const pot=size*stake;
  return result==='won'?Math.floor((pot-Math.round(pot*BET_RAKE))/winners):result==='lost'?0:stake;
}
