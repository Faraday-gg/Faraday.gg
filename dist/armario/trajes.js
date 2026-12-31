// Trajes completos: un conjunto todo en uno (ropa, pantalón, zapatos y, si lo pide, gorro) para los dos cuerpos. Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// Arriba, las piezas comunes (perneras, calzado, torso pintado, mangas, faldones); abajo, los trajes de cada casilla, el de hombre (-h) y el de mujer (-m).
import {skinTools} from '../avatar-skins.js';
export default kit=>{
  const tTrajes=globalThis.I18n?.de('armario-trajes')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const {THREE,add,mat,flat,metal,shade,shell,lathe,paint,stripes,heart,rand,HEAD}=kit,{wrapTex}=skinTools(kit),PI=Math.PI,O=.03,TINTA='#1b1f27',PAPEL='#fffdf7';
  // Las formas de siempre con menos lados: un traje tiene muchas piezas y a este tamaño no se nota.
  const sphere=(r=1,w=22,h=15)=>new THREE.SphereGeometry(r,w,h),capsule=(r,l,a=5,b=16)=>new THREE.CapsuleGeometry(r,l,a,b),ring=(r,t,arco=PI*2)=>new THREE.TorusGeometry(r,t,7,28,arco),box=(n=4)=>kit.blob(sphere(1,24,16),n);
  const cil=(r1,r2,h,n=20,open=false)=>new THREE.CylinderGeometry(r1,r2,h,n,1,open),bola=(r=1)=>sphere(r,12,9),cubo=(n=4)=>kit.blob(sphere(1,18,14),n),dos=m=>{m.side=THREE.DoubleSide;return m},LADOS=[-1,1],TUMBADO=[PI/2,0,0];
  // Perfiles del torso (radio y altura desde y=.94). recto = camisa o chaqueta; ancho = prenda gruesa; en mujer, con cintura.
  const PERFIL={
    recto:[[[0,-.4],[.3,-.4],[.36,-.385],[.372,-.33],[.4,-.27],[.412,-.05],[.4,.14],[.36,.27],[.26,.36],[.12,.4],[0,.4]],[[0,-.4],[.27,-.4],[.325,-.37],[.335,-.28],[.31,-.12],[.3,-.02],[.312,.1],[.33,.2],[.3,.29],[.21,.36],[.1,.4],[0,.4]]],
    ancho:[[[0,-.4],[.34,-.4],[.41,-.38],[.43,-.3],[.44,-.05],[.43,.14],[.385,.27],[.28,.36],[.12,.4],[0,.4]],[[0,-.4],[.31,-.4],[.37,-.38],[.385,-.3],[.38,-.05],[.38,.12],[.355,.24],[.27,.35],[.12,.4],[0,.4]]]
  };
  // Torso con la prenda pintada alrededor (ver wrapTex) o de un material dado.
  const torso=(ctx,pinta,perfil='recto')=>{ctx.profile=PERFIL[perfil][ctx.fem?1:0];return ctx.torso=add(ctx.up,lathe(ctx.profile),typeof pinta==='function'?mat(null,wrapTex(pinta)):pinta,[0,.94,0],ctx.tscale,[],O)};
  // Pintura del torso: fondo, banda horizontal, línea vertical, camisa que asoma en pico, botones y bolsillos. s va de -1 a 1 en el frente.
  const fondo=(c,{S,H},color)=>{c.fillStyle=color;c.fillRect(0,0,S,H)};
  const banda=(c,{S,Y},color,v,alto)=>{c.fillStyle=color;c.fillRect(0,Y(v),S,Y(0)-Y(alto))};
  const linea=(c,color,ancho,...p)=>{c.strokeStyle=color;c.lineWidth=ancho;c.lineCap=c.lineJoin='round';c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()};
  const poli=(c,color,...p)=>{c.fillStyle=color;c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill()};
  const punto=(c,color,x,y,r)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,7);c.fill()};
  const pico=(c,{F,Y},color,ancho=.42,hasta=.42)=>poli(c,color,[F(-ancho),Y(1)],[F(ancho),Y(1)],[F(0),Y(hasta)]);
  const bolsillo=(c,{Y},x,v,color,w=62,h=44)=>{c.fillStyle=color;c.beginPath();c.roundRect(x-w/2,Y(v),w,h,7);c.fill();c.strokeStyle=TINTA+'88';c.lineWidth=2.5;c.stroke()};
  // Solapas: dos picos sobre el pecho.
  const solapa=(c,{F,Y},color,{ancho=.46,vuelo=.72,hasta=.36,alto=.72}={})=>{for(const s of LADOS){poli(c,color,[F(s*ancho*.6),Y(1)],[F(s*vuelo*.75),Y(alto+.09)],[F(s*vuelo),Y(alto)],[F(s*vuelo*.62),Y(alto-.03)],[F(0),Y(hasta)]);linea(c,TINTA+'66',2.5,[F(s*vuelo*.75),Y(alto+.09)],[F(s*vuelo),Y(alto)],[F(s*vuelo*.62),Y(alto-.03)],[F(0),Y(hasta)])}};
  // Cadera y perneras. r = radio; bajo = color de la vuelta; recta = tubo sin arrugas; franja = raya por fuera.
  function pantalon(ctx,color,{r=.165,bajo='',arrugas=false,franja='',corto=false,m=null}={}){
    const {fem,K,body,legs}=ctx,tela=m||mat(color);
    add(body,sphere(),tela,[0,.64,0],fem?[.325,.15,.26]:[.35,.17,.27],[],O);
    legs.forEach((leg,i)=>{
      const s=i?1:-1;add(leg,capsule(r*K,corto?.14:.24),tela,[0,corto?-.2:-.27,0],[1,1,.95],[],O);
      if(arrugas)for(const [y,q] of [[-.4,.98],[-.465,1.05]])add(leg,ring(r*K*q,.045),tela,[0,y,0],[1,1,1],TUMBADO,O);
      if(bajo)add(leg,ring(r*K,.035),mat(bajo),[0,corto?-.36:-.46,0],[1,1,1],TUMBADO,O);
      if(franja)add(leg,cubo(5),mat(franja),[s*r*K*.93,-.24,0],[.016,.2,.035]);
    });
    return tela;
  }
  // Cobre pulido: el brillo del oro teñido de rojizo.
  const cobreDe=tinte=>metal(tinte,'or');
  const pies=(ctx,f)=>ctx.feet.forEach((shoe,i)=>f(shoe,i?1:-1));
  // Zapato bajo con suela.
  const zapato=(ctx,color,suela=TINTA,{m=null,puntera='',cordon='',lazo=''}={})=>pies(ctx,shoe=>{
    add(shoe,box(),m||mat(color),[0,.145,.02],[.158,.105,.262],[],O);add(shoe,box(),mat(suela),[0,.045,.02],[.17,.045,.278],[],O);
    if(puntera)add(shoe,cubo(),mat(puntera),[0,.13,.2],[.15,.085,.1],[],O);
    if(cordon)for(const z of [.05,.11])add(shoe,cubo(5),mat(cordon),[0,.245-(z-.05)*.25,z],[.075,.014,.018],[.2,0,0]);
    if(lazo)add(shoe,cubo(3),mat(lazo),[0,.245,.12],[.06,.03,.03],[.3,0,0],.08);
  });
  // Bota: caña hasta media pierna; vuelta = reborde de otro color.
  const bota=(ctx,color,{suela='#2b2622',vuelta='',alto=.17,r=.16,m=null,puntera='',ancho=1}={})=>{
    const cuero=m||mat(color);
    pies(ctx,shoe=>{add(shoe,box(),cuero,[0,.145,.02],[.17*ancho,.115,.27*ancho],[],O);add(shoe,box(),mat(suela),[0,.048,.02],[.182*ancho,.048,.285*ancho],[],O);if(puntera)add(shoe,cubo(),mat(puntera),[0,.14,.2],[.18*ancho,.128,.105*ancho],[],O)});
    ctx.legs.forEach(leg=>{add(leg,cil(r*ctx.K*1.06,r*ctx.K*.98,alto,24),cuero,[0,-.54+alto/2,0],[1,1,1],[],O);add(leg,ring(r*ctx.K*1.02,.034),vuelta?mat(vuelta):cuero,[0,-.54+alto,0],[1,1,1],TUMBADO,O)});
    return cuero;
  };
  // Mangas largas con puño. largo=false deja medio brazo al aire.
  function mangas(ctx,color,{puno='',r=.14,m=null,larga=true,anchoPuno=1}={}){
    const {K,arms}=ctx,tela=m||mat(color);
    for(const {arm,fore} of arms){
      // La manga sube por encima del hombro: el brazo es redondo y asomaba junto al cuello.
      add(arm,capsule(r*K,larga?.19:.11),tela,[0,larga?-.1:-.06,0],[],[],O);
      if(!larga){if(puno)add(arm,ring(r*K*.98,.026),mat(puno),[0,-.17,0],[1,1,1],TUMBADO,O);continue}
      add(fore,capsule(r*K*.93,.05),tela,[0,-.05,0],[],[],O);
      add(fore,cil(r*K*.9*anchoPuno,r*K*.86*anchoPuno,.055),puno?mat(puno):tela,[0,-.135,0],[],[],O);
    }
    return tela;
  }
  // Guantes: puño ancho y manopla mullida por encima de la mano. En primera persona la mano se ve entera: se tiñe del color del guante.
  const tinta=(hand,m)=>{for(const pieza of hand.children)pieza.material=m};
  function guantes(ctx,color,{puno='',grande=1,m=null}={}){
    const g=m||mat(color);
    for(const {fore,hand,side} of ctx.arms){
      const baja=ctx.immersive?0:.04;add(fore,cil(.115*ctx.K*grande,.1*ctx.K*grande,.07+baja,20),puno?mat(puno):g,[0,-.175-baja/2,0],[],[],O);
      if(ctx.immersive){tinta(hand,g);continue}
      // La manopla sustituye los dedos, que asomaban al girar la mano.
      for(const pieza of hand.children)pieza.visible=false;
      add(hand,cubo(3),g,[side*-.004,-.085,0],[.075*grande,.115*grande,.105*grande],[],.05);add(hand,capsule(.038*grande,.035),g,[side*-.02,-.06,.105*grande],[],[-.9,0,0],.1);
    }
  }
  // Faldón de abrigo o bata: un corte por pierna, que va con ella (así se sienta, patea y escala sin que la pierna lo atraviese), y la
  // vuelta de la cadera. abre = hueco por delante; largo = hasta dónde llega desde la cadera.
  function faldon(ctx,m,{largo=.36,vuelo=.055,abre=.5,borde=null,r=.185}={}){
    const {K,legs,body,fem}=ctx;dos(m);
    legs.forEach((leg,i)=>{
      // El corte mira hacia dentro y un poco hacia delante; ángulo 0 = delante.
      const s=i?1:-1,a=r*K+.012,b=a+vuelo,arco=PI*2-1.5-abre,ini=s>0?abre-.25:-(abre-.25)-arco;
      add(leg,new THREE.CylinderGeometry(a,b,largo,26,1,true,ini,arco),m,[s*.012,-largo/2-.03,-.01],[1,1,1.12],[],.02);
      if(borde)add(leg,new THREE.TorusGeometry(b,.017,8,26,arco).rotateZ(PI/2-ini-arco),borde,[s*.012,-largo-.03,-.01],[1,1.12,1],TUMBADO);
    });
    add(body,sphere(),m,[0,.64,fem?-.02:0],fem?[.35,.16,.25]:[.385,.18,.3],[],O);
  }
  // Delantal: media vuelta por delante de cada pierna.
  const delantal=(ctx,m,largo=.3,r=.18)=>{dos(m);ctx.legs.forEach((leg,i)=>add(leg,new THREE.CylinderGeometry(r*ctx.K,r*ctx.K+.02,largo,20,1,true,i?-1.5:-1.25,2.75),m,[0,-largo/2-.04,.005],[1.03,1,1.04],[],.02))};
  // Cinturón alrededor del torso, a la altura y, con hebilla.
  const cinto=(ctx,color,y=.72,{hebilla='',alto=.032,m=null}={})=>{const [x]=ctx.onTorso(PI/2,y,1.0),[,,z]=ctx.onTorso(0,y,1);add(ctx.up,ring(1,.06),m||mat(color),[0,y,0],[x,z,alto/.06],TUMBADO,0);if(hebilla)add(ctx.up,cubo(6),hebilla.isMaterial?hebilla:mat(hebilla),[0,y,z+.03],[.058,.045,.025],[],.08)};
  // Cuello subido o redondo.
  const cuello=(ctx,color,{r=.175,t=.05,m=null,y=1.285}={})=>add(ctx.up,ring(r*(ctx.fem?.9:1),t),m||mat(color),[0,y,ctx.fem?-.02:-.01],[1.15,1,1],TUMBADO,O);
  // Pajarita, corbata y pañuelo, pegados al pecho.
  function pajarita(ctx,color,k=1){const [,y,z]=ctx.onTorso(0,1.16,1.02),m=mat(color);for(const s of LADOS)add(ctx.up,cubo(3),m,[s*.085*k,y,z+.03],[.082*k,.06*k,.035],[0,0,s*.18],.07);add(ctx.up,cubo(3),m,[0,y,z+.045],[.034*k,.04*k,.035],[],.09)}
  // Pone algo pegado a la superficie del torso, mirando hacia fuera.
  const pega=(ctx,geo,m,a,y,escala=[],linea=0,fuera=1.03,gira=0)=>add(ctx.up,geo,m,ctx.onTorso(a,y,fuera),escala,[0,a,gira],linea);
  const botones=(ctx,m,puntos,r=.024)=>{for(const [a,y] of puntos)pega(ctx,bola(r),m,a,y,[1,1,.6],.12,1.02)};
  // El material del contorno es el del dibujante, que es uno para todos.
  const TRAZO=()=>add(new THREE.Group(),new THREE.BufferGeometry(),null,[],[],[],.01).children[0].material;
  // Tubo por unos puntos. Su contorno es otro tubo algo más gordo: agrandar el mismo lo sacaría de su sitio.
  const tubo=(padre,puntos,r,m,trazo=0,n=28,cierra=false)=>{const via=new THREE.CatmullRomCurve3(puntos.map(p=>new THREE.Vector3(...p)),cierra),malla=add(padre,new THREE.TubeGeometry(via,n,r,8,cierra),m);if(trazo)add(malla,new THREE.TubeGeometry(via,n,r+trazo,8,cierra),TRAZO());return malla};
  // Junta varias formas en una sola malla: mismo dibujo, menos trabajo para el móvil.
  function junta(formas){
    const g=new THREE.BufferGeometry();let puntos=0,vueltas=0,n=0,k=0;for(const f of formas){const c=f.attributes.position.count;puntos+=c;vueltas+=f.index?f.index.count:c}
    const pos=new Float32Array(puntos*3),nor=new Float32Array(puntos*3),uv=new Float32Array(puntos*2),idx=new (puntos>65535?Uint32Array:Uint16Array)(vueltas);
    for(const f of formas){const {position:p,normal:q,uv:u}=f.attributes;pos.set(p.array,n*3);nor.set(q.array,n*3);uv.set(u.array,n*2);if(f.index)for(const i of f.index.array)idx[k++]=i+n;else for(let i=0;i<p.count;i++)idx[k++]=i+n;n+=p.count;f.dispose()}
    g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setIndex(new THREE.BufferAttribute(idx,1));return g;
  }
  // Lo que envuelve la cabeza (capucha, casco): una cáscara abierta en redondo por la cara y recogida hacia el cuello, con su ribete justo
  // en el borde. medidas = medias medidas; n = lo cuadrada que es; abre = tamaño del hueco; corte = altura desde la que se estrecha.
  function envoltura(head,m,{medidas,n=2.8,abre=.86,corte=-.4,cierra=.8,borde=null,grosor=.055,y=.03,z=-.03}){
    const forma=v=>{const k=(Math.abs(v.x)**n+Math.abs(v.y)**n+Math.abs(v.z)**n)**(-1/n);v.set(v.x*k*medidas[0],v.y*k*medidas[1],v.z*k*medidas[2]);if(v.y<corte){const f=1-(corte-v.y)*cierra;v.x*=f;v.z*=f}return v};
    const g=new THREE.SphereGeometry(1,40,22,0,PI*2,abre,PI-abre).rotateX(PI/2),p=g.attributes.position,v=new THREE.Vector3();for(let i=0;i<p.count;i++){forma(v.fromBufferAttribute(p,i));p.setXYZ(i,v.x,v.y,v.z)}g.computeVertexNormals();
    add(head,g,dos(m),[0,y,z],[],[],.02);
    if(borde)tubo(head,Array.from({length:28},(_,i)=>{const a=i*PI/14;forma(v.set(Math.cos(a)*Math.sin(abre),Math.sin(a)*Math.sin(abre),Math.cos(abre)));return [v.x,v.y+y,v.z+z]}),grosor,borde,.014,64,true);
  }
  const capuchaDe=(head,m,borde,grosor)=>envoltura(head,m,{medidas:[HEAD.a*1.18,HEAD.b*1.2,HEAD.c*1.16],borde,grosor});

  // Al acabar un traje, las piezas que cuelgan del mismo hueso y comparten material se juntan en una malla (y sus contornos en otra): se
  // ve igual y al móvil le cuesta la tercera parte. No se tocan las que ya estaban, el torso (respira) ni los cristales.
  const seña=m=>[m.type,m.color.getHexString(),m.map?.uuid,m.matcap?.uuid,m.side,m.opacity].join();
  function compacta(ctx,antes){
    const {body,upper,up,neck,head,back,legs,feet,arms,torso:pecho}=ctx,huesos=[body,upper,up,neck,head,back,...legs,...feet,...arms.flatMap(a=>[a.arm,a.fore,a.hand])],esHueso=new Set(huesos);
    for(const hueso of huesos){
      const montones=new Map(),fuera=[],mira=(nodo,matriz)=>{for(const n of [...nodo.children]){
        if(esHueso.has(n)||antes.has(n)||n===pecho||n.material?.transparent)continue;
        n.updateMatrix();const m=matriz.clone().multiply(n.matrix);if(nodo===hueso)fuera.push(n);
        if(n.isMesh){const k=seña(n.material)+n.castShadow;if(!montones.has(k))montones.set(k,[n.material,n.castShadow,[]]);montones.get(k)[2].push(new THREE.BufferGeometry().copy(n.geometry).applyMatrix4(m))}
        mira(n,m);
      }};
      mira(hueso,new THREE.Matrix4());
      const cristal=[];for(const n of fuera)n.traverse(x=>{if(x.material?.transparent){x.updateWorldMatrix(true,false);cristal.push(x)}});
      for(const x of cristal)hueso.attach(x);
      for(const n of fuera){hueso.remove(n);n.traverse(x=>x.geometry?.dispose())}
      for(const [material,sombra,formas] of montones.values())add(hueso,junta(formas),material).castShadow=sombra;
    }
  }
  const conCompacta=traje=>{for(const paso of ['draw','drawHat']){const dibuja=traje[paso];if(dibuja)traje[paso]=ctx=>{const antes=new Set();ctx.model.traverse(n=>antes.add(n));dibuja(ctx);compacta(ctx,antes)}}return traje};
  // ---------- Pijama. Un dibujo repetido por todo el traje y zapatillas mullidas.
  const dibujos=(color,n,uno,S=256)=>paint(c=>{c.fillStyle=color;c.fillRect(0,0,S,S);for(let i=0;i<n;i++)for(let j=0;j<n;j++){c.save();c.translate((i+.5)*S/n,(j+(i%2?.25:.75))*S/n);uno(c,S/n,i+j);c.restore()}},S);
  const oveja=(c,k)=>{for(const [x,y,r] of [[-.16,0,.15],[0,-.09,.16],[.16,0,.15],[0,.07,.17]])punto(c,PAPEL,x*k,y*k,r*k);punto(c,'#3b3f4d',.25*k,-.03*k,.095*k);c.fillStyle='#3b3f4d';for(const x of [-.1,.08])c.fillRect(x*k,.18*k,.05*k,.12*k)};
  const luna=(c,k,i)=>{if(i%2){c.fillStyle='#ffe08a';c.beginPath();c.arc(0,0,.24*k,.9,5.4);c.arc(.1*k,-.02*k,.18*k,5,1.3,true);c.fill()}else estrella(c,'#fffdf7',0,0,.17*k)};
  const estrella=(c,color,x,y,r,n=5,dentro=.45)=>{c.fillStyle=color;c.beginPath();for(let i=0;i<n*2;i++){const a=i*PI/n-PI/2,q=i%2?r*dentro:r;c.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}c.closePath();c.fill()};
  const pijama=({color,uno,vivo,boton,pinta})=>({draw(ctx){
    const {up,fem}=ctx,tela=mat(null,dibujos(color,3,uno));
    pantalon(ctx,color,{r:.17,bajo:vivo,m:tela});ctx.body.children.at(-1).material=mat(color);
    torso(ctx,(c,t)=>{const {F,Y,S}=t;fondo(c,t,color);for(let i=0;i<8;i++)for(let j=0;j<3;j++){const x=(i+.5+(j%2)/2)*S/8;if(Math.abs(x-F(0))<26)continue;c.save();c.translate(x,Y(.2+j*.27));uno(c,58,i+j);c.restore()}
      linea(c,vivo,6,[F(.05),Y(.86)],[F(.05),Y(.02)]);linea(c,vivo,7,[0,Y(.035)],[S,Y(.035)]);bolsillo(c,t,F(.52),.72,vivo,58,46)});
    botones(ctx,mat(boton),[[0,1.1],[0,.95],[0,.8],[0,.65]],.028);
    mangas(ctx,color,{m:tela,puno:vivo});
    // Cuello de pijama: dos picos redondos.
    const v=mat(vivo);for(const s of LADOS)add(up,cubo(3),v,[s*.115,1.225,fem?.2:.25],[.12,.035,.075],[.75,s*.35,s*-.5],.06);cuello(ctx,vivo,{t:.042});
    pies(ctx,pinta);
  }});
  // ---------- Peto de huerta: camisa de rayas, peto vaquero y botas de agua.
  const huerta=({camisa,raya,peto,botas,adorno,suela})=>({draw(ctx){
    const {up,legs,fem,K}=ctx,osc=shade(peto,.78);
    pantalon(ctx,peto,{r:.172,arrugas:false});bota(ctx,botas,{suela,vuelta:shade(botas,1.25),alto:.2,r:.168});
    add(legs[1],cubo(5),mat(adorno),[.02,-.2,.148*K],[.06,.055,.02],[0,0,.15],.1);
    torso(ctx,(c,t)=>{const {F,B,Y,S}=t;fondo(c,t,camisa);c.fillStyle=raya;for(let i=0;i<16;i++)c.fillRect(i*32,0,12,t.H);
      for(const s of LADOS){linea(c,peto,30,[F(s*.4),Y(.6)],[F(s*.46),Y(1)]);linea(c,peto,30,[B(s*.1),Y(.5)],[B(s*.5),Y(1)])}
      poli(c,peto,[0,Y(.3)],[F(-.9),Y(.3)],[F(-.56),Y(.42)],[F(-.5),Y(.68)],[F(.5),Y(.68)],[F(.56),Y(.42)],[F(.9),Y(.3)],[S,Y(.3)],[S,Y(0)],[0,Y(0)]);poli(c,peto,[B(-.35),Y(.3)],[B(-.16),Y(.56)],[B(.16),Y(.56)],[B(.35),Y(.3)]);
      linea(c,'#f3c667',3,[F(-.46),Y(.65)],[F(.46),Y(.65)]);bolsillo(c,t,F(0),.52,osc,84,52);linea(c,'#f3c667',3,[F(-.3),Y(.45)],[F(.3),Y(.45)])});
    for(const s of LADOS)pega(ctx,cubo(4),ctx.gold,s*.42,1.07,[.045,.035,.02],.1,1.035);
    mangas(ctx,camisa,{m:mat(null,paint((c,S)=>{c.fillStyle=camisa;c.fillRect(0,0,S,S);c.fillStyle=raya;for(let i=0;i<8;i++)c.fillRect(i*S/8,0,S/20,S)},64)),puno:camisa,larga:false});cuello(ctx,camisa,{t:.045});
    // En el bolsillo, algo del huerto.
    const g=new THREE.Group();g.position.set(...ctx.onTorso(0,fem?.94:.915,1.02));up.add(g);
    if(fem){add(g,cil(.012,.012,.12,8),mat('#3c8a4a'),[0,.02,.02]);for(let i=0;i<10;i++)add(g,bola(.036),mat('#ffc93c'),[Math.cos(i*PI/5)*.07,.11+Math.sin(i*PI/5)*.07,.03],[1,1,.5]);add(g,bola(.052),mat('#6b4226'),[0,.11,.04],[1,1,.6],[],.1)}
    else for(const [x,r] of [[-.055,.2],[.045,-.12]]){add(g,new THREE.ConeGeometry(.045,.16,12),mat('#ff8a2a'),[x,.015,.025],[1,1,.8],[PI,0,r],.09);for(const q of [-.5,0,.5])add(g,capsule(.012,.05),mat('#3fa35a'),[x+q*.05,.125,.025],[],[0,0,-q],.2)}
  }});
  // ---------- Mono de carreras.
  const carreras=({color,dos:otro,claro,dibujo})=>({neck:true,draw(ctx){
    const {fem}=ctx;pantalon(ctx,color,{r:.155,franja:claro});bota(ctx,claro,{suela:TINTA,vuelta:otro,alto:.16,r:.15,puntera:otro});
    torso(ctx,(c,t)=>{const {F,Y,S}=t;fondo(c,t,color);dibujo(c,t);linea(c,TINTA,4,[F(0),Y(1)],[F(0),Y(.12)]);banda(c,t,TINTA,.14,.085);c.fillStyle=claro;c.fillRect(F(-.13),Y(.155),F(.13)-F(-.13),24)});
    mangas(ctx,color,{puno:claro,r:.142});for(const {arm} of ctx.arms){add(arm,ring(.142*ctx.K,.03),mat(claro),[0,-.19,0],[1,1,1],TUMBADO);add(arm,ring(.142*ctx.K,.026),mat(otro),[0,-.25,0],[1,1,1],TUMBADO)}
    guantes(ctx,otro,{puno:claro});cuello(ctx,claro,{t:.062,y:1.275});
    const [x,y,z]=ctx.onTorso(0,1.22,1.02);add(ctx.up,cubo(5),mat(otro),[x,y,z+.035],[.045,.03,.025],[],.1);
  }});
  const cuadros=(c,x,y,n,m,k,a=PAPEL,b=TINTA)=>{for(let i=0;i<n;i++)for(let j=0;j<m;j++){c.fillStyle=(i+j)%2?a:b;c.fillRect(x+i*k,y+j*k,k+.5,k+.5)}};
  const rayo=(c,color,x,y,k)=>poli(c,color,[x+.1*k,y-.5*k],[x-.3*k,y+.08*k],[x-.02*k,y+.08*k],[x-.12*k,y+.5*k],[x+.32*k,y-.1*k],[x+.04*k,y-.1*k]);
  // ---------- Bata de boxeo con cinturón de campeonato.
  const boxeo=({bata,vivo,guante,pantalon:corto,lema})=>({draw(ctx){
    const {fem,up,arms,immersive,K}=ctx,raso=mat(bata),v=mat(vivo);
    add(ctx.body,sphere(),mat(corto),[0,.64,0],fem?[.325,.15,.26]:[.35,.17,.27],[],O);
    for(const leg of ctx.legs){add(leg,capsule(.1*K,.24),ctx.skin,[0,-.36,0],[],[],O);add(leg,capsule(.17*K,.13),mat(corto),[0,-.15,0],[1,1,.95],[],O)}
    bota(ctx,guante,{suela:PAPEL,vuelta:PAPEL,alto:.22,r:.128});pies(ctx,shoe=>{for(const z of [.04,.1,.16])add(shoe,cubo(5),mat(PAPEL),[0,.255-(z-.04)*.3,z],[.07,.013,.016],[.25,0,0])});
    faldon(ctx,raso,{largo:.27,abre:1.0,vuelo:.05,borde:v});
    torso(ctx,(c,t)=>{const {F,B,Y}=t;fondo(c,t,bata);pico(c,t,PAPEL,.4,.42);linea(c,vivo,26,[F(-.42),Y(1)],[F(0),Y(.38)],[F(0),Y(0)]);linea(c,vivo,26,[F(.42),Y(1)],[F(0),Y(.38)]);
      c.textAlign='center';c.fillStyle=vivo;c.font='900 40px system-ui';lema.forEach((l,i)=>c.fillText(l,B(0),Y(.66-i*.22)))},'ancho');
    mangas(ctx,bata,{m:raso,puno:vivo,r:.155,anchoPuno:1.1});
    cuello(ctx,vivo,{t:.07,y:1.275});
    // Cinturón: correa, placa central y dos laterales.
    cinto(ctx,'#3a2a22',.73,{alto:.06});const oro=metal('#f6f6f6','or'),z=ctx.onTorso(0,.73,1)[2];
    add(up,cil(.125,.125,.035,24),oro,[0,.73,z+.045],[1.15,1,1],TUMBADO,.05);add(up,cil(.075,.075,.03,20),mat(guante),[0,.73,z+.062],[1.15,1,1],TUMBADO);pegaEstrella(up,oro,[0,.73,z+.082],.055);
    for(const s of LADOS)pega(ctx,cubo(5),oro,s*.62,.73,[.05,.05,.02],.08,1.07);
    // Guantes de boxeo: bola y pulgar.
    if(!immersive)for(const {fore,hand,side} of arms){const g=mat(guante);add(fore,cil(.105*K,.115*K,.07),mat(PAPEL),[0,-.165,0],[],[],O);add(hand,sphere(1,20,14),g,[side*.005,-.105,.01],[.145,.155,.165],[],.045);add(hand,capsule(.052,.06),g,[side*-.06,-.08,.145],[],[-.55,0,side*.2],.08)}
    else for(const {fore,hand} of arms){const g=mat(guante);tinta(hand,g);add(fore,cil(.1*K,.1*K,.07),mat(PAPEL),[0,-.165,0],[],[],O)}
  }});
  const estrella3=(n=5,k=.45,grueso=.3)=>{const f=new THREE.Shape();for(let i=0;i<n*2;i++){const a=i*PI/n+PI/2,q=i%2?k:1;f[i?'lineTo':'moveTo'](Math.cos(a)*q,Math.sin(a)*q)}f.closePath();return new THREE.ExtrudeGeometry(f,{depth:grueso,bevelEnabled:false})};
  const pegaEstrella=(g,m,p,r,n=5)=>add(g,estrella3(n),m,p,[r,r,r]);
  // ---------- Armadura de gala: placas pulidas, capa y emblema.
  const armadura=({acero,tipo='cr',ribete,capa,tela,rosa})=>({neck:true,draw(ctx){
    const {fem,K,up,back,arms,legs,body}=ctx,a=metal(acero,tipo),r=metal(ribete,'or'),t=mat(tela);
    pantalon(ctx,tela,{r:.15,m:t});
    legs.forEach((leg,i)=>{add(leg,capsule(.165*K,.05),a,[0,-.13,.005],[1,1,1],[],O);add(leg,cil(.15*K,.158*K,.2),a,[0,-.43,0],[1,1,1],[],O);add(leg,ring(.156*K,.022),r,[0,-.33,0],[1,1,1],TUMBADO);add(leg,sphere(.09,14,10),a,[0,-.285,.105*K],[1,1,.75],[],.06);add(leg,bola(.03),r,[0,-.285,.18*K],[1,1,.6])});
    pies(ctx,shoe=>{add(shoe,box(),a,[0,.13,.02],[.16,.11,.265],[],O);for(const [z,y] of [[.06,.2],[.15,.165]])add(shoe,cubo(),a,[0,y,z],[.145,.05,.075],[.3,0,0],.05);add(shoe,cubo(),mat(shade(acero,.4)),[0,.03,.02],[.165,.03,.27])});
    // Peto, gola y faldar de tres láminas.
    torso(ctx,a);for(const [y,q] of fem?[[.76,.36],[.68,.385],[.6,.4]]:[[.76,.43],[.68,.445],[.6,.45]])add(y<.7?body:up,cil(q*.9,q,.095,32,true),dos(metal(acero,tipo)),[0,y,0],ctx.tscale,[],.02);
    add(up,ring(1,.05),r,[0,.815,0],[fem?.325:.428,fem?.25:.325,.4],TUMBADO);
    cuello(ctx,'',{m:a,t:.06,y:1.27});add(up,ring(.185*(fem?.9:1),.018),r,[0,1.32,fem?-.02:-.01],[1.2,1.05,1],TUMBADO);
    for(const {arm,fore,side} of arms){
      // Hombreras de tres láminas y brazales.
      add(arm,sphere(1,22,14),a,[side*.02,.01,0],[.215*K,.165*K,.215*K],[],.045);add(arm,ring(.205*K,.02),r,[side*.02,-.03,0],[1,1,1],TUMBADO);add(arm,cil(.165*K,.18*K,.09,24),a,[0,-.12,0],[],[],O);
      add(arm,capsule(.12*K,.1),t,[0,-.2,0],[],[],O);add(fore,sphere(.125*K,14,10),a,[0,.0,0],[],[],.05);add(fore,cil(.115*K,.135*K,.13),a,[0,-.1,0],[],[],O);add(fore,ring(.13*K,.018),r,[0,-.155,0],[1,1,1],TUMBADO);
    }
    guantes(ctx,'',{m:a,grande:.92});
    // Emblema en el pecho.
    const [,y,z]=ctx.onTorso(0,1.03,1),g=new THREE.Group();g.position.set(0,y,z-.004);up.add(g);
    if(rosa){const p=mat('#c22f4d'),q=mat('#e2566f');for(let i=0;i<5;i++)add(g,bola(.052),p,[Math.cos(i*PI*.4+.3)*.058,Math.sin(i*PI*.4+.3)*.058,.03],[1,1,.6],[],.09);add(g,bola(.045),q,[0,0,.055],[1,1,.7],[],.08);for(const s of LADOS)add(g,bola(.05),r,[s*.125,-.045,.012],[1.3,.6,.4],[0,0,s*-.5],.08)}
    else{add(g,cil(.075,.075,.04,20),r,[0,0,.02],[],TUMBADO,.05);for(let i=0;i<8;i++)add(g,new THREE.ConeGeometry(.03,.075,6),r,[Math.sin(i*PI/4)*.115,Math.cos(i*PI/4)*.115,.02],[],[0,0,-i*PI/4],.1)}
    // Capa: cae de los hombros y se abre hacia abajo.
    const paño=dos(mat(capa)),forma=new THREE.CylinderGeometry(fem?.36:.42,fem?.5:.58,.86,28,6,true,PI*.62,PI*.76),pos=forma.attributes.position;
    for(let i=0;i<pos.count;i++){const v=.5-pos.getY(i)/.86,an=Math.atan2(pos.getX(i),pos.getZ(i));pos.setX(i,pos.getX(i)*(1+Math.cos(an*14)*.05*v));pos.setZ(i,pos.getZ(i)*(1+Math.cos(an*14)*.08*v))}forma.computeVertexNormals();
    add(back,forma,paño,[0,.8,-.02],[1,1,.82],[],.018);for(const s of LADOS)add(back,sphere(.055,14,10),r,[s*(fem?.24:.29),1.24,fem?.13:.18],[1,1,.6],[],.07);
  }});
  // ---------- Cocina: chaquetilla cruzada, delantal y gorro alto.
  const cocina=({pantalon:p,chaqueta,vivo,mandil,bolsa,gorro})=>({hat:'cubre',neck:true,draw(ctx){
    const {fem,up}=ctx,del=mat(mandil);
    pantalon(ctx,TINTA,{r:.165,m:mat(null,p())});ctx.body.children.at(-1).material=mat(chaqueta);zapato(ctx,fem?'#ff8fb0':'#2b2f3a',fem?PAPEL:'#14171d');delantal(ctx,del,fem?.22:.17,.185);
    torso(ctx,(c,t)=>{const {F,Y,S}=t;fondo(c,t,chaqueta);linea(c,TINTA+'99',4,[F(.5),Y(1)],[F(.44),Y(.3)]);linea(c,vivo,7,[F(-.42),Y(1)],[F(0),Y(.8)],[F(.42),Y(1)]);
      for(const s of LADOS)for(let i=0;i<3;i++){punto(c,TINTA,F(s*.27),Y(.78-i*.15),10);punto(c,vivo,F(s*.27),Y(.78-i*.15),7.5)}
      banda(c,t,mandil,.33,.34);banda(c,t,shade(mandil,.72),.35,.05);bolsa(c,t)});
    mangas(ctx,chaqueta,{puno:vivo});
    // Pañuelo al cuello con su nudo.
    cuello(ctx,vivo,{t:.055,y:1.27});const [,y,z]=ctx.onTorso(0,1.17,1.02);add(up,cubo(3),mat(vivo),[0,y+.02,z+.04],[.045,.04,.04],[],.09);for(const s of LADOS)add(up,cubo(3),mat(vivo),[s*.05,y-.045,z+.03],[.035,.06,.018],[0,0,s*.5],.09);
  },drawHat:gorro});
  // ---------- Enfermería: pijama de trabajo con fonendo, reloj de solapa y tarjeta.
  const fonendo=(ctx,goma)=>{
    const {up}=ctx,m=mat(goma),cr=metal('#e8edf3'),P=(a,y,q=1.06)=>ctx.onTorso(a,y,q);
    tubo(up,[P(.42,.96),P(.46,1.08),[.2,1.22,ctx.fem?.17:.22],[.2,1.29,-.02],[0,1.3,-.2],[-.2,1.29,-.02],[-.2,1.22,ctx.fem?.17:.22],P(-.46,1.1),P(-.42,1.02)],.026,m,.009,46);
    pega(ctx,cil(.069,.064,.035,20).rotateX(PI/2),cr,.42,.93,[],.09,1.07);pega(ctx,cil(.045,.045,.04,16).rotateX(PI/2),m,.42,.93,[],0,1.08);
    for(const d of [-.13,.07]){const [x,y,z]=P(-.42+d,.9);tubo(up,[P(-.42,1.02),P(-.42+d*.8,.97),[x,y,z]],.013,cr,.007,10);add(up,bola(.024),m,[x,y-.01,z],[],[],.15)}
  };
  const enfermeria=({color,vivo,pinta,goma,zueco,debajo})=>({neck:true,draw(ctx){
    const {fem}=ctx;pantalon(ctx,color,{r:fem?.155:.17,bajo:fem?vivo:shade(color,.85)});zapato(ctx,zueco,PAPEL);pies(ctx,shoe=>{for(const x of [-.06,0,.06])add(shoe,bola(.014),flat(TINTA),[x,.22,.17])});
    torso(ctx,(c,t)=>{const {F,Y,S}=t;fondo(c,t,color);pinta(c,t);
      if(fem){poli(c,debajo,[F(-.4),Y(1)],[F(.4),Y(1)],[F(.05),Y(.68)]);linea(c,vivo,12,[F(-.42),Y(1)],[F(.12),Y(.62)],[F(.55),Y(.3)]);linea(c,vivo,12,[F(.42),Y(1)],[F(.04),Y(.68)])}
      else{pico(c,t,debajo,.42,.66);linea(c,vivo,12,[F(-.43),Y(1)],[F(0),Y(.66)],[F(.43),Y(1)])}
      for(const s of LADOS)bolsillo(c,t,F(s*.5),.27,shade(color,.88),70,44);linea(c,vivo,6,[0,Y(.03)],[S,Y(.03)])});
    mangas(ctx,color,{larga:false,puno:vivo,r:.15});fonendo(ctx,goma);
    // Identificación debajo del fonendo.
    pega(ctx,cubo(6),mat(PAPEL),-.5,.772,[.085,.056,.012],.09,1.055);pega(ctx,bola(.016),flat(ctx.skinHex),-.59,.78,[1.45,1.45,.5],0,1.12);pega(ctx,cubo(6),flat('#215384'),-.416,.78,[.029,.012,.004],0,1.12);
  }});
  // ---------- Impermeable con capucha y botas de agua.
  const lluvia=({color,vivo,bota:b,pinta,cierre,visera})=>({hat:'capucha',hood:color,draw(ctx){
    const {fem,up,look}=ctx,m=mat(color),v=mat(vivo);
    pantalon(ctx,'#3a4a66',{r:.15});bota(ctx,b,{suela:shade(b,.6),vuelta:PAPEL,alto:.22,r:.165});faldon(ctx,m,{largo:.25,abre:.3,vuelo:fem?.075:.05,borde:v});
    torso(ctx,(c,t)=>{const {F,Y}=t;fondo(c,t,color);pinta(c,t);linea(c,shade(color,.7),5,[F(.12),Y(1)],[F(.12),Y(0)]);for(const s of LADOS){c.save();bolsillo(c,t,F(s*.58),.3,shade(color,.88),74,46);c.restore();linea(c,vivo,6,[F(s*.58)-37,Y(.27)],[F(s*.58)+37,Y(.27)])}},'ancho');
    for(const y of [1.12,.97,.82,.67])cierre(ctx,y,v);
    mangas(ctx,color,{puno:vivo,r:.155,anchoPuno:1.1});cuello(ctx,color,{t:.075,y:1.27});
    // Con otro gorro puesto, la capucha cuelga a la espalda.
    if(look.hat&&look.hat!=='capucha')add(up,sphere(1,20,14),m,[0,1.2,fem?-.2:-.25],[.26,.13,.13],[-.4,0,0],O);
  },drawHat({head}){const m=mat(color);capuchaDe(head,m,mat(vivo));visera?.(head,m)}});
  // ---------- Judogi: tejido de arroz, cinturón con nudo y descalzo.
  const judogi=({color,cinta,puntas,dibujo})=>({draw(ctx){
    const {up,fem}=ctx,m=mat(color),k=mat(cinta);
    pantalon(ctx,color,{r:.175});faldon(ctx,m,{largo:.14,abre:.35,vuelo:.03,r:.195});
    pies(ctx,shoe=>{add(shoe,cubo(3),ctx.skin,[0,.11,-.01],[.115,.1,.2],[],O);for(let i=0;i<5;i++)add(shoe,bola(i===2?.036:.034),ctx.skin,[(i-2)*.046,.055,.185-Math.abs(i-2)*.012],[1,.95,1.2],[],.08)});ctx.legs.forEach(leg=>add(leg,capsule(.092*ctx.K,.1),ctx.skin,[0,-.45,0],[],[],O));
    torso(ctx,(c,t)=>{const {F,B,Y,S,H}=t;fondo(c,t,color);c.fillStyle=shade(color,.9);for(let i=0;i<48;i++)for(let j=0;j<16;j++)c.fillRect(i*S/48+(j%2)*5,j*H/16,4,3);
      pico(c,t,fem?PAPEL:ctx.skinHex,.34,.55);const l=shade(color,.93);linea(c,TINTA+'88',36,[F(.44),Y(1)],[F(-.1),Y(.4)],[F(-.3),Y(.1)]);linea(c,l,31,[F(.44),Y(1)],[F(-.1),Y(.4)],[F(-.3),Y(.1)]);linea(c,TINTA+'88',36,[F(-.44),Y(1)],[F(.1),Y(.4)],[F(.3),Y(.05)]);linea(c,l,31,[F(-.44),Y(1)],[F(.1),Y(.4)],[F(.3),Y(.05)]);dibujo(c,t)});
    cuello(ctx,color,{t:.05});cinto(ctx,cinta,.74,{alto:.045});
    const z=ctx.onTorso(0,.74,1)[2];add(up,cubo(3),k,[0,.74,z+.045],[.06,.05,.04],[],.07);for(const s of LADOS){add(up,cubo(5),k,[s*.085,.62,z+.045],[.03,.115,.017],[-.06,0,s*.4],.08);add(up,cubo(5),mat(puntas),[s*.123,.532,z+.052],[.031,.02,.019],[-.06,0,s*.4],.08)}
    mangas(ctx,color,{r:.155,anchoPuno:1.15});
  }});
  // ---------- Laboratorio: bata larga abierta, guantes y probetas en el bolsillo.
  const laboratorio=({debajo,pantalon:p,guante,zapatos:zc,liquido,vivo,extra,manchas})=>({neck:true,draw(ctx){
    const {fem,up}=ctx,blanco=mat('#f7f8f6'),g=mat(guante);
    pantalon(ctx,p,{r:.15});zapato(ctx,zc,PAPEL,{cordon:PAPEL});faldon(ctx,blanco,{largo:.34,abre:.75,vuelo:.05,borde:mat(vivo)});
    torso(ctx,(c,t)=>{const {F,B,Y,S}=t;fondo(c,t,'#f7f8f6');poli(c,debajo,[F(-.42),Y(1)],[F(.42),Y(1)],[F(.24),Y(.4)],[F(.3),Y(0)],[F(-.3),Y(0)],[F(-.24),Y(.4)]);for(const s of LADOS)linea(c,TINTA+'aa',3,[F(s*.24),Y(.4)],[F(s*.3),Y(0)]);
      extra(c,t);solapa(c,t,'#ffffff',{ancho:.5,vuelo:.62,hasta:.36,alto:.66});poli(c,debajo,[F(-.26),Y(1)],[F(.26),Y(1)],[F(.18),Y(.42)],[F(-.18),Y(.42)]);extra(c,t);
      bolsillo(c,t,F(.66),.62,'#e7ebea',56,40);bolsillo(c,t,F(-.68),.27,'#e7ebea',66,46);bolsillo(c,t,F(.68),.27,'#e7ebea',66,46);linea(c,vivo,8,[B(-.4),Y(.35)],[B(.4),Y(.35)]);for(const [s,v,r,q] of manchas)punto(c,q,F(s),Y(v),r)});
    mangas(ctx,'',{m:blanco,r:.15,puno:vivo});guantes(ctx,'',{m:g,grande:.92});
    // Probetas (o un matraz) que asoman del bolsillo, con líquido que brilla.
    const caja=new THREE.Group(),[x,y,z]=ctx.onTorso(.62,1.06,1.05);caja.position.set(x,y,z);caja.rotation.y=.62;up.add(caja);
    if(fem){const v=mat('#e6f3f5');add(caja,lathe([[0,-.07],[.075,-.07],[.08,-.05],[.03,.05],[.026,.1],[.034,.11],[0,.11]],20),v,[0,-.02,.03],[1,1,.8],[],.08);add(caja,lathe([[0,-.072],[.078,-.072],[.083,-.05],[.05,.005],[0,.005]],20),flat(liquido[0]),[0,-.022,.031],[1.03,1,.86]);for(const [a,b,r] of [[-.02,.16,.02],[.025,.2,.014]])add(caja,bola(r),flat(liquido[0]),[a,b-.02,.03],[],[],.15)}
    else liquido.forEach((q,i)=>{const t=(i-1)*.052;add(caja,capsule(.021,.1),mat('#e6f3f5'),[t,.02,.015],[],[0,0,-t*2],.14);add(caja,capsule(.0215,.045),flat(q),[t*.95,-.008,.017],[1.03,1,1.05],[0,0,-t*2])});
  }});
  // ---------- Bomberos: chaquetón con bandas que brillan y casco de ala larga.
  const bomberos=({color,cinta,luz,casco,escudo,botas})=>({hat:'cubre',draw(ctx){
    const {fem,up,legs,arms,K}=ctx,b=(c,t,v,q=.13)=>{banda(c,t,cinta,v,q);banda(c,t,luz,v-q*.3,q*.4)},tira=mat(null,stripes([cinta,luz,cinta]));
    pantalon(ctx,color,{r:.178});for(const leg of legs)add(leg,cil(.183*K,.183*K,.075,24),tira,[0,-.27,0],[1,1,.97]);bota(ctx,botas,{suela:'#1b1f27',puntera:'#ffc93c',alto:.17,r:.165});
    torso(ctx,(c,t)=>{const {F,B,Y}=t;fondo(c,t,color);b(c,t,.66);b(c,t,.2);linea(c,shade(color,.55),20,[F(0),Y(1)],[F(0),Y(0)]);bolsillo(c,t,F(.55),.46,shade(color,.85),66,40);c.textAlign='center';c.fillStyle=cinta;c.font='900 34px system-ui';if(!fem)c.fillText(tTrajes('BOMBEROS'),B(0),Y(.38))},'ancho');
    // Cierres de gancho y emisora.
    for(const y of [1.03,.88,.72]){pega(ctx,cubo(6),metal('#e8edf3'),0,y,[.05,.02,.016],.12,1.03)}
    pega(ctx,cubo(5),mat('#23262f'),-.62,1.02,[.045,.07,.025],.08,1.05);const [x,y,z]=ctx.onTorso(-.66,1.13,1.06);add(up,capsule(.01,.09),mat('#23262f'),[x,y,z],[],[],.5);pega(ctx,bola(.014),flat('#ff5a36'),-.6,1.055,[],0,1.12);
    mangas(ctx,color,{r:.155,puno:shade(color,.7)});for(const {arm} of arms)add(arm,cil(.16*K,.16*K,.07,24),tira,[0,-.2,0]);guantes(ctx,'#c98a3d',{puno:'#7a4f22'});cuello(ctx,shade(color,.8),{t:.075,y:1.27});
  },drawHat({head,gold}){
    const m=mat(casco),o=mat(shade(casco,.8)),g=new THREE.Group();g.rotation.x=-.1;g.scale.z=1.115;g.position.y=.045;head.add(g);
    add(g,shell(2.7,0,PI*2,0,PI*.5),m,[0,.2,-.01],[.7,.6,.68],[],.025);add(g,cil(.8,.86,.055,40),m,[0,.2,-.06],[1,1,1.08],[],.025);add(g,ring(.7,.035),mat(cinta),[0,.255,-.01],[1.01,.98,1],TUMBADO);
    for(const a of [0,PI/2])add(g,new THREE.TorusGeometry(.6,.045,8,30,PI),o,[0,.2,-.01],a?[1.13,1.02,1]:[1.16,1.02,1],[0,a,0],.02);
    add(g,cubo(4),mat(escudo),[0,.52,.6],[.15,.17,.05],[-.32,0,0],.06);const ll=lathe([[0,-.09],[.05,-.075],[.062,-.03],[.035,.04],[0,.1]],14);add(g,ll,flat('#ff7a2a'),[0,.51,.66],[1,1,.35],[-.32,0,0]);add(g,ll,flat('#ffe08a'),[0,.49,.675],[.5,.55,.35],[-.32,0,0]);
  }});
  // ---------- Apicultura: mono claro, sombrero de ala con velo y abejas de paseo.
  const abeja=(ctx,g,p,r=0,k=1)=>{const a=new THREE.Group();a.position.set(...p);a.rotation.set(0,0,r);a.scale.setScalar(k);g.add(a);add(a,sphere(.055,14,10),ctx.rayas||=mat(null,stripes(['#ffc93c','#ffc93c','#2b2622','#ffc93c','#2b2622','#ffc93c','#2b2622'])),[],[1,1.35,.9],[],.1);for(const s of LADOS){add(a,bola(.045),mat('#f3fbff'),[s*.06,.03,.02],[1.1,.65,.3],[0,0,s*.5],.12);add(a,bola(.011),flat(TINTA),[s*.02,.065,.036])}};
  const apicultura=({color,vivo,guante,botas,pinta,ala,cinta,flor})=>({hat:'capucha',draw(ctx){
    const {up,fem}=ctx;pantalon(ctx,color,{r:.175,bajo:vivo});bota(ctx,botas,{suela:shade(botas,.6),alto:.13,r:.15});
    torso(ctx,(c,t)=>{const {F,Y}=t;fondo(c,t,color);pinta(c,t);linea(c,'#b9843a',6,[F(0),Y(1)],[F(0),Y(.02)]);for(const s of LADOS)bolsillo(c,t,F(s*.5),.68,shade(color,.92),66,44);banda(c,t,vivo,.2,.09)},'ancho');
    mangas(ctx,color,{r:.152,puno:vivo,anchoPuno:1.1});guantes(ctx,guante,{puno:guante});cuello(ctx,vivo,{t:.07,y:1.27});
    const [x,y,z]=ctx.onTorso(-.5,.8,1.08);abeja(ctx,up,[x,y,z],.6,1.1);const [q,w,e]=ctx.onTorso(PI-.5,.95,1.08);abeja(ctx,up,[q,w,e-.01],-.4,1.1);
    // Tarro de miel en la cadera.
    const [a,b,d]=ctx.onTorso(.78,.72,1.14);add(up,cil(.065,.06,.11,18),mat('#f0a01e'),[a,b,d],[],[],.07);add(up,cil(.07,.07,.03,18),mat(PAPEL),[a,b+.065,d],[],[],.07);
  },drawHat(ctx){
    const {head}=ctx,paja=mat(ala),g=new THREE.Group();g.rotation.x=-.05;head.add(g);add(g,lathe([[0,.66],[.3,.66],[.5,.6],[.6,.45],[.64,.3],[.8,.26],[.98,.27],[1,.245],[.97,.225],[.7,.22],[0,.22]].reverse(),40),paja,[0,.04,0],[1.02,1.1,.98],[],.02);add(g,cil(.635,.665,.1,36,true),mat(cinta),[0,.4,0],[1.03,1,1]);
    // Velo de rejilla: se ve la cara a través. La malla va pintada con huecos de verdad.
    const malla=paint((c,S)=>{c.clearRect(0,0,S,S);c.strokeStyle='#2b2f3acc';c.lineWidth=2;for(let i=0;i<=32;i++){c.beginPath();c.moveTo(i*S/32,0);c.lineTo(i*S/32,S);c.stroke()}for(let i=0;i<=12;i++){c.beginPath();c.moveTo(0,i*S/12);c.lineTo(S,i*S/12);c.stroke()}},256);
    const v=add(g,lathe([[.86,.26],[.88,0],[.84,-.35],[.62,-.6],[.5,-.66]].reverse(),36),dos(new THREE.MeshBasicMaterial({map:malla,transparent:true,opacity:.34,depthWrite:false})));v.castShadow=false;
    add(g,ring(.86,.022),mat(cinta),[0,.255,0],[1,1,1],TUMBADO);add(g,ring(.52,.04),mat(cinta),[0,-.65,0],[1,1,1],TUMBADO,.03);
    if(flor)for(const [x,y,z,q] of [[-.5,.44,.47,'#ff7fa6'],[-.34,.4,.585,'#ffffff'],[-.63,.4,.32,'#b58cf0']]){for(let i=0;i<5;i++)add(g,bola(.045),mat(q),[x+Math.cos(i*1.257)*.055,y+Math.sin(i*1.257)*.055,z],[],[],.1);add(g,bola(.035),mat('#ffc93c'),[x*1.04,y,z*1.07])}
    abeja(ctx,g,[.42,.68,.45],-.5,1.5);
  }});
  // ---------- Esmoquin y traje de gala.
  const pliegues=(c,{F,Y},s0=-.28,s1=.28)=>{for(let i=0;i<=6;i++)linea(c,'#d9dce4',2.5,[F(s0+(s1-s0)*i/6),Y(1)],[F(s0+(s1-s0)*i/6),Y(.2)])};
  const palazo=(ctx,color,raya='')=>{const m=mat(color);add(ctx.body,sphere(),m,[0,.64,0],[.325,.15,.26],[],O);ctx.legs.forEach((leg,i)=>{add(leg,lathe([[0,-.56],[.19,-.56],[.2,-.54],[.165,-.3],[.15,-.05],[.13,.04],[0,.06]],28),m,[],[.96,1,1],[],O);if(raya)add(leg,cubo(5),mat(raya),[(i?1:-1)*.168,-.3,0],[.012,.22,.03],[0,0,(i?1:-1)*.1])});return m};
  // ---------- Disfraz mullido: buzo de felpa con barriga, cola y capucha con cara.
  const mullido=({color,barriga,pata,mejilla,cola,capuz})=>({hat:'capucha',hood:color,draw(ctx){
    const {up,back,arms,K,immersive,look,fem}=ctx,m=mat(color),p=mat(pata);
    pantalon(ctx,'',{r:.19,m});pies(ctx,shoe=>{add(shoe,cubo(3),p,[0,.125,.01],[.19,.125,.26],[],O);for(const x of LADOS)add(shoe,capsule(.012,.05),flat(TINTA),[x*.055,.15,.262],[],[.5,0,0])});
    torso(ctx,(c,t)=>{const {F,Y}=t;fondo(c,t,color);c.fillStyle=barriga;c.beginPath();c.ellipse(F(0),Y(.36),84,82,0,0,7);c.fill();c.strokeStyle=shade(color,.75);c.lineWidth=3;c.setLineDash([9,7]);c.stroke();c.setLineDash([]);linea(c,shade(barriga,.7),4,[F(0),Y(.9)],[F(0),Y(.12)])},'ancho');
    pega(ctx,cubo(4),mat('#ffd75e'),0,1.03,[.02,.035,.014],.15,1.04);
    mangas(ctx,'',{m,r:.16});for(const {fore,hand,side} of arms){add(fore,ring(.115*K,.04),p,[0,-.14,0],[1,1,1],TUMBADO,O);if(immersive)tinta(hand,p);else{for(const pieza of hand.children)pieza.visible=false;add(hand,sphere(1,16,12),p,[0,-.085,.005],[.1,.12,.12],[],.05);for(const z of [-.045,0,.045])add(hand,bola(.02),mat(mejilla),[side*-.09,-.12,z],[.5,1,1])}}
    cuello(ctx,'',{m,t:.08,y:1.26});cola(back,m,p,fem);
    if(look.hat&&look.hat!=='capucha')add(up,sphere(1,20,14),m,[0,1.2,fem?-.2:-.25],[.27,.14,.14],[-.4,0,0],O);
  },drawHat({head}){const m=mat(color);capuchaDe(head,m,mat(barriga),.07);capuz(head,m)}});
  // ---------- Traje espacial: mullido, con anillas, panel, mochila y casco de cristal.
  const espacio=({color,vivo,goma,visor,insignia,luces})=>({neck:true,hat:'capucha',draw(ctx){
    const {up,back,legs,arms,K,fem}=ctx,m=mat(color),v=mat(vivo),g=mat(goma),cr=metal('#dfe6ee');
    pantalon(ctx,'',{r:.185,m});for(const leg of legs)for(const y of [-.24,-.31])add(leg,ring(.18*K,.034),g,[0,y,0],[1,1,1],TUMBADO,O);bota(ctx,color,{suela:goma,vuelta:vivo,alto:.12,r:.175,puntera:goma,ancho:1.05});
    torso(ctx,(c,t)=>{const {F,B,Y,S}=t;fondo(c,t,color);banda(c,t,vivo,.14,.07);for(const s of LADOS){linea(c,shade(color,.8),4,[F(s*.75),Y(1)],[F(s*.7),Y(0)]);linea(c,vivo,12,[F(s*.55),Y(1)],[F(s*.52),Y(.72)])}},'ancho');
    // Panel del pecho: pantalla, mandos y tubos.
    const [,y,z]=ctx.onTorso(0,.9,1),p=new THREE.Group();p.position.set(0,y,z);up.add(p);add(p,cubo(6),mat('#cfd6de'),[0,0,.02],[.155,.105,.045],[],.05);add(p,cubo(8),flat('#17324a'),[-.055,.025,.06],[.07,.045,.01]);tubo(p,[[-.11,.02,.073],[-.08,.025,.073],[-.065,.055,.073],[-.045,.0,.073],[-.03,.025,.073],[0,.025,.073]],.006,flat('#5ff0c0'),0,16);luces.forEach((q,i)=>add(p,bola(.019),flat(q),[.05+(i%2)*.05,.045-Math.floor(i/2)*.05,.066],[],[],.2));add(p,cubo(5),v,[0,-.065,.062],[.11,.015,.012]);
    for(const s of LADOS)tubo(up,[[s*.13,y+.02,z+.03],[s*.22,y+.05,z+.03],ctx.onTorso(s*.75,1.12,1.06)],.02,g,.008,12);
    pega(ctx,cil(.052,.052,.014,20).rotateX(PI/2),mat(insignia),-.52,1.11,[],.08,1.03);
    mangas(ctx,'',{m,r:.162});for(const {arm,fore} of arms){add(arm,ring(.158*K,.032),g,[0,-.22,0],[1,1,1],TUMBADO,O);add(fore,ring(.145*K,.03),v,[0,-.1,0],[1,1,1],TUMBADO,O)}guantes(ctx,goma,{puno:'',m:g,grande:1.05});
    add(up,ring(.27,.06),cr,[0,1.25,fem?-.02:0],[1.1,1,1],TUMBADO,.03);
    // Mochila de aire.
    add(back,cubo(5),m,[0,.97,fem?-.36:-.43],[.27,.29,.13],[],O);for(const s of LADOS){add(back,capsule(.05,.3),cr,[s*.15,.98,fem?-.51:-.58],[],[],.06);add(back,bola(.03),flat(luces[0]),[s*.15,1.23,fem?-.47:-.54])}add(back,cubo(5),v,[0,.77,fem?-.5:-.57],[.12,.03,.02]);
  },drawHat({head}){
    // Carcasa por detrás, aro y burbuja por delante, con su reflejo.
    const m=mat(color),v=mat(vivo);envoltura(head,m,{medidas:[.93,.87,.89],n:2.1,abre:.82,corte:-.5,cierra:.6,borde:v,grosor:.055,y:.04,z:-.02});
    const b=add(head,sphere(1,36,24),flat(visor,.1),[0,.04,-.02],[.9,.84,.86]);b.castShadow=false;b.material.depthWrite=false;
    const q=flat('#ffffff',.75);q.depthWrite=false;add(head,new THREE.TorusGeometry(.5,.028,8,20,.7),q,[0,.04,.68],[1,.95,1],[0,0,2.0]).castShadow=false;add(head,bola(.032),q,[-.485,.16,.68]).castShadow=false;
    for(const s of LADOS){add(head,cil(.17,.19,.09,22),mat(goma),[s*.93,.02,-.05],[],[0,0,PI/2],.05);add(head,cil(.09,.09,.05,18),v,[s*.985,.02,-.05],[],[0,0,PI/2],.05)}
    add(head,capsule(.018,.2),mat(goma),[.93,.27,-.05],[],[],.3);add(head,bola(.045),flat(luces[0]),[.93,.41,-.05],[],[],.12);
  }});
  // ---------- Buzo clásico: lona, peto de cobre con tuercas y escafandra.
  const vuelta=(n,f)=>Array.from({length:n},(_,i)=>f(i*PI*2/n,i));
  const buzo=({lona,cobre,goma,luna,adorno})=>({neck:true,hat:'capucha',draw(ctx){
    const {up,legs,arms,K,fem}=ctx,m=mat(lona),cu=cobreDe(cobre),la=metal('#f6f6f6','or'),g=mat(goma);
    pantalon(ctx,'',{r:.182,m,arrugas:true});legs.forEach(leg=>add(leg,ring(.185*K,.028),g,[0,-.25,0],[1,1,1],TUMBADO,O));
    pies(ctx,shoe=>{add(shoe,box(),g,[0,.15,.01],[.175,.12,.26],[],O);add(shoe,box(),mat('#4a4f58'),[0,.055,.02],[.195,.055,.3],[],O);add(shoe,cubo(),la,[0,.135,.2],[.183,.1,.115],[],O);add(shoe,cubo(5),mat(shade(goma,.6)),[0,.2,-.02],[.185,.022,.05])});
    torso(ctx,(c,t)=>{const {F,Y,S}=t;fondo(c,t,lona);for(const s of LADOS)linea(c,shade(lona,.75),4,[F(s*.7),Y(1)],[F(s*.62),Y(0)]);banda(c,t,goma,.16,.1);c.fillStyle=shade(lona,.82);for(let i=0;i<S;i+=14)c.fillRect(i,Y(.4),8,2.5)},'ancho');
    // Peto de cobre con tuercas, plomo y cuerda.
    const R=fem?.4:.45;add(up,lathe(fem?[[.4,0],[.39,.05],[.33,.13],[.24,.18],[.2,.2]]:[[.45,0],[.44,.05],[.38,.13],[.28,.18],[.23,.2]],36),dos(cu),[0,1.08,0],[1.02,1,.86],[],.02);
    add(up,ring(R,.03),la,[0,1.085,0],[1.02,.86,1],TUMBADO,.02);add(up,junta(vuelta(10,a=>new THREE.CylinderGeometry(.026,.026,.04,6).translate(Math.sin(a)*R*.97,1.135,Math.cos(a)*R*.82))),la);
    pega(ctx,cubo(5),mat('#5d6470'),0,.9,[.1,.085,.045],.07,1.05);const z=ctx.onTorso(0,.9,1.05)[2];add(up,heart(),la,[0,.915,z+.05],[.62,.62,1]);
    const [x,y,w]=ctx.onTorso(PI*.42,.76,1.1);for(let i=0;i<3;i++)add(up,ring(.075,.02),mat('#d9b98a'),[x+i*.012,y-.02,w+(i-1)*.035],[1,1.15,1],[0,PI/2-.2,0],.05);
    mangas(ctx,'',{m,r:.158});for(const {fore} of arms)add(fore,ring(.14*K,.03),la,[0,-.14,0],[1,1,1],TUMBADO,O);guantes(ctx,goma,{grande:1.05,m:g});adorno?.(ctx);
  },drawHat({head}){
    const cu=cobreDe(cobre),la=metal('#f6f6f6','or');envoltura(head,cu,{medidas:[.9,.85,.87],n:2.1,abre:.8,corte:-.45,cierra:.75,borde:la,grosor:.07,y:.04,z:-.02});
    const b=add(head,sphere(1,30,20),flat('#bfe9f5',.1),[0,.04,-.02],[.87,.82,.84]);b.castShadow=false;b.material.depthWrite=false;
    // Tuercas del aro, mirillas laterales con reja, válvula y manguera.
    add(head,junta(vuelta(10,a=>new THREE.CylinderGeometry(.034,.034,.05,6).rotateX(PI/2).translate(Math.cos(a+.3)*.655,.04+Math.sin(a+.3)*.62,.645))),cu);
    for(const s of LADOS){const g=new THREE.Group();g.position.set(s*.86,.08,-.05);g.rotation.y=s*PI/2;head.add(g);add(g,ring(.2,.05),la,[],[],[],.04);add(g,cil(.19,.19,.02,22),flat(luna),[],[],TUMBADO);for(const q of [-.07,.07])add(g,cubo(6),la,[q,0,.03],[.014,.19,.014]);add(g,cubo(6),la,[0,0,.035],[.19,.014,.014])}
    add(head,cil(.13,.17,.1,20),la,[0,.9,-.02],[],[],.05);add(head,new THREE.TorusGeometry(.12,.032,8,20,PI),cu,[0,.95,-.02],[],[],.06);
    tubo(head,[[.3,-.1,-.8],[.42,-.2,-.98],[.45,-.42,-.92],[.38,-.62,-.62]],.05,mat('#2b2f3a'),.012,20);if(adorno)adorno({head});
  }});
  // ---------- Magnate: abrigo de solapas enormes, terciopelo a rayas de oro, leontina y anillos.
  const magnate=({abrigo,pelo,traje,camisa,corbata,zap,gema})=>({neck:true,draw(ctx){
    const {up,arms,K,fem}=ctx,oro=metal('#f6f6f6','or'),ab=mat(abrigo),pi=mat(pelo);
    pantalon(ctx,'',{r:fem?.17:.165,m:mat(null,paint((c,S)=>{c.fillStyle=traje;c.fillRect(0,0,S,S);c.fillStyle='#e9b949';for(let i=0;i<16;i++)c.fillRect((i+.5)*S/16,0,S/110,S)},256)),bajo:fem?'#e9b949':''});ctx.body.children.at(-1).material=ab;
    zapato(ctx,zap,TINTA,{puntera:PAPEL});pies(ctx,shoe=>add(shoe,cubo(5),oro,[0,.235,.09],[.06,.02,.035],[.3,0,0],.08));
    faldon(ctx,ab,{largo:.37,abre:.72,vuelo:.06,borde:pi,r:.19});
    torso(ctx,(c,t)=>{const {F,B,Y,H}=t;fondo(c,t,abrigo);c.save();c.beginPath();c.rect(F(-.62),0,F(.62)-F(-.62),H);c.clip();fondo(c,t,traje);c.fillStyle='#e9b949';for(let i=-6;i<=6;i++)c.fillRect(F(i*.1)-1.5,0,3.5,H);c.restore();
      pico(c,t,camisa,.4,.5);for(const s of LADOS)linea(c,TINTA+'88',3,[F(s*.4),Y(1)],[F(0),Y(.5)]);linea(c,TINTA+'88',3,[F(0),Y(.5)],[F(.16),Y(0)]);for(const s of LADOS)for(let i=0;i<2;i++){punto(c,TINTA,F(s*.15+.02),Y(.36-i*.2),9);punto(c,'#ffd75e',F(s*.15+.02),Y(.36-i*.2),7)}linea(c,shade(abrigo,.7),4,[B(0),Y(.6)],[B(0),Y(0)])},'ancho');
    // Solapas de pelo: dos rollos gordos del cuello al bajo del abrigo.
    for(const s of LADOS)tubo(up,[[0,1.29,fem?-.24:-.29],[s*.15,1.29,fem?-.2:-.24],[s*(fem?.27:.32),1.27,fem?-.06:-.08],ctx.onTorso(s*.72,1.2,1.05),ctx.onTorso(s*.66,1.06,1.04),ctx.onTorso(s*.6,.88,1.03),ctx.onTorso(s*.58,.64,1.0)],fem?.078:.088,pi,.013,32);
    if(fem){pajarita(ctx,corbata,1.25);for(let i=0;i<9;i++){const a=(i-4)*.125;add(up,bola(.027),ctx.white,ctx.onTorso(a,1.07+Math.abs(a)*.16,1.05),[],[],.12)}}
    else{const k=mat(corbata);pega(ctx,cubo(4),k,0,1.15,[.05,.042,.035],.08,1.05);pega(ctx,cubo(4),k,0,1.03,[.062,.095,.022],.07,1.03);pega(ctx,bola(.02),oro,0,1.05,[],.15,1.09)}
    // Leontina: cadena en curva y reloj.
    const P=(a,y)=>ctx.onTorso(a,y,1.045),[x,y,z]=P(-.285,.752);tubo(up,[P(-.42,.86),P(-.25,.78),P(-.05,.76),P(.2,.8),P(.36,.86)],.021,oro,.006,20);add(up,cil(.076,.076,.032,20),oro,[x,y,z+.026],[],[PI/2,0,-.3],.09);add(up,cil(.052,.052,.028,18),flat(PAPEL),[x,y,z+.038],[],[PI/2,0,-.3]);
    mangas(ctx,'',{m:ab,r:.155});for(const {fore,hand,side} of arms){add(fore,ring(.12*K,.052),pi,[0,-.135,0],[1,1,1],TUMBADO,.05);
      // Anillos con piedra.
      [[.064,gema[0]],[-.021,gema[1]]].forEach(([q,c])=>{add(hand,ring(.028,.01),oro,[side*-.014,-.115,q*1.08],[1,1,1],TUMBADO);add(hand,bola(.032),mat(c),[side*.032,-.115,q*1.08],[.8,1,1],[],.15)})}
  }});
  // Rayo con grosor y bobina: vueltas de hilo de cobre alrededor de y.
  const rayo3=(k=1,grueso=.12)=>{const f=new THREE.Shape();[[.1,.5],[-.3,-.08],[-.02,-.08],[-.12,-.5],[.32,.1],[.04,.1]].forEach(([x,y],i)=>f[i?'lineTo':'moveTo'](x*k,y*k));f.closePath();return new THREE.ExtrudeGeometry(f,{depth:grueso*k,bevelEnabled:false})};
  const bobina=(r,n,paso,hilo=.017)=>junta(Array.from({length:n},(_,i)=>new THREE.TorusGeometry(r,hilo,7,24).rotateX(PI/2).translate(0,(i-(n-1)/2)*paso,0)));
  // ---------- Levita eléctrica del XIX: brocado, bobinas en los brazos y dos torres con chispa a la espalda.
  const levita=({pano,forro,chaleco,cobre,luz,camisa,falda})=>({neck:true,draw(ctx){
    const {up,back,arms,legs,K,fem}=ctx,p=mat(pano),cu=cobreDe(cobre),oro=metal('#f6f6f6','or'),l=flat(luz),osc=shade(pano,.6);
    pantalon(ctx,forro,{r:.155});bota(ctx,'#2b2430',{suela:TINTA,vuelta:'#8a5a33',alto:.24,r:.148});pies(ctx,shoe=>add(shoe,cubo(6),oro,[0,.225,.1],[.06,.04,.02],[-1,0,0],.1));
    faldon(ctx,p,{largo:falda?.4:.36,abre:falda?.42:.85,vuelo:falda?.115:.07,borde:cu,r:.188});
    // La falda lleva además aros de cobre, como una crinolina.
    if(falda)legs.forEach((leg,i)=>{const s=i?1:-1,arco=PI*2-1.5-.42,ini=s>0?.17:-.17-arco;for(const [y,q] of [[-.17,.045],[-.3,.082]])add(leg,new THREE.TorusGeometry(.188*K+.018+q,.014,8,26,arco).rotateZ(PI/2-ini-arco),cu,[s*.012,y,-.01],[1,1.12,1],TUMBADO)});
    torso(ctx,(c,t)=>{const {F,B,Y}=t;fondo(c,t,pano);poli(c,chaleco,[F(-.44),Y(1)],[F(.44),Y(1)],[F(.3),Y(.4)],[F(.36),Y(0)],[F(-.36),Y(0)],[F(-.3),Y(.4)]);
      c.strokeStyle=shade(chaleco,1.35);c.lineWidth=2.5;for(let i=-1;i<=1;i++)for(let j=0;j<4;j++){c.beginPath();c.arc(F(i*.2),Y(.12+j*.22),9,.5,5.4);c.stroke()}pico(c,t,camisa,.34,.66);
      for(const s of LADOS){linea(c,'#e9b949',5,[F(s*.44),Y(1)],[F(s*.3),Y(.4)],[F(s*.36),Y(0)]);linea(c,osc,4,[B(s*.5),Y(1)],[B(s*.16),Y(.4)],[B(s*.2),Y(0)]);for(let i=0;i<3;i++)linea(c,'#e9b949',5,[F(s*.44),Y(.62-i*.17)],[F(s*.72),Y(.62-i*.17)])}});
    botones(ctx,cu,[[0,1.02],[0,.91],[0,.8]],.026);for(const s of LADOS)botones(ctx,oro,[[s*.64,1.04],[s*.64,.905],[s*.64,.77]],.026);
    // Cuello alto, chorrera y broche que brilla.
    cuello(ctx,pano,{t:.068,y:1.27});const w=mat(camisa),[,y,z]=ctx.onTorso(0,1.15,1.02);for(const [dy,k] of [[0,1],[-.06,.8]])for(const s of LADOS)add(up,cubo(3),w,[s*.045*k,y+dy,z+.03],[.06*k,.045,.032],[0,0,s*-.35],.07);add(up,bola(.034),l,[0,y+.02,z+.065],[],[],.15);add(up,ring(.04,.012),oro,[0,y+.02,z+.06]);
    mangas(ctx,'',{m:p,r:.145,puno:chaleco,anchoPuno:1.15});
    for(const {arm,fore,side} of arms){add(arm,bobina(.152*K,5,.034),cu,[0,-.15,0]);add(fore,bobina(.138*K,3,.034),cu,[0,-.05,0]);
      // Hombrera: disco de cobre con aislador y punta de luz.
      add(arm,sphere(1,20,12),cu,[side*.01,.055,0],[.17*K,.09,.17*K],[],.05);add(arm,cil(.045,.06,.05,16),mat(PAPEL),[side*.02,.15,0],[],[],.08);add(arm,bola(.042),l,[side*.02,.2,0],[],[],.12)}
    // Torres de la espalda.
    const zz=fem?-.34:-.4;add(back,cubo(5),mat('#5a3a26'),[0,.94,zz],[.25,.16,.1],[],O);add(back,cil(.07,.07,.02,20),l,[0,.95,zz-.1],[],TUMBADO,.08);add(back,ring(.085,.018),oro,[0,.95,zz-.1]);
    for(const s of LADOS){const b=add(back,cil(.06,.08,.6,16),mat('#f3e3c8'),[s*.55,1.29,zz-.04],[],[0,0,s*-.95],.05);add(b,bobina(.082,11,.042,.019),cu);add(b,sphere(.1,16,12),oro,[0,.36,0],[],[],.06);add(b,new THREE.TorusGeometry(.115,.034,8,22).rotateX(PI/2),cu,[0,.29,0],[],[],.03);for(const q of [-.9,0,.9])add(b,rayo3(.24),l,[q*.17,.53-Math.abs(q)*.07,0],[],[0,0,-q],.06)}
  }});
  // ---------- Jaula de Faraday: malla de cobre pulido por fuera, traje oscuro con luz por dentro.
  const jaula=({cobre,luz,tela,falda,aurora})=>({neck:true,hat:'capucha',draw(ctx){
    const {up,back,legs,arms,K,fem,immersive}=ctx,cu=aurora?metal('#f6f6f6','ho'):cobreDe(cobre),l=flat(luz),t0=mat(tela),oro=metal('#f6f6f6','or');
    pantalon(ctx,'',{r:.14,m:t0});torso(ctx,(c,t)=>{const {F,B,Y}=t;fondo(c,t,tela);c.strokeStyle=luz;c.lineWidth=3.5;c.globalAlpha=.75;for(const X of [F(0),B(0)])for(let i=1;i<5;i++){c.beginPath();c.arc(X,Y(.55),i*24,0,7);c.stroke()}});
    // Rejilla del torso: barrotes y aros separados de la tela.
    const barra=(p,r,n=22)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q=>new THREE.Vector3(...q))),n,r,7),A=[1.2,1.17,.98,.8,.66,.57],sale=y=>y<.7&&fem?1.16:1.1,formas=vuelta(12,a=>barra(A.map(y=>ctx.onTorso(a+PI/12,y,sale(y))),.021));
    for(const y of [1.17,1.02,.86,.7,.575]){const [x]=ctx.onTorso(PI/2,y,sale(y)),[,,z]=ctx.onTorso(0,y,sale(y));formas.push(new THREE.TorusGeometry(1,.02/x,7,40).scale(x,z,x).rotateX(PI/2).translate(0,y,0))}
    add(up,junta(formas),cu);
    // Núcleo del pecho.
    const [,y,z]=ctx.onTorso(0,.96,1.1);add(up,cil(.1,.115,.05,24),oro,[0,y,z],[],TUMBADO,.06);add(up,cil(.078,.078,.055,22),flat('#10131c'),[0,y,z+.004],[],TUMBADO);add(up,rayo3(.13,.12),l,[0,y,z+.03]);
    // Piernas y brazos: aros con barrotes.
    const manga=(r1,r2,h,n)=>junta([...Array.from({length:n},(_,i)=>{const v=i/(n-1);return new THREE.TorusGeometry(r1+(r2-r1)*v,.02,7,24).rotateX(PI/2).translate(0,-h*v,0)}),...vuelta(6,a=>new THREE.CylinderGeometry(.016,.016,h,6).translate(Math.sin(a)*(r1+r2)/2,-h/2,Math.cos(a)*(r1+r2)/2))]);
    for(const leg of legs)add(leg,manga(.172*K,.172*K,.34,5),cu,[0,-.1,0]);
    pies(ctx,shoe=>{add(shoe,box(),cu,[0,.145,.02],[.165,.11,.262],[],O);add(shoe,box(),l,[0,.05,.02],[.172,.022,.275]);add(shoe,box(),mat('#23262f'),[0,.025,.02],[.176,.026,.28],[],O);add(shoe,ring(.14,.03),oro,[0,.27,-.05],[1,1,1],TUMBADO,.05)});
    for(const {arm,fore,side} of arms){add(arm,capsule(.112*K,.17),t0,[0,-.14,0],[],[],O);add(fore,capsule(.108*K,.06),t0,[0,-.06,0],[],[],O);add(arm,manga(.145*K,.135*K,.19,4),cu,[0,-.08,0]);add(fore,manga(.13*K,.122*K,.11,3),cu,[0,-.03,0]);
      add(arm,sphere(1,20,12),cu,[side*.015,.025,0],[.185*K,.135*K,.185*K],[],.045);add(arm,ring(.17*K,.02),oro,[side*.015,-.01,0],[1,1,1],TUMBADO);add(arm,bola(.045),l,[side*.05,.145*K,0],[],[],.12)}
    guantes(ctx,'',{m:t0,grande:.9});for(const {hand,side} of arms)if(!immersive)add(hand,bola(.035),l,[side*.07,-.075,0],[.5,1,1],[],.15);
    // A la espalda, un pararrayos con su chispa.
    const q=fem?-.33:-.4;add(back,cubo(5),cu,[0,.95,q],[.15,.17,.07],[],O);add(back,rayo3(.22,.1),l,[0,.95,q-.075],[],[0,PI,0]);
    // En la de mujer la jaula se abre en campana sobre las piernas (cada mitad va con la suya).
    if(falda)legs.forEach((leg,i)=>{const s=i?1:-1,arco=PI*1.15,ini=s>0?.05:-.05-arco,h=[];for(const [y,r] of [[-.06,.2],[-.17,.235],[-.29,.275]])h.push(new THREE.TorusGeometry(r,.017,7,24,arco).rotateZ(PI/2-ini-arco).rotateX(PI/2).translate(0,y,0));for(let k=0;k<6;k++){const a=ini+arco*k/5;h.push(barra([[Math.sin(a)*.19,-.02,Math.cos(a)*.19],[Math.sin(a)*.235,-.17,Math.cos(a)*.235],[Math.sin(a)*.275,-.29,Math.cos(a)*.275]],.014,8))}add(leg,junta(h),cu,[s*.01,0,0])});
  },drawHat({head}){
    const cu=aurora?metal('#f6f6f6','ho'):cobreDe(cobre),l=flat(luz),oro=metal('#f6f6f6','or'),R=.86,H=.88,radio=t=>Math.sin(t)*R*(Math.cos(t)<-.5?1-(-.5-Math.cos(t))*.55:1),formas=[],arcos=(a,t0,t1)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({length:9},(_,i)=>{const t=t0+(t1-t0)*i/8,r=radio(t);return new THREE.Vector3(Math.sin(a)*r,Math.cos(t)*H,Math.cos(a)*r)})),24,.024,7);
    // Barrotes por detrás y por los lados; por delante se abre para que se vea la cara.
    for(let i=0;i<11;i++)formas.push(arcos(.82+i*(PI*2-1.64)/10,.14,2.42));for(const a of [-.42,0,.42])formas.push(arcos(a,.14,.93));
    for(const [t,abre] of [[.5,0],[.93,0],[1.35,.82],[1.8,.82],[2.2,.82]])formas.push(new THREE.TorusGeometry(radio(t),abre?.02:.024,7,44,PI*2-abre*2).rotateZ(PI/2+abre).rotateX(PI/2).translate(0,Math.cos(t)*H,0));
    add(head,junta(formas),cu,[0,.03,0]);add(head,ring(.565,.045),oro,[0,-.63,0],[1,1,1],TUMBADO,.03);
    // Remate: aislador, bola de luz y rayos.
    add(head,cil(.09,.16,.1,20),oro,[0,.92,0],[],[],.05);add(head,sphere(.1,18,12),l,[0,1.04,0],[],[],.08);for(const s of LADOS)add(head,rayo3(.24,.14),l,[s*.2,1.07,0],[],[0,0,s*-.9]);if(falda)add(head,ring(.17,.02),oro,[0,1.04,0],[1,1,1],[PI/2-.3,.25,0]);else add(head,rayo3(.18,.14),l,[-.02,1.16,0]);
  }});

  // ---------- La feria del buen ojo (temporada 2 del pase): casaca de colas y bocina al hombro para él; torera y falda de carpa para ella.
  // Superficie abierta f(u,v): u da la vuelta desde el frente (0) hacia la derecha y v sube.
  const lona=(f,nu=36,nv=10)=>{const pos=[],uv=[],idx=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){pos.push(...f(i/nu,j/nv));uv.push(i/nu,j/nv);if(i<nu&&j<nv){const a=j*(nu+1)+i,b=a+nu+1;idx.push(a,a+1,b,a+1,b+1,b)}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g};
  const mezcla=(a,b,k)=>a+(b-a)*k,tramo=(x,a,b)=>{const k=Math.min(1,Math.max(0,(x-a)/(b-a)));return k*k*(3-2*k)},serie=(n,f)=>Array.from({length:n},(_,i)=>f(i,n>1?i/(n-1):0));
  // Bombillas encendidas: [x,y,z] y hacia dónde miran. Globo, casquillo, brillo y un halo suave.
  function bombillas(g,puntos,r=.045){
    const bolas=(q,sale)=>junta(puntos.map(([p,d])=>sphere(r*q,q===1||q===1.2?10:7,q===1||q===1.2?7:5).translate(...p.map((x,i)=>x+d[i]*r*sale)))),oro=metal('#f6f6f6','or');
    add(g,bolas(.8,-.2),oro);add(g,bolas(1,.75),flat('#ffd23f'));add(g,bolas(1.2,.75),TRAZO());add(g,bolas(.55,1.28),flat('#fffbe0'));
    const halo=flat('#ffd95e',.24);halo.depthWrite=false;add(g,bolas(1.7,.9),halo).castShadow=false;
  }
  // Diana de tres aros con su dardo, mirando hacia +z.
  function diana(g,r,dardo=true){
    [['#e5383b',1,.03],['#fff3d9',.74,.04],['#e5383b',.47,.05],['#ffc93c',.22,.06]].forEach(([c,k,h],i)=>add(g,cil(r*k,r*k,h,i?20:26),mat(c),[0,0,h/2],[],TUMBADO,i?0:.09));
    if(dardo){const d=new THREE.Group();d.position.set(.01,.01,.06);d.rotation.set(-.55,.5,0);g.add(d);add(d,cil(.011,.011,.07,8),mat('#16213f'),[0,0,.035],[],TUMBADO,.25);for(const a of [0,PI/2])add(d,cubo(5),mat('#22b8a8'),[0,0,.08],[.034,.006,.03],[0,0,a],.12)}
  }
  // Alamar: cordón doble que sale del canto y acaba en un botón.
  const alamares=(ctx,m,filas,{desde,largo,fuera=1.1,r=.013})=>{for(const s of LADOS)for(const y of filas){const a0=desde(y)+.05,P=(a,dy)=>ctx.onTorso(s*a,y+dy,fuera);tubo(ctx.up,[P(a0,.004),P(a0+largo*.5,.03),P(a0+largo,.016),P(a0+largo+.05,0),P(a0+largo,-.016),P(a0+largo*.5,-.03),P(a0,-.004)],r,m,.006,14);for(const [a,q] of [[a0+largo+.03,.027],[a0,.024]])add(ctx.up,sphere(q,8,6),m,P(a,0),[],[],.12)}};
  // Prenda abierta por delante sobre el torso: abre(y) = medio hueco en radianes. Devuelve el punto de su superficie.
  const chaqueta=(ctx,m,{bajo,alto,abre,fuera=1.075})=>{const S=(a,y,k=0)=>ctx.onTorso(a,y,fuera+k),g=lona((u,v)=>{const y=mezcla(bajo,alto,v),o=abre(y),p=S(mezcla(o,PI*2-o,u),y);p[1]-=.94;return p},40,10);add(ctx.up,g,dos(m),[0,.94,0],[],[],.016);return S};
  const rayasTorso=(c,{S,H},a,b,n)=>{c.fillStyle=a;c.fillRect(0,0,S,H);c.fillStyle=b;for(let i=0;i<n;i++)c.fillRect((i+.25)*S/n,0,S/n*.5,H)};
  // Donde acaba el chaleco se ve ya el pantalón, con un pico en el centro.
  const faldilla=(c,{F,Y})=>poli(c,FERIA.tela,[F(-1),Y(0)],[F(1),Y(0)],[F(1),Y(.12)],[F(.14),Y(.12)],[F(0),Y(.03)],[F(-.14),Y(.12)],[F(-1),Y(.12)]);
  const FERIA={rojo:'#e5383b',noche:'#16213f',tela:'#24335e',luz:'#ffc93c',crema:'#fff3d9',agua:'#22b8a8'};
  const pregonero={hat:'cubre',neck:true,draw(ctx){
    const {up,back,body,arms,legs,K}=ctx,{rojo,noche,luz,crema,agua}=FERIA,oro=metal('#f6f6f6','or'),ro=mat(rojo),no=mat(FERIA.tela),cr=mat(crema);
    // Pantalón de noche con franja dorada y botines con polaina de botones.
    pantalon(ctx,FERIA.tela,{r:.158,franja:luz});zapato(ctx,noche,TINTA,{puntera:rojo});
    legs.forEach((leg,i)=>{const s=i?1:-1;add(leg,cil(.17*K,.18*K,.17,24),cr,[0,-.44,.004],[1,1,1.06],[],O);add(leg,ring(.17*K,.018),oro,[0,-.353,.004],[1,1.06,1],TUMBADO);add(leg,junta(serie(3,k=>bola(.018).translate(s*(.142+k*.003),-.395-k*.045,.115+k*.003))),oro)});
    pies(ctx,shoe=>add(shoe,box(),cr,[0,.165,-.055],[.168,.108,.2],[],O));
    // Chaleco a rayas con botones, y la casaca por encima, abierta en curva.
    torso(ctx,(c,t)=>{const {F,Y}=t;rayasTorso(c,t,crema,'#f0a73a',26);pico(c,t,PAPEL,.36,.62);for(const s of LADOS)linea(c,noche,7,[F(s*.37),Y(1)],[F(0),Y(.62)]);linea(c,TINTA+'66',3,[F(0),Y(.62)],[F(0),Y(0)]);faldilla(c,t)});
    botones(ctx,oro,[[0,1.0],[0,.9],[0,.8],[0,.7]],.027);
    const abre=y=>.46+.42*tramo(-y,-.86,-.62),S=chaqueta(ctx,mat(null,paint((c,W)=>{c.fillStyle=rojo;c.fillRect(0,0,W,W);c.strokeStyle='#ffc93c';c.lineWidth=5;for(const s of LADOS){c.beginPath();c.moveTo(W*(.5+s*.17),0);c.quadraticCurveTo(W*(.5+s*.05),W*.45,W*(.5+s*.055),W);c.stroke()}c.strokeStyle=shade(rojo,.7);c.lineWidth=4;c.beginPath();c.moveTo(W/2,0);c.lineTo(W/2,W);c.stroke()},512)),{bajo:.62,alto:1.3,abre});
    // Solapas de raso de la noche con ribete dorado.
    for(const s of LADOS){const ancho=y=>.02+.42*tramo(y,.92,1.12)*(1-.5*tramo(y,1.14,1.28)),g=lona((u,v)=>{const y=mezcla(.93,1.29,v),q=abre(y)-.05+u*ancho(y);return S(s*q,y,.035)},8,16);add(up,g,dos(no),[],[],[],0);
      tubo(up,serie(12,(_,v)=>{const y=mezcla(.93,1.27,v);return S(s*(abre(y)-.05+ancho(y)),y,.045)}),.015,oro,.006,24);tubo(up,serie(9,(_,v)=>{const y=mezcla(.62,1.28,v);return S(s*(abre(y)-.03),y,.03)}),.017,oro,.006,26)}
    alamares(ctx,oro,[.9,.8,.7],{desde:abre,largo:.3});
    cuello(ctx,rojo,{t:.066,y:1.27});add(up,ring(.185,.018),oro,[0,1.325,-.01],[1.15,1,1],TUMBADO);pajarita(ctx,agua,1.45);
    const [px,py,pz]=S(.74,1.1,.1),p=new THREE.Group();p.position.set(px,py,pz);p.rotation.y=.74;up.add(p);diana(p,.088);
    // Vuelta de la cadera y colas: una por pierna, cortas delante y largas detrás, con forro turquesa.
    add(body,lona((u,v)=>{const a=mezcla(1.25,PI*2-1.25,u),b=mezcla(-1.1,1.2,v);return [Math.sin(a)*Math.cos(b)*.415,Math.sin(b)*.2,Math.cos(a)*Math.cos(b)*.325]},36,10),dos(ro),[0,.64,0],[],[],.016);
    legs.forEach((leg,i)=>{const s=i?1:-1,cola=(sep,ang=0)=>(u,v)=>{const a=mezcla(.95,4.1,u),l=mezcla(.1,.52,tramo(a,.9,2.6))*(1-.55*tramo(a,2.75,4.1)),y=-.02-l*(1-v),q=.2*K-sep+.1*(1-v)*Math.min(1,l/.35);return [s*(Math.sin(a)*q+.012),y,Math.cos(a)*q*1.12-.012]};
      const rev=f=>s>0?f:(u,v)=>f(1-u,v);add(leg,lona(rev(cola(0)),30,8),dos(mat(rojo)),[],[],[],.014);add(leg,lona(rev(cola(.014)),20,5),dos(mat(agua)));
      const f=cola(-.004);tubo(leg,[...serie(6,(_,v)=>f(0,1-v)),...serie(18,(_,u)=>f(u,0)).slice(1),...serie(6,(_,v)=>f(1,v)).slice(1)],.017,oro,.006,36);});
    botones(ctx,oro,[[PI-.32,.72],[PI+.32,.72]],.036);
    // Mangas con vuelta ancha y charreteras de flecos.
    mangas(ctx,'',{m:ro,r:.146});guantes(ctx,'',{m:mat(PAPEL),grande:.9});
    for(const {arm,fore,side} of arms){add(fore,cil(.152*K,.132*K,.085,24),no,[0,-.115,0],[],[],O);add(fore,ring(.153*K,.016),oro,[0,-.074,0],[1,1,1],TUMBADO,.03);add(fore,junta([-.045,.045].map(z=>bola(.02).translate(side*.142,-.115,z))),oro);
      add(arm,sphere(1,20,12),oro,[side*.02,.075,0],[.17,.06,.155],[0,0,side*-.12],.05);add(arm,junta(serie(13,i=>{const a=(i-6)*.27;return capsule(.017,.07,2,6).translate(side*(.02+Math.cos(a)*.16),.01,Math.sin(a)*.15)})),mat(luz),[],[],[],0)}
    // Bocina de latón a la espalda, con una diana en la boca. Si ya se lleva algo detrás (tarro, mochila, alas, capa, cola…), no se dibuja.
    if((ctx.look.extras||[]).some(id=>/^extras\/(tarro|mochila|alas|capa|cola|guitarra|ukelele|monopatin|tabla|globo)/.test(id)))return;
    const b=new THREE.Group();b.position.set(.27,1.09,-.47);b.rotation.set(.16,0,-.86);back.add(b);
    add(b,lathe([[0,-.36],[.05,-.36],[.055,-.33],[.045,-.28],[.055,0],[.085,.25],[.12,.37]],30),oro,[],[],[],.03);add(b,lathe([[.112,.35],[.15,.42],[.248,.532]],30),dos(mat(null,stripes([rojo,crema,rojo]))),[],[],[],.02);add(b,lathe([[.06,.3],[.13,.42],[.228,.532]],30),dos(mat(rojo)));[[crema,.17],[rojo,.115],[luz,.06]].forEach(([q,r],i)=>add(b,cil(r,r,.012,24),mat(q),[0,.468+i*.008,0]));add(b,ring(.24,.022),mat(rojo),[0,.53,0],[1,1,1],TUMBADO,.02);
    for(const y of [-.18,.1])add(b,ring(.075+(y>0?.015:0),.022),mat(agua),[0,y,0],[1,1,1],TUMBADO,.03);
  },drawHat({head}){
    const {rojo,luz,crema,agua}=FERIA,oro=metal('#f6f6f6','or'),no=mat(FERIA.tela),g=new THREE.Group();g.position.set(0,.02,-.02);g.rotation.x=-.07;head.add(g);
    // Copa baja que se abre hacia arriba y ala levantada por los lados.
    const alza=x=>.09*Math.min(1,Math.abs(x)/.9)**3,ala=lathe([[.62,.0],[.76,-.012],[.86,.0],[.895,.03],[.86,.055],[.76,.04],[.62,.05]],44),q=ala.attributes.position;for(let i=0;i<q.count;i++)q.setY(i,q.getY(i)+alza(q.getX(i)));ala.computeVertexNormals();
    add(g,ala,no,[0,.27,0],[1,1,.97],[],.016);tubo(g,serie(40,i=>{const a=i*PI/20,x=Math.sin(a)*.885;return [x,.3+alza(x),Math.cos(a)*.86]}),.02,oro,.006,48,true);
    add(g,lathe([[0,.3],[.675,.3],[.665,.42],[.675,.55],[.71,.7],[.715,.735],[.68,.755],[.4,.75],[0,.745]],40),no,[0,0,0],[1,1,.97],[],.018);
    add(g,cil(.69,.69,.18,40,true),mat(rojo),[0,.43,0],[1.012,1,.985]);for(const y of [.35,.525])add(g,ring(.7,.019),oro,[0,y,0],[1.012,.985,1],TUMBADO);
    bombillas(g,serie(14,i=>{const a=i*PI/7,n=[Math.sin(a),0,Math.cos(a)];return [[n[0]*.7,.437,n[2]*.68],n]}),.054);
    // Una entrada metida en la cinta.
    const e=new THREE.Group();e.position.set(.42,.6,.54);e.rotation.set(-.05,.66,-.2);g.add(e);add(e,cubo(7),mat(crema),[],[.085,.14,.012],[],.08);add(e,cubo(7),mat(agua),[0,.02,.006],[.055,.06,.01]);add(e,estrella3(5,.45,.2),mat(luz),[0,.02,.014],[.036,.036,.036]);
  }};
  // Dónde apoyar un sombrerito: se mira la altura del pelo desde fuera, para que quede encima de cualquier peinado.
  function sobrePelo({head,hair},d,radio=.17){
    head.updateWorldMatrix(true,true);const pelo=[],rayo=new THREE.Raycaster(),eje=new THREE.Vector3(...d).normalize(),lado=new THREE.Vector3(0,0,1).cross(eje).normalize(),otro=eje.clone().cross(lado),c=new THREE.Vector3(0,.1,0);
    head.traverse(n=>{if(n.isMesh&&(n.material===hair||n.material.name==='pelo'||n.material.name==='piel'))pelo.push(n)});
    const altos=[[0,0],...vuelta(6,a=>[Math.cos(a)*radio,Math.sin(a)*radio])].map(([x,y])=>{const p=c.clone().addScaledVector(lado,x).addScaledVector(otro,y);rayo.set(head.localToWorld(p.clone().addScaledVector(eje,3)),eje.clone().negate());const [t]=rayo.intersectObjects(pelo,false);return t?3-t.distance:0}).sort((a,b)=>b-a);
    return {alto:altos[1],punto:c.addScaledVector(eje,altos[1])};
  }
  const pregonera={hat:'encima',neck:true,draw(ctx){
    const {up,body,arms,legs,K}=ctx,{rojo,noche,luz,crema,agua}=FERIA,oro=metal('#f6f6f6','or'),ro=mat(rojo),ag=mat(agua),carpa=n=>mat(null,paint((c,S)=>{c.fillStyle=crema;c.fillRect(0,0,S,S);c.fillStyle=rojo;for(let i=0;i<n;i++)c.fillRect((i*2+.5)*S/(n*2),0,S/(n*2),S)},512));
    // Pantalón pitillo de noche y botas turquesa de cordones.
    pantalon(ctx,FERIA.tela,{r:.142,franja:luz});
    bota(ctx,agua,{suela:noche,vuelta:luz,alto:.2,r:.15});pies(ctx,shoe=>{for(const [y,z] of [[.265,.09],[.235,.145]])add(shoe,cubo(5),mat(crema),[0,y,z],[.075,.014,.018],[.35,0,0])});legs.forEach(leg=>{for(const y of [-.38,-.44])add(leg,cubo(5),mat(crema),[0,y,.155*K],[.06,.013,.015],[],.1)});
    // Chaleco con pico y botones, y torera corta de cantos redondos.
    torso(ctx,(c,t)=>{const {F,Y}=t;rayasTorso(c,t,crema,'#8fdcd0',26);pico(c,t,PAPEL,.4,.66);for(const s of LADOS)linea(c,agua,7,[F(s*.4),Y(1)],[F(0),Y(.66)]);linea(c,TINTA+'66',3,[F(0),Y(.66)],[F(0),Y(0)]);faldilla(c,t)});
    botones(ctx,oro,[[0,1.03],[0,.94],[0,.85]],.025);
    const abre=y=>.42+.75*tramo(-y,-1.0,-.86)**1.5+.08*tramo(-y,-1.2,-1),S=chaqueta(ctx,mat(null,paint((c,W)=>{c.fillStyle=rojo;c.fillRect(0,0,W,W);[[crema,66],[rojo,50],[crema,34],[luz,17]].forEach(([q,r])=>{c.fillStyle=q;c.beginPath();c.ellipse(W/2,W*.5,r*.56,r*2.1,0,0,7);c.fill()})},512)),{bajo:.86,alto:1.3,abre,fuera:1.085});
    tubo(up,[...serie(14,(_,v)=>{const y=mezcla(1.28,.86,v);return S(abre(y)-.02,y,.02)}),...serie(24,(_,u)=>S(mezcla(abre(.86),PI*2-abre(.86),u),.858,.02)).slice(1),...serie(14,(_,v)=>{const y=mezcla(.86,1.28,v);return S(-abre(y)+.02,y,.02)}).slice(1)],.019,oro,.006,64);
    alamares(ctx,oro,[1.1,1.0],{desde:abre,largo:.3,fuera:1.12,r:.012});
    // Lazo grande al cuello, con caídas.
    cuello(ctx,crema,{t:.056});pajarita(ctx,agua,1.6);{const [,y,z]=ctx.onTorso(0,1.12,1.02);for(const s of LADOS)add(up,cubo(4),ag,[s*.065,y-.05,z+.028],[.042,.105,.018],[-.05,0,s*.38],.07);add(up,bola(.036),oro,[0,y+.04,z+.085],[],[],.12)}
    // Falda de carpa: abierta por delante, a gajos, con el bajo en ondas y una luz en cada pico.
    const n=11,A=.6,gajo=u=>u*n,cae=(sep=0)=>(u,v)=>{const a=mezcla(A,PI*2-A,u),onda=Math.abs(Math.sin(gajo(u)*PI)),q=1-v,y=mezcla(.335-.05*onda,.785,v),r=.318+.25*q**.85+.012*onda*q-sep;return [Math.sin(a)*r*1.04,y-.64,Math.cos(a)*(r*.8+.03*q)]};
    add(body,lona(cae(),n*8,6),dos(mat(null,paint((c,W)=>{for(let i=0;i<n;i++){c.fillStyle=i%2?crema:rojo;c.fillRect(i*W/n,0,W/n+1,W)}},1024))),[0,.64,0],[],[],.012);add(body,lona(cae(.014),n*4,4),dos(mat(agua)),[0,.64,0]);
    const f=cae(-.003);tubo(body,serie(n*8+1,(_,u)=>{const p=f(u,0);p[1]+=.64;return p}),.014,oro,.006,n*8);for(const u of [0,1])tubo(body,serie(8,(_,v)=>{const p=f(u,v);p[1]+=.64;return p}),.013,oro,.006,16);
    // Sobrefalda corta: el faldón rojo de la carpa.
    const g=(u,v)=>{const a=mezcla(A+.02,PI*2-A-.02,u),onda=Math.abs(Math.sin(gajo(u)*PI)),y=mezcla(.625-.045*onda,.79,v),q=(1-v)*.36,r=.33+.25*q**.85+.01;return [Math.sin(a)*r*1.04,y-.64,Math.cos(a)*(r*.8+.03*q)]};add(body,lona(g,n*8,3),dos(mat(agua)),[0,.64,0],[],[],.012);tubo(body,serie(n*8+1,(_,u)=>{const p=g(u,0);p[1]+=.64;return p}),.012,oro,.005,n*8);
    bombillas(body,serie(n+1,i=>{const p=f(i/n,0),a=mezcla(A,PI*2-A,i/n);p[1]+=.62;return [p,[Math.sin(a)*.5,-.6,Math.cos(a)*.5]]}),.034);
    // Cinta métrica de cinturón, con el cabo colgando, y la diana de hebilla.
    const metro=largo=>mat(null,paint((c,W)=>{c.fillStyle=luz;c.fillRect(0,0,W,W);c.fillStyle=TINTA;for(let i=0;i<largo;i++){const x=(i+.5)*W/largo;c.fillRect(x-W/largo*.14,0,W/largo*.28,W*(i%5?.34:.62))}},512));
    {const yy=.785,[X]=ctx.onTorso(PI/2,yy,1),[,,Z]=ctx.onTorso(0,yy,1);add(up,cil(1,1,.08,44,true),dos(metro(40)),[0,yy,0],[X+.04,1,Z+.04]);for(const d of [-.042,.042])add(up,ring(1,.02),mat(TINTA),[0,yy+d,0],[X+.03,Z+.03,.3],TUMBADO);
      const h=new THREE.Group();h.position.set(0,yy,Z+.03);up.add(h);diana(h,.082);const cabo=new THREE.Group();cabo.position.set(.1,yy-.03,Z+.035);cabo.rotation.set(-.12,.1,.22);up.add(cabo);add(cabo,new THREE.BoxGeometry(.24,.052,.012),metro(12),[0,-.12,0],[],[0,0,PI/2],.05);add(cabo,cubo(6),oro,[0,-.24,0],[.032,.014,.012],[],.1)}
    // Manga de farol a rayas y vuelta con luz.
    mangas(ctx,'',{m:ro,r:.13});for(const {arm,fore,side} of arms){add(arm,sphere(1,24,14),carpa(6),[side*.012,-.03,0],[.185,.165,.185],[],.04);add(arm,ring(.135*K,.024),oro,[side*.005,-.175,0],[1,1,1],TUMBADO,.03);add(fore,cil(.138*K,.118*K,.07,22),ag,[0,-.12,0],[],[],O);add(fore,ring(.14*K,.014),oro,[0,-.085,0],[1,1,1],TUMBADO)}
  },drawHat(ctx){
    const {head}=ctx,{rojo,luz,crema,agua}=FERIA,oro=metal('#f6f6f6','or'),ro=mat(rojo),g=new THREE.Group();
    // Ladeado sobre el pelo; con un moño a ese lado, se va al centro; si el pelo es muy alto, baja por el costado.
    let lado=sobrePelo(ctx,[.42,1,.16]);const centro=sobrePelo(ctx,[0,1,.12]),alMedio=lado.alto>centro.alto+.2,alto=!alMedio&&lado.alto>.9;if(alto)lado=sobrePelo(ctx,[.95,1,.45]);const eje=new THREE.Vector3(alMedio?.1:alto?.6:.3,1,alto?.25:.1).normalize();
    g.position.copy((alMedio?centro:lado).punto).addScaledVector(eje,-.05);g.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),eje);head.add(g);
    add(g,lathe([[0,-.015],[.36,-.015],[.405,.0],[.41,.025],[.38,.035],[.25,.03],[0,.03]],36),ro,[],[],[],.025);add(g,ring(.41,.018),oro,[0,.014,0],[1,1,1],TUMBADO);
    add(g,lathe([[0,.02],[.245,.02],[.24,.12],[.265,.28],[.262,.305],[.2,.312],[0,.312]],32),mat(null,paint((c,S)=>{for(let i=0;i<16;i++){c.fillStyle=i%2?crema:rojo;c.fillRect(i*S/16,0,S/16+1,S)}},256)),[],[],[],.03);add(g,cil(.262,.262,.02,30),ro,[0,.306,0],[],[],.02);
    add(g,cil(.25,.25,.085,32,true),mat(FERIA.tela),[0,.085,0]);bombillas(g,serie(9,i=>{const a=i*PI*2/9+.2,d=[Math.sin(a),0,Math.cos(a)];return [[d[0]*.252,.085,d[2]*.252],d]}),.036);
    // Molinillo de feria.
    const m=new THREE.Group();m.position.set(-.2,.2,.19);m.rotation.set(-.1,-.7,.25);g.add(m);add(m,cil(.012,.012,.26,8),mat(crema),[0,-.06,-.02],[],[],.2);
    [agua,luz,agua,luz].forEach((q,i)=>{const f=new THREE.Shape();f.moveTo(-.04,-.09);f.lineTo(-.04,.07);f.lineTo(.08,.035);f.closePath();const w=new THREE.Group();w.position.set(0,.08,.012);w.rotation.z=i*PI/2;m.add(w);add(w,new THREE.ExtrudeGeometry(f,{depth:.014,bevelEnabled:false}),mat(q),[.04,.09,0],[1.1,1.1,1],[],.16)});add(m,bola(.026),oro,[0,.08,.035],[],[],.12);
  }};

  const TRAJES={
    // ---------- Gratis y de nivel
    'pijama-h':pijama({color:'#7fb6e8',uno:oveja,vivo:'#fff6e0',boton:'#3b5b8c',pinta:(shoe,s)=>{const l=mat(PAPEL),g=mat('#3b3f4d');add(shoe,sphere(1,20,14),l,[0,.14,-.02],[.19,.145,.27],[],O);for(const [x,y,z] of [[-.09,.24,.02],[.09,.24,.02],[0,.265,-.06]])add(shoe,bola(.09),l,[x,y,z],[],[],.06);add(shoe,sphere(.105,16,12),g,[0,.17,.24],[1,.95,.9],[],.06);for(const q of LADOS){add(shoe,bola(.045),g,[q*.115,.2,.2],[1.3,.6,.7],[0,0,q*-.4],.1);add(shoe,bola(.022),flat(PAPEL),[q*.042,.2,.325])}}}),
    'pijama-m':pijama({color:'#4b3f8f',uno:luna,vivo:'#ff9dbd',boton:'#ffe08a',pinta:(shoe,s)=>{const l=mat('#ff9dbd'),o=mat('#ffe3ec');add(shoe,sphere(1,20,14),l,[0,.14,.01],[.185,.14,.28],[],O);add(shoe,box(),o,[0,.045,.01],[.18,.045,.275],[],O);for(const q of LADOS){add(shoe,capsule(.045,.13),l,[q*.075,.33,.05],[1,1,.6],[-.25,0,q*-.22],.08);add(shoe,bola(.02),flat(TINTA),[q*.065,.2,.245])}add(shoe,bola(.028),mat('#d94f7c'),[0,.165,.285])}}),
    'huerta-h':huerta({camisa:PAPEL,raya:'#5aa56c',peto:'#c4873c',botas:'#3c7a5a',adorno:'#5aa56c',suela:'#234a37'}),
    'huerta-m':huerta({camisa:'#fff3c9',raya:'#f2b632',peto:'#4f9a8b',botas:'#ff7a5c',adorno:'#ffc93c',suela:'#8c3a2a'}),
    'carreras-h':carreras({color:'#d93434',dos:'#22304f',claro:PAPEL,dibujo(c,t){const {F,B,Y,S}=t;banda(c,t,PAPEL,.74,.26);cuadros(c,0,Y(.72),32,2,16);c.fillStyle='#d93434';c.fillRect(0,Y(.55),S,5);punto(c,PAPEL,F(.5),Y(.4),0);c.textAlign='center';punto(c,PAPEL,B(0),Y(.42),46);c.fillStyle='#22304f';c.font='900 62px system-ui';c.fillText('20',B(0),Y(.42)+22);for(const s of LADOS)linea(c,'#22304f',16,[F(s*.75),Y(.44)],[F(s*.55),Y(.1)])}}),
    'carreras-m':carreras({color:'#1f7f86',dos:'#ff5fa2',claro:'#fff3c9',dibujo(c,t){const {F,B,Y}=t;for(const s of LADOS)poli(c,'#ff5fa2',[F(s),Y(1)],[F(s*.62),Y(.85)],[F(s*.4),Y(.45)],[F(s*.62),Y(.1)],[F(s*1.05),Y(0)]);rayo(c,TINTA,F(0)+4,Y(.52)+3,96);rayo(c,'#ffd94d',F(0),Y(.52),96);rayo(c,'#ffd94d',B(0),Y(.52),130)}}),
    'boxeo-h':boxeo({bata:'#26376b',vivo:'#f2c14e',guante:'#d93434',pantalon:PAPEL,lema:tTrajes('KILO VATIO').split(' ')}),
    'boxeo-m':boxeo({bata:'#f4eefc',vivo:'#7b4fd0',guante:'#7b4fd0',pantalon:'#2c2540',lema:tTrajes('MEGA VATIA').split(' ')}),
    'armadura-h':armadura({acero:'#e4ecf5',ribete:'#f6f6f6',capa:'#2f56b5',tela:'#2a3350'}),
    'armadura-m':armadura({acero:'#ffd3e0',ribete:'#f6f6f6',capa:'#8c2342',tela:'#4a2233',rosa:true}),
    // ---------- Oficios y agua
    'cocina-h':cocina({pantalon:()=>paint((c,S)=>{c.scale(1,.6);cuadros(c,0,0,16,27,S/16,'#e6e9ee','#2b2f3a')},128),chaqueta:PAPEL,vivo:'#e0463c',mandil:'#3b4a6b',bolsa(c,{F,Y}){},gorro({head}){const m=mat(PAPEL);add(head,cil(.67,.655,.27,36),m,[0,.4,0],[1.02,1,.97],[-.06,0,0],.025);add(head,cil(.62,.66,.16,36),m,[0,.58,-.02],[1.02,1,.97],[-.06,0,0],.02);for(let i=0;i<7;i++){const a=i*PI*2/7;add(head,sphere(.28,18,12),m,[Math.sin(a)*.45,.76,Math.cos(a)*.42-.03],[],[],.04)}add(head,sphere(.42,20,14),m,[0,.83,-.03],[1,.68,1],[],.03)}}),
    'cocina-m':cocina({pantalon:()=>paint((c,S)=>{c.fillStyle='#fff1f5';c.fillRect(0,0,S,S);c.fillStyle='#ff8fb0';for(let i=0;i<10;i++)c.fillRect(i*S/10,0,S/20,S)},128),chaqueta:'#fff6ee',vivo:'#ff6f91',mandil:'#8fd8cf',bolsa(c,{F,Y}){},gorro({head}){const m=mat('#ffd9e4'),v=mat('#ff6f91');add(head,ring(.7,.075),v,[0,.36,-.02],[1.03,1.0,1],[PI/2-.08,0,0],.03);for(let i=0;i<9;i++){const a=i*PI*2/9;add(head,sphere(.25,16,12),m,[Math.sin(a)*.55,.5,Math.cos(a)*.53-.03],[],[],.04)}add(head,sphere(.6,24,14),m,[0,.56,-.02],[1,.52,.96],[],.025);const g=mat('#d92f45');add(head,sphere(.115,16,12),g,[0,.93,-.02],[],[],.06);tubo(head,[[0,1.02,-.02],[.03,1.1,-.02],[.11,1.15,-.02]],.018,mat('#3c8a4a'),.008,8);add(head,bola(.03),flat('#ffffff'),[-.04,.975,.075],[1,1,.4])}}),
    'enfermeria-h':enfermeria({color:'#2f9c95',vivo:'#1f6f74',pinta(){},goma:'#2b2f3a',zueco:PAPEL,debajo:PAPEL}),
    'enfermeria-m':enfermeria({color:'#6fa8e8',vivo:PAPEL,pinta(c,{S,H}){for(let i=0;i<11;i++)for(let j=0;j<4;j++){const x=(i+(j%2)/2+.25)*S/11,y=(j+.5)*H/4;c.fillStyle='#ffffffcc';c.beginPath();c.moveTo(x,y+8);c.bezierCurveTo(x-15,y-3,x-6,y-11,x,y-4);c.bezierCurveTo(x+6,y-11,x+15,y-3,x,y+8);c.fill()}},goma:'#d94f7c',zueco:'#ff9dbd',debajo:'#ffe3ec'}),
    'lluvia-h':lluvia({color:'#ffc93c',vivo:'#e8a51d',bota:'#2f7dc2',pinta(){},cierre(ctx,y){const [x,yy,z]=ctx.onTorso(.02,y,1.02);add(ctx.up,capsule(.02,.07),mat('#6b4226'),[x,yy,z+.02],[],[0,0,PI/2],.15);for(const s of LADOS)add(ctx.up,cubo(4),mat('#e8a51d'),[x+s*.07,yy,z+.004],[.03,.02,.012],[],.1)},visera(head,m){add(head,new THREE.CylinderGeometry(.5,.5,.05,30,1,false,-PI/2,PI),m,[0,.56,.4],[1,1,.66],[.3,0,0],.03)}}),
    'lluvia-m':lluvia({color:'#6cc46a',vivo:'#fff3c9',bota:'#ffc93c',pinta(c,{S,H,F}){c.fillStyle='#fffdf7';for(let i=0;i<13;i++)for(let j=0;j<5;j++){const x=(i+(j%2)/2+.2)*S/13,y=(j+.45)*H/5;c.beginPath();c.moveTo(x,y-11);c.quadraticCurveTo(x+9,y+3,x,y+7);c.quadraticCurveTo(x-9,y+3,x,y-11);c.fill()}},cierre(ctx,y){const [x,yy,z]=ctx.onTorso(.02,y,1.02);add(ctx.up,bola(.034),mat('#ffc93c'),[x,yy,z+.01],[1,1,.55],[],.12)},visera(head,m){for(const s of LADOS){add(head,sphere(.14,16,12),mat(PAPEL),[s*.36,.72,.14],[],[],.06);add(head,bola(.062),flat(TINTA),[s*.365,.735,.255],[1,1,.6])}}}),
    'judogi-h':judogi({color:PAPEL,cinta:'#23262f',puntas:'#e0463c',dibujo(c,{B,Y}){punto(c,'#e0463c',B(0),Y(.6),40);rayo(c,PAPEL,B(0),Y(.6),62)}}),
    'judogi-m':judogi({color:'#3a6fd0',cinta:'#ffc93c',puntas:TINTA,dibujo(c,{B,Y}){for(let i=0;i<3;i++){c.strokeStyle=PAPEL;c.lineWidth=7;c.beginPath();c.arc(B(0),Y(.42),18+i*18,PI,0);c.stroke()}}}),
    'laboratorio-h':laboratorio({debajo:'#8fc7e8',pantalon:'#4a5568',guante:'#5b7fe0',zapatos:'#e0463c',liquido:['#49e07a','#ffb13d','#e85fd0'],vivo:'#e3e8e6',extra(c,{F,Y}){poli(c,'#7b3fa0',[F(-.07),Y(.97)],[F(.07),Y(.97)],[F(.045),Y(.86)],[F(.1),Y(.36)],[F(0),Y(.26)],[F(-.1),Y(.36)],[F(-.045),Y(.86)]);for(const v of [.75,.58,.42])punto(c,'#ffe08a',F(0),Y(v),5)},manchas:[[-.8,.62,11,'#49e07a'],[-.7,.55,6,'#49e07a'],[.82,.12,8,'#e85fd0']]}),
    'laboratorio-m':laboratorio({debajo:'#5b3fa0',pantalon:'#2f3650',guante:'#ff8fb0',zapatos:'#ffc93c',liquido:['#2fe0d0'],vivo:'#22b8ad',extra(c,{F,Y}){c.strokeStyle='#ffe08a';c.lineWidth=4;for(let i=0;i<3;i++){c.beginPath();c.ellipse(F(0),Y(.52),24,9,i*PI/3,0,7);c.stroke()}punto(c,'#ff7a5c',F(0),Y(.52),6)},manchas:[[-.82,.66,8,'#2fe0d0'],[-.74,.58,5,'#ff8fb0']]}),
    'bomberos-h':bomberos({color:'#2c3550',cinta:'#e8f03c',luz:'#ffffff',casco:'#d93434',escudo:'#ffe08a',botas:'#2b2622'}),
    'bomberos-m':bomberos({color:'#cf9b4e',cinta:'#ff5a36',luz:'#fff3c9',casco:'#ffc93c',escudo:'#2c3550',botas:'#3a2c22'}),
    'apicultura-h':apicultura({color:'#f3ecd6',vivo:'#d9b26a',guante:'#e8a51d',botas:'#8a5a33',pinta(){},ala:'#e8c983',cinta:'#5c4326'}),
    'apicultura-m':apicultura({color:'#ffd766',vivo:'#7b4fd0',guante:PAPEL,botas:'#7b4fd0',pinta(c,{S,H}){c.strokeStyle='#eab02e';c.lineWidth=4;const r=21;for(let i=0;i<16;i++)for(let j=0;j<7;j++){c.beginPath();for(let k=0;k<7;k++){const a=k*PI/3+PI/6;c.lineTo(i*r*1.76+(j%2)*r*.88+Math.cos(a)*r,j*r*1.52+Math.sin(a)*r)}c.stroke()}},ala:'#fff1cf',cinta:'#7b4fd0',flor:true}),
    'esmoquin-h':{neck:true,draw(ctx){
      const N='#232a45',R='#0f1220';pantalon(ctx,N,{r:.16,franja:R,arrugas:true});zapato(ctx,'',TINTA,{m:metal('#5a5f70')});
      torso(ctx,(c,t)=>{const {F,B,Y}=t;fondo(c,t,N);pico(c,t,PAPEL,.46,.24);pliegues(c,t,-.24,.24);for(const s of LADOS)poli(c,N,[F(s*.44),Y(1)],[F(0),Y(.27)],[F(0),Y(0)],[F(s*.95),Y(0)],[F(s*.95),Y(1)]);solapa(c,t,R,{ancho:.62,vuelo:.62,hasta:.26,alto:.7});linea(c,R,3,[F(0),Y(.26)],[F(.05),Y(.0)]);bolsillo(c,t,F(.68),.24,R,58,10);bolsillo(c,t,F(-.68),.24,R,58,10);linea(c,R,4,[B(0),Y(.3)],[B(0),Y(0)])});
      botones(ctx,mat(TINTA),[[0,1.0],[0,.9]],.018);botones(ctx,ctx.gold,[[.04,.72]],.028);
      // Pañuelo en el bolsillo del pecho y cuello de la camisa.
      for(const [d,h] of [[-.035,.06],[0,.08],[.035,.055]])pega(ctx,new THREE.ConeGeometry(.03,h,4),mat(PAPEL),.72+d*1.6,1.03+h/3,[1,1,.5],.12,1.03);pega(ctx,cubo(5),mat(R),.72,1.0,[.07,.014,.012],0,1.03);
      cuello(ctx,PAPEL,{t:.05});pajarita(ctx,'#b3243c',1.1);mangas(ctx,N,{puno:PAPEL});for(const {fore,side} of ctx.arms)add(fore,bola(.02),ctx.gold,[side*.125,-.135,0],[],[],.15);
    }},
    'esmoquin-m':{neck:true,draw(ctx){
      const M='#fbf3e2',R='#23262f',m=mat(M),r=mat(R);palazo(ctx,R,'#4a4f5e');zapato(ctx,'',TINTA,{m:metal('#f6f6f6','or')});
      torso(ctx,(c,t)=>{const {F,B,Y}=t;fondo(c,t,M);pico(c,t,PAPEL,.42,.4);pliegues(c,t,-.2,.2);for(const s of LADOS){poli(c,M,[F(s*.42),Y(1)],[F(0),Y(.42)],[F(0),Y(0)],[F(s*.95),Y(0)],[F(s*.95),Y(1)]);c.fillStyle=R;c.beginPath();c.moveTo(F(s*.36),Y(1));c.quadraticCurveTo(F(s*.72),Y(.74),F(0),Y(.36));c.quadraticCurveTo(F(s*.2),Y(.7),F(s*.3),Y(1));c.fill();c.lineWidth=10;c.strokeStyle=R;c.stroke()}});
      // El fajín va por encima de la aldeta: pintado en el torso asomaba a trozos por la cadera.
      cinto(ctx,R,.805,{alto:.036});
      // Aldeta: la chaqueta se abre en vuelo sobre el pantalón, más larga por detrás.
      const f=lathe([[.4,-.2],[.385,-.15],[.32,.0],[.3,.1]],36),p=f.attributes.position;for(let i=0;i<p.count;i++){const v=(.1-p.getY(i))/.3,a=Math.atan2(p.getX(i),p.getZ(i));p.setY(i,p.getY(i)-v*.12*(1-Math.cos(a))*.5);p.setX(i,p.getX(i)*(1+Math.cos(a*9)*.045*v));p.setZ(i,p.getZ(i)*(1+Math.cos(a*9)*.045*v))}f.computeVertexNormals();add(ctx.up,f,dos(m),[0,.72,0],[1.06,1,.84],[],.018);
      pega(ctx,cubo(5),ctx.gold,0,.805,[.06,.045,.018],.08,1.16);const [x,y,z]=ctx.onTorso(-.62,1.09,1.04);for(let i=0;i<6;i++)add(ctx.up,bola(.024),ctx.gold,[x+Math.cos(i*PI/3)*.036,y+Math.sin(i*PI/3)*.036,z],[1,1,.6],[],.12);add(ctx.up,bola(.024),mat('#ff6f91'),[x,y,z+.02],[],[],.1);
      cuello(ctx,PAPEL,{t:.045});pajarita(ctx,R,1.15);mangas(ctx,M,{puno:R,r:.132});for(const {arm} of ctx.arms)add(arm,sphere(.15,16,12),m,[0,-.02,0],[1,.9,1],[],O);
    }},
    'zorro':mullido({color:'#f0843a',barriga:'#fff1dc',pata:'#34313d',mejilla:'#ffb59e',cola(g,m,p,fem){const z=fem?-.3:-.36;const c=new THREE.Group();c.position.set(.06,.6,z-.04);c.rotation.set(-.6,0,-.4);g.add(c);add(c,sphere(1,20,14),m,[0,.2,0],[.155,.27,.155],[],O);add(c,sphere(1,18,12),mat('#fff1dc'),[0,.41,0],[.125,.17,.125],[],O)},capuz(head,m){const o=mat('#34313d'),r=mat('#ffb59e'),k=flat(TINTA);for(const s of LADOS){add(head,new THREE.ConeGeometry(.2,.42,18),m,[s*.44,.86,-.02],[1,1,.6],[-.05,0,s*-.22],.05);add(head,new THREE.ConeGeometry(.11,.25,14),r,[s*.435,.82,.075],[1,1,.4],[-.05,0,s*-.22]);add(head,new THREE.ConeGeometry(.095,.18,14),o,[s*.475,.985,-.02],[1.1,1,.75],[-.05,0,s*-.22]);add(head,bola(.05),k,[s*.21,.63,.52],[1,1.25,.6])}add(head,sphere(1,16,12),mat('#fff1dc'),[0,.555,.62],[.16,.09,.13],[],.06);add(head,bola(.048),k,[0,.59,.75],[1.2,.85,.8])}}),
    'ajolote':mullido({color:'#ffb3c8',barriga:'#fff0f3',pata:'#ff8fae',mejilla:'#fff0f3',cola(g,m,p,fem){const z=fem?-.26:-.34;add(g,sphere(1,18,12),m,[0,.68,z-.12],[.12,.13,.24],[.35,0,0],O);add(g,sphere(1,18,12),p,[0,.72,z-.24],[.045,.2,.26],[.35,0,0],.05)},capuz(head,m){const b=mat('#e8527e'),k=flat(TINTA);for(const s of LADOS){for(const [y,r,l] of [[.42,.75,.26],[.2,1.35,.29],[-.04,1.9,.24]]){const q=new THREE.Group();q.position.set(s*.74,y,-.06);q.rotation.z=-s*r;head.add(q);add(q,capsule(.055,l,4,12),m,[0,l/2+.04,0],[],[],.07);for(let i=0;i<4;i++)for(const w of LADOS)add(q,capsule(.026,.05,3,8),b,[w*.065,.07+i*l*.29,0],[],[0,0,w*-.9],.12)}add(head,bola(.066),k,[s*.36,.665,.4],[1,1.1,.8]);add(head,bola(.02),flat(PAPEL),[s*.345,.7,.45])}add(head,new THREE.TorusGeometry(.11,.014,6,16,PI*.8),k,[0,.655,.5],[],[-.5,0,PI*1.1])}}),
    'espacio-h':espacio({color:'#f4f5f2',vivo:'#ff7a2a',goma:'#5d6878',visor:'#8fd0f5',insignia:'#2f56b5',luces:['#ff5a36','#ffd94d','#5ff08a','#5fc8ff']}),
    'espacio-m':espacio({color:'#e9e2fb',vivo:'#7b4fd0',goma:'#4a4570',visor:'#ffb8e6',insignia:'#ff8fb0',luces:['#5ff0e0','#ff8fd0','#ffe08a','#b48cff']}),
    // ---------- Épicas y legendarias
    'buzo-h':buzo({lona:'#cda76a',cobre:'#ffb09a',goma:'#7a4a2b',luna:'#2b5c78'}),
    'buzo-m':buzo({lona:'#2f8f95',cobre:'#ffc8d2',goma:'#ff7a6b',luna:'#22406b',adorno({up,head,onTorso}){
      const c=mat('#ff6f7f'),e=mat('#ffc93c');if(up){const [x,y,z]=onTorso(-.62,.84,1.05);add(up,estrella3(5,.5,.35),e,[x,y,z],[.085,.085,.085],[0,-.62,.3],.08)}
      else{for(const [a,l,r] of [[0,.26,0],[-.5,.18,.05],[.55,.2,.04]])add(head,capsule(.045,l),c,[-.42+Math.sin(a)*.12,.86+l*.3,-.05+r],[],[0,0,.35-a],.09);add(head,estrella3(5,.5,.35),e,[.42,.72,.24],[.15,.15,.15],[],.08).quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(.5,.8,.4).normalize())}}}),
    'magnate-h':magnate({abrigo:'#1f6b52',pelo:'#f3e2c0',traje:'#5b2350',camisa:PAPEL,corbata:'#ffc93c',zap:'#7a4a2b',gema:['#e0463c','#3fa9f5']}),
    'magnate-m':magnate({abrigo:'#c4276a',pelo:'#fff6f0',traje:'#262338',camisa:'#fff1dc',corbata:'#ffc93c',zap:'#e9b949',gema:['#2fd6a0','#9a7df0']}),
    'levita-h':levita({pano:'#1f3f63',forro:'#e9dcc2',chaleco:'#8c3a2a',cobre:'#ffb09a',luz:'#6ff0ff',camisa:PAPEL}),
    'levita-m':levita({pano:'#5a2b78',forro:'#2b2440',chaleco:'#1f7a78',cobre:'#ffc8d2',luz:'#ffe86a',camisa:'#fff6ea',falda:true}),
    'jaula-h':jaula({cobre:'#ffb09a',luz:'#5ff0ff',tela:'#1c2440'}),
    'jaula-m':jaula({aurora:true,luz:'#ff8af0',tela:'#33204f',falda:true}),
    // ---------- Del pase
    pregonero,pregonera,
    // ---------- Concierto: brillo holográfico y plataformas
    'concierto-h':{lift:.08,draw(ctx){
      const {up,arms,legs}=ctx,ho=metal('#f6f6f6','ho'),N='#1d1b2b',l=flat('#ffe14d'),R=mat('#ff3fa4');
      pantalon(ctx,N,{r:.16});legs.forEach((leg,i)=>{const s=i?1:-1;add(leg,junta([-.08,-.19,-.3].map(y=>rayo3(.13,.12).rotateY(s*PI/2).translate(s*.155,y,0))),l);add(leg,cil(.165,.155,.16),ho,[0,-.44,0],[],[],O)});
      pies(ctx,shoe=>{add(shoe,box(),ho,[0,.22,.01],[.168,.105,.262],[],O);add(shoe,box(5),R,[0,.085,.02],[.18,.085,.28],[],O)});
      torso(ctx,(c,t)=>{const {F,Y,S,H}=t;fondo(c,t,N);const n=rand(9);for(let i=0;i<120;i++)punto(c,['#ff7ae0','#7ae8ff','#fff07a'][i%3],n()*S,n()*H,1.6+n()*2);rayo(c,'#ff3fa4',F(0)+4,Y(.5)+4,150);rayo(c,'#ffe14d',F(0),Y(.5),150)});
      // Chaqueta abierta: casi una vuelta de brillo por encima, con cantos rosas.
      const g=new THREE.LatheGeometry(new THREE.SplineCurve([[.405,-.24],[.425,-.05],[.415,.14],[.375,.27],[.27,.365],[.15,.4]].map(p=>new THREE.Vector2(...p))).getPoints(24),44,.52,PI*2-1.04);add(up,g,dos(ho),[0,.94,0],[1.07,1,.83],[],.018);
      for(const s of LADOS){tubo(up,[ctx.onTorso(s*.53,1.24,1.06),ctx.onTorso(s*.53,1.05,1.06),ctx.onTorso(s*.53,.72,1.06)],.02,R,.007,16);pega(ctx,estrella3(5,.45,.2),l,s*.78,1.08,[.05,.05,.05],.1,1.07)}
      cinto(ctx,'#ff3fa4',.64,{alto:.034});const z=ctx.onTorso(0,.64,1)[2];add(up,estrella3(),mat('#ffd75e'),[0,.64,z+.03],[.085,.085,.085],[],.12);
      cuello(ctx,'',{m:ho,t:.07,y:1.27});mangas(ctx,'',{m:ho,r:.15,puno:'#ff3fa4'});
      // Hombreras y flecos.
      const f=(side,n,y0)=>junta(Array.from({length:n},(_,i)=>new THREE.CapsuleGeometry(.015,.1,3,7).translate(side*.155,y0-i*.055,(i%2-.5)*.05)));
      for(const {arm,fore,side} of arms){add(arm,sphere(1,20,12),ho,[side*.01,.03,0],[.18,.12,.18],[],.045);add(arm,f(side,4,-.08),mat('#ffe14d'));add(fore,f(side,2,-.02),mat('#ffe14d'))}
    }},
    'concierto-m':{neck:true,lift:.08,draw(ctx){
      const {up,arms,legs}=ctx,ho=metal('#f6f6f6','ho'),R='#ff4fa8',N='#2a1f52',tela=mat(N);
      // Pantalón de campana con vuelta brillante y estrellas por fuera.
      add(ctx.body,sphere(),tela,[0,.64,0],[.325,.15,.26],[],O);
      legs.forEach((leg,i)=>{const s=i?1:-1;add(leg,lathe([[0,-.5],[.21,-.5],[.22,-.48],[.15,-.26],[.15,-.05],[.13,.04],[0,.06]],28),tela,[],[1,1,1.02],[],O);add(leg,ring(.212,.03),ho,[0,-.48,0],[1,1.02,1],TUMBADO,.05);add(leg,junta([-.1,-.22].map(y=>estrella3(5,.45,.25).scale(.05,.05,.05).rotateY(s*PI/2).translate(s*.147,y,0))),flat('#ffe14d'))});
      pies(ctx,shoe=>{add(shoe,box(),ho,[0,.21,.01],[.16,.1,.262],[],O);add(shoe,box(5),mat(R),[0,.085,.02],[.175,.085,.28],[],O)});
      torso(ctx,(c,t)=>{const {F,Y,S,H}=t;fondo(c,t,N);const n=rand(5);for(let i=0;i<16;i++)for(let j=0;j<9;j++)punto(c,n()>.5?'#ff8fd0':'#a98bff',(i+(j%2)/2)*S/16,(j+.5)*H/9,3.6);[R,'#ffe14d','#5ff0e0'].forEach((q,i)=>{c.strokeStyle=q;c.lineWidth=9;c.beginPath();c.arc(F(0),Y(.98),62+i*13,0,PI);c.stroke()})});
      cinto(ctx,'',.72,{m:ho,alto:.045});const z=ctx.onTorso(0,.72,1)[2];add(up,cil(.085,.085,.035,22),mat(R),[0,.72,z+.045],[],TUMBADO,.06);add(up,heart(),flat('#ffe14d'),[0,.725,z+.075],[.6,.6,1]);
      mangas(ctx,'',{m:ho,r:.135,puno:R});for(const {arm,side} of arms)add(arm,sphere(1,18,12),ho,[side*.015,-.015,0],[.175,.165,.175],[],.045);
      // Boa de plumas: bolas de dos rosas que rodean el cuello y caen por delante.
      const via=new THREE.CatmullRomCurve3([ctx.onTorso(-.5,.86,1.1),ctx.onTorso(-.62,1.05,1.12),[-.27,1.24,.08],[-.2,1.28,-.2],[.2,1.28,-.2],[.27,1.24,.08],ctx.onTorso(.62,1.05,1.12),ctx.onTorso(.55,.68,1.12)].map(p=>new THREE.Vector3(...p))),v=new THREE.Vector3(),trozo=(par,gordo=0)=>junta(Array.from({length:12},(_,i)=>{via.getPointAt((i*2+par+.5)/24,v);return sphere(.072+((i*5)%3)*.006+gordo,12,9).translate(v.x,v.y,v.z)}));
      add(up,trozo(0),mat(R));add(up,trozo(1),mat('#ff8fd0'));add(up,trozo(0,.007),TRAZO());add(up,trozo(1,.007),TRAZO());
    }},
  };
  for(const traje of Object.values(TRAJES))conCompacta(traje);
  return TRAJES;
};
