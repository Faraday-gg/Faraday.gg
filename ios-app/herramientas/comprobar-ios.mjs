// Revisa el proyecto de iOS sin Mac: node herramientas/comprobar-ios.mjs (en Windows o en Linux). Sale con 1 si algo falla.
// No sustituye a compilar: no comprueba los tipos de Swift ni cómo dibuja Xcode los recursos.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
const raiz=path.resolve(process.argv[2]||path.join(path.dirname(fileURLToPath(import.meta.url)),'..')),app=path.join(raiz,'ios/App');
const fallos=[],mira=(bien,texto)=>{if(!bien)fallos.push(texto);return !!bien},leer=f=>fs.readFileSync(f,'utf8');
const intenta=(que,f)=>{try{return f()}catch(e){fallos.push(`${que}: ${e.message}`)}};
const json=f=>intenta(f,()=>JSON.parse(leer(path.join(raiz,f))));
// Lo que escriben «npm run web» y «cap sync»: puede faltar hasta entonces.
const GENERADO=new Set(['public','capacitor.config.json','config.xml']);

// ---------- Lector del formato antiguo de Apple (project.pbxproj)
function pbx(texto){
  let i=0;const linea=()=>texto.slice(0,i).split('\n').length,mal=m=>{throw Error(`${m} en la línea ${linea()}`)};
  const salta=()=>{for(;;){if(/\s/.test(texto[i]||''))i++;else if(texto.startsWith('/*',i)){const f=texto.indexOf('*/',i);if(f<0)mal('comentario sin cerrar');i=f+2}else if(texto.startsWith('//',i))i=(texto.indexOf('\n',i)+1)||texto.length;else return}};
  const pide=c=>{salta();if(texto[i]!==c)mal(`se esperaba «${c}» y hay «${texto[i]??'fin'}»`);i++};
  const palabra=()=>{salta();if(texto[i]==='"'){let s='';for(i++;texto[i]!=='"';i++){if(i>=texto.length)mal('comillas sin cerrar');if(texto[i]==='\\')s+=texto[i++];s+=texto[i]}i++;return s}
    const m=/^[\w.\/$-]+/.exec(texto.slice(i,i+400));if(!m)mal(`valor no válido «${texto[i]??'fin'}»`);i+=m[0].length;return m[0]};
  const valor=()=>{salta();
    if(texto[i]==='{'){i++;const o={};for(;;){salta();if(texto[i]==='}'){i++;return o}const k=palabra();if(k in o)mal(`clave repetida ${k}`);pide('=');o[k]=valor();pide(';')}}
    if(texto[i]==='('){i++;const l=[];for(;;){salta();if(texto[i]===')'){i++;return l}l.push(valor());salta();if(texto[i]===',')i++;else if(texto[i]!==')')mal('falta una coma')}}
    return palabra()};
  const r=valor();salta();if(i<texto.length)mal('sobra texto');return r}

// ---------- Lector de plist en XML
function plist(texto){
  const trozos=texto.replace(/<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/g,'').match(/<[^>]+>|[^<]+/g).filter(t=>t.trim());let i=0;
  const valor=()=>{const t=trozos[i++];if(t==='<true/>')return true;if(t==='<false/>')return false;if(/^<(string|dict|array|data)\/>$/.test(t))return t.includes('dict')?{}:t.includes('array')?[]:'';
    const e=/^<(plist|dict|array|string|integer|real|date|data)\b[^>]*>$/.exec(t)?.[1];if(!e)throw Error(`etiqueta inesperada ${t}`);const fin=`</${e}>`;
    if(e==='plist'){const v=valor();if(trozos[i++]!==fin)throw Error('falta </plist>');return v}
    if(e==='array'){const l=[];while(trozos[i]!==fin){if(i>=trozos.length)throw Error('array sin cerrar');l.push(valor())}i++;return l}
    if(e==='dict'){const o={};while(trozos[i]!==fin){if(trozos[i++]!=='<key>')throw Error(`se esperaba <key> y hay ${trozos[i-1]}`);const k=trozos[i++];if(trozos[i++]!=='</key>')throw Error(`clave mal cerrada ${k}`);if(k in o)throw Error(`clave repetida ${k}`);o[k]=valor()}i++;return o}
    let s='';if(trozos[i]!==fin)s=trozos[i++];if(trozos[i++]!==fin)throw Error(`${e} sin cerrar`);return e==='integer'?parseInt(s,10):s};
  return valor()}

