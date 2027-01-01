// Cómo se escribe en inglés una respuesta de Ascensión: artículos, singulares y plurales, y las palabras corrientes que no son erratas.
// Trabaja con textos ya limpios (minúsculas, sin tildes ni signos: ascensionNormalize en lib/ascension.mjs).

export const sinArtículoInglés=clave=>clave.replace(/^(?:the|an?) (?=.)/,'').replace(/ /g,'');

const IRREGULARES=[['child','children'],['foot','feet'],['tooth','teeth'],['goose','geese'],['mouse','mice'],['louse','lice'],['person','people'],['ox','oxen'],['die','dice'],
  ['cactus','cacti'],['fungus','fungi'],['octopus','octopi'],['radius','radii'],['nucleus','nuclei'],['alga','algae'],['larva','larvae'],['vertebra','vertebrae']];
// Prendas y objetos que solo existen en plural: su «singular» es otra cosa (glasses, gafas; glass, vaso).
const SIN_SINGULAR=new Set(['glasses','sunglasses','eyeglasses','shorts','trunks','briefs','tights','pumps','slacks','goods','darts','checkers','marbles','jacks']);
// «dart» tampoco es una errata de «darts». Si es una respuesta o alias explícito sigue valiendo.
const SINGULARES_DISTINTOS=[...SIN_SINGULAR].map(una=>una.slice(0,una.endsWith('sses')?-2:-1));

function plurales(palabra){
  const formas=[palabra+'s'];
  if(/(?:[sxzo]|ch|sh)$/.test(palabra))formas.push(palabra+'es');
  if(/[^aeiou]y$/.test(palabra))formas.push(palabra.slice(0,-1)+'ies');
  if(/[^f]fe?$/.test(palabra))formas.push(palabra.replace(/fe?$/,'ves'));
  if(/man$/.test(palabra))formas.push(palabra.slice(0,-3)+'men');
  for(const [uno,varios] of IRREGULARES)if(palabra===uno)formas.push(varios);
  return formas;
}
function singulares(palabra){
  if(SIN_SINGULAR.has(palabra))return [];
  const formas=[];
  if(/[^su]s$/.test(palabra)&&!/is$/.test(palabra)||/[aeo]us$/.test(palabra))formas.push(palabra.slice(0,-1));
  if(/(?:[sxzo]|ch|sh)es$/.test(palabra))formas.push(palabra.slice(0,-2));
  if(/[^aeiou]ies$/.test(palabra))formas.push(palabra.slice(0,-3)+'y');
  if(/ves$/.test(palabra))formas.push(palabra.slice(0,-3)+'f',palabra.slice(0,-3)+'fe');
  if(/men$/.test(palabra))formas.push(palabra.slice(0,-3)+'man');
  for(const [uno,varios] of IRREGULARES)if(palabra===varios)formas.push(uno);
  return formas;
}
// El otro número de un nombre: apple → apples, berries → berry, cup of tea → cups of tea. Cambia la última palabra y, si lleva detrás
// «of», «with»…, la que va delante. Pueden salir formas que no existen («mans»): no estorban, porque nadie más las usa. Las de una o dos
// letras no cambian: son símbolos y siglas.
export function otroNúmero(clave){
  const formas=new Set(),trozos=[clave.length],medio=/ (?:of|with|in|on|for|from|and) /.exec(clave);if(medio)trozos.push(medio.index);
  for(const fin of trozos){
    const inicio=clave.lastIndexOf(' ',fin-1)+1,palabra=clave.slice(inicio,fin);if(palabra.length<3||/\p{N}/u.test(palabra))continue;
    for(const forma of [...plurales(palabra),...singulares(palabra)])if(forma.length>2)formas.add(clave.slice(0,inicio)+forma+clave.slice(fin));
  }
  formas.delete(clave);return [...formas];
}

