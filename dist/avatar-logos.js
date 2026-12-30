// Marcas de la casa (decisión 0165): seis firmas inventadas para la tienda de Faraday, cada una con su logotipo, su letra y su
// manera de estampar. Todo está dibujado aquí, con trazos propios: ni nombres, ni logotipos, ni tipografías de nadie.
//   inercia     deporte. Una bola lanzada y su estela.
//   calambre    cancha. Una onda cuadrada, la de la corriente que va a saltos. Su número es el 50, los hercios del enchufe.
//   porpoco     calle. Un aro abierto y la bola que se escapa por el hueco.
//   pararrayos  montaña. Una cumbre partida por un rayo.
//   hilo        Hilo de Cobre, taller. Un hilo enrollado: vale de costura y de bobina.
//   leyden      Casa Leyden, lujo. La botella de Leyden y las ramas doradas que deja una descarga.
// Un look las nombra «@marca» en la ropa (o «@marca/variante») y «marca» en gorros, pantalones y calzado.
const TAU=Math.PI*2,INK='#1b1f27',ORO='#e0a93a',COBRE='#cf7a3d',PAPEL='#fff8ea';

// Letra propia: cada una es un trazo de 10 de alto. [ancho, dibujo]
const LETRAS={
  A:[8,'M0 10 4 0 8 10M1.7 6.6H6.3'],B:[6.2,'M3.2 4.8A2.4 2.4 0 0 0 3.2 0H0V10H3.6A2.6 2.6 0 0 0 3.6 4.8H0'],C:[8.3,'M8.3 1.25A5 5 0 1 0 8.3 8.75'],
  D:[8,'M0 0V10H3A5 5 0 0 0 3 0Z'],E:[5.8,'M5.8 0H0V10H5.8M0 5H4.8'],H:[7.4,'M0 0V10M7.4 0V10M0 5H7.4'],I:[0,'M0 0V10'],L:[5.4,'M0 0V10H5.4'],
  M:[9,'M0 10V0L4.5 6.6 9 0V10'],N:[7.6,'M0 10V0L7.6 10V0'],O:[10,'M5 0A5 5 0 1 0 5 10A5 5 0 1 0 5 0Z'],P:[6.4,'M0 10V0H3.4A3 3 0 0 1 3.4 6H0'],
  R:[6.6,'M0 10V0H3.4A3 3 0 0 1 3.4 6H0M3 6 6.6 10'],S:[6.5,'M6.2 1.6C5.4.5 4.4 0 3.2 0 1.4 0 .3 1.1.3 2.5.3 5.6 6.5 4.2 6.5 7.4 6.5 9 5.2 10 3.3 10 1.9 10 .7 9.4 0 8.2'],
  Y:[8,'M0 0 4 5 8 0M4 5V10'],' ':[3,'']
};
const ancho=(texto,gap)=>[...texto].reduce((suma,una)=>suma+LETRAS[una][0]+gap,-gap);
// Escribe centrado en el origen, con «w» de ancho en total. peso = grosor del trazo; cae = inclinación.
function letras(c,texto,color,w,{peso=2,gap=2.6,cae=0,punta='round'}={}){
  const total=ancho(texto,gap)+peso,k=w/total;c.save();c.transform(k,0,-cae*k,k,0,0);c.translate(-(total-peso)/2,-5);
  c.strokeStyle=color;c.lineWidth=peso;c.lineCap=c.lineJoin=punta==='round'?'round':'miter';if(punta!=='round')c.lineCap='butt';
  for(const una of texto){c.stroke(new Path2D(LETRAS[una][1]));c.translate(LETRAS[una][0]+gap,0)}
  c.restore();return k*10;
}
const linea=(c,puntos)=>{c.beginPath();puntos.forEach(([x,y])=>c.lineTo(x,y))};
const disco=(c,x,y,r)=>{c.beginPath();c.arc(x,y,r,0,TAU);c.fill()};
// Aro abierto por arriba a la derecha: por ahí se escapa el tiro de Por Poco.
const aro=(c,x,y,r,w,medio=.58)=>{c.lineWidth=w;c.lineCap='butt';c.beginPath();c.arc(x,y,r,medio-Math.PI/4,TAU-medio-Math.PI/4);c.stroke()};
// Deja sin pintar un círculo (o lo que dibuje «hueco») mientras se pinta lo demás.
function salvo(c,hueco,pinta){c.save();const zona=new Path2D();zona.rect(-400,-400,900,900);hueco(zona);c.clip(zona,'evenodd');pinta();c.restore()}

