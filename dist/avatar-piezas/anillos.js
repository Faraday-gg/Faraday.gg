// Piezas del avatar: anillos (decisión 0112). Hueco «ring».
// Contiene: an-plata (aro liso de plata), an-alianza (alianza de oro), an-sello (sello de oro con ónice),
// an-diamante (solitario), an-oros (cuatro anillos de oro con placa en cada mano) y an-colores (anillos de colores
// en las dos manos). Cada anillo es un toro en la base de un dedo, con la posición y el giro de ese dedo en buildModel.
export const meta={};
// Dedos de buildModel: [z, largo] de índice, corazón, anular y meñique (z > 0 = hacia delante, junto al pulgar).
const FINGERS=[[.064,.05],[.022,.064],[-.021,.06],[-.063,.042]];
const COLORS=['#ff5fa2','#2fc4c9','#ffd23c','#9b6bff','#ff7a3c','#4fd06a'];
export function build(ctx){
  const {THREE,has,add,mat,ring,box}=ctx;
  const ids=['an-plata','an-alianza','an-sello','an-diamante','an-oros','an-colores'];
  if(!ids.some(has))return;
  const metal=(color,roughness=.25,metalness=.7)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  // Grupo con el origen en la base del dedo i (justo bajo la palma) y su misma inclinación: el eje y es el del dedo
  // y el eje x, multiplicado por side, mira al dorso de la mano (lo que se ve con el brazo caído).
  const finger=({hand,side},i)=>{
    const [z,length]=FINGERS[i],g=new THREE.Group(),at=new THREE.Group();
    g.position.set(side*-.014,-.098-length/2-Math.abs(z)*.25,z*1.08);g.rotation.set(-z*3.2,0,side*-.25);hand.add(g);
    at.position.y=length/2-.013;g.add(at);return at;
  };
  // Aro: sobresale del contorno de tinta del dedo (radio .032) y es algo más estrecho hacia los dedos vecinos (z), que
  // están pegados; lleva su propio contorno para que el oro no se funda con las pieles miel y tostada.
  const band=(at,material,tube=.013,r=.034)=>add(at,ring(r,tube),material,[],[1,.86,1],[Math.PI/2,0,0],.1);
  const oro=metal(ctx.GOLD,.35,.4);
  const left=ctx.arms.find(a=>a.side===1)||ctx.arms[0];

  if(has('an-plata'))band(finger(left,2),metal('#dfe4ec'),.013);
  if(has('an-alianza'))band(finger(left,2),oro,.0105);
  if(has('an-sello')){
    // Sello: aro grueso y, en el dorso, una placa cuadrada de oro con la cara de ónice.
    const at=finger(left,2),s=left.side;band(at,oro,.013);
    add(at,box(6),oro,[s*.047,0,0],[.014,.027,.027],[],.12);
    add(at,box(6),mat('#232833'),[s*.056,0,0],[.008,.018,.018]);
  }
  if(has('an-diamante')){
    // Solitario: aro fino de oro, engaste y un diamante tallado grande hacia el dorso.
    const at=finger(left,2),s=left.side;band(at,oro,.01);
    add(at,new THREE.CylinderGeometry(.017,.011,.014,10),oro,[s*.047,0,0],[],[0,0,s*-Math.PI/2]);
    add(at,new THREE.OctahedronGeometry(.03),mat('#d2f4ff'),[s*.07,0,0],[1,1,1],[0,0,Math.PI/4],.14);
  }
  if(has('an-oros'))for(const hand of ctx.arms)for(let i=0;i<4;i++){
    // Cuatro anillos de oro macizos, cada uno con su placa: de lejos se leen como una fila dorada sobre los nudillos.
    const at=finger(hand,i);band(at,oro,.013);
    add(at,box(6),oro,[hand.side*.046,0,0],[.012,.022,.021],[],.12);
  }
  if(has('an-colores'))for(const hand of ctx.arms)for(let i=0;i<3;i++){
    // Anillos de resina de colores en índice, corazón y anular de las dos manos, con una bolita a juego en el dorso.
    const at=finger(hand,i),c=COLORS[i+(hand.side>0?0:3)];band(at,mat(c),.013);
    add(at,ctx.sphere(.02,14,10),mat(c),[hand.side*.05,0,0],[],[],.14);
  }
}
