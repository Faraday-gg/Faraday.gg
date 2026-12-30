// Deja el proyecto que crea «cap add ios» como lo necesita Faraday, sin abrir Xcode: los .swift propios y el manifiesto de
// privacidad dentro del target App, solo iPhone, iOS 16.4, español y la versión de package.json.
// Se usa una vez tras «cap add ios», antes de anadir-pruebas-ui.mjs, y el resultado se guarda en Git. Repetirlo no cambia nada:
// solo pone al día la versión, así que también vale para subirla (cambia «version» en package.json y ejecútalo).
import fs from 'node:fs';
const ruta = new URL('../ios/App/App.xcodeproj/project.pbxproj', import.meta.url);
const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
// Cada archivo repite las cuatro líneas de otro que ya está (compilación, referencia, grupo y fase) con su nombre y sus identificadores.
const NUEVOS = [
  { archivo: 'AvisoInicial.swift', como: 'SceneDelegate.swift' },
  { archivo: 'DialogosEnEspanol.swift', como: 'SceneDelegate.swift' },
  { archivo: 'PrivacyInfo.xcprivacy', como: 'config.xml' },
  { archivo: 'ValorarPlugin.swift', como: 'SceneDelegate.swift' },
  { archivo: 'ComprasPlugin.swift', como: 'SceneDelegate.swift' }, // Los nuevos, al final: el puesto da el identificador.
];
const MODELOS = {
  'SceneDelegate.swift': ['9575E848302683D5004C1ED7', '9575E849302683D7004C1ED7'],
  'config.xml': ['2FAD9762203C412B000D30F8', '2FAD9763203C412B000D30F8'],
};
const antes = fs.readFileSync(ruta, 'utf8');
let texto = antes;
NUEVOS.forEach(({ archivo, como }, i) => {
  if (texto.includes(`/* ${archivo} */`)) return;
  const [ref, build] = MODELOS[como], numero = `${i + 1}0`;
  let copiadas = 0;
  texto = texto.split('\n').flatMap(linea => {
    if (!linea.includes(`/* ${como} `)) return [linea];
    copiadas++;
    return [linea, linea.replaceAll(como, archivo).replaceAll(ref, `FA0A000000000000000000${numero}`).replaceAll(build, `FA0B000000000000000000${numero}`)];
  }).join('\n');
  if (copiadas !== 4) throw new Error(`Esperaba 4 líneas de ${como} y hay ${copiadas}: la plantilla de Capacitor ha cambiado`);
});
texto = texto.replaceAll('IPHONEOS_DEPLOYMENT_TARGET = 16.0;', 'IPHONEOS_DEPLOYMENT_TARGET = 16.4;')
  .replaceAll('TARGETED_DEVICE_FAMILY = "1,2";', 'TARGETED_DEVICE_FAMILY = 1;')
  .replace(/MARKETING_VERSION = [\d.]+;/g, `MARKETING_VERSION = ${version};`)
  .replace('developmentRegion = en;', 'developmentRegion = es;').replace(/knownRegions = \(\n(\s*)en,/, 'knownRegions = (\n$1es,');
if (texto === antes) console.log('Ya estaba hecho');
else { fs.writeFileSync(ruta, texto); console.log(`Proyecto listo: ${NUEVOS.map(uno => uno.archivo).join(', ')} · solo iPhone · iOS 16.4 · versión ${version}`); }
