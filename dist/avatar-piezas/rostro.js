// Piezas del avatar: rostro (decisión 0112). Hueco «Barba y rostro» (facial); todas cuelgan de la cabeza.
// Vello facial (solo hombre), del color del pelo: ro-barba (barba completa), ro-bigote (bigote de manillar),
// ro-perilla (mechón en la barbilla) y ro-tresdias (barba de tres días, punteada y semitransparente).
// Para los dos cuerpos: ro-pecas, ro-septum (aro dorado en la nariz) y ro-tirita (tirita cruzada en la nariz).
// Nada tapa la boca: se anima (la sonrisa gira y baja hasta y ≈ −.38), así que la barba le deja una ventana.
export const meta={};
export function build(ctx){
  const {THREE,has,add,head,HEAD,onHead,hairM,hairC,skinC,INK,PAPER,O}=ctx;
  if(!['ro-barba','ro-bigote','ro-perilla','ro-tresdias','ro-pecas','ro-septum','ro-tirita'].some(has))return;
  const N=HEAD.n,pw=(v,e)=>Math.abs(v)**e,ink=ctx.flat(INK);
  // Punto y normal de la cabeza en una dirección: phi = giro desde el frente (hacia +x), theta = ángulo desde la coronilla.
  const at=(phi,theta)=>{
    const s=Math.sin(theta),x=Math.sin(phi)*s,y=Math.cos(theta),z=Math.cos(phi)*s,k=(pw(x,N)+pw(y,N)+pw(z,N))**(-1/N);
    const n=new THREE.Vector3(Math.sign(x)*pw(x,N-1)/HEAD.a,Math.sign(y)*pw(y,N-1)/HEAD.b,Math.sign(z)*pw(z,N-1)/HEAD.c).normalize();
    return {x:x*k*HEAD.a,y:y*k*HEAD.b,z:z*k*HEAD.c,n,fwd:z};
  };
  // theta al que la superficie pasa por la altura y (la altura baja al crecer theta: se busca por bisección).
  const thetaAt=(phi,y)=>{let lo=.02,hi=Math.PI;for(let i=0;i<22;i++){const mid=(lo+hi)/2;if(at(phi,mid).y>y)lo=mid;else hi=mid}return (lo+hi)/2};
  // Línea de borde: altura según los grados desde el frente (simétrica), suavizada entre los puntos dados.
  const curve=points=>deg=>{const d=Math.abs(deg);for(let i=1;i<points.length;i++)if(d<=points[i][0]){const [a,ya]=points[i-1],[b,yb]=points[i],t=(d-a)/(b-a);return ya+(yb-ya)*t*t*(3-2*t)}return points[points.length-1][1]};
  // Parche pegado a la cabeza entre dos líneas (top y bottom; sin bottom llega hasta debajo de la barbilla), de −span a
  // span grados. out = cuánto se separa de la piel; el borde (rim) se hunde en la cabeza para que no se vea hueco.
  // fade = el borde se desvanece (color de vértice con alfa) en vez de hundirse: para la barba de tres días.
  function patch({top,bottom,span,out=()=>1,rim=.992,W=72,rows=8,fade=false}){
    const position=[],normal=[],uv=[],color=[],index=[],ts=[];
    if(bottom)for(let j=0;j<=rows;j++)ts.push(j/rows);else{ts.push(0);for(let j=0;j<rows;j++)ts.push((fade?.12:.05)+(fade?.88:.95)*j/(rows-1))}
    const R=ts.length;
    for(let i=0;i<=W;i++){
      const deg=-span+2*span*i/W,phi=deg*Math.PI/180,t0=thetaAt(phi,top(deg)),t1=bottom?thetaAt(phi,bottom(deg)):Math.PI;
      ts.forEach((t,j)=>{
        const edge=j===0||i===0||i===W||(bottom&&j===R-1),p=at(phi,t0+(t1-t0)*t),o=edge&&!fade?rim:out(p.fwd);
        position.push(p.x*o,p.y*o,p.z*o);normal.push(p.n.x,p.n.y,p.n.z);uv.push(phi*.62/.3,(p.y+.65)/.3);color.push(1,1,1,edge?0:1);
      });
    }
    for(let i=0;i<W;i++)for(let j=0;j<R-1;j++){const a=i*R+j,b=a+R;index.push(a,a+1,b+1,a,b+1,b)}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));if(fade)geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,4));geometry.setIndex(index);return geometry;
  }
  // El pañuelo tapa media cara: el vello con volumen lo atravesaría, así que debajo no se dibuja.
  const masked=has('panuelo');

  // Barba completa: una cáscara que envuelve la mandíbula de patilla a patilla, gruesa en la barbilla y fina en las
  // sienes (ahí empalma con el pelo), con el bigote aparte por encima de la boca. Debajo, la misma forma un poco más
  // grande y en tinta: dibuja el contorno sobre la piel, para que el rubio sobre piel clara o el negro sobre ébano se lean.
  if(has('ro-barba')&&!masked){
    const jaw=[[0,-.415],[12,-.415],[17,-.33],[21,-.215],[26,-.215],[34,-.245],[46,-.235],[56,-.17],[64,-.05],[71,-.05],[77,-.2],[83,-.3],[90,-.38]];
    const top=curve(jaw),thick=g=>fwd=>{const t=Math.min(1,Math.max(0,fwd/.6));return 1+g*(.35+.65*t*t*(3-2*t))};
    add(head,patch({top:deg=>top(Math.abs(deg)+1.2)+.014,span:91,out:()=>1.006,rim:1.006,rows:6}),ink).castShadow=false;
    add(head,patch({top,span:90,out:thick(.085)}),hairM,[],[],[],.018);
    const lipTop=curve([[0,-.19],[8,-.168],[18,-.178],[27,-.215]]),lipLow=curve([[0,-.234],[14,-.243],[27,-.25]]);
    add(head,patch({top:deg=>lipTop(deg)+.012,bottom:deg=>lipLow(deg)+.012,span:27.5,out:()=>1.006,rim:1.006,W:24,rows:2}),ink).castShadow=false;
    add(head,patch({top:lipTop,bottom:lipLow,span:27,out:thick(.11),W:28,rows:5}),hairM,[],[],[],.014);
  }

  // Barba de tres días: la misma zona, pero pintada sobre la piel con puntitos y un velo del color del pelo.
  if(has('ro-tresdias')){
    // Como las cejas, más oscuro que el pelo; si aun así se parece a la piel (rubio sobre clara), se oscurece más.
    const lum=hex=>new THREE.Color(hex).getHSL({h:0,s:0,l:0}).l;let tone=ctx.shade(hairC,.6);if(Math.abs(lum(tone)-lum(skinC))<.34)tone=ctx.shade(tone,lum(skinC)<.3?.35:.62);
    const dots=ctx.paint((c,S)=>{
      c.clearRect(0,0,S,S);c.fillStyle='rgba(255,255,255,.3)';c.fillRect(0,0,S,S);c.fillStyle='rgba(255,255,255,.95)';
      const n=11;let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
      for(let i=0;i<n;i++)for(let j=0;j<n;j++){c.beginPath();c.arc((i+.5+(rnd()-.5)*.6)*S/n,(j+.5+(rnd()-.5)*.6)*S/n,S/n*(.16+rnd()*.1),0,7);c.fill()}
    },128);
    dots.wrapT=THREE.RepeatWrapping;
    const stubble=new THREE.MeshBasicMaterial({color:tone,map:dots,transparent:true,vertexColors:true,depthWrite:false});
    const top=curve([[0,-.41],[12,-.41],[17,-.32],[21,-.215],[34,-.2],[50,-.16],[62,-.1],[70,-.07],[78,-.16],[86,-.26],[100,-.36]]);
    add(head,patch({top,span:100,out:()=>1.005,fade:true}),stubble).castShadow=false;
    add(head,patch({top:curve([[0,-.2],[7,-.178],[24,-.19]]),bottom:curve([[0,-.25],[24,-.25]]),span:24,out:()=>1.005,W:20,rows:4,fade:true}),stubble).castShadow=false;
  }

  // Bigote de manillar: dos mitades que caen un poco hacia fuera y acaban en un rizo hacia arriba, fuera del ojo.
  if(has('ro-bigote')&&!masked){
    const y=-.207,z=onHead(0,y)[2]+.012;
    add(head,ctx.sphere(.037,16,12),hairM,[0,y-.003,z],[1,.9,.7],[],.06);
    for(const side of [-1,1]){
      add(head,ctx.limb(.035,.02,.25),hairM,[side*.012,y,z],[1,1,.7],[0,side*.15,side*(Math.PI/2-.14)],.045);
      const [cx,cy,cz]=onHead(side*.292,y,1),start=side>0?-1.75:Math.PI-2.61,arc=4.36,end=side>0?start+arc:start;
      add(head,ctx.ring(.033,.015,arc),hairM,[cx,cy,cz+.014],[1,1,.8],[0,side*.29,start],.1);
      add(head,ctx.sphere(.015,10,8),hairM,[cx+Math.cos(end)*.033,cy+Math.sin(end)*.033,cz+.014],[],[],.2);
    }
  }

  // Perilla: un mechón en forma de gota bajo la boca. Es corta a propósito: más larga se clavaba en el plumas y la capucha.
  if(has('ro-perilla')&&!masked)add(head,ctx.lathe([[0,-.115],[.03,-.095],[.072,-.03],[.09,.03],[.066,.08],[0,.095]],20),hairM,[0,-.495,.452],[1.12,1,.72],[.3,0,0],.05);

  // Pecas: discos planos sobre la piel, orientados con la curvatura, por las mejillas y el puente de la nariz.
  const flatOn=(geometry,material,x,y,out,size=[1,1,1])=>{
    const [px,py,pz]=onHead(x,y,out),mesh=add(head,geometry,material,[px,py,pz],size);mesh.castShadow=false;
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(Math.sign(px)*pw(px/HEAD.a,N-1)/HEAD.a,Math.sign(py)*pw(py/HEAD.b,N-1)/HEAD.b,pw(pz/HEAD.c,N-1)/HEAD.c).normalize());return mesh;
  };
  if(has('ro-pecas')){
    // Un tono rojizo más oscuro que la piel: se ve en la clara y también en la más oscura.
    const tone=new THREE.Color(skinC).multiply(new THREE.Color(.76,.58,.48)),freckle=new THREE.MeshBasicMaterial({color:tone}),dot=new THREE.CircleGeometry(.0165,12);
    for(const [x,y,k] of [[0,-.155,.9],[.07,-.172,1],[-.065,-.178,.8]])flatOn(dot,freckle,x,y,1.012,[k,k,1]);
    for(const side of [-1,1])for(const [x,y,k] of [[.185,-.19,.85],[.25,-.205,1.15],[.315,-.18,.9],[.375,-.215,1.05],[.3,-.245,.8],[.42,-.17,.75]])flatOn(dot,freckle,side*x,y,1.012,[k,k,1]);
  }

  // Aro en la nariz: no hay nariz modelada, así que es un aro de tabique (herradura con dos bolitas) en el centro, entre
  // los ojos y la boca, con la parte baja separada de la cara. Lleva contorno de tinta: el oro sobre piel clara no se veía.
  if(has('ro-septum')){
    const group=new THREE.Group(),[x,y,z]=onHead(0,-.118,1),edge=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide}),arc=Math.PI*1.5,start=Math.PI*.75,r=.043;
    group.position.set(x,y,z+.006);group.rotation.x=-.42;head.add(group);
    add(group,ctx.ring(r,.011,arc),ctx.gold,[0,-r,0],[],[0,0,start]);add(group,ctx.ring(r,.0175,arc),edge,[0,-r,0],[],[0,0,start]).castShadow=false;
    for(const a of [start,start+arc])add(group,ctx.sphere(.018,12,10),ctx.gold,[Math.cos(a)*r,-r+Math.sin(a)*r,0],[],[],.3);
  }

  // Tirita cruzada en el puente de la nariz, algo torcida. Ahí la cara es casi plana: basta una pastilla fina.
  if(has('ro-tirita')){
    // Con gafas baja y encoge, para no meterse bajo las monturas ni los cristales.
    const specs=['gafas','sol','visor','visor2','aviador','redondas','gato','corazon'].some(has)||(ctx.look.extras||[]).some(id=>/^ga-/.test(id));
    const group=new THREE.Group(),[x,y,z]=onHead(0,specs?-.192:-.165,1);group.position.set(x,y,z);group.rotation.z=-.14;if(specs)group.scale.set(.76,.85,1);head.add(group);
    add(group,ctx.box(4),ink,[0,0,.001],[.123,.047,.007]).castShadow=false;add(group,ctx.box(4),ctx.mat('#f6dfb8'),[0,0,.003],[.115,.039,.009]);
    add(group,ctx.box(4),ctx.mat(PAPER),[0,0,.006],[.04,.031,.008]);
    for(const side of [-1,1])for(const dy of [-.012,.012])add(group,new THREE.CircleGeometry(.0045,8),ctx.flat('#c79a68'),[side*.078,dy,.0125]).castShadow=false;
  }
}
