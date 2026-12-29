// Añade el target de pruebas de interfaz «PruebasUI» y el esquema compartido «App» al proyecto de Capacitor, sin Xcode.
// Se ejecuta una vez, después de registrar-swift.mjs (node herramientas/anadir-pruebas-ui.mjs), y se guarda el resultado en
// Git; repetirlo no cambia nada.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const app=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../ios/App'),archivo=path.join(app,'App.xcodeproj/project.pbxproj');
const id=n=>'FA2ADA7000000000000000'+n;
const [FUENTE,EN_FUENTES,PRODUCTO,GRUPO,FASE_FUENTES,FASE_MARCOS,FASE_RECURSOS,DESTINO,PROXY,DEPENDENCIA,DEBUG,RELEASE,LISTA]=
  ['01','02','03','04','05','06','07','08','09','0A','0B','0C','0D'].map(id);
let t=fs.readFileSync(archivo,'utf8').replace(/\r\n/g,'\n');
if(t.includes(DESTINO)){console.log('PruebasUI ya estaba: nada que hacer.');process.exit(0)}
const uno=re=>{const m=[...t.matchAll(new RegExp(re,'g'))];if(m.length!==1)throw Error(`Se esperaba una coincidencia de ${re} y hay ${m.length}: la plantilla de Capacitor ha cambiado`);return m[0]};
const APP=uno('([0-9A-F]{24}) /\\* App \\*/ = \\{\\n\\t\\t\\tisa = PBXNativeTarget;')[1],PROYECTO=uno('([0-9A-F]{24}) /\\* Project object \\*/ = \\{')[1];
const appId=uno('PRODUCT_BUNDLE_IDENTIFIER = ([\\w.-]+);\\n\\t\\t\\t\\tPRODUCT_NAME = "\\$\\(TARGET_NAME\\)";\\n\\t\\t\\t\\tSWIFT_ACTIVE_COMPILATION_CONDITIONS = DEBUG;')[1];
const ajuste=nombre=>t.match(new RegExp(`${nombre} = ([\\d.]+);`))[1]; // La versión y el iOS mínimo, los mismos que ya tiene la app.
const antes=(marca,texto)=>{if(t.split(marca).length!==2)throw Error('Falta o se repite: '+marca);t=t.replace(marca,()=>texto+marca)};
const seccion=(nombre,cuerpo,siguiente)=>{ // Usa la sección si existe; si no, la crea antes de «siguiente» (Xcode las ordena por nombre).
  if(t.includes(`/* End ${nombre} section */`))antes(`/* End ${nombre} section */`,cuerpo);
  else antes(`/* Begin ${siguiente} section */`,`/* Begin ${nombre} section */\n${cuerpo}/* End ${nombre} section */\n\n`)};
const enLista=(re,linea)=>{const m=uno(re);t=t.slice(0,m.index+m[0].length)+linea+t.slice(m.index+m[0].length)};

