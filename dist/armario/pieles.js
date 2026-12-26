// Pieles con dibujo (pecas, vitíligo, metal…). Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// Cada piel con detalle es un solo lienzo de 512: arriba (CABEZA filas), la vuelta entera de la cabeza; debajo, una tira que sirve
// para brazos, manos, piernas y tripa. El color se calcula en 3D, así que no hay costuras ni estirones. El lienzo se pinta una
// vez por piel y se guarda; la textura se crea en cada avatar (se destruye con él).
export default kit=>{
  const {THREE,mat,metal,rand,onHead,HEAD}=kit,S=512,CABEZA=320,TIRA=S-CABEZA,LARGO=.78,RADIO=.1,TAU=Math.PI*2;
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),clamp=t=>t<0?0:t>1?1:t,paso=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
  // o = color que se está pintando. pon lo fija; mezcla lo acerca a otro.
  const o=[0,0,0],pon=c=>{o[0]=c[0];o[1]=c[1];o[2]=c[2]},mezcla=(c,t)=>{if(t>0)for(let i=0;i<3;i++)o[i]+=(c[i]-o[i])*t};
  const rampa=(colores,t)=>{t=clamp(t)*(colores.length-1);const i=Math.min(colores.length-2,Math.floor(t));pon(colores[i]);mezcla(colores[i+1],t-i)};

  // Ruido suave en 3D (0 a 1) y celdas (grietas, facetas): iguales siempre.
  const azar=rand(4127),TABLA=Float32Array.from({length:4096},azar),hash=(x,y,z)=>TABLA[(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&4095];
  const ruido=(x,y,z)=>{const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);x-=i;y-=j;z-=k;x*=x*(3-2*x);y*=y*(3-2*y);z*=z*(3-2*z);
    const f=(b,c)=>{const p=hash(i,j+b,k+c);return p+(hash(i+1,j+b,k+c)-p)*x},a=f(0,0),b=f(1,0),c=f(0,1),d=f(1,1),m=a+(b-a)*y;return m+(c+(d-c)*y-m)*z};
  const nube=(x,y,z)=>ruido(x,y,z)*.6+ruido(x*2.1+5,y*2.1,z*2.1)*.28+ruido(x*4.3,y*4.3+9,z*4.3)*.12;
  const celda={borde:0,id:0};
  function celdas(x,y,z){
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);let d1=9,d2=9,id=0;
    for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(let c=-1;c<2;c++){const p=i+a,q=j+b,r=k+c,dx=p+.15+.7*hash(p,q,r)-x,dy=q+.15+.7*hash(p+31,q,r)-y,dz=r+.15+.7*hash(p,q+47,r)-z,d=dx*dx+dy*dy+dz*dz;if(d<d1){d2=d1;d1=d;id=hash(p,q,r+71)}else if(d<d2)d2=d}
    celda.borde=Math.sqrt(d2)-Math.sqrt(d1);celda.id=id;return celda;
  }

  // Punto de la cabeza que hay en (u, v) del lienzo: u da la vuelta (0,25 = cara), v baja de la coronilla (0) a la barbilla (1).
  const P=[0,0,0],enCabeza=(u,v)=>{const s=Math.sin(v*Math.PI),x=-Math.cos(u*TAU)*s,y=Math.cos(v*Math.PI),z=Math.sin(u*TAU)*s,n=HEAD.n,t=(Math.abs(x/HEAD.a)**n+Math.abs(y/HEAD.b)**n+Math.abs(z/HEAD.c)**n)**(-1/n);P[0]=x*t;P[1]=y*t;P[2]=z*t;return P};
  const giro=(x,z)=>(Math.atan2(z,-x)/TAU+1)%1,altura=(x,y,z)=>Math.atan2(Math.hypot(x,z),y)/Math.PI;

  // Pinta el lienzo. f(x,y,z,tira) deja el color en «o»: en la cabeza, el punto real; en la tira, uno a escala k lejos de ella.
  // encima(l) añade motas con l.cara(x,y,r,color), l.vuelta(u,v,r,color) y l.tira(u,s,r,color).
  // Pintarlo entero de una vez bloqueaba el móvil casi medio segundo por piel: se pinta por filas, y listo() lo reparte en ratos cortos
  // antes de que haga falta. Quien no pueda esperar lo termina en el acto.
  const hechos={},obras={},COLUMNAS=[];
  const lienzo=(id,f,encima,k)=>{if(!hechos[id])for(const obra=obras[id]||=pintar(id,f,encima,k);!obra.next().done;);return hechos[id]};
  // Va de una en una; la que lleva puesta el muñeco que se está mirando (ya) pasa delante de las de las cartas.
  const cola=new Map();let pintando=false;
  const reparte=(id,ya,...datos)=>{
    let e=cola.get(id);if(!e){e={ya,datos};e.fin=new Promise(fin=>{e.avisa=fin});cola.set(id,e)}e.ya||=ya;
    if(!pintando){pintando=true;tanda()}return e.fin;
  };
  function tanda(){
    const fin=performance.now()+10;
    while(cola.size&&performance.now()<fin){
      const [id,e]=[...cola].find(([,e])=>e.ya)||cola.entries().next().value;
      try{while(!hechos[id]&&performance.now()<fin)(obras[id]||=pintar(id,...e.datos)).next()}catch{hechos[id]||=null;cola.delete(id);e.avisa();continue}
      if(hechos[id]){cola.delete(id);e.avisa()}
    }
    if(cola.size)setTimeout(tanda);else pintando=false;
  }
  function* pintar(id,f,encima,k=2){
    // Lo que depende solo de la columna se calcula una vez para todas las pieles.
    const N=HEAD.n;if(!COLUMNAS.length)for(let i=0;i<S;i++){const x=-Math.cos((i+.5)/S*TAU),z=Math.sin((i+.5)/S*TAU);COLUMNAS.push([x,z,Math.abs(x/HEAD.a)**N+Math.abs(z/HEAD.c)**N])}
    const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d'),img=g.createImageData(S,S),d=img.data;let n=0;
    const punto=i=>{d[i]=o[0];d[i+1]=o[1];d[i+2]=o[2];d[i+3]=255};
    for(let j=0;j<CABEZA;j++){
      const v=(j+.5)/CABEZA*Math.PI,s=Math.sin(v),y=Math.cos(v),sn=s**N,yn=Math.abs(y/HEAD.b)**N;
      for(let i=0;i<S;i++,n+=4){const c=COLUMNAS[i],t=(c[2]*sn+yn)**(-1/N);f(c[0]*s*t,y*t,c[1]*s*t,0);punto(n)}
      if(j%4===3)yield;
    }
    // La tira da la vuelta a un brazo: con la cuarta parte de columnas sobra.
    for(let j=0;j<TIRA;j++)for(let i=0;i<S;i+=4){const a=(i+2)/S*TAU,s=(j+.5)/TIRA*LARGO;f(-Math.cos(a)*RADIO*k+4,-s*k,Math.sin(a)*RADIO*k,s||.001);for(let q=0;q<4;q++,n+=4)punto(n);if(i===S-4&&j%8===7)yield}
    g.putImageData(img,0,0);
    if(encima){
      const forma=(x,y,ax,ay,color,dibuja,giroForma)=>{for(const lado of [-S,0,S]){if(x+lado<-60||x+lado>S+60)continue;g.setTransform(ax,0,0,ay,x+lado,y);g.rotate(giroForma);g.fillStyle=color;g.beginPath();dibuja(g);g.fill()}g.setTransform(1,0,0,1,0,0)};
      const bola=r=>q=>q.arc(0,0,r,0,TAU);
      const vuelta=(u,v,r,color,figura=bola(r),a=0)=>{const p=[...enCabeza(u,v)],e=.004,h=[...enCabeza(u+e,v)],w=[...enCabeza(u,v+e)],L=(m,q)=>Math.hypot(m[0]-q[0],m[1]-q[1],m[2]-q[2]);forma(u*S,v*CABEZA,e*S/L(h,p),e*CABEZA/L(w,p),color,figura,a)};
      const l={g,vuelta,cara:(x,y,r,color,figura,a)=>{const [,,z]=onHead(x,y);vuelta(giro(x,z),altura(x,y,z),r,color,figura,a)},
        tira:(u,s,r,color,figura=bola(r),a=0)=>{g.save();g.beginPath();g.rect(0,CABEZA+2,S,TIRA);g.clip();forma(u*S,CABEZA+s/LARGO*TIRA,S/(TAU*RADIO),TIRA/LARGO,color,figura,a);g.restore()}};
      encima(l);
    }
    delete obras[id];hechos[id]=c;
  }
  const textura=c=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.anisotropy=4;return t};

  // Coloca el lienzo sobre toda la piel del muñeco: cada punto coge el color del sitio donde está (así párpados y orejas casan).
  function vestir({model,body,head,arms,legs}){
    model.updateWorldMatrix(true,true);const v=new THREE.Vector3(),inv=new THREE.Matrix4(),mallas=[];
    const sitio=new Map([[head,'cabeza']]);for(const {arm,fore,hand} of arms){sitio.set(arm,0);sitio.set(fore,.3);sitio.set(hand,.5)}for(const leg of legs)sitio.set(leg,0);
    model.traverse(m=>{if(m.isMesh&&m.material?.name==='piel'&&m.geometry.index)mallas.push(m)});
    for(const mesh of mallas){
      let hueso=mesh.parent;while(hueso&&!sitio.has(hueso)&&hueso!==body)hueso=hueso.parent;
      const donde=sitio.has(hueso)?sitio.get(hueso):'tripa';inv.copy((hueso||model).matrixWorld).invert().multiply(mesh.matrixWorld);
      const vieja=mesh.geometry,pos=vieja.attributes.position,uv0=vieja.attributes.uv,uv=[],polos=[];let desfase=null;
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i).applyMatrix4(inv);const u=giro(v.x,v.z),polo=Math.hypot(v.x,v.z)<1e-3;
        if(polo)polos.push(i);else if(desfase===null&&uv0)desfase=u-uv0.getX(i);
        const y=donde==='cabeza'?altura(v.x,v.y,v.z)*CABEZA:CABEZA+3+clamp((donde==='tripa'?1.02-v.y:donde-v.y)/LARGO)*(TIRA-4);
        uv.push(u,1-Math.min(y,donde==='cabeza'?CABEZA-2:S-1)/S);
      }
      for(const i of polos)uv[i*2]=(uv0?uv0.getX(i):0)+(desfase||0);
      // Los triángulos que cruzan el final del lienzo llevan sus puntos repetidos una vuelta más allá.
      const orden=[...vieja.index.array],extra=[],copia=new Map();
      for(let t=0;t<orden.length;t+=3){
        const max=Math.max(uv[orden[t]*2],uv[orden[t+1]*2],uv[orden[t+2]*2]);
        for(let q=t;q<t+3;q++){const i=orden[q],saltos=Math.round(max-uv[i*2]);if(!saltos)continue;const clave=i+':'+saltos;if(!copia.has(clave)){copia.set(clave,pos.count+extra.length);extra.push(i);uv.push(uv[i*2]+saltos,uv[i*2+1])}orden[q]=copia.get(clave)}
      }
      const nueva=new THREE.BufferGeometry();
      for(const nombre of ['position','normal']){const a=vieja.attributes[nombre].array,b=new Float32Array(a.length+extra.length*3);b.set(a);extra.forEach((i,n)=>{for(let q=0;q<3;q++)b[a.length+n*3+q]=a[i*3+q]});nueva.setAttribute(nombre,new THREE.BufferAttribute(b,3))}
      nueva.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));nueva.setIndex(orden);mesh.geometry=nueva;
    }
  }
  // Una piel con lienzo: brillo = '' (cómic), 'cr' (metal pulido) u 'ho' (holograma); luz = cuánto brilla por sí misma.
  const piel=(id,f,{encima,k,brillo='',luz=0,mas}={})=>({material(){
    const t=textura(lienzo(id,f,encima,k));if(brillo)return metal('#ffffff',brillo,t);
    const m=mat(null,t);if(luz){m.emissive.set('#ffffff');m.emissiveMap=t;m.emissiveIntensity=luz}return m;
  },listo:ya=>hechos[id]?null:reparte(id,ya,f,encima,k),draw(ctx){vestir(ctx);mas?.(ctx)}});

  // Sitios de la cara: libre = lejos de ojos y boca; cerca(a,b,r) = mancha suave de radio r alrededor de (a, b), solo delante.
  const libre=(x,y,m=0)=>Math.hypot((Math.abs(x)-.215)/(.12+m),(y+.02)/(.16+m))>1&&Math.hypot(x/(.17+m),(y+.29)/(.1+m))>1;
  const cerca=(x,y,z,a,b,r)=>z<.2?0:1-paso(.25,1,Math.hypot(x-a,y-b)/r);
  // Motas por toda la cabeza (sin tapar ojos ni boca) y por la tira de brazos y piernas.
  const motas=(semilla,n,sep,m,pinta)=>l=>{
    const pts=[],r=rand(semilla);
    for(let i=0;i<n*14&&pts.length<n;i++){const u=r(),v=Math.acos(1-2*r())/Math.PI,p=[...enCabeza(u,v)];if(p[2]>.3&&!libre(p[0],p[1],m)||pts.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<sep))continue;pts.push(p);pinta((R,c,fig,a)=>l.vuelta(u,v,R,c,fig,a),r,pts.length)}
    const w=[];for(let i=0;i<n*6&&w.length<n*.45;i++){const u=r(),s=.03+r()*(LARGO-.06);if(w.some(q=>Math.hypot(Math.min(Math.abs(u-q[0]),1-Math.abs(u-q[0]))*TAU*RADIO,s-q[1])<sep*.62))continue;w.push([u,s]);pinta((R,c,fig,a)=>l.tira(u,s,R*.62,c,fig&&(g=>{g.scale(.62,.62);fig(g)}),a),r,w.length)}
  };
  const estrella=(R,k=.28)=>g=>{for(let i=0;i<8;i++){const a=i*Math.PI/4,q=i%2?R*k:R;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}};

  // ---------- Pieles de personas
  const nata=rgb('#ffe8db'),rosa=rgb('#f58f93');
  const cafe=new THREE.Color(),CAFE='#5a3628',CAFE_LUZ=new THREE.Color('#784a35');
  const pecas=rgb('#fbcdaa'),pecasRosa=rgb('#f0a583');
  const cacao=rgb('#7c4a2f'),nubes=rgb('#f3cfb0');
  const avellana=rgb('#a56a45'),avellanaLuz=rgb('#b67a52');
  const trigo=rgb('#edbd94'),fresa=rgb('#c9787b');

  // ---------- Pieles de fantasía
  const menta=['#c4f3e0','#9fe3cb','#86d3ba'].map(rgb);
  const pino=['#edc184','#dca765','#c78c4c'].map(rgb),veta=rgb('#8f5a2c');
  const crema=rgb('#fff1dc'),sorbete=['#ff7b54','#ff5c8d','#a66bff','#2fb8d8','#2fc79a'].map(rgb);
  const marmol=['#ffffff','#f1efee','#d9dadf'].map(rgb),grisVeta=rgb('#8b92a3'),oro=rgb('#e0a62e');
  const escama=['#f7d25a','#a9d14e','#3fae7c','#23858f'].map(rgb),canto=rgb('#155a5c');
  const hielo=['#e9fbff','#bfeafc','#93d3f5','#6fb6ea'].map(rgb),blanco=rgb('#ffffff');
  const cobre=['#ffc9a0','#ffb184','#f39a68'].map(rgb),verdin=rgb('#7fe6c6');
  const roca=['#7d7280','#6b606f','#8c808c'].map(rgb),fuego=['#ffe26a','#ff9a2e','#f0501f'].map(rgb);
  const noche=['#4a3aa8','#6d4fd0','#a65fdc','#ee7fc4','#ffa3c0'].map(rgb);
  const pompa=['#ffffff','#d9f6ff','#ffe3f6','#fff6cf','#dcd2ff','#ffffff'].map(rgb);

  const aguas=rgb('#9fb4ff');
  // Los reflejos blancos de una pompa: dos comas en la frente y otra en la mejilla.
  const brillos=({head})=>{const m=kit.flat('#ffffff',.92);for(const [x,y,l,a] of [[-.42,.36,.1,-.75],[.45,-.34,.09,-.75],[.52,-.22,.012,0]])kit.add(head,kit.capsule(.02,l),m,onHead(x,y,1.006),[1,1,.35],[0,x*.9,a]).castShadow=false};

  return {
    nata:piel('nata',(x,y,z,s)=>{pon(nata);if(s)mezcla(rosa,.22*paso(.46,.62,s)+.2*(1-paso(0,.07,Math.abs(s-.3))));else{mezcla(rosa,.55*Math.max(cerca(x,y,z,.39,-.2,.24),cerca(x,y,z,-.39,-.2,.24)))}}),
    cafe:{tint(x,y,z){return cafe.set(CAFE).lerp(CAFE_LUZ,z>.25&&y>1.2?.9*(1-paso(.24,.62,Math.hypot(x*.8,y-1.75))):0)}},
    pecas:piel('pecas',(x,y,z,s)=>{pon(pecas);if(!s)mezcla(pecasRosa,.45*Math.max(cerca(x,y,z,.35,-.17,.27),cerca(x,y,z,-.35,-.17,.27)))},{encima:l=>{
      const r=rand(77),pts=[];for(let i=0;i<900&&pts.length<38;i++){const x=(r()*2-1)*.54,y=-.32+r()*.3+(r()<.18?.3:0);if(!libre(x,y,-.015)||pts.some(q=>Math.hypot(x-q[0],y-q[1])<.052))continue;pts.push([x,y]);l.cara(x,y,.01+r()*.011,r()<.5?'#c9784a':'#d98f60')}
      const w=[];for(let i=0;i<500&&w.length<44;i++){const u=r(),s=r()*.6;if(w.some(q=>Math.hypot((u-q[0])*TAU*RADIO,s-q[1])<.045))continue;w.push([u,s]);l.tira(u,s,.007+r()*.007,'#d98f60')}
    }}),
    // Vitíligo: manchas de borde nítido, en un ojo, una mejilla, la barbilla, la frente y las manos.
    vitiligo:piel('vitiligo',(x,y,z,s)=>{
      const n=nube(x*3.1+2,y*3.1,z*3.1)-.5;let m;
      if(s)m=Math.max(paso(.5,.6,s)*.34-.05,.0)+n*.9-.09;
      else m=Math.max(.24*(1-Math.hypot((x-.27)/.2,(y+.0)/.25)),.24*(1-Math.hypot((x+.2)/.22,(y+.47)/.13)),.24*(1-Math.hypot((x+.46)/.16,(y+.16)/.2)),.2*(1-Math.hypot((x+.1)/.22,(y-.42)/.17)))*(z>0?1:0)+n*.4+(ruido(x*12,y*12,z*12)-.5)*.13-(z>0?.02:.05);
      pon(cacao);mezcla(nubes,paso(-.004,.012,m))}),
    lunares:piel('lunares',(x,y,z,s)=>{pon(avellana);if(!s)mezcla(avellanaLuz,.8*cerca(x,y,z,0,-.1,.6))},{encima:l=>{
      for(const [x,y,r] of [[.17,-.215,.022],[-.37,-.21,.026],[-.43,-.3,.015],[.4,.05,.017],[-.06,.13,.016],[.36,-.36,.018],[.12,.36,.018]])l.cara(x,y,r,'#4a2817');
      for(const [u,v,r] of [[.52,.62,.022],[.7,.5,.02],[.83,.66,.024],[.97,.4,.018],[.62,.72,.016]])l.vuelta(u,v,r,'#4a2817');
      for(const [u,s,r] of [[.2,.12,.014],[.34,.24,.01],[.1,.36,.012],[.62,.18,.013],[.3,.45,.011],[.8,.4,.012],[.7,.28,.01]])l.tira(u,s,r,'#4a2817')}}),
    // Marca de nacimiento: una mancha color fresa en la sien y la mejilla, y otra más pequeña en el brazo.
    marca:piel('marca',(x,y,z,s)=>{const n=nube(x*4.2,y*4.2+3,z*4.2)-.5;pon(trigo);
      mezcla(fresa,.8*(s?paso(.0,.03,.1-Math.hypot((x-4.12)*.6,(-y/2-.37)*1.1)+n*.12):z<0?0:paso(0,.05,.25-Math.hypot((x+.45)*1.1,(y+.08)*.88)+n*.21)))}),

    menta:piel('menta',(x,y,z,s)=>rampa(menta,nube(x*2.4,y*2.4,z*2.4)*1.5-.25),{encima:motas(31,64,.13,.05,(pinta,r)=>{const R=.026+r()*.02,k=.55+r()*.35,q=r()*6;
      pinta(R,'#573325',g=>{g.moveTo(-R,-R*k*.6);g.lineTo(R*.5,-R*k);g.lineTo(R,R*k*.5);g.lineTo(-R*.5,R*k)},q)})}),
    madera:piel('madera',(x,y,z,s)=>{
      // Anillos de un tronco que pasa por detrás, y un nudo en la mejilla y otro en la frente que apartan la veta.
      const nudo=s?9:z>.1?Math.min(Math.hypot(x-.42,(y+.27)*.8),Math.hypot(x+.3,(y-.37)*.8)):9,w=ruido(x*2.2,y*.9,z*2.2)*.34,q=1-paso(.03,.2,nudo),a=((s?Math.hypot(x-2.7,z-1.7):Math.hypot(x+2,z-.9))+w)*(s?9:8),t=a*(1-q)+nudo*26*q,l=Math.abs(t%1-.5)*2;
      rampa(pino,ruido(x*14,y*1.3,z*14)*.55+l*.45);mezcla(veta,.75*paso(.74,.95,l));if(nudo<.045)mezcla(veta,.9*(1-paso(.028,.045,nudo)))},{k:3}),
    cebra:piel('cebra',(x,y,z,s)=>{
      const w=(nube(x*2.1,y*2.1,z*2.1)-.5)*1.5,ojos=s||z<.2?0:Math.max(1-Math.min(Math.hypot((Math.abs(x)-.23)/.24,(y+.07)/.32),Math.hypot(x/.26,(y+.29)/.17)),0);
      const t=s?Math.sin(y*11+w*2.2):Math.sin(y*17+.5-Math.abs(x)*8*(z>-.2?1:-.4)+w*2.6);
      const a=paso(.06,.2,t-ojos*2.4);if(a){rampa(sorbete,s?.25+s*1.1:.5-y*.9);const [p,q,r]=o;pon(crema);mezcla([p,q,r],a)}else pon(crema)}),
    escamas:piel('escamas',(x,y,z,s)=>{
      // Filas de tejas redondas; hacia la coronilla y la barbilla se funden en liso para que no se amontonen.
      const u=s?giro(x-4,z):giro(x,z),v=s?s/.052:altura(x,y,z)*17,N=s?8:28;let fila=Math.floor(v),h=v-fila,p=u*N+(fila%2?.5:0),m=p-Math.floor(p)-.5;
      const arco=Math.sqrt(Math.max(0,.25-m*m))*2,dentro=h<arco*.92,f2=dentro?fila:fila+1,h2=dentro?h/(arco*.92+.001):h;
      const tono=s?.25+s*.9:clamp(.42-y*.0+Math.abs(x)*.55-(z>.3?.35*(1-paso(.1,.5,Math.hypot(x,y+.12))):0)+(z<0?.35:0));
      rampa(escama,tono+(hash(f2,Math.floor(u*N+(f2%2?.5:0)),3)-.5)*.22);
      const liso=s?1:paso(.6,1.1,Math.min(v,17-v)/3);mezcla(canto,.62*liso*(dentro?paso(.72,1,h2):.55*(1-paso(0,.35,h-arco*.92))))}),
    marmol:piel('marmol',(x,y,z,s)=>{
      // Vetas en diagonal que cruzan la piedra entera: las grises, anchas y difusas; la de oro, fina. Se apagan entre los ojos y en la boca.
      const w=nube(x*1.5+3,y*1.5,z*1.5),q=ruido(x*6,y*6,z*6)*.35,a=Math.abs(Math.sin((x*1.2+y*1.7+z*.5)*2.1+w*5+q)),b=Math.abs(Math.sin((x*1.5-y*1.1+z*.6)*1.5+w*3.4+q+.9)),centro=!s&&z>.2?paso(.22,.36,Math.hypot(x,y+.16)):1;
      rampa(marmol,w*1.2-.1);mezcla(grisVeta,.4*(1-paso(0,.3,a))*(.4+.6*centro));mezcla(grisVeta,.7*centro*(1-paso(.02,.075,a)));mezcla(oro,centro*(1-paso(.055,.085,b)))}),
    hielo:piel('hielo',(x,y,z,s)=>{const e=s?3.4:3.3,{borde,id}=celdas(x*e+1.5,y*e+.3,z*e),n=ruido(x*9,y*9,z*9);rampa(hielo,id*.95+n*.1);mezcla(blanco,.95*(1-paso(.03,.085,borde)));mezcla(blanco,.35*(1-paso(.05,.3,borde)))},{luz:.22,
      encima:motas(12,14,.3,.06,(pinta,r)=>pinta(.05,'#ffffff',estrella(.045+r()*.03,.22)))}),
    cobre:piel('cobre',(x,y,z,s)=>{const n=nube(x*2.3+6,y*2.3,z*2.3)+(s?0:.2*cerca(x,y,z,.47,-.3,.34)+.16*cerca(x,y,z,-.5,.1,.3)),v=Math.abs(nube(x*2.6,y*2.6+4,z*2.6)-.5),c=s||z<.2?1:paso(.3,.4,Math.hypot(x,(y+.1)*1.15));rampa(cobre,n*1.4-.2);mezcla(verdin,c*.95*paso(.52,.56,n));mezcla(verdin,c*.9*(1-paso(.008,.024,v)))},{brillo:'cr'}),
    lava:piel('lava',(x,y,z,s)=>{const e=s?3:3.1,w=(ruido(x*6,y*6,z*6)-.5)*.35,{borde,id}=celdas(x*e+w+7,y*e+w,z*e-w);rampa(roca,id);mezcla(fuego[2],.75*(1-paso(.08,.24,borde)));const g=.105;if(borde<g)rampa(fuego,borde/g);
      // Deja una zona de roca suave detrás de los rasgos, también al parpadear.
      if(!s&&z>.2)mezcla(roca[2],.88*Math.max(cerca(Math.abs(x),y,z,.215,.03,.34),cerca(x,y,z,0,-.27,.28)))},{luz:.3}),
    pompa:piel('pompa',(x,y,z)=>{const w=nube(x*1.6,y*1.6+3,z*1.6),t=nube(x*1.5+w*2.5,y*1.5+w*2,z*1.5)*3.4;rampa(pompa,t%1);mezcla(aguas,.5*(1-paso(.05,.16,Math.abs(t%1-.5))))},{brillo:'ho',mas:brillos}),
    galaxia:piel('galaxia',(x,y,z,s)=>{const w=nube(x*1.8,y*1.8,z*1.8+2),n=nube(x*2+w*2.2,y*2+w*1.4+6,z*2);rampa(noche,(n-.27)*2+(!s&&z>.2?.2*(1-paso(.1,.6,Math.hypot(x,y+.12))):0))},{luz:.16,
      encima:l=>{motas(5,120,.075,.01,(pinta,r)=>pinta(.007+r()*.008,r()<.3?'#ffe9a8':'#ffffff'))(l);motas(21,16,.3,.06,(pinta,r)=>pinta(.05,r()<.4?'#ffe48a':'#ffffff',estrella(.055+r()*.035,.24)))(l)}})
  };
};