// ---------- 1 · project.pbxproj
const proyecto=intenta('project.pbxproj',()=>pbx(leer(path.join(app,'App.xcodeproj/project.pbxproj')))),objetos=proyecto?.objects||{};
const de=isa=>Object.entries(objetos).filter(([,o])=>o.isa===isa),destinos=de('PBXNativeTarget');
if(proyecto){
  // Ninguna referencia suelta: todo identificador de 24 cifras existe.
  const recorre=(v,donde)=>{if(typeof v==='string'){if(/^[0-9A-F]{24}$/.test(v))mira(objetos[v],`pbxproj: ${donde} apunta a ${v}, que no existe`)}else for(const [k,x] of Object.entries(v)){if(/^[0-9A-F]{24}$/.test(k))mira(objetos[k],`pbxproj: ${donde} usa ${k}, que no existe`);recorre(x,donde)}};
  for(const [k,o] of Object.entries(objetos))recorre(o,`${o.isa} ${k}`);mira(objetos[proyecto.rootObject]?.isa==='PBXProject','pbxproj: rootObject no es el proyecto');
  // Cada archivo del proyecto está en el disco, y cada .swift del disco se compila en su target.
  const compila=new Map(),visita=(clave,carpeta)=>{const o=objetos[clave];if(!o)return;const aqui=o.path&&o.sourceTree==='<group>'?path.join(carpeta,o.path):carpeta;
    if(o.isa==='PBXFileReference'){if(o.sourceTree==='<group>'){mira(fs.existsSync(aqui)||GENERADO.has(o.path),`pbxproj: falta el archivo ${path.relative(raiz,aqui)}`);compila.set(path.resolve(aqui),clave)}}
    else for(const h of o.children||[])visita(h,aqui)};
  visita(objetos[proyecto.rootObject].mainGroup,app);
  for(const [nombre,carpeta] of [['App','App'],['PruebasUI','PruebasUI']]){
    const t=destinos.find(([,o])=>o.name===nombre)?.[1];if(!mira(t,`pbxproj: no hay target ${nombre}`))continue;
    const fuentes=new Set(t.buildPhases.map(f=>objetos[f]).filter(f=>f?.isa==='PBXSourcesBuildPhase').flatMap(f=>f.files.map(b=>objetos[b]?.fileRef)));
    for(const f of fs.readdirSync(path.join(app,carpeta),{recursive:true}).map(String).filter(f=>f.endsWith('.swift')&&!f.startsWith('public')))
      mira(fuentes.has(compila.get(path.resolve(app,carpeta,f))),`pbxproj: ${carpeta}/${f} existe pero no se compila en ${nombre}`)
    // Lo demás de la carpeta son recursos: si no están en «Copy Bundle Resources», no llegan a la app y nadie avisa.
    const copia=new Set(),mete=clave=>{const o=objetos[clave];if(!o)return;for(const h of o.children||[])mete(h);if(o.path)copia.add(o.path)};
    for(const fase of t.buildPhases.map(f=>objetos[f]).filter(f=>f?.isa==='PBXResourcesBuildPhase'))for(const b of fase.files)mete(objetos[b]?.fileRef);
    const recursos=fs.readdirSync(path.join(app,carpeta)).flatMap(f=>f.endsWith('.lproj')?fs.readdirSync(path.join(app,carpeta,f)).map(uno=>`${f}/${uno}`):[f]).filter(f=>!/\.(swift|entitlements)$|^Info\.plist$|^\./.test(f));
    for(const f of new Set([...recursos,...nombre==='App'?GENERADO:[]]))mira(copia.has(f),`pbxproj: ${carpeta}/${f} no está entre los recursos de ${nombre} (Copy Bundle Resources)`)}
  const ui=destinos.find(([,o])=>o.name==='PruebasUI')?.[1];
  if(ui){mira(ui.productType==='com.apple.product-type.bundle.ui-testing','PruebasUI no es de pruebas de interfaz');mira(ui.dependencies.some(d=>objetos[objetos[d]?.target]?.name==='App'),'PruebasUI no depende de App')}
  // Un ajuste distinto entre Debug y Release, o entre la app y sus pruebas, no se ve hasta que falla.
  const version=intenta('package.json',()=>JSON.parse(leer(path.join(raiz,'package.json'))).version);
  for(const [,b] of de('XCBuildConfiguration')){const a=b.buildSettings,quien=`${a.PRODUCT_BUNDLE_IDENTIFIER||'proyecto'} (${b.name})`;
    mira(a.IPHONEOS_DEPLOYMENT_TARGET==='16.4',`${quien}: iOS mínimo ${a.IPHONEOS_DEPLOYMENT_TARGET}, y es el 16.4`);if(!a.PRODUCT_BUNDLE_IDENTIFIER)continue;
    mira(a.TARGETED_DEVICE_FAMILY==='1',`${quien}: la app es solo para iPhone (TARGETED_DEVICE_FAMILY = 1)`);
    mira(a.MARKETING_VERSION===version,`${quien}: versión ${a.MARKETING_VERSION}, y package.json dice ${version} (node herramientas/registrar-swift.mjs)`);
    mira(/^[1-9]\d*$/.test(a.CURRENT_PROJECT_VERSION),`${quien}: el número de compilación debe ser un entero`)}
}
// ---------- 2 · Esquema compartido: sin él, xcodebuild no encuentra las pruebas
intenta('App.xcscheme',()=>{const x=leer(path.join(app,'App.xcodeproj/xcshareddata/xcschemes/App.xcscheme')),ids=[...x.matchAll(/BlueprintIdentifier = "(\w+)"/g)].map(m=>m[1]);mira(ids.length&&ids.every(k=>objetos[k]?.isa==='PBXNativeTarget'),'App.xcscheme: apunta a un target que no existe');
  const pila=[];for(const [,fin,n,propio] of x.matchAll(/<(\/?)([A-Za-z]+)[^<>]*?(\/?)>/g))fin?mira(pila.pop()===n,`App.xcscheme: </${n}> no cuadra`):propio||pila.push(n);mira(!pila.length,'App.xcscheme: etiquetas sin cerrar')});
