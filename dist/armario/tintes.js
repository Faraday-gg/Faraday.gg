// Colores de pelo con más de un tono (degradados, mechas, metalizados). Ampliación del armario (decisión 0146): lo carga avatar3d.js cuando hace falta.
// tint(x,y,z) pinta cada vértice con el personaje quieto (cabeza centrada en y = 1,8). Se llama miles de veces: los colores se crean aquí y se reutilizan.
export default kit=>{
  const {THREE,tinted,seg}=kit,out=new THREE.Color(),C=hex=>new THREE.Color(hex),{sin,atan2}=Math;
  // Vuelta a la cabeza: 0 delante, ±π en la nuca.
  const around=(x,z)=>atan2(x,z+.04);
  // Reparte una lista de tonos entre 0 y 1, con paso suave de uno a otro.
  const blend=(tones,t)=>{const at=Math.min(.9999,Math.max(0,t))*(tones.length-1),i=at|0;return out.copy(tones[i]).lerp(tones[i+1],at-i)};
  // Manchas grandes de borde suave, de 0 a 1.
  const cloud=(x,y,z,k,s)=>.5+.25*(sin(x*k+s+sin(z*k*.7+s)*1.1)+sin(y*k*1.1-z*k*.8+s*2.3));
  // Mechas que bajan de la coronilla, unas anchas y otras finas; se deshacen arriba, donde se juntarían.
  const lock=(x,y,z,s)=>{const a=around(x,z);return seg(sin(a*8+s)*.6+sin(a*3+s*2)*.5+sin(y*3+a)*.15,-.05,.75)*(1-seg(y,2.3,2.5)*.5)};

  // Brillos propios: una bola pintada que dice qué color se ve según hacia dónde mira el pelo. Más claros que los de las prendas, para
  // que el pelo no se apague en los bordes. Cada uno se pinta una vez y lo comparten todos los avatares.
  const shines={};
  const shine=(name,stops)=>shines[name]||=(()=>{
    const S=128,data=new Uint8Array(S*S*4),tones=stops.map(([at,hex])=>[at,C(hex).convertLinearToSRGB()]),c=new THREE.Color();
    for(let i=0;i<S*S;i++){
      const u=(i%S)/S*2-1,v=(i/S|0)/S*2-1,d=Math.min(1,Math.hypot(u+.22,v-.34)/1.38);let n=1;while(n<tones.length-1&&d>tones[n][0])n++;
      c.copy(tones[n-1][1]).lerp(tones[n][1],seg(d,tones[n-1][0],tones[n][0]));data.set([c.r*255,c.g*255,c.b*255,255],i*4);
    }
    const map=new THREE.DataTexture(data,S,S);map.colorSpace=THREE.SRGBColorSpace;map.minFilter=map.magFilter=THREE.LinearFilter;map.needsUpdate=true;return map})();
  const polished=(name,stops)=>tinted(new THREE.MeshMatcapMaterial({matcap:shine(name,stops)}));

  const sal=[C('#45454c'),C('#85858b'),C('#d2d0cb')],sol=[C('#7a4c2c'),C('#93613a')],miel=C('#f3cb74'),
    mango=C('#ff9d2e'),mora=C('#6a2f9e'),raiz=[C('#4a1f3d'),C('#c23f78'),C('#ffa9bf')],
    ocaso=[C('#ffd25e'),C('#ff8a4c'),C('#ee4f7c'),C('#5b2d8c')],iris=[C('#ff9fb4'),C('#ffc58f'),C('#fff0a0'),C('#a8ecb8'),C('#9dd6ff'),C('#c9b2ff'),C('#ff9fb4')],
    lava=[C('#2b1c22'),C('#3a1a1e'),C('#c4200f'),C('#ff6a14'),C('#ffd84a')],noche=C('#17265c'),velo=[C('#8f5cf0'),C('#2fc4d6'),C('#46f2a0')],
    cosmos=[C('#1b1546'),C('#3c2391'),C('#b23cc0'),C('#ff86c4')],azul=C('#38b6ff'),nacar=[C('#ffe0ec'),C('#fffaf0'),C('#d9f5ee'),C('#e2e2ff'),C('#ffe0ec')],
    oro=[C('#ffd24a'),C('#ffe06a'),C('#fff0ae')];

  return {
    // Canas en las sienes y repartidas por el resto.
    'sal-pimienta':{tint(x,y,z){return blend(sal,seg(Math.abs(x),.42,.68)*(1-seg(y,1.85,2.2))*.6+lock(x,y,z,.4)*.42)}},
    'mechas-sol':{tint(x,y,z){return blend(sol,seg(y,1.5,2.2)).lerp(miel,lock(x,y,z,1.3)*.9)}},
    'mango-mora':{tint(x){return out.copy(mango).lerp(mora,seg(x,-.02,.02))}},
    'raices-frambuesa':{tint(x,y){return blend(raiz,1-seg(y,1.45,2.3))}},
    'atardecer':{tint(x,y,z){return blend(ocaso,seg(y+sin(around(x,z)*3)*.05,1.3,2.35))}},
    'arcoiris-nube':{tint(x,y,z){return blend(iris,seg(x*.8+(y-1.8)*.35,-.75,.75))}},
    // Roca oscura arriba y lava que asoma en lenguas y arde en las puntas.
    'volcan':{tint(x,y,z){return blend(lava,1.12-seg(y,1.3,2.5)+(cloud(x,y,z,3.9,1.2)-.5)*.7)}},
    // Cortinas de luz que caen sobre la noche: verdes abajo, violetas arriba.
    'aurora':{tint(x,y,z){const wave=sin(x*5+z*2.4+sin(y*3)*.9)*.55+sin(z*4.6-x*2+y*1.8+1)*.45;return blend(velo,1-seg(y+wave*.12,1.7,2.4)).lerp(noche,1-seg(wave,-.5,.3))}},
    'nebulosa':{tint(x,y,z){const gas=cloud(x,y,z,4.2,2.1);return blend(cosmos,seg(gas,.12,.92)).lerp(azul,seg(cloud(z,x,y,4.6,5),.66,.9)*.85)}},
    'nacar':{material:()=>polished('nacar',[[0,'#ffffff'],[.2,'#ffffff'],[.42,'#e9e4f0'],[.56,'#ffffff'],[.78,'#d9d2e6'],[1,'#a79fc0']]),tint(x,y,z){return blend(nacar,.5+.5*sin(x*2.6+y*3.4+z*1.8))}},
    'oro-liquido':{material:()=>polished('oro',[[0,'#ffffff'],[.13,'#fffbe8'],[.3,'#f6dfa8'],[.45,'#cf9f52'],[.55,'#ffffff'],[.66,'#f0cd86'],[.86,'#b98238'],[1,'#80501c']]),tint(x,y,z){return blend(oro,cloud(x,y*1.3,z,4,.7))}}
  };
};