seccion('PBXBuildFile',`\t\t${EN_FUENTES} /* RecorridoTests.swift in Sources */ = {isa = PBXBuildFile; fileRef = ${FUENTE} /* RecorridoTests.swift */; };\n`);
seccion('PBXContainerItemProxy',`\t\t${PROXY} /* PBXContainerItemProxy */ = {
\t\t\tisa = PBXContainerItemProxy;
\t\t\tcontainerPortal = ${PROYECTO} /* Project object */;
\t\t\tproxyType = 1;
\t\t\tremoteGlobalIDString = ${APP};
\t\t\tremoteInfo = App;
\t\t};\n`,'PBXFileReference');
seccion('PBXFileReference',`\t\t${FUENTE} /* RecorridoTests.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = RecorridoTests.swift; sourceTree = "<group>"; };
\t\t${PRODUCTO} /* PruebasUI.xctest */ = {isa = PBXFileReference; explicitFileType = wrapper.cfbundle; includeInIndex = 0; path = PruebasUI.xctest; sourceTree = BUILT_PRODUCTS_DIR; };\n`);
const fase=(clave,tipo,nombre,archivos)=>`\t\t${clave} /* ${nombre} */ = {
\t\t\tisa = ${tipo};
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = (
${archivos}\t\t\t);
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t};\n`;
seccion('PBXFrameworksBuildPhase',fase(FASE_MARCOS,'PBXFrameworksBuildPhase','Frameworks',''));
seccion('PBXGroup',`\t\t${GRUPO} /* PruebasUI */ = {
\t\t\tisa = PBXGroup;
\t\t\tchildren = (
\t\t\t\t${FUENTE} /* RecorridoTests.swift */,
\t\t\t);
\t\t\tpath = PruebasUI;
\t\t\tsourceTree = "<group>";
\t\t};\n`);
seccion('PBXNativeTarget',`\t\t${DESTINO} /* PruebasUI */ = {
\t\t\tisa = PBXNativeTarget;
\t\t\tbuildConfigurationList = ${LISTA} /* Build configuration list for PBXNativeTarget "PruebasUI" */;
\t\t\tbuildPhases = (
\t\t\t\t${FASE_FUENTES} /* Sources */,
\t\t\t\t${FASE_MARCOS} /* Frameworks */,
\t\t\t\t${FASE_RECURSOS} /* Resources */,
\t\t\t);
\t\t\tbuildRules = (
\t\t\t);
\t\t\tdependencies = (
\t\t\t\t${DEPENDENCIA} /* PBXTargetDependency */,
\t\t\t);
\t\t\tname = PruebasUI;
\t\t\tproductName = PruebasUI;
\t\t\tproductReference = ${PRODUCTO} /* PruebasUI.xctest */;
\t\t\tproductType = "com.apple.product-type.bundle.ui-testing";
\t\t};\n`);
seccion('PBXResourcesBuildPhase',fase(FASE_RECURSOS,'PBXResourcesBuildPhase','Resources',''));
seccion('PBXSourcesBuildPhase',fase(FASE_FUENTES,'PBXSourcesBuildPhase','Sources',`\t\t\t\t${EN_FUENTES} /* RecorridoTests.swift in Sources */,\n`));
seccion('PBXTargetDependency',`\t\t${DEPENDENCIA} /* PBXTargetDependency */ = {
\t\t\tisa = PBXTargetDependency;
\t\t\ttarget = ${APP} /* App */;
\t\t\ttargetProxy = ${PROXY} /* PBXContainerItemProxy */;
\t\t};\n`,'PBXVariantGroup');
const ajustes=(clave,nombre)=>`\t\t${clave} /* ${nombre} */ = {
\t\t\tisa = XCBuildConfiguration;
\t\t\tbuildSettings = {
\t\t\t\tCODE_SIGN_STYLE = Automatic;
\t\t\t\tCURRENT_PROJECT_VERSION = 1;
\t\t\t\tGENERATE_INFOPLIST_FILE = YES;
\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = ${ajuste('IPHONEOS_DEPLOYMENT_TARGET')};
\t\t\t\tLD_RUNPATH_SEARCH_PATHS = (
\t\t\t\t\t"$(inherited)",
\t\t\t\t\t"@executable_path/Frameworks",
\t\t\t\t\t"@loader_path/Frameworks",
\t\t\t\t);
\t\t\t\tMARKETING_VERSION = ${ajuste('MARKETING_VERSION')};
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = ${appId}.PruebasUI;
\t\t\t\tPRODUCT_NAME = "$(TARGET_NAME)";
\t\t\t\tSWIFT_VERSION = 5.0;
\t\t\t\tTARGETED_DEVICE_FAMILY = 1;
\t\t\t\tTEST_TARGET_NAME = App;
\t\t\t};
\t\t\tname = ${nombre};
\t\t};\n`;
seccion('XCBuildConfiguration',ajustes(DEBUG,'Debug')+ajustes(RELEASE,'Release'));
seccion('XCConfigurationList',`\t\t${LISTA} /* Build configuration list for PBXNativeTarget "PruebasUI" */ = {
\t\t\tisa = XCConfigurationList;
\t\t\tbuildConfigurations = (
\t\t\t\t${DEBUG} /* Debug */,
\t\t\t\t${RELEASE} /* Release */,
\t\t\t);
\t\t\tdefaultConfigurationIsVisible = 0;
\t\t\tdefaultConfigurationName = Release;
\t\t};\n`);
enLista('\\t\\t\\ttargets = \\(\\n(?:\\t{4}.*\\n)+',`\t\t\t\t${DESTINO} /* PruebasUI */,\n`);
enLista('children = \\(\\n(?:\\t{4}.*\\n)*?\\t{4}[0-9A-F]{24} /\\* App \\*/,\\n',`\t\t\t\t${GRUPO} /* PruebasUI */,\n`);
enLista('children = \\(\\n\\t{4}[0-9A-F]{24} /\\* App\\.app \\*/,\\n',`\t\t\t\t${PRODUCTO} /* PruebasUI.xctest */,\n`);
enLista('TargetAttributes = \\{\\n',`\t\t\t\t\t${DESTINO} = {
\t\t\t\t\t\tCreatedOnToolsVersion = 27.0;
\t\t\t\t\t\tProvisioningStyle = Automatic;
\t\t\t\t\t\tTestTargetID = ${APP};
\t\t\t\t\t};\n`);
fs.writeFileSync(archivo,t);

