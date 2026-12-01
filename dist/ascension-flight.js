// El fondo y el propulsor comparten la altura de la partida. La tarjeta vive fuera del lienzo.
// El paisaje se pinta en pixel art a baja resolución (unos 180 px de alto) y el navegador lo
// amplía con un factor entero y `image-rendering: pixelated`, como hacen los juegos de referencia.
// Cada tramo de altura genera de forma determinista sus elementos (pájaros, globos, aviones,
// satélites...), que se mueven en varias capas para que el ascenso se lea con claridad.
(()=>{
  const mounted=new WeakMap(),spaceHeight=6000;
  const zones=[
    {height:0,name:'Plataforma'},
    {height:650,name:'Mar de nubes'},
    {height:2000,name:'Cielo abierto'},
    {height:3900,name:'Borde azul'},
    {height:spaceHeight,name:'Espacio'}
  ];
  const skies=[
    {at:0,zenith:[62,120,184],air:[118,176,214],horizon:[248,208,160]},
    {at:.2,zenith:[44,98,170],air:[96,160,212],horizon:[196,226,236]},
    {at:.5,zenith:[24,58,120],air:[46,104,170],horizon:[120,178,222]},
    {at:.78,zenith:[10,22,58],air:[20,46,98],horizon:[64,112,170]},
    {at:1,zenith:[5,8,26],air:[9,16,42],horizon:[24,44,92]},
    {at:1.6,zenith:[3,4,14],air:[5,7,22],horizon:[10,16,40]}
  ];
  // Hitos que pasan junto al piloto. Los metros son del juego, no del mundo real.
  const milestones=[
    [420,'Aquí se rinden los pájaros'],
    [650,'Mar de nubes'],
    [1300,'Altura de los aviones de pasajeros'],
    [2000,'Cielo abierto'],
    [2900,'Aquí estallan los globos sonda'],
    [3900,'Borde azul · el cielo se oscurece'],
    [5000,'Auroras y estrellas fugaces'],
    [6000,'Línea de Kármán · empieza el espacio'],
    [7000,'Órbita de la estación espacial'],
    [8200,'Rumbo a la Luna']
  ];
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

  // El incremento grande aporta recorrido y también lee como un impulso más enérgico.
  function profile(points,bonus=false){
    const strength=bonus?1:mix(.42,.86,clamp((points-10)/90));
    return {strength,duration:Math.round(mix(1560,1150,(strength-.42)/.58))};
  }

  // ── Sprites ────────────────────────────────────────────────────────────────
  const palette={
    k:'#1d2238',w:'#f6f3ea',g:'#9aa7b8',G:'#5d6a80',b:'#2f5d9a',B:'#4f8fd8',r:'#d8544a',R:'#9c3138',
    y:'#f3c35b',o:'#e98b3a',p:'#c457a8',c:'#8fe3e0',n:'#7a5233',l:'#5fa165',s:'#c9d2dc'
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
    // Mochila propulsora: dos depósitos con franja, correa central y toberas.
    pack:['.kkkk..kkkk.','kwwgGkkwwgGk','kwggGknwggGk','krrrRknkrrRk','kwggGknwggGk','kwggGknwggGk','kwgGGknwgGGk','kwgGGknwgGGk','krrrRknkrrRk','kgGGGknkGGGk','.kGGk..kGGk.','.kGkk..kGkk.','..kk....kk..'],
    asteroid:['..GGg..','.GgGGg.','GGGgGGG','gGGGGgG','.GGgGG.','..GG...']
  };
  let sprites=null;
  function canvasOf(w,h){
    const c=document.createElement('canvas');c.width=w;c.height=h;return c;
  }
  function bake(rows,flip=false){
    const h=rows.length,w=rows[0].length,c=canvasOf(w,h),x=c.getContext('2d');
    rows.forEach((row,y)=>[...row].forEach((ch,i)=>{
      if(ch==='.')return;
      x.fillStyle=palette[ch];x.fillRect(flip?w-1-i:i,y,1,1);
    }));
    return c;
  }
  // Nubes de píxeles: varios círculos con luz arriba y sombra abajo.
  function bakeCirrus(seed){
    const w=30+Math.round(random(seed)*40),h=5,c=canvasOf(w,h),x=c.getContext('2d');
    for(let row=0;row<3;row++){
      const offset=Math.round(random(seed+row)*w*.3),len=Math.round(w*(.45+random(seed+row*5)*.5));
      for(let i=0;i<len&&offset+i<w;i++){
        const edge=Math.min(i,len-i)/len;
        if(edge<.08&&random(seed+i)<.5)continue;
        x.fillStyle=edge>.25?'#ffffff':'#dfe9f3';
        x.fillRect(offset+i,row+(row===1?1:0),1,1);
      }
    }
    return c;
  }
  function bakeCloud(seed,thin){
    const w=thin?24+Math.round(random(seed)*30):18+Math.round(random(seed)*34);
    const h=thin?4+Math.round(random(seed+1)*2):Math.max(9,Math.round(w*.42));
    const c=canvasOf(w,h),x=c.getContext('2d'),blobs=[];
    const n=thin?3:3+Math.floor(random(seed+2)*3);
    for(let i=0;i<n;i++){
      const r=thin?h*.5:h*(.32+random(seed+i*7)*.28);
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
    out.cirrus=Array.from({length:6},(_,i)=>bakeCirrus(i*17+90));
    return out;
  }

  // ── Qué aparece a cada altura ──────────────────────────────────────────────
  const band=(a,lo,hi,fade=200)=>clamp(Math.min((a-lo+fade)/fade,(hi-a+fade)/fade));
  const kinds=[
    {id:'birds',weight:a=>band(a,40,420,160)*1.4,speed:[5,11]},
    {id:'kite',weight:a=>band(a,40,260,90)*.7,speed:[0,0]},
    {id:'heli',weight:a=>band(a,140,700,150)*.35,speed:[9,15]},
    {id:'balloon',weight:a=>band(a,260,1500,250)*.55,speed:[1,3]},
    {id:'cloud',weight:a=>band(a,520,2100,260)*2.2+band(a,2100,3000,300)*.6,speed:[1,3]},
    {id:'plane',weight:a=>band(a,1000,2500,250)*.38,speed:[22,34]},
    {id:'cirrus',weight:a=>band(a,2100,3900,300)*1.2,speed:[2,4]},
    {id:'jet',weight:a=>band(a,1900,3600,250)*.55,speed:[38,52]},
    {id:'weather',weight:a=>band(a,2400,4200,300)*.55,speed:[0,1]},
    {id:'rocket',weight:a=>band(a,3200,9000,400)*.14,speed:[0,0]},
    {id:'satellite',weight:a=>band(a,4600,12000,500)*.75,speed:[6,11]},
    {id:'astronaut',weight:a=>band(a,6600,12000,400)*.18,speed:[1,2]},
    {id:'asteroid',weight:a=>band(a,7600,14000,500)*.5,speed:[2,5]},
    {id:'ufo',weight:a=>a>1500?.035:0,speed:[16,24]}
  ];
  // Capas de profundidad: f es la parte del avance que se ve en esa capa.
  const layers=[
    {f:.5,size:120,empty:1.9,alpha:.72},
    {f:1,size:72,empty:1.25,alpha:1}
  ];
  // Hitos únicos del espacio: se ven lejos y se mueven despacio.
  const landmarks=[
    {at:7000,f:.8,x:.72,id:'iss'},
    {at:7700,f:.32,x:.56,id:'moon'},
    {at:9400,f:.24,x:.22,id:'mars'},
    {at:11800,f:.2,x:.66,id:'saturn'}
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
    const stars=Array.from({length:90},(_,i)=>({x:random(i*3),y:random(i*3+1),gate:.3+random(i+90)*.5,big:i%11===0,warm:i%5===0,phase:random(i+40)*6}));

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
        items.push({kind:kind.id,at,x:random(seed+2),dir,speed:mix(kind.speed[0],kind.speed[1],random(seed+4)),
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
      // Textura del suelo, pintada una vez: hierba, valla, carretera y campos.
      const soil=canvasOf(W,240),g=soil.getContext('2d');
      g.fillStyle='#3d7a4f';g.fillRect(0,0,W,240);
      g.fillStyle='#5fa165';g.fillRect(0,0,W,2);
      for(let x=0;x<W;x+=6){g.fillStyle='#8a6a48';g.fillRect(x,4,1,4)}
      g.fillStyle='#8a6a48';g.fillRect(0,5,W,1);
      g.fillStyle='#4b505c';g.fillRect(0,11,W,7);
      g.fillStyle='#6b7080';g.fillRect(0,11,W,1);
      g.fillStyle='#f3c35b';for(let x=0;x<W;x+=10)g.fillRect(x,14,5,1);
      for(let row=0;row<17;row++){
        const top=22+row*13,tone=row%2?'#4c8a4a':'#6b9a43';
        g.fillStyle=tone;g.fillRect(0,top,W,11);
        g.fillStyle=row%2?'#3f7a40':'#5c8a3a';
        for(let x=row*3%7;x<W;x+=7)g.fillRect(x,top+2,1,7);
      }
      for(let i=0;i<W*8;i++){
        const x=Math.floor(random(i*2.7)*W),yy=Math.floor(random(i*3.9)*240);
        if(yy>10&&yy<19)continue;
        g.fillStyle=random(i)<.5?'#2f6a40':'#7fb86a';g.fillRect(x,yy,1,1);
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

    function drawSun(ctx,W,H,p){
      const x=Math.floor(W*.84),y=Math.floor(H*(.16+.05*p)),r=Math.max(5,Math.round(H*.045));
      ctx.globalAlpha=.25*(1-between(p,.5,1));
      ctx.fillStyle='#fff1c4';disc(ctx,x,y,r+4);
      ctx.globalAlpha=1;
      ctx.fillStyle=p>.8?'#fff8e6':'#ffe9a6';disc(ctx,x,y,r);
    }

    function disc(ctx,cx,cy,r){
      for(let dy=-r;dy<=r;dy++){
        const half=Math.floor(Math.sqrt(r*r-dy*dy));
        ctx.fillRect(cx-half,cy+dy,half*2+1,1);
      }
    }

    function drawAurora(ctx,W,H,p,time){
      const glow=between(p,.7,.85)*(1-between(p,.98,1.1));
      if(glow<.03)return;
      for(let x=0;x<W;x+=2){
        const wave=Math.sin(x*.05+time*.6)*6+Math.sin(x*.017+time*.25)*10;
        const top=Math.floor(H*.22+wave),len=10+Math.floor(8*Math.sin(x*.09+time));
        ctx.globalAlpha=glow*.35;ctx.fillStyle=x%6?'#62f0b0':'#8ff7d0';ctx.fillRect(x,top,2,len);
        ctx.globalAlpha=glow*.18;ctx.fillStyle='#b48cff';ctx.fillRect(x,top-4,2,4);
      }
      ctx.globalAlpha=1;
    }

    function drawEarth(ctx,W,H,p,time){
      const show=between(p,.6,1.02);
      if(show<.02)return;
      const top=mix(H*1.15,H*.74,show),R=W*1.4,cx=W*.5,spin=time*1.5;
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

    function drawGround(ctx,W,H,feetX,feetY,camera,K){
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
          if(Math.abs(t.x-feetX)<22)continue;
          ctx.fillStyle='#5b3d27';ctx.fillRect(t.x,y-2,1,2);
          ctx.fillStyle='#2f7a4a';disc(ctx,t.x,y-2-Math.floor(t.h/2),Math.ceil(t.h/2));
        }
        const pad=Math.floor(feetX);
        ctx.fillStyle='#2a3446';ctx.fillRect(pad-14,y-2,28,3);
        ctx.fillStyle='#f3c35b';ctx.fillRect(pad-12,y-2,24,1);
        const tx=pad+16,th=Math.min(46,Math.floor(H*.3));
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
        case 'kite':{
          const sway=Math.round(Math.sin(time*1.5+item.phase)*2*motion);
          ctx.drawImage(s.kite,x+sway,y);
          ctx.fillStyle='#f6f3ea';
          for(let i=0;i<12;i++)ctx.fillRect(x+2+sway+Math.round(Math.sin(i*.8+time*3)*motion),y+5+i,1,1);
          return;
        }
        case 'heli':ctx.drawImage(frame?flip('heliA'):flip('heliB'),x,y);return;
        case 'balloon':ctx.drawImage(item.variant%2?s.balloon:s.balloon2,x,y+Math.round(Math.sin(time+item.phase)*motion));return;
        case 'cloud':ctx.drawImage(s.clouds[item.variant],x,y);return;
        case 'cirrus':ctx.drawImage(s.cirrus[item.variant%6],x,y);return;
        case 'plane':{
          const img=flip('plane');ctx.drawImage(img,x,y);
          ctx.globalAlpha=.55;ctx.fillStyle='#ffffff';
          ctx.fillRect(left?x+img.width:x-40,y+2,40,1);
          ctx.globalAlpha=1;return;
        }
        case 'jet':{
          const img=flip('jet');ctx.drawImage(img,x,y);
          ctx.globalAlpha=.45;ctx.fillStyle='#ffffff';ctx.fillRect(left?x+img.width:x-60,y+1,60,1);ctx.globalAlpha=1;return;
        }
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

    function drawLandmark(ctx,mark,x,y,W,H,time){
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

    function drawShootingStars(ctx,W,H,p,time,motion){
      const show=between(p,.62,.8);
      if(show<.05||!motion)return;
      const slot=Math.floor(time/1.7),local=time/1.7-slot;
      if(local>.45||random(slot*3.3)<.35)return;
      const sx=random(slot*5.1)*W,sy=random(slot*7.7)*H*.5,len=14,prog=local/.45;
      const x=sx+prog*W*.3,y=sy+prog*H*.18;
      for(let i=0;i<len;i++){
        ctx.globalAlpha=show*(1-i/len)*(1-prog*.5);ctx.fillStyle='#fff6d8';
        ctx.fillRect(Math.floor(x-i*1.6),Math.floor(y-i),1,1);
      }
      ctx.globalAlpha=1;
    }

    // Capa delantera: estelas de velocidad y alguna nube que pasa por delante durante el impulso.
    function drawFore(ctx,W,H,camera,K,boost,bonus,p,time){
      ctx.clearRect(0,0,W,H);
      if(boost<.04)return;
      const alpha=clamp(boost*1.5);
      for(let i=0;i<14;i++){
        const x=Math.floor(random(i*4.1)*W),speed=1.6+random(i*2.3);
        const len=Math.floor(6+boost*22);
        const y=Math.floor(((camera*K*speed+random(i*9.2)*H*3)%(H+len))-len);
        ctx.globalAlpha=alpha*.55;ctx.fillStyle=bonus?'#ffe091':'#ffffff';ctx.fillRect(x,y,1,len);
      }
      if(p>.1&&p<.6){
        const span=260,index=Math.floor(camera/span);
        for(let k=index-1;k<=index+2;k++){
          if(random(k*3.7)<.45)continue;
          const y=Math.floor(H*.4+(camera-k*span)*K*1.9),x=Math.floor(random(k*1.9)*W)-20;
          if(y<-30||y>H+10)continue;
          ctx.globalAlpha=alpha*.8;ctx.drawImage(sprites.clouds[k&7],x,y,sprites.clouds[k&7].width*2,sprites.clouds[k&7].height*2);
        }
      }
      ctx.globalAlpha=1;
    }

    // Humo del propulsor: vive en coordenadas del mundo, así se queda atrás al subir.
    function emit(at,x,{size=1,spread=1,drift=30,count=1,dust=false}={}){
      for(let i=0;i<count;i++){
        smoke.push({at:at+(Math.random()-.5)*spread*8,x:x+(Math.random()-.5)*spread*3,born:performance.now(),
          life:dust?900+Math.random()*500:650+Math.random()*450,size,vx:(Math.random()-.5)*(dust?26:8),drift,dust});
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
        ctx.globalAlpha=(1-age)*(puff.dust?.7:.55);
        ctx.fillStyle=age<.18&&!puff.dust?'#ffd793':puff.dust?'#c9b48f':age<.5?'#f2f2f2':'#c7ced8';
        ctx.fillRect(x-r,y-r+1,r*2+1,Math.max(1,r*2-1));ctx.fillRect(x-r+1,y-r,Math.max(1,r*2-1),r*2+1);
      }
      ctx.globalAlpha=1;
    }
    function draw(ctx,fore,W,H,{camera,feetX,feetY,boost,bonus,time,motion,since,onPass}){
      const p=camera/spaceHeight,K=H/360;
      drawSky(ctx,W,H,p);
      drawStars(ctx,W,H,p,camera,motion?time:0);
      drawAurora(ctx,W,H,p,motion?time:0);
      drawSun(ctx,W,H,p);
      for(const mark of landmarks){
        const y=Math.floor(feetY+(camera-mark.at)*K*mark.f);
        if(y<-60||y>H+60)continue;
        drawLandmark(ctx,mark,Math.floor(mark.x*W),y,W,H,time);
      }
      drawEarth(ctx,W,H,p,motion?time:0);
      drawShootingStars(ctx,W,H,p,time,motion);
      drawGround(ctx,W,H,feetX,feetY,camera,K);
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
      drawSmoke(ctx,feetY,camera,K,performance.now());
      if(fore)drawFore(fore,W,H,camera,K,motion?boost:0,bonus,p,time);
    }
    return {draw,emit};
  }

  // La llama crece con el empuje; en suspensión parpadea pequeña y en tierra está apagada.
  function drawPack(c,thrust,hover,bonus,time){
    c.clearRect(0,0,16,44);
    c.drawImage(sprites.pack,2,0);
    const power=Math.max(thrust,hover);
    if(power<=0)return;
    const flicker=Math.sin(time*47)*.5+Math.sin(time*31+1)*.5;
    const len=Math.max(2,Math.round(2+power*26+flicker*(1+power*3)));
    const core=bonus?'#ffffff':'#fff8d2',mid=bonus?'#ffe091':'#ffd27a',outer=bonus?'#ffb84d':'#ff8a4a',tip=bonus?'#f07a3a':'#d8544a';
    for(const nozzle of [5,11]){
      for(let i=0;i<len;i++){
        const t=i/len,y=13+i;
        const w=t<.15?2:t<.55?(power>.45?4:2):t<.85?2:1;
        c.fillStyle=t<.2?core:t<.5?mid:t<.8?outer:tip;
        c.globalAlpha=t>.85?.7:1;
        c.fillRect(nozzle-Math.floor(w/2),y,w,1);
      }
      if(power>.5&&Math.random()<.5){c.fillStyle=mid;c.fillRect(nozzle+(Math.random()<.5?-3:2),13+Math.floor(Math.random()*len),1,1)}
    }
    c.globalAlpha=1;
  }

  function mount(container,look,{onProgress}={}){
    if(!container||!window.Avatar)return null;
    mounted.get(container)?.destroy();
    container.innerHTML=`<div class="ascension-flight" data-state="idle" aria-hidden="true">
      <canvas class="ascension-flight__sky"></canvas>
      <div class="ascension-flight__marks"></div>
      <div class="ascension-flight__pilot">
        <canvas class="ascension-flight__pack" width="16" height="44"></canvas><span class="ascension-flight__avatar"></span>
      </div>
      <canvas class="ascension-flight__fore"></canvas>
    </div>`;
    const root=container.firstElementChild,canvas=root.querySelector('.ascension-flight__sky'),ctx=canvas.getContext('2d');
    const foreCanvas=root.querySelector('.ascension-flight__fore'),fctx=foreCanvas.getContext('2d');
    const marksLayer=root.querySelector('.ascension-flight__marks');
    const pilot=root.querySelector('.ascension-flight__pilot'),avatar=root.querySelector('.ascension-flight__avatar');
    const pack=root.querySelector('.ascension-flight__pack'),pctx=pack.getContext('2d');
    const audio=()=>window.AscensionAudio;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const scene=ctx?createScene():null;
    const marks=milestones.map(([at,text])=>{
      const node=document.createElement('span');
      node.className='ascension-flight__mark';node.textContent=text;node.hidden=true;
      marksLayer.append(node);
      return {at,node};
    });
    let state='idle',height=0,shown=-1,width=0,viewHeight=0,pixel=4,lowW=0,lowH=0,anchorX=.28,anchorY=.46;
    let viewportSize=1,prepared=false,zoom=0,transition=null,flight=null,lastFlight=null,frame=0,disposed=false;
    let lookKey='',restReaction=quiet(),lastAmbient=0,pilotKey='',spriteKey='',lastCamera=0,lastPuff=0,lastSound=0,sounds=0;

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
      avatar.innerHTML=window.Avatar.render(value,{zoom:'flight',live:true,turn:-.43,reaction:restReaction});
      spriteKey='';
    }

    // El avatar y el propulsor comparten el tamaño de píxel del paisaje aunque el piloto se escale.
    function spritePixel(scale){
      // Al menos 64 píxeles de ancho para que la cara y la ropa se reconozcan.
      const target=Math.min(pixel/Math.max(.2,scale),viewportSize/64);
      return viewportSize/Math.max(1,Math.round(viewportSize/Math.max(.5,target)));
    }
    function pixelSprites(scale){
      const exact=spritePixel(scale),key=exact.toFixed(4)+':'+viewportSize;
      if(key===spriteKey)return;
      spriteKey=key;
      const node=avatar.firstElementChild;
      if(node)node.dataset.pixel=String(exact);
      pack.style.width=16*exact+'px';pack.style.height=44*exact+'px';
    }

    function feelSound(kind){
      const now=performance.now();
      if(now-lastSound<170||sounds>=5)return;
      lastSound=now;sounds++;
      audio()?.element?.(kind);
    }

    function position(value,boost,lift){
      const p=clamp(value/spaceHeight),mobile=width<=760;
      const zoomScale=mix(1,.67,zoom)*(1-.18*p);
      const size=viewportSize*zoomScale*(state==='overview'?.90:1);
      const rise=Math.min(viewHeight*(mobile?.043:.105),mobile?27:72);
      const drift=Math.min(width*.023,30);
      return {x:width*anchorX+drift*boost,y:viewHeight*anchorY-rise*(zoom*.32+p*.55+lift),size,scale:zoomScale*(state==='overview'?.90:1)};
    }

    function paint(value=height,boost=0,lift=0,now=performance.now()){
      const airborne=value>0||state==='thinking'||state==='result'||state==='flight';
      const whole=Math.floor(value);
      if(whole!==shown){
        shown=whole;
        onProgress?.({height:whole,zone:zoneFor(whole)});
      }
      if(!width||!viewHeight)return;
      const point=position(value,boost,lift);
      // En suspensión el piloto flota un píxel arriba y abajo.
      if(airborne&&!motion.matches&&!flight)point.y+=Math.round(Math.sin(now/520))*pixel;
      const transform=`translate3d(${point.x-viewportSize*.5}px,${point.y-viewportSize*.60}px,0) scale(${point.scale}) rotate(${boost*8}deg)`;
      if(transform!==pilotKey){
        pilotKey=transform;
        pilot.style.transform=transform;
        pilot.style.setProperty('--flight-thrust',String(boost));
      }
      if(!scene)return;
      pixelSprites(point.scale);
      const moving=!motion.matches,bonus=root.dataset.bonus==='true';
      drawPack(pctx,moving?boost:0,airborne?(moving?.12+.05*Math.sin(now/90):.12):0,bonus,now/1000);
      const feetY=(point.y+point.size*.365)/pixel,feetX=point.x/pixel;
      // Al abrir el plano, el suelo se aleja un poco aunque todavía no se haya despegado.
      const camera=value+zoom*28;
      const K=lowH/360;
      // Toberas: posición aproximada en la pantalla de baja resolución.
      if(moving&&airborne&&(boost>.05||now-lastPuff>240)){
        lastPuff=now;
        const exact=spritePixel(point.scale);
        for(const nozzle of [5,11]){
          const fx=.09+nozzle*exact/viewportSize,fy=.5+(13+boost*12)*exact/viewportSize;
          const nx=(point.x+(fx-.5)*viewportSize*point.scale)/pixel,ny=(point.y+(fy-.6)*viewportSize*point.scale)/pixel;
          scene.emit(camera-(ny-feetY)/K,nx,{size:boost>.05?1+Math.round(boost):0,count:boost>.5?2:1,drift:boost>.05?20:10});
        }
      }
      const since=flight?lastCamera:camera;
      scene.draw(ctx,fctx,lowW,lowH,{camera,feetX,feetY,boost,bonus,time:now/1000,motion:moving,since,onPass:flight&&moving?feelSound:null});
      if(flight&&moving)for(const mark of marks)if(lastCamera<mark.at&&mark.at<=camera)audio()?.milestone?.();
      lastCamera=camera;
      for(const mark of marks){
        const y=(feetY+(camera-mark.at)*K)*pixel;
        const visible=y>-20&&y<viewHeight+20;
        if(mark.node.hidden===visible)mark.node.hidden=!visible;
        if(visible)mark.node.style.transform=`translate3d(0,${Math.round(y)}px,0)`;
      }
    }

    function layout(){
      width=root.clientWidth;viewHeight=root.clientHeight;
      if(!width||!viewHeight)return;
      const mobile=width<=760,css=getComputedStyle(container);
      const read=(name,fallback)=>{
        const value=parseFloat(css.getPropertyValue(name));
        return Number.isFinite(value)?clamp(value/100):fallback;
      };
      anchorX=read('--ascension-pilot-x',mobile?.54:.28);
      anchorY=read('--ascension-pilot-y',mobile?Math.min(.29,clamp(viewHeight*.20,132,167)/viewHeight):.46);
      viewportSize=mobile?clamp(Math.min(width*.56,viewHeight*.32),138,230):clamp(Math.min(width*.32,viewHeight*.48),215,396);
      pilot.style.width=viewportSize+'px';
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
      delete root.dataset.bonus;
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
      if(transition){
        transition.start??=now;
        const progress=clamp((now-transition.start)/640);
        zoom=mix(transition.from,transition.to,ease(progress));
        if(progress===1)transition=null;
      }
      if(flight){
        const job=flight;
        if(job.start===null){
          job.start=now;
          job.onCue?.('launch');
        }
        const progress=clamp((now-job.start)/job.duration);
        if(progress===1)finishJob(true,true);
        else{
          const pulse=Math.sin(Math.PI*progress)**.82;
          const boost=job.strength*pulse;
          const lift=pulse*(job.bonus?.75:.54);
          const shownHeight=mix(job.from,job.to,ease(progress));
          job.sample={height:shownHeight,boost,lift};
          paint(shownHeight,boost,lift,now);
        }
      }else if(transition||now-lastAmbient>60){
        // En reposo el cielo sigue vivo (pájaros, aviones, estrellas) a unos 16 fotogramas por segundo.
        lastAmbient=now;
        paint(height,0,0,now);
      }
      if(flight||transition||!motion.matches)requestFrame();
    }

    function settled(to,reaction,animate,onCue){
      height=to;
      setPhase('result');
      delete root.dataset.bonus;
      paint();
      react(animate&&!motion.matches?reaction:quiet(reaction));
      if(animate)onCue?.('land');
      return Promise.resolve(true);
    }

    function play(data,onCue){
      if(motion.matches)return settled(data.to,data.reaction,true,onCue);
      cancelJob();
      const {points,bonus}=data;
      return new Promise(resolve=>{
        flight={...data,...profile(points,bonus),resolve,onCue,start:null,sample:{height:data.from,boost:0,lift:0}};
        sounds=0;lastCamera=data.from;
        if(data.from<1&&scene&&lowH){
          const point=position(0,0,0);
          scene.emit(0,point.x/pixel,{dust:true,count:18,spread:3,size:1,drift:-6});
        }
        setPhase('flight');
        root.dataset.bonus=String(bonus);
        paint(data.from);
        react(quiet());
        requestFrame();
      });
    }

    function setState(value,{height:to=height,round=0,reaction}={}){
      if(disposed)return;
      cancelJob();
      delete root.dataset.bonus;
      to=meters(to);
      if(to!==height||value==='idle'||value==='overview')lastFlight=null;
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
      cancelJob();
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
      if(!finishJob(false,false)){paint();react(quiet(restReaction))}
    }

    function destroy(){
      if(disposed)return;
      cancelJob();
      disposed=true;cancelAnimationFrame(frame);resize.disconnect();
      motion.removeEventListener?.('change',motionChanged);
      container.replaceChildren();mounted.delete(container);
    }

    const resize=new ResizeObserver(layout);
    resize.observe(root);
    motion.addEventListener?.('change',motionChanged);
    const canReplay=()=>!!lastFlight&&!motion.matches;
    const api={setState,setHeight,refreshLook,destroy,canReplay,finish:({cue=true}={})=>finishJob(!motion.matches,cue),
      replay:({onCue}={})=>canReplay()?play(lastFlight,onCue):Promise.resolve(false)};
    mounted.set(container,api);
    refreshLook(look);layout();paint();
    if(!motion.matches)requestFrame();
    return api;
  }

  window.AscensionFlight={mount,profile,zoneFor};
})();
