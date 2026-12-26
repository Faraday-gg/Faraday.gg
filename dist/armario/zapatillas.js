// Zapatillas y demás calzado. Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// draw se llama una vez por pie. tucked = el pantalón largo tapa el tobillo: ahí no se dibuja la caña ni nada de encima.
export default kit=>{
  const {THREE,mat,flat,metal,shade,light,sphere,capsule,ring,blob,paint,rand,INK}=kit,PI=Math.PI,O=.03,EJE=-.07;
  // Con mallas la pierna es más ancha por abajo: el zapato se ensancha por detrás y sus adornos del costado se apartan lo mismo.
  const holgura=(g,z)=>g.userData.mallas?1+.13*Math.min(1,Math.max(0,(.14-z)/.12)):1;
  const corre=(g,[x=0,y=0,z=0])=>[Math.abs(x)>.13&&y>.13?x*holgura(g,z):x,y,z];
  const add=(g,forma,material,sitio=[],...mas)=>kit.add(g,forma,material,corre(g,sitio),...mas);
  // Cubo y bola con menos triángulos que los de la casa, para las piezas pequeñas.
  const cubo=(n=4)=>blob(sphere(1,16,12),n),bola=(r=1)=>sphere(r,14,10),cono=(r,h,n=10)=>new THREE.ConeGeometry(r,h,n),disco=(r,h,n=20)=>new THREE.CylinderGeometry(r,r,h,n);
  const palo=(r,l)=>new THREE.CapsuleGeometry(r,l,4,8);
  // Horma: cuerpo con forma de zapato a partir de secciones [z, media anchura, y de abajo, y de arriba]. a y b = cuánto se
  // redondean el talón y la punta; n y nb = lo cuadrada que es por arriba y por abajo. La textura se proyecta de lado.
  function horma(g,material,secciones,{a=.1,b=.13,n=2.7,nb=6,line=O,N=20,M=22}={}){
    const S=secciones,z0=S[0][0],z1=S.at(-1)[0],L=S.length,pend=S.map((s,i)=>{const p=S[Math.max(0,i-1)],q=S[Math.min(L-1,i+1)];return s.map((_,k)=>(q[k]-p[k])/(q[0]-p[0]))});
    const en=z=>{let i=0;while(i<L-2&&z>S[i+1][0])i++;const h=S[i+1][0]-S[i][0],t=(z-S[i][0])/h,t2=t*t,t3=t2*t;return [1,2,3].map(k=>(2*t3-3*t2+1)*S[i][k]+(t3-2*t2+t)*h*pend[i][k]+(3*t2-2*t3)*S[i+1][k]+(t3-t2)*h*pend[i+1][k])};
    const cae=(r,d)=>d>=r?1:Math.sqrt(Math.max(0,1-(1-d/r)**2)),pos=[],idx=[],uv=[];
    for(let i=0;i<=N;i++){
      const z=z0+(z1-z0)*(1-Math.cos(PI*i/N))/2,[w0,y0,y1]=en(z),w=y1>.15?w0*holgura(g,z):w0,f=cae(a,z-z0)*cae(b,z1-z),alto=f**.75,medio=y0+(y1-y0)*.42;
      for(let j=0;j<M;j++){const t=j/M*PI*2,c=Math.cos(t),s=Math.sin(t),e=s>0?n:nb,k=(Math.abs(c)**e+Math.abs(s)**e)**(-1/e);pos.push(w*f*c*k,medio+(s>0?y1-medio:medio-y0)*alto*s*k,z)}
    }
    for(let i=0;i<N;i++)for(let j=0;j<M;j++){const p=i*M+j,q=i*M+(j+1)%M;idx.push(p,q,p+M,q,q+M,p+M)}
    const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));G.setIndex(idx);G.computeBoundingBox();
    const {min,max}=G.boundingBox,m=[0,(min.y+max.y)/2,(min.z+max.z)/2];
    for(let i=0;i<pos.length;i+=3)uv.push((pos[i+2]-min.z)/(max.z-min.z),(pos[i+1]-min.y)/(max.y-min.y));
    G.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));G.translate(0,-m[1],-m[2]);G.computeVertexNormals();
    const nor=G.attributes.normal;for(let j=0;j<M;j++){nor.setXYZ(j,0,0,-1);nor.setXYZ(N*M+j,0,0,1)}
    return add(g,G,material,m,[],[],line);
  }
  // Racimo: muchas copias de una forma en una sola malla (tacos, lunares, flecos). lista = [[x,y,z],[escala],[giro]].
  function racimo(g,material,forma,lista,tinta=0){
    const una=crece=>{const pos=[],nor=[],idx=[],p=forma.attributes.position,q=forma.attributes.normal,v=new THREE.Vector3(),M=new THREE.Matrix4(),R=new THREE.Matrix3(),Q=new THREE.Quaternion(),E=new THREE.Euler();
      for(const [sitio,e=1,[rx=0,ry=0,rz=0]=[]] of lista){const [x,y,z]=corre(g,sitio);const [sx,sy,sz]=Array.isArray(e)?e:[e,e,e],base=pos.length/3;
        M.compose(new THREE.Vector3(x,y,z),Q.setFromEuler(E.set(rx,ry,rz)),new THREE.Vector3(sx,sy,sz));R.getNormalMatrix(M);
        for(let i=0;i<p.count;i++){v.fromBufferAttribute(q,i).applyMatrix3(R).normalize();const n=v.clone();v.fromBufferAttribute(p,i).applyMatrix4(M).addScaledVector(n,crece);pos.push(v.x,v.y,v.z);nor.push(n.x,n.y,n.z)}
        if(forma.index)for(const i of forma.index.array)idx.push(base+i);else for(let i=0;i<p.count;i++)idx.push(base+i)}
      const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));G.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));G.setIndex(idx);return G};
    const malla=add(g,una(0),material);if(tinta)malla.add(new THREE.Mesh(una(tinta),new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide})));
    forma.dispose();return malla;
  }
  // Torno con pocos anillos, centrado en su sitio para que el contorno salga parejo. onda(ángulo) sube el borde de arriba.
  function torno(g,material,perfil,line=O,onda=null,z=EJE){
    const alto=perfil.map(p=>p[1]),y0=Math.min(...alto),y1=Math.max(...alto),m=(y0+y1)/2,G=new THREE.LatheGeometry(new THREE.SplineCurve(perfil.map(([r,y])=>new THREE.Vector2(r,y-m))).getPoints(18).map(p=>new THREE.Vector2(Math.max(0,p.x),p.y)),28),p=G.attributes.position;
    if(onda){for(let i=0;i<p.count;i++){const k=(p.getY(i)+m-y0)/(y1-y0);p.setY(i,p.getY(i)+onda(Math.atan2(p.getX(i),p.getZ(i)))*Math.max(0,k*1.6-.6))}G.computeVertexNormals()}
    return add(g,G,material,[0,m,z],[],[],line);
  }
  // Caña de bota. Con pantalón corto va por encima de la tela; con falda o mallas se ciñe más.
  const ancho=c=>c.short?.197:.16;
  function cana(c,material,alto,{abajo=.17,onda=null,r=ancho(c),base=c.tights?.95:.86}={}){
    if(c.tucked)return 0;const l=c.lift,A=alto+l,B=abajo+l;
    torno(c.shoe,material,[[r*base,B],[r*Math.max(.93,base),B+(A-B)*.35],[r,A-.05],[r,A-.012],[r-.012,A],[r-.028,A-.014],[r-.032,A-.05]],O,onda);
    add(c.shoe,new THREE.CircleGeometry(r-.026,24),flat('#1b1f27'),[0,A-.045,EJE],[],[-PI/2,0,0]);return r;
  }
  const aro=(c,material,y,r,tubo,line=.04,z=EJE)=>add(c.shoe,new THREE.TorusGeometry(r,tubo,8,26),material,[0,y+c.lift,z],[],[PI/2,0,0],line);
  // Borde blando de un zapato bajo, alrededor del tobillo.
  const boca=(c,material,y=.258,r=.12,tubo=.027)=>{if(!c.tucked)aro(c,material,y,c.tights?r+.016:r,tubo)};
  const enCana=(c,r,ang,y)=>[[Math.sin(ang)*r,y+c.lift,EJE+Math.cos(ang)*r],[0,ang,0]];
  // Zapato de base y su suela: [z, ancho, abajo, arriba]; el alzado se suma aquí.
  const sube=(l,s)=>s.map(([z,w,y0,y1])=>[z,w,y0+l,y1+l]);
  const PALA=[[-.25,.135,.06,.255],[-.1,.15,.06,.275],[.05,.152,.06,.258],[.17,.168,.06,.212],[.305,.15,.06,.18]];
  const pala=(c,material,s=PALA,op)=>horma(c.shoe,material,sube(c.lift,s),op);
  const suela=(c,material,alto=.105,{l=.315,t=-.275,k=1,y=-.004,...op}={})=>horma(c.shoe,material,[[t,.152*k,y,alto],[-.05,.158*k,y,alto],[.16,.187*k,y,alto],[l,.17*k,y,alto]],{n:7,nb:7,a:.11,b:.15,N:18,...op});
  // Cordones cruzados sobre el empeine: solo se ven sin pantalón largo.
  function cordones(c,material,n=3,{z=.165,y=.232,dz=-.045,dy=.02,w=.075}={}){
    if(!c.tucked)racimo(c.shoe,material,palo(.0145,w*1.5),Array.from({length:n},(_,i)=>[[0,y+c.lift+dy*i,z+dz*i],1,[0,0,PI/2+(i%2?.16:-.16)]]),.006);
  }
  const lazo=(g,material,[x,y,z],s=1,giro=[0,0,0])=>{const G=new THREE.Group();G.position.set(x,y,z);G.rotation.set(...giro);g.add(G);racimo(G,material,bola(),[[[-.055*s,.006,0],[.055*s,.036*s,.026*s],[0,0,-.3]],[[.055*s,.006,0],[.055*s,.036*s,.026*s],[0,0,.3]],[[0,0,.012*s],.026*s],[[-.035*s,-.045*s,0],[.016*s,.042*s,.013*s],[0,0,-.45]],[[.035*s,-.045*s,0],[.016*s,.042*s,.013*s],[0,0,.45]]],.006);return G};
  function plano(puntos,grueso=.02){const s=new THREE.Shape();puntos.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();const G=new THREE.ExtrudeGeometry(s,{depth:grueso,bevelEnabled:false});G.translate(0,0,-grueso/2);return G}
  const estrella=(r,k=.48,grueso=.02)=>plano(Array.from({length:10},(_,i)=>{const a=PI/2+i*PI/5,q=i%2?r*k:r;return [Math.cos(a)*q,Math.sin(a)*q]}),grueso);
  // Pie descalzo, para sandalias y chanclas. y = altura de la plantilla.
  function pie(c,y,{dedos=true,unas=null}={}){
    horma(c.shoe,c.skin,[[-.21,.1,y,y+.17],[-.07,.112,y,y+.19],[.06,.108,y,y+.145],[.17,.13,y,y+.085],[.245,.115,y,y+.07]],{a:.09,b:.09,nb:4});
    if(!dedos)return;const d=[.047,.035,.033,.031,.028],x=[-.098,-.03,.026,.075,.116],z=[.245,.252,.24,.222,.196];
    racimo(c.shoe,c.skin,bola(),d.map((r,i)=>[[side(c)*x[i],y+r*.95,z[i]],[r,r*.95,r*1.2]]),.006);
    if(unas)racimo(c.shoe,unas,bola(),d.map((r,i)=>[[side(c)*x[i],y+r*1.6,z[i]+r*.72],[r*.6,r*.34,r*.52],[.55,0,0]]));
  }
  const side=c=>c.side;
  const corona=(n,f)=>Array.from({length:n},(_,i)=>f(i/n*PI*2,i));
  // Pelusa: un cuello de bolas blandas.
  const pelusa=(c,material,y,r,b=.05,n=11)=>racimo(c.shoe,material,bola(),corona(n,(a,i)=>[[Math.sin(a)*r,y+c.lift+(i%2)*.012,EJE+Math.cos(a)*r],b*(i%2?.92:1.06)]),.007);
  // Surcos de la suela: muescas oscuras en el canto, a los lados, delante y detrás.
  const tacos=(c,material,{alto=.045,k=1,l=.315}={})=>racimo(c.shoe,flat('#1b1f27'),cubo(6),[-1,1].flatMap(s=>[[-.18,.156],[-.09,.158],[0,.166],[.09,.18],[.18,.187]].map(([z,x])=>[[s*(x*k-.002),alto*.95,z],[.012,alto*.55,.013]])).concat([-.07,0,.07].map(x=>[[x,alto*.95,l-.004],[.013,alto*.55,.012]])));
  const ruedas=(c,material,lista,r,h)=>{const G=disco(r,h,18);G.rotateZ(PI/2);return racimo(c.shoe,material,G,lista.map(p=>[p]),.007)};
  const esparto=(vetas=16)=>mat(null,paint((x,S)=>{x.fillStyle='#dcb878';x.fillRect(0,0,S,S);x.strokeStyle='#a87a3c';x.lineWidth=S/42;for(let f=0;f<3;f++)for(let i=-1;i<vetas+1;i++){const a=i*S/vetas,d=f%2?1:-1;x.beginPath();x.moveTo(a,f*S/3);x.lineTo(a+d*S/vetas*.8,(f+1)*S/3);x.stroke()}x.fillStyle='#8f6630';for(let f=1;f<3;f++)x.fillRect(0,f*S/3-S/90,S,S/45)},256));

  // Ruedas de patín de cuatro, con su plancha y su freno.
  function patin(c,llanta){
    const {shoe,sole,accent,material}=c;
    pala(c,material,[[-.25,.13,.05,.26],[-.1,.145,.05,.3],[.05,.146,.05,.268],[.17,.158,.05,.21],[.29,.14,.05,.18]]);
    horma(shoe,sole,[[-.26,.14,.125,.168],[.16,.165,.125,.168],[.3,.15,.125,.168]],{n:7,nb:7});
    const donde=[-.17,.185].flatMap(z=>[[-.125,.066,z],[.125,.066,z]]);
    ruedas(c,accent,donde,.069,.075);ruedas(c,llanta,donde.map(([x,y,z])=>[x*1.04,y,z]),.03,.092);
    add(shoe,capsule(.036,.02),accent,[0,.085,.315],[],[.5,0,0],.06);
  }
  // Bota espacial: fuelles gordos y suela de tacos.
  function lunar(c,junta){
    const {material,sole,shoe}=c,r=ancho(c);
    suela(c,sole,.15,{k:1.12,l:.345,t:-.3});tacos(c,sole,{alto:.075,k:1.12,l:.345});
    pala(c,material,[[-.27,.16,.05,.27],[-.1,.172,.05,.3],[.06,.172,.05,.28],[.18,.186,.05,.24],[.33,.17,.05,.21]],{n:2.4,b:.17});
    if(!c.tucked){torno(shoe,material,[[r*.86,.22+c.lift],[r+.006,.265+c.lift],[r-.014,.297+c.lift],[r+.012,.33+c.lift],[r-.01,.362+c.lift],[r+.008,.39+c.lift],[r-.03,.405+c.lift]]);aro(c,junta,.4,r-.004,.024)}
    return r;
  }

  const piezas={
    // ---- gratis ----
    alpargata:{lift:0,draw(c){
      suela(c,esparto(),.1);pala(c,c.material,[[-.245,.13,.07,.235],[-.1,.146,.07,.255],[.05,.148,.07,.24],[.17,.162,.07,.2],[.295,.145,.07,.17]]);
      boca(c,c.accent,.24);
      // Puntera cosida y franja del costado.
      horma(c.shoe,c.accent,[[.185,.166,.1,.209],[.302,.15,.1,.18]],{a:.02,b:.125});
      add(c.shoe,cubo(5),c.accent,[c.side*.146,.165,-.02],[.012,.055,.03],[0,0,0],.05);
    }},
    'alpargata-lazo':{lift:.06,draw(c){
      horma(c.shoe,esparto(),[[-.275,.148,-.004,.175],[-.05,.155,-.004,.15],[.16,.182,-.004,.105],[.31,.166,-.004,.1]],{n:7,nb:7,b:.15});
      pala(c,c.material,[[-.245,.13,.09,.215],[-.1,.145,.07,.24],[.05,.147,.05,.22],[.17,.163,.03,.165],[.297,.146,.03,.135]]);
      if(!c.tucked){boca(c,c.material,.225);const r=c.short?.125:.122;for(const y of [.29,.335])aro(c,c.accent,y,r,.016);lazo(c.shoe,c.accent,[c.side*.1,.335,.07],1.05,[0,c.side*.7,0])}
      lazo(c.shoe,c.accent,[0,.225,.235],.8,[-1,0,0]);
    }},
    chancla:{lift:.02,barefoot:true,draw(c){
      suela(c,c.sole,.055);suela(c,c.material,.085,{k:.95,l:.305,t:-.265,y:.022});pie(c,.088);
      // Pala ancha con dos franjas.
      const arco=(m,w,z,x,line)=>add(c.shoe,new THREE.CylinderGeometry(x,x,w,24,1,false,-PI/2,PI),m,[0,.075,z],[1,1,.83],[PI/2,PI,0],line);
      arco(c.material,.165,.105,.168,O);for(const z of [.069,.141])arco(c.accent,.036,z,.177,0);
    }},
    'chancla-flor':{lift:.02,barefoot:true,draw(c){
      suela(c,c.sole,.05);suela(c,c.material,.085,{k:.95,l:.305,t:-.265,y:.022});pie(c,.088,{unas:c.material});
      const tira=x=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-.045*c.side,.125,.235],[x*.42-.03*c.side,.205,.13],[x*.95,.2,.02],[x*1.12,.09,-.08]].map(p=>new THREE.Vector3(...p))),14,.019,8);
      for(const s of [-1,1])add(c.shoe,tira(s*.125),c.material,[],[],[],0);
      const p=[-.028*c.side,.208,.165];racimo(c.shoe,c.accent,bola(),corona(5,a=>[[p[0]+Math.sin(a)*.045,p[1]+.016+Math.cos(a)*.026,p[2]+.012-Math.cos(a)*.036],[.032,.016,.032],[.6,0,0]]),.007);add(c.shoe,bola(.024),mat('#ffc93c'),[p[0],p[1]+.034,p[2]+.02],[],[],.08);
    }},
    // ---- de pago ----
    zueco:{lift:.03,draw(c){zueco(c);
      // Franja y rombos pintados.
      if(!c.tucked)racimo(c.shoe,c.accent,cubo(3),[-.13,-.045,.04].map(z=>[[c.side*.156,.165,z],[.01,.032,.032],[PI/4,0,0]]),.005);
      racimo(c.shoe,mat('#8a5a33'),palo(.012,.105),[0,1].map(i=>[[0,.265-i*.006,.15+i*.054],1,[0,0,PI/2]]));
      racimo(c.shoe,c.accent,cubo(3),[-1,0,1].map(i=>[[i*.052,.246-Math.abs(i)*.008,.25],[.019,.011,.019],[.27,PI/4,0]]),.004);
    }},
    'zueco-flor':{lift:.03,draw(c){zueco(c);
      const flor=(p,giro,s)=>{const G=new THREE.Group();G.position.set(...p);G.rotation.set(...giro);G.scale.setScalar(s);c.shoe.add(G);racimo(G,c.accent,bola(),corona(5,a=>[[Math.sin(a)*.042,Math.cos(a)*.042,0],[.031,.031,.014]]),.006);add(G,bola(.022),mat('#ffc93c'),[0,0,.012]);racimo(G,mat('#2f7d55'),bola(),[[[-.075,-.045,0],[.034,.016,.01],[0,0,.6]],[[.075,-.045,0],[.034,.016,.01],[0,0,-.6]]],.005)};
      flor([0,.258,.17],[-1.15,0,0],1);if(!c.tucked)flor([c.side*.157,.17,-.02],[0,c.side*PI/2,0],.95);
    }},
    'sandalia-calcetin':{lift:0,draw(c){
      const lana=mat('#fffdf7');suela(c,c.sole,.06);suela(c,mat(shade(c.color,.62)),.092,{k:.94,l:.3,t:-.262,y:.025});
      horma(c.shoe,lana,[[-.225,.115,.08,.23],[-.08,.128,.08,.27],[.06,.125,.08,.235],[.17,.138,.08,.18],[.265,.12,.08,.16]]);
      if(!c.tucked){torno(c.shoe,lana,[[.118,.2],[.128,.25],[.13,.36],[.12,.39],[.1,.39]]);aro(c,c.accent,.285,.127,.014,0);aro(c,c.accent,.325,.128,.014,0)}
      // Tiras gordas con su velcro.
      horma(c.shoe,c.material,[[.09,.153,.06,.237],[.19,.158,.06,.2]],{a:.02,b:.02,nb:3});horma(c.shoe,c.material,[[-.07,.142,.06,.287],[.02,.142,.06,.274]],{a:.02,b:.02,nb:3});
      racimo(c.shoe,c.accent,cubo(5),[[[c.side*.15,.165,.14],[.018,.034,.036]],[[c.side*.138,.185,-.025],[.018,.038,.034]]],.006);
      horma(c.shoe,c.material,[[-.255,.135,.1,.185],[-.17,.142,.1,.185]],{a:.09,b:.015,nb:3});
    }},
    'sandalia-volante':{lift:.05,draw(c){
      const lana=mat('#fffdf7');
      horma(c.shoe,c.sole,[[-.265,.142,-.004,.135],[-.05,.15,-.004,.115],[.16,.172,-.004,.075],[.3,.158,-.004,.07]],{n:7,nb:7,b:.15});
      horma(c.shoe,lana,[[-.225,.115,.11,.28],[-.08,.128,.1,.31],[.06,.125,.08,.27],[.17,.138,.06,.195],[.268,.12,.06,.17]]);
      // Volante rizado del calcetín.
      if(!c.tucked){torno(c.shoe,lana,[[.12,.31],[.19,.27],[.202,.276],[.195,.29],[.15,.326],[.115,.334]],.035,a=>Math.sin(a*9)*.017);aro(c,c.accent,.292,.122,.017)}
      for(const [z,w,y] of [[.125,.153,.24],[-.01,.143,.315]])horma(c.shoe,c.material,[[z-.035,w-.004,.06,y+.012],[z+.035,w,.06,y-.008]],{a:.015,b:.015,nb:3});
      horma(c.shoe,c.material,[[-.255,.133,.12,.235],[-.17,.14,.12,.235]],{a:.09,b:.015,nb:3});
      lazo(c.shoe,c.accent,[0,.262,.15],.85,[-.9,0,0]);racimo(c.shoe,metal('#ffd75e','or'),cubo(4),[[[c.side*.146,.21,-.01],[.012,.03,.028]]],.006);
    }},
    charco:{lift:.02,draw(c){
      suela(c,c.accent,.1,{k:1.03});tacos(c,c.accent,{alto:.04,k:1.03});pala(c,c.material,[[-.255,.142,.06,.25],[-.1,.158,.06,.29],[.05,.158,.06,.27],[.17,.176,.06,.225],[.31,.158,.06,.195]],{n:2.4,b:.16});
      horma(c.shoe,c.accent,[[.215,.181,.07,.15],[.322,.166,.07,.14]],{a:.02,b:.14,nb:3});
      const r=cana(c,c.material,.4);if(r){aro(c,c.accent,.382,r+.002,.02);
        // Asa para tirar de ella.
        add(c.shoe,new THREE.TorusGeometry(.045,.014,8,16,PI),c.accent,[c.side*(r+.004),.4+c.lift,EJE],[],[0,PI/2,0],.06)}
    }},
    'charco-lunares':{lift:.02,draw(c){
      suela(c,c.accent,.09,{k:1.02});pala(c,c.material,[[-.255,.142,.06,.25],[-.1,.158,.06,.29],[.05,.158,.06,.27],[.17,.176,.06,.225],[.31,.158,.06,.195]],{n:2.4,b:.16});
      const r=cana(c,c.material,.4),p=[[[c.side*.166,.165,.16],[.012,.032,.032]],[[c.side*.156,.165,-.18],[.012,.03,.03]],[[c.side*.163,.19,.02],[.012,.028,.028]],[[0,.236,.2],[.034,.012,.034],[.3,0,0]],[[-c.side*.09,.215,.24],[.026,.012,.026],[.5,0,0]]];
      if(r){for(let i=0;i<9;i++){const [q,g]=enCana(c,r+(i%2?.001:-.004),i/9*PI*2+.2,i%2?.34:.285);p.push([q,[.028,.028,.012],g])}aro(c,c.accent,.388,r,.022);lazo(c.shoe,c.accent,enCana(c,r+.02,c.side*1.15,.375)[0],1.1,[0,c.side*1.15,0])}
      racimo(c.shoe,c.accent,bola(),p);
    }},
    mocasin:{lift:.02,draw(c){
      const cuero=mat(shade(c.color,.5));suela(c,cuero,.07,{k:.97});racimo(c.shoe,cuero,cubo(6),[[[0,.045,-.175],[.142,.05,.085]]],.007);
      pala(c,c.material,[[-.25,.13,.04,.215],[-.1,.142,.04,.235],[.05,.145,.04,.225],[.17,.158,.04,.19],[.31,.14,.04,.15]],{b:.16});
      boca(c,cuero,.225,.118,.02);
      // Costura de la pala, antifaz y borlas.
      add(c.shoe,new THREE.TorusGeometry(.1,.014,8,24),cuero,[0,.198,.185],[1,.98,1],[-1.26,0,0],.05);
      if(!c.tucked)horma(c.shoe,c.accent,[[.055,.152,.13,.258],[.125,.158,.13,.238]],{a:.012,b:.012,nb:3});
      racimo(c.shoe,c.accent,cono(.027,.075,8),[-1,1].map(s=>[[s*.045,.238,.185],1,[-1.05,0,s*.35]]),.007);racimo(c.shoe,c.accent,bola(),[-1,1].map(s=>[[s*.034,.258,.142],.023]),.006);
    }},
    bailarina:{lift:0,barefoot:true,draw(c){
      suela(c,mat(shade(c.color,.55)),.045,{k:.86,l:.295,t:-.25});
      horma(c.shoe,c.skin,[[-.21,.105,.04,.2],[-.07,.115,.04,.225],[.06,.112,.04,.185],[.17,.12,.04,.13],[.24,.09,.04,.11]]);
      // Zapato escotado: alto en el talón y la punta, bajo en el costado.
      horma(c.shoe,c.material,[[-.245,.125,.03,.18],[-.13,.133,.03,.14],[.02,.134,.03,.115],[.13,.148,.03,.135],[.19,.15,.03,.17],[.295,.13,.03,.13]],{n:4,b:.14});
      if(!c.tucked){aro(c,c.accent,.26,c.tights?.152:.107,.014);lazo(c.shoe,c.accent,[c.side*(c.tights?.145:.1),.262,-.02],.75,[0,c.side*1.2,0])}
      lazo(c.shoe,c.accent,[0,.19,.225],1.05,[-.85,0,0]);
    }},
    'pantufla-grunona':{lift:.02,draw(c){
      pantufla(c);const y=c.lift;
      // Cara: ojos, ceño, colmillos y cuernos.
      racimo(c.shoe,mat('#fffdf7'),bola(),[-1,1].map(s=>[[s*.078,.275+y,.225],[.052,.056,.045]]),.007);racimo(c.shoe,flat(INK),bola(),[-1,1].map(s=>[[s*.07,.277+y,.262],[.022,.027,.016]]));
      racimo(c.shoe,flat(INK),palo(.013,.075),[-1,1].map(s=>[[s*.078,.327+y,.255],1,[0,0,PI/2+s*.42]]));
      racimo(c.shoe,flat(INK),palo(.01,.17),[[[0,.17+y,.362],1,[0,0,PI/2]]]);racimo(c.shoe,mat('#fffdf7'),cono(.024,.06,8),[-1,1].map(s=>[[s*.07,.195+y,.36],1,[-.15,0,0]]),.006);
      racimo(c.shoe,c.accent,cono(.036,.1,10),[-1,1].map(s=>[[s*.13,.335+y,.16],1,[0,0,-s*.5]]),.007);
    }},
    'pantufla-orejona':{lift:.02,draw(c){
      pantufla(c);const y=c.lift;
      racimo(c.shoe,flat(INK),new THREE.TorusGeometry(.03,.009,6,12,PI),[-1,1].map(s=>[[s*.08,.262+y,.292],1,[-.5,s*.2,PI]]));
      add(c.shoe,bola(.026),c.accent,[0,.235+y,.348],[1.2,.8,.8],[],.08);racimo(c.shoe,flat('#ff7a9c'),bola(),[-1,1].map(s=>[[s*.125,.218+y,.305],[.03,.018,.012],[0,s*.5,0]]));
      // Orejas que caen a los lados, con el forro en el segundo color.
      racimo(c.shoe,c.material,bola(),[-1,1].map(s=>[[s*.19,.235+y,.15],[.035,.13,.066],[.12,0,s*.3]]),.008);racimo(c.shoe,c.accent,bola(),[-1,1].map(s=>[[s*.213,.215+y,.155],[.02,.09,.042],[.12,0,s*.3]]));
      racimo(c.shoe,c.accent,bola(),[[[0,.345+y,.17],.03],[[.03,.36+y,.15],.024],[[-.03,.36+y,.15],.024]],.006);
    }},
    montana:{lift:.05,draw(c){
      const goma=mat('#2e2823');suela(c,goma,.115,{k:1.04});tacos(c,goma,{alto:.06,k:1.04});suela(c,c.accent,.142,{k:1,y:.05,l:.304,t:-.264});
      pala(c,c.material,[[-.255,.14,.06,.26],[-.1,.155,.06,.29],[.05,.155,.06,.268],[.17,.172,.06,.21],[.31,.155,.06,.18]]);
      horma(c.shoe,goma,[[.215,.178,.07,.17],[.316,.161,.07,.15]],{a:.02,b:.14,nb:3});
      cordones(c,c.accent,2,{y:.226,z:.185,dz:-.04,w:.085});
      const r=cana(c,c.material,.335,{r:c.short?.18:.158});
      // Calcetín gordo vuelto por encima de la bota.
      if(r){const lana=mat('#fffdf7');aro(c,lana,.345,r-.006,.042);aro(c,c.accent,.352,r+.034,.011,0);racimo(c.shoe,metal('#ffd75e','or'),bola(),[-1,1].flatMap(s=>[0,1].map(i=>[enCana(c,r-.006,s*.5,.245+i*.05)[0],.019])),.005)}
    }},
    nieve:{lift:.05,draw(c){
      suela(c,c.sole,.14,{k:1.06,l:.33});tacos(c,c.sole,{alto:.055,k:1.06,l:.33});
      pala(c,c.material,[[-.26,.15,.06,.26],[-.1,.162,.06,.29],[.05,.162,.06,.275],[.17,.18,.06,.23],[.32,.162,.06,.2]],{n:2.3,b:.17});
      // Caña acolchada, con borreguito arriba.
      if(!c.tucked){const r=ancho(c)+(c.tights?.008:0),l=c.lift;torno(c.shoe,c.material,[[r*(c.tights?.95:.84),.2+l],[r,.235+l],[r-(c.tights?.012:.02),.262+l],[r+.012,.295+l],[r-.012,.328+l],[r,.35+l],[r-.04,.36+l]]);pelusa(c,mat('#fff8ec'),.365,r-.012,.05,12);lazo(c.shoe,c.accent,[0,.262+l,EJE+r+.012],1)}
      horma(c.shoe,c.accent,[[.225,.186,.09,.2],[.326,.168,.09,.18]],{a:.02,b:.15,nb:3});
    }},
    payaso:{lift:.02,draw(c){
      horma(c.shoe,c.sole,[[-.27,.148,-.004,.08],[-.02,.15,-.004,.08],[.2,.19,-.004,.08],[.31,.212,-.004,.08],[.425,.19,-.004,.08]],{n:7,nb:7,b:.18});
      pala(c,c.material,[[-.25,.132,.04,.24],[-.1,.146,.04,.265],[.04,.146,.04,.24],[.16,.155,.04,.205],[.28,.17,.04,.19]]);
      // Puntera de globo.
      horma(c.shoe,c.accent,[[.1,.18,.07,.27],[.27,.203,.07,.325],[.42,.183,.07,.27]],{a:.15,b:.17,n:2.2,nb:3.4});
      racimo(c.shoe,c.material,bola(),[[[c.side*.196,.2,.27],[.014,.036,.036]],[[c.side*.1,.31,.25],[.036,.016,.036],[0,0,-c.side*.35]],[[-c.side*.05,.31,.32],[.03,.016,.03],[.35,0,c.side*.15]]]);
      if(!c.tucked){boca(c,c.accent,.25);lazo(c.shoe,mat('#fffdf7'),[0,.305,.09],1.45,[-.75,0,0])}
    }},
    claque:{lift:.06,draw(c){
      const chapa=metal('#e9eef5','cr');
      racimo(c.shoe,c.material,cubo(6),[[[0,.082,-.17],[.118,.075,.085]]],.007);add(c.shoe,cubo(6),chapa,[0,.012,-.17],[.128,.017,.094],[],.03);
      horma(c.shoe,c.material,[[-.255,.125,.13,.265],[-.12,.135,.125,.235],[.02,.137,.09,.2],[.15,.15,.02,.185],[.305,.132,.02,.135]],{n:3.4,b:.15});
      horma(c.shoe,mat('#fffdf7'),[[-.21,.108,.12,.29],[-.07,.118,.12,.315],[.06,.115,.1,.258],[.15,.12,.08,.19]],{b:.06});
      horma(c.shoe,chapa,[[.17,.155,-.004,.035],[.312,.139,-.004,.035]],{a:.02,b:.135,n:6});
      // Con mallas, el calcetín va por encima: sin él, el volante quedaba suelto en la pierna.
      if(c.tights)torno(c.shoe,mat('#fffdf7'),[[.146,.17+c.lift],[.15,.25+c.lift],[.15,.335]]);
      if(!c.tucked){torno(c.shoe,mat('#fffdf7'),[[.115,.335],[.17,.305],[.18,.311],[.17,.326],[.14,.35],[.112,.36]],.035,a=>Math.sin(a*8)*.012)}
      // Tira con hebilla y lazo.
      horma(c.shoe,c.material,[[.02,.134,.1,.283],[.065,.136,.1,.27]],{a:.01,b:.01,nb:3});racimo(c.shoe,chapa,cubo(4),[[[c.side*.136,.215,.04],[.012,.028,.03]]],.006);
      lazo(c.shoe,c.accent,[0,.205,.205],.95,[-.9,0,0]);
    }},
    campera:{lift:.05,draw(c){campera(c);
      const r=cana(c,c.material,.42,{onda:pico});if(!r)return;
      // Bordado del costado y tiradores.
      for(const s of [-1,1]){const [p]=enCana(c,r+.002,s*PI/2,.33);racimo(c.shoe,c.accent,bola(),[[p,[.012,.055,.026]],[[p[0],p[1]-.012,p[2]+.05],[.012,.045,.02],[.7,0,0]],[[p[0],p[1]-.012,p[2]-.05],[.012,.045,.02],[-.7,0,0]]],.005)}
      racimo(c.shoe,c.accent,cubo(5),[-1,1].map(s=>[enCana(c,r+.004,s*PI/2,.445)[0],[.012,.04,.034]]),.006);
    }},
    'campera-flecos':{lift:.05,draw(c){campera(c);
      const r=cana(c,c.material,.4);if(!r)return;
      racimo(c.shoe,c.accent,cono(.027,.13,7),corona(18,a=>{const [p,g]=enCana(c,r+.012,a,.315);return [p,[1,1,.6],[PI,g[1],0]]}),.006);aro(c,c.accent,.385,r+.004,.021);
      const [p,g]=enCana(c,r+.036,c.side*1.3,.36);add(c.shoe,estrella(.06),metal('#ffd75e','or'),p,[],g,.1);
    }},
    aletas:{lift:0,barefoot:true,draw(c){
      horma(c.shoe,c.material,[[.1,.14,.012,.1],[.22,.17,.012,.085],[.34,.2,.012,.065],[.44,.208,.012,.055]],{a:.04,b:.06,n:5,nb:5});
      pie(c,.045,{dedos:false});horma(c.shoe,c.material,[[-.24,.125,.0,.09],[-.05,.135,.0,.1],[.05,.14,.0,.21],[.16,.158,.0,.185],[.27,.15,.0,.1]],{a:.09,b:.05,n:3.2});
      // Nervios de la pala y tira del talón.
      racimo(c.shoe,c.accent,palo(.015,.12),[-1,0,1].map(s=>[[s*.105,.072,.315],1,[PI/2+.1,0,-s*.2]]),.005);
      horma(c.shoe,c.accent,[[.4,.21,.006,.068],[.452,.21,.006,.062]],{a:.01,b:.05,n:5,nb:5});
      horma(c.shoe,c.accent,[[-.25,.128,.12,.175],[-.1,.14,.12,.175],[.06,.146,.12,.175]],{a:.09,b:.01,nb:3});add(c.shoe,cubo(5),c.accent,[c.side*.146,.148,.02],[.018,.036,.034],[],.05);
    }},
    'aletas-sirena':{lift:0,barefoot:true,draw(c){
      // Cola en dos puntas, tumbada en el suelo.
      const s=new THREE.Shape();s.moveTo(-.09,0);s.bezierCurveTo(-.1,.1,-.2,.16,-.235,.3);s.bezierCurveTo(-.15,.29,-.05,.27,0,.19);s.bezierCurveTo(.05,.27,.15,.29,.235,.3);s.bezierCurveTo(.2,.16,.1,.1,.09,0);
      const G=new THREE.ExtrudeGeometry(s,{depth:.026,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:2,curveSegments:10});G.translate(0,-.15,-.013);
      add(c.shoe,G,c.accent,[0,.046,.3],[],[PI/2,0,0],.05);racimo(c.shoe,c.material,palo(.011,.12),[-1,1].flatMap(k=>[[[k*.09,.07,.32],1,[PI/2,0,-k*.5]],[[k*.045,.07,.28],1,[PI/2,0,-k*.28]]]));
      pie(c,.045,{dedos:false});horma(c.shoe,c.material,[[-.24,.125,0,.1],[-.05,.136,0,.13],[.06,.142,0,.22],[.16,.15,0,.185],[.28,.115,0,.1]],{a:.09,b:.09,n:2.8});
      // Escamas del empeine y del costado.
      racimo(c.shoe,c.accent,bola(),[[[0,.222,.09],[.036,.012,.03],[.25,0,0]],[[-.05,.202,.14],[.033,.012,.03],[.4,0,.25]],[[.05,.202,.14],[.033,.012,.03],[.4,0,-.25]],[[0,.193,.185],[.033,.012,.028],[.55,0,0]],...[-1,1].flatMap(k=>[-.16,-.07,.02].map(z=>[[k*.137,.075,z],[.01,.028,.034]]))],.004);
      if(!c.tucked)racimo(c.shoe,mat('#fffdf7'),bola(),corona(14,a=>[[Math.sin(a)*(c.tights?.158:.118),.262,EJE+Math.cos(a)*(c.tights?.158:.118)],.021]),.005);
    }},
    'patin-pista':{lift:.1,draw(c){patin(c,metal('#e9eef5','cr'));
      if(!c.tucked)racimo(c.shoe,c.accent,cubo(6),[[[c.side*.152,.265,.01],[.01,.034,.03],[.5,0,0]],[[c.side*.15,.265,-.09],[.01,.034,.03],[.5,0,0]]],.005);
      cordones(c,mat('#fffdf7'),3,{y:.23,z:.17});if(!c.tucked){cana(c,c.material,.33,{abajo:.2,r:.155});aro(c,c.accent,.325,.15,.026)}
    }},
    'patin-disco':{lift:.1,draw(c){patin(c,metal('#ffd75e','or'));
      if(!c.tucked)add(c.shoe,estrella(.068),c.accent,[c.side*.156,.285,-.03],[],[0,PI/2,0],.1);
      cordones(c,c.accent,2,{y:.248,z:.13});racimo(c.shoe,c.accent,bola(),corona(8,(a,i)=>[[Math.sin(a)*.03,.327+Math.cos(a)*.026,.2+(i%2)*.022],.03]),.007);
      if(!c.tucked){cana(c,c.material,.33,{abajo:.2,r:.155});pelusa(c,c.accent,.33,.148,.036,14)}
    }},
    'patin-linea':{lift:.1,draw(c){
      const {shoe,material,accent}=c,z=[-.215,-.072,.071,.214];
      horma(shoe,c.sole,[[-.24,.045,.06,.15],[.0,.045,.06,.15],[.25,.045,.06,.15]],{n:7,nb:7,a:.03,b:.03});ruedas(c,accent,z.map(k=>[0,.066,k]),.069,.056);ruedas(c,mat('#fffdf7'),z.map(k=>[0,.066,k]),.026,.1);
      // Bota rígida con puntera, tobillera y cierres.
      pala(c,material,[[-.25,.135,.04,.27],[-.1,.148,.04,.3],[.05,.15,.04,.27],[.17,.165,.04,.22],[.3,.148,.04,.19]],{n:3.2});
      horma(shoe,accent,[[.2,.171,.055,.2],[.306,.154,.055,.18]],{a:.02,b:.13,nb:3});
      horma(shoe,c.sole,[[-.258,.143,.14,.235],[-.09,.158,.12,.2]],{a:.1,b:.05});
      if(!c.tucked)horma(shoe,c.sole,[[.085,.166,.1,.268],[.135,.17,.1,.25]],{a:.01,b:.01,nb:3});if(!c.tucked)racimo(shoe,accent,cubo(5),[[[c.side*.168,.255,.11],[.016,.026,.036]]],.006);
      if(!c.tucked){const r=c.short?.18:.155;cana(c,material,.345,{abajo:.2,r});aro(c,c.sole,.29,r-.002,.022);const [p,g]=enCana(c,r+.02,c.side*1.2,.29);add(shoe,cubo(5),accent,p,[.036,.028,.016],g,.06)}
    }},
    'patin-hielo':{lift:.1,draw(c){
      const {shoe,material,accent}=c,acero=metal('#dfe9f5','cr');
      // Cuchilla con la punta curvada y dos pilares.
      const s=new THREE.Shape();s.moveTo(-.29,.0);s.lineTo(.26,.0);s.quadraticCurveTo(.36,.01,.35,.11);s.quadraticCurveTo(.34,.14,.315,.115);s.quadraticCurveTo(.31,.07,.25,.066);s.lineTo(-.27,.066);s.quadraticCurveTo(-.31,.04,-.29,.0);
      const G=new THREE.ExtrudeGeometry(s,{depth:.034,bevelEnabled:false,curveSegments:8});G.translate(0,-.06,-.017);add(shoe,G,acero,[0,.056,0],[],[0,-PI/2,0],.05);
      racimo(shoe,acero,cubo(6),[[[0,.1,-.16],[.05,.05,.05]],[[0,.1,.16],[.055,.05,.05]]],.006);
      horma(shoe,c.sole,[[-.25,.138,.13,.18],[.0,.14,.13,.18],[.16,.165,.13,.18],[.3,.146,.13,.18]],{n:7,nb:7,b:.14});
      pala(c,material,[[-.245,.13,.06,.27],[-.1,.146,.06,.3],[.05,.147,.06,.27],[.17,.158,.06,.215],[.295,.138,.06,.18]]);
      cordones(c,accent,3,{y:.236});if(!c.tucked){cana(c,material,.33,{abajo:.2,r:.155});pelusa(c,mat('#fff8ec'),.338,.15,.044,12)}
      const e=[];for(let i=0;i<3;i++)e.push([[c.side*.152,.265,-.05],[.009,.052,.011],[i*PI/3,0,0]]);if(!c.tucked)racimo(shoe,accent,cubo(4),e,.004);
      racimo(shoe,mat('#fff8ec'),bola(),corona(7,a=>[[Math.sin(a)*.026,.315+Math.cos(a)*.022,.225],.028]),.006);
    }},
    muelles:{lift:.1,draw(c){
      const {shoe,material,accent}=c,hierro=metal('#dfe5ee','cr');
      horma(shoe,accent,[[-.265,.148,-.004,.03],[.0,.152,-.004,.03],[.16,.175,-.004,.03],[.31,.16,-.004,.03]],{n:7,nb:7,b:.15});
      const vueltas=2.6,p=[];for(let i=0;i<=52;i++){const a=i/52*vueltas*PI*2;p.push(new THREE.Vector3(Math.cos(a)*.098,.036+i/52*.112,Math.sin(a)*.098))}
      const tubo=r=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p),60,r,7);
      racimo(shoe,hierro,tubo(.0165),[[[0,0,-.15]],[[0,0,.16]]],.007);
      horma(shoe,c.sole,[[-.26,.148,.148,.205],[.0,.152,.148,.205],[.16,.178,.148,.205],[.31,.162,.148,.205]],{n:7,nb:7,b:.15});
      pala(c,material,[[-.245,.13,.09,.265],[-.1,.146,.09,.285],[.05,.148,.09,.265],[.17,.163,.09,.225],[.295,.145,.09,.195]]);
      horma(shoe,accent,[[.2,.169,.1,.222],[.301,.151,.1,.2]],{a:.02,b:.125,nb:3});cordones(c,mat('#fffdf7'),3,{y:.244});boca(c,accent,.272,.122,.032);
      // Rayo del costado.
      if(!c.tucked)add(shoe,plano([[.01,.055],[-.035,-.008],[-.004,-.008],[-.018,-.055],[.036,.014],[.004,.014],[.03,.055]],.016),accent,[c.side*.151,.285,-.02],[1.1,.95,1],[0,PI/2,0],.1);
    }},
    lunar:{lift:.08,draw(c){
      const r=lunar(c,c.accent),{shoe,accent}=c,cr=metal('#e9eef5','cr');
      if(!c.tucked)horma(shoe,accent,[[.03,.18,.12,.375],[.1,.185,.12,.358]],{a:.012,b:.012,nb:3});if(!c.tucked)add(shoe,cubo(5),cr,[c.side*.184,.265,.065],[.02,.042,.045],[],.05);
      horma(shoe,accent,[[.215,.192,.12,.312],[.262,.19,.12,.3]],{a:.012,b:.012,n:2.4,nb:3});
      // Pilotos.
      if(!c.tucked)racimo(shoe,flat('#5ff0c8'),bola(),[[[c.side*.173,.27,-.11],[.012,.021,.021]]],.007);if(!c.tucked)racimo(shoe,flat('#ff6548'),bola(),[[[c.side*.17,.27,-.175],[.012,.021,.021]]],.007);
      if(!c.tucked){const [p,g]=enCana(c,r+.012,c.side*1.25,.33);add(shoe,cubo(5),cr,p,[.05,.036,.02],g,.06);add(shoe,bola(.017),flat('#ffc93c'),[p[0]+Math.sin(g[1])*.02,p[1],p[2]+Math.cos(g[1])*.02],[],[],.1)}
    }},
    constelacion:{lift:.08,draw(c){
      const oro=metal('#ffd75e','or'),r=lunar(c,oro),{shoe}=c;
      horma(shoe,c.accent,[[.24,.195,.12,.29],[.338,.176,.12,.25]],{a:.02,b:.165,n:2.4,nb:3});
      const uno=[[c.side*.187,.225,.16],[c.side*.178,.295,.06],[c.side*.176,.235,-.05],[c.side*.166,.3,-.16]];
      if(c.tucked)add(shoe,estrella(.05),oro,[c.side*.192,.215,.195],[],[0,PI/2,0],.1);else racimo(shoe,oro,estrella(1,.45,.45),uno.map((p,i)=>[p,i%2?.034:.046,[0,PI/2,0]]),.006);
      // Líneas que unen las estrellas.
      if(!c.tucked)racimo(shoe,oro,disco(.0065,1,6),uno.slice(1).map((p,i)=>{const q=uno[i],dy=p[1]-q[1],dz=p[2]-q[2];return [[(p[0]+q[0])/2+c.side*-.002,(p[1]+q[1])/2,(p[2]+q[2])/2],[1,Math.hypot(dy,dz),1],[Math.atan2(dz,dy),0,0]]}));
      if(!c.tucked){const [p,g]=enCana(c,r+.02,c.side*1.25,.335);add(shoe,estrella(.066),oro,p,[],g,.1)}
    }},
    bobina:{lift:.06,draw(c){
      const {shoe,material,accent}=c,cobre=metal('#f08a4b','cr'),r=c.short?.19:.158;
      suela(c,c.sole,.12,{k:1.03});pala(c,material,[[-.255,.14,.05,.26],[-.1,.155,.05,.29],[.05,.155,.05,.27],[.17,.172,.05,.215],[.31,.155,.05,.185]]);
      horma(shoe,cobre,[[.2,.18,.06,.215],[.318,.162,.06,.19]],{a:.02,b:.14,nb:3});
      // Hilo de cobre enrollado: en la suela siempre; en la caña, si se ve.
      const hilo=[];for(let i=0;i<9;i++)hilo.push([[c.side*.168,.092,-.2+i*.045],[1,1,1],[.18,0,0]]);racimo(shoe,cobre,palo(.0185,.07),hilo,.006);
      if(!c.tucked){cana(c,material,.42,{r});racimo(shoe,cobre,new THREE.TorusGeometry(1,.105,8,28),[0,1,2,3].map(i=>[[0,.262+c.lift+i*.036,EJE],[r-.006,r-.006,r-.006],[PI/2,.0,0]]),.006);aro(c,accent,.41,r,.022)}
      const rayo=plano([[.012,.075],[-.045,-.01],[-.006,-.01],[-.024,-.075],[.048,.018],[.006,.018],[.04,.075]],.022);
      if(c.tucked)add(shoe,rayo,flat('#8fe3ff'),[c.side*.12,.245,.215],[.7,.7,1],[-.9,c.side*.5,0],.12);else{const [p,g]=enCana(c,r+.038,c.side*1.25,.325);add(shoe,rayo,flat('#8fe3ff'),p,[1.05,1.05,1],g,.12)}
    }},
    iman:{lift:.07,draw(c){
      const {shoe,material,accent}=c,polo=metal('#e9eef5','cr');
      suela(c,c.sole,.125,{k:1});pala(c,material,[[-.25,.135,.05,.26],[-.1,.15,.05,.285],[.05,.15,.05,.265],[.17,.167,.05,.212],[.305,.15,.05,.18]]);
      boca(c,accent,.27,.122,.032);
      // Imán de herradura en el costado, con las puntas hacia el suelo.
      const s=new THREE.Shape();s.absarc(0,0,.115,0,PI);s.lineTo(-.115,-.05);s.lineTo(-.045,-.05);s.lineTo(-.045,0);s.absarc(0,0,.045,PI,0,true);s.lineTo(.045,-.05);s.lineTo(.115,-.05);
      const G=new THREE.ExtrudeGeometry(s,{depth:.045,bevelEnabled:true,bevelThickness:.01,bevelSize:.008,bevelSegments:2,curveSegments:14});G.translate(0,-.03,-.0225);
      const mx=c.side*(c.tucked?.268:.194);add(shoe,G,accent,[mx,.215,-.02],[],[0,PI/2,0],.045);racimo(shoe,polo,cubo(6),[-1,1].map(k=>[[mx,.105,-.02+k*.08],[.036,.045,.044]]),.007);
      if(c.tucked)add(shoe,cubo(5),polo,[c.side*.2,.09,-.02],[.06,.026,.05],[],.05);
      horma(shoe,accent,[[.205,.173,.06,.21],[.312,.156,.06,.185]],{a:.02,b:.13,nb:3});
      // Clavos y tuercas que se le pegan a la puntera.
      racimo(shoe,polo,disco(1,1,6),[[[.055,.285,.225],[.034,.022,.034],[.5,0,-.3]],[[-.06,.285,.205],[.028,.02,.028],[.2,0,.45]]],.006);racimo(shoe,polo,cono(.014,.09,7),[[[0,.3,.255],1,[.95,.5,0]]],.005);
      cordones(c,mat('#fffdf7'),2,{y:.262,z:.105});
    }},
    // ---- premios de nivel ----
    garras:{lift:.02,draw(c){
      zarpa(c,3,.078);
      racimo(c.shoe,mat('#fff3d6'),cono(.042,.12,10),[-1,0,1].map(i=>[[i*.122,.09,.385-Math.abs(i)*.03],1,[PI/2+.25,0,-i*.18]]),.007);
      // Crestas del empeine y mechones del tobillo.
      racimo(c.shoe,c.accent,cono(.04,.09,8),[[[0,.278,.17],1,[.5,0,0]],[[-.085,.255,.15],.85,[.5,0,.4]],[[.085,.255,.15],.85,[.5,0,-.4]]],.007);
      if(!c.tucked){const r=c.short?.175:.145;pelusa(c,c.material,.335,r-.01,.055,12);aro(c,c.accent,.272,r-.004,.024)}
    }},
    'patitas-gato':{lift:.02,draw(c){
      zarpa(c,4,.063);
      // Rayas atigradas y cascabel.
      racimo(c.shoe,c.accent,bola(),[-1,1].flatMap(s=>[-.13,-.03,.07].map(z=>[[s*.176,.2,z],[.014,.058,.02],[0,0,s*.16]])));racimo(c.shoe,c.accent,bola(),[[[0,.268,.16],[.017,.012,.055],[.35,0,0]],[[-.055,.258,.165],[.014,.012,.042],[.35,0,.2]],[[.055,.258,.165],[.014,.012,.042],[.35,0,-.2]]]);
      if(!c.tucked){const r=c.short?.17:.142;pelusa(c,mat('#fff8ec'),.32,r-.01,.05,12);aro(c,mat('#e5383b'),.268,r-.002,.02);const oro=metal('#ffd75e','or');add(c.shoe,bola(.042),oro,[c.side*.09,.252+c.lift,EJE+r+.02],[],[],.08);racimo(c.shoe,flat(INK),cubo(3),[[[c.side*.09,.24+c.lift,EJE+r+.06],[.026,.006,.006]]])}
    }},
    neon:{lift:.09,draw(c){
      const {shoe,material,accent}=c,luz=['#5ff0ff','#ff5fd2','#ffe45f','#6bff9c'];
      horma(shoe,mat('#1f2430'),[[-.29,.162,-.004,.195],[-.05,.16,-.004,.175],[.16,.19,-.004,.165],[.33,.172,.012,.165]],{n:7,nb:7,b:.15,a:.12});
      // Tramos de luz alrededor de la suela.
      luz.forEach((k,i)=>{const z=-.195+i*.125;racimo(shoe,flat(k),cubo(5),[-1,1].map(s=>[[s*(.158+(i===3?.018:i===2?.016:0)),.085,z],[.018,.034,.05]]),.006)});
      racimo(shoe,flat(luz[0]),cubo(5),[[[0,.09,.318],[.075,.03,.022]]],.006);racimo(shoe,flat(luz[1]),cubo(5),[[[0,.095,-.282],[.075,.034,.018]]],.006);
      pala(c,material,[[-.25,.135,.06,.255],[-.1,.15,.06,.28],[.05,.152,.06,.262],[.17,.168,.06,.21],[.305,.15,.06,.18]]);
      if(!c.tucked)horma(shoe,accent,[[.02,.158,.12,.283],[.1,.164,.12,.258]].map(([z,w,a,b])=>[z,w,a+c.lift*.7,b+c.lift]),{a:.012,b:.012,nb:3});
      boca(c,accent,.268,.122,.034);if(!c.tucked)racimo(shoe,flat(luz[0]),cubo(5),[[[c.side*.153,.275,-.1],[.01,.013,.055],[.25,0,0]],[[c.side*.149,.315,-.11],[.01,.013,.045],[.25,0,0]]],.005);
    }},
    disco:{lift:.1,draw(c){
      const {shoe,material,accent}=c,azul=rand(77),tonos=['#ffffff','#dfe6f2','#b9c6de','#f3d6ff','#c9f3ff','#ffe3f1','#8f9cb8'];
      const espejo=metal('#ffffff','cr',paint((x,S)=>{x.fillStyle='#7f8bab';x.fillRect(0,0,S,S);const n=14,m=4;for(let i=0;i<n;i++)for(let j=0;j<m;j++){x.fillStyle=tonos[Math.floor(azul()*tonos.length)];x.fillRect(i*S/n+1.5,j*S/m+4,S/n-3,S/m-8)}},256));
      // Plataforma y tacón de espejitos.
      horma(shoe,espejo,[[.02,.155,-.004,.135],[.16,.172,-.004,.135],[.32,.158,-.004,.135]],{a:.05,b:.15,n:7,nb:7});horma(shoe,espejo,[[-.27,.128,-.004,.215],[-.17,.128,-.004,.21],[-.09,.12,-.004,.2]],{a:.09,b:.05,n:7,nb:7});
      horma(shoe,material,[[-.265,.13,.2,.345],[-.12,.14,.18,.37],[.03,.145,.125,.345],[.16,.158,.12,.275],[.312,.142,.12,.225]],{b:.15});
      if(!c.tucked)horma(shoe,accent,[[.0,.151,.17,.374],[.075,.154,.15,.342]],{a:.012,b:.012,nb:3});boca(c,accent,.262,.12,.026);
      if(!c.tucked)add(shoe,estrella(.062),metal('#ffd75e','or'),[c.side*.158,.265,.04],[],[0,PI/2,0],.1);
      lazo(shoe,accent,[0,.29,.19],1.15,[-.8,0,0]);
    }},
    cohete:{lift:.07,draw(c){
      const {shoe,material,accent}=c,cr=metal('#dfe5ee','cr');
      suela(c,c.sole,.12,{k:1,l:.29});pala(c,material,[[-.25,.14,.05,.27],[-.1,.155,.05,.29],[.05,.155,.05,.27],[.17,.165,.05,.225],[.28,.15,.05,.2]],{n:2.4});
      // Punta de cohete, ojo de buey y aletas.
      horma(shoe,accent,[[.18,.178,.085,.3],[.29,.14,.095,.27],[.41,.055,.13,.215]],{a:.02,b:.07,n:2.2,nb:2.6});
      // Con pernera larga el ojo de buey va en la nariz, delante del bajo.
      const ventana=c.tucked?[c.side*.156,.194,.222]:[c.side*.166,.225,.06];
      add(shoe,new THREE.TorusGeometry(.046,.014,8,20),cr,ventana,[],[0,PI/2,0],.06);
      add(shoe,bola(.04),flat('#7fd8ff'),ventana,[.35,1,1]);
      const G=plano([[.05,.075],[-.1,.075],[-.185,-.05],[-.145,-.075],[.02,-.045]],.03);if(!c.tucked)racimo(shoe,accent,G,[[[c.side*.182,.15,-.07],1,[0,-PI/2,0]]],.008);
      // Tobera y fuego por detrás.
      const T=new THREE.CylinderGeometry(.05,.082,.1,16);T.rotateX(PI/2);racimo(shoe,cr,T,[[[0,.16,-.29]]],.008);
      const F=(k,r,h)=>{const q=cono(r,h,12);q.rotateX(-PI/2);racimo(shoe,flat(k),q,[[[0,.16,-.33-h/2]]],r>.05?.008:0)};F('#ff6b2c',.085,.2);
      racimo(shoe,flat('#ffd84d'),bola(),[[[0,.16,-.385],[.05,.05,.07]]]);
      const r=cana(c,material,.42);if(r){aro(c,accent,.405,r+.002,.024);aro(c,cr,.31,r-.004,.014)}
    }},
    alas:{lift:.06,draw(c){
      const {shoe,material,accent}=c,oro=metal('#ffd75e','or'),pluma=mat('#fffdf7');
      suela(c,oro,.075,{k:.98});suela(c,c.sole,.11,{k:.95,l:.31,t:-.27,y:.03});pala(c,material,[[-.25,.135,.04,.26],[-.1,.15,.04,.29],[.05,.15,.04,.27],[.17,.163,.04,.21],[.31,.14,.04,.17]],{b:.16});
      horma(shoe,oro,[[.215,.17,.06,.195],[.316,.146,.06,.17]],{a:.02,b:.15,nb:3});
      const r=cana(c,material,.4);if(r){aro(c,oro,.385,r,.022)}
      // Ala del costado: tres hileras de plumas que suben hacia atrás. Con pantalón largo nace del borde de la suela.
      const x=c.side*(r?r+.012:.252),y=r?.27+c.lift:.15,W=new THREE.Group();W.position.set(x,y,r?.07:.1);W.rotation.set(0,-PI/2,0);W.scale.setScalar(r?1.25:1);shoe.add(W);
      const f=[[.2,.45,.036],[.165,.9,.036],[.125,1.35,.034]];racimo(W,pluma,bola(),f.map(([h,a,g],i)=>[[-Math.cos(a)*-h*-.9,Math.sin(a)*h*.8+.01,0],[h*.78,g,.022+i*.003],[0,0,-a]]),.008);
      racimo(W,accent,bola(),f.map(([h,a,g],i)=>[[-Math.cos(a)*h*.42,Math.sin(a)*h*.4+.01,c.side*-.014],[h*.42,g*.72,.022],[0,0,-a]]),.005);
      add(W,bola(.042),oro,[.012,.012,0],[1,1,.8],[],.07);
    }},
    // ---- legendarias ----
    volcan:{lift:.08,draw(c){
      const {shoe,accent}=c,oro=metal('#ffd75e','or'),azar=rand(4242);
      const roca=mat(null,paint((x,S)=>{x.fillStyle=c.color;x.fillRect(0,0,S,S);for(let i=0;i<26;i++){x.fillStyle=i%2?shade(c.color,1.5):shade(c.color,.7);x.globalAlpha=.5;x.beginPath();x.arc(azar()*S,azar()*S,S*(.03+azar()*.06),0,7);x.fill()}x.globalAlpha=1;x.lineCap=x.lineJoin='round';
        const g=[];for(let i=0;i<6;i++){const p=[[S*(i+.3)/6,S*(.05+azar()*.2)]];for(let k=0;k<4;k++){const u=p.at(-1);p.push([u[0]+(azar()-.45)*S*.17,u[1]+S*(.13+azar()*.09)])}g.push(p)}
        for(const [w,k] of [[S*.05,'#c8261c'],[S*.03,'#ff7a1f'],[S*.012,'#ffe27a']]){x.strokeStyle=k;x.lineWidth=w;for(const p of g){x.beginPath();p.forEach((q,i)=>i?x.lineTo(...q):x.moveTo(...q));x.stroke()}}},256));
      // Suela de lava bajo placas de roca.
      suela(c,flat('#ff8a2a'),.12,{k:.99});racimo(shoe,c.material,new THREE.DodecahedronGeometry(1,0),[-1,1].flatMap(s=>[-.2,-.075,.055,.19].map((z,i)=>[[s*(.155+(i>1?.02:0)),.055,z],[.042,.06,.052],[i,i*2,s]])).concat([[[0,.05,.3],[.075,.055,.04],[0,0,.3]],[[0,.055,-.262],[.075,.06,.036],[0,0,.2]]]),.007);
      pala(c,roca,[[-.255,.142,.03,.26],[-.1,.158,.03,.29],[.05,.158,.03,.27],[.17,.176,.03,.225],[.315,.158,.03,.195]],{n:3});
      horma(shoe,oro,[[.225,.183,.06,.215],[.324,.165,.06,.19]],{a:.015,b:.145,nb:3});
      racimo(shoe,flat('#ffb13d'),new THREE.OctahedronGeometry(1,0),[[[0,.325,.165],[.032,.062,.032],[-.25,0,0]],[[-.07,.298,.155],[.024,.044,.024],[-.2,0,.35]],[[.07,.298,.155],[.024,.044,.024],[-.2,0,-.35]]],.008);
      const r=cana(c,roca,.41);if(r){aro(c,oro,.4,r+.002,.026);aro(c,oro,.255,r*.95,.017);
        // Cristales de magma en el costado.
        const e=(a,y,s,k)=>[enCana(c,r+.012,c.side*a,y)[0],[s*.5,s,s*.5],[0,0,-c.side*k]];racimo(shoe,flat('#ff8a2a'),new THREE.OctahedronGeometry(1,0),[e(1.25,.34,.075,.3),e(1.7,.325,.058,.45),e(.85,.32,.052,.35)],.009)}
    }},
    aurora:{lift:.1,draw(c){
      const {shoe,material,accent}=c,holo=metal('#f6f6f6','ho'),oro=metal('#ffd75e','or'),pico=(p,s,g)=>[p,s,g];
      // Tacón de cristal, plataforma y zapato holográfico.
      racimo(shoe,holo,new THREE.CylinderGeometry(.095,.06,.21,6),[[[0,.104,-.175]]],.008);
      horma(shoe,holo,[[.03,.135,-.004,.075],[.16,.158,-.004,.075],[.325,.14,-.004,.075]],{a:.06,b:.15,n:7,nb:7});
      horma(shoe,material,[[-.265,.13,.2,.345],[-.12,.14,.175,.37],[.03,.142,.09,.335],[.16,.155,.06,.24],[.325,.13,.06,.17]],{b:.17});
      horma(shoe,oro,[[.215,.158,.065,.206],[.331,.135,.065,.175]],{a:.015,b:.16,n:2.7,nb:3});
      racimo(shoe,holo,new THREE.OctahedronGeometry(1,0),[pico([0,.31,.175],[.034,.075,.034],[-.35,0,0]),pico([-.062,.28,.175],[.025,.052,.025],[-.3,0,.45]),pico([.062,.28,.175],[.025,.052,.025],[-.3,0,-.45])],.008);
      if(!c.tucked)racimo(shoe,oro,estrella(1,.42,.4),[[[c.side*.148,.265,.04],.046,[0,PI/2,0]],[[c.side*.143,.3,-.07],.032,[0,PI/2,0]]],.006);
      if(!c.tucked){const r=c.short?.18:c.tights?.165:.15;cana(c,material,.34,{r,abajo:.2});aro(c,oro,.265,r*.93,.018);
        // Corona de hielo alrededor del tobillo.
        racimo(shoe,holo,new THREE.OctahedronGeometry(1,0),corona(9,(a,i)=>[[Math.sin(a)*(r+.004),.325+c.lift,EJE+Math.cos(a)*(r+.004)],[.034,i%2?.06:.085,.024],[0,a,0]]),.008)}
    }}
  };
  for(const p of Object.values(piezas)){const dibuja=p.draw;p.draw=c=>{c.shoe.userData.mallas=c.tights;dibuja(c)}}
  return piezas;

  // Zueco de madera de una pieza, con la punta hacia arriba.
  function zueco(c){
    const madera=c.material;
    horma(c.shoe,madera,[[-.27,.14,.035,.2],[-.1,.15,.045,.215],[.03,.154,.05,.25],[.16,.166,.04,.265],[.29,.135,.07,.23],[.405,.05,.17,.265]],{a:.11,b:.07,n:2.5,nb:3.4});
    racimo(c.shoe,mat(shade(c.color,.62)),cubo(6),[[[0,.035,-.165],[.135,.04,.085]],[[0,.035,.13],[.15,.04,.075]]],.007);
    if(!c.tucked){aro(c,mat(shade(c.color,.62)),.2,.122,.022)}
  }
  // Pantufla mullida: cuerpo gordo, suela blanda y cuello de pelusa.
  function pantufla(c){
    suela(c,c.accent,.07,{k:1.08,l:.335,t:-.285});
    horma(c.shoe,c.material,sube(c.lift,[[-.27,.16,.03,.235],[-.1,.172,.03,.26],[.05,.18,.03,.27],[.2,.2,.03,.3],[.365,.175,.03,.25]]),{a:.13,b:.19,n:2.2,nb:3.5});
    if(!c.tucked)pelusa(c,mat('#fff8ec'),.275,.135,.05,11);
  }
  // Zarpa: cuerpo peludo y n dedos redondos.
  function zarpa(c,n,r){
    suela(c,c.accent,.05,{k:1,l:.3});
    horma(c.shoe,c.material,sube(c.lift,[[-.265,.155,.0,.235],[-.1,.168,.0,.265],[.06,.17,.0,.26],[.19,.18,.0,.22],[.3,.16,.0,.17]]),{a:.13,b:.15,n:2.3,nb:3.5});
    racimo(c.shoe,c.material,sphere(1,18,12),Array.from({length:n},(_,i)=>{const u=i-(n-1)/2;return [[u*r*1.56,r*.98,.285-Math.abs(u)*.022],[r,r,r*1.12]]}),.008);
  }
  // Bota campera: punta afilada, tacón inclinado y ribete.
  function campera(c){
    const cuero=mat('#3a2a20');
    horma(c.shoe,cuero,[[-.07,.12,.05,.1],[.03,.14,.0,.055],[.17,.168,-.004,.05],[.3,.11,-.004,.05],[.385,.05,-.004,.05]],{a:.03,b:.06,n:7,nb:7});racimo(c.shoe,cuero,new THREE.CylinderGeometry(.125,.105,.115,16),[[[0,.054,-.165],[1,1,.84]]],.007);
    pala(c,c.material,[[-.25,.13,.05,.25],[-.1,.145,.05,.29],[.04,.146,.0,.262],[.16,.16,-.01,.2],[.28,.112,-.01,.155],[.375,.045,-.01,.11]],{b:.07});
    horma(c.shoe,c.accent,[[.215,.151,.05,.193],[.3,.103,.05,.16],[.385,.05,.05,.12]],{a:.012,b:.06,nb:3});
    horma(c.shoe,c.accent,[[-.256,.136,.1,.24],[-.18,.144,.1,.21]],{a:.1,b:.02,nb:3});
  }
  // Boca de la caña campera: sube a los lados y baja en pico por delante y por detrás.
  function pico(a){return Math.sin(a)**2*.045-.02}
};
