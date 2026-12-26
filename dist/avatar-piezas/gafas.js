// Piezas del avatar: gafas (decisión 0112). Diez modelos que se activan con extras `gf-…`:
//   de ver   → gf-pasta (cuadradas de pasta), gf-transp (pasta rosa translúcida), gf-finas (al aire, años 2000),
//              gf-cadenita (ovaladas doradas con cadenita de perlas), gf-3d (de cartón, rojo y azul);
//   opacas   → gf-estrella, gf-pixel, gf-escudo (pantalla de espejo), gf-soldador y gf-nieve (las dos con cinta).
// buildModel ya ha dibujado los ojos antes de llamar aquí. Las de ver van un poco separadas de la cara (z ≈ .65) para
// que ni el párpado ni las pestañas atraviesen la montura; las opacas quitan ojos, párpados y pestañas (blind), igual
// que hace buildModel con sus gafas de sol. Las patillas no son rectas: rodean la cabeza hasta apoyarse en la oreja.
export const meta={};
const IDS=['gf-pasta','gf-transp','gf-finas','gf-cadenita','gf-3d','gf-estrella','gf-pixel','gf-escudo','gf-soldador','gf-nieve'];
export function build(ctx){
  const id=IDS.find(ctx.has);if(!id)return;
  const {THREE,add,flat,mat,head,HEAD,INK,PAPER,CLOTH,paint}=ctx,PI=Math.PI;
  const EX=.215,EY=-.04,Z=.652; // centro de cada ojo y plano de las monturas
  // Punto del contorno de la cabeza a la altura y, en la dirección t (0 = delante, π/2 = lado, π = nuca), ampliado «out».
  const surf=(t,y=0,out=1)=>{const m=Math.max(.02,1-Math.abs(y/HEAD.b)**HEAD.n),k=(m/(Math.abs(Math.sin(t)/HEAD.a)**HEAD.n+Math.abs(Math.cos(t)/HEAD.c)**HEAD.n))**(1/HEAD.n)*out;return [Math.sin(t)*k,y,Math.cos(t)*k]};
  const smooth=(a,b,x)=>{const k=Math.min(1,Math.max(0,(x-a)/(b-a)));return k*k*(3-2*k)};
  const both=material=>{material.side=THREE.DoubleSide;return material};
  const still=mesh=>{mesh.castShadow=false;return mesh};
  const metal=color=>new THREE.MeshStandardMaterial({color,roughness:.3,metalness:.72});
  // Melena que cae por los lados (falda de pelo de buildModel): las cintas y la cadenita pasan por fuera de ella.
  const mane=head.children.some(part=>part.isMesh&&Math.abs(part.scale.x-HEAD.a*1.13)<1e-4);
  // Gafas opacas: fuera ojos, párpados (los vuelve a enseñar la animación, por eso se quitan) y pestañas.
  const blind=()=>{
    for(const eye of ctx.eyes)head.remove(eye);
    for(const part of [...head.children]){
      if(!part.isMesh)continue;const {x,y,z}=part.position;
      const lid=part.material===ctx.skin&&Math.abs(part.scale.z-.04)<1e-6&&z>.4;
      const lash=part.material===ctx.ink&&part.geometry.type==='CapsuleGeometry'&&Math.abs(part.scale.z-.6)<1e-6&&y>-.1&&y<.13&&z>.4&&Math.abs(x)>.2;
      if(lid||lash)head.remove(part);
    }
  };
  // Patilla: tubo desde la bisagra [x,y,z] que rodea la cabeza y acaba en un gancho detrás de la oreja. tall la aplana (cartón).
  const temple=(material,side,[x,y,z],{r=.011,tall=1,out=1.07,ear=.078}={})=>{
    const t0=Math.atan2(x,z)+.16,points=[new THREE.Vector3(side*x,y,z)],N=7;
    for(let i=0;i<=N;i++){const [px,py,pz]=surf(t0+(1.62-t0)*i/N,y+(ear-y)*i/N,out);points.push(new THREE.Vector3(side*px,py,pz))}
    const [hx,hy,hz]=surf(1.82,ear-.07,out-.02);points.push(new THREE.Vector3(side*hx,hy,hz));
    const curve=new THREE.CatmullRomCurve3(points),S=28,R=6,geometry=new THREE.TubeGeometry(curve,S,r,R),p=geometry.attributes.position;
    if(tall!==1)for(let i=0;i<=S;i++){const cy=curve.getPointAt(i/S).y;for(let j=0;j<=R;j++){const n=i*(R+1)+j;p.setY(n,cy+(p.getY(n)-cy)*tall)}}
    return add(head,geometry,material);
  };
  const temples=(material,at,options)=>{for(const side of [-1,1])temple(material,side,at,options)};
  // Formas planas: rectángulo redondeado y estrella; rim las convierte en montura con grosor (contorno con agujero).
  const rrect=(w,h,r,path=new THREE.Shape(),cx=0,cy=0)=>{const x=cx-w/2,y=cy-h/2;path.moveTo(x+r,y);path.lineTo(x+w-r,y);path.quadraticCurveTo(x+w,y,x+w,y+r);path.lineTo(x+w,y+h-r);path.quadraticCurveTo(x+w,y+h,x+w-r,y+h);path.lineTo(x+r,y+h);path.quadraticCurveTo(x,y+h,x,y+h-r);path.lineTo(x,y+r);path.quadraticCurveTo(x,y,x+r,y);return path};
  const star=(R,path=new THREE.Shape(),k=.52)=>{for(let i=0;i<10;i++){const a=PI/2+i*PI/5,q=i%2?R*k:R;path[i?'lineTo':'moveTo'](Math.cos(a)*q,Math.sin(a)*q)}path.closePath();return path};
  const rim=(outer,holes,depth=.03)=>{outer.holes.push(...holes);const geometry=new THREE.ExtrudeGeometry(outer,{depth,bevelEnabled:false,curveSegments:8});geometry.translate(0,0,-depth/2);return geometry};
  // Banda pegada al contorno de la cabeza, de t0 a t1, entre las alturas top(t) y bot(t). La textura va de lado a lado (u)
  // y de abajo arriba (v). walls son sus cantos (de inner a out), para que de perfil tenga grosor.
  const band=(t0,t1,top,bot,out,W=56,H=3)=>{
    const position=[],uv=[],index=[],o=typeof out==='function'?out:()=>out;
    for(let i=0;i<=W;i++){const t=t0+(t1-t0)*i/W,a=top(t),b=bot(t);for(let j=0;j<=H;j++){position.push(...surf(t,b+(a-b)*j/H,o(t)));uv.push(i/W,j/H)}}
    for(let i=0;i<W;i++)for(let j=0;j<H;j++){const a=i*(H+1)+j,b=a+H+1;index.push(a,b,a+1,b,b+1,a+1)}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(index);geometry.computeVertexNormals();return geometry;
  };
  const walls=(t0,t1,top,bot,inner,out,W=56)=>{
    const position=[],index=[];
    for(let i=0;i<=W;i++){const t=t0+(t1-t0)*i/W,a=top(t),b=bot(t);position.push(...surf(t,a,inner),...surf(t,a,out),...surf(t,b,out),...surf(t,b,inner))}
    for(let i=0;i<W;i++){const a=i*4,b=a+4;index.push(a,a+1,b,a+1,b+1,b,a+2,a+3,b+2,a+3,b+3,b+2)}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setIndex(index);geometry.computeVertexNormals();return geometry;
  };
  // Silueta de pantalla: superelipse de medio ancho tm y media altura H centrada en yc, con muesca para la nariz.
  const screen=(tm,H,yc,notch=0,p=4)=>{const h=t=>H*Math.max(0,1-Math.abs(t/tm)**p)**(1/p);return [t=>yc+h(t),t=>yc-h(t)+notch*Math.exp(-((t/.13)**2))*h(t)/H]};
  // Lente de espejo: degradado en diagonal, brillos y borde de tinta arriba y abajo (el contorno va pintado).
  const mirror=(colors,edge=.07)=>paint((c,S)=>{
    const g=c.createLinearGradient(0,0,S,S*.6);colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));c.fillStyle=g;c.fillRect(0,0,S,S);
    c.fillStyle='rgba(255,255,255,.5)';for(const [x,w] of [[.2,.05],[.27,.02],[.68,.035]]){c.beginPath();c.moveTo(x*S,S);c.lineTo((x+w)*S,S);c.lineTo((x+w+.1)*S,0);c.lineTo((x+.1)*S,0);c.fill()}
    c.fillStyle=INK;c.fillRect(0,0,S,S*edge);c.fillRect(0,S*(1-edge),S,S*edge);
  },128);
  // Cinta elástica alrededor de la cabeza, desde los bordes de las gafas (t = ±from). Pasa por encima de las orejas y del pelo.
  const strap=(from,color,line,y=-.03,h=.046)=>{
    const far=mane?1.17:1.118,out=t=>1.09+(far-1.09)*smooth(from,from+.3,Math.min(t,2*PI-t));
    const texture=paint((c,S)=>{c.fillStyle=color;c.fillRect(0,0,S,S);c.fillStyle=line;c.fillRect(0,S*.42,S,S*.16);c.fillStyle=INK;c.fillRect(0,0,S,S*.1);c.fillRect(0,S*.9,S,S*.1)},64);
    add(head,band(from,2*PI-from,()=>y+h,()=>y-h,out,72,1),both(mat(null,texture)));
  };

  if(id==='gf-pasta'||id==='gf-transp'){
    // Pasta gruesa: cuadradas negras con remaches, o redondeadas de pasta rosa translúcida con la lente apenas teñida.
    const clear=id==='gf-transp',frame=clear?flat('#ff5c93',.74):flat(INK),[w,h,r,t]=clear?[.32,.3,.125,.036]:[.31,.285,.06,.034],Y=EY+.008;
    for(const side of [-1,1]){
      add(head,rim(rrect(w,h,r),[rrect(w-2*t,h-2*t,Math.max(.02,r-t),new THREE.Path())]),frame,[side*EX,Y,Z]);
      if(clear)still(add(head,new THREE.ShapeGeometry(rrect(w-2*t,h-2*t,r-t)),flat('#ffd3e2',.28),[side*EX,Y,Z-.004]));
      else for(const dy of [.012,-.016])still(add(head,new THREE.CircleGeometry(.009,10),flat('#dfe4ea'),[side*(EX+w/2-.022),Y+h/2-.034+dy,Z+.0155]));
    }
    add(head,new THREE.BoxGeometry(2*(EX-w/2)+.02,.03,.026),frame,[0,Y+.05,Z]);
    temples(frame,[EX+w/2-.012,Y+.07,Z],{r:.014});
  }
  if(id==='gf-finas'){
    // Años 2000: lentes estrechas al aire, teñidas de azul, con puente y patillas de metal fino.
    const steel=metal('#dfe4ea'),lens=paint((c,S)=>{const g=c.createLinearGradient(0,0,0,S);g.addColorStop(0,'#2f7fe0');g.addColorStop(1,'#9fe0ff');c.fillStyle=g;c.fillRect(0,0,S,S)},32);
    for(const side of [-1,1]){
      const glass=new THREE.ShapeGeometry(rrect(.28,.135,.035));{const p=glass.attributes.position,uv=glass.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,.5,p.getY(i)/.135+.5)}
      still(add(head,glass,new THREE.MeshBasicMaterial({map:lens,transparent:true,opacity:.62}),[side*EX,EY-.005,Z]));
      add(head,new THREE.BoxGeometry(.03,.022,.022),steel,[side*(EX+.14),EY+.012,Z]);
    }
    add(head,new THREE.BoxGeometry(2*(EX-.14)+.016,.014,.014),steel,[0,EY+.012,Z+.004]);
    temples(steel,[EX+.15,EY+.012,Z],{r:.008});
  }
  if(id==='gf-cadenita'){
    // Ovaladas doradas con cadenita de perlas: cuelga de cada patilla, de la bisagra a la oreja.
    const gold=ctx.gold,pearl=mat(PAPER);
    for(const side of [-1,1]){
      add(head,ctx.ring(.14,.012),gold,[side*EX,EY+.005,Z],[1.08,.95,1]);
      still(add(head,new THREE.CircleGeometry(.14,24),flat('#fff3c9',.2),[side*EX,EY+.005,Z-.003],[1.08,.95,1]));
      const N=12,far=mane?1.2:1.12;
      for(let i=0;i<=N;i++){const k=i/N,sag=Math.sin(k*PI),[x,y,z]=surf(.62+k*.98,EY+.07-.02*k-.3*sag,1.075+(far-1.075)*sag);add(head,ctx.sphere(.026,10,8),pearl,[side*x,y,z])}
    }
    add(head,new THREE.BoxGeometry(2*(EX-.151)+.02,.014,.014),gold,[0,EY+.02,Z]);
    temples(gold,[EX+.15,EY+.03,Z],{r:.009});
  }
  if(id==='gf-3d'){
    // De cine antiguo: una tira de cartón blanco con dos ventanas, una roja y otra azul. Detrás, la misma tira en tinta hace de contorno.
    const W=.72,H=.235,hx=.185,hw=.215,hh=.14,paper=flat(PAPER);
    const card=(grow)=>rim(rrect(W+grow,H+grow,.035+grow/2),[-1,1].map(side=>rrect(hw-grow,hh-grow,.02,new THREE.Path(),side*hx,0)),.014);
    add(head,card(.024),flat(INK),[0,EY,Z-.006]);add(head,card(0),paper,[0,EY,Z]);
    for(const side of [-1,1])still(add(head,new THREE.ShapeGeometry(rrect(hw,hh,.02)),flat(side<0?'#e5383b':'#1fb6e8',.66),[side*hx,EY,Z-.002]));
    temples(flat('#efe9da'),[W/2-.01,EY+.03,Z-.004],{r:.011,tall:3.4});
  }
  if(id==='gf-estrella'){
    // De sol con forma de estrella: montura amarilla con contorno de tinta y lente rosa opaca.
    blind();const frame=flat(CLOTH.amarillo),R=.215;
    for(const side of [-1,1]){
      still(add(head,new THREE.ShapeGeometry(star(R*1.1)),flat(INK),[side*.222,EY+.005,Z-.016]));
      add(head,rim(star(R),[star(R*.66,new THREE.Path())],.028),frame,[side*.222,EY+.005,Z]);
      still(add(head,new THREE.ShapeGeometry(star(R*.68)),flat('#ff4f8b'),[side*.222,EY+.005,Z+.004]));
      still(add(head,new THREE.PlaneGeometry(.016,.085),flat(PAPER,.85),[side*.222-.035,EY+.02,Z+.009],[],[0,0,-.6]));
    }
    add(head,new THREE.BoxGeometry(.11,.026,.022),flat(INK),[0,EY+.01,Z-.006]);
    temples(flat(INK),[.36,EY+.03,Z-.008],{r:.012});
  }
  if(id==='gf-pixel'){
    // De sol «píxel»: escalera de cuadrados negros con dos brillos blancos por lente.
    blind();const u=.049,frame=flat(INK),glint=flat(PAPER),top=EY+.105;
    add(head,new THREE.BoxGeometry(15*u,u,.03),frame,[0,top-u/2,Z]);
    for(const side of [-1,1]){
      // [fila, primera columna, última columna] contadas desde el centro
      for(const [row,c0,c1] of [[1,1,6],[2,1,6],[3,2,5],[4,3,4]])add(head,new THREE.BoxGeometry((c1-c0+1)*u,u+.002,.03),frame,[side*(c0+c1)/2*u,top-(row+.5)*u,Z]);
      for(const [row,col] of [[1,2],[2,3]])still(add(head,new THREE.PlaneGeometry(u*.9,u*.9),glint,[(side*3.5-1.5+col-1)*u,top-(row+.5)*u,Z+.0165]));
    }
    temples(frame,[7.2*u,top-u/2,Z],{r:.014,tall:1.3,ear:.085});
  }
  if(id==='gf-escudo'){
    // Pantalla futurista: una sola lente de espejo que envuelve la cara, con el canto en tinta.
    blind();const [top,bot]=screen(1.04,.135,EY+.012,.055),lens=mirror(['#ff5fa2','#b78bff','#49d6ff','#7bffd0'],.06);
    add(head,band(-1.04,1.04,top,bot,1.092),both(new THREE.MeshBasicMaterial({map:lens})));
    add(head,walls(-1.04,1.04,top,bot,.99,1.096),both(flat(INK)));
    add(head,band(-1.06,1.06,t=>EY+.158,t=>EY+.118,1.1,56,1),both(flat(INK)));
    temples(flat(INK),[.6,EY+.13,.4],{r:.016,tall:1.5,out:1.085,ear:.085});
  }
  if(id==='gf-soldador'){
    // De soldador: dos cazoletas de latón con cristal verde oscuro, puente y cinta de cuero.
    blind();const brass=metal('#c98a2e'),leather='#6b4226';
    strap(.6,leather,'#8a5a33',EY+.005,.05);
    for(const side of [-1,1]){
      const cup=new THREE.Group();cup.position.set(side*.2,EY,.63);cup.rotation.y=side*.14;head.add(cup);
      add(cup,new THREE.CylinderGeometry(.128,.142,.11,28),brass,[],[],[PI/2,0,0],.045);
      add(cup,ctx.ring(.112,.022),ctx.gold,[0,0,.056]);
      still(add(cup,new THREE.CircleGeometry(.112,28),flat('#1d3a33'),[0,0,.058]));
      still(add(cup,new THREE.PlaneGeometry(.02,.1),flat('#8fe3c8',.7),[-.03,.02,.061],[],[0,0,-.6]));
      add(cup,new THREE.CylinderGeometry(.03,.03,.04,12),ctx.gold,[side*.14,0,-.005],[],[0,0,PI/2]);
    }
    add(head,new THREE.BoxGeometry(.09,.06,.03),mat(leather),[0,EY,.635],[],[],.06);
  }
  if(id==='gf-nieve'){
    // De nieve: montura acolchada, lente de espejo y cinta ancha.
    blind();const frameC=CLOTH.blanco,[ft,fb]=screen(1.03,.165,EY+.012,.07),[it,ib]=screen(1.045,.178,EY+.012,.062),[lt,lb]=screen(.9,.118,EY+.014,.06);
    strap(.86,CLOTH.rosa,PAPER,EY+.012,.058);
    add(head,band(-1.045,1.045,it,ib,1.094),both(flat(INK)));
    add(head,band(-1.03,1.03,ft,fb,1.1),both(mat(frameC)));
    add(head,walls(-1.03,1.03,ft,fb,.99,1.1),both(mat(ctx.shade(frameC,.9))));
    add(head,band(-.9,.9,lt,lb,1.108),both(new THREE.MeshBasicMaterial({map:mirror(['#ffb347','#ff5fa2','#a06bff','#49d6ff'],.08)})));
  }
}