const ref=(clave,producto,nombre)=>`<BuildableReference BuildableIdentifier = "primary" BlueprintIdentifier = "${clave}" BuildableName = "${producto}" BlueprintName = "${nombre}" ReferencedContainer = "container:App.xcodeproj"></BuildableReference>`;
const APP_REF=ref(APP,'App.app','App'),UI_REF=ref(DESTINO,'PruebasUI.xctest','PruebasUI');
const esquema=`<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion = "2700" version = "1.7">
   <BuildAction parallelizeBuildables = "YES" buildImplicitDependencies = "YES">
      <BuildActionEntries>
         <BuildActionEntry buildForTesting = "YES" buildForRunning = "YES" buildForProfiling = "YES" buildForArchiving = "YES" buildForAnalyzing = "YES">
            ${APP_REF}
         </BuildActionEntry>
      </BuildActionEntries>
   </BuildAction>
   <TestAction buildConfiguration = "Debug" selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB" shouldUseLaunchSchemeArgsEnv = "YES">
      <Testables>
         <TestableReference skipped = "NO" parallelizable = "NO">
            ${UI_REF}
         </TestableReference>
      </Testables>
   </TestAction>
   <LaunchAction buildConfiguration = "Debug" selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB" launchStyle = "0" useCustomWorkingDirectory = "NO" ignoresPersistentStateOnLaunch = "NO" debugDocumentVersioning = "YES" debugServiceExtension = "internal" allowLocationSimulation = "YES">
      <BuildableProductRunnable runnableDebuggingMode = "0">
         ${APP_REF}
      </BuildableProductRunnable>
   </LaunchAction>
   <ProfileAction buildConfiguration = "Release" shouldUseLaunchSchemeArgsEnv = "YES" savedToolIdentifier = "" useCustomWorkingDirectory = "NO" debugDocumentVersioning = "YES">
      <BuildableProductRunnable runnableDebuggingMode = "0">
         ${APP_REF}
      </BuildableProductRunnable>
   </ProfileAction>
   <AnalyzeAction buildConfiguration = "Debug"></AnalyzeAction>
   <ArchiveAction buildConfiguration = "Release" revealArchiveInOrganizer = "YES"></ArchiveAction>
</Scheme>
`;
const destino=path.join(app,'App.xcodeproj/xcshareddata/xcschemes/App.xcscheme');fs.mkdirSync(path.dirname(destino),{recursive:true});fs.writeFileSync(destino,esquema);
console.log('Añadidos el target PruebasUI y el esquema compartido App.');