// ---------- 3 · Todos los plist, .xcprivacy y .entitlements
const archivos=fs.readdirSync(app,{recursive:true}).map(String).filter(f=>!/node_modules|symlinks|^App[\\/]public/.test(f)),plists={};
for(const f of archivos.filter(f=>/\.(plist|xcprivacy|entitlements)$/.test(f)))plists[f.replaceAll('\\','/')]=intenta(f,()=>plist(leer(path.join(app,f))));
const info=plists['App/Info.plist'];
if(mira(info,'Falta App/Info.plist')){for(const k of ['CFBundleDisplayName','CFBundleIdentifier','CFBundleShortVersionString','CFBundleVersion','UILaunchStoryboardName'])mira(info[k],`Info.plist: falta ${k}`);
  for(const [k,v] of Object.entries(info))if(/UsageDescription$/.test(k))mira(String(v).trim().length>10,`Info.plist: ${k} necesita una explicación`);
  mira(!info.NSAppTransportSecurity,'Info.plist: la app publicada solo usa HTTPS (el permiso para el servidor local lo pone ios.yml en su copia)');
  mira(String(info.UISupportedInterfaceOrientations)==='UIInterfaceOrientationPortrait'&&!info['UISupportedInterfaceOrientations~ipad'],'Info.plist: la app es solo vertical');
  mira(info.CFBundleDevelopmentRegion==='es','Info.plist: el idioma de la app es «es»');mira(info.ITSAppUsesNonExemptEncryption===false,'Info.plist: sin ITSAppUsesNonExemptEncryption = false, App Store Connect lo pregunta en cada subida');
  mira(info.NSPhotoLibraryAddUsageDescription,'Info.plist: sin NSPhotoLibraryAddUsageDescription, «Guardar imagen» cierra la app');
  for(const k of ['NSMicrophoneUsageDescription','NSCameraUsageDescription','NSUserTrackingUsageDescription'])mira(!info[k],`Info.plist: ${k} pide un permiso que la app no usa`);
  mira(archivos.some(f=>f.replaceAll('\\','/').endsWith(`/${info.UILaunchStoryboardName}.storyboard`)),`Info.plist: no existe ${info.UILaunchStoryboardName}.storyboard`)}
