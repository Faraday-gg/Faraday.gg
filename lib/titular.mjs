// Los datos de quien está detrás de Faraday.gg (responsable de los datos y vendedor de Plus). El repositorio es público, así
// que solo existen en variables de entorno: LEGAL_NOMBRE, LEGAL_NIF, LEGAL_DOMICILIO, LEGAL_CORREO y LEGAL_TELEFONO.
//   titularFromEnv: los lee. `publicable` = están los cuatro que piden las páginas legales. `missing` = los que faltan para
//   vender, que son los cinco: el teléfono solo es obligatorio para cobrar.
//   rellenarLegales: los escribe, escapados, en los huecos de una página de dist/legal/. Sin los cuatro, la deja como está.
const CAMPOS={nombre:'LEGAL_NOMBRE',nif:'LEGAL_NIF',domicilio:'LEGAL_DOMICILIO',correo:'LEGAL_CORREO',telefono:'LEGAL_TELEFONO'};
const HUECOS={'nombre o razón social del titular':'nombre',NIF:'nif',domicilio:'domicilio','correo de contacto':'correo','teléfono':'telefono'};
export const CORREO_VALIDO=/^[^\s@<>"'()\[\],;:\\]+@[^\s@<>"'()\[\],;:\\]+\.[^\s@<>"'()\[\],;:\\]+$/;
export const escapar=texto=>String(texto??'').replace(/[&<>"']/g,uno=>`&#${uno.charCodeAt(0)};`);

export function titularFromEnv(env=process.env){
  const datos={};
  for(const [campo,variable] of Object.entries(CAMPOS))datos[campo]=String(env[variable]||'').replace(/\s+/g,' ').trim();
  if(!CORREO_VALIDO.test(datos.correo))datos.correo='';
  if(!/\d{3}/.test(datos.telefono.replace(/\D/g,'')))datos.telefono='';
  const missing=Object.keys(CAMPOS).filter(campo=>!datos[campo]).map(campo=>CAMPOS[campo]);
  return {...datos,missing,publicable:missing.every(uno=>uno===CAMPOS.telefono)};
}

export function rellenarLegales(html,titular){
  if(!titular?.publicable)return html;
  return html.replace(/<span class="legal-pending">\[([^\]<]*)\]<\/span>/g,(hueco,nombre)=>{
    if(!Object.hasOwn(HUECOS,nombre))throw Error(`No sé qué poner en el hueco «${nombre}» de los textos legales`);
    return titular[HUECOS[nombre]]?escapar(titular[HUECOS[nombre]]):hueco;
  });
}
