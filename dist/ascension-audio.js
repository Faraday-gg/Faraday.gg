// Una familia de motivos cortos, con el mismo control de sonido que todo Faraday.
(()=>{
  const root=293.66; // Re
  const cues={
    start:[[0,0,.12],[7,.09,.19]],
    open:[[12,0,.1]],
    send:[[19,0,.07]],
    clock:[[7,0,.12]],
    pass:[[0,0,.12]],
    timeout:[[7,0,.11],[0,.09,.15]],
    settled:[[0,0,.16]],
    summary:[[0,0,.24],[7,.12,.25],[12,.25,.37]]
  };
  const quietCues=new Set(['clock','open','send']);
  const responses={
    10:[[0,0,.18]],
    15:[[0,0,.14],[2,.10,.18]],
    30:[[0,0,.14],[7,.10,.20]],
    60:[[0,0,.14],[4,.09,.14],[12,.18,.24]],
    85:[[0,0,.14],[7,.09,.16],[16,.19,.29]],
    100:[[0,0,.15],[7,.10,.16],[12,.20,.19],[16,.30,.36]],
    million:[[0,0,.13],[7,.09,.14],[12,.18,.16],[19,.27,.21],[24,.40,.40]]
  };

  function output(){
    return !document.hidden&&window.Sound?.on?window.Sound:null;
  }

  function motif(sound,notes,gain,type='sine'){
    notes.forEach(([step,at,duration],index)=>{
      sound.tone(root*2**(step/12),at,duration,{type,gain:gain*(index===0?1:.84)});
    });
  }

  function play(event){
    const sound=output(),notes=cues[event];
    if(!sound)return;
    // Respuesta que no vale: un golpe grave y apagado, no una nota.
    if(event==='retry'){
      sound.tone(118,0,.16,{to:62,gain:.05});
      sound.noise?.(0,.07,{gain:.014,from:300,filter:'lowpass',attack:.004});
    }else if(notes)motif(sound,notes,quietCues.has(event)?.022:.033);
  }

  // Encendido del propulsor: suena igual para todas las respuestas, para no adelantar el premio.
  function launch(){
    const sound=output();
    if(!sound)return;
    sound.tone(70,0,.05,{type:'square',gain:.012});
    sound.noise?.(0,.5,{gain:.026,from:210,to:420,q:.85,attack:.04});
    sound.tone(62,.02,.5,{type:'sawtooth',to:92,gain:.008});
  }
  // El empuje se pide a trozos mientras dura el vuelo: si se salta, se calla enseguida. Sube con la velocidad.
  function thrust(power=0,golden=false){
    const sound=output();
    if(!sound)return;
    const level=Math.max(0,Math.min(1,power));
    sound.noise?.(0,.46,{gain:.012+.016*level,from:260+500*level,to:320+700*level,q:.85,attack:.08});
    if(golden)sound.tone(root*4,0,.3,{type:'triangle',to:root*4.5,gain:.006});
  }
  // Cada baliza que se cruza suena un poco más aguda que la anterior.
  const scale=[0,2,4,7,9,12];
  function gate(index){
    const sound=output();
    if(!sound)return;
    const pitch=2**(scale[Math.max(0,Math.min(scale.length-1,index))]/12);
    sound.tone(root*2*pitch,0,.16,{type:'triangle',gain:.02});
    sound.tone(root*4*pitch,.03,.2,{type:'triangle',gain:.009});
  }
  // «1 de un millón»: el segundo empujón, pasada la última baliza, y los golpes del contador al llegar.
  function gold(){
    const sound=output();
    if(!sound)return;
    sound.noise?.(0,.5,{gain:.03,from:500,to:2600,q:.9,attack:.03});
    [12,16,19,24].forEach((step,index)=>sound.tone(root*2*2**(step/12),index*.06,.22,{type:'triangle',gain:.017}));
  }
  function beat(index,total=8){
    const sound=output();
    if(!sound)return;
    sound.tone(root*2*2**((index*2-2)/12),0,index===total?.3:.07,{type:'square',gain:index===total?.012:.008});
  }

  // Lo que se cruza durante el vuelo. Son sonidos breves y bajos para que no tapen la respuesta.
  const passing={
    birds:s=>{s.tone(2600,0,.06,{type:'triangle',to:3300,gain:.012});s.tone(2900,.09,.07,{type:'triangle',to:3600,gain:.01})},
    kite:s=>s.noise?.(0,.18,{gain:.012,from:1800,to:900,q:2,attack:.02}),
    heli:s=>{for(let i=0;i<4;i++)s.noise?.(i*.07,.05,{gain:.02,from:260,filter:'lowpass',attack:.005})},
    balloon:s=>s.noise?.(0,.38,{gain:.02,from:520,to:880,q:.7,attack:.05}),
    cloud:s=>s.noise?.(0,.32,{gain:.012,from:1400,to:500,q:.6,attack:.06}),
    cirrus:s=>s.noise?.(0,.24,{gain:.009,from:2400,to:1200,q:.6,attack:.05}),
    plane:s=>{s.noise?.(0,.55,{gain:.022,from:350,to:1300,q:.8,attack:.12});s.tone(170,0,.5,{to:118,gain:.008})},
    jet:s=>s.noise?.(0,.34,{gain:.022,from:900,to:3400,q:.9,attack:.04}),
    weather:s=>s.tone(620,0,.16,{type:'triangle',to:920,gain:.012}),
    rocket:s=>s.noise?.(0,.6,{gain:.026,from:180,to:620,filter:'lowpass',attack:.08}),
    satellite:s=>{s.tone(1760,0,.05,{gain:.01});s.tone(1760,.1,.05,{gain:.01})},
    astronaut:s=>{s.tone(1180,0,.05,{type:'square',gain:.006});s.noise?.(.05,.09,{gain:.008,from:3000,filter:'highpass'})},
    asteroid:s=>s.tone(92,0,.22,{to:48,gain:.02}),
    ufo:s=>{s.tone(520,0,.14,{type:'triangle',to:780,gain:.01});s.tone(780,.14,.14,{type:'triangle',to:520,gain:.01})}
  };
  function element(kind){
    const sound=output();
    if(sound&&passing[kind])passing[kind](sound);
  }

  // Al cruzar un hito, una campanilla breve una octava por encima del motivo de la partida.
  function milestone(){
    const sound=output();
    if(!sound)return;
    sound.tone(root*4,0,.22,{type:'triangle',gain:.014});
    sound.tone(root*6,.07,.3,{type:'triangle',gain:.011});
  }

  function response(points,{bonus=false,reason}={}){
    const sound=output();
    if(!sound)return;
    if(!points){play(reason==='timeout'?'timeout':'pass');return}
    const level=Object.keys(responses).map(Number).filter(value=>value<=points).at(-1)||10;
    motif(sound,responses[bonus?'million':level],.034,'triangle');
    if(bonus)sound.tone(root*2,.40,.37,{gain:.016});
  }

  window.AscensionAudio={play,launch,thrust,gate,gold,beat,response,element,milestone};
})();
