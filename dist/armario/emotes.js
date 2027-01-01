// Emotes: gestos animados para saludar, bailar o hablar sin palabras. Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// Los pasos están inventados aquí, a compás propio: ninguno copia la coreografía de una canción, un vídeo ni un juego.
export default kit=>{
  const tEmotes=globalThis.I18n?.de('armario-emotes')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const {THREE,add,mat,flat,metal,shade,sphere,capsule,ring,limb,box,lathe,paint,INK,PAPER,GOLD,WAIST,NECK,ease,hold,both,glide,arc,win,spring,thump,puff}=kit;
  const PI=Math.PI,TAU=PI*2,{sin,cos,abs,max,min,floor}=Math,mix=(a,b,k)=>a+(b-a)*k,mix3=(a,b,k)=>a.map((v,i)=>mix(v,b[i],k));
  // Suma varias posturas canal a canal.
  const sum=(...list)=>{const r={};for(const o of list)for(const key in o)r[key]=(r[key]||0)+o[key];return r};
  // Un gesto escrito en segundos: f(s, item, k), donde k ya entra y sale suave.
  // Evita deshacer una vuelta entera si se interrumpe otro baile.
  const start=item=>{if(item.pose)item.pose.ry=Math.atan2(sin(item.pose.ry),cos(item.pose.ry))};
  const clip=(d,still,f,more={})=>({d,start,still,f:(u,t,item)=>f(u*d,item,hold(u,.3/d,1-.45/d),t),...more});
  const turns=n=>({end:item=>{item.pose.ry-=TAU*n}});

  // ---------- Brazos que llegan a un punto. Se da dónde va la palma, en medidas del muñeco (y desde el suelo), y salen los canales
  // del brazo. w = cuánto pesa; up = brazo en alto por el lado; pole = hacia dónde apunta el codo; rot = giro de cintura que descontar.
  const V=()=>new THREE.Vector3(),ARM=.3,D=V(),P=V(),N=V(),F=V(),E=new THREE.Euler(),Q=new THREE.Quaternion();
  const angles=(dir,side,up)=>{let o=Math.asin(max(-1,min(1,side*dir.x))),s=Math.atan2(-dir.z,-dir.y);if(up){o=PI-o;s=s>0?s-PI:s+PI}return [s,o]};
  function reach(item,which,[x,y,z],w=1,{up=0,pole=[.7,-1,-.35],rot}={}){
    if(w<.001)return {};
    const side=which==='b'?1:-1,fem=item.entry?.fem,fore=.2+.09*(fem?.88:1);
    D.set(x,y-WAIST,z);if(rot)D.applyQuaternion(Q.setFromEuler(E.set(...rot)).invert());
    D.sub(P.set(side*(fem?.355:.41),.46,0));
    const far=D.length(),dist=max(.12,min(ARM+fore-.004,far)),along=(ARM*ARM-fore*fore+dist*dist)/(2*dist);D.multiplyScalar(1/far);
    N.set(side*pole[0],pole[1],pole[2]);N.addScaledVector(D,-N.dot(D)).normalize();
    F.copy(D).multiplyScalar(along).addScaledVector(N,Math.sqrt(max(0,ARM*ARM-along*along)));
    const elbow=F.clone();P.copy(D).multiplyScalar(dist).sub(elbow).normalize();elbow.normalize();
    const [S,O]=angles(elbow,side,up);P.applyQuaternion(Q.setFromEuler(E.set(S,0,side*O)).invert());const [bend,inward]=angles(P,side);
    return {[which+'S']:(S-.02)*w,[which+'O']:(O-.34)*w,[which+'E']:(bend+.28)*w,[which+'I']:(inward+.08)*w};
  }
  // La mano en la cadera.
  const hip=(item,which,k)=>({[which+'O']:.6*k,[which+'I']:(item.entry?.fem?-1.95:-1.75)*k,[which+'S']:.3*k,[which+'E']:.1*k});

  // ---------- Objetos. Van colgados del torso, en medidas del muñeco; los que se llevan en la mano la siguen en cada fotograma, pero
  // el giro lo pone el gesto, así que una copa no se vuelca al doblar el codo.
  const INV=new THREE.Matrix4(),lead=(node,solve)=>{const real=node.updateMatrixWorld;node.updateMatrixWorld=function(){solve(node);real.call(node,true)};return node};
  const palm=(R,i,out)=>{const {hand,side}=R.arms[i];return out.set(side*-.03,-.085,.01).applyMatrix4(hand.matrixWorld)};
  const bag=R=>{const g=new THREE.Group();g.position.y=-WAIST;R.upper.add(g);g.userData.list=[];return g};
  const thing=(g,name)=>{const n=new THREE.Group();n.scale.setScalar(.001);g.add(n);g.userData.list.push(n);g.userData[name]=n;return n};
  const held=(R,g,name,i)=>lead(thing(g,name),node=>{const {x=0,y=0,z=0}=node.userData;palm(R,i,node.position).applyMatrix4(INV.copy(g.matrixWorld).invert());node.position.x+=x;node.position.y+=y;node.position.z+=z;node.userData.aim?.(node)});
  const size=(node,k)=>node&&node.scale.setScalar(max(.001,k));
  const show=(item,k)=>{for(const n of item.prop?.userData.list||[])size(n,k);return item.prop?.userData};
  // Lo que un objeto deja en el suelo (fuera del torso) se va con él.
  const withFloor=(g,...extra)=>{const off=g.removeFromParent;g.removeFromParent=function(){for(const n of extra){g.add(n)}return off.call(g)};return g};
  // Aparece con un pellizco de muelle y se va encogiendo.
  const pop=(s,a,b,e=.22)=>s<=a||s>=b?0:min(1,glide(s,a,a+e))*(1-glide(s,b-e,b))*(1+.18*arc(s,a+e*.5,a+e*1.9));
  // Dobla una pieza vertical en arco (plátano).
  const bend=(geometry,r)=>{const p=geometry.attributes.position;for(let i=0;i<p.count;i++){const a=p.getY(i)/r,q=r-p.getX(i);p.setXY(i,r-q*cos(a),q*sin(a))}geometry.computeVertexNormals();return geometry};
  const plump=(shape,depth,bevel=.03)=>{const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:4,curveSegments:16});g.center();return g};
  const heartShape=r=>{const h=new THREE.Shape();h.moveTo(0,-r);h.bezierCurveTo(-r*.5,-r*.55,-r*1.25,-r*.05,-r*1.05,r*.5);h.bezierCurveTo(-r*.85,r*1.05,-r*.25,r*1.05,0,r*.66);h.bezierCurveTo(r*.25,r*1.05,r*.85,r*1.05,r*1.05,r*.5);h.bezierCurveTo(r*1.25,-r*.05,r*.5,-r*.55,0,-r);return h};
  const starShape=(n,R,r)=>{const h=new THREE.Shape();for(let i=0;i<n*2;i++){const a=PI/2+i*PI/n,q=i%2?r:R;h[i?'lineTo':'moveTo'](cos(a)*q,sin(a)*q)}h.closePath();return h};

  const clips={
    // ---- Hablar sin palabras
    // Aplauso: palmas al frente y, a mitad, a un lado y al otro, con un botecito en cada una.
    aplauso:clip(2.6,.6824,(s,item,k)=>{
      const c=abs(cos(s*PI*3.1)),side=win(s,1.6,2.35,.18)-win(s,.85,1.6,.18),gap=.05+.33*c,y=1.06+.12*abs(side);
      return sum(reach(item,'a',[side*.2-gap,y,.45],k),reach(item,'b',[side*.2+gap,y,.45],k),
        {sz:-side*.13*k,hz:-side*.12*k,px:side*.07*k,hy:side*.35*k,sy:side*.08*k,hx:(.1-.12*c)*k,py:-.035*(1-c)*k,air:.03*c*k,lid:abs(side)>.5?1:0,open:.75*k,emoPalmas:(1-c*c)*k})}),
    // Acércate: llama la atención con el brazo en alto y luego recoge el aire hacia sí, tres veces, con la otra mano en la cadera.
    acercate:clip(3.2,.66,(s,item,k)=>{
      const hi=win(s,.1,1.05,.2),call=win(s,.95,2.95,.22),c=.5-.5*cos((s-1.05)*TAU*1.6);
      return sum(hip(item,'a',k),{bO:1.95*hi,bI:(.25+sin(s*15)*.42)*hi,bE:.2*hi},reach(item,'b',mix3([.52,1.12,.56],[.72,1.36,.26],c),call,{pole:[.5,-1,-.1]}),
        {air:abs(sin(s*PI*3))*.05*hi,sx:(.1-.24*c)*call,hx:(.06-.2*c)*call,hz:.12*call-.08*hi,sy:.16*call,px:-.04*c*call,py:-.02*call,eye:.5*call,open:hi>.5?.8:c>.6?.45:0,emoVen:call})}),
    // Chitón: mira a los dos lados por si hay alguien y pide silencio con el dedo en los labios.
    chiton:clip(3.2,.6,(s,item,k)=>{
      const look=win(s,.1,1.05,.18),g=win(s,.95,2.85,.2),peek=sin((s-.1)*TAU*1.05),rot=[.06*g,-.14*g,0],tap=arc(s,1.5,1.7)+arc(s,1.8,2);
      if(item.prop)size(item.prop,g);
      return sum(reach(item,'b',[.44,1.25-.03*tap,.56],g,{rot,pole:[.25,-1,.25]}),{aS:-.25*k,aO:.35*k,aE:-.5*k},
        {sx:.12*look+.06*g,sy:-.14*g,ry:-.48*g,hy:.6*peek*look+.62*g,hx:.05*look+.1*g+.05*tap,hz:.1*g,hd:.05*look,eye:1.3*peek*look,py:-.07*k,bY:.05*g,wide:.7*look,lid:.32*g,emoChis:win(s,1.35,2.75,.15)})},
      {prop:R=>{
        // Puño con el índice estirado: tapa la mano abierta mientras dura el gesto y la devuelve al quitarse.
        const {hand}=R.arms[1],own=hand.children.filter(m=>m.visible),palm=own.find(m=>m.material),skin=palm?.material.clone()||mat('#f2b48c'),g=new THREE.Group();
        // Hay pieles con el color en cada vértice: el puño no los tiene, así que toma el de la mano.
        if(skin.vertexColors){const tone=palm.geometry.attributes.color;skin.vertexColors=false;if(tone)skin.color.multiply(new THREE.Color().fromBufferAttribute(tone,0))}
        if(skin.map)skin.map=skin.map.clone();
        add(g,box(3),skin,[0,-.06,0],[.07,.075,.085],[],.045);add(g,capsule(.031,.13),skin,[0,-.18,.03],[],[],.12);for(const z of [.01,-.03,-.065])add(g,capsule(.027,.03),skin,[-.045,-.1,z],[],[0,0,-.6],.12);
        lead(g,()=>{const on=g.scale.x>.45;g.visible=on;if(on)g.scale.setScalar(1);for(const m of own)m.visible=!on});
        const off=g.removeFromParent;g.removeFromParent=function(){for(const m of own)m.visible=true;return off.call(g)};
        hand.add(g);return g}}),
    // Cabezada: bosteza estirándose, se queda dormido de pie con su pompa y se despierta de un bote.
    cabezada:clip(4.8,.62,(s,item,k)=>{
      const yawn=win(s,.1,1.35,.35),nap=glide(s,1.3,2.1)*(s<3.75?1:max(0,1-(s-3.75)/.07)),b=.5-.5*cos((s-1.9)*TAU/1.1),wake=s>3.75?win(s,3.75,4.6,.08):0,p=item.prop;
      if(p)size(p,s>1.9&&s<3.75?glide(s,1.9,2.3)*(.55+.45*b)+.25*glide(s,3.4,3.74):0);
      return {...both({O:2.1*yawn+1.1*wake,E:.25*yawn-.5*wake,I:.35*yawn+.5*wake,Y:.05*yawn+.05*wake}),sx:-.14*yawn+.2*nap,hx:-.26*yawn+(.24+.06*b)*nap-.1*wake,hz:.26*nap,sz:(.1+.02*b)*nap,px:.05*nap,py:-.07*nap+.02*yawn,
        air:arc(s,3.76,4.1)*.16,hy:sin((s-4)*13)*.3*wake,eye:sin((s-4)*13)*wake,lid:yawn>.3||nap>.3?1:0,open:yawn>.35?1:wake>.4?.7:0,wide:wake,emoZeta:nap*glide(s,2,2.4)}},
      {prop:R=>{const g=new THREE.Group();g.position.set(.1,-.17,.6);add(g,sphere(.2,24,18),flat('#9fdcff',.72),[.09,-.02,.17]);add(g,ring(.2,.014),flat(INK),[.09,-.02,.17],[],[0,-.1,0]);add(g,sphere(.045,10,8),flat('#ffffff'),[.03,.07,.33],[1.2,.8,.5]);R.head.add(g);return g}}),
    // Diga, diga: contesta a un plátano, charla con la mano libre y al final se da cuenta de lo que tiene en la oreja.
    platano:clip(4.4,.42,(s,item,k)=>{
      const ear=glide(s,.45,.8)*(1-glide(s,2.85,3.15)),look=win(s,2.85,4.15,.2),grab=win(s,.05,.8,.2),chat=win(s,.8,2.8,.2),talk=sin(s*17)>-.2&&sin(s*3.3)>-.6,p=show(item,pop(s,.12,4.2));
      if(p)p.fruta.rotation.set(0,mix(-.5,.25,look),mix(.1,-.5,look));
      return sum(reach(item,'b',[.84,1.5,.2],ear,{up:1}),reach(item,'b',[.52,1.08,.46],max(look,grab*(1-ear))),reach(item,'a',[-.55,1.12+.09*sin(s*6),.5+.05*sin(s*9)],chat),
        {aO:.5*look,aE:-.9*look,aI:.5*look,...both({Y:.05*look}),hz:-.1*ear-.12*look,hy:-.14*ear+.34*look,hx:(.05+.05*sin(s*8))*chat+.14*look,sz:.04*sin(s*4)*chat,px:.03*sin(s*4)*chat,eye:-.8*chat+1.1*look,eyeY:-1.1*look,
          air:arc(s,3.1,3.35)*.07,open:chat>.6&&talk?.65:look>.6?.8:0,wide:look})},
      {prop:R=>{const g=bag(R),n=held(R,g,'fruta',1),skin=mat('#ffd23c'),tip=mat('#5a4326');n.userData={x:.02};
        const fruit=new THREE.Group();n.add(fruit);const body=lathe([[0,-.34],[.035,-.33],[.075,-.25],[.098,-.1],[.1,.08],[.075,.24],[.036,.31],[.03,.36],[0,.37]].map(([r,y])=>[r*1.12,y]),12);add(fruit,bend(body,-.42),skin,[],[],[],.07);
        for(const [y,r] of [[-.34,.036],[.37,.036]]){const a=y/-.42;add(fruit,sphere(r,10,8),tip,[-.42+.42*cos(a),-.42*sin(a),0],[],[],.1)}
        return g}}),
    // Palomitas: no pierde detalle. Mete la mano en el cubo, lanza una y la caza al vuelo, tres veces.
    palomitas:clip(4.6,.28,(s,item,k)=>{
      const n=(s-.5)/1.2,c=n>0&&n<3?n%1:0,dip=arc(c,0,.36),throwing=arc(c,.3,.62),eat=c>.84||(c<.3&&n>1&&n<3.3),p=show(item,pop(s,.1,4.4));
      if(p){size(p.vuelo,c>.42&&c<.98?pop(s,.1,4.4):0);const q=(c-.42)/.52,from=[.44,1.42,.5],to=[0,1.5,.68];p.vuelo.position.set(mix(from[0],to[0],q),mix(from[1],to[1],q)+3.9*q*(1-q),mix(from[2],to[2],q)+.75*q*(1-q));p.vuelo.rotation.set(q*7,q*5,0)}
      const away=1-min(1,dip+throwing);
      return sum(reach(item,'a',[-.33,.93,.47],k,{pole:[1,-.6,-.4]}),reach(item,'b',[.12,1.22,.5],dip*k),reach(item,'b',[.46,1.4,.42],throwing*k),reach(item,'b',[.36,1.05,.44],away*k),
        {hx:(-.16*arc(c,.45,1)+.1*dip)*k,hy:-.12*dip*k,sx:.03*k,eye:-.3*dip*k,eyeY:1.3*arc(c,.45,.95)*k,sz:.03*sin(s*PI*1.7)*k,py:-.02*abs(sin(s*PI*1.7))*k,air:.04*arc(c,.86,1)*k,wide:.75*arc(c,.4,.95)*k,open:c>.62&&c<.93?1:eat&&sin(s*24)>0?.4:0})},
      {prop:R=>{
        const g=bag(R),n=thing(g,'cubo'),corn=mat('#fff1c4'),gold=mat('#ffcf57'),tex=paint((c,S)=>{for(let i=0;i<14;i++){c.fillStyle=i%2?'#fff8ec':'#e23b3b';c.fillRect(i*S/14,0,S/14+1,S)}},128);
        n.position.set(-.1,.95,.56);n.rotation.set(.1,0,.05);add(n,new THREE.CylinderGeometry(.2,.145,.34,24),mat(null,tex),[],[],[],.05);add(n,ring(.2,.02),mat('#fff8ec'),[0,.17,0],[],[PI/2,0,0],.04);
        const kernel=(to,x,y,z,r)=>{add(to,sphere(r,10,8),corn,[x,y,z],[],[],.09);add(to,sphere(r*.72,8,6),corn,[x+r*.75,y+r*.35,z],[],[],.1);add(to,sphere(r*.6,8,6),gold,[x-r*.5,y+r*.4,z+r*.5])};
        add(n,sphere(.18,16,8),gold,[0,.15,0],[1,.4,1]);for(let i=0;i<7;i++)kernel(n,cos(i*.9)*.115,.21+(i%2)*.03,sin(i*.9)*.115,.062);kernel(n,0,.28,0,.068);
        const fly=thing(g,'vuelo');kernel(fly,0,0,0,.1);return g}}),
    // Foto de recuerdo: tres posturas con su destello y un vistazo al resultado, que le encanta.
    selfie:clip(4.6,.43,(s,item,k)=>{
      const arm=win(s,.1,3.45,.3),see=win(s,3.3,4.35,.2),one=win(s,.5,1.45,.18),two=win(s,1.45,2.4,.18),three=win(s,2.4,3.35,.18),flash=max(...[1.2,2.15,3.1].map(a=>s>a?Math.exp(-(s-a)*9):0)),p=show(item,pop(s,.08,4.35));
      if(p){
        // El palo se recoge para mirar la foto de cerca.
        const long=mix(.72,.16,see)*glide(s,.1,.5),tz=mix(-.52,-.1,see),tx=mix(.45,.2,see);p.vara.rotation.set(tx,0,tz);p.vara.scale.y=max(.05,long);
        p.pantalla.position.set(-sin(tz)*(long+.2),cos(tz)*cos(tx)*(long+.2),cos(tz)*sin(tx)*(long+.2));p.pantalla.rotation.set(mix(.25,-.6,see),mix(PI+.55,PI+.1,see),mix(.12,0,see));p.luz.scale.setScalar(.001+flash)}
      return sum(reach(item,'b',[.76,1.24,.4],arm*(1-see),{pole:[.6,-1,0]}),reach(item,'b',[.3,.98,.54],see),hip(item,'a',one),{aO:2*two,aI:.5*two},reach(item,'a',[-.16,1.2,.56],three),{aO:.3*see,aE:-.7*see},
        {sz:-.1*one+.12*two-.05*three,hz:-.16*one+.2*two-.1*three,hy:.24*arm+.12*see,hx:-.12*arm+.2*see-.08*arc(s,3.75,4.1),sy:.12*arm,px:.05*one-.05*two,la:.75*two,air:arc(s,2.42,2.75)*.12,py:-.05*three,
          eye:.9*arm+.3*see,eyeY:.8*arm-1.2*see,lid:three>.6?1:0,open:two>.5?1:three>.6?.45:see>.7?.55:0,wide:.5*see,emoDestello:flash})},
      {prop:R=>{const g=bag(R),n=held(R,g,'movil',1),u=g.userData,glass=paint((c,S)=>{const a=c.createLinearGradient(0,0,S,S);a.addColorStop(0,'#8fe3ff');a.addColorStop(1,'#ffb3d1');c.fillStyle=a;c.fillRect(0,0,S,S)},64);
        const rod=new THREE.Group(),m=new THREE.Group(),luz=new THREE.Group(),dark=mat('#2b2f3a');n.add(rod,m);u.vara=rod;u.pantalla=m;u.luz=luz;add(n,capsule(.042,.14),dark,[0,0,0],[],[.45,0,-.5],.1);add(rod,new THREE.CylinderGeometry(.024,.024,1,10),metal('#dfe5ea'),[0,.5,0],[],[],.18);
        // La pantalla mira hacia +z; por detrás, una cámara redonda y su luz.
        add(m,box(6),mat('#ff6b57'),[],[.15,.265,.038],[],.06);add(m,new THREE.PlaneGeometry(.25,.45),new THREE.MeshBasicMaterial({map:glass}),[0,0,.046]);
        add(m,new THREE.CylinderGeometry(.062,.062,.035,18),dark,[-.05,.14,-.044],[],[PI/2,0,0],.08);add(m,sphere(.028,10,8),flat('#bfeaff'),[-.05,.14,-.064],[1,1,.4]);add(m,sphere(.021,8,6),flat('#fff6cf'),[.06,.17,-.04],[1,1,.5]);
        luz.position.set(.06,.17,-.075);m.add(luz);add(luz,plump(starShape(8,.26,.09),.01,.004),flat('#fffbe0'));return g}}),
    // Malabares: tres frutas en cascada, las tres arriba a la vez con vuelta entera debajo… y la última, a la boca.
    malabares:clip(5,.33,(s,item,k)=>{
      const go=win(s,.35,2.75,.15),spin=glide(s,2.85,3.55),end=win(s,3.55,4.75,.2),c=s*TAU*1.25,lift=arc(s,2.55,2.95),chew=s>4.02&&s<4.6,p=item.prop;
      if(p)p.userData.s=s;
      const pump=side=>max(0,sin(c+(side<0?PI:0)));
      return sum(...['a','b'].map((w,i)=>{const side=i?1:-1,q=pump(side);return sum(reach(item,w,[side*(.34+.09*cos(c+(side<0?PI:0))),.98+.1*q+.2*lift,.47],k*(1-end)*(1-arc(s,2.9,3.5))),reach(item,w,[side*.68,1.16,.32],end))}),both({O:.5*arc(s,2.9,3.5)}),
        {ry:spin*TAU,air:arc(s,2.88,3.5)*.12+.02*abs(sin(c))*go,py:-.04*go-.06*arc(s,2.65,2.95),px:.03*sin(c)*go,sz:-.03*sin(c)*go,hy:.12*sin(c)*go,hx:-.12*go-.22*win(s,3.5,4.05,.15)+.08*(chew?1:0),eye:1.1*sin(c)*go,eyeY:1.2*go+1.4*win(s,3.5,4.05,.1),
          wide:.6*win(s,2.6,4,.15),open:s>3.62&&s<4.02?1:chew&&sin(s*22)>0?.4:0,lid:chew?.75:0})},
      {...turns(1),prop:(R,entry)=>{
        const g=new THREE.Group(),leaf=mat('#4fae4a'),stem=mat('#6b4a2b'),balls=[];entry.group.add(g);
        const fruit=make=>{const n=new THREE.Group();n.scale.setScalar(.001);g.add(n);make(n);balls.push(n)};
        fruit(n=>{add(n,sphere(.15,18,14),mat('#ff8a1f'),[],[1,.95,1],[],.06);add(n,sphere(.04,8,6),leaf,[.045,.135,0],[1.5,.4,.8],[0,0,.3],.1)});
        fruit(n=>{add(n,sphere(.15,18,14),mat('#8ccf3f'),[],[1,1,1],[],.06);add(n,capsule(.014,.05),stem,[0,.15,0],[],[0,0,-.3],.2);add(n,sphere(.03,8,6),flat('#e6ffc0'),[-.05,.06,.105],[1,1.5,.4])});
        fruit(n=>{add(n,sphere(.15,18,14),mat('#e2382f'),[],[1.03,.94,1.03],[],.06);add(n,capsule(.014,.05),stem,[0,.145,0],[],[0,0,.3],.2);add(n,sphere(.04,8,6),leaf,[.05,.15,0],[1.4,.4,.8],[0,0,.4],.1)});
        const hands=[V(),V()],mouth=V(),A=V();
        lead(g,()=>{
          const s=g.userData.s||0,back=INV.copy(entry.group.matrixWorld).invert();
          for(const i of [0,1]){palm(R,i,hands[i]).applyMatrix4(back);hands[i].y+=.1}
          mouth.set(0,-.27,.62).applyMatrix4(R.head.matrixWorld).applyMatrix4(back);
          balls.forEach((ball,i)=>{
            // Cada 0,4 s sale una de cada mano: 0,8 en el aire y 0,4 en la palma. Desde 2,7 s suben las tres juntas.
            const x=(s-.4-i*.4)/1.2,n=floor(x),q=(x-n)*1.2,hand=((i+3*n)%2+2)%2;let k=pop(s,.08+i*.06,4.8);
            if(s<.4+i*.4)ball.position.copy(hands[i%2]).add(A.set(0,i>1?.2:0,0));
            else if(s<2.7||(q>.8&&s<2.75)){const f=min(1,q/.8);if(f<1)ball.position.lerpVectors(hands[hand],hands[1-hand],f).add(A.set(0,5.4*f*(1-f),1.5*f*(1-f)));else ball.position.copy(hands[1-hand])}
            else{
              const f=glide(s,2.7,2.82),down=[3.62,3.72,4.02][i],h=min(1,(s-2.7)/(down-2.7)),goal=i<2?A.set(i?.68:-.68,1.24,.36):A.copy(mouth);
              ball.userData.from||=ball.position.clone();
              if(h<1){ball.position.lerpVectors(ball.userData.from,goal,h);ball.position.y+=(i<2?3.1:3.2)*h*(1-h);ball.position.z+=1.6*h*(1-h)}
              else if(i<2)ball.position.copy(hands[i]);else{ball.position.copy(mouth);k*=1-glide(s,4.02,4.12)}
            }
            if(s<2.7)ball.userData.from=null;
            ball.scale.setScalar(max(.001,k));ball.rotation.set(s*5+i,s*3,0);
          })});
        return g}}),
    // ---- Premios de nivel
    // Reverencia: un paso atrás, el brazo dibuja un círculo y se dobla hasta abajo mientras le caen flores.
    reverencia:clip(3.8,.655,(s,item,k)=>{
      const open=win(s,.15,1.1,.3),bow=glide(s,.85,1.35)*(1-glide(s,2.35,2.85)),up=win(s,2.45,3.5,.25),p=item.prop;
      if(p)p.userData.list.forEach((n,i)=>{const a=.95+i*.22,q=min(1,max(0,(s-a)/.6)),[x,z]=n.userData.home;size(n,pop(s,a-.05,3.7,.15));n.position.set(mix(x>0?1.45:-1.45,x,q),.07+1.5*(1-q)+1.9*q*(1-q)+thump(s,a+.6,13,8)*.08,z);n.rotation.set(1.35-1.35*(1-q),0,(x>0?1:-1)*(2.2-3.5*(1-q)))});
      return sum({bO:1.25*open+.15*up,bE:.1*open,bI:.25*open,aO:.9*open+1.15*bow+1.7*up,aS:.45*bow,aE:.2*bow},{bO:1.55*up},reach(item,'b',[-.12,.93,.42],bow),
        {ry:.42*bow+.1*open,sx:-.1*open+.72*bow-.08*up,hx:-.08*open-.1*bow-.1*up,sz:.05*open,py:-.07*bow,la:-.32*bow,air:arc(s,2.6,2.95)*.06,hz:-.08*open+.08*up,lid:bow>.4?1:0,open:up>.4?.75:0})},
      {prop:(R,entry)=>{
        const g=new THREE.Group(),green=mat('#3f9a4b');g.userData.list=[];entry.group.add(g);
        [[-.62,.4,'#ff5d73'],[.6,.34,'#ffc93c'],[-.95,.12,'#ffffff'],[.95,.06,'#ff5d73'],[.06,.5,'#c58bff']].forEach(([x,z,color],i)=>{
          const n=new THREE.Group(),petal=mat(color);n.userData.home=[x,z];n.scale.setScalar(.001);g.add(n);g.userData.list.push(n);
          add(n,capsule(.018,.26),green,[0,-.13,0],[],[],.2);add(n,sphere(.05,8,6),green,[.05,-.14,0],[1.2,.35,.6],[0,0,.6],.1);
          for(let j=0;j<5;j++)add(n,sphere(.065,10,8),petal,[cos(j*TAU/5)*.072,.05,sin(j*TAU/5)*.072],[1,.75,1],[],.08);add(n,sphere(.05,10,8),mat(i===1?'#8a5a2b':'#ffd84d'),[0,.09,0],[1,.7,1],[],.08)});
        return g}}),
    // De corazón: se lo saca del pecho, le late entre las manos y lo ofrece bien grande.
    corazon:clip(3.8,.6,(s,item,k)=>{
      const near=win(s,.1,1.5,.25),give=glide(s,1.3,1.65)*(1-glide(s,3.05,3.4)),beatAt=a=>arc(s,a,a+.16)+.7*arc(s,a+.2,a+.36),beat=beatAt(.65)+beatAt(1.95)+beatAt(2.55),r=.42+.1*beat*(1-give)+.62*give+.12*spring(s,1.6,17,5)+.1*beat*give,p=item.prop;
      if(p){size(p,pop(s,.4,3.55,.25)*r);p.position.set(0,mix(1.04,1.08,give),mix(.5,.6,give));p.rotation.set(-.05*give,sin(s*3)*.16,sin(s*3.2)*.07*give)}
      const w=mix(.13,.3,give)+.03*beat;
      return sum(reach(item,'a',[-w,mix(1.02,1,give),mix(.42,.5,give)],max(near*(1-give),give)),reach(item,'b',[w,mix(1.02,1,give),mix(.42,.5,give)],max(near*(1-give),give)),
        {sx:-.06*near+.12*give,hx:.16*near*(1-give)-.02*give,hz:-.12*near+.17*give,px:.05*sin(s*3.2)*give,sz:.05*sin(s*3.2)*give,py:-.03*beat*k,air:arc(s,1.35,1.75)*.1,lb:-.4*win(s,1.7,3,.2),eyeY:-1*near*(1-give),lid:give>.5&&s>2.4&&s<3.1?1:0,open:give>.5?.6:0})},
      {prop:R=>{const g=new THREE.Group();g.scale.setScalar(.001);R.upper.add(g);const move=g.position.set;g.position.set=function(x,y,z){return move.call(g.position,x,y-WAIST,z)};
        add(g,plump(heartShape(.29),.14,.05),mat('#ff3f63'),[],[],[],.055);add(g,sphere(.05,12,8),flat('#ffd3dc'),[-.17,.13,.14],[1.2,.75,.3],[0,0,.7]);return g}}),
    // Corriente alterna: una chispa le entra por una mano, le ondula brazos y hombros hasta la otra, vuelve y acaba en descarga.
    corriente:clip(4.4,.742,(s,item,k)=>{
      const go=glide(s,.55,1.55)-glide(s,1.75,2.75),out=win(s,.25,3,.25),fire=win(s,3,3.85,.12),load=win(s,2.72,3.05,.1),at=c=>Math.exp(-(((go-c)/.17)**2))*out,shake=sin(s*70)*fire,p=item.prop;
      if(p){p.userData.go=mix(go,.5,glide(s,2.76,2.95));size(p,pop(s,.3,3.95,.2)*(1+.12*sin(s*30)+.55*fire));p.rotation.z=s*7}
      return {aO:(.95+.45*at(.2)-.2*at(0))*out+1.75*fire,bO:(.95+.45*at(.8)-.2*at(1))*out+1.75*fire,aI:(1.15*at(0)-.85*at(.2))*out+.1*fire,bI:(1.15*at(1)-.85*at(.8))*out+.1*fire,...both({E:.2*out+.2*fire,S:-.12*out}),aY:.12*at(.35),bY:.12*at(.65),
        hz:.24*(at(.35)-at(.65))+shake*.05,hx:.1*at(.5)-.12*fire,px:.12*(at(.6)-at(.4))+shake*.02,sz:.12*(at(.65)-at(.35)),py:-.05*at(.5)-.12*load,air:.16*arc(s,3.02,3.5),oa:.38*fire,ob:.38*fire,hy:(go-.5)*.7*out,eye:(go-.5)*2.4*out,wide:.4*out+fire,open:fire>.3?1:at(.5)>.6?.6:0,bolts:fire}},
      {prop:R=>{
        const g=new THREE.Group();g.scale.setScalar(.001);R.upper.add(g);add(g,plump(starShape(6,.24,.1),.04,.03),mat('#ffd23c'),[],[],[],.08);add(g,sphere(.1,14,10),flat('#fffbe0'),[],[1,1,1]);
        const pts=[V(),V(),V(),V(),V(),V(),V()];
        return lead(g,()=>{const back=INV.copy(R.upper.matrixWorld).invert(),q=max(0,min(.999,g.userData.go||0))*6,i=floor(q);
          for(const [n,arm] of [[0,R.arms[0]],[6,R.arms[1]]]){palm(R,n?1:0,pts[n]).applyMatrix4(back);const d=n?-1:1;pts[n+d].set(0,0,.14).applyMatrix4(arm.fore.matrixWorld).applyMatrix4(back);pts[n+2*d].set(0,0,.2).applyMatrix4(arm.arm.matrixWorld).applyMatrix4(back)}
          pts[3].set(0,.4,.5);g.position.lerpVectors(pts[i],pts[i+1],q-i);g.position.z+=.05})}}),
    // ---- Bailes
    // Pasacalles: tambor a la barriga, paso corto a compás, redoble, vuelta y palillos arriba.
    pasacalles:clip(4,.3,(s,item,k)=>{
      const b=s*PI*2,st=sin(b),up=win(s,3.05,3.75,.12),roll=win(s,1.5,2.7,.15),hit=side=>max(0,sin(s*PI*(roll>.5?8:4)+(side>0?PI:0))),p=show(item,pop(s,.05,3.95));
      if(p){p.uno.rotation.set((1.75-.75*hit(-1))*(1-up),0,-.6*(1-up)-.25*up);p.dos.rotation.set((1.75-.75*hit(1))*(1-up),0,.6*(1-up)+.25*up)}
      const play=k*(1-up);
      return sum(...['a','b'].map((w,i)=>{const side=i?1:-1;return sum(reach(item,w,[side*.33,1.02+.15*hit(side),.45],play,{pole:[1,-.5,-.4]}),{[w+'O']:1.95*up,[w+'I']:.15*up})}),
        {la:.34*max(0,st)*k,lb:.34*max(0,-st)*k,px:st*.055*k,rz:-st*.035*k,sz:st*.05*k,py:-.03*abs(cos(b))*k,ry:glide(s,1.5,2.75)*TAU,hz:-st*.09*k,hy:.18*sin(b/2)*k,hx:.05*k,air:arc(s,3.02,3.4)*.13,open:up>.4?1:st>.5?.4:0,lid:up>.5?1:0})},
      {...turns(1),prop:R=>{const g=bag(R),n=thing(g,'tambor'),red=mat('#e2382f'),cream=mat('#fff4dc'),wood=mat('#c98a4b');n.position.set(0,.78,.58);n.rotation.x=.22;
        add(n,new THREE.CylinderGeometry(.25,.25,.24,26),red,[],[],[],.05);for(const y of [-.12,.12])add(n,ring(.25,.03),cream,[0,y,0],[],[PI/2,0,0],.05);add(n,new THREE.CylinderGeometry(.235,.235,.02,24),cream,[0,.13,0]);
        for(let i=0;i<7;i++){const a=(i-3)*.42;add(n,capsule(.011,.19),mat(GOLD),[sin(a)*.256,0,cos(a)*.256],[],[0,a,i%2?.4:-.4])}
        for(const [name,i] of [['uno',0],['dos',1]]){const m=held(R,g,name,i);add(m,capsule(.03,.3),wood,[0,.13,0],[],[],.14);add(m,sphere(.06,12,8),cream,[0,.32,0],[],[],.09)}
        return g}}),
    // Gallinero: aletea con los codos, picotea el suelo, escarba… y pone un huevo, muy digna.
    gallina:clip(4,.87,(s,item,k)=>{
      const dance=win(s,.1,2.4,.2),sit=win(s,2.2,3.02,.2),proud=win(s,3.02,3.8,.15),w=sin(s*TAU*2.5),peck=max(0,sin(s*PI*4))**2*dance,st=sin(s*PI*2),flap=dance+.35*sit+1.15*proud,p=show(item,pop(s,.05,3.95));
      if(p){for(const n of [p.uno,p.dos])size(n,glide(s,.1,.45)*(1-glide(s,3.65,3.95)));size(p.huevo,s>2.85?pop(s,2.85,3.95,.12):0);p.huevo.position.set(0,.17+thump(s,3,12,7)*.06,.5);p.huevo.rotation.z=spring(s,3,14,3.5)*.3}
      return {...both({O:(1.18+.36*w)*flap,I:(-.05-.38*w)*flap,S:-.1*k,E:.12*flap}),hx:.3*peck-.12*(1-peck)*dance+.12*proud,sx:.2*peck+.1*k,hy:.35*st*dance,hz:.12*st*dance,px:.06*st*dance+sin(s*45)*.018*sit,ry:.4*sin(s*PI)*dance,
        lb:-.55*arc(s,.95,1.2)-.55*arc(s,1.25,1.5),la:-.55*arc(s,1.7,1.95),py:-.06*k-.12*sit,sq:.12*sit-.1*arc(s,2.95,3.2),air:arc(s,2.98,3.3)*.24+.03*max(0,w)*proud,eye:sin(s*9)*sit,eyeY:-1.2*proud,wide:sit+.4*proud,frown:sit>.5?1:0,open:peck>.5?.4:proud>.4?1:0}},
      {prop:(R,entry)=>{
        // Alas: un abanico de plumas que va de la mano al hombro y sigue al brazo. El huevo va en el suelo, así que no se mueve con ella.
        const g=bag(R),rust=mat('#c0682f'),pale=mat('#ffdfae'),A=V();
        for(const [name,i,side] of [['uno',0,-1],['dos',1,1]]){
          const n=held(R,g,name,i);
          n.userData.aim=()=>{A.set(0,0,0).applyMatrix4(R.arms[i].arm.matrixWorld).applyMatrix4(INV.copy(g.matrixWorld).invert()).sub(n.position);n.rotation.set(0,0,Math.atan2(-side*A.y,-side*A.x))};
          [[.03,.27,-.4],[-.1,.31,-.14],[-.24,.28,.06],[-.36,.22,.2]].forEach(([x,h,a],j)=>{add(n,sphere(1,16,12),j%2?pale:rust,[side*x-side*sin(a)*h*.55,-h*.62,-.03-j*.012],[.135,h,.06],[0,0,-side*a],.07)})}
        const egg=new THREE.Group();egg.scale.setScalar(.001);entry.group.add(egg);g.userData.huevo=egg;add(egg,sphere(.17,20,16),mat('#fff3dc'),[],[.88,1.12,.88],[],.06);add(egg,sphere(.035,8,6),flat('#ffffff'),[-.05,.08,.13],[1,1.5,.4]);
        return withFloor(g,egg)}}),
    // Paso del cangrejo: pinzas en alto y carrerilla de lado, primero hacia allá y luego hacia acá.
    cangrejo:clip(4,.28,(s,item,k)=>{
      const x=.42*glide(s,.35,1.2)-.84*glide(s,1.6,2.55)+.42*glide(s,2.9,3.6),run=win(s,.3,1.25,.1)-win(s,1.55,2.6,.1)+win(s,2.85,3.65,.1),go=abs(run),w=s*TAU*3,st=sin(w),snap=s*TAU*(1.5+1.5*(1-go)),p=show(item,pop(s,.05,3.95));
      if(p)for(const [n,side,ph] of [[p.uno,-1,0],[p.dos,1,PI]]){const o=.5+.5*sin(snap+ph);n.rotation.set(-.15,0,side*(-.12+.1*st*go));n.userData.a.rotation.z=.1+.34*o;n.userData.b.rotation.z=-.1-.34*o}
      return {gx:x,oa:.26*max(0,st)*go,ob:.26*max(0,-st)*go,py:(-.11-.02*st)*k,air:.03*abs(st)*go,aO:(.92+.12*st)*k,bO:(.92-.12*st)*k,aI:1.05*k,bI:1.05*k,...both({S:-.25*k,E:.05*k}),sx:.06*k,sz:run*.1*k+.05*sin(snap/2)*(1-go)*k,hz:-run*.12*k,hy:-run*.3*k,eye:run*1.4,rz:-run*.04,wide:.5*go,open:go<.4&&sin(snap)>.2?.5*k:0}},
      {prop:R=>{const g=bag(R),red=mat('#f0482f'),pale=mat('#ffb08a');for(const [name,i,side] of [['uno',0,-1],['dos',1,1]]){
        const n=held(R,g,name,i);n.userData={y:.02};add(n,sphere(.13,16,12),red,[0,.02,0],[1,.9,.85],[],.06);
        for(const [key,d,r,h] of [['a',-1,.105,.21],['b',1,.08,.17]]){const j=new THREE.Group();j.position.set(d*.03,.06,0);n.add(j);n.userData[key]=j;const e=d*side;add(j,sphere(1,16,12),red,[d*.075,h*.85,0],[r,h,.09],[0,0,d*.12],.07);for(const y of [.6,1,1.4])add(j,sphere(.024,8,6),pale,[d*.075-d*r*.92,h*y*.9,0])}}
        return g}}),
    // Zombi con ritmo: brazos al frente, se le cae uno, se lo vuelve a subir de un tirón y remata girando a trompicones.
    zombi:clip(4.6,.2,(s,item,k)=>{
      const b=s*PI*1.8,st=sin(b),fallA=glide(s,1.05,1.2)*(1-glide(s,1.75,1.85)),fallB=glide(s,1.95,2.1)*(1-glide(s,2.65,2.75)),tick=floor(max(0,min(6,(s-2.85)/.22))),jerk=tick/6*TAU,dangle=x=>spring(s,x,13,3)*.5;
      return {aS:(-1.6+.12*st)*(1-fallA)*k+dangle(1.12)*fallA,bS:(-1.35-.12*st)*(1-fallB)*k+dangle(2.02)*fallB,aO:-.1*k,bO:-.05*k,aE:.15*k,bE:(.1-.25*max(0,st))*k,aI:.1*st*k,bI:.1*st*k,ry:-.38*k+jerk,
        hz:(.3*st-.22*(fallB-fallA))*k,hx:.06*k+.16*(arc(s,1.75,2)+arc(s,2.65,2.9)),hy:(.12+.2*(fallB-fallA))*k,sz:(-.12*st+.14*(fallB-fallA))*k,sx:.1*k,px:.08*st*k,rz:-.05*st*k,py:(-.04-.05*abs(st))*k,la:.22*max(0,st)*k,lb:.22*max(0,-st)*k,
        eye:(1.2*(fallB-fallA)+.3)*k,lid:.42*k,open:st>.1?.75*k:.35*k,frown:k>.5?1:0}},turns(1)),
    // Muñeco hinchable: ondea de lado a lado, se le va el aire hasta doblarse y vuelve a subir de golpe.
    hinchable:clip(4.4,.17,(s,item,k)=>{
      const down=glide(s,1.95,2.5)*(1-glide(s,2.72,2.86)),on=k*(1-down),w=s*TAU*1.15,up=s>2.8?Math.exp(-(s-2.8)*3)*cos((s-2.8)*17):0;
      return {aO:(1.75+.5*sin(w-.6))*on+.15*down,bO:(1.75-.5*sin(w-.6))*on+.15*down,aI:(.25+1*sin(w-1.7))*on,bI:(.25-1*sin(w-1.7))*on,aS:.3*cos(w*1.5)*on-.75*down,bS:-.3*cos(w*1.5)*on-.75*down,...both({E:.25*on+.2*down,Y:.05*on}),
        sz:.36*sin(w)*on,rz:.09*sin(w+.5)*on,hz:.36*sin(w-1)*on,px:.1*sin(w+.6)*on,sx:.16*cos(w*1.5)*on+.72*down,hx:-.12*on+.3*down,py:-.12*down,sq:-.1*on+.12*down-.14*up+.03*sin(s*24)*on,air:0,hy:.25*sin(w*.5)*on,wide:.8*on,open:on>.4?1:.3*down,lid:down>.6?1:0}}),
    // Ritmo de coco: dos cocos con mango. Cadera a compás, los sube a los lados, da la vuelta y los hace chocar.
    cocos:clip(4.8,.15,(s,item,k)=>{
      const b=s*PI*2,st=sin(b),sh=sin(s*PI*8),low=win(s,.15,1.75,.2),high=win(s,1.7,3.35,.2),hit=win(s,3.3,4.5,.18),c=abs(cos((s-3.3)*PI*2.1)),p=show(item,pop(s,.05,4.75));
      if(p){p.uno.rotation.set(-.35+.3*sh,0,.35*low+.1*high+.15*hit-.15*sh);p.dos.rotation.set(-.35-.3*sh,0,-.35*low-.1*high-.15*hit-.15*sh)}
      const arm=(w,side)=>sum(reach(item,w,[side*(.42+.05*st),1.02+side*.13*st+.04*side*sh,.46],low),{[w+'O']:(1.15+.22*side*st)*high,[w+'I']:(.95+.12*sh)*high,[w+'S']:-.2*high},reach(item,w,[side*(.17+.2*c),1.12,.47],hit));
      return sum(arm('a',-1),arm('b',1),{px:.1*st*k,rz:-.06*st*k,sz:.12*st*k,hz:-.12*st*k,py:(-.05-.03*abs(st))*k,ry:.35*sin(b/2)*(low+hit)+glide(s,1.85,3.1)*TAU,fa:.35*max(0,st)*k,fb:.35*max(0,-st)*k,hy:.2*sin(b/2)*k,hx:-.05*k,air:.05*abs(st)*high+arc(s,4.05,4.4)*.1,open:high>.5||hit>.5?.85:.45*low,lid:hit>.5&&c<.4?1:0,emoNotas:.9*k})},
      {...turns(1),prop:R=>{const g=bag(R),shell=mat('#8a5530'),dark=mat('#5d3519'),band=mat('#25c2a0'),wood=mat('#ffc857');for(const [name,i] of [['uno',0],['dos',1]]){
        const n=held(R,g,name,i);add(n,capsule(.032,.16),wood,[0,.02,0],[],[],.12);add(n,sphere(.17,20,16),shell,[0,.25,0],[1,1.05,1],[],.06);add(n,ring(.168,.024),band,[0,.25,0],[],[PI/2,0,0],.05);
        for(const [x,y] of [[-.05,.35],[.05,.35],[0,.3]])add(n,sphere(.021,8,6),dark,[x,y,.13],[1,1,.6])}
        return g}}),
    // Vals con la escoba: un, dos, tres. Se mece con su pareja, gira con ella y la deja caer en el último compás.
    vals:clip(5,.24,(s,item,k)=>{
      const b=s*TAU*.75,st=sin(b),rise=.5-.5*cos(b*2),spin=glide(s,1.45,3.35),dip=glide(s,3.5,3.85)*(1-glide(s,4.35,4.7)),p=show(item,pop(s,.05,4.95));
      if(p)p.escoba.rotation.set(-.04,-.25+.3*st*(1-dip),-.32-.08*st*(1-dip)-.55*dip);
      return sum(reach(item,'b',[.76+.06*dip,1.1-.08*dip,.26],k,{pole:[.8,-1,-.1]}),{aO:(.95+.12*st+.75*dip)*k,aI:(.35+.12*sin(b-.6))*k,aE:.1*k,aS:-.15*k},
        {ry:spin*TAU+.12*st*(1-dip)*k,gx:.2*sin(spin*TAU)*k-.2*dip,px:.1*st*k*(1-dip)+.09*dip,rz:-.05*st*k,sz:(.11*st*(1-dip)-.17*dip)*k,air:(.05*rise*(1-dip)+.03*arc(s,1.45,3.35))*k,py:(-.04*(1-rise)-.07*dip)*k,sx:.03*k,hz:(-.12*st*(1-dip)-.1*dip)*k,hx:-.04*k+.05*dip,hy:(.22+.1*st+.12*dip)*k,
          fa:.3*max(0,st)*k,fb:.3*max(0,-st)*k,oa:.42*dip,eye:.9*k,eyeY:-.3*dip,lid:spin>.05&&spin<.95||dip>.5?1:.3*k,open:dip>.4?.4:0,emoNotas:.9*k})},
      {...turns(1),prop:R=>{
        // La lleva boca arriba, cogida por el palo: el cepillo es la melena de su pareja, con lacito y todo.
        const g=bag(R),n=held(R,g,'escoba',1),straw=mat('#f3bf4d'),dark=mat('#c98d2b'),pink=mat('#ff5d8f');
        add(n,capsule(.036,1.02),mat('#3f8fd8'),[0,-.16,0],[],[],.1);add(n,lathe([[0,-.03],[.075,-.03],[.09,.05],[.15,.17],[.215,.33],[.2,.37],[0,.37]],18).center(),straw,[0,.57,0],[1,1,.62],[],.05);
        for(const x of [-.11,-.04,.04,.11])add(n,capsule(.011,.17),dark,[x*1.05,.62,.118-abs(x)*.25],[],[.25,0,-x*1.7]);add(n,ring(.09,.024),pink,[0,.43,0],[1,.7,1],[PI/2,0,0],.05);
        for(const d of [-1,1])add(n,sphere(.075,12,8),pink,[d*.09,.43,.09],[1,.72,.5],[0,0,d*.45],.08);add(n,sphere(.036,10,8),pink,[0,.43,.115],[],[],.1);
        return g}}),
    // Solo eléctrico: riff con la cabeza, dos botes con la guitarra y la nota final con el mástil al cielo.
    guitarra:clip(5,.83,(s,item,k)=>{
      const b=s*PI*2,st=sin(b),head=abs(st),hop=win(s,1.75,3.2,.15),top=glide(s,3.4,3.7)*(1-glide(s,4.5,4.85)),str=sin(s*PI*8),slide=.5+.5*sin(s*3.1),p=show(item,pop(s,.05,4.95)),tilt=.3+.14*top+.06*st*k*(1-top);
      // La guitarra va cruzada en la barriga; las manos se calculan sobre ella, así que nunca la sueltan.
      const cx=.12,cy=.9,ux=-cos(tilt),uy=sin(tilt),neck=mix(.4,.55,slide*(1-top));
      if(p){p.guitarra.position.set(cx,cy,.53);p.guitarra.rotation.set(-.08,.12,-tilt)}
      return sum(reach(item,'a',[cx+ux*neck,cy+uy*neck-.03,.53],k,{pole:[1,-.7,-.2]}),reach(item,'b',[cx+.14,cy+.03+.09*str,.62],k*(1-top),{pole:[1,-.2,-.5]}),{bO:1.85*top,bI:(.2+.12*sin(s*22))*top,bE:.15*top},
        {px:.07*st*k,sz:-.05*st*k+.09*top,sx:(.06+.07*head)*(1-top)*k-.2*top,hx:.24*head*(1-top)*(1-hop)*k-.2*top,hz:.1*st*(1-top)*k+.1*top,hy:-.22*k*(1-top),rz:-.03*st*k,py:(-.05-.03*head)*k-.06*top,oa:.22*hop*head+.24*top,ob:.22*hop*head+.24*top,
          ry:.45*sin((s-1.75)*PI*1.38)*hop,air:.2*hop*abs(sin((s-1.75)*PI*2))+arc(s,3.35,3.7)*.09,lid:top>.5?1:.3*k,open:top>.4?1:head>.75?.6*k:0,frown:hop>.6?1:0,bolts:win(s,3.68,4.5,.12),emoNotas:k*(1-top),dust:puff(s,3.7,.4)})},
      {prop:R=>{
        const g=bag(R),n=thing(g,'guitarra'),q=new THREE.Shape(),teal=mat('#19b5a5'),cream=mat('#fff1d6'),wood=mat('#a8683a'),steel=metal('#e8edf2'),black=mat('#23262e');
        // Cuerpo de riñón asimétrico, con golpeador en forma de rayo. El mástil sale hacia −x.
        q.moveTo(-.2,.1);q.bezierCurveTo(-.24,.24,-.06,.27,.02,.18);q.bezierCurveTo(.1,.13,.19,.3,.3,.2);q.bezierCurveTo(.4,.08,.37,-.2,.22,-.24);q.bezierCurveTo(.08,-.27,.06,-.15,-.03,-.17);q.bezierCurveTo(-.15,-.21,-.27,-.12,-.2,.1);
        add(n,plump(q,.05,.025),teal,[.06,0,0],[],[],.05);
        const z=new THREE.Shape();[[-.15,.07],[.06,.12],[.03,.02],[.2,.03],[-.02,-.15],[.01,-.04],[-.16,-.04]].forEach(([x,y],i)=>z[i?'lineTo':'moveTo'](x,y));z.closePath();add(n,plump(z,.008,.006),cream,[.05,-.01,.058]);
        add(n,box(6),wood,[-.42,.01,.035],[.31,.036,.026],[],.07);for(let i=0;i<6;i++)add(n,box(6),steel,[-.68+i*.085,.01,.064],[.006,.034,.006]);
        const h=new THREE.Shape();h.moveTo(.06,-.045);h.lineTo(-.08,-.05);h.lineTo(-.17,.0);h.lineTo(-.13,.09);h.lineTo(.0,.075);h.lineTo(.06,.045);h.closePath();add(n,plump(h,.03,.012),teal,[-.78,.02,.03],[],[],.07);
        for(const x of [-.86,-.8,-.74])add(n,sphere(.021,8,6),steel,[x,.115,.035]);for(const x of [-.03,.07])add(n,box(5),black,[x,.005,.074],[.022,.062,.014]);add(n,box(5),steel,[.19,0,.07],[.022,.075,.018]);
        for(const y of [-.018,0,.018])add(n,new THREE.CylinderGeometry(.0035,.0035,.92,5),steel,[-.27,y+.006,.088],[],[0,0,PI/2]);for(const [x,y] of [[.25,-.12],[.31,-.06]])add(n,sphere(.026,10,8),mat(GOLD),[x,y,.062],[1,1,.6],[],.1);
        return g}}),
    // Noche de estreno: arco de bombillas, bastón y chistera. Zapateado, patadas a los lados, giro y saludo final.
    claque:clip(5,.83,(s,item,k)=>{
      const b=s*PI*4,st=sin(b),tap=win(s,.35,1.85,.15),kick=win(s,1.8,3.05,.12),q=(s-1.85)*PI*1.68,left=max(0,sin(q))*kick,right=max(0,-sin(q))*kick,spin=glide(s,3,3.7),turn=win(s,2.98,3.75,.15),end=glide(s,3.65,3.9)*(1-glide(s,4.6,4.9)),slow=sin(b/2),p=item.prop?.userData;
      if(p){const on=pop(s,.05,4.95);size(p.baston,on);size(p.chistera,on);size(p.arco,glide(s,.05,.45)*(1-glide(s,4.6,4.95)));p.s=s;p.baston.rotation.set(.15*tap,0,(-1.35+.35*slow*tap-.2*kick)*(1-end)-.12*end);p.chistera.rotation.set(-.2*(tap+kick)-.2*end,0,.25*tap*slow+.5*(kick+turn)+.35*end)}
      return sum(reach(item,'a',[-.36+.06*slow,1.03,.46],tap),reach(item,'b',[.38+.06*slow,1.03,.46],tap),both({O:1.15*kick+.85*turn,I:.35*kick,E:.2*kick}),{aO:1.75*end,aI:.1*end,aE:.2*end},reach(item,'b',[.74,.96,.2],end),
        {zm:item.entry?.group?.parent?.isGroup&&window.innerWidth<window.innerHeight*.65?-.23*k:0,fa:.75*max(0,st)*tap,fb:.75*max(0,-st)*tap,la:.12*max(0,st)*tap,lb:.12*max(0,-st)*tap+.05*end,oa:.85*left,ob:.85*right+.4*end,px:.09*slow*tap+.09*(left-right)-.1*end,rz:.09*(left-right)-.03*slow*tap,sz:.1*slow*tap-.12*(left-right)-.13*end,air:.05*abs(st)*tap+.1*abs(sin(q))*kick+.1*arc(s,3.02,3.68),
          py:-.05*k-.03*end,ry:spin*TAU,hz:-.1*slow*tap+.12*(left-right)-.12*end,hy:.2*slow*tap-.3*(left-right)-.2*end,hx:-.08*k,sx:-.04*k,eye:-.6*(left-right),lid:end>.6&&s>4.15&&s<4.45?1:0,open:kick>.5||end>.5?1:.55*tap})},
      {...turns(1),prop:(R,entry)=>{
        const g=bag(R),black=mat('#262a38'),white=mat('#fff8ec'),gold=metal('#f6f6f6','or'),red=mat('#e2382f');
        const cane=held(R,g,'baston',1);add(cane,capsule(.03,.78),black,[0,-.36,0],[],[],.12);add(cane,capsule(.032,.05),white,[0,-.78,0],[],[],.1);add(cane,sphere(.065,14,10),gold,[0,.1,0],[],[],.09);add(cane,ring(.035,.013),gold,[0,.035,0],[],[PI/2,0,0]);
        const hat=held(R,g,'chistera',0);hat.userData={y:.04};add(hat,lathe([[0,-.02],[.28,-.02],[.295,.01],[.28,.035],[.165,.02],[.17,.12],[.205,.34],[.19,.36],[0,.36]],26).center(),black,[0,.17,0],[],[],.045);add(hat,new THREE.CylinderGeometry(.178,.172,.075,26,1,true),red,[0,.075,0]);
        // El arco va en el suelo, detrás: no gira con el cuerpo. Las bombillas corren de una en una, como en una marquesina.
        const arch=new THREE.Group(),lit=flat('#fff3b0'),dim=mat('#c9862b'),bulb=sphere(.07,10,8),bulbs=[];arch.position.set(0,0,-.62);arch.scale.setScalar(.001);entry.group.add(arch);g.userData.arco=arch;
        const curve=new THREE.CatmullRomCurve3(Array.from({length:15},(_,i)=>{const a=PI*(i/14);return new THREE.Vector3(-cos(a)*1.22,sin(a)**.62*2.8,0)}));
        add(arch,new THREE.TubeGeometry(curve,48,.075,8),red,[],[],[],0);for(let i=0;i<17;i++){const v=curve.getPointAt(.02+i*.06);bulbs.push(add(arch,bulb,dim,[v.x,max(.09,v.y),.085]))}
        lead(arch,()=>{const n=floor((g.userData.s||0)*9);bulbs.forEach((m,i)=>{m.material=(i+n)%3?dim:lit;m.castShadow=false})});
        return withFloor(g,arch)}})
  };

  // ---------- Adornos del lienzo: refuerzan el gesto, que ya se entiende sin ellos (en el Lobby y en el Salón no se pintan).
  const W=new THREE.Vector3(),spot=(item,at,i)=>{item.entry.parts.arms[i].hand.getWorldPosition(W);return at(W.x,W.y)};
  const effects=[
    // Rayitas de palmada entre las dos manos.
    {key:'emoPalmas',draw(c,{amount,U,line,at,item}){
      const [ax,ay]=spot(item,at,0),[bx,by]=spot(item,at,1),x=(ax+bx)/2,y=(ay+by)/2-.02*U;c.lineCap='round';
      for(const [color,w] of [[INK,3.6],[GOLD,1.9]]){c.strokeStyle=color;c.lineWidth=line*w;c.globalAlpha=min(1,amount*1.4);for(let i=0;i<6;i++){const a=-PI/2+(i-2.5)*.62;c.beginPath();c.moveTo(x+cos(a)*.24*U,y+sin(a)*.24*U);c.lineTo(x+cos(a)*(.28+.12*amount)*U,y+sin(a)*(.28+.12*amount)*U);c.stroke()}}}},
    // Flechas que vienen hacia él.
    {key:'emoVen',draw(c,{amount,U,line,at,t}){
      const [x0,y]=at(1.22,1.0),x=min(x0,c.canvas.width-.36*U);c.lineCap=c.lineJoin='round';
      for(let i=0;i<3;i++){const p=(t*1.6+i/3)%1,px=x+(.3-.62*p)*U,py=y-.1*p*U,r=.1*U;c.globalAlpha=amount*sin(p*PI);for(const [color,w] of [[INK,5],[GOLD,2.6]]){c.strokeStyle=color;c.lineWidth=line*w;c.beginPath();c.moveTo(px+r*.6,py-r);c.lineTo(px-r*.4,py);c.lineTo(px+r*.6,py+r);c.stroke()}}}},
    // Bocadillo de silencio.
    {key:'emoChis',draw(c,{amount,U,at,head,inked}){
      const [x0,y]=at(head.x-1.02,head.y+.5),r=.32*U*amount,x=max(x0,r*1.22);c.beginPath();c.ellipse(x,y,r*1.15,r*.72,0,.55,TAU+.1);c.lineTo(x+r*1.5,y+r*.75);c.closePath();inked(PAPER);c.fillStyle=INK;c.textAlign='center';c.textBaseline='middle';c.font=`900 ${r*.72}px system-ui,sans-serif`;c.fillText(tEmotes('Shhh'),x,y+r*.03)}},
    // Zetas que suben.
    {key:'emoZeta',draw(c,{amount,U,line,at,head,t}){
      c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
      for(let i=0;i<3;i++){const p=(t*.5+i/3)%1,[x,y]=at(head.x+.62+.42*p+.06*sin(p*9),head.y+.2+.75*p);c.globalAlpha=amount*min(1,sin(p*PI)*1.8);c.font=`900 ${(.2+.17*p)*U}px system-ui,sans-serif`;c.lineWidth=line*3.4;c.strokeStyle=INK;c.strokeText('Z',x,y);c.fillStyle='#8fd3ff';c.fillText('Z',x,y)}}},
    // Destello de la foto.
    {key:'emoDestello',draw(c,{amount,U,at,item,spiky,inked}){const m=item.prop?.userData.luz;if(!m)return;m.getWorldPosition(W);const [x,y]=at(W.x,W.y);spiky(x,y,(.2+.3*amount)*U,8,.42,.2);inked('#fffbe0',min(1,amount*1.6))}},
    // Notas que salen a los lados, a compás.
    {key:'emoNotas',draw(c,{amount,U,line,at,t}){
      const colors=[GOLD,'#ff5d73','#5cc8ff','#7fd36b'];
      for(let i=0;i<4;i++){
        const p=(t*.55+i/4)%1,side=i%2?1:-1,[x0,y]=at(side*(1.02+.3*p),1.5+1.15*p+.05*sin(t*6+i)),r=.082*U,x=max(r*1.8,min(c.canvas.width-r*2.6,x0));c.save();c.translate(x,y);c.rotate(.2*sin(t*4+i*2));c.globalAlpha=amount*min(1,sin(p*PI)*2);c.lineJoin=c.lineCap='round';
        const note=()=>{c.beginPath();c.moveTo(r*.85,0);c.lineTo(r*.85,-r*3);c.quadraticCurveTo(r*1.2,-r*2.1,r*2,-r*1.9)},dot=()=>{c.beginPath();c.ellipse(0,0,r*1.05,r*.8,-.35,0,TAU)};
        c.strokeStyle=c.fillStyle=INK;c.lineWidth=line*4.2;note();c.stroke();dot();c.lineWidth=line*2;c.fill();c.stroke();c.strokeStyle=c.fillStyle=colors[i];c.lineWidth=line*2;note();c.stroke();dot();c.fill();c.restore()}}}
  ];
  // El recuadro del duelo y de la búsqueda de rival es más estrecho (2:3): ahí se centran a la vez el personaje y lo que lleva
  // (x = cuánto se aparta) y se encogen lo justo (k) para que nada se corte.
  const TIGHT={reverencia:[.25,0],corriente:[.1,-.05],acercate:[.1,-.18],chiton:[.13,.14],gallina:[.13,-.04],cangrejo:[.25,0],hinchable:[.11,0],selfie:[.23,-.33],cocos:[.12,0],vals:[.19,-.15],guitarra:[.1,0],claque:[.2,0]};
  // En el Salón, en un móvil, la cámara va cerca: también se encogen los que llevan algo grande a un lado.
  const ROOM={selfie:.32,cangrejo:.32,vals:.22,reverencia:.2,gallina:.12};
  for(const [id,[k,x]] of Object.entries(TIGHT)){
    const c=clips[id],f=c.f;
    c.f=(u,t,item)=>{const p=f(u,t,item);const tight=item?.data?.mode==='full',z=tight?k:ROOM[id]&&item?.entry?.group?.parent?.isGroup&&window.innerWidth<window.innerHeight*.65?ROOM[id]:0;
      if(z){const w=win(u*c.d,0,c.d-.1,.25);p.zm=(1+(p.zm||0))*(1-z*w)-1;if(tight)p.gx=(p.gx||0)+x*w}return p};
  }
  return {clips,effects};
};
