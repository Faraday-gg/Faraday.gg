// Extras: pendientes, muñecas, mochilas, alas, capas, compañeros… Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// Cada pieza junta todas sus partes en pocas mallas (taller): una por material y otra con el contorno de tinta, así cuesta poco dibujarla.
export default kit=>{
  const {THREE,add,flat,metal,ring,sphere,box,blob,lathe,shade,tinted,mat,rand,onHead,INK,PAPER}=kit,PI=Math.PI,V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
  const ball=(r=1,w=16,h=12)=>new THREE.SphereGeometry(r,w,h),cube=(n=4)=>blob(new THREE.SphereGeometry(1,20,14),n),pill=(r,l)=>new THREE.CapsuleGeometry(r,l,4,12),
    tubo=(a,b,h,n=18)=>new THREE.CylinderGeometry(a,b,h,n),cono=(r,h,n=12)=>new THREE.ConeGeometry(r,h,n),aro=(r,t,arc=PI*2,n=26)=>new THREE.TorusGeometry(r,t,8,n,arc);

  // ---------- Taller: t(geometría,color,[x,y,z],[escala],[giro],sin tinta) apunta una parte y t.fin() las junta.
  // Color: '#hex' de siempre; 'cr#hex', 'or#hex' y 'ho#hex', metal; 'fl#hex', luz sin sombra; 'no#hex', solo la tinta;
  // una función da el color de cada punto.
  const taller=(parent,line=.012)=>{
    const bins=new Map(),edge={p:[],n:[],i:[]},m=new THREE.Matrix4(),nm=new THREE.Matrix3(),v=V(),e=new THREE.Euler(),q=new THREE.Quaternion();
    const t=(geo,color,[x=0,y=0,z=0]=[],[sx=1,sy=1,sz=1]=[],[rx=0,ry=0,rz=0]=[],bare=false)=>{
      m.compose(V(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),V(sx,sy,sz));nm.getNormalMatrix(m);
      const pinta=typeof color==='function'?color:null,[,kind,hex]=/^([a-z]{0,2})(#.+)$/.exec(pinta?INK:color),ink=new THREE.Color(hex),bin=bins.get(kind)||bins.set(kind,{p:[],n:[],i:[],c:[]}).get(kind),P=geo.attributes.position,N=geo.attributes.normal,flip=m.determinant()<0,own=[],norm=[];
      for(let k=0;k<P.count;k++){v.fromBufferAttribute(P,k).applyMatrix4(m);own.push(v.x,v.y,v.z);v.fromBufferAttribute(N,k).applyMatrix3(nm).normalize();norm.push(v.x,v.y,v.z)}
      const at=[],count=geo.index?geo.index.count:P.count;for(let k=0;k<count;k++)at.push(geo.index?geo.index.getX(k):k);
      if(flip)for(let k=0;k<count;k+=3)[at[k],at[k+1]]=[at[k+1],at[k]];
      const from=bin.p.length/3;for(const n of own)bin.p.push(n);for(const n of norm)bin.n.push(n);for(let k=0;k<P.count;k++){if(pinta)ink.set(pinta(v.fromBufferAttribute(P,k)));bin.c.push(ink.r,ink.g,ink.b)}for(const k of at)bin.i.push(from+k);
      if(!bare&&line){
        // La tinta sale empujando cada punto hacia fuera; los que comparten sitio van juntos para que no se abran las esquinas.
        const sum=new Map(),key=k=>`${Math.round(own[k*3]*2e4)},${Math.round(own[k*3+1]*2e4)},${Math.round(own[k*3+2]*2e4)}`;
        for(let k=0;k<P.count;k++){const s=key(k),a=sum.get(s)||sum.set(s,[0,0,0]).get(s);for(let d=0;d<3;d++)a[d]+=norm[k*3+d]}
        const start=edge.p.length/3;for(let k=0;k<P.count;k++){const a=sum.get(key(k)),l=Math.hypot(...a)||1;for(let d=0;d<3;d++){edge.p.push(own[k*3+d]+a[d]/l*line);edge.n.push(a[d]/l)}}
        for(const k of at)edge.i.push(start+k);
      }
      geo.dispose();return t;
    };
    const junta=({p,n,i,c})=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));if(c)g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(i);return g};
    t.fin=()=>{
      for(const [kind,bin] of bins){if(kind==='no')continue;const m=add(parent,junta(bin),tinted(kind==='fl'?flat('#ffffff'):kind?metal('#ffffff',kind):mat('#ffffff')));if(kind==='fl')m.castShadow=false}
      if(edge.i.length){const ink=flat(INK);ink.side=THREE.BackSide;add(parent,junta(edge),ink).castShadow=false}
    };
    return t;
  };

  // ---------- Formas
  // Cuerda, correa o cola: sigue unos puntos. grosor(t) = [ancho, canto]; fuera(punto) = hacia dónde mira la cara plana.
  const soga=(points,grosor,{seg=18,sides=10,fuera=null}={})=>{
    const size=typeof grosor==='function'?grosor:()=>grosor,curve=new THREE.CatmullRomCurve3(points.map(p=>p.isVector3?p:V(...p))),frames=fuera?null:curve.computeFrenetFrames(seg),p=[],index=[];
    for(let i=0;i<=seg;i++){
      const u=i/seg,c=curve.getPointAt(u),T=curve.getTangentAt(u);let N=frames?.normals[i],B=frames?.binormals[i];
      if(fuera){N=fuera(c).clone();N.addScaledVector(T,-N.dot(T)).normalize();B=V().crossVectors(T,N)}
      const [w,h]=[].concat(size(u)),r=[w,h??w];
      for(let k=0;k<sides;k++){const a=k/sides*PI*2,x=Math.cos(a)*r[0],y=Math.sin(a)*r[1];p.push(c.x+B.x*x+N.x*y,c.y+B.y*x+N.y*y,c.z+B.z*x+N.z*y)}
    }
    for(let i=0;i<seg;i++)for(let k=0;k<sides;k++){const a=i*sides+k,b=i*sides+(k+1)%sides;index.push(a,a+sides,b,b,a+sides,b+sides)}
    // Las puntas, redondeadas.
    for(const [row,u,s] of [[0,0,-1],[seg,1,1]]){const c=curve.getPointAt(u),T=curve.getTangentAt(u),[w,h]=[].concat(size(u)),top=p.length/3;c.addScaledVector(T,s*Math.min(w,h??w)*.7);p.push(c.x,c.y,c.z);for(let k=0;k<sides;k++){const a=row*sides+k,b=row*sides+(k+1)%sides;s<0?index.push(a,b,top):index.push(b,a,top)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(index);g.computeVertexNormals();
    const n=g.attributes.normal,mid=curve.getPointAt(.5),k=Math.floor(seg/2)*sides;
    // Si ha salido del revés, se le da la vuelta.
    if((n.getX(k)*(p[k*3]-mid.x)+n.getY(k)*(p[k*3+1]-mid.y)+n.getZ(k)*(p[k*3+2]-mid.z))<0){for(let i=0;i<index.length;i+=3)[index[i],index[i+1]]=[index[i+1],index[i]];g.setIndex(index);g.computeVertexNormals()}
    return g;
  };
  // Chapa: un dibujo plano con grosor y canto redondeado, centrada en z = 0.
  const chapa=(shape,depth=.03,bevel=.012,curves=8)=>new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:curves>4?2:1,curveSegments:curves}).translate(0,0,-depth/2);
  const poli=points=>new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y))),suave=points=>{const s=new THREE.Shape(),l=points.map(([x,y])=>new THREE.Vector2(x,y));s.setFromPoints(new THREE.SplineCurve([...l,l[0]]).getPoints(points.length*(points.length<9?3:4)).slice(0,-1));return s};
  const estrella=(r,k=.5,n=5)=>poli(Array.from({length:n*2},(_,i)=>{const a=PI/2+i*PI/n,s=i%2?r*k:r;return [Math.cos(a)*s,Math.sin(a)*s]}));
  const RAYO=[[.02,.5],[-.3,-.06],[-.05,-.06],[-.16,-.5],[.3,.1],[.06,.1],[.26,.5]],rayo=s=>poli(RAYO.map(([x,y])=>[x*s,y*s]).reverse());
  const corazon=s=>{const h=new THREE.Shape();h.moveTo(0,-.5*s);h.bezierCurveTo(-.85*s,.05*s,-.5*s,.72*s,0,.32*s);h.bezierCurveTo(.5*s,.72*s,.85*s,.05*s,0,-.5*s);return h};
  // Pegatina que se dobla con la cara: borde(a) = [x, y] del contorno.
  const pegatina=(x,y,giro,borde,out,alto=.012)=>{const R=6,S=28,p=[],index=[],c=Math.cos(giro),s=Math.sin(giro);for(let i=0;i<=R;i++)for(let k=0;k<S;k++){const [u,v]=borde(k/S*PI*2),f=i/R;p.push(...onHead(x+(u*c-v*s)*f,y+(u*s+v*c)*f,out+alto*(1-f**4)))}for(let i=0;i<R;i++)for(let k=0;k<S;k++){const a=i*S+k,b=i*S+(k+1)%S;index.push(a,a+S,b,b,a+S,b+S)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(index);g.computeVertexNormals();return g};
  const tira=(w,h,n=5)=>a=>{const c=Math.cos(a),s=Math.sin(a),k=(Math.abs(c)**n+Math.abs(s)**n)**(-1/n);return [c*k*w,s*k*h]};
  // Tela con cuerpo (capas): f(u de −1 a 1, v de 0 arriba a 1 abajo) = punto; por fuera lleva la textura.
  const tela=(f,nu=36,nv=14,grueso=.022)=>{
    const p=[],uv=[],index=[],W=nu+1,H=nv+1,d=1e-3,at=(u,v)=>V(...f(u,v));
    for(const side of [1,-1])for(let j=0;j<H;j++)for(let i=0;i<W;i++){const u=i/nu*2-1,v=j/nv,c=at(u,v),n=at(u,v+d).sub(c).cross(at(u+d,v).sub(c)).normalize();c.addScaledVector(n,side*grueso/2);p.push(c.x,c.y,c.z);uv.push(i/nu,1-v)}
    const quad=(a,b,c,e)=>index.push(a,c,b,b,c,e),B=W*H;
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*W+i;quad(a,a+1,a+W,a+W+1);quad(B+a+1,B+a,B+a+W+1,B+a+W)}
    for(let j=0;j<nv;j++){const a=j*W,b=a+nu;quad(B+a,a,B+a+W,a+W);quad(b,B+b,b+W,B+b+W)}
    for(let i=0;i<nu;i++){const b=nv*W+i;quad(i+1,i,B+i+1,B+i);quad(b,b+1,B+b,B+b+1)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
  };

  // ---------- Encajes con la ropa
  const gordo=look=>!look.outfit&&look.top==='plumas';
  // El plumas abulta más que su patrón, sobre todo en el pecho.
  const hincha=({look,fem},y)=>{const u=Math.min(1,Math.max(0,(y-1.03)/.12));return gordo(look)?fem?1.16+.29*u:1.14+.1*u:1};
  // Punto de la ropa a una altura y una x dadas, por delante (1) o por detrás (−1).
  const sobre=(ctx,x,y,s,out=1.03)=>{const low=.94+ctx.profile[1][1]+.012,k=out*hincha(ctx,y);let a=ctx.onTorso(PI/2,Math.max(y,low),k),b=ctx.onTorso(0,Math.max(y,low),k);if(y<low){const f=.9;a=[a[0]*f];b=[0,0,b[2]*f]}const w=Math.min(.98,Math.abs(x)/Math.max(.01,a[0]));return [x,y,s*b[2]*Math.sqrt(1-w*w)]};
  const lejos=c=>V(c.x*.6,(c.y-.95)*.6,c.z);
  // Correas de mochila: bajan del hombro por delante y vuelven a la espalda por debajo del brazo.
  const correas=(t,ctx,color,{x=ctx.fem?.19:.23,w=.042,z=-.4,hebilla=''}={})=>{
    const low=Math.max(.76,.94+ctx.profile[1][1]+.05),k=1.05*hincha(ctx,low);
    // Con el pelo de por medio, un respaldo llena el hueco hasta la espalda.
    if(detras(ctx)<-.1){const d=(-z-.24)/2;t(cube(5),color,[0,low+.0,z+d],[.17,.07,d])}
    for(const s of [-1,1]){
      const side=[.85,1.35,1.9].map(a=>{const p=ctx.onTorso(s*a,low+.03-(a-.85)*.02,k);return p}),pts=[[s*x,1.12,z+.06],[s*x,1.28,-.2],[s*x,1.335,0],sobre(ctx,s*x,1.22,1),sobre(ctx,s*x,1.08,1),sobre(ctx,s*(x+.01),.94,1),...side,[s*x,low,z+.08]];
      t(soga(pts,[w,.016],{seg:30,sides:8,fuera:lejos}),color);
      if(hebilla){const [a,b,c]=sobre(ctx,s*(x+.004),1.0,1,1.09);t(cube(5),hebilla,[a,b,c+.006],[w*1.15,.03,.014],[0,s*.5,0])}
    }
  };
  // Con melena por la espalda, lo que se lleva detrás sale un poco más para que el pelo le caiga encima.
  const MELENA=['liso','media','ondas','flequillo','semi','extra','largo'],detras=({look,fem})=>(gordo(look)?-.07:0)+(MELENA.includes(look.hair)?-.2:look.top==='sudadera'?-.05:0);
  // Oreja: con pelo que la tapa, el pendiente cuelga por fuera del pelo.
  // Las melenas nuevas cubren la oreja. Adelanta el adorno hasta el mechón exterior.
  const melenaAncha=({look,hooded})=>!hooded&&['peinados/surfista','peinados/ondas-hombro','peinados/flequillo-abierto','peinados/corte-lobo'].includes(look.hair);
  const FALDA=['liso','bob','ondas','media','flequillo','semi','monos','extra','melena','largo'],oreja=({look,fem})=>FALDA.includes(look.hair)&&(fem||look.hair!=='monos')?.765:look.hair==='afro'||look.hair==='box'||look.hair==='rastas'||(look.hair||'').includes('/')?.735:.69;
  // Cuánto sobresale la cabeza, con su pelo o su gorro, en unos puntos [altura, fondo] de un lado: así lo de la oreja se apoya encima y no se hunde.
  // Bajo un ala ancha, una capucha o una escafandra no se mide: iría por fuera de ellas en vez de junto a la oreja.
  const tapada=ctx=>ctx.hooded||!!ctx.ownHat||ctx.hat==='pescador';
  // Con la capucha o la escafandra puestas, lo de la oreja queda dentro y no se dibuja; el velo de colmenas y la jaula dejan verlo.
  const guardada=ctx=>ctx.hooded&&!/apicultura|jaula/.test(ctx.look.outfit||'');
  const bulto=(head,s,puntos)=>{head.updateWorldMatrix(true,true);const ray=new THREE.Raycaster();return puntos.map(([y,z])=>{const o=head.localToWorld(V(s*2,y,z));ray.set(o,head.localToWorld(V(0,y,z)).sub(o).normalize());const hit=ray.intersectObject(head,true)[0];return hit?Math.abs(head.worldToLocal(hit.point).x):0})};
  // Una coleta al lado no tapa la oreja: el pendiente se queda en su sitio.
  const COLETAS=['coletas','peinados/coleta-lado','peinados/coleta-burbuja','peinados/espiga-cintas'];
  const pendientes=(ctx,draw)=>{if(guardada(ctx))return;const ancha=melenaAncha(ctx),z=ancha?.29:-.02;for(const s of [-1,1]){const pelo=Math.max(...bulto(ctx.head,s,[-.17,-.26,-.35].flatMap(y=>[[y,z-.05],[y,z+.05]])))+.035,x=Math.max(ancha?.815:oreja(ctx),COLETAS.includes(ctx.look.hair)||tapada(ctx)?0:pelo);const g=new THREE.Group(),h=ctx.dangle(s*x,-.17,z);h.add(g);const t=taller(g,.009);t(ball(.026,10,8),'or#f6f6f6',[0,.012,0]);draw(t,s);t.fin()}};
  // Cinturón a la altura de la cadera. en(a, fuera) = punto y giro sobre él.
  const cinturon=({look,fem,up})=>{const big=gordo(look),y=fem?.69:.655,ropa=look.outfit?.03:0,a=(fem?(big?.43:.375):(big?.5:.45))+ropa,b=(fem?(big?.35:.315):(big?.41:.36))+ropa;return {y,a,b,en:(ang,out=0,dy=0)=>[Math.sin(ang)*(a+out),y+dy,Math.cos(ang)*(b+out)],giro:ang=>[0,Math.atan2(Math.sin(ang)/a,Math.cos(ang)/b),0],
    banda:(t,color,h=.045,g=.018)=>t(soga(Array.from({length:25},(_,i)=>{const k=i/24*PI*2;return [Math.sin(k)*a,y,Math.cos(k)*b]}),[h,g],{seg:44,sides:8,fuera:c=>V(c.x,0,c.z)}),color)}};
  // Muñeca: radio que hace falta para quedar por encima de la piel o del puño.
  const manga=({look,outfit})=>outfit?!outfit.bare:!['camiseta','baloncesto'].includes(look.top),yMuneca=ctx=>manga(ctx)?-.125:-.145;
  const muneca=ctx=>{let r=(ctx.immersive?.074:.092)*ctx.K;const y=yMuneca(ctx),v=V();for(const m of ctx.arms[1].fore.children)if(m.geometry&&m.material.name!=='piel'){m.updateMatrix();const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m.matrix);if(Math.abs(v.y-y)<.05)r=Math.max(r,Math.hypot(v.x,v.z)+.004)}}return Math.min(r,.2)};
  const cadaMano=(ctx,draw)=>{for(const {hand,side} of ctx.arms){const t=taller(hand,.011);draw(t,side);t.fin()}};
  const quitaMano=hand=>{for(const m of [...hand.children])m.visible=false};

  const P={};
  // ---------- Gratis
  const tirita=(color,dibujo,punto)=>({draw({head,fem}){const t=taller(head,0),x=fem?.35:.4,y=-.2,g=.38,w=fem?.15:.165,h=.062;
    t(pegatina(x,y,g,tira(w+.013,h+.013),1.004,.008),'fl'+INK,[],[],[],true);t(pegatina(x,y,g,tira(w,h),1.012),color,[],[],[],true);t(pegatina(x,y,g,tira(.062,h*.98,8),1.018),PAPER,[],[],[],true);
    for(const s of [-1,1])for(const [u,v] of [[.095,.026],[.095,-.026],[.13,0]]){const c=Math.cos(g),n=Math.sin(g);t(ball(.008,8,6),'fl'+punto,onHead(x+s*u*c-v*n,y+s*u*n+v*c,1.024),[],[],true)}
    const [px,py,pz]=onHead(x,y,1.034);t(chapa(dibujo,.004,.003),'fl'+(fem?'#e5383b':'#f2a900'),[px,py,pz],[],[.1,.42,fem?.3:.1],true);t.fin()}});
  P['tirita-rayo']=tirita('#3fa9f5',rayo(.1),'#1d6fb0');P['tirita-corazon']=tirita('#ff7aa8',corazon(.085),'#c94a78');

  P.munequera={draw(ctx){for(const {fore} of ctx.arms){const r=muneca(ctx),t=taller(fore),y=yMuneca(ctx);t(lathe([[r*.8,-.062],[r+.018,-.058],[r+.03,-.03],[r+.03,.03],[r+.018,.058],[r*.8,.062]],22),'#e5383b',[0,y,0]);for(const [d,c] of [[-.021,PAPER],[.021,PAPER]])t(aro(r+.024,.011),c,[0,y+d,0],[],[PI/2,0,0],true);t.fin()}}};
  P.cuentas={draw(ctx){ctx.arms.forEach(({fore,side},k)=>{const r=muneca(ctx)+.012,t=taller(fore,.007),y=yMuneca(ctx);for(const [row,colors] of [[.03,['#ff7aa8','#ffc93c','#22c7c0','#9a7df0']],[-.032,k?['#fffdf7','#3fa9f5']:['#fffdf7','#ff6548']]]){const n=colors.length*Math.round(PI*2*r/.056/colors.length);for(let i=0;i<n;i++){const a=i/n*PI*2;t(ball(.029,9,7),colors[i%colors.length],[Math.sin(a)*r,y+row,Math.cos(a)*r])}}
    t(chapa(estrella(.05),.018,.008),'or#f6f6f6',[side*(r+.03),y-.085,.03],[],[0,side*PI/2,0]);t.fin()})}};

  // El lápiz se apoya en lo que haya junto a la oreja (piel, pelo o gorro): mide cuánto abulta en varios puntos y elige la inclinación que menos lo separa.
  const apoyo=({head})=>{
    const fondo=[-.26,-.17,-.08,.01,.1,.2,.3],alto=d=>bulto(head,1,fondo.map(z=>[.075-z*.22+d,.06+z])),a=alto(-.035),b=alto(.035),puntos=fondo.map((z,i)=>[z,Math.max(.6,a[i],b[i])+.045]);
    let mejor=null;for(const giro of [.1,0,-.1,-.2,-.3]){const x=Math.max(...puntos.map(([z,m])=>m-giro*z)),hueco=puntos.reduce((n,[z,m])=>n+x+giro*z-m,0);if(!mejor||hueco<mejor.hueco)mejor={x,giro,hueco}}return mejor;
  };
  P.lapiz={draw(ctx){if(guardada(ctx))return;const {x,giro}=tapada(ctx)?{x:melenaAncha(ctx)?.82:FALDA.includes(ctx.look.hair)?.765:.725,giro:0}:apoyo(ctx),g=new THREE.Group();g.position.set(x,.075,.06);g.rotation.set(.22,giro,0);ctx.head.add(g);const t=taller(g,.01),r=[PI/2,0,0];
    t(tubo(.036,.036,.42,6),'#ffc93c',[0,0,0],[],r);t(tubo(.038,.038,.05,12),'cr#e8edf2',[0,0,-.225],[],r);t(tubo(.036,.036,.06,12),'#ff7aa8',[0,0,-.275],[],r);t(cono(.036,.1,6),'#f1d3a4',[0,0,.26],[],r);t(cono(.016,.045,8),'fl'+INK,[0,0,.292],[],r,true);t.fin()}};
  P.margarita={draw(ctx){if(/espacio|buzo/.test(ctx.look.outfit||'')&&ctx.ownHat)return;const g=new THREE.Group();g.position.set(melenaAncha(ctx)?.79:ctx.look.hair==='afro'?.78:.735,.13,melenaAncha(ctx)?.31:.17);g.rotation.y=.95;ctx.head.add(g);
    // Sale hacia fuera lo que haga falta para que el pelo no tape ningún pétalo.
    ctx.head.updateWorldMatrix(true,true);const ray=new THREE.Raycaster();let sale=0;for(let i=0;i<9;i++){const a=i/8*PI*2,r=i<8?.13:0,o=g.localToWorld(V(Math.cos(a)*r,Math.sin(a)*r,1));ray.set(o,g.localToWorld(V(Math.cos(a)*r,Math.sin(a)*r,0)).sub(o).normalize());const hit=ray.intersectObject(ctx.head,true)[0];if(hit)sale=Math.max(sale,g.worldToLocal(hit.point).z+.022)}g.translateZ(tapada(ctx)&&!guardada(ctx)?Math.min(sale,.06):sale);const t=taller(g,.01);
    for(let i=0;i<9;i++){const a=i/9*PI*2;t(ball(1,10,8),PAPER,[Math.cos(a)*.092,Math.sin(a)*.092,0],[.066,.036,.02],[0,0,a])}t(ball(1,14,10),'#ffc93c',[0,0,.018],[.056,.056,.032]);for(const s of [-1,1])t(ball(1,10,8),'#3f9a5c',[s*.1,-.12,-.03],[.085,.034,.014],[0,0,s*-.6]);t.fin()}};

  // ---------- 60 a 120
  P.limon={draw(ctx){pendientes(ctx,(t,s)=>{t(tubo(.008,.008,.06,6),'or#f6f6f6',[0,-.03,0]);t(cube(2),'#ffd93b',[0,-.135,0],[.066,.074,.066]);t(ball(.02,8,6),'#ffd93b',[0,-.212,0]);t(ball(1,8,6),'#3f9a5c',[s*.03,-.056,.02],[.044,.016,.026],[0,0,s*.4])})}};
  P.cereza={draw(ctx){pendientes(ctx,(t,s)=>{for(const [x,y,z] of [[.02,-.17,.055],[0,-.2,-.05]]){t(soga([[0,0,0],[x*.4,y*.45,z*.7],[x,y+.03,z]],.0085,{seg:6,sides:6}),'#3f7a3c');t(ball(.06,14,10),'#e02f45',[x,y,z]);t(ball(.014,6,5),'fl#ffd0d6',[x+s*.045,y+.03,z+.02],[],[],true)}t(ball(1,8,6),'#4fb061',[0,-.028,.045],[.014,.024,.052],[.4,0,0])})}};

  const herramienta={
    martillo(t){t(tubo(.02,.024,.24,10),'#c98a4b',[0,-.05,0]);t(cube(5),'cr#dfe6ee',[0,.085,0],[.075,.034,.034]);t(cube(5),'cr#aab4c0',[.075,.085,0],[.022,.044,.044])},
    llave(t){t(cube(5),'cr#dfe6ee',[0,-.03,0],[.021,.12,.013]);t(chapa((()=>{const s=new THREE.Shape();s.absarc(0,0,.058,PI*.5+.55,PI*2.5-.55,false);s.lineTo(.02,-.008);s.lineTo(-.02,-.008);return s})(),.02,.006),'cr#dfe6ee',[0,.11,0])}
  };
  P['cinto-herramientas']={draw(ctx){const c=cinturon(ctx),t=taller(ctx.body);c.banda(t,'#8a5a33',.042,.02);const f=c.en(0,.028);t(cube(5),'or#f6f6f6',f,[.068,.056,.016]);t(cube(5),'#8a5a33',[f[0],f[1],f[2]+.012],[.038,.028,.01],[],true);
    for(const [a,color] of [[.86,'#d9a441'],[-.8,'#d9a441']]){const p=c.en(a,.05,-.05),g=c.giro(a);t(cube(4),color,p,[.092,.088,.046],g);const q=c.en(a,.075,-.005);t(cube(4),shade(color,.72),q,[.088,.026,.03],g)}
    // Asoman el martillo y la llave.
    for(const [a,cual] of [[.86,'martillo'],[-.8,'llave']]){const p=c.en(a,.062,.095),g=c.giro(a),h=new THREE.Group();h.position.set(...p);h.rotation.set(0,g[1],a>0?-.12:.14);ctx.body.add(h);const u=taller(h,.009);herramienta[cual](u);u.fin()}
    const r=c.en(-1.75,.04,-.03);t(tubo(.07,.07,.05,16),'#3fa9f5',r,[],[0,0,PI/2]);t(tubo(.035,.035,.06,12),PAPER,r,[],[0,0,PI/2],true);t.fin()}};
  P['rinonera-luna']={draw(ctx){const c=cinturon(ctx),t=taller(ctx.body);c.banda(t,'#5b3fa0',.026,.014);const [,y,z]=c.en(0,.06,-.015);t(cube(3),'#9a7df0',[0,y,z],[.215,.105,.085]);t(soga([[-.17,y+.035,z+.045],[-.09,y+.06,z+.072],[0,y+.066,z+.08],[.09,y+.06,z+.072],[.17,y+.035,z+.045]],.0095,{seg:14,sides:6}),PAPER,[],[],[],true);t(ball(.016,8,6),'or#f6f6f6',[.165,y+.02,z+.056]);
    const s=new THREE.Shape();s.absarc(0,0,.052,.7,PI*2-.7,false);s.quadraticCurveTo(-.03,0,.04,.034);t(chapa(s,.012,.006),'or#f6f6f6',[-.005,y-.03,z+.09]);t.fin()}};

  const tirantes=(colors,clip)=>({draw(ctx){const {fem,up}=ctx,t=taller(up,.01),x=fem?.15:.18,n=colors.length,w=fem?.05:.044;
    for(const s of [-1,1]){const top=fem?1.315:1.33,front=[fem?.72:ctx.look.outfit?.7:.585,.8,.9,1.02,1.14,1.24].map(y=>sobre(ctx,s*(x+(y<.9?.02:0)),y,1,1.035)),rear=[1.24,1.12,1.0,.85,fem?.74:.6].map((y,i)=>sobre(ctx,s*(x-i*.03),y,-1,1.035)),pts=[...front,[s*x,top,0],...rear];
      if(n===1)t(soga(pts,[w,.013],{seg:34,sides:8,fuera:lejos}),colors[0]);
      else colors.forEach((c,i)=>t(soga(pts.map(([a,b,d])=>[a+(i-(n-1)/2)*w*2/n,b,d]),[w/n*1.1,.013],{seg:30,sides:6,fuera:lejos}),c));
      const [a,b,c]=front[0];t(cube(5),clip,[a,b+.01,c+.014],[w*1.2,.036,.016],[0,s*.35,0]);const m=front[3];t(cube(5),clip,[m[0],m[1],m[2]+.012],[w*1.18,.02,.012],[0,s*.45,0])}
    const p=sobre(ctx,0,.9,-1,1.05);t.fin()}});
  P['tirantes-sastre']=tirantes(['#7d1f2e'],'or#f6f6f6');P['tirantes-arcoiris']=tirantes(['#ff5f6d','#ffc93c','#2fc7a0','#3f8ff5'],'cr#eef2f7');

  P['reloj-buzo']={draw(ctx){const {fore}=ctx.arms[1],r=muneca(ctx),y=yMuneca(ctx),t=taller(fore,.01),cara=[r+.022,y,.012];t(lathe([[r*.8,-.04],[r+.014,-.037],[r+.02,0],[r+.014,.037],[r*.8,.04]],22),'#ff8a2a',[0,y,0]);const g=new THREE.Group();g.position.set(r*.62,y,r*.72);g.rotation.y=.72;fore.add(g);const u=taller(g,.01);
    u(tubo(.098,.098,.045,22),'cr#c3ccd6',[0,0,.012],[],[PI/2,0,0]);u(aro(.088,.016,PI*2,24),'#23395b',[0,0,.038]);u(tubo(.078,.078,.01,20),'fl#e9f7ff',[0,0,.038],[],[PI/2,0,0],true);for(let i=0;i<4;i++){const a=i*PI/2;u(cube(5),'fl#23395b',[Math.cos(a)*.058,Math.sin(a)*.058,.046],[.007,.007,.003],[],true)}
    u(cube(5),'fl'+INK,[.0,.019,.048],[.0075,.027,.003],[],true);u(cube(5),'fl#e5383b',[.015,.0,.05],[.021,.0065,.003],[],true);u(tubo(.018,.018,.03,10),'cr#c3ccd6',[.105,0,.012],[],[0,0,PI/2]);u.fin();t.fin()}};
  P['reloj-girasol']={draw(ctx){const {fore}=ctx.arms[1],r=muneca(ctx),y=yMuneca(ctx),t=taller(fore,.01);t(lathe([[r*.8,-.03],[r+.012,-.027],[r+.017,0],[r+.012,.027],[r*.8,.03]],22),'#4fb061',[0,y,0]);t.fin();const g=new THREE.Group();g.position.set(r*.62,y,r*.72);g.rotation.y=.72;fore.add(g);const u=taller(g,.009);
    for(let i=0;i<11;i++){const a=i/11*PI*2;u(ball(1,8,6),i%2?'#ffc93c':'#ffb01f',[Math.cos(a)*.094,Math.sin(a)*.094,.018],[.043,.027,.014],[0,0,a])}u(tubo(.076,.076,.036,20),'#8a5a33',[0,0,.025],[],[PI/2,0,0]);u(tubo(.06,.06,.008,18),'fl#fff3cf',[0,0,.043],[],[PI/2,0,0],true);u(cube(5),'fl'+INK,[-.009,.014,.05],[.007,.023,.003],[0,0,.5],true);u(cube(5),'fl#e5383b',[.013,.003,.051],[.018,.006,.003],[0,0,.25],true);u.fin()}};
  // ---------- 150 a 260
  P['guantes-boxeo']={draw(ctx){for(const {hand} of ctx.arms)quitaMano(hand);cadaMano(ctx,(t,s)=>{t(cube(2.7),'#e5383b',[0,-.11,.005],[.108,.118,.132]);t(cube(2.6),'#e5383b',[s*-.045,-.085,.125],[.05,.075,.05],[-.35,0,0]);t(lathe([[.08,-.045],[.114,-.042],[.12,0],[.114,.042],[.08,.045]],18),PAPER,[0,.028,0]);t(aro(.114,.014),'#ffc93c',[0,.028,0],[],[PI/2,0,0]);t(chapa(estrella(.045),.012,.005),'#ffc93c',[s*.108,-.11,.01],[],[0,PI/2,0])})}};
  P['manoplas-nieve']={draw(ctx){for(const {hand} of ctx.arms)quitaMano(hand);cadaMano(ctx,(t,s)=>{t(cube(2.8),'#7fc8f8',[0,-.105,0],[.09,.118,.115]);t(cube(2.5),'#7fc8f8',[s*-.035,-.07,.118],[.042,.066,.042],[-.55,0,0]);for(let i=0;i<9;i++){const a=i/9*PI*2;t(ball(.042,10,7),PAPER,[Math.cos(a)*.074,.022,Math.sin(a)*.074])}
    for(const x of [1,-1])for(let i=0;i<3;i++)t(cube(5),PAPER,[x*.09,-.105,0],[.008,.054,.0095],[i*PI/3,0,0],true)})}};

  // Cojín: un contorno en polares hinchado por los dos lados (globos).
  const cojin=(borde,alto,S=44,R=7)=>{const p=[],index=[];for(const s of [1,-1])for(let i=0;i<=R;i++)for(let k=0;k<S;k++){const [x,y]=borde(k/S*PI*2),f=Math.sin(i/R*PI/2);p.push(x*f,y*f,s*alto*Math.sqrt(Math.max(0,1-f*f)))}
    const B=(R+1)*S;for(let i=0;i<R;i++)for(let k=0;k<S;k++){const a=i*S+k,b=i*S+(k+1)%S;index.push(a,a+S,b,b,a+S,b+S,B+a,B+b,B+a+S,B+b,B+b+S,B+a+S)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(index);g.computeVertexNormals();return g};
  // Lo que abulta el gorro o el casco (0 = nada). Lo que flota junto a la cabeza se adelanta eso, y el globo se atrasa: no se tocan y de frente siguen en su sitio.
  const abulta=({hat,ownHat})=>ownHat?.72:['gorro','plana','atras','ladeada','pescador','boina','capucha'].includes(hat)?.55:['corona','lazo'].includes(hat)?.35:0;
  const globo=(borde,color,brillo,alto,cinta)=>({draw(ctx){const atras=abulta(ctx)*.87,baja=/espacio|buzo/.test(ctx.look.outfit||'')&&ctx.ownHat?.1:0,lado=baja*.5;const h=new THREE.Group();h.position.set(.24,.8,-.34);ctx.back.add(h);const t=taller(h,.013),b=[.45+lado,1.73-baja,.02-atras];
    t(soga([[0,0,0],[.27,.28,-.1-atras*.1],[.49,.8-baja*.5,-.06-atras*.7],[.48+lado,1.18-baja,-atras],[.45+lado,1.49-baja,.02-atras]],.011,{seg:26,sides:6}),cinta);t(cojin(borde,alto),color,b,[],[0,-.1,-.1]);t(cono(.035,.06,10),color,[.435+lado,1.48-baja,.02-atras]);
    t(ball(1,10,8),brillo,[b[0]-.085,b[1]+.085,b[2]+alto*.86],[.042,.025,.012],[0,0,.7],true);t.fin();
    // El lazo, atado al cinturón.
    const c=cinturon(ctx),u=taller(ctx.back,.01),nudo=c.en(PI-.54,.012);c.banda(u,cinta,.022,.014);for(const s of [-1,1])u(ball(1,10,8),cinta,[nudo[0]+s*.04,nudo[1],nudo[2]+s*.02],[.05,.03,.02],[0,-.46,s*.4]);u(soga([nudo,[.24,.8,-.34]],.012,{seg:4,sides:6}),cinta);u.fin()}});
  P['globo-estrella']=globo(a=>{const r=.205+.06*Math.cos(5*(a-PI/2));return [Math.cos(a)*r,Math.sin(a)*r]},'or#f6f6f6','fl#fffdf0',.115,'#e5383b');
  P['globo-corazon']=globo(k=>{const a=-k,s=Math.sin(a);return [.0162*16*s**3*.94,.0162*(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))+.02]},'cr#ff7ab0','fl#fff0f6',.115,'#9a7df0');

  // Correa de lado a lado: del hombro (s) a la cadera contraria, por delante y por detrás.
  const bandolera=(t,ctx,color,{s=-1,w=.036,g=.014,out=1.045,hasta}={})=>{const low=hasta??Math.max(ctx.fem?.8:.74,.94+ctx.profile[1][1]+.03),x0=Math.sin(.68),lado=[];for(let i=0;i<=9;i++){const a=.68-(.68+PI/2)*i/9,y=1.21+(low-1.21)*(x0-Math.sin(a))/(x0+1);lado.push([a,y])}
    const arriba=[s*(ctx.fem?.19:.23),1.335,0],pts=[arriba,...lado.map(([a,y])=>ctx.onTorso(s*a,y,out*hincha(ctx,y))),...lado.reverse().slice(1).map(([a,y])=>ctx.onTorso(PI-s*a,y,out*hincha(ctx,y))),[arriba[0],1.335,-.02]];t(soga(pts,[w,g],{seg:60,sides:8,fuera:lejos}),color)};
  const enEspalda=(ctx,y,z,giro,parent=ctx.back)=>{const g=new THREE.Group();g.position.set(0,y,z+detras(ctx)*(ctx.fem?1.3:1));g.rotation.z=giro;if(MELENA.includes(ctx.look.hair))g.rotation.x=-.24;parent.add(g);return g};

  P.monopatin={draw(ctx){const s=taller(ctx.back,.011);bandolera(s,ctx,'#262b35');s.fin();const g=enEspalda(ctx,.88,-.385,-1.05),t=taller(g);
    t(soga([[0,-.56,-.09],[0,-.44,-.015],[0,-.3,0],[0,0,0],[0,.3,0],[0,.44,-.015],[0,.56,-.09]],u=>{const e=Math.min(u,1-u);return [.15*Math.sqrt(Math.min(1,.12+e*7)),.02]},{seg:26,sides:12,fuera:()=>V(0,0,-1)}),'#22c7c0');
    for(const [y,c] of [[-.12,'#ffc93c'],[0,'#ff6548'],[.12,'#5b3fa0']])t(cube(5),c,[0,y,-.016],[.139,.042,.008],[0,0,.35],true);
    for(const y of [-.3,.3]){t(cube(5),'cr#cfd6de',[0,y,-.035],[.05,.055,.022]);t(tubo(.02,.02,.24,8),'cr#cfd6de',[0,y,-.068],[],[0,0,PI/2]);for(const x of [-.115,.115])t(tubo(.052,.052,.055,14),PAPER,[x,y,-.072],[],[0,0,PI/2])}t.fin()}};
  P['tabla-surf']={draw(ctx){const s=taller(ctx.back,.011);bandolera(s,ctx,'#23395b');s.fin();const g=enEspalda(ctx,.88,-.4,.92),t=taller(g),b=k=>suave([[0,.66],[.09*k,.52],[.165*k,.2],[.17*k,-.14],[.11*k,-.48],[.045,-.55],[-.045,-.55],[-.11*k,-.48],[-.17*k,-.14],[-.165*k,.2],[-.09*k,.52]]);
    t(chapa(b(1),.03,.018,4),'#ff8fb4');const pinta=(shape,c,z)=>t(chapa(shape,.003,0,6),c,[0,0,z],[],[],true);
    pinta(poli([[-.15,.02],[.15,.17],[.15,.25],[-.15,.1]]),'#ffc93c',-.0375);pinta(poli([[-.15,-.1],[.155,.05],[.155,.13],[-.15,-.02]]),PAPER,-.0375);pinta(poli([[-.012,.6],[-.012,-.53],[.012,-.53],[.012,.6]]),'#23395b',-.041);
    for(let i=0;i<5;i++){const a=i/5*PI*2+PI/2;t(ball(1,8,6),PAPER,[Math.cos(a)*.048,-.26+Math.sin(a)*.048,-.042],[.034,.024,.008],[0,0,a],true)}t(ball(1,8,6),'#ffc93c',[0,-.26,-.047],[.024,.024,.01],[],true);
    for(const x of [-.07,0,.07])t(chapa(suave([[0,0],[.075,.02],[.02,.1]]),.008,.006,3),'#23395b',[x,x?-.42:-.52,-.035],[],[0,PI/2,0]);t.fin()}};

  P['mochila-cole']={draw(ctx){const z=-.475+detras(ctx),t=taller(ctx.back);correas(t,ctx,'#1b7f8c',{z,hebilla:'#ffc93c'});t(cube(3.6),'#22a6b3',[0,.93,z],[.255,.3,.135]);t(cube(4),'#1b7f8c',[0,1.12,z-.03],[.262,.115,.125]);t(cube(4),'#ffc93c',[0,.79,z-.125],[.185,.12,.06]);t(cube(5),'#1b7f8c',[0,.865,z-.135],[.19,.022,.062]);
    t(cube(5),'or#f6f6f6',[0,1.02,z-.155],[.03,.045,.014]);t(aro(.06,.018,PI),'#1b7f8c',[0,1.225,z],[1,1,1]);
    // Botella a un lado, regla y lápiz asomando por el otro, y las insignias del bolsillo.
    t(tubo(.05,.05,.2,14),'#ff6548',[.29,.85,z]);t(tubo(.032,.05,.045,14),PAPER,[.29,.975,z]);t(cube(5),'#ffe9b0',[-.275,1.0,z+.015],[.018,.24,.032]);t(tubo(.022,.022,.32,6),'#9a7df0',[-.285,.98,z-.055]);t(cono(.022,.05,6),'#f1d3a4',[-.285,1.165,z-.055]);t(cube(4),'#1b7f8c',[-.275,.8,z-.01],[.034,.075,.085]);
    t(chapa(estrella(.05),.01,.005),'#e5383b',[-.07,.77,z-.188]);t(ball(1,12,8),PAPER,[.07,.77,z-.186],[.042,.042,.012]);t(ball(1,8,6),'#e5383b',[.07,.77,z-.197],[.02,.02,.008],[],true);t.fin()}};
  P['mochila-fresa']={draw(ctx){const z=-.455+detras(ctx),t=taller(ctx.back);correas(t,ctx,'#3f9a5c',{z,hebilla:'#ffc93c'});
    t(lathe([[0,-.32],[.07,-.305],[.17,-.2],[.25,-.05],[.27,.08],[.24,.2],[.13,.28],[0,.295]],26),'#ef3b4e',[0,.9,z],[1,1,.62]);
    for(const [y,n,o] of [[.12,7,0],[.0,7,.5],[-.12,5,0],[-.22,4,.5]])for(let i=0;i<n;i++){const a=PI*(.12+.76*(i+o*.5+.1)/(n-.4)),q=[.262,.25,.2,.145][[.12,0,-.12,-.22].indexOf(y)];if(a<PI*.94)t(ball(1,7,5),'#ffe9a8',[-Math.cos(a)*q,.9+y,z-Math.sin(a)*q*.62-.004],[.013,.02,.008],[],true)}
    for(let i=0;i<8;i++){const a=i/8*PI*2;t(chapa(suave([[0,.02],[.055,-.05],[0,-.17],[-.055,-.05]]),.012,.01,3),'#4fb061',[Math.sin(a)*.085,1.195,z+Math.cos(a)*.06],[],[-.95,a,0])}
    t(soga([[0,1.18,z],[.0,1.25,z-.01],[.03,1.29,z-.02]],.026,{seg:6,sides:8}),'#3f7a3c');t.fin()}};

  // ---------- 320 a 650
  P['cola-dino']={draw(ctx){const z=gordo(ctx.look)?-.06:0,h=new THREE.Group();h.position.set(0,.68,-.2+z);ctx.back.add(h);ctx.sway.push(h);const pts=[[0,.04,.06],[0,-.03,-.16],[.04,-.11,-.38],[.16,-.12,-.58],[.33,-.02,-.68],[.44,.13,-.68]],curva=new THREE.CatmullRomCurve3(pts.map(p=>V(...p))),r=u=>.185*(1-u)**.8+.028,t=taller(h);
    t(soga(pts,u=>[r(u),r(u)*.95],{seg:22,sides:14}),'#58b368');
    for(let i=0;i<7;i++){const u=.1+i*.13,c=curva.getPointAt(u),T=curva.getTangentAt(u),k=r(u);t(chapa(suave([[-.075,-.02],[0,.11],[.075,-.02]]),.02,.012,3),'#ff8a2a',[c.x,c.y+k*.93,c.z],[.45+k*4,.45+k*4,1],[0,Math.atan2(-T.z,T.x),0])}
    // Manchas a los lados y placas por la espalda.
    for(const [u,s] of [[.2,1],[.33,-1],[.45,1],[.16,-1],[.6,-1]]){const c=curva.getPointAt(u),k=r(u);t(ball(1,8,6),'#2f8f55',[c.x+s*k*.86,c.y+.03,c.z],[.03,.045,.05],[],true)}t.fin();
    const e=taller(ctx.back);for(const y of [.86,1,1.13]){const [,,b]=sobre(ctx,0,y,-1);e(chapa(suave([[-.075,-.03],[0,.13],[.075,-.03]]),.022,.012,3),'#ff8a2a',[0,y,b],[],[0,-PI/2,PI/2])}e.fin()}};
  P['cola-zorro']={draw(ctx){const z=gordo(ctx.look)?-.06:0,h=new THREE.Group();h.position.set(0,.66,-.18+z);ctx.back.add(h);ctx.sway.push(h);const t=taller(h);
    t(soga([[0,.02,.05],[.02,-.08,-.16],[.12,-.09,-.4],[.29,.06,-.56],[.4,.3,-.58],[.39,.53,-.52],[.31,.68,-.47]],u=>.045+.15*Math.sin(PI*Math.min(1,u*1.02)**1.35)**.8,{seg:34,sides:18}),(p,n)=>{const f=p.y+Math.sin(Math.atan2(p.z+.55,p.x-.38)*5)*.035;return f>.42?'#fff6e6':'#f5822e'});t.fin()}};

  // Instrumentos: mástil, clavijero y cuerdas que se ven desde fuera.
  const mastil=(t,{y,largo,w,madera,cabeza,z=-.055,cuerdas=4})=>{t(cube(6),madera,[0,y+largo/2,z+.012],[w,largo/2+.02,.022]);for(let i=1;i<6;i++)t(cube(6),'or#f6f6f6',[0,y+largo*(i/6.2),z-.011],[w*.96,.005,.004],[],true);t(cube(4),cabeza,[0,y+largo+.075,z+.014],[w*1.5,.085,.024]);for(const s of [-1,1])for(const d of [.035,.115])t(ball(.02,8,6),'or#f6f6f6',[s*(w*1.5+.014),y+largo+d,z+.014]);
    for(let i=0;i<cuerdas;i++){const x=(i-(cuerdas-1)/2)*w*1.5/(cuerdas-1);t(tubo(.0035,.0035,largo+.36,4),'fl#fff8e0',[x,y+largo/2-.13,z-.017],[],[],true)}};
  P.guitarra={draw(ctx){const s=taller(ctx.back,.011);bandolera(s,ctx,'#7d1f2e',{s:1});s.fin();const g=enEspalda(ctx,.87,-.435,-1.02);g.position.x=-.1;const t=taller(g),caja=k=>suave([[0,.25],[.12,.235],[.165,.16],[.125,.06],[.17,-.03],[.225,-.15],[.18,-.28],[0,-.325],[-.18,-.28],[-.225,-.15],[-.17,-.03],[-.125,.06],[-.165,.16],[-.12,.235]].map(([x,y])=>[x*k,y*k-(1-k)*.04]));
    t(chapa(caja(1),.1,.014,4),'#9a5426');t(chapa(caja(.92),.012,.004,4),'#f0a848',[0,0,-.066],[],[],true);t(aro(.068,.011,PI*2,20),'#7a3d18',[0,-.02,-.074],[],[],true);t(tubo(.06,.06,.006,18),'fl#2a1a14',[0,-.02,-.073],[],[PI/2,0,0],true);t(cube(5),'#7a3d18',[0,-.18,-.078],[.085,.018,.012]);t(chapa(suave([[.07,-.07],[.13,-.06],[.14,-.15],[.08,-.13]]),.004,0,3),'#7d1f2e',[0,0,-.074],[],[],true);
    mastil(t,{y:.22,largo:.42,w:.036,madera:'#5c3018',cabeza:'#7a3d18',z:-.066,cuerdas:4});t.fin()}};
  P['ukelele-pina']={draw(ctx){const s=taller(ctx.back,.011);bandolera(s,ctx,'#ff7aa8',{s:1});s.fin();const g=enEspalda(ctx,.86,-.36,-.95);g.position.x=-.12;const t=taller(g);
    t(cube(2.4),'#ffc93c',[0,-.06,0],[.2,.255,.062]);const piel=(x,y)=>-.0625*Math.max(0,1-Math.abs(x/.2)**2.4-Math.abs((y+.06)/.255)**2.4)**(1/2.4);
    for(const d of [-.24,-.12,0,.12,.24])for(const k of [-1,1]){const raya=[-1,-.75,-.5,-.25,0,.25,.5,.75,1].map(u=>[u*.17+d*.35,-.06+k*u*.21+d*.45]).filter(([x,y])=>piel(x,y)<-.03).map(([x,y])=>[x,y,piel(x,y)]);if(raya.length>2)t(soga(raya,.0065,{seg:10,sides:5}),'#d98a1c',[],[],[],true)}
    t(tubo(.058,.058,.008,16),'fl#5c3018',[0,-.02,-.066],[],[PI/2,0,0],true);t(aro(.062,.011,PI*2,18),PAPER,[0,-.02,-.066],[],[],true);t(cube(5),'#5c3018',[0,-.2,-.064],[.066,.015,.014]);
    for(const [a,l] of [[-1.15,.17],[-.65,.2],[.65,.2],[1.15,.17]])t(chapa(suave([[-.035,0],[-.03,l*.6],[0,l],[.03,l*.6],[.035,0]]),.014,.01,3),Math.abs(a)>1?'#2f8f55':'#4fb061',[0,.17,Math.abs(a)>1?-.005:-.028],[],[0,0,a]);
    mastil(t,{y:.18,largo:.3,w:.034,madera:'#8a5a33',cabeza:'#4fb061',z:-.055,cuerdas:4});t.fin()}};

  // Compañeros de hombro: se agarran por delante del hombro derecho de la pantalla.
  const hombro=ctx=>{const g=new THREE.Group(),big=gordo(ctx.look);g.position.set(ctx.fem?.53:.59,1.23,ctx.fem?.27:.3);if(big)g.position.z+=.06;if(ctx.hooded){g.position.x+=.06;g.position.z+=.2}ctx.up.add(g);return g};
  P.camaleon={draw(ctx){const g=hombro(ctx),t=taller(g,.012);g.rotation.y=.12;const C1='#ff7d6b',C2='#5b3fa0',C3='#ffc93c';
    // Franjas anchas moradas que cruzan el lomo y anillas en la cola; la barriga se queda lisa.
    const bandas=(pts,n,fase,lisa=()=>false)=>{const l=new THREE.CatmullRomCurve3(pts.map(p=>V(...p))).getSpacedPoints(80);return p=>{let u=0,d=9;l.forEach((q,i)=>{const e=q.distanceToSquared(p);if(e<d){d=e;u=i/80}});return !lisa(p,l[Math.round(u*80)])&&Math.sin(u*PI*2*n+fase)>0?C2:C1}};
    const lomo=[[-.19,-.12,.01],[-.1,.0,.03],[.02,.07,.03],[.13,.12,.02]],cola=[[-.15,-.075,.02],[-.235,-.15,.03],[-.33,-.14,.045],[-.375,-.05,.055],[-.345,.03,.06]];
    t(soga(lomo,u=>.045+.062*Math.sin(PI*Math.min(1,u+.12)),{seg:56,sides:20}),bandas(lomo,3.5,-.6,(p,c)=>p.y<c.y-.035));
    // Cola corta y gorda, con la punta hacia arriba.
    t(soga(cola,u=>.056-.028*u,{seg:56,sides:12}),bandas(cola,3.5,-1.2));
    // Cresta de púas por el lomo.
    for(const [x,y,r,s] of [[-.135,.06,.75,.8],[-.07,.125,.6,1],[.005,.17,.45,1.1],[.075,.195,.3,.9]])t(cono(.042,.11,8),C3,[x-.006,y+.01,.028],[s,s,s*.6],[0,0,r]);
    t(ball(1,16,12),C1,[.185,.165,.03],[.108,.082,.08],[0,0,.25]);
    // Casquito de guardia, con ala, cinta y placa.
    const k=[0,0,.22];t(ball(1,16,8),'#2f6fd0',[.158,.262,.03],[.088,.075,.082],k);t(tubo(.112,.112,.016,20),'#234f9c',[.166,.237,.03],[1.08,1,.95],k);t(ball(.02,8,6),C3,[.139,.342,.03]);t(chapa(estrella(.032),.01,.005),'or#f6f6f6',[.166,.28,.116],[],[-.25,0,.22]);
    for(const s of [-1,1]){t(ball(.046,12,9),C3,[.208,.178,.03+s*.074]);t(ball(.02,8,6),'fl'+INK,[.22,.182,.03+s*.111],[1,1,.6],[],true);t(ball(.007,6,5),'fl#ffffff',[.227,.19,.03+s*.121],[],[],true)}
    t(soga([[.125,.125,.098],[.2,.108,.106],[.275,.14,.075]],.008,{seg:8,sides:5}),'#8a2f3c',[],[],[],true);
    for(const [x,y] of [[-.09,-.03],[.08,.06]]){t(soga([[x,y,.07],[x+.03,y-.07,.1],[x-.005,y-.135,.07]],.021,{seg:8,sides:8}),C1);t(ball(1,8,6),C2,[x-.012,y-.142,.065],[.038,.02,.03])}t.fin()}};
  P.pulpito={draw(ctx){const g=hombro(ctx),t=taller(g,.012),C='#ff8f6b';g.position.y-=.01;
    t(cube(2.3),C,[.05,.14,.02],[.165,.16,.145]);for(let i=0;i<7;i++){const a=-.35+i*.62,c=Math.cos(a),s=Math.sin(a);t(soga([[.05+c*.09,.03,.02+s*.08],[.05+c*.17,-.035,.02+s*.14],[.05+c*.2,-.12-(i%2)*.03,.02+s*.13],[.05+c*.245,-.135-(i%2)*.03,.02+s*.17]],u=>.044-.024*u,{seg:10,sides:8}),C);}
    for(const s of [-1,1]){t(ball(1,12,10),'fl'+INK,[.05+s*.068,.14,.152],[.03,.042,.014],[0,s*.3,0],true);t(ball(.011,6,5),'fl#ffffff',[.06+s*.068,.158,.168],[],[],true);t(ball(1,8,6),'#ff5f7e',[.05+s*.118,.095,.13],[.022,.014,.012],[0,s*.7,0],true)}
    t(aro(.022,.0065,PI,10),'fl'+INK,[.05,.112,.164],[],[0,0,PI],true);for(const [x,y,r] of [[-.02,.262,.026],[.07,.28,.019],[.12,.25,.015]])t(ball(1,8,6),'#ffd0b0',[x,y,.1],[r,r*.7,r*.6],[-.7,0,0],true);
    // Un lacito de marinero.
    for(const s of [-1,1])t(ball(1,8,6),'#3f8ff5',[.05+s*.05,.034,.155],[.044,.028,.018],[0,0,s*.35]);t(ball(.02,8,6),'#ffc93c',[.05,.034,.168]);t.fin()}};

  const flota=(ctx,x,y,z=0)=>{const g=new THREE.Group(),sale=abulta(ctx);g.position.set(x-(sale>.5?.05:0),y,z+sale);ctx.up.add(g);return g},NUBE=[[0,0,0,.17],[-.17,-.04,.01,.12],[.17,-.035,.01,.125],[.07,.09,-.02,.13],[-.08,.075,-.01,.11],[.05,-.05,.07,.11]];
  P['nube-grunona']={draw(ctx){const g=flota(ctx,.63,2.54,.17),t=taller(g,.014);for(const [x,y,z,r] of NUBE)t(ball(r,18,13),y>.05?'#8fa3c4':'#7488ad',[x,y,z]);
    for(const s of [-1,1]){t(ball(1,10,8),'fl'+INK,[s*.068-.02,.0,.172],[.02,.028,.012],[],true);t(cube(5),'fl'+INK,[s*.07-.02,.047,.17],[.034,.0085,.008],[0,0,s*.45],true)}t(aro(.03,.008,PI,10),'fl'+INK,[-.02,-.066,.182],[],[],true);
    t(chapa(rayo(.3),.03,.014),'or#f6f6f6',[.1,-.27,.03],[],[0,0,-.1]);t(chapa(rayo(.17),.024,.01),'or#f6f6f6',[-.1,-.215,.05],[],[0,0,.15]);for(const [x,y] of [[-.2,-.22],[.0,-.24],[.215,-.2]])t(ball(1,8,6),'#5ec4ff',[x,y,.02],[.017,.032,.017]);t.fin()}};
  P['nube-arcoiris']={draw(ctx){const g=flota(ctx,.61,2.51,.17),t=taller(g,.014);['#ff5f6d','#ffa53c','#ffdf4f','#45cf8d','#4aa8ff'].forEach((c,i)=>t(aro(.265-i*.036,.0195,PI,22),c,[0,.0,-.03]));
    for(const s of [-1,1])for(const [x,y,r] of [[0,0,.1],[-.085,-.02,.07],[.085,-.02,.07],[.03,.05,.075]])t(ball(r,14,10),PAPER,[s*.185+x*s,-.02+y,.02]);
    for(const s of [-1,1]){t(ball(1,8,6),'fl'+INK,[-.185+s*.036,-.01,.117],[.013,.019,.01],[],true);t(ball(1,8,6),'#ff9dbd',[-.185+s*.066,-.04,.1],[.015,.01,.01],[],true)}t(aro(.017,.006,PI,8),'fl'+INK,[-.185,-.03,.122],[],[0,0,PI],true);
    for(const [x,y,s] of [[.0,-.19,.045],[.19,-.2,.032],[-.17,-.21,.03]])t(chapa(estrella(s),.014,.007),'or#f6f6f6',[x,y,.02],[],[0,0,.2]);t.fin()}};

  // ---------- Premios de nivel
  const roseta=(t,[x,y,z],giro,a,b,centro)=>{const g=giro;for(let i=0;i<12;i++){const k=i/12*PI*2;t(ball(1,8,6),i%2?a:b,[x+Math.cos(k)*.062*Math.cos(g),y+Math.sin(k)*.062,z-Math.cos(k)*.062*Math.sin(g)],[.03,.02,.013],[0,g,k])}
    t(tubo(.058,.058,.024,20),'or#f6f6f6',[x+Math.sin(g)*.012,y,z+Math.cos(g)*.012],[],[PI/2,0,-g]);t(chapa(centro,.01,.004),'#e5383b',[x+Math.sin(g)*.03,y,z+Math.cos(g)*.03],[],[0,g,0],true);
    for(const s of [-1,1])t(chapa(poli([[-.024,0],[.024,0],[.024,-.13],[0,-.105],[-.024,-.13]]),.008,.004,2),s<0?a:b,[x+s*.032,y-.045,z-.006],[],[0,g,s*.22])};
  const banda=(color,borde,a,b,centro,s)=>({draw(ctx){const t=taller(ctx.up,.011),low=Math.max(ctx.fem?.84:.72,.94+ctx.profile[1][1]+.05);bandolera(t,ctx,borde,{s,w:.074,g:.011,out:1.03,hasta:low});bandolera(t,ctx,color,{s,w:.053,g:.017,out:1.035,hasta:low});const x=-s*.02,y=1.0,p=sobre(ctx,x,y,1,1.13);roseta(t,p,-s*.05,a,b,centro);t.fin()}});
  P['banda-campeon']=banda('#2456c9','or#f6f6f6','#e5383b',PAPER,estrella(.036),-1);P['banda-gala']=banda('#ff7aa8','or#f6f6f6','#9a7df0','#ffd6e6',corazon(.05),1);

  P.dron={draw(ctx){const g=flota(ctx,.62,2.57,.17);g.scale.setScalar(.92);g.rotation.set(.12,-.1,-.08);const t=taller(g,.013);t(cube(3),PAPER,[],[.125,.095,.12]);t(cube(3),'#ff6548',[0,.05,-.005],[.108,.058,.105]);t(tubo(.07,.07,.05,20),'#2b3242',[0,-.015,.11],[],[PI/2,0,0]);t(ball(1,14,10),'fl#54e0ff',[0,-.015,.137],[.048,.048,.014],[],true);t(ball(.013,6,5),'fl#ffffff',[-.018,.006,.15],[],[],true);
    for(const x of [-1,1])for(const z of [-1,1]){t(soga([[x*.08,.03,z*.07],[x*.2,.06,z*.13]],.019,{seg:3,sides:6}),'#2b3242');t(tubo(.024,.028,.06,10),'cr#cfd6de',[x*.215,.075,z*.14]);t(cube(4),'#ffc93c',[x*.215,.112,z*.14],[.1,.007,.016],[0,x*z*.6+.3,0]);t(ball(.016,7,5),'#2b3242',[x*.215,.12,z*.14])}
    for(const x of [-1,1])t(soga([[x*.07,-.07,.05],[x*.1,-.15,.05],[x*.1,-.15,-.06],[x*.07,-.07,-.06]],.012,{seg:12,sides:6}),'#2b3242');t(tubo(.006,.006,.09,6),'#2b3242',[-.06,.13,-.05]);t(ball(.02,8,6),'fl#ff4d5e',[-.06,.18,-.05]);t.fin()}};
  P['planeta-bolsillo']={draw(ctx){const g=flota(ctx,.63,2.54,.17);if(abulta(ctx)>.5){g.position.x-=.07;g.position.y-=/espacio|buzo/.test(ctx.look.outfit||'')?.1:.05;g.position.z+=.1}g.rotation.z=.35;const t=taller(g,.013);t(ball(.165,30,24),(p)=>{const y=p.y+Math.sin(p.x*22)*.008;return y>.09?'#ffd27a':y>.045?'#ff8fb4':y>.0?'#ffb36b':y>-.05?'#c86bd6':y>-.095?'#ff8fb4':'#8f63e8'});
    t(lathe([[.215,-.008],[.29,-.01],[.295,0],[.29,.01],[.215,.008],[.21,0],[.215,-.008]],36),'ho#f6f6f6',[],[1,1,1],[.42,0,0]);t(ball(.042,10,8),'cr#dfe6f2',[-.21,.17,.06]);t(chapa(estrella(.05),.016,.008),'or#f6f6f6',[.18,-.19,.06],[],[0,0,-.3]);t(chapa(estrella(.034),.014,.007),'or#f6f6f6',[.1,.235,.02]);t.fin()}};

  const chispa=(t,a,b,seed,k=.03,color='fl#5fdcff',w=.017)=>{const r=rand(seed),n=6;t(soga(Array.from({length:n+1},(_,i)=>{const u=i/n,j=i&&i<n?k:0;return [a[0]+(b[0]-a[0])*u+(r()-.5)*2*j,a[1]+(b[1]-a[1])*u+(r()-.5)*2*j,a[2]+(b[2]-a[2])*u+(r()-.5)*j]}),w,{seg:n*3,sides:5}),color,[],[],[],true)};
  P['mochila-bobina']={draw(ctx){const z=-.43+detras(ctx),t=taller(ctx.back);correas(t,ctx,'#5c3018',{z,hebilla:'or#f6f6f6'});t(cube(5),'#3a4256',[0,.92,z],[.25,.3,.075]);for(const y of [.68,1.16])t(cube(5),'cr#ffa566',[0,y,z-.075],[.262,.035,.135]);
    // La bobina: hilo de cobre enrollado en un núcleo de hierro.
    t(tubo(.085,.085,.44,18),'#262b35',[0,.92,z-.11]);t(soga(Array.from({length:85},(_,i)=>{const a=i/84*PI*2*7;return [Math.cos(a)*.118,.735+i/84*.37,z-.11+Math.sin(a)*.118]}),.0235,{seg:150,sides:7}),'cr#ffb27a');
    for(const s of [-1,1]){t(tubo(.03,.03,.42,10),'or#f6f6f6',[s*.205,.92,z-.13]);const p=[s*.77,1.42,z-.02];t(soga([[s*.22,1.13,z-.05],[s*.42,1.16,z-.02],[s*.66,1.22,z],[s*.77,1.38,z-.02]],.022,{seg:14,sides:8}),'cr#ffb27a');for(const d of [0,.05])t(tubo(.05,.05,.024,14),PAPER,[s*.755,1.29+d,z-.01]);t(ball(.072,16,12),'or#f6f6f6',p);
      chispa(t,[p[0]+s*.05,p[1]+.05,p[2]],[p[0]+s*.2,p[1]+.17,p[2]],41+s,.035);chispa(t,[p[0],p[1]+.06,p[2]],[p[0]+s*.03,p[1]+.24,p[2]],77+s,.045);chispa(t,[p[0]+s*.06,p[1],p[2]],[p[0]+s*.24,p[1]-.05,p[2]],95+s,.035)}
    t(tubo(.052,.052,.03,16),PAPER,[0,.68,z-.205],[],[PI/2,0,0]);t(cube(5),'fl#e5383b',[.01,.69,z-.223],[.006,.026,.003],[0,0,-.6],true);t.fin()}};
  P['mochila-plasma']={draw(ctx){const z=-.45+detras(ctx),y=.95,t=taller(ctx.back);correas(t,ctx,'#5b3fa0',{z,hebilla:'or#f6f6f6'});t(tubo(.17,.22,.1,24),'#3b2a6b',[0,y-.27,z-.04]);t(aro(.2,.026),'or#f6f6f6',[0,y-.22,z-.04],[],[PI/2,0,0]);t(cube(4),'#3b2a6b',[0,y,z+.12],[.2,.27,.045]);
    // Dentro de la bola: el núcleo y los rayos, que acaban en el cristal.
    const c=[0,y+.02,z-.05],R=.245;t(tubo(.02,.028,.2,8),'or#f6f6f6',[0,y-.13,z-.05]);t(ball(.055,14,10),'fl#fff0ff',c,[],[],true);const r=rand(913);for(let i=0;i<11;i++){const a=i*2.4,h=1-(i+.5)/11*1.6,q=Math.sqrt(Math.max(0,1-h*h)),e=[c[0]+Math.cos(a)*q*R*.96,c[1]+h*R*.96,c[2]+Math.sin(a)*q*R*.96];chispa(t,c,e,Math.floor(r()*9e5)+7,.03,i%2?'fl#ff8ae6':'fl#d9bcff',.013);t(ball(.02,7,5),'fl#ffd6ff',e,[],[],true)}
    t.fin();add(ctx.back,sphere(R,26,18),flat('#5a2fc2',.34),c,[],[],.045).castShadow=false;const u=taller(ctx.back,0);u(ball(1,10,8),'fl#ffffff',[-.1,y+.14,z-.05-.2],[.045,.022,.01],[.5,.4,.6],true);
    u.fin()}};

  // ---------- Capas
  const capa=(dibujo,broche,vivo)=>({draw(ctx){const {fem,back,look}=ctx,ex=gordo(look)?.08:look.top==='sudadera'?.05:0,W=fem?.31:.36,D=(fem?.3:.345)+ex,pliegue=(u,v)=>.028*v*Math.cos(u*13);
    const g=tela((u,v)=>{const w=W+(fem?.27:.25)*v**.8;return [u*w,1.235-.05*u*u-v*(.86-.05*u*u),-(D+.17*v)+(.13+.03*v)*u*u+pliegue(u,v)]},44,14,.024),t=taller(back);
    add(back,g.clone(),mat(null,kit.paint(dibujo,256)));t(g,'no'+INK);
    for(const s of [-1,1]){const x=fem?.2:.25;t(soga([[s*(x+.03),1.2,-(D-.05)],[s*x,1.3,-.2],[s*x,1.345,0],sobre(ctx,s*(x-.02),1.22,1,1.06),sobre(ctx,s*(x-.07),1.15,1,1.07),sobre(ctx,s*.075,1.09,1,1.07)],u=>[.075-.035*u,.017],{seg:24,sides:8,fuera:lejos}),vivo)}
    const p=sobre(ctx,0,1.09,1,1.09);broche(t,p);t.fin()}});
  P['capa-tormenta']=capa((c,S)=>{const g=c.createLinearGradient(0,0,0,S);g.addColorStop(0,'#1d2f63');g.addColorStop(1,'#2f55c4');c.fillStyle=g;c.fillRect(0,0,S,S);c.fillStyle='#ffc93c';c.fillRect(0,S*.93,S,S*.07);c.fillRect(0,0,S*.025,S);c.fillRect(S*.975,0,S*.025,S);const r=(x,y,s,f)=>{c.fillStyle=f;c.beginPath();RAYO.forEach(([a,b],i)=>c[i?'lineTo':'moveTo'](x+a*s*.62,y-b*s));c.closePath();c.fill()};r(S*.505,S*.485,S*.6,'#101a3a');r(S*.5,S*.47,S*.56,'#ffd75e');for(const [x,y,s] of [[.18,.3,.16],[.82,.26,.16],[.14,.68,.2],[.86,.7,.2]])r(S*x,S*y,S*s,'#7fc8ff')},
    (t,[x,y,z])=>{t(tubo(.062,.062,.024,20),'or#f6f6f6',[x,y,z],[],[PI/2,0,0]);t(chapa(rayo(.085),.012,.005),'#2456c9',[x,y,z+.016],[],[],true)},'#1d2f63');
  P['capa-estrellas']=capa((c,S)=>{const g=c.createLinearGradient(0,0,0,S);g.addColorStop(0,'#2a1f63');g.addColorStop(.55,'#6a3fb8');g.addColorStop(1,'#ff8fc0');c.fillStyle=g;c.fillRect(0,0,S,S);const e=(x,y,r,f)=>{c.fillStyle=f;c.beginPath();for(let i=0;i<10;i++){const a=-PI/2+i*PI/5,k=i%2?r*.45:r;c.lineTo(x+Math.cos(a)*k*.7,y+Math.sin(a)*k)}c.closePath();c.fill()},r=rand(77);
      c.fillStyle='#fff3c4';c.beginPath();c.ellipse(S*.5,S*.56,S*.12,S*.165,0,0,7);c.fill();const h=c.createLinearGradient(0,0,0,S);h.addColorStop(0,'#2a1f63');h.addColorStop(.55,'#6a3fb8');h.addColorStop(1,'#ff8fc0');c.fillStyle=h;c.beginPath();c.ellipse(S*.555,S*.525,S*.1,S*.14,0,0,7);c.fill();
      for(const [x,y,q] of [[.18,.2,.06],[.82,.24,.07],[.3,.45,.05],[.72,.5,.05],[.14,.62,.075],[.87,.66,.075],[.32,.78,.06],[.68,.8,.06],[.5,.86,.045],[.6,.55,.04]])e(S*x,S*y,S*q,'#fff3c4');c.fillStyle='#ffffff';for(let i=0;i<44;i++){c.beginPath();c.arc(r()*S,r()*S*.95,1+r()*1.6,0,7);c.fill()}c.fillStyle='#fff3c4';c.fillRect(0,S*.955,S,S*.045)},
    (t,[x,y,z])=>{t(chapa(estrella(.078),.022,.01),'or#f6f6f6',[x,y,z+.006]);t(ball(.026,10,8),'ho#f6f6f6',[x,y,z+.03])},'#3a2a80');

  // ---------- Legendarias
  const alas=(ctx,y,giro,draw)=>{const z=-.4+(gordo(ctx.look)?-.07:ctx.look.top==='sudadera'?-.05:0);for(const s of [-1,1]){const g=new THREE.Group();g.position.set(s*.1,y,z);g.rotation.y=s*giro;if(ctx.fem)g.scale.setScalar(.9);ctx.back.add(g);const t=taller(g,.013);draw(t,s);t.fin()}return z};
  const engranaje=(r,n,d=.03)=>{const s=new THREE.Shape();for(let i=0;i<n;i++)for(const [k,q] of [[.0,.82],[.18,1],[.5,1],[.68,.82]]){const a=(i+k)/n*PI*2;s[i||k?'lineTo':'moveTo'](Math.cos(a)*r*q,Math.sin(a)*r*q)}s.closePath();const h=new THREE.Path();h.absarc(0,0,r*.34,0,PI*2,true);s.holes.push(h);return chapa(s,d,.006,6)};
  P['alas-relojeria']={draw(ctx){const pluma=(l,w)=>suave([[0,-w*.5],[l*.45,-w*.95],[l*.86,-w*.62],[l,.0],[l*.84,w*.5],[l*.4,w*.62],[0,w*.5]]);
    const z=alas(ctx,1.06,.2,(t,s)=>{const fila=(n,l0,l1,a0,a1,w,color,dz)=>{for(let i=0;i<n;i++){const u=i/(n-1),l=l0+(l1-l0)*u**1.2,a=a0+(a1-a0)*u;t(chapa(pluma(l,w),.012,.008,3),color,[s*.05,0,dz+i*.0045],[s,1,1],[0,0,s*a])}};
      fila(7,1.14,.6,.63,-.72,.092,'or#f6f6f6',.0);fila(6,.8,.42,.56,-.62,.084,'cr#ffa566',-.045);fila(5,.5,.3,.5,-.52,.072,'cr#eef2f7',-.085);
      t(engranaje(.15,10),'or#f6f6f6',[s*.09,.02,-.13]);t(engranaje(.085,8),'cr#ffa566',[s*.24,.13,-.125],[],[0,0,.2]);t(ball(.04,12,9),'fl#54e0ff',[s*.09,.02,-.14])});
    const t=taller(ctx.back);t(cube(4),'#5c3018',[0,1.04,z+.02],[.13,.17,.05]);t(tubo(.07,.07,.03,18),'or#f6f6f6',[0,1.04,z-.04],[],[PI/2,0,0]);correas(t,ctx,'#5c3018',{z:z-.03,hebilla:'or#f6f6f6'});t.fin()}};
  P['alas-cristal']={draw(ctx){const arriba=[[.02,.04],[.22,.42],[.55,.84],[.92,1.0],[1.1,.84],[1.08,.52],[.86,.22],[.5,.04],[.2,-.02]],abajo=[[.02,.02],[.3,.0],[.62,-.08],[.8,-.28],[.74,-.52],[.54,-.68],[.36,-.6],[.2,-.36],[.08,-.12]],dentro=(l,k,cx,cy)=>l.map(([x,y])=>[cx+(x-cx)*k,cy+(y-cy)*k]);
    const z=alas(ctx,1.0,.22,(t,s)=>{for(const [l,cx,cy,dz] of [[arriba,.62,.5,0],[abajo,.45,-.28,.03]]){t(chapa(suave(l),.02,.012,4),'or#f6f6f6',[0,0,dz],[s,1,1]);t(chapa(suave(dentro(l,.86,cx,cy)),.046,.004,4),'ho#f6f6f6',[0,0,dz],[s,1,1],[],true)}
      // Nervios y gotas de luz por las dos caras.
      for(const [x,y] of [[.95,.86],[1.0,.5],[.6,.76]])t(soga([[s*.08,.06,0],[s*x*.5,y*.52+.03,0],[s*x,y,0]],u=>[.014-.005*u,.036],{seg:8,sides:6,fuera:()=>V(0,0,1)}),'or#f6f6f6',[],[],[],true);for(const [x,y] of [[.68,-.3],[.5,-.58]])t(soga([[s*.08,0,.03],[s*x*.55,y*.5,.03],[s*x,y,.03]],u=>[.013-.004*u,.036],{seg:8,sides:6,fuera:()=>V(0,0,1)}),'or#f6f6f6',[],[],[],true);
      for(const [x,y,r,dz] of [[.93,.68,.05,0],[.74,.58,.034,0],[.62,-.45,.044,.03]])for(const k of [-1,1])t(ball(1,10,8),'fl#ffffff',[s*x,y,dz+k*.032],[r,r,.01],[],true)});
    const t=taller(ctx.back);t(soga([[0,1.2,z-.01],[0,1,z-.03],[0,.78,z-.01]],u=>.035+.03*Math.sin(PI*u),{seg:12,sides:10}),'or#f6f6f6');correas(t,ctx,'#cdbcff',{z,w:.03,hebilla:'or#f6f6f6'});t.fin()}};
  // ---------- La feria del buen ojo (temporada 2 del pase)
  const FERIA={rojo:'#e5383b',noche:'#16213f',luz:'#ffc93c',crema:'#fff3d9',agua:'#22b8a8'};
  // Torneado ligero: con menos vueltas que el de siempre, que aquí se juntan muchas piezas.
  const torno=(perfil,n)=>new THREE.LatheGeometry(new THREE.SplineCurve(perfil.map(([x,y])=>new THREE.Vector2(x,y))).getPoints(perfil.length+2).map(p=>p.setX(Math.max(0,p.x))),n);
  // Un «?» pintado: primero la tinta y encima el color.
  const pregunta=(c,S)=>{for(const [color,w] of [[INK,.2],[FERIA.rojo,.125]]){c.strokeStyle=c.fillStyle=color;c.lineWidth=S*w;c.lineCap=c.lineJoin='round';c.beginPath();c.arc(S*.5,S*.35,S*.16,PI*.98,PI*2.3);c.quadraticCurveTo(S*.5,S*.52,S*.5,S*.62);c.stroke();c.beginPath();c.arc(S*.5,S*.82,S*w*.62,0,7);c.fill()}};
  P['tarro-caramelos']={draw(ctx){const {rojo,noche,luz,crema,agua}=FERIA,z=-.71+detras(ctx),cuero='#7a4a28',taco=n=>blob(ball(1,12,8),n),giro=-.58,s=taller(ctx.back,.011);correas(s,ctx,cuero,{z:-.36+detras(ctx),hebilla:'or#f6f6f6'});s(taco(5),cuero,[0,.96,-.35+detras(ctx)],[.275,.225,.035]);s(taco(4),shade(cuero,.8),[.16,1.02,z+.33],[.13,.13,.06]);s.fin();
    const g=new THREE.Group();g.position.set(.45,1.13,z);g.rotation.set(-.08,0,giro);g.scale.setScalar(1.02);ctx.back.add(g);const t=taller(g,.009),r=rand(2027),grano=(q,w,h=4)=>new THREE.SphereGeometry(q,w,h,0,PI*2,0,PI*.56),tonos=[rojo,luz,agua,'#ff7ab0','#fffdf7','#9a7df0','#ff8a2a','#4aa8ff'];
    // Caramelos por capas, pegados al cristal; por dentro, un relleno oscuro. Los hay lisos, a rayas y envueltos. Solo media bola, la que mira hacia fuera; donde los tapa la espalda no se ponen.
    t(tubo(.2,.2,.62,14),'#7d1f2e',[0,-.08,0],[],[],true);let k=0;
    for(const [y,q,n] of [[-.335,.262,12],[-.222,.27,12],[-.109,.27,12],[.004,.27,12],[.117,.262,12],[.218,.2,9],[.285,.1,5]])for(let i=0;i<n;i++,k++){const a=(i+(k%2?.08:-.08)+(Math.round(y*9)%2)*.5)/n*PI*2;if(y<.2&&Math.sin(a)<-.25&&Math.cos(a)>.35)continue;const fuera=[PI/2,0,-a],p=[Math.sin(a)*q,y+(r()-.5)*.03,Math.cos(a)*q],c=tonos[Math.floor(r()*8)],tipo=Math.floor(r()*4);
      if(tipo===1)t(grano(.066,14),v=>Math.sin(Math.atan2(v.y-p[1],(v.x-p[0])*Math.cos(a)-(v.z-p[2])*Math.sin(a))*4)>0?c:c==='#fffdf7'?rojo:'#fffdf7',p,[],fuera);
      else if(tipo===2){const b=r()*3;t(grano(.052,8),c,p,[],fuera);for(const m of [-1,1])t(cono(.036,.05,6),c,[p[0]+m*Math.cos(b)*Math.cos(a)*.062,p[1]+m*Math.sin(b)*.062,p[2]-m*Math.cos(b)*Math.sin(a)*.062],[],[0,a,b+m*PI/2])}
      else t(grano(.066,9),c,p,[],fuera)}
    // Arneses de cuero, culo grueso del tarro, boca y pomo de la tapa.
    for(const y of [-.27,.13])t(new THREE.CylinderGeometry(.371,.371,.052,30,1,true),cuero,[0,y,0]);for(const y of [-.27,.13])t(taco(5),'or#f6f6f6',[-.2,y,-.31],[.045,.04,.014],[0,.57,0]);
    t(torno([[0,-.435],[.27,-.435],[.325,-.415],[.345,-.385],[.32,-.385],[0,-.39]],28),'#bfe6f5');t(new THREE.TorusGeometry(.262,.022,6,28),'#d5f1fb',[0,.335,0],[],[PI/2,0,0]);t(ball(.06,10,7),'or#f6f6f6',[0,.565,0]);
    for(const [a,y,l] of [[PI-.95,-.07,.13],[PI-.8,-.03,.06],[1.25,-.05,.12]])t(soga([-1,0,1].map(m=>[Math.sin(a)*.358,y+m*l,Math.cos(a)*.358]),[.013,.006],{seg:4,sides:6,fuera:c=>V(c.x,0,c.z)}),'fl#ffffff',[],[],[],true);
    // La etiqueta sigue la curva del cristal y queda casi derecha aunque el tarro vaya ladeado.
    const etiqueta=tela((u,v)=>{const X=u*.175*(1-.1*Math.abs(2*v-1)**6),Y=.175-.35*v,f=-.44,a=PI+(X*Math.cos(f)-Y*Math.sin(f))/.366;return [Math.sin(a)*.366,-.07+X*Math.sin(f)+Y*Math.cos(f),Math.cos(a)*.366]},14,8,.012);add(g,etiqueta.clone(),mat(null,kit.paint((c,S)=>{c.fillStyle=crema;c.fillRect(0,0,S,S);c.strokeStyle=agua;c.lineWidth=S*.05;c.strokeRect(S*.07,S*.07,S*.86,S*.86);pregunta(c,S)},128)));t(etiqueta,'no'+INK);t.fin();
    const vidrio=add(g,torno([[0,-.44],[.29,-.44],[.342,-.41],[.356,-.35],[.356,.15],[.335,.225],[.265,.3],[.255,.35]],28),flat('#c8ecfa',.2),[],[],[],.013);vidrio.castShadow=false;vidrio.material.depthWrite=false;
    add(g,torno([[.27,.335],[.3,.34],[.305,.36],[.305,.43],[.29,.46],[.2,.505],[.06,.525],[0,.525]],40),mat(null,kit.paint((c,S)=>{for(let i=0;i<20;i++){c.fillStyle=i%2?crema:rojo;c.fillRect(i*S/20,0,S/20+1,S)}},256)),[],[],[],.014);
    // Una cartulina con su «?» cuelga de la boca: es lo que se lee de frente.
    const h=new THREE.Group();h.position.set(.91,1.09,z+.13);h.rotation.set(0,.1,-.1);ctx.back.add(h);const u=taller(h,.01);u(soga([[-.13,.2,-.06],[-.05,.17,0],[0,.085,0]],.008,{seg:8,sides:5}),noche);u(chapa(suave([[-.08,-.1],[0,-.105],[.08,-.1],[.085,0],[.08,.075],[.04,.11],[-.04,.11],[-.08,.075],[-.085,0]]),.012,.006,3),crema);
    for(const m of [1,-1]){u(new THREE.TorusGeometry(.032,.0125,5,9,PI*1.3),'fl'+rojo,[0,.032,m*.014],[m,1,1],[0,0,-PI*.32*m],true);u(ball(.0135,7,5),'fl'+rojo,[m*.004,-.018,m*.014],[],[],true);u(ball(.016,8,6),'fl'+rojo,[m*.004,-.062,m*.014],[],[],true)}u.fin()}};
  P['globo-cesta']={draw(ctx){const {rojo,noche,crema,agua}=FERIA,mimbre='#c98a4b',g=new THREE.Group(),N=12;
    // Flota a la izquierda de la pantalla. Si el pelo o el gorro llegan hasta ahí, se adelanta hasta el primer sitio libre.
    const X=-.69,Y=2.26,puntos=[],v=V(),inv=new THREE.Matrix4();ctx.up.updateWorldMatrix(true,true);inv.copy(ctx.up.matrixWorld).invert();ctx.head.traverse(m=>{const p=m.geometry?.attributes.position;if(p)for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).applyMatrix4(inv);if(v.y>Y-.12&&v.x<-.3)puntos.push([v.x,v.y,v.z])}});
    const Z=[.08,.25,.42,.6,.78,.95].find(z=>!puntos.some(([x,y,q])=>Math.hypot(x-X,q-z)<(y<Y+.24?.15:.25)))??.95;g.position.set(X,Y,Z);g.rotation.set(.05,.2,.03);g.scale.setScalar(.83);ctx.up.add(g);
    const t=taller(g,.011),perfil=new THREE.SplineCurve([[.065,.28],[.115,.37],[.205,.5],[.25,.64],[.232,.76],[.165,.85],[.075,.895],[.001,.903]].map(p=>new THREE.Vector2(...p))).getPoints(15),radio=y=>{const i=Math.max(1,perfil.findIndex(p=>p.y>=y)),a=perfil[i-1],b=perfil[i];return a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y)},gajo=a=>.95+.05*Math.abs(Math.sin(a*N/2))**.6;
    // La vela, a gajos abombados.
    const vela=new THREE.LatheGeometry(perfil,N*4),q=vela.attributes.position;for(let i=0;i<q.count;i++){const k=gajo(Math.atan2(q.getX(i),q.getZ(i)));q.setX(i,q.getX(i)*k);q.setZ(i,q.getZ(i)*k)}vela.computeVertexNormals();
    add(g,vela,mat(null,kit.paint((c,S)=>{for(let i=0;i<N;i++){c.fillStyle=[rojo,crema,agua,crema][i%4];c.fillRect(i*S/N,0,S/N+1,S)}},256)),[],[],[],.014);t(aro(.066,.013,PI*2,20),'or#f6f6f6',[0,.28,0],[],[PI/2,0,0]);t(ball(.026,10,8),'or#f6f6f6',[0,.915,0]);
    // Bombillas en guirnalda: el cable cuelga entre gajo y gajo.
    const cable=(a,sale=.012)=>{const y=.6-.055*Math.abs(Math.sin(a*3)),r=radio(y)*gajo(a)+sale;return [Math.sin(a)*r,y,Math.cos(a)*r]};t(soga(Array.from({length:49},(_,i)=>cable(i/48*PI*2)),.008,{seg:72,sides:5}),noche,[],[],[],true);
    for(let i=0;i<18;i++){const a=(i+.5)/18*PI*2,p=cable(a,.03);t(ball(.025,8,5),'fl#ffd23f',p);t(ball(.011,5,4),'fl#fffbe0',cable(a,.05),[],[],true)}
    // Cesta de mimbre con borde de cuero, cuerdas, quemador y saquitos.
    add(g,blob(ball(1,16,8),4),mat(null,kit.paint((c,S)=>{c.fillStyle='#8a5a33';c.fillRect(0,0,S,S);const n=12,w=S/n;for(let j=0;j<n;j++)for(let i=0;i<n*2;i++){c.fillStyle=(i+j)%2?mimbre:'#e3ad68';c.beginPath();c.roundRect(i*w/2+1,j*w+1.5,w/2-1,w-3,3);c.fill()}},256)),[0,0,0],[.112,.082,.096],[],.012);
    t(tubo(.09,.09,.03,4),'#4a2a18',[0,.073,0],[1.45,1,1.2],[0,PI/4,0],true);const borde=a=>{const c=Math.cos(a),s=Math.sin(a),k=(Math.abs(c)**4+Math.abs(s)**4)**-.25;return [c*k*.106,.076,s*k*.09]};t(soga(Array.from({length:25},(_,i)=>borde(i/24*PI*2)),.0155,{seg:28,sides:6}),'#7a4a28');
    for(const s of [-1,1])for(const d of [-1,1])t(tubo(.006,.006,.215,5),'#5c3018',[s*.071,.18,d*.062],[],[d*-.105,0,s*.17]);t(tubo(.022,.03,.04,10),'cr#cfd6de',[0,.155,0]);t(ball(1,10,8),'fl#ff8a2a',[0,.215,0],[.026,.05,.026]);t(ball(1,8,6),'fl#ffe680',[0,.205,.012],[.015,.032,.016],[],true);
    for(const [a,c] of [[.95,'#e9c98f'],[2.2,'#d9b27a'],[3.95,'#e9c98f'],[5.35,'#d9b27a']]){const [x,,z]=borde(a),k=1.17;t(tubo(.005,.005,.07,5),'#5c3018',[x*k,.045,z*k],[],[],true);t(ball(1,8,6),c,[x*k,-.02,z*k],[.031,.038,.031]);t(cono(.02,.03,6),c,[x*k,.02,z*k],[],[PI,0,0]);t(aro(.0135,.006,PI*2,10),rojo,[x*k,.012,z*k],[],[PI/2,0,0],true)}
    t.fin()}};
  // En primera persona solo se dibuja lo que va en los brazos: lo demás taparía la vista.
  const BRAZOS=['munequera','cuentas','reloj-buzo','reloj-girasol','guantes-boxeo','manoplas-nieve'];
  for(const id in P)if(!BRAZOS.includes(id)){const {draw}=P[id];P[id].draw=ctx=>ctx.immersive||draw(ctx)}
  return P;
};
