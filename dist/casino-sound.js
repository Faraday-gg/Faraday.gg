// Sonidos del Salón: fichas, cartas, golpes en el tapete, la bola de la ruleta y el reloj de cada turno. Se hacen con
// las piezas de sound.js (tonos y ruido filtrado con Web Audio, sin archivos), así que obedecen al mismo silencio y
// volumen que el resto del juego. Las tragaperras tienen los suyos en casino-slots.js.
const S=()=>window.Sound;
const vary=(n,spread=.08)=>n*(1+(Math.random()*2-1)*spread);

// Una ficha contra otra: un golpe agudo y corto, con un segundo rebote apenas después. Cada ficha suena un poco
// distinta para que un montón no parezca la misma muestra repetida.
function clack(at=0,gain=.13){
  const sound=S();if(!sound)return;
  const pitch=vary(4300,.18);
  sound.noise(at,.035,{gain,from:pitch,q:4,attack:.002});
  sound.tone(vary(3600,.1),at,.045,{type:'triangle',gain:gain*.22});
  sound.noise(at+vary(.016,.3),.025,{gain:gain*.55,from:pitch*1.35,q:5,attack:.002});
}
// Varias fichas que caen o se apilan, con huecos irregulares.
function stack(count=3,at=0,gain=.12){
  let t=at;
  for(let i=0;i<count;i++){clack(t,gain*(1-i/(count*2.2)));t+=.022+Math.random()*.038}
  return t;
}
// Una carta que sale del mazo: el roce al deslizarse y el toque al caer en el tapete.
function card(at=0,gain=.11){
  const sound=S();if(!sound)return;
  sound.noise(at,.075,{gain,from:vary(2600),to:vary(6800),q:1.2,attack:.004});
  sound.noise(at+.065,.03,{gain:gain*.7,from:700,filter:'lowpass',attack:.002});
}

export const casinoSound={
  // Elegir una ficha.
  pick(){clack(0,.08)},
  // Dejar fichas en la mesa: una sola o un montón según la cantidad.
  chips(amount=1){stack(Math.max(1,Math.min(9,Math.round(Math.log2(amount+1)))))},
  // Recoger fichas de la mesa (deshacer, borrar): un arrastre suave y unas pocas fichas.
  sweep(){S()?.noise(0,.28,{gain:.05,from:1800,to:600,q:.8,attack:.06});stack(3,.12,.08)},
  // Reparto: dos cartas a cada jugador, de una en una. «players» = jugadores en la mesa.
  deal(players=5){for(let i=0;i<players*2;i++)card(i*.085,.1)},
  // Cartas comunes: el flop sale de tres en tres; el turn y el river, de una.
  board(count=1){for(let i=0;i<count;i++)card(i*.16,.12)},
  // Pasar: dos golpes de nudillos en el tapete.
  check(){
    const sound=S();if(!sound)return;
    for(const at of [0,.13]){sound.tone(vary(170,.05),at,.09,{gain:.2,to:110});sound.noise(at,.04,{gain:.09,from:480,filter:'lowpass',attack:.002})}
  },
  // Igualar, apostar o subir.
  call(){stack(3)},
  raise(){stack(6,0,.13)},
  // Retirarse: las cartas se deslizan boca abajo hacia la crupier.
  fold(){S()?.noise(0,.3,{gain:.06,from:2400,to:700,q:.8,attack:.05})},
  // Todo dentro: un golpe grave y una cascada de fichas.
  allIn(){const sound=S();sound?.tone(72,0,.6,{gain:.22,to:44});sound?.noise(0,.35,{gain:.08,from:900,to:120,filter:'lowpass'});stack(10,.05,.12)},
  // Te toca: dos notas suaves.
  turn(){const sound=S();sound?.bell(988,0,.5,{gain:.045});sound?.bell(1319,.12,.7,{gain:.045})},
  // El reloj del turno, en los últimos segundos. Más agudo y fuerte cuanto menos queda.
  tick(urgent=false){S()?.tone(urgent?2400:1900,0,.03,{type:'square',gain:urgent?.04:.022})},
  // Se acabó el tiempo.
  timeout(){S()?.tone(330,0,.28,{type:'sawtooth',gain:.035,to:200})},
  // Ganas: las fichas vienen hacia ti y suena una escala que sube.
  win(){stack(8,0,.12);[784,988,1175,1568].forEach((f,i)=>S()?.bell(f,.18+i*.09,.6,{gain:.04}))},
  // Otro se lleva el bote: solo se oye cómo se recogen las fichas.
  gather(){S()?.noise(0,.35,{gain:.05,from:1600,to:500,q:.8,attack:.05});stack(5,.1,.09)},
  // Pierdes: dos notas que bajan, sin dramatismo.
  lose(){const sound=S();sound?.tone(392,0,.22,{type:'triangle',gain:.035});sound?.tone(311,.16,.32,{type:'triangle',gain:.035})},
  // No se puede: un toque grave.
  deny(){S()?.tone(220,0,.12,{type:'triangle',gain:.05})},
  // Ruleta: la bola corre por el borde, cada vez más despacio, golpea los rombos, baja y bota en la casilla.
  // «ms» = lo que tarda en pararse (lo mismo que la animación).
  ball(ms=6200){
    const sound=S();if(!sound)return;
    const total=ms/1000;
    sound.noise(0,total*.86,{gain:.045,from:1100,to:500,q:1.4,attack:.2});
    let t=.1,gap=.055;
    while(t<total*.84){sound.noise(t,.018,{gain:.035,from:vary(3400,.15),q:6,attack:.002});t+=gap;gap*=1.06}
    [[.86,.09],[.91,.07],[.95,.05]].forEach(([at,gain])=>{sound.noise(total*at,.03,{gain,from:2600,q:3,attack:.002});sound.tone(1500,total*at,.04,{type:'triangle',gain:gain*.25})});
    sound.noise(total,.05,{gain:.1,from:1800,q:2,attack:.002});
  },
  // Crash: despegue, reventón y retirada a tiempo.
  takeoff(){S()?.noise(0,1.2,{gain:.05,from:400,to:2600,q:1,attack:.3})},
  bust(){const sound=S();sound?.noise(0,.7,{gain:.24,from:1400,to:90,filter:'lowpass',attack:.004});sound?.tone(96,0,.6,{gain:.18,to:38})},
  cash(){stack(5,0,.12);S()?.bell(1319,.12,.6,{gain:.045})}
};
