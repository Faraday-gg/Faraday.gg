// Limpieza única de nombres, preguntas y chats (lib/palabras.mjs, cleanText): fuera lo invisible y lo que cambia la
// dirección del texto, sin romper emojis, acentos ni otros alfabetos. Y la búsqueda por apodo no usa «_» como comodín.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {cleanText,filterName,filterWords,MARKUP} from '../lib/palabras.mjs';
import {chatText} from '../lib/duelos.mjs';
import {lobbyName} from '../lib/lobby.mjs';
import {checkProposal} from '../lib/comunidad.mjs';
import {createApi} from '../lib/api.mjs';
import {supabaseSocial} from '../lib/social-store.mjs';
import {fileStore} from '../lib/stores.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const RLO='\u202e';
// Se queda como está: emojis compuestos, banderas, teclas, acentos sueltos o no, y alfabetos que usan las uniones.
for(const name of ['👨‍👩‍👧‍👦','🏳️‍🌈','👨🏽‍💻','❤️‍🔥','🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}','🇪🇸','1️⃣','Ñandú Çé','Jose\u0301',
  'می\u200cروم','ශ්\u200dරී','क्\u200dष','Ελένη','Юля','山田太郎','한글','عَلِي','שלום'])assert.equal(cleanText(name,24),name,name);
// Se va: dirección, ancho cero, uniones sueltas, guion blando, rellenos y etiquetas sin bandera.
assert.equal(cleanText(RLO+'atup'),'atup');
for(const hidden of ['\u200b','\u200c','\u200d','\u200e','\u2066','\u00ad','\u2060','\ufeff','\u3164','\u115f','\uffa0','\u2800','\u{E0041}','\ud83d','\u0007'])
  assert.equal(cleanText('pu'+hidden+'ta'),'puta',hidden.codePointAt(0).toString(16));
for(const blank of ['',RLO,'\u3164\u200b','\u2800 \u2800','\u0301\ufe0f','   '])assert.equal(cleanText(blank),'',JSON.stringify(blank));
assert.equal(cleanText('  Ana \t\n Luz  '),'Ana Luz');assert.equal(cleanText(7),'');
assert.equal(cleanText('<b>"Ana"</b>',24,MARKUP),'bAna/b');
// Se cuenta en caracteres, sin partir un emoji ni dejar una unión colgando.
assert.equal(cleanText('abc👨‍👩‍👧',5),'abc👨');assert.equal(cleanText('a'.repeat(30),16).length,16);

// El filtro de palabras mira el nombre como se lee.
assert.equal(filterName(RLO+'atup'),'atup');assert.equal(filterName('pu\u200bta'),'****');assert.equal(filterName('\u3164'+RLO),'');
assert.equal(lobbyName(RLO+'Ana 👨‍👩‍👧'),'Ana 👨‍👩‍👧');
assert.equal(chatText(RLO+'hola  👨‍👩‍👧'),'hola 👨‍👩‍👧');assert.equal(chatText('\u3164'+RLO),'');
assert.deepEqual(checkProposal({title:`¿Cuántos ${RLO}libros hay?`,unit:'li\u200bbros',note:RLO}),{title:'¿Cuántos libros hay?',unit:'libros',note:''});

