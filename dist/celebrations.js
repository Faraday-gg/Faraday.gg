// Reglas compartidas de los gestos: qué hace el avatar en cada resultado y la rueda de emotes del jugador. Solo aspecto: no cambian
// puntos ni premios. Los gestos son piezas del catálogo (avatar.js, hueco «emote»), con su precio y su rareza (decisión 0147);
// aquí no se mira de quién son: quien llama (progress.js) solo pasa los que el jugador tiene.
(()=>{
  const EMOTES=Array.from(window.Avatar.CATALOG).filter(item=>item.slot==='emote').map(item=>({...item,label:item.label||item.name}));
  const MODES=[['all','Todos los modos'],['daily','Reto diario'],['archive','Archivo'],['duel','Duelo 1 vs 1'],['duel3','Duelo de tres'],['ranked','Clasificatorias'],['trends','Traza la tendencia'],['ascension','Ascensión']];
  // when = cuándo pasa, para quien no se sabe las reglas: un ejemplo que cae dentro de `max` (lo que se desvía la respuesta).
  const TIERS=[
    {id:'clavada',max:window.CasiCasi?.LIMIT||1.1,clip:'clavada',rest:'cheer',name:'¡Casi casi!',when:'Es 100 y dices 95'},
    {id:'acierto',max:1.9,clip:'salto',rest:'cheer',name:'Muy cerca',when:'Es 100 y dices 150',label:'¡Muy cerca!'},
    {id:'cerca',max:5,clip:'casi',rest:'',name:'Cerca',when:'Es 100 y dices 300'},
    {id:'lejos',max:10,clip:'encoger',rest:'meh',name:'Lejos',when:'Es 100 y dices 700'},
    {id:'fallo',max:20,clip:'facepalm',rest:'sad',name:'Fallo',when:'Es 100 y dices 1.500'},
    {id:'desastre',max:100,clip:'horror',rest:'sad',name:'Desastre',when:'Es 100 y dices 5.000'},
    {id:'ko',max:Infinity,clip:'desmayo',rest:'ko',name:'Ni de cerca',when:'Te vas lejísimos o no respondes'}
  ];
  const EXTRA=[
    {id:'victory',name:'Victoria',when:'Ganas un duelo',clip:'salto',rest:'cheer'},
    {id:'draw',name:'Empate',when:'Empatas un duelo',clip:'encoger',rest:''},
    {id:'defeat',name:'Derrota',when:'Pierdes un duelo',clip:'suspiro',rest:'sad'},
    {id:'welcome',name:'Saludo',when:'Entras en la portada',clip:'saludo',rest:''},
    {id:'reward',name:'Premio',when:'Te toca una pieza muy buena en un cofre',clip:'salto',rest:'cheer'}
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
  // Los gestos de pago que ya usaba quien viene de antes de que costaran (decisión 0147): los que tenía elegidos o en la rueda
  // y no ha comprado. Solo los que entonces eran gratis: los de la ampliación (wide) nunca lo fueron.
  const keepable=id=>EMOTES.some(item=>item.id===id&&item.price>0&&!item.wide);
  function kept(saved){
    const ids=[...Object.values(normalize(saved?.celebrations)).flatMap(cues=>Object.values(cues)),...favorites(saved?.emotes)],owned=Array.isArray(saved?.owned)?saved.owned:[];
    return [...new Set(ids)].filter(keepable).map(id=>'emote:'+id).filter(key=>!owned.includes(key));
  }
  const keepOnly=keys=>[...new Set(Array.isArray(keys)?keys:[])].filter(key=>typeof key==='string'&&key.startsWith('emote:')&&keepable(key.slice(6)));
  const loadout=(settings,mode)=>Object.fromEntries(CUES.map(({id})=>[id,choice(settings,mode,id)]));

  // ---- Categorías «Celebraciones» y «Emotes» del armario (progress.js).
  // Momentos que tiene cada modo, por grupos.
  const GROUPS=[['resultados','Al responder',TIERS.map(tier=>tier.id)],['duelo','Al acabar un duelo',['victory','draw','defeat']],['otros','Otros',['welcome','reward']]];
  const ONLY={ascension:['clavada','acierto','cerca','lejos','fallo','ko'],trends:['clavada','acierto','cerca','lejos','fallo']},DUELS=['duel','duel3','ranked'];
  function cuesOf(mode){
    const allowed=ONLY[mode]||(mode==='all'?CUES.map(cue=>cue.id):[...GROUPS[0][2],...(DUELS.includes(mode)?GROUPS[1][2]:[])]);
    return CUES.filter(cue=>allowed.includes(cue.id));
  }
  const KINDS=[['celebracion','Alegría'],['baile','Baile'],['decepcion','Chasco'],['neutro','Indiferente']];
  // La rueda de emotes: los favoritos del jugador (hasta WHEEL_MAX, en su orden) o, si no ha elegido, los ocho de serie y
  // detrás los que haya conseguido (mine). Las dos caben en las teclas del 1 al 0.
  const WHEEL=['saludo','puno','giro','bailar','negar','pensar','hombros','suspiro'],WHEEL_MAX=10;
  const favorites=raw=>Array.isArray(raw)?[...new Set(raw.filter(id=>typeof id==='string'&&EMOTES.some(item=>item.id===id)))].slice(0,WHEEL_MAX):[];
  function wheel(raw,mine=[]){
    const ids=favorites(raw);
    return (ids.length?ids:[...new Set([...WHEEL,...mine])].slice(0,WHEEL_MAX)).map(id=>{const item=EMOTES.find(one=>one.id===id);return {id,name:item.label,icon:item.icon}});
  }
  // En cuántos momentos (de todos los modos) sale cada gesto con la selección del jugador: {gesto: n}. Los que salen no se funden.
  function used(settings){
    const count={};
    for(const [mode] of MODES)for(const {id} of cuesOf(mode)){const {clip}=reaction(settings,mode,id);if(clip)count[clip]=(count[clip]||0)+1}
    return count;
  }
  window.Celebrations={EMOTES,MODES,TIERS,CUES,normalize,tierOf,trendTier,choice,reaction,allowed,kept,keepOnly,loadout,GROUPS,cuesOf,KINDS,WHEEL_MAX,favorites,wheel,used};
})();
