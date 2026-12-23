// Una familia de motivos cortos, con el mismo control de sonido que todo Faraday.
(()=>{
  const root=293.66; // Re
  const cues={
    start:[[0,0,.12],[7,.09,.19]],
    clock:[[7,0,.12]],
    retry:[[0,0,.09]],
    pass:[[0,0,.12]],
    timeout:[[7,0,.11],[0,.09,.15]],
    settled:[[0,0,.16]],
    summary:[[0,0,.24],[7,.12,.25],[12,.25,.37]]
  };
  const responses={
    10:[[0,0,.18]],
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
    if(sound&&notes)motif(sound,notes,(event==='clock'||event==='retry') ? .022 : .033);
  }

  // Encendido y empuje del propulsor: un soplido que dura casi todo el vuelo y un zumbido grave que sube.
  function launch(points,bonus=false){
    const sound=output();
    if(!sound)return;
    const strength=bonus?1:Math.max(0,Math.min(1,points/118));
    sound.tone(70,0,.05,{type:'square',gain:.012});
    sound.noise?.(0,.7+.6*strength,{gain:.03,from:210,to:450+450*strength,q:.85,attack:.04});
    sound.tone(62,.02,.6+.5*strength,{type:'sawtooth',to:96+70*strength,gain:.008});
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
    motif(sound,responses[bonus?'million':points]||responses[10],.034,'triangle');
    if(bonus)sound.tone(root*2,.40,.37,{gain:.016});
  }

  window.AscensionAudio={play,launch,response,element,milestone};
})();