// Los logotipos, en un cuadro de 24 × 24 y de un solo color.
const SIMBOLOS={
  inercia(c,color){
    c.fillStyle=color;disco(c,17.4,12,5.6);
    for(const [x,r,t] of [[10.7,5.1,2.7],[6.1,4.3,1.9],[2.7,3.4,1.2]]){c.beginPath();c.arc(x+r*.55,12,r,Math.PI/2,Math.PI*1.5);c.ellipse(x+r*.55,12,r-t,r,0,Math.PI*1.5,Math.PI/2,true);c.fill()}
  },
  calambre(c,color){c.strokeStyle=color;c.lineWidth=3.5;c.lineJoin='miter';c.lineCap='butt';linea(c,[[.4,16.6],[6,16.6],[9,7.4],[14.6,7.4],[11.6,16.6],[17,16.6],[20,7.4],[23.6,7.4]]);c.stroke()},
  porpoco(c,color){c.strokeStyle=c.fillStyle=color;aro(c,9.9,14.1,7.6,3.7);disco(c,18.6,5.4,3.9)},
  pararrayos(c,color){c.fillStyle=color;linea(c,[[12.6,2],[.6,21.6],[9.3,21.6],[12.3,15.4],[8.4,14.2]]);c.fill();linea(c,[[14.4,5],[23.4,21.6],[11.9,21.6],[16.1,13],[12.1,11.8]]);c.fill()},
  hilo(c,color){
    c.strokeStyle=color;c.lineCap='round';c.lineWidth=2.5;for(let i=0;i<5;i++){linea(c,[[4.6+i*3.2,17.6],[6.6+i*3.2,6.4]]);c.stroke()}
    c.lineWidth=1.3;linea(c,[[.8,17.6],[4.6,17.6]]);c.stroke();linea(c,[[19.4,6.4],[23.2,6.4]]);c.stroke();
  },
  leyden(c,color){
    c.strokeStyle=c.fillStyle=color;disco(c,12,2.9,2.1);c.fillRect(11.35,4,1.3,4);c.beginPath();c.roundRect(8.2,7,7.6,2.1,.7);c.fill();
    const vaso=new Path2D('M9.2 9.1V10.3C7 11 6 12.2 6 14V21.2A1.4 1.4 0 0 0 7.4 22.6H16.6A1.4 1.4 0 0 0 18 21.2V14C18 12.2 17 11 14.8 10.3V9.1');c.lineWidth=1.25;c.stroke(vaso);
    salvo(c,zona=>zona.addPath(new Path2D('M13.2 13.6 9.6 18.3H11.8L10.9 21.6 14.4 16.9H12.2Z')),()=>c.fillRect(6,12.9,12,9.6));
  }
};
const TITULOS={inercia:['INERCIA',{peso:2.3,gap:3,cae:.24}],calambre:['CALAMBRE',{peso:2.5,gap:2.9,cae:.24,punta:'recta'}],pararrayos:['PARARRAYOS',{peso:2.2,gap:2.8,punta:'recta'}],
  hilo:['HILO DE COBRE',{peso:1.7,gap:3.2}],leyden:['LEYDEN',{peso:1,gap:6}]};
// «Por Poco» se escribe en dos pisos: la última O es la que falla, con el aro abierto y la bola fuera.
function porPoco(c,color,w,punto=color){
  const k=w/41,fila=(texto,y,x0)=>{let x=x0;for(const [i,una] of [...texto].entries()){c.save();c.translate(x,y);c.strokeStyle=color;c.fillStyle=punto;c.lineWidth=2.7;c.lineCap=c.lineJoin='round';
    if(texto==='POCO'&&i===3){aro(c,5,5,5,2.7);disco(c,10.5,-.5,2.5)}else c.stroke(new Path2D(LETRAS[una][1]));c.restore();x+=LETRAS[una][0]+3.1}};
  c.save();c.scale(k,k);c.rotate(-.07);fila('POR',-12.2,-14.6);fila('POCO',1.6,-20);c.restore();
}
export const MARCAS=Object.keys(SIMBOLOS);
export const simbolo=(c,marca,color)=>SIMBOLOS[marca]?.(c,color);
export const titulo=(c,marca,color,w,otro)=>marca==='porpoco'?porPoco(c,color,w,otro):letras(c,TITULOS[marca][0],color,w,TITULOS[marca][1]);
// El símbolo centrado en el origen, con «w» de ancho.
const sello=(c,marca,color,w)=>{c.save();c.scale(w/24,w/24);c.translate(-12,-12);simbolo(c,marca,color);c.restore()};

