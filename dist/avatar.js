// Catálogo del avatar (decisiones 0024 y 0025). El avatar es un personaje 3D propio, de estética de calle, que dibuja
// avatar3d.js. Aquí vive lo que no necesita 3D: los huecos, las piezas con su precio y la traducción de un «look»
// ({hueco: identificador}) a lo que hay que dibujar. Un precio se paga con faradios (progress.js); level = la pieza se
// desbloquea gratis al llegar a ese nivel; casi = al sumar ese número de «Casi casi» (decisión 0030); circuito = por el Circuito de amigos (decisión 0038):
// 'bienvenida' para quien entra invitado o el número de amigos conectados; rango = al llegar a ese rango en las clasificatorias y
// medalla = al conseguir esa medalla o insignia (decisión 0080). Además de ≈ y FRDY hay seis marcas de la casa, inventadas
// (decisión 0165), con sus logotipos y estampados en avatar-logos.js. Algunas piezas conservan el identificador que tenían antes.
// Hay dos cuerpos, hombre y mujer (decisión 0028), cada uno con su colección: las mismas piezas por hueco y a los mismos
// precios. for = cuerpo al que pertenece la pieza; sin for vale para los dos (color de pelo, piel, skins completas, gestos y «Nada»).
(()=>{
  // Los nombres se crean al cargar: en el servidor y en las pruebas, en español. Nunca se comparan ni se guardan: para eso está el identificador.
  const t=window.I18n?.de('avatar')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const PAPER='#fffdf7';
  const PALETTE={
    SKIN:{clara:'#ffd9b8',miel:'#f2bd8c',tostada:'#d99c6c',canela:'#b5744a',cacao:'#8a5637',ebano:'#5e3a26',robot:'#c9ccd3'},
    HAIR:{castano:'#6b4a34',negro:'#24242b',rubio:'#f0c75e',pelirrojo:'#d9683c',gris:'#b9b6ae',platino:'#f2efe6',azul:'#3fa9f5',rosa:'#ff7aa8',verde:'#2fd67b',violeta:'#9a7df0',naranja:'#ff8a2a',turquesa:'#22c7c0'},
    CLOTH:{negro:'#262b35',blanco:PAPER,crema:'#efe7d4',gris:'#9aa0ab',marino:'#23395b',burdeos:'#7d1f2e',rojo:'#e5383b',coral:'#ff6548',amarillo:'#ffc93c',verde:'#2f7d55',menta:'#b9ecd6',azul:'#3fa9f5',morado:'#5b3fa0',lila:'#cdbcff',rosa:'#ff9dbd',oliva:'#6b7a4c',marron:'#8a5a33',trigo:'#d9a441',
      cobalto:'#2f55e6',lima:'#cdf23a',petroleo:'#12626a',mandarina:'#ff8430',noche:'#1b2149',cobre:'#cf7a3d',grafito:'#444d60',hielo:'#cfe8f3',ciruela:'#4b1f4a',fucsia:'#e6398f',dorado:'#e0a93a'},
    DENIM:{lavado:'#a9c3e3',vaquero:'#5b7fb5',indigo:'#2f4674',negro:'#262b35',gris:'#9aa0ab',crema:'#efe7d4',arena:'#d9b98a',oliva:'#6b7a4c',burdeos:'#7d1f2e',morado:'#5b3fa0',rojo:'#e5383b',rosa:'#ff9dbd',lila:'#cdbcff',cobalto:'#2f55e6',petroleo:'#12626a',fucsia:'#e6398f',grafito:'#444d60'}
  };
  const SLOTS=[['costume',t('Skins')],['outfit',t('Trajes')],['top',t('Ropa')],['bottom',t('Pantalón')],['shoes',t('Zapatillas')],['hat',t('Cabeza')],['hair',t('Peinado')],['hairColor',t('Color de pelo')],['glasses',t('Gafas')],['neck',t('Cuello')],['extra',t('Extras')],['face',t('Cara')],['skin',t('Piel')]];
  // set = lo que la pieza cambia en el dibujo; extras = accesorios que se suman.
  const item=(slot,id,name,price=0,more={})=>({slot,id,name,price,...more});
  const top=(id,name,price,type,color,trim,print='',more={})=>item('top',id,name,price,{set:{top:type,topColor:color,trimColor:trim,print},...more});
  // trim = color del dibujo de la marca en la pernera.
  const bottom=(id,name,price,type,color,logo='',trim='')=>item('bottom',id,name,price,{set:{bottom:type,bottomColor:color,bottomLogo:logo,bottomTrim:trim}});
  // trim = segundo color de la zapatilla (lengüeta, empeine y talón); logo = logotipo del lateral.
  const shoes=(id,name,price,type,color,trim='',logo='',more={})=>item('shoes',id,name,price,{set:{shoes:type,shoesColor:color,shoesTrim:trim,shoesLogo:logo,shoesLogoColor:'',shoesSole:'',...more}});
  const hat=(id,name,price,type,color='negro',trim='blanco',more={})=>item('hat',id,name,price,{set:{hat:type,hatColor:color,hatTrim:trim},...more});
  // Piezas de marca de la casa: el estampado '@marca' viste la prenda; en gorros, pantalones y zapatillas va aparte.
  const brandHat=(id,name,price,type,color,trim,brand,logoColor='')=>hat(id,name,price,type,color,trim,{set:{hat:type,hatColor:color,hatTrim:trim,hatBrand:brand,hatLogoColor:logoColor}});
  const BODIES=[['hombre',t('Hombre')],['mujer',t('Mujer')]];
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
      [basic(150),['pijama-ovejas',t('Cuenta ovejas'),{set:{outfit:'trajes/pijama-h',wear:['#7fb6e8','#7fb6e8','#fffdf7']}}],['pijama-lunas',t('Pijama de lunas'),{set:{outfit:'trajes/pijama-m',wear:['#4b3f8f','#4b3f8f','#ff9dbd']}}]],
      [basic(150),['peto-huerta',t('Peto de huerta'),{set:{outfit:'trajes/huerta-h',wear:['#c4873c','#c4873c','#3c7a5a']}}],['peto-girasol',t('Peto girasol'),{set:{outfit:'trajes/huerta-m',wear:['#4f9a8b','#4f9a8b','#ff7a5c']}}]],
      [at(7),['mono-carreras',t('Vuelta rápida'),{set:{outfit:'trajes/carreras-h',wear:['#d93434','#d93434','#fffdf7']}}],['mono-relampago',t('Piloto relámpago'),{set:{outfit:'trajes/carreras-m',wear:['#1f7f86','#1f7f86','#fff3c9']}}]],
      [at(20),['boxeo-kilovatio',t('Campeón Kilovatio'),{set:{outfit:'trajes/boxeo-h',wear:['#26376b','#fffdf7','#d93434']}}],['boxeo-megavatia',t('Campeona Megavatia'),{set:{outfit:'trajes/boxeo-m',wear:['#f4eefc','#2c2540','#7b4fd0']}}]],
      [at(36),['armadura-sol',t('Armadura del alba'),{set:{outfit:'trajes/armadura-h',wear:['#c3ccd8','#2a3350','#c3ccd8']}}],['armadura-rosa',t('Armadura de rosas'),{set:{outfit:'trajes/armadura-m',wear:['#eab6a6','#4a2233','#eab6a6']}}]],
      [150,['chef',t('Alta cocina'),{capped:true,set:{outfit:'trajes/cocina-h',wear:['#fffdf7','#2b2f3a','#2b2f3a']}}],['repostera',t('Repostera de guardia'),{capped:true,set:{outfit:'trajes/cocina-m',wear:['#fff6ee','#8fd8cf','#ff8fb0']}}]],
      [200,['enfermero',t('Enfermero de planta'),{set:{outfit:'trajes/enfermeria-h',wear:['#2f9c95','#2f9c95','#fffdf7']}}],['enfermera',t('Enfermera de urgencias'),{set:{outfit:'trajes/enfermeria-m',wear:['#6fa8e8','#6fa8e8','#ff9dbd']}}]],
      [250,['dia-charcos',t('Que llueva, que llueva'),{capped:true,set:{outfit:'trajes/lluvia-h',wear:['#ffc93c','#3a4a66','#2f7dc2']}}],['rana-charco',t('Rana de charco'),{capped:true,set:{outfit:'trajes/lluvia-m',wear:['#6cc46a','#3a4a66','#ffc93c']}}]],
      [300,['judogi-negro',t('Cinturón negro'),{set:{outfit:'trajes/judogi-h',wear:['#fffdf7','#fffdf7','#f2bd8c']}}],['judogi-amarillo',t('Reina del tatami'),{set:{outfit:'trajes/judogi-m',wear:['#3a6fd0','#3a6fd0','#f2bd8c']}}]],
      [350,['lab-probetas',t('Profesor Probeta'),{set:{outfit:'trajes/laboratorio-h',wear:['#f7f8f6','#4a5568','#e0463c']}}],['lab-matraz',t('Doctora Matraz'),{set:{outfit:'trajes/laboratorio-m',wear:['#f7f8f6','#2f3650','#ffc93c']}}]],
      [400,['esmoquin',t('Esmoquin de medianoche'),{set:{outfit:'trajes/esmoquin-h',wear:['#232a45','#232a45','#14171d']}}],['gala-marfil',t('Gala de marfil'),{set:{outfit:'trajes/esmoquin-m',wear:['#fbf3e2','#23262f','#d9a441']}}]],
      [450,['apicultor',t('Señor de las colmenas'),{capped:true,set:{outfit:'trajes/apicultura-h',wear:['#f3ecd6','#f3ecd6','#8a5a33']}}],['apicultora',t('Abeja reina'),{capped:true,set:{outfit:'trajes/apicultura-m',wear:['#ffd766','#ffd766','#7b4fd0']}}]],
      [500,['bombero',t('Parque de bomberos'),{capped:true,set:{outfit:'trajes/bomberos-h',wear:['#2c3550','#2c3550','#2b2622']}}],['bombera',t('Bombera al rescate'),{capped:true,set:{outfit:'trajes/bomberos-m',wear:['#cf9b4e','#cf9b4e','#3a2c22']}}]],
      [600,['zorro-mullido',t('Zorro mullido'),{capped:true,set:{outfit:'trajes/zorro',wear:['#f0843a','#f0843a','#34313d']}}],['ajolote-mullido',t('Ajolote mullido'),{capped:true,set:{outfit:'trajes/ajolote',wear:['#ffb3c8','#ffb3c8','#ff8fae']}}]],
      [700,['paseo-espacial',t('Paseo espacial'),{capped:true,set:{outfit:'trajes/espacio-h',wear:['#f4f5f2','#f4f5f2','#5d6878']}}],['comandante-luna',t('Comandante Luna'),{capped:true,set:{outfit:'trajes/espacio-m',wear:['#e9e2fb','#e9e2fb','#4a4570']}}]],
      [800,['don-caudales',t('Don Caudales'),{set:{outfit:'trajes/magnate-h',wear:['#1f6b52','#5b2350','#7a4a2b']}}],['dona-dividendos',t('Doña Dividendos'),{set:{outfit:'trajes/magnate-m',wear:['#c4276a','#262338','#e9b949']}}]],
      [900,['buzo-hondo',t('Buzo de aguas hondas'),{capped:true,set:{outfit:'trajes/buzo-h',wear:['#cda76a','#cda76a','#7a4a2b']}}],['buceadora',t('Dama del arrecife'),{capped:true,set:{outfit:'trajes/buzo-m',wear:['#2f8f95','#2f8f95','#ff7a6b']}}]],
      [1200,['gira-mundial',t('Estrella de estadio'),{set:{outfit:'trajes/concierto-h',wear:['#d9c8f0','#1d1b2b','#ff3fa4']}}],['diva-neon',t('Diva de neón'),{set:{outfit:'trajes/concierto-m',wear:['#2a1f52','#2a1f52','#ff4fa8']}}]],
      [1500,['levita-bobinas',t('Levita de bobinas'),{set:{outfit:'trajes/levita-h',wear:['#1f3f63','#1f3f63','#2b2430']}}],['dama-relampago',t('Dama del relámpago'),{set:{outfit:'trajes/levita-m',wear:['#5a2b78','#5a2b78','#2b2430']}}]],
      [2000,['jaula-faraday',t('Jaula de Faraday'),{capped:true,set:{outfit:'trajes/jaula-h',wear:['#d98a55','#1c2440','#d98a55']}}],['jaula-aurora',t('Jaula de la aurora'),{capped:true,set:{outfit:'trajes/jaula-m',wear:['#e3a08c','#33204f','#e3a08c']}}]],
      [pase('t2',2000,{soloPlus:true}),['pregonero',t('Pregonero de la feria'),{capped:true,set:{outfit:'trajes/pregonero',wear:['#e5383b','#16213f','#16213f']}}],['pregonera',t('Pregonera de la feria'),{capped:true,set:{outfit:'trajes/pregonera',wear:['#e5383b','#fff3d9','#22b8a8']}}]],
    ],
    // ==== fin: trajes ====
    // ==== inicio: skins ====
    // Personajes enteros, para los dos cuerpos. tones = silueta de reserva (cabeza, cuerpo, piernas y pies). [precio, id, nombre, {set}]
    costume:[
      [at(14),'calcetin',t('Calcetín Suelto'),{set:{costume:'skins/calcetin',tones:['#f3e6c8','#5b4bb0','#5b4bb0','#f08a3c']}}],
      [at(24),'nimbo',t('Nimbo'),{set:{costume:'skins/nimbo',tones:['#dfeaf7','#ffcf3d','#8fa7c8','#3565b8']}}],
      [at(40),'bobino',t('Bobino'),{set:{costume:'skins/bobino',tones:['#d9804a','#d9804a','#2c3440','#2a6f77']}}],
      [at(60),'hojarasco',t('Hojarasco'),{set:{costume:'skins/hojarasco',tones:['#7f8742','#ecd3a0','#7f8742','#7f8742']}}],
      [700,'migas',t('Migas'),{set:{costume:'skins/migas',tones:['#f6d79c','#a9622c','#f6d79c','#c9324a']}}],
      [700,'pinchin',t('Pinchín'),{set:{costume:'skins/pinchin',tones:['#4fa36a','#cf6f43','#4fa36a','#cf6f43']}}],
      [900,'remiendo',t('Remiendo'),{set:{costume:'skins/remiendo',tones:['#e9e4f7','#e9e4f7','#e9e4f7','#e5533d']}}],
      [900,'remanso',t('Don Remanso'),{set:{costume:'skins/remanso',tones:['#a9754a','#2fa79b','#a9754a','#f7f3e8']}}],
      [1000,'malapila',t('Mala Pila'),{set:{costume:'skins/malapila',tones:['#3a2f63','#3a2f63','#201b36','#c8e63c']}}],
      [1000,'derretina',t('Derretina'),{set:{costume:'skins/derretina',tones:['#f79ab8','#e8a955','#f79ab8','#6b3a26']}}],
      [1200,'branquio',t('Branquio'),{set:{costume:'skins/branquio',tones:['#7a467c','#1f8f86','#7a467c','#7a467c']}}],
      [1200,'ulula',t('Doctora Ulula'),{set:{costume:'skins/ulula',tones:['#8a5a3c','#f7f8fb','#2d5fae','#f2a02c']}}],
      [1400,'filamento',t('Filamento'),{set:{costume:'skins/filamento',tones:['#ffe88c','#26334f','#26334f','#d9a42c']}}],
      [1400,'musgon',t('Musgón'),{set:{costume:'skins/musgon',tones:['#6fae4a','#8d95a0','#8d95a0','#8d95a0']}}],
      [1600,'tintero',t('Don Tintero'),{set:{costume:'skins/tintero',tones:['#a8324e','#26304f','#a8324e','#a8324e']}}],
      [1600,'burbujo',t('Burbujo'),{set:{costume:'skins/burbujo',tones:['#7a56dd','#5b3fb0','#2a2350','#ff5d8f']}}],
      [1800,'doncucu',t('Don Cucú'),{set:{costume:'skins/doncucu',tones:['#8b4f2b','#2f7a55','#4e2a17','#8b4f2b']}}],
      [2000,'medusela',t('Medusela'),{set:{costume:'skins/medusela',tones:['#8f7bea','#4b3fa6','#1d2a63','#c9b8f5']}}],
      [2400,'bigotes',t('Capitana Bigotes'),{set:{costume:'skins/bigotes',tones:['#59617a','#f3f5fa','#f3f5fa','#27335a']}}],
      [3000,'geodora',t('Geodora'),{set:{costume:'skins/geodora',tones:['#8f5be8','#4a5578','#4a5578','#4a5578']}}],
    ],
    // ==== fin: skins ====
    // ==== inicio: zapatillas ====
    // [precio, [id, nombre, {set}], [id, nombre, {set}]]
    shoes:[
      [basic(60),['alpargatas',t('Alpargatas de pueblo'),{set:{shoes:'zapatillas/alpargata',shoesColor:'marino',shoesTrim:'blanco'}}],['alpargatas-lazo',t('Alpargatas de lazo'),{set:{shoes:'zapatillas/alpargata-lazo',shoesColor:'rojo',shoesTrim:'crema'}}]],
      [basic(50),['chanclas-pisci',t('Chanclas de piscina'),{set:{shoes:'zapatillas/chancla',shoesColor:'azul',shoesTrim:'blanco'}}],['chanclas-flor',t('Chanclas de flor'),{set:{shoes:'zapatillas/chancla-flor',shoesColor:'coral',shoesTrim:'blanco'}}]],
      [80,['zuecos',t('Zuecos de madera'),{set:{shoes:'zapatillas/zueco',shoesColor:'trigo',shoesTrim:'azul'}}],['zuecos-flor',t('Zuecos floreados'),{set:{shoes:'zapatillas/zueco-flor',shoesColor:'menta',shoesTrim:'rosa'}}]],
      [100,['sandalia-calcetin',t('Sandalia y calcetín'),{set:{shoes:'zapatillas/sandalia-calcetin',shoesColor:'marron',shoesTrim:'rojo'}}],['sandalia-volante',t('Sandalias con volante'),{set:{shoes:'zapatillas/sandalia-volante',shoesColor:'morado',shoesTrim:'lila'}}]],
      [120,['botas-charco',t('Botas de charco'),{set:{shoes:'zapatillas/charco',shoesColor:'amarillo',shoesTrim:'marino'}}],['botas-topitos',t('Botas de topitos'),{set:{shoes:'zapatillas/charco-lunares',shoesColor:'menta',shoesTrim:'coral'}}]],
      [150,['mocasines',t('Mocasines con borlas'),{set:{shoes:'zapatillas/mocasin',shoesColor:'burdeos',shoesTrim:'trigo'}}],['bailarinas',t('Bailarinas con lazo'),{set:{shoes:'zapatillas/bailarina',shoesColor:'rosa',shoesTrim:'burdeos'}}]],
      [180,['pantuflas-grunonas',t('Pantuflas gruñonas'),{set:{shoes:'zapatillas/pantufla-grunona',shoesColor:'morado',shoesTrim:'amarillo'}}],['pantuflas-orejonas',t('Pantuflas orejonas'),{set:{shoes:'zapatillas/pantufla-orejona',shoesColor:'lila',shoesTrim:'rosa'}}]],
      [at(4),['garras-mullidas',t('Garras mullidas'),{set:{shoes:'zapatillas/garras',shoesColor:'verde',shoesTrim:'amarillo'}}],['patitas-gato',t('Patitas de gato'),{set:{shoes:'zapatillas/patitas-gato',shoesColor:'gris',shoesTrim:'marino'}}]],
      [200,['botas-montana',t('Botas de montaña'),{set:{shoes:'zapatillas/montana',shoesColor:'oliva',shoesTrim:'rojo'}}],['botas-nieve',t('Botas de nieve'),{set:{shoes:'zapatillas/nieve',shoesColor:'azul',shoesTrim:'blanco'}}]],
      [250,['zapatones-payaso',t('Zapatones de payaso'),{set:{shoes:'zapatillas/payaso',shoesColor:'azul',shoesTrim:'coral'}}],['claque',t('Charol de claqué'),{set:{shoes:'zapatillas/claque',shoesColor:'negro',shoesTrim:'rojo'}}]],
      [280,['camperas',t('Camperas de rodeo'),{set:{shoes:'zapatillas/campera',shoesColor:'marron',shoesTrim:'trigo'}}],['camperas-flecos',t('Camperas con flecos'),{set:{shoes:'zapatillas/campera-flecos',shoesColor:'coral',shoesTrim:'crema'}}]],
      [320,['aletas-buzo',t('Aletas de buzo'),{set:{shoes:'zapatillas/aletas',shoesColor:'amarillo',shoesTrim:'negro'}}],['aletas-sirena',t('Aletas de sirena'),{set:{shoes:'zapatillas/aletas-sirena',shoesColor:'verde',shoesTrim:'menta'}}]],
      [380,['patines-pista',t('Patines de pista'),{set:{shoes:'zapatillas/patin-pista',shoesColor:'rojo',shoesTrim:'amarillo'}}],['patines-disco',t('Patines de estrella'),{set:{shoes:'zapatillas/patin-disco',shoesColor:'lila',shoesTrim:'coral'}}]],
      [450,['patines-linea',t('Patines en línea'),{set:{shoes:'zapatillas/patin-linea',shoesColor:'gris',shoesTrim:'verde'}}],['patines-hielo',t('Patines de hielo'),{set:{shoes:'zapatillas/patin-hielo',shoesColor:'blanco',shoesTrim:'azul'}}]],
      [at(16),['suelas-neon',t('Suelas de neón'),{set:{shoes:'zapatillas/neon',shoesColor:'blanco',shoesTrim:'morado'}}],['plataformas-disco',t('Plataformas de espejos'),{set:{shoes:'zapatillas/disco',shoesColor:'morado',shoesTrim:'rosa'}}]],
      [550,['botas-muelle',t('Botas de muelle'),{set:{shoes:'zapatillas/muelles',shoesColor:'verde',shoesTrim:'amarillo'}}],['botines-muelle',t('Botines saltarines'),{set:{shoes:'zapatillas/muelles',shoesColor:'rosa',shoesTrim:'morado'}}]],
      [700,['botas-lunares',t('Botas lunares'),{set:{shoes:'zapatillas/lunar',shoesColor:'blanco',shoesTrim:'coral'}}],['botines-iman',t('Botines de imán'),{set:{shoes:'zapatillas/iman',shoesColor:'crema',shoesTrim:'rojo'}}]],
      [900,['botas-bobina',t('Botas de bobina'),{set:{shoes:'zapatillas/bobina',shoesColor:'marino',shoesTrim:'amarillo'}}],['botas-constelacion',t('Botas de constelación'),{set:{shoes:'zapatillas/constelacion',shoesColor:'marino',shoesTrim:'lila'}}]],
      [at(32),['botas-cohete',t('Botas cohete'),{set:{shoes:'zapatillas/cohete',shoesColor:'blanco',shoesTrim:'rojo'}}],['botas-aladas',t('Botas aladas'),{set:{shoes:'zapatillas/alas',shoesColor:'menta',shoesTrim:'azul'}}]],
      [1500,['botas-volcan',t('Corazón de volcán'),{set:{shoes:'zapatillas/volcan',shoesColor:'negro',shoesTrim:'coral'}}],['tacones-aurora',t('Tacones de aurora'),{set:{shoes:'zapatillas/aurora',shoesColor:'lila',shoesTrim:'azul'}}]],
    ],
    // ==== fin: zapatillas ====
    // ==== inicio: peinados ====
    // [precio, [id, nombre, {set}], [id, nombre, {set}]]
    hair:[
      [basic(60),['raya-lado',t('Raya de domingo'),{set:{hair:'peinados/raya-lado'}}],['monos-bajos',t('Ensaimadas bajas'),{set:{hair:'peinados/monos-bajos'}}]],
      [basic(60),['tazon',t('Corte a tazón'),{set:{hair:'peinados/tazon'}}],['coleta-lado',t('Coleta de lado'),{set:{hair:'peinados/coleta-lado'}}]],
      [basic(50),['recien-levantado',t('Recién levantado'),{set:{hair:'peinados/recien-levantado'}}],['horquillas',t('Tres horquillas'),{set:{hair:'peinados/horquillas'}}]],
      [basic(80),['patillas',t('Patillas de gala'),{set:{hair:'peinados/patillas'}}],['ondas-hombro',t('Ondas al hombro'),{set:{hair:'peinados/ondas-hombro'}}]],
      [basic(80),['ola-lado',t('Ola de lado'),{set:{hair:'peinados/ola-lado'}}],['flequillo-abierto',t('Flequillo abierto'),{set:{hair:'peinados/flequillo-abierto'}}]],
      [basic(50),['coronilla',t('Coronilla al aire'),{set:{hair:'peinados/coronilla'}}],['pixie-alborotado',t('Pixie alborotado'),{set:{hair:'peinados/pixie-alborotado'}}]],
      [at(9),['rizos-degradado',t('Rizos con degradado'),{set:{hair:'peinados/rizos-degradado'}}],['coleta-burbuja',t('Coleta burbuja'),{set:{hair:'peinados/coleta-burbuja'}}]],
      [at(28),['electrizado',t('Pelo electrizado'),{set:{hair:'peinados/electrizado'}}],['electrizada',t('Melena electrizada'),{set:{hair:'peinados/electrizada'}}]],
      [80,['surfista',t('Melena surfista'),{set:{hair:'peinados/surfista'}}],['corte-lobo',t('Corte lobo'),{set:{hair:'peinados/corte-lobo'}}]],
      [80,['trenzas-pegadas',t('Trenzas en surcos'),{set:{hair:'peinados/trenzas-pegadas'}}],['pina-rizos',t('Piña de rizos'),{set:{hair:'peinados/pina-rizos'}}]],
      [100,['coleta-guerrero',t('Coleta de guerrero'),{set:{hair:'peinados/coleta-guerrero'}}],['mono-palillos',t('Moño con pasadores'),{set:{hair:'peinados/mono-palillos'}}]],
      [120,['afro-cinta',t('Afro con cinta'),{set:{hair:'peinados/afro-cinta'}}],['recogido-pinza',t('Recogido con pinza'),{set:{hair:'peinados/recogido-pinza'}}]],
      [140,['rastas-recogidas',t('Rastas recogidas'),{set:{hair:'peinados/rastas-recogidas'}}],['pompones-afro',t('Pompones afro'),{set:{hair:'peinados/pompones-afro'}}]],
      [160,['nudos',t('Nudos bantú'),{set:{hair:'peinados/nudos'}}],['nudos-oro',t('Nudos con aros de oro'),{set:{hair:'peinados/nudos-oro'}}]],
      [180,['medio-rapado',t('Medio rapado'),{set:{hair:'peinados/medio-rapado'}}],['bob-asimetrico',t('Bob a dos alturas'),{set:{hair:'peinados/bob-asimetrico'}}]],
      [200,['tupe-rulo',t('Tupé enrollado'),{set:{hair:'peinados/tupe-rulo'}}],['ondas-agua',t('Ondas al agua'),{set:{hair:'peinados/ondas-agua'}}]],
      [240,['panuelo-atado',t('Pañuelo marinero'),{set:{hair:'peinados/panuelo-atado'}}],['panuelo-lunares',t('Pañuelo de lunares'),{set:{hair:'peinados/panuelo-lunares'}}]],
      [280,['espiga-raiz',t('Espiga de raíz'),{set:{hair:'peinados/espiga-raiz'}}],['trenza-corona',t('Corona de flores'),{set:{hair:'peinados/trenza-corona'}}]],
      [320,['rulos',t('Rulos de sábado'),{set:{hair:'peinados/rulos'}}],['rulos-rosas',t('Rulos de peluquería'),{set:{hair:'peinados/rulos-rosas'}}]],
      [380,['palmera-rastas',t('Palmera de rastas'),{set:{hair:'peinados/palmera-rastas'}}],['espiga-cintas',t('Espiga con cintas'),{set:{hair:'peinados/espiga-cintas'}}]],
    ],
    // ==== fin: peinados ====
    // ==== inicio: tintes ====
    // color = el tono base (cejas, silueta de reserva y tintes lisos); set.hairTint = el dibujo, si no es liso. [precio, id, nombre, {color}]
    hairColor:[
      [basic(50),'castano-claro',t('Castaño claro'),{color:'#a06f45'}],
      [basic(50),'rubio-ceniza',t('Rubio ceniza'),{color:'#cdb68a'}],
      [basic(50),'caoba',t('Caoba'),{color:'#6f2a26'}],
      [basic(50),'cobrizo',t('Cobrizo'),{color:'#a94e22'}],
      [basic(60),'negro-azulado',t('Negro azulado'),{color:'#1c2b4d'}],
      [basic(60),'sal-pimienta',t('Sal y pimienta'),{color:'#6e6e74',set:{hairTint:'tintes/sal-pimienta'}}],
      [at(12),'mechas-sol',t('Mechas de sol'),{color:'#8a5a33',set:{hairTint:'tintes/mechas-sol'}}],
      [at(45),'nebulosa',t('Nebulosa'),{color:'#4a2a9c',set:{hairTint:'tintes/nebulosa'}}],
      [60,'cereza',t('Cereza'),{color:'#b3123a'}],
      [60,'menta',t('Helado de menta'),{color:'#a5ecd0'}],
      [60,'lavanda',t('Lavanda'),{color:'#cdbbf5'}],
      [80,'limon-electrico',t('Limón eléctrico'),{color:'#dcf032'}],
      [80,'mango-mora',t('Mango y mora'),{color:'#8a3f86',set:{hairTint:'tintes/mango-mora'}}],
      [80,'raices-frambuesa',t('Raíces de frambuesa'),{color:'#8f2f5c',set:{hairTint:'tintes/raices-frambuesa'}}],
      [100,'atardecer',t('Atardecer'),{color:'#d9486f',set:{hairTint:'tintes/atardecer'}}],
      [120,'arcoiris-nube',t('Arcoíris de nube'),{color:'#c9a4e8',set:{hairTint:'tintes/arcoiris-nube'}}],
      [150,'volcan',t('Volcán despierto'),{color:'#7a2415',set:{hairTint:'tintes/volcan'}}],
      [180,'nacar',t('Nácar'),{color:'#e6dcea',set:{hairTint:'tintes/nacar'}}],
      [220,'aurora',t('Aurora boreal'),{color:'#1f7f86',set:{hairTint:'tintes/aurora'}}],
      [300,'oro-liquido',t('Oro líquido'),{color:'#d99a1c',set:{hairTint:'tintes/oro-liquido'}}],
    ],
    // ==== fin: tintes ====
    // ==== inicio: gafas ====
    // [precio, [id, nombre, {extras}], [id, nombre, {extras}]]
    glasses:[
      [basic(60),['cine',t('Cine en 3D'),{extras:['gafas/cine']}],['palomitas',t('Butaca y palomitas'),{extras:['gafas/palomitas']}]],
      [basic(60),['cuadradas',t('Cuadradotas'),{extras:['gafas/cuadradas']}],['panal',t('Panal'),{extras:['gafas/panal']}]],
      [basic(60),['ocho-bits',t('Ocho bits'),{extras:['gafas/ocho-bits']}],['arcade',t('Reina de los recreativos'),{extras:['gafas/arcade']}]],
      [at(6),['relampago',t('Relámpago doble'),{extras:['gafas/relampago']}],['estrellas',t('Dos estrellas'),{extras:['gafas/estrellas']}]],
      [at(22),['biplano',t('Piloto de biplano'),{extras:['gafas/biplano']}],['helice',t('Aviadora de hélice'),{extras:['gafas/helice']}]],
      [at(38),['bobina',t('Bobina de Faraday'),{extras:['gafas/bobina']}],['induccion',t('Inducción'),{extras:['gafas/induccion']}]],
      [60,['media-luna',t('Media luna'),{extras:['gafas/media-luna']}],['biblioteca',t('Cadenita de biblioteca'),{extras:['gafas/biblioteca']}]],
      [60,['siesta',t('Antifaz de siesta'),{extras:['gafas/siesta']}],['cinco-minutos',t('Cinco minutos más'),{extras:['gafas/cinco-minutos']}]],
      [80,['largos',t('Cien largos'),{extras:['gafas/largos']}],['escamas',t('Escamas de sirena'),{extras:['gafas/escamas']}]],
      [100,['corsario',t('Parche de corsario'),{extras:['gafas/corsario']}],['parche-corazon',t('Parche de corazón'),{extras:['gafas/parche-corazon']}]],
      [120,['chaparron',t('Chaparrón'),{extras:['gafas/chaparron']}],['margaritas',t('Margaritas'),{extras:['gafas/margaritas']}]],
      [140,['arrecife',t('Gafas y tubo'),{extras:['gafas/arrecife']}],['coral',t('Buceadora de coral'),{extras:['gafas/coral']}]],
      [160,['polvo',t('Cumbre nevada'),{extras:['gafas/polvo']}],['alpina',t('Atardecer alpino'),{extras:['gafas/alpina']}]],
      [180,['soldador',t('Chispa de soldador'),{extras:['gafas/soldador']}],['soplete',t('Maestra del soplete'),{extras:['gafas/soplete']}]],
      [220,['parabrisas',t('Limpiaparabrisas'),{extras:['gafas/parabrisas']}],['dia-de-lluvia',t('Ni una gota'),{extras:['gafas/dia-de-lluvia']}]],
      [260,['ojos-de-muelle',t('Ojos de muelle'),{extras:['gafas/ojos-de-muelle']}],['ojos-saltones',t('Ojos saltones'),{extras:['gafas/ojos-saltones']}]],
      [320,['carnaval',t('Antifaz de arlequín'),{extras:['gafas/carnaval']}],['relojera',t('Lupa de relojera'),{extras:['gafas/relojera']}]],
      [400,['inventor',t('Anteojos de inventor'),{extras:['gafas/inventor']}],['plumas',t('Antifaz de plumas'),{extras:['gafas/plumas']}]],
      [550,['grafica',t('Gráfica en vivo'),{extras:['gafas/grafica']}],['constelacion',t('Constelación'),{extras:['gafas/constelacion']}]],
      [800,['glaciar',t('Glaciar'),{extras:['gafas/glaciar']}],['aurora',t('Alas de aurora'),{extras:['gafas/aurora']}]],
      [pase('t2',550),['doble-diana',t('Doble diana'),{extras:['gafas/doble-diana']}],['doble-noria',t('Doble noria'),{extras:['gafas/doble-noria']}]],
    ],
    // ==== fin: gafas ====
    // ==== inicio: cuello ====
    // [precio, [id, nombre, {extras}], [id, nombre, {extras}]]
    neck:[
      [basic(50),['vaquero',t('Pañuelo de vaquero'),{extras:['cuello/vaquero']}],['nudo-lado',t('Pañuelo de nudo al lado'),{extras:['cuello/nudo-lado']}]],
      [basic(60),['pajarita-lunares',t('Pajarita de lunares'),{extras:['cuello/pajarita-lunares']}],['lazote',t('Lazo de bibliotecaria'),{extras:['cuello/lazote']}]],
      [basic(60),['cuentas-gordas',t('Cuentas gordas'),{extras:['cuello/cuentas-gordas']}],['conchas',t('Conchas de la orilla'),{extras:['cuello/conchas']}]],
      [60,['silbato',t('Silbato de recreo'),{extras:['cuello/silbato']}],['metro',t('Metro de modista'),{extras:['cuello/metro']}]],
      [60,['toalla',t('Toalla de entreno'),{extras:['cuello/toalla']}],['toalla-playa',t('Toalla de playa'),{extras:['cuello/toalla-playa']}]],
      [80,['abuela',t('Bufanda de la abuela'),{extras:['cuello/abuela']}],['ochos',t('Cuello de ochos'),{extras:['cuello/ochos']}]],
      [100,['prensa',t('Pase de prensa'),{extras:['cuello/prensa']}],['margaritas',t('Collar de margaritas'),{extras:['cuello/margaritas']}]],
      [120,['corbata-viernes',t('Corbata de viernes'),{extras:['cuello/corbata-viernes']}],['cuello-corbatin',t('Cuello con corbatita'),{extras:['cuello/cuello-corbatin']}]],
      [140,['cencerro',t('Cencerro de montaña'),{extras:['cuello/cencerro']}],['cascabel',t('Cascabel gigante'),{extras:['cuello/cascabel']}]],
      [160,['cascos-cuello',t('Cascos de descanso'),{extras:['cuello/cascos-cuello']}],['reloj-bolsillo',t('Reloj de bolsillo'),{extras:['cuello/reloj-bolsillo']}]],
      [180,['serpiente-peluche',t('Serpiente de peluche'),{extras:['cuello/serpiente-peluche']}],['boa-plumas',t('Boa de plumas'),{extras:['cuello/boa-plumas']}]],
      [at(11),['medalla-oro',t('Medalla de campeón'),{extras:['cuello/medalla-oro']}],['escarapela',t('Escarapela de campeona'),{extras:['cuello/escarapela']}]],
      [220,['cadena-ancla',t('Cadena de marinero'),{extras:['cuello/cadena-ancla']}],['candado-corazon',t('Candado de corazón'),{extras:['cuello/candado-corazon']}]],
      [260,['dientes-dino',t('Dientes de dinosaurio'),{extras:['cuello/dientes-dino']}],['gorguera',t('Cuello isabelino'),{extras:['cuello/gorguera']}]],
      [at(26),['verbena',t('Bombillas de verbena'),{extras:['cuello/verbena']}],['farolillos',t('Farolillos de papel'),{extras:['cuello/farolillos']}]],
      [320,['chorrera',t('Chorrera de duque'),{extras:['cuello/chorrera']}],['prismaticos',t('Prismáticos de safari'),{extras:['cuello/prismaticos']}]],
      [400,['camara-turista',t('Cámara de turista'),{extras:['cuello/camara-turista']}],['capelina',t('Capelina de invierno'),{extras:['cuello/capelina']}]],
      [550,['iman',t('Imán con limaduras'),{extras:['cuello/iman']}],['anillo-induccion',t('Anillo de inducción'),{extras:['cuello/anillo-induccion']}]],
      [at(43),['laurel-oro',t('Laurel de oro'),{extras:['cuello/laurel-oro']}],['sistema-solar',t('Sistema solar'),{extras:['cuello/sistema-solar']}]],
      [800,['pectoral',t('Pectoral del desierto'),{extras:['cuello/pectoral']}],['zafiros',t('Cascada de zafiros'),{extras:['cuello/zafiros']}]],
    ],
    // ==== fin: cuello ====
    // ==== inicio: extras ====
    // zoom = encuadre de la carta si no vale el de cabeza y hombros. [precio, [id, nombre, {extras}], [id, nombre, {extras}]]
    extra:[
      [basic(50),['tirita-rayo',t('Tirita con chispa'),{extras:['extras/tirita-rayo'],zoom:'ear'}],['tirita-corazon',t('Tirita de mimos'),{extras:['extras/tirita-corazon'],zoom:'face'}]],
      [basic(60),['munequera',t('Muñequeras de felpa'),{extras:['extras/munequera'],zoom:'hand'}],['cuentas',t('Pulseras de verano'),{extras:['extras/cuentas'],zoom:'hand'}]],
      [basic(50),['lapiz',t('Lápiz en la oreja'),{extras:['extras/lapiz'],zoom:'ear'}],['margarita',t('Margarita en la oreja'),{extras:['extras/margarita'],zoom:'ear'}]],
      [60,['limon',t('Pendientes de limón'),{extras:['extras/limon'],zoom:'ear'}],['cereza',t('Pendientes de cereza'),{extras:['extras/cereza'],zoom:'ear'}]],
      [80,['cinto-herramientas',t('Cinturón manitas'),{extras:['extras/cinto-herramientas'],zoom:'torso'}],['rinonera-luna',t('Riñonera de luna'),{extras:['extras/rinonera-luna'],zoom:'torso'}]],
      [100,['tirantes-sastre',t('Tirantes de sastre'),{extras:['extras/tirantes-sastre'],zoom:'torso'}],['tirantes-arcoiris',t('Tirantes arcoíris'),{extras:['extras/tirantes-arcoiris'],zoom:'torso'}]],
      [120,['reloj-buzo',t('Reloj de buzo'),{extras:['extras/reloj-buzo'],zoom:'hand'}],['reloj-girasol',t('Reloj girasol'),{extras:['extras/reloj-girasol'],zoom:'hand'}]],
      [150,['guantes-boxeo',t('Guantes de boxeo'),{extras:['extras/guantes-boxeo'],zoom:'hand'}],['manoplas-nieve',t('Manoplas de nieve'),{extras:['extras/manoplas-nieve'],zoom:'hand'}]],
      [180,['globo-estrella',t('Globo estrella'),{extras:['extras/globo-estrella'],zoom:'stage'}],['globo-corazon',t('Globo corazón'),{extras:['extras/globo-corazon'],zoom:'stage'}]],
      [220,['monopatin',t('Monopatín a la espalda'),{extras:['extras/monopatin'],zoom:'back'}],['tabla-surf',t('Tabla de surf coral'),{extras:['extras/tabla-surf'],zoom:'back'}]],
      [260,['mochila-cole',t('Mochila de recreo'),{extras:['extras/mochila-cole'],zoom:'back'}],['mochila-fresa',t('Mochila fresón'),{extras:['extras/mochila-fresa'],zoom:'back'}]],
      [320,['cola-dino',t('Cola de dinosaurio'),{extras:['extras/cola-dino'],zoom:'back'}],['cola-zorro',t('Cola de zorro'),{extras:['extras/cola-zorro'],zoom:'back'}]],
      [400,['guitarra',t('Guitarra viajera'),{extras:['extras/guitarra'],zoom:'back'}],['ukelele-pina',t('Ukelele piña'),{extras:['extras/ukelele-pina'],zoom:'back'}]],
      [500,['camaleon',t('Camaleón de guardia'),{extras:['extras/camaleon']}],['pulpito',t('Pulpito marinero'),{extras:['extras/pulpito']}]],
      [650,['nube-grunona',t('Nube gruñona'),{extras:['extras/nube-grunona']}],['nube-arcoiris',t('Nube con arcoíris'),{extras:['extras/nube-arcoiris']}]],
      [900,['capa-tormenta',t('Capa de tormenta'),{extras:['extras/capa-tormenta'],zoom:'back'}],['capa-estrellas',t('Capa de estrellas'),{extras:['extras/capa-estrellas'],zoom:'back'}]],
      [1400,['alas-relojeria',t('Alas de relojería'),{extras:['extras/alas-relojeria'],zoom:'back'}],['alas-cristal',t('Alas de cristal'),{extras:['extras/alas-cristal'],zoom:'back'}]],
      [at(13),['banda-campeon',t('Banda de campeón'),{extras:['extras/banda-campeon'],zoom:'torso'}],['banda-gala',t('Banda de gala'),{extras:['extras/banda-gala'],zoom:'torso'}]],
      [at(30),['dron',t('Dron de compañía'),{extras:['extras/dron']}],['planeta-bolsillo',t('Planeta de bolsillo'),{extras:['extras/planeta-bolsillo']}]],
      [at(50),['mochila-bobina',t('Mochila de la bobina'),{extras:['extras/mochila-bobina'],zoom:'back'}],['mochila-plasma',t('Mochila de plasma'),{extras:['extras/mochila-plasma'],zoom:'back'}]],
      [pase('t2',900,{soloPlus:true}),['tarro-caramelos',t('¿Cuántos caramelos hay?'),{extras:['extras/tarro-caramelos'],zoom:'back'}],['globo-cesta',t('Globo de la feria'),{extras:['extras/globo-cesta'],zoom:'stage'}]],
    ],
    // ==== fin: extras ====
    // ==== inicio: caras ====
    // [precio, [id, nombre, {set}], [id, nombre, {set}]]
    face:[
      [basic(60),['sonrison',t('Sonrisón'),{set:{face:'caras/sonrison'}}],['risa',t('Risa contagiosa'),{set:{face:'caras/risa'}}]],
      [basic(60),['boquiabierto',t('Boquiabierto'),{set:{face:'caras/boquiabierto'}}],['ojiplatica',t('Ojiplática'),{set:{face:'caras/ojiplatica'}}]],
      [basic(60),['siesta',t('Modo siesta'),{set:{face:'caras/siesta'}}],['cinco-minutos',t('Sueño profundo'),{set:{face:'caras/cinco-minutos'}}]],
      [basic(50),['mosqueado',t('Mosqueado'),{set:{face:'caras/mosqueado'}}],['enfurrunada',t('Enfurruñada'),{set:{face:'caras/enfurrunada'}}]],
      [basic(60),['guino',t('Guiño pillo'),{set:{face:'caras/guino'}}],['guino-pestanas',t('Guiño con pestañas'),{set:{face:'caras/guino-pestanas'}}]],
      [basic(50),['colorado',t('Colorado'),{set:{face:'caras/colorado'}}],['tierra-tragame',t('Qué corte'),{set:{face:'caras/tierra-tragame'}}]],
      [basic(50),['puchero',t('Puchero'),{set:{face:'caras/puchero'}}],['lagrimon',t('Lagrimón'),{set:{face:'caras/lagrimon'}}]],
      [at(21),['alto-voltaje',t('Alto voltaje'),{set:{face:'caras/alto-voltaje'}}],['chispa-dorada',t('Chispa dorada'),{set:{face:'caras/chispa-dorada'}}]],
      [at(35),['hueso-contento',t('Hueso contento'),{set:{face:'caras/hueso-contento'}}],['escamas-sirena',t('Sirena de gala'),{set:{face:'caras/escamas-sirena'}}]],
      [60,['lengua-fuera',t('Lengua fuera'),{set:{face:'caras/lengua-fuera'}}],['burlona',t('Burlona'),{set:{face:'caras/burlona'}}]],
      [80,['ceja-sospechosa',t('Ceja sospechosa'),{set:{face:'caras/ceja-sospechosa'}}],['no-cuela',t('Eso no cuela'),{set:{face:'caras/no-cuela'}}]],
      [100,['noche-examen',t('Noche de examen'),{set:{face:'caras/noche-examen'}}],['cara-de-lunes',t('Cara de lunes'),{set:{face:'caras/cara-de-lunes'}}]],
      [120,['bigote-feria',t('Bigote de feria'),{set:{face:'caras/bigote-feria'}}],['rabillo',t('Rabillo perfecto'),{set:{face:'caras/rabillo'}}]],
      [150,['bigoton',t('Bigotón de abuelo'),{set:{face:'caras/bigoton'}}],['labios-cereza',t('Labios cereza'),{set:{face:'caras/labios-cereza'}}]],
      [180,['brackets',t('Brackets nuevos'),{set:{face:'caras/brackets'}}],['brackets-arcoiris',t('Brackets arcoíris'),{set:{face:'caras/brackets-arcoiris'}}]],
      [220,['barba-lenador',t('Barba de leñador'),{set:{face:'caras/barba-lenador'}}],['un-ojo-de-cada',t('Un ojo de cada'),{set:{face:'caras/un-ojo-de-cada'}}]],
      [260,['enamorado',t('Flechado'),{set:{face:'caras/enamorado'}}],['corazonada',t('Corazonada'),{set:{face:'caras/corazonada'}}]],
      [320,['barba-trenzada',t('Barba trenzada'),{set:{face:'caras/barba-trenzada'},zoom:'bust'}],['purpurina',t('Lluvia de purpurina'),{set:{face:'caras/purpurina'}}]],
      [400,['lince-feria',t('Tigre de feria'),{set:{face:'caras/lince-feria'}}],['mariposa',t('Mariposa pintada'),{set:{face:'caras/mariposa'}}]],
      [550,['ojos-voltio',t('Mirada de voltio'),{set:{face:'caras/ojos-voltio'}}],['mirada-estelar',t('Mirada estelar'),{set:{face:'caras/mirada-estelar'}}]],
    ],
    // ==== fin: caras ====
    // ==== inicio: pieles ====
    // color = el tono base; set.skinTint = el dibujo, si no es lisa. [precio, id, nombre, {color}]
    skin:[
      [basic(100),'nata',t('Nata con frambuesa'),{color:'#ffe8db',set:{skinTint:'pieles/nata'}}],
      [basic(80),'melocoton',t('Melocotón'),{color:'#f3b9a2'}],
      [basic(80),'aceituna',t('Aceituna dorada'),{color:'#c0a06c'}],
      [basic(80),'jengibre',t('Jengibre'),{color:'#dba86f'}],
      [basic(80),'arcilla',t('Arcilla roja'),{color:'#a65d42'}],
      [basic(100),'cafe',t('Café solo'),{color:'#5a3628',set:{skinTint:'pieles/cafe'}}],
      [basic(80),'pecas',t('Pecas de sol'),{color:'#fbcdaa',set:{skinTint:'pieles/pecas'}}],
      [basic(80),'vitiligo',t('Vitíligo'),{color:'#7c4a2f',set:{skinTint:'pieles/vitiligo'}}],
      [basic(80),'lunares',t('Avellana con lunares'),{color:'#a56a45',set:{skinTint:'pieles/lunares'}}],
      [basic(80),'marca',t('Marca de nacimiento'),{color:'#edbd94',set:{skinTint:'pieles/marca'}}],
      [at(18),'cobre',t('Cobre con verdín'),{color:'#e08d58',set:{skinTint:'pieles/cobre'}}],
      [at(34),'lava',t('Lava dormida'),{color:'#74697a',set:{skinTint:'pieles/lava'}}],
      [at(55),'pompa',t('Pompa de jabón'),{color:'#e3d3f7',set:{skinTint:'pieles/pompa'}}],
      [120,'menta',t('Menta con pepitas'),{color:'#a4e5ce',set:{skinTint:'pieles/menta'}}],
      [150,'madera',t('Madera de pino'),{color:'#dca765',set:{skinTint:'pieles/madera'}}],
      [200,'cebra',t('Cebra de sorbete'),{color:'#ffd9cf',set:{skinTint:'pieles/cebra'}}],
      [250,'escamas',t('Escamas de lagarto'),{color:'#7fc065',set:{skinTint:'pieles/escamas'}}],
      [300,'marmol',t('Mármol con oro'),{color:'#f1efee',set:{skinTint:'pieles/marmol'}}],
      [400,'hielo',t('Hielo de glaciar'),{color:'#b4e3fa',set:{skinTint:'pieles/hielo'}}],
      [600,'galaxia',t('Galaxia'),{color:'#7d58d4',set:{skinTint:'pieles/galaxia'}}],
    ],
    // ==== fin: pieles ====
    // Gestos, para los dos cuerpos: lo que hace el avatar en cada celebración y en la rueda de emotes. [precio, id, nombre, {kind, icon, rest, label}]
    emote:[
      // ==== inicio: celebraciones ====
      [60,'nube-propia',t('Nube propia'),{kind:'decepcion',icon:'🌧️',rest:'sad'}],
      [80,'confeti',t('Cañón de confeti'),{kind:'celebracion',icon:'🎉',rest:'cheer',label:t('Confeti')}],
      [100,'yoyo',t('Yoyó sin mirar'),{kind:'neutro',icon:'🪀',rest:'meh',label:t('Yoyó')}],
      [120,'despertador',t('¿Ya es la hora?'),{kind:'neutro',icon:'⏰',rest:'meh',label:t('Despertador')}],
      [150,'bandera',t('Bandera blanca'),{kind:'decepcion',icon:'🏳️',rest:'sad',label:t('Me rindo')}],
      [180,'globo',t('Globo con prisa'),{kind:'celebracion',icon:'🎈',rest:'cheer',label:t('Globo')}],
      [220,'cafe',t('Sorbo de café'),{kind:'neutro',icon:'☕',rest:'meh',label:t('Café')}],
      [260,'helado',t('Helado al suelo'),{kind:'decepcion',icon:'🍦',rest:'sad',label:t('Helado')}],
      [320,'caja',t('No estoy'),{kind:'decepcion',icon:'📦',rest:''}],
      [400,'girasol',t('Girasol instantáneo'),{kind:'celebracion',icon:'🌻',rest:'cheer',label:t('Girasol')}],
      [500,'hielo',t('Me quedo helado'),{kind:'decepcion',icon:'🧊',rest:'sad',label:t('Hielo')}],
      [600,'hoyo',t('Tierra, trágame'),{kind:'decepcion',icon:'🕳️',rest:'sad',label:t('Al hoyo')}],
      [700,'martillo',t('Martillo de feria'),{kind:'celebracion',icon:'🔨',rest:'cheer',label:t('Mazazo')}],
      [900,'ola',t('En la cresta de la ola'),{kind:'celebracion',icon:'🌊',rest:'cheer',label:t('Ola')}],
      [1200,'alta-tension',t('Alta tensión'),{kind:'celebracion',icon:'⚡',rest:'cheer'}],
      [1500,'fuegos',t('Fuegos artificiales'),{kind:'celebracion',icon:'🎆',rest:'cheer',label:t('Fuegos')}],
      [2000,'gran-copa',t('La gran copa'),{kind:'celebracion',icon:'🏆',rest:'cheer'}],
      [at(17),'medalla',t('Medalla al cuello'),{kind:'celebracion',icon:'🥇',rest:'cheer',label:t('Medalla')}],
      [at(29),'campana',t('Toque de campana'),{kind:'celebracion',icon:'🔔',rest:'cheer',label:t('Campana')}],
      [at(42),'corona',t('Corona a medida'),{kind:'celebracion',icon:'👑',rest:'cheer',label:t('Corona')}],
      // ==== fin: celebraciones ====
      // ==== inicio: emotes ====
      [at(19),'reverencia',t('Reverencia con flores'),{kind:'celebracion',icon:'🙇',rest:'cheer',label:t('Reverencia')}],
      [at(33),'corazon',t('De corazón'),{kind:'celebracion',icon:'🥰',rest:'cheer'}],
      [at(48),'corriente',t('Corriente alterna'),{kind:'baile',icon:'🧑‍🔬',rest:'cheer',label:t('Corriente')}],
      [60,'aplauso',t('Aplauso'),{kind:'celebracion',icon:'👏',rest:'cheer'}],
      [80,'acercate',t('¡Ven aquí!'),{kind:'neutro',icon:'🙋',rest:''}],
      [100,'pasacalles',t('Pasacalles'),{kind:'baile',icon:'🥁',rest:'cheer'}],
      [120,'chiton',t('Chitón'),{kind:'neutro',icon:'🤫',rest:''}],
      [150,'gallina',t('Gallinero'),{kind:'baile',icon:'🐔',rest:'cheer'}],
      [180,'cabezada',t('Cabezada'),{kind:'decepcion',icon:'😴',rest:'meh'}],
      [220,'zombi',t('Zombi con ritmo'),{kind:'baile',icon:'🧟',rest:'cheer',label:t('Zombi')}],
      [260,'platano',t('Diga, diga'),{kind:'neutro',icon:'🍌',rest:''}],
      [320,'cangrejo',t('Paso del cangrejo'),{kind:'baile',icon:'🦀',rest:'cheer',label:t('Cangrejo')}],
      [400,'palomitas',t('Palomitas'),{kind:'neutro',icon:'🍿',rest:''}],
      [500,'hinchable',t('Hinchable al viento'),{kind:'baile',icon:'🤪',rest:'cheer',label:t('Hinchable')}],
      [600,'selfie',t('Foto de recuerdo'),{kind:'celebracion',icon:'🤳',rest:'cheer',label:t('Foto')}],
      [700,'cocos',t('Ritmo de coco'),{kind:'baile',icon:'🥥',rest:'cheer',label:t('Cocos')}],
      [900,'vals',t('Vals con la escoba'),{kind:'baile',icon:'🎼',rest:'cheer',label:t('Vals')}],
      [1200,'malabares',t('Malabares de frutería'),{kind:'celebracion',icon:'🤹',rest:'cheer',label:t('Malabares')}],
      [1500,'guitarra',t('Solo eléctrico'),{kind:'baile',icon:'🎸',rest:'cheer',label:t('Guitarra')}],
      [2000,'claque',t('Noche de estreno'),{kind:'baile',icon:'🎭',rest:'cheer',label:t('Claqué')}],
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
    basic(gesture('clavada',t('¡Clavada!'),60,'celebracion','🎯','cheer')),gesture('salto',t('Salto'),0,'celebracion','🙌','cheer'),
    basic(gesture('puno',t('Puño al cielo'),60,'celebracion','✊','cheer',t('¡Vamos!'))),basic(gesture('giro',t('Giro'),60,'celebracion','🌀','cheer')),
    basic(gesture('bailar',t('Baile'),60,'baile','💃','cheer',t('Bailar'))),earlier(gesture('robot',t('Robot'),250,'baile','🤖','cheer')),
    earlier(gesture('aspersor',t('Aspersor'),120,'baile','💦','cheer')),earlier(gesture('disco',t('Disco'),180,'baile','🕺','cheer')),
    earlier(gesture('twist',t('Twist'),150,'baile','🎶','cheer')),earlier(gesture('balanceo',t('Balanceo'),100,'baile','👐','cheer')),
    earlier(gesture('dab',t('Dab'),220,'baile','😎','cheer')),earlier(gesture('correr',t('Correr en el sitio'),80,'baile','🏃','cheer',t('Correr'))),
    basic(gesture('casi',t('Por poco'),50,'decepcion','😬')),gesture('encoger',t('Encoger los hombros'),0,'neutro','😕','meh',t('Me da igual')),
    basic(gesture('facepalm',t('Mano a la cara'),50,'decepcion','🤦','sad',t('Vaya fallo'))),basic(gesture('horror',t('Manos a la cabeza'),50,'decepcion','😱','sad',t('¡Qué horror!'))),
    basic(gesture('desmayo',t('Desmayo'),60,'decepcion','😵','ko')),basic(gesture('suspiro',t('Suspiro'),50,'decepcion','😮‍💨','sad')),
    basic(gesture('negar',t('Negar'),50,'decepcion','🙅','sad',t('No'))),gesture('saludo',t('Saludo'),0,'neutro','👋','',t('Saludar')),
    basic(gesture('saludo2',t('Saludo corto'),50,'neutro','✋')),basic(gesture('pensar',t('Pensar'),50,'neutro','🤔')),basic(gesture('hombros',t('Ni idea'),50,'neutro','🤷','meh'))
  ];
  // Camisetas de selección (decisión 0045): todos los países hispanohablantes y algunos europeos. El estampado '#código' pone
  // la bandera en el pecho y las siglas del país a la espalda (avatar3d.js). [código, nombre de la de hombre, nombre de la de mujer, color de la prenda, color de las siglas].
  const FLAGS=[
    ['es',t('Camiseta España'),t('Top España'),'rojo','amarillo'],['mx',t('Camiseta México'),t('Top México'),'verde','blanco'],['co',t('Camiseta Colombia'),t('Top Colombia'),'amarillo','azul'],['ar',t('Camiseta Argentina'),t('Top Argentina'),'blanco','azul'],
    ['pe',t('Camiseta Perú'),t('Top Perú'),'blanco','rojo'],['ve',t('Camiseta Venezuela'),t('Top Venezuela'),'burdeos','amarillo'],['cl',t('Camiseta Chile'),t('Top Chile'),'rojo','blanco'],['ec',t('Camiseta Ecuador'),t('Top Ecuador'),'amarillo','marino'],
    ['gt',t('Camiseta Guatemala'),t('Top Guatemala'),'azul','blanco'],['cu',t('Camiseta Cuba'),t('Top Cuba'),'marino','rojo'],['bo',t('Camiseta Bolivia'),t('Top Bolivia'),'verde','amarillo'],['do',t('Camiseta República Dominicana'),t('Top República Dominicana'),'marino','rojo'],
    ['hn',t('Camiseta Honduras'),t('Top Honduras'),'blanco','azul'],['py',t('Camiseta Paraguay'),t('Top Paraguay'),'rojo','blanco'],['sv',t('Camiseta El Salvador'),t('Top El Salvador'),'azul','blanco'],['ni',t('Camiseta Nicaragua'),t('Top Nicaragua'),'blanco','azul'],
    ['cr',t('Camiseta Costa Rica'),t('Top Costa Rica'),'rojo','blanco'],['pa',t('Camiseta Panamá'),t('Top Panamá'),'rojo','blanco'],['uy',t('Camiseta Uruguay'),t('Top Uruguay'),'azul','blanco'],['pr',t('Camiseta Puerto Rico'),t('Top Puerto Rico'),'blanco','rojo'],
    ['gq',t('Camiseta Guinea Ecuatorial'),t('Top Guinea Ecuatorial'),'verde','blanco'],
    ['fr',t('Camiseta Francia'),t('Top Francia'),'marino','blanco'],['it',t('Camiseta Italia'),t('Top Italia'),'azul','blanco'],['pt',t('Camiseta Portugal'),t('Top Portugal'),'burdeos','amarillo'],['de',t('Camiseta Alemania'),t('Top Alemania'),'blanco','negro'],
    ['gb',t('Camiseta Reino Unido'),t('Top Reino Unido'),'blanco','marino'],['ie',t('Camiseta Irlanda'),t('Top Irlanda'),'verde','blanco'],['nl',t('Camiseta Países Bajos'),t('Top Países Bajos'),'coral','blanco'],['be',t('Camiseta Bélgica'),t('Top Bélgica'),'rojo','amarillo'],
    ['gr',t('Camiseta Grecia'),t('Top Grecia'),'blanco','azul'],['ch',t('Camiseta Suiza'),t('Top Suiza'),'rojo','blanco'],['se',t('Camiseta Suecia'),t('Top Suecia'),'amarillo','azul'],['pl',t('Camiseta Polonia'),t('Top Polonia'),'blanco','rojo']
  ];
  const flagTops=body=>FLAGS.map(([code,man,woman,color,trim])=>top('bandera-'+code,body==='mujer'?woman:man,200,'camiseta',color,trim,'#'+code));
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
  const plusTops=()=>[top('plus-rayo',t('Sudadera de suscriptor'),0,'sudadera','negro','amarillo','logo',{plus:true})];
  const editionTops=()=>[top('ed-voltio',t('Sudadera Voltio'),0,'sudadera','menta','morado','logo',{edition:EDITIONS.voltio}),
    top('ed-amperio',t('Universitaria Amperio'),0,'universitaria','coral','crema','',{edition:EDITIONS.amperio})];
  // Piezas que solo se ganan (decisión 0080): ni se compran, ni salen en cofres, ni se funden, ni se venden.
  // De rango: una universitaria negra con el color, el escudo y el nombre del rango, de Oro en adelante, y el átomo de
  // los Científicos. El estampado '%rango' lo dibuja avatar3d.js. Mismo orden y nombres que lib/rangos.mjs (RANKS).
  const RANKS=[['bronce',t('Bronce')],['plata',t('Plata')],['oro',t('Oro')],['calculista',t('Calculista')],['estimador',t('Estimador')],['doctorando',t('Doctorando')],['eminencia',t('Eminencia')],['cientifico',t('Científico')]];
  const RANK_TOPS={oro:t('Universitaria Oro'),calculista:t('Universitaria Calculista'),estimador:t('Universitaria Estimador'),doctorando:t('Universitaria Doctorando'),eminencia:t('Universitaria Eminencia'),cientifico:t('Universitaria Científico')};
  const rankPieces=()=>[...RANKS.slice(2).map(([id])=>top('rango-'+id,RANK_TOPS[id],0,'universitaria','negro','blanco','%'+id,{rango:id})),
    hat('atomo',t('Átomo'),0,'atomo','amarillo','amarillo',{rango:'cientifico'})];
  // De medalla: una sudadera negra con la medalla en el pecho y su nombre a la espalda (estampado '&medalla').
  const medalPieces=body=>[top('med-racha',body==='mujer'?t('Sudadera corta Corriente continua'):t('Sudadera Corriente continua'),0,'sudadera','negro','amarillo','&racha',{medalla:'racha-3'}),
    top('med-clavo',body==='mujer'?t('Sudadera corta En el clavo'):t('Sudadera En el clavo'),0,'sudadera','negro','amarillo','&clavo',{medalla:'en-el-clavo'}),
    top('med-duelista',body==='mujer'?t('Sudadera corta Duelista'):t('Sudadera Duelista'),0,'sudadera','negro','amarillo','&duelista',{medalla:'duelista-3'})];
  const MEN=[
    top('cam-blanca',t('Camiseta blanca'),0,'camiseta','blanco','negro'),top('cam-negra',t('Camiseta negra'),0,'camiseta','negro','blanco'),
    top('cam-crema-logo',t('Oversize ≈ crema'),60,'camiseta','crema','negro','logo'),top('cam-negra-logo',t('Oversize ≈ negra'),80,'camiseta','negro','amarillo','logo'),
    top('cam-blanca-frdy',t('Oversize FRDY'),100,'camiseta','blanco','rojo','frdy'),top('cam-negra-frdy',t('Oversize FRDY negra'),120,'camiseta','negro','coral','frdy'),
    top('cam-azul-tag',t('Oversize 1,2× azul'),140,'camiseta','azul','amarillo','tag'),top('cam-blanca-tag',t('Oversize 1,2×'),140,'camiseta','blanco','coral','tag'),
    top('cam-crema-ajedrez',t('Oversize ajedrez'),180,'camiseta','crema','negro','ajedrez'),top('cam-rosa-ajedrez',t('Oversize ajedrez rosa'),180,'camiseta','rosa','negro','ajedrez'),
    top('cam-negra-llamas',t('Oversize en llamas'),220,'camiseta','negro','coral','llamas'),top('cam-blanca-llamas',t('Oversize llamas blanca'),220,'camiseta','blanco','coral','llamas'),
    top('sud-gris',t('Sudadera gris'),150,'sudadera','gris','negro'),top('sud-negra',t('Sudadera negra'),160,'sudadera','negro','blanco'),top('sud-crema',t('Sudadera crema'),160,'sudadera','crema','negro'),
    top('sud-negra-logo',t('Sudadera ≈'),220,'sudadera','negro','amarillo','logo'),top('sud-rosa-logo',t('Sudadera ≈ rosa'),240,'sudadera','rosa','burdeos','logo'),top('sud-lila-frdy',t('Sudadera FRDY lila'),240,'sudadera','lila','morado','frdy'),
    top('sud-verde-tag',t('Sudadera 1,2× verde'),260,'sudadera','verde','crema','tag'),top('sud-negra-tag',t('Sudadera 1,2×'),280,'sudadera','negro','coral','tag'),
    top('sud-marino-ajedrez',t('Sudadera ajedrez'),320,'sudadera','marino','blanco','ajedrez'),top('sud-negra-llamas',t('Sudadera en llamas'),400,'sudadera','negro','coral','llamas'),
    top('bal-morado',t('Baloncesto morada'),280,'baloncesto','morado','amarillo'),top('bal-rojo',t('Baloncesto roja'),280,'baloncesto','rojo','blanco'),top('bal-negro',t('Baloncesto negra'),300,'baloncesto','negro','coral'),
    top('bal-azul',t('Baloncesto azul'),300,'baloncesto','azul','blanco'),top('bal-verde',t('Baloncesto verde'),320,'baloncesto','verde','amarillo'),
    top('cha-rojo',t('Chándal rojo'),380,'chandal','rojo','negro'),top('cha-negro',t('Chándal negro'),380,'chandal','negro','gris'),top('cha-azul',t('Chándal azul'),420,'chandal','azul','morado'),
    top('cha-verde',t('Chándal verde'),420,'chandal','verde','crema'),top('cha-marino',t('Chándal marino'),460,'chandal','marino','coral'),top('cha-lila',t('Chándal lila'),520,'chandal','lila','rosa'),
    top('plu-amarillo',t('Plumas amarillo'),550,'plumas','amarillo','negro'),top('plu-negro',t('Plumas negro'),600,'plumas','negro','negro'),top('plu-lila',t('Plumas lila'),600,'plumas','lila','negro'),
    top('plu-menta',t('Plumas menta'),600,'plumas','menta','negro'),top('plu-coral',t('Plumas coral'),650,'plumas','coral','negro'),top('plu-blanco',t('Plumas blanco'),700,'plumas','blanco','negro'),
    top('uni-marino',t('Universitaria marina'),650,'universitaria','marino','amarillo'),top('uni-burdeos',t('Universitaria burdeos'),650,'universitaria','burdeos','crema'),
    top('uni-morado',t('Universitaria morada'),700,'universitaria','morado','lila'),top('uni-verde',t('Universitaria verde'),700,'universitaria','verde','menta'),
    top('uni-negra',t('Universitaria negra'),750,'universitaria','negro','blanco'),top('uni-roja',t('Universitaria roja'),750,'universitaria','rojo','blanco'),
    top('uni-crema',t('Universitaria crema'),800,'universitaria','crema','verde'),top('uni-rosa',t('Universitaria rosa'),900,'universitaria','rosa','blanco'),
    top('uni-negra-coral',t('Universitaria fuego'),1400,'universitaria','negro','coral'),top('uni-oro',t('Universitaria dorada'),2000,'universitaria','negro','amarillo'),
    top('cam-faraday',t('Camiseta ≈ dorada'),0,'camiseta','amarillo','negro','logo',{level:3}),
    // Exclusiva: se desbloquea gratis con 10 «Casi casi» (respuestas a menos de 1,1×, decisión 0030). Ni se compra ni sale en cofres.
    top('sud-casi',t('Sudadera «Casi casi»'),0,'sudadera','negro','amarillo','casi',{casi:10}),
    ...editionTops(),...plusTops(),...rankPieces(),...medalPieces('hombre'),
    // Exclusivas del Circuito de amigos (decisión 0038): la gorra, para quien entra invitado; el resto, por conexiones.
    hat('enchufe',t('Gorra Enchufe'),0,'plana','azul','amarillo',{circuito:'bienvenida'}),
    top('cam-cable',t('Camiseta Cable pelado'),0,'camiseta','negro','amarillo','rayo',{circuito:1}),
    top('sud-tesla',t('Sudadera Alta tensión'),0,'sudadera','morado','amarillo','rayo',{circuito:5}),
    top('uni-faraday',t('Universitaria Jaula de Faraday'),0,'universitaria','azul','amarillo','rayo',{circuito:10}),
    top('cam-puma-roja',t('Camiseta Por Poco coral'),240,'camiseta','coral','noche','@porpoco'),top('cam-nike-blanca',t('Camiseta Inercia blanca'),260,'camiseta','blanco','cobalto','@inercia'),
    top('cam-nike-negra',t('Camiseta Inercia cobalto'),260,'camiseta','cobalto','lima','@inercia'),top('cam-adidas-blanca',t('Camiseta Calambre hielo'),260,'camiseta','hielo','petroleo','@calambre'),
    top('cam-fila-marina',t('Camiseta Por Poco marina'),300,'camiseta','marino','amarillo','@porpoco'),top('cam-supreme',t('Camiseta Por Poco diana'),700,'camiseta','cobalto','amarillo','@porpoco/diana'),
    top('cam-gucci',t('Camiseta Casa Leyden marfil'),1500,'camiseta','crema','noche','@leyden'),top('cam-balenciaga',t('Camiseta Casa Leyden noche'),1600,'camiseta','noche','crema','@leyden'),
    top('sud-reebok-marina',t('Sudadera Hilo de Cobre marina'),380,'sudadera','marino','cobre','@hilo'),top('sud-nike-gris',t('Sudadera Inercia gris'),420,'sudadera','gris','cobalto','@inercia'),
    top('sud-adidas-negra',t('Sudadera Calambre negra'),420,'sudadera','negro','lima','@calambre'),top('sud-ua-azul',t('Sudadera Calambre petróleo'),450,'sudadera','petroleo','mandarina','@calambre'),
    top('sud-tnf-oliva',t('Sudadera Pararrayos oliva'),520,'sudadera','oliva','mandarina','@pararrayos'),top('sud-gucci-negra',t('Sudadera Casa Leyden noche'),1800,'sudadera','noche','dorado','@leyden'),
    top('cha-adidas-negro',t('Chándal Calambre petróleo'),620,'chandal','petroleo','lima','@calambre'),top('cha-nike-rojo',t('Chándal Inercia cobalto'),640,'chandal','cobalto','mandarina','@inercia'),
    top('bal-jordan-roja',t('Baloncesto Calambre 50 Hz'),800,'baloncesto','petroleo','lima','@calambre'),
    top('plu-tnf-negro',t('Plumas Pararrayos tormenta'),1100,'plumas','grafito','noche','@pararrayos'),top('plu-tnf-amarillo',t('Plumas Pararrayos mandarina'),1600,'plumas','mandarina','petroleo','@pararrayos'),
    ...flagTops('hombre'),

    bottom('ancho-lavado',t('Ancho lavado'),0,'ancho','lavado'),basic(bottom('ancho-vaquero',t('Ancho vaquero'),50,'ancho','vaquero')),basic(bottom('corto-negro',t('Corto negro'),50,'corto','negro')),
    bottom('corto-vaquero',t('Corto vaquero'),50,'corto','vaquero'),bottom('corto-crema',t('Corto crema'),50,'corto','crema'),bottom('ancho-negro',t('Ancho negro'),80,'ancho','negro'),bottom('ancho-crema',t('Ancho crema'),80,'ancho','crema'),
    bottom('ancho-indigo',t('Ancho índigo'),100,'ancho','indigo'),bottom('ancho-gris',t('Ancho gris'),100,'ancho','gris'),bottom('cha-negro',t('Chándal negro'),100,'chandal','negro'),bottom('cha-gris',t('Chándal gris'),100,'chandal','gris'),
    bottom('corto-burdeos',t('Corto burdeos'),120,'corto','burdeos'),bottom('corto-morado',t('Corto morado'),120,'corto','morado'),bottom('cha-burdeos',t('Chándal burdeos'),160,'chandal','burdeos'),bottom('cha-morado',t('Chándal morado'),160,'chandal','morado'),
    bottom('cargo-oliva',t('Cargo oliva'),200,'cargo','oliva'),bottom('cargo-arena',t('Cargo arena'),200,'cargo','arena'),bottom('cargo-negro',t('Cargo negro'),220,'cargo','negro'),bottom('cargo-gris',t('Cargo gris'),220,'cargo','gris'),
    bottom('corto-levis',t('Corto Hilo de Cobre lavado'),300,'corto','lavado','hilo'),bottom('corto-nike',t('Corto Inercia cobalto'),300,'corto','cobalto','inercia','lima'),bottom('cha-adidas',t('Chándal Calambre petróleo'),320,'chandal','petroleo','calambre','lima'),
    bottom('cha-nike-gris',t('Chándal Inercia grafito'),320,'chandal','grafito','inercia','mandarina'),bottom('corto-jordan',t('Corto Calambre 50 Hz'),400,'corto','petroleo','calambre','lima'),

    shoes('skate-blanco',t('Skate blancas'),0,'skate','blanco'),basic(shoes('skate-negro',t('Skate negras'),80,'skate','negro')),shoes('skate-crema',t('Skate crema'),100,'skate','crema'),
    shoes('skate-rojo',t('Skate rojas'),120,'skate','rojo'),shoes('skate-azul',t('Skate azules'),120,'skate','azul'),shoes('skate-verde',t('Skate verdes'),120,'skate','verde'),
    shoes('altas-negro',t('Caña alta negras'),180,'altas','negro'),shoes('altas-blanco',t('Caña alta blancas'),180,'altas','blanco'),shoes('altas-rojo',t('Caña alta rojas'),220,'altas','rojo'),
    shoes('altas-morado',t('Caña alta moradas'),260,'altas','morado'),shoes('altas-amarillo',t('Caña alta amarillas'),300,'altas','amarillo'),
    shoes('plat-blanco',t('Plataforma blancas'),350,'plataforma','blanco'),shoes('plat-negro',t('Plataforma negras'),400,'plataforma','negro'),shoes('plat-coral',t('Plataforma coral'),500,'plataforma','coral'),
    shoes('plat-menta',t('Plataforma menta'),500,'plataforma','menta'),shoes('plat-rosa',t('Plataforma rosas'),550,'plataforma','rosa'),shoes('plat-lila',t('Plataforma lila'),600,'plataforma','lila'),
    shoes('vans-old',t('Por Poco Patín'),350,'skate','amarillo','cobalto','porpoco'),shoes('converse-chuck',t('Por Poco Botín'),400,'altas','mandarina','noche','porpoco'),
    shoes('adidas-samba',t('Calambre Pista'),500,'skate','petroleo','crema','calambre',{shoesLogoColor:'lima'}),shoes('adidas-superstar',t('Calambre Tarima'),550,'plataforma','negro','petroleo','calambre',{shoesLogoColor:'lima',shoesSole:'hielo'}),
    shoes('nb-574',t('Inercia Fondo'),600,'runner','hielo','cobalto','inercia'),shoes('nike-dunk',t('Inercia Barrio'),650,'skate','crema','petroleo','inercia',{shoesLogoColor:'mandarina'}),
    shoes('nike-airmax',t('Inercia Péndulo'),700,'runner','cobalto','noche','inercia',{shoesLogoColor:'lima'}),shoes('martens',t('Botas Hilo de Cobre'),800,'botas','marino','cobre','hilo',{shoesLogoColor:'cobre'}),shoes('timberland',t('Botas Pararrayos'),900,'botas','grafito','mandarina','pararrayos',{shoesSole:'noche'}),
    shoes('jordan-1',t('Calambre Alto Voltaje'),1200,'altas','noche','morado','calambre',{shoesLogoColor:'lima',shoesSole:'lima'}),shoes('gucci-ace',t('Casa Leyden Descarga'),1700,'skate','noche','','leyden',{shoesLogoColor:'crema',shoesSole:'crema'}),

    hat('gorro-negro',t('Gorro negro'),80,'gorro','negro'),hat('gorro-oliva',t('Gorro oliva'),100,'gorro','oliva'),hat('gorro-burdeos',t('Gorro burdeos'),100,'gorro','burdeos'),
    hat('gorro-crema',t('Gorro crema'),100,'gorro','crema'),hat('gorro-coral',t('Gorro coral'),120,'gorro','coral'),hat('capucha',t('Capucha puesta'),150,'capucha'),
    hat('atras-negra',t('Gorra atrás negra'),180,'atras','negro','negro'),hat('pesca-crema',t('Pescador crema'),180,'pescador','crema','negro'),hat('atras-coral',t('Gorra atrás coral'),200,'atras','coral','negro'),
    hat('atras-azul',t('Gorra atrás azul'),200,'atras','azul','blanco'),hat('pesca-negro',t('Pescador negro'),200,'pescador','negro','amarillo'),hat('pesca-verde',t('Pescador verde'),200,'pescador','verde','crema'),
    hat('lado-roja',t('Gorra ladeada roja'),220,'ladeada','rojo','negro'),hat('lado-negra',t('Gorra ladeada negra'),220,'ladeada','negro','coral'),hat('plana-marino',t('Gorra plana marina'),240,'plana','marino','amarillo'),
    hat('plana-negra',t('Gorra plana negra'),240,'plana','negro','blanco'),hat('plana-roja',t('Gorra plana roja'),260,'plana','rojo','negro'),hat('plana-burdeos',t('Gorra plana burdeos'),260,'plana','burdeos','crema'),
    hat('lado-amarilla',t('Gorra ladeada amarilla'),260,'ladeada','amarillo','negro'),hat('plana-morada',t('Gorra plana morada'),280,'plana','morado','lila'),hat('plana-verde',t('Gorra plana verde'),280,'plana','verde','menta'),
    hat('plana-crema',t('Gorra plana crema'),300,'plana','crema','verde'),
    brandHat('gorro-tnf',t('Gorro Pararrayos grafito'),360,'gorro','grafito','mandarina','pararrayos'),brandHat('plana-nike',t('Gorra Inercia cobalto'),380,'plana','cobalto','blanco','inercia','cobalto'),
    brandHat('plana-jordan',t('Gorra Calambre negra'),420,'plana','negro','petroleo','calambre','lima'),brandHat('plana-supreme',t('Gorra Por Poco con dardo'),750,'plana','amarillo','cobalto','porpoco','amarillo'),
    brandHat('pesca-gucci',t('Pescador Casa Leyden noche'),1500,'pescador','noche','dorado','leyden'),
    hat('gorra-oro',t('Gorra dorada'),0,'plana','amarillo','negro',{level:5}),hat('aureola',t('Aureola'),0,'aureola','amarillo','amarillo',{level:10}),hat('corona',t('Corona'),0,'corona','amarillo','rojo',{level:15}),

    item('hair','puntas',t('Flequillo de puntas')),basic(item('hair','cortina',t('Cortina'),60)),item('hair','rizos',t('Rizos')),basic(item('hair','rapado',t('Rapado'),50)),item('hair','calvo',t('Sin pelo')),
    item('hair','degradado',t('Degradado'),120),item('hair','mono',t('Moño alto'),150),item('hair','trenzas',t('Trenzas'),220),item('hair','mullet',t('Mullet'),250),item('hair','rastas',t('Rastas'),350),item('hair','afro',t('Afro'),400),
    item('hair','tupe',t('Tupé'),180),item('hair','coleta',t('Coleta'),200),item('hair','melena',t('Melena corta'),260),item('hair','cresta',t('Cresta'),280),item('hair','monos',t('Dos moños'),300),item('hair','largo',t('Pelo largo'),320),

    item('glasses','gafas',t('Gafas'),60,{extras:['gafas']}),item('glasses','sol',t('Gafas de sol'),150,{extras:['sol']}),item('glasses','aviador',t('Hexagonales Casa Leyden'),450,{extras:['aviador']}),item('glasses','visor',t('Visor Pararrayos'),500,{extras:['visor']}),
    item('neck','cadena',t('Cadenón'),200,{extras:['cadena']}),item('neck','panuelo',t('Pañuelo'),220,{extras:['panuelo']}),
    item('extra','aros',t('Aros'),80,{extras:['aros']}),item('extra','cascos',t('Cascos'),200,{extras:['cascos']}),item('extra','aros-cascos',t('Aros y cascos'),320,{extras:['aros','cascos']}),
    item('extra','oro',t('Diente de oro'),0,{extras:['oro'],level:8}),

    item('face','chulo',t('Chulo')),basic(item('face','serio',t('Serio'),50)),item('face','feliz',t('Feliz'))
  ];
  // Colección de mujer: pieza por pieza, la pareja de la de hombre (mismo hueco, mismo precio, misma rareza), con su corte:
  // tops cortos, sudaderas y chaquetas a la cintura, faldas, mallas, boinas, lazos, diademas y peinados largos.
  // En el dibujo, la prenda es del mismo tipo ('camiseta', 'sudadera'…): avatar3d.js la corta distinto según el cuerpo.
  const hairF=(id,name,price=0)=>item('hair',id,name,price,{set:{hair:id}});
  const WOMEN=[
    top('top-blanco',t('Top blanco'),0,'camiseta','blanco','negro'),top('top-negro',t('Top negro'),0,'camiseta','negro','blanco'),
    top('top-rosa-logo',t('Top ≈ rosa'),60,'camiseta','rosa','blanco','logo'),top('top-negro-logo',t('Top ≈ negro'),80,'camiseta','negro','rosa','logo'),
    top('top-blanco-frdy',t('Top FRDY'),100,'camiseta','blanco','coral','frdy'),top('top-lila-frdy',t('Top FRDY lila'),120,'camiseta','lila','morado','frdy'),
    top('top-menta-tag',t('Top 1,2× menta'),140,'camiseta','menta','coral','tag'),top('top-blanco-tag',t('Top 1,2×'),140,'camiseta','blanco','rosa','tag'),
    top('top-crema-ajedrez',t('Top ajedrez'),180,'camiseta','crema','negro','ajedrez'),top('top-lila-ajedrez',t('Top ajedrez lila'),180,'camiseta','lila','negro','ajedrez'),
    top('top-negro-llamas',t('Top en llamas'),220,'camiseta','negro','coral','llamas'),top('top-rosa-llamas',t('Top llamas rosa'),220,'camiseta','rosa','coral','llamas'),
    top('sud-gris',t('Sudadera corta gris'),150,'sudadera','gris','negro'),top('sud-negra',t('Sudadera corta negra'),160,'sudadera','negro','blanco'),top('sud-rosa',t('Sudadera corta rosa'),160,'sudadera','rosa','blanco'),
    top('sud-lila-logo',t('Sudadera ≈ lila'),220,'sudadera','lila','morado','logo'),top('sud-crema-logo',t('Sudadera ≈ crema'),240,'sudadera','crema','coral','logo'),top('sud-menta-frdy',t('Sudadera FRDY menta'),240,'sudadera','menta','verde','frdy'),
    top('sud-coral-tag',t('Sudadera 1,2× coral'),260,'sudadera','coral','crema','tag'),top('sud-negra-tag',t('Sudadera 1,2×'),280,'sudadera','negro','rosa','tag'),
    top('sud-burdeos-ajedrez',t('Sudadera ajedrez'),320,'sudadera','burdeos','blanco','ajedrez'),top('sud-negra-llamas',t('Sudadera en llamas'),400,'sudadera','negro','coral','llamas'),
    top('bal-rosa',t('Baloncesto rosa'),280,'baloncesto','rosa','blanco'),top('bal-lila',t('Baloncesto lila'),280,'baloncesto','lila','morado'),top('bal-negra',t('Baloncesto negra'),300,'baloncesto','negro','rosa'),
    top('bal-coral',t('Baloncesto coral'),300,'baloncesto','coral','blanco'),top('bal-menta',t('Baloncesto menta'),320,'baloncesto','menta','marino'),
    top('cha-rosa',t('Chándal rosa'),380,'chandal','rosa','burdeos'),top('cha-negro',t('Chándal negro'),380,'chandal','negro','rosa'),top('cha-lila',t('Chándal lila'),420,'chandal','lila','morado'),
    top('cha-menta',t('Chándal menta'),420,'chandal','menta','verde'),top('cha-burdeos',t('Chándal burdeos'),460,'chandal','burdeos','crema'),top('cha-coral',t('Chándal coral'),520,'chandal','coral','amarillo'),
    top('plu-rosa',t('Plumas corto rosa'),550,'plumas','rosa','negro'),top('plu-negro',t('Plumas corto negro'),600,'plumas','negro','negro'),top('plu-lila',t('Plumas corto lila'),600,'plumas','lila','negro'),
    top('plu-menta',t('Plumas corto menta'),600,'plumas','menta','negro'),top('plu-crema',t('Plumas corto crema'),650,'plumas','crema','negro'),top('plu-blanco',t('Plumas corto blanco'),700,'plumas','blanco','negro'),
    top('uni-rosa',t('Universitaria rosa'),650,'universitaria','rosa','blanco'),top('uni-burdeos',t('Universitaria burdeos'),650,'universitaria','burdeos','crema'),
    top('uni-lila',t('Universitaria lila'),700,'universitaria','lila','morado'),top('uni-menta',t('Universitaria menta'),700,'universitaria','menta','verde'),
    top('uni-negra',t('Universitaria negra'),750,'universitaria','negro','rosa'),top('uni-roja',t('Universitaria roja'),750,'universitaria','rojo','blanco'),
    top('uni-crema',t('Universitaria crema'),800,'universitaria','crema','coral'),top('uni-azul',t('Universitaria azul'),900,'universitaria','azul','blanco'),
    top('uni-fuego',t('Universitaria fuego'),1400,'universitaria','negro','coral'),top('uni-oro',t('Universitaria dorada'),2000,'universitaria','negro','amarillo'),
    top('top-faraday',t('Top ≈ dorado'),0,'camiseta','amarillo','negro','logo',{level:3}),
    top('sud-casi',t('Sudadera corta «Casi casi»'),0,'sudadera','negro','amarillo','casi',{casi:10}),
    ...editionTops(),...plusTops(),
    ...rankPieces(),...medalPieces('mujer'),
    hat('enchufe',t('Gorro Enchufe'),0,'gorro','azul','amarillo',{circuito:'bienvenida'}),
    top('cam-cable',t('Top Cable pelado'),0,'camiseta','negro','amarillo','rayo',{circuito:1}),
    top('sud-tesla',t('Sudadera corta Alta tensión'),0,'sudadera','morado','amarillo','rayo',{circuito:5}),
    top('uni-faraday',t('Universitaria Jaula de Faraday'),0,'universitaria','azul','amarillo','rayo',{circuito:10}),
    top('top-puma',t('Top Por Poco rosa'),240,'camiseta','rosa','burdeos','@porpoco'),top('top-nike-blanco',t('Top Inercia blanco'),260,'camiseta','blanco','fucsia','@inercia'),
    top('top-nike-negro',t('Top Inercia lila'),260,'camiseta','lila','cobalto','@inercia'),top('top-adidas',t('Top Calambre negro'),260,'camiseta','negro','lima','@calambre'),
    top('top-fila',t('Top Por Poco menta'),300,'camiseta','menta','cobalto','@porpoco'),top('top-supreme',t('Top Por Poco diana'),700,'camiseta','fucsia','amarillo','@porpoco/diana'),
    top('top-gucci',t('Top Casa Leyden marfil'),1500,'camiseta','crema','ciruela','@leyden'),top('top-balenciaga',t('Top Casa Leyden noche'),1600,'camiseta','noche','crema','@leyden'),
    top('sud-reebok',t('Sudadera Hilo de Cobre crema'),380,'sudadera','crema','cobre','@hilo'),top('sud-nike',t('Sudadera Inercia rosa'),420,'sudadera','rosa','cobalto','@inercia'),
    top('sud-adidas',t('Sudadera Calambre lila'),420,'sudadera','lila','morado','@calambre'),top('sud-ua',t('Sudadera Calambre petróleo'),450,'sudadera','petroleo','rosa','@calambre'),
    top('sud-tnf',t('Sudadera Pararrayos hielo'),520,'sudadera','hielo','petroleo','@pararrayos'),top('sud-gucci',t('Sudadera Casa Leyden ciruela'),1800,'sudadera','ciruela','dorado','@leyden'),
    top('cha-adidas',t('Chándal Calambre fucsia'),620,'chandal','fucsia','lima','@calambre'),top('cha-nike',t('Chándal Inercia noche'),640,'chandal','noche','lila','@inercia'),
    top('bal-jordan',t('Baloncesto Calambre 50 Hz'),800,'baloncesto','fucsia','lima','@calambre'),
    top('plu-tnf-negro',t('Plumas Pararrayos tormenta'),1100,'plumas','grafito','noche','@pararrayos'),top('plu-tnf-rosa',t('Plumas Pararrayos aurora'),1600,'plumas','lila','fucsia','@pararrayos'),
    ...flagTops('mujer'),

    bottom('ancho-lavado',t('Vaquero ancho lavado'),0,'ancho','lavado'),basic(bottom('falda-vaquera',t('Falda vaquera'),50,'falda','vaquero')),basic(bottom('mallas-negras',t('Mallas negras'),50,'mallas','negro')),
    bottom('corto-vaquero',t('Corto vaquero'),50,'corto','vaquero'),bottom('falda-crema',t('Falda crema'),50,'falda','crema'),bottom('ancho-negro',t('Vaquero ancho negro'),80,'ancho','negro'),bottom('falda-negra',t('Falda negra'),80,'falda','negro'),
    bottom('ancho-indigo',t('Vaquero ancho índigo'),100,'ancho','indigo'),bottom('falda-rosa',t('Falda rosa'),100,'falda','rosa'),bottom('mallas-grises',t('Mallas grises'),100,'mallas','gris'),bottom('cha-gris',t('Chándal gris'),100,'chandal','gris'),
    bottom('corto-rosa',t('Corto rosa'),120,'corto','rosa'),bottom('falda-lila',t('Falda lila'),120,'falda','lila'),bottom('mallas-burdeos',t('Mallas burdeos'),160,'mallas','burdeos'),bottom('mallas-moradas',t('Mallas moradas'),160,'mallas','morado'),
    bottom('cargo-oliva',t('Cargo oliva'),200,'cargo','oliva'),bottom('cargo-arena',t('Cargo arena'),200,'cargo','arena'),bottom('cargo-negro',t('Cargo negro'),220,'cargo','negro'),bottom('cargo-rosa',t('Cargo rosa'),220,'cargo','rosa'),
    bottom('falda-levis',t('Falda Hilo de Cobre lavada'),300,'falda','lavado','hilo'),bottom('mallas-nike',t('Mallas Inercia cobalto'),300,'mallas','cobalto','inercia','lima'),bottom('mallas-adidas',t('Mallas Calambre negras'),320,'mallas','negro','calambre','lima'),
    bottom('corto-nike',t('Corto Inercia grafito'),320,'corto','grafito','inercia','rosa'),bottom('corto-jordan',t('Corto Calambre 50 Hz'),400,'corto','fucsia','calambre','lima'),

    shoes('skate-blanco',t('Skate blancas'),0,'skate','blanco'),basic(shoes('skate-negro',t('Skate negras'),80,'skate','negro')),shoes('skate-rosa',t('Skate rosas'),100,'skate','rosa'),
    shoes('skate-lila',t('Skate lila'),120,'skate','lila'),shoes('skate-menta',t('Skate menta'),120,'skate','menta'),shoes('skate-coral',t('Skate coral'),120,'skate','coral'),
    shoes('altas-negro',t('Caña alta negras'),180,'altas','negro'),shoes('altas-blanco',t('Caña alta blancas'),180,'altas','blanco'),shoes('altas-rosa',t('Caña alta rosas'),220,'altas','rosa'),
    shoes('altas-lila',t('Caña alta lila'),260,'altas','lila'),shoes('altas-menta',t('Caña alta menta'),300,'altas','menta'),
    shoes('plat-blanco',t('Plataforma blancas'),350,'plataforma','blanco'),shoes('plat-negro',t('Plataforma negras'),400,'plataforma','negro'),shoes('plat-rosa',t('Plataforma rosas'),500,'plataforma','rosa'),
    shoes('plat-lila',t('Plataforma lila'),500,'plataforma','lila'),shoes('plat-coral',t('Plataforma coral'),550,'plataforma','coral'),shoes('plat-menta',t('Plataforma menta'),600,'plataforma','menta'),
    shoes('vans-old',t('Por Poco Patín rosa'),350,'skate','rosa','menta','porpoco'),shoes('converse-chuck',t('Por Poco Botín lila'),400,'altas','lila','amarillo','porpoco'),
    shoes('adidas-gazelle',t('Calambre Pista fucsia'),500,'skate','fucsia','crema','calambre',{shoesLogoColor:'lima'}),shoes('adidas-superstar',t('Calambre Tarima lila'),550,'plataforma','lila','morado','calambre',{shoesLogoColor:'morado',shoesSole:'crema'}),
    shoes('nb-530',t('Inercia Fondo menta'),600,'runner','menta','petroleo','inercia'),shoes('nike-dunk',t('Inercia Barrio coral'),650,'skate','crema','coral','inercia',{shoesLogoColor:'cobalto'}),
    shoes('nike-airmax',t('Inercia Péndulo lila'),700,'runner','lila','cobalto','inercia',{shoesLogoColor:'fucsia'}),shoes('martens',t('Botas Hilo de Cobre crema'),800,'botas','crema','cobre','hilo',{shoesLogoColor:'cobre'}),shoes('timberland',t('Botas Pararrayos hielo'),900,'botas','hielo','petroleo','pararrayos',{shoesSole:'noche'}),
    shoes('jordan-1',t('Calambre Alto Voltaje fucsia'),1200,'altas','noche','fucsia','calambre',{shoesLogoColor:'lima',shoesSole:'fucsia'}),shoes('gucci-ace',t('Casa Leyden Descarga ciruela'),1700,'skate','ciruela','','leyden',{shoesLogoColor:'crema',shoesSole:'crema'}),

    hat('gorro-negro',t('Gorro negro'),80,'gorro','negro'),hat('gorro-rosa',t('Gorro rosa'),100,'gorro','rosa'),hat('gorro-lila',t('Gorro lila'),100,'gorro','lila'),
    hat('gorro-crema',t('Gorro crema'),100,'gorro','crema'),hat('gorro-menta',t('Gorro menta'),120,'gorro','menta'),hat('capucha',t('Capucha puesta'),150,'capucha'),
    hat('boina-negra',t('Boina negra'),180,'boina','negro'),hat('pesca-crema',t('Pescador crema'),180,'pescador','crema','negro'),hat('boina-burdeos',t('Boina burdeos'),200,'boina','burdeos'),
    hat('boina-crema',t('Boina crema'),200,'boina','crema'),hat('pesca-rosa',t('Pescador rosa'),200,'pescador','rosa','blanco'),hat('pesca-lila',t('Pescador lila'),200,'pescador','lila','morado'),
    hat('lazo-rojo',t('Lazo rojo'),220,'lazo','rojo'),hat('lazo-negro',t('Lazo negro'),220,'lazo','negro'),hat('plana-rosa',t('Gorra plana rosa'),240,'plana','rosa','blanco'),
    hat('plana-negra',t('Gorra plana negra'),240,'plana','negro','rosa'),hat('diadema-negra',t('Diadema negra'),260,'diadema','negro'),hat('diadema-rosa',t('Diadema rosa'),260,'diadema','rosa'),
    hat('lazo-rosa',t('Lazo rosa'),260,'lazo','rosa'),hat('plana-lila',t('Gorra plana lila'),280,'plana','lila','morado'),hat('diadema-blanca',t('Diadema blanca'),280,'diadema','blanco'),
    hat('plana-crema',t('Gorra plana crema'),300,'plana','crema','coral'),
    brandHat('gorro-tnf',t('Gorro Pararrayos lila'),360,'gorro','lila','petroleo','pararrayos'),brandHat('plana-nike',t('Gorra Inercia rosa'),380,'plana','rosa','blanco','inercia','cobalto'),
    brandHat('plana-jordan',t('Gorra Calambre fucsia'),420,'plana','fucsia','noche','calambre','lima'),brandHat('plana-supreme',t('Gorra Por Poco con dardo'),750,'plana','menta','morado','porpoco','amarillo'),
    brandHat('pesca-gucci',t('Pescador Casa Leyden ciruela'),1500,'pescador','ciruela','dorado','leyden'),
    hat('diadema-oro',t('Diadema dorada'),0,'diadema','oro','oro',{level:5}),hat('aureola',t('Aureola'),0,'aureola','amarillo','amarillo',{level:10}),hat('tiara',t('Tiara'),0,'tiara','amarillo','rosa',{level:15}),

    hairF('liso',t('Melena lisa')),basic(hairF('bob',t('Bob con flequillo'),60)),hairF('ondas',t('Rizos largos')),basic(hairF('pixie',t('Pixie'),50)),hairF('calva',t('Sin pelo')),
    hairF('media',t('Media melena'),120),hairF('mono-alto',t('Moño alto'),150),hairF('dos-trenzas',t('Dos trenzas'),220),hairF('coletas',t('Dos coletas'),250),hairF('box',t('Trenzas africanas'),350),hairF('afro',t('Afro'),400),
    hairF('flequillo',t('Largo con flequillo'),180),hairF('coleta-alta',t('Coleta alta'),200),hairF('trenza',t('Trenza lateral'),260),hairF('semi',t('Semirrecogido'),280),hairF('monos',t('Dos moños y melena'),300),hairF('extra',t('Pelo extralargo'),320),

    item('glasses','gato',t('Gafas ojo de gato'),60,{extras:['gato']}),item('glasses','corazon',t('Gafas de sol de corazón'),150,{extras:['corazon']}),item('glasses','redondas',t('Redondas Casa Leyden'),450,{extras:['redondas']}),item('glasses','visor',t('Visor Pararrayos lila'),500,{extras:['visor2']}),
    item('neck','colgante',t('Colgante'),200,{extras:['colgante']}),item('neck','perlas',t('Collar de perlas'),220,{extras:['perlas']}),
    item('extra','aros',t('Aros grandes'),80,{extras:['arosg']}),item('extra','cascos',t('Cascos lila'),200,{extras:['cascos2']}),item('extra','aros-cascos',t('Aros grandes y cascos'),320,{extras:['arosg','cascos2']}),
    item('extra','diamantes',t('Pendientes de diamante'),0,{extras:['diamantes'],level:8}),

    item('face','chula',t('Chula'),0,{set:{face:'chulo'}}),basic(item('face','seria',t('Seria'),50,{set:{face:'serio'}})),item('face','feliz',t('Feliz'),0,{set:{face:'feliz'}})
  ];
  const SHARED=[
    // Skins completas (decisión 0112): un personaje propio, entero, que sustituye al muñeco (cuerpo, cabeza y cara) mientras se
    // lleva puesto; lo dibuja avatar-skins.js. Valen para los dos cuerpos. tones = colores de la silueta de reserva
    // (cabeza, cuerpo, piernas y pies).
    item('costume','',t('Ninguna')),
    ...[['sulley',t('Limaduro'),2500,['#3f7fd6','#28324f','#28324f','#e5463f']],['stitch',t('Lucerna'),2500,['#33295c','#ffd84a','#33295c','#ff7f5c']],
      ['spiderman',t('Osciloco'),3000,['#e9dfc6','#e9dfc6','#5b6472','#ff8430']],['ironman',t('Plasmarina'),3500,['#a04bf0','#1b2149','#1b2149','#e0a93a']]
    ].map(([id,name,price,tones])=>item('costume',id,name,price,{set:{costume:id,tones}})),
    item('outfit','',t('Ninguno')),item('hat','',t('Nada')),item('glasses','',t('Nada')),item('neck','',t('Nada')),item('extra','',t('Nada')),
    ...[['negro',t('Negro')],['castano',t('Castaño')],['rubio',t('Rubio')],['pelirrojo',t('Pelirrojo')],['gris',t('Gris')],['azul',t('Azul'),60],['rosa',t('Rosa'),60],['verde',t('Verde'),60],['violeta',t('Violeta'),60],['platino',t('Platino'),80],['naranja',t('Naranja'),80],['turquesa',t('Turquesa'),80]].map(([id,name,price])=>item('hairColor',id,name,price,{color:PALETTE.HAIR[id]})),
    ...[['clara',t('Clara')],['miel',t('Miel')],['tostada',t('Tostada')],['canela',t('Canela')],['cacao',t('Cacao')],['ebano',t('Ébano')]].map(([id,name])=>item('skin',id,name,0,{color:PALETTE.SKIN[id]})),
    ...GESTURES(),...moreShared()
  ];
  // Las piezas de mujer llevan el prefijo «mj-» en el identificador, para que no choquen con las de hombre.
  const CATALOG=[...SHARED,...[...MEN,...morePieces(1)].map(entry=>({...entry,for:'hombre'})),...[...WOMEN,...morePieces(2)].map(entry=>({...entry,id:'mj-'+entry.id,for:'mujer'}))];
  // La app de iPhone no vende la suscripción (decisión 0162): su sudadera se llama allí de otra manera.
  if(globalThis.FaradayApp?.ios)for(const entry of CATALOG)if(entry.plus)entry.name=t('Sudadera del rayo');
  const DEFAULT={costume:'',outfit:'',top:'cam-blanca',bottom:'ancho-lavado',shoes:'skate-blanco',hat:'',hair:'puntas',hairColor:'negro',glasses:'',neck:'',extra:'',face:'chulo',skin:'miel'};
  const DEFAULTS={hombre:DEFAULT,mujer:{costume:'',outfit:'',top:'mj-top-blanco',bottom:'mj-ancho-lavado',shoes:'mj-skate-blanco',hat:'',hair:'mj-liso',hairColor:'castano',glasses:'',neck:'',extra:'',face:'mj-chula',skin:'miel'}};
  const bodyOf=look=>look&&look.body==='mujer'?'mujer':'hombre',defaults=body=>DEFAULTS[body]||DEFAULT;
  // Acabados (decisión 0072): versiones cromada, holográfica y dorada de las piezas de pago de ropa, pantalón,
  // zapatillas y cabeza. No están en el catálogo: salen de la pieza normal, con el acabado detrás de «--» en el
  // identificador («sud-gris--or»). Solo se consiguen en cofres (dist/chests.js, FINISH_ODDS).
  const FINISHES={cr:{label:t('Cromado')},ho:{label:t('Holográfico')},or:{label:t('Dorado')}},FINISH_SLOTS=['top','bottom','shoes','hat'],finished=new Map();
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
  const pieces=(slot,body)=>{const today=madridToday();return CATALOG.filter(entry=>entry.slot===slot&&(!entry.for||entry.for===body)&&!((entry.edition||PASES[entry.pase])?.from>today))};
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
