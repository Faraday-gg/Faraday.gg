// Piezas del avatar: pendientes (decisión 0112). Hueco «ear», extras con prefijo «pe-»:
//   de botón (van en el lóbulo): pe-bolita (plata), pe-perla, pe-dilatacion (túnel negro), pe-estrella (oro);
//   colgantes (se balancean): pe-cruz (cruz de plata en una oreja y arito en la otra), pe-cereza, pe-rayo (oro),
//   pe-cadena (cadenas de oro con corazón).
// Conviven con los pendientes del hueco «extra» (aros, arosg, diamantes): los de botón suben a un segundo agujero en lo
// alto de la oreja y los colgantes cuelgan del aro o por fuera de él. Si el pelo, la capucha o un gorro tapan la oreja,
// no se dibujan: así nunca asoman cortados a través del pelo.
export const meta={};
const BOTON=['pe-bolita','pe-perla','pe-dilatacion','pe-estrella'],COLGANTE=['pe-cruz','pe-cereza','pe-rayo','pe-cadena'];
export function build(ctx){
  const {THREE,has,add,mat,sphere,ring,head,gold,CLOTH}=ctx;
  if(![...BOTON,...COLGANTE].some(has))return;
  // Sin mapa de entorno, un metal puro sale casi negro en las caras planas: se baja el metalizado y se le da algo de luz propia.
  const silver=new THREE.MeshStandardMaterial({color:'#f1f4f8',roughness:.3,metalness:.45,emissive:'#5b6675',emissiveIntensity:.55}),oro=new THREE.MeshStandardMaterial({color:ctx.GOLD,roughness:.32,metalness:.4,emissive:'#8a5a00',emissiveIntensity:.55}),HALF=Math.PI/2;
  // Lámina con grosor a partir de un contorno [x,y] (estrella, rayo, corazón): se ve de frente y de perfil.
  const slab=(points,depth)=>{const geometry=new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y))),{depth,bevelEnabled:false});geometry.translate(0,0,-depth/2);return geometry};
  // ¿Hay algo (pelo, capucha, casco, gorro) por fuera de la oreja a esa altura? Se lanza un rayo desde fuera hacia la
  // cabeza, hasta x = stop. No cuentan la piel ni los pendientes del hueco «extra» (oro y diamante).
  ctx.model.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(),from=new THREE.Vector3(),to=new THREE.Vector3();
  const tapa=(side,y,z,stop)=>{
    head.localToWorld(from.set(side*1.7,y,z));head.localToWorld(to.set(side*stop,y,z));ray.far=from.distanceTo(to);ray.set(from,to.sub(from).normalize());
    return ray.intersectObject(head,true).some(hit=>hit.object.material!==ctx.skin&&hit.object.material!==gold&&hit.object.material!==oro&&hit.object.material!==silver&&hit.object.geometry.type!=='OctahedronGeometry');
  };
  const cascos=has('cascos')||has('cascos2'),otros=has('aros')||has('arosg')||has('diamantes');
  // Botón: en el lóbulo o, si ya hay otro pendiente, en un segundo agujero arriba y atrás. Colgante: del lóbulo, del
  // borde de abajo del aro pequeño o del diamante, o por fuera del aro grande (queda como un aro con colgante).
  const stud=otros?[.7,-.02,-.05]:[.693,-.158,-.02],small=otros?.85:1;
  const hang=has('aros')?[.662,-.243,-.02]:has('diamantes')?[.662,-.217,-.02]:has('arosg')?[.667,-.343,-.02]:[.69,-.172,-.02];
  const star=[],bolt=[[8,26],[-14,-4],[-1,-4],[-7,-26],[15,6],[2,6]].map(([x,y])=>[x*.005,y*.0036-.0936]),heartPts=[];
  for(let i=0;i<10;i++){const a=HALF+i*Math.PI/5,r=i%2?.033:.075;star.push([Math.cos(a)*r,Math.sin(a)*r])}
  for(let i=0;i<28;i++){const t=i/28*Math.PI*2;heartPts.push([.0028*16*Math.sin(t)**3,.0028*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))])}
  for(const side of [-1,1]){
    const [sx,sy,sz]=stud;
    if(BOTON.some(has)&&!tapa(side,sy,sz,.7)&&!tapa(side,sy-.04,sz,.7)){
      if(has('pe-bolita'))add(head,sphere(.05*small,18,12),silver,[side*sx,sy,sz]);
      if(has('pe-perla')){add(head,sphere(.055*small,18,12),new THREE.MeshStandardMaterial({color:'#fff4e6',roughness:.22,metalness:.12}),[side*(sx+.012),sy,sz]);add(head,sphere(.014,10,8),oro,[side*(sx-.012),sy+.048,sz])}
      // Túnel: un aro negro grueso; por el hueco se ve la oreja.
      if(has('pe-dilatacion'))add(head,ring(.042,.023),mat('#262b35'),[side*(sx-.002),sy+.004,sz],[small,small,small],[0,HALF,0]);
      // La estrella mira hacia fuera y un poco hacia delante, para que de frente no quede de canto.
      if(has('pe-estrella'))add(head,slab(star,.024),oro,[side*(sx+.03),sy-.006,sz+.012],[small,small,small],[0,side*.95,0]);
    }
    if(!COLGANTE.some(has))continue;
    const [x0,hy,hz]=hang,low=hy-.24;
    // Con cascos, el colgante asoma por debajo de la almohadilla (queda natural); con pelo o capucha, se esconde entero.
    const libre=stop=>!tapa(side,low,hz,stop)&&!tapa(side,hy-.1,hz,stop)&&(cascos||!tapa(side,hy,hz,Math.max(stop,.7)));
    // Con rastas o trenzas finas pegadas a la oreja, el colgante cae por fuera de ellas en vez de atravesarlas.
    const hx=libre(.63)?x0:libre(.71)?.75:0;if(!hx)continue;
    const drop=ctx.dangle(side*hx,hy,hz);drop.scale.setScalar(otros?1.1:1.25);
    if(has('pe-cruz')){
      // Asimétrico, como se lleva: la cruz en una oreja y un arito de plata en la otra.
      if(side<0)add(drop,ring(.036,.011),silver,[0,-.03,0],[1,1,1],[0,HALF,0]);
      else{
        add(drop,ring(.024,.008),silver,[0,-.022,0],[1,1,1],[0,HALF,0]);
        const cross=new THREE.Group();cross.position.y=-.045;cross.rotation.y=side*.9;drop.add(cross);
        add(cross,new THREE.BoxGeometry(.032,.15,.026),silver,[0,-.075,0]);add(cross,new THREE.BoxGeometry(.096,.032,.026),silver,[0,-.05,0]);
      }
    }
    if(has('pe-cereza')){
      const pair=new THREE.Group(),green=mat('#3f9b4b'),red=mat(CLOTH.rojo||'#e5383b');pair.rotation.y=side*.75;drop.add(pair);
      add(pair,sphere(.016,10,8),oro,[0,-.006,0]);
      for(const k of [-1,1]){add(pair,new THREE.CylinderGeometry(.007,.007,.125,6),green,[0,-.066,k*.021],[1,1,1],[-k*.33,0,0]);add(pair,sphere(.046,18,12),red,[0,-.15,k*.048],[1,.95,1],[],.09)}
      add(pair,sphere(1,12,8),green,[0,-.03,.034],[.012,.022,.04],[.5,0,0]);
    }
    if(has('pe-rayo')){
      add(drop,ring(.02,.007),oro,[0,-.018,0],[1,1,1],[0,HALF,0]);
      add(drop,slab(bolt,.024),oro,[0,-.036,0],[1,1,1],[0,side*.9,0]);
    }
    if(has('pe-cadena')){
      add(drop,sphere(.022,12,8),oro,[0,-.004,0]);
      add(drop,new THREE.CylinderGeometry(.007,.007,.15,6),oro,[0,-.08,.012]);add(drop,slab(heartPts,.024),mat(CLOTH.rosa||'#ff7aa8'),[0,-.19,.012],[1,1,1],[0,side*.9,0],.07);
      add(drop,new THREE.CylinderGeometry(.007,.007,.085,6),oro,[0,-.048,-.022]);add(drop,sphere(.02,12,8),oro,[0,-.105,-.022]);
    }
  }
}
