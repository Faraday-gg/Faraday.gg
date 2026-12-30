// Catálogo del avatar (decisiones 0024 y 0025). El avatar es un personaje 3D propio, de estética de calle, que dibuja
// avatar3d.js. Aquí vive lo que no necesita 3D: los huecos, las piezas con su precio y la traducción de un «look»
// ({hueco: identificador}) a lo que hay que dibujar. Un precio se paga con faradios (progress.js); level = la pieza se
// desbloquea gratis al llegar a ese nivel; casi = al sumar ese número de «Casi casi» (decisión 0030); circuito = por el Circuito de amigos (decisión 0038):
// 'bienvenida' para quien entra invitado o el número de amigos conectados; rango = al llegar a ese rango en las clasificatorias y
// medalla = al conseguir esa medalla o insignia (decisión 0080). Además de las marcas propias (≈, FRDY) hay piezas de marcas reales
// (decisión 0026), con su logotipo y los colores de sus modelos. Los logotipos están en avatar-logos.js y avatar3d.js.
// Hay dos cuerpos, hombre y mujer (decisión 0028), cada uno con su colección: las mismas piezas por hueco y a los mismos
// precios. for = cuerpo al que pertenece la pieza; sin for vale para los dos (color de pelo, piel, skins completas, gestos y «Nada»).
(()=>{
  const PAPER='#fffdf7';
  const PALETTE={
    SKIN:{clara:'#ffd9b8',miel:'#f2bd8c',tostada:'#d99c6c',canela:'#b5744a',cacao:'#8a5637',ebano:'#5e3a26',robot:'#c9ccd3'},
    HAIR:{castano:'#6b4a34',negro:'#24242b',rubio:'#f0c75e',pelirrojo:'#d9683c',gris:'#b9b6ae',platino:'#f2efe6',azul:'#3fa9f5',rosa:'#ff7aa8',verde:'#2fd67b',violeta:'#9a7df0',naranja:'#ff8a2a',turquesa:'#22c7c0'},
    CLOTH:{negro:'#262b35',blanco:PAPER,crema:'#efe7d4',gris:'#9aa0ab',marino:'#23395b',burdeos:'#7d1f2e',rojo:'#e5383b',coral:'#ff6548',amarillo:'#ffc93c',verde:'#2f7d55',menta:'#b9ecd6',azul:'#3fa9f5',morado:'#5b3fa0',lila:'#cdbcff',rosa:'#ff9dbd',oliva:'#6b7a4c',marron:'#8a5a33',trigo:'#d9a441'},
    DENIM:{lavado:'#a9c3e3',vaquero:'#5b7fb5',indigo:'#2f4674',negro:'#262b35',gris:'#9aa0ab',crema:'#efe7d4',arena:'#d9b98a',oliva:'#6b7a4c',burdeos:'#7d1f2e',morado:'#5b3fa0',rojo:'#e5383b',rosa:'#ff9dbd',lila:'#cdbcff'}
  };
  const SLOTS=[['costume','Skins'],['outfit','Trajes'],['top','Ropa'],['bottom','Pantalón'],['shoes','Zapatillas'],['hat','Cabeza'],['hair','Peinado'],['hairColor','Color de pelo'],['glasses','Gafas'],['neck','Cuello'],['extra','Extras'],['face','Cara'],['skin','Piel']];
  // set = lo que la pieza cambia en el dibujo; extras = accesorios que se suman.
  const item=(slot,id,name,price=0,more={})=>({slot,id,name,price,...more});
  const top=(id,name,price,type,color,trim,print='',more={})=>item('top',id,name,price,{set:{top:type,topColor:color,trimColor:trim,print},...more});
  const bottom=(id,name,price,type,color,logo='')=>item('bottom',id,name,price,{set:{bottom:type,bottomColor:color,bottomLogo:logo}});
  // trim = segundo color de la zapatilla (lengüeta, empeine y talón); logo = logotipo del lateral.
  const shoes=(id,name,price,type,color,trim='',logo='',more={})=>item('shoes',id,name,price,{set:{shoes:type,shoesColor:color,shoesTrim:trim,shoesLogo:logo,shoesLogoColor:'',shoesSole:'',...more}});
  const hat=(id,name,price,type,color='negro',trim='blanco',more={})=>item('hat',id,name,price,{set:{hat:type,hatColor:color,hatTrim:trim},...more});
  // Piezas de marca: el estampado '@marca' pone su logotipo en la prenda; en gorros, pantalones y zapatillas va aparte.
  const brandHat=(id,name,price,type,color,trim,brand)=>hat(id,name,price,type,color,trim,{set:{hat:type,hatColor:color,hatTrim:trim,hatBrand:brand}});
  const BODIES=[['hombre','Hombre'],['mujer','Mujer']];
  // ---------- Ampliación del armario (decisión 0146): veinte piezas nuevas por apartado. Sus dibujos no están en avatar3d.js
  // sino en dist/armario/<apartado>.js, que se carga cuando hace falta; en el dibujo se nombran «apartado/pieza».
  // Cada fila empieza por lo que cuesta: un precio en faradios (0 = gratis), at(n) = gratis al llegar al nivel n o basic(precio) =
  // lo que fue gratis hasta la decisión 0149.
  // En las que tienen colección por cuerpo, la fila lleva la pieza de hombre y la de mujer: misma casilla, mismo precio.
  const at=level=>({level});
  // pase(temporada, valor) = exclusiva del pase de batalla de esa temporada (lib/pase.mjs). No vuelve nunca: ni se vende, ni sale en
  // cofres, ni se funde, tampoco cuando acaba la temporada; por eso price es 0 y tests/ganadas.test.mjs no deja que tenga otro.
  // worth = lo que vale, para lo que se da si ya se tiene. soloPlus = va en la pista Plus: en la app de iOS, que no la tiene,
  // solo se ve si ya se tiene.
  const pase=(season,worth,more={})=>({pase:season,worth,...more});
  // El número y las fechas de esas temporadas (hora de Madrid, las dos incluidas): antes, el armario no enseña sus piezas;
  // después, solo a quien las tiene (over, más abajo).
  const PASES={t2:{n:2,from:'2027-02-01',to:'2027-03-28'}};
  // Lo que fue gratis y ahora se paga lleva freeUntil = la decisión que le puso precio: quien ya jugaba lo conserva si lo usaba
  // (conserved, más abajo). basic = lo básico del armario (decisión 0149): en las filas, el precio; suelta, la pieza.
  // earlier = los siete gestos que ya costaban desde la 0147.
  const basic=value=>typeof value==='number'?{price:value,freeUntil:149}:{...value,freeUntil:149},earlier=entry=>({...entry,freeUntil:147});
  const MORE={
    // ==== inicio: trajes ====
    // Conjunto completo: sustituye a la ropa, el pantalón y las zapatillas; la cara, el pelo y la piel siguen siendo los del
    // jugador. wear = colores de la silueta de reserva (cuerpo, piernas y pies); capped:true si trae su propio gorro (al ponérselo se
    // quita el que se llevara; después se puede cambiar por otro). [precio, [id, nombre, {set}], [id, nombre, {set}]]
    outfit:[
      [basic(150),['pijama-ovejas','Cuenta ovejas',{set:{outfit:'trajes/pijama-h',wear:['#7fb6e8','#7fb6e8','#fffdf7']}}],['pijama-lunas','Pijama de lunas',{set:{outfit:'trajes/pijama-m',wear:['#4b3f8f','#4b3f8f','#ff9dbd']}}]],
      [basic(150),['peto-huerta','Peto de huerta',{set:{outfit:'trajes/huerta-h',wear:['#c4873c','#c4873c','#3c7a5a']}}],['peto-girasol','Peto girasol',{set:{outfit:'trajes/huerta-m',wear:['#4f9a8b','#4f9a8b','#ff7a5c']}}]],
      [at(7),['mono-carreras','Vuelta rápida',{set:{outfit:'trajes/carreras-h',wear:['#d93434','#d93434','#fffdf7']}}],['mono-relampago','Piloto relámpago',{set:{outfit:'trajes/carreras-m',wear:['#1f7f86','#1f7f86','#fff3c9']}}]],
      [at(20),['boxeo-kilovatio','Campeón Kilovatio',{set:{outfit:'trajes/boxeo-h',wear:['#26376b','#fffdf7','#d93434']}}],['boxeo-megavatia','Campeona Megavatia',{set:{outfit:'trajes/boxeo-m',wear:['#f4eefc','#2c2540','#7b4fd0']}}]],
      [at(36),['armadura-sol','Armadura del alba',{set:{outfit:'trajes/armadura-h',wear:['#c3ccd8','#2a3350','#c3ccd8']}}],['armadura-rosa','Armadura de rosas',{set:{outfit:'trajes/armadura-m',wear:['#eab6a6','#4a2233','#eab6a6']}}]],
      [150,['chef','Alta cocina',{capped:true,set:{outfit:'trajes/cocina-h',wear:['#fffdf7','#2b2f3a','#2b2f3a']}}],['repostera','Repostera de guardia',{capped:true,set:{outfit:'trajes/cocina-m',wear:['#fff6ee','#8fd8cf','#ff8fb0']}}]],
      [200,['enfermero','Enfermero de planta',{set:{outfit:'trajes/enfermeria-h',wear:['#2f9c95','#2f9c95','#fffdf7']}}],['enfermera','Enfermera de urgencias',{set:{outfit:'trajes/enfermeria-m',wear:['#6fa8e8','#6fa8e8','#ff9dbd']}}]],
      [250,['dia-charcos','Que llueva, que llueva',{capped:true,set:{outfit:'trajes/lluvia-h',wear:['#ffc93c','#3a4a66','#2f7dc2']}}],['rana-charco','Rana de charco',{capped:true,set:{outfit:'trajes/lluvia-m',wear:['#6cc46a','#3a4a66','#ffc93c']}}]],
      [300,['judogi-negro','Cinturón negro',{set:{outfit:'trajes/judogi-h',wear:['#fffdf7','#fffdf7','#f2bd8c']}}],['judogi-amarillo','Reina del tatami',{set:{outfit:'trajes/judogi-m',wear:['#3a6fd0','#3a6fd0','#f2bd8c']}}]],
      [350,['lab-probetas','Profesor Probeta',{set:{outfit:'trajes/laboratorio-h',wear:['#f7f8f6','#4a5568','#e0463c']}}],['lab-matraz','Doctora Matraz',{set:{outfit:'trajes/laboratorio-m',wear:['#f7f8f6','#2f3650','#ffc93c']}}]],
      [400,['esmoquin','Esmoquin de medianoche',{set:{outfit:'trajes/esmoquin-h',wear:['#232a45','#232a45','#14171d']}}],['gala-marfil','Gala de marfil',{set:{outfit:'trajes/esmoquin-m',wear:['#fbf3e2','#23262f','#d9a441']}}]],
      [450,['apicultor','Señor de las colmenas',{capped:true,set:{outfit:'trajes/apicultura-h',wear:['#f3ecd6','#f3ecd6','#8a5a33']}}],['apicultora','Abeja reina',{capped:true,set:{outfit:'trajes/apicultura-m',wear:['#ffd766','#ffd766','#7b4fd0']}}]],
      [500,['bombero','Parque de bomberos',{capped:true,set:{outfit:'trajes/bomberos-h',wear:['#2c3550','#2c3550','#2b2622']}}],['bombera','Bombera al rescate',{capped:true,set:{outfit:'trajes/bomberos-m',wear:['#cf9b4e','#cf9b4e','#3a2c22']}}]],
      [600,['zorro-mullido','Zorro mullido',{capped:true,set:{outfit:'trajes/zorro',wear:['#f0843a','#f0843a','#34313d']}}],['ajolote-mullido','Ajolote mullido',{capped:true,set:{outfit:'trajes/ajolote',wear:['#ffb3c8','#ffb3c8','#ff8fae']}}]],
      [700,['paseo-espacial','Paseo espacial',{capped:true,set:{outfit:'trajes/espacio-h',wear:['#f4f5f2','#f4f5f2','#5d6878']}}],['comandante-luna','Comandante Luna',{capped:true,set:{outfit:'trajes/espacio-m',wear:['#e9e2fb','#e9e2fb','#4a4570']}}]],
      [800,['don-caudales','Don Caudales',{set:{outfit:'trajes/magnate-h',wear:['#1f6b52','#5b2350','#7a4a2b']}}],['dona-dividendos','Doña Dividendos',{set:{outfit:'trajes/magnate-m',wear:['#c4276a','#262338','#e9b949']}}]],
      [900,['buzo-hondo','Buzo de aguas hondas',{capped:true,set:{outfit:'trajes/buzo-h',wear:['#cda76a','#cda76a','#7a4a2b']}}],['buceadora','Dama del arrecife',{capped:true,set:{outfit:'trajes/buzo-m',wear:['#2f8f95','#2f8f95','#ff7a6b']}}]],
      [1200,['gira-mundial','Estrella de estadio',{set:{outfit:'trajes/concierto-h',wear:['#d9c8f0','#1d1b2b','#ff3fa4']}}],['diva-neon','Diva de neón',{set:{outfit:'trajes/concierto-m',wear:['#2a1f52','#2a1f52','#ff4fa8']}}]],
      [1500,['levita-bobinas','Levita de bobinas',{set:{outfit:'trajes/levita-h',wear:['#1f3f63','#1f3f63','#2b2430']}}],['dama-relampago','Dama del relámpago',{set:{outfit:'trajes/levita-m',wear:['#5a2b78','#5a2b78','#2b2430']}}]],
      [2000,['jaula-faraday','Jaula de Faraday',{capped:true,set:{outfit:'trajes/jaula-h',wear:['#d98a55','#1c2440','#d98a55']}}],['jaula-aurora','Jaula de la aurora',{capped:true,set:{outfit:'trajes/jaula-m',wear:['#e3a08c','#33204f','#e3a08c']}}]],
      [pase('t2',2000,{soloPlus:true}),['pregonero','Pregonero de la feria',{capped:true,set:{outfit:'trajes/pregonero',wear:['#e5383b','#16213f','#16213f']}}],['pregonera','Pregonera de la feria',{capped:true,set:{outfit:'trajes/pregonera',wear:['#e5383b','#fff3d9','#22b8a8']}}]],
    ],
    // ==== fin: trajes ====
    // ==== inicio: skins ====
    // Personajes enteros, para los dos cuerpos. tones = silueta de reserva (cabeza, cuerpo, piernas y pies). [precio, id, nombre, {set}]
    costume:[
      [at(14),'calcetin','Calcetín Suelto',{set:{costume:'skins/calcetin',tones:['#f3e6c8','#5b4bb0','#5b4bb0','#f08a3c']}}],
      [at(24),'nimbo','Nimbo',{set:{costume:'skins/nimbo',tones:['#dfeaf7','#ffcf3d','#8fa7c8','#3565b8']}}],
      [at(40),'bobino','Bobino',{set:{costume:'skins/bobino',tones:['#d9804a','#d9804a','#2c3440','#2a6f77']}}],
      [at(60),'hojarasco','Hojarasco',{set:{costume:'skins/hojarasco',tones:['#7f8742','#ecd3a0','#7f8742','#7f8742']}}],
      [700,'migas','Migas',{set:{costume:'skins/migas',tones:['#f6d79c','#a9622c','#f6d79c','#c9324a']}}],
      [700,'pinchin','Pinchín',{set:{costume:'skins/pinchin',tones:['#4fa36a','#cf6f43','#4fa36a','#cf6f43']}}],
      [900,'remiendo','Remiendo',{set:{costume:'skins/remiendo',tones:['#e9e4f7','#e9e4f7','#e9e4f7','#e5533d']}}],
      [900,'remanso','Don Remanso',{set:{costume:'skins/remanso',tones:['#a9754a','#2fa79b','#a9754a','#f7f3e8']}}],
      [1000,'malapila','Mala Pila',{set:{costume:'skins/malapila',tones:['#3a2f63','#3a2f63','#201b36','#c8e63c']}}],
      [1000,'derretina','Derretina',{set:{costume:'skins/derretina',tones:['#f79ab8','#e8a955','#f79ab8','#6b3a26']}}],
      [1200,'branquio','Branquio',{set:{costume:'skins/branquio',tones:['#7a467c','#1f8f86','#7a467c','#7a467c']}}],
      [1200,'ulula','Doctora Ulula',{set:{costume:'skins/ulula',tones:['#8a5a3c','#f7f8fb','#2d5fae','#f2a02c']}}],
      [1400,'filamento','Filamento',{set:{costume:'skins/filamento',tones:['#ffe88c','#26334f','#26334f','#d9a42c']}}],
      [1400,'musgon','Musgón',{set:{costume:'skins/musgon',tones:['#6fae4a','#8d95a0','#8d95a0','#8d95a0']}}],
      [1600,'tintero','Don Tintero',{set:{costume:'skins/tintero',tones:['#a8324e','#26304f','#a8324e','#a8324e']}}],
      [1600,'burbujo','Burbujo',{set:{costume:'skins/burbujo',tones:['#7a56dd','#5b3fb0','#2a2350','#ff5d8f']}}],
      [1800,'doncucu','Don Cucú',{set:{costume:'skins/doncucu',tones:['#8b4f2b','#2f7a55','#4e2a17','#8b4f2b']}}],
      [2000,'medusela','Medusela',{set:{costume:'skins/medusela',tones:['#8f7bea','#4b3fa6','#1d2a63','#c9b8f5']}}],
      [2400,'bigotes','Capitana Bigotes',{set:{costume:'skins/bigotes',tones:['#59617a','#f3f5fa','#f3f5fa','#27335a']}}],
      [3000,'geodora','Geodora',{set:{costume:'skins/geodora',tones:['#8f5be8','#4a5578','#4a5578','#4a5578']}}],
    ],
    // ==== fin: skins ====
    // ==== inicio: zapatillas ====
    // [precio, [id, nombre, {set}], [id, nombre, {set}]]
    shoes:[
      [basic(60),['alpargatas','Alpargatas de pueblo',{set:{shoes:'zapatillas/alpargata',shoesColor:'marino',shoesTrim:'blanco'}}],['alpargatas-lazo','Alpargatas de lazo',{set:{shoes:'zapatillas/alpargata-lazo',shoesColor:'rojo',shoesTrim:'crema'}}]],
      [basic(50),['chanclas-pisci','Chanclas de piscina',{set:{shoes:'zapatillas/chancla',shoesColor:'azul',shoesTrim:'blanco'}}],['chanclas-flor','Chanclas de flor',{set:{shoes:'zapatillas/chancla-flor',shoesColor:'coral',shoesTrim:'blanco'}}]],
      [80,['zuecos','Zuecos de madera',{set:{shoes:'zapatillas/zueco',shoesColor:'trigo',shoesTrim:'azul'}}],['zuecos-flor','Zuecos floreados',{set:{shoes:'zapatillas/zueco-flor',shoesColor:'menta',shoesTrim:'rosa'}}]],
      [100,['sandalia-calcetin','Sandalia y calcetín',{set:{shoes:'zapatillas/sandalia-calcetin',shoesColor:'marron',shoesTrim:'rojo'}}],['sandalia-volante','Sandalias con volante',{set:{shoes:'zapatillas/sandalia-volante',shoesColor:'morado',shoesTrim:'lila'}}]],
      [120,['botas-charco','Botas de charco',{set:{shoes:'zapatillas/charco',shoesColor:'amarillo',shoesTrim:'marino'}}],['botas-topitos','Botas de topitos',{set:{shoes:'zapatillas/charco-lunares',shoesColor:'menta',shoesTrim:'coral'}}]],
      [150,['mocasines','Mocasines con borlas',{set:{shoes:'zapatillas/mocasin',shoesColor:'burdeos',shoesTrim:'trigo'}}],['bailarinas','Bailarinas con lazo',{set:{shoes:'zapatillas/bailarina',shoesColor:'rosa',shoesTrim:'burdeos'}}]],
      [180,['pantuflas-grunonas','Pantuflas gruñonas',{set:{shoes:'zapatillas/pantufla-grunona',shoesColor:'morado',shoesTrim:'amarillo'}}],['pantuflas-orejonas','Pantuflas orejonas',{set:{shoes:'zapatillas/pantufla-orejona',shoesColor:'lila',shoesTrim:'rosa'}}]],
      [at(4),['garras-mullidas','Garras mullidas',{set:{shoes:'zapatillas/garras',shoesColor:'verde',shoesTrim:'amarillo'}}],['patitas-gato','Patitas de gato',{set:{shoes:'zapatillas/patitas-gato',shoesColor:'gris',shoesTrim:'marino'}}]],
      [200,['botas-montana','Botas de montaña',{set:{shoes:'zapatillas/montana',shoesColor:'oliva',shoesTrim:'rojo'}}],['botas-nieve','Botas de nieve',{set:{shoes:'zapatillas/nieve',shoesColor:'azul',shoesTrim:'blanco'}}]],
      [250,['zapatones-payaso','Zapatones de payaso',{set:{shoes:'zapatillas/payaso',shoesColor:'azul',shoesTrim:'coral'}}],['claque','Charol de claqué',{set:{shoes:'zapatillas/claque',shoesColor:'negro',shoesTrim:'rojo'}}]],
      [280,['camperas','Camperas de rodeo',{set:{shoes:'zapatillas/campera',shoesColor:'marron',shoesTrim:'trigo'}}],['camperas-flecos','Camperas con flecos',{set:{shoes:'zapatillas/campera-flecos',shoesColor:'coral',shoesTrim:'crema'}}]],
      [320,['aletas-buzo','Aletas de buzo',{set:{shoes:'zapatillas/aletas',shoesColor:'amarillo',shoesTrim:'negro'}}],['aletas-sirena','Aletas de sirena',{set:{shoes:'zapatillas/aletas-sirena',shoesColor:'verde',shoesTrim:'menta'}}]],
      [380,['patines-pista','Patines de pista',{set:{shoes:'zapatillas/patin-pista',shoesColor:'rojo',shoesTrim:'amarillo'}}],['patines-disco','Patines de estrella',{set:{shoes:'zapatillas/patin-disco',shoesColor:'lila',shoesTrim:'coral'}}]],
      [450,['patines-linea','Patines en línea',{set:{shoes:'zapatillas/patin-linea',shoesColor:'gris',shoesTrim:'verde'}}],['patines-hielo','Patines de hielo',{set:{shoes:'zapatillas/patin-hielo',shoesColor:'blanco',shoesTrim:'azul'}}]],
      [at(16),['suelas-neon','Suelas de neón',{set:{shoes:'zapatillas/neon',shoesColor:'blanco',shoesTrim:'morado'}}],['plataformas-disco','Plataformas de espejos',{set:{shoes:'zapatillas/disco',shoesColor:'morado',shoesTrim:'rosa'}}]],
      [550,['botas-muelle','Botas de muelle',{set:{shoes:'zapatillas/muelles',shoesColor:'verde',shoesTrim:'amarillo'}}],['botines-muelle','Botines saltarines',{set:{shoes:'zapatillas/muelles',shoesColor:'rosa',shoesTrim:'morado'}}]],
      [700,['botas-lunares','Botas lunares',{set:{shoes:'zapatillas/lunar',shoesColor:'blanco',shoesTrim:'coral'}}],['botines-iman','Botines de imán',{set:{shoes:'zapatillas/iman',shoesColor:'crema',shoesTrim:'rojo'}}]],
      [900,['botas-bobina','Botas de bobina',{set:{shoes:'zapatillas/bobina',shoesColor:'marino',shoesTrim:'amarillo'}}],['botas-constelacion','Botas de constelación',{set:{shoes:'zapatillas/constelacion',shoesColor:'marino',shoesTrim:'lila'}}]],
      [at(32),['botas-cohete','Botas cohete',{set:{shoes:'zapatillas/cohete',shoesColor:'blanco',shoesTrim:'rojo'}}],['botas-aladas','Botas aladas',{set:{shoes:'zapatillas/alas',shoesColor:'menta',shoesTrim:'azul'}}]],
      [1500,['botas-volcan','Corazón de volcán',{set:{shoes:'zapatillas/volcan',shoesColor:'negro',shoesTrim:'coral'}}],['tacones-aurora','Tacones de aurora',{set:{shoes:'zapatillas/aurora',shoesColor:'lila',shoesTrim:'azul'}}]],
    ],
    // ==== fin: zapatillas ====
    // ==== inicio: peinados ====
    // [precio, [id, nombre, {set}], [id, nombre, {set}]]
    hair:[
      [basic(60),['raya-lado','Raya de domingo',{set:{hair:'peinados/raya-lado'}}],['monos-bajos','Ensaimadas bajas',{set:{hair:'peinados/monos-bajos'}}]],
      [basic(60),['tazon','Corte a tazón',{set:{hair:'peinados/tazon'}}],['coleta-lado','Coleta de lado',{set:{hair:'peinados/coleta-lado'}}]],
      [basic(50),['recien-levantado','Recién levantado',{set:{hair:'peinados/recien-levantado'}}],['horquillas','Tres horquillas',{set:{hair:'peinados/horquillas'}}]],
      [basic(80),['patillas','Patillas de gala',{set:{hair:'peinados/patillas'}}],['ondas-hombro','Ondas al hombro',{set:{hair:'peinados/ondas-hombro'}}]],
      [basic(80),['ola-lado','Ola de lado',{set:{hair:'peinados/ola-lado'}}],['flequillo-abierto','Flequillo abierto',{set:{hair:'peinados/flequillo-abierto'}}]],
      [basic(50),['coronilla','Coronilla al aire',{set:{hair:'peinados/coronilla'}}],['pixie-alborotado','Pixie alborotado',{set:{hair:'peinados/pixie-alborotado'}}]],
      [at(9),['rizos-degradado','Rizos con degradado',{set:{hair:'peinados/rizos-degradado'}}],['coleta-burbuja','Coleta burbuja',{set:{hair:'peinados/coleta-burbuja'}}]],
      [at(28),['electrizado','Pelo electrizado',{set:{hair:'peinados/electrizado'}}],['electrizada','Melena electrizada',{set:{hair:'peinados/electrizada'}}]],
      [80,['surfista','Melena surfista',{set:{hair:'peinados/surfista'}}],['corte-lobo','Corte lobo',{set:{hair:'peinados/corte-lobo'}}]],
      [80,['trenzas-pegadas','Trenzas en surcos',{set:{hair:'peinados/trenzas-pegadas'}}],['pina-rizos','Piña de rizos',{set:{hair:'peinados/pina-rizos'}}]],
      [100,['coleta-guerrero','Coleta de guerrero',{set:{hair:'peinados/coleta-guerrero'}}],['mono-palillos','Moño con pasadores',{set:{hair:'peinados/mono-palillos'}}]],
      [120,['afro-cinta','Afro con cinta',{set:{hair:'peinados/afro-cinta'}}],['recogido-pinza','Recogido con pinza',{set:{hair:'peinados/recogido-pinza'}}]],
      [140,['rastas-recogidas','Rastas recogidas',{set:{hair:'peinados/rastas-recogidas'}}],['pompones-afro','Pompones afro',{set:{hair:'peinados/pompones-afro'}}]],
      [160,['nudos','Nudos bantú',{set:{hair:'peinados/nudos'}}],['nudos-oro','Nudos con aros de oro',{set:{hair:'peinados/nudos-oro'}}]],
      [180,['medio-rapado','Medio rapado',{set:{hair:'peinados/medio-rapado'}}],['bob-asimetrico','Bob a dos alturas',{set:{hair:'peinados/bob-asimetrico'}}]],
      [200,['tupe-rulo','Tupé enrollado',{set:{hair:'peinados/tupe-rulo'}}],['ondas-agua','Ondas al agua',{set:{hair:'peinados/ondas-agua'}}]],
      [240,['panuelo-atado','Pañuelo marinero',{set:{hair:'peinados/panuelo-atado'}}],['panuelo-lunares','Pañuelo de lunares',{set:{hair:'peinados/panuelo-lunares'}}]],
      [280,['espiga-raiz','Espiga de raíz',{set:{hair:'peinados/espiga-raiz'}}],['trenza-corona','Corona de flores',{set:{hair:'peinados/trenza-corona'}}]],
      [320,['rulos','Rulos de sábado',{set:{hair:'peinados/rulos'}}],['rulos-rosas','Rulos de peluquería',{set:{hair:'peinados/rulos-rosas'}}]],
      [380,['palmera-rastas','Palmera de rastas',{set:{hair:'peinados/palmera-rastas'}}],['espiga-cintas','Espiga con cintas',{set:{hair:'peinados/espiga-cintas'}}]],
    ],
    // ==== fin: peinados ====
    // ==== inicio: tintes ====
    // color = el tono base (cejas, silueta de reserva y tintes lisos); set.hairTint = el dibujo, si no es liso. [precio, id, nombre, {color}]
    hairColor:[
      [basic(50),'castano-claro','Castaño claro',{color:'#a06f45'}],
      [basic(50),'rubio-ceniza','Rubio ceniza',{color:'#cdb68a'}],
      [basic(50),'caoba','Caoba',{color:'#6f2a26'}],
      [basic(50),'cobrizo','Cobrizo',{color:'#a94e22'}],
      [basic(60),'negro-azulado','Negro azulado',{color:'#1c2b4d'}],
      [basic(60),'sal-pimienta','Sal y pimienta',{color:'#6e6e74',set:{hairTint:'tintes/sal-pimienta'}}],
      [at(12),'mechas-sol','Mechas de sol',{color:'#8a5a33',set:{hairTint:'tintes/mechas-sol'}}],
      [at(45),'nebulosa','Nebulosa',{color:'#4a2a9c',set:{hairTint:'tintes/nebulosa'}}],
      [60,'cereza','Cereza',{color:'#b3123a'}],
      [60,'menta','Helado de menta',{color:'#a5ecd0'}],
      [60,'lavanda','Lavanda',{color:'#cdbbf5'}],
      [80,'limon-electrico','Limón eléctrico',{color:'#dcf032'}],
      [80,'mango-mora','Mango y mora',{color:'#8a3f86',set:{hairTint:'tintes/mango-mora'}}],
      [80,'raices-frambuesa','Raíces de frambuesa',{color:'#8f2f5c',set:{hairTint:'tintes/raices-frambuesa'}}],
      [100,'atardecer','Atardecer',{color:'#d9486f',set:{hairTint:'tintes/atardecer'}}],
      [120,'arcoiris-nube','Arcoíris de nube',{color:'#c9a4e8',set:{hairTint:'tintes/arcoiris-nube'}}],
      [150,'volcan','Volcán despierto',{color:'#7a2415',set:{hairTint:'tintes/volcan'}}],
      [180,'nacar','Nácar',{color:'#e6dcea',set:{hairTint:'tintes/nacar'}}],
      [220,'aurora','Aurora boreal',{color:'#1f7f86',set:{hairTint:'tintes/aurora'}}],
      [300,'oro-liquido','Oro líquido',{color:'#d99a1c',set:{hairTint:'tintes/oro-liquido'}}],
    ],
    // ==== fin: tintes ====
    // ==== inicio: gafas ====
    // [precio, [id, nombre, {extras}], [id, nombre, {extras}]]
    glasses:[
      [basic(60),['cine','Cine en 3D',{extras:['gafas/cine']}],['palomitas','Butaca y palomitas',{extras:['gafas/palomitas']}]],
      [basic(60),['cuadradas','Cuadradotas',{extras:['gafas/cuadradas']}],['panal','Panal',{extras:['gafas/panal']}]],
      [basic(60),['ocho-bits','Ocho bits',{extras:['gafas/ocho-bits']}],['arcade','Reina de los recreativos',{extras:['gafas/arcade']}]],
      [at(6),['relampago','Relámpago doble',{extras:['gafas/relampago']}],['estrellas','Dos estrellas',{extras:['gafas/estrellas']}]],
      [at(22),['biplano','Piloto de biplano',{extras:['gafas/biplano']}],['helice','Aviadora de hélice',{extras:['gafas/helice']}]],
      [at(38),['bobina','Bobina de Faraday',{extras:['gafas/bobina']}],['induccion','Inducción',{extras:['gafas/induccion']}]],
      [60,['media-luna','Media luna',{extras:['gafas/media-luna']}],['biblioteca','Cadenita de biblioteca',{extras:['gafas/biblioteca']}]],
      [60,['siesta','Antifaz de siesta',{extras:['gafas/siesta']}],['cinco-minutos','Cinco minutos más',{extras:['gafas/cinco-minutos']}]],
      [80,['largos','Cien largos',{extras:['gafas/largos']}],['escamas','Escamas de sirena',{extras:['gafas/escamas']}]],
      [100,['corsario','Parche de corsario',{extras:['gafas/corsario']}],['parche-corazon','Parche de corazón',{extras:['gafas/parche-corazon']}]],
      [120,['chaparron','Chaparrón',{extras:['gafas/chaparron']}],['margaritas','Margaritas',{extras:['gafas/margaritas']}]],
      [140,['arrecife','Gafas y tubo',{extras:['gafas/arrecife']}],['coral','Buceadora de coral',{extras:['gafas/coral']}]],
      [160,['polvo','Cumbre nevada',{extras:['gafas/polvo']}],['alpina','Atardecer alpino',{extras:['gafas/alpina']}]],
      [180,['soldador','Chispa de soldador',{extras:['gafas/soldador']}],['soplete','Maestra del soplete',{extras:['gafas/soplete']}]],
      [220,['parabrisas','Limpiaparabrisas',{extras:['gafas/parabrisas']}],['dia-de-lluvia','Ni una gota',{extras:['gafas/dia-de-lluvia']}]],
      [260,['ojos-de-muelle','Ojos de muelle',{extras:['gafas/ojos-de-muelle']}],['ojos-saltones','Ojos saltones',{extras:['gafas/ojos-saltones']}]],
      [320,['carnaval','Antifaz de arlequín',{extras:['gafas/carnaval']}],['relojera','Lupa de relojera',{extras:['gafas/relojera']}]],
      [400,['inventor','Anteojos de inventor',{extras:['gafas/inventor']}],['plumas','Antifaz de plumas',{extras:['gafas/plumas']}]],
      [550,['grafica','Gráfica en vivo',{extras:['gafas/grafica']}],['constelacion','Constelación',{extras:['gafas/constelacion']}]],
      [800,['glaciar','Glaciar',{extras:['gafas/glaciar']}],['aurora','Alas de aurora',{extras:['gafas/aurora']}]],
      [pase('t2',550),['doble-diana','Doble diana',{extras:['gafas/doble-diana']}],['doble-noria','Doble noria',{extras:['gafas/doble-noria']}]],
    ],
    // ==== fin: gafas ====
    // ==== inicio: cuello ====
    // [precio, [id, nombre, {extras}], [id, nombre, {extras}]]
    neck:[
      [basic(50),['vaquero','Pañuelo de vaquero',{extras:['cuello/vaquero']}],['nudo-lado','Pañuelo de nudo al lado',{extras:['cuello/nudo-lado']}]],
      [basic(60),['pajarita-lunares','Pajarita de lunares',{extras:['cuello/pajarita-lunares']}],['lazote','Lazo de bibliotecaria',{extras:['cuello/lazote']}]],
      [basic(60),['cuentas-gordas','Cuentas gordas',{extras:['cuello/cuentas-gordas']}],['conchas','Conchas de la orilla',{extras:['cuello/conchas']}]],
      [60,['silbato','Silbato de recreo',{extras:['cuello/silbato']}],['metro','Metro de modista',{extras:['cuello/metro']}]],
      [60,['toalla','Toalla de entreno',{extras:['cuello/toalla']}],['toalla-playa','Toalla de playa',{extras:['cuello/toalla-playa']}]],
      [80,['abuela','Bufanda de la abuela',{extras:['cuello/abuela']}],['ochos','Cuello de ochos',{extras:['cuello/ochos']}]],
      [100,['prensa','Pase de prensa',{extras:['cuello/prensa']}],['margaritas','Collar de margaritas',{extras:['cuello/margaritas']}]],
      [120,['corbata-viernes','Corbata de viernes',{extras:['cuello/corbata-viernes']}],['cuello-corbatin','Cuello con corbatita',{extras:['cuello/cuello-corbatin']}]],
      [140,['cencerro','Cencerro de montaña',{extras:['cuello/cencerro']}],['cascabel','Cascabel gigante',{extras:['cuello/cascabel']}]],
      [160,['cascos-cuello','Cascos de descanso',{extras:['cuello/cascos-cuello']}],['reloj-bolsillo','Reloj de bolsillo',{extras:['cuello/reloj-bolsillo']}]],
      [180,['serpiente-peluche','Serpiente de peluche',{extras:['cuello/serpiente-peluche']}],['boa-plumas','Boa de plumas',{extras:['cuello/boa-plumas']}]],
      [at(11),['medalla-oro','Medalla de campeón',{extras:['cuello/medalla-oro']}],['escarapela','Escarapela de campeona',{extras:['cuello/escarapela']}]],
      [220,['cadena-ancla','Cadena de marinero',{extras:['cuello/cadena-ancla']}],['candado-corazon','Candado de corazón',{extras:['cuello/candado-corazon']}]],
      [260,['dientes-dino','Dientes de dinosaurio',{extras:['cuello/dientes-dino']}],['gorguera','Cuello isabelino',{extras:['cuello/gorguera']}]],
      [at(26),['verbena','Bombillas de verbena',{extras:['cuello/verbena']}],['farolillos','Farolillos de papel',{extras:['cuello/farolillos']}]],
      [320,['chorrera','Chorrera de duque',{extras:['cuello/chorrera']}],['prismaticos','Prismáticos de safari',{extras:['cuello/prismaticos']}]],
      [400,['camara-turista','Cámara de turista',{extras:['cuello/camara-turista']}],['capelina','Capelina de invierno',{extras:['cuello/capelina']}]],
      [550,['iman','Imán con limaduras',{extras:['cuello/iman']}],['anillo-induccion','Anillo de inducción',{extras:['cuello/anillo-induccion']}]],
      [at(43),['laurel-oro','Laurel de oro',{extras:['cuello/laurel-oro']}],['sistema-solar','Sistema solar',{extras:['cuello/sistema-solar']}]],
      [800,['pectoral','Pectoral del desierto',{extras:['cuello/pectoral']}],['zafiros','Cascada de zafiros',{extras:['cuello/zafiros']}]],
    ],
    // ==== fin: cuello ====
    // ==== inicio: extras ====
    // zoom = encuadre de la carta si no vale el de cabeza y hombros. [precio, [id, nombre, {extras}], [id, nombre, {extras}]]
    extra:[
      [basic(50),['tirita-rayo','Tirita con chispa',{extras:['extras/tirita-rayo'],zoom:'ear'}],['tirita-corazon','Tirita de mimos',{extras:['extras/tirita-corazon'],zoom:'face'}]],
      [basic(60),['munequera','Muñequeras de felpa',{extras:['extras/munequera'],zoom:'hand'}],['cuentas','Pulseras de verano',{extras:['extras/cuentas'],zoom:'hand'}]],
      [basic(50),['lapiz','Lápiz en la oreja',{extras:['extras/lapiz'],zoom:'ear'}],['margarita','Margarita en la oreja',{extras:['extras/margarita'],zoom:'ear'}]],
      [60,['limon','Pendientes de limón',{extras:['extras/limon'],zoom:'ear'}],['cereza','Pendientes de cereza',{extras:['extras/cereza'],zoom:'ear'}]],
      [80,['cinto-herramientas','Cinturón manitas',{extras:['extras/cinto-herramientas'],zoom:'torso'}],['rinonera-luna','Riñonera de luna',{extras:['extras/rinonera-luna'],zoom:'torso'}]],
      [100,['tirantes-sastre','Tirantes de sastre',{extras:['extras/tirantes-sastre'],zoom:'torso'}],['tirantes-arcoiris','Tirantes arcoíris',{extras:['extras/tirantes-arcoiris'],zoom:'torso'}]],
      [120,['reloj-buzo','Reloj de buzo',{extras:['extras/reloj-buzo'],zoom:'hand'}],['reloj-girasol','Reloj girasol',{extras:['extras/reloj-girasol'],zoom:'hand'}]],
      [150,['guantes-boxeo','Guantes de boxeo',{extras:['extras/guantes-boxeo'],zoom:'hand'}],['manoplas-nieve','Manoplas de nieve',{extras:['extras/manoplas-nieve'],zoom:'hand'}]],
      [180,['globo-estrella','Globo estrella',{extras:['extras/globo-estrella'],zoom:'stage'}],['globo-corazon','Globo corazón',{extras:['extras/globo-corazon'],zoom:'stage'}]],
      [220,['monopatin','Monopatín a la espalda',{extras:['extras/monopatin'],zoom:'back'}],['tabla-surf','Tabla de surf coral',{extras:['extras/tabla-surf'],zoom:'back'}]],
      [260,['mochila-cole','Mochila de recreo',{extras:['extras/mochila-cole'],zoom:'back'}],['mochila-fresa','Mochila fresón',{extras:['extras/mochila-fresa'],zoom:'back'}]],
      [320,['cola-dino','Cola de dinosaurio',{extras:['extras/cola-dino'],zoom:'back'}],['cola-zorro','Cola de zorro',{extras:['extras/cola-zorro'],zoom:'back'}]],
      [400,['guitarra','Guitarra viajera',{extras:['extras/guitarra'],zoom:'back'}],['ukelele-pina','Ukelele piña',{extras:['extras/ukelele-pina'],zoom:'back'}]],
      [500,['camaleon','Camaleón de guardia',{extras:['extras/camaleon']}],['pulpito','Pulpito marinero',{extras:['extras/pulpito']}]],
      [650,['nube-grunona','Nube gruñona',{extras:['extras/nube-grunona']}],['nube-arcoiris','Nube con arcoíris',{extras:['extras/nube-arcoiris']}]],
      [900,['capa-tormenta','Capa de tormenta',{extras:['extras/capa-tormenta'],zoom:'back'}],['capa-estrellas','Capa de estrellas',{extras:['extras/capa-estrellas'],zoom:'back'}]],
      [1400,['alas-relojeria','Alas de relojería',{extras:['extras/alas-relojeria'],zoom:'back'}],['alas-cristal','Alas de cristal',{extras:['extras/alas-cristal'],zoom:'back'}]],
      [at(13),['banda-campeon','Banda de campeón',{extras:['extras/banda-campeon'],zoom:'torso'}],['banda-gala','Banda de gala',{extras:['extras/banda-gala'],zoom:'torso'}]],
      [at(30),['dron','Dron de compañía',{extras:['extras/dron']}],['planeta-bolsillo','Planeta de bolsillo',{extras:['extras/planeta-bolsillo']}]],
      [at(50),['mochila-bobina','Mochila de la bobina',{extras:['extras/mochila-bobina'],zoom:'back'}],['mochila-plasma','Mochila de plasma',{extras:['extras/mochila-plasma'],zoom:'back'}]],
      [pase('t2',900,{soloPlus:true}),['tarro-caramelos','¿Cuántos caramelos hay?',{extras:['extras/tarro-caramelos'],zoom:'back'}],['globo-cesta','Globo de la feria',{extras:['extras/globo-cesta'],zoom:'stage'}]],
    ],
    // ==== fin: extras ====
    // ==== inicio: caras ====
    // [precio, [id, nombre, {set}], [id, nombre, {set}]]
    face:[
      [basic(60),['sonrison','Sonrisón',{set:{face:'caras/sonrison'}}],['risa','Risa contagiosa',{set:{face:'caras/risa'}}]],
      [basic(60),['boquiabierto','Boquiabierto',{set:{face:'caras/boquiabierto'}}],['ojiplatica','Ojiplática',{set:{face:'caras/ojiplatica'}}]],
      [basic(60),['siesta','Modo siesta',{set:{face:'caras/siesta'}}],['cinco-minutos','Sueño profundo',{set:{face:'caras/cinco-minutos'}}]],
      [basic(50),['mosqueado','Mosqueado',{set:{face:'caras/mosqueado'}}],['enfurrunada','Enfurruñada',{set:{face:'caras/enfurrunada'}}]],
      [basic(60),['guino','Guiño pillo',{set:{face:'caras/guino'}}],['guino-pestanas','Guiño con pestañas',{set:{face:'caras/guino-pestanas'}}]],
      [basic(50),['colorado','Colorado',{set:{face:'caras/colorado'}}],['tierra-tragame','Qué corte',{set:{face:'caras/tierra-tragame'}}]],
      [basic(50),['puchero','Puchero',{set:{face:'caras/puchero'}}],['lagrimon','Lagrimón',{set:{face:'caras/lagrimon'}}]],
      [at(21),['alto-voltaje','Alto voltaje',{set:{face:'caras/alto-voltaje'}}],['chispa-dorada','Chispa dorada',{set:{face:'caras/chispa-dorada'}}]],
      [at(35),['hueso-contento','Hueso contento',{set:{face:'caras/hueso-contento'}}],['escamas-sirena','Sirena de gala',{set:{face:'caras/escamas-sirena'}}]],
      [60,['lengua-fuera','Lengua fuera',{set:{face:'caras/lengua-fuera'}}],['burlona','Burlona',{set:{face:'caras/burlona'}}]],
      [80,['ceja-sospechosa','Ceja sospechosa',{set:{face:'caras/ceja-sospechosa'}}],['no-cuela','Eso no cuela',{set:{face:'caras/no-cuela'}}]],
      [100,['noche-examen','Noche de examen',{set:{face:'caras/noche-examen'}}],['cara-de-lunes','Cara de lunes',{set:{face:'caras/cara-de-lunes'}}]],
      [120,['bigote-feria','Bigote de feria',{set:{face:'caras/bigote-feria'}}],['rabillo','Rabillo perfecto',{set:{face:'caras/rabillo'}}]],
      [150,['bigoton','Bigotón de abuelo',{set:{face:'caras/bigoton'}}],['labios-cereza','Labios cereza',{set:{face:'caras/labios-cereza'}}]],
      [180,['brackets','Brackets nuevos',{set:{face:'caras/brackets'}}],['brackets-arcoiris','Brackets arcoíris',{set:{face:'caras/brackets-arcoiris'}}]],
      [220,['barba-lenador','Barba de leñador',{set:{face:'caras/barba-lenador'}}],['un-ojo-de-cada','Un ojo de cada',{set:{face:'caras/un-ojo-de-cada'}}]],
      [260,['enamorado','Flechado',{set:{face:'caras/enamorado'}}],['corazonada','Corazonada',{set:{face:'caras/corazonada'}}]],
      [320,['barba-trenzada','Barba trenzada',{set:{face:'caras/barba-trenzada'},zoom:'bust'}],['purpurina','Lluvia de purpurina',{set:{face:'caras/purpurina'}}]],
      [400,['lince-feria','Tigre de feria',{set:{face:'caras/lince-feria'}}],['mariposa','Mariposa pintada',{set:{face:'caras/mariposa'}}]],
      [550,['ojos-voltio','Mirada de voltio',{set:{face:'caras/ojos-voltio'}}],['mirada-estelar','Mirada estelar',{set:{face:'caras/mirada-estelar'}}]],
    ],
    // ==== fin: caras ====
    // ==== inicio: pieles ====
    // color = el tono base; set.skinTint = el dibujo, si no es lisa. [precio, id, nombre, {color}]
    skin:[
      [basic(100),'nata','Nata con frambuesa',{color:'#ffe8db',set:{skinTint:'pieles/nata'}}],
      [basic(80),'melocoton','Melocotón',{color:'#f3b9a2'}],
      [basic(80),'aceituna','Aceituna dorada',{color:'#c0a06c'}],
      [basic(80),'jengibre','Jengibre',{color:'#dba86f'}],
      [basic(80),'arcilla','Arcilla roja',{color:'#a65d42'}],
      [basic(100),'cafe','Café solo',{color:'#5a3628',set:{skinTint:'pieles/cafe'}}],
      [basic(80),'pecas','Pecas de sol',{color:'#fbcdaa',set:{skinTint:'pieles/pecas'}}],
      [basic(80),'vitiligo','Vitíligo',{color:'#7c4a2f',set:{skinTint:'pieles/vitiligo'}}],
      [basic(80),'lunares','Avellana con lunares',{color:'#a56a45',set:{skinTint:'pieles/lunares'}}],
      [basic(80),'marca','Marca de nacimiento',{color:'#edbd94',set:{skinTint:'pieles/marca'}}],
      [at(18),'cobre','Cobre con verdín',{color:'#e08d58',set:{skinTint:'pieles/cobre'}}],
      [at(34),'lava','Lava dormida',{color:'#74697a',set:{skinTint:'pieles/lava'}}],
      [at(55),'pompa','Pompa de jabón',{color:'#e3d3f7',set:{skinTint:'pieles/pompa'}}],
      [120,'menta','Menta con pepitas',{color:'#a4e5ce',set:{skinTint:'pieles/menta'}}],
      [150,'madera','Madera de pino',{color:'#dca765',set:{skinTint:'pieles/madera'}}],
      [200,'cebra','Cebra de sorbete',{color:'#ffd9cf',set:{skinTint:'pieles/cebra'}}],
      [250,'escamas','Escamas de lagarto',{color:'#7fc065',set:{skinTint:'pieles/escamas'}}],
      [300,'marmol','Mármol con oro',{color:'#f1efee',set:{skinTint:'pieles/marmol'}}],
      [400,'hielo','Hielo de glaciar',{color:'#b4e3fa',set:{skinTint:'pieles/hielo'}}],
      [600,'galaxia','Galaxia',{color:'#7d58d4',set:{skinTint:'pieles/galaxia'}}],
    ],
    // ==== fin: pieles ====
    // Gestos, para los dos cuerpos: lo que hace el avatar en cada celebración y en la rueda de emotes. [precio, id, nombre, {kind, icon, rest, label}]
    emote:[
      // ==== inicio: celebraciones ====
      [60,'nube-propia','Nube propia',{kind:'decepcion',icon:'🌧️',rest:'sad'}],
      [80,'confeti','Cañón de confeti',{kind:'celebracion',icon:'🎉',rest:'cheer',label:'Confeti'}],
      [100,'yoyo','Yoyó sin mirar',{kind:'neutro',icon:'🪀',rest:'meh',label:'Yoyó'}],
      [120,'despertador','¿Ya es la hora?',{kind:'neutro',icon:'⏰',rest:'meh',label:'Despertador'}],
      [150,'bandera','Bandera blanca',{kind:'decepcion',icon:'🏳️',rest:'sad',label:'Me rindo'}],
      [180,'globo','Globo con prisa',{kind:'celebracion',icon:'🎈',rest:'cheer',label:'Globo'}],
      [220,'cafe','Sorbo de café',{kind:'neutro',icon:'☕',rest:'meh',label:'Café'}],
      [260,'helado','Helado al suelo',{kind:'decepcion',icon:'🍦',rest:'sad',label:'Helado'}],
      [320,'caja','No estoy',{kind:'decepcion',icon:'📦',rest:''}],
      [400,'girasol','Girasol instantáneo',{kind:'celebracion',icon:'🌻',rest:'cheer',label:'Girasol'}],
      [500,'hielo','Me quedo helado',{kind:'decepcion',icon:'🧊',rest:'sad',label:'Hielo'}],
      [600,'hoyo','Tierra, trágame',{kind:'decepcion',icon:'🕳️',rest:'sad',label:'Al hoyo'}],
      [700,'martillo','Martillo de feria',{kind:'celebracion',icon:'🔨',rest:'cheer',label:'Mazazo'}],
      [900,'ola','En la cresta de la ola',{kind:'celebracion',icon:'🌊',rest:'cheer',label:'Ola'}],
      [1200,'alta-tension','Alta tensión',{kind:'celebracion',icon:'⚡',rest:'cheer'}],
      [1500,'fuegos','Fuegos artificiales',{kind:'celebracion',icon:'🎆',rest:'cheer',label:'Fuegos'}],
      [2000,'gran-copa','La gran copa',{kind:'celebracion',icon:'🏆',rest:'cheer'}],
      [at(17),'medalla','Medalla al cuello',{kind:'celebracion',icon:'🥇',rest:'cheer',label:'Medalla'}],
      [at(29),'campana','Toque de campana',{kind:'celebracion',icon:'🔔',rest:'cheer',label:'Campana'}],
      [at(42),'corona','Corona a medida',{kind:'celebracion',icon:'👑',rest:'cheer',label:'Corona'}],
      // ==== fin: celebraciones ====
      // ==== inicio: emotes ====
      [at(19),'reverencia','Reverencia con flores',{kind:'celebracion',icon:'🙇',rest:'cheer',label:'Reverencia'}],
      [at(33),'corazon','De corazón',{kind:'celebracion',icon:'🥰',rest:'cheer'}],
      [at(48),'corriente','Corriente alterna',{kind:'baile',icon:'🧑‍🔬',rest:'cheer',label:'Corriente'}],
      [60,'aplauso','Aplauso',{kind:'celebracion',icon:'👏',rest:'cheer'}],
      [80,'acercate','¡Ven aquí!',{kind:'neutro',icon:'🙋',rest:''}],
      [100,'pasacalles','Pasacalles',{kind:'baile',icon:'🥁',rest:'cheer'}],
      [120,'chiton','Chitón',{kind:'neutro',icon:'🤫',rest:''}],
      [150,'gallina','Gallinero',{kind:'baile',icon:'🐔',rest:'cheer'}],
      [180,'cabezada','Cabezada',{kind:'decepcion',icon:'😴',rest:'meh'}],
      [220,'zombi','Zombi con ritmo',{kind:'baile',icon:'🧟',rest:'cheer',label:'Zombi'}],
      [260,'platano','Diga, diga',{kind:'neutro',icon:'🍌',rest:''}],
      [320,'cangrejo','Paso del cangrejo',{kind:'baile',icon:'🦀',rest:'cheer',label:'Cangrejo'}],
      [400,'palomitas','Palomitas',{kind:'neutro',icon:'🍿',rest:''}],
      [500,'hinchable','Hinchable al viento',{kind:'baile',icon:'🤪',rest:'cheer',label:'Hinchable'}],
      [600,'selfie','Foto de recuerdo',{kind:'celebracion',icon:'🤳',rest:'cheer',label:'Foto'}],
      [700,'cocos','Ritmo de coco',{kind:'baile',icon:'🥥',rest:'cheer',label:'Cocos'}],
      [900,'vals','Vals con la escoba',{kind:'baile',icon:'🎼',rest:'cheer',label:'Vals'}],
      [1200,'malabares','Malabares de frutería',{kind:'celebracion',icon:'🤹',rest:'cheer',label:'Malabares'}],
      [1500,'guitarra','Solo eléctrico',{kind:'baile',icon:'🎸',rest:'cheer',label:'Guitarra'}],
      [2000,'claque','Noche de estreno',{kind:'baile',icon:'🎭',rest:'cheer',label:'Claqué'}],
      // ==== fin: emotes ====
    ]
  };
  for(const [slot,tones] of [['hairColor','HAIR'],['skin','SKIN']])for(const [,id,,{color}] of MORE[slot])PALETTE[tones][id]=color;
  // wide = es de la ampliación (scripts/simular-economia.mjs compara la economía con ella y sin ella).
  const graded=(slot,grade,[id,name,more])=>item(slot,id,name,typeof grade==='number'?grade:0,{...more,...(typeof grade==='number'?{}:grade),wide:true});
  // which: 1 = la pieza de hombre de cada fila, 2 = la de mujer. Las filas compartidas llevan la pieza suelta.
  const morePieces=which=>Object.entries(MORE).flatMap(([slot,rows])=>rows.filter(row=>Array.isArray(row[1])).map(row=>graded(slot,row[0],row[which])));
  const moreShared=()=>Object.entries(MORE).flatMap(([slot,rows])=>rows.filter(row=>!Array.isArray(row[1])).map(([grade,...piece])=>graded(slot,grade,piece)));
  // Gestos (decisión 0147): son piezas del catálogo como las demás (gratis, de pago, de cofre o por nivel), pero no se llevan
  // puestas: se eligen para un momento (Celebraciones) o para la rueda (Emotes). Por eso «emote» no está en SLOTS. kind = tipo
  // (celebracion, baile, decepcion o neutro); icon = su emoji; rest = cómo se queda el avatar después ('cheer' contento, 'sad'
  // triste, 'meh' indiferente, 'ko' tumbado, '' normal); label = nombre corto para la rueda. Gratis solo hay tres (decisión 0149); los que el juego usa
  // de serie los hace igual el avatar, se tengan o no (celebrations.js).
  const gesture=(id,name,price,kind,icon,rest='',label='')=>item('emote',id,name,price,{kind,icon,rest,...(label?{label}:{})});
  const GESTURES=()=>[
    basic(gesture('clavada','¡Clavada!',60,'celebracion','🎯','cheer')),gesture('salto','Salto',0,'celebracion','🙌','cheer'),
    basic(gesture('puno','Puño al cielo',60,'celebracion','✊','cheer','¡Vamos!')),basic(gesture('giro','Giro',60,'celebracion','🌀','cheer')),
    basic(gesture('bailar','Baile',60,'baile','💃','cheer','Bailar')),earlier(gesture('robot','Robot',250,'baile','🤖','cheer')),
    earlier(gesture('aspersor','Aspersor',120,'baile','💦','cheer')),earlier(gesture('disco','Disco',180,'baile','🕺','cheer')),
    earlier(gesture('twist','Twist',150,'baile','🎶','cheer')),earlier(gesture('balanceo','Balanceo',100,'baile','👐','cheer')),
    earlier(gesture('dab','Dab',220,'baile','😎','cheer')),earlier(gesture('correr','Correr en el sitio',80,'baile','🏃','cheer','Correr')),
    basic(gesture('casi','Por poco',50,'decepcion','😬')),gesture('encoger','Encoger los hombros',0,'neutro','😕','meh','Me da igual'),
    basic(gesture('facepalm','Mano a la cara',50,'decepcion','🤦','sad','Vaya fallo')),basic(gesture('horror','Manos a la cabeza',50,'decepcion','😱','sad','¡Qué horror!')),
    basic(gesture('desmayo','Desmayo',60,'decepcion','😵','ko')),basic(gesture('suspiro','Suspiro',50,'decepcion','😮‍💨','sad')),
    basic(gesture('negar','Negar',50,'decepcion','🙅','sad','No')),gesture('saludo','Saludo',0,'neutro','👋','','Saludar'),
    basic(gesture('saludo2','Saludo corto',50,'neutro','✋')),basic(gesture('pensar','Pensar',50,'neutro','🤔')),basic(gesture('hombros','Ni idea',50,'neutro','🤷','meh'))
  ];
  // Camisetas de selección (decisión 0045): todos los países hispanohablantes y algunos europeos. El estampado '#código' pone
  // la bandera en el pecho y las siglas del país a la espalda (avatar3d.js). [código, país, color de la prenda, color de las siglas].
  const FLAGS=[
    ['es','España','rojo','amarillo'],['mx','México','verde','blanco'],['co','Colombia','amarillo','azul'],['ar','Argentina','blanco','azul'],
    ['pe','Perú','blanco','rojo'],['ve','Venezuela','burdeos','amarillo'],['cl','Chile','rojo','blanco'],['ec','Ecuador','amarillo','marino'],
    ['gt','Guatemala','azul','blanco'],['cu','Cuba','marino','rojo'],['bo','Bolivia','verde','amarillo'],['do','República Dominicana','marino','rojo'],
    ['hn','Honduras','blanco','azul'],['py','Paraguay','rojo','blanco'],['sv','El Salvador','azul','blanco'],['ni','Nicaragua','blanco','azul'],
    ['cr','Costa Rica','rojo','blanco'],['pa','Panamá','rojo','blanco'],['uy','Uruguay','azul','blanco'],['pr','Puerto Rico','blanco','rojo'],
    ['gq','Guinea Ecuatorial','verde','blanco'],
    ['fr','Francia','marino','blanco'],['it','Italia','azul','blanco'],['pt','Portugal','burdeos','amarillo'],['de','Alemania','blanco','negro'],
    ['gb','Reino Unido','blanco','marino'],['ie','Irlanda','verde','blanco'],['nl','Países Bajos','coral','blanco'],['be','Bélgica','rojo','amarillo'],
    ['gr','Grecia','blanco','azul'],['ch','Suiza','rojo','blanco'],['se','Suecia','amarillo','azul'],['pl','Polonia','blanco','rojo']
  ];
  const flagTops=prefix=>FLAGS.map(([code,country,color,trim])=>top('bandera-'+code,prefix+' '+country,200,'camiseta',color,trim,'#'+code));
  // Ediciones de colección (decisión 0067): piezas de tirada cerrada y numerada, una por cuenta, que se compran con
  // faradios desde el nivel `level` a partir del día `from` (hora de Madrid). No salen en cofres ni se venden en la
  // tienda normal: por eso su precio va aquí (price) y no en la pieza. n = número de edición; total = unidades.
  // La misma edición tiene una pieza por cuerpo; quien la compra tiene las dos.
  // Estas dos primeras son de muestra, con formas y estampados que ya existían: las de verdad necesitan diseño propio.
  const EDITIONS={
    voltio:{id:'voltio',n:1,total:500,price:1200,level:10,from:'2026-11-15'},
    amperio:{id:'amperio',n:2,total:500,price:1200,level:10,from:'2026-11-22'}
  };
  // Piezas de suscriptor (decisión 0076): se pueden llevar mientras la suscripción esté activa. No se compran, no salen
  // en cofres y no se venden ni se intercambian. Esta primera es de muestra, con una forma y un estampado que ya existían.
  const plusTops=()=>[top('plus-rayo','Sudadera de suscriptor',0,'sudadera','negro','amarillo','logo',{plus:true})];
  const editionTops=()=>[top('ed-voltio','Sudadera Voltio',0,'sudadera','menta','morado','logo',{edition:EDITIONS.voltio}),
    top('ed-amperio','Universitaria Amperio',0,'universitaria','coral','crema','',{edition:EDITIONS.amperio})];
  // Piezas que solo se ganan (decisión 0080): ni se compran, ni salen en cofres, ni se funden, ni se venden.
  // De rango: una universitaria negra con el color, el escudo y el nombre del rango, de Oro en adelante, y el átomo de
  // los Científicos. El estampado '%rango' lo dibuja avatar3d.js. Mismo orden y nombres que lib/rangos.mjs (RANKS).
  const RANKS=[['bronce','Bronce'],['plata','Plata'],['oro','Oro'],['calculista','Calculista'],['estimador','Estimador'],['doctorando','Doctorando'],['eminencia','Eminencia'],['cientifico','Científico']];
  const rankPieces=()=>[...RANKS.slice(2).map(([id,name])=>top('rango-'+id,'Universitaria '+name,0,'universitaria','negro','blanco','%'+id,{rango:id})),
    hat('atomo','Átomo',0,'atomo','amarillo','amarillo',{rango:'cientifico'})];
  // De medalla: una sudadera negra con la medalla en el pecho y su nombre a la espalda (estampado '&medalla').
  const medalPieces=(cut='')=>[top('med-racha',`Sudadera ${cut}Corriente continua`,0,'sudadera','negro','amarillo','&racha',{medalla:'racha-3'}),
    top('med-clavo',`Sudadera ${cut}En el clavo`,0,'sudadera','negro','amarillo','&clavo',{medalla:'en-el-clavo'}),
    top('med-duelista',`Sudadera ${cut}Duelista`,0,'sudadera','negro','amarillo','&duelista',{medalla:'duelista-3'})];
  const MEN=[
    top('cam-blanca','Camiseta blanca',0,'camiseta','blanco','negro'),top('cam-negra','Camiseta negra',0,'camiseta','negro','blanco'),
    top('cam-crema-logo','Oversize ≈ crema',60,'camiseta','crema','negro','logo'),top('cam-negra-logo','Oversize ≈ negra',80,'camiseta','negro','amarillo','logo'),
    top('cam-blanca-frdy','Oversize FRDY',100,'camiseta','blanco','rojo','frdy'),top('cam-negra-frdy','Oversize FRDY negra',120,'camiseta','negro','coral','frdy'),
    top('cam-azul-tag','Oversize 1,2× azul',140,'camiseta','azul','amarillo','tag'),top('cam-blanca-tag','Oversize 1,2×',140,'camiseta','blanco','coral','tag'),
    top('cam-crema-ajedrez','Oversize ajedrez',180,'camiseta','crema','negro','ajedrez'),top('cam-rosa-ajedrez','Oversize ajedrez rosa',180,'camiseta','rosa','negro','ajedrez'),
    top('cam-negra-llamas','Oversize en llamas',220,'camiseta','negro','coral','llamas'),top('cam-blanca-llamas','Oversize llamas blanca',220,'camiseta','blanco','coral','llamas'),
    top('sud-gris','Sudadera gris',150,'sudadera','gris','negro'),top('sud-negra','Sudadera negra',160,'sudadera','negro','blanco'),top('sud-crema','Sudadera crema',160,'sudadera','crema','negro'),
    top('sud-negra-logo','Sudadera ≈',220,'sudadera','negro','amarillo','logo'),top('sud-rosa-logo','Sudadera ≈ rosa',240,'sudadera','rosa','burdeos','logo'),top('sud-lila-frdy','Sudadera FRDY lila',240,'sudadera','lila','morado','frdy'),
    top('sud-verde-tag','Sudadera 1,2× verde',260,'sudadera','verde','crema','tag'),top('sud-negra-tag','Sudadera 1,2×',280,'sudadera','negro','coral','tag'),
    top('sud-marino-ajedrez','Sudadera ajedrez',320,'sudadera','marino','blanco','ajedrez'),top('sud-negra-llamas','Sudadera en llamas',400,'sudadera','negro','coral','llamas'),
    top('bal-morado','Baloncesto morada',280,'baloncesto','morado','amarillo'),top('bal-rojo','Baloncesto roja',280,'baloncesto','rojo','blanco'),top('bal-negro','Baloncesto negra',300,'baloncesto','negro','coral'),
    top('bal-azul','Baloncesto azul',300,'baloncesto','azul','blanco'),top('bal-verde','Baloncesto verde',320,'baloncesto','verde','amarillo'),
    top('cha-rojo','Chándal rojo',380,'chandal','rojo','negro'),top('cha-negro','Chándal negro',380,'chandal','negro','gris'),top('cha-azul','Chándal azul',420,'chandal','azul','morado'),
    top('cha-verde','Chándal verde',420,'chandal','verde','crema'),top('cha-marino','Chándal marino',460,'chandal','marino','coral'),top('cha-lila','Chándal lila',520,'chandal','lila','rosa'),
    top('plu-amarillo','Plumas amarillo',550,'plumas','amarillo','negro'),top('plu-negro','Plumas negro',600,'plumas','negro','negro'),top('plu-lila','Plumas lila',600,'plumas','lila','negro'),
    top('plu-menta','Plumas menta',600,'plumas','menta','negro'),top('plu-coral','Plumas coral',650,'plumas','coral','negro'),top('plu-blanco','Plumas blanco',700,'plumas','blanco','negro'),
    top('uni-marino','Universitaria marina',650,'universitaria','marino','amarillo'),top('uni-burdeos','Universitaria burdeos',650,'universitaria','burdeos','crema'),
    top('uni-morado','Universitaria morada',700,'universitaria','morado','lila'),top('uni-verde','Universitaria verde',700,'universitaria','verde','menta'),
    top('uni-negra','Universitaria negra',750,'universitaria','negro','blanco'),top('uni-roja','Universitaria roja',750,'universitaria','rojo','blanco'),
    top('uni-crema','Universitaria crema',800,'universitaria','crema','verde'),top('uni-rosa','Universitaria rosa',900,'universitaria','rosa','blanco'),
    top('uni-negra-coral','Universitaria fuego',1400,'universitaria','negro','coral'),top('uni-oro','Universitaria dorada',2000,'universitaria','negro','amarillo'),
    top('cam-faraday','Camiseta ≈ dorada',0,'camiseta','amarillo','negro','logo',{level:3}),
    // Exclusiva: se desbloquea gratis con 10 «Casi casi» (respuestas a menos de 1,1×, decisión 0030). Ni se compra ni sale en cofres.
    top('sud-casi','Sudadera «Casi casi»',0,'sudadera','negro','amarillo','casi',{casi:10}),
    ...editionTops(),...plusTops(),...rankPieces(),...medalPieces(),
    // Exclusivas del Circuito de amigos (decisión 0038): la gorra, para quien entra invitado; el resto, por conexiones.
    hat('enchufe','Gorra Enchufe',0,'plana','azul','amarillo',{circuito:'bienvenida'}),
    top('cam-cable','Camiseta Cable pelado',0,'camiseta','negro','amarillo','rayo',{circuito:1}),
    top('sud-tesla','Sudadera Bobina de Tesla',0,'sudadera','morado','amarillo','rayo',{circuito:5}),
    top('uni-faraday','Universitaria Jaula de Faraday',0,'universitaria','azul','amarillo','rayo',{circuito:10}),
    top('cam-puma-roja','Camiseta Puma roja',240,'camiseta','rojo','blanco','@puma'),top('cam-nike-blanca','Camiseta Nike blanca',260,'camiseta','blanco','negro','@nike'),
    top('cam-nike-negra','Camiseta Nike negra',260,'camiseta','negro','blanco','@nike'),top('cam-adidas-blanca','Camiseta Adidas blanca',260,'camiseta','blanco','negro','@adidas'),
    top('cam-fila-marina','Camiseta Fila marina',300,'camiseta','marino','blanco','@fila'),top('cam-supreme','Camiseta Suprimo',700,'camiseta','blanco','rojo','@supreme'),
    top('cam-gucci','Camiseta Gucci crema',1500,'camiseta','crema','negro','@gucci'),top('cam-balenciaga','Camiseta Balenciaga negra',1600,'camiseta','negro','blanco','@balenciaga'),
    top('sud-reebok-marina','Sudadera Reebok marina',380,'sudadera','marino','blanco','@reebok'),top('sud-nike-gris','Sudadera Nike gris',420,'sudadera','gris','negro','@nike'),
    top('sud-adidas-negra','Sudadera Adidas negra',420,'sudadera','negro','blanco','@adidas'),top('sud-ua-azul','Sudadera Under Armour azul',450,'sudadera','azul','blanco','@underarmour'),
    top('sud-tnf-oliva','Sudadera The North Face oliva',520,'sudadera','oliva','blanco','@tnf'),top('sud-gucci-negra','Sudadera Gucci negra',1800,'sudadera','negro','amarillo','@gucci'),
    top('cha-adidas-negro','Chándal Adidas negro',620,'chandal','negro','blanco','@adidas'),top('cha-nike-rojo','Chándal Nike rojo',640,'chandal','rojo','blanco','@nike'),
    top('bal-jordan-roja','Baloncesto Jordan roja',800,'baloncesto','rojo','negro','@jordan'),
    top('plu-tnf-negro','Plumas The North Face negro',1100,'plumas','negro','negro','@tnf'),top('plu-tnf-amarillo','Plumas The North Face amarillo',1600,'plumas','amarillo','negro','@tnf'),
    ...flagTops('Camiseta'),

    bottom('ancho-lavado','Ancho lavado',0,'ancho','lavado'),basic(bottom('ancho-vaquero','Ancho vaquero',50,'ancho','vaquero')),basic(bottom('corto-negro','Corto negro',50,'corto','negro')),
    bottom('corto-vaquero','Corto vaquero',50,'corto','vaquero'),bottom('corto-crema','Corto crema',50,'corto','crema'),bottom('ancho-negro','Ancho negro',80,'ancho','negro'),bottom('ancho-crema','Ancho crema',80,'ancho','crema'),
    bottom('ancho-indigo','Ancho índigo',100,'ancho','indigo'),bottom('ancho-gris','Ancho gris',100,'ancho','gris'),bottom('cha-negro','Chándal negro',100,'chandal','negro'),bottom('cha-gris','Chándal gris',100,'chandal','gris'),
    bottom('corto-burdeos','Corto burdeos',120,'corto','burdeos'),bottom('corto-morado','Corto morado',120,'corto','morado'),bottom('cha-burdeos','Chándal burdeos',160,'chandal','burdeos'),bottom('cha-morado','Chándal morado',160,'chandal','morado'),
    bottom('cargo-oliva','Cargo oliva',200,'cargo','oliva'),bottom('cargo-arena','Cargo arena',200,'cargo','arena'),bottom('cargo-negro','Cargo negro',220,'cargo','negro'),bottom('cargo-gris','Cargo gris',220,'cargo','gris'),
    bottom('corto-levis','Corto Levi\'s lavado',300,'corto','lavado','levis'),bottom('corto-nike','Corto Nike negro',300,'corto','negro','nike'),bottom('cha-adidas','Chándal Adidas negro',320,'chandal','negro','adidas'),
    bottom('cha-nike-gris','Chándal Nike gris',320,'chandal','gris','nike'),bottom('corto-jordan','Corto Jordan rojo',400,'corto','rojo','jordan'),

    shoes('skate-blanco','Skate blancas',0,'skate','blanco'),basic(shoes('skate-negro','Skate negras',80,'skate','negro')),shoes('skate-crema','Skate crema',100,'skate','crema'),
    shoes('skate-rojo','Skate rojas',120,'skate','rojo'),shoes('skate-azul','Skate azules',120,'skate','azul'),shoes('skate-verde','Skate verdes',120,'skate','verde'),
    shoes('altas-negro','Caña alta negras',180,'altas','negro'),shoes('altas-blanco','Caña alta blancas',180,'altas','blanco'),shoes('altas-rojo','Caña alta rojas',220,'altas','rojo'),
    shoes('altas-morado','Caña alta moradas',260,'altas','morado'),shoes('altas-amarillo','Caña alta amarillas',300,'altas','amarillo'),
    shoes('plat-blanco','Plataforma blancas',350,'plataforma','blanco'),shoes('plat-negro','Plataforma negras',400,'plataforma','negro'),shoes('plat-coral','Plataforma coral',500,'plataforma','coral'),
    shoes('plat-menta','Plataforma menta',500,'plataforma','menta'),shoes('plat-rosa','Plataforma rosas',550,'plataforma','rosa'),shoes('plat-lila','Plataforma lila',600,'plataforma','lila'),
    shoes('vans-old','Vans Old Skool',350,'skate','negro','','vans',{shoesLogoColor:'blanco'}),shoes('converse-chuck','Converse Chuck Taylor',400,'altas','negro','blanco','converse',{shoesLogoColor:'marino'}),
    shoes('adidas-samba','Adidas Samba',500,'skate','blanco','','adidas3',{shoesLogoColor:'negro',shoesSole:'goma'}),shoes('adidas-superstar','Adidas Superstar',550,'plataforma','blanco','','adidas3',{shoesLogoColor:'negro'}),
    shoes('nb-574','New Balance 574',600,'runner','gris','marino','newbalance'),shoes('nike-dunk','Nike Dunk Panda',650,'skate','blanco','negro','nike'),
    shoes('nike-airmax','Nike Air Max 90',700,'runner','blanco','rojo','nike'),shoes('martens','Dr. Martens 1460',800,'botas','negro','amarillo'),shoes('timberland','Timberland 6 Inch',900,'botas','trigo','marron'),
    shoes('jordan-1','Air Jordan 1 Chicago',1200,'altas','blanco','rojo','nike',{shoesLogoColor:'negro'}),shoes('gucci-ace','Gucci Ace',1700,'skate','blanco','','gucciweb'),

    hat('gorro-negro','Gorro negro',80,'gorro','negro'),hat('gorro-oliva','Gorro oliva',100,'gorro','oliva'),hat('gorro-burdeos','Gorro burdeos',100,'gorro','burdeos'),
    hat('gorro-crema','Gorro crema',100,'gorro','crema'),hat('gorro-coral','Gorro coral',120,'gorro','coral'),hat('capucha','Capucha puesta',150,'capucha'),
    hat('atras-negra','Gorra atrás negra',180,'atras','negro','negro'),hat('pesca-crema','Pescador crema',180,'pescador','crema','negro'),hat('atras-coral','Gorra atrás coral',200,'atras','coral','negro'),
    hat('atras-azul','Gorra atrás azul',200,'atras','azul','blanco'),hat('pesca-negro','Pescador negro',200,'pescador','negro','amarillo'),hat('pesca-verde','Pescador verde',200,'pescador','verde','crema'),
    hat('lado-roja','Gorra ladeada roja',220,'ladeada','rojo','negro'),hat('lado-negra','Gorra ladeada negra',220,'ladeada','negro','coral'),hat('plana-marino','Gorra plana marina',240,'plana','marino','amarillo'),
    hat('plana-negra','Gorra plana negra',240,'plana','negro','blanco'),hat('plana-roja','Gorra plana roja',260,'plana','rojo','negro'),hat('plana-burdeos','Gorra plana burdeos',260,'plana','burdeos','crema'),
    hat('lado-amarilla','Gorra ladeada amarilla',260,'ladeada','amarillo','negro'),hat('plana-morada','Gorra plana morada',280,'plana','morado','lila'),hat('plana-verde','Gorra plana verde',280,'plana','verde','menta'),
    hat('plana-crema','Gorra plana crema',300,'plana','crema','verde'),
    brandHat('gorro-tnf','Gorro The North Face gris',360,'gorro','gris','gris','tnf'),brandHat('plana-nike','Gorra Nike blanca',380,'plana','blanco','blanco','nike'),
    brandHat('plana-jordan','Gorra Jordan negra',420,'plana','negro','negro','jordan'),brandHat('plana-supreme','Gorra Suprimo negra',750,'plana','negro','negro','supreme'),
    brandHat('pesca-gucci','Pescador Gucci',1500,'pescador','crema','verde','gucci'),
    hat('gorra-oro','Gorra dorada',0,'plana','amarillo','negro',{level:5}),hat('aureola','Aureola',0,'aureola','amarillo','amarillo',{level:10}),hat('corona','Corona',0,'corona','amarillo','rojo',{level:15}),

    item('hair','puntas','Flequillo de puntas'),basic(item('hair','cortina','Cortina',60)),item('hair','rizos','Rizos'),basic(item('hair','rapado','Rapado',50)),item('hair','calvo','Sin pelo'),
    item('hair','degradado','Degradado',120),item('hair','mono','Moño alto',150),item('hair','trenzas','Trenzas',220),item('hair','mullet','Mullet',250),item('hair','rastas','Rastas',350),item('hair','afro','Afro',400),
    item('hair','tupe','Tupé',180),item('hair','coleta','Coleta',200),item('hair','melena','Melena corta',260),item('hair','cresta','Cresta',280),item('hair','monos','Dos moños',300),item('hair','largo','Pelo largo',320),

    item('glasses','gafas','Gafas',60,{extras:['gafas']}),item('glasses','sol','Gafas de sol',150,{extras:['sol']}),item('glasses','aviador','Ray-Ban Aviator',450,{extras:['aviador']}),item('glasses','visor','Oakley deportivas',500,{extras:['visor']}),
    item('neck','cadena','Cadenón',200,{extras:['cadena']}),item('neck','panuelo','Pañuelo',220,{extras:['panuelo']}),
    item('extra','aros','Aros',80,{extras:['aros']}),item('extra','cascos','Cascos',200,{extras:['cascos']}),item('extra','aros-cascos','Aros y cascos',320,{extras:['aros','cascos']}),
    item('extra','oro','Diente de oro',0,{extras:['oro'],level:8}),

    item('face','chulo','Chulo'),basic(item('face','serio','Serio',50)),item('face','feliz','Feliz')
  ];
  // Colección de mujer: pieza por pieza, la pareja de la de hombre (mismo hueco, mismo precio, misma rareza), con su corte:
  // tops cortos, sudaderas y chaquetas a la cintura, faldas, mallas, boinas, lazos, diademas y peinados largos.
  // En el dibujo, la prenda es del mismo tipo ('camiseta', 'sudadera'…): avatar3d.js la corta distinto según el cuerpo.
  const hairF=(id,name,price=0)=>item('hair',id,name,price,{set:{hair:id}});
  const WOMEN=[
    top('top-blanco','Top blanco',0,'camiseta','blanco','negro'),top('top-negro','Top negro',0,'camiseta','negro','blanco'),
    top('top-rosa-logo','Top ≈ rosa',60,'camiseta','rosa','blanco','logo'),top('top-negro-logo','Top ≈ negro',80,'camiseta','negro','rosa','logo'),
    top('top-blanco-frdy','Top FRDY',100,'camiseta','blanco','coral','frdy'),top('top-lila-frdy','Top FRDY lila',120,'camiseta','lila','morado','frdy'),
    top('top-menta-tag','Top 1,2× menta',140,'camiseta','menta','coral','tag'),top('top-blanco-tag','Top 1,2×',140,'camiseta','blanco','rosa','tag'),
    top('top-crema-ajedrez','Top ajedrez',180,'camiseta','crema','negro','ajedrez'),top('top-lila-ajedrez','Top ajedrez lila',180,'camiseta','lila','negro','ajedrez'),
    top('top-negro-llamas','Top en llamas',220,'camiseta','negro','coral','llamas'),top('top-rosa-llamas','Top llamas rosa',220,'camiseta','rosa','coral','llamas'),
    top('sud-gris','Sudadera corta gris',150,'sudadera','gris','negro'),top('sud-negra','Sudadera corta negra',160,'sudadera','negro','blanco'),top('sud-rosa','Sudadera corta rosa',160,'sudadera','rosa','blanco'),
    top('sud-lila-logo','Sudadera ≈ lila',220,'sudadera','lila','morado','logo'),top('sud-crema-logo','Sudadera ≈ crema',240,'sudadera','crema','coral','logo'),top('sud-menta-frdy','Sudadera FRDY menta',240,'sudadera','menta','verde','frdy'),
    top('sud-coral-tag','Sudadera 1,2× coral',260,'sudadera','coral','crema','tag'),top('sud-negra-tag','Sudadera 1,2×',280,'sudadera','negro','rosa','tag'),
    top('sud-burdeos-ajedrez','Sudadera ajedrez',320,'sudadera','burdeos','blanco','ajedrez'),top('sud-negra-llamas','Sudadera en llamas',400,'sudadera','negro','coral','llamas'),
    top('bal-rosa','Baloncesto rosa',280,'baloncesto','rosa','blanco'),top('bal-lila','Baloncesto lila',280,'baloncesto','lila','morado'),top('bal-negra','Baloncesto negra',300,'baloncesto','negro','rosa'),
    top('bal-coral','Baloncesto coral',300,'baloncesto','coral','blanco'),top('bal-menta','Baloncesto menta',320,'baloncesto','menta','marino'),
    top('cha-rosa','Chándal rosa',380,'chandal','rosa','burdeos'),top('cha-negro','Chándal negro',380,'chandal','negro','rosa'),top('cha-lila','Chándal lila',420,'chandal','lila','morado'),
    top('cha-menta','Chándal menta',420,'chandal','menta','verde'),top('cha-burdeos','Chándal burdeos',460,'chandal','burdeos','crema'),top('cha-coral','Chándal coral',520,'chandal','coral','amarillo'),
    top('plu-rosa','Plumas corto rosa',550,'plumas','rosa','negro'),top('plu-negro','Plumas corto negro',600,'plumas','negro','negro'),top('plu-lila','Plumas corto lila',600,'plumas','lila','negro'),
    top('plu-menta','Plumas corto menta',600,'plumas','menta','negro'),top('plu-crema','Plumas corto crema',650,'plumas','crema','negro'),top('plu-blanco','Plumas corto blanco',700,'plumas','blanco','negro'),
    top('uni-rosa','Universitaria rosa',650,'universitaria','rosa','blanco'),top('uni-burdeos','Universitaria burdeos',650,'universitaria','burdeos','crema'),
    top('uni-lila','Universitaria lila',700,'universitaria','lila','morado'),top('uni-menta','Universitaria menta',700,'universitaria','menta','verde'),
    top('uni-negra','Universitaria negra',750,'universitaria','negro','rosa'),top('uni-roja','Universitaria roja',750,'universitaria','rojo','blanco'),
    top('uni-crema','Universitaria crema',800,'universitaria','crema','coral'),top('uni-azul','Universitaria azul',900,'universitaria','azul','blanco'),
    top('uni-fuego','Universitaria fuego',1400,'universitaria','negro','coral'),top('uni-oro','Universitaria dorada',2000,'universitaria','negro','amarillo'),
    top('top-faraday','Top ≈ dorado',0,'camiseta','amarillo','negro','logo',{level:3}),
    top('sud-casi','Sudadera corta «Casi casi»',0,'sudadera','negro','amarillo','casi',{casi:10}),
    ...editionTops(),...plusTops(),
    ...rankPieces(),...medalPieces('corta '),
    hat('enchufe','Gorro Enchufe',0,'gorro','azul','amarillo',{circuito:'bienvenida'}),
    top('cam-cable','Top Cable pelado',0,'camiseta','negro','amarillo','rayo',{circuito:1}),
    top('sud-tesla','Sudadera corta Bobina de Tesla',0,'sudadera','morado','amarillo','rayo',{circuito:5}),
    top('uni-faraday','Universitaria Jaula de Faraday',0,'universitaria','azul','amarillo','rayo',{circuito:10}),
    top('top-puma','Top Puma rosa',240,'camiseta','rosa','blanco','@puma'),top('top-nike-blanco','Top Nike blanco',260,'camiseta','blanco','negro','@nike'),
    top('top-nike-negro','Top Nike negro',260,'camiseta','negro','blanco','@nike'),top('top-adidas','Top Adidas negro',260,'camiseta','negro','blanco','@adidas'),
    top('top-fila','Top Fila blanco',300,'camiseta','blanco','marino','@fila'),top('top-supreme','Top Suprimo',700,'camiseta','blanco','rojo','@supreme'),
    top('top-gucci','Top Gucci crema',1500,'camiseta','crema','negro','@gucci'),top('top-balenciaga','Top Balenciaga negro',1600,'camiseta','negro','blanco','@balenciaga'),
    top('sud-reebok','Sudadera Reebok crema',380,'sudadera','crema','marino','@reebok'),top('sud-nike','Sudadera Nike rosa',420,'sudadera','rosa','blanco','@nike'),
    top('sud-adidas','Sudadera Adidas lila',420,'sudadera','lila','morado','@adidas'),top('sud-ua','Sudadera Under Armour negra',450,'sudadera','negro','blanco','@underarmour'),
    top('sud-tnf','Sudadera The North Face burdeos',520,'sudadera','burdeos','blanco','@tnf'),top('sud-gucci','Sudadera Gucci crema',1800,'sudadera','crema','negro','@gucci'),
    top('cha-adidas','Chándal Adidas rosa',620,'chandal','rosa','blanco','@adidas'),top('cha-nike','Chándal Nike negro',640,'chandal','negro','blanco','@nike'),
    top('bal-jordan','Baloncesto Jordan negra',800,'baloncesto','negro','rojo','@jordan'),
    top('plu-tnf-negro','Plumas The North Face negro',1100,'plumas','negro','negro','@tnf'),top('plu-tnf-rosa','Plumas The North Face rosa',1600,'plumas','rosa','negro','@tnf'),
    ...flagTops('Top'),

    bottom('ancho-lavado','Vaquero ancho lavado',0,'ancho','lavado'),basic(bottom('falda-vaquera','Falda vaquera',50,'falda','vaquero')),basic(bottom('mallas-negras','Mallas negras',50,'mallas','negro')),
    bottom('corto-vaquero','Corto vaquero',50,'corto','vaquero'),bottom('falda-crema','Falda crema',50,'falda','crema'),bottom('ancho-negro','Vaquero ancho negro',80,'ancho','negro'),bottom('falda-negra','Falda negra',80,'falda','negro'),
    bottom('ancho-indigo','Vaquero ancho índigo',100,'ancho','indigo'),bottom('falda-rosa','Falda rosa',100,'falda','rosa'),bottom('mallas-grises','Mallas grises',100,'mallas','gris'),bottom('cha-gris','Chándal gris',100,'chandal','gris'),
    bottom('corto-rosa','Corto rosa',120,'corto','rosa'),bottom('falda-lila','Falda lila',120,'falda','lila'),bottom('mallas-burdeos','Mallas burdeos',160,'mallas','burdeos'),bottom('mallas-moradas','Mallas moradas',160,'mallas','morado'),
    bottom('cargo-oliva','Cargo oliva',200,'cargo','oliva'),bottom('cargo-arena','Cargo arena',200,'cargo','arena'),bottom('cargo-negro','Cargo negro',220,'cargo','negro'),bottom('cargo-rosa','Cargo rosa',220,'cargo','rosa'),
    bottom('falda-levis','Falda Levi\'s vaquera',300,'falda','lavado','levis'),bottom('mallas-nike','Mallas Nike negras',300,'mallas','negro','nike'),bottom('mallas-adidas','Mallas Adidas negras',320,'mallas','negro','adidas'),
    bottom('corto-nike','Corto Nike gris',320,'corto','gris','nike'),bottom('corto-jordan','Corto Jordan rojo',400,'corto','rojo','jordan'),

    shoes('skate-blanco','Skate blancas',0,'skate','blanco'),basic(shoes('skate-negro','Skate negras',80,'skate','negro')),shoes('skate-rosa','Skate rosas',100,'skate','rosa'),
    shoes('skate-lila','Skate lila',120,'skate','lila'),shoes('skate-menta','Skate menta',120,'skate','menta'),shoes('skate-coral','Skate coral',120,'skate','coral'),
    shoes('altas-negro','Caña alta negras',180,'altas','negro'),shoes('altas-blanco','Caña alta blancas',180,'altas','blanco'),shoes('altas-rosa','Caña alta rosas',220,'altas','rosa'),
    shoes('altas-lila','Caña alta lila',260,'altas','lila'),shoes('altas-menta','Caña alta menta',300,'altas','menta'),
    shoes('plat-blanco','Plataforma blancas',350,'plataforma','blanco'),shoes('plat-negro','Plataforma negras',400,'plataforma','negro'),shoes('plat-rosa','Plataforma rosas',500,'plataforma','rosa'),
    shoes('plat-lila','Plataforma lila',500,'plataforma','lila'),shoes('plat-coral','Plataforma coral',550,'plataforma','coral'),shoes('plat-menta','Plataforma menta',600,'plataforma','menta'),
    shoes('vans-old','Vans Old Skool rosas',350,'skate','rosa','','vans',{shoesLogoColor:'blanco'}),shoes('converse-chuck','Converse Chuck Taylor blancas',400,'altas','blanco','blanco','converse',{shoesLogoColor:'marino'}),
    shoes('adidas-gazelle','Adidas Gazelle rosas',500,'skate','rosa','','adidas3',{shoesLogoColor:'blanco',shoesSole:'goma'}),shoes('adidas-superstar','Adidas Superstar rosa',550,'plataforma','blanco','','adidas3',{shoesLogoColor:'rosa'}),
    shoes('nb-530','New Balance 530',600,'runner','blanco','gris','newbalance'),shoes('nike-dunk','Nike Dunk rosa',650,'skate','blanco','rosa','nike'),
    shoes('nike-airmax','Nike Air Max 90 lila',700,'runner','blanco','lila','nike'),shoes('martens','Dr. Martens 1460 burdeos',800,'botas','burdeos','amarillo'),shoes('timberland','Timberland 6 Inch rosa',900,'botas','rosa','marron'),
    shoes('jordan-1','Air Jordan 1 azul',1200,'altas','blanco','azul','nike',{shoesLogoColor:'negro'}),shoes('gucci-ace','Gucci Ace crema',1700,'skate','crema','','gucciweb'),

    hat('gorro-negro','Gorro negro',80,'gorro','negro'),hat('gorro-rosa','Gorro rosa',100,'gorro','rosa'),hat('gorro-lila','Gorro lila',100,'gorro','lila'),
    hat('gorro-crema','Gorro crema',100,'gorro','crema'),hat('gorro-menta','Gorro menta',120,'gorro','menta'),hat('capucha','Capucha puesta',150,'capucha'),
    hat('boina-negra','Boina negra',180,'boina','negro'),hat('pesca-crema','Pescador crema',180,'pescador','crema','negro'),hat('boina-burdeos','Boina burdeos',200,'boina','burdeos'),
    hat('boina-crema','Boina crema',200,'boina','crema'),hat('pesca-rosa','Pescador rosa',200,'pescador','rosa','blanco'),hat('pesca-lila','Pescador lila',200,'pescador','lila','morado'),
    hat('lazo-rojo','Lazo rojo',220,'lazo','rojo'),hat('lazo-negro','Lazo negro',220,'lazo','negro'),hat('plana-rosa','Gorra plana rosa',240,'plana','rosa','blanco'),
    hat('plana-negra','Gorra plana negra',240,'plana','negro','rosa'),hat('diadema-negra','Diadema negra',260,'diadema','negro'),hat('diadema-rosa','Diadema rosa',260,'diadema','rosa'),
    hat('lazo-rosa','Lazo rosa',260,'lazo','rosa'),hat('plana-lila','Gorra plana lila',280,'plana','lila','morado'),hat('diadema-blanca','Diadema blanca',280,'diadema','blanco'),
    hat('plana-crema','Gorra plana crema',300,'plana','crema','coral'),
    brandHat('gorro-tnf','Gorro The North Face negro',360,'gorro','negro','negro','tnf'),brandHat('plana-nike','Gorra Nike rosa',380,'plana','rosa','rosa','nike'),
    brandHat('plana-jordan','Gorra Jordan blanca',420,'plana','blanco','blanco','jordan'),brandHat('plana-supreme','Gorra Suprimo blanca',750,'plana','blanco','blanco','supreme'),
    brandHat('pesca-gucci','Pescador Gucci negro',1500,'pescador','negro','verde','gucci'),
    hat('diadema-oro','Diadema dorada',0,'diadema','oro','oro',{level:5}),hat('aureola','Aureola',0,'aureola','amarillo','amarillo',{level:10}),hat('tiara','Tiara',0,'tiara','amarillo','rosa',{level:15}),

    hairF('liso','Melena lisa'),basic(hairF('bob','Bob con flequillo',60)),hairF('ondas','Rizos largos'),basic(hairF('pixie','Pixie',50)),hairF('calva','Sin pelo'),
    hairF('media','Media melena',120),hairF('mono-alto','Moño alto',150),hairF('dos-trenzas','Dos trenzas',220),hairF('coletas','Dos coletas',250),hairF('box','Trenzas africanas',350),hairF('afro','Afro',400),
    hairF('flequillo','Largo con flequillo',180),hairF('coleta-alta','Coleta alta',200),hairF('trenza','Trenza lateral',260),hairF('semi','Semirrecogido',280),hairF('monos','Dos moños y melena',300),hairF('extra','Pelo extralargo',320),

    item('glasses','gato','Gafas ojo de gato',60,{extras:['gato']}),item('glasses','corazon','Gafas de sol de corazón',150,{extras:['corazon']}),item('glasses','redondas','Ray-Ban Round',450,{extras:['redondas']}),item('glasses','visor','Oakley deportivas rosas',500,{extras:['visor2']}),
    item('neck','colgante','Colgante',200,{extras:['colgante']}),item('neck','perlas','Collar de perlas',220,{extras:['perlas']}),
    item('extra','aros','Aros grandes',80,{extras:['arosg']}),item('extra','cascos','Cascos lila',200,{extras:['cascos2']}),item('extra','aros-cascos','Aros grandes y cascos',320,{extras:['arosg','cascos2']}),
    item('extra','diamantes','Pendientes de diamante',0,{extras:['diamantes'],level:8}),

    item('face','chula','Chula',0,{set:{face:'chulo'}}),basic(item('face','seria','Seria',50,{set:{face:'serio'}})),item('face','feliz','Feliz',0,{set:{face:'feliz'}})
  ];
  const SHARED=[
    // Skins completas (decisión 0112): un personaje entero que sustituye al muñeco (cuerpo, cabeza y cara) mientras se
    // lleva puesto; lo dibuja avatar-skins.js. Valen para los dos cuerpos. tones = colores de la silueta de reserva
    // (cabeza, cuerpo, piernas y pies).
    item('costume','','Ninguna'),
    ...[['sulley','Sulley',2500,['#2bb6c9','#2bb6c9','#2bb6c9','#2bb6c9']],['stitch','Stitch',2500,['#4a8be0','#a9d6f6','#4a8be0','#4a8be0']],
      ['spiderman','Spider-Man',3000,['#d8212c','#d8212c','#2557c9','#d8212c']],['ironman','Iron Man',3500,['#c2161f','#c2161f','#f2b632','#c2161f']]
    ].map(([id,name,price,tones])=>item('costume',id,name,price,{set:{costume:id,tones}})),
    item('outfit','','Ninguno'),item('hat','','Nada'),item('glasses','','Nada'),item('neck','','Nada'),item('extra','','Nada'),
    ...[['negro','Negro'],['castano','Castaño'],['rubio','Rubio'],['pelirrojo','Pelirrojo'],['gris','Gris'],['azul','Azul',60],['rosa','Rosa',60],['verde','Verde',60],['violeta','Violeta',60],['platino','Platino',80],['naranja','Naranja',80],['turquesa','Turquesa',80]].map(([id,name,price])=>item('hairColor',id,name,price,{color:PALETTE.HAIR[id]})),
    ...[['clara','Clara'],['miel','Miel'],['tostada','Tostada'],['canela','Canela'],['cacao','Cacao'],['ebano','Ébano']].map(([id,name])=>item('skin',id,name,0,{color:PALETTE.SKIN[id]})),
    ...GESTURES(),...moreShared()
  ];
  // Las piezas de mujer llevan el prefijo «mj-» en el identificador, para que no choquen con las de hombre.
  const CATALOG=[...SHARED,...[...MEN,...morePieces(1)].map(entry=>({...entry,for:'hombre'})),...[...WOMEN,...morePieces(2)].map(entry=>({...entry,id:'mj-'+entry.id,for:'mujer'}))];
  // Sin marcas ni personajes ajenos (App Store 5.2.1): mismo identificador, precio, rareza y color; cambian el nombre y el
  // dibujo. Así no se rompen el armario guardado, los cofres, el Pase ni la fundición, que comparten claves con la web.
  const PROPIAS={'vans-old':'Onda Skate','converse-chuck':'Onda Altas','adidas-samba':'Onda Goma','adidas-superstar':'Onda Plataforma','nb-574':'Onda Runner gris','nike-dunk':'Onda Panda','nike-airmax':'Onda Runner roja',martens:'Botas de cordones',timberland:'Botas de monte','jordan-1':'Onda Altas rojas','gucci-ace':'Onda Raya',
    'mj-vans-old':'Onda Skate rosas','mj-converse-chuck':'Onda Altas blancas','mj-adidas-gazelle':'Onda Goma rosas','mj-adidas-superstar':'Onda Plataforma rosa','mj-nb-530':'Onda Runner blancas','mj-nike-dunk':'Onda Panda rosa','mj-nike-airmax':'Onda Runner lila','mj-martens':'Botas de cordones burdeos','mj-timberland':'Botas de monte rosas','mj-jordan-1':'Onda Altas azules','mj-gucci-ace':'Onda Raya crema',
    'plus-rayo':'Sudadera del rayo','mj-plus-rayo':'Sudadera del rayo',aviador:'Gafas de aviador',visor:'Gafas deportivas','mj-redondas':'Gafas redondas doradas','mj-visor':'Gafas deportivas rosas'};
  const PERSONAJES={sulley:'musgon',stitch:'burbujo',spiderman:'bigotes',ironman:'geodora'};
  const MARCAS={'The North Face':'Cumbre','Under Armour':'Coraza',Balenciaga:'Voltaje',Suprimo:'Casi',Reebok:'Pista',Adidas:'Trazo',Jordan:'Salto',"Levi's":'Costura',Gucci:'Dinamo',Puma:'Brinco',Fila:'Franja',Nike:'Onda'};
  if(globalThis.FaradayApp?.ios)for(const entry of CATALOG){
    if(entry.slot==='costume'&&PERSONAJES[entry.id]){const own=CATALOG.find(one=>one.slot==='costume'&&one.id===PERSONAJES[entry.id]);entry.name=own.name;entry.set=own.set;entry.hidden=true;continue}
    const set=entry.set&&{...entry.set};
    if(set){
      if(set.print?.[0]==='@')set.print=set.top==='baloncesto'?'':'@onda';
      for(const key of ['hatBrand','bottomLogo','shoesLogo'])if(set[key])set[key]='onda';
      entry.set=set;
    }
    entry.name=PROPIAS[entry.id]||entry.name.replace(new RegExp('\\b('+Object.keys(MARCAS).join('|')+')\\b'),name=>MARCAS[name]);
  }
  const DEFAULT={costume:'',outfit:'',top:'cam-blanca',bottom:'ancho-lavado',shoes:'skate-blanco',hat:'',hair:'puntas',hairColor:'negro',glasses:'',neck:'',extra:'',face:'chulo',skin:'miel'};
  const DEFAULTS={hombre:DEFAULT,mujer:{costume:'',outfit:'',top:'mj-top-blanco',bottom:'mj-ancho-lavado',shoes:'mj-skate-blanco',hat:'',hair:'mj-liso',hairColor:'castano',glasses:'',neck:'',extra:'',face:'mj-chula',skin:'miel'}};
  const bodyOf=look=>look&&look.body==='mujer'?'mujer':'hombre',defaults=body=>DEFAULTS[body]||DEFAULT;
  // Acabados (decisión 0072): versiones cromada, holográfica y dorada de las piezas de pago de ropa, pantalón,
  // zapatillas y cabeza. No están en el catálogo: salen de la pieza normal, con el acabado detrás de «--» en el
  // identificador («sud-gris--or»). Solo se consiguen en cofres (dist/chests.js, FINISH_ODDS).
  const FINISHES={cr:{label:'Cromado'},ho:{label:'Holográfico'},or:{label:'Dorado'}},FINISH_SLOTS=['top','bottom','shoes','hat'],finished=new Map();
  // earned = la pieza se gana jugando (por nivel, «Casi casi», Circuito, rango, medalla o en el pase): no pasa por la tienda.
  const earned=entry=>!!entry&&!!(entry.level||entry.casi||entry.circuito||entry.rango||entry.medalla||entry.pase);
  const finishable=entry=>!!entry&&FINISH_SLOTS.includes(entry.slot)&&entry.price>0&&!earned(entry)&&!entry.edition;
  // Índice por hueco e identificador: cada carta traduce un look entero, y recorrer el catálogo cada vez frenaba el armario.
  const byKey=new Map();for(const entry of CATALOG){const key=entry.slot+':'+entry.id;if(!byKey.has(key))byKey.set(key,entry)}
  const plain=(slot,id)=>byKey.get(slot+':'+id);
  // De las claves «hueco:id» que el progreso trae como conservadas (decisiones 0147 y 0149), las que valen: lo que fue gratis
  // (freeUntil) y, de lo que se lleva puesto, como mucho KEPT_PER_PLACE por hueco y cuerpo: quien juega en móvil, ordenador y
  // tableta puede llevar una distinta en cada uno. Se quedan las primeras. Los gestos no tienen tope: se elige uno por momento.
  // La usan el navegador (progress.js) y el servidor (lib/catalogo.mjs).
  const KEPT_PER_PLACE=3;
  function conserved(keys){
    const kept=new Set(),places=new Map();
    for(const key of Array.isArray(keys)?keys:[]){
      const entry=typeof key==='string'&&byKey.get(key);if(!entry?.freeUntil||kept.has(key))continue;
      if(entry.slot!=='emote'){const place=entry.slot+':'+(entry.for||''),n=places.get(place)||0;if(n>=KEPT_PER_PLACE)continue;places.set(place,n+1)}
      kept.add(key);
    }
    return [...kept];
  }
  // Una pieza del catálogo, o una con acabado (finish = el acabado, base = el identificador de la pieza normal).
  function find(slot,id){
    const entry=plain(slot,id);if(entry||typeof id!=='string')return entry;
    const cut=id.lastIndexOf('--'),key=slot+':'+id;if(cut<1)return undefined;
    if(finished.has(key))return finished.get(key);
    const base=plain(slot,id.slice(0,cut)),finish=id.slice(cut+2);
    if(!finishable(base)||!Object.hasOwn(FINISHES,finish))return undefined;
    const made={...base,id,name:`${base.name} · ${FINISHES[finish].label.toLowerCase()}`,finish,base:base.id};
    finished.set(key,made);return made;
  }
  // Piezas de un hueco que puede llevar un cuerpo: las suyas y las compartidas.
  // Las ediciones y las piezas del pase que aún no han salido no se enseñan.
  const madridDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}),madridToday=()=>madridDay.format(new Date());
  const pieces=(slot,body)=>{const today=madridToday();return CATALOG.filter(entry=>entry.slot===slot&&(!entry.for||entry.for===body)&&!entry.hidden&&!((entry.edition||PASES[entry.pase])?.from>today))};
  // La temporada de esa pieza del pase ya acabó: no se puede conseguir. La carta la enseña solo a quien la tiene (progress.js).
  const over=entry=>!!entry?.pase&&PASES[entry.pase].to<madridToday();
  // Un look siempre completo: las piezas desconocidas (de una versión anterior o más nueva) o del otro cuerpo pasan a las de
  // por defecto. Un look sin cuerpo (anterior a la decisión 0028) es de hombre.
  function normalize(look){
    const body=bodyOf(look),result={body};
    for(const [slot] of SLOTS){const id=look&&typeof look[slot]==='string'?look[slot]:null,entry=id!==null&&find(slot,id);result[slot]=entry&&(!entry.for||entry.for===body)?id:DEFAULTS[body][slot]}
    return result;
  }
  // Look → lo que dibuja avatar3d.js. Un look con _raw ya viene traducido (el bot de los duelos).
  function resolve(look){
    if(look&&look._raw)return look._raw;
    const L=normalize(look),raw={body:L.body,skin:L.skin,face:L.face,hair:L.hair,hairColor:L.hairColor,extras:[]};
    for(const [slot] of SLOTS){const entry=find(slot,L[slot]);if(entry.set)Object.assign(raw,entry.set);if(entry.extras)raw.extras.push(...entry.extras);if(entry.finish)raw[slot+'Finish']=entry.finish}
    return raw;
  }
  // Cómo se enseña una pieza en la tienda: el muñeco por defecto con esa pieza puesta (las zapatillas, con pantalón corto).
  // Las piezas compartidas se enseñan sobre el cuerpo que se lleva puesto.
  function preview(entry,body='hombre'){const own=entry.for||body;return {...DEFAULTS[own],body:own,...(entry.slot==='shoes'?{bottom:own==='mujer'?'mj-corto-vaquero':'corto-negro'}:{}),[entry.slot]:entry.id}}
  // Con qué encuadre se enseña cada pieza en su carta (armario, cofres, Pase y mercado): el de su hueco, o el suyo si lleva zoom.
  // Devuelve las opciones de render.
  const VIEW={costume:'stage',outfit:'stage',top:'torso',neck:'torso',bottom:'legs',shoes:'shoes',glasses:'face',face:'face',emote:'stage'};
  const framing=entry=>{const zoom=entry.zoom||VIEW[entry.slot]||'bust';return zoom==='bust'?{bust:true}:{zoom,...(entry.slot==='emote'?{gesture:entry.id}:{})}};
  // Ponerse una pieza sobre un look. Una skin completa (decisión 0112) tapa todo lo demás: ponerse cualquier otra cosa la quita.
  // Un traje hace de ropa, pantalón y zapatillas: ponerse una de las tres lo quita.
  // Los gestos no se llevan puestos.
  function wear(look,slot,id){
    if(slot==='emote')return look;
    const next={...look,[slot]:id};
    if(slot!=='costume')next.costume='';
    if(['top','bottom','shoes'].includes(slot))next.outfit='';
    if(slot==='outfit'&&find(slot,id)?.capped)next.hat='';
    return next;
  }
  // Rareza según el precio: da color a la etiqueta de la tienda.
  const rarity=entry=>earned(entry)||entry.edition||entry.plus?'nivel':entry.price>=1400?'legendaria':entry.price>=600?'epica':entry.price>=250?'rara':entry.price>=100?'especial':'comun';
  // Silueta plana de reserva: es lo que se ve hasta que carga el 3D, o si el navegador no puede con él.
  function fallback(raw,mode){
    const T=raw.costume&&raw.tones,O=!T&&raw.outfit&&raw.wear,skin=T?T[0]:PALETTE.SKIN[raw.skin]||PALETTE.SKIN.miel,hair=PALETTE.HAIR[raw.hairColor]||PALETTE.HAIR.negro,body=T?T[1]:O?O[0]:PALETTE.CLOTH[raw.topColor]||PAPER,legs=T?T[2]:O?O[1]:PALETTE.DENIM[raw.bottomColor]||PALETTE.DENIM.lavado,feet=T?T[3]:O?O[2]:PALETTE.CLOTH[raw.shoesColor]||PAPER;
    const view={bust:'10 0 100 100',face:'20 10 80 80',ear:'20 10 80 80',legs:'20 118 80 80',shoes:'30 128 60 60',torso:'15 78 90 90',back:'0 60 120 120',hand:'50 90 60 60'}[mode]||'0 0 120 180';
    return `<svg class="avatar-fallback" viewBox="${view}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g stroke="#1b1f27" stroke-width="3" stroke-linejoin="round"><rect x="44" y="128" width="14" height="40" rx="6" fill="${legs}"/><rect x="62" y="128" width="14" height="40" rx="6" fill="${legs}"/><rect x="39" y="162" width="20" height="12" rx="5" fill="${feet}"/><rect x="61" y="162" width="20" height="12" rx="5" fill="${feet}"/><rect x="34" y="90" width="52" height="46" rx="14" fill="${body}"/><rect x="24" y="16" width="72" height="68" rx="26" fill="${skin}"/>${T||raw.hair==='calvo'?'':`<path d="M24 46Q24 14 60 14Q96 14 96 46Q78 30 60 34Q42 30 24 46Z" fill="${hair}"/>`}</g><ellipse cx="46" cy="54" rx="4" ry="7" fill="#1b1f27"/><ellipse cx="74" cy="54" rx="4" ry="7" fill="#1b1f27"/></svg>`;
  }
  // bust: cabeza y hombros (marcador, avisos). zoom: 'legs', 'shoes', 'torso', 'face', 'ear', 'back' o 'hand' para la tienda, 'stage' = cuerpo entero con sitio a los lados (reto diario). live: animado, para las pantallas
  // grandes; drag: se puede girar arrastrando; emote: gesto ('wave', 'cheer', 'sad' o 'hurt'); turn: hacia dónde mira (radianes).
  // gesture: en una foto fija, el gesto del catálogo que está haciendo (en su momento más claro).
  function render(look,{bust=false,label='',zoom='',live=false,drag=false,emote='',turn,reaction,gesture}={}){
    const raw=resolve(look),mode=bust?'bust':zoom||'full',data=encodeURIComponent(JSON.stringify({look:raw,mode,live,drag,emote,turn,reaction,gesture}));
    return `<span class="avatar-view" data-mode="${mode}" data-avatar="${data}" ${label?`role="img" aria-label="${label}"`:'aria-hidden="true"'}>${fallback(raw,mode)}</span>`;
  }
  // Ya no hay fondos: el avatar se enseña sobre un foco claro.
  const background=()=>'radial-gradient(circle at 50% 36%,#fffdf7 0,#efe7d4 62%,#e4d9bf 100%)';
  window.Avatar={SLOTS,BODIES,CATALOG,RANKS,earned,PASES,over,EDITIONS,FINISHES,FINISH_SLOTS,finishable,conserved,DEFAULT,PALETTE,defaults,pieces,find,normalize,resolve,preview,framing,wear,render,background,rarity};
})();
