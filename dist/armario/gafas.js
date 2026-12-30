// Gafas. Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// Los ojos están en x=±.215, y=-.04. Cada par de gafas se junta en pocas mallas: una por color, con su contorno de tinta.
export default kit=>{
  const {THREE,add,mat,flat,metal,shade,blob,paint,rand,HEAD,INK,PAPER}=kit,PI=Math.PI,{sin,cos,abs,min,max,hypot,atan2}=Math;
  const box=n=>blob(new THREE.SphereGeometry(1,16,10),n);
  const EX=.215,EY=-.04,N=HEAD.n;
  // Curva suave que sigue la cara: a qué z queda lo que se pone delante.
  const zc=x=>.602-.35*x*x;
  // Distancia del centro a la piel en un ángulo (0 = delante, PI/2 = oreja derecha) y a una altura.
  const piel=(a,y=0)=>max(0,1-abs(y/HEAD.b)**N)**(1/N)*(abs(sin(a)/HEAD.a)**N+abs(cos(a)/HEAD.c)**N)**(-1/N);

  // ---------- Contornos: distancia al centro en cada ángulo
  const ovalo=(a,b=a,n=2)=>t=>(abs(cos(t)/a)**n+abs(sin(t)/b)**n)**(-1/n);
  // Polígono de vértices que se ven desde el centro. angulos = las esquinas, para que salgan afiladas.
  const poli=puntos=>{
    const v=puntos.map(([x,y])=>[x,y,(atan2(y,x)+PI*2)%(PI*2)]).sort((p,q)=>p[2]-q[2]);
    const f=t=>{t=(t%(PI*2)+PI*2)%(PI*2);let i=v.findIndex(p=>p[2]>t+1e-7);if(i<0)i=0;const p=v[(i+v.length-1)%v.length],q=v[i],dx=q[0]-p[0],dy=q[1]-p[1];return (p[0]*dy-p[1]*dx)/(cos(t)*dy-sin(t)*dx)};
    f.angulos=v.map(p=>p[2]);return f;
  };
  const escala=(f,k)=>Object.assign(t=>f(t)*k,{angulos:f.angulos});
  const menos=(f,d)=>Object.assign(t=>f(t)-d,{angulos:f.angulos});
  const estrella=(puntas,R,r,giro=PI/2)=>poli(Array.from({length:puntas*2},(_,i)=>{const a=giro+i*PI/puntas,q=i%2?r:R;return [cos(a)*q,sin(a)*q]}));
  const angulos=(...fs)=>{const lista=Array.from({length:44},(_,i)=>i/44*PI*2);for(const f of fs)for(const a of f?.angulos||[])lista.push(a);return lista.sort((a,b)=>a-b).filter((a,i,l)=>!i||a-l[i-1]>1e-4)};

  // ---------- Geometrías
  function malla(p,indice,uv){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(indice);g.computeVertexNormals();return g;
  }
  // Marco macizo con agujero, de canto redondeado. z0 y z1 = lo que se separa de la cara por detrás y por delante.
  function marco(fuera,dentro,{x:cx=EX,y:cy=EY,lado=1,z0=.008,z1=.085,canto=.014,tela=4}={}){
    const A=angulos(fuera,dentro),p=[],uv=[],ix=[],M=6;
    for(const a of A){const o=fuera(a),i=dentro(a),b=min(canto,(o-i)*.4);
      for(const [r,z] of [[o,z0],[o,z1-b],[o-b,z1],[i+b,z1],[i,z1-b],[i,z0]]){const x=cx+cos(a)*r,y=cy+sin(a)*r;p.push(x*lado,y,zc(x)+z);uv.push(x*lado*tela,y*tela)}}
    for(let j=0;j<A.length;j++)for(let k=0;k<M;k++){const a=j*M+k,b=j*M+(k+1)%M,c=((j+1)%A.length)*M+k,d=((j+1)%A.length)*M+(k+1)%M;lado>0?ix.push(a,c,b,b,c,d):ix.push(a,b,c,b,d,c)}
    return malla(p,ix,uv);
  }
  // Cristal o tapa: superficie llena, abombada hacia delante. La textura se estira a su caja.
  function placa(f,{x:cx=EX,y:cy=EY,lado=1,z=.06,domo=0,espejo=false}={}){
    const A=angulos(f),R=domo?4:2,p=[cx*lado,cy,zc(cx)+z+domo],ix=[],W=max(...A.map(a=>abs(cos(a)*f(a)))),H=max(...A.map(a=>abs(sin(a)*f(a)))),uv=[.5,.5];
    for(let k=1;k<=R;k++)for(const a of A){const q=k/R,r=f(a)*q,x=cx+cos(a)*r,y=cy+sin(a)*r;p.push(x*lado,y,zc(x)+z+domo*(1-q*q));uv.push(.5+cos(a)*r/W/2*(espejo?1:lado),.5+sin(a)*r/H/2)}
    const n=A.length,tri=(a,b,c)=>lado>0?ix.push(a,b,c):ix.push(a,c,b);
    for(let j=0;j<n;j++){const s=(j+1)%n;tri(0,1+j,1+s);for(let k=0;k<R-1;k++){const a=1+k*n+j,b=1+k*n+s;tri(a,a+n,b);tri(b,a+n,b+n)}}
    return malla(p,ix,uv);
  }
  // Tira que rodea la cabeza de un ángulo a otro. y, h y r dependen del ángulo: altura, media anchura y radio por dentro.
  function tira(a,b,n,y,h,r,g=.025){
    const p=[],uv=[],ix=[],M=4;
    for(let i=0;i<=n;i++){const t=i/n,w=a+(b-a)*t,Y=y(w,t),H=h(w,t),R=r(w,t),c=min(.012,H*.4);
      for(const [q,v,u] of [[R,-H,0],[R+g,c-H,.03],[R+g,H-c,.97],[R,H,1]]){p.push(sin(w)*q,Y+v,cos(w)*q);uv.push(t,u)}}
    const vuelta=b>a;for(let i=0;i<n;i++)for(let k=0;k<M;k++){const q=i*M+k,s=i*M+(k+1)%M;vuelta?ix.push(q,q+M,s,s,q+M,s+M):ix.push(q,s,q+M,s,s+M,q+M)}
    for(const [o,f] of [[0,vuelta],[n*M,!vuelta]])f?ix.push(o,o+1,o+2,o,o+2,o+3):ix.push(o,o+2,o+1,o,o+3,o+2);
    return malla(p,ix,uv);
  }
  const eje=new THREE.Euler(),giro=new THREE.Quaternion();
  const pon=(g,[x=0,y=0,z=0]=[],[a=0,b=0,c=0]=[],[sx=1,sy=1,sz=1]=[])=>g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),giro.setFromEuler(eje.set(a,b,c)),new THREE.Vector3(sx,sy,sz)));
  function une(lista){
    if(lista.length===1)return lista[0];
    const p=[],n=[],uv=[],ix=[];let base=0;
    for(const g of lista){const P=g.attributes.position,U=g.attributes.uv,I=g.index;p.push(...P.array);n.push(...g.attributes.normal.array);if(U)uv.push(...U.array);else for(let i=0;i<P.count;i++)uv.push(0,0);
      if(I)for(const i of I.array)ix.push(i+base);else for(let i=0;i<P.count;i++)ix.push(i+base);base+=P.count}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);return g;
  }
  // Contorno de tinta: la misma pieza engordada y vista por dentro, un poco más atrás para que no asome entre piezas juntas.
  function borde(g,w){
    const P=g.attributes.position,Q=g.attributes.normal,suma=new Map(),clave=i=>`${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`,p=[];
    for(let i=0;i<P.count;i++){const k=clave(i),s=suma.get(k)||[0,0,0];s[0]+=Q.getX(i);s[1]+=Q.getY(i);s[2]+=Q.getZ(i);suma.set(k,s)}
    for(let i=0;i<P.count;i++){const s=suma.get(clave(i)),l=hypot(...s)||1;p.push(P.getX(i)+s[0]/l*w,P.getY(i)+s[1]/l*w,P.getZ(i)+s[2]/l*w-w*.8)}
    const o=new THREE.BufferGeometry();o.setAttribute('position',new THREE.Float32BufferAttribute(p,3));o.setIndex(g.index);return o;
  }
  // Pone en la cabeza varias geometrías del mismo color, en una sola malla y con su contorno.
  function pinta(padre,material,lista,w=.012){
    const g=une(lista.flat(9).filter(Boolean)),m=add(padre,g,material);
    if(w){const tinta=flat(INK);tinta.side=THREE.BackSide;add(padre,borde(g,w),tinta).castShadow=false}
    return m;
  }
  const LADOS=[-1,1],par=f=>LADOS.map(f);
  const marcos=(fuera,dentro,o={})=>par(lado=>marco(fuera,dentro,{...o,lado}));
  const cristales=(f,o={})=>par(lado=>placa(f,{...o,lado}));
  const luz=dibujo=>{const m=flat('#ffffff');m.map=dibujo;return m};
  const vidrio=(head,color,opacidad,geos)=>{const m=flat(color,opacidad);m.depthWrite=false;return pinta(head,m,geos,0)};
  // Destellos: rayas blancas inclinadas. [x, y, largo, grueso]
  const brillo=(head,rayas,z=.066,color='#ffffff',op=.9)=>pinta(head,flat(color,op),rayas.map(([x,y,l,g=.02])=>{const s=l/2,k=s*.75,q=[[x-k-g,y-s],[x-k+g,y-s],[x+k+g,y+s],[x+k-g,y+s]];return malla(q.flatMap(([a,b])=>[a,b,zc(a)+z]),[0,1,2,0,2,3])}),0);
  const parBrillo=(head,x,y,l,g,z)=>brillo(head,LADOS.flatMap(s=>[[s*EX+x,EY+y,l,g],[s*EX+x+g*3.2,EY+y-.012,l*.62,g*.55]]),z);
  // Patilla: del canto del marco a la oreja, pegada a la piel.
  const patilla=(x0,{y=.02,h=.022,g=.036,h1=h,z=.02}={})=>par(lado=>{
    const z0=zc(x0)+z,a=atan2(x0,z0),r0=hypot(x0,z0),fin=1.47;
    return tira(lado*a,lado*fin,16,(w,t)=>y+(.035-y)*t,(w,t)=>h+(h1-h)*t,(w,t)=>{const k=min(1,t*4),p=piel(w,y)+.022;return max(p,r0+(p-r0)*k)},g);
  });
  const puente=(y=.0,w=.05,g=.018,z=.06)=>pon(new THREE.CapsuleGeometry(g,w,4,10),[0,y,.602+z],[0,0,PI/2]);
  const bola=(r,p,s)=>pon(new THREE.SphereGeometry(r,12,9),p,[],s);

  // Cinta elástica: mide el pelo que lleva el muñeco y lo rodea por fuera (con capucha o gorro, queda debajo).
  function cinta(ctx,x0,{y=-.03,lado=.105,nuca=.0,h=.045,g=.022,z=.02,desde}={}){
    const {head,hair,hooded}=ctx,B=96,bins=new Float32Array(B),v=new THREE.Vector3(),m=new THREE.Matrix4(),inv=new THREE.Matrix4();
    const alto=w=>{const a=abs(atan2(sin(w),cos(w))),s=(p,q)=>{const k=min(1,max(0,(a-p)/(q-p)));return k*k*(3-2*k)};return y+(lado-y)*s(.75,1.35)+(nuca-lado)*s(1.85,2.7)};
    head.updateWorldMatrix(true,true);inv.copy(head.matrixWorld).invert();
    // La goma pasa bajo la coleta, que oscila por separado, y entre las puntas electrizadas.
    const suelto=['peinados/coleta-burbuja','peinados/coleta-lado','peinados/rastas-recogidas'].includes(ctx.look.hair);
    head.traverse(q=>{if(q.material!==hair||!q.geometry||(suelto&&ctx.sway.includes(q.parent)))return;m.multiplyMatrices(inv,q.matrixWorld);const p=q.geometry.attributes.position;
      for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m);const w=atan2(v.x,v.z);if(abs(v.y-alto(w))>h+.05)continue;const b=((Math.round(w/PI/2*B)%B)+B)%B;bins[b]=max(bins[b],hypot(v.x,v.z))}});
    const tope=hooded||ctx.look.hair==='peinados/electrizada'?1.1:1.75,base=Array.from(bins,(r,i)=>{const w=i/B*PI*2,p=piel(w,.05)+.012;return max(p,min(r+.012,p*tope))});
    const ancho=base.map((_,i)=>max(...[-2,-1,0,1,2].map(k=>base[(i+k+B)%B]))),liso=ancho.map((_,i)=>[-3,-2,-1,0,1,2,3].reduce((s,k)=>s+ancho[(i+k+B)%B],0)/7);
    const radio=w=>{const q=((w/PI/2*B)%B+B)%B,i=q|0,f=q-i;return liso[i%B]*(1-f)+liso[(i+1)%B]*f};
    const z0=zc(x0)+z,a=desde??atan2(x0,z0),r0=hypot(x0,z0);
    return tira(a,PI*2-a,64,alto,()=>h,(w,t)=>{const k=min(1,min(t,1-t)*12),r=radio(w);return max(piel(w,.05)+.012,r0+(r-r0)*k)},g);
  }
  // Goma con aspecto de tela: rayas a lo largo.
  const goma=(base,raya,filas=[.5],grueso=.18)=>mat(null,paint((c,S)=>{c.fillStyle=base;c.fillRect(0,0,S,S);c.fillStyle=raya;for(const f of filas)c.fillRect(0,S*(f-grueso/2),S,S*grueso)},64));
  const tubo=(puntos,r=.02,n=40,k=8)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos.map(p=>new THREE.Vector3(...p))),n,r,k,false);
  // Rayo macizo, para guiños eléctricos.
  const RAYO=[[.055,.19],[-.14,-.035],[-.025,-.035],[-.055,-.19],[.14,.045],[.025,.045]];
  const trazo=(c,p,color,w)=>{c.strokeStyle=color;c.lineWidth=w;c.lineCap=c.lineJoin='round';c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()};
  const rayo=(c,x,y,s,color)=>{c.fillStyle=color;c.beginPath();RAYO.forEach(([a,b],i)=>i?c.lineTo(x+a*s,y-b*s):c.moveTo(x+a*s,y-b*s));c.closePath();c.fill()};
  const degradado=(c,S,tonos,x1=0)=>{const g=c.createLinearGradient(0,0,x1*S,S);tonos.forEach((t,i)=>g.addColorStop(i/(tonos.length-1),t));c.fillStyle=g;c.fillRect(0,0,S,S)};

  // ---------- 3D de cartón
  function carton(head,material,fuera,o={}){
    pinta(head,material,[marcos(fuera,ovalo(.142,.095,7),{z1:.072,canto:.005,...o}),patilla(.4,{y:.03,h:.045,h1:.03,g:.03})]);
    const c=ovalo(.146,.099,7);vidrio(head,'#f0383a',.62,[placa(c,{lado:-1,z:.06})]);vidrio(head,'#12a5e8',.62,[placa(c,{z:.06})]);
    parBrillo(head,-.05,.02,.08,.014,.064);
  }
  // ---------- Píxeles: un mapa de letras; cada letra es un color
  function pixeles(head,mapa,colores,{t=.05,y0=.12}={}){
    const cubos={},tinta=[],W=mapa[0].length;
    mapa.forEach((fila,j)=>[...fila].forEach((k,i)=>{if(k==='.')return;const x=(i-(W-1)/2)*t,y=y0-j*t,z=zc(x);
      (cubos[k]||=[]).push(pon(new THREE.BoxGeometry(t,t,.07),[x,y,z+.048]));tinta.push(pon(new THREE.BoxGeometry(t+.024,t+.024,.06),[x,y,z+.036]))}));
    for(const k in cubos)pinta(head,flat(colores[k]),cubos[k],0);
    pinta(head,flat(INK),tinta,0);
    const borde=(W/2-1)*t;pinta(head,flat(colores.p||INK),[patilla(borde,{y:.045,h:.026})],colores.p?.012:0);
  }
  // ---------- Bobina: aro con espiras de hilo enrollado
  const bobina=(R,r,vueltas,lado,z=.06)=>{
    const g=new THREE.TorusGeometry(R,r,7,vueltas*6),p=g.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),q=p.getZ(i),a=atan2(y,x),cx=cos(a)*R,cy=sin(a)*R,k=.86+.3*abs(sin(a*vueltas/2+atan2(q,hypot(x,y)-R)*.5));p.setXYZ(i,cx+(x-cx)*k,cy+(y-cy)*k,q*k)}
    g.computeVertexNormals();return pon(g,[lado*EX,EY,zc(EX)+z],[0,lado*.15,0]);
  };
  const arandela=(lado,R,r,z,s=[1,1,1],x=EX,y=EY,seg=30)=>pon(new THREE.TorusGeometry(R,r,8,seg),[lado*x,y,zc(x)+z],[0,lado*.12,0],s);

  // ---------- Aviación antigua: almohadilla de cuero, aro de metal y correa
  function aviacion(ctx,{cuero,pelo,aro,cristal,correa,hebilla}){
    const {head}=ctx,liso=ovalo(.188,.172),rizo=t=>liso(t)+.012*abs(sin(t*6));
    pinta(head,mat(pelo||cuero),[marcos(pelo?rizo:liso,ovalo(.115,.12),{z0:.004,z1:.07,canto:.03}),pon(box(3),[0,EY+.02,.625],[],[.05,.04,.03])]);
    pinta(head,aro,[par(s=>arandela(s,.132,.024,.078,[1,1.02,1]))],.01);
    vidrio(head,cristal,.34,[cristales(ovalo(.125,.128),{z:.07})]);parBrillo(head,-.05,.04,.08,.014,.078);
    pinta(head,mat(correa),[cinta(ctx,.36,{h:.042})]);
    pinta(head,aro,[par(s=>{const a=.86,r=piel(a,0)+.05;return hebilla(s,sin(a)*r*s,.005,cos(a)*r,a*s)})],.008);
  }
  // ---------- Antifaz de dormir
  function siesta(ctx,forma,tela,correa,ribete){
    const {head}=ctx,o={x:0,y:EY,z0:.005};
    if(ribete)pinta(head,mat(ribete),[marco(t=>forma(t)+.022+.014*abs(sin(t*13)),menos(forma,.03),{...o,z1:.05})]);
    pinta(head,mat(shade(correa,.9)),[marco(forma,menos(forma,.06),{...o,z1:.07,canto:.02})]);
    pinta(head,mat(null,paint(tela,256)),[placa(menos(forma,.012),{x:0,y:EY,z:.066,domo:.045})],0);
    pinta(head,mat(correa),[cinta(ctx,.42,{h:.034})]);
  }
  const antifaz=(a,b)=>t=>{const r=ovalo(a,b,2.6)(t),abajo=max(0,-sin(t));return r-.075*Math.exp(-(((t-PI*1.5)/.34)**2))*abajo};
  // El dibujo se estira más a lo ancho que a lo alto: por eso las curvas van alargadas.
  const ojoCerrado=(c,x,y,w,pestanas)=>{const q=(a,k)=>[x+cos(a)*w*k,y-w+sin(a)*w*2*k];trazo(c,Array.from({length:9},(_,i)=>q(PI*(.12+.76*i/8),1)),INK,12);for(const a of pestanas)trazo(c,[q(a,1),q(a,1.4)],INK,10)};

  // ---------- Natación
  function piscina(ctx,{copa,lente,junta,raya}){
    const {head}=ctx,f=t=>ovalo(.158,.112,2.5)(t)*(1+.05*cos(t));
    pinta(head,mat(copa),[marcos(f,menos(f,.05),{z0:.002,z1:.085,canto:.025}),patilla(.33,{y:-.02,h:.028}).slice(0,0)]);
    pinta(head,luz(paint(lente,128)),[cristales(menos(f,.034),{z:.074,domo:.02})],0);parBrillo(head,-.06,.02,.07,.014,.096);
    pinta(head,mat(junta),[puente(EY+.02,.06,.022,.05)]);
    pinta(head,goma(copa,raya,[.5],.24),[cinta(ctx,.345,{y:EY,h:.036})]);
  }
  // Los trajes de espacio y de buzo llevan casco cerrado: lo que sobresale mucho se recoge o no se dibuja.
  const casco=ctx=>/trajes\/(espacio|buzo)-/.test(ctx.look.outfit||'');
  // ---------- Buceo con tubo
  function buceo(ctx,{goma:color,aro,agua,tubo:tono,dos}){
    const {head}=ctx,f=t=>ovalo(.4,.178,3.6)(t)+.05*Math.exp(-(((t-PI*1.5)/.3)**2)),d=ovalo(.335,.122,4.4),o={x:0,y:EY+.012};
    pinta(head,mat(color),[marco(f,d,{...o,z0:.002,z1:.1,canto:.03}),dos&&pon(box(3),[0,EY,.66],[],[.035,.12,.035])]);
    pinta(head,mat(aro),dos?[marcos(ovalo(.142,.122,3),ovalo(.118,.108,3),{x:.19,z0:.08,z1:.112,canto:.008})]:[marco(menos(d,-.018),menos(d,.012),{...o,z0:.08,z1:.115,canto:.01})],.008);
    vidrio(head,agua,.27,[placa(d,{...o,z:.072})]);brillo(head,[[-.24,EY+.03,.13,.02],[-.17,EY+.02,.08,.01],[.2,EY+.03,.13,.02],[.27,EY+.02,.08,.01]],.078);
    pinta(head,goma(color,aro,[.5],.2),[cinta(ctx,.385,{h:.05})]);
    if(casco(ctx))return;
    // Tubo: sale de la boquilla, junto a la mejilla, y sube por delante de la oreja.
    const X=.715;pinta(head,mat(tono),[tubo([[.33,-.36,.53],[.5,-.37,.5],[.67,-.29,.4],[X,-.1,.31],[X,.2,.3],[X+.015,.5,.28],[X+.03,.62,.27]],.04,34,9)]);
    pinta(head,mat(aro),[pon(new THREE.CylinderGeometry(.05,.05,.12,14),[X+.03,.63,.27],[0,0,-.1]),pon(box(3),[X-.02,.04,.31],[],[.045,.05,.055]),pon(box(3),[.31,-.355,.54],[0,.4,0],[.045,.035,.04])]);
  }
  // ---------- Nieve
  function nieve(ctx,{espuma,aro,dibujo,cinta:tela,forma}){
    const {head}=ctx,o={x:0,y:EY+.01};
    pinta(head,mat(espuma),[marco(menos(forma,.004),menos(forma,.08),{...o,z0:0,z1:.06,canto:.02})]);
    pinta(head,mat(aro),[marco(menos(forma,-.012),menos(forma,.034),{...o,z0:.05,z1:.115,canto:.02})]);
    pinta(head,luz(paint(dibujo,256)),[placa(menos(forma,.026),{...o,z:.1,domo:.05})],0);
    pinta(head,tela,[cinta(ctx,.42,{h:.06,g:.026})]);
  }
  // ---------- Limpiaparabrisas
  function escobillas(head,lista,z=.118,color=INK){
    pinta(head,flat(color),lista.flatMap(([x,y,l,a])=>[pon(new THREE.CapsuleGeometry(.0135,l,3,8),[x+cos(a)*l/2,y+sin(a)*l/2,zc(x+cos(a)*l/2)+z],[0,0,a-PI/2])]),color===INK?0:.007);
    pinta(head,mat('#c9d1da'),lista.map(([x,y])=>bola(.026,[x,y,zc(x)+z-.008],[1,1,.8])),.008);
  }
  const gota=(x,y,r,z)=>{const g=new THREE.SphereGeometry(r,12,10),p=g.attributes.position;for(let i=0;i<p.count;i++){const v=p.getY(i)/r;if(v>0)p.setXYZ(i,p.getX(i)*(1-v*.9),v*r*1.9,p.getZ(i)*(1-v*.9))}g.computeVertexNormals();return pon(g,[x,y,zc(x)+z],[],[1,1,.7])};
  // ---------- Ojos de muelle
  function muelles(ctx,{marco:color,hilo,iris,parpado}){
    const {head,dangle}=ctx;
    pinta(head,mat(color),[marcos(ovalo(.165),ovalo(.118),{z1:.08}),puente(EY+.03,.04,.02),patilla(.35,{y:.0})]);
    pinta(head,flat('#2a3140'),[cristales(ovalo(.125),{z:.045})],0);
    for(const s of LADOS){
      const g=dangle(s*EX,EY,zc(EX)+.05),L=casco(ctx)?-.03:.15,caida=.04;
      if(L>0)pinta(g,mat(hilo),[tubo(Array.from({length:37},(_,i)=>{const t=i/36,a=t*PI*9;return [cos(a)*.058+s*t*.03,sin(a)*.058-caida*t*t,t*L]}),.0135,90,6)],.007);
      const ojo=new THREE.Group();ojo.position.set(s*.035,-caida-.005,L+.06);ojo.rotation.set(s*.1+.04,s*-.12,0);g.add(ojo);
      pinta(ojo,mat('#fffdf7'),[new THREE.SphereGeometry(.118,22,16)]);
      pinta(ojo,flat(iris),[pon(new THREE.SphereGeometry(.0605,16,10),[0,0,.075],[],[1,1,.85])],0);
      pinta(ojo,flat(INK),[pon(new THREE.SphereGeometry(.036,14,8),[0,0,.106],[],[1,1,.75]),parpado&&[-.5,0,.5].map(a=>pon(new THREE.CapsuleGeometry(.009,.045,3,6),[sin(a)*.12,.085+cos(a)*.035,.075],[.7,0,-a]))],0);
      pinta(ojo,flat('#ffffff'),[bola(.014,[-.02,.024,.128])],0);
      if(parpado)pinta(ojo,mat(parpado),[pon(new THREE.SphereGeometry(.128,20,8,0,PI*2,0,PI*.36),[0,0,0],[.35,0,0])],.006);
    }
  }
  // ---------- Antifaz de fiesta: dos mitades con su hueco para el ojo
  const media=f=>t=>{const r=f(t),c=cos(t);return c<0?min(r,EX/-c):r};
  // Pluma: hoja larga y abombada que nace en el origen y crece hacia +y.
  const pluma=(l,w)=>{const g=new THREE.SphereGeometry(1,12,10),p=g.attributes.position;for(let i=0;i<p.count;i++){const v=(p.getY(i)+1)/2,k=sin(PI*min(1,v*.82+.12))*(.55+.75*v);p.setXYZ(i,p.getX(i)*w*k+.05*l*v*v,v*l,p.getZ(i)*.028)}g.computeVertexNormals();return g};
  // Engranaje dentado con agujero.
  const rueda=(x,y,R,r,dientes,z0,z1)=>marco(t=>R*(1+.13*Math.sign(sin(t*dientes))*min(1,abs(sin(t*dientes))*3)),ovalo(r),{x,y,z0,z1,canto:.006});
  // ---------- Visor de una pieza que rodea la cara
  function visor(head,{aro,dibujo,alto=.135,fin=.9,y=EY+.005}){
    const h=w=>alto*(1-.42*(abs(w)/fin)**3),r=w=>piel(w,y)+.05,Y=w=>y+.03*(abs(w)/fin)**2;
    pinta(head,aro,[tira(-fin,fin,44,Y,w=>h(w)+.03,w=>r(w)-.045,.066),par(s=>tira(s*(fin-.03),s*1.5,12,()=>.035,(w,t)=>.05-.02*t,(w,t)=>piel(w,.03)+.022+.012*(1-t),.036))]);
    pinta(head,luz(paint(dibujo,512)),[tira(-fin+.05,fin-.05,44,Y,h,w=>r(w)+.004,.026)],0);
  }

  const RAYAS=(a,b)=>paint((c,S)=>{c.fillStyle=a;c.fillRect(0,0,S,S);c.fillStyle=b;c.fillRect(0,0,S/4,S);c.fillRect(S/2,0,S/4,S)},64);
  const pieza=(draw,hides=false)=>({hides,draw});

  return {
    // ===== Gratis =====
    'cine':pieza(({head})=>carton(head,mat('#fffdf7'),ovalo(.2,.148,9))),
    'palomitas':pieza(({head})=>{
      const f=poli([[.2,.1],[.27,.205],[.05,.15],[-.2,.12],[-.205,-.1],[-.13,-.145],[.12,-.145],[.19,-.09]]);
      carton(head,mat(null,RAYAS('#fffdf7','#ff5d73')),f);
    }),
    'cuadradas':pieza(({head})=>{
      pinta(head,mat('#2f6bff'),[marcos(ovalo(.192,.17,5),ovalo(.138,.116,5)),puente(.02,.04,.024),patilla(.38,{y:.05,h:.032})]);
      vidrio(head,'#dff1ff',.22,[cristales(ovalo(.145,.123,5))]);parBrillo(head,-.075,.05,.07,.013);
    }),
    'panal':pieza(({head})=>{
      const hex=r=>estrella(3,r,r,PI/2);
      pinta(head,mat('#f5a800'),[marcos(hex(.212),hex(.15)),puente(.0,.03,.022),patilla(.37,{y:.0,h:.026})]);
      vidrio(head,'#ffd75e',.3,[cristales(hex(.158))]);parBrillo(head,-.06,.05,.07,.013);
    }),
    'ocho-bits':pieza(({head})=>pixeles(head,[
      'nnnnnnnnnnnnnnnnn',
      'nnaabbbnnnaabbbnn',
      '.nabbbcn.nabbbcn.',
      '.nbbbccn.nbbbccn.',
      '..nnnnn...nnnnn..'],{n:'#27304a',a:'#d8fff4',b:'#2fe0b0',c:'#0f9e8f'}),true),
    'arcade':pieza(({head})=>pixeles(head,[
      'r...............r',
      'rrr...........rrr',
      'rraabbrrrrraabbrr',
      '.rabbbcr.rabbbcr.',
      '.rbbbccr.rbbbccr.',
      '..rrrrr...rrrrr..'],{r:'#ff3f8e',a:'#fff3c4',b:'#ffc93c',c:'#ff8a3c',p:'#ff3f8e'},{y0:.16}),true),
    // ===== De nivel =====
    'relampago':pieza(({head})=>{
      const f=poli(RAYO.map(([x,y])=>[x*1.2,y*1.08]));
      pinta(head,mat('#ff9d00'),[marcos(f,escala(f,.6),{z1:.09,canto:.008}),puente(EY+.03,.16,.02,.045),patilla(.33,{y:.02,h:.024})]);
      pinta(head,flat('#ffe23d'),[cristales(escala(f,.74),{z:.094,domo:.012})],0);
    },true),
    'estrellas':pieza(({head})=>{
      const f=estrella(5,.225,.128);
      pinta(head,metal('#f6f6f6','or'),[marcos(f,escala(f,.6),{y:EY-.005,z1:.09,canto:.01}),puente(EY+.03,.05,.02,.05),patilla(.38,{y:.03,h:.024})]);
      pinta(head,luz(paint((c,S)=>degradado(c,S,['#ff8fd0','#ff4fa3','#a03dff']),64)),[cristales(escala(f,.76),{y:EY-.005,z:.095,domo:.012})],0);
      brillo(head,LADOS.map(s=>[s*EX-.03,EY+.04,.05,.013]),.112);
    },true),
    'biplano':pieza(ctx=>aviacion(ctx,{cuero:'#a8602c',aro:ctx.gold,cristal:'#ffd27a',correa:'#6d3a1b',hebilla:(s,x,y,z,a)=>pon(new THREE.TorusGeometry(.04,.013,6,4),[x,y,z],[0,a,0]).rotateX(0)})),
    'helice':pieza(ctx=>aviacion(ctx,{cuero:'#c8374a',pelo:'#fff1d6',aro:metal('#e8edf2'),cristal:'#7fe0ff',correa:'#c8374a',hebilla:(s,x,y,z,a)=>bola(.036,[x,y,z],[1,1,1])})),
    'bobina':pieza(({head})=>{
      const cobre=metal('#ffa866');
      pinta(head,cobre,[par(s=>bobina(.15,.036,20,s)),patilla(.36,{y:.0,h:.024})]);
      pinta(head,luz(paint((c,S)=>{const g=c.createRadialGradient(S/2,S/2,4,S/2,S/2,S*.5);g.addColorStop(0,'#2f7dff');g.addColorStop(.6,'#1637a8');g.addColorStop(1,'#0b1a55');c.fillStyle=g;c.fillRect(0,0,S,S);rayo(c,S/2,S/2,S*2.15,'#0b1a55');rayo(c,S/2,S/2,S*1.75,'#ffe95a')},128)),[par(lado=>placa(ovalo(.13),{lado,z:.05,domo:.03,espejo:true}))],0);
      // El puente es un imán de herradura.
      pinta(head,mat('#e5383b'),[pon(new THREE.TorusGeometry(.05,.024,8,14,PI),[0,EY+.055,.675])]);
      pinta(head,mat('#eef2f6'),LADOS.map(s=>pon(new THREE.CylinderGeometry(.024,.024,.04,10),[s*.05,EY+.036,.675])),.01);
      // Bornes de los lados.
      pinta(head,metal('#ffd75e'),LADOS.flatMap(s=>[pon(new THREE.CylinderGeometry(.02,.026,.07,10),[s*.4,EY+.1,zc(.4)+.05],[0,0,s*-.6]),bola(.034,[s*.43,EY+.145,zc(.43)+.05])]),.01);
    },true),
    'induccion':pieza(({head})=>{
      pinta(head,metal('#ffc2cf'),[par(s=>bobina(.152,.034,24,s)),puente(EY+.05,.03,.02,.06),patilla(.36,{y:.0,h:.024})]);
      // Líneas de campo de un imán.
      pinta(head,luz(paint((c,S)=>{degradado(c,S,['#7b3cff','#3a1590']);c.lineWidth=S*.035;c.strokeStyle='#ff9ee6';for(const s of [-1,1])for(const r of [.13,.27]){c.beginPath();c.ellipse(S/2+s*S*r*.8,S/2,S*r*.8,S*r*1.25,0,0,7);c.stroke()}c.fillStyle='#ff4040';c.fillRect(S*.42,S*.26,S*.16,S*.24);c.fillStyle='#fff';c.fillRect(S*.42,S*.5,S*.16,S*.24)},128)),[cristales(ovalo(.132),{z:.05,domo:.03})],0);
      const oro=metal('#f6f6f6','or');
      pinta(head,oro,LADOS.flatMap(s=>[0,1,2].map(i=>{const a=.25+i*.45;return bola(.03-i*.004,[s*(EX+cos(a)*.215),EY+sin(a)*.215,zc(EX+cos(a)*.215)+.055])})),.01);
    },true),
    // ===== De pago =====
    'media-luna':pieza(({head})=>{
      const luna=(a,b,t0)=>t=>{const r=ovalo(a,b)(t),s=sin(t);return s>0?min(r,t0/s):r},carey=paint((c,S)=>{c.fillStyle='#b5651d';c.fillRect(0,0,S,S);const r=rand(7);for(let i=0;i<16;i++){c.fillStyle=i%3?'#5a2a10':'#e39a3e';c.beginPath();c.ellipse(r()*S,r()*S,S*(.05+r()*.08),S*(.04+r()*.05),r()*3,0,7);c.fill()}},128);carey.wrapT=THREE.RepeatWrapping;
      pinta(head,mat(null,carey),[marcos(luna(.17,.15,.04),luna(.125,.108,.002),{y:-.115,z1:.09,canto:.01}),puente(-.095,.07,.02,.065)]);
      pinta(head,mat('#8a4716'),[patilla(.37,{y:-.09,h:.02})]);
      vidrio(head,'#e8f6ff',.25,[cristales(luna(.132,.115,.01),{y:-.115,z:.07})]);
    }),
    'biblioteca':pieza(({head})=>{
      pinta(head,mat('#16806f'),[marcos(ovalo(.175,.145,2.6),ovalo(.13,.102,2.6),{y:-.055}),puente(-.02,.05,.02),patilla(.37,{y:-.03,h:.022})]);
      vidrio(head,'#e4fff6',.22,[cristales(ovalo(.137,.108,2.6),{y:-.055})]);parBrillo(head,-.06,.02,.06,.012);
      // Cadenita de cuentas: cuelga de la patilla y vuelve por detrás de la oreja.
      const cuentas=k=>LADOS.flatMap(s=>Array.from({length:15},(_,i)=>i).filter(i=>i%3===k||k===1&&i%3===2).map(i=>{const t=i/14,a=.86+t*.72,y=-.055-.36*sin(PI*t)**.8,r=piel(a,max(-.33,y))+.045+.03*sin(PI*t);return pon(new THREE.SphereGeometry(i%3?.021:.03,8,6),[s*sin(a)*r,y,cos(a)*r])}));
      pinta(head,mat('#ffc93c'),cuentas(1),.007);pinta(head,mat('#ff6f91'),cuentas(0),.007);
    }),
    'siesta':pieza(ctx=>siesta(ctx,antifaz(.43,.17),(c,S)=>{c.fillStyle='#3a57c9';c.fillRect(0,0,S,S);const r=rand(5);c.fillStyle='#ffe58a';for(const [x,y,q] of [[.5,.2,9],[.08,.45,7],[.92,.45,7],[.36,.13,5],[.65,.16,5]]){c.beginPath();c.arc(x*S,y*S,q*.8,0,7);c.fill()}for(const x of [.27,.73]){trazo(c,Array.from({length:9},(_,i)=>{const a=PI*(.12+.76*i/8);return [(x+cos(a)*.13)*S,(.4+sin(a)*.26)*S]}),'#ffe58a',S*.045)}},'#2b3f9b'),true),
    'cinco-minutos':pieza(ctx=>siesta(ctx,antifaz(.42,.165),(c,S)=>{c.fillStyle='#ff9ec4';c.fillRect(0,0,S,S);c.fillStyle='#ff7aad';for(const x of [.12,.88]){c.beginPath();c.ellipse(x*S,S*.68,S*.05,S*.07,0,0,7);c.fill()}for(const x of [.28,.72])ojoCerrado(c,x*S,S*.56,S*.12,[PI*.22,PI*.5,PI*.78])},'#ff7aad','#fff6fa'),true),
    'largos':pieza(ctx=>piscina(ctx,{copa:'#16233f',junta:'#ffcf33',raya:'#ffcf33',lente:(c,S)=>degradado(c,S,['#9df0ff','#2a8bff','#1239a6'])}),true),
    'escamas':pieza(ctx=>piscina(ctx,{copa:'#12b5a6',junta:'#ff7f6b',raya:'#e9fffb',lente:(c,S)=>{degradado(c,S,['#ffd9e6','#ff8f9f','#ff6a5e']);c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=S*.03;for(let j=0;j<5;j++)for(let i=-1;i<6;i++){c.beginPath();c.arc((i+(j%2)/2)*S*.2+S*.1,j*S*.2,S*.1,0,PI);c.stroke()}}}),true),
    'corsario':pieza(ctx=>parche(ctx,ovalo(.158,.165,2.6),'#232a38','#232a38',(c,S)=>{c.fillStyle='#2f394c';c.fillRect(0,0,S,S);c.setLineDash([S*.06,S*.05]);c.strokeStyle='#ffd75e';c.lineWidth=S*.03;c.beginPath();c.arc(S/2,S/2,S*.4,0,7);c.stroke();c.setLineDash([]);
      // Ancla bordada.
      trazo(c,[[S*.5,S*.32],[S*.5,S*.7]],'#ffd75e',S*.06);trazo(c,[[S*.38,S*.42],[S*.62,S*.42]],'#ffd75e',S*.05);c.beginPath();c.arc(S*.5,S*.27,S*.05,0,7);c.stroke();c.lineWidth=S*.055;c.beginPath();c.arc(S*.5,S*.54,S*.17,PI*.08,PI*.92);c.stroke()})),
    'parche-corazon':pieza(ctx=>{
      const cor=poli([[0,.105],[.045,.15],[.1,.158],[.15,.125],[.17,.07],[.16,.01],[.125,-.055],[.065,-.12],[0,-.175],[-.065,-.12],[-.125,-.055],[-.16,.01],[-.17,.07],[-.15,.125],[-.1,.158],[-.045,.15]]);
      parche(ctx,cor,'#ff4f86','#8f2350',(c,S)=>{c.fillStyle='#ff6f9d';c.fillRect(0,0,S,S);c.fillStyle='#ffffff';for(let i=0;i<5;i++){const a=i/5*PI*2-PI/2;c.beginPath();c.arc(S/2+cos(a)*S*.13,S*.52+sin(a)*S*.13,S*.095,0,7);c.fill()}c.fillStyle='#ffd23f';c.beginPath();c.arc(S/2,S*.52,S*.08,0,7);c.fill()},.01);
    }),
    'chaparron':pieza(({head})=>{
      // Nube: la unión de cinco círculos, con la base plana.
      const nube=t=>{const x=cos(t),y=sin(t),r=max(...[[-.105,-.045,.095],[.12,-.045,.095],[-.06,.07,.1],[.06,.085,.1],[0,0,.135]].map(([a,b,q])=>{const p=a*x+b*y,d=p*p-a*a-b*b+q*q;return d>0?p+Math.sqrt(d):0}));return y<0?min(r,.145/-y):r};
      pinta(head,mat('#ffffff'),[marcos(nube,ovalo(.108,.115),{z1:.095,canto:.024}),puente(EY+.02,.03,.026,.05)]);
      pinta(head,mat('#6f8fb8'),[patilla(.39,{y:.0,h:.024})]);
      vidrio(head,'#cdeeff',.34,[cristales(ovalo(.116,.122))]);parBrillo(head,-.045,.045,.06,.012);
      pinta(head,mat('#2f9bff'),LADOS.flatMap(s=>[[-.1,-.205,.026],[0,-.235,.032],[.1,-.205,.026]].map(([x,y,r])=>gota(s*EX+x,y,r,.06))),.009);
    }),
    'margaritas':pieza(({head})=>{
      const petalos=t=>.142+.062*abs(cos(t*4.5))**.6;
      pinta(head,mat('#fffdf7'),[marcos(petalos,ovalo(.12),{z1:.075,canto:.026})]);
      pinta(head,mat('#ffc21a'),[par(s=>arandela(s,.122,.024,.078,[1,1,.9]))],.008);
      pinta(head,mat('#38a854'),[puente(EY+.02,.05,.018,.05),patilla(.38,{y:.0,h:.022}),LADOS.map(s=>pon(new THREE.SphereGeometry(1,10,8),[s*.44,.05,zc(.44)+.01],[0,s*.75,s*.5],[.075,.036,.02]))]);
      vidrio(head,'#fff2b0',.25,[cristales(ovalo(.115))]);
    }),
    'arrecife':pieza(ctx=>buceo(ctx,{goma:'#1d2b45',aro:'#ff9a1f',agua:'#c4f2ff',tubo:'#ffb52e'})),
    'coral':pieza(ctx=>buceo(ctx,{goma:'#ff6f73',aro:'#fff6ea',agua:'#cffff4',tubo:'#19bfb7',dos:true})),
    'polvo':pieza(ctx=>nieve(ctx,{espuma:'#2c3446',aro:'#ff6a2b',forma:t=>ovalo(.435,.2,3)(t)-.045*Math.exp(-(((t-PI*1.5)/.3)**2)),
      cinta:goma('#20283a','#ff6a2b',[.28,.72],.16),
      dibujo:(c,S)=>{degradado(c,S,['#1d49c4','#38a7ff','#c9f4ff']);const pico=(x,w,h,k)=>{c.fillStyle=k;c.beginPath();c.moveTo(x-w,S);c.lineTo(x,S-h);c.lineTo(x+w,S);c.fill()};pico(S*.3,S*.26,S*.62,'#234a94');pico(S*.72,S*.3,S*.72,'#1a3c7e');
        c.fillStyle='#fff';for(const [x,h,w] of [[.3,.62,.26],[.72,.72,.3]]){const y=S-S*h,q=.36;c.beginPath();c.moveTo(x*S,y);c.lineTo(x*S+w*q*S,y+h*q*S);c.lineTo(x*S+w*q*.35*S,y+h*q*.72*S);c.lineTo(x*S,y+h*q*S*1.08);c.lineTo(x*S-w*q*.4*S,y+h*q*.74*S);c.lineTo(x*S-w*q*S,y+h*q*S);c.fill()}
        c.globalAlpha=.75;trazo(c,[[S*.1,S*.42],[S*.2,S*.14]],'#fff',S*.05);trazo(c,[[S*.19,S*.36],[S*.25,S*.18]],'#fff',S*.022)}}),true),
    'alpina':pieza(ctx=>nieve(ctx,{espuma:'#6a3fb0',aro:'#ffffff',forma:t=>ovalo(.425,.195,2.3)(t)+.018*max(0,sin(t))*abs(cos(t))-.04*Math.exp(-(((t-PI*1.5)/.3)**2)),
      cinta:mat(null,paint((c,S)=>{c.fillStyle='#fff';c.fillRect(0,0,S,S);['#ff5fa8','#ffb13d','#6a3fb0'].forEach((k,i)=>{c.fillStyle=k;c.fillRect(0,S*(.14+i*.26),S,S*.2)})},64)),
      dibujo:(c,S)=>{degradado(c,S,['#5b2bd1','#ff4f9a','#ffb347','#ffe58a']);c.fillStyle='#fff6d0';c.beginPath();c.arc(S*.64,S*.62,S*.13,0,7);c.fill();
        const copo=(x,y,r)=>{for(let i=0;i<3;i++){const a=i*PI/3+.2;trazo(c,[[x-cos(a)*r,y-sin(a)*r*1.5],[x+cos(a)*r,y+sin(a)*r*1.5]],'#fff',S*.022)}};copo(S*.24,S*.42,S*.075);copo(S*.42,S*.7,S*.05);copo(S*.83,S*.34,S*.055)}}),true),
    'soldador':pieza(ctx=>{
      const {head}=ctx,f=ovalo(.4,.18,6),d=ovalo(.27,.092,8),acero=metal('#aab4c0');
      pinta(head,mat('#7a4a28'),[marco(menos(f,-.016),menos(f,.05),{x:0,z0:0,z1:.05,canto:.015})]);
      pinta(head,acero,[marco(f,d,{x:0,z0:.04,z1:.11,canto:.02})]);
      pinta(head,mat('#ffb81f'),[marco(menos(d,-.03),menos(d,.012),{x:0,z0:.1,z1:.13,canto:.008})],.008);
      pinta(head,luz(paint((c,S)=>{degradado(c,S,['#0d4a35','#062319']);c.globalAlpha=.8;trazo(c,[[S*.1,S*.8],[S*.26,S*.2]],'#4be08f',S*.05);trazo(c,[[S*.21,S*.8],[S*.31,S*.42]],'#4be08f',S*.022);c.globalAlpha=1;
        // La chispa, reflejada.
        for(let i=0;i<8;i++){const a=i*PI/4,r=i%2?.1:.17;trazo(c,[[S*.7,S*.5],[S*(.7+cos(a)*r*.6),S*(.5+sin(a)*r*1.7)]],'#ffe066',S*.03)}c.fillStyle='#fff';c.beginPath();c.ellipse(S*.7,S*.5,S*.035,S*.09,0,0,7);c.fill()},128)),[placa(d,{x:0,z:.108})],0);
      pinta(head,mat('#5b6672'),LADOS.flatMap(s=>[-1,1].map(v=>bola(.024,[s*.345,EY+v*.125,zc(.345)+.108],[1,1,.6]))),.007);
      pinta(head,mat('#7a4a28'),[cinta(ctx,.39,{h:.048})]);
    },true),
    'soplete':pieza(ctx=>{
      const {head}=ctx,moleta=t=>.172+.01*sin(t*26)*.5;
      pinta(head,mat('#33405a'),[marcos(ovalo(.18,.165),ovalo(.12),{z0:0,z1:.06,canto:.02}),puente(EY+.02,.05,.026,.045)]);
      pinta(head,mat('#ff7a2f'),[marcos(moleta,ovalo(.122),{z0:.05,z1:.14,canto:.01})]);
      pinta(head,luz(paint((c,S)=>{const g=c.createRadialGradient(S*.4,S*.35,2,S/2,S/2,S*.6);g.addColorStop(0,'#5fd6a6');g.addColorStop(.5,'#0f7a5c');g.addColorStop(1,'#063a2d');c.fillStyle=g;c.fillRect(0,0,S,S)},128)),[cristales(ovalo(.13),{z:.115,domo:.02})],0);
      parBrillo(head,-.045,.03,.08,.015,.138);
      pinta(head,goma('#33405a','#ff7a2f',[.5],.2),[cinta(ctx,.375,{h:.044})]);
    },true),
    'parabrisas':pieza(({head})=>{
      const f=t=>ovalo(.415,.18,3.6)(t)*(1-.05*max(0,sin(t))),d=menos(f,.045),o={x:0,y:EY+.005};
      pinta(head,mat('#e5383b'),[marco(f,d,{...o,z1:.1,canto:.022}),patilla(.395,{y:.0,h:.034})]);
      // Cristal mojado, con los dos abanicos que limpian las escobillas.
      pinta(head,luz(paint((c,S)=>{degradado(c,S,['#4d93e6','#7cb8f5']);const r=rand(3);c.fillStyle='#d9efff';for(let i=0;i<26;i++){c.beginPath();c.ellipse(r()*S,r()*S,S*.012,S*.036,0,0,7);c.fill()}
        for(const x of [.1,.53]){c.fillStyle='#e6f8ff';c.beginPath();c.moveTo(x*S+S*.03,S*.93);for(let i=0;i<=16;i++){const a=.12+i/16*1.75;c.lineTo((x+.03+cos(a)*.36)*S,(.93-sin(a)*.8)*S)}c.fill()}},256)),[placa(menos(d,-.008),{...o,z:.075,domo:.012})],0);
      // Los faros, en las esquinas de abajo.
      pinta(head,mat('#ffe05c'),LADOS.map(s=>bola(.044,[s*.32,EY-.135,zc(.32)+.09],[1.15,.85,.6])),.011);
      escobillas(head,[[-.27,EY-.115,.2,1.0],[.045,EY-.115,.2,1.0]],.105);
    },true),
    'dia-de-lluvia':pieza(({head})=>{
      const d=ovalo(.135,.13,2.6);
      pinta(head,mat('#8b5cf6'),[marcos(ovalo(.18,.172,2.6),d,{z1:.095,canto:.022}),puente(.0,.03,.024),patilla(.38,{y:.0,h:.026})]);
      pinta(head,luz(paint((c,S)=>{degradado(c,S,['#ff7ec0','#ffa9d6']);const r=rand(9);c.fillStyle='#fff';for(let i=0;i<14;i++){c.beginPath();c.ellipse(r()*S,r()*S,S*.024,S*.036,0,0,7);c.fill()}
        c.fillStyle='#ffeaf6';c.beginPath();c.moveTo(S*.14,S*.95);for(let i=0;i<=14;i++){const a=.1+i/14*1.55;c.lineTo((.14+cos(a)*.74)*S,(.95-sin(a)*.8)*S)}c.fill()},128)),[par(lado=>placa(ovalo(.142,.137,2.6),{lado,z:.07,espejo:true}))],0);
      escobillas(head,LADOS.map(s=>[s*EX-.1,EY-.13,.2,.95]),.1,'#ffd23f');
    },true),
    'ojos-de-muelle':pieza(ctx=>muelles(ctx,{marco:'#27304a',hilo:'#c3ccd6',iris:'#2f8bff'}),true),
    'ojos-saltones':pieza(ctx=>muelles(ctx,{marco:'#ff5fa8',hilo:'#ffd23f',iris:'#25b36b',parpado:'#b98cff'}),true),
    'carnaval':pieza(({head})=>{
      const f=media(poli([[.24,.1],[.3,.22],[.08,.165],[-.12,.115],[-.24,.1],[-.24,-.05],[-.14,-.13],[.02,-.175],[.16,-.13],[.23,-.02]])),h=ovalo(.108,.115,2.2);
      const tela=paint((c,S)=>{c.fillStyle='#7a2fd0';c.fillRect(0,0,S,S);const d=(x,y,k)=>{c.fillStyle=k;c.beginPath();c.moveTo(x,y-S/2);c.lineTo(x+S/2,y);c.lineTo(x,y+S/2);c.lineTo(x-S/2,y);c.fill()};d(S/2,S/2,'#19b89a')},128);tela.wrapT=THREE.RepeatWrapping;
      pinta(head,mat(null,tela),[marcos(f,h,{z1:.08,canto:.012,tela:8})]);
      const oro=metal('#f6f6f6','or');
      pinta(head,oro,[marcos(menos(h,-.02),menos(h,.004),{z0:.07,z1:.1,canto:.008}),pon(new THREE.OctahedronGeometry(.05),[0,EY+.03,.7],[],[.8,1.2,.6]),LADOS.map(s=>bola(.036,[s*.515,EY+.225,zc(.515)+.05])),patilla(.42,{y:.0,h:.02})],.009);
    }),
    'plumas':pieza(({head})=>{
      const f=media(t=>ovalo(.21,.165,2.2)(t)+.03*max(0,cos(t-.6))),h=ovalo(.112,.115,2.2);
      const abanico=k=>LADOS.flatMap(s=>[0,1,2,3,4].filter(i=>i%2===k).map(i=>pon(pluma(.31-abs(i-1.6)*.03,.066),[s*(.345+.014*i),EY+.1-i*.04,zc(.4)+.07-i*.006],[.12,s*.35,s*-(.8+i*.24)],[1,1,1])));
      pinta(head,mat('#ff5fa8'),abanico(0));pinta(head,mat('#ffb52e'),abanico(1));
      pinta(head,mat('#0fa3a8'),[marcos(f,h,{z1:.085,canto:.022}),patilla(.42,{y:.0,h:.02})]);
      const oro=metal('#f6f6f6','or');pinta(head,oro,[marcos(menos(h,-.018),menos(h,.004),{z0:.075,z1:.102,canto:.007}),LADOS.flatMap(s=>[0,1,2,3].map(i=>{const a=.5+i*.55;return bola(.017,[s*(EX+cos(a)*.17),EY+sin(a)*.15,zc(EX+cos(a)*.17)+.092])}))],.007);
      pinta(head,mat('#ff5fa8'),[bola(.036,[0,EY+.05,.692],[.8,1.25,.7])],.009);
    }),
    'inventor':pieza(ctx=>{
      const {head}=ctx,laton=metal('#e9b44c'),cobre=metal('#d9773d');
      pinta(head,mat('#6b3d22'),[marcos(ovalo(.175),ovalo(.12),{z0:0,z1:.05,canto:.02}),puente(EY+.02,.05,.026,.045),cinta(ctx,.37,{h:.042})]);
      pinta(head,laton,[par(s=>arandela(s,.14,.026,.07)),rueda(.415,EY+.06,.075,.026,9,.07,.1),marco(ovalo(.075),ovalo(.052),{x:.5,y:EY+.17,z0:.1,z1:.13,canto:.006}),marco(ovalo(.066),ovalo(.045),{x:.55,y:EY-.02,z0:.1,z1:.13,canto:.006})],.01);
      pinta(head,cobre,[rueda(-.4,EY+.09,.085,.03,10,.06,.09),rueda(-.45,EY-.03,.055,.02,7,.06,.085),pon(new THREE.CapsuleGeometry(.012,.1,3,8),[.455,EY+.11,zc(.45)+.1],[0,.35,-.7]),pon(new THREE.CapsuleGeometry(.012,.08,3,8),[.485,EY+.03,zc(.48)+.1],[0,.35,-2])],.01);
      vidrio(head,'#ffe3a0',.28,[cristales(ovalo(.13),{z:.062})]);
      pinta(head,flat('#ff5a4d'),[placa(ovalo(.055),{x:.5,y:EY+.17,z:.115})],0);pinta(head,flat('#23c4a0'),[placa(ovalo(.048),{x:.55,y:EY-.02,z:.115})],0);
      parBrillo(head,-.05,.04,.08,.014,.07);
    }),
    'relojera':pieza(ctx=>{
      const {head}=ctx,oro=metal('#f6f6f6','or'),rosa=metal('#ff9fb4'),z=zc(EX),lupa=casco(ctx)?new THREE.Group():head,t=(r1,r2,l,d)=>pon(new THREE.CylinderGeometry(r1,r2,l,26,1),[EX+d*.12,EY,z+d],[PI/2,0,-.12]);
      pinta(head,oro,[marco(ovalo(.165),ovalo(.125),{lado:-1}),puente(EY+.03,.05,.018),patilla(.35,{y:.0,h:.022})]);
      if(lupa!==head){lupa.scale.z=.4;lupa.position.z=z*.6;head.add(lupa)}
      pinta(lupa,oro,[t(.15,.16,.07,.04),t(.112,.12,.06,.16),marco(t=>.118+.008*Math.sign(sin(t*10)),ovalo(.088),{x:EX+.03,z0:.24,z1:.3,canto:.008})]);
      pinta(lupa,rosa,[t(.132,.135,.08,.095),t(.1,.1,.07,.215)],.01);
      pinta(lupa,luz(paint((c,S)=>{const g=c.createRadialGradient(S/2,S/2,3,S/2,S/2,S/2);g.addColorStop(0,'#e8fbff');g.addColorStop(.55,'#4cc3ff');g.addColorStop(1,'#1a56c9');c.fillStyle=g;c.fillRect(0,0,S,S);
        // Esfera de reloj en el cristal.
        for(let i=0;i<12;i++){const a=i*PI/6;trazo(c,[[S/2+cos(a)*S*.38,S/2+sin(a)*S*.38],[S/2+cos(a)*S*.44,S/2+sin(a)*S*.44]],'#fff',S*.035)}trazo(c,[[S*.5,S*.24],[S*.5,S*.5],[S*.68,S*.6]],INK,S*.05)},128)),[placa(ovalo(.092),{x:EX+.03,z:.285,domo:.012})],0);
      vidrio(head,'#ffe3ee',.25,[placa(ovalo(.132),{lado:-1})]);
      // Un engranaje de adorno en la esquina.
      pinta(head,rosa,[pon(new THREE.TorusGeometry(.036,.016,6,8),[-.375,EY+.1,zc(.375)+.07])],.008);
      brillo(head,[[-EX-.05,EY+.04,.08,.014],[-EX,EY+.03,.05,.008]]);
    }),
    'grafica':pieza(({head})=>visor(head,{aro:mat('#1f2638'),dibujo:(c,S)=>{
      degradado(c,S,['#0c1430','#13224f']);c.strokeStyle='rgba(90,140,255,.35)';c.lineWidth=3;for(let i=1;i<12;i++){c.beginPath();c.moveTo(i*S/12,0);c.lineTo(i*S/12,S);c.stroke()}for(let i=1;i<4;i++){c.beginPath();c.moveTo(0,i*S/4);c.lineTo(S,i*S/4);c.stroke()}
      const p=[[.08,.74],[.2,.6],[.3,.68],[.42,.4],[.52,.52],[.66,.26],[.76,.38],[.9,.16]].map(([x,y])=>[x*S,y*S]);c.fillStyle='rgba(62,255,168,.25)';c.beginPath();c.moveTo(p[0][0],S);p.forEach(q=>c.lineTo(...q));c.lineTo(p.at(-1)[0],S);c.fill();
      trazo(c,p,'#3effa8',26);for(const [x,y] of p){c.fillStyle='#fff';c.beginPath();c.ellipse(x,y,9,20,0,0,7);c.fill()}
    }}),true),
    'constelacion':pieza(({head})=>visor(head,{aro:metal('#f6f6f6','ho'),dibujo:(c,S)=>{
      degradado(c,S,['#1b1464','#5b2bb8','#c2489f'],.4);const r=rand(11);c.fillStyle='#fff';for(let i=0;i<46;i++){c.globalAlpha=.5+r()*.5;c.beginPath();c.ellipse(r()*S,r()*S,2.5,5.5,0,0,7);c.fill()}c.globalAlpha=1;
      const p=[[.2,.7],[.3,.34],[.42,.56],[.54,.3],[.66,.62],[.78,.36]].map(([x,y])=>[x*S,y*S]);trazo(c,p,'#9fe8ff',9);
      for(const [x,y] of p){c.fillStyle='#fff6c4';c.beginPath();for(let i=0;i<10;i++){const a=i*PI/5-PI/2,q=i%2?.4:1;c.lineTo(x+cos(a)*q*21,y+sin(a)*q*50)}c.fill()}
    }}),true),
    'glaciar':pieza(({head})=>{
      const f=poli([[.2,.06],[.17,.16],[.06,.15],[-.05,.19],[-.17,.12],[-.195,0],[-.16,-.12],[-.05,-.155],[.04,-.21],[.13,-.13],[.2,-.08]]),d=estrella(4,.13,.128,.2),hielo=mat('#7fdcff');
      pinta(head,metal('#e2f6ff','ho'),[marcos(f,d,{z1:.1,canto:.024}),puente(EY+.03,.04,.026,.06)]);
      // Cristales que crecen en las esquinas.
      const punta=(s,x,y,a,l,r,z)=>pon(new THREE.CylinderGeometry(0,r,l,5,1),[s*(x+sin(a)*l/2),EY+y+cos(a)*l/2,zc(x)+z],[0,s*.4,s*-a]).toNonIndexed();
      const caras=g=>{g.computeVertexNormals();return g};
      pinta(head,hielo,LADOS.flatMap(s=>[[.36,.09,.62,.27,.06,.05],[.38,.03,1.12,.24,.05,.045],[.37,-.03,1.62,.17,.042,.04],[.31,.12,.2,.15,.045,.055]].map(p=>caras(punta(s,...p)))),.01);
      pinta(head,hielo,[patilla(.38,{y:.0,h:.026})]);
      vidrio(head,'#a8f0ff',.4,[cristales(ovalo(.135))]);parBrillo(head,-.055,.04,.09,.015);
    }),
    'aurora':pieza(({head})=>{
      // Alas de mariposa: lóbulo grande arriba, pequeño abajo.
      const ala=t=>{const g=(c,w,h)=>h*Math.exp(-((atan2(sin(t-c),cos(t-c))/w)**2));return .135+g(.5,.62,.2)+g(-.85,.5,.1)+g(2.5,.6,.035)},o={x:.235,y:EY-.005},oro=metal('#f6f6f6','or');
      pinta(head,oro,[marcos(ala,menos(ala,.034),{...o,z1:.095,canto:.012}),patilla(.42,{y:.0,h:.022}),
        // Venas de las alas.
        LADOS.flatMap(s=>[.95,.5,.08,-.8].map(a=>{const r=ala(a)-.02,x=o.x+cos(a)*r*.56,y=o.y+sin(a)*r*.56;return pon(new THREE.CapsuleGeometry(.0085,r*.8,3,6),[s*x,y,zc(x)+.086],[0,0,s*(a-PI/2)])}))],.01);
      pinta(head,metal('#f6f6f6','ho'),[cristales(menos(ala,.02),{...o,z:.06,domo:.02})],0);
      // Cuerpo y antenas: hacen de puente.
      pinta(head,mat('#5b2bb8'),[pon(new THREE.CapsuleGeometry(.036,.16,5,12),[0,EY,.685])]);
      pinta(head,oro,[puente(EY-.01,.16,.016,.045),LADOS.flatMap(s=>[tubo([[s*.012,EY+.09,.69],[s*.035,EY+.15,.7],[s*.085,EY+.185,.7]],.011,10,6),bola(.024,[s*.092,EY+.19,.7])])],.007);
    },true),
    // ===== La feria del buen ojo (temporada 2 del pase) =====
    'doble-diana':pieza(ctx=>{
      const {head}=ctx,rojo=mat('#e5383b'),crema=mat('#fff3d9'),oro=metal('#f6f6f6','or');
      pinta(head,rojo,[marcos(ovalo(.202),ovalo(.14),{z1:.08,canto:.016}),patilla(.39,{y:.0,h:.026})]);
      pinta(head,crema,[marcos(ovalo(.146),ovalo(.076),{z0:.02,z1:.078,canto:.008}),puente(EY+.02,.02,.024,.05)],.007);
      pinta(head,rojo,[cristales(ovalo(.079),{z:.07,domo:.016})],.007);
      // El dardo, clavado en el centro de una. Con casco cerrado no cabe.
      if(casco(ctx))return;
      const d=new THREE.Group(),aleta=new THREE.Shape([[.008,0],[.07,.035],[.07,.12],[.008,.085]].map(p=>new THREE.Vector2(...p)));d.position.set(EX,EY,zc(EX)+.08);d.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(.5,.42,.76).normalize());head.add(d);
      pinta(d,oro,[pon(new THREE.CylinderGeometry(.021,.012,.085,12),[0,.075,0]),pon(new THREE.CylinderGeometry(.006,.006,.05,6),[0,.02,0])],.008);
      pinta(d,mat('#16213f'),[pon(new THREE.CylinderGeometry(.011,.011,.11,8),[0,.165,0])],.006);
      pinta(d,mat('#22b8a8'),[0,1,2,3].map(i=>pon(new THREE.ExtrudeGeometry(aleta,{depth:.012,bevelEnabled:false}).translate(0,0,-.006),[0,.145,0],[0,i*PI/2+.5,0])),.009);
    },true),
    'doble-noria':pieza(({head})=>{
      const oro=metal('#f6f6f6','or'),R=.158,bolita=(r,p)=>pon(new THREE.SphereGeometry(r,8,5),p),gira=(n,f,giro=0)=>LADOS.flatMap(s=>Array.from({length:n},(_,i)=>{const a=giro+i/n*PI*2;return f(s,a,i,s*EX+cos(a)*R,EY+sin(a)*R)}));
      // Cielo de noche con estrellas; delante, la rueda: aro rojo, radios y eje.
      pinta(head,luz(paint((c,S)=>{const g=c.createRadialGradient(S/2,S*.62,4,S/2,S/2,S*.55);g.addColorStop(0,'#3d5fb0');g.addColorStop(1,'#16213f');c.fillStyle=g;c.fillRect(0,0,S,S);const r=rand(21);c.fillStyle='#fff3d9';for(let i=0;i<22;i++){c.beginPath();c.arc(r()*S,r()*S,1+r()*1.8,0,7);c.fill()}},128)),[cristales(ovalo(.156),{z:.03})],0);
      pinta(head,mat('#22b8a8'),[LADOS.flatMap(s=>[-1,1].map(d=>pon(new THREE.CapsuleGeometry(.011,.21,3,8),[s*EX+d*.052,EY-.107,zc(EX)+.05],[0,0,d*.45]))),LADOS.map(s=>pon(box(5),[s*EX,EY-.222,zc(EX)+.05],[],[.125,.016,.03]))],.008);
      pinta(head,mat('#fff3d9'),gira(4,(s,a)=>pon(new THREE.CapsuleGeometry(.0065,R*2-.03,1,5),[s*EX,EY,zc(EX)+.066],[0,s*.12,a-PI/2]),PI/8),.005);
      pinta(head,mat('#e5383b'),[marcos(ovalo(R+.018),ovalo(R-.012),{z1:.072,canto:.008}),puente(EY+.02,.02,.02,.045),patilla(.36,{y:.0,h:.024})]);
      pinta(head,oro,[par(s=>arandela(s,.085,.007,.068)),LADOS.map(s=>bola(.028,[s*EX,EY,zc(EX)+.08],[1,1,.8]))],.007);
      // Cabinas: cuelgan derechas del aro, cada una con su techo.
      const cabina=(x,y)=>pon(blob(new THREE.SphereGeometry(1,8,6),4),[x,y-.014,zc(x)+.088],[],[.031,.026,.024]),techo=(x,y)=>pon(new THREE.CylinderGeometry(.008,.036,.022,8),[x,y+.021,zc(x)+.088]);
      ['#e5383b','#ffc93c','#22b8a8','#ff8a2a'].forEach((color,k)=>pinta(head,mat(color),gira(8,(s,a,i,x,y)=>i%4===k&&cabina(x,y),PI/8),.008));pinta(head,mat('#fff3d9'),gira(8,(s,a,i,x,y)=>techo(x,y),PI/8),.007);
      // Bombillas encendidas entre cabina y cabina.
      const foco=(r,z)=>gira(8,(s,a,i,x,y)=>bolita(r,[x,y,zc(x)+z]));pinta(head,flat('#ffd23f'),foco(.02,.08),.007);pinta(head,flat('#fffbe0'),foco(.01,.095),0);vidrio(head,'#ffd95e',.28,foco(.036,.08));
    },true)
  };

  // Parche de un ojo, con su cinta en diagonal. El otro ojo queda libre.
  function parche(ctx,forma,color,correa,dibujo,dy=0){
    const {head}=ctx,o={y:EY+dy};
    pinta(head,mat(correa),[tira(-1.62,1.62,46,w=>.075-.1*w+.0*w*w,()=>.022,w=>piel(w,.075-.1*w)+.022,.018),tira(1.6,PI*2-1.6,40,w=>{const k=(w-1.6)/(PI*2-3.2);return -.085+.32*k},()=>.022,(w,t)=>piel(w,.05)*1.062+.01*sin(PI*t),.018)],.009);
    pinta(head,mat(color),[marco(forma,escala(forma,.6),{...o,z0:.024,z1:.08,canto:.02})]);
    pinta(head,mat(null,paint(dibujo,128)),[placa(escala(forma,.88),{...o,z:.078,domo:.024})],0);
  }
};
