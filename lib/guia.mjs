// Guía con recompensas (decisión 0150). Aquí solo hay cifras y cuentas sobre `stats.guia` (player_progress.stats);
// lib/comunidad.mjs lo guarda y reparte los premios. Los textos, los avisos y cuándo sale cada capítulo están en
// dist/guia.js, que repite estas cifras para quien juega sin cuenta (tests/guia.test.mjs comprueba que coinciden).
//
// stats.guia = {paid: [capítulos cobrados], before: [los que ya cobró sin cuenta], chest: si ya tiene el cofre final}.

// Faradios por terminar cada capítulo, una vez por jugador. No cuentan para el tope diario, como la bienvenida.
export const GUIDE={bienvenida:50,reto:30,armario:30,misiones:30,duelos:30,juegos:30,amigos:30,mercado:30};
// Cofre por completarlos todos.
export const GUIDE_CHEST='rayo';
const IDS=Object.keys(GUIDE);
const known=list=>Array.isArray(list)?IDS.filter(id=>list.includes(id)):[];

// Lo que el jugador dice haber cobrado sin cuenta, limpio: solo capítulos que existen y cada uno una vez.
export const guideDeclared=state=>known(state?.guia?.paid);
export const guideCoins=ids=>known(ids).reduce((sum,id)=>sum+GUIDE[id],0);
export const guideComplete=ids=>known(ids).length===IDS.length;

// Deja `stats.guia` en orden. La primera vez parte de lo que ya cobró sin cuenta (`declared`), para no pagarlo otra vez.
export function guideBox(stats,declared=[]){
  const box=stats.guia&&typeof stats.guia==='object'?stats.guia:{paid:declared,before:declared,chest:guideComplete(declared)};
  return stats.guia={paid:known(box.paid),before:known(box.before),chest:box.chest===true};
}
// Apunta un capítulo como cobrado. Devuelve null si no existe; si no, {coins, ref, repeated, chest}. `coins` va también al
// repetir: el libro contable no paga dos veces la misma referencia, y así se cobra lo que se quedó a medias por un fallo.
// Lo cobrado sin cuenta no tiene apunte en el libro: ahí `coins` es 0.
export function claimGuide(stats,id){
  if(typeof id!=='string'||!Object.hasOwn(GUIDE,id))return null;
  const box=guideBox(stats),repeated=box.paid.includes(id);
  if(!repeated)box.paid=IDS.filter(one=>one===id||box.paid.includes(one));
  const chest=!box.chest&&guideComplete(box.paid)?GUIDE_CHEST:null;
  if(chest)box.chest=true;
  return {coins:box.before.includes(id)?0:GUIDE[id],ref:id,repeated,chest};
}
// Lo que se enseña al navegador.
export const guideView=stats=>{const box=guideBox(stats);return {paid:[...box.paid],chest:box.chest}};
