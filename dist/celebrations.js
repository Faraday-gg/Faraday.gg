// Reglas compartidas de los gestos: qué hace el avatar en cada resultado y la rueda de emotes del jugador. Solo aspecto: no cambian
// puntos ni premios. Los gestos son piezas del catálogo (avatar.js, hueco «emote»), con su precio y su rareza (decisión 0147);
// aquí no se mira de quién son: quien llama (progress.js) solo pasa los que el jugador tiene.
(()=>{
  const t=window.I18n?.de('celebrations')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const EMOTES=Array.from(window.Avatar.CATALOG).filter(item=>item.slot==='emote').map(item=>({...item,label:item.label||item.name}));
  const MODES=[['all',t('Todos los modos')],['daily',t('Reto diario')],['archive',t('Archivo')],['duel',t('Duelo 1 vs 1')],['duel3',t('Duelo de tres')],['ranked',t('Clasificatorias')],['trends',t('Traza la tendencia')],['ascension',t('Ascensión')]];
  // when = cuándo pasa, para quien no se sabe las reglas: un ejemplo que cae dentro de `max` (lo que se desvía la respuesta).
  const TIERS=[
    {id:'clavada',max:window.CasiCasi?.LIMIT||1.1,clip:'clavada',rest:'cheer',name:t('¡Casi casi!'),when:t('Es 100 y dices 95')},
    {id:'acierto',max:1.9,clip:'salto',rest:'cheer',name:t('Muy cerca'),when:t('Es 100 y dices 150'),label:t('¡Muy cerca!')},
    {id:'cerca',max:5,clip:'casi',rest:'',name:t('Cerca'),when:t('Es 100 y dices 300')},
    {id:'lejos',max:10,clip:'encoger',rest:'meh',name:t('Lejos'),when:t('Es 100 y dices 700')},
    {id:'fallo',max:20,clip:'facepalm',rest:'sad',name:t('Fallo'),when:t('Es 100 y dices 1.500')},
    {id:'desastre',max:100,clip:'horror',rest:'sad',name:t('Desastre'),when:t('Es 100 y dices 5.000')},
    {id:'ko',max:Infinity,clip:'desmayo',rest:'ko',name:t('Ni de cerca'),when:t('Te vas lejísimos o no respondes')}
  ];
  const EXTRA=[
    {id:'victory',name:t('Victoria'),when:t('Ganas un duelo'),clip:'salto',rest:'cheer'},
    {id:'draw',name:t('Empate'),when:t('Empatas un duelo'),clip:'encoger',rest:''},
    {id:'defeat',name:t('Derrota'),when:t('Pierdes un duelo'),clip:'suspiro',rest:'sad'},
    {id:'welcome',name:t('Saludo'),when:t('Entras en la portada'),clip:'saludo',rest:''},
    {id:'reward',name:t('Premio'),when:t('Te toca una pieza muy buena en un cofre'),clip:'salto',rest:'cheer'}
  ];
  const CUES=[...TIERS,...EXTRA],valid=value=>value==='default'||value==='none'||EMOTES.some(item=>item.id===value);
  function normalize(raw){
    const result={};
    for(const [mode] of MODES){
      result[mode]={};
      for(const {id} of CUES){const value=raw?.[mode]?.[id];if(typeof value==='string'&&valid(value))result[mode][id]=value}
    }
    return result;
  }
  const tierOf=factor=>TIERS.find(tier=>Number.isFinite(factor)&&factor>=1&&factor<tier.max)||TIERS.at(-1);
  const trendTier=score=>TIERS[score>=950?0:score>=800?1:score>=600?2:score>=350?3:4];
  // Un trazo de 600–799 puntos conserva su puño original, aunque comparte el nivel «Cerca».
  function base(cue,mode){
    if(mode==='ascension'){const preset={clavada:['clavada','cheer'],acierto:['giro','cheer'],cerca:['puno','cheer'],lejos:['salto','cheer'],fallo:['saludo',''],ko:['encoger','meh']}[cue];if(preset)return {clip:preset[0],rest:preset[1]}}
    const row=CUES.find(item=>item.id===cue)||TIERS.at(-1);return mode==='trends'&&cue==='cerca'?{...row,clip:'puno'}:row}
  function choice(settings,mode,cue){return settings?.[mode]?.[cue]||settings?.all?.[cue]||'default'}
  function reaction(settings,mode,cue,{animate=true}={}){
    const original=base(cue,mode),picked=choice(settings,mode,cue),custom=EMOTES.find(item=>item.id===picked);
    if(picked==='none')return {mood:'still'};
    const {clip,rest}=custom?{clip:custom.id,rest:custom.rest}:original;
    if(!animate)return {mood:rest,repeat:'',quiet:true};
    return {clip,mood:'',then:rest,repeat:custom&&clip!=='desmayo'?clip:''};
  }
  // La selección, solo con los gestos que se tienen: donde falte uno (se fundió), vuelve el original del juego.
  function allowed(settings,has){
    const result={};
    for(const [mode] of MODES){
      result[mode]={};
      for(const [cue,value] of Object.entries(settings?.[mode]||{})){const item=EMOTES.find(one=>one.id===value);result[mode][cue]=item&&!has(item)?'default':value}
    }
    return result;
  }
  // Lo que ya usaba quien viene de antes de que costara y no ha comprado. Cada paso solo mira lo que dejó de ser gratis en su
  // decisión (freeUntil en avatar.js) y se calcula una vez (progress.js). Valen piezas y gestos: Avatar.conserved.
  const chosen=saved=>[...Object.values(normalize(saved?.celebrations)).flatMap(cues=>Object.values(cues)),...favorites(saved?.emotes)].map(id=>'emote:'+id);
  // Lo que lleva puesto: el look de ahora y, del otro cuerpo, lo que guarda su armario. La piel y el color de pelo de ese otro
  // no cuentan: al cambiar de cuerpo se llevan los de ahora.
  function worn(saved){
    const {Avatar}=window,now=Avatar.normalize(saved?.look),other=now.body==='mujer'?'hombre':'mujer',rest=saved?.closet?.[other];
    const keys=(look,slots)=>slots.map(slot=>slot+':'+look[slot]),slots=Avatar.SLOTS.map(([slot])=>slot);
    return [...keys(now,slots),...(rest?keys(Avatar.normalize({...rest,body:other}),slots.filter(slot=>slot!=='skin'&&slot!=='hairColor')):[])];
  }
  function since(step,keys,saved){
    const owned=Array.isArray(saved?.owned)?saved.owned:[],priced=key=>{const cut=key.indexOf(':');return window.Avatar.find(key.slice(0,cut),key.slice(cut+1))?.freeUntil===step};
    return keepOnly(keys.filter(key=>priced(key)&&!owned.includes(key)));
  }
  // Paso de la decisión 0147: los siete gestos que tenía elegidos o en la rueda.
  const kept=saved=>since(147,chosen(saved),saved);
  // Paso de la decisión 0149: además de los gestos, las piezas que llevaba puestas.
  const keptBasics=saved=>since(149,[...worn(saved),...chosen(saved)],saved);
  const keepOnly=keys=>Array.from(window.Avatar.conserved(keys));
  // Al juntar lo básico de este navegador y de la cuenta se suman las listas, hasta el tope por hueco y cuerpo. Delante van las
  // de ellas que están puestas en algún progreso de `saves`, así el tope nunca quita una que se lleve; luego, las listas en orden.
  const joinBasics=(saves,lists)=>{const all=lists.flatMap(list=>Array.isArray(list)?list:[]);return keepOnly([...saves.flatMap(worn).filter(key=>all.includes(key)),...all])};
  const loadout=(settings,mode)=>Object.fromEntries(CUES.map(({id})=>[id,choice(settings,mode,id)]));

  // ---- Categorías «Celebraciones» y «Emotes» del armario (progress.js).
  // Momentos que tiene cada modo, por grupos.
  const GROUPS=[['resultados',t('Al responder'),TIERS.map(tier=>tier.id)],['duelo',t('Al acabar un duelo'),['victory','draw','defeat']],['otros',t('Otros'),['welcome','reward']]];
  const ONLY={ascension:['clavada','acierto','cerca','lejos','fallo','ko'],trends:['clavada','acierto','cerca','lejos','fallo']},DUELS=['duel','duel3','ranked'];
  function cuesOf(mode){
    const allowed=ONLY[mode]||(mode==='all'?CUES.map(cue=>cue.id):[...GROUPS[0][2],...(DUELS.includes(mode)?GROUPS[1][2]:[])]);
    return CUES.filter(cue=>allowed.includes(cue.id));
  }
  const KINDS=[['celebracion',t('Alegría')],['baile',t('Baile')],['decepcion',t('Chasco')],['neutro',t('Indiferente')]];
  // La rueda de emotes: los favoritos del jugador (hasta WHEEL_MAX, en su orden) o, si no ha elegido, los tres gratis y
  // detrás los que haya conseguido (mine). Las dos caben en las teclas del 1 al 0.
  const WHEEL=['saludo','salto','encoger'],WHEEL_MAX=10;
  const favorites=raw=>Array.isArray(raw)?[...new Set(raw.filter(id=>typeof id==='string'&&EMOTES.some(item=>item.id===id)))].slice(0,WHEEL_MAX):[];
  function wheel(raw,mine=[]){
    const ids=favorites(raw);
    return (ids.length?ids:[...new Set([...WHEEL,...mine])].slice(0,WHEEL_MAX)).map(id=>{const item=EMOTES.find(one=>one.id===id);return {id,name:item.label,icon:item.icon}});
  }
  // En cuántos momentos (de todos los modos) ha puesto el jugador cada gesto: {gesto: n}. Los que ha puesto no se funden. Los de
  // serie no cuentan: el avatar los hace igual aunque se reciclen (decisión 0149).
  function used(settings){
    const count={};
    for(const [mode] of MODES)for(const {id} of cuesOf(mode)){const picked=choice(settings,mode,id);if(picked!=='default'&&picked!=='none')count[picked]=(count[picked]||0)+1}
    return count;
  }
  window.Celebrations={EMOTES,MODES,TIERS,CUES,normalize,tierOf,trendTier,choice,reaction,allowed,kept,keptBasics,keepOnly,joinBasics,loadout,GROUPS,cuesOf,KINDS,WHEEL_MAX,favorites,wheel,used};
})();
