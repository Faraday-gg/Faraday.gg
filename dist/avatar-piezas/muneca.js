// Piezas del avatar: muñeca (decisión 0112). Relojes y pulseras del hueco «wrist».
// Hombre: muñequeras de rizo, pulsera de cuero con tachuelas, reloj deportivo, reloj inteligente y reloj de oro.
// Mujer: coletero, pulseras de hilo de festival, reloj rosa, reloj inteligente lila y reloj dorado con aros.
// Cada pieza llega como un extra «mu-…». Todo cuelga del antebrazo (fore) para seguirlo en las animaciones.
// El reloj va en la muñeca izquierda del personaje (side = 1) y las pulseras en la derecha o en las dos.
export const meta={};
const IDS=['rizo','cuero','goma','smart','oro','coletero','hilo','rosa','smart-lila','oro-fino'];
export function build(ctx){
  const {THREE,has,add,mat,flat,shade,sphere,ring,box,paint,fem,K,CLOTH,INK,PAPER,GOLD,arms,type,sleeved,bare}=ctx;
  const id=IDS.find(name=>has('mu-'+name));if(!id)return;
  // Dónde va: con el brazo al aire (y con el plumas, que no tiene puño) se ciñe a la muñeca, justo encima de la mano.
  // Con puño de tela no queda piel a la vista: la pieza se pone sobre el puño, que es donde se ve (como quien lleva el
  // reloj por fuera de la sudadera). r = radio de lo que hay debajo en el borde más ancho de la pieza.
  // Con el plumas baja un poco más, hasta el arranque de la mano: si no, el último aro gordo de la manga la tapa.
  const puffy=type==='plumas',cuffed=sleeved&&!puffy,S=fem?.9:1;
  // El dorso de la mano mira hacia fuera y algo hacia delante (la mano está girada ±0,7 en fore): el grupo se gira para
  // que su +z sea esa dirección, y ahí va la esfera del reloj. Es distinto en cada lado, por eso depende de side.
  const wrist=side=>{
    const {fore}=arms.find(arm=>arm.side===side),group=new THREE.Group();
    group.position.y=cuffed?-.122:puffy?-.168:-.152;group.rotation.y=side*(Math.PI/2-.7);fore.add(group);
    return {group,side,r:cuffed?.127*K:puffy?.09*K:.084*K*(bare?1.1:1)};
  };
  // Oro propio, más luminoso que el de las cadenas: en una pieza tan pequeña el metal oscuro se leía marrón.
  const gold=new THREE.MeshStandardMaterial({color:GOLD,roughness:.3,metalness:.45,emissive:'#7a5200',emissiveIntensity:.55});
  const steel=new THREE.MeshStandardMaterial({color:'#dfe4ec',roughness:.3,metalness:.7});
  const lit=map=>new THREE.MeshBasicMaterial({map}),turn=[Math.PI/2,0,0];
  // Esferas pintadas (128 px). dial = esfera redonda con agujas a las 10:10; el lienzo entero es el disco.
  const dial=(bg,marks,hands,rim)=>paint((c,Z)=>{
    c.fillStyle=bg;c.fillRect(0,0,Z,Z);c.translate(Z/2,Z/2);
    if(rim){c.strokeStyle=rim;c.lineWidth=Z*.09;c.beginPath();c.arc(0,0,Z*.44,0,7);c.stroke()}
    c.fillStyle=marks;for(let i=0;i<12;i++){c.save();c.rotate(i*Math.PI/6);c.fillRect(-Z*(i%3?.02:.035),-Z*.37,Z*(i%3?.04:.07),Z*(i%3?.08:.13));c.restore()}
    c.strokeStyle=hands;c.lineCap='round';
    for(const [a,length,width] of [[-1.05,.2,.085],[1.05,.3,.065]]){c.lineWidth=Z*width;c.beginPath();c.moveTo(0,0);c.lineTo(Math.sin(a)*Z*length,-Math.cos(a)*Z*length);c.stroke()}
    c.fillStyle=hands;c.beginPath();c.arc(0,0,Z*.06,0,7);c.fill();
  },128);
  // Pantalla encendida del reloj inteligente: tres aros de actividad o un corazón, sin texto (a este tamaño no se leería).
  const screen=(bg,draw)=>paint((c,Z)=>{c.fillStyle=bg;c.fillRect(0,0,Z,Z);c.translate(Z/2,Z/2);draw(c,Z)},128);
  const rings=(c,Z)=>{c.lineCap='round';[['#ff4f6d',.36,5.2],['#b6f24a',.25,4.2],['#35d6ff',.14,3.4]].forEach(([color,r,end])=>{c.lineWidth=Z*.085;c.strokeStyle=color+'44';c.beginPath();c.arc(0,0,Z*r,0,7);c.stroke();c.strokeStyle=color;c.beginPath();c.arc(0,0,Z*r,-Math.PI/2,-Math.PI/2+end);c.stroke()})};
  const beat=(c,Z)=>{c.fillStyle=PAPER;c.beginPath();c.moveTo(0,Z*.3);c.bezierCurveTo(-Z*.5,-Z*.02,-Z*.24,-Z*.42,0,-Z*.16);c.bezierCurveTo(Z*.24,-Z*.42,Z*.5,-Z*.02,0,Z*.3);c.fill();
    c.strokeStyle='#ff5c93';c.lineWidth=Z*.05;c.lineJoin='round';c.beginPath();[[-.2,0],[-.08,0],[-.03,-.1],[.04,.12],[.09,0],[.2,0]].forEach(([x,y])=>c.lineTo(x*Z,y*Z));c.stroke()};
  // Reloj: correa ceñida, caja con contorno de tinta (rotunda, para que se distinga en la tienda), esfera y corona.
  const watch=({group,side,r},{band,body,face,square=false,size=.054,high=.046,bezel=null,links=0})=>{
    const R=r+.011,z=R+.012,s=size*S;
    add(group,new THREE.CylinderGeometry(R,R,high,28),band,[],[],[],.07);
    // Eslabones: rayas finas de tinta alrededor de la correa metálica.
    for(let i=0;i<links;i++){const a=Math.PI*(.32+i*1.36/(links-1));add(group,new THREE.BoxGeometry(.006,high*.96,.006),flat(shade(GOLD,.55)),[Math.sin(a)*(R+.002),0,Math.cos(a)*(R+.002)],[],[0,a,0]).castShadow=false}
    if(square){
      add(group,box(5),body,[0,0,z],[s,s*1.14,.024],[],.09);
      add(group,new THREE.PlaneGeometry(s*1.5,s*1.78),lit(face),[0,0,z+.0262]).castShadow=false;
    }else{
      add(group,new THREE.CylinderGeometry(s,s,.036,28),body,[0,0,z],[],turn,.09);
      if(bezel)add(group,ring(s*.86,s*.16),bezel,[0,0,z+.018]);
      add(group,new THREE.CircleGeometry(s*(bezel?.8:.84),28),lit(face),[0,0,z+.0225]).castShadow=false;
    }
    // La corona, hacia la mano contraria al pulgar: da igual el lado, queda en el canto de la caja.
    add(group,new THREE.CylinderGeometry(.011,.011,.016,10),body,[side*-(s+.006),0,z],[],[0,0,Math.PI/2]);
  };
  const left=()=>wrist(1),right=()=>wrist(-1);
  if(id==='goma')watch(left(),{band:mat(CLOTH.negro),body:mat('#3a4150'),face:dial('#161a22',PAPER,CLOTH.coral,CLOTH.coral),size:.058});
  if(id==='rosa')watch(left(),{band:mat(CLOTH.rosa),body:mat('#ff7aa8'),face:dial(PAPER,'#ff7aa8',INK,null)});
  if(id==='smart')watch(left(),{band:mat(CLOTH.negro),body:mat('#3a4150'),face:screen('#0b0f16',rings),square:true,size:.05});
  if(id==='smart-lila')watch(left(),{band:mat(CLOTH.lila),body:steel,face:screen('#ff5c93',beat),square:true,size:.05});
  if(id==='oro')watch(left(),{band:gold,body:gold,bezel:gold,face:dial('#0f3d2e',GOLD,PAPER,null),size:.06,high:.05,links:7});
  if(id==='oro-fino'){
    watch(left(),{band:gold,body:gold,bezel:gold,face:dial('#ffe3ee',shade(GOLD,.7),INK,null),size:.05,high:.036,links:7});
    // En la otra muñeca, dos aros de oro sueltos (uno algo caído).
    const {group,r}=right();add(group,ring(r+.014,.011),gold,[0,.016,0],[],turn);add(group,ring(r+.02,.011),gold,[0,-.014,.004],[],[Math.PI/2+.12,0,0]);
  }
  // Muñequeras de rizo: una en cada muñeca, blancas con dos rayas.
  if(id==='rizo'){
    const terry=paint((c,Z)=>{c.fillStyle=PAPER;c.fillRect(0,0,Z,Z);c.fillStyle=CLOTH.rojo;c.fillRect(0,Z*.2,Z,Z*.17);c.fillStyle=CLOTH.marino;c.fillRect(0,Z*.63,Z,Z*.17)},64);
    for(const {group,r} of [left(),right()])add(group,new THREE.CylinderGeometry(r+.02,r+.018,cuffed?.08:.072,28),mat(null,terry),[0,cuffed?0:.008,0],[],[],.06);
  }
  // Pulsera de cuero ancha con tachuelas doradas, en la derecha.
  if(id==='cuero'){
    const {group,r}=right(),R=r+.013,leather=mat(CLOTH.marron);
    add(group,new THREE.CylinderGeometry(R,R,.056,28),leather,[],[],[],.07);
    for(const y of [-.024,.024])add(group,ring(R+.001,.005),mat(shade(CLOTH.marron,.6)),[0,y,0],[],turn);
    for(let i=0;i<10;i++){const a=i/10*Math.PI*2;add(group,new THREE.ConeGeometry(.012,.02,4),gold,[Math.sin(a)*(R+.008),0,Math.cos(a)*(R+.008)],[],[Math.PI/2,0,-a])}
  }
  // Coletero: un rosco de bultos de tela, en la derecha.
  if(id==='coletero'){
    const {group,r}=right(),cloth=mat(CLOTH.rosa);
    for(let i=0;i<11;i++){const a=i/11*Math.PI*2;add(group,sphere(1,14,10),cloth,[Math.sin(a)*(r+.012),(i%2?.004:-.004),Math.cos(a)*(r+.012)],[.034,.027,.03],[0,a,0],.09)}
  }
  // Pulseras de hilo de festival: tres en la derecha y dos en la izquierda, de colores.
  if(id==='hilo'){
    const a=right(),b=left();
    [[a,.026,CLOTH.coral],[a,0,CLOTH.amarillo],[a,-.026,CLOTH.azul],[b,.014,CLOTH.menta],[b,-.014,CLOTH.morado]].forEach(([{group,r},y,color])=>add(group,ring(r+.01,.0115),mat(color),[0,y,0],[],turn,.05));
  }
}
