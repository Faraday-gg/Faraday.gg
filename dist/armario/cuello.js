// Lo que se lleva al cuello. Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// Todo se apoya en la superficie de la prenda (onTorso), así que la misma pieza vale para una camiseta y para un plumas. Las
// partes del mismo material se funden en una sola malla, con el contorno sacado hacia fuera por sus normales.
export default kit=>{
  const tCuello=globalThis.I18n?.de('armario-cuello')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const {THREE,mat,flat,metal,sphere,paint,rand,tinted,INK}=kit,PI=Math.PI;
  const {sin,cos,abs,min,max,sqrt}=Math,V=(x,y,z)=>new THREE.Vector3(x,y,z),mezcla=(a,b,k)=>a+(b-a)*k,liso=(a,b,x)=>{const k=min(1,max(0,(x-a)/(b-a)));return k*k*(3-2*k)};

  // --- Colocar -------------------------------------------------------------------------------------------------------------
  const T=(x=0,y=0,z=0,rx=0,ry=0,rz=0,s=1)=>{const e=Array.isArray(s)?s:[s,s,s];return new THREE.Matrix4().compose(V(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)),V(...e))};
  const cil=(r1,r2,h,n=18)=>new THREE.CylinderGeometry(r1,r2,h,n),cono=(r,h,n=8)=>new THREE.ConeGeometry(r,h,n);
  const aroG=(r,g,n=18,m=7,arco=PI*2)=>new THREE.TorusGeometry(r,g,m,n,arco);
  const torno=(perfil,n=18,filas=14)=>new THREE.LatheGeometry(new THREE.SplineCurve(perfil.map(([r,y])=>new THREE.Vector2(r,y))).getPoints(filas).map(p=>new THREE.Vector2(max(0,p.x),p.y)),n),pildora=(r,l)=>new THREE.CapsuleGeometry(r,l,3,10);
  const bola=(r,w=12,h=8)=>sphere(r,w,h),caja=(n,w=18,h=12)=>kit.blob(sphere(1,w,h),n);

  // Funde trozos [geometría, matriz, color] en una geometría; el color va en cada vértice.
  function funde(trozos){
    const pos=[],nor=[],uv=[],col=[],idx=[],c=new THREE.Color();
    for(const [g,m,color='#ffffff'] of trozos){
      const h=g.clone();if(m)h.applyMatrix4(m);const p=h.attributes.position,n=h.attributes.normal,t=h.attributes.uv,base=pos.length/3;c.set(color);
      for(let i=0;i<p.count;i++){pos.push(p.getX(i),p.getY(i),p.getZ(i));nor.push(n.getX(i),n.getY(i),n.getZ(i));uv.push(t?t.getX(i):0,t?t.getY(i):0);col.push(c.r,c.g,c.b)}
      if(h.index)for(let i=0;i<h.index.count;i++)idx.push(base+h.index.getX(i));else for(let i=0;i<p.count;i++)idx.push(base+i);
      h.dispose();
    }
    const g=new THREE.BufferGeometry();for(const [k,v,n] of [['position',pos,3],['normal',nor,3],['uv',uv,2],['color',col,3]])g.setAttribute(k,new THREE.Float32BufferAttribute(v,n));
    g.setIndex(idx);return g;
  }
  // Normales medias de los vértices que coinciden: así el contorno no se abre en los cantos.
  function suaves(g){
    const p=g.attributes.position,n=g.attributes.normal.clone(),mapa=new Map(),v=new THREE.Vector3(),q=i=>Math.round(p.getX(i)*4e3)+'|'+Math.round(p.getY(i)*4e3)+'|'+Math.round(p.getZ(i)*4e3);
    const claves=Array.from({length:p.count},(_,i)=>q(i));claves.forEach((k,i)=>{const w=mapa.get(k);if(w)w.add(v.fromBufferAttribute(n,i));else mapa.set(k,new THREE.Vector3().fromBufferAttribute(n,i))});
    for(const w of mapa.values())w.normalize();claves.forEach((k,i)=>{const w=mapa.get(k);n.setXYZ(i,w.x,w.y,w.z)});return n;
  }
  // Superficie a partir de una rejilla de puntos; cierra = la primera y la última fila son la misma.
  function rejilla(puntos,uvs,cierra=false,vuelta=false){
    const I=puntos.length,J=puntos[0].length,pos=[],uv=[],idx=[];
    for(let i=0;i<I;i++)for(let j=0;j<J;j++){const p=puntos[i][j];pos.push(p.x,p.y,p.z);uv.push(...uvs[i][j]);if(i<I-1&&j<J-1){const a=i*J+j,b=a+J;idx.push(a,a+1,b,a+1,b+1,b)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    const n=g.attributes.normal,junta=(a,b)=>{const v=V(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z)};
    if(vuelta)for(let i=0;i<I;i++)junta(i*J,i*J+J-1);if(cierra)for(let j=0;j<J;j++)junta(j,(I-1)*J+j);
    return g;
  }

  // Lo que necesita cada pieza para apoyarse en la ropa de este muñeco.
  function cuerpo({up,fem,look,onTorso,profile}){
    const extra=look.top==='plumas'?.05:look.top==='sudadera'?.022:0,bajo=.94+profile[0][1]+.07;
    const S=(a,y)=>{const [x,,z]=onTorso(a,min(1.31,max(bajo,y)),1);return V(x,y,z)};
    const N=(a,y)=>{const u=S(a+.02,y).sub(S(a-.02,y)),v=S(a,min(1.31,y+.02)).sub(S(a,min(1.31,y+.02)-.04));return u.cross(v).normalize()};
    // Punto a la distancia d de la tela.
    const P=(a,y,d=0)=>S(a,y).addScaledVector(N(a,y),d+extra);
    // Ángulo que cae en la x pedida a esa altura (para medir de frente y no en grados).
    const A=(x,y)=>Math.asin(max(-.98,min(.98,x/(S(PI/2,y).x||.3))));
    // Matriz apoyada en la tela: z hacia fuera, y hacia arriba; giro = vuelta en ese plano.
    const en=(a,y,d=0,giro=0,s=1)=>{const z=N(a,y),x=V(0,1,0).cross(z).normalize(),e=z.clone().cross(x),m=new THREE.Matrix4().makeBasis(x,e,z).setPosition(P(a,y,d));return m.multiply(T(0,0,0,0,0,giro,s))};
    // Igual, pero siempre derecha (para lo que cuelga por su peso).
    const cuelga=(a,y,d=0,giro=0,s=1)=>{const p=P(a,y,d),n=N(a,y);return T(p.x,p.y,p.z,0,Math.atan2(n.x,n.z),0).multiply(T(0,0,0,0,0,giro,s))};
    // Vuelta al cuello: yf = altura delante, ys = en los hombros, yb = detrás; p alto = más en pico.
    const aro=(yf,ys=1.25,yb=1.22,p=1)=>t=>{const a=-PI+PI*2*t,c=cos(a);return [a,c>0?mezcla(ys,yf,c**p):mezcla(ys,yb,-c),0]};
    const curva=puntos=>{const c=new THREE.CatmullRomCurve3(puntos.map(q=>V(q[0],q[1],q[2]||0)),false,'centripetal');return t=>{const q=c.getPoint(min(1,max(0,t)));return [q.x,q.y,q.z]}};
    // Colgado de los hombros con las dos puntas delante: x = dónde caen, y1/y2 = hasta dónde llega cada una.
    const caido=(x,y1,y2=y1)=>curva([[A(-x*.95,.95),y1],[A(-x,.95),mezcla(y1,1.1,.6)],[A(-x*1.12,1.13),1.13],[-1.25,1.255],[-PI*.75,1.25],[-PI,1.215],[-PI*1.25,1.25],[-PI*2+1.25,1.255],[-PI*2+A(x*1.12,1.13),1.13],[-PI*2+A(x,.95),mezcla(y2,1.1,.6)],[-PI*2+A(x*.95,.95),y2]]);
    // Sección de w × g (medias medidas) que recorre un camino pegada a la tela. w y g pueden depender de t; levanta = separación.
    function tubo(camino,w,g=w,{seg=64,rad=10,cierra=false,levanta=0,n=2,rep=1,t0=0,t1=1}={}){
      const f=v=>typeof v==='function'?v:()=>v,W=f(w),G=f(g),L=f(levanta),puntos=[],uvs=[];
      const en3=t=>{const [a,y,d]=camino(t);return P(a,y,d+G(t)*.82+L(t))},ultimo=cierra?seg:seg+4;
      for(let i=0;i<=ultimo;i++){
        const j=cierra?i:min(seg,max(0,i-2)),k=cierra?1:i===0||i===ultimo?0:i===1||i===ultimo-1?.8:1,t=mezcla(t0,t1,j/seg),[a,y]=camino(t),c=en3(t),fuera=N(a,y);
        const e=.004,tan=(cierra?en3((t+e)%1).sub(en3((t-e+1)%1)):en3(min(t1,t+e)).sub(en3(max(t0,t-e)))).normalize(),lado=fuera.clone().cross(tan).normalize(),alto=tan.clone().cross(lado);
        const fila=[],fu=[];for(let q=0;q<=rad;q++){const h=q/rad*PI*2,ch=cos(h),sh=sin(h),x=Math.sign(ch)*abs(ch)**(2/n),z=Math.sign(sh)*abs(sh)**(2/n);fila.push(c.clone().addScaledVector(lado,x*W(t)*k).addScaledVector(alto,z*G(t)*k));fu.push([t*rep,(ch+1)/2])}
        puntos.push(fila);uvs.push(fu);
      }
      return rejilla(puntos,uvs,cierra,true);
    }
    // Paño sobre la tela entre dos alturas (funciones del ángulo). d(a,v) = grosor, con v de 0 (arriba) a 1 (abajo).
    function manto(a0,a1,arriba,abajo,d,{na=56,nv=8,uv=null,cierra=abs(a1-a0)>6.2}={}){
      const puntos=[],uvs=[],columnas=[];for(let i=0;i<=na;i++)columnas.push([i/na,1]);if(!cierra){columnas.unshift([0,0]);columnas.push([1,0])}
      for(const [k,tapa] of columnas){const a=mezcla(a0,a1,k),yt=arriba(a),yb=abajo(a),fila=[],fu=[];
        for(let j=-1;j<=nv+1;j++){const v=min(1,max(0,j/nv)),y=mezcla(yt,yb,v),p=P(a,y,tapa&&j>=0&&j<=nv?d(a,v):-.004);fila.push(p);fu.push(uv?uv(a,v,p):[k,1-v])}
        puntos.push(fila);uvs.push(fu)}
      return rejilla(puntos,uvs,cierra);
    }
    // n sitios repartidos por igual a lo largo de un camino: [ángulo, altura, t].
    function reparte(camino,n,{t0=0,t1=1,cierra=false}={}){
      const M=240,suma=[0],q=i=>{const [a,y]=camino(mezcla(t0,t1,i/M));return P(a,y)};let antes=q(0);for(let i=1;i<=M;i++){const p=q(i);suma.push(suma[i-1]+p.distanceTo(antes));antes=p}
      return Array.from({length:n},(_,i)=>{const meta=suma[M]*(cierra?i/n:n>1?i/(n-1):.5);let k=1;while(k<M&&suma[k]<meta)k++;const f=(meta-suma[k-1])/(suma[k]-suma[k-1]||1),t=mezcla(t0,t1,(k-1+f)/M),[a,y]=camino(t);return [a,y,t]});
    }
    // Giro de un camino en el plano de la tela en t (0 = hacia la derecha).
    const rumbo=(camino,t)=>{const [a,y]=camino(t),q=k=>{const [b,h]=camino(k);return P(b,h)},d=q(min(1,t+.004)).sub(q(max(0,t-.004))),z=N(a,y),x=V(0,1,0).cross(z).normalize(),e=z.clone().cross(x);return Math.atan2(d.dot(e),d.dot(x))};
    // Cadena: eslabones encadenados a lo largo de un camino, uno girado y otro no.
    const eslabones=(camino,n,r,g)=>{const e=aroG(r,g,14,6);return reparte(camino,n,{cierra:true}).map(([a,y,t],i)=>[e,en(a,y,r*.62,rumbo(camino,t)).multiply(T(0,0,0,i%2?.95:-.35,0,0,[1.45,1,1]))])};
    // Pone una geometría con su contorno de tinta.
    const tinta=flat(INK);tinta.side=THREE.BackSide;
    function pon(g,material,linea=.01){
      g=funde(Array.isArray(g)?g:[[g]]);const m=new THREE.Mesh(g,material);m.castShadow=true;up.add(m);
      if(linea){const e=g.clone(),p=e.attributes.position,n=suaves(e);for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)+n.getX(i)*linea,p.getY(i)+n.getY(i)*linea,p.getZ(i)+n.getZ(i)*linea);m.add(new THREE.Mesh(e,tinta))}
      return m;
    }
    const colores=(trozos,linea)=>pon(trozos,tinted(),linea);
    return {S,N,P,A,en,cuelga,aro,curva,caido,tubo,manto,reparte,rumbo,eslabones,pon,colores,fem,extra};
  }
  const pieza=dibuja=>({draw:ctx=>dibuja(cuerpo(ctx),ctx)});

  // --- Formas que se repiten ------------------------------------------------------------------------------------------------
  // Media pajarita hacia +x, de −1 a 1 de largo: estrecha en el nudo y con un pliegue en medio.
  const ala=(alto=1,cerca=.42)=>{const g=caja(3.4,26,18),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=(p.getX(i)+1)/2,k=mezcla(cerca,1,liso(0,.85,x)),y=p.getY(i);p.setXYZ(i,2*x-1,y*k*alto,p.getZ(i)*mezcla(.75,1,x)*(1-.28*Math.exp(-((y/.28)**2))*(1-x*.6)))}g.computeVertexNormals();return g};
  // Flor plana de n pétalos, abombada, de radio 1.
  const flor=(n,hondo=.45,alto=.25)=>{const M=n*5,filas=[],uvs=[];for(let i=0;i<=M;i++){const h=i/M*PI*2,r=1-hondo+hondo*sqrt(abs(cos(h*n/2))),f=[V(0,0,alto*.5)],u=[[.5,.5]];for(const [k,z] of [[.5,alto],[.85,alto*.85],[1,alto*.35],[.93,-.06],[0,-.06]]){f.push(V(cos(h)*r*k,sin(h)*r*k,z*(.75+.25*abs(cos(h*n/2)))));u.push([.5+cos(h)*r*k/2,.5+sin(h)*r*k/2])}filas.push(f);uvs.push(u)}return rejilla(filas,uvs,true)};
  // Silueta recortada con canto redondeado.
  const recorte=(puntos,fondo=.04,bisel=.014,curvas=1)=>{const f=puntos instanceof THREE.Shape?puntos:new THREE.Shape(puntos.map(([x,y])=>new THREE.Vector2(x,y)));return new THREE.ExtrudeGeometry(f,{depth:fondo,bevelEnabled:true,bevelSize:bisel,bevelThickness:bisel,bevelSegments:2,curveSegments:curvas*10}).translate(0,0,-fondo/2)};
  const estrella=(r,n=5,k=.48)=>Array.from({length:n*2},(_,i)=>{const h=PI/2+i*PI/n,q=i%2?r*k:r;return [cos(h)*q,sin(h)*q]});
  const corazon=r=>{const f=new THREE.Shape();f.moveTo(0,-r);f.bezierCurveTo(-r*.5,-r*.55,-r*1.15,-r*.1,-r*1.05,r*.4);f.bezierCurveTo(-r*.95,r*.95,-r*.25,r*1.02,0,r*.45);f.bezierCurveTo(r*.25,r*1.02,r*.95,r*.95,r*1.05,r*.4);f.bezierCurveTo(r*1.15,-r*.1,r*.5,-r*.55,0,-r);return f};
  // Hoja de tela o de metal: camino recto de un punto a otro que acaba en punta.
  const punta=(w,ini=.45)=>t=>w*(ini+(1-ini)*liso(0,.35,t))*(t>.72?sqrt(max(.0004,1-((t-.72)/.28)**2)):1);
  const lunares=(fondo,punto,n=6,r=.2)=>paint((c,S)=>{c.fillStyle=fondo;c.fillRect(0,0,S,S);c.fillStyle=punto;const q=S/n;for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){c.beginPath();c.arc((i+(j%2)/2)*q,j*q,q*r,0,7);c.fill()}},256);

  // Cascos colgados: la diadema pasa por detrás del cuello y las almohadillas descansan en el pecho.
  function cascos({tubo,curva,pon,en},base,vivo,medio){
    const a0=.8,y0=1.12,arco=curva([[-a0-.12,y0+.05,.035],[-1.25,1.24,.02],[-PI*.75,1.25,.012],[-PI,1.21,.012],[-PI*1.25,1.25,.012],[-PI*2+1.25,1.24,.02],[-PI*2+a0+.12,y0+.05,.035]]);
    pon(tubo(arco,.034,.024,{seg:60,n:2.6}),mat(base));
    const poner=(g,d)=>[-1,1].map(l=>[g,en(l*a0,y0,d,l*.25)]),disco=(r,q,h)=>cil(r,q,h,28).rotateX(PI/2);
    pon(poner(disco(.118,.118,.065),.035),mat(medio));pon(poner(disco(.096,.106,.04),.09),mat(base));pon(poner(disco(.066,.066,.02),.118),mat(vivo),.007);
    pon(poner(disco(.039,.039,.012),.134),mat(base),0);
  }

  return {
    // --- Gratis ---
    vaquero:pieza(({manto,tubo,aro,pon,en,curva})=>{
      const tela=mat(null,paint((c,S)=>{c.fillStyle='#d5382f';c.fillRect(0,0,S,S);const q=S/6;for(let i=0;i<=6;i++)for(let j=0;j<=6;j++){const x=(i+(j%2)/2)*q,y=j*q;c.fillStyle='#fff4e2';c.beginPath();c.arc(x,y,q*.17,0,7);c.fill();for(let k=0;k<4;k++){const h=k*PI/2;c.beginPath();c.arc(x+cos(h)*q*.31,y+sin(h)*q*.31,q*.06,0,7);c.fill()}}},256)),liso1=mat('#c22f28');
      const uv=(a,v,p)=>[p.x*1.5+.5,(p.y-.7)*1.5],alto=a=>mezcla(1.25,1.17,max(0,cos(a)));
      pon(manto(-1.35,1.35,alto,a=>mezcla(alto(a)-.03,.81,max(0,1-abs(a)/1.35)**1.15),(a,v)=>.022+.02*sin(v*PI)+.012*sin(a*7)*(1-v),{uv,nv:10}),tela);
      pon([[tubo(aro(1.155,1.255,1.2),t=>.042+.008*sin(t*40),.036,{cierra:true})],[bola(1),en(PI,1.2,.05,0,[.065,.055,.05])],
        [tubo(curva([[PI-.05,1.19,.03],[PI-.25,1.1,.02],[PI-.4,1.0,.01]]),punta(.055),.014,{seg:14})],[tubo(curva([[PI+.05,1.19,.03],[PI+.2,1.09,.02],[PI+.28,.97,.01]]),punta(.055),.014,{seg:14})]],liso1);
    }),
    'nudo-lado':pieza(({tubo,aro,pon,en,curva})=>{
      const seda=mat(null,lunares('#3fbfa6','#fff6df',5,.17)),aroP=aro(1.12,1.255,1.21,1.2),t=.5+.62/(PI*2),[a,y]=aroP(t);
      pon(tubo(aroP,q=>.058+.012*sin(q*46),.04,{cierra:true,rep:6}),seda);
      pon([[tubo(curva([[a,y,.03],[a+.2,y-.09,.03],[a+.24,y-.24,.01]]),punta(.07,.35),.017,{seg:18})],[tubo(curva([[a,y,.02],[a-.12,y-.12,.02],[a-.2,y-.29,.005]]),punta(.075,.35),.017,{seg:18})]],seda);
      pon([[bola(1,16,12),en(a,y,.065,.3,[.058,.07,.045])]],mat('#2f9d88'));
    }),
    'pajarita-lunares':pieza(({tubo,aro,pon,en})=>{
      pon(tubo(aro(1.145,1.25,1.21),.026,.016,{cierra:true}),mat('#28336b'));
      const g=ala(.5);pon([[g,en(0,1.105,.05).multiply(T(.125,0,.004,0,-.12,0,[.13,.23,.05]))],[g,en(0,1.105,.05).multiply(T(-.125,0,.004,0,PI+.12,0,[.13,.23,.05]))]],mat(null,lunares('#3f58c9','#fff6df',3,.2)));
      pon([[caja(3),en(0,1.105,.072,0,[.04,.055,.04])]],mat('#28336b'));
    }),
    lazote:pieza(({tubo,aro,pon,en,curva})=>{
      const tela=mat('#8e2f55'),crema='#ffe9d2',cinta=mat(null,paint((c,S)=>{c.fillStyle='#8e2f55';c.fillRect(0,0,S,S);c.fillStyle=crema;c.fillRect(0,S*.1,S,S*.09);c.fillRect(0,S*.81,S,S*.09)},128));
      pon(tubo(aro(1.13,1.25,1.21),.034,.018,{cierra:true}),tela);
      pon([-1,1].map(s=>[tubo(curva([[s*.03,1.09,.02],[s*.22,.99,.012],[s*.3,.83,.004]]),t=>.03+.035*t,.016,{seg:18})]),cinta);
      const g=ala(.62,.35);pon([[g,en(0,1.1,.055).multiply(T(.115,.012,.004,0,-.15,.16,[.125,.17,.05]))],[g,en(0,1.1,.055).multiply(T(-.115,.012,.004,0,PI+.15,-.16,[.125,.17,.05]))]],mat(null,paint((c,S)=>{c.fillStyle='#8e2f55';c.fillRect(0,0,S,S);c.fillStyle=crema;c.fillRect(0,S*.3,S,S*.05);c.fillRect(0,S*.65,S,S*.05)},128)));
      pon([[caja(3),en(0,1.1,.08,0,[.038,.052,.036])]],mat('#6f2142'));
    }),
    'cuentas-gordas':pieza(({reparte,aro,colores,en})=>{
      const tonos=['#f2583e','#ffc531','#2f8fd6','#fff4e2','#46b36b'],g=bola(1,14,10);
      colores(reparte(aro(.99,1.25,1.21,1.25),21,{cierra:true}).map(([a,y],i)=>[g,en(a,y,.052,0,.055),tonos[i%5]]));
    }),
    conchas:pieza(({reparte,aro,colores,en,tubo,rumbo,pon})=>{
      const p=aro(1.0,1.25,1.21,1.25),filas=[],uvs=[];
      // Vieira: abanico con costillas y dos orejas en la charnela.
      for(let i=0;i<=30;i++){const h=mezcla(-1.25,1.25,i/30),f=[],u=[];for(let j=0;j<=7;j++){const k=j<6?j/5:j===6?.96:0,r=k*(1+.045*cos(h*18));f.push(V(sin(h)*r,.45-cos(h)*r,j>5?-.05:.34*sin(PI*min(1,k*.9+.1))*(1+.22*cos(h*18)*k)+.02));u.push([i/30,k])}filas.push(f);uvs.push(u)}
      const concha=rejilla(filas,uvs),oreja=caja(3,10,8);
      pon(tubo(p,.014,.014,{cierra:true,rad:7}),mat('#c98f57'));
      const tonos=['#ffb7a1','#fff0dc','#ff8f7d'],trozos=[];
      reparte(p,13,{t0:.2,t1:.8}).forEach(([a,y,t],i)=>{if(i%2)trozos.push([bola(1,10,8),en(a,y,.03,0,.026),'#5fc7c0']);else{const s=i===6?.115:.092,m=en(a,y-.02,.018,rumbo(p,t),s);trozos.push([concha,m,tonos[((i+4)/2)%3]],[oreja,m.clone().multiply(T(0,.42,.08,0,0,0,[.36,.12,.1])),tonos[((i+4)/2)%3]])}});
      colores(trozos,.009);
    }),
    // --- 60 ---
    silbato:pieza(({tubo,aro,pon,colores,cuelga})=>{
      pon(tubo(aro(.98,1.25,1.21,1.7),.017,.017,{cierra:true,rad:8}),mat('#e5423a'));
      const m=(...q)=>cuelga(0,.99,.05,0,1.28).multiply(T(...q));
      pon([[aroG(.03,.011),m(0,-.02,0)]],metal('#dfe5ee'),.007);
      colores([[cil(.075,.075,.075,24),m(.035,-.115,0,PI/2),'#ffc531'],[caja(5),m(-.075,-.075,0,0,0,0,[.085,.034,.036]),'#ffc531'],[caja(4),m(0,-.046,0,0,0,0,[.02,.016,.018]),'#e09a10']],.011);
      colores([[cil(.045,.045,.01,20),m(.035,-.115,.041,PI/2),'#e09a10'],[caja(4,10,8),m(-.045,-.047,.012,0,0,0,[.028,.013,.03]),INK]],0);
    }),
    metro:pieza(({tubo,caido,pon,S})=>{
      const p=caido(.17,.74,.84),cinta=paint((c,W)=>{c.fillStyle='#ffd23f';c.fillRect(0,0,W,W);c.fillStyle=INK;for(let i=0;i<8;i++){const x=i*W/8;c.fillRect(x,0,W*.022,i%4?i%2?W*.24:W*.36:W*.52);c.fillRect(x,W-(i%4?W*.14:W*.24),W*.022,W)}c.fillStyle='#e5383b';c.fillRect(W*.06,W*.58,W*.1,W*.16);c.fillRect(W*.56,W*.58,W*.1,W*.16)},256);
      pon(tubo(p,.052,.013,{seg:110,rep:11,n:3}),mat(null,cinta));
      pon([[tubo(p,.056,.018,{seg:6,t0:0,t1:.022,n:3})],[tubo(p,.056,.018,{seg:6,t0:.978,t1:1,n:3})]],metal('#dfe5ee'),.008);
    }),
    toalla:pieza(({tubo,caido,pon})=>{const p=caido(.2,.76,.7);
      pon(tubo(p,t=>.098-.02*liso(.2,.3,t)*(1-liso(.7,.8,t)),.036,{seg:90,n:2.8,levanta:.004}),mat(null,paint((c,S)=>{c.fillStyle='#8fd3ee';c.fillRect(0,0,S,S);c.fillStyle='#fffdf4';for(const [x,w] of [[.03,.026],[.068,.014],[.944,.026],[.918,.014]])c.fillRect(S*x,0,S*w,S)},512)));
    }),
    'toalla-playa':pieza(({tubo,caido,pon,P})=>{const p=caido(.18,.84,.76),tonos=['#ff7f6b','#fff2dc','#ffc247','#fff2dc','#38b6b0','#fff2dc'];
      pon(tubo(p,t=>.09-.018*liso(.2,.3,t)*(1-liso(.7,.8,t)),.034,{seg:90,n:2.8,levanta:.004,rep:4}),mat(null,paint((c,S)=>tonos.forEach((t,i)=>{c.fillStyle=t;c.fillRect(i*S/6,0,S/6+1,S)}),256)));
      const hilos=[];for(const k of [0,1]){const [a,y]=p(k);for(let i=-2;i<=2;i++){const q=P(a+i*.115,y,.02);hilos.push([pildora(.013,.035),T(q.x,q.y-.025,q.z)])}}pon(hilos,mat('#fff2dc'),.007);
    }),
    // --- 80 y 100 ---
    abuela:pieza(({tubo,aro,pon,curva,P})=>{
      const punto=(tonos,franjas)=>paint((c,S)=>{for(let i=0;i<franjas;i++){c.fillStyle=tonos[i%tonos.length];c.fillRect(i*S/franjas,0,S/franjas+1,S)}c.strokeStyle='rgba(30,20,40,.2)';c.lineWidth=S/90;for(let i=0;i<24;i++)for(let j=0;j<10;j++){const x=(i+.5)*S/24,y=(j+.5)*S/10;c.beginPath();c.moveTo(x-S/70,y-S/28);c.lineTo(x+S/90,y);c.lineTo(x-S/70,y+S/28);c.stroke()}},512),lana=mat(null,punto(['#e2543c','#ffcf6b','#2c7f86','#fff0d6'],4));
      const cabo=curva([[.36,1.12,.035],[.36,.98,.02],[.4,.84,.006],[.42,.72,.004]]);
      pon(tubo(cabo,.086,.034,{seg:30,rep:1,n:2.6}),lana);
      pon(tubo(aro(1.115,1.25,1.2),t=>.082+.006*sin(t*37),.066,{cierra:true,rep:5}),lana);
      const hilos=[];for(let i=-2;i<=2;i++){const q=P(.42+i*.1,.72,.02);hilos.push([pildora(.015,.05),T(q.x,q.y-.035,q.z,0,0,i*.06)])}pon(hilos,mat('#2c7f86'),.008);
    }),
    ochos:pieza(({tubo,aro,pon})=>{const p=aro(1.115,1.25,1.2),lana=mat(null,paint((c,S)=>{c.fillStyle='#ffc65c';c.fillRect(0,0,S,S);c.strokeStyle='#d9952c';c.lineWidth=S/16;c.lineCap='round';for(let i=0;i<4;i++)for(let j=0;j<4;j++){const x=(i+.5)*S/4,y=(j+.5)*S/4;c.beginPath();c.moveTo(x-S/16,y-S/12);c.lineTo(x+S/20,y);c.lineTo(x-S/16,y+S/12);c.stroke()}},128));
      const hebra=f=>t=>{const [a,y]=p(t),h=t*PI*2*5+f;return [a,y+.045*cos(h),.028+.028*sin(h)]};
      pon([0,PI*2/3,PI*4/3].map(f=>[tubo(hebra(f),.056,.05,{cierra:true,seg:120,rad:8,rep:14})]),lana);
    }),
    prensa:pieza(({tubo,aro,pon,cuelga,colores})=>{
      pon(tubo(aro(1.0,1.25,1.21,2),.026,.011,{cierra:true,n:3,rep:8}),mat(null,paint((c,S)=>{c.fillStyle='#2b6de0';c.fillRect(0,0,S,S);c.fillStyle='#ffffff';c.beginPath();c.arc(S/2,S/2,S*.17,0,7);c.fill()},64)));
      const m=(...q)=>cuelga(0,1.0,.03).multiply(T(...q));
      pon([[caja(4,12,8),m(0,-.03,0,0,0,0,[.022,.032,.017])],[aroG(.02,.008,12,6),m(0,-.066,0)]],metal('#dfe5ee'),.007);
      const f=paint((c,S)=>{c.fillStyle='#ffffff';c.fillRect(0,0,S,S);c.fillStyle='#e5383b';c.fillRect(0,0,S,S*.3);c.fillStyle='#ffffff';c.font=`900 ${S*.2}px Arial,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(tCuello('PRENSA'),S/2,S*.17,S*.84);c.fillStyle='#cfe3f7';c.fillRect(S*.1,S*.38,S*.4,S*.52);c.fillStyle='#4a5568';c.beginPath();c.arc(S*.3,S*.56,S*.1,0,7);c.fill();c.beginPath();c.ellipse(S*.3,S*.88,S*.17,S*.19,0,PI,0);c.fill();c.fillStyle='#8a94a6';for(const [y,w] of [[.42,.34],[.55,.34],[.68,.22]])c.fillRect(S*.57,S*y,S*w,S*.07)},256);
      colores([[caja(7,28,20),m(0,-.175,0,0,0,0,[.115,.1,.014]),'#ffffff']],.011);
      pon([[new THREE.PlaneGeometry(.205,.178),m(0,-.175,.0165)]],mat(null,f),0);
    }),
    margaritas:pieza(({tubo,aro,pon,colores,reparte,en})=>{const p=aro(1.0,1.25,1.21,1.25),g=flor(8,.42,.22),c=bola(1,10,7);
      pon(tubo(p,.02,.018,{cierra:true,rad:7}),mat('#3f9a52'));
      const s=reparte(p,17,{cierra:true});
      colores([...s.map(([a,y],i)=>[g,en(a,y,.032,i*1.7,.074),'#fffdf4']),...s.map(([a,y])=>[c,en(a,y,.048,0,[.026,.026,.016]),'#ffc02e'])],.0095);
    }),
    // --- 120 a 180 ---
    'corbata-viernes':pieza(({tubo,aro,pon,en,curva})=>{const tela=mat(null,paint((c,S)=>{c.fillStyle='#d93a4a';c.fillRect(0,0,S,S);c.fillStyle='#ffd46b';for(const [x,y] of [[.25,.25],[.75,.75]]){c.beginPath();c.moveTo(S*x,S*(y-.13));c.lineTo(S*(x+.12),S*y);c.lineTo(S*x,S*(y+.13));c.lineTo(S*(x-.12),S*y);c.fill()}},128)),p=aro(1.03,1.25,1.21,1.5);
      pon(tubo(p,.03,.014,{cierra:true,rep:14,n:2.6}),tela);
      pon(tubo(curva([[.02,1.02,.012],[-.1,.9,.012],[-.06,.77,.01],[-.13,.62,.008]]),t=>mezcla(.034,.082,liso(0,.8,t))*(t>.86?(1-t)/.14:1)+.001,.016,{seg:44,rep:4,n:2.8}),tela);
      pon([[caja(3.4),en(.01,1.03,.045,.22,[.05,.044,.034])]],mat('#b52a3a'));
    }),
    'cuello-corbatin':pieza(({tubo,aro,pon,en,curva,manto})=>{
      const tela=mat(null,paint((c,S)=>{c.fillStyle='#2b3a6b';c.fillRect(0,0,S,S);c.lineWidth=S*.13;for(const [k,t] of [[0,'#ff9dbd'],[.5,'#fff4e2']]){c.strokeStyle=t;for(const d of [-1,0,1]){c.beginPath();c.moveTo(S*(k+d),0);c.lineTo(S*(k+d+.5),S);c.stroke()}}},128));
      const alto=a=>mezcla(1.27,1.17,max(0,cos(a)));
      pon(tubo(curva([[0,1.1,.016],[0,.98,.014],[0,.8,.01]]),t=>mezcla(.032,.07,liso(0,.8,t))*(t>.84?(1-t)/.16:1)+.001,.016,{seg:36,rep:3,n:2.8}),tela);
      pon([-1,1].map(s=>[manto(...(s<0?[-PI-.01,-.05]:[.05,PI+.01]),alto,a=>{const b=abs(a);return b<.62?mezcla(1.13,1.0,b/.62):mezcla(1.0,1.15,liso(.62,1.1,b))},(a,v)=>.03+.012*v,{na:34,nv:4})]),mat('#bfe0fb'));
      pon([[caja(3.4),en(0,1.115,.055,0,[.044,.042,.032])]],mat('#22305c'));
    }),
    cencerro:pieza(({tubo,aro,pon,cuelga,colores})=>{
      pon(tubo(aro(1.045,1.25,1.21,1.2),.043,.017,{cierra:true,n:3,rep:16}),mat(null,paint((c,S)=>{c.fillStyle='#9a5a2c';c.fillRect(0,0,S,S);c.fillStyle='#ffe2b0';c.fillRect(S*.2,S*.12,S*.55,S*.08);c.fillRect(S*.2,S*.8,S*.55,S*.08)},64)));
      const m=(...q)=>cuelga(0,1.02,.075).multiply(T(...q)),g=torno([[0,-.11],[.1,-.125],[.112,-.12],[.1,-.1],[.082,0],[.072,.085],[.05,.1],[0,.1]],28);
      pon([[aroG(.036,.014,16,8),m(0,-.005,0,0,0,0,[1,1,1])],[g,m(0,-.14,0,0,0,0,[1.05,1,.72])]],metal('#f6f6f6','or'),.011);
      colores([[bola(.034),m(0,-.27,0),'#7a4a16'],[flor(6),m(0,-.13,.066,-.1,0,0,.038),'#ffffff'],[bola(.013),m(0,-.13,.076),'#e5383b']],.007);
    }),
    cascabel:pieza(({tubo,aro,pon,cuelga,en,colores})=>{const p=aro(1.05,1.25,1.21,1.2);
      pon(tubo(p,.04,.02,{cierra:true}),mat('#e83f6f'));const g=ala(.62,.35),m=(...q)=>cuelga(0,1.05,.085).multiply(T(...q));
      pon([[g,en(0,1.055,.045).multiply(T(.105,.01,0,0,-.2,.14,[.1,.13,.038]))],[g,en(0,1.055,.045).multiply(T(-.105,.01,0,0,PI+.2,-.14,[.1,.13,.038]))]],mat('#ff6c94'));
      pon([[bola(.108,28,20),m(0,-.1,.01)],[aroG(.108,.012,30,8),m(0,-.1,.01,PI/2)],[aroG(.028,.012,14,7),m(0,.015,.005)]],metal('#f6f6f6','or'),.011);
      colores([[bola(.026),m(0,-.155,.099,0,0,0,[1,1,.35]),INK],[caja(4,10,8),m(0,-.185,.078,.75,0,0,[.009,.045,.008]),INK]],0);
    }),
    'cascos-cuello':pieza(kit2=>cascos(kit2,'#2b2f3d','#ff6a3d','#4a5066')),
    'reloj-bolsillo':pieza(({aro,pon,colores,cuelga,eslabones})=>{
      const oro=metal('#f6f6f6','or'),m=(...q)=>cuelga(0,1.03,.045).multiply(T(...q));
      pon([...eslabones(aro(1.04,1.25,1.21,1.35),40,.021,.0085),[aroG(.032,.011,16,7),m(0,-.02,0)],[cil(.02,.024,.035,12),m(0,-.058,0)],[cil(.118,.118,.045,32),m(0,-.18,0,PI/2)],[aroG(.108,.016,34,8),m(0,-.18,.024)]],oro,.009);
      const cara=paint((c,S)=>{c.fillStyle='#fff8e6';c.fillRect(0,0,S,S);c.translate(S/2,S/2);c.fillStyle=INK;for(let i=0;i<12;i++){c.save();c.rotate(i*PI/6);c.fillRect(-S*.02,-S*.45,S*(i%3?.03:.055),S*(i%3?.09:.14));c.restore()}c.lineCap='round';c.strokeStyle=INK;c.lineWidth=S*.055;for(const [h,l] of [[-.95,.2],[.95,.31]]){c.beginPath();c.moveTo(0,0);c.lineTo(sin(h)*S*l,-cos(h)*S*l);c.stroke()}c.fillStyle='#e5383b';c.beginPath();c.arc(0,0,S*.055,0,7);c.fill()},128);
      pon([[new THREE.CircleGeometry(.1,30),m(0,-.18,.0265)]],mat(null,cara),0);
    }),
    'serpiente-peluche':pieza(({tubo,curva,pon,colores,A,cuelga})=>{
      const p=curva([[A(-.2,.8),.7,0],[A(-.23,.95),.95,0],[A(-.27,1.12),1.12,0],[-1.3,1.26],[-PI*.75,1.25],[-PI,1.2],[-PI*1.25,1.25],[-PI*2+1.3,1.26],[-PI*2+A(.27,1.12),1.12],[-PI*2+A(.23,.98),.98,.005],[-PI*2+A(.15,.86),.86,.03]]);
      pon(tubo(p,t=>.02+.05*sqrt(min(1,t/.35)),t=>.018+.045*sqrt(min(1,t/.35)),{seg:90,rad:12,rep:9}),mat(null,paint((c,S)=>{c.fillStyle='#4fb45c';c.fillRect(0,0,S,S);c.fillStyle='#ffe06a';c.beginPath();c.moveTo(S*.5,S*.2);c.lineTo(S*.78,S*.5);c.lineTo(S*.5,S*.8);c.lineTo(S*.22,S*.5);c.fill();c.fillStyle='#e5533a';c.beginPath();c.arc(S*.5,S*.5,S*.09,0,7);c.fill()},128)));
      const m=(...q)=>cuelga(A(.13,.84),.84,.09).multiply(T(...q));
      colores([[caja(2.6,24,18),m(0,0,0,.25,-.1,-.5,[.09,.105,.075]),'#4fb45c'],...[-1,1].map(s=>[bola(.032,14,10),m(s*.05-.012,.04,.068),'#ffffff']),[caja(3,10,8),m(-.055,-.12,.02,.2,0,-.45,[.014,.05,.009]),'#e5383b'],...[-1,1].map(s=>[caja(3,10,8),m(-.08+s*.018,-.165,.024,.2,0,-.45+s*.5,[.011,.026,.009]),'#e5383b'])],.01);
      colores([-1,1].map(s=>[bola(.018,10,8),m(s*.05-.012,.036,.09,0,0,0,[1,1.2,.6]),INK]),0);
    }),
    'boa-plumas':pieza(({tubo,caido,reparte,pon,colores,en,rumbo})=>{const p=caido(.2,.74,.84),R=rand(77),g=bola(1,7,5),tonos=['#ff72ae','#ff8dbf','#f7559a','#ffb3d6'],trozos=[];
      pon(tubo(p,.05,.04,{seg:60,rad:8}),mat('#f7559a'),0);
      reparte(p,56).forEach(([a,y,t],i)=>{const giro=rumbo(p,t);for(let k=0;k<3;k++){const h=giro+(t<.5?PI/2:-PI/2)+(k-1)*(.95+R()*.25)+(R()-.5)*.3;trozos.push([g,en(a,y,(k===1?.085:.055)+R()*.012,h).multiply(T(0,.055,0,-.16,(R()-.5)*.5,0,[.03,.1,.014])),tonos[(i+k*2+(R()*2|0))%4]])}});
      colores(trozos,.0055);
    }),
    // --- Nivel 11, 220 y 260 ---
    'medalla-oro':pieza(({tubo,aro,pon,cuelga})=>{
      pon(tubo(aro(1.0,1.25,1.21,2),.044,.012,{cierra:true,n:3}),mat(null,paint((c,S)=>['#2456c9','#e8424a','#2456c9'].forEach((t,i)=>{c.fillStyle=t;c.fillRect(0,S*[0,.36,.64][i],S,S*.37)}),64)));
      const oro=metal('#f6f6f6','or'),m=(...q)=>cuelga(0,1.0,.04).multiply(T(...q));
      pon([[caja(4,12,8),m(0,-.02,0,0,0,0,[.045,.022,.02])],[aroG(.026,.01,14,7),m(0,-.05,.004)],[cil(.132,.132,.03,36),m(0,-.18,0,PI/2)],[aroG(.12,.016,40,8),m(0,-.18,.016)]],oro,.011);
      pon([[recorte(estrella(.074),.012,.008),m(0,-.18,.024)]],metal('#4f86ff','cr'),.007);
    }),
    escarapela:pieza(({tubo,aro,pon,cuelga,curva,colores})=>{
      const m=(...q)=>cuelga(0,1.02,.03).multiply(T(...q)),plisado=(r0,r1,n,z)=>{const f=[],u=[];for(let i=0;i<=n*4;i++){const h=i/(n*4)*PI*2,o=.012*cos(i*PI/2);f.push([[0,z],[r0,z+.006+o*.5],[r1,z+o],[r1*.98,z-.02+o],[0,z-.03]].map(([r,k])=>V(cos(h)*r,sin(h)*r,k)));u.push([0,.4,1,1,0].map(k=>[i/n/4,k]))}return rejilla(f,u,true)};
      pon(tubo(aro(1.05,1.25,1.21,1.5),.03,.012,{cierra:true,n:3}),mat('#6b3fc4'));
      pon([-1,1].map(l=>[tubo(curva([[l*.05,.98,.012],[l*.2,.82,.008],[l*.27,.7,.004]]),t=>.04+.012*t,.013,{seg:14,n:3})]),mat('#6b3fc4'));
      colores([[plisado(.06,.15,20,.03),m(0,-.03,0),'#8a5cf0'],[plisado(.04,.108,16,.056),m(0,-.03,0),'#fff4e2']],.01);
      pon([[cil(.062,.066,.03,28),m(0,-.03,.075,PI/2)],[aroG(.058,.009,28,7),m(0,-.03,.09)]],metal('#f6f6f6','or'),.008);
      pon([[recorte(estrella(.036),.008,.005),m(0,-.03,.096)]],mat('#8a5cf0'),0);
    }),
    'cadena-ancla':pieza(({aro,pon,cuelga,eslabones})=>{
      pon(eslabones(aro(1.04,1.25,1.21,1.25),25,.036,.0155),metal('#dfe5ee'),.009);
      const m=(...q)=>cuelga(0,1.02,.06).multiply(T(...q));
      pon([[aroG(.032,.013,16,8),m(0,-.03,0)],[cil(.018,.021,.2,12),m(0,-.155,0)],[pildora(.0165,.095),m(0,-.093,0,0,0,PI/2)],[aroG(.1,.021,22,9,PI*.86),m(0,-.152,0,0,0,PI*1.07)],...[-1,1].map(l=>[cono(.036,.066,12),m(l*.101,-.158,0,0,0,l*-.12)]),[bola(.026),m(0,-.255,0)]],metal('#f6f6f6','or'),.01);
    }),
    'candado-corazon':pieza(({aro,pon,cuelga,eslabones})=>{
      pon(eslabones(aro(1.07,1.25,1.21,1.25),30,.028,.012),metal('#ffd9d2'),.0085);
      const m=(...q)=>cuelga(0,1.05,.055).multiply(T(...q));
      pon([[aroG(.046,.015,18,8,PI),m(0,-.035,0)],...[-1,1].map(l=>[cil(.015,.015,.05,10),m(l*.046,-.055,0)])],metal('#dfe5ee'),.009);
      pon([[recorte(corazon(.108),.045,.018),m(0,-.155,0)]],metal('#ff6f9d'),.011);
      pon([[cil(.021,.021,.008,16),m(0,-.14,.042,PI/2)],[caja(4,8,6),m(0,-.172,.042,0,0,0,[.0095,.028,.006])]],flat(INK),0);
    }),
    'dientes-dino':pieza(({tubo,aro,pon,colores,reparte,en,rumbo})=>{const p=aro(1.05,1.25,1.21,1.2);
      pon(tubo(p,.02,.018,{cierra:true,rad:8}),mat('#6b3f22'));
      // Colmillo: cono que se curva hacia la punta.
      const g=new THREE.ConeGeometry(1,1,12,6),q=g.attributes.position;for(let i=0;i<q.count;i++){const k=.5-q.getY(i),w=sqrt(k)*.98+.02;q.setXYZ(i,q.getX(i)/(max(.001,k))*w*(k<=.001?0:1)+(1-k)**2*.55,-(.5-k)-.5,q.getZ(i)/(max(.001,k))*w*.8*(k<=.001?0:1))}
      const idx=g.index.array;for(let i=0;i<idx.length;i+=3){const h=idx[i];idx[i]=idx[i+1];idx[i+1]=h}g.computeVertexNormals();
      const t=[];reparte(p,15,{t0:.24,t1:.76}).forEach(([a,y,k],i)=>{const m=en(a,y,.032,rumbo(p,k)),c=abs(i-7);if(i%2){const s=1.12-c*.07,l=i<7?1:-1;t.push([g,m.clone().multiply(T(0,-.012,0,0,l<0?PI:0,0,[.036*s,.165*s,.036*s])),'#fff1cf'],[caja(3,12,8),m.clone().multiply(T(0,-.012,0,0,0,0,[.042*s,.028,.036])),'#a8673a'])}else t.push([bola(1),m.clone().multiply(T(0,0,0,0,0,0,.028)),'#38b6b0'])});colores(t,.01);
    }),
    gorguera:pieza(({S,N,aro,pon,tubo,extra})=>{
      const n=24,p=aro(1.165,1.275,1.24),f=[],u=[],M=n*8;
      for(let i=0;i<=M;i++){const [a]=p(i/M),y=p(i/M)[1],b=S(a,y),fuera=V(b.x,0,b.z).normalize(),c=max(0,cos(a)),o=sin(i/M*PI*2*n);fuera.y=mezcla(-.02,-.62,c);fuera.normalize();const alza=V(0,1,0).addScaledVector(fuera,-fuera.y).normalize(),fila=[],fu=[];
        for(const [k,z] of [[-.2,.006],[.3,.008],[.7,.01],[1,.009],[1.04,0],[1,-.009],[.7,-.01],[.3,-.008],[-.2,-.006]]){fila.push(b.clone().addScaledVector(fuera,.02+extra+k*mezcla(.13,.165,c)).addScaledVector(alza,.03+z+o*.027*min(1,max(.1,k+.25))));fu.push([i/M,min(1,max(0,k))])}f.push(fila);u.push(fu)}
      pon(rejilla(f,u,true),mat(null,paint((c,W)=>{c.fillStyle='#ffffff';c.fillRect(0,0,W,W);c.fillStyle='#6f8fe8';c.fillRect(0,W*.04,W,W*.09);c.fillStyle='#d5ddf5';c.fillRect(0,W*.72,W,W*.28)},128)),.0095);
    }),
    // --- Nivel 26, 320 y 400 ---
    verbena:pieza(({tubo,aro,pon,colores,reparte,cuelga})=>{const p=aro(1.09,1.25,1.21,1.2),tonos=['#ff4f4f','#ffd034','#37c871','#3aa5ff','#ff7ad1'];
      pon(tubo(p,.019,.017,{cierra:true,rad:8}),mat('#234a38'));
      const s=reparte(p,9,{t0:.25,t1:.75}),g=torno([[0,-.118],[.026,-.11],[.046,-.078],[.042,-.045],[.026,-.015],[.022,0]],16);
      colores(s.map(([a,y])=>[cil(.027,.031,.045,12),cuelga(a,y,.045).multiply(T(0,-.03,0)),'#234a38']),.008);
      const luz=flat('#ffffff');luz.vertexColors=true;pon(s.map(([a,y],i)=>[g,cuelga(a,y,.045).multiply(T(0,-.045,0,0,0,0,1.12)),tonos[i%5]]),luz,.0095);
      pon(s.map(([a,y])=>[bola(1,8,6),cuelga(a,y,.045).multiply(T(-.018,-.115,.044,0,0,0,[.011,.02,.006]))]),flat('#ffffff'),0);
    }),
    farolillos:pieza(({tubo,aro,pon,colores,reparte,cuelga})=>{const p=aro(1.09,1.25,1.21,1.2),tonos=['#ff6b5e','#ffc83d','#7ccf5a','#48b9e8','#b685f2'];
      pon(tubo(p,.017,.015,{cierra:true,rad:7}),mat('#7a4a2a'));
      const g=torno(Array.from({length:15},(_,i)=>{const k=i/14,h=(k-.5)*PI*.86;return [cos(h)*(i%2?1:.9),sin(h)*1.02]}),18,28),t=[];
      reparte(p,7,{t0:.255,t1:.745}).forEach(([a,y],i)=>{const m=(...q)=>cuelga(a,y,.055).multiply(T(...q)),r=.062;t.push([g,m(0,-.085,0,0,0,0,r),tonos[i%5]],[cil(.027,.03,.02,12),m(0,-.02,0),INK],[cil(.03,.027,.02,12),m(0,-.15,0),INK],[cono(.017,.05,8),m(0,-.18,0),'#ffc83d'])});
      colores(t,.009);
    }),
    'camara-turista':pieza(({tubo,aro,pon,colores,cuelga})=>{
      pon(tubo(aro(1.0,1.25,1.21,1.3),.036,.013,{cierra:true,n:3}),mat(null,paint((c,S)=>['#e2543c','#ffcf6b','#2c7f86'].forEach((t,i)=>{c.fillStyle=t;c.fillRect(0,S*i/3,S,S/3+1)}),64)));
      const m=(...q)=>cuelga(0,.92,.075).multiply(T(...q));
      colores([[caja(6,28,20),m(0,0,0,0,0,0,[.175,.115,.055]),'#2f3442'],[caja(5),m(0,.115,0,0,0,0,[.062,.034,.042]),'#2f3442'],[caja(6,28,20),m(0,-.015,.006,0,0,0,[.18,.062,.053]),'#c97a45']],.011);
      pon([[cil(.082,.088,.05,28),m(0,-.01,.07,PI/2)],[aroG(.07,.014,28,8),m(0,-.01,.1)],[cil(.025,.025,.03,14),m(.12,.118,0)],[caja(5,14,10),m(-.125,.075,.05,0,0,0,[.034,.022,.012])]],metal('#dfe5ee'),.0085);
      colores([[bola(1,20,12),m(0,-.01,.092,0,0,0,[.062,.062,.02]),'#2a5fb0'],[bola(.013,10,8),m(.125,.075,.053),'#e5383b']],0);
      pon([[bola(1,10,8),m(-.022,.016,.11,0,0,.6,[.018,.012,.005])]],flat('#ffffff'),0);
    }),
    prismaticos:pieza(({tubo,aro,pon,colores,cuelga})=>{
      pon(tubo(aro(1.02,1.25,1.21,1.3),.03,.013,{cierra:true,n:3}),mat('#7a4a2a'));
      const m=(...q)=>cuelga(0,.95,.08).multiply(T(...q)),g=torno([[0,-.12],[.072,-.12],[.078,-.112],[.076,-.06],[.066,-.03],[.052,.03],[.046,.07],[0,.07]],22),t=[];
      for(const l of [-1,1])t.push([g,m(l*.078,0,0,.0,0,l*.05),'#5f7d3e'],[cil(.052,.05,.04,18),m(l*.074,.075,0),'#2b2f3a'],[cil(.079,.081,.032,22),m(l*.084,-.115,0),'#2b2f3a']);
      t.push([caja(4),m(0,0,0,0,0,0,[.04,.026,.034]),'#2b2f3a'],[cil(.024,.024,.06,14),m(0,.045,.012),'#ffc531']);colores(t,.011);
      pon([-1,1].map(l=>[cil(.079,.079,.012,22),m(l*.0805,-.062,0,0,0,l*.05)]),metal('#f6f6f6','or'),.006);
    }),
    chorrera:pieza(({tubo,aro,pon,cuelga})=>{
      // Cada volante es un abanico plisado; el de arriba monta sobre el de abajo.
      const tela=mat(null,paint((c,S)=>{for(let k=0;k<2;k++){c.fillStyle=k?'#cfc0f0':'#ffffff';c.fillRect(k*S*.62,0,S*(k?.38:.63),S)}c.fillStyle='#8f6fe0';c.fillRect(0,0,S,S*.13)},128));
      const abanico=(r,n)=>{const f=[],u=[],M=n*8;for(let i=0;i<=M;i++){const h=mezcla(-1.22,1.22,i/M),o=cos(i/M*PI*2*n),q=r*(1+.045*o);f.push([[.01,.008],[.4,.012+.007*o],[.75,.012+.014*o],[1,.008+.02*o],[.98,-.01+.02*o],[.01,-.012]].map(([k,z])=>V(sin(h)*q*k*.92,-cos(h)*q*k,z)));u.push([0,.4,.75,1,1,0].map(k=>[i/M*n+.31,1-k]))}return rejilla(f,u)};
      pon([[abanico(.125,5),cuelga(0,1.13,.075)],[abanico(.16,6),cuelga(0,1.06,.045)],[abanico(.19,7),cuelga(0,.99,.018)]],tela,.0095);
      pon(tubo(aro(1.15,1.255,1.21),.042,.024,{cierra:true}),mat('#e4d9fa'));
      const m=(...q)=>cuelga(0,1.13,.1).multiply(T(...q));
      pon([[bola(1,20,14),m(0,0,0,0,0,0,[.052,.062,.02])],...Array.from({length:10},(_,i)=>[bola(.013,8,6),m(cos(i*PI/5)*.05,sin(i*PI/5)*.061,.008)])],metal('#f6f6f6','or'),.008);
      pon([[bola(1,18,12),m(0,0,.012,0,0,0,[.034,.043,.02])]],metal('#e0344f'),0);
    }),
    capelina:pieza(({manto,tubo,pon,en,curva,extra})=>{
      const lana=mat('#5a3f9c'),pelo=mat('#fff3df'),alto=a=>mezcla(1.27,1.2,max(0,cos(a))),bajo=a=>mezcla(1.02,.985,cos(a)**2),ancho=a=>.03+.175*sin(a)**2;
      pon(manto(-PI,PI,alto,bajo,(a,v)=>ancho(a)*liso(0,.35,v)+.02+.012*v*cos(a*11),{na:90,nv:9}),lana);
      const orilla=t=>{const a=-PI+PI*2*t;return [a,bajo(a),ancho(a)-.015]};
      pon(tubo(orilla,t=>.043+.007*sin(t*PI*2*26),t=>.036+.006*sin(t*PI*2*26),{cierra:true,seg:156}),pelo,.0095);
      pon(tubo(t=>{const a=-PI+PI*2*t;return [a,mezcla(1.255,1.165,max(0,cos(a))),.01]},t=>.05+.007*sin(t*PI*2*20),.042,{cierra:true,seg:120}),pelo,.0095);
      const g=ala(.6,.4);pon([[g,en(0,1.115,.085).multiply(T(.075,-.012,0,0,-.15,-.12,[.08,.1,.032]))],[g,en(0,1.115,.085).multiply(T(-.075,-.012,0,0,PI+.15,.12,[.08,.1,.032]))],[caja(3),en(0,1.11,.1,0,[.028,.034,.028])]],mat('#ffb52e'));
    }),
    // --- 550 y 800, y nivel 43 ---
    iman:pieza(({tubo,aro,pon,colores,cuelga})=>{const R=rand(1831);
      pon(tubo(aro(1.06,1.25,1.21,1.3),.02,.018,{cierra:true,rad:8}),mat('#2f7fd6'));
      const m=(...q)=>cuelga(0,1.07,.07,0,1.2).multiply(T(...q)),pua=[];
      colores([[aroG(.085,.038,24,12,PI),m(0,-.13,0),'#e8333c'],...[-1,1].map(l=>[cil(.038,.038,.06,18),m(l*.085,-.16,0),'#e8333c'])],.011);
      pon([[aroG(.03,.012,16,8),m(0,-.005,0)],...[-1,1].map(l=>[cil(.0385,.0385,.055,18),m(l*.085,-.215,0)])],metal('#e8edf4'),.01);
      for(const l of [-1,1])for(let i=0;i<13;i++){const h=(i/12-.5)*2.7,q=(R()-.5)*1.1,k=.055+R()*.03;pua.push([cono(.0125,k,6),cuelga(0,1.07,.07,0,1.2).multiply(T(l*.085,-.238,0)).multiply(T(0,0,0,q,0,h)).multiply(T(0,-.03-k/2,0,PI,0,0)),i%3?'#59647a':'#8d99b0'])}
      colores(pua,.0065);
      const rayo=recorte([[.01,.05],[-.026,-.006],[-.004,-.006],[-.012,-.05],[.026,.01],[.004,.01]],.012,.005);
      pon([[rayo,m(0,-.215,.01,0,0,0,.95)]],flat('#ffd23f'),.0085);
    }),
    'anillo-induccion':pieza(({aro,pon,cuelga,eslabones})=>{
      pon(eslabones(aro(1.08,1.25,1.21,1.3),38,.022,.009),metal('#dfe5ee'),.008);
      const m=(...q)=>cuelga(0,1.06,.07,0,1.2).multiply(T(...q)),r=.108;
      pon([[aroG(r,.031,40,12),m(0,-.16,0)],[aroG(.028,.011,14,7),m(0,.0,0)]],metal('#aeb8c8'),.01);
      const giro=(h0,h1,n)=>Array.from({length:n},(_,i)=>{const h=mezcla(h0,h1,i/(n-1));return [aroG(.041,.0115,12,6),m(0,-.16,0,0,0,h).multiply(T(r,0,0,PI/2,0,0))]});
      pon(giro(-1.15,1.0,8),metal('#ffab73'),.0065);pon(giro(PI-1.0,PI+1.15,8),mat('#25b8a9'),.0065);
      pon([[recorte([[.016,.07],[-.036,-.008],[-.006,-.008],[-.018,-.07],[.038,.014],[.006,.014]],.014,.006),m(0,-.16,.01,0,0,0,.82)]],flat('#ffd23f'),.009);
    }),
    pectoral:pieza(({manto,tubo,pon,cuelga,reparte,en})=>{
      const alto=a=>mezcla(1.27,1.19,max(0,cos(a))),bajo=a=>{const c=cos(a);return c>0?mezcla(1.2,.92,c**.85):mezcla(1.2,1.06,-c)};
      const esmalte=metal('#ffffff','cr',paint((c,S)=>{const n=8;c.fillStyle='#ffc83a';c.fillRect(0,0,S,S);[['#1fb5ad',.08,.24],['#e4573d',.32,.44],['#2c4fc4',.52,.7],['#1fb5ad',.78,.92]].forEach(([t,a,b],k)=>{c.fillStyle=t;const m=k===2?n:n*2;for(let i=0;i<m;i++)if(k===2){c.beginPath();c.moveTo((i+.08)*S/m,a*S);c.lineTo((i+.92)*S/m,a*S);c.lineTo((i+.5)*S/m,b*S);c.fill()}else c.fillRect((i+.1)*S/m,a*S,S/m*.8,(b-a)*S)})},256));
      pon(manto(-PI,PI,alto,bajo,(a,v)=>.024+.012*sin(v*PI),{na:84,nv:7,uv:(a,v)=>[(a+PI)/PI/2*7,1-v]}),esmalte);
      const oro=metal('#f6f6f6','or'),orilla=t=>{const a=-PI+PI*2*t;return [a,bajo(a),.004]};
      const gotas=torno([[0,-1],[.55,-.85],[.8,-.45],[.55,.15],[.2,.6],[0,.7]],12);
      pon([[tubo(orilla,.018,.02,{cierra:true,rad:8})],[tubo(t=>{const a=-PI+PI*2*t;return [a,alto(a),.004]},.022,.024,{cierra:true,rad:8})],...reparte(orilla,13,{t0:.29,t1:.71}).map(([a,y],i)=>[gotas,cuelga(a,y,.024).multiply(T(0,-.045,0,0,0,0,i===6?.058:.042))]),
        [cil(.068,.074,.026,28),en(0,1.07,.05).multiply(T(0,0,0,PI/2))]],oro,.0095);
      pon([[bola(1,20,12),en(0,1.07,.06,0,[.05,.05,.026])]],metal('#2fd3c8'),0);
    }),
    zafiros:pieza(({aro,tubo,pon,reparte,en,cuelga})=>{
      // Piedra tallada: facetas planas para que cada una brille distinto.
      const talla=(n,largo=1)=>{const g=new THREE.LatheGeometry([[0,-.35],[1,0],[.68,.42],[0,.42]].map(([r,y])=>new THREE.Vector2(r,y)),n).rotateX(PI/2).toNonIndexed(),p=g.attributes.position;for(let i=0;i<p.count;i++)if(p.getY(i)>0)p.setY(i,p.getY(i)*largo);g.computeVertexNormals();return g};
      const red=talla(8),gota=talla(9,1.75),azul=[],claro=[],plata=[],p=aro(1.075,1.25,1.21,1.2);
      plata.push([tubo(p,.017,.013,{cierra:true,rad:8})]);
      reparte(p,17,{t0:.17,t1:.83}).forEach(([a,y],i)=>{const s=i%2?.024:.045-abs(i-8)*.0014,m=en(a,y,.03);(i%2?claro:azul).push([red,m.clone().multiply(T(0,0,.012,0,0,.39,s))]);plata.push([cil(1.16,1.1,.5,12).rotateX(PI/2),m.clone().multiply(T(0,0,-.002,0,0,0,s))])});
      const cae=(a,y,s,g,l)=>{const m=cuelga(a,y,.035);l.push([g,m.clone().multiply(T(0,0,.012,0,0,0,s))]);plata.push([(g===gota?talla(9,1.7):cil(1,1,.4,12).rotateX(PI/2)),m.clone().multiply(T(0,0,-.006,0,0,0,[s*1.2,s*1.17,s*.8]))])};
      for(const [a,y] of [[-.42,1.055],[-.21,1.0],[0,.985],[.21,1.0],[.42,1.055]])cae(a,y,.022,red,claro);
      for(const l of [-1,1]){cae(l*.44,.985,.032,gota,azul);cae(l*.22,.925,.038,gota,azul);}
      cae(0,.875,.062,gota,azul);
      pon(plata,metal('#e8edf4'),.0085);pon(azul,metal('#4d86ff'),0);pon(claro,metal('#ffffff','ho'),0);
    }),
    'laurel-oro':pieza(({aro,tubo,pon,reparte,en,rumbo,colores,cuelga})=>{const p=aro(1.05,1.25,1.21,1.1),hoja=caja(1.6,8,6),t=[],bayas=[];
      reparte(p,38,{cierra:true}).forEach(([a,y,k],i)=>{const s=k<.5?1:-1,h=rumbo(p,k)+(s>0?0:PI);if(abs(k-.5)<.035)return;const g=.82+.32*max(0,cos(a));for(const l of [-1,1])t.push([hoja,en(a,y,.03+(i%2)*.008,h-PI/2+l*.62).multiply(T(l*.012,.045*g,.01,.22,l*.35,0,[.036*g,.08*g,.014]))]);if(i%4===2)bayas.push([bola(.02,10,8),en(a,y,.062),'#e5383b'])});
      pon([[tubo(p,.018,.015,{cierra:true,rad:7})],...t],metal('#f6f6f6','or'),.0085);colores(bayas,.007);
      const m=(...q)=>cuelga(0,1.035,.06).multiply(T(...q));
      pon([[recorte(estrella(.1,5,.52),.03,.014),m(0,0,0)]],metal('#f6f6f6','or'),.011);pon([[recorte(estrella(.058,5,.52),.012,.01),m(0,0,.028)]],metal('#f6f6f6','ho'),0);
    }),
    'sistema-solar':pieza(({aro,tubo,pon,colores,reparte,en,cuelga})=>{const p=aro(1.04,1.25,1.21,1.15),R=rand(43);
      pon(tubo(p,.04,.02,{cierra:true,rep:8,n:2.6}),mat(null,paint((c,S)=>{c.fillStyle='#232a63';c.fillRect(0,0,S,S);c.fillStyle='#fff6cf';for(let i=0;i<16;i++){c.beginPath();c.arc(R()*S,R()*S,S*(.012+R()*.022),0,7);c.fill()}},128)));
      pon([1,-1].map(l=>[tubo(t=>{const [a,y]=p(t);return [a,y+l*.042,.0]},.011,.013,{cierra:true,rad:7})]),metal('#f6f6f6','ho'),.006);
      const s=reparte(p,9,{t0:.225,t1:.775}),datos=[[.036,'#b9a5a0'],[.05,'#ff9d5c'],[.052,'#3f9bf0'],[.044,'#e8553a'],0,[.066,'#e9b98a'],[.054,'#ffd98a'],[.048,'#8fe3e6'],[.042,'#4a62e0']],t=[],b=[];
      datos.forEach((d,i)=>{if(!d)return;const [a,y]=s[i],m=(...q)=>en(a,y,.05).multiply(T(...q)),[r,c]=d;t.push([bola(r,18,12),m(),c]);b.push([bola(1,8,6),m(-r*.38,r*.42,r*.8,0,0,.7,[r*.24,r*.14,r*.08]),'#ffffff']);
        if(i===2)for(const [x,q,w] of [[.3,.1,.42],[-.35,-.35,.34]])b.push([bola(1,10,8),m(r*x,r*q,r*.72,0,0,.5,[r*w,r*w*.7,r*.28]),'#62c46a']);
        if(i===5)b.push([aroG(r*.97,r*.11,24,6),m(0,r*.12,0,PI/2+.15),'#c9784a'],[bola(1,10,8),m(r*.32,-r*.32,r*.82,0,0,0,[r*.24,r*.15,r*.15]),'#c9784a']);
        if(i===6)t.push([aroG(r*1.5,r*.16,26,6),m(0,0,.012,PI/2-.5,.35,0,[1,1,.6]),'#f3a64a'])});
      colores(t,.0095);colores(b,0);
      const m=(...q)=>cuelga(0,1.03,.062).multiply(T(...q));
      pon([[recorte(estrella(.135,12,.72),.02,.01),m()]],flat('#ffb52e'),.011);pon([[bola(1,24,16),m(0,0,.012,0,0,0,[.088,.088,.05])]],mat('#ffd84a'),.008);
    }),
  };
};