// ---------- Estampados que dan la vuelta a la prenda. Se dibujan en píxeles con la proporción real.
// Onda cuadrada tumbada: de x0 a x1, con «n» saltos de «alto».
export function onda(c,x0,x1,y,alto,n,color,grueso){
  const paso=(x1-x0)/n/2,puntos=[[x0,y+alto/2]];for(let i=0;i<n;i++){const x=x0+i*paso*2;puntos.push([x+paso*.86,y+alto/2],[x+paso*1.14,y-alto/2],[x+paso*1.86,y-alto/2],[x+paso*2.14,y+alto/2])}
  c.strokeStyle=color;c.lineWidth=grueso;c.lineJoin='miter';c.lineCap='butt';linea(c,puntos);c.stroke();
}
// Ramas de una descarga (figuras de Lichtenberg): nacen en (x, y) y se dividen. Con semilla: salen siempre igual.
export function descarga(c,x,y,rumbo,largo,grueso,color=ORO,semilla=7){
  let n=semilla;const azar=()=>(n=n*16807%2147483647)/2147483647;c.strokeStyle=color;c.lineCap=c.lineJoin='round';
  const rama=(x,y,a,l,w,hondo)=>{
    const puntos=[[x,y]],tramos=Math.max(2,Math.round(l/7)),hijas=[];
    for(let i=0;i<tramos;i++){a+=(azar()-.5)*.95;x+=Math.cos(a)*l/tramos;y+=Math.sin(a)*l/tramos;puntos.push([x,y]);if(hondo&&i&&azar()<.5)hijas.push([x,y,a+(azar()<.5?-1:1)*(.5+azar()*.6),l*(.35+azar()*.3)])}
    c.lineWidth=w;linea(c,puntos);c.stroke();for(const [hx,hy,ha,hl] of hijas)rama(hx,hy,ha,hl,Math.max(.7,w*.6),hondo-1);
  };
  rama(x,y,rumbo,largo,grueso,2);
}
// Tela con descargas para gorros, mangas y calzado, en un lienzo cuadrado.
export function telaLeyden(c,S,base,ramas=4,color=ORO){c.fillStyle=base;c.fillRect(0,0,S,S);for(let i=0;i<ramas;i++)descarga(c,(i+.5)*S/ramas,S*.9,-Math.PI/2+(i%2?.35:-.35),S*.6,S/70,color,11+i*37)}
// Pespunte: dos hilos de cobre paralelos.
const pespunte=(c,x0,x1,y,color,grueso=2)=>{c.save();c.strokeStyle=color;c.lineWidth=grueso;c.setLineDash([7,4]);for(const d of [-3,3]){linea(c,[[x0,y+d],[x1,y+d]]);c.stroke()}c.restore()};
// Cordillera en rayo: el borde de arriba de la franja de color de Pararrayos.
function sierra(c,S,y,H,color,filo){
  const puntos=[];for(let i=0;i<8;i++){const x=i*S/8;puntos.push([x,y+10],[x+S*.052,y-15],[x+S*.075,y+1],[x+S*.066,y+4])}puntos.push([S,y+10]);
  c.fillStyle=color;linea(c,[...puntos,[S,H],[0,H]]);c.fill();c.strokeStyle=filo;c.lineWidth=3.2;c.lineJoin='miter';linea(c,puntos);c.stroke();
}

