// El fondo y el propulsor comparten la altura de la partida. La pregunta y el resultado viven fuera del lienzo.
// El paisaje se pinta en pixel art a baja resolución (unos 180 px de alto) y el navegador lo
// amplía con un factor entero y `image-rendering: pixelated`, como hacen los juegos de referencia.
// Cada tramo de altura genera de forma determinista sus elementos (pájaros, globos, aviones,
// satélites...), que se mueven en varias capas para que el ascenso se lea con claridad.
// En cada vuelo se cruzan las balizas de los niveles: el avatar se para en la de su respuesta, y hasta entonces no se
// sabe cuál es. Por eso el empuje de salida es el mismo para todas.
(()=>{
  // No se llama t: en este archivo t es el tiempo. Los rótulos en mayúsculas se pintan con las letras de «glyphs».
  const tFlight=window.I18n?.de('ascension-flight')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const mounted=new WeakMap(),spaceHeight=3500;
  const zones=[
    {height:0,name:tFlight('Plataforma')},
    {height:150,name:tFlight('Cielo abierto')},
    {height:700,name:tFlight('Atardecer')},
    {height:1300,name:tFlight('Crepúsculo')},
    {height:2000,name:tFlight('Noche')},
    {height:spaceHeight,name:tFlight('Espacio')},
    {height:5200,name:tFlight('Espacio profundo')}
  ];
  // Una respuesta rara ya cambia de cielo: atardecer a 700 m, noche a 2.000 y espacio a 3.500.
  const skies=[
    {at:0,zenith:[62,120,184],air:[118,176,214],horizon:[248,208,160]},
    {at:.1,zenith:[52,100,178],air:[110,158,212],horizon:[244,200,168]},
    {at:.2,zenith:[64,52,124],air:[198,104,116],horizon:[255,178,98]},
    {at:.37,zenith:[26,22,72],air:[86,50,112],horizon:[216,104,98]},
    {at:.57,zenith:[8,12,38],air:[16,26,66],horizon:[44,56,112]},
    {at:1,zenith:[3,4,14],air:[5,8,24],horizon:[12,18,44]},
    {at:1.6,zenith:[2,2,8],air:[3,4,14],horizon:[6,8,22]}
  ];
  // Hitos que pasan durante el vuelo, de uno en uno. Los metros son del juego, no del mundo real.
  const milestones=[
    [420,tFlight('TECHO DE LOS PÁJAROS')],
    [1100,tFlight('RUTA DE LOS AVIONES')],
    [1600,tFlight('ÚLTIMOS GLOBOS')],
    [2600,tFlight('AURORAS')],
    [3000,tFlight('ESTRELLAS FUGACES')],
    [3500,tFlight('EMPIEZA EL ESPACIO')],
    [4300,tFlight('ESTACIÓN ESPACIAL')],
    [5200,tFlight('RUMBO A LA LUNA')],
    [6500,tFlight('CAMINO DE MARTE')],
    [8000,tFlight('ANILLOS DE SATURNO')]
  ];
  // Balizas: una por nivel, a la altura de su premio. Colores de `--tier` (ascension-final.css).
  const TIERS=[[10,tFlight('CONOCIDA'),'#b9c6d6'],[15,tFlight('MUY VISTA'),'#f0986f'],[30,tFlight('INGENIOSA'),'#8fdcae'],[60,tFlight('RARA'),'#7cc6ff'],[85,tFlight('EXTRAORDINARIA'),'#c5a9ff'],[100,tFlight('DE CUMBRE'),'#ffd257']];
  const METRES=10;
  // Lo raro vuela más tiempo. GOLD: el tramo dorado de «1 de un millón», que sigue subiendo tras la última baliza.
  const TIMES=[[10,2200],[15,2400],[30,2600],[60,3000],[85,3600],[100,4200]],MILLION=4800,GOLD=1000;
  // Despegue: 0,9 s y 40 m iguales para todas las respuestas.
  const LIFT=.9,LIFT_M=40;
  const clamp=(n,min=0,max=1)=>Math.min(max,Math.max(min,n));
  const mix=(a,b,t)=>a+(b-a)*t;
  const ease=t=>t*t*(3-2*t);
  const between=(value,from,to)=>ease(clamp((value-from)/(to-from)));
  const meters=value=>Math.max(0,Number.isFinite(Number(value))?Number(value):0);
  const zoneFor=height=>zones.findLast(zone=>height>=zone.height).name;
  const quiet=reaction=>({mood:reaction?.then??reaction?.mood??'',quiet:true,repeat:''});
  const random=seed=>{
    const value=Math.sin(seed*108.7+14.6)*19061.34;
    return value-Math.floor(value);
  };
  const rgb=c=>'rgb('+c.map(Math.round).join(',')+')';
  const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));

  function profile(points,bonus=false){
    const strength=bonus?1:mix(.42,.86,clamp((points-10)/90));
    if(bonus)return {strength,duration:MILLION};
    const next=TIMES.findIndex(([value])=>value>=points);
    if(next<0)return {strength,duration:TIMES.at(-1)[1]};
    const [p1,t1]=TIMES[next],[p0,t0]=TIMES[next-1]||TIMES[next];
    return {strength,duration:Math.round(p1===p0?t1:mix(t0,t1,clamp((points-p0)/(p1-p0))))};
  }
  function hermite(t,t0,p0,v0,t1,p1,v1){
    const d=t1-t0,s=clamp((t-t0)/d),s2=s*s,s3=s2*s;
    return (2*s3-3*s2+1)*p0+(s3-2*s2+s)*d*v0+(3*s2-2*s3)*p1+(s3-s2)*d*v1;
  }
  // Metros subidos a los t segundos. Con impulso extra casi se para en la última baliza y vuelve a empujar.
  function climb(metres,duration,extra=0){
    const T=duration/1000;
    if(metres<=LIFT_M*2||T<=LIFT*1.5)return t=>metres*ease(clamp(t/T));
    const knots=[[LIFT,LIFT_M,2*LIFT_M/LIFT]];
    if(extra>0&&metres-extra>LIFT_M*2&&T-GOLD/1000>LIFT*1.5)knots.push([T-GOLD/1000,metres-extra,140]);
    knots.push([T,metres,0]);
    return t=>{
      if(t<=0)return 0;
      if(t>=T)return metres;
      if(t<LIFT)return LIFT_M*(t/LIFT)**2;
      const i=knots.findIndex(knot=>t<knot[0]);
      return hermite(t,...knots[i-1],...knots[i]);
    };
  }

  // ── Sprites ────────────────────────────────────────────────────────────────
  const palette={
    k:'#1d2238',w:'#f6f3ea',g:'#9aa7b8',G:'#5d6a80',b:'#2f5d9a',B:'#4f8fd8',r:'#d8544a',R:'#9c3138',
    y:'#f3c35b',o:'#e98b3a',p:'#c457a8',c:'#8fe3e0',n:'#7a5233',l:'#5fa165',s:'#c9d2dc',
    Y:'#fff1c4',t:'#3fb8a8',d:'#f4f8fb',D:'#b9c8d8',e:'#ffd257'
  };
  const art={
    birdA:['kk...kk','..k.k..','...k...'],
    birdB:['.......','..kkk..','kk...kk'],
    kite:['..p..','.ppy.','ppyyy','.pyy.','..y..'],
    balloon:['..rryrr..','.rryyyrr.','rrryyyrrr','rrryyyrrr','rrryyyrrr','.rryyyrr.','..rryrr..','...k.k...','...k.k...','...nnn...','...nnn...'],
    balloon2:['..bbwbb..','.bbwwwbb.','bbbwwwbbb','bbbwwwbbb','bbbwwwbbb','.bbwwwbb.','..bbwbb..','...k.k...','...k.k...','...nnn...','...nnn...'],
    heliA:['.kkkkkkkkk..','.....k......','.....oooB...','kkkooooooBB.','.....oooo...','....k...k...','...kkkkkkk..'],
    heliB:['...kkkkk....','.....k......','.....oooB...','kkkooooooBB.','.....oooo...','....k...k...','...kkkkkkk..'],
    plane:['rr................','rrr...............','wwwwwwwwwwwwwwwwk.','.wgwgwgwgwgwgwwwww','.....ss...........','....ss............'],
    jet:['k.........','kkGGGGGGGc','.k.GG.....'],
    weather:['..www..','.wwwww.','wwwwwww','wwwwwww','.wwwww.','..www..','...k...','...k...','...k...','..ooo..','..ooo..'],
    satellite:['bbbb.....bbbb','BBBBkgggkBBBB','bbbbkgggkbbbb','......k......'],
    iss:['bb.bb.....bb.bb','BB.BB.....BB.BB','bb.bb.....bb.bb','kkkkkkkkkkkkkkk','....gwwwg......','kkkkkkkkkkkkkkk','bb.bb.....bb.bb','BB.BB.....BB.BB','bb.bb.....bb.bb'],
    rocket:['..r..','.rwr.','.www.','.wbw.','.www.','.www.','.www.','rwwwr','r.k.r'],
    astronaut:['..www..','.wbbbw.','.wbcbw.','..www..','wwwwwww','w.wow.w','..www..','..w.w..','..w.w..'],
    ufo:['....ccc....','...ccccc...','ggggggggggg','.gyg.gyg.g.','..ggggggg..'],
    asteroid:['..GGg..','.GgGGg.','GGGgGGG','gGGGGgG','.GGgGG.','..GG...'],
    // Acompañantes de racha.
    paper:['..........GG','.......GGGwG','....GGGwwwsG','.GGGwwwwwssG','..GGwwwwssG.','....GGwssG..','......GsG...','.......G....'],
    lantern:['..kkk..','.krrrk.','krYYYrk','krYyYrk','krYyYrk','krYYYrk','.krrrk.','..kkk..'],
    kiteBig:['....k....','...ktk...','..kttpk..','.ktttppk.','kttttpppk','.kyyyook.','..kyyok..','...kyk...','....k....'],
    dragon:['.e....e..','.ek..ke..','.kddddkk.','kddkdddwk','kdddddddk','.kddDDrk.','..kkkkk..']
  };
  // Letra de 3 × 5 (N, M y W más anchas) para las balizas y los hitos, del mismo píxel que el paisaje.
  const glyphs={
    A:'.#./#.#/###/#.#/#.#',B:'##./#.#/##./#.#/##.',C:'.##/#../#../#../.##',D:'##./#.#/#.#/#.#/##.',E:'###/#../##./#../###',
    F:'###/#../##./#../#..',G:'.##/#../#.#/#.#/.##',H:'#.#/#.#/###/#.#/#.#',I:'###/.#./.#./.#./###',J:'..#/..#/..#/#.#/.#.',
    K:'#.#/#.#/##./#.#/#.#',L:'#../#../#../#../###',M:'#...#/##.##/#.#.#/#...#/#...#',N:'#..#/##.#/#.##/#..#/#..#',
    O:'.#./#.#/#.#/#.#/.#.',P:'##./#.#/##./#../#..',Q:'.#./#.#/#.#/###/..#',R:'##./#.#/##./#.#/#.#',S:'.##/#../.#./..#/##.',
    T:'###/.#./.#./.#./.#.',U:'#.#/#.#/#.#/#.#/###',V:'#.#/#.#/#.#/#.#/.#.',W:'#...#/#...#/#.#.#/##.##/#...#',X:'#.#/#.#/.#./#.#/#.#',
    Y:'#.#/#.#/.#./.#./.#.',Z:'###/..#/.#./#../###',
    0:'###/#.#/#.#/#.#/###',1:'.#./##./.#./.#./###',2:'##./..#/.#./#../###',3:'##./..#/.#./..#/##.',4:'#.#/#.#/###/..#/..#',
    5:'###/#../##./..#/##.',6:'.##/#../###/#.#/###',7:'###/..#/.#./.#./.#.',8:'###/#.#/###/#.#/###',9:'###/#.#/###/..#/##.',
    '+':'.../.#./###/.#./...','·':'././#/./.','-':'.../.../###/.../...','.':'././././#','!':'#/#/#/./#'
  };
  let sprites=null;
  const texts=new Map(),lamps=new Map();
  function canvasOf(w,h){
    const c=document.createElement('canvas');c.width=w;c.height=h;return c;
  }
  function bake(rows,flip=false,colors=palette){
    const h=rows.length,w=Math.max(...rows.map(row=>row.length)),c=canvasOf(w,h),x=c.getContext('2d');
    rows.forEach((row,y)=>[...row].forEach((ch,i)=>{
      if(ch==='.')return;
      x.fillStyle=colors[ch];x.fillRect(flip?w-1-i:i,y,1,1);
    }));
    return c;
  }
  // Un rótulo con borde oscuro de un píxel, para que se lea igual sobre el cielo de día y sobre el atardecer.
  function textSprite(text,color){
    const key=color+text;
    if(texts.has(key))return texts.get(key);
    const dots=[];let x=1,last=null;
    for(const letter of text.normalize('NFD')){
      // Tilde: un píxel sobre la letra. La de la eñe, una barra.
      if(letter==='\u0301'||letter==='\u0303'){
        const wide=letter==='\u0303',from=wide?0:Math.floor(last?.w/2);
        if(last)for(let i=from;i<(wide?last.w:from+1);i++)dots.push([last.x+i,1]);
        continue;
      }
      const rows=glyphs[letter]?.split('/');
      if(!rows){x+=3;continue}
      rows.forEach((row,y)=>[...row].forEach((ch,i)=>{if(ch==='#')dots.push([x+i,y+3])}));
      last={x,w:rows[0].length};x+=last.w+1;
    }
    const c=canvasOf(x,10),g=c.getContext('2d');
    g.fillStyle='#0b1227';for(const [px,py] of dots)g.fillRect(px-1,py-1,3,3);
    g.fillStyle=color;for(const [px,py] of dots)g.fillRect(px,py,1,1);
    texts.set(key,c);
    if(texts.size>80)texts.delete(texts.keys().next().value);
    return c;
  }
  // Farol de baliza: apagado, gris; encendido, del color de su nivel.
  function lamp(color){
    if(!lamps.has(color))lamps.set(color,bake(['...k...','..kLk..','.kLLLk.','kLLwLLk','.kLLLk.','..kLk..','...k...'],false,{k:'#1d2238',L:color||'#4a5873',w:color?'#ffffff':'#7d8ba3'}));
    return lamps.get(color);
  }
  // Nubes de píxeles: varios círculos con luz arriba y sombra abajo. Las finas (thin) hacen de cirros.
  function bakeCloud(seed,thin){
    const w=thin?16+Math.round(random(seed)*14):18+Math.round(random(seed)*34);
    const h=thin?5+Math.round(random(seed+1)*2):Math.max(9,Math.round(w*.42));
    const c=canvasOf(w,h),x=c.getContext('2d'),blobs=[];
    // La fina es una sola nube alargada, de una pieza: en trozos sueltos parecería una raya discontinua.
    const n=thin?Math.ceil(w/5):3+Math.floor(random(seed+2)*3);
    for(let i=0;i<n;i++){
      const r=thin?h*(.34+random(seed+i*7)*.16):h*(.32+random(seed+i*7)*.28);
      blobs.push([r+(w-2*r)*(n===1?.5:i/(n-1)),h-r-(thin?0:random(seed+i*3)*h*.25),r]);
    }
    for(let py=0;py<h;py++)for(let px=0;px<w;px++){
      let inside=false,top=1;
      for(const [cx,cy,r] of blobs){
        const dx=(px+.5-cx)/(thin?r*2.4:r),dy=(py+.5-cy)/r;
        if(dx*dx+dy*dy<=1){inside=true;top=Math.min(top,(py-(cy-r))/(2*r))}
      }
      if(!inside)continue;
      x.fillStyle=py>=h-2?'#b9c8d8':top<.3?'#ffffff':'#e6edf1';
      x.fillRect(px,py,1,1);
    }
    return c;
  }
  function makeSprites(){
    const out={};
    for(const [name,rows] of Object.entries(art)){out[name]=bake(rows);out[name+'L']=bake(rows,true)}
    out.clouds=Array.from({length:8},(_,i)=>bakeCloud(i*13+5,false));
    out.cirrus=Array.from({length:6},(_,i)=>bakeCloud(i*17+90,true));
    return out;
  }
  function disc(ctx,cx,cy,r){
    for(let dy=-r;dy<=r;dy++){
      const half=Math.floor(Math.sqrt(r*r-dy*dy));
      ctx.fillRect(cx-half,cy+dy,half*2+1,1);
    }
  }

  // ── Acompañantes de racha: vuelan junto al avatar. w y h, lo que ocupan; x e y, su esquina ───────────────────────────
  const companions={
    5:{w:12,h:8,draw:(ctx,x,y)=>ctx.drawImage(sprites.paper,x,y)},
    14:{w:7,h:10,draw(ctx,x,y,time){
      ctx.drawImage(sprites.lantern,x,y);
      ctx.fillStyle=Math.floor(time*6)%2?'#ffd793':'#ff9a5a';ctx.fillRect(x+3,y+8,1,2);
    }},
    30:{w:9,h:17,draw(ctx,x,y,time){
      ctx.drawImage(sprites.kiteBig,x,y);
      for(let i=0;i<8;i++){
        ctx.fillStyle=i%3===2?'#d8544a':'#f6f3ea';
        ctx.fillRect(x+4+Math.round(Math.sin(i*.9+time*3)*1.4),y+9+i,i%3===2?2:1,1);
      }
    }},
    60:{w:13,h:4,draw(ctx,x,y,time){
      ctx.drawImage(sprites.satellite,x,y);
      if(Math.floor(time*2)%2){ctx.fillStyle='#ff5a5a';ctx.fillRect(x+6,y+3,1,1)}
    }},
    100:{w:24,h:11,draw(ctx,x,y,time){
      // Cuerpo de nube que ondula detrás de la cabeza.
      for(let i=7;i>=0;i--){
        const bx=x+13-i*2,by=y+6+Math.round(Math.sin(time*3-i*.8)*2),r=i>5?1:2;
        ctx.fillStyle='#1d2238';disc(ctx,bx,by,r+1);
      }
      for(let i=7;i>=0;i--){
        const bx=x+13-i*2,by=y+6+Math.round(Math.sin(time*3-i*.8)*2),r=i>5?1:2;
        ctx.fillStyle='#b9c8d8';disc(ctx,bx,by,r);
        ctx.fillStyle='#f4f8fb';disc(ctx,bx,by-1,Math.max(0,r-1));
      }
      ctx.drawImage(sprites.dragon,x+15,y+1);
    }}
  };
  // Uno quieto en un lienzo de fuera (la vitrina del final).
  function companion(id,canvas){
    const one=companions[String(id)],ctx=canvas?.getContext?.('2d');
    if(!ctx)return false;
    if(!sprites)sprites=makeSprites();
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
    if(!one)return false;
    // Los cinco con el mismo tamaño de píxel: el que cabe para el mayor.
    const all=Object.values(companions),wide=Math.max(...all.map(mate=>mate.w)),tall=Math.max(...all.map(mate=>mate.h));
    const scale=Math.max(1,Math.floor(Math.min(canvas.width/wide,canvas.height/tall)));
    ctx.imageSmoothingEnabled=false;
    ctx.setTransform(scale,0,0,scale,Math.floor((canvas.width-one.w*scale)/2),Math.floor((canvas.height-one.h*scale)/2));
    one.draw(ctx,0,0,0);
    ctx.setTransform(1,0,0,1,0,0);
    canvas.style.imageRendering='pixelated';
    return true;
  }

  // ── Qué aparece a cada altura ──────────────────────────────────────────────
  const band=(a,lo,hi,fade=200)=>clamp(Math.min((a-lo+fade)/fade,(hi-a+fade)/fade));
  const kinds=[
    {id:'birds',weight:a=>band(a,40,380,140)*1.4,speed:[5,11]},
    {id:'kite',weight:a=>band(a,40,240,90)*.7,speed:[0,0]},
    {id:'heli',weight:a=>band(a,140,560,130)*.35,speed:[9,15]},
    {id:'balloon',weight:a=>band(a,220,1500,220)*.55,speed:[1,3]},
    {id:'cloud',weight:a=>band(a,300,1300,200)*2.2+band(a,1300,1800,200)*.6,speed:[1,3]},
    {id:'plane',weight:a=>band(a,700,1500,200)*.38,speed:[22,34]},
    {id:'cirrus',weight:a=>band(a,1300,2300,220)*1.2,speed:[2,4]},
    {id:'jet',weight:a=>band(a,1200,2200,200)*.55,speed:[38,52]},
    {id:'weather',weight:a=>band(a,1500,2500,220)*.55,speed:[0,1]},
    {id:'rocket',weight:a=>band(a,2000,6000,300)*.14,speed:[0,0]},
    {id:'satellite',weight:a=>band(a,2800,9000,350)*.12,speed:[6,11]},
    {id:'astronaut',weight:a=>band(a,3900,9000,300)*.18,speed:[1,2]},
    {id:'asteroid',weight:a=>band(a,4500,11000,400)*.5,speed:[2,5]},
    {id:'ufo',weight:a=>a>900?.035:0,speed:[16,24]}
  ];
  // Capas de profundidad: f es la parte del avance que se ve en esa capa.
  const layers=[
    {f:.5,size:120,empty:1.9,alpha:.72},
    {f:1,size:72,empty:1.25,alpha:1}
  ];
  // Hitos únicos del espacio: se ven lejos y se mueven despacio.
  const landmarks=[
    {at:4300,f:.8,x:.76,id:'iss'},
    {at:5200,f:.32,x:.24,id:'moon'},
    {at:6500,f:.24,x:.8,id:'mars'},
    {at:8000,f:.2,x:.22,id:'saturn'}
  ];
  function pickKind(a,roll,empty){
    const weights=kinds.map(kind=>kind.weight(a));
    const total=weights.reduce((s,v)=>s+v,0)+empty;
    let r=roll*total;
    for(let i=0;i<kinds.length;i++){r-=weights[i];if(r<0)return kinds[i]}
    return null;
  }

  // ── Escena ─────────────────────────────────────────────────────────────────
  function createScene(){
    if(!sprites)sprites=makeSprites();
    const cache=new Map();
    let ground=null;
    const smoke=[];
    const stars=Array.from({length:90},(_,i)=>({x:random(i*3),y:random(i*3+1),gate:.26+random(i+90)*.34,big:i%11===0,warm:i%5===0,phase:random(i+40)*6}));

    function elementsIn(layer,index){
      const key=layer+':'+index;
      if(cache.has(key))return cache.get(key);
      const {size,empty}=layers[layer],items=[];
      for(let slot=0;slot<2;slot++){
        const seed=index*7.31+layer*101+slot*53;
        const at=(index+random(seed))*size;
        if(at<30)continue;
        const kind=pickKind(at,random(seed+1),empty);
        if(!kind)continue;
        const dir=random(seed+3)<.5?-1:1;
        // Lo que apenas se mueve se queda a los lados: nada parado encima del avatar.
        const roll=random(seed+2),still=kind.speed[1]<=3&&kind.id!=='cloud';
        items.push({kind:kind.id,at,x:still?(roll<.5?roll*.56:1-(1-roll)*.56):roll,dir,speed:mix(kind.speed[0],kind.speed[1],random(seed+4)),
          variant:Math.floor(random(seed+5)*8),count:2+Math.floor(random(seed+6)*4),phase:random(seed+7)*6});
      }
      cache.set(key,items);
      if(cache.size>600)cache.delete(cache.keys().next().value);
      return items;
    }

    function buildGround(W){
      const far=[],city=[],trees=[];
      for(let x=0;x<W;x++)far.push(10+Math.round(7*Math.sin(x*.045+1.3)+4*Math.sin(x*.13+.4)+2*Math.sin(x*.31)));
      for(let x=-4,i=0;x<W;i++){
        const w=5+Math.floor(random(i*5+1)*9),h=8+Math.floor(random(i*5+2)*26);
        city.push({x,w,h,lit:i*11});x+=w+(random(i*5+3)<.3?2:0);
      }
      for(let i=0;i<Math.ceil(W/9);i++)trees.push({x:Math.floor(random(i*9+4)*W),h:4+Math.floor(random(i*9+5)*5)});
      // Textura del suelo, pintada una vez: hierba, carretera y un prado liso con matas sueltas (sin surcos ni vallas).
      const soil=canvasOf(W,240),g=soil.getContext('2d');
      g.fillStyle='#4c8a4a';g.fillRect(0,0,W,240);
      g.fillStyle='#5fa165';g.fillRect(0,0,W,2);
      g.fillStyle='#4b505c';g.fillRect(0,11,W,7);
      g.fillStyle='#6b7080';g.fillRect(0,11,W,1);
      g.fillStyle='#f3c35b';for(let x=0;x<W;x+=10)g.fillRect(x,14,5,1);
      for(let i=0;i<W*7;i++){
        const x=Math.floor(random(i*2.7)*W),yy=Math.floor(random(i*3.9)*240);
        if(yy>9&&yy<19)continue;
        g.fillStyle=random(i)<.5?'#3f7a40':'#6fa85e';g.fillRect(x,yy,random(i*1.3)<.25?2:1,1);
      }
      ground={W,far,city,trees,soil};
    }

    function drawSky(ctx,W,H,p){
      const index=skies.findLastIndex(stop=>stop.at<=p);
      const a=skies[index],b=skies[index+1]??a,t=a===b?0:between(p,a.at,b.at);
      const zen=blend(a.zenith,b.zenith,t),air=blend(a.air,b.air,t),hor=blend(a.horizon,b.horizon,t);
      const step=3;
      for(let y=0;y<H;y+=step){
        const v=y/H,c=v<.55?blend(zen,air,v/.55):blend(air,hor,(v-.55)/.45);
        ctx.fillStyle=rgb(c);ctx.fillRect(0,y,W,step);
      }
    }

    function drawStars(ctx,W,H,p,camera,time){
      const drift=camera*.004;
      for(let i=0;i<stars.length;i++){
        const s=stars[i],fade=between(p,s.gate,s.gate+.18);
        if(fade<.05)continue;
        const y=Math.floor(((s.y*H+drift)%H+H)%H),x=Math.floor(s.x*W);
        const twinkle=.6+.4*Math.sin(time*2.2+s.phase);
        ctx.globalAlpha=fade*twinkle;
        ctx.fillStyle=s.warm?'#ffe2aa':'#e4f2ff';
        ctx.fillRect(x,y,1,1);
        if(s.big&&fade>.5){ctx.globalAlpha=fade*twinkle*.5;ctx.fillRect(x-1,y,3,1);ctx.fillRect(x,y-1,1,3)}
      }
      ctx.globalAlpha=1;
    }

    // El sol baja y enrojece hasta ponerse en el atardecer.
    function drawSun(ctx,W,H,p){
      const set=between(p,.04,.34);
      if(set>=1)return;
      const x=Math.floor(W*.82),y=Math.floor(H*mix(.17,.9,set)),r=Math.max(5,Math.round(H*.045));
      const tone=blend([255,233,166],[255,138,74],set);
      ctx.globalAlpha=.25;
      ctx.fillStyle=rgb(blend([255,241,196],[255,170,110],set));disc(ctx,x,y,r+4);
      ctx.globalAlpha=1;
      ctx.fillStyle=rgb(tone);disc(ctx,x,y,r);
    }

    function drawAurora(ctx,W,H,p,time){
      const glow=between(p,.62,.76)*(1-between(p,.98,1.12));
      if(glow<.03)return;
      for(let x=0;x<W;x+=2){
        const wave=Math.sin(x*.05+time*.6)*6+Math.sin(x*.017+time*.25)*10;
        const top=Math.floor(H*.22+wave),len=10+Math.floor(8*Math.sin(x*.09+time));
        // Cortina que se deshace hacia abajo, en tres tramos cada vez más tenues.
        ctx.fillStyle='#62f0b0';
        [.34,.2,.09].forEach((alpha,i)=>{ctx.globalAlpha=glow*alpha;ctx.fillRect(x,top+Math.floor(len*i/3),2,Math.ceil(len/3))});
        ctx.globalAlpha=glow*.2;ctx.fillStyle='#b48cff';ctx.fillRect(x,top-3,2,3);
      }
      ctx.globalAlpha=1;
    }

    function drawEarth(ctx,W,H,p,time){
      const show=between(p,.7,1.06);
      if(show<.02)return;
      const top=mix(H*1.15,H*.78,show),R=W*1.4,cx=W*.5,spin=time*1.5;
      for(let x=0;x<W;x++){
        const dx=x-cx,y=Math.floor(top+dx*dx/(2*R));
        if(y>=H)continue;
        ctx.globalAlpha=show*.55;ctx.fillStyle='#7fd0ff';ctx.fillRect(x,y-2,1,2);
        ctx.globalAlpha=show;ctx.fillStyle='#2463a8';ctx.fillRect(x,y,1,H-y);
        const land=Math.sin((x+spin)*.06)+Math.sin((x+spin)*.023+2)*.8;
        if(land>.55){ctx.fillStyle='#4f9a5c';ctx.fillRect(x,y+3,1,Math.max(0,Math.floor((land-.55)*14)))}
        if(Math.sin((x+spin*1.6)*.11)>.7){ctx.fillStyle='#eef6ff';ctx.fillRect(x,y+1,1,2)}
      }
      ctx.globalAlpha=1;
    }

    function drawGround(ctx,W,H,feetX,feetY,camera,K,reach=14){
      if(!ground||ground.W!==W)buildGround(W);
      const at=f=>Math.floor(feetY+camera*K*f);
      // Montañas lejanas
      const yFar=at(.25);
      if(yFar-30<H){
        ctx.fillStyle='#7f9bb6';
        for(let x=0;x<W;x++){const h=ground.far[x];ctx.fillRect(x,yFar-h,1,H)}
      }
      // Ciudad
      const yCity=at(.55);
      if(yCity-40<H){
        for(const b of ground.city){
          ctx.fillStyle='#3f5873';ctx.fillRect(b.x,yCity-b.h,b.w,b.h+H);
          ctx.fillStyle='#f3d27a';
          for(let wy=yCity-b.h+2;wy<yCity-1;wy+=3)for(let wx=b.x+1;wx<b.x+b.w-1;wx+=2)
            if(random(b.lit+wx*3.1+wy*1.7)<.32)ctx.fillRect(wx,wy,1,1);
        }
      }
      // Suelo cercano, árboles, rampa y torre de lanzamiento
      const y=at(1);
      if(y-50<H){
        ctx.drawImage(ground.soil,0,y);
        if(y+ground.soil.height<H){ctx.fillStyle='#22422f';ctx.fillRect(0,y+ground.soil.height,W,H)}
        for(const t of ground.trees){
          if(Math.abs(t.x-feetX)<reach+12)continue;
          ctx.fillStyle='#5b3d27';ctx.fillRect(t.x,y-2,1,2);
          ctx.fillStyle='#2f7a4a';disc(ctx,t.x,y-2-Math.floor(t.h/2),Math.ceil(t.h/2));
        }
        const pad=Math.floor(feetX),half=Math.max(12,Math.round(reach));
        ctx.fillStyle='#2a3446';ctx.fillRect(pad-half,y-2,half*2,3);
        ctx.fillStyle='#f3c35b';ctx.fillRect(pad-half+2,y-2,half*2-4,1);
        const tx=pad+half+6,th=Math.min(46,Math.floor(H*.3));
        for(let i=0;i<th;i++){ctx.fillStyle=(Math.floor(i/4)%2)?'#f6f3ea':'#d8544a';ctx.fillRect(tx,y-2-i,1,1);ctx.fillRect(tx+4,y-2-i,1,1)}
        ctx.fillStyle='#9aa7b8';
        for(let i=0;i<th;i+=4){ctx.fillRect(tx,y-2-i,5,1)}
        ctx.fillRect(tx-6,y-th+6,6,1);
        ctx.fillStyle='#d8544a';ctx.fillRect(tx+2,y-th-3,1,2);
      }
    }

    function drawItem(ctx,item,x,y,time,motion){
      const s=sprites,left=item.dir<0,flip=name=>s[name+(left?'L':'')];
      const frame=Math.floor(time*(item.kind==='birds'?5:10)+item.phase)%2;
      switch(item.kind){
        case 'birds':
          for(let i=0;i<item.count;i++){
            const bx=x+i*8*-item.dir+(i%2)*2,by=y+(i%2?3:0)+Math.round(Math.sin(time*2+i)*motion);
            ctx.drawImage((frame+i)%2?s.birdA:s.birdB,bx,by);
          }
          return;
        case 'kite':ctx.drawImage(s.kite,x+Math.round(Math.sin(time*1.5+item.phase)*2*motion),y);return;
        case 'heli':ctx.drawImage(frame?flip('heliA'):flip('heliB'),x,y);return;
        case 'balloon':ctx.drawImage(item.variant%2?s.balloon:s.balloon2,x,y+Math.round(Math.sin(time+item.phase)*motion));return;
        case 'cloud':ctx.drawImage(s.clouds[item.variant],x,y);return;
        case 'cirrus':ctx.drawImage(s.cirrus[item.variant%6],x,y);return;
        case 'plane':ctx.drawImage(flip('plane'),x,y);return;
        case 'jet':ctx.drawImage(flip('jet'),x,y);return;
        case 'weather':ctx.drawImage(s.weather,x,y+Math.round(Math.sin(time*.8+item.phase)*motion));return;
        case 'rocket':{
          ctx.drawImage(s.rocket,x,y);
          ctx.fillStyle=frame?'#ffd793':'#ff9a5a';ctx.fillRect(x+1,y+9,3,2+frame);
          ctx.fillStyle='#fff8d2';ctx.fillRect(x+2,y+9,1,1);
          return;
        }
        case 'satellite':ctx.drawImage(s.satellite,x,y);if(frame&&Math.floor(time*2+item.phase)%3===0){ctx.fillStyle='#ff5a5a';ctx.fillRect(x+6,y+3,1,1)}return;
        case 'astronaut':ctx.drawImage(s.astronaut,x,y+Math.round(Math.sin(time*.7+item.phase)*2*motion));return;
        case 'asteroid':ctx.drawImage(s.asteroid,x,y);return;
        case 'ufo':
          ctx.drawImage(s.ufo,x,y);
          if(frame){ctx.globalAlpha=.25;ctx.fillStyle='#bff7ff';ctx.fillRect(x+3,y+5,5,6);ctx.globalAlpha=1}
          return;
      }
    }

    function drawLandmark(ctx,mark,x,y,W,H){
      if(mark.id==='iss'){ctx.drawImage(sprites.iss,x-7,y);return}
      const r=mark.id==='moon'?Math.round(H*.13):mark.id==='saturn'?Math.round(H*.07):Math.round(H*.06);
      if(mark.id==='moon'){
        ctx.fillStyle='#d9dce4';disc(ctx,x,y,r);
        ctx.fillStyle='#b5bac6';disc(ctx,x+Math.round(r*.35),y,Math.round(r*.85));
        ctx.fillStyle='#d9dce4';disc(ctx,x-Math.round(r*.12),y,Math.round(r*.8));
        ctx.fillStyle='#a6acba';
        [[-.4,-.3,.18],[.2,.35,.14],[.1,-.45,.1],[-.2,.25,.09],[.45,.05,.08]].forEach(([dx,dy,s])=>disc(ctx,x+Math.round(dx*r),y+Math.round(dy*r),Math.max(1,Math.round(s*r))));
        return;
      }
      if(mark.id==='mars'){
        ctx.fillStyle='#c9583a';disc(ctx,x,y,r);
        ctx.fillStyle='#e07a4f';disc(ctx,x-1,y-1,r-2);
        ctx.fillStyle='#f6f3ea';ctx.fillRect(x-2,y-r+1,4,1);
        return;
      }
      ctx.fillStyle='#c9a66b';ctx.fillRect(x-r*2,y,r*4+1,1);
      ctx.fillStyle='#e6c98f';disc(ctx,x,y,r);
      ctx.fillStyle='#c9a66b';ctx.fillRect(x-r+1,y-2,r*2-1,1);ctx.fillRect(x-r+1,y+2,r*2-1,1);
      ctx.fillStyle='#f1dcae';ctx.fillRect(x-r*2,y+1,r*4+1,1);
    }

    // Estrella fugaz: un punto con tres píxeles de cola, sin raya.
    function drawShootingStars(ctx,W,H,p,time,motion){
      const show=between(p,.55,.72);
      if(show<.05||!motion)return;
      const slot=Math.floor(time/1.7),local=time/1.7-slot;
      if(local>.45||random(slot*3.3)<.35)return;
      const sx=random(slot*5.1)*W,sy=random(slot*7.7)*H*.5,prog=local/.45;
      const x=sx+prog*W*.3,y=sy+prog*H*.18;
      for(let i=0;i<4;i++){
        ctx.globalAlpha=show*(1-i/4)*(1-prog*.5);ctx.fillStyle='#fff6d8';
        ctx.fillRect(Math.floor(x-i*1.6),Math.floor(y-i),1,1);
      }
      ctx.globalAlpha=1;
    }

    // Balizas de nivel: dos faroles entre los que pasa el avatar (a la altura del pecho) y, en vuelo, su nombre debajo.
    // Sin líneas.
    function drawGates(ctx,W,H,gates,feetX,chestY,level,K,now,labels,slot){
      const gap=Math.round(clamp(W*.3,22,44)),cx=Math.round(feetX);
      // Un solo rótulo a la vez y siempre en el mismo sitio, bajo los marcadores de arriba: el de la baliza recién
      // encendida y, pasado su destello, el de la que viene.
      const fresh=[...gates].reverse().find(gate=>gate.lit&&gate.flash&&now-gate.flash<520),named=fresh||(labels?gates.find(gate=>!gate.lit):null);
      for(const gate of gates){
        const y=Math.floor(chestY+(level-gate.at)*K);
        if(y<-14||y>H+14)continue;
        const image=lamp(gate.lit?gate.color:''),age=gate.lit?now-gate.flash:1e9;
        for(const side of [-1,1]){
          const x=cx+side*gap;
          if(gate.lit){
            ctx.globalAlpha=.26;ctx.fillStyle=gate.color;disc(ctx,x,y,5);
            if(age<420){
              const k=age/420;
              ctx.globalAlpha=.5*(1-k);disc(ctx,x,y,5+Math.round(k*7));
              ctx.globalAlpha=1-k;
              for(let i=0;i<6;i++){const a=i*1.047+gate.at;ctx.fillRect(x+Math.round(Math.cos(a)*(4+k*10)),y+Math.round(Math.sin(a)*(4+k*10)),1,1)}
            }
            ctx.globalAlpha=1;
          }
          ctx.drawImage(image,x-3,y-3);
        }
      }
      // Al llegar, el de la última encendida aguanta su destello y se apaga antes de que asome la ficha.
      if(!named)return false;
      const bright=named.lit||named.bonus,text=textSprite(named.label,bright?named.color:'#d5deea'),age=named.lit?now-named.flash:1e9;
      ctx.globalAlpha=bright?1:.8;
      ctx.drawImage(text,Math.round(clamp(cx-text.width/2,1,W-text.width-1)),slot-(age<110?1:0));
      ctx.globalAlpha=1;
      return true;
    }

    // Hito recién cruzado: un solo rótulo, quieto bajo la cabecera, que se apaga solo. Si pasa una baliza, cede el sitio.
    function drawMilestone(ctx,W,H,feetX,note,now,slot){
      const age=(now-note.at)/1600;
      if(age>=1)return;
      const text=textSprite(note.text,'#f6f3ea');
      ctx.globalAlpha=Math.min(1,age*8,(1-age)*4)*.92;
      ctx.drawImage(text,Math.round(clamp(feetX-text.width/2,1,W-text.width-1)),slot);
      ctx.globalAlpha=1;
    }

    // Capa delantera: alguna nube que pasa por delante durante el impulso y el cortejo dorado de «1 de un millón».
    function drawFore(ctx,W,H,{camera,K,boost,p,time,gold,feetX,chestY}){
      ctx.clearRect(0,0,W,H);
      if(boost>.04&&p>.08&&p<.42){
        const alpha=clamp(boost*1.5),span=260,index=Math.floor(camera/span);
        for(let k=index-1;k<=index+2;k++){
          if(random(k*3.7)<.45)continue;
          const y=Math.floor(H*.4+(camera-k*span)*K*1.9),x=Math.floor(random(k*1.9)*W)-20;
          if(y<-30||y>H+10)continue;
          ctx.globalAlpha=alpha*.8;ctx.drawImage(sprites.clouds[k&7],x,y,sprites.clouds[k&7].width*2,sprites.clouds[k&7].height*2);
        }
      }
      if(gold>0){
        for(let i=0;i<14;i++){
          const a=time*(1.1+(i%3)*.35)+i*1.9,r=12+(i%5)*5;
          const x=Math.round(feetX+Math.cos(a)*r*1.25),y=Math.round(chestY+Math.sin(a*1.3)*r*.8+(i%4)*3);
          const blink=.55+.45*Math.sin(time*7+i*2.3);
          ctx.globalAlpha=gold*blink;ctx.fillStyle=i%3?'#ffd257':'#fff6d8';
          ctx.fillRect(x,y,1,1);
          if(i%2===0){ctx.fillRect(x-1,y,3,1);ctx.fillRect(x,y-1,1,3)}
        }
      }
      ctx.globalAlpha=1;
    }

    // Humo del propulsor: vive en coordenadas del mundo, así se queda atrás al subir. Dorado tras «1 de un millón».
    function emit(at,x,{size=1,spread=1,drift=30,count=1,dust=false,gold=false}={}){
      for(let i=0;i<count;i++){
        smoke.push({at:at+(Math.random()-.5)*spread*8,x:x+(Math.random()-.5)*spread*3,born:performance.now(),
          life:dust?900+Math.random()*500:650+Math.random()*450,size,vx:(Math.random()-.5)*(dust?26:8),drift,dust,gold});
      }
      if(smoke.length>160)smoke.splice(0,smoke.length-160);
    }
    function drawSmoke(ctx,feetY,camera,K,now){
      for(let i=smoke.length-1;i>=0;i--){
        const puff=smoke[i],age=(now-puff.born)/puff.life;
        if(age>=1||age<0){if(age>=1)smoke.splice(i,1);continue}
        const alt=puff.at-puff.drift*age*puff.life/1000;
        const y=Math.floor(feetY+(camera-alt)*K),x=Math.floor(puff.x+puff.vx*age);
        const r=Math.round(puff.size+age*(puff.dust?4:3));
        ctx.globalAlpha=(1-age)*(puff.dust?.7:puff.gold?.75:.55);
        ctx.fillStyle=puff.dust?'#c9b48f':puff.gold?(age<.3?'#fff6d8':age<.65?'#ffd257':'#e9a53a'):age<.18?'#ffd793':age<.5?'#f2f2f2':'#c7ced8';
        ctx.fillRect(x-r,y-r+1,r*2+1,Math.max(1,r*2-1));ctx.fillRect(x-r+1,y-r,Math.max(1,r*2-1),r*2+1);
      }
      ctx.globalAlpha=1;
    }
    function draw(ctx,fore,W,H,{camera,level,feetX,feetY,chestY,reach,boost,gold,time,now,motion,since,onPass,gates,flying,mate,note,top}){
      const p=camera/spaceHeight,K=H/360;
      drawSky(ctx,W,H,p);
      drawStars(ctx,W,H,p,camera,motion?time:0);
      drawAurora(ctx,W,H,p,motion?time:0);
      drawSun(ctx,W,H,p);
      for(const mark of landmarks){
        const y=Math.floor(feetY+(camera-mark.at)*K*mark.f);
        if(y<-60||y>H+60)continue;
        drawLandmark(ctx,mark,Math.floor(mark.x*W),y,W,H);
      }
      drawEarth(ctx,W,H,p,motion?time:0);
      drawShootingStars(ctx,W,H,p,time,motion);
      drawGround(ctx,W,H,feetX,feetY,camera,K,reach);
      const margin=60,span=W+margin*2;
      layers.forEach((layer,li)=>{
        const scale=K*layer.f;
        const low=camera-(H+40-feetY)/scale,high=camera+(feetY+40)/scale;
        ctx.globalAlpha=layer.alpha;
        for(let i=Math.floor(low/layer.size);i<=Math.floor(high/layer.size);i++){
          for(const item of elementsIn(li,i)){
            const y=Math.floor(feetY+(camera-item.at)*scale);
            const travel=motion?item.speed*item.dir*time:0;
            const x=Math.floor(((item.x*span+travel)%span+span)%span-margin);
            drawItem(ctx,item,x,y,time,motion?1:0);
            if(onPass&&li===1&&since<item.at&&item.at<=camera&&x>-30&&x<W+10)onPass(item.kind);
          }
        }
        ctx.globalAlpha=1;
      });
      drawSmoke(ctx,feetY,camera,K,now);
      const slot=Math.round(H*top)+3;
      const busy=gates&&drawGates(ctx,W,H,gates,feetX,chestY,level,K,now,flying,slot);
      // El hito espera a que el hueco quede libre: si hace falta, hasta la llegada.
      if(note&&busy)note.at=now;
      else if(note)drawMilestone(ctx,W,H,feetX,note,now,slot);
      if(mate){
        // A la espalda del piloto, algo retrasado cuando empuja.
        const bob=motion?Math.round(Math.sin(time*1.7)*1.5):0;
        let x=Math.round(feetX-reach*1.9-mate.w-2);
        if(x<2)x=Math.round(feetX+reach*1.9+2);
        mate.draw(ctx,x,Math.round(chestY-mate.h/2+bob+boost*9),motion?time:0);
      }
      if(fore)drawFore(fore,W,H,{camera,K,boost:motion?boost:0,p,time,gold,feetX,chestY});
    }
    return {draw,emit};
  }

  // Encuadre del avatar en vuelo (VIEWS.flight de avatar3d.js): 4,4 unidades de alto mirando a 1,15, con sitio bajo los
  // pies para las llamas. PIVOT es el pecho del personaje en el lienzo y FEET la distancia del pecho a los pies.
  const FRAME=4.4,TARGET=1.15,PIVOT=.5+(TARGET-1.23)/FRAME,FEET=.5+TARGET/FRAME-PIVOT+.012;
  // Giro del modelo: de frente en la plataforma y de perfil al jugar, para que se vea el propulsor de la espalda.
  const FRONT=0,PROFILE=1.2,FINALE=.6;

  function mount(container,look,{onProgress}={}){
    if(!container||!window.Avatar)return null;
    mounted.get(container)?.destroy();
    container.innerHTML=`<div class="ascension-flight" data-state="idle" aria-hidden="true">
      <canvas class="ascension-flight__sky"></canvas>
      <div class="ascension-flight__pilot">
        <span class="ascension-flight__avatar"></span>
      </div>
      <canvas class="ascension-flight__fore"></canvas>
    </div>`;
    const root=container.firstElementChild,canvas=root.querySelector('.ascension-flight__sky'),ctx=canvas.getContext('2d');
    const foreCanvas=root.querySelector('.ascension-flight__fore'),fctx=foreCanvas.getContext('2d');
    const pilot=root.querySelector('.ascension-flight__pilot'),avatar=root.querySelector('.ascension-flight__avatar');
    const audio=()=>window.AscensionAudio;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const scene=ctx?createScene():null;
    let state='idle',height=0,shown=-1,width=0,viewHeight=0,pixel=4,lowW=0,lowH=0,anchorX=.28,anchorY=.46,fit=1;
    let viewportSize=1,prepared=false,zoom=0,transition=null,flight=null,lastFlight=null,frame=0,disposed=false;
    let lookKey='',restReaction=quiet(),lastAmbient=0,pilotKey='',spriteKey='',lastCamera=0,lastPuff=0,lastSound=0,sounds=0;
    let custom=null,goal=null,lastTick=0,gates=null,gilded=false,glow=0,mate=null,cap=Infinity,beats=[],lastThrust=0,note=null;

    function react(reaction=quiet()){
      restReaction=reaction;
      const node=avatar.firstElementChild;
      if(!node)return;
      node._react=reaction;
      window.Avatar3D?.react?.(node);
    }

    function refreshLook(value){
      if(disposed)return;
      const key=JSON.stringify(value||{});
      if(key===lookKey&&avatar.firstElementChild)return;
      lookKey=key;
      avatar.innerHTML=window.Avatar.render(value,{zoom:'flight',live:true,turn:FRONT,reaction:restReaction});
      spriteKey='';
    }

    // El avatar comparte el tamaño de píxel del paisaje aunque el piloto se escale.
    function spritePixel(scale){
      // Al menos 84 píxeles de lienzo (unos 64 de personaje) para que la cara y la ropa se reconozcan.
      const target=Math.min(pixel/Math.max(.2,scale),viewportSize/84);
      return viewportSize/Math.max(1,Math.round(viewportSize/Math.max(.5,target)));
    }
    function pixelSprites(scale){
      const exact=spritePixel(scale),key=exact.toFixed(4)+':'+viewportSize;
      if(key===spriteKey)return;
      spriteKey=key;
      const node=avatar.firstElementChild;
      if(node)node.dataset.pixel=String(exact);
    }

    function feelSound(kind){
      const now=performance.now();
      if(now-lastSound<170||sounds>=5)return;
      lastSound=now;sounds++;
      audio()?.element?.(kind);
    }

    function position(value,boost,lift){
      const p=clamp(value/spaceHeight),mobile=width<=760;
      const scale=mix(1,.67,zoom)*(1-.1*p)*fit*(state==='overview'?.9:1);
      const rise=Math.min(viewHeight*(mobile?.043:.06),mobile?27:44);
      // Con el encuadre de la pantalla (frame) el avatar se queda donde le dicen; sin él, sube un poco con la altura.
      const up=custom?lift:zoom*.32+p*.55+lift;
      return {x:width*anchorX,y:viewHeight*anchorY-rise*up,size:viewportSize*scale,scale};
    }

    // Lo que ve el contador: en el tramo dorado se queda quieto y al llegar salta en ocho golpes.
    function report(whole){
      const value=Math.min(whole,cap);
      if(value===shown)return;
      shown=value;
      onProgress?.({height:value,zone:zoneFor(value)});
    }

    function paint(value=height,boost=0,lift=0,now=performance.now()){
      const airborne=value>0||state==='thinking'||state==='result'||state==='flight';
      report(Math.floor(value));
      if(!width||!viewHeight)return;
      const point=position(value,boost,lift);
      // En suspensión el piloto flota un píxel arriba y abajo.
      if(airborne&&!motion.matches&&!flight)point.y+=Math.round(Math.sin(now/520))*pixel;
      const transform=`translate3d(${Math.round(point.x-viewportSize*.5)}px,${Math.round(point.y-viewportSize*PIVOT)}px,0) scale(${point.scale})`;
      if(transform!==pilotKey){
        pilotKey=transform;
        pilot.style.transform=transform;
      }
      // El modelo 3D recibe el giro, el empuje y la inclinación; avatar3d.js los suaviza y pinta las llamas.
      const node=avatar.firstElementChild,moving=!motion.matches;
      if(node)node._flight={
        turn:!airborne&&state==='idle'?FRONT:state==='overview'?FINALE:PROFILE,
        thrust:moving?boost:0,hover:airborne?.16:0,lean:airborne?.06+boost*.12:0,airborne
      };
      if(!scene)return;
      pixelSprites(point.scale);
      const golden=Boolean(flight?.gold);
      const feetY=(point.y+point.size*FEET)/pixel,feetX=point.x/pixel;
      // Al abrir el plano, el suelo se aleja un poco aunque todavía no se haya despegado.
      const camera=value+zoom*28;
      const K=lowH/360;
      // El humo sale de la punta de cada llama, que avatar3d.js calcula con la misma cámara que dibuja al avatar.
      const tips=node?._nozzles;
      if(moving&&airborne&&tips&&(boost>.05||now-lastPuff>240)){
        lastPuff=now;
        for(const tip of tips){
          const nx=(point.x+(tip.x-.5)*point.size)/pixel,ny=(point.y+(tip.y-PIVOT)*point.size)/pixel;
          scene.emit(camera-(ny-feetY)/K,nx,{size:boost>.05?1+Math.round(boost):0,count:boost>.5?2:1,drift:boost>.05?20:10,gold:gilded||golden});
        }
      }
      const since=flight?lastCamera:camera,flying=Boolean(flight);
      glow+=((golden||state==='result'&&root.dataset.bonus==='true'?1:0)-glow)*(moving?.12:1);
      scene.draw(ctx,fctx,lowW,lowH,{camera,level:value,feetX,feetY,chestY:point.y/pixel,reach:point.size*.2/pixel,boost,gold:glow<.02?0:glow,time:now/1000,now,
        motion:moving,since,onPass:flying&&moving?feelSound:null,gates:state==='flight'||state==='result'?gates:null,flying,mate,note,top:custom?.top??.17});
      if(flying&&moving)for(const [at,text] of milestones)if(lastCamera<at&&at<=camera){note={text,at:now};audio()?.milestone?.()}
      lastCamera=camera;
    }

    function defaults(){
      const mobile=width<=760,css=getComputedStyle(container);
      const read=(name,fallback)=>{
        const value=parseFloat(css.getPropertyValue(name));
        return Number.isFinite(value)?clamp(value/100):fallback;
      };
      return {x:read('--ascension-pilot-x',mobile?.5:.28),y:read('--ascension-pilot-y',mobile?Math.min(.29,clamp(viewHeight*.20,132,167)/viewHeight):.46),fit:1};
    }
    // Dónde va el avatar: x e y en fracciones de la escena y room, los píxeles de alto que tiene libres.
    function target(){
      if(!custom)return defaults();
      const body=viewportSize*mix(1,.67,prepared?1:0)*.74;
      return {x:clamp(custom.x??.5),y:clamp(custom.y??.46),fit:custom.room?clamp(custom.room/body,.5,1):1};
    }
    function reframe(next,instant=false){
      if(disposed)return;
      custom=next||null;
      if(!width||!viewHeight)return;
      goal=target();
      if(instant||motion.matches||!prepared&&!flight){anchorX=goal.x;anchorY=goal.y;fit=goal.fit;goal=null;pilotKey='';paint(flight?.sample.height,flight?.sample.boost,flight?.sample.lift)}
      else requestFrame();
    }

    function layout(){
      width=root.clientWidth;viewHeight=root.clientHeight;
      if(!width||!viewHeight)return;
      const mobile=width<=760;
      viewportSize=(FRAME/3.5)*(mobile?clamp(Math.min(width*.56,viewHeight*.32),138,230):clamp(Math.min(width*.32,viewHeight*.48),215,396));
      const to=target();
      anchorX=to.x;anchorY=to.y;fit=to.fit;goal=null;
      pilot.style.width=viewportSize+'px';
      pilot.style.transformOrigin=`50% ${PIVOT*100}%`;
      pilotKey='';
      // Factor entero: unos 180 px lógicos de alto, como un juego de 16 bits.
      pixel=Math.max(2,Math.round(viewHeight/(mobile?190:180)));
      lowW=Math.ceil(width/pixel);lowH=Math.ceil(viewHeight/pixel);
      for(const c of [canvas,foreCanvas]){
        c.width=lowW;c.height=lowH;
        c.style.width=lowW*pixel+'px';c.style.height=lowH*pixel+'px';
      }
      for(const c of [ctx,fctx])if(c)c.imageSmoothingEnabled=false;
      paint(flight?.sample.height,flight?.sample.boost,flight?.sample.lift);
    }

    function setPhase(value){
      state=value;
      root.dataset.state=value;
    }

    function stopBeats(){
      beats.forEach(clearTimeout);beats=[];cap=Infinity;
    }

    function cancelJob(){
      if(!flight)return;
      const job=flight;
      flight=null;
      job.resolve(false);
    }

    function finishJob(celebrate,land){
      if(!flight)return false;
      const job=flight;
      flight=null;
      height=job.to;
      setPhase('result');
      if(job.bonus)root.dataset.bonus='true';
      const now=performance.now();
      for(const gate of gates||[])if(!gate.lit&&gate.at<=job.to){gate.lit=true;gate.flash=gate.at===job.to?now:0}
      // El contador se quedó en la última baliza: ahora salta lo que faltaba.
      if(job.bonus&&celebrate){
        const from=Math.max(job.from,Math.min(cap,shown,job.to-job.extra)),steps=8;
        cap=from;
        for(let i=1;i<=steps;i++)beats.push(setTimeout(()=>{
          cap=i===steps?Infinity:from+(job.to-from)*i/steps;
          report(Math.floor(height));
          audio()?.beat?.(i,steps);
        },i*85));
      }else cap=Infinity;
      paint();
      react(celebrate?job.reaction:quiet(job.reaction));
      if(land)job.onCue?.('land');
      job.resolve(true);
      return true;
    }

    function requestFrame(){
      if(!frame&&!disposed)frame=requestAnimationFrame(advance);
    }

    function openCamera(next,immediate=false){
      if(motion.matches||immediate){
        zoom=next;transition=null;
      }else if((transition?.to??zoom)!==next){
        transition={from:zoom,to:next,start:null};
        requestFrame();
      }
    }

    function advance(now){
      frame=0;
      if(disposed)return;
      const dt=Math.min(100,Math.max(0,now-(lastTick||now)));
      lastTick=now;
      if(transition){
        transition.start??=now;
        const progress=clamp((now-transition.start)/640);
        zoom=mix(transition.from,transition.to,ease(progress));
        if(progress===1)transition=null;
      }
      if(goal){
        const k=1-Math.exp(-dt/130);
        anchorX+=(goal.x-anchorX)*k;anchorY+=(goal.y-anchorY)*k;fit+=(goal.fit-fit)*k;
        if(Math.abs(goal.x-anchorX)<.001&&Math.abs(goal.y-anchorY)<.001&&Math.abs(goal.fit-fit)<.004){anchorX=goal.x;anchorY=goal.y;fit=goal.fit;goal=null}
      }
      if(flight){
        const job=flight;
        if(job.start===null){
          job.start=now;
          job.onCue?.('launch');
        }
        const t=(now-job.start)/1000,progress=clamp(t*1000/job.duration);
        if(progress===1)finishJob(true,true);
        else{
          const shownHeight=job.from+job.curve(t);
          // El empuje sigue a la velocidad real: al despegar es el mismo para todas.
          const speed=dt?(shownHeight-job.sample.height)/(dt/1000):0;
          job.speed=mix(job.speed||0,speed,.25);
          const boost=clamp(.3+job.speed/640);
          const lift=Math.sin(Math.PI*progress)**.82*.5;
          if(job.bonus&&!job.gold&&t*1000>=job.duration-GOLD){
            job.gold=true;cap=job.to-job.extra;
            root.dataset.bonus='true';
            audio()?.gold?.();
            job.onCue?.('gold');
          }
          gates?.forEach((gate,index)=>{
            if(gate.lit||shownHeight<gate.at)return;
            gate.lit=true;gate.flash=now;
            if(!gate.bonus)audio()?.gate?.(index);
          });
          if(now-lastThrust>380){lastThrust=now;audio()?.thrust?.(boost,job.gold)}
          job.sample={height:shownHeight,boost,lift};
          paint(shownHeight,boost,lift,now);
        }
      }else if(transition||goal||now-lastAmbient>60){
        // En reposo el cielo sigue vivo (pájaros, aviones, estrellas) a unos 16 fotogramas por segundo.
        lastAmbient=now;
        paint(height,0,0,now);
      }
      if(flight||transition||goal||!motion.matches)requestFrame();
    }

    function settled(to,reaction,animate,onCue){
      height=to;gates=null;
      setPhase('result');
      delete root.dataset.bonus;
      paint();
      react(animate&&!motion.matches?reaction:quiet(reaction));
      if(animate)onCue?.('land');
      return Promise.resolve(true);
    }

    function play(data,onCue){
      if(motion.matches)return settled(data.to,data.reaction,true,onCue);
      cancelJob();stopBeats();
      const {points,bonus}=data,rise=data.to-data.from,extra=bonus?Math.max(0,rise-points*METRES):0,timing=profile(points,bonus);
      // Las balizas se colocan desde donde se despega; solo cuentan las que este vuelo puede alcanzar o rozar.
      gates=TIERS.map(([value,name,color])=>({at:data.from+value*METRES,label:`${name} ${value}`,color,lit:false,flash:0}));
      // La de «1 de un millón» queda muy por encima de la cumbre: no se ve ni se nombra hasta que empieza el impulso dorado.
      if(extra)gates.push({at:data.to,label:tFlight('1 DE UN MILLÓN'),color:'#fff0b8',lit:false,flash:0,bonus:true});
      return new Promise(resolve=>{
        flight={...data,...timing,extra,curve:climb(rise,timing.duration,extra),resolve,onCue,start:null,gold:false,speed:0,sample:{height:data.from,boost:0,lift:0}};
        sounds=0;lastCamera=data.from;lastThrust=0;
        if(data.from<1&&scene&&lowH){
          const point=position(0,0,0);
          scene.emit(0,point.x/pixel,{dust:true,count:18,spread:3,size:1,drift:-6});
        }
        setPhase('flight');
        delete root.dataset.bonus;
        paint(data.from);
        react(quiet());
        requestFrame();
      });
    }

    function setState(value,{height:to=height,round=0,reaction}={}){
      if(disposed)return;
      cancelJob();stopBeats();
      delete root.dataset.bonus;
      to=meters(to);
      if(to!==height||value==='idle'||value==='overview')lastFlight=null;
      if(value!=='result')gates=null;
      height=to;
      const playing=value!=='idle'||height>0||round>0;
      openCamera(playing?1:0,!playing||!prepared&&height>0);
      prepared=playing;
      setPhase(value);
      paint();
      react(quiet(reaction));
    }

    function setHeight(value,{animate=true,points=0,bonus=false,reaction,onCue}={}){
      if(disposed)return Promise.resolve(false);
      const to=meters(value);
      cancelJob();stopBeats();
      openCamera(1,!animate&&!prepared);
      prepared=true;
      if(animate&&to>height){
        lastFlight={from:height,to,points,bonus,reaction};
        return play(lastFlight,onCue);
      }
      if(to!==height||!animate)lastFlight=null;
      return settled(to,reaction,animate,onCue);
    }

    function motionChanged(){
      if(!motion.matches){requestFrame();return}
      if(frame)cancelAnimationFrame(frame);
      frame=0;
      if(transition){zoom=transition.to;transition=null}
      if(goal){anchorX=goal.x;anchorY=goal.y;fit=goal.fit;goal=null;pilotKey=''}
      if(!finishJob(false,false)){paint();react(quiet(restReaction))}
    }

    function destroy(){
      if(disposed)return;
      cancelJob();stopBeats();
      disposed=true;cancelAnimationFrame(frame);resize.disconnect();
      motion.removeEventListener?.('change',motionChanged);
      container.replaceChildren();mounted.delete(container);
    }

    const resize=new ResizeObserver(layout);
    resize.observe(root);
    motion.addEventListener?.('change',motionChanged);
    const canReplay=()=>!!lastFlight&&!motion.matches;
    const api={setState,setHeight,refreshLook,destroy,canReplay,frame:reframe,
      finish:({cue=true}={})=>finishJob(!motion.matches,cue),
      replay:({onCue}={})=>canReplay()?play(lastFlight,onCue):Promise.resolve(false),
      // Propulsor dorado hasta acabar la partida, y el acompañante de racha elegido.
      gild(on){gilded=Boolean(on)},
      companion(id){mate=companions[String(id)]||null}};
    mounted.set(container,api);
    refreshLook(look);layout();paint();
    if(!motion.matches)requestFrame();
    return api;
  }

  window.AscensionFlight={mount,profile,climb,zoneFor,companion,tiers:TIERS.map(([points,name])=>({points,name}))};
})();
