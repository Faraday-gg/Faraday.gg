// Los datos de quien está detrás de Faraday.gg (responsable de los datos y vendedor de Plus). El repositorio es público, así
// que solo existen en variables de entorno: LEGAL_NOMBRE, LEGAL_NIF, LEGAL_DOMICILIO, LEGAL_CORREO y LEGAL_TELEFONO.
//   titularFromEnv: los lee. `missing` = los que faltan para vender, que son los cinco. Para las páginas legales vale cualquiera.
//   rellenarLegales: prepara una página de dist/legal/. El archivo del repositorio ya es la página sin titular y sin vender, así que
//   si esto no se ejecuta no se promete nada. Lo demás va en comentarios de HTML, que aquí se descubren:
//     <!--titular:frase-->texto sin datos<!--/titular-->   la frase con los datos que haya, escapados; sin ninguno, el texto
//     <!--si:bloque … -->                                  lo que solo se enseña con ese bloque; {nombre}, {correo}… son los datos
//     <!--no:bloque-->…<!--/no-->                          lo que se quita con ese bloque
//   Sale siempre con finales de línea de Unix: da lo mismo que el archivo venga de Windows.
//   Bloques: clientes (se puede atender a quien compró), venta (se puede contratar) y cerrada (hay clientes, pero no venta).
const CAMPOS={nombre:'LEGAL_NOMBRE',nif:'LEGAL_NIF',domicilio:'LEGAL_DOMICILIO',correo:'LEGAL_CORREO',telefono:'LEGAL_TELEFONO'};
export const CORREO_VALIDO=/^[^\s@<>"'()\[\],;:\\]+@[^\s@<>"'()\[\],;:\\]+\.[^\s@<>"'()\[\],;:\\]+$/;
export const escapar=texto=>String(texto??'').replace(/[&<>"']/g,uno=>`&#${uno.charCodeAt(0)};`);

export function titularFromEnv(env=process.env){
  const datos={};
  for(const [campo,variable] of Object.entries(CAMPOS))datos[campo]=String(env[variable]||'').replace(/\s+/g,' ').trim();
  if(!CORREO_VALIDO.test(datos.correo))datos.correo='';
  if(!/\d{3}/.test(datos.telefono.replace(/\D/g,'')))datos.telefono='';
  const missing=Object.keys(CAMPOS).filter(campo=>!datos[campo]).map(campo=>CAMPOS[campo]);
  return {...datos,missing};
}

// Cada frase se redacta con los datos que hay: nunca queda un hueco. t = los datos ya escapados; sin = el texto sin datos.
const quién=t=>t.nombre+(t.nif?`, con NIF ${t.nif}`:'')+(t.domicilio?`${t.nif?' y':', con'} domicilio en ${t.domicilio}`:'');
const sueltos=t=>(t.nif?` NIF del titular: ${t.nif}.`:'')+(t.domicilio?` Domicilio del titular: ${t.domicilio}.`:'');
const FRASES={
  aviso:(t,sin)=>(t.nombre?`En cumplimiento de la Ley 34/2002 de Servicios de la Sociedad de la Información (LSSI), el titular de Faraday.gg es ${quién(t)}.`:sin+sueltos(t))+(t.correo?` Contacto: ${t.correo}.`:''),
  responsable:(t,sin)=>(t.nombre?`El responsable del tratamiento es ${quién(t)}.`:sin+sueltos(t))+(t.correo?` Puedes escribirnos a ${t.correo} para cualquier asunto de privacidad.`:''),
  derechos:(t,sin)=>t.correo?`Escríbenos a ${t.correo} indicando tu apodo o el correo de tu cuenta.`:sin,
  ayuda:(t,sin)=>t.correo?`<strong>¿Algo no funciona o tienes una duda?</strong> Escríbenos a ${t.correo}. Respondemos en 15 días como máximo. Si es un fallo, dinos qué estabas haciendo y en qué móvil u ordenador.`:sin
};
const propio=(objeto,clave,qué)=>{if(!Object.hasOwn(objeto,clave))throw Error(`No sé qué es ${qué} «${clave}» de los textos legales`);return objeto[clave]};

export function rellenarLegales(html,titular=null,{clientes=false,venta=false}={}){
  const t=Object.fromEntries(Object.keys(CAMPOS).map(campo=>[campo,escapar(titular?.[campo])])),bloques={clientes,venta,cerrada:clientes&&!venta};
  const hecho=html.replace(/\r\n/g,'\n').replace(/<!--titular:([^>]*?)-->([^]*?)<!--\/titular-->/g,(_,frase,sin)=>propio(FRASES,frase,'la frase')(t,sin))
    .replace(/<!--no:([^>]*?)-->([^]*?)<!--\/no-->/g,(_,bloque,texto)=>propio(bloques,bloque,'el bloque')?'':texto)
    .replace(/<!--si:(\S*)\s([^]*?)-->/g,(_,bloque,texto)=>propio(bloques,bloque,'el bloque')?texto.replace(/\{([^{}]*)\}/g,(_,campo)=>propio(t,campo,'el dato')):'');
  if(/<!--/.test(hecho))throw Error('Queda una marca sin cerrar en los textos legales');
  return hecho;
}
