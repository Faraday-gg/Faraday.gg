// Piezas del avatar: gorros (decisión 0112). Nueve tipos nuevos para el hueco «hat»:
//   camionero (gorra de rejilla), bandana (pañuelo anudado atrás), visera, vaquero, fedora, pamela (de paja), chistera,
//   orejas (diadema con orejas de gato) y flores (corona de flores).
// Los tres últimos de la lista de meta dejan ver el pelo; los demás lo tapan y buildModel ya recorta el peinado.
// Todo se dibuja con el color del gorro (hatColor) y su segundo color (hatTrim), y admite acabados (hatFinish).
export const meta={openHats:{visera:1,orejas:1,flores:1}};
const TYPES={camionero:1,bandana:1,visera:1,vaquero:1,fedora:1,pamela:1,chistera:1,orejas:1,flores:1};

export function build(ctx){
  const {THREE,look,head,hat,hair,fem,add,mat,flat,shade,light,sphere,ring,shell,lathe,paint,box,HEAD,INK,PAPER,CLOTH,O}=ctx;
  if(!TYPES[hat])return;
  const DOUBLE=THREE.DoubleSide,PI=Math.PI;
  // Textura que se repite a lo ancho y a lo alto (rejilla, lunares, paja).
  const tile=(draw,size,rx,ry)=>{const texture=paint(draw,size);texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(rx,ry);return texture};
  // Tras deformar un cuerpo de revolución hay que rehacer las normales; la costura (primera y última columna) se promedia
  // para que no se marque una raya, y en el eje la normal mira hacia arriba.
  const smooth=geometry=>{
    geometry.computeVertexNormals();
    const p=geometry.attributes.position,n=geometry.attributes.normal,{points,segments}=geometry.parameters,cols=points.length,a=new THREE.Vector3(),b=new THREE.Vector3();
    for(let j=0;j<cols;j++){const k=segments*cols+j;a.fromBufferAttribute(n,j);b.fromBufferAttribute(n,k);a.add(b).normalize();n.setXYZ(j,a.x,a.y,a.z);n.setXYZ(k,a.x,a.y,a.z)}
    for(let i=0;i<p.count;i++)if(Math.hypot(p.getX(i),p.getZ(i))<1e-4)n.setXYZ(i,0,Math.sign(n.getY(i))||1,0);
    return geometry;
  };
  // Copa de un sombrero: perfil de revolución [radio, altura] con la planta «cuadrada» como la cabeza (n abajo, top
  // arriba), pinch = cuánto se estrecha por delante arriba y crease = hendidura de delante atrás.
  const crown=(profile,{n=2.7,top=2.2,crease=0,pinch=0}={})=>{
    const geometry=lathe(profile),p=geometry.attributes.position,H=profile[profile.length-1][1],R=profile[0][0];
    for(let i=0;i<p.count;i++){
      let x=p.getX(i),y=p.getY(i),z=p.getZ(i);const t=Math.min(1,Math.max(0,y/H)),r=Math.hypot(x,z);
      if(r>1e-5){const e=n+(top-n)*t,k=(Math.abs(x/r)**e+Math.abs(z/r)**e)**(-1/e);x*=k;z*=k}
      if(pinch&&z>0)x*=1-pinch*t*t*Math.min(1,z/(R*.6));
      if(crease)y-=crease*t**4*Math.exp(-((x/(R*.3))**2));
      p.setXYZ(i,x,y,z);
    }
    return smooth(geometry);
  };
  // Ala: un disco con grosor de r0 a R; bend(x,z,w) la levanta o la deja caer (w va de 0 junto a la copa a 1 en el borde).
  const brim=(r0,R,bend,thick=.035)=>{
    const points=[],N=9;
    for(let i=0;i<=N;i++)points.push(new THREE.Vector2(r0+(R-.015-r0)*i/N,0));
    points.push(new THREE.Vector2(R,thick/2));
    for(let i=N;i>=0;i--)points.push(new THREE.Vector2(r0+(R-.015-r0)*i/N,thick));
    const geometry=new THREE.LatheGeometry(points,56),p=geometry.attributes.position,from=Math.min(R-.1,.72);
    for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),w=Math.min(1,Math.max(0,(Math.hypot(x,z)-from)/(R-from)));p.setY(i,p.getY(i)+bend(x,z,w))}
    return smooth(geometry);
  };
  // Punto y normal de un «huevo» de radios rad y exponente n (la cabeza, n = 2,7; el afro, n = 2) a un ángulo theta de la
  // coronilla y phi alrededor: ahí se apoyan las flores.
  const onEgg=(rad,n,theta,phi)=>{
    const d=[Math.sin(phi)*Math.sin(theta),Math.cos(theta),Math.cos(phi)*Math.sin(theta)],k=d.reduce((sum,v)=>sum+Math.abs(v)**n,0)**(-1/n);
    return {at:d.map((v,i)=>v*k*rad[i]),normal:new THREE.Vector3(...d.map((v,i)=>Math.sign(v)*Math.abs(v)**(n-1)/rad[i])).normalize()};
  };
  // Los cascos llevan un arco por encima de la cabeza que atravesaría la copa de un sombrero: se esconde (queda bajo el
  // sombrero) y se ven solo las orejeras.
  const tuckHeadband=()=>{for(const part of head.children){const g=part.geometry&&part.geometry.parameters;if(part.geometry&&part.geometry.type==='TorusGeometry'&&g.radius===.7&&g.tube===.04&&g.arc===PI)part.visible=false}};
  // Melena (la falda de pelo de las sienes a la mandíbula): es más ancha que una gorra ceñida, que se agranda para no dejarla asomar.
  const mane=head.children.some(part=>part.isMesh&&Math.abs(part.scale.x-HEAD.a*1.13)<1e-6),wide=mane?[1.075,1.03,1.085]:[1,1,1];
  const afro=hair==='afro'?{r:fem?.82:.8,y:.34,z:-.2}:null;

  ctx.fin('hat',()=>{
    const hatC=ctx.tint(CLOTH[look.hatColor]||INK,'hatFinish'),trimC=ctx.tint(CLOTH[look.hatTrim]||ctx.trim,'hatFinish',.6),color=mat(hatC),dark=mat(shade(hatC,.72)),accent=mat(trimC);
    const cap=new THREE.Group();head.add(cap);

    if(hat==='camionero'){
      // Gorra de camionero: frontal alto de espuma (segundo color), el resto de rejilla y visera plana.
      const mesh=tile((c,S)=>{c.fillStyle=hatC;c.fillRect(0,0,S,S);c.fillStyle=shade(hatC,.6);c.fillRect(0,0,S,S*.2);c.fillRect(0,0,S*.2,S)},32,56,14);
      cap.rotation.x=-.14;cap.scale.set(...wide);
      add(cap,shell(3.2,0,PI*2,0,PI*.5),mat(null,mesh),[0,.14,0],[.69,.65,.66],[],.025);
      add(cap,shell(3.2,PI/2-1.02,2.04,0,PI*.5),accent,[0,.14,0],[.702,.662,.672]);
      add(cap,new THREE.CylinderGeometry(.5,.5,.045,36,1,false,-PI/2,PI),color,[0,.16,.5],[1.04,1,.9],[.06,0,0],.03);
      add(cap,shell(3.2,0,PI*2,PI*.455,PI*.045),color,[0,.14,0],[.708,.662,.678]);
      add(cap,sphere(.05),color,[0,.8,0]);
      // Parche del frontal: un rayo, sin marca.
      const patch=paint((c,S)=>{c.clearRect(0,0,S,S);c.fillStyle=hatC;c.beginPath();c.ellipse(S/2,S/2,S*.44,S*.32,0,0,7);c.fill();c.lineWidth=S*.045;c.strokeStyle=INK;c.stroke();
        c.fillStyle=light(hatC)?INK:PAPER;c.beginPath();for(const [x,y] of [[.56,.24],[.36,.54],[.49,.54],[.43,.76],[.65,.44],[.52,.44],[.6,.24]])c.lineTo(x*S,y*S);c.closePath();c.fill()},128);
      add(cap,new THREE.PlaneGeometry(.34,.34),new THREE.MeshBasicMaterial({map:patch,transparent:true}),[0,.45,.682],[],[-.16,0,0]).castShadow=false;
    }

    if(hat==='bandana'){
      // Pañuelo de lunares ceñido a la cabeza, con el doblez sobre la frente y el nudo con dos puntas en la nuca.
      const dots=tile((c,S)=>{c.fillStyle=hatC;c.fillRect(0,0,S,S);c.fillStyle=trimC;for(const [x,y] of [[.25,.25],[.75,.75]]){c.beginPath();c.arc(x*S,y*S,S*.11,0,7);c.fill()}},64,14,5);
      cap.rotation.x=-.16;cap.scale.set(wide[0],mane?1.1:1,wide[2]);
      add(cap,shell(2.7,0,PI*2,0,PI*.42),mat(null,dots),[],[.7,.64,.657],[],.022);
      add(cap,shell(2.7,0,PI*2,PI*.335,PI*.09),dark,[],[.716,.652,.672],[],.02).material.side=DOUBLE;
      const knot=ctx.dangle(0,-.02,-.69);
      add(knot,sphere(),color,[],[.1,.085,.075],[],.05);
      for(const side of [-1,1])add(knot,box(3),color,[side*.1,-.15,-.03],[.075,.17,.03],[.25,0,side*.5],.05);
    }

    if(hat==='visera'){
      // Visera: solo la cinta y la pala; por arriba queda el pelo al aire.
      cap.rotation.x=-.14;cap.scale.set(wide[0],1,wide[2]*1.06);
      add(cap,shell(3.2,0,PI*2,PI*.415,PI*.085),color,[0,.14,0],[.705,.6,.675],[],.022).material.side=DOUBLE;
      add(cap,shell(3.2,0,PI*2,PI*.4,PI*.028),accent,[0,.14,0],[.712,.606,.682]).material.side=DOUBLE;
      add(cap,new THREE.CylinderGeometry(.5,.5,.045,36,1,false,-PI/2,PI),color,[0,.15,.52],[1.12,1.5,1.12],[.34,0,0],.03);
      add(cap,new THREE.CylinderGeometry(.5,.5,.012,36,1,false,-PI/2,PI),accent,[0,.108,.505],[1.1,1,1.1],[.34,0,0]);
    }

    if(['vaquero','fedora','pamela','chistera'].includes(hat)){
      tuckHeadband();
      // Sombreros de ala: copa + ala + cinta. La copa va un pelín atrás porque la melena también lo está.
      const band=(r0,r1,h,m=accent)=>add(cap,crown([[r0+.014,0],[r1+.014,h]],{top:2.7}),m,[0,.012,0],[1,1,.95]);
      if(hat==='vaquero'){
        cap.position.set(0,.25,-.02);cap.rotation.x=-.1;
        add(cap,crown([[.73,0],[.7,.2],[.65,.45],[.58,.6],[.34,.66],[0,.66]],{crease:.15,pinch:.16}),color,[],[1,1,.95],[],.025);
        // El ala sube mucho por los lados: va más gruesa y con el contorno fino para que la tinta no la atraviese.
        add(cap,brim(.56,1.06,(x,z,w)=>w**1.3*(.33*(Math.abs(x)/1.06)**2-.05*(z/1.06)**2),.055),color,[],[],[],.012);
        band(.73,.715,.1);
        add(cap,box(3),ctx.gold,[0,.065,.715],[.06,.045,.02]);
      }
      if(hat==='fedora'){
        cap.position.set(0,.25,-.02);cap.rotation.set(-.08,0,-.05);
        add(cap,crown([[.73,0],[.71,.16],[.67,.36],[.6,.47],[.34,.52],[0,.52]],{crease:.11,pinch:.26}),color,[],[1,1,.95],[],.025);
        add(cap,brim(.56,.96,(x,z,w)=>w*(-.07*z/.96+.05*(Math.abs(x)/.96)**2)),color,[],[],[],.025);
        band(.73,.705,.15);
        // Lazo plano de la cinta, a un lado.
        for(const dz of [-.07,.07])add(cap,box(3),accent,[.745,.09,dz],[.02,.06,.07],[0,0,0],.04);
        add(cap,box(3),accent,[.75,.09,0],[.025,.07,.03]);
      }
      if(hat==='pamela'){
        // Pamela de paja: copa redonda, ala ancha que cae con una onda suave y cinta con lazo detrás.
        const straw=k=>tile((c,S)=>{c.fillStyle=hatC;c.fillRect(0,0,S,S);c.fillStyle=shade(hatC,.8);c.fillRect(0,0,S,S*.22)},32,1,k);
        cap.position.set(0,.26,-.02);cap.rotation.x=-.1;
        add(cap,crown([[.73,0],[.72,.14],[.66,.32],[.5,.43],[.24,.48],[0,.48]],{top:2.3}),mat(null,straw(9)),[],[1,1,.95],[],.025);
        add(cap,brim(.56,1.1,(x,z,w)=>w*(-.1*w+.045*Math.sin(3*Math.atan2(x,z)+.6))),mat(null,straw(2.2*9)),[],[],[],.022);
        band(.73,.722,.12);
        for(const side of [-1,1]){add(cap,box(3),accent,[side*.1,.08,-.72],[.1,.065,.03],[0,0,side*.25],.04);add(cap,box(3),accent,[side*.09,-.01,-.76],[.045,.11,.02],[.5,0,side*.35],.04)}
        add(cap,box(3),accent,[0,.08,-.735],[.04,.05,.035]);
      }
      if(hat==='chistera'){
        cap.position.set(0,.31,-.02);cap.rotation.set(-.08,0,-.09);
        add(cap,crown([[.685,0],[.672,.18],[.675,.4],[.7,.57],[.705,.62],[.65,.655],[.3,.665],[0,.665]],{n:2.5,top:2.5}),color,[],[1,1,.95],[],.022);
        add(cap,brim(.52,.9,(x,z,w)=>w*.13*(Math.abs(x)/.9)**2),color,[],[],[],.025);
        band(.685,.676,.17);
      }
    }

    if(hat==='orejas'){
      // Orejas de gato en una diadema. Se apoyan en lo que haya debajo: la cabeza, el afro o un peinado alto. Con cascos
      // no se pone diadema: las orejas van en el arco de los cascos.
      const cans=ctx.has('cascos')||ctx.has('cascos2'),lift={tupe:.63,degradado:.65,rizos:.6,rastas:.6}[hair]||0,buns=hair==='monos';
      cap.remove();
      if(!cans)for(const phi of [0,PI])add(head,shell(HEAD.n,phi-.06,.12,0,PI*.56),color,[0,0,.03],[HEAD.a*1.085,HEAD.b*1.085,HEAD.c*1.085],[],.03).material.side=DOUBLE;
      for(const side of [-1,1]){
        const x=.36,z=buns?.24:cans?-.02:0,n=HEAD.n;
        let y=Math.max(cans?.61:.59,lift,buns?.55:0);
        if(afro)y=afro.y+Math.sqrt(afro.r**2-x*x-(z-afro.z)**2)-.03;
        const ear=new THREE.Group();ear.position.set(side*x,y,z);ear.rotation.set(buns?.2:0,0,-side*(afro?.42:.3));head.add(ear);
        add(ear,new THREE.ConeGeometry(.17,.34,14),color,[0,.13,0],[1,1,.5],[],.05);
        add(ear,new THREE.ConeGeometry(.1,.22,14),accent,[0,.1,.052],[1,1,.3]);
      }
    }

    if(hat==='flores'){
      // Corona de flores: una ramita alrededor de la cabeza (o sobre el afro) con flores de dos colores y hojas.
      cap.remove();
      const wreath=new THREE.Group(),rad=afro?[afro.r,afro.r,afro.r].map(r=>r+.01):[.7,.635,.66],n=afro?2:2.7,theta=PI*(afro?.25:.3),green=mat(ctx.tint(CLOTH.verde,'hatFinish',.7)),leaf=mat(ctx.tint('#4f9a5f','hatFinish',.8));
      if(afro)wreath.position.set(0,afro.y,afro.z);wreath.rotation.x=afro?.34:-.1;head.add(wreath);
      add(wreath,shell(n,0,PI*2,theta-PI*.012,PI*.024),green,[],rad.map(r=>r*1.008)).material.side=DOUBLE;
      // Flor: una esfera aplastada con cinco lóbulos (mirando a +z) y el botón en el centro.
      const flower=sphere(1,30,12),p=flower.attributes.position;
      for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),k=1+.32*Math.cos(5*Math.atan2(y,x));p.setXYZ(i,x*k,y*k,p.getZ(i)*.36)}
      const petals=[color,mat(ctx.tint(PAPER,'hatFinish',.85))],front=new THREE.Vector3(0,0,1),N=8;
      for(let i=0;i<N;i++){
        // Media flor de desfase: así ninguna cae justo en el costado, donde pasa el arco de los cascos.
        const phi=(i+.5)/N*PI*2,{at,normal}=onEgg(rad,n,theta,phi),size=i%2?.105:.125;
        const bloom=add(wreath,flower,petals[i%2],at.map((v,j)=>v+normal.getComponent(j)*.03),[size,size,size],[],.07);bloom.quaternion.setFromUnitVectors(front,normal);
        add(bloom,sphere(.3,12,8),accent,[0,0,.3]);
        const next=onEgg(rad,n,theta+.05,(i+1)/N*PI*2);
        add(wreath,sphere(1,12,8),leaf,next.at.map((v,j)=>v+next.normal.getComponent(j)*.015),[.075,.04,.02],[],.08).quaternion.setFromUnitVectors(front,next.normal);
      }
    }
  });
}
