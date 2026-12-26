// Peinados. Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// Cada peinado se compone de mechones gordos fundidos en una sola malla por color: muchos mechones y pocas piezas.
export default kit=>{
  const {THREE,add,mat,metal,flat,blob,HEAD,rand,INK}=kit,PI=Math.PI,RAD=PI/180,V=THREE.Vector3;
  const v3=p=>p.isVector3?p:new V(...p),LADOS=[-1,1],serie=(n,f)=>Array.from({length:n},(_,i)=>f(i,n>1?i/(n-1):0));

  // ---------- Dónde está el cráneo
  // D: punto del cráneo en la dirección (x,y,z). S: lo mismo por ángulos (az: 0 = cara, 90 = derecha; el: 90 = coronilla).
  const D=(x,y,z,sep=1.06)=>{const k=(Math.abs(x)**HEAD.n+Math.abs(y)**HEAD.n+Math.abs(z)**HEAD.n)**(-1/HEAD.n)*sep;return [x*k*HEAD.a,y*k*HEAD.b,z*k*HEAD.c]};
  const S=(az,el,sep)=>{az*=RAD;el*=RAD;return D(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el),sep)};
  // Altura (en grados) de la línea del pelo de scalp(): alta en la frente y baja en la nuca.
  const linea=az=>90-180*(.34+.46*((1-Math.cos(az*RAD))/2)**1.4);
  // Cuánto mira hacia atrás (0 = de lado o delante, 1 = nuca). Los gorros bajan por detrás: ahí el pelo tiene que nacer más abajo.
  const nuca=az=>Math.max(0,-Math.cos(az*RAD));

  // ---------- Formas
  // Mechón: tubo achatado que sigue una curva y engorda o adelgaza según `radios`. plano = grueso respecto al ancho.
  function mecha(puntos,radios,{plano=.55,pasos=12,lados=8,fuera=null}={}){
    const curva=new THREE.CatmullRomCurve3(puntos.map(v3)),pos=[],index=[],T=new V,N=new V,B=new V,prev=new V(0,0,1);
    const radio=t=>{const f=t*(radios.length-1),i=Math.min(radios.length-2,Math.floor(f));return radios[i]+(radios[i+1]-radios[i])*(f-i)},P=serie(pasos+1,(_,t)=>curva.getPoint(t));
    const aro=(c,r)=>{for(let j=0;j<lados;j++){const a=j/lados*PI*2,x=Math.cos(a)*r,y=Math.sin(a)*r*plano;pos.push(c.x+B.x*x+N.x*y,c.y+B.y*x+N.y*y,c.z+B.z*x+N.z*y)}};
    P.forEach((p,i)=>{
      T.copy(P[Math.min(pasos,i+1)]).sub(P[Math.max(0,i-1)]).normalize();
      if(fuera)N.set(...fuera);else N.set(p.x,Math.max(0,p.y),p.z);
      N.addScaledVector(T,-N.dot(T));if(N.length()<.12)N.copy(prev).addScaledVector(T,-prev.dot(T));N.normalize();prev.copy(N);B.crossVectors(T,N);
      const r=radio(i/pasos),punta=(lado,k)=>aro(p.clone().addScaledVector(T,lado*r*plano*Math.sin(k)),r*Math.cos(k));
      if(!i){punta(-1,1.25);punta(-1,.7)}aro(p,r);if(i===pasos){punta(1,.7);punta(1,1.25)}
    });
    const aros=pos.length/3/lados;
    for(let i=0;i<aros-1;i++)for(let j=0;j<lados;j++){const a=i*lados+j,b=i*lados+(j+1)%lados;index.push(a,a+lados,b,b,a+lados,b+lados)}
    for(let j=1;j<lados-1;j++){const z=(aros-1)*lados;index.push(0,j,j+1,z,z+j+1,z+j)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals();return g;
  }
  const situa=(g,p,e=[1,1,1],r=[0,0,0])=>g.applyMatrix4(new THREE.Matrix4().compose(v3(p),r.isQuaternion?r:new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),new V(...e)));
  const bola=(r,p,e,giro,w=12,h=9)=>situa(new THREE.SphereGeometry(r,w,h),p,e,giro);
  const cubo=(p,e,giro,n=3)=>situa(blob(new THREE.SphereGeometry(1,20,14),n),p,e,giro);
  const aro=(r,tubo,p,e,giro)=>situa(new THREE.TorusGeometry(r,tubo,8,24),p,e,giro);
  const tubo=(r1,r2,largo,p,giro)=>situa(new THREE.CylinderGeometry(r1,r2,largo,16),p,[1,1,1],giro);
  const hacia=(dir,eje=[0,0,1])=>new THREE.Quaternion().setFromUnitVectors(new V(...eje),v3(dir).clone().normalize());
  // Rizo: un muelle alrededor de una línea.
  const rizo=(puntos,R,r,vueltas,giro=0)=>{
    const c=new THREE.CatmullRomCurve3(puntos.map(v3)),n=Math.round(vueltas*8),q=[],T=new V,A=new V,B=new V;
    for(let i=0;i<=n;i++){const t=i/n,a=giro+t*vueltas*PI*2;c.getTangent(t,T);A.set(0,0,1);if(Math.abs(T.z)>.9)A.set(1,0,0);B.crossVectors(T,A).normalize();A.crossVectors(B,T);const k=R*(1-.3*t);q.push(c.getPoint(t).addScaledVector(A,Math.cos(a)*k).addScaledVector(B,Math.sin(a)*k))}
    return mecha(q,[r*.7,r,r,r*.5],{plano:1,pasos:n,lados:6,fuera:[.3,.2,1]});
  };
  // Trenza: dos filas de gajos que se cruzan en espiga a lo largo de una curva.
  const trenza=(puntos,radios,n,{fuera=null,grueso=.72,w=10}={})=>{
    const c=new THREE.CatmullRomCurve3(puntos.map(v3)),T=new V,N=new V,B=new V,m=new THREE.Matrix4;
    return serie(n,(i,t)=>{
      const p=c.getPointAt(t),lado=i%2?1:-1,f=t*(radios.length-1),k=Math.min(radios.length-2,Math.floor(f)),r=radios[k]+(radios[k+1]-radios[k])*(f-k);c.getTangentAt(t,T);
      if(fuera)N.set(...fuera);else N.set(p.x,Math.max(0,p.y),p.z);N.addScaledVector(T,-N.dot(T)).normalize();B.crossVectors(T,N);
      const q=new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(B,T,N)).multiply(new THREE.Quaternion().setFromAxisAngle(new V(0,0,1),lado*.75));
      return bola(r,p.addScaledVector(B,lado*r*.42),[.62,1,grueso],q,w,w-2);
    });
  };
  // Moño: una bola con la vuelta del pelo marcada en espiral. eje = hacia dónde mira la espiral.
  const mono=(r,p,eje=[0,0,1])=>{const q=hacia(eje),n=30,e=serie(n,(_,t)=>{const a=t*PI*4.4,k=Math.sin(PI*.5*(1-t)*.98)*r;return new V(Math.cos(a)*k,Math.sin(a)*k,Math.sqrt(Math.max(0,r*r-k*k))*.8).applyQuaternion(q).add(v3(p))});return [bola(r,p,[1,1,.86],q,16,12),mecha(e,[r*.2,r*.3,r*.3,r*.22],{pasos:n,lados:6,plano:.9,fuera:eje})]};
  const flor=(p,r,dir)=>{const q=hacia(dir),en=(x,y,z)=>new V(x,y,z).applyQuaternion(q).add(v3(p));return {petalos:serie(5,i=>{const a=i/5*PI*2;return bola(r*.52,en(Math.cos(a)*r*.6,Math.sin(a)*r*.6,0),[1,1,.6],q,8,6)}),centro:[bola(r*.36,en(0,0,r*.24),[1,1,.7],q,8,6)]}};

  // Funde piezas en una malla y le pone el contorno de tinta empujando la superficie hacia fuera: así sale parejo en todo el peinado.
  function pon(padre,piezas,material,linea=.017,resta=[0,0,0]){
    piezas=piezas.flat(3);if(!piezas.length)return null;
    const pos=[],nor=[],index=[];
    for(const g of piezas){const base=pos.length/3,p=g.attributes.position,n=g.attributes.normal,ix=g.index;for(let i=0;i<p.count;i++){pos.push(p.getX(i)-resta[0],p.getY(i)-resta[1],p.getZ(i)-resta[2]);nor.push(n.getX(i),n.getY(i),n.getZ(i))}for(let i=0;i<ix.count;i++)index.push(base+ix.getX(i));g.dispose()}
    const malla=(q)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(q,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setIndex(index);return g},m=add(padre,malla(pos),material);
    if(linea){const tinta=flat(INK);tinta.side=THREE.BackSide;add(m,malla(pos.map((x,i)=>x+nor[i]*linea)),tinta).castShadow=false}
    return m;
  }
  // Lo que cuelga: se dibuja con las medidas de la cabeza y se balancea desde (x,y,z).
  const cuelga=(ctx,x,y,z)=>{const g=ctx.dangle(x,y,z);return (piezas,material=ctx.hair,linea)=>pon(g,piezas,material,linea,[x,y,z])};

  // ---------- Partes que se repiten
  // Pelo tirante: mechones pegados al cráneo desde la línea del pelo hasta un punto de recogida.
  const tirante=(destino,n=15,{r=.13,plano=.24,sep=1.045,az0=0,az1=360,base=null,pasos=9}={})=>{const d=v3(destino),B=new V(d.x/HEAD.a,d.y/HEAD.b,d.z/HEAD.c).normalize();return serie(n,i=>{const az=az0+(az1-az0)*(i+.5)/n,el=(base?base(az):linea(az))+4,A=new V(Math.sin(az*RAD)*Math.cos(el*RAD),Math.sin(el*RAD),Math.cos(az*RAD)*Math.cos(el*RAD));return mecha(serie(6,(_,t)=>{const p=A.clone().lerp(B,t*.97);return D(p.x,p.y,p.z,sep+.025*Math.sin(t*PI))}),[r*.7,r,r*.85,r*.5],{plano,pasos})})};
  // Casco de mechones que caen desde la coronilla hasta la altura `bajo(az)` (en grados).
  const casco=(n,bajo,{az0=0,az1=360,alto=84,r=.13,sep=1.1,vuelo=0,plano=.5,punta=.6,pasos=9}={})=>serie(n,i=>{const az=az0+(az1-az0)*(i+.5)/n,b=bajo(az,i),m=(alto+b)/2;return mecha([S(az,alto,sep),S(az,m+(alto-b)*.2,sep+.02),S(az,b+(alto-b)*.22,sep+.02),S(az,b,sep+vuelo)],[r*.5,r,r,r*punta],{plano,pasos})});
  // Melena: mechones que nacen arriba, bajan por los lados y la espalda y acaban en y = hasta(az, i).
  const melena=({n=13,az0=62,az1=298,desde=62,hasta,r=.13,vuelo=.02,onda=0,vueltas=2,plano=.55,punta=.35,sep=1.1,pasos=16})=>serie(n,(i,t)=>{
    const az=az0+(az1-az0)*t,fin=hasta(az,i),[x,,z]=S(az,2,sep+.03),k=Math.hypot(x,z),y0=desde<20?-.05-.13*nuca(az):-.05,baja=serie(6,(_,s)=>{const y=y0+(fin-y0)*s,a=az*RAD+Math.sin(s*vueltas*PI*2+(i%2)*.5)*onda,R=k+vuelo*s+Math.max(0,-y-.45)*.12*Math.max(0,-Math.cos(az*RAD));return [Math.sin(a)*R*(x/k/Math.sin(az*RAD)||1),y,Math.cos(a)*R*(z/k/Math.cos(az*RAD)||1)]});
    return mecha([...(desde<20?[S(az,desde-20*nuca(az),.93),S(az,5-15*nuca(az),sep-.03)]:[S(az,desde,sep-.03),S(az,(desde+8)*.55,sep+.02)]),...baja],[r*.55,r,r,r*.95,r*punta],{plano,pasos});
  });
  // Flequillo barrido hacia un lado. Con gorro (bajo) nace por dentro del borde y va más pegado a la frente.
  const barrido=(lado=1,bajo=false,r=.1)=>{const q=(x,y,s)=>kit.onHead(x*lado,y,s);return bajo?[mecha([q(-.36,.27,.99),q(-.12,.24,1),q(.2,.18,1.02),q(.46,.09,1.04)],[r*.8,r*.95,r*.9,r*.25],{plano:.4}),mecha([q(-.3,.3,1),q(-.44,.2,1.04),q(-.53,.1,1.05)],[r*.7,r*.8,r*.25],{plano:.4})]:[mecha([q(-.3,.35,1.07),q(-.05,.36,1.1),q(.24,.3,1.1),q(.46,.17,1.07)],[r*.7,r,r,r*.3]),mecha([q(-.27,.36,1.07),q(-.42,.3,1.09),q(-.53,.18,1.07)],[r*.6,r*.85,r*.3])]};
  // Raya en medio: un mechón a cada lado de la frente.
  const cortina=bajo=>LADOS.map(s=>{const q=(x,y,k)=>kit.onHead(s*x,y,k);return mecha(bajo?[q(0,.31,1),q(.2,.26,1.04),q(.42,.17,1.05),q(.54,.06,1.05)]:[q(0,.4,1.04),q(.2,.35,1.09),q(.42,.24,1.09),q(.54,.1,1.07)],[.07,.09,.085,.03],{plano:.42})});
  // Arranque de un mechón largo que enmarca la cara; con gorro nace por dentro del borde.
  const frente=(s,bajo,y)=>bajo?[kit.onHead(s*.03,.3,1),kit.onHead(s*.24,.25,1.03),kit.onHead(s*.48,.09,1.06)]:[kit.onHead(s*.03,y+.03,1.04),kit.onHead(s*.26,y+.02,1.1),kit.onHead(s*.48,y-.14,1.1)];
  // Banda de pelo que asoma justo bajo el borde de un gorro, para que no se vea la frente entre el gorro y los rizos.
  const borde=()=>mecha([-.48,-.2,.2,.48].map(x=>kit.onHead(x,.25,1)),[.06,.08,.08,.06],{plano:.3});
  // Casquete del color de la piel y el pelo mezclados: lados rapados.
  const rapado=({head,hairHex,skinHex},frente=.36,nuca=.8)=>add(head,kit.hairCap(frente,nuca,.06),mat('#'+new THREE.Color(hairHex).lerp(new THREE.Color(skinHex),.45).getHexString()),[],[HEAD.a*1.028,HEAD.b*1.028,HEAD.c*1.028],[],.016);
  const goma=(r,p,dir,g=.045)=>aro(r,g,p,[1,1,1],hacia(dir));
  // Cinta alrededor de la cabeza, más alta por delante que por detrás.
  const cinta=(delante,detras,sep=1.12,ancho=.075)=>mecha(serie(33,(_,t)=>S(t*360+180,delante+(detras-delante)*(1+Math.cos(t*PI*2))/2,sep)),[ancho,ancho],{plano:.38,pasos:48});
  const rayo=(p,q,r=.035)=>{const a=v3(p),b=v3(q),d=b.clone().sub(a),n=new V(-d.y,d.x,0).normalize(),ancho=d.length()*.2,en=(t,k)=>a.clone().addScaledVector(d,t).addScaledVector(n,k*ancho);const curva=[[0,0],[.42,1],[.46,-.5],[1,0]].map(([t,k])=>en(t,k));return serie(3,i=>mecha([curva[i],curva[i].clone().lerp(curva[i+1],.5),curva[i+1]],i===2?[r,r*.7,r*.15]:i?[r*.8,r*.8]:[r*.2,r*.8,r],{plano:.7,pasos:4,lados:6,fuera:[0,0,1]}))};
  // Pelo cargado de electricidad: mechones de punta que se repelen y tres chispas. corto = lados rapados y solo lo de arriba en pie.
  function electrizado(ctx,corto){
    const {head,hair,hooded,covered,scalp}=ctx;if(corto&&!hooded)rapado(ctx);else scalp();if(hooded||covered){pon(head,barrido(1,covered),hair);return}
    const m=corto?[cubo([0,.49,.02],[.47,.15,.49])]:[],azar=rand(7),g=corto?1.45:1;
    for(const [el,n,l] of corto?[[38,11,.36],[60,7,.44],[86,1,.5]]:[[-16,10,.27],[4,10,.31],[24,11,.4],[46,11,.46],[70,7,.5]])for(let i=0;i<n;i++){
      const az=el<28?80+(200*i)/(n-1):(i+.5*(el>50))/n*360;if(el<34&&Math.cos(az*RAD)>.8)continue;
      const a=v3(S(az,el,.98)),d=a.clone().normalize();if(corto)d.y+=.35,d.normalize();const L=l*(.88+azar()*.24),h=new V(d.z,0,-d.x).normalize(),k=(i%2?.045:-.045)*g,en=(s,x)=>a.clone().addScaledVector(d,L*s).addScaledVector(h,x);
      m.push(mecha([en(-.1,0),en(.3,k),en(.6,-k),en(.9,k),en(1.05,k*2.2)],[.08,.062,.054,.05,.044].map(r=>r*g),{plano:1,pasos:11,lados:corto?8:6}));
    }
    pon(head,m,hair);
    pon(head,[rayo([-.72,.78,.16],[-.94,.42,.2],.045),rayo([.76,.84,.14],[.94,.46,.18],.045),rayo([.3,1.2,.1],[.46,.92,.14],.04)],mat('#ffd22e'),.014);
  }
  // Rulos: el pelo enrollado en cilindros de colores.
  function rulos({head,hair,hooded,covered,scalp},colores,extra){
    scalp();if(hooded||covered){pon(head,barrido(-1,covered),hair);if(hooded)return}
    const pelo=[],plastico=colores.map(()=>[]),huecos=[];
    const rulo=(p,eje,r,l,c)=>{const q=hacia(eje,[0,1,0]),d=v3(eje).clone().normalize(),en=k=>v3(p).clone().addScaledVector(d,k);pelo.push(...[-.3,0,.3].map(k=>situa(new THREE.TorusGeometry(r*.84,r*.24,6,18),en(k*l),[1,1,1],hacia(eje))));plastico[c].push(tubo(r*.9,r*.9,l*2,p,q),...LADOS.map(s=>situa(new THREE.TorusGeometry(r*.86,r*.2,6,18),en(s*l),[1,1,1],hacia(eje))));huecos.push(...LADOS.map(s=>tubo(r*.68,r*.68,.012,en(s*(l+.006)),q)))};
    if(!covered){serie(4,i=>{const a=[50,86,122,160][i]*RAD,[,y,z]=D(0,Math.sin(a),Math.cos(a),1.2);rulo([0,y,z],[1,0,0],.15,i<3?.29:.24,i%colores.length)});for(const s of LADOS){rulo([s*.56,.5,.2],[.15*s,.3,1],.125,.17,s>0?1:2%colores.length);rulo([s*.58,.47,-.24],[.1*s,0,1],.125,.17,s>0?2%colores.length:0)}}
    for(const s of LADOS)rulo([s*.7,covered?-.12:.02,-.28],[0,1,0],.115,.17,s>0?0:1);
    if(!covered)pelo.push(tirante([0,.6,0],14,{r:.13}));if(extra)pelo.push(extra);
    pon(head,pelo,hair,.014);plastico.forEach((l,i)=>pon(head,l,mat(colores[i]),.014));pon(head,huecos,flat(INK),0);
  }
  // Nudos: el cráneo repartido en parcelas y, en cada una, un caracol de pelo.
  function nudos(ctx,sitios,r,oro){
    const {head,hair,hooded,covered}=ctx;rapado(ctx,.34,.8);
    if(hooded)return;const m=[],aros=[];
    for(const [az,el] of sitios){
      const base=v3(S(az,covered?el-10*nuca(az):el,1.0));if(covered&&el>0)continue;
      const d=base.clone().normalize(),q=hacia(d),n=26,p=base.clone().addScaledVector(d,.03);
      m.push(bola(r*1.55,base,[1,1,.42],q,14,8),bola(r*.8,p.clone().addScaledVector(d,r*.35),[1,1,1.1],q),mecha(serie(n,(_,t)=>{const a=t*PI*6.2,k=r*(1.08-.72*t);return new V(Math.cos(a)*k,Math.sin(a)*k,r*(.1+1.3*t)).applyQuaternion(q).add(p)}),[r*.4,r*.42,r*.36,r*.3],{pasos:n,lados:6,plano:1,fuera:d.toArray()}));
      if(oro)aros.push(aro(r*1.26,r*.2,p.clone().addScaledVector(d,r*.3),[1,1,1],q));
    }
    pon(head,m,hair,.014);if(oro)pon(head,aros,metal('#f6f6f6','or'),.01);
  }
  const lunares=(fondo,punto,n=6)=>kit.paint((c,s)=>{c.fillStyle=fondo;c.fillRect(0,0,s,s);c.fillStyle=punto;for(let y=0;y<n;y++)for(let x=0;x<n*2;x++){c.beginPath();c.ellipse((x+(y%2)/2+.25)*s/n/2,(y+.5)*s/n,s/n*.13,s/n*.2,0,0,PI*2);c.fill()}},256);

  return {
    // ==================== Hombre
    'raya-lado':{draw({head,hair,covered,hooded,scalp}){
      scalp();if(covered||hooded){pon(head,barrido(1,covered),hair);return}
      const m=[];serie(6,i=>{const z=.8-i*.3,x=-.5;m.push(mecha([D(x,.78,z,1.05),D(-.1,1,z,1.13),D(.45,.88,z,1.13),D(.95,.42,z-.04,1.06),D(1,.02,z-.12,1.04)],[.09,.14,.14,.12,.05],{plano:.42}));m.push(mecha([D(x-.06,.76,z,1.04),D(-.9,.45,z-.05,1.06),D(-1,.02,z-.14,1.04)],[.07,.13,.05],{plano:.35}))});
      m.push(mecha([D(-.42,.62,1,1.05),D(-.1,.74,1,1.15),D(.35,.62,1,1.15),D(.72,.36,.85,1.06)],[.07,.14,.13,.04],{plano:.6}));pon(head,m,hair);
    }},
    'tazon':{draw({head,hair,covered,hooded,scalp}){
      scalp(.34,.76);if(hooded||covered){pon(head,casco(9,()=>covered?13:17,{az0:-56,az1:56,alto:covered?33:42,r:.09,sep:covered?.985:1.07,plano:.35,punta:.95}),hair);return}
      pon(head,[casco(22,()=>13,{r:.115,sep:1.13,punta:1,plano:.6}),bola(.2,[0,.6,0],[1.5,.5,1.5])],hair);
    }},
    'recien-levantado':{draw({head,hair,covered,hooded,scalp,hat}){
      scalp();if(covered||hooded){pon(head,barrido(1,covered),hair);return}
      const alto=['corona','tiara','diadema'].includes(hat)?.3:1; // con corona, el pelo de arriba se aplasta para no taparla
      // Un lado aplastado por la almohada y el otro, de pie y sin orden.
      const m=[],T=[[-.42,.5,.3,-.2,.2,.1],[-.2,.58,.35,-.2,.3,.1],[.1,.6,.3,.06,.36,.08],[.38,.54,.26,.34,.26,.02],[-.24,.62,-.05,.12,.34,-.06],[.14,.62,-.06,.3,.38,-.08],[.52,.42,-.02,.36,.12,.02],[-.05,.58,-.36,-.16,.3,-.18],[.36,.5,-.34,.24,.3,-.2],[.5,.12,-.36,.3,.04,-.12],[-.3,.3,-.52,-.14,.16,-.18],[.12,.2,-.58,.16,.12,-.2]];
      for(const [x,y,z,a,h,c] of T){const u=x>0?.12:-.1,b=y>.45?h*alto:h;m.push(mecha([[x*.75,y*.75,z*.75],[x+a*.3,y+b*.55,z+c*.4],[x+a*.75,y+b*.95,z+c*.8],[x+a+u,y+b*.88,z+c]],[.2,.18,.12,.035],{plano:.62,pasos:9}))}
      for(let i=0;i<4;i++)m.push(mecha([D(-.7,.66,.75-i*.5,1.04),D(-1,.4,.7-i*.5,1.12),D(-1,-.08+.08*(i%2),.62-i*.45,1.1)],[.12,.16,.04],{plano:.45}));
      m.push(tirante([0,.6,-.05],14,{r:.14,az0:-120,az1:120}));for(const [x,l] of [[-.34,-.1],[-.1,.12],[.22,.14]]){const y=.37;m.push(mecha([[x,y+.12,.55],[x+l*.4,y,.655],[x+l*1.2,y-.13,.65]],[.11,.12,.03]))}
      pon(head,m,hair);
    }},
    'patillas':{draw({head,hair,covered,hooded,scalp}){
      scalp();const m=[];for(const s of LADOS)m.push(mecha([D(s*1,.2,.34,1.03),D(s*1,-.12,.46,1.045),D(s*.98,-.36,.74,1.05),D(s*.8,-.5,.94,1.04)],[.05,.085,.13,.1],{plano:.34}));
      if(!covered&&!hooded)serie(7,i=>{const x=-.84+i*.28;m.push(mecha([D(x,.52,1,1.05),D(x*.98,.85,.8,1.2),D(x*.9,1,.1,1.14),D(x*.8,.8,-.8,1.06)],[.09,.16,.15,.06],{plano:.62}))});else m.push(barrido(1,covered));
      pon(head,m,hair);
    }},
    'ola-lado':{draw(ctx){
      const {head,hair,covered,hooded}=ctx;if(hooded)ctx.scalp();else rapado(ctx);if(hooded||covered){pon(head,barrido(1,covered,.12),hair);return}
      const m=[];serie(5,i=>{const z=.72-i*.32,b=i?0:.1;m.push(mecha([D(-.72,.72,z,1.03),D(-.3,1,z,1.2+b*.4),D(.3,1,z+.05,1.26),D(.86,.66,z+.05,1.24),D(1,.2,z,1.22),D(1,.0,z,1.34),D(1,.06,z,1.5)],[.09,.16,.18,.17,.13,.09,.02],{plano:.6,pasos:16}))});
      m.push(mecha([D(-.62,.7,.95,1.04),D(-.2,.8,1,1.24),D(.35,.66,1,1.24),D(.8,.34,.86,1.2),D(1,.02,.74,1.24),D(1,-.02,.66,1.44)],[.08,.16,.17,.13,.09,.02],{plano:.6,pasos:14}));pon(head,m,hair);
    }},
    'coronilla':{draw({head,hair,covered,hooded}){
      const m=[];if(hooded)return;
      serie(15,i=>{const az=66+228*i/14,k=Math.max(0,-Math.cos(az*RAD)),top=covered?2-k*10:20+k*6;m.push(mecha([S(az,top,1.03),S(az,top-14,1.13),S(az,(covered?-22:-16)-k*14,1.13),S(az,-24-k*24,1.04)],[.08,.13,.13,.05],{plano:.75}))});
      for(const s of LADOS)m.push(bola(.15,[s*.66,covered?-.07:.08,-.12],[.75,1,1.1]),bola(.12,[s*.67,-.02,.12],[.7,1.1,.9]));
      if(!covered)for(const [x,l] of [[-.09,-.16],[.02,.05],[.12,.2]])m.push(mecha([[x,.56,.05],[x+l*.3,.74,.06],[x+l,.84,.1],[x+l*1.35,.76,.14]],[.022,.026,.024,.014],{plano:1,pasos:10,lados:6}));
      pon(head,m,hair,.015);
    }},
    'rizos-degradado':{draw(ctx){
      const {head,hair,covered,hooded}=ctx;rapado(ctx);if(hooded)return;const m=covered?[borde()]:[],azar=rand(11);
      for(let i=0;i<5;i++){const x=-.36+i*.18,y=covered?.17:.4,z=covered?.62:.665;m.push(rizo([[x,y+.03,.55],[x*1.08,y-.03,z],[x*1.12,y-(covered?.1:.16)+.03*(i%2),z]],covered?.05:.062,.04,1.8,i))}
      if(!covered){m.push(cubo([0,.5,.03],[.46,.17,.48]));for(const [el,n] of [[38,13],[60,9],[86,3]])for(let i=0;i<n;i++){const az=(i+azar()*.35)/n*360;if(el<40&&Math.cos(az*RAD)>.8)continue;const a=v3(S(az,el,1.02)),b=v3(S(az+16,el-4,1.38));m.push(rizo([a,a.clone().lerp(b,.5),b],.088,.05,1.9,i*2))}}
      pon(head,m,hair,.014);
    }},
    'electrizado':{draw(ctx){electrizado(ctx,true)}},
    'surfista':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();const y=covered?.21:.34,m=[];
      if(!covered&&!hooded)for(const s of LADOS)serie(4,i=>{const z=.7-i*.4;m.push(mecha([D(s*.03,1,z,1.05),D(s*.5,.95,z,1.15),D(s*.95,.5,z,1.13),D(s*1,.05,z-.1,1.1)],[.08,.15,.15,.07],{plano:.5}))});
      for(const s of LADOS)m.push(mecha([...frente(s,covered,y),...(hooded?[]:[[s*.62,-.1,.32],[s*.7,-.3,.26],[s*.76,-.36,.3]])],hooded?[.06,.11,.1,.03]:[.06,.11,.12,.1,.08,.02],{plano:covered?.42:.6,pasos:16}));pon(head,m,hair);
      if(!hooded)cuelga(ctx,0,-.05,-.3)(melena({n:13,az0:72,az1:288,desde:covered?15:56,hasta:(a,i)=>-.5-.1*(i%3)-.1*Math.max(0,-Math.cos(a*RAD)),r:.135,vuelo:.12,onda:.1,vueltas:1.1,punta:.15}));
    }},
    'trenzas-pegadas':{draw(ctx){
      const {head,hair,covered,hooded}=ctx;rapado(ctx,.33,.8);const m=[],k=[];if(hooded)return;
      serie(6,i=>{const u=(i-2.5)/2.5,x=u*.88,fin=-.62-.05*(i%2);
        if(!covered)m.push(trenza([D(x*1.05,.58,1,1.03),D(x*1.02,.95,.62,1.07),D(x,1.05,0,1.07),D(x*.92,.9,-.65,1.07),D(x*.75,.25,-1,1.06),D(x*.6,-.4,-1,1.05)],[.07,.08,.085,.075],25,{w:8}));
        else m.push(trenza([D(x*.8,-.14,-1,1.05),D(x*.6,-.4,-1,1.05)],[.08,.08],6));
        const c=[[u*.4,-.24,-.57],[u*.45,-.42,-.64],[u*.48,fin,-.67]];k.push(c)});pon(head,m,hair,.013);
      const g=cuelga(ctx,0,-.24,-.58);g(k.map(c=>trenza(c,[.08,.065],7,{w:8})),hair,.013);g(k.map(c=>bola(.058,[c[2][0],c[2][1]-.05,c[2][2]])),mat('#ffc93c'),.013);
    }},
    'coleta-guerrero':{draw(ctx){
      const {head,hair,covered,hooded}=ctx;if(hooded)ctx.scalp();else rapado(ctx);if(hooded||covered){pon(head,barrido(1,covered),hair);return}
      const alto=az=>31-10*(1-Math.cos(az*RAD))/2;pon(head,[tirante([0,.62,-.12],20,{r:.13,plano:.3,sep:1.05,base:alto}),mecha([[0,.58,-.12],[0,.78,-.14]],[.13,.1],{plano:1})],hair);
      pon(head,[tubo(.115,.13,.13,[0,.79,-.14],[-.1,0,0])],mat('#ff6548'),.017);
      cuelga(ctx,0,.85,-.15)(serie(9,i=>{const a=i/9*PI*2,x=Math.cos(a),z=Math.sin(a),l=i%2?1:.86;return mecha([[x*.03,.82,-.15+z*.03],[x*.12,1.02,-.17+z*.1],[x*.27*l,1.08,-.22+z*.22],[x*.42*l,.92-.05*(i%3),-.3+z*.34]],[.08,.1,.085,.015],{plano:.75})}).concat(mecha([[0,.82,-.15],[0,1.1,-.17]],[.1,.1],{plano:1})));
    }},
    'afro-cinta':{draw({head,hair,covered,hooded,scalp}){
      scalp();if(hooded||covered){if(!hooded)pon(head,serie(10,i=>bola(.13,S(102+156*i/9,-19,1.05),[1,1,.8])),hair);pon(head,[covered?borde():[],serie(7,i=>bola(.08,kit.onHead(-.36+i*.12,covered?.17:.3,covered?.98:1.04)))],hair);return}
      const m=[bola(.62,[0,.47,-.16],[1.12,.92,1.02],undefined,28,20)],n=46;for(let i=0;i<n;i++){const y=1-1.5*(i+.5)/n,k=Math.sqrt(1-y*y),a=i*2.4;const p=[Math.cos(a)*k*.69,.47+y*.58,-.16+Math.sin(a)*k*.63];if(p[1]<.24+p[2]*.3)continue;m.push(bola(.135,p))}
      m.push(serie(11,i=>bola(.14,S(98+164*i/10,-15,1.05),[1,1,.7])));pon(head,m,hair,.016);
      pon(head,[cinta(27,-2,1.14,.09)],mat('#ff6548'),.014);pon(head,[cinta(27,-2,1.178,.028)],mat('#fffdf7'),0);
    }},
    'rastas-recogidas':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();if(hooded){pon(head,barrido(1,covered),hair);return}
      const m=[];if(!covered)serie(15,i=>{const az=-126+252*i/14,p=v3(S(az,linea(az)+6,1.04)),q=v3([0,.32,-.62]);m.push(mecha(serie(6,(_,t)=>{const c=p.clone().lerp(q,t);return D(c.x/.64,c.y/.585+.75*Math.sin(t*PI),c.z/.6,1.06+.05*Math.sin(t*PI)+.018*(i%2))}),[.07,.085,.08,.085,.07],{plano:.9,pasos:12}))});else m.push(barrido(1,covered));
      const y=covered?-.22:.32,gr=covered?.13:.18;pon(head,[m,mecha([[0,y,-.56],[0,y+.02,-.76]],[gr,gr*.89],{plano:1})],hair,.015);
      pon(head,[tubo(gr,gr,.1,[0,y+.01,-.72],[PI/2,0,0])],mat('#2f7d55'),.015);
      const g=cuelga(ctx,0,y,-.76),c=serie(10,i=>{const u=i/9*2-1,l=[.02,-.12,.06,-.06][i%4];return covered?[[u*.08,y+.02,-.76],[u*.26,y+.03,-.86-.04*(i%2)],[u*.42,y-.14,-.87],[u*.46,-.66+l,-.79]]:[[u*.08,y+.02,-.76],[u*.42,y+.24-.2*Math.abs(u),-.88-.05*(i%2)],[u*.74,y-.2,-.82],[u*.78,-.55+l,-.74]]});g(c.map(p=>mecha(p,[.07,.075,.07,.075,.045],{plano:1,pasos:14})),hair,.014);g(c.filter((_,i)=>i%3===0).map(p=>goma(.075,[p[3][0]*.995,p[3][1]+.14,p[3][2]-.015],[0,1,.05],.022)),metal('#f6f6f6','or'),.009);
    }},
    'nudos':{draw(ctx){nudos(ctx,[[0,44],[46,40],[-46,40],[92,34],[-92,34],[0,84],[138,34],[-138,34],[180,30],[110,-6],[-110,-6],[155,-10],[-155,-10]],.135,false)}},
    'medio-rapado':{draw(ctx){
      const {head,hair,covered,hooded}=ctx;if(hooded)ctx.scalp();else rapado(ctx);if(hooded){pon(head,barrido(1,covered),hair);return}
      const m=[];if(!covered)serie(9,i=>{const z=.7-i*.29;m.push(mecha([D(-.42,.86,z,1.04),D(.05,1,z,1.16),D(.6,.86,z,1.17),D(1,.4,z,1.13),D(1,-.1,z*.9,1.11)],[.09,.15,.15,.14,.08],{plano:.5}))}),m.push(mecha([D(-.42,.7,1,1.04),D(.1,.72,1,1.18),D(.62,.42,1,1.16),D(.96,-.05,.75,1.14)],[.08,.13,.14,.08],{plano:.55}));else m.push(barrido(1,covered));
      // El lado rapado lleva dos rayas afeitadas.
      if(!covered)pon(head,[0,1].map(i=>mecha([D(-.98,.28-i*.2,.42,1.034),D(-1,.24-i*.2,.05,1.036),D(-1,.34-i*.2,-.4,1.034)],[.018,.022,.016],{plano:.3})),mat(ctx.skinHex),0);
      pon(head,m,hair);cuelga(ctx,.6,0,-.1)(serie(8,i=>{const az=58+i*17,[x,,z]=S(az,0,1.13);return mecha([S(az,covered?15-20*nuca(az):24,covered?.93:1.08),[x,covered?-.05-.13*nuca(az):-.05,z],[x*1.03,-.3,z*1.03],[x*(.98-i*.02),-.52+.02*i-.04*(i%2),z*1.05]],[.1,.13,.13,.05],{plano:.6})}));
    }},
    'tupe-rulo':{draw({head,hair,covered,hooded,scalp}){
      scalp();if(covered||hooded){pon(head,barrido(1,covered),hair);return}
      const m=[];for(const s of LADOS)serie(3,i=>m.push(mecha([D(s*1,.4-i*.2,.5-i*.22,1.03),D(s*1,.36-i*.24,0-i*.1,1.07),D(s*.8,.3-i*.3,-.8,1.08),D(s*.06,.2-i*.3,-1,1.09)],[.05,.13,.14,.07],{plano:.32})));
      serie(5,i=>{const x=-.6+i*.3;m.push(mecha([D(x,1,.55,1.02),D(x,1,0,1.12),D(x*.9,.8,-.8,1.1),D(x*.5,.2,-1,1.07)],[.13,.15,.14,.06],{plano:.5}))});
      const y=.64,z=.44,R=.235;m.push(serie(5,i=>{const x=-.36+i*.18;return aro(R*.72,.105,[x,y-.02*Math.abs(i-2),z],[1,1,1],[0,PI/2,0])}));
      for(const s of LADOS)m.push(mecha(serie(18,(_,t)=>{const a=t*PI*3.2,k=R*(.86-.7*t);return [s*(.42+.05*t),y-.03+Math.sin(a)*k,z+Math.cos(a)*k]}),[.05,.055,.045,.04],{pasos:22,lados:6,plano:.9,fuera:[1,0,0]}));pon(head,m,hair);
    }},
    'panuelo-atado':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();const m=[barrido(1,covered)];if(hooded||covered){pon(head,m,hair);if(hooded)return}
      else pon(head,serie(5,i=>{const x=-.36+i*.17;return mecha([[x,.36,.55],[x+.05,.28,.66],[x+.12,.17,.66]],[.08,.09,.015])}),hair);
      cuelga(ctx,0,-.1,-.45)(melena({n:9,az0:104,az1:256,desde:covered?15:4,hasta:(a,i)=>-.44-.09*(i%2),r:.13,vuelo:.06,sep:1.03,punta:.2}));
      if(covered)return;
      const tela=mat(null,lunares('#23395b','#fffdf7')),liso=mat('#23395b'),copa=add(head,blob(new THREE.SphereGeometry(1,44,18,0,PI*2,0,PI*.5),HEAD.n),tela,[0,.12,-.03],[HEAD.a*1.13,HEAD.b*.99,HEAD.c*1.13],[-.32,0,0],.02);copa.material.side=THREE.DoubleSide;
      pon(head,[cubo([0,-.02,-.78],[.1,.09,.08])],liso);cuelga(ctx,0,-.02,-.78)([mecha([[0,-.02,-.8],[-.14,-.12,-.86],[-.22,-.34,-.84]],[.05,.1,.12],{plano:.3,fuera:[0,0,-1]}),mecha([[0,-.02,-.8],[.13,-.16,-.87],[.17,-.42,-.86]],[.05,.1,.12],{plano:.3,fuera:[0,0,-1]})],liso);
    }},
    'espiga-raiz':{draw(ctx){
      const {head,hair,covered,hooded}=ctx;if(hooded)ctx.scalp();else rapado(ctx);if(hooded){pon(head,barrido(1,covered),hair);return}
      if(!covered){const m=[];for(const s of LADOS)serie(6,i=>{const a=(24+i*22)*RAD;m.push(mecha([D(s*.72,Math.sin(a)*.86,Math.cos(a),1.03),D(s*.45,Math.sin(a+.12),Math.cos(a+.12),1.1),D(s*.12,Math.sin(a+.25),Math.cos(a+.25),1.14)],[.1,.14,.08],{plano:.45,pasos:6}))});m.push(trenza([D(0,.52,1,1.08),D(0,.95,.8,1.24),D(0,1,.2,1.3),D(0,1,-.45,1.27),D(0,.45,-1,1.22),D(0,-.1,-1,1.25)],[.15,.23,.24,.2],19,{grueso:.8}));pon(head,m,hair)}else pon(head,barrido(1,covered),hair);
      const g=cuelga(ctx,0,-.06,-.74);g(trenza([[0,covered?-.24:-.02,-.74],[0,covered?-.5:-.4,-.78],[0,-.85,-.78]],[.2,.17,.12],11,{fuera:[0,0,-1],grueso:.8}));g([goma(.085,[0,-.93,-.78],[0,1,0],.035)],mat('#ff6548'),.014);g([mecha([[0,-.95,-.78],[0,-1.06,-.79],[0,-1.17,-.77]],[.07,.11,.02],{plano:.8})]);
    }},
    'rulos':{draw(ctx){rulos(ctx,['#3fa9f5','#ffc93c','#ff6548'])}},
    'palmera-rastas':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();if(hooded||covered){pon(head,barrido(1,covered),hair);if(!hooded)cuelga(ctx,0,0,-.5)(serie(9,i=>{const az=100+160*i/8,[x,,z]=S(az,0,1.08);return mecha([[x*.9,.03-.13*nuca(az),z*.9],[x,-.2-.04*nuca(az),z],[x*1.02,-.5-.06*(i%3),z*1.04]],[.07,.075,.04],{plano:1})}),hair,.014);return}
      const m=[];serie(18,i=>{const az=i*20,p=v3(S(az,linea(az)+5,1.04)),q=v3([0,.62,-.08]);m.push(mecha(serie(5,(_,t)=>{const c=p.clone().lerp(q,t);return D(c.x/.64,c.y/.585+.4*Math.sin(t*PI),c.z/.6,1.06+.02*(i%2))}),[.07,.085,.08,.06],{plano:.9,pasos:9}))});
      m.push(mecha([[0,.55,-.08],[0,.84,-.1]],[.18,.15],{plano:1}));pon(head,m,hair,.014);
      pon(head,[.68,.765,.85].map(y=>aro(.165-(y-.68)*.1,.045,[0,y,-.09],[1,1,1],[PI/2,0,0])),metal('#f6f6f6','or'),.012);
      const g=cuelga(ctx,0,.86,-.1),c=serie(15,i=>{const a=i*2.4,x=Math.sin(a),z=Math.cos(a),f=z>.35?.6:1,l=i%3;return [[x*.05,.84,-.1+z*.05],[x*.24,1.09-.03*l,-.1+z*.2],[x*.6,.96-.05*l,-.1+z*.48*f],[x*.84*f,.6-.09*l+(z>.35?.32:0),-.1+z*.66*f]]});
      g(c.map(p=>mecha(p,[.065,.075,.075,.07,.045],{plano:1,pasos:14})),hair,.014);g(c.filter((_,i)=>i%2===0).map(p=>{const d=v3(p[3]).sub(v3(p[2])).normalize();return goma(.072,v3(p[3]).addScaledVector(d,-.1),d.toArray(),.026)}),metal('#f6f6f6','or'),.01);
    }},

    // ==================== Mujer
    'monos-bajos':{draw({head,hair,covered,hooded,scalp}){
      scalp();if(hooded){pon(head,cortina(),hair);return}
      const m=[];for(const s of LADOS){if(!covered)serie(7,i=>{const z=.78-i*.31;m.push(mecha([D(s*.02,1-(i?0:.36),i?z:1,1.05),D(s*.55,.92-(i?0:.42),i?z:1,1.11),D(s*1,.3,i?z*.9:.62,1.09),D(s*.96,-.3,-.35,1.05)],[.08,.14,.14,.07],{plano:.42}))});m.push(mono(.22,[s*.6,-.42,-.32],[s*.75,0,.65]))}
      if(covered)m.push(cortina(true));pon(head,m,hair);pon(head,LADOS.map(s=>goma(.13,[s*.53,-.33,-.3],[s*.5,-.6,0],.045)),mat('#ff9dbd'),.014);
    }},
    'coleta-lado':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();if(hooded){pon(head,barrido(1,covered),hair);return}
      const y=covered?-.06:.2,m=[barrido(1,covered)];if(!covered)m.push(tirante([.62,.2,-.12],18,{r:.14}));pon(head,m,hair);
      pon(head,[goma(.105,[.72,y,-.12],[1,.25,0],.065)],mat('#22c7c0'),.017);
      cuelga(ctx,.74,y,-.12)(serie(6,i=>{const a=i/6*PI*2,x=Math.cos(a)*.1,z=Math.sin(a)*.12;return mecha([[.7,y,-.12],[.79+x*.5,y+.03,-.08+z],[.82+x*.9,y-.3,-.02+z*1.3],[.76+x,-.52-.05*(i%2),.08+z],[.67+x*.4,-.74-.05*(i%3),.14+z*.4]],[.08,.12,.13,.11,.02],{plano:.8,pasos:14})}));
    }},
    'horquillas':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();if(hooded){pon(head,barrido(-1,covered),hair);return}
      const m=[];if(!covered){serie(7,i=>{const z=.75-i*.31;m.push(mecha([D(.45,.86,z,1.05),D(-.1,1,z,1.14),D(-.7,.72,z,1.14),D(-1,.1,z*.85,1.1)],[.08,.15,.15,.08],{plano:.5}),mecha([D(.45,.86,z,1.05),D(.9,.55,z,1.1),D(1,.05,z*.85,1.09)],[.08,.14,.08],{plano:.45}))});m.push(mecha([D(.42,.64,1,1.05),D(-.08,.72,1,1.16),D(-.6,.44,1,1.14),D(-.95,.02,.68,1.11)],[.08,.13,.13,.05]),mecha([D(.45,.64,1,1.05),D(.78,.48,.95,1.12),D(1,.16,.72,1.12),D(1,-.2,.5,1.1)],[.08,.15,.14,.07],{plano:.5}))}else m.push(barrido(-1,covered));
      m.push(melena({n:13,az0:70,az1:290,desde:covered?15:30,hasta:()=>-.42,r:.135,vuelo:-.02,punta:.75}));pon(head,m,hair);
      const c=i=>{const y=covered?-.12-i*.13:.42-i*.18,[a,b]=covered?[.62,.1]:[.98,.42],d=v3(D(.8+i*.05,y+.03,a-i*.1,1.21)),e=v3(D(1.02,y+.03,b-i*.12,1.2));return mecha([d,d.clone().lerp(e,.5).multiplyScalar(1.05),e],[.045,.055,.045],{plano:.6,pasos:5})};
      ['#ff6548','#ffc93c','#22c7c0'].forEach((color,i)=>pon(head,[c(i)],mat(color),.017));
    }},
    'ondas-hombro':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();const m=[],y=covered?.21:.33;
      if(!covered&&!hooded)serie(6,i=>{const z=.7-i*.34;for(const s of LADOS)m.push(mecha([D(.3,.98,z,1.05),D(.3+s*.35,.95,z,1.15),D(s*(s>0?1:.92),.5,z,1.13),D(s*1,.05,z*.9,1.09)],[.08,.15,.15,.08],{plano:.5}))});
      const q=(x,yy,s=1.1)=>kit.onHead(x,yy,s);m.push(mecha([...(covered?[q(.2,.3,1),q(-.1,.27,1.03),q(-.4,.17,1.06)]:[q(.2,y+.04,1.05),q(-.1,y+.03),q(-.4,y-.08)]),[-.6,.0,.36],[-.66,-.16,.34]],[.06,covered?.09:.12,.12,.1,.05],{plano:covered?.42:.55,pasos:14}),mecha([q(.2,covered?.3:y+.04,covered?1:1.05),q(.4,covered?.2:y-.03,covered?1.04:1.1),[.6,.05,.38],[.67,-.12,.34]],[.06,.11,.1,.05]));pon(head,m,hair);
      if(!hooded)cuelga(ctx,0,-.05,-.3)(melena({n:14,az0:62,az1:298,desde:covered?15:50,hasta:(a,i)=>-.66-.05*(i%2),r:.15,vuelo:.2,onda:.1,vueltas:1.3,punta:.3,pasos:20}));
    }},
    'flequillo-abierto':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();const m=[],y=covered?.21:.35,q=(x,yy,s=1.1)=>kit.onHead(x,yy,s);
      if(!covered&&!hooded)serie(5,i=>{const z=.7-i*.36;for(const s of LADOS)m.push(mecha([D(s*.02,1,z,1.05),D(s*.45,1,z,1.14),D(s*.95,.55,z,1.12),D(s*1,.05,z*.9,1.09)],[.08,.15,.15,.09],{plano:.45}))});
      for(const s of LADOS)m.push(mecha([...(covered?frente(s,true):[q(s*.01,y+.05,1.04),q(s*.17,y+.01),q(s*.36,y-.12)]),...(hooded?[q(s*.5,y-.28,1.07)]:[q(s*.5,y-.32,1.12),[s*.64,-.18,.42],[s*.74,-.24,.4]])],hooded?[.06,.11,.1,.03]:[.06,covered?.09:.12,.13,.11,.08,.015],{plano:covered?.42:.55,pasos:18}));pon(head,m,hair);
      if(!hooded)cuelga(ctx,0,-.05,-.3)(melena({n:14,az0:66,az1:294,desde:covered?15:50,hasta:a=>-.78-.22*Math.max(0,-Math.cos(a*RAD)),r:.145,vuelo:.0,punta:.7}));
    }},
    'pixie-alborotado':{draw({head,hair,covered,hooded,scalp}){
      scalp();const m=[];for(const s of LADOS)m.push(mecha([D(s*1,.2,.4,1.05),D(s*1,-.12,.42,1.08),D(s*.96,-.34,.55,1.06)],[.07,.08,.012]));if(hooded||covered){m.push(barrido(-1,covered));pon(head,m,hair);return}
      serie(5,i=>{const x=.55-i*.27;m.push(mecha([D(x+.1,.9,.55,1.06),D(x-.1,.82,1,1.24),D(x-.32,.5,1,1.17),D(x-.42,.3,1,1.13)],[.1,.15,.12,.015],{plano:.6}))});
      for(const [el,n,l] of [[8,12,.13],[34,12,.19],[60,9,.26],[82,4,.28]])serie(n,i=>{const az=(i+(el%4)/6)/n*360;if(el<50&&Math.cos(az*RAD)>.6)return;m.push(mecha([S(az,el+16,1.02),S(az-8,el+4,1.12+l*.35),S(az-24,el-8,1.1+l)],[.12,.14,.015],{plano:.6,pasos:7}))});pon(head,m,hair);
    }},
    'coleta-burbuja':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();if(hooded){pon(head,barrido(1,covered),hair);return}
      if(!covered)pon(head,[barrido(1),tirante([.12,.6,-.3],18,{r:.14})],hair);else pon(head,barrido(1,covered),hair);
      const c=new THREE.CatmullRomCurve3((covered?[[.3,-.24,-.58],[.58,-.27,-.64],[.82,-.48,-.52],[.8,-.98,-.36]]:[[.14,.6,-.32],[.34,.9,-.4],[.7,.74,-.36],[.83,.2,-.24],[.76,-.48,-.12]]).map(v3)),n=covered?4:5,b=[],g=[],L=serie(n+1,(_,t)=>c.getPointAt(t));
      for(let i=0;i<n;i++){const p=c.getPointAt((i+.5)/n),d=L[i+1].clone().sub(L[i]),l=d.length();b.push(bola(1,p,[.175-i*.012,l*.5,.165-i*.012],hacia(d,[0,1,0]),14,10));g.push(goma(.075,L[i],c.getTangentAt(i/n).toArray(),.045))}
      const f=L[n],w=c.getTangentAt(1);g.push(goma(.06,f,w.toArray(),.04));b.push(mecha([f,f.clone().addScaledVector(w,.12),f.clone().addScaledVector(w,.26)],[.06,.1,.015],{plano:.8}));
      const pone=cuelga(ctx,...L[0].toArray());pone(b);pone(g.filter((_,i)=>i%2===0),mat('#ff6548'),.014);pone(g.filter((_,i)=>i%2),mat('#ffc93c'),.014);
    }},
    'electrizada':{draw(ctx){electrizado(ctx,false)}},
    'corte-lobo':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();const m=[],b=covered||hooded,y=covered?.23:hooded?.36:.42;
      serie(7,i=>{const x=-.42+i*.14,s=x<0?-1:1;m.push(mecha([kit.onHead(x*.8,y+(b?0:.06),1.04),kit.onHead(x,y-.05,b?1.07:1.14),kit.onHead(x*1.12+(i%2?.05:-.03),y-(b?.1:.22)-(Math.abs(x)>.35?.08:i%2*.05),1.09)],[.08,.12-.03*(i%2),.012]))});
      if(!b)for(const [el,n,l] of [[66,9,.12],[36,12,.16],[10,11,.2]])serie(n,i=>{const az=el>60?i/n*360:58+244*i/(n-1);m.push(mecha([S(az,el+22,1.04),S(az+4,el+4,1.18),S(az+(i%2?14:-6),el-15-6*(i%3),1.12+l)],[.1,.15+.03*(i%2),.02],{plano:.55,pasos:8}))});
      if(!hooded)for(const s of LADOS)m.push(mecha([D(s*1,.24,.5,1.05),D(s*1,-.12,.55,1.12),D(s*.96,-.5,.62,1.16),[s*.6,-.42,.42]],[.08,.11,.09,.012]));pon(head,m,hair);
      if(!hooded)cuelga(ctx,0,-.05,-.3)(melena({n:12,az0:78,az1:282,desde:covered?15:30,hasta:(a,i)=>-.68-.13*(i%2),r:.125,vuelo:.1,onda:.05,punta:.1,sep:1.05}));
    }},
    'pina-rizos':{draw({head,hair,covered,hooded,scalp}){
      scalp();if(hooded){pon(head,barrido(1),hair);return}
      if(covered){pon(head,[borde(),serie(5,i=>rizo([[.2,.55],[.16,.63],[.1,.64]].map(([y,z],k)=>[(-.36+i*.18)*(1+k*.05),y,z]),.05,.036,1.5,i))],hair,.013);return}
      const m=[tirante([0,.6,-.02],18,{r:.13}),cubo([0,.66,-.05],[.34,.16,.32])],azar=rand(5);
      for(const [el,n,l] of [[4,9,.38],[32,8,.36],[66,5,.28]])serie(n,i=>{const a=(i+azar()*.4)/n*PI*2,e=el*RAD,d=[Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e)],p=[d[0]*.14,.64+d[1]*.12,-.05+d[2]*.14],q=[p[0]+d[0]*l*.8,p[1]+d[1]*l+.05,p[2]+d[2]*l*.75],w=[p[0]+d[0]*l*1.12,q[1]-(el<30?.2:.05),p[2]+d[2]*l*1.02];m.push(rizo([p,q,w],.082,.048,2.6,i*1.7))});
      pon(head,m,hair,.013);pon(head,[mecha(serie(17,(_,t)=>[Math.sin(t*PI*2)*.37,.655,-.04+Math.cos(t*PI*2)*.35]),[.07,.07],{pasos:30,plano:.7})],mat('#9a7df0'),.015);
    }},
    'mono-palillos':{draw({head,hair,covered,hooded,scalp}){
      scalp();const m=[];for(const s of LADOS)m.push(mecha([D(s*.92,.3,.7,1.05),[s*.59,-.02,.42],[s*.6,-.24,.4],[s*.56,-.38,.42]],[.05,.06,.045,.01]));
      if(hooded||covered){m.push(barrido(1,covered));if(!hooded)m.push(mono(.2,[0,-.18,-.7],[0,.1,-1]));pon(head,m,hair);return}
      m.push(barrido(-1),tirante([0,.52,-.36],18,{r:.14}),mono(.29,[0,.7,-.42],[0,.45,-1]));pon(head,m,hair);
      const palo=[],bolas=[],anillo=[];for(const s of LADOS){const a=v3([s*-.42,.46,-.5]),b=v3([s*.52,1.06,-.44]),d=b.clone().sub(a);palo.push(mecha([a,a.clone().lerp(b,.5),b],[.022,.034,.04],{plano:1,pasos:4,fuera:[0,0,1]}));bolas.push(bola(.072,b));anillo.push(goma(.045,b.clone().addScaledVector(d,-.1),d.toArray(),.02))}
      pon(head,palo,mat('#8a5a33'),.014);pon(head,bolas,mat('#e5383b'),.014);pon(head,anillo,metal('#f6f6f6','or'),.009);
    }},
    'recogido-pinza':{draw({head,hair,covered,hooded,scalp}){
      scalp();const m=[];for(const s of LADOS)m.push(mecha([...(covered?frente(s,true):[kit.onHead(s*.03,.38,1.05),kit.onHead(s*.3,.32,1.12),kit.onHead(s*.5,.04,1.12)]),[s*.6,-.24,.4],[s*.55,-.36,.45]],[.05,covered?.08:.1,.09,.06,.012],{plano:covered?.42:.55,pasos:14}));
      if(hooded||covered){pon(head,m,hair);return}
      m.push(tirante([0,.4,-.6],18,{r:.14}),mecha([[0,-.26,-.6],[.03,.1,-.72],[0,.45,-.7],[0,.62,-.58]],[.1,.2,.2,.14],{plano:.8}));
      serie(8,i=>{const u=i/7*2-1;m.push(mecha([[u*.08,.52,-.6],[u*.24,.8,-.52],[u*.46,1-.12*Math.abs(u)+.05*(i%2),-.38],[u*.62,.98-.24*Math.abs(u)+.06*(i%2),-.24]],[.09,.12,.09,.012],{plano:.65}))});pon(head,m,hair);
      const c=[];for(const s of LADOS){c.push(mecha([[s*.05,.6,-.84],[s*.2,.54,-.86],[s*.27,.3,-.84],[s*.24,.02,-.8]],[.06,.09,.09,.06],{plano:.55,fuera:[s,0,-.6]}));serie(4,i=>c.push(mecha([[s*.24,.44-i*.13,-.85],[s*.13,.42-i*.13,-.93],[s*.03,.4-i*.13,-.93]],[.045,.04,.015],{plano:.9,pasos:5,lados:6})))}
      pon(head,[c,tubo(.05,.05,.2,[0,.6,-.86],[0,0,PI/2])],mat('#22c7c0'),.015);
    }},
    'pompones-afro':{draw({head,hair,covered,hooded,scalp}){
      scalp();if(hooded){pon(head,serie(7,i=>bola(.08,kit.onHead(-.33+i*.11,.3,1.04))),hair);return}
      const m=[],g=[];for(const s of LADOS){const c=covered?[s*.74,-.3,-.24]:[s*.6,.62,-.14],R=covered?.24:.37;if(!covered)m.push(serie(8,i=>{const a=(20+i*26)*RAD;return mecha([D(s*.05,Math.sin(a),Math.cos(a),1.05),D(s*.5,Math.sin(a)*.95+.1,Math.cos(a)*.9-.05,1.09),D(s*.72,.72,-.18,1.06)],[.11,.14,.07],{plano:.4,pasos:7})}));m.push(bola(R*.9,c,undefined,undefined,20,14));
        for(let i=0;i<28;i++){const y=1-2*(i+.5)/28,k=Math.sqrt(1-y*y),a=i*2.4;m.push(bola(R*.3,[c[0]+Math.cos(a)*k*R*.86,c[1]+y*R*.86,c[2]+Math.sin(a)*k*R*.86],undefined,undefined,10,7))}g.push(goma(covered?.13:.17,covered?[s*.62,-.18,-.2]:[s*.44,.5,-.12],covered?[s,-.8,0]:[s*.75,.7,0],.05))}
      if(covered)m.push(borde(),serie(7,i=>bola(.08,kit.onHead(-.36+i*.12,.17,.98))));else for(const s of LADOS)m.push(rizo([[s*.36,.36,.55],[s*.44,.24,.6],[s*.5,.08,.55]],.045,.032,2));
      pon(head,m,hair,.014);pon(head,g,mat('#ffc93c'),.014);
    }},
    'nudos-oro':{draw(ctx){
      nudos(ctx,[[24,42],[-24,42],[70,38],[-70,38],[40,76],[-40,76],[112,36],[-112,36],[155,40],[-155,40],[125,-4],[-125,-4],[180,-2]],.135,true);
      if(ctx.hooded)return;const c=LADOS.map(s=>[[s*.6,.12,.36],[s*.66,-.1,.36],[s*.65,-.48,.38]]);pon(ctx.head,c.map(p=>trenza(p,[.06,.055],10)),ctx.hair,.012);pon(ctx.head,c.map(p=>goma(.055,[p[2][0],p[2][1]+.02,p[2][2]],[0,1,0],.024)),metal('#f6f6f6','or'),.009);
    }},
    'bob-asimetrico':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();if(hooded){pon(head,barrido(1,covered),hair);return}
      const m=[],fin=a=>{const x=Math.sin(a*RAD);return -.42-.3*x-.1*Math.max(0,Math.cos(a*RAD))*x};if(!covered){serie(7,i=>{const z=.72-i*.3;m.push(mecha([D(-.5,.86,z,1.05),D(.05,1,z,1.14),D(.65,.8,z,1.15),D(1,.25,z*.9,1.12)],[.08,.15,.15,.1],{plano:.45}),mecha([D(-.5,.86,z,1.05),D(-.92,.5,z,1.09),D(-1,.05,z*.9,1.09)],[.08,.14,.09],{plano:.42}))});m.push(mecha([D(-.45,.68,1,1.05),D(.05,.74,1,1.17),D(.55,.42,1,1.17),D(.9,.02,.82,1.15),D(1,-.4,.7,1.14)],[.08,.14,.14,.12,.08]))}else m.push(barrido(1,covered));
      pon(head,m,hair);cuelga(ctx,.2,-.05,-.2)(melena({n:15,az0:55,az1:290,desde:covered?15:30,hasta:fin,r:.135,vuelo:.0,punta:.8}));
    }},
    'ondas-agua':{draw({head,hair,covered,hooded,scalp}){
      scalp();if(hooded){pon(head,barrido(1,covered),hair);return}
      // Ondas marcadas con los dedos: crestas que dan la vuelta a la cabeza subiendo y bajando a la vez.
      const m=covered?[]:[bola(.2,[0,.58,0],[1.6,.5,1.5])],cresta=(el,az0,az1,r,baja=0)=>mecha(serie(41,(_,t)=>{const az=az0+(az1-az0)*t;return S(az,el-baja*nuca(az)+7*Math.sin(az*RAD*6+.6),1.1)}),[r*.55,r,r,r,r,r,r,r*.55],{plano:.62,pasos:56});
      if(!covered)m.push(cresta(66,-20,340,.15),cresta(46,-26,334,.15),mecha([kit.onHead(-.24,.42,1.05),kit.onHead(.0,.36,1.12),kit.onHead(.24,.38,1.12),kit.onHead(.44,.24,1.13),[.64,.1,.36]],[.07,.13,.12,.12,.09],{pasos:16}),mecha([kit.onHead(-.24,.42,1.05),kit.onHead(-.42,.3,1.12),[-.64,.12,.36]],[.07,.12,.09]),cresta(26,52,308,.14));else m.push(barrido(1,covered));
      if(covered)m.push(cresta(-4,64,296,.14,18),cresta(-21,66,294,.13,12),cresta(-34,68,292,.12,6));else m.push(cresta(6,62,298,.135),cresta(-14,64,296,.135),cresta(-32,68,292,.12));
      for(const s of LADOS)m.push(mecha([[s*.64,.0,.33],[s*.65,-.2,.39],[s*.57,-.31,.47],[s*.48,-.27,.52],[s*.49,-.2,.53]],[.1,.1,.075,.05,.025],{pasos:16}));pon(head,m,hair);
      if(!covered){const p=v3(D(.8,.5,.86,1.3)),q=hacia([.62,.35,.7]),en=(x,y)=>new V(x,y,.02).applyQuaternion(q).add(p);pon(head,[situa(new THREE.TorusGeometry(.085,.032,8,24),p,[1.35,1,1],q),bola(.04,en(-.17,0)),bola(.04,en(.17,0))],metal('#f6f6f6','or'),.013);pon(head,[bola(.075,p,[1.3,1,.7],q)],mat('#e5383b'),0)}
    }},
    'panuelo-lunares':{draw({head,hair,covered,hooded,scalp}){
      scalp();if(hooded||covered){pon(head,barrido(-1,covered),hair);return}
      const m=[tirante([0,.5,-.5],16,{r:.14,az0:70,az1:290}),mono(.24,[0,.34,-.72],[0,.2,-1])];
      // Los rulos del flequillo, por delante del pañuelo.
      for(const [x,y,r] of [[-.2,.43,.135],[.1,.46,.15],[.36,.36,.11]])m.push(mecha(serie(18,(_,t)=>{const a=-.6+t*PI*3.4,k=r*(1-.78*t);return [x+Math.cos(a)*k,y+Math.sin(a)*k,.66+.05*t]}),[r*.42,r*.42,r*.36,r*.3],{pasos:22,lados:6,plano:1.1,fuera:[0,0,1]}),bola(r*.8,[x,y,.6],[1,1,.6]));pon(head,m,hair,.015);
      const rojo='#e5383b',tela=mat(null,kit.paint((c,s)=>{c.fillStyle=rojo;c.fillRect(0,0,s,s);c.fillStyle='#fffdf7';for(let i=0;i<14;i++)for(let j=0;j<2;j++){c.beginPath();c.ellipse((i+.25+j/2)*s/14,s*(.3+j*.4),s*.014,s*.085,0,0,PI*2);c.fill()}},256));
      // Banda pintada alrededor de la cabeza: sube por delante y se esconde bajo el moño.
      const n=64,pos=[],uv=[],ix=[];for(let i=0;i<=n;i++){const az=i/n*360,e=50-58*((1-Math.cos(az*RAD))/2);for(let j=0;j<=4;j++){const p=S(az,e+(j-2)*7.5,1.17+.035*Math.sin(j/4*PI));pos.push(...p);uv.push(i/n,j/4)}}
      for(let i=0;i<n;i++)for(let j=0;j<4;j++){const a=i*5+j;ix.push(a,a+5,a+1,a+1,a+5,a+6)}const b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));b.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));b.setIndex(ix);b.computeVertexNormals();tela.side=THREE.DoubleSide;add(head,b,tela,[],[],[],.022);
      const y=.7,z=.42;pon(head,[cubo([0,y,z],[.09,.085,.085]),...LADOS.map(s=>mecha([[s*.04,y,z],[s*.19,y+.13,z],[s*.3,y+.3,z-.03]],[.05,.115,.02],{plano:.4,fuera:[0,0,1]}))],mat(rojo),.017);
    }},
    'trenza-corona':{draw({head,hair,covered,hooded,scalp}){
      scalp();const m=[];for(const s of LADOS)m.push(mecha([D(s*.9,.34,.75,1.04),[s*.6,.02,.4],[s*.63,-.2,.38],[s*.57,-.36,.42]],[.05,.065,.05,.01]));if(hooded||covered){m.push(barrido(1,covered));pon(head,m,hair);return}
      m.push(tirante([0,.62,-.05],18,{r:.14}));const c=serie(25,(_,t)=>{const a=t*360+180;return S(a,41-24*(1-Math.cos(a*RAD))/2,1.2)});m.push(trenza(c,[.17,.17],34,{grueso:.85}));pon(head,m,hair);
      const F=[[-62,'#ff9dbd',.13],[-38,'#fffdf7',.1],[-16,'#ff6548',.12],[34,'#fffdf7',.1],[56,'#ff9dbd',.13],[104,'#ff6548',.12],[160,'#fffdf7',.12],[215,'#ff9dbd',.13]],por={},cen=[],hoja=[];
      for(const [az,col,r] of F){const e=41-24*(1-Math.cos(az*RAD))/2,p=v3(S(az,e+3,1.44)),f=flor(p,r,p.clone().normalize());(por[col]||=[]).push(f.petalos);cen.push(f.centro);const q=v3(S(az+11,e+7,1.4));hoja.push(bola(.07,q,[.6,1.1,.35],hacia(q.clone().normalize()),8,6))}
      pon(head,hoja,mat('#2f7d55'),.011);for(const col in por)pon(head,por[col],mat(col),.011);pon(head,cen,mat('#ffc93c'),0);
    }},
    'rulos-rosas':{draw(ctx){rulos(ctx,['#ff7aa8','#22c7c0','#cdbcff'],LADOS.map(s=>mecha([D(s*1,.1,.55,1.05),[s*.63,-.14,.34],[s*.58,-.28,.42],[s*.5,-.24,.48]],[.06,.07,.05,.02])))}},
    'espiga-cintas':{draw(ctx){
      const {head,hair,covered,hooded,scalp}=ctx;scalp();if(hooded){pon(head,barrido(1,covered),hair);return}
      const m=[];if(!covered)m.push(tirante([.58,.1,-.3],18,{r:.14}),trenza([D(-1,.3,.45,1.08),D(-.8,.7,.8,1.14),D(-.2,.86,1,1.18),D(.4,.72,1,1.18),D(.9,.4,.75,1.15),D(1,.02,.3,1.12)],[.1,.15,.17,.17],17,{grueso:.8}));else m.push(barrido(1,covered));pon(head,m,hair);
      const c=[[.68,covered?-.14:.02,.12],[.8,-.34,.2],[.78,-.7,.34],[.66,-1.12,.42]],g=cuelga(ctx,.68,.02,.1);g(trenza(c,[.17,.21,.19,.13],17,{fuera:[.35,0,1],grueso:.8}));g([mecha([[.66,-1.12,.42],[.65,-1.26,.43],[.62,-1.4,.42]],[.07,.13,.015],{plano:.8})]);
      // Dos cintas que cruzan la trenza y acaban en lazo.
      const curva=new THREE.CatmullRomCurve3(c.map(v3)),cruza=f=>mecha(serie(24,(_,t)=>{const p=curva.getPointAt(t*.97),a=t*PI*5+f;return [p.x+Math.cos(a)*(.2-.05*t),p.y,p.z+Math.sin(a)*(.17-.04*t)+.02]}),[.034,.034],{pasos:44,lados:6,plano:.5});
      g([cruza(0)],mat('#ff6548'),.01);g([cruza(PI)],mat('#22c7c0'),.01);
      const [x,y,z]=[.67,-1.14,.52];g([LADOS.map(s=>[mecha([[x,y,z],[x+s*.13,y+.08,z+.02],[x+s*.2,y,z],[x+s*.1,y-.05,z+.02],[x,y,z]],[.04,.06,.065,.055,.04],{plano:.6,fuera:[0,0,1]}),mecha([[x,y,z],[x+s*.08,y-.15,z],[x+s*.12,y-.27,z-.02]],[.03,.045,.05],{plano:.4,fuera:[0,0,1]})]),bola(.055,[x,y,z+.03])],mat('#ff6548'),.012);
      if(!covered){const f=flor(D(.86,.5,.8,1.4),.15,[.7,.5,.7]),h=flor(D(.98,.14,.62,1.36),.105,[.85,.1,.5]);pon(head,f.petalos,mat('#fffdf7'),.012);pon(head,h.petalos,mat('#ff9dbd'),.012);pon(head,[f.centro,h.centro],mat('#ffc93c'),0)}
    }}
  };
};
