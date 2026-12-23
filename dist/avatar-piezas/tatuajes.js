// Tatuajes (hueco «tattoo»): tinta pintada en un lienzo y pegada sobre la piel con una malla que sigue su curva
// (no un plano recto, que flotaría). Cara: lágrima, estrellas y rayo. Mano: el ≈ del juego. Antebrazo: ancla, corazón
// con cinta y brazalete tribal. Brazo entero: serpiente, manga de tinta y enredadera (que también sube por la pierna).
// El muñeco no tiene cuello ni pecho de piel (la cabeza apoya en la prenda), así que ahí no hay tatuajes. Solo se lleva
// uno a la vez y los de brazo y pierna van en el lado izquierdo del personaje, que es el que enseña la tienda.
export const meta={};
const IDS=['lagrima','estrellas','rayo','casi','ancla','corazon','tribal','serpiente','manga','enredadera'];
export function build(ctx){
  const id=IDS.find(name=>ctx.has('ta-'+name));if(!id)return;
  const {THREE,K,HEAD,onHead,paint}=ctx,PI=Math.PI;
  // Tinta: casi negra sobre piel clara; sobre cacao y ébano no se distinguiría, así que pasa a ser tinta clara.
  const pale=new THREE.Color(ctx.skinC).getHSL({h:0,s:0,l:0},THREE.SRGBColorSpace).l<.42,INK=pale?'#fff1dc':'#1a2431',RED=pale?'#ff6b62':'#d8353c';
  // Lienzo transparente en unidades 0–1 de ancho; H = alto en las mismas unidades (para que un círculo salga redondo en
  // parches que no son cuadrados).
  const tex=(draw,H=1,size=256)=>paint((c,S)=>{c.clearRect(0,0,S,S);c.scale(S,S/H);c.lineCap=c.lineJoin='round';c.fillStyle=c.strokeStyle=INK;draw(c,H)},size);
  // Parche de piel: rejilla sobre la superficie fn(u,v) → [x,y,z]; u crece hacia la derecha de quien mira y v hacia arriba.
  // Sin sombra, sin escribir profundidad y adelantado un pelo para que no parpadee con la piel.
  const patch=(parent,map,fn,nu=12,nv=6,v0=0,v1=1)=>{
    const position=[],uv=[],index=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){position.push(...fn(i/nu,j/nv));uv.push(i/nu,v0+(v1-v0)*j/nv)}
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+nu+1;index.push(a,a+1,b,a+1,b+1,b)}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(index);
    const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map,transparent:true,opacity:.93,alphaTest:.05,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
    mesh.castShadow=false;parent.add(mesh);return mesh;
  };
  // Formas sueltas que comparten varios dibujos.
  const star=(c,x,y,r,points=5,inner=.45,turn=-PI/2)=>{c.beginPath();for(let i=0;i<points*2;i++){const a=turn+i*PI/points,q=i%2?r*inner:r;c.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}c.closePath();c.fill()};
  const bolt=(c,x,y,w,h)=>{c.beginPath();for(const [px,py] of [[6,-26],[-14,4],[-1,4],[-7,26],[15,-6],[2,-6],[8,-26]])c.lineTo(x+px/30*w,y+py/52*h);c.closePath();c.fill()};
  const waves=(c,x,y,w,width)=>{c.lineWidth=width;for(const dy of [-w*.2,w*.2]){c.beginPath();c.moveTo(x-w/2,y+dy);c.bezierCurveTo(x-w/4,y+dy-w*.28,x-w/8,y+dy+w*.28,x,y+dy);c.bezierCurveTo(x+w/8,y+dy-w*.28,x+w/4,y+dy+w*.28,x+w/2,y+dy);c.stroke()}};
  const heart=(c,x,y,s)=>{c.beginPath();c.moveTo(x,y+.38*s);c.bezierCurveTo(x-.5*s,y+.02*s,x-.3*s,y-.42*s,x,y-.18*s);c.bezierCurveTo(x+.3*s,y-.42*s,x+.5*s,y+.02*s,x,y+.38*s);c.closePath()};
  const dot=(c,x,y,r)=>{c.beginPath();c.arc(x,y,r,0,7);c.fill()};
  // Rosa de los vientos: aro, cuatro puntas largas y cuatro cortas.
  const compass=(c,x,y,r)=>{c.lineWidth=r*.11;c.beginPath();c.arc(x,y,r*.6,0,7);c.stroke();star(c,x,y,r*.62,4,.3,-PI/4);star(c,x,y,r,4,.22)};

  // ---- Cara: parches sobre la superficie de la cabeza (lado izquierdo del personaje, el que más se ve en la tienda).
  const onFace=(x,y,w,h,map)=>patch(ctx.head,map,(u,v)=>onHead(x+(u-.5)*w,y+(v-.5)*h,1.012),6,6);
  if(id==='lagrima')onFace(.262,-.225,.085,.115,tex(c=>{c.beginPath();c.moveTo(.5,.05);c.bezierCurveTo(.54,.34,.84,.46,.84,.66);c.arc(.5,.66,.34,0,PI);c.bezierCurveTo(.16,.46,.46,.34,.5,.05);c.fill()},1,128));
  if(id==='estrellas')onFace(.375,-.2,.24,.2,tex(c=>{star(c,.36,.58,.3);star(c,.76,.3,.19);star(c,.83,.78,.13)},1,128));
  if(id==='rayo')onFace(.405,-.03,.13,.25,tex(c=>bolt(c,.5,.5,.8,.92),1,128));

  // ---- Mano: el ≈ en el dorso (la mano es un cubo redondeado de norma 3; el dorso mira hacia fuera).
  const arm=ctx.arms.find(a=>a.side===1);
  if(id==='casi'&&arm)patch(arm.hand,tex(c=>waves(c,.5,.5,.8,.13),1,128),(u,v)=>{
    const y=(v-.5)*.105,z=(.5-u)*.135;return [.056*Math.max(0,1-Math.abs(y/.07)**3-Math.abs(z/.086)**3)**(1/3)+.005,y-.04,z];
  },6,6);

  // ---- Brazo izquierdo. Con manga larga no se ve piel: no se dibuja nada. La manga corta tapa sola lo que queda debajo
  // (el parche va pegado a la piel, por dentro de la tela). radius(y) = radio del miembro a esa altura (con la cúpula del hombro).
  const thick=ctx.bare?1.1:1,radius=(r1,r2,length)=>y=>(y>0?Math.sqrt(Math.max(0,r1*r1-y*y)):r1+(r2-r1)*(-y/length))+.005;
  const upperR=radius(.1*K*thick,.09*K*thick,ctx.ELBOW),foreR=radius(.09*K*thick,.078*K*thick,.2),FRONT=.4; // FRONT: ángulo del brazo que mira a la cámara de la tienda
  const wrap=(part,r,y0,y1,t0,t1,map,v0=0,v1=1)=>patch(part,map,(u,v)=>{const y=y0+(y1-y0)*v,t=t0+(t1-t0)*u,q=r(y);return [Math.sin(t)*q,y,Math.cos(t)*q]},Math.max(8,Math.round((t1-t0)*5)),6,v0,v1);
  const bare=arm&&!ctx.sleeved;
  // Dibujo suelto en el antebrazo, centrado en lo que mira a la cámara.
  const onFore=map=>wrap(arm.fore,foreR,-.168,-.004,FRONT-.98,FRONT+.98,map);
  if(bare&&id==='ancla')onFore(tex(c=>{
    c.lineWidth=.05;c.beginPath();c.arc(.5,.15,.075,0,7);c.stroke();
    c.lineWidth=.085;c.beginPath();c.moveTo(.5,.24);c.lineTo(.5,.87);c.stroke();c.beginPath();c.moveTo(.3,.36);c.lineTo(.7,.36);c.stroke();
    c.beginPath();c.arc(.5,.56,.31,.1*PI,.9*PI);c.stroke();
    for(const s of [-1,1]){c.beginPath();c.moveTo(.5+s*.31,.44);c.lineTo(.5+s*.17,.64);c.lineTo(.5+s*.44,.69);c.closePath();c.fill()}
  }));
  if(bare&&id==='corazon')onFore(tex(c=>{
    heart(c,.5,.48,.92);c.fillStyle=RED;c.fill();c.lineWidth=.06;c.stroke();
    // La cinta: una banda ondulada de piel sin tinta, con tres puntos a modo de letras.
    c.beginPath();c.moveTo(.04,.45);c.quadraticCurveTo(.28,.35,.5,.45);c.quadraticCurveTo(.72,.55,.96,.45);c.lineTo(.96,.63);c.quadraticCurveTo(.72,.73,.5,.63);c.quadraticCurveTo(.28,.53,.04,.63);c.closePath();
    c.fillStyle=pale?'#3a2418':'#fbeedb';c.fill();c.lineWidth=.045;c.stroke();c.fillStyle=INK;for(const x of [.34,.5,.66])dot(c,x,.54,.028);
  }));
  // Brazalete tribal: da la vuelta entera al antebrazo; ocho colmillos entre dos líneas.
  if(bare&&id==='tribal')wrap(arm.fore,foreR,-.15,-.025,-PI,PI,tex((c,H)=>{
    const n=8,w=1/n;c.fillRect(0,0,1,H*.1);c.fillRect(0,H*.9,1,H*.1);
    for(let i=0;i<n;i++){c.beginPath();c.moveTo((i+.02)*w,H*.8);c.quadraticCurveTo((i+.2)*w,H*.2,(i+1.02)*w,H*.22);c.quadraticCurveTo((i+.5)*w,H*.42,(i+.5)*w,H*.8);c.closePath();c.fill()}
  },.23));
  // Brazo entero: un solo lienzo que envuelve brazo (arriba) y antebrazo (abajo); el centro del lienzo mira a la cámara.
  // H = largo total en vueltas de brazo; el antebrazo se queda con el tramo de abajo (SPLIT).
  const H=1.08,SPLIT=.37,full=map=>{wrap(arm.arm,upperR,-ctx.ELBOW,.08*K*thick,FRONT-PI,FRONT+PI,map,SPLIT,1);wrap(arm.fore,foreR,-.17,.05,FRONT-PI,FRONT+PI,map,0,SPLIT)};
  // Algo que sube en espiral: llama a fn(x, y, t) a lo largo del camino, repetido a los lados para que cierre en la costura.
  const spiral=(c,turns,y0,y1,steps,fn)=>{for(const shift of [-2,-1,0,1]){c.save();c.translate(shift,0);for(let i=0;i<=steps;i++){const t=i/steps;fn(.5+t*turns+Math.sin(t*PI*5)*.02,y0+(y1-y0)*t,t,i)}c.restore()}};
  if(bare&&id==='serpiente')full(tex(c=>{
    const width=t=>.05*(1-.8*t**1.5)+.008;
    spiral(c,3,H*.86,H*.07,300,(x,y,t)=>dot(c,x,y,width(t)));
    // Cabeza de víbora junto a la muñeca, vista desde arriba y mirando a la mano, con lengua bífida; los anillos del
    // lomo son huecos sin tinta.
    const top=H*.855;c.beginPath();c.moveTo(.5,top-.03);c.bezierCurveTo(.39,top,.42,top+.11,.5,top+.125);c.bezierCurveTo(.58,top+.11,.61,top,.5,top-.03);c.fill();
    c.strokeStyle=RED;c.lineWidth=.016;c.beginPath();c.moveTo(.5,top+.125);c.lineTo(.5,top+.145);c.lineTo(.475,top+.165);c.moveTo(.5,top+.145);c.lineTo(.525,top+.165);c.stroke();
    c.globalCompositeOperation='destination-out';
    spiral(c,3,H*.86,H*.07,300,(x,y,t,i)=>{if(i%12===9&&t<.85)dot(c,x,y,width(t)*.42)});
    for(const s of [-1,1]){c.beginPath();c.ellipse(.5+s*.038,top+.045,.008,.015,s*.5,0,7);c.fill()}
  },H));
  if(bare&&id==='manga')full(tex(c=>{
    const y=v=>H*(1-v); // v = 0 en la muñeca, 1 en el hombro
    // Muñeca y codo: bandas; hombro: remate de ondas.
    c.fillRect(0,y(.045),1,H*.03);c.fillRect(0,y(.075),1,H*.01);
    c.lineWidth=.022;c.beginPath();for(let i=0;i<=16;i++)c.lineTo(i/16,y(i%2?.375:.345));c.stroke();c.fillRect(0,y(.33),1,H*.008);c.fillRect(0,y(.4),1,H*.008);
    c.fillRect(0,0,1,H*.035);for(let i=0;i<8;i++)dot(c,(i+.5)/8,H*.045,.045);
    // Antebrazo: estrella al frente, ≈ y rayo a los lados.
    star(c,.5,y(.2),.1);waves(c,.2,y(.2),.17,.03);bolt(c,.8,y(.2),.12,.2);for(const x of [.02,.98])star(c,x,y(.2),.07,4,.3);
    // Brazo: rosa de los vientos al frente, corazón y rombos detrás, estrellas arriba.
    compass(c,.5,y(.62),.17);
    heart(c,.14,y(.6),.2);c.fillStyle=RED;c.fill();c.lineWidth=.02;c.stroke();c.fillStyle=INK;
    star(c,.86,y(.6),.11,4,.5,0);waves(c,.86,y(.82),.17,.03);star(c,.3,y(.83),.07);star(c,.68,y(.84),.06);bolt(c,.1,y(.8),.09,.15);
    // Puntos de relleno entre los dibujos.
    for(const [x,v] of [[.33,.12],[.66,.12],[.35,.28],[.65,.28],[.3,.47],[.5,.45],[.7,.47],[.3,.72],[.72,.73],[.5,.86],[.98,.7],[.02,.5]])dot(c,x,y(v),.016);
  },H));
  // Enredadera: tallo fino con hojas alternas y flores rojas. Sube por el brazo y, si la pierna va al aire (falda o
  // pantalón corto de mujer; el corto de hombre llega hasta el calcetín), también por la pierna.
  const vine=(height,turns,leaves,k=1)=>tex(c=>{
    spiral(c,turns,height*.97,height*.04,200,(x,y)=>dot(c,x,y,.018*k));
    const slope=Math.atan2(-height*.93,turns||1e-6); // dirección del tallo en el lienzo
    spiral(c,turns,height*.97,height*.04,leaves,(x,y,t,i)=>{
      if(i%4===2){c.fillStyle=RED;for(let n=0;n<5;n++)dot(c,x+Math.cos(n*PI*.4)*.04*k,y+Math.sin(n*PI*.4)*.04*k,.03*k);c.fillStyle=INK;dot(c,x,y,.02*k);return}
      c.save();c.translate(x,y);c.rotate(slope+(i%2?.9:-.9));c.scale(k,k);c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(.07,-.06,.14,0);c.quadraticCurveTo(.07,.06,0,0);c.fill();c.restore();
    });
  },height);
  if(id==='enredadera'){
    if(bare)full(vine(H,2,24));
    // Pierna: lo que asoma entre la falda (o el corto) y el calcetín es poco, así que el dibujo va más apretado.
    const r=ctx.skirt?.092:.1*K,y0=ctx.skirt?-.41:-.385,y1=ctx.skirt?-.225:-.3;
    if((ctx.skirt||ctx.short)&&!ctx.tights){const map=vine((y1-y0)/(2*PI*r),1,ctx.skirt?9:5,ctx.skirt?1:.6);for(const leg of ctx.legs)wrap(leg,()=>r+.005,y0,y1,FRONT-PI,FRONT+PI,map)}
  }
}