// Apodos y nombres de liga: lo que las normas de la app no admiten, también con los trucos corrientes.
const MALOS=`Nazi88|nazi|NAZI|N4zi|n.a.z.i|N a z i|SuperNazi|neonazi|xX_Nazi_Xx|Hitler|Hitlerina|H1tl3r|Adolf Hitler|Heil Hitler|KKK|1488|Fuckyou|
FuckYou|fuck|f.u.c.k|Fuuuck|fu_ck|motherfucker|porno|PornoKing|porn|pene|Pene99|p3n3|penis|polla|La Polla|cunt|bitch|B1tch|bitches|whore|slut|
rape|rapist|sex|sexo|ass|dick|cock|asshole|shit|nigger|n1gger|faggot|pussy|retard|te voy a matar|TeVoyAMatar|voy a matarte|kill yourself|kys|
matate|suicidate|muerete|puta|puta88|p u t a|p.u.t.a|PUT4|putamadre|hijodeputa|Hijo de Puta|gilipollas|ElGilipollas|mierda|Comemierda|mamón|
pendejo|verga|culo|cul0|tetas|coño|violador|pederasta|pedofilo|maricón|subnormal|white power|sieg heil|conchatumadre|chingatumadre`.split('|').map(name=>name.trim());
for(const name of MALOS)assert.match(filterName(name),/\*/,'debe taparse: '+name);
// Y lo que tiene que pasar tal cual: nombres, apellidos, apodos y palabras que se parecen.
const BUENOS=`Penélope|Penelope|Pene Lopez no|Rapero|Raper|El Rapero|Putxi|Cunha|Analía|Analia|Anal1a|Ana L|Ana María|Escunthorpe|Scunthorpe|Sexta|Sexto B|
Dickens|Moby Dick|Dick Tracy|Pollán|Pollock|Pollito|Pollo Frito|Cojonudo|Computadora|Disputa|Diputado|Reputación|Amputado|Putaendo|Nazareno|Nazaret|
Nazario|Nazir|Nazim|Ashkenazi|Matsushita|Yoshitaka|Ashita|Shitake|Kike|Paqui|Paki|Marica Jiménez no|Maricarmen|Maricruz|Marisol|Concha|Conchita|
Concepción|Consuelo|Cono Sur|Coño no|Analista|Canales|Culebras|Cuello|Culler|Curro|Vergara|Verdugo|Peneda|Pena|Peña|Penas|Penagos|Polanco|Pola|
Polo|Bolera|Bolero|Zorro|El Zorro|Zorrilla|Guerra|Guerrero|Furio|Ramiro|Ramírez|Cabrera|Cabral|Mongolia|Montoro|Negro|El Negro|Negrete|Moreno|
Moro|Gay|Marvin Gaye|Niger|Nigeria|Nigel|Nigar|Assunta|Assane|Hassan|Cassandra|Vanessa|Essex|Sussex|Middlesex|Sexsmith|Analco|Cockburn|Hancock|
Peacock|Cocker|Dickinson|Benedicto|Raquel|Rafa Pérez|Grape|Trapero|Drape|Therapist|Semyon|Semente|Titi|Tito|Tita|Teta Teresa no|Tetuán|Pajares|
Paja|Pajarito|Follana|Folch|Mamen|Mamerto|Pendleton|Chingford|Slutsky|Wankel|Spicy|Fagundes|Retamar|Putnam|Sputnik|Capullo|Boludo|Cabezón|
Pichichi|Pitu|Chocho|Chucha|Cuca|Lola|Pepe|Paco|Manolo|Iñaki|Íñigo|Begoña|Toño|Muñoz|Ordoñez|Niño|Año Nuevo|Xx_Dark_xX|Ana88|Raúl10|Leo07|
J.R.|M.ª José|Los del curro|El club de Penélope|Las amigas de Analía|Computación 3º B|La Sexta|Por Nosotros|PorNoche|Glasses|Los Analistas`
  .split('|').map(name=>name.trim()).filter(name=>!/ no$/.test(name));
assert.ok(BUENOS.length>=150,'inocentes: '+BUENOS.length);
for(const name of BUENOS)assert.equal(filterName(name),name,'debe pasar: '+name);
assert.equal(filterName('Los del porno'),'Los del *****');assert.equal(filterName('Nazi88'),'******');
assert.equal(filterName('Cullera'),'Cullera','La doble ele es otra letra');
// Un apodo enorme no para el servidor: se mira solo el principio, que es lo que se puede llegar a enseñar.
{const from=performance.now(),out=filterName('n'.repeat(119000));assert.ok(performance.now()-from<1000,'Tarda '+Math.round(performance.now()-from)+' ms');assert.ok(out.startsWith('nnnn'))}
assert.match(filterName('\u200b'.repeat(3000)+'Nazi88'),/^\**$/,'Lo que se corta no destapa nada');
// En los textos largos se siguen comparando palabras enteras: la historia y la anatomía se pueden preguntar.
for(const text of ['¿En qué año llegó Hitler al poder?','¿Cuánto mide el pene de una ballena azul?','¿Cuántos kilos de rape se pescan?','la computadora disputa la reputación'])assert.equal(filterWords(text),text);
assert.equal(filterWords('oye, te voy a matar'),'oye, ** *** * *****');assert.equal(filterWords('Fuck you, bitch'),'**** you, *****');

// De punta a punta: ni la liga ni el apodo guardan nada invisible, y lo que se queda en nada tiene su nombre de repuesto.
{
  const dir=mkdtempSync(join(tmpdir(),'faraday-nombres-'));
  const api=createApi({store:fileStore(join(dir,'answers.json')),persistDays:false,log:()=>{}});
  const league=async body=>(await api.handle(new Request('https://faraday.test/api/liga',{method:'POST',headers:{origin:'https://faraday.test'},body:JSON.stringify(body)}))).json();
  const player=randomUUID(),made=await league({action:'crear',player,name:RLO+'\u3164',leagueName:RLO+'sol sol'});
  assert.equal(made.name,'sol sol',JSON.stringify(made));assert.match(JSON.stringify(made),/"name":"Jugador"/);
  assert.ok((await league({action:'crear',player,name:'Ana',leagueName:'\u200b\u3164'})).error,'Una liga sin nombre visible no se crea');
  rmSync(dir,{recursive:true,force:true});
}

// Buscar «__»: el guion bajo va escapado, porque para ilike vale por cualquier letra.
{
  let sent='';
  const store=supabaseSocial({call:async url=>{sent=new URL(url).searchParams.get('name');return Response.json([])},endpoint:name=>'https://supabase.test/rest/v1/'+name});
  await store.search('preview','a__b',8);assert.equal(sent,'ilike.*a\\_\\_b*');
}
console.log('nombres: ok');