// Lo que en inglés ya es una palabra no es una errata de otra («house» no es «horse»). Hace lo que protectedWords en content/ascension.json;
// a estas se suman todos los nombres en inglés del banco.
export const PALABRAS_INGLESAS=`about above actor adult after again agent album alive alone anger angle angry apart arch army aunt award baby back bank barn base bath bean bear beard beast beat
beauty bed beer bell belly bench bend best bird birth black blade blame blank blast blend blind block blood bloom board boat body bone book boot border boss bottle bottom bounce bowl brain brake branch brand brave
bread break breath brick bride bridge brief bright bring broad brother brown brush build burn bush button cable cake call camera camp candle candy card care carol cart case cash castle catch cause cave cell chain
chair chalk chance change charm chart chase cheap cheat check cheek cheer chess chest chief child chill chin choice church circle city claim class clean clear clerk click cliff climb clock close cloth cloud clown
coach coast coat code coffee coin cold color colour comb come comic cook cool copy cord corn corner couch count country course court cousin cover crack craft crash cream crew crime cross crowd crown cruel crush
curve dance dark data date daughter dawn dead deal dear death deep desk dinner dirt dirty dish doctor door double doubt down draft drain drama draw dream dress drink drive drop drum dust earth east easy edge eight
empty enemy enter entry equal error event exam extra face fact fair faith fall false family farm fast father fault fear feast feel fence fever field fight film final find fine finger fire first five flag flame
flash flat flesh float flood floor flour flower fluid folk food foot force forest fork form frame fresh friend front frost fruit fuel full funny game garden gate ghost giant gift girl give glass globe glory glove
glue gold good grace grade grain grand grant grass grave gray great green grey grid grill group guard guess guest guide habit hair half hall hammer hand handle happy harbor hard hate head heart heat heavy hello
help hill hint hobby hold hole home honey honor hope horror hospital host hotel hour house huge human hunt hurry idea image inside iron island item jail join joint joke judge juice jump keep kick kind king kiss
kitchen knee knife knock know lady lake lamp land lane large last late laugh layer leaf learn leather leave left legal lemon letter level light like limit line list little live load loan local lock long look loose
love lower lucky lunch magic mail make market match matter maybe meal mean meat medal metal middle might milk mind mine minor mirror model money month mood moon morning mother motor mountain mouse mouth move movie
much music name narrow near neck need nerve never news next nice night nine noise north nose note nothing novel number nurse ocean offer office open orange order other outside oven owner page pain paint pair
panel paper park part party past paste path pause peace phone photo piano pick picture piece pilot pink pipe pitch place plain plan plane plant plate play please point poison pole poor porch port post pot pound
power press price pride prince print prize proud pull pulse punch pure purple push queen quick quiet quite race radio rain raise range rate reach read ready real rest rice rich ride right ring rise river road
roast rock roof room root rope rough round route row royal ruler rush safe sail salt same sand sauce save scale scene school scope score screen seat second secret seed sense serve seven shade shadow shake shame
shape share sharp sheet shelf shell shine ship shirt shock shoe shoot shop shore short shot shoulder shout show shower sick side sight sign silent silk silver simple sing single sink sister size skill skin skirt
sleep slice slide slope slow small smart smell smile smoke smooth snack snow soap soft soil solid song sound soup south space spare speak speed spell spend spice spirit split spoon sport spot spring square stable
stack stage stain stair stamp stand star stare start state station stay steak steam steel steep step stick stiff still stock stomach stone stop store storm story stove strange straw stream street strike string
strong study stuff style sugar suit summer sunny super sure surface sweat sweet swing sword table tail take tale talk taste teach team tear tell tent test thank thick thief thin thing think third three throat
throne throw thumb ticket tiger tight time tire tired title toast today toilet tool tooth top total touch tough towel tower town toy track trade trail train trash treat tree trial trick trip trouble truck true
trust truth twelve twice twin uncle under union upper upset value video view visit voice wagon waist wait walk wall want warm wash waste watch water wave wealth weapon wear weather week weight wheel where while
white whole wide wife wild wind window wine wing winter wish witch woman wonder wood wool word work world worry worst wound wrap write wrong yard year yellow young youth
ones sell margin flake drawn packs lying longer gills writing waiting passes reddish solve sale clone kill shall terms types role former basis lack steal scan suffer grab tune shed grow maker cost though inch fail starting
weaker bite gang wider shift weak mark swap site barrier span manager shallow poll darker into decades most going solar crushed larger bunch gain lose doing reserve being better win meet absolute vote stuck slash canvas
topic handy term char latter okay whine primed quadruple insure punct decay boring later unit bigger stale done strip scary prone mix user quit without use over dozen moved served stood taller survey combined closed theater
closest loaded couple self stretch dump closer drunk able canyon walked cannot task copied clash leader crate normal area gram lie painted cancel fix alter flock hire ease math counted faster turned plus eating ton cooked blink
greater hear mode chased flight danger charge pocket battle harder tunnel soon tied fill matched drank hide certain ratio knot stopped proof fold slower reader mixed basic pointing opt core dash hover nicer printing chosen bind
handler matcher slight compute clever hairy taint clearer facet basics peter coop arts estate freeze icon spill player lot heist watched printed misc own glad leak therein scanned sender dumps watcher would less each rounded nap
height mass ahead beach taken pulled current buy apply breed clink checked carries heard pass boil tone die audit ask phase denote gripe discuss medial audio menu tearing driving across talking forty shipping living growing seen
even really ruin evening having pinning sharing ruby relax rely bare padding delay giving wishing mail pushing failing comply mips here linking dumb worse bearer act inspect insert defer fame notion framer motion carry began meant
maze stem curly roman flaw raced hiding skip needless picky according planned stroll age older folded chat noted trained boost curse deeper sip changed launch least wrapped tenth scored species remove loss sit jumped tip cent text
sticking minus slack prevent issue warn creating marked bracket licensed creative fruity suite raising send carp tracked cased baseline licence licensed filed concealed main dated pruned silly cute were theme bail finish this
accidental either sample bonus simpler bias slave focus brisk onto sent lived resident shopping concert stored hoping upward reverse status strategy aware whilst merely mere risky popping decent aloud seem see speaking fetch since
found bound manual threw medical stated hungry begin bit fit pile vary high had halve feed thicker aside dealt confess browse font daily barely what champion allow nature also feather popular fallen master static freed bored supply
nasty shuffle faint clause traveler more get animal zone stolen fewer broke published designed career grocery produce assembled polite impress forget broken landscape consult policy media joined aid manner driven cleaned factor
principle influence valued assist developed crafted waited cabin quirk prove fully rent staff peek putty redone say doubled probe sort mock croak locked evil loud village browser clever plump demon beers deer trainer boast`.split(/\s+/);
PALABRAS_INGLESAS.push(...SINGULARES_DISTINTOS);
