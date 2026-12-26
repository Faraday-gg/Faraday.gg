// Gestos animados para celebrar (o encajar) un resultado. Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace
// falta. Cada gesto se escribe en segundos (s) y lleva un objeto; los adornos del lienzo solo acompañan: sin ellos se entiende igual.
export default kit=>{
  const {THREE,add,mat,flat,metal,shade,both,win,arc,seg,glide,spring,thump,sphere,capsule,ring,box,lathe,paint,rand,INK,PAPER,GOLD}=kit;
  const PI=Math.PI,{Group,Vector3,Quaternion,Euler,Shape,ExtrudeGeometry,CylinderGeometry,ConeGeometry}=THREE,COLORS=['#ff6548','#ffc93c','#3fa9f5','#2fd67b','#b06cf0'],{sin,cos,abs,max,min,floor}=Math;
  // Gesto escrito en segundos.
  // Si el anterior se cortó en plena vuelta, retoma el ángulo equivalente más cercano.
  const start=item=>{if(item.pose)item.pose.ry=Math.atan2(sin(item.pose.ry),cos(item.pose.ry))};
  const clip=(d,still,f,build,more)=>({d,start,still:still/d,f:(u,t,item)=>f(u*d,t,item),...(build?{prop(parts,entry){const g=new Group();entry.group.add(g);g.bits=build(g,parts,entry);return g}}:{}),...more});
  const use=(item,f)=>{if(item?.prop?.bits)f(item.prop.bits)};
  // Aparece con muelle en a y se recoge en b. show = tamaño de un objeto; a cero, no se dibuja.
  const pop=(s,a,b)=>s<=a?0:max(0,(1-Math.exp(-(s-a)*9)*cos((s-a)*15))*(1-glide(s,b,b+.2)));
  const show=(o,k)=>{o.visible=k>.02;o.scale.setScalar(max(.02,k))};
  // Con peinados muy altos el personaje se encoge un poco para que quepa lo que lleva encima.
  // En una sala, la cámara sigue al jugador de cerca y el suelo ya oculta lo que queda debajo.
  const room=item=>item?.entry?.group?.parent?.isGroup;
  const narrow=item=>room(item)&&window.innerWidth<window.innerHeight*.65;
  const fit=item=>item?.prop?.bits?.fit||0;
  const turned=item=>{item.pose.ry-=PI*2};
  // Lleva un objeto pegado a una parte del cuerpo en el momento de dibujar, así no va un fotograma por detrás. dir = de quién copia
  // la orientación (por defecto la cadera: queda derecho aunque el brazo gire); spin = giro propio; mix y free = de suelto a cogido.
  const UPDATE=THREE.Object3D.prototype.updateMatrixWorld;
  function tie(o,host,entry,local=[0,-.1,0],dir=entry.parts.body){
    const v=new Vector3(),q=new Quaternion(),p=new Quaternion();
    o.local=local;o.spin=new Euler();o.mix=1;o.free=new Vector3();
    o.updateMatrixWorld=function(){
      host.localToWorld(v.set(...o.local));entry.group.worldToLocal(v);o.position.lerpVectors(o.free,v,o.mix);
      dir.getWorldQuaternion(q);entry.group.getWorldQuaternion(p).invert();o.quaternion.copy(p.multiply(q)).multiply(q.setFromEuler(o.spin));
      UPDATE.call(o,true);
    };
    return o;
  }
  // Lo que depende de dónde ha quedado el cuerpo: se calcula justo antes de dibujar.
  const late=(o,f)=>{o.updateMatrixWorld=()=>{f();UPDATE.call(o,true)};return o};
  const group=(parent,x=0,y=0,z=0)=>{const g=new Group();g.position.set(x,y,z);parent.add(g);return g};
  // Medidas de la cabeza con su pelo, gorro u orejas, desde su centro: top = lo más alto; seat = altura a la que se apoya algo redondo
  // (el pelo de punta queda dentro); x, z = lo que sobresale a los lados y por delante.
  function measure(head){
    const v=new Vector3(),back=new THREE.Matrix4(),rim=Array(16).fill(.5);let top=.585,x=.64,z=.6;head.updateWorldMatrix(true,true);back.copy(head.matrixWorld).invert();
    head.traverse(m=>{const p=m.geometry?.attributes.position;if(!p||!m.visible)return;for(let i=0;i<p.count;i+=2){v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).applyMatrix4(back);const d=Math.hypot(v.x,v.z);
      if(abs(v.x)<.36&&abs(v.z)<.36)top=max(top,v.y);x=max(x,abs(v.x));z=max(z,abs(v.z));if(d>.3&&d<.44&&v.y>0){const k=floor((Math.atan2(v.z,v.x)/(PI*2)+1)%1*16);rim[k]=max(rim[k],v.y)}}});
    rim.sort((a,b)=>a-b);return {top:min(1.15,top),seat:min(1.1,rim[8]),x,z};
  }
  // Silueta plana con grosor, centrada en z.
  const plate=(points,depth=.08,bevel=.015)=>{const shape=points instanceof Shape?points:new Shape(points.map(([x,y])=>new THREE.Vector2(x,y))),g=new ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,curveSegments:10});g.translate(0,0,-depth/2);return g};
  const BOLT=[[.03,.2],[-.11,-.03],[-.01,-.03],[-.05,-.2],[.11,.04],[.01,.04],[.07,.2]],bolt=(k=1,depth=.05)=>plate(BOLT.map(([x,y])=>[x*k,y*k]),depth,.012);
  const star=(r,depth=.05)=>plate(Array.from({length:10},(_,i)=>{const a=PI/2+i*PI/5,k=i%2?r*.5:r;return [cos(a)*k,sin(a)*k]}),depth,.012);
  // Rayo quebrado de un punto a otro: cinta amarilla con su contorno. Se ve igual por delante que por detrás (en el Salón, la cámara va detrás).
  function zigzag(parent,[x0,y0],[x1,y1],seed,width=.05){
    const r=rand(seed),n=6,L=Math.hypot(x1-x0,y1-y0),nx=-(y1-y0)/L,ny=(x1-x0)/L,mid=Array.from({length:n+1},(_,i)=>{const k=i/n,o=i&&i<n?(i%2?1:-1)*(.05+r()*.08):0;return [x0+(x1-x0)*k+nx*o,y0+(y1-y0)*k+ny*o]}),g=group(parent);
    for(const [w,color,depth] of [[width+.035,INK,.02],[width,GOLD,.06],[width*.4,'#fffbe0',.1]]){const side=k=>mid.map(([x,y],i)=>{const e=i&&i<n?1:.35;return [x+nx*w*k*e,y+ny*w*k*e]});add(g,plate([...side(.6),...side(-.6).reverse()],depth,0),flat(color)).castShadow=false}
    return g;
  }
  // Trocitos que salen disparados: cada uno con su velocidad y su giro. fly los coloca a los x segundos.
  function bits(parent,n,seed,make,speed){const r=rand(seed);return Array.from({length:n},(_,i)=>{const o=group(parent);make(o,i,r);o.v=speed(r,i);o.w=[r()*9-4,r()*9-4,r()*9-4];return o})}
  function fly(list,x,life,g=4){for(const o of list){const on=x>0&&x<life;o.visible=on;if(!on)continue;o.position.set(o.v[0]*x,o.v[1]*x-g*x*x/2,o.v[2]*x);o.rotation.set(o.w[0]*x,o.w[1]*x,o.w[2]*x);o.scale.setScalar(max(.02,1-seg(x,life*.6,life)))}}
  const stick=(parent,r,l,color,at,turn=[],line=.1)=>add(parent,new CylinderGeometry(r,r,l,12),typeof color==='string'?mat(color):color,at,[],turn,line);
  // Sostener algo al lado de la cara con un brazo (a o b).
  const beside=(p,k)=>({[p+'O']:1.25*k,[p+'I']:.75*k,[p+'E']:.2*k});

  const clips={
    // ---- Chascos
    // Nube propia: una nube lo busca, le llueve solo a él, se aparta… y la nube le sigue.
    'nube-propia':clip(3.9,2.05,(s,t,item)=>{
      const rain=win(s,.95,3.4,.2),dodge=glide(s,2.3,2.6)*(1-glide(s,3.3,3.75)),palm=win(s,1.05,2.3,.25),wet=win(s,1.3,3.5,.4);
      use(item,b=>{const x=-1*(1-glide(s,.25,.95))+.3*glide(s,2.65,2.95);show(b.cloud,pop(s,.05,3.5));b.cloud.position.set(x+sin(t*2)*.02,b.y+sin(t*3)*.025,.05);
        b.drops.forEach((d,i)=>{const p=(t*1.7+i*.618)%1;d.visible=rain>.3;d.position.set(x+d.home[0],b.y-.2-p*(b.y-.3),d.home[1])});b.pool.visible=wet>.02;b.pool.scale.set(.85*wet+.01,1,.5*wet+.01);b.pool.position.x=x*.5});
      return {zm:fit(item)*win(s,.05,3.8,.3),px:.2*dodge,rz:-.07*arc(s,2.25,2.75),hx:-.2*win(s,.5,1.4,.2)+.2*wet,hz:.14*palm-.12*dodge,hy:-.3*win(s,.3,1,.2),eyeY:1.1*win(s,.4,1.4),sx:.12*wet,py:-.07*wet,
        bO:.75*palm,bE:-.9*palm,bI:.7*palm,bS:-.3*palm,aO:-.15*wet,aE:-.5*wet,aI:-.5*wet,...{bY:.05*wet,aY:.05*wet},lid:.5*win(s,1.5,3.5,.2),frown:s>.6&&s<3.8?1:0,wide:.6*win(s,.4,1.2),celGotas:rain};
    },(g,parts)=>{
      const Y=max(2.78,1.8+measure(parts.head).top+.18),cloud=group(g),grey=mat('#8c9db8'),pale=mat('#b4c2d6'),drop=mat('#3fa9f5'),shape=lathe([[0,-.07],[.035,-.055],[.045,-.02],[.03,.03],[.008,.08],[0,.085]],10);
      for(const [x,y,z,r,m] of [[-.42,-.02,0,.21,grey],[.42,-.02,0,.22,grey],[-.16,.1,0,.27,pale],[.18,.08,.02,.25,pale],[0,-.06,.1,.24,grey]])add(cloud,sphere(r,20,14),m,[x,y,z],[1.1,.85,.9],[],.07);
      const drops=[[-.5,.55],[.45,.62],[-.78,.1],[.78,.15],[.05,.78],[-.25,.72],[.68,-.35],[-.7,-.3],[.28,.75],[-.62,.4],[.62,.45]].map(home=>{const d=add(g,shape,drop,[],[1.15,1.25,1.15],[],.12);d.home=home;return d});
      return {cloud,drops,y:Y,fit:min(0,3.22/(Y+.32)-1),pool:add(g,new CylinderGeometry(1,1,.012,30),flat('#6fc0f7',.75),[0,.012,.1])};
    }),
    // Bandera blanca: se rinde con mucha pena y la bandera remendada.
    bandera:clip(3.3,1.45,(s,t,item)=>{
      const k=win(s,.2,2.95,.3),w=sin(s*5.6)*win(s,.55,2.4,.25),fall=glide(s,2.2,2.7)*(1-glide(s,2.85,3.2));
      use(item,b=>{show(b.flag,pop(s,.18,2.95));b.flag.spin.set(0,0,-w*.3-.2-.35*fall);const p=b.cloth.geometry.attributes.position,q=b.rest;for(let i=0;i<p.count;i++){const x=q[i*3]+1;p.setZ(i,q[i*3+2]+sin(x*2.6-t*9)*1.6*x)}p.needsUpdate=true});
      return {bS:-.3*k,bO:(1.4-.5*fall)*k+w*.35,bI:.35*k,bE:.2*k,aO:.7*k,aI:1*k,aE:-.5*k,sz:-w*.09,px:w*.05,rz:-w*.03,hz:.16*k,hx:(.1+.2*fall)*k,hy:-.12*k,sx:.06*k,py:-.05*k-.03*abs(w),lid:.45*k,frown:s<3.1?1:0};
    },(g,parts,entry)=>{
      const flag=tie(group(g),parts.arms[1].hand,entry),cloth=add(flag,box(6),mat(null,paint((c,S)=>{c.fillStyle='#fffdf7';c.fillRect(0,0,S,S);c.strokeStyle='#635c59';c.lineWidth=S*.032;c.strokeRect(S*.02,S*.24,S*.96,S*.52);c.fillStyle='#f7b2a5';c.save();for(const x of [.12,.62]){c.save();c.translate(S*x,S*.56);c.rotate(.25);c.fillRect(-S*.045,-S*.08,S*.09,S*.16);c.strokeStyle='#b3472e';c.lineWidth=S*.012;c.setLineDash([S*.02,S*.014]);c.strokeRect(-S*.045,-S*.08,S*.09,S*.16);c.restore()}c.restore()},128)),[-.38,.67,0],[.36,.26,.025],[],.105);
      stick(flag,.028,1.05,'#a8713f',[0,.38,0]);add(flag,sphere(.05,12,10),mat(GOLD),[0,.93,0],[],[],.12);cloth.scale.x=-.36;cloth.material.side=THREE.DoubleSide;
      return {flag,cloth,rest:cloth.geometry.attributes.position.array.slice()};
    }),
    // Helado: va a dar el primer lametón y la bola se cae al suelo.
    helado:clip(4,1.72,(s,t,item)=>{
      const k=win(s,.1,3.55,.3),near=win(s,.75,1.45,.25),sad=win(s,2,3.75,.35),f=seg(s,1.35,1.85),shock=win(s,1.35,2.2,.1);
      use(item,b=>{show(b.cone,pop(s,.08,3.6));b.cone.spin.set(.1,0,.22*near+.35*shock+.5*sad);b.ball.visible=s>.1&&s<3.7;b.ball.mix=1-glide(s,1.35,1.5);const e=1-glide(s,3.45,3.7),flat=glide(s,1.8,1.88),k=max(.02,pop(s,.08,9));b.ball.free.set(.86+.2*f,1.42*(1-f*f)+.08*f*f+.14*sin(f*PI),.42-.56*f);b.ball.scale.set((1+.6*flat)*e*k+.01,(1-.55*flat)*e*k+.01,(1+.4*flat)*e*k+.01)});
      return {bO:(.7-.2*sad)*k,bS:(-.75+.25*sad)*k,bE:(-.75+.3*sad)*k,bI:.45*k,aO:.12*k+.6*shock,aE:-.6*k,aI:-.2*k,hy:.42*near+.3*sad,hz:-.12*near+.08*sad,hx:.02*near+.32*sad-.2*shock,sx:.06*near+.1*sad-.1*shock,sy:.12*k,py:-.05*sad,air:.06*arc(s,1.38,1.62),
        eye:.8*(near+sad),eyeY:-1.2*max(shock,sad),open:near>.5||shock>.5?.8:0,wide:shock,lid:.35*sad,frown:s>1.4&&s<3.9?1:0,celGolpe:puffed(s,1.83)};
    },(g,parts,entry)=>{
      const cone=tie(group(g),parts.arms[1].hand,entry,[0,-.1,.03]),waffle=mat(null,paint((c,S)=>{c.fillStyle='#e9a850';c.fillRect(0,0,S,S);c.strokeStyle='#b87429';c.lineWidth=S*.03;for(let i=-8;i<16;i++){c.beginPath();c.moveTo(i*S/8,0);c.lineTo(i*S/8+S/2,S);c.moveTo(i*S/8+S/2,0);c.lineTo(i*S/8,S);c.stroke()}},128));
      add(cone,new ConeGeometry(.16,.42,18),waffle,[0,.04,0],[],[PI,0,0],.07);add(cone,ring(.15,.03),mat('#d08c3a'),[0,.24,0],[],[PI/2,0,0],.05);
      const ball=tie(group(g),cone,entry,[0,.36,0]),pink=mat('#ff8fb0');add(ball,sphere(.2,22,16),pink,[],[],[],.06);for(let i=0;i<7;i++){const a=i*.9;add(ball,sphere(.06,10,8),pink,[cos(a)*.17,-.1,sin(a)*.17],[],[],.1)}
      COLORS.forEach((c,i)=>add(ball,capsule(.014,.045),mat(c),[cos(i*1.25+.4)*.13,.13,sin(i*1.25+.4)*.13],[],[i,0,i*2]));add(ball,sphere(.06,12,10),mat('#d8303f'),[0,.22,0],[],[],.12);
      return {cone,ball};
    }),
    // La caja: le cae encima, se queda dentro mirando a los lados y sale como si nada.
    caja:clip(4.2,2.05,(s,t,item)=>{
      const down=glide(s,.62,.72)*(1-glide(s,3.3,3.5)),land=.72,look=win(s,1.15,2.9,.12),peek=arc(s,2.35,2.95),up=win(s,3.05,3.95,.2);
      use(item,b=>{const drop=seg(s,.42,.72)**2,off=glide(s,3.2,3.6);const wide=min(1,.3*pop(s,.05,9)+.7*glide(s,.25,.42))*(1-glide(s,3.6,3.78));b.box.visible=wide>.02;b.box.scale.set(max(.02,wide),max(.02,s<.42?.13:.13+.87*drop-.85*off),max(.02,wide));b.box.position.y=(1-drop)*2.72+(s>land?thump(s,land,15,7)*.12:0)+.16*peek+2.4*off;b.box.rotation.z=sin(s*26)*.02*win(s,1.7,2.1)+spring(s,land,18,6)*.05;b.box.rotation.y=.12*sin(s*2.4)*look;
        b.eyes.forEach(e=>{e.position.x=e.home+.045*Math.sign(sin(s*4.6))*look;e.parent.scale.y=(s%1.1)<.1&&look>.5?.12:1})});
      return {hx:-.28*win(s,.1,.6,.12)+.1*down,wide:win(s,.2,.7,.1)+win(s,3.3,3.8,.1),eyeY:1.2*win(s,.1,.6,.1),zm:-.22*down,sq:.14*win(s,.66,1.2,.08)-.08*arc(s,3.3,3.7),aO:-.22*down+1.9*up,bO:-.22*down+1.9*up,aE:-.3*down+.2*up,bE:-.3*down+.2*up,py:-.05*down,
        open:s>.3&&s<.75?.8:0,frown:s>.3&&s<4?1:0,hy:.25*sin(s*13)*win(s,3.5,4.1,.15),dust:s>land&&s<land+.5?(s-land)/.5:0};
    },(g,parts)=>{
      const head=measure(parts.head),h=min(3.1,1.8+head.top+.1),b=group(g),card=mat(null,paint((c,S)=>{c.fillStyle='#d9a464';c.fillRect(0,0,S,S);c.fillStyle='rgba(120,74,28,.16)';for(let i=0;i<S;i+=S/22)c.fillRect(i,0,S/60,S)},128)),dark=mat('#a8733a'),tape=mat('#f0dcae'),w=min(1.2,max(.86,head.x+.06)),z=min(1.15,max(.8,head.z+.06));
      // Cinco caras: por abajo queda abierta y se ven los pies.
      const wall=(at,size)=>add(b,new THREE.BoxGeometry(...size),card,at,[],[],.018);wall([0,h/2+.18,z],[w*2,h-.18,.05]);wall([0,h/2+.18,-z],[w*2,h-.18,.05]);wall([-w,h/2+.18,0],[.05,h-.18,z*2]);wall([w,h/2+.18,0],[.05,h-.18,z*2]);wall([0,h+.09,0],[w*2,.05,z*2]);
      add(b,new THREE.BoxGeometry(.24,.02,z*2+.08),tape,[0,h+.125,0]);add(b,new THREE.BoxGeometry(.24,.34,.02),tape,[0,h-.07,z+.036]);
      // Dos agujeros por los que mira.
      const eyes=[-.27,.27].map(x=>{const hole=group(b,x,h*.64,z+.03);add(hole,new CylinderGeometry(.18,.18,.02,26),mat(INK),[],[],[PI/2,0,0]);add(hole,new CylinderGeometry(.135,.135,.02,24),flat('#ffffff'),[0,0,.012],[],[PI/2,0,0]);const e=add(hole,new CylinderGeometry(.07,.07,.02,18),flat(INK),[0,-.01,.024],[],[PI/2,0,0]);e.home=0;return e});
      // Flechas de «este lado hacia arriba»… que apuntan hacia abajo.
      const arrow=plate([[-.05,.2],[.05,.2],[.05,0],[.13,0],[0,-.17],[-.13,0],[-.05,0]],.01,0);for(const x of [-.2,.2])add(b,arrow,dark,[x,h*.64-.62,z+.035]);
      return {box:b,eyes,h};
    }),
    // Bloque de hielo: se queda helado. Tirita dentro del bloque y lo revienta al desperezarse.
    hielo:clip(4,1.75,(s,t,item)=>{
      const ice=glide(s,.35,1.05),brk=2.75,frozen=win(s,.9,brk+.04,.1),shiver=win(s,.05,brk,.3),after=win(s,brk,3.8,.12),w=sin(t*47);
      use(item,b=>{b.block.visible=s>.35&&s<brk;b.block.scale.set(.88+.12*ice,max(.03,ice+.04*spring(s,1.05,18,6)),.88+.12*ice);b.block.position.x=sin(t*60)*.014*(win(s,1.4,1.8,.1)+win(s,2.2,brk,.1)*1.6);b.cracks.visible=s>2.15;fly(b.shards,s-brk,.95,5)});
      return {zm:narrow(item)?-.24*win(s,.05,3.85,.3):0,px:w*.018*shiver*(1-frozen*.6),aS:-.35*frozen,bS:-.35*frozen,aE:-1.35*shiver*(1-glide(s,2.6,2.75)),bE:-1.35*shiver*(1-glide(s,2.6,2.75)),aI:-.95*shiver*(1-after),bI:-.95*shiver*(1-after),aO:1.6*after*(1-glide(s,3.1,3.7)),bO:1.6*after*(1-glide(s,3.1,3.7)),aY:.06*shiver,bY:.06*shiver,
        hz:w*.03*shiver+sin(s*30)*.14*win(s,2.95,3.6,.12),sx:.05*frozen,py:-.05*frozen,air:.14*arc(s,brk,3.05),eye:1.2*sin(s*5)*win(s,1.2,2.3,.1),wide:frozen,open:s>brk&&s<3.05?.9:0,frown:s>.3&&s<3.8?1:0,lid:.6*win(s,3.1,3.75,.15),celFrio:win(s,.2,3.9,.3)};
    },(g,parts)=>{
      const head=measure(parts.head),h=min(3,1.8+head.top+.1),b=group(g),glass=flat('#8fd8fb',.32),edge=flat('#e8fbff'),w=min(1.12,max(.95,head.x+.08)),z=min(1.05,max(.82,head.z+.08));glass.depthWrite=false;
      add(b,new THREE.BoxGeometry(w*2,h,z*2),glass,[0,h/2+.01,0]).castShadow=false;
      const beam=(l,at,turn)=>add(b,capsule(.035,l),edge,at,[],turn,.0).castShadow=false;
      for(const x of [-w,w])for(const q of [-z,z])beam(h,[x,h/2+.01,q]);for(const y of [.035,h])for(const q of [-z,z])beam(w*2,[0,y,q],[0,0,PI/2]);for(const y of [.035,h])for(const x of [-w,w])beam(z*2,[x,y,0],[PI/2,0,0]);
      // Brillos en diagonal, nieve encima y carámbanos.
      for(const [x,y,l] of [[-.68,h-.4,.42],[-.52,h-.5,.24],[.68,.55,.36]])add(b,capsule(.03,l),flat('#ffffff',.9),[x,y,z+.03],[],[0,0,-.6]).castShadow=false;
      const snow=mat('#ffffff');for(const [x,q,r] of [[-.7,.6,.17],[-.35,.68,.14],[.1,.66,.18],[.55,.62,.15],[.82,.5,.13]])add(b,sphere(r,14,10),snow,[x,h+.02,q*z/.82],[1.3,.6,1],[],.06);
      for(const [x,l] of [[-.8,.3],[-.55,.2],[.35,.24],[.76,.34]])add(b,new ConeGeometry(.055,l,10),mat('#c9f0ff'),[x,h-l/2,z+.06],[],[PI,0,0],.1);
      const cracks=group(b);for(const [x,y,a] of [[.3,h*.42,.5],[-.35,h*.3,-.7],[.55,h*.62,-.2],[.12,h*.25,1.2]])add(cracks,bolt(1.5,.012),edge,[x,y,z+.03],[],[0,0,a]).castShadow=false;
      const chunk=mat('#a8e4ff'),geo=new THREE.OctahedronGeometry(.13),shards=bits(g,16,71,(o,i,r)=>{const m=add(o,geo,chunk,[0,0,0],[1,.7+r(),.8],[],.09);o.home=1},(r,i)=>{const a=i/16*PI*2;return [cos(a)*(.45+r()*.4),1+r()*1.2,sin(a)*.8+.4]});
      for(const o of shards)o.children[0].position.set(o.v[0]*.8,.5+(o.v[1]-1)*1.1,o.v[2]*.5);
      return {block:b,cracks,shards};
    }),
    // Tierra, trágame: se abre un hoyo, se hunde despacio, asoma los ojos a ver si ya pasó y sale de un salto.
    hoyo:clip(4.8,2.42,(s,t,item)=>{
      const sink=glide(s,.75,1.7),out=glide(s,3.5,3.8),peek=glide(s,1.85,2.15)*(1-glide(s,3.2,3.4)),low=win(s,.8,3.85,.25),w=sin(s*13)*win(s,.75,1.75,.2),look=win(s,2.1,3.25,.12);
      use(item,b=>{const k=pop(s,.12,4.4);b.hole.visible=k>.02;b.hole.scale.set(max(.02,k),1,max(.02,k));b.mask.visible=k>.5&&!room(item)});
      return {air:-2.75*sink*(1-out)+1.42*peek+.42*arc(s,3.58,4.15),sq:.12*spring(s,4.15,16,7),py:-.05*win(s,.35,.8,.12)-.05*arc(s,4.22,4.5),aO:1.95*win(s,.8,2,.25)+1.5*win(s,3.6,4.3,.12)-.1*look,bO:1.95*win(s,.8,2,.25)+1.5*win(s,3.6,4.3,.12)-.1*look,aI:w*.35,bI:-w*.35,rz:w*.05,hz:w*.08,
        hx:.35*win(s,.2,.8,.15)-.12*win(s,.9,1.7,.2),eyeY:-1.3*win(s,.2,.85,.1),hy:.5*sin(s*3.9)*look,eye:1.4*max(-1,min(1,sin(s*3.9)*3))*look,wide:max(win(s,.2,1.8,.12),look),open:s>.75&&s<1.7?.8:0,frown:s>.15&&s<4.6?1:0,celTierra:puffed(s,3.6)};
    },g=>{
      const hole=group(g),earth=mat('#9a6237'),r=rand(5);add(hole,new CylinderGeometry(1,1,.02,40),flat('#17120f'),[0,.012,-.04],[1.12,1,.58]).castShadow=false;
      add(hole,new CylinderGeometry(.8,.8,.02,36),flat('#050403'),[0,.016,-.02],[1.12,1,.55]).castShadow=false;
      for(let i=0;i<22;i++){const a=i/22*PI*2,k=.09+r()*.055;add(hole,sphere(k,10,8),earth,[cos(a)*1.14,.02,-.04+sin(a)*.6],[1.25,.62+r()*.3,1],[0,a,0],.09)}
      // Tapa lo que queda bajo tierra: escribe profundidad y no color.
      const mask=add(g,new THREE.PlaneGeometry(5,4),new THREE.MeshBasicMaterial({colorWrite:false,side:THREE.DoubleSide}),[0,-2.0,.56]);mask.renderOrder=-10;mask.castShadow=false;
      return {hole,mask};
    }),
    // ---- Indiferentes
    // Yoyó: ni mira. Tres subidas y una vuelta entera por fuera.
    yoyo:clip(3.8,1.86,(s,t,item)=>{
      const k=win(s,.1,3.6,.3),loop=glide(s,2.1,2.95),pull=max(0,sin(s*PI*1.55-.3)),spinning=s>2.05&&s<3.02;
      use(item,b=>{const l=(spinning?.5:.1+.62*abs(sin((s-.35)*PI*1.18)))*win(s,.3,3.45,.12)+.06,a=loop*PI*2*(spinning||s<2?1:0);show(b.toy,pop(s,.08,3.5));b.toy.spin.set(-.1,0,a);b.string.scale.y=l;b.string.position.y=-l/2;b.disc.position.y=-l-.12;b.disc.rotation.z=-s*22;});
      return {bO:.72*k,bS:-.62*k,bE:(-.75-.22*pull)*k,bI:.45*k,bY:.03*pull*k,aO:.55*k,aI:(item?.entry?.fem?-1.95:-1.75)*k,aS:.3*k,hy:-.36*k,hx:-.05*k+.1*arc(s,2,3),hz:.1*k,sz:-.05*k,px:-.03*k,sy:.1*sin(s*3)*k,eye:(-1+1.9*win(s,2,3,.15))*k,lid:.42*k,py:-.025*pull*k,fa:max(0,sin(s*9.7))*.35*k,frown:0};
    },(g,parts,entry)=>{
      const toy=tie(group(g),parts.arms[1].hand,entry,[0,-.12,.17],entry.group),string=add(toy,new CylinderGeometry(.014,.014,1,8),flat(INK)),disc=group(toy);
      for(const [z,c] of [[.055,'#ff4d5e'],[-.055,'#c92f43']])add(disc,new CylinderGeometry(.18,.15,.08,28),mat(c),[0,0,z],[],[PI/2*(z>0?1:-1),0,0],.07);
      add(disc,ring(.115,.022),mat(GOLD),[0,0,.1]);add(disc,star(.085,.03),mat(PAPER),[0,0,.105]);add(toy,ring(.045,.016),flat(INK),[0,.01,0],[],[PI/2,0,0]);
      return {toy,string,disc};
    }),
    // Despertador: suena, lo mira, lo sacude y se encoge de hombros.
    despertador:clip(3.6,1.05,(s,t,item)=>{
      const k=win(s,.1,3.4,.28),ringing=win(s,.7,1.6,.1),shake=win(s,1.75,2.35,.12),shrug=win(s,2.45,3.3,.2),w=sin(s*30);
      use(item,b=>{show(b.clock,pop(s,.08,3.3));b.clock.spin.set(0,.12,sin(t*70)*.09*ringing+w*.28*shake-.1);b.hammer.rotation.z=sin(t*80)*.35*ringing;b.long.rotation.z=-s*3.2});
      return {bO:1.2*k+.12*w*shake,bI:.6*k,bE:.15*k,bS:-.15*k,aO:.2*k+.35*shrug,aE:-.5*k-.55*shrug,aI:-.5*k+.95*shrug,aY:.09*shrug,bY:.05*shrug,px:-.04*ringing+sin(t*55)*.006*ringing,hy:.42*win(s,.4,2.4,.2)-.3*shrug,hz:-.12*win(s,.5,2.3,.2)+.2*shrug,hx:.03*k,sz:.06*win(s,.7,1.6,.15),fa:max(0,sin(s*19))*.4*win(s,.5,2.3),
        eye:1.3*win(s,.35,2.4,.12)-.6*shrug,lid:.4*k*(1-ringing),frown:s>1.5&&s<3.4?1:0,celOndas:ringing};
    },(g,parts,entry)=>{
      const clock=tie(group(g),parts.arms[1].hand,entry,[0,-.13,.05]),teal=mat('#18b7a4'),brass=metal('#f6f6f6','or'),face=paint((c,S)=>{c.fillStyle=PAPER;c.fillRect(0,0,S,S);c.fillStyle=INK;for(let i=0;i<12;i++){c.save();c.translate(S/2,S/2);c.rotate(i*PI/6);c.fillRect(-S*.022,-S*.43,S*.044,i%3?S*.06:S*.12);c.restore()}},128);
      const y=.26;add(clock,new CylinderGeometry(.27,.27,.16,32),teal,[0,y,0],[],[PI/2,0,0],.05);add(clock,new THREE.CircleGeometry(.215,30),flat('#ffffff'),[0,y,.084]).material.map=face;add(clock,ring(.225,.026),brass,[0,y,.083]);
      const hand=(l,w,c)=>{const h=group(clock,0,y,.092);add(h,box(5),flat(c),[0,l/2-.01,0],[w,l/2,.006]);return h},long=hand(.17,.014,INK),short=hand(.11,.018,'#ff4d5e');short.rotation.z=.9;
      for(const x of [-1,1]){add(clock,shell2(.12),brass,[x*.16,y+.27,0],[1,.85,1],[0,0,-x*.5],.08);add(clock,capsule(.03,.08),teal,[x*.16,y-.27,0],[],[0,0,x*.5],.12)}
      const hammer=group(clock,0,y+.26,0);stick(hammer,.016,.1,INK,[0,.05,0]);add(hammer,sphere(.042,12,8),brass,[0,.12,0],[],[],.12);add(clock,ring(.1,.018,PI),brass,[0,y+.36,0],[],[],.1);
      return {clock,long,hammer};
    }),
    // Café: sopla, da un sorbo mirando de reojo y sigue con su vida.
    cafe:clip(3.8,.98,(s,t,item)=>{
      const k=win(s,.1,3.6,.3),up=win(s,1.35,2.45,.28),blow=win(s,.65,1.3,.15),ah=win(s,2.55,3.35,.2);
      use(item,b=>{show(b.mug,pop(s,.08,3.45));b.mug.local[1]=-.07-.2*up;b.mug.spin.set(-.42*up,-.25*(1-up),.1*up)});
      return {bS:(-.95-.42*up)*k,bE:(-.62-.35*up)*k,bO:(.3-.4*up)*k,bI:(.3-.72*up)*k,bY:.05*up,aO:.55*k,aI:(item?.entry?.fem?-1.95:-1.75)*k,aS:.3*k,hx:.12*blow-.1*up-.12*ah,hy:.05*k+.22*up,hz:.05*k,sx:-.05*up-.07*ah,sz:-.04*k,sy:-.12*up,eye:-1.3*win(s,1.5,2.4,.12),lid:.42*k+.58*win(s,2.6,3.1,.12),open:blow>.5?.34:0,py:.02*ah,aY:.04*ah,celVapor:win(s,.3,3.5,.3)*(1-up)};
    },(g,parts,entry)=>{
      const mug=tie(group(g),parts.arms[1].hand,entry,[-.05,-.07,.2]),white=mat('#fffdf7'),blue=mat('#2f6fe0');
      add(mug,lathe([[0,-.15],[.13,-.15],[.155,-.13],[.165,.15],[.15,.165],[.14,.15],[.135,.1],[0,.1]],28),white,[0,.07,0],[],[],.06);add(mug,new CylinderGeometry(.17,.167,.08,28,1,true),blue,[0,.04,0]);add(mug,new THREE.CircleGeometry(.138,24),flat('#6b3d1e'),[0,.185,0],[],[-PI/2,0,0]);
      add(mug,ring(.085,.028),white,[.19,.07,0],[1,1.1,1],[],.12);add(mug,bolt(.42,.02),mat(GOLD),[0,.075,.168],[],[],.12);
      return {mug,glint:mug};
    }),
    // ---- Alegrías
    // Cañón de confeti: tira del cordel, retrocede y le llueve encima.
    confeti:clip(3.1,1.34,(s,t,item)=>{
      const k=win(s,.1,2.85,.25),boom=.95,ready=win(s,.35,boom,.2),jolt=s>boom?Math.exp(-(s-boom)*6):0,party=win(s,1.3,2.85,.2),hop=abs(sin((s-1.3)*PI*2.1))*party;
      use(item,b=>{show(b.gun,pop(s,.08,2.7));b.gun.spin.set(.12,0,.32+.25*jolt);b.gun.local[1]=-.1+.12*jolt;fly(b.paper,s-boom,1.75,2.5)});
      return {...{bO:(1.2+.6*party)*k,bI:.65*k,bE:.15*k},aS:-.95*ready,aE:-.7*ready,aI:-.75*ready,aO:-.05*ready+1.35*jolt*.6+1.9*party,py:-.1*ready-.05*jolt+(party?-.03*(1-hop):0),sq:.12*jolt,air:.13*hop,px:-.1*jolt,rz:.08*jolt,sz:-.08*ready+.1*jolt,sx:.08*ready-.12*jolt,hx:.08*ready-.18*party,hy:.25*ready,hz:-.1*ready+.1*sin(s*9)*party,
        lid:ready>.6?1:0,wide:.5*party,open:s>boom&&s<2.7?.9:0,celEstallido:puffed(s,boom,.45),celConfeti:win(s,1.1,2.95,.25)};
    },(g,parts,entry)=>{
      const gun=tie(group(g),parts.arms[1].hand,entry,[0,-.1,.04]),tube=mat(null,paint((c,S)=>{for(let i=0;i<8;i++){c.fillStyle=i%2?'#ffc93c':'#7a3ff0';c.beginPath();c.moveTo(i*S/8,0);c.lineTo((i+1)*S/8,0);c.lineTo((i+2)*S/8,S);c.lineTo((i+1)*S/8,S);c.fill()}c.fillStyle='#7a3ff0';c.beginPath();c.moveTo(0,0);c.lineTo(S/8,S);c.lineTo(0,S);c.fill()},128));
      add(gun,new CylinderGeometry(.2,.09,.5,24),tube,[0,.2,0],[],[],.06);add(gun,ring(.195,.03),mat(GOLD),[0,.45,0],[],[PI/2,0,0],.06);add(gun,new THREE.CircleGeometry(.18,24),flat(INK),[0,.455,0],[],[-PI/2,0,0]);add(gun,sphere(.085,14,10),mat('#ff6548'),[0,-.06,0],[],[],.08);stick(gun,.012,.16,INK,[0,-.18,0],[],0);
      // Papelillos y serpentinas de verdad, para donde no hay adornos.
      const inks=COLORS.map(c=>{const m=flat(c);m.side=THREE.DoubleSide;return m}),leaf=new THREE.PlaneGeometry(.1,.065),curl=ring(.055,.014,PI*1.6),from=group(g,.72,1.95,.3);
      const paper=bits(from,34,17,(o,i)=>add(o,i%5?leaf:curl,inks[i%5]).castShadow=false,r=>[-1.05+r()*1.35,.9+r()*1.25,r()*.9-.1]);
      return {gun,paper,glint:gun};
    }),
    // Globo: lo hincha a golpes de brazo, el globo se lo lleva por los aires y revienta.
    globo:clip(4,2.05,(s,t,item)=>{
      const k=win(s,.1,3.1,.25),fill=(glide(s,.25,.45)+glide(s,.6,.8)+glide(s,.95,1.15))/3,lift=glide(s,1.2,1.85)*(1-seg(s,2.95,3.2)**2),pump=arc(s,.2,.5)+arc(s,.55,.85)+arc(s,.9,1.2),w=sin(s*5.2),up=win(s,1.3,3.1,.2),land=3.2,yes=win(s,3.2,3.9,.18);
      use(item,b=>{const live=s>.05&&s<2.95;b.all.visible=live;b.ball.scale.setScalar(max(.02,(.22+.62*fill)*min(1,s*8)*(1+.1*pump)));b.all.spin.set(0,0,-.1*w*up-.2);fly(b.scraps,s-2.95,.6,3)});
      return {bO:1.85*k+.4*yes,bI:.15*k,bE:.25*k,aS:-1*pump,aE:-.9*pump+.1*up,aO:(.7+.35*w)*up+1.6*yes,aI:.3*yes,air:.33*lift+.03*w*lift+.09*arc(s,3.35,3.8),px:-.06*lift+.05*w*up,rz:-.09*w*up,la:.55*max(0,w)*up,lb:.55*max(0,-w)*up,oa:.12*up,ob:.12*up,sq:.16*(s>land?Math.exp(-(s-land)*8)*cos((s-land)*16):0)-.06*arc(s,1.2,1.7),py:-.05*pump-.06*arc(s,3.18,3.4),
        hx:-.16*up-.12*yes+.08*pump,hz:-.12*up*w,hy:.2*up,wide:.7*win(s,1.25,2.2)+win(s,2.92,3.25,.06),open:(s>1.3&&s<3.2)||yes>.5?.8:0,celGolpe:0,celPum:puffed(s,2.95,.35)};
    },(g,parts,entry)=>{
      const all=tie(group(g),parts.arms[1].hand,entry,[0,-.1,.02]),red=mat('#ff3f5a'),ball=group(all,0,.2,0);stick(all,.014,.24,INK,[0,.09,0],[],0);
      add(ball,lathe([[0,0],[.06,.02],[.2,.15],[.32,.34],[.36,.54],[.3,.75],[.16,.88],[0,.92]].map(([r,y])=>[r,y-.46]),28),red,[0,.48,0],[],[],.045);add(ball,new ConeGeometry(.06,.08,12),red,[0,.01,0],[],[],.12);add(ball,capsule(.035,.12),flat('#ffffff',.85),[-.17,.72,.24],[],[.3,0,-.5]);add(ball,star(.13,.02),mat(GOLD),[.02,.5,.36],[],[],.09);
      const from=group(g,.85,2.6,.1),scrap=new THREE.TetrahedronGeometry(.09);return {all,ball,glint:from,scraps:bits(from,9,33,o=>add(o,scrap,red,[],[1,.35,1],[],.12),(r,i)=>[cos(i*.7)*1.1*.7,sin(i*.7)*1.1+.5,r()-.3])};
    }),
    // Girasol: riega el montoncito y el girasol pega un estirón.
    girasol:clip(4.4,3.25,(s,t,item)=>{
      const pour=win(s,.15,1.75,.3),up=glide(s,1.75,2.15),jump=arc(s,1.8,2.25),joy=win(s,2.4,4.15,.25),w=sin(s*6.2),tall=.22*glide(s,1,1.25)+.78*up+.07*spring(s,2.1,13,3.5),out=1-glide(s,4.1,4.35);
      use(item,b=>{show(b.can,pop(s,.08,1.8));b.can.spin.set(0,.25,.62*win(s,.5,1.6,.2));b.water.forEach((d,i)=>{const p=(t*2.2+i/5)%1;d.visible=pour>.8&&s>.65&&s<1.55;d.position.set(-1.12-.1*p+i%2*.05,.92*(1-p*p)+.1,.5-.1*p)});
        show(b.mound,pop(s,.1,4.1));b.stem.visible=s>1&&out>.02;b.stem.scale.set(max(.02,min(1,tall*1.6)*out),max(.02,tall*out),max(.02,min(1,tall*1.6)*out));b.plant.rotation.z=-w*.05*joy;b.flower.visible=up>.3&&out>.02;show(b.flower,glide(s,1.95,2.2)*out*(1+.25*spring(s,2.1,14,4)));b.flower.position.y=2.42*tall*out+.05;b.flower.rotation.z=sin(s*3.1)*.25*joy});
      return {aS:-.55*pour,aO:.75*pour+1.45*joy,aE:-.55*pour+.15*joy,aI:.35*pour,bO:.12*pour+1.1*jump+1.95*joy,bE:-.3*pour+.15*joy,bI:.25*w*joy,ry:-.2*pour,hy:-.4*pour-.5*win(s,1.75,2.5,.12),hx:.14*pour-.2*win(s,1.95,2.5,.12)-.1*joy,hz:.1*pour+w*.1*joy,sx:.08*pour-.1*jump,sz:-w*.07*joy,rz:w*.03*joy,px:.12*glide(s,1.8,2.1)*(1-glide(s,3.9,4.3)),air:.13*jump+.11*abs(w)*joy,py:-.04*(1-abs(w))*joy,
        eye:-1.2*win(s,.2,2.4,.15),eyeY:-.9*pour+1.1*win(s,1.95,2.4,.1),wide:win(s,1.75,2.7,.1),open:s>1.8&&s<4?.85:0,celBrillo:win(s,2.15,4.1,.2)};
    },(g,parts,entry)=>{
      const can=tie(group(g),parts.arms[0].hand,entry,[0,-.16,.06]),tin=mat('#3fa9f5'),deep=mat('#2275c4'),X=-1.14,Z=.3;
      add(can,new CylinderGeometry(.15,.18,.3,24),tin,[0,-.12,0],[],[],.06);add(can,ring(.15,.022),deep,[0,.03,0],[],[PI/2,0,0]);add(can,ring(.13,.024,PI),deep,[0,.02,0],[],[],.12);stick(can,.035,.32,tin,[-.25,-.06,0],[0,0,.9]);add(can,new CylinderGeometry(.04,.085,.07,16),deep,[-.385,.05,0],[],[0,0,.9],.1);
      const drop=mat('#7fd0ff'),dg=sphere(.035,8,6),water=Array.from({length:5},()=>add(g,dg,drop,[],[1,1.5,1],[],.15)),plant=group(g,X,0,Z),earth=mat('#8a5a33'),green=mat('#36a852'),mound=group(plant);
      add(mound,sphere(.24,18,12),earth,[0,0,0],[1.2,.5,1],[],.06);for(const [x,z] of [[.2,.14],[-.18,.17]])add(mound,sphere(.06,8,6),earth,[x,.04,z],[],[],.12);
      const stem=group(plant);stick(stem,.045,2.36,green,[0,1.18,0],[],.12);for(const [y,side] of [[.7,1],[1.15,-1],[1.6,1]])add(stem,box(2),green,[side*.17,y+.06,.02],[.17,.035,.085],[0,0,side*.5],.12);
      const flower=group(plant,0,2.42,.06),yellow=mat('#ffc21a'),petal=capsule(.075,.13);for(let i=0;i<13;i++){const a=i/13*PI*2;add(flower,petal,yellow,[cos(a)*.27,sin(a)*.27,i%2*.02],[1,1,.45],[0,0,a-PI/2],.1)}
      add(flower,sphere(.2,22,16),mat('#6b3d1e'),[0,0,.04],[1,1,.45],[],.05);for(let i=0;i<9;i++){const a=i*2.4,r=.045*Math.sqrt(i)*1.1;add(flower,sphere(.018,6,5),mat('#c98a3c'),[cos(a)*r,sin(a)*r,.125])}
      return {can,water,plant,mound,stem,flower,glint:flower};
    }),
    // Martillo de feria: mazazo, la pieza sube por el poste y hace sonar la campana.
    martillo:clip(4.4,1.05,(s,t,item)=>{
      const k=win(s,.1,2.3,.25),raise=glide(s,.45,.95),hit=1.35,swing=seg(s,1.18,hit)**2,joy=win(s,2.3,4.15,.22),hop=abs(sin((s-2.3)*PI*1.65))*joy,jolt=s>hit?Math.exp(-(s-hit)*7):0,ding=2,watch=win(s,1.45,2.35,.12);
      use(item,b=>{show(b.mallet,pop(s,.08,2.1));const on=min(1,pop(s,.05,4));b.tower.visible=on>.02;b.tower.scale.set(max(.02,min(1,on)),max(.02,on),max(.02,min(1,on)));b.pad.position.y=.36-.09*jolt;b.puck.position.y=.55+1.5*(s<hit?0:s<ding?1-(1-seg(s,hit,ding))**2.2:1-seg(s,ding+.35,ding+1)**2);b.bell.rotation.z=s>ding?sin((s-ding)*24)*.4*Math.exp(-(s-ding)*1.8):0;b.lamps.forEach((l,i)=>{l.material=s>hit&&(s>ding?floor(s*9+i)%2:b.puck.position.y>l.home)?b.lit:b.off})});
      return {zm:narrow(item)?-.3*win(s,0,4.25,.25):0,ry:.28*k-.12*raise*(1-swing)*k,bO:(.12+.35*raise*(1-swing))*k+1.75*joy,bS:(-.5-2.15*raise*(1-swing)-.42*swing)*k,bE:.24*k,aS:(-.6-1.1*raise*(1-swing)+.2*swing)*k,aE:-.6*k+.15*joy,aI:-.75*k,aO:2.05*joy,bI:.45*joy,sx:.26*swing*k-.05*joy,sy:(-.06*raise+.24*swing)*k,hx:(.12*raise-.05*swing)*k-.18*watch-.12*joy,hy:.22*k+.35*watch,hz:-.08*watch+.1*sin(s*10)*joy,
        py:-.05*win(s,.3,.6,.12)-.12*swing*k-.03*(joy-hop),sq:.08*jolt,air:.08*arc(s,1,hit)+.17*hop,px:-.17*win(s,.1,4.2,.3),eye:1.1*watch,eyeY:1.2*watch-.6*win(s,.3,1.2),lid:0,wide:watch,frown:s>.45&&s<1.4?1:0,open:(s>1.15&&s<1.4)||(s>ding&&s<4)?.9:0,celGolpe:puffed(s,hit,.4),celOndas:win(s,ding,3.1,.1)};
    },(g,parts,entry)=>{
      const mallet=tie(group(g),parts.arms[1].hand,entry,[0,-.08,.01],parts.arms[1].hand),wood=mat('#a8713f'),red=mat('#f0483e'),gold=metal('#f6f6f6','or'),cream=mat('#fff3d6');
      stick(mallet,.032,.66,wood,[0,-.2,0]);add(mallet,new CylinderGeometry(.15,.15,.32,22),red,[0,-.54,0],[],[PI/2,0,0],.06);for(const z of [-.16,.16])add(mallet,new CylinderGeometry(.165,.165,.06,22),mat(GOLD),[0,-.54,z],[],[PI/2,0,0],.06);
      const tower=group(g),X=1.1;add(tower,box(6),red,[X-.04,.13,.13],[.32,.13,.43],[],.05);add(tower,box(6),cream,[X,1.3,-.02],[.15,1.12,.07],[],.04);
      const pad=group(tower,X-.06,.36,.36);add(pad,new CylinderGeometry(.19,.21,.1,24),mat('#2b3242'),[],[],[],.07);
      const off=mat('#d8c9a4'),lit=flat('#ffb300'),geo=sphere(.036,10,8),lamps=[];for(let i=0;i<7;i++)for(const x of [-.1,.1]){const l=add(tower,geo,off,[X+x,.62+i*.23,.055],[1,1,.6],[],.15);l.home=.6+i*.23;lamps.push(l)}
      const puck=add(tower,box(4),mat('#2f6fe0'),[X,.55,.09],[.07,.08,.05],[],.1),bell=group(tower,X,2.65,.02);add(tower,box(5),red,[X,2.44,-.02],[.2,.08,.09],[],.06);
      add(bell,lathe([[0,-.12],[.17,-.14],[.2,-.13],[.15,-.07],[.12,.05],[.07,.12],[0,.13]],24),gold,[0,.02,.06],[],[],.07);add(bell,sphere(.045,12,8),gold,[0,.17,.06],[],[],.12);add(bell,sphere(.05,12,8),mat(INK),[0,-.13,.06]);
      // El recolector del avatar solo ve los materiales montados en el último fotograma.
      geo.addEventListener('dispose',()=>{for(const m of [off,lit])if(!lamps.some(l=>l.material===m))m.dispose()});
      return {mallet,tower,pad,puck,bell,lamps,off,lit,glint:bell,floor:pad};
    }),
    // Cresta de la ola: monta en la tabla, aguanta el equilibrio y baja con el agua.
    ola:clip(4.6,2.3,(s,t,item)=>{
      const ride=win(s,.55,3.85,.35),w=sin(s*4.1),wob=ride*w,joy=win(s,2.05,3.75,.25),land=4,end=win(s,3.85,4.4,.18);
      use(item,b=>{const k=glide(s,.1,.75)*(1-glide(s,3.55,4.05)),y=.94+.06*w;for(const [o,h] of [[b.back,1.12],[b.front,1]]){o.visible=k>.02;o.scale.set(.4+.6*k,max(.02,k*y*h),1)}b.back.position.x=-.12*(1-k)*3+.04*w;b.front.position.x=.06*sin(s*5+1);show(b.board,pop(s,.2,3.9));b.board.spin.set(.05*w,0,0);b.foam.forEach((f,i)=>{const p=(t*1.3+i*.37)%1;f.visible=k>.6;f.position.set(-1.05+i%5*.55+sin(i*3)*.1,.25+.55*sin(p*PI),.6);f.scale.setScalar(max(.02,sin(p*PI)))})});
      return {ry:-.62*ride,zm:(narrow(item)?-.32:-.14)*ride,air:.62*ride+.05*sin(s*8.2)*ride+.16*arc(s,3.75,4.05),py:-.1*ride-.05*arc(s,.2,.6)-.06*arc(s,4,4.3),rz:.09*wob,sz:-.17*wob,px:.05*wob,sx:.1*ride,aO:(1.05+.4*w)*ride+.55*joy,bO:(1.05-.4*w)*ride+.4*joy+1.3*end,aS:-.15*ride,bS:.15*ride,aE:.2*ride,bE:.15*ride,aI:.45*joy,bI:.2*wob,oa:.17*ride,ob:.17*ride,hy:.45*ride,hz:.13*wob,hx:-.08*ride,
        sq:s>land?.12*Math.exp(-(s-land)*8)*cos((s-land)*16):0,wide:win(s,.5,1.6,.15),open:s>.6&&s<4.3?.85:0,eye:.5*ride,celSalpica:win(s,.4,4,.25)};
    },(g,parts,entry)=>{
      const sea=mat('#1f8fe0'),deep=mat('#1668b8'),light=mat('#7fd4f7'),white=mat('#ffffff');
      const crest=new Shape();crest.moveTo(1.5,0);crest.bezierCurveTo(1.35,.3,1.1,.34,.8,.4);crest.bezierCurveTo(.1,.5,-.7,.75,-.86,1.3);crest.bezierCurveTo(-.9,1.5,-.72,1.55,-.62,1.4);crest.bezierCurveTo(-.5,1.75,-.85,2,-1.12,1.82);crest.bezierCurveTo(-1.5,1.5,-1.52,.6,-1.52,0);
      const back=group(g,0,0,-.5),front=group(g,0,0,.36);add(back,plate(crest,.3,.05),sea,[0,.02,0],[],[],.02);
      const streak=new Shape();streak.moveTo(.9,.12);streak.bezierCurveTo(0,.2,-.95,.5,-1.12,1.45);streak.bezierCurveTo(-1.25,.6,-.9,.2,.9,.12);add(back,plate(streak,.02,0),light,[0,.02,.22]);
      for(const [x,y,r] of [[-1.13,1.82,.15],[-.92,1.87,.14],[-.74,1.77,.13],[-.63,1.6,.11],[-1.3,1.62,.12],[-.64,1.44,.08]])add(back,sphere(r,14,10),white,[x,y,.05],[],[],.08);
      const low=new Shape();low.moveTo(1.5,0);low.bezierCurveTo(1.45,.25,1.2,.3,1,.2);low.bezierCurveTo(.8,.12,.6,.32,.35,.3);low.bezierCurveTo(.1,.2,-.1,.12,-.3,.24);low.bezierCurveTo(-.55,.38,-.8,.12,-1,.22);low.bezierCurveTo(-1.3,.36,-1.5,.2,-1.5,0);
      add(front,plate(low,.18,.03),deep,[0,.02,.02],[],[],.02);for(const [x,y,r] of [[1.22,.27,.09],[.45,.31,.1],[.3,.29,.08],[-.45,.29,.1],[-.6,.26,.08],[-1.22,.29,.1]])add(front,sphere(r,12,8),white,[x,y,.08],[1.2,.8,1],[],.08);
      const board=tie(group(g),parts.body,entry,[0,-.05,.03]),deck=mat('#ff7a3c'),strip=mat('#fff3d6');add(board,box(2.6),deck,[0,0,0],[1.02,.065,.3],[],.05);add(board,box(2.6),strip,[0,.014,0],[1,.062,.08]);add(board,box(3),mat('#7a3ff0'),[.6,.012,0],[.06,.067,.24]);
      const spray=mat('#bfeaff'),geo=sphere(.055,10,8),foam=Array.from({length:10},()=>add(g,geo,spray,[],[],[],.14));return {back,front,board,foam};
    }),
    // Medalla: agacha la cabeza, se la cuelgan, saca pecho y la luce a los dos lados.
    medalla:clip(3.9,2.3,(s,t,item)=>{
      const bow=win(s,.15,1.15,.3),proud=win(s,1.25,3.6,.25),side=sin((s-1.3)*2.75)*proud,show2=win(s,1.6,3.3,.25);
      use(item,b=>{b.all.visible=s>.55&&s<3.75;const k=pop(s,.55,3.5);b.all.scale.setScalar(max(.02,k));b.hang.rotation.z=.35*spring(s,.7,9,1.8)-side*.12;b.hang.rotation.x=-.25*abs(spring(s,1.15,10,2.2));b.disc.rotation.y=PI*2*glide(s,.6,1.3)});
      return {sx:.42*bow-.14*proud,hx:.3*bow-.14*proud,py:-.06*bow+.02*proud,ry:side*.42,hy:-side*.2,hz:side*.08,sz:-side*.05,px:side*.05,aO:.6*proud,aI:(item?.entry?.fem?-1.95:-1.75)*proud,aS:.3*proud,aE:.1*proud,bO:(1.95+.12*sin(s*11))*show2+.6*(proud-show2)*.5,bI:.3*show2,bE:.15*show2,air:.1*arc(s,1.25,1.6)+.07*abs(sin(s*5.5))*show2,lid:bow>.5?1:.2*proud,open:show2>.6?.75:0,celBrillo:win(s,1.3,3.5,.2)};
    },(g,parts,entry)=>{
      const z=entry.fem?.33:.4,all=tie(group(g),parts.upper,entry,[0,.52,0],parts.upper),gold=metal('#f6f6f6','or'),band=mat(null,kit.stripes(['#e5383b','#2f6fe0','#e5383b'])),hang=group(all,0,-.03,z*.72);
      for(const x of [-1,1]){const l=.4;add(hang,box(6),band,[x*.125,-.14,z*.31],[.06,l/2,.016],[-.18,0,-x*.62],.06)}
      const disc=group(hang,0,-.42,z*.42);add(disc,new CylinderGeometry(.205,.205,.05,32),gold,[],[],[PI/2,0,0],.06);for(const f of [1,-1]){add(disc,ring(.165,.018),mat('#c98a12'),[0,0,f*.028]);add(disc,bolt(.62,.02),mat('#fff6c9'),[0,0,f*.034],[f,1,1],[],.12)}add(hang,ring(.045,.018),gold,[0,-.2,z*.38],[],[],.12);
      return {all,hang,disc,glint:disc};
    }),
    // Campana: tres tirones de la cuerda; al tercero, la campana lo levanta del suelo.
    campana:clip(4.4,2.12,(s,t,item)=>{
      const k=win(s,.25,3.75,.28),p1=arc(s,.8,1.3),p2=arc(s,1.45,1.95),p3=arc(s,2.05,2.45),up=arc(s,2.35,3.05),pull=max(p1,p2,p3),swing=(s>.95?sin((s-.95)*7.6)*(1-glide(s,3,3.9)):0)*glide(s,.95,2.3)*.5,joy=win(s,2.4,3.7,.2);
      use(item,b=>{const on=pop(s,.05,3.95);b.top.visible=on>.02;b.top.scale.set(max(.02,min(1,on)),max(.02,on),max(.02,min(1,on)));b.bell.rotation.z=swing;b.clapper.rotation.z=-swing*1.3;
        // La cuerda va de la campana a la mano.
        b.cord.visible=on>.6;b.cord.k=glide(s,.3,.6)*(1-glide(s,3.4,3.7));b.cord.from=[1.1+.15*swing,2.04,.1]});
      return {bO:(1.75-.85*pull+.35*up)*k,bI:(.05+.2*pull)*k,bE:.2*k,aO:(.35+.5*pull)*k+1.4*joy,aE:-.3*k,py:-.15*pull,air:.34*up,sz:(.12*pull-.08*up)*k,rz:-.06*up,px:-.07*pull-.12*up,oa:.25*up,la:.4*up,lb:.15*up,hx:-.16*k+.14*pull-.05*joy,hy:.3*k,hz:-.08*k+.1*pull,eye:.8*k,eyeY:.9*k,sx:.06*pull,sq:s>3.05?.1*Math.exp(-(s-3.05)*8)*cos((s-3.05)*16):0,
        wide:.5*joy,open:s>.9&&s<3.8?.85:0,celOndas:win(s,1,3.6,.15)};
    },(g,parts,entry)=>{
      const X=1.1,top=group(g,X,2.9,.08),gold=metal('#f6f6f6','or'),wood=mat('#7d4c2a'),rope=mat('#d9b27a');// La cuelga una nube pequeña.
      const puffy=mat('#ffffff');for(const [x,y,z,r] of [[-.24,-.04,0,.15],[.24,-.04,0,.15],[-.09,.05,0,.18],[.12,.04,.02,.16],[0,-.05,.08,.16]])add(top,sphere(r,18,12),puffy,[x,y,z],[1.1,.9,.9],[],.08);stick(top,.04,.16,wood,[0,-.2,0]);
      const bell=group(top,0,-.2,0);bell.scale.setScalar(.86);add(bell,lathe([[0,-.27],[.31,-.31],[.36,-.3],[.35,-.25],[.265,-.12],[.23,.08],[.19,.22],[.1,.29],[0,.3]],32),gold,[0,-.36,0],[],[],.045);add(bell,ring(.248,.02),mat('#c98a12'),[0,-.42,0],[],[PI/2,0,0]);add(bell,ring(.2,.018),mat('#c98a12'),[0,-.22,0],[],[PI/2,0,0]);add(bell,bolt(.5,.02),mat('#fff6c9'),[0,-.4,.27],[],[-.12,0,0],.12);
      const clapper=group(bell,0,-.3,0);stick(clapper,.02,.34,INK,[0,-.17,0],[],0);add(clapper,sphere(.08,14,10),mat('#a86f14'),[0,-.4,0],[],[],.09);
      const line=add(g,new CylinderGeometry(.024,.024,1,10),rope,[],[],[],.0),grip=group(g),hand=parts.arms[1].hand,v=new Vector3(),m=new Vector3(),up=new Vector3(0,1,0),rest=new Vector3(1.0,1.3,.15),cord=late(group(g),()=>{hand.localToWorld(v.set(0,-.1,.03));entry.group.worldToLocal(v);v.lerp(rest,1-cord.k);m.set(...cord.from);grip.position.copy(v);line.position.copy(m).add(v).multiplyScalar(.5);line.scale.y=m.distanceTo(v);line.quaternion.setFromUnitVectors(up,m.sub(v).normalize())});cord.k=0;cord.from=[1.1,2.03,.1];cord.add(line,grip);add(grip,capsule(.05,.16),mat('#e5383b'),[],[],[],.1);
      return {top,bell,clapper,cord,glint:clapper};
    }),
    // Corona: cae girando, rebota en la cabeza, se le ladea, se la coloca y saluda.
    corona:clip(4.2,2.75,(s,t,item)=>{
      const land=.95,fall=seg(s,.35,land),bow=arc(s,3.1,3.85),fix=win(s,1.75,2.4,.2),tilt=(s>1.25?1:0)*glide(s,1.25,1.5)*(1-glide(s,1.95,2.3)),proud=win(s,2.2,3.95,.25),hit=s>land?Math.exp(-(s-land)*7):0;
      use(item,b=>{show(b.crown,pop(s,.08,3.9));b.crown.local[1]=b.top+b.high*(1-fall*fall)+(s>land?thump(s,land,7.5,3)*.2*(1-glide(s,1.4,1.7)):0);b.crown.spin.set(0,PI*2*(1-fall)*1.5+PI*2*glide(s,land,1.4),-.3*tilt+.12*(1-fall))});
      return {zm:fit(item)*win(s,.05,4.1,.3),hx:-.3*win(s,.2,land,.2)+.12*hit+.38*bow-.08*proud,hz:-.16*tilt+.02*proud,hy:.12*sin(s*4)*proud,hd:.09*hit,sq:.1*hit,py:-.05*hit-.05*bow,sx:.42*bow-.08*proud,eyeY:1.3*win(s,.15,1.6,.15),wide:win(s,.2,1.2,.12),
        ...{bO:2*fix+.75*proud,bS:.25*fix-.1*proud,bI:.75*fix+.1*proud,bE:.2*fix-.1*proud},aO:.5*win(s,.8,1.3,.12)+.85*proud-.45*bow,aS:-.5*bow,aI:-1.15*bow,aE:.1*proud-.6*bow,oa:.12*proud,ry:.18*sin(s*2.2)*proud,air:.07*arc(s,2.3,2.6),lid:.3*proud+.7*(bow>.4?1:0),open:s>2.3&&s<3.1?.7:0,celBrillo:win(s,2.1,3.9,.2)};
    },(g,parts,entry)=>{
      const top=measure(parts.head).seat+.03,c=tie(group(g),parts.head,entry,[0,top,0],parts.head),gold=metal('#f6f6f6','or'),red=mat('#c4213f'),r=.4,n=7;
      const wall=new CylinderGeometry(r+.05,r,.3,56,1,true),p=wall.attributes.position,y0=[];for(let i=0;i<p.count;i++)if(p.getY(i)>0){const a=Math.atan2(p.getX(i),p.getZ(i)),peak=abs(((a/(PI*2)*n+100)%1)-.5)*2;p.setY(i,.02+.24*(1-peak))}wall.computeVertexNormals();gold.side=THREE.DoubleSide;
      const inkWall=flat(INK);inkWall.side=THREE.BackSide;add(c,wall,gold,[0,.1,0]);add(c,wall,inkWall,[0,.1,0],[1.05,1.06,1.05]);add(c,ring(r+.01,.05),gold,[0,-.03,0],[],[PI/2,0,0],.05);add(c,sphere(r*.96,24,14),red,[0,-.02,0],[1,.42,1]);
      const gems=['#ff3f5a','#3fa9f5','#2fd67b'];for(let i=0;i<n;i++){const a=(i+.5)/n*PI*2;add(c,sphere(.052,14,10),mat(i%2?'#fff6dc':'#ffe08a'),[sin(a)*(r+.055),.39,cos(a)*(r+.055)],[],[],.12);add(c,sphere(.05,12,8),mat(gems[i%3]),[sin(a)*(r+.05),-.02,cos(a)*(r+.05)],[1,1.15,.8],[0,a,0],.12)}
      return {crown:c,top,fit:min(0,3.12/(1.8+top+.52)-1),high:max(.1,min(.4,2.62-1.8-top)),glint:c};
    }),
    // ---- Los tres números grandes
    // Alta tensión: suben dos bobinas, junta corriente en las manos, la suelta en arcos sobre la cabeza y remata echando chispas.
    'alta-tension':clip(4.8,2.62,(s,t,item)=>{
      const load=win(s,.55,1.75,.3),on=win(s,1.8,3.25,.08),end=win(s,3.35,4.55,.22),w=sin(t*60),hop=arc(s,3.3,3.75),tick=floor(t*14);
      use(item,b=>{const k=pop(s,.1,4.35);b.coils.forEach(c=>{c.visible=k>.02;c.scale.set(max(.02,min(1.1,k)),max(.02,k),max(.02,min(1.1,k)))});b.small.forEach((z,i)=>{z.visible=(load>.4||(s>3.4&&s<3.75))&&(tick+i)%3===0});b.arcs.forEach((z,i)=>{z.visible=on>.4&&tick%3===i});
        show(b.core,s<1.85?.95*glide(s,.7,1.7)*(1+.12*w):0);b.core.position.y=1.06;const r=seg(s,3.7,4.3);b.wave.visible=r>0&&r<1;b.wave.scale.setScalar(.3+1.15*r);b.wave.material.opacity=.9*(1-r);show(b.prize,pop(s,3.3,4.35));b.prize.spin.set(0,.3*sin(s*5),-.25);b.orbs.forEach(o=>{o.material=(on>.4||load>.5)&&tick%2?b.lit:b.brass})});
      return {zm:narrow(item)?-.28*win(s,0,4.75,.23):0,...both({S:-.72*load,E:-.85*load+.2*on+.1*end,O:-.15*load+1.02*on+.2*end,I:-.55*load+.35*on}),bO:-.15*load+1.02*on+2.05*end,aE:-.85*load+.2*on-1.2*end,aI:-.55*load+.35*on-.5*end,py:-.13*load-.05*on-.08*arc(s,3.1,3.35)-.05*arc(s,3.72,4),sx:.14*load-.14*on-.05*end,hx:.22*load-.22*on-.12*end,hz:w*.02*on+.1*end,px:w*.014*(on+load*.5),oa:.2*on+.16*end,ob:.2*on+.16*end,
        air:.13*on+.3*hop,sq:-.05*on+(s>3.75?.13*Math.exp(-(s-3.75)*8)*cos((s-3.75)*16):0),sz:-.08*end,eyeY:-1.1*load,wide:max(on,.4*load),lid:.4*end,open:on>.4||hop>.2||end>.6?.95:0,celChispa:max(.5*load,on),celFogonazo:on,celPum:0};
    },(g,parts,entry)=>{
      const copper=metal('#e8935a','cr'),brass=metal('#f6f6f6','or'),base=mat('#2b3242'),core2=mat('#fff3d6'),lit=flat('#fffbe0'),orbs=[],coils=[-1,1].map(x=>{
        const c=group(g,x*1.22,0,-.12);add(c,new CylinderGeometry(.24,.29,.2,26),base,[0,.1,0],[],[],.06);add(c,new CylinderGeometry(.255,.255,.04,26),mat(GOLD),[0,.2,0]);add(c,new CylinderGeometry(.13,.15,1.5,20),core2,[0,.95,0],[],[],.07);const coil=ring(.155,.034);for(let i=0;i<11;i++)add(c,coil,copper,[0,.36+i*.12,0],[1,1,1],[PI/2,0,0]);
        add(c,ring(.17,.07),brass,[0,1.74,0],[],[PI/2,0,0],.05);orbs.push(add(c,sphere(.19,24,16),brass,[0,1.94,0],[],[],.06));add(c,bolt(.42,.02),mat(GOLD),[0,.1,.29],[],[-.15,0,0],.12);return c});
      const arcs=[11,23,37].map(q=>{const a=group(g,0,0,.35);zigzag(a,[-1.2,2],[-.92,1.38],q,.06);zigzag(a,[1.2,2],[.92,1.38],q+3,.06);zigzag(a,[-1.14,2.1],[-.1,2.98],q+5,.075);zigzag(a,[1.14,2.1],[.05,2.94],q+8,.075);return a});
      const small=[5,9,14].map((q,i)=>{const a=group(g,0,0,.4),x=i%2?1:-1;zigzag(a,[x*1.15,1.9],[x*.35,1.15],q,.045);return a}),core=group(g,0,1.06,.62);
      add(core,sphere(.14,18,12),flat('#fffbe0'),[],[],[],.1);add(core,sphere(.2,18,12),flat('#ffd75e',.4)).castShadow=false;const wave=add(g,ring(1,.045),flat('#ffc93c',.9),[0,.05,0],[],[PI/2,0,0]);wave.castShadow=false;
      const prize=tie(group(g),parts.arms[1].hand,entry,[0,-.1,.04]);add(prize,bolt(1.7,.09),mat(GOLD),[0,.26,0],[],[],.07);
      orbs[0].geometry.addEventListener('dispose',()=>{if(!orbs.some(o=>o.material===lit))lit.dispose()});
      return {prize,coils,orbs,arcs,small,core,wave,brass,lit,glint:core};
    }),
    // Fuegos artificiales: aporrea un botón de juguete, la chispa corre por el cable, se tapa los oídos, suben tres y el último estalla detrás de su salto.
    fuegos:clip(5,3.72,(s,t,item)=>{
      const lit=win(s,.08,1.12,.22),hit=seg(s,.62,.76),wind=lit*(1-hit),press=lit*hit,spark=seg(s,.84,1.36),ears=win(s,1.15,3.15,.2),shots=[1.35,1.95,2.75],joy=win(s,2.95,4.75,.2),hop=abs(sin((s-3.05)*PI*1.35))*joy,kick=shots.reduce((k,a)=>k+(s>a?Math.exp(-(s-a)*9):0),0),w=sin(s*8.5);
      use(item,b=>{show(b.box,pop(s,.05,4.65));show(b.stand,pop(s,.2,4.5));b.cap.position.y=b.cap.up-.065*win(s,.79,1.25,.06);b.cable.geometry.setDrawRange(0,floor(40*min(seg(s,.22,.45),1-seg(s,4.4,4.62)))*36);b.live.geometry.setDrawRange(floor(seg(s,1.35,1.7)*40)*36,floor(spark*40)*36);b.fuse.visible=spark>0&&s<1.4;b.path.getPoint(spark,b.fuse.position);b.fuse.scale.setScalar(1+.35*sin(t*50));
        b.rockets.forEach((r,i)=>{const a=shots[i],p=seg(s,a,a+.42),q=1-(1-p)**2,[x,y,z]=r.to;r.visible=s<a+.42&&s>.2&&s<4.7;r.position.set(r.from[0]+(x-r.from[0])*q,r.from[1]+(y-r.from[1])*q,r.from[2]+(z-r.from[2])*q);r.scale.setScalar(min(1,pop(s,.05,9)));r.rotation.z=-(x-r.from[0])*.3*seg(p,0,.2)});
        b.blooms.forEach((o,i)=>{const e=s-shots[i]-.42,life=i===2?1.65:1.15,p=seg(e,0,life);o.visible=e>0&&p<1;const r=(1-(1-p)**3)*o.size;o.rays.forEach(m=>{m.position.set(m.dir[0]*r,m.dir[1]*r-.12*p*p,m.dir[2]*r);m.scale.set(1.15-.8*p,(i===2?2.3:1.6)-p*1.4,1.15-.8*p)})})});
      return {aO:.25*lit+1.35*ears+2*joy,aE:.15*joy,aI:1.35*ears+.2*w*joy,bS:-.35*wind-.6*press,bO:2*wind+.5*press+1.35*ears+2*joy,bI:.3*wind+1.35*ears-.2*w*joy,bE:-.2*press+.15*joy,sx:.22*press-.06*wind-.05*joy,sz:.08*wind-.12*press-w*.05*joy,ry:.22*lit,hy:.3*lit-.35*win(s,1.3,1.95,.15)+.4*win(s,2,2.7,.15),hx:.2*press-.16*win(s,1.4,2.9,.2)-.18*joy,hz:.07*w*joy,py:-.1*press+.03*wind-.07*ears-.035*kick-.03*(joy-hop),px:.1*win(s,1.05,2.9,.2),air:.24*hop,oa:.22*hop,ob:.22*hop,aY:.05*ears,bY:.05*ears,sq:.05*kick+.08*win(s,.7,.9,.08),
        eye:lit-win(s,1.3,1.95,.1)+win(s,2,2.7,.1),eyeY:-1*lit+1.2*win(s,1.35,2.95,.12),lid:ears>.5&&s<1.5?1:0,wide:win(s,1.7,3.2,.12),open:s>1.75&&s<4.6?.9:.5*wind,celFuegos:win(s,1.7,4.8,.05)};
    },(g,parts,entry)=>{
      const X=-1.12,Z=.32,crate=group(g,X,0,Z),navy=mat('#27307a'),glow=['#ff4d5e','#3fc8ff','#ffc93c'];add(crate,box(6),navy,[0,.15,0],[.37,.15,.2],[],.05);add(crate,star(.1,.02),mat(GOLD),[0,.15,.205],[],[],.1);
      const tubeC=glow.map(c=>mat(c));[-.22,0,.22].forEach((x,i)=>{add(crate,new CylinderGeometry(.095,.095,.24,20),tubeC[i],[x,.38,0],[],[],.08);add(crate,new THREE.CircleGeometry(.08,18),flat(INK),[x,.503,0],[],[-PI/2,0,0])});
      const BX=.9,BZ=.16,path=new THREE.CatmullRomCurve3([[BX-.1,.03,BZ+.08],[.5,.03,.44],[.05,.03,.4],[-.35,.03,.48],[X+.36,.08,Z+.06]].map(p=>new Vector3(...p))),cable=add(g,new THREE.TubeGeometry(path,40,.022,6),mat(INK)),live=add(g,new THREE.TubeGeometry(path,40,.034,6),flat(GOLD));live.castShadow=false;const fuse=group(g);add(fuse,star(.085,.03),flat('#fff3a8'),[],[],[],.14);
      const stand=group(g,BX,0,BZ),cap=group(stand,0,.52,0);cap.up=.52;add(stand,lathe([[0,0],[.2,0],[.2,.05],[.13,.1],[.12,.38],[.2,.43],[.2,.5],[0,.5]],24),navy,[],[],[],.05);add(stand,ring(.185,.022),mat(GOLD),[0,.5,0],[],[PI/2,0,0],.05);add(cap,lathe([[0,-.05],[.15,-.05],[.155,.02],[.12,.085],[.06,.115],[0,.12]],24),mat('#ff3b47'),[],[],[],.07);
      const TO=[[-.98,2.62,.1],[1,2.72,.1],[0,2.42,-.85]],rockets=[-.22,0,.22].map((x,i)=>{const r=group(g);add(r,new CylinderGeometry(.055,.055,.18,14),tubeC[i],[0,.02,0],[],[],.12);add(r,new ConeGeometry(.08,.12,14),mat(PAPER),[0,.17,0],[],[],.12);r.from=[X+x,.5,Z];r.to=TO[i];return r});
      const blooms=TO.map((to,i)=>{const o=group(g,...to),n=i===2?26:14,m=flat(glow[i]),m2=flat(i===2?'#ff7ad9':'#fffbe0'),ray=capsule(.03,.13);o.size=[.5,.5,1.4][i];o.rays=Array.from({length:n},(_,j)=>{const inner=j%3===0,a=j/n*PI*2,k=inner?.55:1,q=add(o,ray,inner?m2:m,[],[],[0,0,a-PI/2],i===2?.35:.3);q.castShadow=false;q.children[0].scale.set(1.45,1.07,1.45);q.dir=[cos(a)*k,sin(a)*k*(i===2?.6:1),0];return q});return o});
      return {box:crate,fuse,stand,cap,cable,live,path,rockets,blooms};
    }),
    // La gran copa: sube el pedestal, no se lo cree, la coge, la levanta dando una vuelta y la enseña a todos.
    'gran-copa':clip(5,3.53,(seconds,t,item)=>{
      const s=seconds*1.12;
      const awe=win(s,.6,1.45,.2),reach=win(s,1.35,2.1,.25),up=win(s,1.95,5.2,.3),spin=glide(s,2.35,3.05),joy=win(s,3.15,5.1,.2),hop=abs(sin((s-3.15)*PI*1.35))*joy,w=sin(s*8.4),got=glide(s,1.7,1.85);
      use(item,b=>{const k=pop(s,.1,2.15);b.base.visible=k>.02;b.base.scale.set(max(.02,min(1,k*1.4)),max(.02,k),max(.02,min(1,k*1.4)));show(b.cup,s<1.7?glide(s,.3,.55)*(1+.16*spring(s,.5,14,5)):1-glide(s,5.15,5.4));b.cup.mix=got;b.cup.free.set(1.1,.74*min(1.1,k)+.02,.16);b.cup.spin.set(0,.25*sin(s*3)*(1-got),-.44*got-.06*w*joy)});
      return {zm:(narrow(item)?-.25:-.085)*win(s,0,5.55,.25),ry:PI*2*spin,air:.3*arc(s,2.35,3.05)+.2*hop,py:-.07*win(s,2.05,2.4,.12)-.1*reach-.03*(joy-hop),bO:.62*reach+1.62*up+.12*w*joy,bI:.1*reach+.4*up,bE:.1*reach+.2*up,bS:-.15*reach,aO:1.5*awe+.1*reach+1.1*up+.9*joy,aI:1.35*awe+.2*w*joy,aE:.15*awe+.1*up,sz:-.2*reach+.07*up-w*.05*joy,sx:.1*reach-.08*up,px:.1*reach,hy:.5*awe+.45*reach*(1-got)+.2*joy,hx:.06*awe+.08*reach-.14*up,hz:-.1*awe-.08*joy+.07*w*joy,oa:.18*hop,ob:.18*hop,sq:.1*(s>3.05?Math.exp(-(s-3.05)*8)*cos((s-3.05)*16):0)-.04*arc(s,2.35,2.7),
        eye:1.2*max(awe,reach),eyeY:-.8*max(awe,reach),wide:max(awe,.4*joy),open:awe>.5||(s>2.3&&s<5)?.9:0,celAura:win(s,2.1,5.3,.3),celConfeti:win(s,3,5.4,.3),celBrillo:win(s,2.3,5.2,.2)};
    },(g,parts,entry)=>{
      const base=group(g,1.1,0,.1),gold=metal('#f6f6f6','or'),deep=mat('#c98a12'),marble=mat('#f4efe2'),navy=mat('#2b3242');add(base,box(6),navy,[0,.06,0],[.34,.07,.3],[],.05);add(base,new CylinderGeometry(.22,.25,.56,8),marble,[0,.38,0],[],[0,PI/8,0],.06);add(base,box(6),navy,[0,.69,0],[.29,.05,.26],[],.06);add(base,star(.1,.02),mat(GOLD),[0,.4,.235],[],[],.1);
      const cup=tie(group(g),parts.arms[1].hand,entry,[0,-.09,.03]);add(cup,new CylinderGeometry(.15,.19,.13,24),navy,[0,.05,0],[],[],.07);add(cup,box(5),gold,[0,.05,.165],[.09,.035,.015]);
      add(cup,lathe([[0,-.14],[.11,-.14],[.1,-.1],[.045,-.06],[.04,.04],[.075,.08],[.06,.12],[0,.13]],22),gold,[0,.25,0],[],[],.09);
      add(cup,lathe([[0,-.23],[.1,-.21],[.2,-.12],[.26,.02],[.285,.2],[.31,.24],[.28,.25],[.255,.2],[.2,.06],[0,-.05]],34),gold,[0,.6,0],[],[],.05);add(cup,ring(.268,.02),deep,[0,.66,0],[],[PI/2,0,0]);
      for(const x of [-1,1])add(cup,ring(.13,.034,PI*1.25),gold,[x*.29,.64,0],[1,1.15,1],[0,0,x>0?-PI*.62:PI*.37],.12);
      add(cup,bolt(.72,.03),mat('#fff6c9'),[0,.58,.265],[],[-.22,0,0],.12);add(cup,sphere(.2,16,10),mat('#ffe88f'),[0,.76,0],[1.15,.3,1.15]);
      const shine=group(cup,.2,.8,.2);return {base,cup,glint:shine};
    },{end:turned})
  };
  // Avance de 0 a 1 de un adorno que empieza en a y dura d.
  function puffed(s,a,d=.5){return s>a&&s<a+d?max(.03,(s-a)/d):0}
  function shell2(r){return new THREE.SphereGeometry(r,18,10,0,PI*2,0,PI*.55)}

  // ---------- Adornos. El sitio del objeto se lee de su marca (glint).
  const spot=new Vector3(),place=(item,at,name='glint',other=[0,1.6])=>{const o=item?.prop?.bits?.[name];if(!o)return at(...other);o.getWorldPosition(spot);return at(spot.x,spot.y)};
  const noise=n=>{const v=sin(n*91.7+13.1)*43758.5;return v-floor(v)};
  const twinkle=(c,x,y,r)=>{c.beginPath();for(let i=0;i<8;i++){const a=i*PI/4,k=i%2?r*.28:r;c.lineTo(x+cos(a)*k,y+sin(a)*k)}c.closePath()};
  const effects=[
    {key:'celConfeti',draw(c,{amount,t,U,at,line}){for(let i=0;i<30;i++){const p=(t*(.3+noise(i)*.16)+noise(i+40))%1,[x,y]=at(-1.45+2.9*noise(i+80)+sin(t*2.4+i)*.07,3.2-p*3.1),w=.055+.03*noise(i+7);c.save();c.globalAlpha=amount*min(1,(1-p)*5,p*8);c.translate(x,y);c.rotate(t*3+i);c.scale(1,.35+.65*abs(sin(t*5+i)));c.fillStyle=COLORS[i%5];c.strokeStyle=INK;c.lineWidth=line*.55;c.beginPath();c.rect(-w*U,-w*.6*U,w*2*U,w*1.2*U);c.fill();c.stroke();c.restore()}}},
    {key:'celEstallido',draw(c,{amount:p,U,at,line,spiky,inked}){const [x,y]=at(.72,2.02);if(p<.55){spiky(x,y,(.16+.45*p)*U,9,.5,.2);inked(PAPER,1-p*1.5);spiky(x,y,(.08+.26*p)*U,9,.5,.5);c.fillStyle=GOLD;c.fill()}c.globalAlpha=1-p;c.strokeStyle=INK;c.lineWidth=line*1.6;c.lineCap='round';for(let i=0;i<7;i++){const a=-PI*.92+i*PI*.14,r=(.3+.7*p)*U;c.beginPath();c.moveTo(x+cos(a)*r,y+sin(a)*r);c.lineTo(x+cos(a)*(r+.16*U*(1-p)),y+sin(a)*(r+.16*U*(1-p)));c.stroke()}}},
    {key:'celPum',draw(c,{amount:p,U,at,item,spiky,inked}){const [x,y]=place(item,at);spiky(x,y,(.3+.35*p)*U,10,.55,.2);inked(PAPER,1-p*p);spiky(x,y,(.15+.22*p)*U,10,.55,.5);c.fillStyle='#ff6548';c.fill()}},
    {key:'celGolpe',draw(c,{amount:p,U,at,item,line}){const [x,y]=item?.prop?.bits?.ball?place(item,at,'ball'):place(item,at,'floor',[.9,.1]);c.globalAlpha=1-p;c.lineCap='round';for(const [color,w] of [[INK,3],[GOLD,1.5]]){c.strokeStyle=color;c.lineWidth=line*w;for(let i=0;i<7;i++){const a=-PI+i*PI/6,r=(.24+.3*p)*U;c.beginPath();c.moveTo(x+cos(a)*r,y+sin(a)*r*.8);c.lineTo(x+cos(a)*(r+.17*U*(1-p*.6)),y+sin(a)*(r+.17*U*(1-p*.6))*.8);c.stroke()}}}},
    {key:'celGotas',draw(c,{amount,t,U,at,inked}){for(let i=0;i<6;i++){const p=(t*1.9+i*.37)%1,s=i%2?1:-1,[x,y]=at(s*(.45+.09*i)+s*.1*p,.05+.16*sin(p*PI));c.beginPath();c.arc(x,y,.03*U,0,7);inked('#7fd0ff',amount*(1-p))}}},
    {key:'celOndas',draw(c,{amount,t,U,at,item,line}){const [x,y]=place(item,at,item?.prop?.bits?.clock?'clock':'glint'),up=item?.prop?.bits?.clock?.28*U:0,near=item?.prop?.bits?.clock?.36:.4;c.lineCap='round';for(let i=0;i<2;i++){const p=(t*1.8+i/2)%1,r=(near+.2*p)*U;c.globalAlpha=amount*(1-p);for(const [color,w] of [[INK,3],[GOLD,1.5]]){c.strokeStyle=color;c.lineWidth=line*w;for(const a of up?[-.1,-PI/2]:[0,PI]){c.beginPath();c.arc(x,y-up,r,a-.5,a+.5);c.stroke()}}}}},
    {key:'celVapor',draw(c,{amount,t,U,at,item,line}){const [x,y]=place(item,at);c.lineCap='round';for(let i=0;i<2;i++){const p=(t*.55+i/2)%1,bx=x+(.09+(i-.5)*.13)*U,by=y-(.2+.16*p)*U;c.globalAlpha=amount*sin(p*PI)*.95;for(const [color,w] of [[INK,3.4],['#ffffff',1.9]]){c.strokeStyle=color;c.lineWidth=line*w;c.beginPath();c.moveTo(bx,by);c.bezierCurveTo(bx+.06*U,by-.05*U,bx-.06*U,by-.09*U,bx,by-.14*U);c.stroke()}}}},
    {key:'celFrio',draw(c,{amount,t,U,at,line}){c.lineCap='round';for(let i=0;i<8;i++){const p=(t*.35+noise(i))%1,[x,y]=at(-1.35+2.7*noise(i+30)+.08*sin(t*2+i),3-p*2.7),r=(.055+.03*noise(i+9))*U;c.globalAlpha=amount*sin(p*PI);for(const [color,w] of [[INK,2.6],['#e8fbff',1.2]]){c.strokeStyle=color;c.lineWidth=line*w;for(let k=0;k<3;k++){const a=k*PI/3+t*.6+i;c.beginPath();c.moveTo(x-cos(a)*r,y-sin(a)*r);c.lineTo(x+cos(a)*r,y+sin(a)*r);c.stroke()}}}}},
    {key:'celTierra',draw(c,{amount:p,U,at,inked}){for(let i=0;i<9;i++){const d=(i-4)/4,[x,y]=at(d*(.7+.6*p),.12+(1.1-.5*abs(d))*sin(p*PI)*.8);c.beginPath();c.arc(x,y,(.05+.03*noise(i))*U,0,7);inked('#9a6237',1-p*p)}}},
    {key:'celSalpica',draw(c,{amount,t,U,at,inked}){for(let i=0;i<9;i++){const p=(t*1.1+noise(i))%1,[x,y]=at(-1.2+.75*p*(.4+noise(i+5)),1.6+.55*sin(p*PI*.9)*noise(i+3)-1.1*p*p+.1);c.beginPath();c.arc(x,y,(.03+.035*noise(i+11))*U*(1-.4*p),0,7);inked(i%3?'#7fd4f7':'#ffffff',amount*(1-p))}}},
    {key:'celBrillo',draw(c,{amount,t,U,at,item,inked}){const [x,y]=place(item,at);for(let i=0;i<4;i++){const p=(t*.9+i*.29)%1,n=floor(t*.9+i*.29)+i*7,a=noise(n)*PI*2,r=(.14+.24*noise(n+3))*U;twinkle(c,x+cos(a)*r,y+sin(a)*r,(.07+.05*noise(n+5))*sin(p*PI)*U*amount);inked('#fff6c9',amount)}}},
    // Rayos de luz girando por detrás del personaje.
    {key:'celAura',draw(c,{amount,t,U,at}){const [x,y]=at(0,1.6),r=min(1.6*U,c.canvas.width/2)*amount,g=c.createRadialGradient(x,y,.3*U,x,y,max(1,r));g.addColorStop(0,'rgba(255,201,60,.75)');g.addColorStop(1,'rgba(255,201,60,0)');c.globalCompositeOperation='destination-over';c.globalAlpha=amount;c.fillStyle=g;for(let i=0;i<12;i++){const a=t*.5+i*PI/6;c.beginPath();c.moveTo(x,y);c.lineTo(x+cos(a-.13)*r,y+sin(a-.13)*r);c.lineTo(x+cos(a+.13)*r,y+sin(a+.13)*r);c.fill()}}},
    {key:'celFogonazo',draw(c,{amount,t,U,at}){const [x,y]=at(0,1.7),r=min(1.6*U,c.canvas.width/2),k=.55+.45*noise(floor(t*14)),g=c.createRadialGradient(x,y,.2*U,x,y,r);g.addColorStop(0,'rgba(255,224,110,.95)');g.addColorStop(.6,'rgba(120,205,255,.4)');g.addColorStop(1,'rgba(120,205,255,0)');c.globalCompositeOperation='destination-over';c.globalAlpha=amount*k;c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)}},
    {key:'celChispa',draw(c,{amount,t,U,at,inked}){const tick=floor(t*12);for(const side of [-1,1])for(let i=0;i<5;i++){const n=tick*3+i*17+side*5,a=noise(n)*PI*2,r=.2+.32*noise(n+2),[x,y]=at(side*1.22+cos(a)*r*.7,1.94+sin(a)*r);if(noise(n+9)>.35){twinkle(c,x,y,(.05+.05*noise(n+4))*U);inked(i%2?'#fffbe0':GOLD,amount)}}}},
    // Chispas que caen de cada estallido.
    {key:'celFuegos',draw(c,{amount,t,U,at,item}){for(const [i,o] of (item?.prop?.bits?.blooms||[]).entries()){if(!o.visible)continue;o.getWorldPosition(spot);const [x,y]=at(spot.x,spot.y),m=o.rays[1],q=Math.hypot(m.dir[0],m.dir[1])||1,p=min(1,Math.hypot(m.position.x,m.position.y)/q/o.size),fade=min(1,m.scale.x*1.6-.35);if(fade<=0)continue;if(i===2)c.globalCompositeOperation='destination-over';for(let j=0;j<22;j++){const a=j*2.4,r=o.size*(.35+.75*noise(j+i*30))*p*U;c.globalAlpha=amount*fade*(.4+.6*noise(j+floor(t*12)));c.fillStyle=COLORS[(j+i)%5];c.beginPath();c.arc(x+cos(a)*r,y+sin(a)*r*(i===2?.6:1)+.1*p*U,(.022+.018*noise(j))*U,0,7);c.fill()}c.globalCompositeOperation='source-over'}}}
  ];
  // El recuadro del duelo y de la búsqueda de rival es más estrecho (2:3): ahí se centran a la vez el personaje y lo que lleva
  // (x = cuánto se aparta) y se encogen lo justo (k) para que nada se corte.
  const TIGHT={'nube-propia':[.06,0],confeti:[.14,-.08],yoyo:[.04,-.26],despertador:[.1,-.25],bandera:[.18,-.2],globo:[.15,-.26],helado:[.1,-.23],caja:[.06,0],girasol:[.24,.18],hielo:[.22,0],hoyo:[.17,0],martillo:[.15,-.17],
    ola:[.28,0],'alta-tension':[.26,0],fuegos:[.31,0],'gran-copa':[.2,-.12],medalla:[.03,-.08],campana:[.19,-.24],corona:[.07,-.05]};
  // En el Salón, en un móvil, la cámara va cerca: también se encogen los que llevan algo grande a un lado.
  const ROOM={girasol:.3,campana:.3,bandera:.22,globo:.22,despertador:.12,confeti:.12,fuegos:.2,helado:.12};
  for(const [id,[k,x]] of Object.entries(TIGHT)){
    const c=clips[id],f=c.f;
    c.f=(u,t,item)=>{const p=f(u,t,item);const tight=item?.data?.mode==='full',z=tight?k:ROOM[id]&&narrow(item)?ROOM[id]:0;
      if(z){const w=win(u*c.d,0,c.d-.1,.25);p.zm=(1+(p.zm||0))*(1-z*w)-1;if(tight)p.gx=(p.gx||0)+x*w}return p};
  }
  return {clips,effects};
};
