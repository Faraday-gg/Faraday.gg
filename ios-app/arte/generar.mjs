// Pasa los SVG de esta carpeta a los PNG del catálogo de Xcode. Solo hace falta si cambia el dibujo.
//
//   node ios-app/arte/generar.mjs [carpeta de playwright]     (sin ella busca .qa/node_modules/playwright, que no está en Git)
//
// Usa el Chromium de Playwright como pincel; no es una dependencia del proyecto. Los PNG se escriben aquí y no con una
// captura para que el icono salga sin canal alfa (la App Store lo rechaza) y el tintado, en escala de grises de verdad.
import fs from 'node:fs';import path from 'node:path';import zlib from 'node:zlib';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
const aqui=path.dirname(fileURLToPath(import.meta.url)),catalogo=path.join(aqui,'../ios/App/App/Assets.xcassets');
const {chromium}=createRequire(import.meta.url)(path.resolve(process.argv[2]||path.join(aqui,'../../.qa/node_modules/playwright')));

// Canales: 1 gris, 3 color, 4 color con transparencia.
const PNG=[['icono','AppIcon.appiconset/icono.png',1024,3],['icono-oscuro','AppIcon.appiconset/icono-oscuro.png',1024,3],['icono-tintado','AppIcon.appiconset/icono-tintado.png',1024,1],
  ...[1,2,3].map(n=>['arranque',`Arranque.imageset/arranque${n>1?`@${n}x`:''}.png`,112*n,4])];

const trozo=(tipo,datos)=>{const b=Buffer.alloc(datos.length+12);b.writeUInt32BE(datos.length);b.write(tipo,4,'latin1');datos.copy(b,8);b.writeUInt32BE(zlib.crc32(b.subarray(4,-4)),b.length-4);return b};
function png(rgba,lado,canales){
  const fila=lado*canales,crudo=Buffer.alloc(fila*lado);
  for(let i=0,j=0;i<rgba.length;i+=4){
    if(canales<4&&rgba[i+3]!==255)throw Error('el icono no puede tener transparencia');
    if(canales===1&&(rgba[i]!==rgba[i+1]||rgba[i]!==rgba[i+2]))throw Error('el icono tintado solo admite grises');
    for(let c=0;c<canales;c++)crudo[j++]=rgba[i+c];
  }
  // Cada fila, con el filtro de PNG que la deja más pequeña.
  const filas=[];let anterior=Buffer.alloc(fila);
  for(let y=0;y<lado;y++){
    const linea=crudo.subarray(y*fila,(y+1)*fila);let mejor,menos=Infinity;
    for(let f=0;f<5;f++){
      const b=Buffer.alloc(fila+1);b[0]=f;let suma=0;
      for(let x=0;x<fila;x++){const a=x<canales?0:linea[x-canales],u=anterior[x],d=x<canales?0:anterior[x-canales],p=a+u-d,pa=Math.abs(p-a),pu=Math.abs(p-u),pd=Math.abs(p-d);
        const v=b[x+1]=linea[x]-[0,a,u,a+u>>1,pa<=pu&&pa<=pd?a:pu<=pd?u:d][f]&255;suma+=v<128?v:256-v}
      if(suma<menos){menos=suma;mejor=b}
    }
    filas.push(mejor);anterior=linea;
  }
  const cabeza=Buffer.alloc(13);cabeza.writeUInt32BE(lado);cabeza.writeUInt32BE(lado,4);cabeza[8]=8;cabeza[9]={1:0,3:2,4:6}[canales];
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),trozo('IHDR',cabeza),trozo('sRGB',Buffer.from([0])),trozo('IDAT',zlib.deflateSync(Buffer.concat(filas),{level:9})),trozo('IEND',Buffer.alloc(0))]);
}

const navegador=await chromium.launch();
try{
  const pagina=await navegador.newPage();
  for(const [origen,destino,lado,canales] of PNG){
    const svg=fs.readFileSync(path.join(aqui,origen+'.svg')).toString('base64');
    const puntos=await pagina.evaluate(async([svg,lado])=>{
      const dibujo=new Image(lado,lado);dibujo.src='data:image/svg+xml;base64,'+svg;await dibujo.decode();
      const lienzo=Object.assign(document.createElement('canvas'),{width:lado,height:lado}),c=lienzo.getContext('2d',{willReadFrequently:true});c.drawImage(dibujo,0,0,lado,lado);
      const datos=c.getImageData(0,0,lado,lado).data;let texto='';for(let i=0;i<datos.length;i+=32768)texto+=String.fromCharCode(...datos.subarray(i,i+32768));return btoa(texto);
    },[svg,lado]);
    const archivo=path.join(catalogo,destino),datos=png(Buffer.from(puntos,'base64'),lado,canales);
    fs.mkdirSync(path.dirname(archivo),{recursive:true});fs.writeFileSync(archivo,datos);console.log(`${destino} · ${lado} px · ${(datos.length/1024).toFixed(1)} KB`);
  }
}finally{await navegador.close()}
