// Skins completas del avatar (decisión 0112): personajes que sustituyen al muñeco entero (cuerpo, cabeza y cara) en vez de
// vestirlo. Se montan sobre el mismo esqueleto que el avatar normal (avatar3d.js, buildModel) y devuelven las mismas
// partes, así que valen todos los gestos, los bailes, la escalada y la vista en primera persona. El estilo es el del
// avatar: cabeza de cubo redondeado, contorno de tinta, sombreado por tonos y detalles pintados en un lienzo.
// Son personajes propios, inventados para este juego (decisión 0165) y hechos con formas básicas.
// createSkins recibe de avatar3d.js sus utilidades de dibujo y devuelve {identificador: () => personaje}.
// skinTools son las ayudas para montar un personaje; las usan también las skins de la ampliación (armario/skins.js).
export function skinTools(kit){
  const {THREE,add,mat,flat,shade,sphere,capsule,ring,box,paint,onHead,HEAD,INK,PAPER,WAIST,NECK,SHOULDER,ELBOW}=kit;
  const O=.03,PI=Math.PI;
  // Azar con semilla: las manchas salen siempre en el mismo sitio.
  const rand=seed=>()=>(seed=seed*16807%2147483647)/2147483647;
  const cone=(r,h,sides=10)=>new THREE.ConeGeometry(r,h,sides);
  const quiet=mesh=>{mesh.castShadow=false;return mesh};
  // Brazos y piernas con dibujo: la textura se reparte por altura. Tal como salen, casi toda se va en los extremos redondos.
  const tall=geometry=>{
    const p=geometry.attributes.position,uv=geometry.attributes.uv;geometry.computeBoundingBox();const {min,max}=geometry.boundingBox;
    for(let i=0;i<p.count;i++)uv.setY(i,(p.getY(i)-min.y)/(max.y-min.y));return geometry;
  };

  // Esqueleto vacío, con las mismas medidas y el mismo orden de partes que el avatar normal.
  function puppet({gap=.18,shoulder=.41,handSize=1.15}={}){
    const model=new THREE.Group(),body=new THREE.Group(),upper=new THREE.Group(),up=new THREE.Group(),neck=new THREE.Group(),head=new THREE.Group();
    model.add(body);upper.position.y=WAIST;up.position.y=-WAIST;upper.add(up);body.add(upper);neck.position.y=NECK;up.add(neck);head.position.y=1.8-NECK;neck.add(head);
    const legs=[],feet=[],arms=[];
    for(const side of [-1,1]){
      const leg=new THREE.Group();leg.position.set(side*gap,.64,0);body.add(leg);legs.push(leg);
      const shoe=new THREE.Group();shoe.position.set(side*gap,0,.07);shoe.rotation.y=side*.14;shoe.userData.home=[side*gap,0,.07];body.add(shoe);feet.push(shoe);
    }
    for(const side of [-1,1]){
      const arm=new THREE.Group(),fore=new THREE.Group(),hand=new THREE.Group();arm.position.set(side*shoulder,SHOULDER,0);arm.rotation.z=side*.34;
      fore.position.y=-ELBOW;fore.rotation.set(-.28,0,side*-.08);arm.add(fore);up.add(arm);hand.position.y=-.2;hand.rotation.y=side*-.7;hand.scale.setScalar(handSize);fore.add(hand);arms.push({arm,fore,hand,side});
    }
    const P={model,body,upper,up,neck,head,legs,feet,arms,eyes:[],sway:[],lips:null,torso:null};
    P.done=()=>({group:model,parts:{body,upper,torso:P.torso,neck,head,arms,legs,feet,eyes:P.eyes,lids:[],lips:P.lips,sway:P.sway},base:0,fem:false});
    return P;
  }
  // Pie de monstruo: empeine, tres dedos gordos y una garra en cada uno.
  function paw(shoe,fur,claw,width=.19,toe=.075){
    add(shoe,box(),fur,[0,.14,0],[width,.13,.27],[],O);
    for(const x of [-1,0,1]){const tip=add(shoe,sphere(toe,16,12),fur,[x*width*.62,.08,.27-Math.abs(x)*.03],[1,.9,1.15],[],.06);add(tip,cone(toe*.36,toe*1.1,8),claw,[0,-.012,toe*1.1],[],[PI/2,0,0])}
  }
  // Lienzo del torso. Se dibuja con proporción real (1 unidad ≈ 4 mm): 512 de ancho (la vuelta entera) por 512 / stretch
  // de alto. F(s) y B(s) = posición horizontal en el frente y en la espalda (s de -1 a 1); Y(v) = altura (v de 0 a 1).
  function wrapTex(draw,stretch=2.6){
    const texture=paint((c,S)=>{c.scale(1,stretch);draw(c,{S,H:S/stretch,F:s=>(.75+s*.25)*S,B:s=>(.25+s*.25)*S,Y:v=>(1-v)*S/stretch})});
    texture.offset.set(.75,0);return texture;
  }
  // Lienzo de la cabeza, en unidades de su superficie: (0, 0) es el centro de la cara, x hacia la derecha de la pantalla e
  // y hacia arriba. La cara ocupa más o menos de -0,6 a 0,6; la nuca queda en x = ±2. La vuelta entera mide HEAD_W.
  const HEAD_W=4.02,HEAD_H=1.84;
  const headTex=draw=>paint((c,S)=>{c.translate(S/4,S/2);c.scale(S/HEAD_W,-S/HEAD_H);draw(c)});
  const skull=(head,texture,material=null)=>add(head,box(HEAD.n),material||mat(null,texture),[],[HEAD.a,HEAD.b,HEAD.c],[],.022);
  // Pelaje: color liso con mechones cortos más oscuros y, si se piden, manchas. where(u, v) = probabilidad de mancha.
  // stretch = cuánto más estirado queda lo vertical que lo horizontal sobre la pieza, para que las manchas salgan redondas.
  function furTex(base,{spot='',spots=0,size=[10,20],where=()=>1,seed=7,S=256,ticks=70,stretch=1}={}){
    return paint((c,W)=>{
      const next=rand(seed),H=W/stretch;c.scale(1,stretch);c.fillStyle=base;c.fillRect(0,0,W,H);
      c.strokeStyle=shade(base,.87);c.lineWidth=W/110;c.lineCap='round';
      for(let i=0;i<ticks;i++){const x=next()*W,y=next()*H,k=W/56;c.beginPath();c.moveTo(x-k,y-k*.6);c.lineTo(x,y+k*.6);c.lineTo(x+k,y-k*.6);c.stroke()}
      c.fillStyle=spot;
      for(let i=0;i<spots;i++){
        const x=next()*W,y=next()*H,r=(size[0]+next()*(size[1]-size[0]))*W/256,turn=next()*PI,squash=.62+next()*.3;
        if(next()>where(x/W,1-y/H))continue;
        for(const dx of [-W,0,W]){c.beginPath();c.ellipse(x+dx,y,r,r*squash,turn,0,7);c.fill()}
      }
    },S);
  }
  // Ojo con blanco, iris y pupila. Parpadea y se abre como los del avatar normal (animate le cambia la escala).
  function eyeball(P,side,{x,y,r,tall=1.15,iris}){
    const eye=new THREE.Group(),inner=new THREE.Group(),[px,py,pz]=onHead(side*x,y,1.004);
    eye.position.set(px,py,pz);eye.scale.set(1,1.55,1);eye.userData.x=px;eye.userData.y=py;inner.scale.y=1/1.55;eye.add(inner);P.head.add(eye);P.eyes.push(eye);
    quiet(add(inner,sphere(r),flat(PAPER),[],[1,tall,.3],[],.1));
    quiet(add(inner,sphere(r*.62),flat(iris),[side*-.012,0,r*.2],[1,1,.3]));
    quiet(add(inner,sphere(r*.34),flat(INK),[side*-.012,0,r*.33],[1,1,.3]));
    quiet(add(inner,sphere(r*.14),flat(PAPER),[side*-.04,r*.24,r*.46],[1,.8,.3]));
    return eye;
  }
  // Sonrisa: un arco de tinta. Guarda lo que animate necesita para darle la vuelta cuando el gesto es de disgusto.
  // El arco se inclina lo justo para apoyarse en la cara por el centro y por las comisuras.
  function smile(P,y,radius,arc,tube=.018){
    const drop=Math.cos(arc/2),low=onHead(0,y-radius,1.015)[2],end=onHead(radius*Math.sin(arc/2),y-radius*drop,1.015)[2],lean=Math.min(.8,Math.max(0,(end-low)/(radius*(1-drop))));
    // El arco y su desplazamiento al gesticular comparten el plano inclinado de la cara.
    const d=radius*(1+drop)/2,plane=new THREE.Group();
    plane.position.set(0,y-d*Math.sqrt(1-lean*lean),low+(radius-d)*lean);
    plane.rotation.x=Math.asin(lean);P.head.add(plane);
    // animate baja la boca .075 al girarla. Repartimos el recorrido alrededor del centro.
    const half=.0375,g=ring(radius,tube,arc).rotateZ(PI+(PI-arc)/2).translate(0,d-half,0);
    const lips=quiet(add(plane,g,flat(INK),[0,half,0]));
    lips.userData={y:half,rz:0,frown:PI};P.lips=lips;return lips;
  }
  return {rand,cone,quiet,tall,puppet,paw,wrapTex,HEAD_W,HEAD_H,headTex,skull,furTex,eyeball,smile};
}
export function createSkins(kit){
  const {THREE,add,mat,flat,metal,shade,sphere,capsule,ring,limb,box,lathe,paint,drawHand,onHead,INK,PAPER,ELBOW}=kit;
  const {rand,cone,quiet,puppet,wrapTex,HEAD_W,headTex,skull,eyeball,smile}=skinTools(kit),O=.03,PI=Math.PI;
  const RECTO=[[0,-.4],[.31,-.4],[.36,-.36],[.37,-.2],[.37,.02],[.38,.17],[.35,.28],[.25,.36],[.12,.4],[0,.4]];
  const botas=(P,m,suela,caña=m)=>P.feet.forEach(f=>{add(f,box(3),m,[0,.15,.02],[.18,.12,.265],[],O);add(f,box(4),suela,[0,.045,.02],[.19,.048,.28],[],O);add(f,capsule(.145,.08),caña,[0,.29,-.06],[],[],O)});
  const brazos=(P,manga,mano,immersive,r=[.13,.115,.1])=>{for(const {arm,fore,hand,side} of P.arms){add(arm,limb(r[0],r[1],ELBOW),manga,[],[],[],O);add(fore,limb(r[1],r[2],.2),manga,[],[],[],O);drawHand(hand,side,mano,{immersive})}};
  // Ojo de luz: parpadea como los demás.
  const luz=(P,side,x,y,z,r,color,alto=1.35)=>{const eye=new THREE.Group(),inner=new THREE.Group();eye.position.set(side*x,y,z);eye.scale.set(1,1.55,1);eye.userData.x=side*x;eye.userData.y=y;inner.scale.y=1/1.55;eye.add(inner);P.head.add(eye);P.eyes.push(eye);quiet(add(inner,sphere(r,20,14),flat(color),[],[1,alto,.35]));quiet(add(inner,sphere(r*.3,12,8),flat('#ffffff'),[-r*.3,r*.5,r*.3],[1,1,.4]))};
  // Hilo que tiembla de un punto a otro: rayos, trazas y filamentos.
  const chispa=(padre,m,desde,hasta,{n=6,salto=.05,tubo=.012,semilla=5}={})=>{const azar=rand(semilla),a=new THREE.Vector3(...desde),b=new THREE.Vector3(...hasta),p=[];for(let i=0;i<=n;i++){const v=a.clone().lerp(b,i/n);if(i&&i<n)v.add(new THREE.Vector3(azar()-.5,azar()-.5,azar()-.5).multiplyScalar(salto*2));p.push(v)}return quiet(add(padre,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p,false,'catmullrom',.15),n*5,tubo,6),m))};
  const trazo=(c,color,w,puntos)=>{c.strokeStyle=color;c.lineWidth=w;c.lineCap=c.lineJoin='round';c.beginPath();puntos.forEach(([x,y])=>c.lineTo(x,y));c.stroke()};

  // ---------- Limaduro: herrero con un imán de herradura por cornamenta y barba de limaduras que se le pegan solas.
  function limaduro(immersive){
    const PIEL='#f2a93b',ROJO='#e5463f',HIERRO='#3a4256',P=puppet({gap:.19,shoulder:.43,handSize:1.25});
    const piel=mat(PIEL),rojo=mat(ROJO),plata=mat('#e6ebf2'),hierro=mat(HIERRO),peto=mat('#28324f'),cobre=mat('#d98a4c');
    add(P.body,sphere(),peto,[0,.64,0],[.38,.19,.31],[],O);P.legs.forEach(l=>add(l,capsule(.165,.2),peto,[0,-.26,0],[],[],O));botas(P,rojo,plata,rojo);
    // Pechera de cuero con una U de imán cosida, y dos mitades: norte y sur.
    P.torso=add(P.up,lathe(RECTO),mat(null,wrapTex((c,{S,H,F,B,Y})=>{
      c.fillStyle=PIEL;c.fillRect(0,0,S,H);c.fillStyle='#28324f';c.fillRect(F(-.62),Y(.72),F(.62)-F(-.62),H);c.fillRect(0,Y(.3),S,H);
      for(const s of [-1,1]){trazo(c,'#28324f',13,[[F(s*.5),Y(.74)],[F(s*.56),Y(1)]]);trazo(c,'#28324f',13,[[B(s*.4),Y(.3)],[B(-s*.3),Y(1)]]);c.fillStyle='#ffc93c';c.beginPath();c.arc(F(s*.5),Y(.7),6,0,7);c.fill()}
      c.lineWidth=15;c.lineCap='butt';c.strokeStyle=ROJO;c.beginPath();c.moveTo(F(-.19),Y(.6));c.lineTo(F(-.19),Y(.45));c.arc(F(0),Y(.45),F(.19)-F(0),PI,0,true);c.lineTo(F(.19),Y(.6));c.stroke();
      c.strokeStyle='#e6ebf2';for(const s of [-1,1]){c.beginPath();c.moveTo(F(s*.19),Y(.6));c.lineTo(F(s*.19),Y(.67));c.stroke()}
    })),[0,.94,0],[1.08,1,.86],[],O);
    brazos(P,piel,hierro,immersive,[.15,.135,.12]);for(const {fore} of P.arms)add(fore,ring(.125,.035),cobre,[0,-.12,0],[],[PI/2,0,0],O);
    skull(P.head,headTex(c=>{c.fillStyle=PIEL;c.fillRect(-2,-1,7,2);c.fillStyle=shade(PIEL,1.22);c.beginPath();c.ellipse(0,-.12,.36,.2,0,0,7);c.fill()}));
    // Cornamenta: una herradura con las puntas de acero hacia arriba y una chispa entre los polos.
    const iman=new THREE.Group();iman.position.set(0,.55,-.05);iman.scale.setScalar(.68);iman.rotation.x=-.08;P.head.add(iman);
    add(iman,new THREE.TorusGeometry(.36,.115,14,30,PI),rojo,[0,.3,0],[1,.82,1],[0,0,PI],.05);
    for(const side of [-1,1]){add(iman,new THREE.CylinderGeometry(.115,.115,.16,20),rojo,[side*.36,.37,0],[],[],.05);add(iman,new THREE.CylinderGeometry(.118,.118,.15,20),plata,[side*.36,.52,0],[],[],.05)}
    chispa(iman,flat('#ffd84a'),[-.25,.54,0],[.25,.54,0],{n:7,salto:.05,tubo:.018,semilla:9});
    const azar=rand(77);
    // Limaduras: púas finas en la barba, en las cejas y alrededor de los polos.
    for(let i=0;i<54;i++){const a=(azar()-.5)*2.5,v=azar(),x=Math.sin(a)*.5,y=-.3-v*.24,[px,py,pz]=onHead(x,Math.max(-.54,y),1);add(P.head,cone(.022,.13+azar()*.1,5),hierro,[px,py-.02,pz],[],[1.75+v*.9+azar()*.3,0,-x*1.7+(azar()-.5)*.5])}
    for(const side of [-1,1]){
      eyeball(P,side,{x:.21,y:.03,r:.1,tall:1.15,iris:'#2f7bd9'});
      for(let i=0;i<6;i++)quiet(add(P.head,cone(.02,.12,5),hierro,onHead(side*(.1+i*.045),.225+i*(5-i)*.006,1.03),[],[.6,0,side*(-1.1+i*.1)]));
      for(let i=0;i<9;i++){const a=azar()*PI*2,r=.13+azar()*.05;quiet(add(iman,cone(.014,.075,5),hierro,[side*.36+Math.cos(a)*r,.6+azar()*.05,Math.sin(a)*r],[],[Math.sin(a)*.8,0,-Math.cos(a)*.8]))}
    }
    add(P.head,sphere(),mat(shade(PIEL,.82)),onHead(0,-.09,1.02),[.1,.075,.08],[],.05);smile(P,-.12,.2,PI*.5,.02);
    return P.done();
  }

  // ---------- Lucerna: luciérnaga nocturna. El farol va detrás y las alas dejan pasar la luz.
  function lucerna(immersive){
    const NOCHE='#33295c',LUZ='#ffd84a',CORAL='#ff7f5c',P=puppet({gap:.17,shoulder:.39,handSize:1.1});
    const noche=mat(NOCHE),coral=mat(CORAL),brillo=flat(LUZ),crema=mat('#fff0c2');
    add(P.body,sphere(),noche,[0,.64,0],[.33,.17,.27],[],O);P.legs.forEach(l=>add(l,capsule(.125,.26),noche,[0,-.26,0],[],[],O));botas(P,coral,crema,coral);
    // Farol: tres anillos encendidos que cuelgan de la espalda.
    const cola=new THREE.Group(),farol=new THREE.Group();cola.position.set(0,.78,-.24);farol.rotation.x=.5;cola.add(farol);P.body.add(cola);P.sway.push(cola);
    for(const [z,r,color] of [[0,.2,NOCHE],[-.17,.27,LUZ],[-.36,.24,'#ffe98a'],[-.52,.15,LUZ]])add(farol,sphere(r,22,16),color===NOCHE?noche:flat(color),[0,0,z],[1,.95,.8],[],.045);
    P.torso=add(P.up,lathe([[0,-.4],[.27,-.4],[.31,-.36],[.3,-.2],[.31,0],[.35,.16],[.33,.27],[.24,.36],[.12,.4],[0,.4]]),mat(null,wrapTex((c,{S,H,F,B,Y})=>{
      c.fillStyle=NOCHE;c.fillRect(0,0,S,H);for(const [v,w] of [[.14,62],[.3,68],[.46,62]]){c.fillStyle=v===.3?'#ffe98a':LUZ;c.beginPath();c.roundRect(F(0)-w,Y(v)-10,w*2,20,10);c.fill()}
      for(const [s,v] of [[-.7,.7],[.74,.62],[-.9,.36],[.92,.3]]){c.fillStyle=shade(NOCHE,1.7);c.beginPath();c.arc(F(s),Y(v),6,0,7);c.fill()}
    })),[0,.94,0],[1.04,1,.86],[],O);
    // Bufanda de aviadora.
    add(P.up,ring(.24,.085),coral,[0,1.27,-.02],[1.15,1,1],[PI/2+.12,0,0],O);
    const punta=new THREE.Group();punta.position.set(.22,1.24,-.2);P.up.add(punta);P.sway.push(punta);add(punta,box(4),coral,[.08,-.17,-.05],[.09,.2,.03],[.25,0,.35],O);
    brazos(P,noche,coral,immersive,[.115,.1,.09]);
    // Alas de cristal con sus nervios de luz.
    const hoja=new THREE.Shape();hoja.moveTo(0,0);hoja.bezierCurveTo(.12,.34,.5,.62,.86,.46);hoja.bezierCurveTo(.98,.2,.6,-.12,0,0);
    for(const side of [-1,1])for(const [k,giro] of [[1,.28],[.68,-.42]]){
      const ala=new THREE.Group(),pala=new THREE.Group();ala.position.set(side*.1,1.12,-.3);pala.scale.set(side*k,k,1);pala.rotation.set(0,side*.35,side*giro);ala.add(pala);P.up.add(ala);P.sway.push(ala);
      quiet(add(pala,new THREE.ShapeGeometry(hoja,16),new THREE.MeshBasicMaterial({color:'#bfeaff',transparent:true,opacity:.6,side:THREE.DoubleSide})));
      const borde=hoja.getPoints(18).map(p=>new THREE.Vector3(p.x,p.y,0));quiet(add(pala,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(borde,true),50,.013,6),flat(INK)));
      for(const [x,y] of [[.72,.42],[.72,.2],[.4,.36]])chispa(pala,flat('#fff3b0'),[.04,.03,.006],[x,y,.006],{n:4,salto:.018,tubo:.008,semilla:Math.round(x*90+y*40)});
    }
    skull(P.head,headTex(c=>{c.fillStyle=NOCHE;c.fillRect(-2,-1,7,2);c.fillStyle='#ffe3b8';c.beginPath();c.moveTo(0,.2);c.bezierCurveTo(.2,.44,.56,.34,.54,0);c.bezierCurveTo(.52,-.34,.26,-.5,0,-.5);c.bezierCurveTo(-.26,-.5,-.52,-.34,-.54,0);c.bezierCurveTo(-.56,.34,-.2,.44,0,.2);c.fill();c.lineWidth=.022;c.strokeStyle=INK;c.stroke();
      for(const [x,y,r] of [[1.2,.3,.05],[1.6,-.1,.04],[2.1,.35,.06],[2.5,0,.045],[2.9,.3,.05]]){c.fillStyle=LUZ;c.beginPath();c.arc(x,y,r,0,7);c.fill()}}));
    for(const side of [-1,1]){
      eyeball(P,side,{x:.22,y:.01,r:.115,tall:1.3,iris:'#7a4fe0'});
      for(const [dx,dy,rz] of [[.09,.14,.7],[.125,.09,1.1]])quiet(add(P.head,capsule(.011,.05),flat(INK),onHead(side*(.22+dx),.01+dy,1.02),[1,1,.6],[0,0,-side*rz]));
      quiet(add(P.head,sphere(.06,14,10),flat('#ff9f8a'),onHead(side*.38,-.17,1.005),[1.2,.75,.16],[0,side*.4,0]));
      // Antenas con una bombilla en la punta.
      const antena=new THREE.Group();antena.position.set(side*.2,.54,.08);P.head.add(antena);P.sway.push(antena);
      add(antena,new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0,0,0],[side*.05,.2,.02],[side*.2,.36,.06]].map(p=>new THREE.Vector3(...p))),14,.022,8),noche,[],[],[],.3);
      add(antena,sphere(.075,18,14),brillo,[side*.22,.4,.07],[],[],.14);
    }
    smile(P,-.12,.2,PI*.55,.019);return P.done();
  }

  // ---------- Osciloco: un osciloscopio con piernas. La cara es la pantalla y la sonrisa, la señal.
  function osciloco(immersive){
    const CAJA='#e9dfc6',GRIS='#5b6472',NARANJA='#ff8430',VERDE='#7dffb0',P=puppet({gap:.19,shoulder:.44,handSize:1.2});
    const caja=mat(CAJA),gris=mat(GRIS),naranja=mat(NARANJA),verde=flat(VERDE),negro=mat('#2b303b');
    add(P.body,box(4),gris,[0,.63,0],[.33,.14,.25],[],O);P.legs.forEach(l=>{add(l,capsule(.1,.26),negro,[0,-.26,0],[],[],O);for(const y of [-.12,-.22,-.32])add(l,ring(.1,.035),gris,[0,y,0],[],[PI/2,0,0],O)});botas(P,naranja,caja,naranja);
    // Armario de mandos: dos ruedas, tres luces y la rejilla del altavoz.
    P.torso=add(P.up,box(5),mat(null,paint((c,S)=>{c.fillStyle=CAJA;c.fillRect(0,0,S,S)},64)),[0,.95,0],[.37,.36,.29],[],O);
    for(const [x,y,r,color] of [[-.17,1.08,.075,naranja],[.03,1.08,.075,gris]]){add(P.up,new THREE.CylinderGeometry(r,r*1.1,.07,22),color,[x,y,.3],[],[PI/2,0,0],.08);quiet(add(P.up,new THREE.BoxGeometry(.014,r*.9,.01),flat(PAPER),[x+.012,y+.02,.34],[],[0,0,-.4]))}
    ['#e5463f','#ffd84a',VERDE].forEach((color,i)=>add(P.up,sphere(.027,14,10),flat(color),[.2,1.14-i*.075,.29],[],[],.2));
    for(let i=0;i<4;i++)quiet(add(P.up,new THREE.BoxGeometry(.4,.018,.012),flat(INK),[0,.9-i*.048,.292]));
    brazos(P,negro,naranja,immersive,[.105,.095,.09]);for(const {arm,fore} of P.arms){add(arm,sphere(.15,18,14),caja,[0,.01,0],[],[],.05);for(const y of [-.14,-.22])add(arm,ring(.095,.032),gris,[0,y,0],[],[PI/2,0,0],O);add(fore,ring(.1,.036),naranja,[0,-.13,0],[],[PI/2,0,0],O)}
    // Cola: el cable, con su enchufe.
    const cable=new THREE.Group();cable.position.set(0,.68,-.24);P.body.add(cable);P.sway.push(cable);
    add(cable,new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0,0,0],[.14,-.12,-.24],[.42,.0,-.34],[.5,.3,-.26]].map(p=>new THREE.Vector3(...p))),30,.034,10),negro,[],[],[],0);
    const clavija=new THREE.Group();clavija.position.set(.5,.36,-.25);clavija.rotation.z=.12;cable.add(clavija);add(clavija,box(4),naranja,[],[.1,.09,.07],[],.05);for(const x of [-.04,.04])add(clavija,new THREE.CylinderGeometry(.017,.017,.12,10),mat('#e6ebf2'),[x,.13,0],[],[],.1);
    // Cabeza: caja de baquelita con la pantalla hundida, cuadrícula y asa.
    add(P.head,box(6),caja,[0,.03,-.04],[.7,.56,.55],[],.022);const placa=(w,h,r)=>{const s=new THREE.Shape();s.moveTo(-w+r,-h);s.lineTo(w-r,-h);s.quadraticCurveTo(w,-h,w,-h+r);s.lineTo(w,h-r);s.quadraticCurveTo(w,h,w-r,h);s.lineTo(-w+r,h);s.quadraticCurveTo(-w,h,-w,h-r);s.lineTo(-w,-h+r);s.quadraticCurveTo(-w,-h,-w+r,-h);return s};
    quiet(add(P.head,new THREE.ExtrudeGeometry(placa(.55,.41,.16),{depth:.2,bevelSize:.015,bevelThickness:.015,bevelSegments:2,curveSegments:8}),negro,[0,.05,.325],[],[],.012));
    const pantalla=paint((c,S)=>{const g=c.createRadialGradient(S/2,S/2,0,S/2,S/2,S*.7);g.addColorStop(0,'#17694c');g.addColorStop(1,'#07281f');c.fillStyle=g;c.fillRect(0,0,S,S);c.strokeStyle='#3fae7d66';c.lineWidth=2;for(let i=1;i<8;i++){c.beginPath();c.moveTo(i*S/8,0);c.lineTo(i*S/8,S);c.moveTo(0,i*S/8);c.lineTo(S,i*S/8);c.stroke()}},256);
    const w=.5,h=.36,g=new THREE.ShapeGeometry(placa(w,h,.13),8),uv=g.attributes.uv,p=g.attributes.position;for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+w)/(2*w),(p.getY(i)+h)/(2*h));
    quiet(add(P.head,g,new THREE.MeshBasicMaterial({map:pantalla}),[0,.05,.542]));quiet(add(P.head,new THREE.PlaneGeometry(.07,.3),flat('#ffffff',.22),[-.37,.17,.548],[],[0,0,-.5]));
    for(const side of [-1,1]){luz(P,side,.2,.14,.55,.075,VERDE);add(P.head,new THREE.CylinderGeometry(.075,.085,.09,20),naranja,[side*.73,-.02,-.02],[],[0,0,PI/2],.07)}
    // La boca es la onda: sube en pico por el centro.
    const señal=[[-.36,-.12],[-.2,-.12],[-.13,-.2],[-.05,-.02],[.05,-.27],[.12,-.07],[.19,-.12],[.36,-.12]].map(([x,y])=>new THREE.Vector3(x,y,0)),traza=new THREE.CurvePath();for(let i=1;i<señal.length;i++)traza.add(new THREE.LineCurve3(señal[i-1],señal[i]));
    const boca=quiet(add(P.head,new THREE.TubeGeometry(traza,70,.015,6).translate(0,.13,0),verde,[0,-.13,.552]));boca.userData={y:-.13,rz:0,frown:PI};P.lips=boca;
    add(P.head,ring(.2,.035,PI),gris,[0,.56,-.05],[1.2,.8,1],[],O);
    const antena=new THREE.Group();antena.position.set(.42,.54,-.12);antena.rotation.z=-.3;P.head.add(antena);P.sway.push(antena);add(antena,new THREE.CylinderGeometry(.013,.02,.36,8),gris,[0,.18,0],[],[],.4);add(antena,sphere(.05,16,12),flat('#e5463f'),[0,.38,0],[],[],.16);
    return P.done();
  }

  // ---------- Plasmarina: la reina de las lámparas de plasma. Dentro del cristal de la cabeza saltan rayos de verdad.
  function plasmarina(immersive){
    const NOCHE='#1b2149',ROSA='#ff8df0',CIAN='#9fe6ff',LILA='#a04bf0',R=.66,P=puppet({gap:.17,shoulder:.4,handSize:1.12});
    const laca=metal('#3a4190'),oro=metal('#f6f6f6','or'),rosa=flat(ROSA),cian=flat(CIAN),blanco=flat('#ffffff');
    add(P.body,sphere(),laca,[0,.64,0],[.33,.17,.27],[],O);P.legs.forEach(l=>{add(l,capsule(.135,.24),laca,[0,-.26,0],[],[],O);add(l,ring(.14,.024),oro,[0,-.3,0],[],[PI/2,0,0],O)});botas(P,laca,oro,laca);P.feet.forEach(f=>add(f,ring(.145,.03),oro,[0,.38,-.06],[],[PI/2,0,0],O));
    P.torso=add(P.up,lathe([[0,-.4],[.26,-.4],[.3,-.36],[.27,-.2],[.27,-.05],[.33,.12],[.35,.24],[.25,.35],[.12,.4],[0,.4]]),metal(null,'cr',wrapTex((c,{S,H,F,B,Y})=>{
      c.fillStyle='#3a4190';c.fillRect(0,0,S,H);
      // Una descarga dorada baja del corazón a la cintura y da la vuelta.
      for(const at of [F,B])for(const s of [-1,1]){trazo(c,'#ffce54',4,[[at(0),Y(.62)],[at(s*.22),Y(.52)],[at(s*.16),Y(.42)],[at(s*.42),Y(.33)],[at(s*.34),Y(.2)],[at(s*.62),Y(.08)]]);trazo(c,'#ffce54',2.4,[[at(s*.16),Y(.42)],[at(s*.02),Y(.3)],[at(s*.1),Y(.14)]]);trazo(c,'#ffce54',2.4,[[at(s*.42),Y(.33)],[at(s*.72),Y(.4)],[at(s*.9),Y(.3)]])}
      c.fillStyle='#ffce54';c.fillRect(0,Y(.08),S,H);
    })),[0,.94,0],[1.06,1,.84],[],O);
    add(P.up,sphere(.075,20,14),rosa,[0,1.1,.28],[1,1,.5],[],.16);add(P.up,ring(.092,.02),oro,[0,1.1,.285]);
    // Peana de la lámpara: hace de cuello y de gola.
    add(P.up,lathe([[0,-.09],[.34,-.09],[.37,-.05],[.3,.02],[.24,.07],[.22,.1],[0,.1]]),oro,[0,1.32,0],[1.05,1,.95],[],O);
    brazos(P,laca,mat('#c9a4ff'),immersive,[.115,.1,.09]);for(const {arm,fore} of P.arms){add(arm,sphere(.155,20,14),oro,[0,.02,0],[1,.8,1],[],.05);add(fore,ring(.105,.028),oro,[0,-.13,0],[],[PI/2,0,0],O)}
    // Cristal: fondo oscuro por dentro, brillo por fuera y, en medio, el núcleo con sus rayos.
    const fondo=paint((c,S)=>{const g=c.createLinearGradient(0,0,0,S);g.addColorStop(0,'#5a24a8');g.addColorStop(.55,'#2a1260');g.addColorStop(1,'#7a2bb0');c.fillStyle=g;c.fillRect(0,0,S,S)},128);
    quiet(add(P.head,sphere(R,36,26),new THREE.MeshBasicMaterial({map:fondo,side:THREE.BackSide}),[],[],[],0));
    const borde=quiet(add(P.head,sphere(R,36,26),new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide}),[],[1.03,1.03,1.03]));borde.renderOrder=-1;
    quiet(add(P.head,sphere(.15,20,14),flat('#ffd6fb'),[0,.26,-.2]));quiet(add(P.head,sphere(.2,20,14),flat(ROSA,.35),[0,.26,-.2]));
    const azar=rand(41);
    for(let i=0;i<15;i++){const a=i*2.4,y=1-2*(i+.5)/15,l=Math.sqrt(1-y*y),fin=[Math.cos(a)*l*R*.95,y*R*.95,Math.sin(a)*l*R*.95];if(fin[2]>-.3&&fin[1]<.3)continue;chispa(P.head,i%3?rosa:cian,[0,.26,-.2],fin,{n:7,salto:.055,tubo:.013,semilla:101+i*13});quiet(add(P.head,sphere(.035,12,8),i%3?rosa:cian,fin))}
    quiet(add(P.head,sphere(R*1.005,36,26),new THREE.MeshBasicMaterial({color:LILA,transparent:true,opacity:.16,depthWrite:false})));
    const reflejo=quiet(add(P.head,capsule(.05,.2),flat('#ffffff',.75),[-.36,.36,.44],[1,1,.3],[-.5,-.6,-.75]));reflejo.renderOrder=3;quiet(add(P.head,sphere(.04,12,8),flat('#ffffff',.75),[-.49,.16,.44],[1,1,.4]));
    for(const side of [-1,1]){
      luz(P,side,.21,.02,.615,.085,CIAN,1.4);quiet(add(P.head,capsule(.015,.12),blanco,[side*.22,.2,.61],[1,1,.5],[0,0,PI/2+side*.2]));
      for(const [dx,dy,rz] of [[.085,.1,.7],[.11,.05,1.15]])quiet(add(P.head,capsule(.01,.045),blanco,[side*(.21+dx),.03+dy,.585],[1,1,.5],[0,0,-side*rz]));
    }
    const labios=quiet(add(P.head,ring(.1,.018,PI*.8),blanco,[0,-.2,.63],[],[.2,0,PI*1.1]));labios.userData={y:-.2,rz:labios.rotation.z,frown:.3};P.lips=labios;
    // Corona de rayos.
    for(let i=0;i<7;i++){const a=-1.05+i*.35,k=i%2?.2:.32;add(P.head,cone(.05,k,4),oro,[Math.sin(a)*R*1.02,Math.cos(a)*R*1.02+k*.3*Math.cos(a),-.06],[1,1,.6],[0,0,-a],.08)}
    add(P.head,new THREE.TorusGeometry(R*1.01,.035,10,40,2.3),oro,[0,0,-.06],[],[0,0,PI/2-1.15],.02);
    return P.done();
  }
  // Conservan el identificador con el que se compraron las skins que había antes en esas casillas.
  return {sulley:limaduro,stitch:lucerna,spiderman:osciloco,ironman:plasmarina};
}
