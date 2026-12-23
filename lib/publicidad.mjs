// Anuncios laterales (columnas a izquierda y derecha en escritorio) con Google AdSense.
// Solo hay anuncios reales en producción y con las tres variables bien escritas; en cualquier otro caso
// (Preview, local, variables ausentes o mal formadas) los laterales muestran un anuncio simulado.
// Activarlo de verdad es poner las variables en Vercel (ver api/index.mjs), sin tocar código.
// personalized es siempre false: juegan menores (docs/decisiones/0027-cofres.md), solo anuncios no personalizados.
const CLIENT=/^ca-pub-\d{16}$/,SLOT=/^\d{6,12}$/;
// Identificador de Google en ads.txt (el mismo para todos los editores de AdSense).
const GOOGLE_CERT='f08c47fec0942fa0';

// env: objeto tipo process.env más production (booleano: true solo en el despliegue de producción).
export function adsConfig(env={}){
  const read=name=>typeof env[name]==='string'?env[name].trim():'';
  const off={provider:'ninguno',client:null,slots:{left:null,right:null},personalized:false};
  if(/^(1|true)$/i.test(read('ADS_DISABLED')))return off;
  const client=read('ADSENSE_CLIENT'),left=read('ADSENSE_SLOT_LEFT'),right=read('ADSENSE_SLOT_RIGHT');
  if(env.production===true&&CLIENT.test(client)&&SLOT.test(left)&&SLOT.test(right))return {provider:'adsense',client,slots:{left,right},personalized:false};
  return {...off,provider:'simulado'};
}

// Contenido de /ads.txt: la línea de Google en cuanto hay ADSENSE_CLIENT válido en producción (aunque falten los
// bloques: AdSense verifica el sitio con ads.txt antes de que se creen). Si no, null (la ruta responde 404).
// env: el mismo objeto que recibe adsConfig.
export function adsTxt(env={}){
  const read=name=>typeof env[name]==='string'?env[name].trim():'';
  const client=read('ADSENSE_CLIENT');
  if(env.production!==true||/^(1|true)$/i.test(read('ADS_DISABLED'))||!CLIENT.test(client))return null;
  return `google.com, ${client.slice(3)}, DIRECT, ${GOOGLE_CERT}
`;
}
