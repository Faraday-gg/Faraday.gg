// Skins: personajes enteros que sustituyen al muñeco. Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// Los veinte son personajes propios, inventados para este juego.
import {skinTools} from '../avatar-skins.js';
export default kit=>{
  const {THREE,add,mat,flat,metal,shade,sphere,capsule,ring,limb,box,lathe,paint,drawHand,onHead,HEAD,ELBOW,INK,PAPER}=kit;
  const {rand,puppet,paw,wrapTex,skull,headTex,HEAD_W,cone,quiet,tall}=skinTools(kit),PI=Math.PI,O=.03;

  // ---------- Ayudas comunes.
  // Superficie de la cara: dada (x, y), la z de delante. Con ella, ojos y boca se apoyan en cabezas de cualquier forma.
  const cubo=(x,y)=>onHead(x,y)[2];
  const huevo=(a,b,c,y0=0,z0=0)=>(x,y)=>z0+c*Math.sqrt(Math.max(0,1-(x/a)**2-((y-y0)/b)**2));
  const torno=(perfil,ex=1,ez=1)=>{
    const p=new THREE.SplineCurve(perfil.map(([r,y])=>new THREE.Vector2(r,y))).getPoints(60);
    return (x,y)=>{let r=0;for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i];if((a.y-y)*(b.y-y)<=0&&a.y!==b.y)r=Math.max(r,a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y))}return ez*Math.sqrt(Math.max(0,r*r-(x/ex)**2))};
  };
  const giro=(cara,x,y)=>Math.max(-.9,Math.min(.9,Math.atan((cara(x-.03,y)-cara(x+.03,y))/.06)));
  // Par de ojos. tipo: 'bola' (blanco, iris y pupila), 'punto' (tinta con brillo), 'luz' (encendido). parpado = color del párpado a media asta.
  function ojos(P,cara,{x=.22,y=.02,r=.1,alto=1.15,iris='#3a7bd5',tipo='bola',parpado='',fuera=.004}={}){
    for(const side of [-1,1]){
      const eye=new THREE.Group(),inner=new THREE.Group(),px=side*x,pz=cara(px,y)+fuera;
      eye.position.set(px,y,pz);eye.scale.set(1,1.55,1);eye.userData.x=px;eye.userData.y=y;inner.scale.y=1/1.55;inner.rotation.y=giro(cara,px,y)*.8;eye.add(inner);P.head.add(eye);P.eyes.push(eye);
      const pone=(k,color,[dx,dy,dz],s,line=0)=>quiet(add(inner,sphere(r*k,20,14),flat(color),[dx,dy,dz],s,[],line));
      if(tipo==='bola'){
        pone(1,PAPER,[0,0,0],[1,alto,.3],.1);pone(.62,iris,[side*-.012,0,r*.2],[1,1,.3]);pone(.34,INK,[side*-.012,0,r*.33],[1,1,.3]);pone(.15,PAPER,[side*-.012-r*.2,r*.24,r*.46],[1,1,.3]);
      }else{
        pone(1,tipo==='luz'?iris:INK,[0,0,0],[1,alto,.3],tipo==='luz'?.14:0);pone(.3,PAPER,[-r*.32,r*alto*.42,r*.24],[1,1,.3]);if(tipo==='punto')pone(.14,PAPER,[r*.3,-r*.4,r*.27],[1,1,.3]);
      }
      if(parpado)quiet(add(inner,new THREE.SphereGeometry(r*1.09,20,10,0,PI*2,0,PI*.44),mat(parpado),[],[1,alto,.52],[],.05));
    }
  }
  // Boca: un arco de tinta que sigue la cara. Gira sobre su propio centro: al ponerse triste no sube hasta los ojos.
  function boca(P,cara,{x=0,y=-.16,r=.17,arco=PI*.6,tubo=.019,color=INK}={}){
    const drop=Math.cos(arco/2),low=cara(x,y-r)+.008,end=cara(x+r*Math.sin(arco/2),y-r*drop)+.008,lean=Math.max(-.8,Math.min(.8,(end-low)/(r*(1-drop))));
    const d=r*(1+drop)/2,g=ring(r,tubo,arco);g.translate(-d*Math.cos(arco/2),-d*Math.sin(arco/2),0);
    const lips=quiet(add(P.head,g,flat(color),[x,y-d,(low+end)/2],[],[Math.asin(lean),0,PI+(PI-arco)/2]));
    lips.userData={y:y-d,rz:lips.rotation.z,frown:(PI-arco)/2};P.lips=lips;return lips;
  }
  // Cejas gordas: giro positivo = cara de enfado.
  const cejas=(P,cara,{x=.22,y=.2,largo=.12,grueso=.028,giro:g=0,color=INK})=>{for(const side of [-1,1])quiet(add(P.head,capsule(grueso,largo),flat(color),[side*x,y,cara(side*x,y)+.012],[1,1,.6],[0,giro(cara,side*x,y)*.8,PI/2+side*g]))};
  const mofletes=(P,cara,{x=.38,y=-.14,r=.065,color='#ff9d9d'}={})=>{for(const side of [-1,1])quiet(add(P.head,sphere(r,16,10),flat(color),[side*x,y,cara(side*x,y)],[1.2,.75,.16],[0,giro(cara,side*x,y),0]))};
  // Brazos con manos; r = [hombro, codo, muñeca]. puño = material del guante.
  function brazos(P,m,{r=[.13,.115,.1],immersive,claw,mano=m,textura=false}={}){
    const g=x=>textura?tall(x):x;
    for(const {arm,fore,hand,side} of P.arms){add(arm,g(limb(r[0],r[1],ELBOW)),m,[],[],[],O);add(fore,g(limb(r[1],r[2],.2)),m,[],[],[],O);drawHand(hand,side,mano,{immersive,...(claw?{claw}:{bare:true})})}
  }
  const cadera=(P,m,s=[.37,.19,.3])=>add(P.body,sphere(),m,[0,.64,0],s,[],O);
  const piernas=(P,m,r=.15,l=.22,y=-.26)=>P.legs.forEach(leg=>add(leg,capsule(r,l),m,[0,y,0],[],[],O));
  // Zapato redondo con suela.
  const zapatos=(P,m,suela,k=1)=>P.feet.forEach(f=>{add(f,box(3),m,[0,.15,.02],[.17*k,.115,.255*k],[],O);add(f,box(4),suela,[0,.045,.02],[.182*k,.045,.27*k],[],O)});
  const PERA=[[0,-.4],[.33,-.4],[.41,-.34],[.43,-.16],[.41,.04],[.35,.22],[.26,.33],[.12,.4],[0,.4]],RECTO=[[0,-.4],[.31,-.4],[.36,-.36],[.37,-.2],[.37,.02],[.38,.17],[.35,.28],[.25,.36],[.12,.4],[0,.4]];
  const torso=(P,perfil,m,s=[1.05,1,.86])=>P.torso=add(P.up,lathe(perfil),m,[0,.94,0],s,[],O);
  const pinta=(draw,s)=>mat(null,wrapTex(draw,s));
  const colgado=(padre,P,x,y,z,rot=[0,0,0])=>{const g=new THREE.Group(),h=new THREE.Group();g.position.set(x,y,z);h.rotation.set(...rot);g.add(h);padre.add(g);P.sway.push(g);return h};
  const mancha=(c,x,y,a,b,t=0)=>{c.beginPath();c.ellipse(x,y,a,b,t,0,7);c.fill()};
  const trazo=(c,color,w,puntos)=>{c.strokeStyle=color;c.lineWidth=w;c.lineCap=c.lineJoin='round';c.beginPath();puntos.forEach(([x,y])=>c.lineTo(x,y));c.stroke()};
  // Figura plana con grosor, centrada para que el contorno salga parejo.
  function chapa(puntos,grueso=.05,curva=false){
    const s=new THREE.Shape();if(curva)s.setFromPoints(new THREE.CatmullRomCurve3(puntos.map(([x,y])=>new THREE.Vector3(x,y,0)),true).getPoints(36));else{puntos.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath()}
    const g=new THREE.ExtrudeGeometry(s,{depth:grueso,bevelEnabled:true,bevelThickness:.014,bevelSize:.014,bevelSegments:2});g.center();return g;
  }
  // Vidrio: contorno y pared del fondo por dentro, y delante una capa transparente. Lo de dentro se ve.
  function vidrio(padre,g,pared,color,op,pos=[],s=[1,1,1]){
    quiet(add(padre,g,new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide}),pos,s.map(k=>k*1.03)));
    if(pared)quiet(add(padre,g,new THREE.MeshBasicMaterial({color:pared,side:THREE.BackSide}),pos,s));
    const m=flat(color,op);m.depthWrite=false;return quiet(add(padre,g,m,pos,s));
  }
  // Forro de la cara: por detrás tapa lo que ojos y boca asoman hacia dentro del vidrio. De frente no se ve.
  const forro=(padre,perfil,opciones)=>quiet(add(padre,new THREE.LatheGeometry(new THREE.SplineCurve(perfil.map(([r,y])=>new THREE.Vector2(r,y))).getPoints(24),20,-1.05,2.1),new THREE.MeshBasicMaterial({...opciones,side:THREE.BackSide}),[],[.87,.99,.87]));
  const RAYO=[[.03,.15],[-.09,-.02],[-.015,-.02],[-.04,-.15],[.09,.04],[.015,.04],[.06,.15]];
  const tubo=(puntos,r,n=28)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos.map(p=>new THREE.Vector3(...p))),n,r,10);

  return {
    // Calcetín suelto: el que siempre falta en la colada. Cabeza de punto con el talón de otro color y el elástico arriba.
    'calcetin':immersive=>{
      const A='#f3e6c8',R='#5b4bb0',V='#f08a3c',P=puppet({gap:.18,shoulder:.4}),lana=mat(A),rojo=mat(R),verde=mat(V);
      const rayas=mat(null,paint((c,S)=>{c.fillStyle=A;c.fillRect(0,0,S,S);c.fillStyle=R;c.fillRect(0,S*.2,S,S*.16);c.fillRect(0,S*.6,S,S*.16)},128));
      cadera(P,lana);P.legs.forEach(l=>add(l,tall(capsule(.15,.24)),rayas,[0,-.26,0],[],[],O));
      P.feet.forEach(f=>{add(f,box(2.6),lana,[0,.14,.01],[.17,.13,.26],[],O);add(f,sphere(.15,20,14),verde,[0,.13,.17],[1.05,.8,.85],[],.05)});
      torso(P,PERA,pinta((c,{S,H,F,B,Y})=>{c.fillStyle=A;c.fillRect(0,0,S,H);c.fillStyle=R;for(const v of [.1,.38,.66])c.fillRect(0,Y(v+.13),S,Y(0)-Y(.13));
        c.save();c.translate(F(.38),Y(.31));c.rotate(-.12);c.fillStyle='#f5b63f';c.fillRect(-24,-20,48,40);c.setLineDash([6,5]);trazo(c,INK,2.4,[[-20,-16],[20,-16],[20,16],[-20,16],[-20,-16]]);c.restore()}));
      brazos(P,rayas,{immersive,textura:true,mano:verde});
      const perfil=[[0,-.56],[.36,-.55],[.53,-.44],[.58,-.2],[.57,.06],[.52,.3],[.4,.5],[.2,.6],[0,.62]],cara=torno(perfil,1,.98);
      const punto=mat(null,paint((c,S)=>{c.fillStyle=A;c.fillRect(0,0,S,S);c.strokeStyle='#dccba4';c.lineWidth=3;for(let i=0;i<34;i++){c.beginPath();c.moveTo(i*S/34,0);c.lineTo(i*S/34,S);c.stroke()}c.fillStyle=R;c.fillRect(0,S*.13,S,S*.1);c.fillStyle=V;mancha(c,S*.25,S*.6,S*.15,S*.22)}));punto.map.offset.set(.75,0);
      add(P.head,lathe(perfil),punto,[],[1,1,.98],[],.022);add(P.head,ring(.47,.09),rojo,[0,-.48,0],[1,1,1.5],[PI/2,0,0],O);
      // Puntera: sube, se dobla y cae a un lado como un gorro de dormir.
      const pie=colgado(P.head,P,.02,.42,-.02);for(const [m,x,y,r] of [[lana,.02,.06,.38],[rojo,.14,.24,.34],[lana,.31,.33,.31],[rojo,.49,.3,.285],[lana,.63,.17,.265]])add(pie,sphere(r,22,16),m,[x,y,0],[1,1,.95],[],.035);add(pie,sphere(.27,22,16),verde,[.7,-.04,0],[1,1.2,1.02],[],.045);
      // Etiqueta que se quedó puesta y un hilo suelto.
      add(colgado(P.head,P,-.5,-.36,.3,[0,-.7,.2]),box(5),mat('#ffffff'),[.05,-.1,0],[.075,.11,.012],[],.08);
      ojos(P,cara,{x:.2,y:.04,r:.115,tipo:'bola',iris:V});cejas(P,cara,{x:.21,y:.24,giro:-.28,color:shade(V,.6)});mofletes(P,cara,{x:.37,y:-.13});boca(P,cara,{y:-.13,r:.16});
      return P.done();
    },
    // Nimbo: nube de tormenta en prácticas, con chubasquero y rayos que le cuelgan.
    'nimbo':immersive=>{
      const N='#dfeaf7',G='#8fa7c8',C='#ffcf3d',P=puppet({gap:.18,shoulder:.41}),nube=mat(N),gris=mat(G),capa=mat(C),oro=mat('#ffd84a');
      cadera(P,capa,[.38,.18,.31]);piernas(P,gris,.135,.24);
      P.feet.forEach(f=>{const azul=mat('#3565b8');add(f,box(3),azul,[0,.15,.02],[.175,.12,.265],[],O);add(f,capsule(.155,.12),azul,[0,.3,-.06],[],[],O);add(f,ring(.155,.034),capa,[0,.42,-.06],[],[PI/2,0,0],.05);add(f,box(4),capa,[0,.04,.02],[.188,.04,.28],[],O)});
      torso(P,[[0,-.44],[.42,-.44],[.47,-.38],[.44,-.2],[.4,0],[.37,.17],[.3,.31],[.14,.4],[0,.4]],pinta((c,{S,H,F,Y})=>{c.fillStyle=C;c.fillRect(0,0,S,H);trazo(c,shade(C,.6),4,[[F(0),0],[F(0),H]]);c.fillStyle=shade(C,.84);c.fillRect(0,Y(.07),S,H);c.fillStyle='#3565b8';for(const v of [.2,.42,.64])mancha(c,F(.11),Y(v),8,8);for(const s of [-1,1])trazo(c,shade(C,.6),4,[[F(s*.34),Y(.33)],[F(s*.7),Y(.35)]])}));
      add(P.up,ring(.27,.07),capa,[0,1.24,0],[1.1,1,1.2],[PI/2,0,0],O);
      // Gota de lluvia esmaltada en el pecho.
      add(P.up,chapa([[0,.092],[-.055,.002],[-.04,-.046],[0,-.06],[.04,-.046],[.055,.002]],.012,true),mat('#3565b8'),[-.177,1.018,.285],[.86,.86,1],[-.22,-.36,0],.05);
      brazos(P,capa,{immersive,mano:nube,r:[.14,.13,.125]});
      const cara=huevo(.6,.48,.55,-.04);
      add(P.head,sphere(1,36,26),nube,[0,-.04,0],[.6,.48,.55],[],.022);
      for(const [x,y,z,r] of [[-.5,.02,-.04,.3],[.5,-.02,-.04,.31],[-.3,.36,-.02,.33],[.14,.46,-.04,.38],[.45,.3,-.06,.27],[-.24,.14,-.4,.36],[.26,.12,-.4,.36],[0,-.24,-.32,.33]])add(P.head,sphere(r,22,16),nube,[x,y,z],[],[],.034);
      for(const [x,z,k] of [[-.56,.06,1],[.56,.06,1]])add(colgado(P.head,P,x,-.24,z),chapa(RAYO),oro,[0,-.16,0],[1.25*k,1.4*k,1.2],[],.1);
      add(P.head,chapa(RAYO),oro,[.17,.96,-.04],[1.15,1.35,1.3],[0,0,-.12],.1);
      ojos(P,cara,{x:.2,y:.02,r:.1,alto:1.25,tipo:'punto'});cejas(P,cara,{x:.21,y:.22,giro:.3,color:G,largo:.11,grueso:.032});mofletes(P,cara,{x:.37,y:-.14,color:'#9fc3f2'});boca(P,cara,{y:-.13,r:.12,arco:PI*.75});
      return P.done();
    },
    // Bobino: robot de cobre con una bobina en la cabeza y dos electrodos.
    'bobino':immersive=>{
      const CU='#d9804a',T='#2a6f77',P=puppet({gap:.18,shoulder:.44}),cobre=metal(CU),oro=metal('#f6f6f6','or'),teal=mat(T),osc=mat('#2c3440'),luz=flat('#7ff2e4');
      cadera(P,osc,[.33,.16,.27]);P.legs.forEach(l=>{add(l,capsule(.1,.32),osc,[0,-.26,0],[],[],O);for(const y of [-.14,-.26,-.38])add(l,ring(.1,.036),cobre,[0,y,0],[],[PI/2,0,0],.05)});
      P.feet.forEach(f=>{add(f,box(5),teal,[0,.13,.02],[.17,.1,.25],[],O);add(f,box(5),osc,[0,.04,.02],[.18,.04,.265],[],O);add(f,sphere(.045,12,8),oro,[0,.22,.13],[1,.6,1],[],.08)});
      // La animación cambia la escala vertical del torso: la caja lleva sus medidas en la geometría.
      P.torso=add(P.up,box(4.2).scale(.4,.36,.31),cobre,[0,.93,0],[],[],O);const caja=new THREE.Group();caja.scale.set(.4,.36,.31);P.torso.add(caja);
      quiet(add(caja,new THREE.CylinderGeometry(.5,.5,.12,30),osc,[0,.08,.96],[1,1,1.12],[PI/2,0,0]));quiet(add(caja,ring(.5,.07),oro,[0,.08,1.02],[1,1.12,1]));
      quiet(add(caja,new THREE.CircleGeometry(.4,26),flat('#f4ecd4'),[0,.08,1.03],[1,1.12,1]));quiet(add(caja,box(4),flat('#d8412f'),[.09,.2,1.05],[.045,.24,.02],[0,0,-.6]));quiet(add(caja,sphere(.08,12,8),flat(INK),[0,.02,1.06],[1,1,.4]));
      for(const s of [-1,1])for(const y of [-.68,.72])quiet(add(caja,sphere(.08,12,8),oro,[s*.72,y,.8],[1,1,.6],[],.1));
      for(const {arm,fore,hand,side} of P.arms){add(arm,sphere(.165,22,16),teal,[side*.02,.01,0],[],[],O);add(arm,limb(.095,.09,ELBOW),osc,[],[],[],O);add(fore,sphere(.11,18,12),oro,[],[],[],.05);add(fore,limb(.12,.13,.2),cobre,[],[],[],O);drawHand(hand,side,teal,{immersive,bare:true})}
      add(P.up,ring(.17,.06),osc,[0,1.27,0],[],[PI/2,0,0],O);
      add(P.head,box(4.4),cobre,[0,-.06,0],[.6,.47,.5],[],.024);
      const cara=()=>.52;quiet(add(P.head,box(4.6),osc,[0,-.03,.42],[.49,.32,.1],[],.03));
      for(const s of [-1,1]){add(P.head,new THREE.CylinderGeometry(.15,.17,.13,22),teal,[s*.62,-.06,0],[],[0,0,-s*PI/2],.05);add(P.head,sphere(.075,16,10),oro,[s*.7,-.06,0],[],[],.07);quiet(add(P.head,sphere(.032,10,8),oro,[s*.47,-.42,.4],[],[],.12))}
      // Bobina: carrete de tinta con el hilo de cobre y la bola encendida.
      add(P.head,new THREE.CylinderGeometry(.27,.3,.07,28),teal,[0,.43,0],[],[],.05);add(P.head,new THREE.CylinderGeometry(.13,.15,.4,20),osc,[0,.63,0],[]);
      for(let i=0;i<5;i++)add(P.head,ring(.185-i*.008,.042),oro,[0,.5+i*.075,0],[],[PI/2,0,0],.05);
      add(P.head,new THREE.CylinderGeometry(.2,.2,.05,24),teal,[0,.87,0],[],[],.06);add(P.head,sphere(.13,20,14),flat('#7ff2e4'),[0,1,0],[],[],.09);
      for(const s of [-1,1])add(P.head,chapa(RAYO,.03),flat('#7ff2e4'),[s*.33,.98,0],[.9,.9,1],[0,0,PI/2+s*.15],.16);
      ojos(P,cara,{x:.2,y:.05,r:.095,alto:1.2,tipo:'luz',iris:'#7ff2e4'});boca(P,cara,{y:-.07,r:.15,arco:PI*.6,color:'#7ff2e4'});
      return P.done();
    },
    // Hojarasco: dragón pequeño de otoño, con alas y cresta de hojas secas.
    'hojarasco':immersive=>{
      const T='#7f8742',C='#ecd3a0',M='#f0a22e',H='#d94f2c',P=puppet({gap:.19,shoulder:.42,handSize:1.2}),teja=mat(T),crema=mat(C),vino=mat(M),oro=mat('#6b4630'),hoja=mat(H);
      const HOJA=[[0,-.3],[.07,-.17],[.25,-.18],[.19,-.05],[.33,.08],[.17,.1],[.13,.25],[.05,.17],[0,.38],[-.05,.17],[-.13,.25],[-.17,.1],[-.33,.08],[-.19,-.05],[-.25,-.18],[-.07,-.17]];
      cadera(P,teja,[.4,.2,.32]);piernas(P,teja,.165,.18,-.25);P.feet.forEach(f=>paw(f,teja,crema,.18,.07));
      torso(P,PERA,pinta((c,{S,H:h,F,B,Y})=>{c.fillStyle=T;c.fillRect(0,0,S,h);c.fillStyle=C;mancha(c,F(0),Y(.4),62,84);for(const v of [.14,.28,.42,.56])trazo(c,'#b98f55',4,[[F(-.42),Y(v+.03)],[F(0),Y(v)],[F(.42),Y(v+.03)]]);
        c.strokeStyle=shade(T,.78);c.lineWidth=4;for(let i=0;i<5;i++)for(let j=0;j<4;j++){c.beginPath();c.arc(B(-.55+j*.36+(i%2)*.18),Y(.2+i*.14),13,0,PI);c.stroke()}}),[1.05,1,.9]);
      brazos(P,teja,{immersive,claw:crema});
      const nervio=(g,k)=>quiet(add(g,capsule(.016,.42),vino,[0,-.02,.045],[k,k,.6]));
      for(const s of [-1,1]){const g=new THREE.Group();g.position.set(s*.2,1.08,-.33);g.rotation.set(-.15,-s*.35,-s*.95);P.up.add(g);const ala=new THREE.Group();ala.position.y=.42;ala.scale.setScalar(1.15);g.add(ala);add(ala,chapa(HOJA,.04),hoja,[],[],[],.06);nervio(ala,1);add(g,capsule(.035,.16),vino,[0,.06,0],[],[],.08)}
      const cola=colgado(P.body,P,0,.6,-.26);for(let i=0;i<7;i++)add(cola,sphere(.15-i*.014,16,12),teja,[0,-.22*Math.sin(i/6*PI*.8),-.03-i*.1],[],[],.05);add(cola,chapa(HOJA,.04),hoja,[0,.03,-.78],[.75,.75,1],[-1,0,0],.07);
      skull(P.head,headTex(c=>{c.fillStyle=T;c.fillRect(-2,-1,7,2);c.fillStyle=shade(T,.8);for(const [x,y] of [[-.5,.3],[-.62,.18],[.5,.3],[.62,.18],[1.6,.2],[1.9,0],[2.2,.25],[2.4,-.1],[1.7,-.25]])mancha(c,x,y,.05,.04)}));
      const morro=huevo(.36,.23,.2,-.26,.5);add(P.head,sphere(),crema,[0,-.26,.5],[.36,.23,.2],[],.04);for(const s of [-1,1])quiet(add(P.head,sphere(.026,10,8),flat('#6b4630'),[s*.09,-.14,.672],[1,.8,.4]));
      for(const s of [-1,1]){add(P.head,cone(.1,.36,16),oro,[s*.34,.66,-.02],[],[-.25,0,-s*.35],.07);const o=colgado(P.head,P,s*.58,.12,-.05,[0,-s*.3,-s*1.35]);add(o,chapa(HOJA,.04),hoja,[0,.24,0],[.75,.85,1],[],.07)}
      for(const [y,z,k,m] of [[.62,.16,.62,hoja],[.68,-.12,.75,vino],[.5,-.46,.7,hoja],[.12,-.64,.62,vino]])add(P.head,chapa(HOJA,.05),m,[0,y,z],[k,k,1],[-Math.atan2(-z,y)*1.0,PI/2,0,'YXZ'],.07);
      ojos(P,cubo,{x:.24,y:.1,r:.115,alto:1.2,iris:'#f0a22e'});cejas(P,cubo,{x:.25,y:.31,giro:.2,color:'#6b4630'});boca(P,morro,{y:-.2,r:.13,arco:PI*.65});
      return P.done();
    },
    // Migas: rebanada de pan con mantequilla que se derrite y calcetines de mermelada.
    'migas':immersive=>{
      const PAN='#f6d79c',COR='#a9622c',R='#c9324a',P=puppet({gap:.17,shoulder:.38}),pan=mat(PAN),corteza=mat(COR),mermelada=mat(R),mant=mat('#ffe45e');
      cadera(P,corteza,[.35,.18,.29]);piernas(P,pan,.125,.26);
      P.feet.forEach(f=>{add(f,box(3),mermelada,[0,.14,.02],[.165,.12,.25],[],O);add(f,capsule(.145,.05),mermelada,[0,.27,-.06],[],[],O)});
      torso(P,RECTO,pinta((c,{S,H,F,Y})=>{c.fillStyle=COR;c.fillRect(0,0,S,H);c.fillStyle=PAN;c.beginPath();c.roundRect(F(-.66),Y(.95),F(.66)-F(-.66),Y(.08)-Y(.95),30);c.fill();
        // Delantal de cuadros de mantel.
        c.save();c.beginPath();c.roundRect(F(-.5),Y(.6),F(.5)-F(-.5),Y(.06)-Y(.6),14);c.clip();c.fillStyle='#fff7ee';c.fillRect(0,0,S,H);c.fillStyle='#e2566a88';for(let i=0;i<8;i++){c.fillRect(F(-.5)+i*22,0,11,H);c.fillRect(0,Y(.6)+i*22,S,11)}c.restore();trazo(c,INK,3,[[F(-.5),Y(.6)],[F(.5),Y(.6)]]);for(const s of [-1,1])trazo(c,'#e2566a',7,[[F(s*.4),Y(.6)],[F(s*.4),0]])}));
      // Bolsillo de fresa con dos hojas en el delantal.
      add(P.up,sphere(.073,16,12),mermelada,[0,.82,.308],[1.1,1,.48],[],.07);
      const hoja=mat('#489449');
      for(const s of [-1,1])add(P.up,sphere(.04,12,8),hoja,[s*.031,.88,.333],[1.2,.55,.4],[0,0,s*.42],.06);
      brazos(P,pan,{immersive,r:[.115,.105,.095]});
      const REB=[[-.5,-.5],[-.55,-.2],[-.52,.1],[-.66,.26],[-.62,.5],[-.36,.62],[0,.58],[.36,.62],[.62,.5],[.66,.26],[.52,.1],[.55,-.2],[.5,-.5],[.2,-.56],[-.2,-.56]];
      add(P.head,chapa(REB,.4,true),corteza,[],[1.04,1.03,1],[],.03);add(P.head,chapa(REB.map(([x,y])=>[x*.86,y*.86]),.5,true),pan,[0,-.005,0],[]);
      const cara=()=>.268,r=rand(9);for(let i=0;i<11;i++){const x=-.45+r()*.9,y=-.42+r()*.85;if(Math.abs(x)<.36&&Math.abs(y+.05)<.27)continue;quiet(add(P.head,sphere(.022+r()*.014,8,6),flat('#dcae66'),[x,y,.262],[1.2,1,.2]))}
      // Mantequilla, ladeada como una boina, con un churrete.
      add(P.head,box(6),mant,[.12,.69,.02],[.25,.1,.22],[0,.25,-.1],.05);add(P.head,box(2.4),mant,[.12,.56,.06],[.36,.06,.27],[0,0,-.06],.05);add(P.head,capsule(.06,.12),mant,[.3,.46,.285],[1,1,.6],[],.07);add(P.head,capsule(.045,.05),mant,[-.05,.48,.285],[1,1,.6],[],.07);
      ojos(P,cara,{x:.19,y:.02,r:.1,alto:1.25,tipo:'punto'});mofletes(P,cara,{x:.33,y:-.12,color:'#f29a6b'});boca(P,cara,{y:-.1,r:.14,arco:PI*.75});
      return P.done();
    },
    // Pinchín: cactus en su maceta de barro, con una flor que cuida mucho.
    'pinchin':immersive=>{
      const V='#4fa36a',B='#cf6f43',P=puppet({gap:.17,shoulder:.42}),verde=mat(V),barro=mat(B),rosa=mat('#f56fa1'),crema=mat('#fff3cf'),puas=(c,S,n,m)=>{for(let i=0;i<n;i++)for(let j=0;j<m;j++){const x=(i+.5)*S/n,y=(j+.3+(i%2)*.4)*S/m,k=S/60;for(const a of [0,1.05,2.1])trazo(c,'#fdf6d8',S/150,[[x-Math.cos(a)*k,y-Math.sin(a)*k*.8],[x+Math.cos(a)*k,y+Math.sin(a)*k*.8]])}};
      cadera(P,barro,[.33,.17,.29]);piernas(P,verde,.125,.26);zapatos(P,barro,mat(shade(B,.6)));
      torso(P,[[0,-.4],[.27,-.4],[.31,-.36],[.35,-.12],[.4,.14],[.42,.26],[.38,.33],[.2,.38],[0,.39]],pinta((c,{S,H,F,Y})=>{c.fillStyle=B;c.fillRect(0,0,S,H);c.fillStyle='#fbe3c0';c.fillRect(0,Y(.5),S,Y(.18)-Y(.5));c.fillStyle='#2f7f86';for(let i=0;i<16;i++){c.beginPath();c.moveTo(i*S/16,Y(.2));c.lineTo((i+.5)*S/16,Y(.48));c.lineTo((i+1)*S/16,Y(.2));c.fill()}trazo(c,INK,2.5,[[0,Y(.5)],[S,Y(.5)]]);trazo(c,INK,2.5,[[0,Y(.18)],[S,Y(.18)]])}));
      add(P.up,ring(.4,.075),barro,[0,1.2,0],[1.05,.88,1.3],[PI/2,0,0],O);
      const brazo=mat(null,paint((c,S)=>{c.fillStyle=V;c.fillRect(0,0,S,S);puas(c,S,6,3)},128));brazos(P,brazo,{immersive,textura:true,mano:verde,r:[.13,.12,.11]});
      // Cabeza con gajos: el torno ondulado.
      const perfil=[[0,-.55],[.3,-.54],[.5,-.42],[.57,-.16],[.57,.12],[.5,.38],[.32,.56],[.12,.62],[0,.62]],g=lathe(perfil,84),p=g.attributes.position;
      for(let i=0;i<p.count;i++){const a=Math.atan2(p.getX(i),p.getZ(i)),k=1+.045*Math.cos(a*14);p.setX(i,p.getX(i)*k);p.setZ(i,p.getZ(i)*k)}g.computeVertexNormals();
      const piel=mat(null,paint((c,S)=>{c.fillStyle=V;c.fillRect(0,0,S,S);c.fillStyle=shade(V,.78);for(let i=0;i<14;i++)c.fillRect((i+.5)*S/14-S*.008,0,S*.016,S);for(let i=0;i<14;i++)for(let j=0;j<5;j++){const x=i*S/14,y=(j+.5+(i%2)*.4)*S/5.4;if((i===0||i===1||i===13)&&y>S*.3&&y<S*.86)continue;for(const a of [0,1.05,2.1])for(const dx of [0,S])trazo(c,'#fdf6d8',S/170,[[x+dx-Math.cos(a)*8,y-Math.sin(a)*8],[x+dx+Math.cos(a)*8,y+Math.sin(a)*8]])}}));piel.map.offset.set(.75,0);
      add(P.head,g,piel,[],[],[],.024);const base=torno(perfil),cara=(x,y)=>base(x,y)*1.035;
      // Dos bracitos de cactus en la cabeza y la flor.
      for(const s of [-1,1]){add(P.head,capsule(.11,.13),verde,[s*.68,s*.08,0],[],[0,0,PI/2],.05);add(P.head,capsule(.115,.17),verde,[s*.82,.16+s*.08,0],[],[],.05);quiet(add(P.head,sphere(.05,10,8),rosa,[s*.82,.38+s*.08,0],[],[],.09))}
      const flor=colgado(P.head,P,-.06,.6,.04,[.25,0,.1]);for(let i=0;i<7;i++){const a=i/7*PI*2;add(flor,sphere(.125,14,10),rosa,[Math.cos(a)*.17,.07,Math.sin(a)*.17],[1.1,.55,.75],[0,-a,.35],.07)}add(flor,sphere(.1,14,10),mat('#ffd23f'),[0,.12,0],[1,.8,1],[],.07);
      ojos(P,cara,{x:.2,y:.0,r:.1,alto:1.2,tipo:'punto'});cejas(P,cara,{x:.21,y:.21,giro:-.25,color:shade(V,.45)});mofletes(P,cara,{x:.35,y:-.15,color:'#f58fb0'});boca(P,cara,{y:-.13,r:.13,arco:PI*.7});
      return P.done();
    },
    // Remiendo: fantasma de sábana con parches de todas las telas de la casa.
    'remiendo':immersive=>{
      const B='#e9e4f7',P=puppet({gap:.17,shoulder:.38}),tela=mat(B),rojo=mat('#e5533d'),azul=mat('#3f6fc4'),blanco=mat('#ffffff');
      const parche=(c,x,y,w,h,t,color,raya)=>{c.save();c.translate(x,y);c.rotate(t);c.fillStyle=color;c.fillRect(-w/2,-h/2,w,h);c.save();c.beginPath();c.rect(-w/2,-h/2,w,h);c.clip();raya(c,w,h);c.restore();c.setLineDash([w*.13,w*.1]);trazo(c,INK,w*.05,[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2],[-w/2,-h/2]]);c.restore()};
      const lunar=color=>(c,w,h)=>{c.fillStyle=color;for(let i=-2;i<3;i++)for(let j=-2;j<3;j++)mancha(c,(i+(j&1)*.5)*w*.3,j*h*.24,w*.075,w*.075)},cuadro=color=>(c,w,h)=>{c.fillStyle=color;for(let i=-3;i<3;i++){c.fillRect(i*w*.25,-h,w*.12,h*2);c.fillRect(-w,i*h*.25,w*2,h*.12)}};
      cadera(P,tela,[.3,.16,.26]);piernas(P,tela,.11,.3);
      P.feet.forEach((f,i)=>{const m=i?azul:rojo;add(f,box(3),m,[0,.15,.02],[.17,.12,.255],[],O);add(f,box(4),blanco,[0,.045,.02],[.18,.045,.27],[],O);add(f,sphere(.1,14,10),blanco,[0,.12,.22],[1.2,.75,.7],[],.05)});
      // Sábana con el bajo ondulado.
      const g=lathe([[.5,-.5],[.5,-.47],[.44,-.2],[.38,.05],[.31,.25],[.2,.37],[0,.4]],60),p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),a=Math.atan2(p.getX(i),p.getZ(i)),k=Math.max(0,(.05-y)/.55),s=1+.13*k*Math.cos(a*8);p.setX(i,p.getX(i)*s);p.setZ(i,p.getZ(i)*s);p.setY(i,y+.05*k*k*Math.cos(a*8+1))}g.computeVertexNormals();
      const m=pinta((c,{S,H,F,B:E,Y})=>{c.fillStyle=B;c.fillRect(0,0,S,H);parche(c,F(-.3),Y(.42),58,50,.15,'#ffcf4a',lunar('#e5533d'));parche(c,F(.42),Y(.2),46,46,-.2,'#8fd0c5',cuadro('#ffffff'));parche(c,E(.2),Y(.5),70,56,-.12,'#f39ab4',lunar('#ffffff'));parche(c,E(-.45),Y(.22),48,44,.2,'#7f9fe0',cuadro('#ffffff88'))});m.side=THREE.DoubleSide;
      P.torso=add(P.up,g,m,[0,.94,0],[1,1,.88],[],.025);
      brazos(P,tela,{immersive,r:[.12,.125,.13]});
      skull(P.head,headTex(c=>{c.fillStyle=B;c.fillRect(-2,-1,7,2);parche(c,.46,.33,.34,.3,.15,'#7f9fe0',cuadro('#ffffff'));parche(c,1.75,.1,.46,.4,-.12,'#8fd0c5',lunar('#ffffff'));parche(c,-.98,-.12,.4,.36,.1,'#ffcf4a',lunar('#e5533d'))}));
      // Moño de sábana atado con una cinta y las dos puntas.
      add(P.head,cone(.3,.3,20),tela,[0,.63,0],[],[],.035);add(P.head,ring(.12,.05),rojo,[0,.72,0],[],[PI/2,0,0],.05);const mono=colgado(P.head,P,0,.74,0);for(const [x,r] of [[-.13,.75],[.13,-.75],[0,0]])add(mono,sphere(.13,16,12),tela,[x,.13+(x?0:.06),0],[.75,1.35,.6],[0,0,r],.06);
      for(const s of [-1,1])add(colgado(P.head,P,s*.1,.7,.12,[-.3,0,s*.8]),capsule(.036,.15),rojo,[0,-.12,.02],[1.2,1,.6],[],.07);
      ojos(P,cubo,{x:.21,y:.0,r:.125,alto:1.35,tipo:'punto'});mofletes(P,cubo,{x:.4,y:-.17,color:'#f39ab4'});boca(P,cubo,{y:-.17,r:.11,arco:PI*.8});
      return P.done();
    },
    // Don Remanso: capibara de balneario, en albornoz y con tres cantos en equilibrio sobre la cabeza.
    'remanso':immersive=>{
      const M='#a9754a',O2='#6d4630',T='#2fa79b',P=puppet({gap:.18,shoulder:.43}),pelo=mat(M),osc=mat(O2),bata=mat(T),blanco=mat('#f7f3e8');
      cadera(P,bata,[.41,.2,.33]);piernas(P,pelo,.14,.22);P.feet.forEach(f=>{add(f,box(3),pelo,[0,.13,.03],[.15,.09,.24],[],O);add(f,box(5),blanco,[0,.04,.02],[.18,.04,.28],[],O);add(f,ring(.15,.055,PI),blanco,[0,.1,.1],[1.12,1,1.4],[],.05)});
      torso(P,[[0,-.44],[.42,-.44],[.46,-.38],[.45,-.18],[.42,.04],[.38,.2],[.28,.33],[.12,.4],[0,.4]],pinta((c,{S,H,F,B,Y})=>{c.fillStyle=T;c.fillRect(0,0,S,H);c.fillStyle=M;c.beginPath();c.moveTo(F(-.45),0);c.lineTo(F(.45),0);c.lineTo(F(0),Y(.5));c.fill();
        for(const [a,b] of [[-.5,.06],[.5,-.02]]){trazo(c,INK,25,[[F(a),0],[F(b),Y(.42)]]);trazo(c,'#f7f3e8',20,[[F(a),0],[F(b),Y(.42)]])}trazo(c,shade(T,.65),4,[[F(.1),Y(.3)],[F(.16),H]]);c.fillStyle=INK;c.fillRect(0,Y(.4),S,30);c.fillStyle='#f7f3e8';c.fillRect(0,Y(.4)+3,S,24);
        // Tres ondas de agua termal en la espalda.
        for(let i=0;i<3;i++){c.strokeStyle='#f7f3e8';c.lineWidth=7;c.beginPath();c.moveTo(B(-.3+i*.3),Y(.52));c.bezierCurveTo(B(-.45+i*.3),Y(.6),B(-.15+i*.3),Y(.66),B(-.3+i*.3),Y(.76));c.stroke()}}));
      for(const s of [-1,1])add(P.up,capsule(.035,.16),blanco,[.12+s*.055,.66,.4],[1,1,.6],[-.12,0,s*.22],.07);add(P.up,sphere(.06,12,8),blanco,[.12,.77,.385],[1.2,.9,.8],[],.07);
      brazos(P,bata,{immersive,mano:osc,r:[.15,.145,.145]});for(const {fore} of P.arms)add(fore,ring(.135,.04),blanco,[0,-.2,0],[],[PI/2,0,0],.05);
      skull(P.head,headTex(c=>{c.fillStyle=M;c.fillRect(-2,-1,7,2);c.fillStyle=shade(M,.82);const r=rand(5);for(let i=0;i<60;i++){const x=-1+r()*4,y=-.8+r()*1.6;c.fillRect(x,y,.018,.09)}}));
      // Hocico alto, ancho y cortado en plano, con la nariz arriba del todo; orejas pequeñas y altas.
      const claro=mat(shade(M,1.22));add(P.head,box(3.4),claro,[0,-.17,.52],[.42,.34,.36],[],.03);const morro=(x,y)=>.52+.36*Math.max(0,1-Math.abs(x/.42)**3.4-Math.abs((y+.17)/.34)**3.4)**(1/3.4);
      add(P.head,box(2.8),osc,[0,.09,.8],[.27,.085,.1],[-.35,0,0],.05);for(const s of [-1,1])quiet(add(P.head,sphere(.036,10,8),flat(INK),[s*.13,.075,.895],[1.2,.75,.3]));
      quiet(add(P.head,capsule(.013,.09),flat(INK),[0,-.1,.884]));
      for(const s of [-1,1]){add(P.head,sphere(.085,14,10),osc,[s*.5,.47,-.2],[.8,1.1,.6],[0,s*.5,-s*.5],.07);for(const y of [-.16,-.27])quiet(add(P.head,sphere(.014,8,6),flat(O2),[s*.27,y,morro(.27,y)]))}
      const pila=colgado(P.head,P,0,.56,.04);for(const [y,a,b,c,x] of [[.07,.27,.1,'#8b96a3',0],[.23,.2,.085,'#d9d3c4',.03],[.36,.13,.07,'#5d6875',-.01]])add(pila,sphere(),mat(c),[x,y,0],[a,b,a*.85],[],.05);
      add(P.head,ring(.55,.05),blanco,[0,.36,0],[1.02,.96,1.5],[PI/2,0,0],.03);
      ojos(P,cubo,{x:.4,y:.2,r:.085,alto:1.05,iris:'#5a3a25',parpado:shade(M,.85)});boca(P,morro,{y:-.12,r:.16,arco:PI*.6});
      return P.done();
    },
    // Mala Pila: pila eléctrica a la que siempre le queda una rayita.
    'malapila':immersive=>{
      const L='#c8e63c',N='#3a2f63',P=puppet({gap:.17,shoulder:.42}),noche=mat(N),lima=mat(L),plata=metal('#dfe6ee'),goma=mat('#201b36');
      cadera(P,noche,[.35,.17,.3]);piernas(P,goma,.115,.3);zapatos(P,lima,goma,1.05);
      torso(P,[[0,-.4],[.35,-.4],[.38,-.37],[.38,-.2],[.38,0],[.38,.2],[.38,.33],[.33,.38],[0,.4]],pinta((c,{S,H,F,B,Y})=>{c.fillStyle=N;c.fillRect(0,0,S,H);c.fillStyle=L;c.fillRect(0,Y(.12),S,H);c.fillRect(0,0,S,Y(.88));
        // Indicador de carga: cuatro rayas y solo una encendida.
        c.fillStyle='#f4f1e4';c.beginPath();c.roundRect(F(-.52),Y(.74),F(.52)-F(-.52),Y(.3)-Y(.74),12);c.fill();c.lineWidth=4;c.strokeStyle=INK;c.stroke();for(let i=0;i<4;i++){c.fillStyle=i?'#c9c4d6':'#ef4136';c.beginPath();c.roundRect(F(-.44)+i*28.5,Y(.67),22,Y(.37)-Y(.67),5);c.fill()}
        c.save();c.translate(B(0),Y(.5));c.scale(300,-300);c.fillStyle=L;c.beginPath();RAYO.forEach(([x,y])=>c.lineTo(x,y));c.fill();c.restore()}),[1.04,1,.9]);
      brazos(P,goma,{immersive,mano:lima,r:[.1,.095,.09]});for(const {fore} of P.arms)add(fore,ring(.09,.035),lima,[0,-.18,0],[],[PI/2,0,0],.06);
      const perfil=[[0,-.56],[.48,-.56],[.56,-.52],[.57,-.4],[.57,0],[.57,.36],[.56,.46],[.48,.5],[0,.5]],cara=torno(perfil);
      const m=mat(null,paint((c,S)=>{c.fillStyle=N;c.fillRect(0,0,S,S);c.fillStyle=L;c.fillRect(0,0,S,S*.27);c.beginPath();for(let i=0;i<=12;i++)c.lineTo(i*S/12,S*(.27+(i%2)*.08));c.lineTo(S,0);c.lineTo(0,0);c.fill();c.fillRect(0,S*.93,S,S)}));m.map.offset.set(.75,0);
      add(P.head,lathe(perfil),m,[],[],[],.022);add(P.head,ring(.5,.055),plata,[0,.49,0],[1,1,1.1],[PI/2,0,0],O);add(P.head,new THREE.CylinderGeometry(.47,.47,.04,36),plata,[0,.51,0]);add(P.head,lathe([[0,-.1],[.21,-.1],[.22,-.07],[.2,.07],[.16,.1],[0,.1]],30),plata,[0,.62,0],[],[],.06);
      // Chispas de mal humor.
      for(const s of [-1,1])add(P.head,chapa(RAYO),mat('#ffd23f'),[s*.45,.76,0],[.9,1.05,1],[0,0,-s*.7],.1);
      // Cara clara, para que se lea sobre lo oscuro.
      quiet(add(P.head,new THREE.CylinderGeometry(.578,.578,.62,30,1,true,-.72,1.44),flat('#f4f1e4'),[0,-.12,0]));
      const piel=(x,y)=>Math.sqrt(Math.max(0,.334-x*x));ojos(P,piel,{x:.2,y:.0,r:.11,iris:'#7a5bd0'});cejas(P,piel,{x:.19,y:.12,giro:.5,largo:.17,grueso:.04});boca(P,piel,{y:-.42,r:.14,arco:PI*.6});
      // De natural está enfadado: la boca del revés.
      Object.assign(P.lips.userData,{rz:PI*.2,y:-.3});P.lips.rotation.set(0,0,PI*.2);P.lips.position.set(0,-.3,.584);
      return P.done();
    },
    // Derretina: helado de dos bolas que llega siempre tarde.
    'derretina':immersive=>{
      const G='#e8a955',F1='#f79ab8',M='#8fdcc0',P=puppet({gap:.15,shoulder:.42}),fresa=mat(F1),menta=mat(M),choco=mat('#6b3a26'),gal=mat(G);
      cadera(P,gal,[.27,.16,.24]);piernas(P,fresa,.11,.3);zapatos(P,choco,mat('#fff3dc'),.95);
      torso(P,[[0,-.44],[.2,-.44],[.26,-.4],[.33,-.12],[.4,.14],[.43,.28],[.38,.35],[.2,.39],[0,.4]],pinta((c,{S,H,Y})=>{c.fillStyle=G;c.fillRect(0,0,S,H);for(let i=-9;i<20;i++){trazo(c,shade(G,.66),4.5,[[i*32,0],[i*32+H,H]]);trazo(c,shade(G,.66),4.5,[[i*32,0],[i*32-H,H]])}
        c.fillStyle=F1;c.beginPath();c.moveTo(0,0);c.lineTo(0,Y(.78));for(let i=0;i<8;i++){const x=i*S/8,w=S/16,d=[.5,.66,.42,.6,.52,.68,.46,.62][i];c.bezierCurveTo(x,Y(d),x+w,Y(d),x+w,Y(.78));c.quadraticCurveTo(x+w*1.5,Y(.86),x+2*w,Y(.78))}c.lineTo(S,0);c.fill();c.lineWidth=3;c.strokeStyle=INK;c.stroke()}),[1.05,1,.9]);
      brazos(P,fresa,{immersive,r:[.115,.105,.1]});
      const cara=huevo(.6,.53,.57,-.04);add(P.head,sphere(1,36,26),fresa,[0,-.04,0],[.6,.53,.57],[],.022);
      // Faldón de la bola y goterones.
      for(let i=0;i<12;i++){const a=i/12*PI*2;add(P.head,sphere(.16,14,10),fresa,[Math.sin(a)*.47,-.36,Math.cos(a)*.44],[1.05,.75,1],[],.045)}for(const [a,y] of [[.85,-.44],[-1.3,-.48],[2.5,-.5]])add(P.head,capsule(.06,.12),fresa,[Math.sin(a)*.54,y,Math.cos(a)*.51],[],[],.07);
      add(P.head,sphere(.42,28,20),menta,[-.03,.52,-.02],[1.05,.92,1],[],.03);for(const [a,l] of [[-.5,.1],[.35,.16],[1.4,.07],[2.6,.14],[-1.8,.12]])add(P.head,capsule(.075,l),menta,[Math.sin(a)*.42-.03,.4-l/2,Math.cos(a)*.42],[],[],.06);
      const r=rand(4);for(let i=0;i<11;i++){const a=r()*PI*2,h=.3+r()*.6;quiet(add(P.head,capsule(.018,.05),i%3?choco:flat('#ffd23f'),[Math.sin(a)*Math.cos(h)*.435-.03,.52+Math.sin(h)*.385,Math.cos(a)*Math.cos(h)*.41-.02],[],[r()*3,r()*3,r()*3]))}
      add(P.head,new THREE.CylinderGeometry(.065,.065,.55,16),gal,[.3,.92,-.08],[],[.1,0,-.45],.05);add(P.head,sphere(.12,18,12),mat('#e0263c'),[-.1,.98,.04],[],[],.07);add(P.head,tubo([[-.1,1.06,.04],[-.07,1.18,.02],[.0,1.24,0]],.02,10),choco,[],[]);
      ojos(P,cara,{x:.21,y:.0,r:.1,alto:1.2,iris:'#6b3a26'});mofletes(P,cara,{x:.38,y:-.15,color:'#ee5f88'});boca(P,cara,{y:-.13,r:.13,arco:PI*.75});
      return P.done();
    },
    // Branquio: anfibio de charca nocturna, con branquias de pluma. No sabe nadar: va siempre con manguitos.
    'branquio':immersive=>{
      const A='#7a467c',C='#ffe2b4',R='#ee9aa8',T='#1f8f86',P=puppet({gap:.18,shoulder:.42,handSize:1.2}),piel=mat(A),crema=mat(C),rosa=mat(R),aleta=mat('#9a6394'),agua=mat(T),goma=mat('#ffb52e'),puno=mat('#fff6e4');
      cadera(P,agua,[.39,.2,.32]);P.legs.forEach(l=>{add(l,capsule(.13,.26),piel,[0,-.27,0],[],[],O);add(l,capsule(.168,.07),agua,[0,-.1,0],[],[],O);add(l,ring(.15,.03),puno,[0,-.225,0],[],[PI/2,0,0],.06)});P.feet.forEach(f=>paw(f,piel,rosa,.17,.075));
      // Bañador antiguo de rayas, con tirantes y escote.
      torso(P,PERA,pinta((c,{S,H,F,B:E,Y})=>{c.fillStyle=T;c.fillRect(0,0,S,H);c.fillStyle='#fff6e4';for(const v of [.2,.4,.6])c.fillRect(0,Y(v+.09),S,Y(v)-Y(v+.09));
        for(const [f,fondo] of [[F,.62],[E,.5]]){c.fillStyle=A;c.beginPath();c.moveTo(f(-.4),0);c.lineTo(f(-.36),Y(.8));c.quadraticCurveTo(f(-.3),Y(fondo),f(0),Y(fondo));c.quadraticCurveTo(f(.3),Y(fondo),f(.36),Y(.8));c.lineTo(f(.4),0);c.fill();c.lineWidth=4;c.strokeStyle=INK;c.stroke()}
        c.fillStyle=C;for(const [x,v,r] of [[-.12,.76,5],[.1,.8,6],[.03,.7,4]])mancha(c,F(x),Y(v),r,r)}));
      brazos(P,piel,{immersive,claw:rosa});
      // Manguitos hinchados, con su válvula.
      for(const {arm,side} of P.arms){add(arm,sphere(1,22,14),goma,[side*.012,-.17,0],[.18,.115,.18],[],.04);add(arm,ring(.172,.022),puno,[side*.012,-.17,0],[],[PI/2,0,0]);add(arm,capsule(.022,.03),puno,[side*.09,-.09,.13],[],[.7,0,-side*.5],.1)}
      // Cola de tritón, en curva hacia un lado, con aleta arriba y abajo.
      const cola=colgado(P.body,P,0,.6,-.26,[0,.42,0]);{const n=24,g=tubo([[0,.03,.06],[0,-.06,-.2],[0,-.1,-.45],[0,-.05,-.72]],1,n),p=g.attributes.position,eje=g.parameters.path;
        for(let i=0;i<=n;i++){const o=eje.getPointAt(i/n),r=.165*(1-i/n)**.7+.012;for(let j=0;j<=10;j++){const k=i*11+j;p.setXYZ(k,o.x+(p.getX(k)-o.x)*r,o.y+(p.getY(k)-o.y)*r,o.z+(p.getZ(k)-o.z)*r)}}add(cola,g,piel,[],[],[],O)}
      add(cola,chapa([[.08,.08],[.2,.22],[.38,.24],[.56,.17],[.72,.05],[.8,-.09],[.7,-.17],[.5,-.27],[.3,-.28],[.16,-.2]],.035,true),aleta,[0,-.06,-.5],[],[0,PI/2,0],.05);
      const alto=.52,y0=-.03,cara=(x,y)=>.56*Math.max(0,1-Math.abs(x/.65)**2.4-Math.abs((y-y0)/alto)**2.4)**(1/2.4);
      add(P.head,box(2.4),mat(null,headTex(c=>{c.fillStyle=A;c.fillRect(-2,-1,7,2);c.fillStyle='#c98fb0';mancha(c,0,-.42,.47,.3);
        // Constelación de motas crema, como estrellas en la charca.
        c.fillStyle=C;const r=rand(8);for(let i=0;i<30;i++){const x=.72+r()*2.55,y=-.35+r()*.95,k=.018+r()*.03;mancha(c,x,y,k,k)}for(const [x,y,k] of [[-.4,.36,.035],[-.29,.44,.022],[.36,.4,.03],[.45,.31,.02],[-.02,-.13,0]])mancha(c,x,y,k,k)})),[0,y0,0],[.65,alto,.56],[],.022);
      // Branquias: tres plumas largas a cada lado, con el raquis rosa.
      const pluma=(l,w)=>{const d=[],i=[];for(let k=0;k<=12;k++){const t=k/12,a=w*Math.sin(PI*(.14+t*.78))*(k%2?1.15:.72),y=l*t+(k%2?.03:0),x=.16*l*t*t;d.push([x+a,y]);i.push([x-a,y])}return [...d,[.17*l,l*1.07],...i.reverse()]};
      // Placa crema con su contorno: el normal se rompe en los picos, así que va una silueta de tinta algo mayor, vuelta del revés.
      const tinta=new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide});
      const placa=(padre,p,grueso)=>{
        const s=new THREE.Shape();s.setFromPoints(new THREE.CatmullRomCurve3(p.map(([x,y])=>new THREE.Vector3(x,y,0)),true).getPoints(90));
        const hoja=(b,z)=>new THREE.ExtrudeGeometry(s,{depth:grueso,bevelEnabled:true,bevelThickness:z,bevelSize:b,bevelSegments:2,curveSegments:1}).translate(0,0,-grueso/2);
        add(padre,hoja(.012,.012),crema);quiet(add(padre,hoja(.03,.03),tinta));
      };
      for(const s of [-1,1])for(const [y,a,l,z] of [[.27,.42,.7,-.06],[.05,.98,.52,-.12],[-.19,1.6,.4,-.16]]){
        const h=colgado(P.head,P,s*.57,y,z,[0,s*.38,-s*a]);placa(h,pluma(l,.125).map(([x,y])=>[-s*x,y]),.04);
        add(h,tubo([[0,-.04,0],[-s*.03*l,l*.45,0],[-s*.12*l,l*.86,0]],.034,12),rosa,[],[1,1,1.35]);
      }
      // Cresta de tritón, de la frente a la nuca.
      const cresta=new THREE.Group();cresta.position.set(0,.5,-.06);cresta.rotation.y=PI/2;P.head.add(cresta);placa(cresta,[[-.46,-.06],[-.4,.12],[-.3,.09],[-.2,.23],[-.09,.16],[.02,.3],[.13,.18],[.24,.24],[.32,.1],[.42,.1],[.46,-.06],[.3,-.12],[-.3,-.12]],.06);
      ojos(P,cara,{x:.27,y:.05,r:.125,alto:1.1,iris:'#e0982a',parpado:'#8a5486'});mofletes(P,cara,{x:.42,y:-.15,r:.06,color:R});boca(P,cara,{y:-.06,r:.21,arco:PI*.6});
      for(const s of [-1,1])quiet(add(P.head,sphere(.016,8,6),flat(INK),[s*.05,-.1,cara(s*.05,-.1)],[1,1.3,.5]));
      return P.done();
    },
    // Doctora Ulula: búho de laboratorio, con bata y gafas de leer de noche.
    'ulula':immersive=>{
      const M='#8a5a3c',C='#f6e2bf',P=puppet({gap:.17,shoulder:.42}),pluma=mat(M),crema=mat(C),bata=mat('#f7f8fb'),pico=mat('#f2a02c'),azul=mat('#2d5fae');
      cadera(P,azul,[.36,.18,.3]);piernas(P,azul,.14,.22);
      P.feet.forEach(f=>{add(f,box(3),pico,[0,.09,.0],[.12,.08,.16],[],O);for(const x of [-1,0,1])add(f,capsule(.045,.12),pico,[x*.085,.055,.2-Math.abs(x)*.02],[],[PI/2,0,-x*.3],.07);add(f,capsule(.055,.12),pico,[0,.2,-.06],[],[],.06)});
      torso(P,[[0,-.5],[.42,-.5],[.45,-.44],[.42,-.2],[.4,.04],[.37,.2],[.27,.33],[.12,.4],[0,.4]],pinta((c,{S,H,F,B,Y})=>{c.fillStyle='#f7f8fb';c.fillRect(0,0,S,H);
        c.fillStyle=C;c.beginPath();c.moveTo(F(-.42),0);c.lineTo(F(.42),0);c.lineTo(F(0),Y(.42));c.fill();c.fillStyle=M;for(let j=0;j<4;j++)for(let i=-2;i<3;i++){const x=F((i+(j&1)*.5)*.15),y=Y(.9-j*.11);if(Math.abs((x-F(0))/F(.42)*3.2)<(.95-j*.2)){c.beginPath();c.moveTo(x-7,y);c.lineTo(x+7,y);c.lineTo(x,y+12);c.fill()}}
        for(const s of [-1,1]){c.fillStyle='#dfe5ee';c.beginPath();c.moveTo(F(s*.42),0);c.lineTo(F(s*.62),Y(.72));c.lineTo(F(s*.4),Y(.66));c.lineTo(F(0),Y(.42));c.closePath();c.fill();c.lineWidth=3;c.strokeStyle=INK;c.stroke()}
        trazo(c,INK,3,[[F(0),Y(.42)],[F(0),H]]);c.fillStyle='#2d5fae';for(const v of [.32,.16])mancha(c,F(.07),Y(v),6,6);
        trazo(c,INK,3,[[F(.34),Y(.46)],[F(.34),Y(.24)],[F(.74),Y(.24)],[F(.74),Y(.46)],[F(.34),Y(.46)]]);for(const [x,k] of [[.45,'#ef4136'],[.56,'#35b36a'],[.67,'#2d5fae']])trazo(c,k,7,[[F(x),Y(.45)],[F(x),Y(.55)]]);trazo(c,'#c9d1de',4,[[B(-.45),Y(.3)],[B(.45),Y(.3)]])}),[1.03,1,.88]);
      brazos(P,bata,{immersive,mano:pluma,r:[.14,.135,.14]});
      skull(P.head,headTex(c=>{c.fillStyle=M;c.fillRect(-2,-1,7,2);c.strokeStyle=shade(M,.74);c.lineWidth=.022;for(let j=0;j<8;j++)for(let i=0;i<20;i++){const x=.68+(i+(j&1)*.5)*.135;if(x>3.35)continue;c.beginPath();c.arc(x,.6-j*.16,.05,PI,0);c.stroke()}
        c.fillStyle=C;for(const s of [-1,1])mancha(c,s*.255,.03,.3,.36,-s*.2);mancha(c,0,-.36,.34,.2)}));
      for(const s of [-1,1]){const h=colgado(P.head,P,s*.4,.46,-.02,[0,0,-s*.55]);add(h,cone(.17,.46,14),pluma,[0,.14,0],[1,1,.65],[],.05);quiet(add(h,cone(.09,.28,10),crema,[0,.12,.065],[1,1,.6]))}
      add(P.head,cone(.085,.22,14),pico,[0,-.15,cubo(0,-.15)+.03],[1,1,.9],[PI-.35,0,0],.08);
      ojos(P,cubo,{x:.24,y:.03,r:.15,alto:1.05,iris:'#f2a02c'});
      // Gafas redondas doradas.
      const oro=metal('#f6f6f6','or');for(const s of [-1,1]){const h=new THREE.Group();h.position.set(s*.25,.03,.665);h.rotation.y=s*.2;P.head.add(h);add(h,ring(.215,.026),oro,[],[],[],.0);quiet(add(h,capsule(.012,.09),flat('#ffffff',.75),[-.09,.1,.01],[],[0,0,-.75]));add(P.head,capsule(.02,.42),oro,[s*.6,.05,.36],[],[PI/2,0,s*.18])}add(P.head,tubo([[-.045,.06,.68],[0,.1,.7],[.045,.06,.68]],.022,10),oro);
      boca(P,cubo,{y:-.27,r:.11,arco:PI*.6});
      return P.done();
    },
    // Filamento: bombilla que se enciende cuando tiene una idea. Es decir, siempre.
    'filamento':immersive=>{
      const N='#26334f',P=puppet({gap:.17,shoulder:.41}),marino=mat(N),lat=metal('#f6f6f6','or'),cara1=mat('#fff1b8'),luz=flat('#ff9a1f'),blanco=mat('#fffaf0');
      cadera(P,marino,[.35,.17,.29]);piernas(P,marino,.135,.24);zapatos(P,lat,mat('#1a2133'));
      torso(P,RECTO,pinta((c,{S,H,F,B,Y})=>{c.fillStyle=N;c.fillRect(0,0,S,H);c.fillStyle='#fffaf0';c.beginPath();c.moveTo(F(-.3),0);c.lineTo(F(.3),0);c.lineTo(F(0),Y(.4));c.fill();for(const s of [-1,1]){c.fillStyle='#ffc93d';c.beginPath();c.moveTo(F(s*.3),0);c.lineTo(F(s*.5),Y(.72));c.lineTo(F(0),Y(.38));c.closePath();c.fill();c.lineWidth=3;c.strokeStyle=INK;c.stroke()}
        trazo(c,INK,3,[[F(0),Y(.38)],[F(0),H]]);c.fillStyle='#ffc93d';for(const v of [.29,.16])for(const s of [-1,1])mancha(c,F(s*.14),Y(v),6.5,6.5);c.save();c.translate(B(0),Y(.52));c.scale(290,-290);c.fillStyle='#ffc93d';c.beginPath();RAYO.forEach(([x,y])=>c.lineTo(x,y));c.fill();c.restore()}));
      for(const s of [-1,1])add(P.up,cone(.085,.17,4),mat('#ef4136'),[s*.09,1.2,.37],[1,1,.6],[0,0,s*PI/2],.08);add(P.up,sphere(.045,12,8),mat('#ef4136'),[0,1.2,.385],[],[],.1);
      brazos(P,marino,{immersive,mano:blanco,r:[.125,.115,.115]});
      // Casquillo de rosca haciendo de cuello.
      for(let i=0;i<4;i++)add(P.head,ring(.29+i*.012,.045),lat,[0,-.52+i*.075,0],[],[PI/2+.06,0,0],.04);add(P.head,new THREE.CylinderGeometry(.3,.28,.3,30),lat,[0,-.4,0]);
      const perfil=[[.3,-.3],[.36,-.2],[.52,-.02],[.63,.2],[.64,.42],[.55,.67],[.36,.85],[.14,.92],[0,.92]],g=lathe(perfil,44),cara=torno(perfil);
      vidrio(P.head,g,'#ffe88c','#fff6cf',.16);forro(P.head,perfil.slice(0,5),{color:'#ffe88c'});
      // Soporte y filamento encendido.
      for(const s of [-1,1])add(P.head,tubo([[s*.2,-.3,-.12],[s*.4,.02,-.12],[s*.45,.3,-.08],[s*.36,.5,-.04]],.018,20),mat('#8d7434'));
      const hilo=[];for(let i=0;i<=40;i++){const k=i/40;hilo.push([-.36+k*.72,.5+.07*Math.sin(k*PI)+.075*Math.sin(k*PI*8),-.04+.06*Math.cos(k*PI*8)])}quiet(add(P.head,tubo(hilo,.032,90),luz));quiet(add(P.head,tubo(hilo,.014,90),flat('#fffbe0'),[0,0,.03]));
      quiet(add(P.head,sphere(.3,20,14),flat('#ffd23f',.35),[0,.52,-.04],[1.55,.75,.8]));
      for(const [x,y,l,r] of [[-.42,.52,.16,-.35],[-.3,.72,.03,-.8]])quiet(add(P.head,capsule(.035,l),flat('#ffffff'),[x,y,cara(x,y)+.01],[1,1,.4],[0,giro(cara,x,y),r]));
      ojos(P,cara,{x:.22,y:.17,r:.1,alto:1.25,tipo:'punto'});mofletes(P,cara,{x:.38,y:.03,color:'#ffab5e'});boca(P,cara,{y:.05,r:.13,arco:PI*.75});
      return P.done();
    },
    // Musgón: piedra que lleva tanto tiempo quieta que le ha crecido un jardín.
    'musgon':immersive=>{
      const G='#8d95a0',V='#6fae4a',P=puppet({gap:.2,shoulder:.46,handSize:1.35}),roca=mat(G),osc=mat(shade(G,.72)),musgo=mat(V),luz='#a8f56b';
      // Pedrusco: poliedro redondeado con las caras planas.
      const canto=(sx,sy,sz,s=1)=>{const g=new THREE.IcosahedronGeometry(1,1),p=g.attributes.position,v=new THREE.Vector3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const k=1+.09*Math.sin(v.x*5+s)*Math.cos(v.y*4+s*2)+.06*Math.sin(v.z*6+s);p.setXYZ(i,v.x*k*sx,v.y*k*sy,v.z*k*sz)}g.computeVertexNormals();return g};
      add(P.body,canto(.38,.2,.31,2),osc,[0,.64,0],[],[],O);P.legs.forEach((l,i)=>{add(l,canto(.165,.17,.165,i+1),roca,[0,-.14,0],[],[],O);add(l,canto(.16,.14,.16,i+4),osc,[0,-.36,0],[],[],O)});
      P.feet.forEach((f,i)=>{add(f,canto(.2,.15,.27,i+3),roca,[0,.14,.02],[],[],O);add(f,sphere(.14,14,10),musgo,[0,.23,.06],[1,.45,1.1],[],.05)});
      P.torso=add(P.up,canto(.47,.42,.38,5),roca,[0,.93,0],[],[],O);
      // Espiral tallada y encendida en el pecho.
      const esp=[];for(let i=0;i<=34;i++){const a=i/34*PI*4.2,r=.02+i/34*.14,x=Math.cos(a)*r,y=Math.sin(a)*r;esp.push([x,y,-(x*x+y*y)*1.1])}quiet(add(P.torso,tubo(esp,.026,70),flat(INK),[0,.03,.362],[1.05,1.05,1]));quiet(add(P.torso,tubo(esp,.016,70),flat(luz),[0,.03,.38],[1.05,1.05,1]));
      for(const {arm,fore,hand,side} of P.arms){add(arm,canto(.18,.17,.18,side+3),roca,[side*.02,0,0],[],[],O);add(arm,sphere(.15,16,10),musgo,[side*.05,.1,0],[1.1,.6,1.1],[],.05);add(arm,canto(.125,.15,.125,side+5),osc,[0,-.2,0],[],[],O);add(fore,canto(.155,.16,.155,side+7),roca,[0,-.07,0],[],[],O);drawHand(hand,side,roca,{immersive,bare:true})}
      const bloque=box(5),p=bloque.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.045*Math.sin(x*4+y*3)*Math.cos(z*3+y*2);if(z<.5){p.setX(i,x*k);p.setZ(i,z*k)}}bloque.computeVertexNormals();
      add(P.head,bloque,mat(null,headTex(c=>{c.fillStyle=G;c.fillRect(-2,-1,7,2);const r=rand(6);c.fillStyle=shade(G,.84);for(let i=0;i<40;i++)mancha(c,-1+r()*4,-.7+r()*1.3,.02+r()*.05,.02+r()*.03);const g=shade(G,.5);trazo(c,g,.02,[[-.62,.2],[-.45,.08],[-.5,-.05]]);trazo(c,g,.02,[[.6,-.2],[.44,-.28],[.48,-.4]]);trazo(c,g,.022,[[1.5,.3],[1.8,.05],[1.7,-.2],[2,-.4]]);trazo(c,g,.022,[[2.5,.2],[2.7,-.1]])})),[0,-.04,0],[.6,.5,.54],[],.025);
      const cara=(x,y)=>.54*Math.max(0,1-Math.abs(x/.6)**5-Math.abs((y+.04)/.5)**5)**.2;
      // Entrecejo de piedra, musgo por encima y flecos.
      add(P.head,box(4),osc,[0,.21,.5],[.46,.075,.12],[.1,0,0],.04);
      add(P.head,box(3),musgo,[0,.41,-.01],[.62,.17,.57],[],.03);for(const [a,l] of [[-.55,.1],[.1,.05],[.6,.14],[1.5,.2],[2.3,.12],[3.1,.2],[-2.3,.16],[-1.5,.12]])add(P.head,capsule(.09,l),musgo,[Math.sin(a)*(Math.abs(Math.cos(a))>.6?.62:.58),.32-l/2,Math.cos(a)*(Math.abs(Math.cos(a))>.6?.6:.55)],[1.15,1,.75],[0,a,0],.05);
      const brote=colgado(P.head,P,.2,.54,.02);add(brote,tubo([[0,0,0],[.02,.15,0],[-.02,.3,0]],.028,12),mat('#4c8a35'),[],[],[],0);for(let i=0;i<6;i++){const a=i/6*PI*2;add(brote,sphere(.08,12,8),mat('#ffffff'),[-.02+Math.cos(a)*.1,.36+Math.sin(a)*.1,.02],[1,1,.5],[],.09)}add(brote,sphere(.065,12,8),mat('#ffc93d'),[-.02,.36,.05],[],[],.09);
      // Caracol de paseo.
      add(P.head,capsule(.05,.2),mat('#f0c9a0'),[-.24,.585,.12],[1,1,.9],[0,0,PI/2],.07);add(P.head,sphere(.13,18,12),mat('#e2704a'),[-.2,.7,.12],[1,1,.65],[],.07);quiet(add(P.head,ring(.06,.016,PI*1.6),flat(INK),[-.2,.7,.205]));for(const z of [-.03,.03])add(P.head,capsule(.014,.07),mat('#f0c9a0'),[-.4,.66,.12+z],[],[0,0,.25],.12);
      ojos(P,cara,{x:.21,y:.04,r:.095,alto:1.0,tipo:'luz',iris:luz});boca(P,cara,{y:-.14,r:.17,arco:PI*.55,tubo:.022});
      return P.done();
    },
    // Don Tintero: pulpo escribano que toma nota de todo con ocho brazos.
    'tintero':immersive=>{
      const R='#a8324e',C='#ffd9c2',P=puppet({gap:.16,shoulder:.41}),piel=mat(R),crema=mat(C),papel=mat('#f8efd8'),tinta=mat('#26304f');
      cadera(P,piel,[.34,.17,.29]);piernas(P,piel,.12,.26);P.feet.forEach(f=>{add(f,sphere(),piel,[0,.12,.03],[.17,.12,.25],[],O);add(f,sphere(.09,16,10),piel,[0,.16,.27],[1,1,.9],[],.06);for(const x of [-.07,.07])quiet(add(f,sphere(.03,10,8),crema,[x,.21,.12],[1,.4,1]))});
      // Chaleco con cuello de papel y manchas de tinta.
      torso(P,RECTO,pinta((c,{S,H,F,B,Y})=>{c.fillStyle='#26304f';c.fillRect(0,0,S,H);c.fillStyle='#f8efd8';c.beginPath();c.moveTo(F(-.36),0);c.lineTo(F(.36),0);c.lineTo(F(0),Y(.34));c.fill();c.lineWidth=3;c.strokeStyle=INK;c.stroke();for(const s of [-1,1])trazo(c,'#e2b04a',4,[[F(s*.43),0],[F(s*.06),Y(.32)]]);c.fillStyle='#e2b04a';for(const v of [.27,.16])mancha(c,F(.06),Y(v),6,6);
        c.fillStyle='#f8efd8';c.save();c.translate(B(0),Y(.48));c.rotate(-.08);c.fillRect(-34,-38,68,76);for(let i=0;i<5;i++)trazo(c,'#26304f',3.5,[[-24,-24+i*12],[i===4?2:24,-24+i*12]]);c.restore()}));
      brazos(P,piel,{immersive,r:[.115,.1,.09]});for(const {fore} of P.arms)add(fore,ring(.1,.045),papel,[0,-.17,0],[],[PI/2,0,0],.05);
      add(P.up,ring(.25,.085),papel,[0,1.25,0],[1.15,1.05,.9],[PI/2,0,0],O);
      // Faldón de tentáculos, por los lados y por detrás.
      const tent=(padre,pts,r0,r1,n=20)=>{const g=tubo(pts,1,n),p=g.attributes.position,c=new THREE.CatmullRomCurve3(pts.map(q=>new THREE.Vector3(...q))),o=new THREE.Vector3();for(let i=0;i<=n;i++){c.getPointAt(i/n,o);const r=r0+(r1-r0)*i/n;for(let j=0;j<=10;j++){const k=i*11+j;p.setXYZ(k,o.x+(p.getX(k)-o.x)*r,o.y+(p.getY(k)-o.y)*r,o.z+(p.getZ(k)-o.z)*r)}}g.computeVertexNormals();
        // El contorno se hincha por la normal: en un tubo curvo, escalar desde el origen lo descuadra.
        const b=g.clone(),q=b.attributes.position,m=b.attributes.normal;for(let i=0;i<q.count;i++)q.setXYZ(i,q.getX(i)+m.getX(i)*.011,q.getY(i)+m.getY(i)*.011,q.getZ(i)+m.getZ(i)*.011);quiet(add(padre,b,new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide})));add(padre,g,piel);add(padre,sphere(r1*1.02,12,8),piel,pts.at(-1),[],[],.1)};
      const cara=huevo(.6,.66,.56,.12);add(P.head,sphere(1,36,28),mat(null,(()=>{const t=paint((c,S)=>{c.fillStyle=R;c.fillRect(0,0,S,S);c.fillStyle=shade(R,.76);const r=rand(12);for(let i=0;i<34;i++){const x=r()*S,y=r()*S*.55;mancha(c,x,y,6+r()*12,5+r()*8)}});return t})()),[0,.12,0],[.6,.66,.56],[],.022);
      for(const s of [-1,1])for(const [a,w,l] of [[1.35,.26,.72],[2.05,.24,.85],[2.75,.2,1.05]]){const h=colgado(P.head,P,0,-.3,0,[0,s*a,0]);tent(h,[[0,.02,.36],[0,-.08,.55],[0,-.3*l,.6+w*.2],[0,-.44*l,.72+w*.3],[0,-.34*l,.83+w*.35],[0,-.24*l,.76+w*.35]],.125,.05);for(let i=0;i<3;i++)quiet(add(h,sphere(.034-i*.005,8,6),crema,[0,[-.44,-.41,-.33][i]*l+.055,[.7,.76,.8][i]+w*.32-.04*i]))}
      // Pluma de escribir detrás de la «oreja» y monóculo.
      const pl=colgado(P.head,P,.5,.42,.12,[.1,0,-.45]);add(pl,chapa([[0,-.3],[.09,-.1],[.15,.12],[.13,.32],[.03,.5],[-.06,.34],[-.08,.1],[-.04,-.12]],.03,true),papel,[.02,.2,0],[1.15,1.15,1],[],.06);quiet(add(pl,capsule(.013,.62),tinta,[.02,.13,.035]));
      ojos(P,cara,{x:.22,y:.0,r:.11,alto:1.15,iris:'#e2b04a',parpado:shade(R,.9)});
      const oro=metal('#f6f6f6','or'),mo=new THREE.Group();mo.position.set(.23,.0,.575);mo.rotation.y=.35;P.head.add(mo);add(mo,ring(.17,.024),oro);add(P.head,tubo([[.38,-.06,.5],[.47,-.25,.42],[.4,-.42,.38]],.014,16),oro);
      cejas(P,cara,{x:.22,y:.22,giro:-.2,color:shade(R,.45),largo:.13,grueso:.032});boca(P,cara,{y:-.16,r:.12,arco:PI*.65});
      return P.done();
    },
    // Burbujo: lámpara de burbujas de cera, con el cuerpo lento y la cabeza en ebullición.
    'burbujo':immersive=>{
      const N='#2a2350',P=puppet({gap:.17,shoulder:.42}),cromo=metal('#e8ecf6'),noche=mat(N),cera=mat('#ff5d8f'),cera2=mat('#ffb03a');
      cadera(P,noche,[.34,.17,.29]);piernas(P,noche,.14,.24);zapatos(P,cera,mat('#ffe3ec'),1.02);
      torso(P,[[0,-.44],[.4,-.44],[.42,-.38],[.38,-.2],[.35,0],[.37,.16],[.35,.28],[.25,.36],[.12,.4],[0,.4]],pinta((c,{S,H})=>{const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#5b3fb0');g.addColorStop(1,'#1f8f9a');c.fillStyle=g;c.fillRect(0,0,S,H);const r=rand(21);for(let i=0;i<15;i++){const x=(i+.5)*S/15+r()*14,y=H*(.2+r()*.62),a=9+r()*13,b=a*(1+r()*.7);c.fillStyle=INK;mancha(c,x,y,a+2.5,b+2.5);c.fillStyle=i%3?'#ff5d8f':'#ffb03a';mancha(c,x,y,a,b);c.fillStyle='#ffffffaa';mancha(c,x-a*.35,y-b*.4,a*.2,a*.26)}}));
      add(P.up,ring(.4,.035),cromo,[0,.53,0],[1.05,.9,1],[PI/2,0,0],O);brazos(P,noche,{immersive,mano:cera,r:[.12,.112,.105]});for(const {fore} of P.arms)add(fore,ring(.105,.036),cromo,[0,-.17,0],[],[PI/2,0,0],.05);
      // Copa de metal abajo, vidrio en medio y tapón arriba.
      add(P.head,lathe([[0,-.56],[.32,-.56],[.36,-.52],[.45,-.42],[.55,-.32],[.56,-.28],[.5,-.27],[0,-.27]]),cromo,[],[],[],.03);
      const perfil=[[.5,-.3],[.565,-.16],[.58,.02],[.53,.3],[.42,.6],[.33,.78]],cara=torno(perfil);
      const dentro=paint((c,S)=>{const g=c.createLinearGradient(0,0,0,S);g.addColorStop(0,'#7a56dd');g.addColorStop(1,'#3fd0d6');c.fillStyle=g;c.fillRect(0,0,S,S)},64);
      const pared=lathe(perfil,44);quiet(add(P.head,pared,new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide}),[],[1.04,1.02,1.04]));quiet(add(P.head,pared,new THREE.MeshBasicMaterial({map:dentro,side:THREE.BackSide})));forro(P.head,perfil.slice(0,4),{color:'#49bcd8'});
      for(const [x,y,z,a,b,m] of [[0,-.27,-.02,.45,.09,cera],[-.2,.36,-.04,.14,.13,cera2],[.19,.42,0,.17,.18,cera],[-.1,.62,.02,.13,.14,cera],[.12,.71,-.04,.09,.09,cera2]])add(P.head,sphere(1,18,14),m,[x,y,z],[a,b,a],[],.07);
      const vid=flat('#d9f6ff',.14);vid.depthWrite=false;quiet(add(P.head,pared,vid));for(const [x,y,l,r] of [[-.38,.34,.2,-.32],[-.28,.6,.02,-.3]])quiet(add(P.head,capsule(.03,l),flat('#ffffff'),[x,y,cara(x,y)+.01],[1,1,.4],[-.2,giro(cara,x,y),r]));
      add(P.head,lathe([[0,.76],[.37,.76],[.38,.8],[.31,.96],[.25,1.05],[.12,1.09],[0,1.09]]),cromo,[],[],[],.035);
      ojos(P,cara,{x:.22,y:.04,r:.115,alto:1.1,iris:'#5b3fb0',parpado:'#7a56dd'});mofletes(P,cara,{x:.38,y:-.1,color:'#ff8fb2'});boca(P,cara,{y:-.04,r:.13,arco:PI*.65,tubo:.022});
      return P.done();
    },
    // Don Cucú: reloj de pared que da la hora aunque nadie se la pida.
    'doncucu':immersive=>{
      const M='#8b4f2b',V='#2f7a55',P=puppet({gap:.17,shoulder:.41}),nogal=mat(M),verde=mat(V),crema=mat('#fff3d6'),oro=metal('#f6f6f6','or'),osc=mat('#4e2a17'),rojo=mat('#d9432f');
      cadera(P,osc,[.35,.17,.29]);piernas(P,osc,.13,.24);zapatos(P,nogal,mat('#e2b04a'));P.feet.forEach(f=>add(f,box(5),oro,[0,.2,.2],[.06,.045,.03],[-.5,0,0],.08));
      // Chaleco con la ventana del péndulo.
      torso(P,RECTO,pinta((c,{S,H,F,B,Y})=>{c.fillStyle=V;c.fillRect(0,0,S,H);c.fillStyle='#fff3d6';c.fillRect(0,0,S,Y(.86));c.lineWidth=4;c.strokeStyle='#e2b04a';c.beginPath();c.moveTo(0,Y(.86));c.lineTo(S,Y(.86));c.stroke();c.fillStyle='#4e2a17';c.beginPath();c.roundRect(F(-.44),Y(.78),F(.44)-F(-.44),Y(.12)-Y(.78),[56,56,12,12]);c.fill();c.lineWidth=7;c.strokeStyle='#e2b04a';c.stroke();
        c.fillStyle='#e2b04a';for(const s of [-1,1])for(const v of [.2,.42,.64])mancha(c,F(s*.66),Y(v),6,6);
        for(const s of [-1,1])for(let i=0;i<4;i++){c.fillStyle=i%2?'#d9432f':'#ffcf4a';for(let k=0;k<5;k++){const a=k/5*PI*2;mancha(c,B(s*.36)+Math.cos(a)*6,Y(.2+i*.17)+Math.sin(a)*6,5,5)}c.fillStyle='#fff3d6';mancha(c,B(s*.36),Y(.2+i*.17),4,4)}}));
      const pen=colgado(P.up,P,0,1.12,.36,[-.06,0,0]);quiet(add(pen,capsule(.016,.22),oro,[0,-.13,.0]));add(pen,sphere(.085,20,14),oro,[0,-.29,.02],[1,1,.4],[],.08);
      brazos(P,crema,{immersive,mano:nogal,r:[.135,.125,.12]});for(const {fore} of P.arms)add(fore,ring(.115,.04),verde,[0,-.19,0],[],[PI/2,0,0],.05);
      // Casa: caja, esfera del reloj y tejado a dos aguas con tejas.
      add(P.head,box(6),mat(null,headTex(c=>{c.fillStyle=M;c.fillRect(-2,-1,7,2);for(let i=0;i<9;i++)trazo(c,shade(M,.72),.018,[[-1,-.72+i*.18],[3.2,-.72+i*.18]]);c.fillStyle='#4e2a17';c.beginPath();c.arc(2.01,.05,.24,0,7);c.fill();c.fillStyle='#e2b04a';c.beginPath();c.arc(2.01,.05,.18,0,7);c.fill()})),[0,-.1,0],[.55,.47,.44],[],.024);
      const esfera=new THREE.CylinderGeometry(.45,.45,.06,40);add(P.head,esfera,crema,[0,-.09,.46],[],[PI/2,0,0],.0);add(P.head,ring(.455,.045),oro,[0,-.09,.485],[],[],.02);
      for(let i=0;i<12;i++){const a=i/12*PI*2;quiet(add(P.head,box(4),flat(i%3?'#b98a4e':INK),[Math.sin(a)*.365,-.09+Math.cos(a)*.365,.494],[i%3?.012:.017,i%3?.022:.036,.006],[0,0,-a]))}
      const teja=mat(null,paint((c,S)=>{c.fillStyle='#d9432f';c.fillRect(0,0,S,S);c.strokeStyle='#8e2419';c.lineWidth=S/34;for(let j=0;j<7;j++)for(let i=-1;i<9;i++){c.beginPath();c.arc((i+(j&1)*.5+.5)*S/8,j*S/7,S/16,0,PI);c.stroke()}},256));
      // Las tablas van divididas para que los gestos que ponen algo encima (la corona) encuentren su altura.
      for(const s of [-1,1]){const g=new THREE.Group();g.position.set(s*.37,.55,0);g.rotation.z=-s*.72;P.head.add(g);add(g,new THREE.BoxGeometry(1.0,.1,1.12,14,1,16),rojo,[],[],[],.03);quiet(add(g,new THREE.PlaneGeometry(.99,1.1),teja,[0,.056,0],[],[-PI/2,0,s*PI/2]))}
      add(P.head,chapa([[-.52,-.2],[.52,-.2],[0,.27]],.8),nogal,[0,.55,0]);add(P.head,capsule(.06,1.02),osc,[0,.88,0],[],[PI/2,0,0],.04);
      add(P.head,new THREE.CylinderGeometry(.085,.085,.24,16),osc,[.42,.72,-.2],[1,1.5,1],[],.05);add(P.head,ring(.09,.03),oro,[.42,.9,-.2],[],[PI/2,0,0],.05);
      // El cuco, asomado a su puerta.
      quiet(add(P.head,new THREE.CircleGeometry(.135,24),flat('#2b160c'),[0,.565,.424]));quiet(add(P.head,ring(.135,.024),oro,[0,.565,.43]));add(P.head,sphere(.095,18,14),mat('#ffcf4a'),[0,.55,.5],[],[],.07);add(P.head,cone(.035,.1,10),mat('#f2802c'),[0,.54,.61],[],[PI/2,0,0],.1);for(const s of [-1,1])quiet(add(P.head,sphere(.016,8,6),flat(INK),[s*.042,.58,.582]));
      // Pesas en forma de piña, colgando a los lados.
      for(const s of [-1,1]){const h=colgado(P.head,P,s*.68,.16,.1);quiet(add(h,capsule(.014,.3),oro,[0,-.13,0]));add(h,sphere(.09,14,10),osc,[0,-.36,0],[.85,1.45,.85],[],.07)}
      const cara=()=>.492;ojos(P,cara,{x:.17,y:.0,r:.095,alto:1.2,iris:V});cejas(P,cara,{x:.17,y:.155,giro:-.25,color:'#4e2a17',largo:.09});
      // El reloj imita al cuco del tejado, hasta en el pico y las mejillas.
      add(P.head,cone(.078,.15,12),mat('#f2802c'),[0,-.122,.56],[1.16,1,.79],[1.84,0,0],.08);
      mofletes(P,cara,{x:.217,y:-.155,r:.056,color:'#ff8863'});
      boca(P,cara,{y:-.167,r:.093,arco:PI*.6});
      return P.done();
    },
    // Medusela: medusa de aguas profundas; se ilumina por dentro cuando está contenta.
    'medusela':immersive=>{
      const L='#8f7bea',O3='#1d2a63',C='#7ff0e6',P=puppet({gap:.16,shoulder:.39}),lila=mat(L),fondo=mat(O3),holo=metal('#f6f6f6','ho'),brillo=flat(C);
      cadera(P,fondo,[.31,.16,.26]);piernas(P,fondo,.115,.28);zapatos(P,holo,mat('#ffffff'),.95);
      const g=lathe([[.5,-.42],[.5,-.38],[.42,-.24],[.35,-.05],[.33,.14],[.3,.27],[.2,.37],[0,.4]],60),p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),a=Math.atan2(p.getX(i),p.getZ(i)),k=Math.max(0,(-.05-y)/.37);p.setX(i,p.getX(i)*(1+.1*k*Math.cos(a*12)));p.setZ(i,p.getZ(i)*(1+.1*k*Math.cos(a*12)))}g.computeVertexNormals();
      const m=pinta((c,{S,H,Y})=>{const d=c.createLinearGradient(0,0,0,H);d.addColorStop(0,O3);d.addColorStop(.55,'#4b3fa6');d.addColorStop(1,'#c98af0');c.fillStyle=d;c.fillRect(0,0,S,H);const r=rand(14);for(let i=0;i<34;i++){c.fillStyle=i%3?C:'#ffffff';const k=2+r()*5;mancha(c,r()*S,Y(.15+r()*.72),k,k)}c.fillStyle=C;c.fillRect(0,Y(.07),S,9)});m.side=THREE.DoubleSide;P.torso=add(P.up,g,m,[0,.94,0],[1,1,.86],[],.025);
      brazos(P,lila,{immersive,r:[.105,.095,.088]});for(const {fore} of P.arms)add(fore,ring(.092,.03),brillo,[0,-.16,0],[],[PI/2,0,0],.08);
      const cara=huevo(.5,.5,.47,-.06);add(P.head,sphere(1,32,24),mat('#cbbcff'),[0,-.06,0],[.5,.5,.47],[],.022);
      // Campana: media cúpula con volantes, lunares de luz y un reborde encendido.
      const cup=lathe([[.6,-.1],[.76,-.12],[.8,-.02],[.77,.18],[.66,.42],[.46,.6],[.22,.69],[0,.71]],72),q=cup.attributes.position;for(let i=0;i<q.count;i++){const y=q.getY(i),a=Math.atan2(q.getX(i),q.getZ(i)),k=Math.max(0,(.22-y)/.34),s=1+.055*k*Math.cos(a*12);q.setX(i,q.getX(i)*s);q.setZ(i,q.getZ(i)*s)}cup.computeVertexNormals();
      const mc=mat(null,paint((c,S)=>{const d=c.createLinearGradient(0,0,0,S);d.addColorStop(0,'#5a45c9');d.addColorStop(.6,L);d.addColorStop(1,'#f0a6ea');c.fillStyle=d;c.fillRect(0,0,S,S);for(let i=0;i<12;i++)trazo(c,'#ffffff44',5,[[(i+.5)*S/12,S*.12],[(i+.5)*S/12,S]]);for(let i=0;i<12;i++){c.fillStyle=C;mancha(c,i*S/12+(i?0:0),S*.62,8,13);mancha(c,S,S*.62,8,13);c.fillStyle='#ffffff';mancha(c,(i+.5)*S/12,S*.36,5,8)}}));mc.side=THREE.DoubleSide;
      add(P.head,cup,mc,[0,.23,0],[1,1,.94],[],.02);
      quiet(add(P.head,sphere(.2,18,12),flat('#ffffff',.55),[-.33,.72,.36],[.75,.4,.3],[-.7,-.5,.5]));
      // Tentáculos: finos de luz y gruesos de volante, a los lados y por detrás.
      for(const s of [-1,1])[.95,1.5,2.05,2.65].forEach((a,i)=>{const h=colgado(P.head,P,Math.sin(a)*s*.58,.14,Math.cos(a)*.54,[0,s*a,0]);if(i%2)add(h,tubo([[0,0,0],[.05,-.22,.04],[-.05,-.45,.03],[.04,-.7,.09]],.03,24),brillo);else for(let k=0;k<5;k++)add(h,sphere(.105-k*.013,12,9),k%2?mat('#f0a6ea'):lila,[(k%2?1:-1)*.025,-.05-k*.145,.02+k*.012],[1,1.05,.7],[],.07)});
      ojos(P,cara,{x:.19,y:-.05,r:.105,alto:1.3,tipo:'punto'});mofletes(P,cara,{x:.32,y:-.21,color:'#f58fd8'});boca(P,cara,{y:-.19,r:.1,arco:PI*.75});
      return P.done();
    },
    // Capitana Bigotes: gata astronauta que siempre cae de pie, también sin gravedad.
    'bigotes':immersive=>{
      const G='#59617a',C='#f7efe2',NA='#ff7a3c',P=puppet({gap:.19,shoulder:.44,handSize:1.2}),pelo=mat(G),crema=mat(C),traje=mat('#f3f5fa'),naranja=mat(NA),holo=metal('#f6f6f6','ho'),cromo=metal('#dfe6ee'),marino=mat('#27335a');
      cadera(P,traje,[.4,.2,.33]);P.legs.forEach(l=>{add(l,capsule(.17,.18),traje,[0,-.24,0],[],[],O);add(l,ring(.165,.035),naranja,[0,-.2,0],[],[PI/2,0,0],.04)});
      P.feet.forEach(f=>{add(f,box(3.4),marino,[0,.15,.02],[.19,.13,.275],[],O);add(f,box(5),naranja,[0,.045,.02],[.2,.045,.29],[],O);add(f,ring(.17,.045),cromo,[0,.32,-.05],[],[PI/2,0,0],O)});
      torso(P,[[0,-.4],[.36,-.4],[.42,-.35],[.43,-.16],[.42,.06],[.4,.2],[.32,.32],[.14,.39],[0,.4]],pinta((c,{S,H,F,B,Y})=>{c.fillStyle='#f3f5fa';c.fillRect(0,0,S,H);c.fillStyle=NA;c.fillRect(0,Y(.13),S,H);for(const s of [-1,1]){trazo(c,NA,13,[[F(s*.72),0],[F(s*.72),Y(.13)]]);trazo(c,INK,2.5,[[F(s*.72)-8,0],[F(s*.72)-8,Y(.13)]]);trazo(c,INK,2.5,[[F(s*.72)+8,0],[F(s*.72)+8,Y(.13)]])}trazo(c,INK,3,[[0,Y(.13)],[S,Y(.13)]]);
        // Huella con anillo de planeta en la espalda.
        c.fillStyle='#27335a';mancha(c,B(0),Y(.42),24,20);for(const [x,y] of [[-26,-20],[-9,-32],[9,-32],[26,-20]])mancha(c,B(0)+x,Y(.42)+y,8,10);c.strokeStyle=NA;c.lineWidth=5;c.beginPath();c.ellipse(B(0),Y(.45),52,15,-.35,0,7);c.stroke()}),[1.05,1,.9]);
      // Panel holográfico del pecho.
      add(P.up,box(5),marino,[0,.98,.375],[.2,.135,.045],[-.08,0,0],.05);quiet(add(P.up,box(5),holo,[-.06,1.0,.418],[.1,.07,.01],[-.08,0,0]));for(const [i,k] of [[0,'#ef4136'],[1,'#ffcf3d'],[2,'#4cd08a']])quiet(add(P.up,sphere(.02,10,8),flat(k),[.11,1.045-i*.052,.425-i*.004],[1,1,.5]));
      for(const {arm,fore,hand,side} of P.arms){add(arm,limb(.155,.14,ELBOW),traje,[],[],[],O);add(arm,ring(.15,.034),naranja,[0,-.12,0],[],[PI/2,0,0],.04);add(fore,limb(.14,.135,.2),traje,[],[],[],O);add(fore,ring(.13,.042),cromo,[0,-.19,0],[],[PI/2,0,0],.04);drawHand(hand,side,naranja,{immersive,bare:true})}
      const cola=colgado(P.body,P,0,.66,-.28);add(cola,tubo([[0,0,0],[0,-.1,-.2],[.05,-.02,-.42],[.1,.22,-.46]],.075,24),traje);add(cola,sphere(.095,14,10),pelo,[.105,.29,-.455],[1,1.4,1],[],.07);
      add(P.up,ring(.4,.075),cromo,[0,1.25,0],[1.05,.92,1.1],[PI/2,0,0],O);
      // Cabeza algo menor, para que entre en la escafandra.
      const k=.8,cara=(x,y)=>cubo(x/k,(y+.06)/k)*k;add(P.head,box(HEAD.n),mat(null,headTex(c=>{c.fillStyle=G;c.fillRect(-2,-1,7,2);c.fillStyle=C;c.beginPath();c.moveTo(0,.5);c.bezierCurveTo(.1,.1,.6,-.05,.6,-.5);c.lineTo(.5,-.95);c.lineTo(-.5,-.95);c.lineTo(-.6,-.5);c.bezierCurveTo(-.6,-.05,-.1,.1,0,.5);c.fill();for(const [x,l] of [[-.2,.16],[.2,.16]])trazo(c,shade(G,.62),.05,[[x,.62],[x*.9,.62-l]]);for(const x of [1.4,1.75,2.25,2.6])trazo(c,shade(G,.62),.06,[[x,.6],[x,.25]])})),[0,-.06,0],[HEAD.a*k,HEAD.b*k,HEAD.c*k],[],.024);
      for(const s of [-1,1]){const h=new THREE.Group();h.position.set(s*.3,.36,-.02);h.rotation.z=-s*.28;P.head.add(h);add(h,cone(.16,.3,4),pelo,[0,.1,0],[1,1,.6],[0,PI/4,0],.06);quiet(add(h,cone(.09,.18,4),mat('#ff9fb0'),[0,.075,.062],[1,1,.5],[0,PI/4,0]))}
      ojos(P,cara,{x:.2,y:.0,r:.1,alto:1.15,iris:'#4cd08a'});add(P.head,sphere(.045,14,10),mat('#ff7f93'),[0,-.13,cara(0,-.13)+.015],[1.3,.85,.7],[],.1);
      for(const s of [-1,1])for(const r of [-.12,.16])quiet(add(P.head,capsule(.011,.16),flat(INK),[s*.36,-.17-r*.3,cara(s*.36,-.17)+.03],[],[0,s*.7,PI/2-s*r]));
      boca(P,cara,{y:-.15,r:.1,arco:PI*.75});
      // Escafandra: vidrio con reflejos y auriculares holográficos.
      const vid=flat('#a9dcff',.17);vid.depthWrite=false;quiet(add(P.head,sphere(.74,36,26),vid,[0,.04,0]));quiet(add(P.head,sphere(.74,36,26),new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide,transparent:true,opacity:1}),[0,.04,0],[1.022,1.022,1.022]));quiet(add(P.head,sphere(.74,36,26),new THREE.MeshBasicMaterial({color:'#d3ecff',side:THREE.BackSide}),[0,.04,0],[1.004,1.004,1.004]));
      const burb=huevo(.74,.74,.74,.04);for(const [x,y,l,r] of [[-.44,.4,.2,-.75],[-.6,.14,.02,-.2],[.5,-.25,.1,-.6]])quiet(add(P.head,capsule(.034,l),flat('#ffffff'),[x,y,burb(x,y)+.005],[1,1,.35],[-.4*y/.4,giro(burb,x,y),r]));
      for(const s of [-1,1]){add(P.head,new THREE.CylinderGeometry(.16,.19,.1,26),naranja,[s*.76,.04,0],[],[0,0,-s*PI/2],.05);add(P.head,sphere(.1,16,10),holo,[s*.81,.04,0],[.6,1,1],[],.07)}
      add(P.head,capsule(.02,.22),cromo,[.79,.3,0],[],[0,0,-.1],.1);add(P.head,sphere(.055,12,8),mat('#ef4136'),[.805,.46,0],[],[],.1);
      return P.done();
    },
    // Geodora: roca negra cosida con oro que se abrió por arriba y dejó ver lo que llevaba dentro.
    'geodora':immersive=>{
      const N='#4a5578',A='#8f5be8',T='#39d3c6',P=puppet({gap:.18,shoulder:.43,handSize:1.2}),roca=mat(N),oro=metal('#f6f6f6','or'),holo=metal('#f6f6f6','ho'),ama=mat(A),agua=mat(T),lila=mat('#cdb4ff');
      // Cristal: prisma de seis caras con punta, de caras planas.
      const cristal=(r,h)=>{const g=new THREE.LatheGeometry([[0,-h/2],[r*.82,-h/2],[r,h*.2],[0,h/2]].map(q=>new THREE.Vector2(...q)),6).toNonIndexed();g.computeVertexNormals();return g};
      const veta=(c,k,w,l)=>{for(const q of l){trazo(c,INK,w*1.9,q);}for(const q of l)trazo(c,'#f4c64a',w,q)};
      cadera(P,roca,[.38,.19,.31]);piernas(P,roca,.15,.22);
      P.feet.forEach(f=>{add(f,box(3.6),roca,[0,.15,.02],[.18,.125,.265],[],O);add(f,box(5),oro,[0,.045,.02],[.19,.045,.28],[],O);for(const [x,y,z,k,r] of [[0,.27,.2,1,.45],[-.09,.24,.17,.7,.35],[.09,.24,.17,.7,.35]])add(f,cristal(.055*k,.2*k),k<1?agua:ama,[x,y,z],[],[r,0,-x*3],.08)});
      // Manto de cristal tallado sobre la roca, con las costuras de oro.
      torso(P,[[0,-.44],[.4,-.44],[.44,-.38],[.42,-.18],[.4,.03],[.4,.17],[.35,.29],[.24,.36],[.12,.4],[0,.4]],pinta((c,{S,H,F,B,Y})=>{c.fillStyle=N;c.fillRect(0,0,S,H);
        // Grieta en zigzag: arriba, roca; abajo, los cristales que crecen dentro, cada uno con su cara de luz y su cara de sombra.
        const r=rand(27),tonos=['#8f5be8','#39d3c6','#b48cff','#6a3fc4','#e3d3ff'];c.fillStyle='#3a2a72';c.fillRect(0,Y(.5),S,H);for(let pasada=0;pasada<2;pasada++)for(let k=0;k<11;k++){const w=S/11,x=(k+.5+pasada*.5)*w,top=Y((pasada?.2:.36)+r()*.12),a=w*(.42+r()*.14),color=tonos[Math.floor(r()*5)];for(const d of [0,-S]){c.save();c.translate(x+d,0);for(const [m,q] of [[1,[[-a,H],[-a,top+18],[0,top],[a*.2,H]]],[.74,[[a*.2,H],[0,top],[a,top+18],[a,H]]]]){c.fillStyle=shade(color,m);c.beginPath();q.forEach(e=>c.lineTo(...e));c.closePath();c.fill()}c.lineWidth=2.5;c.strokeStyle=INK;c.beginPath();[[-a,H],[-a,top+18],[0,top],[a,top+18],[a,H]].forEach(e=>c.lineTo(...e));c.stroke();c.restore()}}
        const alto=[.5,.38,.55,.44,.6,.42,.5,.36,.56,.45,.52,.4],borde=[];for(let k=0;k<=24;k++)borde.push([k*S/24,Y(alto[k%12])]);c.fillStyle=N;c.beginPath();c.moveTo(0,0);borde.forEach(q=>c.lineTo(...q));c.lineTo(S,0);c.fill();veta(c,1,5,[borde,[[F(-.75),Y(.78)],[F(-.4),Y(.66)],[F(-.3),Y(.5)]],[[F(.8),Y(.7)],[F(.45),Y(.62)],[F(.3),Y(.48)]],[[B(-.3),Y(.98)],[B(-.1),Y(.76)],[B(-.35),Y(.62)],[B(-.2),Y(.48)]],[[B(-.1),Y(.76)],[B(.35),Y(.68)],[B(.5),Y(.5)]]])}));
      // Gema del pecho, engastada.
      quiet(add(P.up,ring(.11,.026),oro,[0,1.11,.335],[1,1.15,1],[-.2,0,0]));add(P.up,new THREE.OctahedronGeometry(.1,0),holo,[0,1.11,.345],[1,1.2,.6],[-.2,0,0],.05);
      for(const {arm,fore,hand,side} of P.arms){add(arm,limb(.135,.12,ELBOW),roca,[],[],[],O);for(const [x,y,z,k,a,m] of [[.09,.14,0,1,.6,holo],[.15,.04,.03,.75,1.1,ama],[.03,.14,.08,.7,.2,agua]])add(arm,cristal(.075*k,.28*k),m,[side*x,y,z],[],[z*4,0,-side*a],.07);add(fore,limb(.12,.115,.2),roca,[],[],[],O);add(fore,ring(.12,.04),oro,[0,-.17,0],[],[PI/2,0,0],.05);drawHand(hand,side,lila,{immersive,bare:true})}
      skull(P.head,headTex(c=>{c.fillStyle=N;c.fillRect(-2,-1,7,2);const r=rand(33);c.fillStyle=shade(N,1.35);for(let i=0;i<30;i++)mancha(c,-.9+r()*3.8,-.7+r()*1.2,.02+r()*.05,.015+r()*.03);
        for(let i=0;i<14;i++){const x=.85+r()*2.2,y=-.5+r()*.9;c.fillStyle=shade(N,.78);c.beginPath();c.moveTo(x,y);c.lineTo(x+.16,y+.05);c.lineTo(x+.09,y-.1);c.fill()}
        // Rotura de la cara: borde quebrado, abierto hasta la corona.
        const v=[[-.34,.9],[-.42,.5],[-.3,.38],[-.53,.24],[-.46,.05],[-.56,-.1],[-.36,-.24],[-.34,-.42],[-.12,-.38],[.04,-.5],[.2,-.38],[.38,-.42],[.38,-.22],[.57,-.12],[.47,.06],[.55,.26],[.32,.36],[.43,.52],[.34,.9]];c.fillStyle='#cdb4ff';c.beginPath();v.forEach(q=>c.lineTo(...q));c.closePath();c.fill();for(const [k,q] of [['#e6d9ff',[[-.42,.5],[0,.32],[-.34,.9]]],['#b797f7',[[.43,.52],[0,.32],[.34,.9]]],['#e6d9ff',[[-.46,.05],[-.56,-.1],[-.36,-.24]]],['#b797f7',[[.47,.06],[.57,-.12],[.38,-.22]]],['#b797f7',[[-.12,-.38],[.04,-.5],[.2,-.38]]]]){c.fillStyle=k;c.beginPath();q.forEach(e=>c.lineTo(...e));c.fill()}
        veta(c,1,.028,[v,[[.55,.26],[.72,.33],[.9,.15],[1.15,.22]],[[.57,-.12],[.76,-.26],[.85,-.5]],[[-.56,-.1],[-.75,-.02],[-.9,.2]],[[1.5,.5],[1.7,.2],[2.05,.1],[2.2,-.2],[2.6,-.3]],[[2.05,.1],[2.4,.35],[2.9,.2]]])}));
      // La grieta: labio de oro y corona de cristales, el mayor en el centro.
      const labio=[];for(let i=0;i<18;i++){const a=i/18*PI*2;labio.push(new THREE.Vector3(Math.cos(a)*(.4+(i%2)*.05),.5+(i%2)*.035,Math.sin(a)*(.37+(i%2)*.05)))}add(P.head,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(labio,true),64,.045,8,true),oro);
      for(const [x,z,r,h,m] of [[0,0,.16,.78,holo],[-.2,.09,.125,.56,ama],[.21,.07,.125,.6,agua],[-.34,-.06,.1,.4,agua],[.35,-.07,.1,.42,ama],[.05,.24,.095,.38,lila],[-.12,-.22,.12,.54,lila],[.15,-.24,.115,.5,ama]])add(P.head,cristal(r,h),m,[x*1.28,.44+h*.42,z*1.28],[],[z*1.3,0,-x*1.3],.05);
      // Dos esquirlas que flotan cerca, atadas por su aro.
      for(const s of [-1,1]){add(P.head,ring(.1,.026),oro,[s*.655,-.06,0],[],[0,PI/2,0],.0);const h=colgado(P.head,P,s*.7,-.14,0);add(h,cristal(.065,.26),holo,[0,-.13,0],[],[PI,0,0],.08)}
      ojos(P,cubo,{x:.21,y:.03,r:.105,alto:1.25,iris:'#12a99c'});cejas(P,cubo,{x:.21,y:.21,giro:-.15,color:'#4a2a8f',largo:.1,grueso:.024});mofletes(P,cubo,{x:.34,y:-.13,r:.055,color:'#ff9fd0'});boca(P,cubo,{y:-.13,r:.13,arco:PI*.65});
      return P.done();
    },
  };
};
