// Gestos de la cara. Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// Todo se dibuja con parches que siguen la curva de la cabeza: cada figura es un contorno en el plano de la cara (x, y) que se
// lleva a su superficie. Con «e» sale el mismo contorno más ancho, plano y hundido: es su línea de tinta.
export default kit=>{
  const {THREE,add,mat,metal,flat,sphere,ring,shade,onHead,rand,HEAD,INK,PAPER}=kit,PI=Math.PI,{a:A,b:B,c:C,n:N}=HEAD;
  const LADOS=[-1,1],LENGUA='#f2647c',FONDO='#6d1a2b',AGUA='#6cc6f5';

  // ——— Superficie ———
  const cara=(x,y,h=0)=>{
    const p=onHead(x,y),v=p.map((k,i)=>Math.sign(k)*Math.abs(k/[A,B,C][i])**(N-1)/[A,B,C][i]),l=Math.hypot(...v)||1;
    return p.map((k,i)=>k+v[i]/l*h);
  };
  // Lo mismo dando la vuelta a la cabeza: u = distancia hacia la oreja (0 = delante); para lo que llega a las patillas.
  const vuelta=(u,y,h=0)=>{
    const t=u/.6,s=Math.sin(t),c=Math.cos(t),q=(1-Math.min(.999,Math.abs(y/B))**N)**(1/N)*(Math.abs(s/A)**N+Math.abs(c/C)**N)**(-1/N),p=[s*q,y,c*q],v=p.map((k,i)=>Math.sign(k)*Math.abs(k/[A,B,C][i])**(N-1)/[A,B,C][i]),l=Math.hypot(...v)||1;
    return p.map((k,i)=>k+v[i]/l*h);
  };
  // ——— Figuras: (superficie, e) → [vértices, triángulos] ———
  // Franja entre dos líneas con los mismos puntos; h = separación, b = lo que abulta en el centro (pleno = anchura desde la que abulta del todo).
  const franja=(P,Q,h=.004,b=0,m=4,pleno=.03)=>(sup,e=0)=>{
    const v=[],t=[],k=P.length,H=h-(e?.006:0),pts=[P.map(p=>[...p]),Q.map(p=>[...p])];
    if(e){
      const n=k>>1;
      for(let i=0;i<k;i++){const [p,q]=[P[i],Q[i]];let dx=p[0]-q[0],dy=p[1]-q[1],l=Math.hypot(dx,dy);if(l<.004){dx=P[n][0]-Q[n][0];dy=P[n][1]-Q[n][1];l=Math.hypot(dx,dy)||1}pts[0][i]=[p[0]+dx/l*e,p[1]+dy/l*e];pts[1][i]=[q[0]-dx/l*e,q[1]-dy/l*e]}
      for(const [i,j] of [[0,1],[k-1,k-2]]){const c=s=>[(P[s][0]+Q[s][0])/2,(P[s][1]+Q[s][1])/2],[x,y]=c(i),[u,w]=c(j),l=Math.hypot(x-u,y-w)||1;for(const L of pts)L[i]=[L[i][0]+(x-u)/l*e,L[i][1]+(y-w)/l*e]}
    }
    let area=0;
    for(let i=0;i<k;i++)for(let j=0;j<=m;j++){
      const s=j/m,[p,q]=[pts[0][i],pts[1][i]],end=Math.min(1,Math.hypot(P[i][0]-Q[i][0],P[i][1]-Q[i][1])/pleno);
      v.push(...sup(p[0]+(q[0]-p[0])*s,p[1]+(q[1]-p[1])*s,H+(e?0:b)*Math.sin(PI*s)**.7*end));
    }
    for(let i=0;i<k-1;i++){const [p,q,r]=[pts[0][i],pts[1][i],pts[0][i+1]];area+=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])}
    for(let i=0;i<k-1;i++)for(let j=0;j<m;j++){const o=i*(m+1)+j,u=o+m+1;area>0?t.push(o,o+1,u,o+1,u+1,u):t.push(o,u,o+1,o+1,u,u+1)}
    return [v,t];
  };
  // Mancha: un contorno cerrado que se ve entero desde su centro (óvalos, corazones, estrellas, gotas).
  const mancha=(P,h=.004,b=0,m=4)=>(sup,e=0)=>{
    const k=P.length,v=[],t=[],H=h-(e?.006:0),cx=P.reduce((s,p)=>s+p[0],0)/k,cy=P.reduce((s,p)=>s+p[1],0)/k;let area=0;
    P.forEach((p,i)=>{const q=P[(i+1)%k];area+=p[0]*q[1]-q[0]*p[1]});
    v.push(...sup(cx,cy,H+(e?0:b)));
    for(let j=1;j<=m;j++)for(const [x,y] of P){const s=j/m,d=Math.hypot(x-cx,y-cy)||1,f=s*(1+e/d);v.push(...sup(cx+(x-cx)*f,cy+(y-cy)*f,H+(e?0:b)*Math.sqrt(1-s*s)))}
    const tri=(x,y,z)=>area>0?t.push(x,y,z):t.push(x,z,y);
    for(let i=0;i<k;i++){const n=(i+1)%k;tri(0,1+i,1+n);for(let j=0;j<m-1;j++){const o=1+j*k,u=o+k;tri(o+i,u+i,o+n);tri(o+n,u+i,u+n)}}
    return [v,t];
  };
  // Polígono libre (rayos): se parte en triángulos pequeños para que siga la curva.
  const poligono=(P,h=.008)=>(sup,e=0)=>{
    const V=P.map(p=>new THREE.Vector2(...p)),k=V.length;if(THREE.ShapeUtils.isClockWise(V))V.reverse();
    const W=e?V.map((p,i)=>{const a=p.clone().sub(V[(i+k-1)%k]).normalize(),b=V[(i+1)%k].clone().sub(p).normalize(),n=new THREE.Vector2(a.y+b.y,-a.x-b.x).normalize(),q=e/Math.max(.42,n.x*a.y-n.y*a.x);return p.clone().addScaledVector(n,q)}):V,v=[],t=[];
    const parte=(a,b,c,n)=>{if(!n){for(const p of [a,b,c]){t.push(v.length/3);v.push(...sup(p.x,p.y,h-(e?.006:0)))}return}const x=a.clone().lerp(b,.5),y=b.clone().lerp(c,.5),z=c.clone().lerp(a,.5);parte(a,x,z,n-1);parte(x,b,y,n-1);parte(z,y,c,n-1);parte(x,y,z,n-1)};
    for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(W,[]))parte(W[a],W[b],W[c],2);return [v,t];
  };
  // Rayo de cómic centrado en (x, y): l = media altura; g = anchura; giro en radianes.
  const rayo=(x,y,l,giro=0,g=1,vuelta=1)=>[[.16,1],[-.5,-.12],[-.06,-.12],[-.2,-1],[.52,.18],[.08,.18],[.46,1]].map(([u,w])=>{u*=l*g*vuelta;w*=l;return [x+u*Math.cos(giro)-w*Math.sin(giro),y+u*Math.sin(giro)+w*Math.cos(giro)]});
  // Trazo gordo de puntas redondas (o afiladas: punta = 1 al final, 2 en las dos).
  const curva=(P,k=16)=>new THREE.SplineCurve(P.map(p=>new THREE.Vector2(...p))).getPoints(k);
  const trazo=(P,w=.016,{h=.004,punta=0,k=16,recto=false}={})=>{
    const c=recto?P.flatMap((p,i)=>i<P.length-1?[0,.25,.5,.75].map(s=>new THREE.Vector2(p[0]+(P[i+1][0]-p[0])*s,p[1]+(P[i+1][1]-p[1])*s)):[new THREE.Vector2(...p)]):curva(P,k),n=c.length-1;
    let largo=0;const d=c.map((p,i)=>i?largo+=p.distanceTo(c[i-1]):0),L=[],R=[];
    c.forEach((p,i)=>{
      const q=c[Math.max(0,i-1)],r=c[Math.min(n,i+1)],l=q.distanceTo(r)||1,u=d[i]/largo;
      const fin=x=>x>=1?1:Math.sqrt(Math.max(0,1-(1-x)**2)),z=punta===2?Math.sin(PI*u)**.8:punta?Math.min(fin(d[i]/w),(1-u)**.75*1.15):Math.min(fin(d[i]/w+.12),fin((largo-d[i])/w+.12));
      const W=w*z,nx=-(r.y-q.y)/l*W,ny=(r.x-q.x)/l*W;L.push([p.x+nx,p.y+ny]);R.push([p.x-nx,p.y-ny]);
    });
    return franja(L,R,h,w*.75,4);
  };
  // Junta varias figuras del mismo color en una sola malla.
  const pinta=(padre,material,figuras,{sup=cara,tinta=0,ink}={})=>{
    const junta=e=>{const v=[],t=[];for(const f of figuras){const [p,q]=f(sup,e),o=v.length/3;for(const x of p)v.push(x);for(const i of q)t.push(i+o)}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(t);g.computeVertexNormals();return g};
    if(tinta)add(padre,junta(tinta),ink||flat(INK)).castShadow=false;
    const malla=add(padre,junta(0),material);malla.castShadow=false;return malla;
  };
  // ——— Contornos ———
  const ovalo=(x,y,rx,ry=rx,giro=0,k=22)=>Array.from({length:k},(_,i)=>{const t=i/k*2*PI,u=Math.cos(t)*rx,v=Math.sin(t)*ry;return [x+u*Math.cos(giro)-v*Math.sin(giro),y+u*Math.sin(giro)+v*Math.cos(giro)]});
  const corazon=(x,y,s,giro=0)=>Array.from({length:28},(_,i)=>{const t=i/28*2*PI,u=16*Math.sin(t)**3/16*s,v=(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))/15*s;return [x+u*Math.cos(giro)-v*Math.sin(giro),y+u*Math.sin(giro)+v*Math.cos(giro)]});
  const estrella=(x,y,r,k=5,dentro=.45,giro=0)=>Array.from({length:k*2},(_,i)=>{const t=PI/2+giro+i*PI/k,q=i%2?r*dentro:r;return [x+Math.cos(t)*q,y+Math.sin(t)*q]});
  const gota=(x,y,r)=>Array.from({length:20},(_,i)=>{const t=i/20*2*PI,s=Math.cos(t);return [x+Math.sin(t)*r*(s>0?1-s*.75:1),y+(s>0?s*1.75:s)*r]});
  // Zona entre dos funciones de x.
  const entre=(x0,x1,arriba,abajo,h=.004,b=0,k=18,m=4)=>{const X=Array.from({length:k+1},(_,i)=>x0+(x1-x0)*(.5-Math.cos(i/k*PI)/2));return franja(X.map(x=>[x,arriba(x)]),X.map(x=>[x,Math.min(arriba(x),abajo(x))]),h,b,m)};

  // ——— Boca ———
  // Un grupo inclinado como la barbilla: así puede girar al disgustarse sin despegarse. sup = su superficie, con (0, 0) en el centro.
  const abreBoca=(ctx,x=0,y=-.27,{frown=PI,h=0,diente=[.03,-.035]}={})=>{
    const g=new THREE.Group(),o=cara(x,y,h),m=cara(x,y,h+1).map((k,i)=>k-o[i]);g.position.set(...o);g.rotation.set(Math.atan2(-m[1],m[2]),Math.asin(m[0]),0);ctx.head.add(g);
    const giro=g.quaternion.clone().invert(),plano=(u,v)=>new THREE.Vector3(...cara(x+u,y+v*.93).map((k,i)=>k-o[i])).applyQuaternion(giro).z+h;
    const sup=(u,v,s=0)=>[u,v,(plano(u,v)+plano(-u,-v))/2+s];
    ctx.lips=g;g.userData={y:o[1],rz:0,frown};ctx.mouth=cara(x,y,h+.012);ctx.tooth=diente&&cara(x+diente[0],y+diente[1],h+.018);
    return (material,figuras,tinta=0)=>pinta(g,material,figuras,{sup,tinta,ink:ctx.ink});
  };
  const linea=(ctx,P,o={})=>abreBoca(ctx,o.x,o.y,{diente:null,...o})(ctx.ink,[trazo(P,o.w||.017)]);
  // Sonrisa abierta: fondo, dientes de arriba y lengua. w = media anchura, d = lo que baja, c = curva del borde de arriba.
  const abierta=(ctx,{x=0,y=-.25,w=.13,d=.13,c=.03,dientes=.04,lengua=true,frown=PI,sobra}={})=>{
    const boca=abreBoca(ctx,x,y,{frown,diente:[w*.38,-dientes*.5]}),techo=u=>c*(u/w)**2,suelo=u=>c-(d+c)*Math.sqrt(Math.max(0,1-(u/w)**2))**.85;
    boca(flat(FONDO),[entre(-w,w,techo,suelo,.006)],.016);
    if(lengua)boca(flat(LENGUA),[entre(-w*.62,w*.62,u=>Math.max(suelo(u),-d+d*.48*Math.sqrt(Math.max(0,1-(u/w/.62)**2))),suelo,.012)]);
    if(dientes)boca(flat(PAPER),[entre(-w*.93,w*.93,techo,u=>Math.max(suelo(u),techo(u)-dientes),.013)]);
    sobra?.(boca,{techo,suelo});return boca;
  };
  // Dientes apretados: una franja blanca con sus rayas.
  const apretada=(ctx,{x=0,y=-.26,w=.15,alto=.075,c=.045,rayas=5,frown=PI,sobra}={})=>{
    const boca=abreBoca(ctx,x,y,{frown,diente:[w*.36,.01]}),r=u=>Math.sqrt(Math.max(0,1-(u/w)**4)),medio=u=>c*(u/w)**2-c*.4,techo=u=>medio(u)+alto/2*r(u),suelo=u=>medio(u)-alto/2*r(u);
    boca(flat(PAPER),[entre(-w,w,techo,suelo,.007)],.016);
    const fino=[trazo([-.9,-.45,0,.45,.9].map(s=>[s*w,medio(s*w)]),.0055,{h:.012})];
    for(let i=1;i<rayas;i++){const u=-w+2*w*i/rayas;fino.push(trazo([[u,techo(u)],[u,(techo(u)+suelo(u))/2],[u,suelo(u)]],.0055,{h:.012,k:4}))}
    boca(flat('#8d95a3'),fino);sobra?.(boca,{medio,techo,suelo});return boca;
  };
  // Labios pintados, con su brillo.
  const labios=(ctx,color,{x=0,y=-.27,w=.085,g=1,c=.02,material,frown=PI}={})=>{
    const boca=abreBoca(ctx,x,y,{frown,diente:null}),m=u=>c*(u/w)**2,f=u=>Math.max(0,1-(u/w)**2);
    boca(material||mat(color),[entre(-w,w,u=>m(u)+g*(.036*f(u)**.8-.014*Math.exp(-((u/.016)**2))),m,.006,.014),entre(-w*.94,w*.94,m,u=>m(u)-g*.046*f(u)**.6,.006,.018)],.011);
    boca(ctx.ink,[trazo([[-w,m(w)],[-w*.4,m(w*.4)],[0,-.004],[w*.4,m(w*.4)],[w,m(w)]],.0085,{h:.014})]);
    if(!material)boca(flat('#ffffff',.75),[mancha(ovalo(w*.3,-.024*g,.017,.0075,.2,12),.027)]);return boca;
  };

  // ——— Ojos ———
  // capa: dibujo plano sobre el ojo, en radios del ojo (la altura ya compensa el estirado del 1,55).
  const capa=(ojo,r,P,material,piso=0,estira=1.55)=>{const s=new THREE.Shape(P.map(([x,y])=>new THREE.Vector2(x*r,y*r/estira)));const m=add(ojo,new THREE.ShapeGeometry(s),material,[0,0,r*(1+piso*.12)]);m.castShadow=false;return m};
  const ojo=(ctx,side,{r=.074,x=.215,y=-.04,base=ctx.ink,brillo=1,mira=0,by=.5,dibujo}={})=>{
    if(ctx.hidden)return null;
    const e=add(ctx.head,sphere(r,24,16),base,onHead(side*x,y,1.004),[1,1.55,.4]);e.castShadow=false;e.userData.x=e.position.x;e.userData.y=e.position.y;ctx.eyes.push(e);
    dibujo?.((P,m,piso)=>capa(e,r,P,m,piso),side,e);
    if(brillo){const b=flat('#ffffff');capa(e,r,ovalo(-.26+mira,by,.3*brillo,.36*brillo),b,4);if(brillo>1)capa(e,r,ovalo(.3+mira,-.62,.17*brillo,.2*brillo),b,4)}
    return e;
  };
  const ojos=(ctx,o={})=>LADOS.forEach(side=>ojo(ctx,side,typeof o==='function'?o(side):o));
  // Ojo con blanco: la pupila mira a (px, py).
  const blanco=(ctx,{pupila=.5,px=0,py=0,color=PAPER}={})=>(pon,side)=>{pon(ovalo(0,0,.86,1.36),flat(color),1);pon(ovalo(px,py,pupila,pupila*1.15),ctx.ink,2)};
  // Ojo de color: iris, pupila y reflejo bajo.
  const iris=(ctx,color,claro,pupila=.36)=>pon=>{pon(ovalo(0,-.06,.78,1.2),flat(color),1);pon(ovalo(0,-.5,.52,.6),flat(claro),2);pon(ovalo(0,-.02,pupila,pupila*1.5),ctx.ink,3)};
  // Ojo cerrado: arco hacia arriba (contento) o hacia abajo (dormido). No parpadea.
  const cerrado=(ctx,side,{alto=.05,w=.085,x=.215,y=-.04,g=.019,pest=0}={})=>{
    if(ctx.hidden)return;const c=side*x,L=[trazo([[c-w,y-alto*.5],[c-w*.55,y+alto*.25],[c,y+alto*.5],[c+w*.55,y+alto*.25],[c+w,y-alto*.5]],g)];
    for(let i=0;i<pest;i++){const s=.98-i*.42,px=c+side*w*s,py=y+alto*(.5-s*s),q=Math.sign(alto);L.push(trazo([[px,py],[px+side*(.042-i*.012),py+(alto>0?.026+i*.012:-.03-i*.008)]],.0115,{punta:1,k:5}))}
    pinta(ctx.head,ctx.ink,L);
  };
  const parpado=(ctx,side,{y=.055,x=.215,r=.074,giro=.16,alto=.075,material=ctx.skin}={})=>{if(ctx.hidden)return;const l=add(ctx.head,sphere(1,22,14),material,onHead(side*x,y,1.02),[r*1.32,alto,.042],[0,0,side*giro]);l.castShadow=false;ctx.lids.push(l)};
  // Raya de un párpado a medio cerrar: se esconde con él.
  const raya=(ctx,lados,y,w=.092)=>{if(!ctx.hidden)ctx.lids.push(pinta(ctx.head,ctx.ink,lados.map(s=>trazo([[s*.215-w,y+.007],[s*.215,y],[s*.215+w,y+.007]],.0125,{h:.036}))))};
  const pestanas=(ctx,{r=.074,x=.215,y=-.04,n=3,largo=.055,g=.0125,lados=LADOS,desde=.35,paso=.42}={})=>{
    if(ctx.hidden)return;const L=[];
    for(const side of lados)for(let i=0;i<n;i++){const t=desde+i*paso,u=Math.cos(t),v=Math.sin(t),px=side*(x+u*r*.9),py=y+v*r*1.42,l=largo*(1-i*.1);L.push(trazo([[px,py],[px+side*u*l*.6,py+v*l*.5],[px+side*u*l*.95,py+v*l*1.1]],g,{h:.014,punta:1,k:6}))}
    // Al parpadear, las pestañas del ojo abierto se esconden con el párpado.
    ctx.lids.push(pinta(ctx.head,ctx.ink,L));
  };
  // Raya del ojo con rabillo hacia fuera. Como las pestañas, se esconde al cerrar el ojo.
  const rabillo=(ctx,{r=.074,x=.215,y=-.04,g=.017,largo=.075,sube=.07,material=ctx.ink,h=.01}={})=>{
    if(ctx.hidden)return;ctx.lids.push(pinta(ctx.head,material,LADOS.map(side=>{const p=(u,v)=>[side*(x+u),y+v],R=r*1.55;return franja([p(-r*1.02,R*.42),p(-r*.6,R*.94),p(0,R*1.13),p(r*.65,R*.98),p(r*1.15,R*.7),p(r+largo,R*.35+sube)],[p(-r*.95,R*.3),p(-r*.6,R*.6),p(0,R*.8),p(r*.7,R*.5),p(r*1.02,R*.05),p(r+largo,R*.35+sube-.004)],h,g*.5)})));
  };
  // Cejas: alturas de dentro, del medio y de fuera.
  const cejas=(ctx,{y=.17,d=0,m=.02,f=0,w=ctx.fem?.0165:.021,x=.215,l=.09,lados=LADOS,color,h=.008}={})=>{
    const tinte=ctx.hair.vertexColors&&!color;
    return pinta(ctx.head,tinte?ctx.hair:flat(color||shade(ctx.hairHex,.6)),lados.map(s=>trazo([[s*(x-l),y+d],[s*x,y+m],[s*(x+l),y+f]],w,{h})),tinte?{tinta:.006,ink:ctx.ink}:{});
  };
  const coloretes=(ctx,{x=.37,y=-.19,rx=.075,ry=.05,color='#ff6f8f',o=.42}={})=>pinta(ctx.head,flat(color,o),LADOS.map(s=>mancha(ovalo(s*x,y,rx,ry),.005)));
  // Sombra de ojos: media luna de párpado que se ve también con el ojo cerrado.
  const sombra=(ctx,material,{r=.074,x=.215,y=-.04,sube=.06,fuera=.05,h=.004,lados=LADOS}={})=>pinta(ctx.head,material,lados.map(s=>{
    const R=Array.from({length:21},(_,i)=>(1-Math.cos(i/20*PI))/2),suelo=v=>y-r*.1+v*v*(r*.9+fuera*.35),X=v=>s*(x-r*1.3+v*(r*2.6+fuera));
    return franja(R.map(v=>[X(v),suelo(v)+(r*1.45+sube)*Math.sin(PI*v**.9)**.75]),R.map(v=>[X(v),suelo(v)]),h);
  }));
  // Refleja una lista de figuras hechas para el lado derecho.
  const espejo=hace=>LADOS.flatMap(hace);

  // ——— Pelo en la cara ———
  // Barba de patilla a patilla: la línea de dentro rodea la boca; la de fuera pasa bajo la oreja y la mandíbula. Va sobre «vuelta».
  const barba=(b=.045)=>{
    const media=P=>curva(P,22).map(p=>[p.x,p.y]),fuera=media([[0,-.552],[.3,-.55],[.6,-.525],[.8,-.43],[.875,-.27],[.845,-.08],[.8,.12]]),dentro=media([[0,-.405],[.1,-.385],[.155,-.3],[.2,-.215],[.36,-.235],[.55,-.225],[.68,-.1],[.745,.12]]);
    const entera=L=>[...L.slice(1).reverse().map(([x,y])=>[-x,y]),...L];return franja(entera(fuera),entera(dentro),.01,b,7,.2);
  };
  const bigote=({y=-.185,w=.19,alto=.06,cae=.03,b=.035}={})=>espejo(s=>[franja([0,.12,.3,.5,.7,.88,1].map(u=>[s*w*u,y+alto*(.42+.4*Math.sin(u*PI*.8))*(1-u**3)-cae*u*u]),[0,.12,.3,.5,.7,.88,1].map(u=>[s*w*u,y-alto*(.3+.65*Math.sin(u*PI*.75))*(1-u**4)-cae*u*u]),.014,b,6)]);

  // Trenza: bolas [radio, x, y, ancho, alto, giro] en una sola malla. Con gordo > 1 sale su línea de tinta (del revés).
  const cadena=(g,material,bolas,k,gordo=1)=>{
    const v=[],t=[],M=new THREE.Matrix4();
    for(const [r,x,y,w,h,z] of bolas){const s=sphere(r*k*gordo,14,10),o=v.length/3;s.applyMatrix4(M.compose(new THREE.Vector3(x*k,y,0),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,0,z)),new THREE.Vector3(w,h,.8)));v.push(...s.attributes.position.array);const q=s.index.array;for(let i=0;i<q.length;i+=3)gordo>1?t.push(q[i]+o,q[i+2]+o,q[i+1]+o):t.push(q[i]+o,q[i+1]+o,q[i+2]+o);s.dispose()}
    const m=new THREE.BufferGeometry();m.setAttribute('position',new THREE.Float32BufferAttribute(v,3));m.setIndex(t);m.computeVertexNormals();add(g,m,material).castShadow=false;
  };

  return {
    // ═══ Gratis ═══
    'sonrison':{draw(ctx){ojos(ctx);cejas(ctx,{y:.18,m:.03});apretada(ctx,{w:.17,alto:.09,c:.06,rayas:6})}},
    'risa':{draw(ctx){LADOS.forEach(s=>cerrado(ctx,s,{alto:.075,pest:2}));cejas(ctx,{y:.17,m:.03});coloretes(ctx);abierta(ctx,{w:.135,d:.15,y:-.23})}},
    'boquiabierto':{draw(ctx){ojos(ctx,{r:.092,brillo:0,dibujo:blanco(ctx,{pupila:.34})});cejas(ctx,{y:.24,m:.045,f:.01});const b=abreBoca(ctx,0,-.29,{frown:0,diente:null});b(flat(FONDO),[mancha(ovalo(0,0,.062,.085),.006)],.017);b(flat(LENGUA),[mancha(ovalo(0,-.045,.04,.028),.012)])}},
    'ojiplatica':{draw(ctx){ojos(ctx,{r:.094,brillo:1.15});pestanas(ctx,{r:.094,largo:.05});cejas(ctx,{y:.235,m:.04,f:.005,l:.07});coloretes(ctx,{y:-.22});const b=abreBoca(ctx,0,-.29,{frown:0,diente:null});b(mat('#e8657f'),[mancha(ovalo(0,0,.05,.058),.006,.01)],.012);b(flat(FONDO),[mancha(ovalo(0,-.002,.026,.034),.021)])}},
    'siesta':{draw(ctx){ojos(ctx,{y:-.055,brillo:.8,mira:.1,dibujo:pon=>pon(ovalo(0,-.55,.5,.5),flat('#3b4356'),1)});LADOS.forEach(s=>parpado(ctx,s,{y:.015,alto:.092,giro:-.1}));raya(ctx,LADOS,-.07);cejas(ctx,{y:.17,d:.015,m:.02,f:-.025});const b=abreBoca(ctx,.02,-.28,{frown:0,diente:null});b(flat(FONDO),[mancha(ovalo(0,0,.05,.032),.006)],.015)}},
    'cinco-minutos':{draw(ctx){LADOS.forEach(s=>cerrado(ctx,s,{alto:-.065,y:-.05,pest:3}));cejas(ctx,{y:.14,m:.02,f:-.012});coloretes(ctx,{o:.32});linea(ctx,[[-.055,.012],[-.02,-.012],[.02,.006],[.055,.012]],{frown:0});pinta(ctx.lips,flat(AGUA),[mancha(gota(.075,-.045,.026),.008,.012)],{sup:(x,y,h)=>[x,y,h-.004],tinta:.01,ink:ctx.ink});pinta(ctx.lips,flat('#ffffff'),[mancha(ovalo(.068,-.047,.006,.01,0,10),.024)],{sup:(x,y,h)=>[x,y,h]})}},
    'mosqueado':{draw(ctx){ojos(ctx,{r:.074,by:-.05});LADOS.forEach(s=>parpado(ctx,s,{y:.05,giro:.42,alto:.08}));cejas(ctx,{y:.125,d:-.05,m:.005,f:.055,w:.029,l:.1,h:.034});apretada(ctx,{w:.115,alto:.085,c:-.03,rayas:4,frown:0})}},
    'enfurrunada':{draw(ctx){ojos(ctx,{r:.076,by:0});LADOS.forEach(s=>parpado(ctx,s,{y:.055,giro:.36}));pestanas(ctx,{n:2});cejas(ctx,{y:.125,d:-.045,m:.005,f:.045,w:.022,h:.032});pinta(ctx.head,mat('#ff8d8d'),LADOS.map(s=>mancha(ovalo(s*.36,-.25,.095,.082),.004,.045,6)));pinta(ctx.head,flat('#ffffff',.6),LADOS.map(s=>mancha(ovalo(s*.36-.03,-.215,.02,.013,.5,12),.047)));linea(ctx,[[-.06,-.022],[0,.022],[.06,-.022]],{frown:0,w:.018,y:-.28})}},
    'guino':{draw(ctx){ojo(ctx,-1);cerrado(ctx,1,{alto:.06,w:.09,g:.021});cejas(ctx,{y:.2,m:.03,lados:[-1]});cejas(ctx,{y:.125,m:.012,lados:[1]});abierta(ctx,{x:.05,w:.105,d:.085,c:.035,dientes:.035,y:-.25})}},
    'guino-pestanas':{draw(ctx){ojo(ctx,1,{r:.08,brillo:1.05});pestanas(ctx,{r:.08,lados:[1]});cerrado(ctx,-1,{alto:-.055,pest:3,w:.09,g:.02});cejas(ctx,{y:.195,m:.03,lados:[1]});cejas(ctx,{y:.13,m:.02,lados:[-1]});coloretes(ctx);linea(ctx,[[-.085,.03],[-.045,-.012],[0,-.024],[.045,-.012],[.085,.03]],{});pinta(ctx.head,flat('#ff5b7f'),[mancha(corazon(-.415,.055,.042,.2),.006,.008)],{tinta:.011,ink:ctx.ink})}},
    'colorado':{draw(ctx){ojos(ctx,{r:.072,mira:.45});cejas(ctx,{y:.185,d:.035,m:.02,f:-.03});coloretes(ctx,{x:.36,y:-.185,rx:.11,ry:.07,o:.62,color:'#ff5a5a'});pinta(ctx.head,flat('#c93a48'),espejo(s=>[-1,0,1].map(i=>trazo([[s*.36+i*.042+.012,-.16],[s*.36+i*.042-.012,-.21]],.0075,{h:.009,k:4}))));linea(ctx,[[-.085,0],[-.05,.017],[-.017,-.012],[.017,.014],[.05,-.014],[.085,.008]],{frown:0,w:.015,y:-.28})}},
    'tierra-tragame':{draw(ctx){if(!ctx.hidden)pinta(ctx.head,ctx.ink,LADOS.map(s=>trazo([[s*.29,.03],[s*.15,-.035],[s*.29,-.1]],.02,{recto:true})));cejas(ctx,{y:.155,d:.03,m:.018,f:-.025});coloretes(ctx,{x:.335,y:-.185,rx:.135,ry:.07,o:.45});pinta(ctx.head,flat('#d9486b'),[-.36,-.31,.31,.36].map(x=>trazo([[x+.01,-.165],[x-.01,-.205]],.0075,{h:.009,k:4})));const b=abreBoca(ctx,0,-.32,{frown:0,diente:null});b(flat(PAPER),[entre(-.07,.07,x=>.028+.009*Math.sin(x*48),x=>-.026+.009*Math.sin(x*48),.007)],.014)}},
    'puchero':{draw(ctx){ojos(ctx,{r:.084,brillo:1.35,dibujo:pon=>pon(ovalo(0,-.75,.55,.42),flat('#5f8fc4'),1)});cejas(ctx,{y:.19,d:.05,m:.02,f:-.04,w:.022});const b=abreBoca(ctx,0,-.28,{frown:0,diente:null});b(ctx.ink,[trazo([[-.065,-.022],[-.03,.014],[0,.02],[.03,.014],[.065,-.022]],.017)]);b(mat('#e87f86'),[mancha(ovalo(0,-.036,.04,.018),.006,.014)],.009)}},
    'lagrimon':{draw(ctx){ojos(ctx,{r:.084,brillo:1.3,dibujo:pon=>pon(ovalo(0,-.75,.6,.45),flat('#5f8fc4'),1)});pestanas(ctx,{r:.084,n:2});cejas(ctx,{y:.19,d:.045,m:.02,f:-.035});coloretes(ctx,{o:.35,y:-.22});if(!ctx.hidden){pinta(ctx.head,mat(AGUA),[mancha(gota(.265,-.235,.046),.008,.03)],{tinta:.012,ink:ctx.ink});pinta(ctx.head,flat('#ffffff'),[mancha(ovalo(.25,-.24,.009,.016,0,12),.042)])}linea(ctx,[[-.075,-.02],[-.045,.012],[-.012,.004],[.02,.02],[.05,.008],[.075,-.022]],{frown:0,w:.016,x:-.02,y:-.29})}},

    // ═══ De pago ═══
    'lengua-fuera':{draw(ctx){ojo(ctx,-1,{r:.088,brillo:0,dibujo:blanco(ctx,{pupila:.4,px:.15})});ojo(ctx,1,{r:.066,brillo:0,dibujo:blanco(ctx,{pupila:.46,px:-.15})});cejas(ctx,{y:.24,m:.035,lados:[-1]});cejas(ctx,{y:.12,m:.02,lados:[1]});
      abierta(ctx,{w:.14,d:.09,y:-.2,lengua:false,frown:.2,sobra(b){b(mat(LENGUA),[mancha(ovalo(.025,-.115,.06,.095,.08),.014,.03,6)],.013);b(flat('#b93c56'),[trazo([[.022,-.06],[.03,-.15]],.0075,{h:.045,k:6})])}})}},
    'burlona':{draw(ctx){ojo(ctx,-1,{r:.082});pestanas(ctx,{r:.082,lados:[-1]});if(!ctx.hidden)pinta(ctx.head,ctx.ink,[trazo([[.29,.03],[.15,-.035],[.29,-.1]],.02,{recto:true})]);cejas(ctx,{y:.215,m:.035,lados:[-1]});cejas(ctx,{y:.13,d:-.02,m:.005,f:.02,lados:[1]});coloretes(ctx);
      const b=abreBoca(ctx,.01,-.24,{frown:.2,diente:null});b(mat(LENGUA),[mancha(ovalo(.035,-.06,.048,.066,.15),.007,.024,6)],.013);b(flat('#b93c56'),[trazo([[.03,-.025],[.042,-.085]],.0065,{h:.032,k:6})]);b(ctx.ink,[trazo([[-.11,.03],[-.055,-.008],[.01,-.012],[.07,-.002],[.115,.036]],.018,{h:.022})])}},
    'ceja-sospechosa':{draw(ctx){ojo(ctx,-1,{r:.076,mira:.2,by:-.05});ojo(ctx,1,{r:.08,mira:.2});parpado(ctx,-1,{y:.035,giro:.18,alto:.085});cejas(ctx,{y:.12,d:-.02,m:.005,f:.012,h:.034,w:.027,lados:[-1]});cejas(ctx,{y:.155,d:-.02,m:.055,f:.005,w:.027,lados:[1]});linea(ctx,[[-.07,-.012],[-.01,-.008],[.045,.004],[.08,.03]],{x:.03,y:-.235,frown:0});
      pinta(ctx.head,ctx.hair,[mancha([[-.07,-.425],[-.04,-.408],[0,-.403],[.04,-.408],[.07,-.425],[.075,-.45],[.055,-.485],[.025,-.515],[0,-.525],[-.025,-.515],[-.055,-.485],[-.075,-.45]],.01,.04,6)],{tinta:.012,ink:ctx.ink})}},
    'no-cuela':{draw(ctx){ojos(ctx,s=>({r:.082,brillo:0,dibujo:blanco(ctx,{pupila:.5,px:.32,py:-.25})}));LADOS.forEach(s=>parpado(ctx,s,{y:.045,r:.082,alto:.074,giro:0,material:mat('#8f7bd6')}));raya(ctx,LADOS,-.032,.1);pestanas(ctx,{r:.09,n:2,desde:.15,paso:.35});cejas(ctx,{y:.145,m:.01,lados:[-1],w:.019});cejas(ctx,{y:.185,m:.04,d:-.01,lados:[1],w:.019});labios(ctx,'#d9607a',{x:.05,w:.06,c:-.012,frown:0})}},
    'noche-examen':{draw(ctx){pinta(ctx.head,flat('#6b4a86',.6),LADOS.map(s=>mancha(ovalo(s*.215,-.155,.1,.058),.004)));ojos(ctx,{r:.086,brillo:0,dibujo:pon=>{pon(ovalo(0,0,.86,1.36),flat('#fff1ec'),1);pon(ovalo(0,-.1,.27,.32),ctx.ink,2)}});LADOS.forEach(s=>parpado(ctx,s,{y:.06,r:.086,giro:-.16,alto:.075}));if(!ctx.hidden)pinta(ctx.head,flat('#4a3163'),LADOS.map(s=>trazo([[s*.215-.075,-.195],[s*.215,-.222],[s*.215+.075,-.195]],.009,{h:.008,punta:2})));cejas(ctx,{y:.17,d:.03,m:.015,f:-.035});linea(ctx,[[-.09,.005],[-.055,-.012],[-.018,.012],[.02,-.01],[.055,.012],[.09,-.006]],{frown:0,y:-.3,w:.015})}},
    'cara-de-lunes':{draw(ctx){pinta(ctx.head,flat('#8a5a9c',.5),LADOS.map(s=>mancha(ovalo(s*.215,-.15,.095,.05),.004)));ojo(ctx,-1,{r:.078,brillo:.9,by:.05});ojo(ctx,1,{r:.078,brillo:.7,mira:.1});parpado(ctx,-1,{y:.05,giro:-.15});parpado(ctx,1,{y:.0,giro:-.05,alto:.1});raya(ctx,[1],-.093,.095);pestanas(ctx,{n:2,lados:[-1],desde:.1});cejas(ctx,{y:.19,m:.02,f:-.02,lados:[-1]});cejas(ctx,{y:.125,m:.012,f:-.02,lados:[1]});
      pinta(ctx.head,flat('#2f6fd6'),[trazo([[.33,-.2],[.37,-.165],[.355,-.225],[.4,-.185],[.385,-.245],[.43,-.205]],.0095,{h:.007,k:26})]);linea(ctx,[[-.06,-.018],[-.01,.01],[.055,-.006]],{x:-.02,frown:0,y:-.29});}},
    'bigote-feria':{draw(ctx){ojos(ctx,{r:.072});cejas(ctx,{y:.18,d:-.01,m:.04,f:-.005});linea(ctx,[[-.055,.014],[0,-.012],[.055,.014]],{y:-.31});
      pinta(ctx.head,ctx.hair,espejo(s=>[trazo([[s*.004,-.185],[s*.07,-.21],[s*.16,-.245],[s*.26,-.25],[s*.335,-.205],[s*.335,-.145],[s*.29,-.135],[s*.275,-.175],[s*.3,-.185]],.021,{h:.012,k:34,punta:1}),franja([0,.03,.07,.11,.15].map((x,i)=>[s*x,-.165-[.004,0,.008,.022,.045][i]]),[0,.03,.07,.11,.15].map((x,i)=>[s*x,-.165-[.04,.055,.062,.062,.055][i]]),.013,.022)]),{tinta:.011,ink:ctx.ink})}},
    'rabillo':{draw(ctx){sombra(ctx,flat('#f0a35e',.75),{r:.08,sube:.045,fuera:.06});rabillo(ctx,{r:.08,largo:.085,sube:.075});ojos(ctx,{r:.078,brillo:1.05,dibujo:iris(ctx,'#8a5426','#d0914b')});cejas(ctx,{y:.185,d:-.015,m:.035,f:.012,w:.019});coloretes(ctx,{y:-.17,x:.4,rx:.07,ry:.035,color:'#e8805a',o:.4});labios(ctx,'#c9705f',{w:.08})}},
    'bigoton':{draw(ctx){ojos(ctx,{r:.07});cejas(ctx,{y:.16,m:.03,f:-.02,w:.036,l:.105,color:ctx.hair.vertexColors?null:shade(ctx.hairHex,.75)});const b=abreBoca(ctx,0,-.325,{diente:null,frown:0});b(mat('#e08a84'),[mancha(ovalo(0,0,.06,.026),.006,.014)],.011);
      pinta(ctx.head,ctx.hair,bigote({w:.27,alto:.105,cae:.05,b:.06,y:-.195}),{tinta:.014,ink:ctx.ink});pinta(ctx.head,flat(shade(ctx.hairHex,.55)),espejo(s=>[.07,.135,.195].map((x,i)=>trazo([[s*x*.8,-.185-i*.012],[s*x,-.225-i*.013],[s*x*1.12,-.255-i*.012]],.0065,{h:.066-i*.007,punta:2,k:8}))))}},
    'labios-cereza':{draw(ctx){rabillo(ctx,{r:.074,largo:.045,sube:.05,g:.014});ojos(ctx,{r:.076});pestanas(ctx,{n:2,desde:.75,largo:.05});cejas(ctx,{y:.18,d:-.01,m:.035,f:0,w:.018});labios(ctx,'#d3122f',{w:.105,g:1.35,c:.03,y:-.28});pinta(ctx.head,flat('#3a2320'),[mancha(ovalo(.165,-.215,.013,.013,0,12),.006,.006)])}},
    'brackets':{draw(ctx){ojos(ctx,{r:.074});cejas(ctx,{y:.185,m:.03});apretada(ctx,{w:.175,alto:.105,c:.06,rayas:6,sobra(b,{medio}){const X=[-.118,-.059,0,.059,.118].map(x=>x*1.05),y=x=>medio(x)+.022;b(flat('#6d7889'),[trazo([-.155,-.08,0,.08,.155].map(x=>[x,y(x)]),.0065,{h:.017})]);b(metal('#e8eef7'),X.map(x=>mancha(ovalo(x,y(x),.0165,.0165,PI/4,4),.018,.006,2)),.0055);b(flat('#1f8df0'),X.map(x=>mancha(ovalo(x,y(x),.0075,.0075,0,8),.028,0,1)))}})}},
    'brackets-arcoiris':{draw(ctx){ojos(ctx,{r:.08,brillo:1.05});pestanas(ctx,{r:.08});cejas(ctx,{y:.19,m:.03});coloretes(ctx);const T=['#ff4f6d','#ff9d2e','#27b36a','#2f8df5','#9a5cf0'];
      abierta(ctx,{w:.155,d:.135,c:.035,y:-.225,dientes:.066,sobra(b,{techo}){const y=x=>techo(x)-.034;b(flat('#7b8596'),[trazo([-.128,-.065,0,.065,.128].map(x=>[x,y(x)]),.006,{h:.02})]);T.forEach((c,i)=>{const x=(i-2)*.052;b(flat(c),[mancha(ovalo(x,y(x),.018,.018,PI/4,4),.024,.004,2)])})}})}},
    'barba-lenador':{draw(ctx){ojos(ctx,{r:.072});cejas(ctx,{y:.165,m:.028,f:-.005,w:.031,l:.1});linea(ctx,[[-.065,.016],[0,-.014],[.065,.016]],{y:-.28,w:.017,h:.012});
      pinta(ctx.head,ctx.hair,[barba()],{sup:vuelta,tinta:.013,ink:ctx.ink});pinta(ctx.head,ctx.hair,bigote({w:.205,alto:.08,cae:.05,b:.05,y:-.185}),{tinta:.013,ink:ctx.ink});
      pinta(ctx.head,flat(shade(ctx.hairHex,.55)),espejo(s=>[[.09,-.46],[.23,-.4],[.36,-.3]].map(([x,y])=>trazo([[s*x,y+.03],[s*(x+.012),y],[s*(x-.004),y-.035]],.008,{h:.055,punta:2,k:8}))))}},
    'purpurina':{draw(ctx){sombra(ctx,mat('#b98cf0'),{r:.08,sube:.07,fuera:.06});ojos(ctx,{r:.08,brillo:1.05,dibujo:iris(ctx,'#5b3fa8','#a98cf5')});pestanas(ctx,{r:.084});cejas(ctx,{y:.215,m:.03,d:-.01});const az=rand(41),pol=metal('#f6f6f6','ho'),oro=metal('#f6f6f6','or'),puntos=[];
      for(const s of LADOS)for(let i=0;i<11;i++){const u=az(),v=az();puntos.push(mancha(ovalo(s*(.24+u*.21),-.155-v*.1+u*.05,.007+az()*.008,.007+az()*.008,0,8),.007,.004,2))}
      pinta(ctx.head,oro,puntos);pinta(ctx.head,pol,espejo(s=>[mancha(estrella(s*.4,-.1,.045,4,.36),.008,.012),mancha(estrella(s*.29,-.2,.034,4,.36),.008,.01)]),{tinta:.007,ink:flat('#6a3fb5')});labios(ctx,'#e06fb0',{w:.08})}},
    'enamorado':{draw(ctx){if(!ctx.hidden)for(const s of LADOS){const e=ojo(ctx,s,{r:.03,brillo:0,base:flat('#e8213f')});e.scale.z=.3;for(const [k,c,z] of [[.112,INK,.022],[.094,'#f0264a',.03]]){const m=capa(e,1,corazon(0,-.004,k),flat(c),0);m.position.z=z/.3}const b=capa(e,1,ovalo(-.036,.036,.017,.022,.5,14),flat('#ffffff'),0);b.position.z=.037/.3}
      cejas(ctx,{y:.215,m:.035,d:.01});coloretes(ctx,{y:-.21,o:.5});abierta(ctx,{w:.115,d:.1,c:.035,dientes:.035,y:-.25})}},
    'corazonada':{draw(ctx){sombra(ctx,flat('#ff9cc0',.75),{r:.088,sube:.04,fuera:.03});ojos(ctx,{r:.09,brillo:0,dibujo(pon){pon(corazon(0,-.05,.74),flat('#ff4f86'),1);pon(ovalo(-.34,.3,.17,.2),flat('#ffffff'),2)}});pestanas(ctx,{r:.09});cejas(ctx,{y:.215,m:.03});pinta(ctx.head,flat('#ff4f79'),LADOS.map(s=>mancha(corazon(s*.385,-.2,.062,s*-.15),.006,.01)),{tinta:.01,ink:flat('#b81f4e')});labios(ctx,'#ef3f75',{w:.075,g:1.15})}},
    'barba-trenzada':{draw(ctx){ojos(ctx,{r:.074,by:0});LADOS.forEach(s=>parpado(ctx,s,{y:.06,giro:.24}));cejas(ctx,{y:.14,d:-.03,m:.012,f:.025,w:.033,l:.1,h:.03});linea(ctx,[[-.055,0],[0,.004],[.055,0]],{y:-.27,frown:0,h:.012});
      pinta(ctx.head,ctx.hair,[barba(.055)],{sup:vuelta,tinta:.013,ink:ctx.ink});pinta(ctx.head,ctx.hair,bigote({w:.225,alto:.085,cae:.085,b:.055,y:-.18}),{tinta:.013,ink:ctx.ink});
      if(/trajes\/(espacio|buzo)-/.test(ctx.look.outfit||''))return; // no caben en un casco cerrado
      const oro=metal('#f6f6f6','or');
      for(const [x,n,k] of [[0,3,1],[-.2,2,.78],[.2,2,.78]]){
        const g=new THREE.Group(),y=-(n+.75)*.098*k,bolas=[[.085,0,0,1.1,.9,0]];g.position.set(x,-.53,x?.36:.43);ctx.head.add(g);ctx.sway.push(g);
        for(let i=1;i<=n;i++)bolas.push([.082-i*.007,i%2?.014:-.014,-i*.098*k,1,.85,i%2?.4:-.4]);bolas.push([.047,0,y-.05*k,.9,1.2,0]);
        cadena(g,ctx.ink,bolas,k,1.17);cadena(g,ctx.hair,bolas,k);add(g,ring(.044*k,.02*k),oro,[0,y,0],[1,1,1],[PI/2,0,0])}}},
    'un-ojo-de-cada':{draw(ctx){for(const [s,c] of [[-1,'#38c793'],[1,'#a45cf0']])sombra(ctx,mat(c),{r:.092,sube:.06,fuera:.075,lados:[s]});ojo(ctx,-1,{r:.092,brillo:1.05,dibujo:iris(ctx,'#12a875','#8ff0c4',.32)});ojo(ctx,1,{r:.092,brillo:1.05,dibujo:iris(ctx,'#7a35d8','#d3a4ff',.32)});rabillo(ctx,{r:.092,largo:.05,sube:.05,g:.014});pestanas(ctx,{r:.094,n:2,desde:.7});cejas(ctx,{y:.225,m:.035,d:-.01});abreBoca(ctx,0,-.28)(ctx.ink,[trazo([[-.08,.022],[-.03,-.014],[.03,-.012],[.085,.034]],.017)]);
      pinta(ctx.head,flat(PAPER),espejo(s=>[0,1,2].map(i=>mancha(ovalo(s*(.31+i*.045),-.16+i*.022,.012-i*.002,.012-i*.002,0,12),.007,.004,2))))}},
    'lince-feria':{draw(ctx){const nar=mat('#f58a1f'),cre=mat('#fff3d9'),pelo=x=>.012*Math.cos(x*70);
      pinta(ctx.head,nar,[entre(-.55,.55,x=>.03+.25*(1-(x/.55)**4)**.6+pelo(x),x=>.02-.31*(1-(Math.abs(x)/.55)**2.4)**.8+pelo(x),.005,0,56,10)],{tinta:.012,ink:ctx.ink});
      pinta(ctx.head,cre,[...LADOS.map(s=>mancha(ovalo(s*.2,-.02,.125,.155,s*-.15),.011)),mancha(ovalo(-.095,-.265,.135,.105,.12),.012,.012),mancha(ovalo(.095,-.265,.135,.105,-.12),.0125,.012)]);
      pinta(ctx.head,ctx.ink,[...espejo(s=>[trazo([[s*.5,.03],[s*.36,.0]],.02,{h:.012,punta:1,k:8}),trazo([[s*.5,-.06],[s*.37,-.07]],.02,{h:.012,punta:1,k:8}),trazo([[s*.45,-.15],[s*.34,-.135]],.018,{h:.012,punta:1,k:8}),trazo([[s*.07,.26],[s*.045,.13]],.019,{h:.012,punta:1,k:8}),...[0,1].map(i=>mancha(ovalo(s*(.13+i*.04),-.225-i*.03,.0085,.0085,0,8),.026,0,1))]),trazo([[0,.27],[0,.1]],.021,{h:.012,punta:1,k:8}),mancha([[-.05,-.145],[-.03,-.128],[.03,-.128],[.05,-.145],[.018,-.185],[-.018,-.185]],.024,.018)]);
      ojos(ctx,{r:.084,brillo:.8,dibujo:pon=>{pon(ovalo(0,0,.84,1.34),flat('#ffd23c'),1);pon(ovalo(0,0,.24,1.08),ctx.ink,2)}});cejas(ctx,{y:.2,d:-.03,m:.02,f:.03});
      const b=abreBoca(ctx,0,-.27,{h:.016,frown:0,diente:null});b(flat(PAPER),LADOS.map(s=>mancha([[s*.045,-.012],[s*.085,-.002],[s*.068,-.062]],.008,.004,3)),.008);b(ctx.ink,[trazo([[-.13,.024],[-.085,-.014],[-.035,-.01],[0,.03]],.0145,{h:.014}),trazo([[.13,.024],[.085,-.014],[.035,-.01],[0,.03]],.0145,{h:.014}),trazo([[0,.075],[0,.03]],.0115,{h:.014,k:5})])}},
    'mariposa':{draw(ctx){const ala=(s,k)=>[[.035,.02],[.09,.13],[.2,.2],[.35,.225],[.46,.18],[.475,.07],[.4,-.03],[.24,-.075],[.09,-.05]].map(([x,y])=>[s*(.25+(x-.25)*k),.06+(y-.06)*k]),baja=(s,k)=>[[.05,-.055],[.16,-.09],[.3,-.075],[.4,-.09],[.42,-.17],[.33,-.245],[.2,-.23],[.1,-.15]].map(([x,y])=>[s*(.26+(x-.26)*k),-.15+(y+.15)*k]),liso=P=>{const c=new THREE.SplineCurve([...P,P[0]].map(p=>new THREE.Vector2(...p)));return c.getPoints(36).slice(0,-1).map(p=>[p.x,p.y])};
      pinta(ctx.head,mat('#2f7df0'),LADOS.map(s=>mancha(liso(ala(s,1)),.007,0,7)),{tinta:.015,ink:ctx.ink});pinta(ctx.head,mat('#ff6fae'),LADOS.map(s=>mancha(liso(baja(s,1)),.0065,0,6)),{tinta:.014,ink:ctx.ink});
      pinta(ctx.head,mat('#7fd6ff'),LADOS.map(s=>mancha(liso(ala(s,.72)),.0095,0,6)));pinta(ctx.head,mat('#ffd0e4'),LADOS.map(s=>mancha(liso(baja(s,.6)),.0092,0,5)));
      pinta(ctx.head,flat('#ffffff'),espejo(s=>[[.42,.15,.015],[.445,.085,.012],[.36,.19,.013],[.375,-.15,.012],[.33,-.215,.011]].map(([x,y,r])=>mancha(ovalo(s*x,y,r,r,0,12),.013,0,2))));
      pinta(ctx.head,ctx.ink,[mancha(ovalo(0,-.03,.022,.1),.009,.002),...LADOS.map(s=>trazo([[0,.06],[s*.03,.15],[s*.085,.2],[s*.12,.175]],.0105,{h:.009,k:14}))]);
      ojos(ctx,{r:.076,brillo:1.05,dibujo:iris(ctx,'#1e4fa8','#69b7ff')});pestanas(ctx,{r:.08});labios(ctx,'#ff5a9d',{w:.08,y:-.31})}},
    'ojos-voltio':{draw(ctx){const placa=metal('#c9d4e4'),luz=flat('#4df3ff'),negro=flat('#0d1a2b');
      pinta(ctx.head,placa,[...espejo(s=>[franja([[s*.36,.07],[s*.42,.075],[s*.48,.07],[s*.52,.05]],[[s*.37,-.21],[s*.42,-.245],[s*.47,-.24],[s*.51,-.2]],.008,.01,6)])],{tinta:.012,ink:ctx.ink});
      pinta(ctx.head,ctx.ink,espejo(s=>[mancha(ovalo(s*.44,.03,.016,.016,0,12),.02,.004,2),mancha(ovalo(s*.44,-.18,.016,.016,0,12),.02,.004,2)]));pinta(ctx.head,luz,espejo(s=>[-.045,-.075,-.105].map(y=>trazo([[s*.41,y],[s*.475,y]],.0085,{h:.02,k:5}))));
      ojos(ctx,{r:.1,brillo:0,base:ctx.ink,dibujo(pon){pon(ovalo(0,0,.9,1.4),luz,1);pon(ovalo(0,0,.72,1.2),negro,2);pon([[.12,.86],[-.42,-.12],[-.06,-.12],[-.16,-.86],[.42,.16],[.06,.16]],flat('#fff27a'),3);pon(ovalo(-.36,.72,.12,.15),flat('#ffffff'),4)}});
      cejas(ctx,{y:.185,d:-.02,m:.02,f:.025,w:.026});
      const b=abreBoca(ctx,0,-.29,{frown:PI,diente:null}),w=.15,r=u=>Math.sqrt(Math.max(0,1-(u/w)**6)),m=u=>.045*(u/w)**2;b(negro,[entre(-w,w,u=>m(u)+.042*r(u),u=>m(u)-.042*r(u),.006)],.015);b(luz,[-.11,-.066,-.022,.022,.066,.11].map((x,i)=>{const h=[.012,.02,.027,.027,.02,.012][i];return trazo([[x,m(x)-h],[x,m(x)+h]],.0125,{h:.012,k:5})}))}},
    'mirada-estelar':{draw(ctx){const oro=metal('#f6f6f6','or');sombra(ctx,mat('#2b3a9e'),{r:.096,sube:.065,fuera:.085});rabillo(ctx,{r:.096,largo:.095,sube:.085,material:oro,h:.011});
      ojos(ctx,{r:.1,brillo:0,dibujo(pon,s){pon(ovalo(0,0,.87,1.36),flat('#26308f'),1);pon(ovalo(0,-.6,.6,.62),flat('#7a4fe0'),1.7);pon(estrella(0,0,.8,5,.46),flat('#ffd84a'),2.6);pon(ovalo(-.14,.2,.13,.16),flat('#ffffff'),3.6);pon(ovalo(.45,.85,.1,.12),flat('#ffffff'),3.6);pon(ovalo(-.42,-.85,.08,.1),flat('#ffffff'),3.6)}});
      pestanas(ctx,{r:.1,n:2,desde:.8,largo:.05});cejas(ctx,{y:.225,m:.03,d:-.01});
      const Z=[[.3,-.17],[.36,-.215],[.43,-.17],[.47,-.1]];pinta(ctx.head,flat('#ffffff',.9),espejo(s=>[trazo(Z.map(([x,y])=>[s*x,y]),.0055,{h:.006,recto:true})]));pinta(ctx.head,oro,espejo(s=>Z.map(([x,y],i)=>mancha(estrella(s*x,y,[.026,.034,.026,.03][i],4,.42),.01,.008,3))),{tinta:.006,ink:flat('#26308f')});
      labios(ctx,'',{w:.085,g:1.1,material:oro})}},

    // ═══ De nivel ═══
    'alto-voltaje':{draw(ctx){const oro=metal('#f6f6f6','or');
      pinta(ctx.head,oro,espejo(s=>[poligono(rayo(s*.42,-.12,.165,s*.5,.8,s),.014)]),{tinta:.013,ink:ctx.ink});
      ojos(ctx,{r:.08,brillo:1,dibujo:iris(ctx,'#0f9fd8','#8df4ff',.3)});cejas(ctx,{y:.155,d:-.03,m:.012,f:.045,w:.026});apretada(ctx,{w:.14,alto:.075,c:.055,rayas:5,y:-.3})}},
    'chispa-dorada':{draw(ctx){const oro=metal('#f6f6f6','or');sombra(ctx,mat('#19b7c9'),{r:.084,sube:.06,fuera:.05});
      pinta(ctx.head,oro,espejo(s=>[poligono(rayo(s*.425,.055,.15,s*-.75,.72,s),.014),mancha(estrella(s*.4,-.13,.04,4,.36),.012,.01),mancha(estrella(s*.32,-.2,.027,4,.36),.012,.008)]),{tinta:.012,ink:ctx.ink});
      rabillo(ctx,{r:.084,largo:.03,sube:.03});ojos(ctx,{r:.084,brillo:1.05,dibujo:iris(ctx,'#d98a00','#ffe36b',.3)});pestanas(ctx,{r:.084,n:2,desde:.95,largo:.045});cejas(ctx,{y:.225,m:.03,d:-.012});labios(ctx,'#e2564f',{w:.08,g:1.1})}},
    'hueso-contento':{draw(ctx){const hueso=mat('#fbf7ea'),luz=flat('#7dff9a');
      pinta(ctx.head,hueso,[franja(...[1,-1].map(q=>Array.from({length:37},(_,i)=>{const u=-Math.cos(i/36*PI),z=Math.sin(i/36*PI)**.62;return q>0?[.53*u,.02+.29*z]:[(.53-.17*z)*Math.sign(u)*Math.abs(u)**.8,.02-.535*z]})),.005,0,14)],{tinta:.014,ink:ctx.ink});
      pinta(ctx.head,ctx.ink,[...LADOS.map(s=>mancha(ovalo(s*.215,-.03,.135,.15,s*.12),.011,0,6)),...LADOS.map(s=>mancha([[s*.006,-.135],[s*.018,-.135],[s*.045,-.195],[s*.03,-.21],[s*.006,-.195]],.012,0,2)),trazo([[.09,.27],[.06,.21],[.1,.18],[.075,.13]],.009,{h:.011,recto:true}),...espejo(s=>[trazo([[s*.31,-.215],[s*.355,-.235],[s*.4,-.215]],.012,{h:.011,punta:2})])]);
      ojos(ctx,{r:.074,brillo:0,base:luz,dibujo:pon=>{pon(ovalo(0,0,.66,1.02),flat('#d9ffe2'),1);pon(ovalo(0,0,.3,.42),ctx.ink,2)}});cejas(ctx,{y:.2,m:.03,color:INK});
      const b=abreBoca(ctx,0,-.3,{frown:PI,h:.008,diente:null}),m=x=>.075*(x/.21)**2-.02;b(ctx.ink,[trazo([-.2,-.1,0,.1,.2].map(x=>[x,m(x)]),.0145,{h:.006,k:22}),...[-.15,-.1,-.05,0,.05,.1,.15].map(x=>trazo([[x+x*.12,m(x)+.04],[x-x*.12,m(x)-.04]],.0115,{h:.007,k:5}))])}},
    'escamas-sirena':{draw(ctx){const holo=metal('#f6f6f6','ho'),mar=mat('#18b5ac'),perla=mat('#fffaf2'),E=[],F=[];
      sombra(ctx,mat('#0f8f9c'),{r:.088,sube:.06,fuera:.06});
      // Escamas en filas, de la sien a la mejilla; las de fuera, holográficas.
      for(const s of LADOS)[[.5,.13,1],[.44,.17,0],[.52,.055,0],[.455,.09,1],[.385,.135,1],[.51,-.025,1],[.45,.01,0],[.5,-.1,0],[.44,-.07,1],[.38,-.12,0],[.46,-.16,1],[.4,-.195,0],[.33,-.165,1],[.34,-.235,1],[.27,-.205,0]].forEach(([x,y,k],i)=>(k?E:F).push(mancha(ovalo(s*x,y,.036,.036,0,14),.008+i*.0006,.008,3)));
      pinta(ctx.head,mar,F,{tinta:.008,ink:flat('#0b4f63')});pinta(ctx.head,holo,E,{tinta:.008,ink:flat('#0b4f63')});
      rabillo(ctx,{r:.088,largo:.045,sube:.055});ojos(ctx,{r:.09,brillo:1.05,dibujo:iris(ctx,'#0b7f9e','#7ff5df',.3)});pestanas(ctx,{r:.09,n:2,desde:.8});cejas(ctx,{y:.22,m:.03,d:-.01});
      pinta(ctx.head,perla,[[0,.235,.026],[-.055,.25,.018],[.055,.25,.018]].map(([x,y,r])=>mancha(ovalo(x,y,r,r,0,14),.008,r,4)),{tinta:.007,ink:flat('#0b4f63')});labios(ctx,'#f0607f',{w:.082,g:1.15})}}
  };
};