// Sin este archivo, o sin enlazarlo, la hoja de «Iniciar sesión con Apple» falla y al compilar no avisa nadie.
const permisos=plists['App/App.entitlements'];
if(mira(permisos,'Falta App/App.entitlements')){mira(String(permisos['com.apple.developer.applesignin'])==='Default','App.entitlements: falta com.apple.developer.applesignin = Default');
  mira(!/\$[({]/.test(JSON.stringify(permisos)),'App.entitlements: codesign no sustituye variables de Xcode, los valores van ya resueltos')}
for(const [,b] of de('XCBuildConfiguration')){const a=b.buildSettings,suyo=a.PRODUCT_BUNDLE_IDENTIFIER==='gg.faraday.app'?'App/App.entitlements':undefined;
  mira(a['CODE_SIGN_ENTITLEMENTS[sdk=iphoneos*]']===suyo&&!a.CODE_SIGN_ENTITLEMENTS,`${a.PRODUCT_BUNDLE_IDENTIFIER||'proyecto'} (${b.name}): CODE_SIGN_ENTITLEMENTS[sdk=iphoneos*] tiene que ser ${suyo}, y sin él para el simulador (node herramientas/registrar-swift.mjs)`)}
const privacidad=plists['App/PrivacyInfo.xcprivacy'];
if(mira(privacidad,'Falta App/PrivacyInfo.xcprivacy')){mira(privacidad.NSPrivacyTracking===false&&!privacidad.NSPrivacyTrackingDomains?.length,'PrivacyInfo: la app no rastrea a nadie');
  for(const d of privacidad.NSPrivacyCollectedDataTypes||[])mira(/^NSPrivacyCollectedDataType[A-Z]/.test(d.NSPrivacyCollectedDataType)&&typeof d.NSPrivacyCollectedDataTypeLinked==='boolean'&&d.NSPrivacyCollectedDataTypeTracking===false&&d.NSPrivacyCollectedDataTypePurposes?.length,`PrivacyInfo: dato mal declarado ${d.NSPrivacyCollectedDataType}`);
  // @capacitor/filesystem es el único complemento que obliga a dar un motivo (su README lo pide así).
  mira(!json('package.json')?.dependencies?.['@capacitor/filesystem']||privacidad.NSPrivacyAccessedAPITypes?.some(a=>a.NSPrivacyAccessedAPIType==='NSPrivacyAccessedAPICategoryFileTimestamp'&&a.NSPrivacyAccessedAPITypeReasons?.includes('C617.1')),'PrivacyInfo: @capacitor/filesystem pide el motivo C617.1')}
// ---------- 4 · JSON y versiones
const paquete=json('package.json')||{},candado=json('package-lock.json');
for(const f of archivos.filter(f=>f.endsWith('.json')))json(path.join('ios/App',f));
const version=n=>candado?.packages?.[`node_modules/@capacitor/${n}`]?.version;mira(version('core')&&version('core')===version('ios')&&version('core')===version('cli'),`@capacitor/core, ios y cli deben llevar la misma versión (${version('core')}, ${version('ios')}, ${version('cli')})`);
if(fs.existsSync(path.join(raiz,'capacitor.config.json'))){const c=json('capacitor.config.json');mira(!c?.server?.url,'capacitor.config.json: server.url cargaría la web desde fuera');
  const p=c?.plugins||{};mira(p.SplashScreen?.launchAutoHide!==false&&p.SplashScreen?.launchShowDuration<=10000,'capacitor.config.json: la pantalla de arranque tiene que quitarse sola (launchAutoHide) si la página falla');
  mira(p.CapacitorCookies?.disabled===true&&!p.CapacitorHttp?.enabled,'capacitor.config.json: la red va por app-ios.js, con CapacitorCookies apagado y sin el parche de CapacitorHttp');
  for(const [,b] of de('XCBuildConfiguration')){const x=b.buildSettings.PRODUCT_BUNDLE_IDENTIFIER;if(x)mira(x===c?.appId||x===`${c?.appId}.PruebasUI`,`Identificador ${x} distinto de appId ${c?.appId}`)}}
intenta('Package.swift',()=>{for(const [,n] of leer(path.join(app,'CapApp-SPM/Package.swift')).matchAll(/node_modules\/((?:@[\w.-]+\/)?[\w.-]+)"/g))mira(paquete.dependencies?.[n],`Package.swift usa ${n}, que no está en package.json`);
  const puestos=leer(path.join(app,'CapApp-SPM/Package.swift'));for(const n of Object.keys(paquete.dependencies||{}))if(/^@capacitor\/(?!core$|ios$|cli$)/.test(n))mira(puestos.includes(`node_modules/${n}"`),`Package.swift no lleva ${n}: falta «npm run sincronizar»`)});
// ---------- 5 · Imágenes: las que nombra cada catálogo están, y el icono mide 1024×1024 y no tiene transparencia
for(const f of archivos.filter(f=>/\.xcassets[\\/].*Contents\.json$/.test(f)))for(const {filename} of json(path.join('ios/App',f))?.images||[])if(filename)mira(fs.existsSync(path.join(app,path.dirname(f),filename)),`${f}: falta la imagen ${filename}`);
for(const f of archivos.filter(f=>f.endsWith('.storyboard')))for(const [,n] of leer(path.join(app,f)).matchAll(/<imageView[^>]* image="([^"]+)"/g))mira(archivos.some(uno=>uno.endsWith(path.sep+n+'.imageset')),`${f}: usa la imagen ${n}, que no está en Assets.xcassets`);
for(const f of archivos.filter(f=>/AppIcon\.appiconset[\\/].*\.png$/.test(f))){const b=fs.readFileSync(path.join(app,f));mira(b.readUInt32BE(16)===1024&&b.readUInt32BE(20)===1024,`${f}: debe medir 1024×1024`);mira(![4,6].includes(b[25]),`${f}: la App Store no admite transparencia`)}
// ---------- 6 · Sintaxis de Swift, si están instalados web-tree-sitter y tree-sitter-swift (160 MB: no van en package.json)
const swift=archivos.filter(f=>f.endsWith('.swift'));let conSwift=false;
try{const r=createRequire(path.join(path.resolve(process.env.ANALIZADOR_SWIFT||raiz),'package.json')),{Parser,Language}=await import(pathToFileURL(r.resolve('web-tree-sitter')));await Parser.init();
  const p=new Parser();p.setLanguage(await Language.load(path.join(path.dirname(r.resolve('tree-sitter-swift/package.json')),'tree-sitter-swift.wasm')));conSwift=true;
  for(const f of swift){const mal=[],ve=n=>{if(n.isError||n.isMissing)mal.push(n.startPosition.row+1);else if(n.hasError)n.children.forEach(ve)};ve(p.parse(leer(path.join(app,f))).rootNode);mira(!mal.length,`${f}: sintaxis de Swift dudosa en la línea ${[...new Set(mal)].join(', ')}`)}
}catch(e){console.log('Aviso: sintaxis de Swift sin revisar ('+e.message.split('\n')[0]+'). Para revisarla, en una carpeta de fuera del repositorio con un package.json: npm install --ignore-scripts web-tree-sitter@0.27.3 tree-sitter-swift@0.7.6. Y luego ANALIZADOR_SWIFT=<esa carpeta>')}

for(const f of fallos)console.error('FALLO '+f);
console.log(fallos.length?`${fallos.length} fallos.`:`Proyecto de iOS correcto: ${Object.keys(objetos).length} objetos, ${destinos.length} targets, ${Object.keys(plists).length} plist, ${swift.length} archivos Swift${conSwift?' con la sintaxis revisada':''}.`);
process.exitCode=fallos.length?1:0;
