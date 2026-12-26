// Piezas del avatar: cuello (decisión 0112). Diez collares y pañuelos, todos con extras «cu-…»:
//   hombre: cu-plata (cadena de plata), cu-chapas (chapas militares), cu-bandana (bandana al cuello),
//           cu-cubana (cadena cubana de eslabones) y cu-medallon (medallón dorado con el símbolo ≈);
//   mujer:  cu-choker (gargantilla negra), cu-cuentas (collar de cuentas), cu-luna (colgante de luna),
//           cu-estrella (cadenas con estrella) y cu-diamantes (collar de diamantes).
// La cabeza es tan grande que tapa el cuello y la nuca: de un collar solo se ve la «U» que cae sobre el pecho. Por eso
// aquí no hay aros inclinados (flotaban por delante con unas prendas y se hundían en otras): cada pieza se apoya en la
// superficie real de la prenda, que se mide lanzando rayos desde delante contra el torso (y los aros del plumas), y sus
// extremos suben a esconderse bajo la mandíbula. Vale igual para los dos cuerpos y para cualquier prenda.
export const meta={};
export function build(ctx){
  const {THREE,has,fem,add,mat,flat,up,gold,CLOTH,INK,PAPER}=ctx;
  if(!['plata','chapas','bandana','cubana','medallon','choker','cuentas','luna','estrella','diamantes'].some(id=>has('cu-'+id)))return;
  const V=(x,y,z)=>new THREE.Vector3(x,y,z),L=(man,woman)=>fem?woman:man;
  const metal=color=>new THREE.MeshStandardMaterial({color,roughness:.28,metalness:.6}),silver=metal('#e3e8ee');
  const inkBack=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide});
  // Lo plano que mira de frente (placas, discos, piedras) va con sombreado de cómic: el metal de verdad, sin nada que
  // reflejar, se queda marrón oscuro.
  const gem=mat('#c4eaff'),goldFlat=mat(ctx.GOLD),steel=mat('#dfe5ec');

  // Relieve del pecho: z de la prenda vista de frente en (x, y). No cuentan los brazos (son grupos) ni los cordones de la
  // sudadera (tan finos que harían un escalón): con sudadera, todo va un poco más separado y pasa por encima de ellos.
  ctx.model.updateMatrixWorld(true);
  const solids=up.children.filter(part=>part.isMesh&&!(part.geometry.type==='CylinderGeometry'&&part.geometry.parameters.radiusTop<.03));
  const caster=new THREE.Raycaster(),toBack=V(0,0,-1),clear=ctx.type==='sudadera'?.026:0;
  const probe=(x,y)=>{caster.set(up.localToWorld(V(x,y,3)),toBack);const hit=caster.intersectObjects(solids,false)[0];return hit?up.worldToLocal(hit.point).z:.12};
  // Con plumas se toma lo más saliente de alrededor: así la cadena va de aro en aro en vez de ondular metiéndose en los surcos.
  const depth=ctx.type==='plumas'?(x,y)=>Math.max(...[-.1,-.05,0,.05,.1].map(d=>probe(x,y+d))):probe;
  const on=(x,y,lift=0)=>V(x,y,depth(x,y)+lift+clear);
  // Collar: «U» de ancho w que baja de top (bajo la mandíbula) a low (en el pecho). a = ángulo, de -π/2 a π/2.
  const W=L(.21,.17),TOP=1.27;
  const hangAt=(low,a,w=W,top=TOP)=>[w*Math.sin(a),low+(top-low)*(1-Math.cos(a))];
  const hang=(low,lift,{w=W,top=TOP,arc=Math.PI/2,n=26}={})=>new THREE.CatmullRomCurve3(Array.from({length:n+1},(_,i)=>{const [x,y]=hangAt(low,-arc+2*arc*i/n,w,top);return on(x,y,lift)}));
  const tube=(curve,r,material,line=0)=>{const mesh=add(up,new THREE.TubeGeometry(curve,56,r,8),material);if(line)add(up,new THREE.TubeGeometry(curve,56,r+line,8),inkBack).castShadow=false;return mesh};
  const cord=(low,r,material,options)=>tube(hang(low,r+.004,options),r,material);
  // Colgante: grupo apoyado en el pecho en (0, y), inclinado como la prenda en ese punto.
  const charm=(y,lift=.012)=>{const group=new THREE.Group(),d=.04;group.position.copy(on(0,y,lift));group.rotation.x=Math.max(-.5,Math.min(.3,Math.atan((depth(0,y+d)-depth(0,y-d))/(2*d))));up.add(group);return group};
  // Figura plana con algo de grosor (luna, estrella), a partir de sus puntos [x, y].
  const plate=points=>new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y))),{depth:.16,bevelEnabled:false});
  const star=()=>plate(Array.from({length:10},(_,i)=>{const a=Math.PI/2+i*Math.PI/5,r=i%2?.46:1;return [Math.cos(a)*r,Math.sin(a)*r]}));
  const moon=()=>{const points=[];for(let i=0;i<=20;i++){const a=.83+(Math.PI*2-1.66)*i/20;points.push([Math.cos(a)+.3,Math.sin(a)])}for(let i=0;i<=16;i++){const a=-1.236-(Math.PI*2-2.472)*i/16;points.push([.72+Math.cos(a)*.78,Math.sin(a)*.78])}return plate(points)};
  // Tela apoyada en el pecho: rejilla de nu × nv puntos, at(u, v) → [x, y] con u y v de 0 a 1.
  const drape=(at,nu,nv,lift,material)=>{
    const position=[],uv=[],index=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const [x,y]=at(i/nu,j/nv),p=on(x,y,lift);position.push(p.x,p.y,p.z);uv.push(i/nu,1-j/nv)}
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+nu+1;index.push(a,b,a+1,a+1,b,b+1)}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(index);geometry.computeVertexNormals();
    material.side=THREE.DoubleSide;return add(up,geometry,material);
  };

  // --- Metal fino
  if(has('cu-plata'))cord(L(.99,1.02),.017,silver);
  if(has('cu-luna')){
    const low=L(.98,1.07),S=L(.085,.075),pendant=charm(low-S);cord(low,.011,gold);
    add(pendant,moon(),goldFlat,[-.014,-.012,0],[S,S,.07],[0,0,-.45],.1);
  }
  if(has('cu-estrella')){
    // Tres vueltas: una corta pegada al cuello, otra media con bolitas y la larga con la estrella.
    const low=L(.97,1.04),S=L(.085,.075),pendant=charm(low-S*.92);
    cord(L(1.12,1.14),.012,gold,{w:W*.9});cord(low+.07,.01,gold,{w:W*.96});cord(low,.011,gold);
    for(const a of [-.62,0,.62]){const [x,y]=hangAt(low+.07,a,W*.96);add(up,ctx.sphere(.02,12,8),gold,on(x,y,.02).toArray())}
    add(pendant,star(),goldFlat,[0,-.004,0],[S,S,.07],[],.1);
  }
  if(has('cu-chapas')){
    // Cadena de bolas y dos placas con el borde de goma negro, una montada sobre la otra.
    const low=L(.95,.98),tags=charm(low-.085,.014);cord(low,.012,silver);
    for(const [x,rz,z] of [[-.026,.2,0],[.03,-.16,.017]]){
      const tag=add(tags,ctx.box(6),steel,[x,0,z],[.044,.07,.008],[0,0,rz],.13);
      add(tag,new THREE.CircleGeometry(.14,12),flat(INK),[0,.72,1.02]).castShadow=false;
      for(const y of [.2,-.1,-.4])add(tag,new THREE.PlaneGeometry(1.1,.09),flat('#9aa3ad'),[0,y,1.02]).castShadow=false;
    }
  }
  if(has('cu-diamantes')){
    // Hilo de plata con piedras que crecen hacia el centro y una lágrima colgando.
    const low=L(1,1.03),curve=hang(low,.02),drop=charm(low-.062,.03);tube(curve,.01,silver);
    for(let i=-6;i<=6;i++){const p=curve.getPointAt(.5+i*.052),size=.034-Math.abs(i)*.0022;add(up,new THREE.OctahedronGeometry(size),gem,[p.x,p.y,p.z+.008],[1,1,.7],[0,0,Math.PI/4],.16)}
    add(drop,new THREE.OctahedronGeometry(.05),gem,[],[.8,1.25,.6],[],.12);
  }

  // --- Metal gordo
  if(has('cu-cubana')){
    // Eslabones anchos y aplastados, cada uno girado al revés que el anterior: es lo que da el dibujo de trenza.
    const low=L(.98,1.01),r=.036,curve=hang(low,.02,{arc:1.36}),n=Math.round(curve.getLength()/(r*1.55)),link=new THREE.TorusGeometry(r,.014,8,16),m=new THREE.Matrix4(),z=V(0,0,1);
    for(let i=0;i<=n;i++){
      const p=curve.getPointAt(i/n),t=curve.getTangentAt(i/n),b=z.clone().cross(t).normalize(),mesh=add(up,link,gold,p.toArray(),[1.3,1,1]);
      mesh.quaternion.setFromRotationMatrix(m.makeBasis(t,b,t.clone().cross(b))).multiply(new THREE.Quaternion().setFromAxisAngle(V(1,0,0),i%2?.6:-.6));
    }
  }
  if(has('cu-medallon')){
    // Cordón grueso y un disco dorado con el ≈ del juego grabado en tinta.
    const low=L(.97,1),R=L(.105,.09),disc=charm(low-R*.92,.02);cord(low,.021,gold);
    add(disc,new THREE.CylinderGeometry(R,R,.03,32),goldFlat,[],[],[Math.PI/2,0,0],.07);
    const face=ctx.paint((c,S)=>{
      c.clearRect(0,0,S,S);c.strokeStyle=INK;c.lineCap='round';c.lineWidth=S*.035;c.beginPath();c.arc(S/2,S/2,S*.41,0,7);c.stroke();
      c.lineWidth=S*.085;for(const dy of [-.11,.11]){const y=S*(.5+dy),w=S*.44;c.beginPath();c.moveTo(S/2-w/2,y);c.bezierCurveTo(S/2-w/4,y-w*.3,S/2-w/8,y+w*.3,S/2,y);c.bezierCurveTo(S/2+w/8,y-w*.3,S/2+w/4,y+w*.3,S/2+w/2,y);c.stroke()}
    },128);
    add(disc,new THREE.CircleGeometry(R,32),new THREE.MeshBasicMaterial({map:face,transparent:true,alphaTest:.05}),[0,0,.02]).castShadow=false;
  }

  // --- Tela
  if(has('cu-choker')){
    // Cinta negra ceñida justo bajo la barbilla (más arriba la tapa la cabeza), con una anilla plateada.
    const low=1.13,h=.052,w=W*1.02,band=(u,v)=>{const a=(u-.5)*Math.PI,[x,y]=hangAt(low,a,w),k=(v-.5)*h;return [x+Math.sin(a)*k,y-Math.cos(a)*k]};
    drape(band,22,2,.012,mat(CLOTH.negro));
    const loop=charm(low-h/2-.03,.016);add(loop,ring(.03,.009),silver);
    for(const a of [-.95,-.55,-.2,.2,.55,.95]){const [x,y]=hangAt(low,a,w);add(up,ctx.sphere(.014,10,8),steel,on(x,y,.018).toArray(),[1,1,.6])}
  }
  if(has('cu-bandana')){
    // Pañuelo en pico sobre el pecho: rollo arriba (bajo la barbilla), triángulo de lunares y pespunte de tinta en el borde.
    const w=L(.23,.185),tip=L(.9,.95),top=u=>1.27-.085*(1-(2*u-1)**2),dots=ctx.paint((c,S)=>{
      c.fillStyle=CLOTH.rojo;c.fillRect(0,0,S,S);c.fillStyle=PAPER;for(let i=0;i<7;i++)for(let j=0;j<7;j++){c.beginPath();c.arc((i+(j%2)/2+.25)*S/7,(j+.5)*S/7,S/46,0,7);c.fill()}
    },128);
    const cloth=(u,v)=>[(2*u-1)*w*(1-v),top(u)+(tip-top(u))*v];
    drape(cloth,14,14,.016,mat(null,dots));
    const edge=new THREE.CatmullRomCurve3([0,.2,.4,.6,.8,.93,1,.93,.8,.6,.4,.2,0].map((v,i)=>{const [x,y]=cloth(i<6?0:1,v);return on(x,y,.02)}),false,'catmullrom',.1);
    tube(edge,.008,flat(INK)).castShadow=false;
    tube(new THREE.CatmullRomCurve3(Array.from({length:15},(_,i)=>on((i/7-1)*w,top(i/14),.034))),.034,mat(shade(CLOTH.rojo,.9)),.008);
  }

  // --- Cuentas
  if(has('cu-cuentas')){
    const r=.031,curve=hang(L(.99,1.02),r*.9,{arc:1.4}),n=Math.round(curve.getLength()/(r*2.02)),colors=['coral','amarillo','menta','azul','lila','rosa'].map(name=>mat(CLOTH[name])),bead=ctx.sphere(r,14,10);
    for(let i=0;i<=n;i++)add(up,bead,colors[i%colors.length],curve.getPointAt(i/n).toArray(),[],[],.1);
  }
  function ring(r,tube_){return new THREE.TorusGeometry(r,tube_,8,24)}
  function shade(hex,k){return ctx.shade(hex,k)}
}
