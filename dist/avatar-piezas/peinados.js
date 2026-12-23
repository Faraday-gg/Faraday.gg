// Peinados añadidos (decisión 0112). Doce: seis de hombre (tazon, raya, undercut, samurai, pegadas, pincho) y seis de
// mujer (garcon, lateral, shag, mono-bajo, boxeadora, rizada). buildModel pone el casquete de pelo (y, en mujer, las piezas
// de la receta de meta.femHair); build añade lo propio de cada uno. Igual que los peinados de siempre, con un gorro que
// tapa (covered) solo asoma lo de abajo y un flequillo bajo, y con la capucha puesta (hooded) solo el flequillo.
export const meta={
  fadedHair:{undercut:1,pegadas:1},
  femHair:{garcon:{nape:1},lateral:{fringe:'lado'},shag:{fringe:'cortina'},'mono-bajo':{fringe:'cortina'},boxeadora:{},rizada:{}}
};
const MEN={tazon:1,raya:1,undercut:1,samurai:1,pegadas:1,pincho:1},WOMEN={garcon:1,lateral:1,shag:1,'mono-bajo':1,boxeadora:1,rizada:1};

export function build(ctx){
  const {THREE,add,head,hair,hairM,hairC,HEAD,O,box,sphere,capsule,ring,shell,mat,shade,covered,hooded,CLOTH}=ctx;
  if(!(ctx.fem?WOMEN:MEN)[hair])return;
  const low=covered||hooded,PI=Math.PI,V=(x,y,z)=>new THREE.Vector3(x,y,z),dark=()=>mat(shade(hairC,.62));
  // Punto de la superficie de la cabeza en una dirección (out > 1 = por fuera).
  const P=(dx,dy,dz,out=1)=>{const k=(Math.abs(dx/HEAD.a)**HEAD.n+Math.abs(dy/HEAD.b)**HEAD.n+Math.abs(dz/HEAD.c)**HEAD.n)**(-1/HEAD.n)*out;return [dx*k,dy*k,dz*k]};
  // Punto de una hilera que va de la frente a la nuca: side = ángulo hacia el lado, turn = vuelta desde la frente (π/2 = coronilla).
  const row=(side,turn,out)=>P(Math.sin(side),Math.cos(side)*Math.sin(turn),Math.cos(side)*Math.cos(turn),out);
  // Mechón en punta: cono con la base hundida en el pelo, apuntando hacia dir.
  const pin=(position,dir,size,sink=.1,line=.05,wide=1)=>{
    const u=V(...dir).normalize(),h=.3*size,mesh=add(head,new THREE.ConeGeometry(.1*size*wide,h,8),hairM,[position[0]+u.x*(h/2-sink*size),position[1]+u.y*(h/2-sink*size),position[2]+u.z*(h/2-sink*size)],[1,1,.75],[],line);
    mesh.quaternion.setFromUnitVectors(V(0,1,0),u);return mesh;
  };
  // Trenza pegada al cráneo: un tubo que sigue los puntos, con el grosor a saltos para que se lean los nudos.
  const braid=(points,r,knots,line=.02)=>{
    const curve=new THREE.CatmullRomCurve3(points.map(p=>V(...p))),seg=points.length*5,sides=8,geometry=new THREE.TubeGeometry(curve,seg,r,sides,false),p=geometry.attributes.position,c=V(),v=V();
    for(let j=0;j<=seg;j++){curve.getPointAt(j/seg,c);const k=.78+.4*Math.abs(Math.sin(j/seg*PI*knots));for(let i=0;i<=sides;i++){const at=j*(sides+1)+i;v.fromBufferAttribute(p,at).sub(c).multiplyScalar(k).add(c);p.setXYZ(at,v.x,v.y,v.z)}}
    geometry.computeVertexNormals();return add(head,geometry,hairM,[],[],[],line);
  };
  const rows=(side,from,to,n,out,spread=0)=>Array.from({length:n},(_,i)=>{const t=i/(n-1);return row(side+Math.sign(side)*spread*t*t,from+(to-from)*t,i?out:out*.96)});

  // ---------- Hombre
  if(hair==='tazon'){
    // Tazón: una campana de pelo recta por encima de las cejas y de las orejas; la nuca la tapa el casquete.
    if(!low)add(head,shell(2.8,0,PI*2,0,PI*.385),hairM,[0,.035,0],[HEAD.a*1.12,HEAD.b*1.1,HEAD.c*1.12],[],.022).material.side=THREE.DoubleSide;
    else add(head,box(3),hairM,[0,.25,.52],[.47,.07,.09],[.16,0,0],O);
  }
  if(hair==='raya'){
    // Raya al lado: la masa de pelo peinada hacia un lado deja un escalón (la raya) sobre la sien contraria.
    if(!low){
      add(head,box(3),hairM,[.1,.5,-.03],[.5,.15,.47],[0,0,-.07],O);
      add(head,box(3),hairM,[.13,.43,.4],[.45,.13,.2],[.3,0,-.2],O);
      add(head,box(3),hairM,[-.5,.36,-.02],[.1,.13,.4],[0,0,.25],O);
    }else add(head,box(3),hairM,[.1,.25,.51],[.4,.075,.09],[.14,.1,-.16],O);
  }
  if(hair==='undercut'){
    // Undercut: lados rapados (meta.fadedHair), el pelo largo arriba y un mechón que cae por delante de una sien, sin tapar el ojo.
    if(!low){
      add(head,box(4),hairM,[.03,.5,-.02],[.43,.17,.48],[0,0,-.06],O);
      add(head,box(3),hairM,[.2,.45,.4],[.38,.14,.2],[.25,.2,-.38],O);
      add(head,box(3),hairM,[.5,.2,.42],[.13,.3,.1],[.05,.75,-.2],O);
    }else pin([.47,.17,.47],[.12,-1,.05],.85,.1,.06);
  }
  if(hair==='samurai'){
    // Moño samurái: el pelo tirante hacia atrás y un moño bajo atado con un cordón, con el penacho hacia arriba.
    if(!low)add(head,box(3),hairM,[0,.46,-.1],[.34,.17,.48],[],O);
    if(!hooded){
      const y=covered?-.22:-.1;
      add(head,sphere(.17),hairM,[0,y,-.7],[],[],.05);
      add(head,ring(.1,.03),mat(CLOTH.rojo),[0,y,-.6],[1,1,1],[],.06);
      if(!covered)pin([0,y+.13,-.7],[0,1,-.3],1.1,.12);
    }
  }
  if(hair==='pegadas'&&!hooded){
    // Trenzas pegadas: siete hileras de la frente a la nuca sobre el cuero cabelludo a la vista (meta.fadedHair), cada una
    // rematada con una cuenta. Con gorro, solo el tramo de la nuca.
    for(let i=-3;i<=3;i++){
      const points=rows(i*.24||.0001,covered?PI*1.02:PI*.17,PI*1.22,covered?5:14,1.05);
      braid(points,.05,covered?3:11);add(head,sphere(.058,12,8),hairM,points[points.length-1],[],[],.07);
    }
  }
  if(hair==='pincho'){
    // Pelo pincho: mechones grandes hacia arriba y hacia fuera, y tres puntas cortas en la frente.
    if(!low)for(const [x,y,z,size] of [[0,1,.05,2.1],[-.5,1,.1,1.8],[.5,1,.1,1.8],[-1,.7,0,1.6],[1,.7,0,1.6],[0,.85,.6,1.6],[-.55,.75,.6,1.35],[.55,.75,.6,1.35],[0,.85,-.7,1.8],[-.65,.6,-.7,1.6],[.65,.6,-.7,1.6],[0,.15,-1,1.5],[-.85,.2,-.65,1.35],[.85,.2,-.65,1.35]])
      pin(P(x,y,z),[x*.8,y+.55,z*.8],size);
    else if(covered)for(const [x,size] of [[0,1.2],[-.6,1],[.6,1]])pin(P(x,-.22,-1),[x*.7,-.45,-1],size,.12);
    for(const [x,rz,size] of [[-.25,.45,.8],[0,.05,.95],[.25,-.4,.8]])ctx.spike(x,low?.21:.3,.57,PI-.3,rz,size*(low?.75:1));
  }

  // ---------- Mujer
  if(hair==='garcon'){
    // Garçon: nuca corta (receta), tupé peinado hacia arriba y a un lado, y patillas en punta.
    if(!low){
      add(head,box(3),hairM,[.05,.5,-.04],[.48,.15,.45],[0,0,-.06],O);
      add(head,box(3),hairM,[.1,.6,.3],[.38,.18,.25],[-.42,0,-.14],O);
    }else add(head,box(3),hairM,[.1,.25,.51],[.4,.075,.09],[.14,.1,-.18],O);
    if(!hooded)for(const side of [-1,1])pin([side*.615,.12,.14],[side*.1,-1,.1],.62,.1,.06);
  }
  if(hair==='lateral'&&!hooded){
    // Coleta lateral: recogida sobre una oreja con un coletero y caída por delante del hombro.
    const tail=ctx.dangle(.63,covered?-.02:.2,-.1);
    add(tail,sphere(.14),hairM,[],[],[],.06);
    add(tail,ring(.1,.04),mat(CLOTH.coral),[.08,-.12,.01],[1,1,1],[PI/2,-.5,0],.06);
    add(tail,capsule(.125,.5),hairM,[.17,-.5,.04],[1,1,.85],[.06,0,.2],.06);
    add(tail,sphere(.1),hairM,[.25,-.86,.07],[1,1.3,.85],[0,0,.2],.06);
  }
  if(hair==='shag'&&!hooded){
    // Corte shag: melena a capas con las puntas abiertas hacia fuera y la nuca más larga. La falda de pelo es como la de
    // FEM_HAIR, pero con gorro empieza más abajo: la de la receta asoma a través de la gorra.
    add(head,shell(2.8,PI/2+.8,PI*2-1.6,PI*(covered?.45:.27),PI*(covered?.32:.5)),hairM,[0,.02,-.03],[HEAD.a*1.13,HEAD.b*1.1,HEAD.c*1.1],[],.02).material.side=THREE.DoubleSide;
    for(let i=0;i<7;i++){const a=PI*i/6,x=Math.cos(a),z=-Math.sin(a);pin([x*.62,-.36,z*.52-.04],[x*.8,-1,z*.8],i%2?2:1.7,.16,.05,1.25)}
    for(const x of [-.24,0,.24])pin([x,-.5,-.5],[x*.4,-1,-.22],x?1.9:2.2,.16,.05,1.2);
    for(const side of [-1,1])pin([side*.64,-.08,-.08],[side,-.55,-.1],1.6,.16,.05,1.2);
    if(!covered){add(head,box(3),hairM,[0,.47,-.06],[.5,.16,.47],[],O);for(const [x,z] of [[-.3,0],[.3,0],[0,-.34]])pin([x,.56,z],[x*2.2,1,z*2.2-.3],1.5,.16,.05,1.2)}
  }
  if(hair==='mono-bajo'&&!hooded){
    // Moño bajo: recogido en la nuca con un coletero y dos mechones sueltos por delante de las orejas.
    const y=covered?-.25:-.2;
    add(head,sphere(.21),hairM,[0,y,-.66],[],[],.05);
    add(head,ring(.12,.035),mat(CLOTH.coral),[0,y+.02,-.54],[1,1,1],[.1,0,0],.06);
    for(const side of [-1,1])add(head,capsule(.045,.3),hairM,[side*.615,-.12,.2],[1,1,.8],[.05,0,side*.06],.08);
  }
  if(hair==='boxeadora'&&!hooded){
    // Trenzas de boxeadora: dos trenzas gruesas pegadas de la frente a la nuca, que siguen sueltas por delante de los hombros.
    for(const side of [-1,1]){
      const points=rows(side*.36,covered?PI:PI*.17,PI*1.16,covered?5:13,1.06,.26),end=points[points.length-1];
      braid(points,.085,covered?2.5:8,.025);
      const loose=ctx.dangle(end[0],end[1],end[2]);
      for(let i=0;i<8;i++)add(loose,sphere(.1-i*.005),hairM,[side*i*.012,-i*.115,Math.min(i,4)*.05],[],[],.06);
      add(loose,sphere(.055),mat(CLOTH.coral),[side*.1,-.9,.2]);
    }
    if(!covered)add(head,box(3),dark(),[0,.56,-.02],[.012,.06,.4]).castShadow=false;
  }
  if(hair==='rizada'){
    // Melena rizada con volumen: coronas de rizos que se abren hacia abajo, y unos rizos pequeños en la frente. Con gorro,
    // la corona de las orejas baja para no tocar el ala ni la visera.
    const curl=(x,y,z,r)=>add(head,sphere(r,18,12),hairM,[x,y,z],[],[],.06);
    if(!hooded)for(const [y,rx,rz,r,from] of [[-.5,.72,.56,.2,0],covered?[-.27,.76,.6,.2,0]:[-.14,.78,.62,.22,0],[.26,.7,.62,.23,covered?9:0]])for(let i=from;i<7;i++){const a=PI*i/6;curl(Math.cos(a)*rx,y+(i%2)*.05,-Math.sin(a)*rz-.06,r)}
    if(!low)for(const [x,y,z] of [[0,.64,-.1],[-.36,.56,-.24],[.36,.56,-.24],[-.3,.6,.18],[.3,.6,.18]])curl(x,y,z,.25);
    for(const x of [-.27,0,.27])curl(x,low?.25:.37+(x?0:.03),low?.55:.53,low?.085:.13);
  }
}