// Estampa el torso de una prenda de marca. S × H = lienzo en proporción real; F(s) y B(s) = posición en el frente y en la espalda
// (s de -1 a 1); Y(v) = altura (0 = abajo). k = tamaño según el corte; tipo = camiseta, sudadera, chandal o baloncesto. tinta =
// color de los dibujos en una prenda con acabado: el brillo se come los de siempre.
export function estampar(c,marca,variante,{S,H,F,B,Y,tipo,k,main,trim,on,numero,tinta=''}){
  const en=(x,v,fn,giro=0)=>{c.save();c.translate(x,Y(v));if(giro)c.rotate(giro);fn();c.restore()},sudadera=tipo==='sudadera',chandal=tipo==='chandal',corto=!sudadera&&!chandal&&k<.8,oro=tinta?'#9a9a9a':ORO,cobre=tinta||COBRE,centro=sudadera?.49:corto?.47:.58,pecho=F(.46);
  if(marca==='inercia'){
    if(chandal){ // La bola cruza la barriga con una sola estela, que nace fina en el costado.
      const x=F(.4),y=Y(.34),r=27*k,cola=S*.33;c.fillStyle=trim;c.beginPath();c.moveTo(x,y-r);c.lineTo(x-cola,y-2);c.lineTo(x-cola,y+2);c.lineTo(x,y+r);c.fill();c.fillStyle=main;disco(c,x,y,r+6);c.fillStyle=trim;disco(c,x,y,r);
      en(pecho,.68,()=>sello(c,marca,on,44));en(B(0),.6,()=>{sello(c,marca,on,76);c.translate(0,36);titulo(c,marca,on,82)});
    }else{
      en(F(0),centro+(sudadera?0:.05),()=>{sello(c,marca,trim,(sudadera?84:112)*k);if(!sudadera){c.translate(0,40*k);titulo(c,marca,on,74*k)}});
      en(B(0),.66,()=>{titulo(c,marca,on,100*k);c.translate(0,26*k);sello(c,marca,trim,44*k)});
    }
  }
  if(marca==='calambre'){
    if(tipo==='baloncesto'){
      for(const s of [F(1),B(1)])onda(c,s-26,s+26,Y(.12),12,2,on,4);
      const alto=k<1?.52:.4;en(F(0),k<1?.79:.72,()=>titulo(c,marca,trim,96*k));en(F(0),alto,()=>numero('50',72*k)); // En mujer, más arriba: la falda tapa el bajo.
      en(B(0),.5,()=>numero('50',84*k));onda(c,0,S,Y(.12),13,12,trim,4.5);
    }else{
      const alto=sudadera?20:chandal?24:34*k;onda(c,0,S,Y(centro+(chandal?-.06:0)),alto,chandal?9:10,trim,(chandal?8:9)*Math.max(.8,k));
      if(chandal)en(pecho,.72,()=>titulo(c,marca,on,58));else if(!sudadera)en(F(0),centro-.2/k*.8,()=>titulo(c,marca,on,84*k));
      en(B(0),sudadera||chandal?.72:.8,()=>titulo(c,marca,on,92*k));
    }
  }
  if(marca==='porpoco'){
    if(variante==='diana'){ // Dos aros abiertos en el pecho y la bola que se sale por el hueco.
      en(F(0),corto?.42:.5,()=>{c.translate(-8*k,5*k);c.strokeStyle=trim;aro(c,0,0,58*k,17*k,.5);aro(c,0,0,28*k,15*k,.6);c.fillStyle=INK;disco(c,46*k,-46*k,20*k);c.fillStyle=PAPEL;disco(c,46*k,-46*k,15.5*k)});
      en(B(0),.6,()=>titulo(c,marca,trim,104*k,INK));
    }else{en(F(0),sudadera?.48:corto?.42:.56,()=>titulo(c,marca,trim,(sudadera?66:104)*k,on));en(B(0),.6,()=>sello(c,marca,trim,64*k))}
  }
  if(marca==='pararrayos'){
    sierra(c,S,Y(sudadera?.4:.34),H,trim,on);en(F(0),sudadera?.53:.66,()=>sello(c,marca,on,42*k));
    en(B(0),.72,()=>titulo(c,marca,on,104*k));en(B(0),.55,()=>sello(c,marca,tinta||trim,46*k));
  }
  if(marca==='hilo'){
    for(const v of sudadera?[.4,.92]:[.3,.9])pespunte(c,0,S,Y(v),cobre);
    en(F(0),sudadera?.5:.6,()=>{sello(c,marca,cobre,74*k);if(!sudadera){c.translate(0,34*k);titulo(c,marca,on,92*k)}});
    en(B(0),.7,()=>titulo(c,marca,cobre,112*k));en(B(0),.5,()=>sello(c,marca,cobre,66*k));
  }
  if(marca==='leyden'){
    // Las ramas suben desde el bajo por los costados y la espalda; el pecho queda para la botella.
    for(const [s,rumbo,largo,semilla] of [[-1.05,-1.3,.9,5],[-.6,-1.9,.42,23],[.62,-1.3,.45,41],[1.02,-1.65,.95,13]])descarga(c,F(s),Y(.02),rumbo,H*largo,3.4,oro,semilla);
    for(const [s,rumbo,semilla] of [[-.4,-1.7,67],[.35,-1.35,89]])descarga(c,B(s),Y(.02),rumbo,H*.8,3.2,oro,semilla);
    en(F(0),sudadera?.5:corto?.52:.66,()=>{sello(c,marca,trim,(sudadera?46:50)*k);if(!sudadera){c.translate(0,38*k);titulo(c,marca,trim,86*k)}});
    en(B(0),.74,()=>titulo(c,marca,trim,96*k));
  }
}
