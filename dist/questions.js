window.PILOT_DAYS = [
  {
    "id": "2026-11-09",
    "name": "Lunes",
    "theme": "Plaza de España, EEI y Última Cena",
    "questions": [
      {
        "id": "piloto-v3-2026-11-09-1",
        "revision": 1,
        "verifiedAt": "2026-12-27",
        "category": "lugares",
        "tag": "Toalla en la plaza",
        "title": "¿Cuántas toallas de playa harían falta para cubrir la Plaza de España de Sevilla?",
        "detail": "Cubre toda la plaza, edificios incluidos, con toallas de 100 × 150 cm, sin huecos ni solapes. La ría y los bancos de azulejos quedan debajo, bien protegidos del sol.",
        "unit": "toallas",
        "answer": 33333.333333333336,
        "math": "La Plaza de España ocupa unos 50.000 m² en total. Cada toalla mide 1 × 1,5 m = 1,5 m². 50.000 ÷ 1,5 ≈ 33.333 toallas.",
        "referenceExpression": "50000 ÷ (1 × 1,5)",
        "assumptions": "Tomamos los 50.000 m² del recinto completo que publica Turismo de Sevilla, con sus edificios. La toalla de 100 × 150 cm es un supuesto. Comparamos áreas sin contar recortes ni solapes.",
        "confidence": "Dato aproximado + cálculo",
        "sources": [
          {
            "title": "Turismo de Sevilla · Plaza de España",
            "url": "https://visitasevilla.es/en/plaza-de-espana/",
            "fact": "La plaza, diseñada para la Exposición Iberoamericana de 1929, tiene una superficie total de 50.000 m²."
          }
        ],
        "image": {
          "src": "assets/piloto-2026-11-09-1.jpg",
          "alt": "Vista aérea de la Plaza de España de Sevilla: el gran edificio de ladrillo en semicírculo con sus torres, la explanada y la fuente",
          "credit": "Lobillo · Wikimedia Commons",
          "url": "https://commons.wikimedia.org/wiki/File:PlazaEspanaDesdeAire.jpg",
          "license": "Public domain",
          "licenseUrl": "https://commons.wikimedia.org/wiki/File:PlazaEspanaDesdeAire.jpg"
        },
        "reasoning": {
          "heading": "Cada tres metros cuadrados piden dos toallas",
          "steps": [
            "Turismo de Sevilla da 50.000 m² para toda la plaza; la comparación cubre la huella del recinto, no los pisos de los edificios por separado.",
            "Una toalla de 100 × 150 cm mide 1 × 1,5 m; una pareja cubre 3 m². Caben unas 16.667 parejas en la superficie total: unas 33.333 toallas.",
            "Si usas toallas de 1 m², la cuenta sube a 50.000. El área de cada toalla controla el resultado: pasar de 1 m² a 1,5 m² lo reduce a dos tercios."
          ]
        },
        "calc": {
          "intro": "Dividimos la superficie total del recinto entre el área de una toalla abierta.",
          "rows": [
            {
              "label": "Superficie total del recinto",
              "value": "≈ 50.000 m²",
              "source": 1
            },
            {
              "label": "Superficie de una toalla",
              "value": "÷ (1 m × 1,5 m)",
              "assumed": true
            }
          ],
          "result": "Toallas"
        }
      },
      {
        "id": "piloto-v2-2",
        "revision": 2,
        "verifiedAt": "2026-12-27",
        "category": "espacio",
        "tag": "Charcutería orbital",
        "title": "¿Cuántos jamones pesarían lo mismo que la Estación Espacial Internacional?",
        "detail": "El mayor objeto construido en órbita, medido en la unidad oficial de las bodas. Considera jamones enteros de 7 kg.",
        "unit": "jamones",
        "answer": 59960.71428571428,
        "math": "La masa de referencia de la ISS es 419.725 kg. Dividida entre 7 kg por jamón, da aproximadamente 60.000 jamones.",
        "assumptions": "Comparamos masas. Cada jamón pesa exactamente 7 kg en nuestro modelo; no afirmamos que sea el peso universal de un jamón.",
        "confidence": "Dato documentado + modelo",
        "sources": [
          {
            "title": "NASA · ISS: cifras y dimensiones",
            "url": "https://www.nasa.gov/international-space-station/space-station-facts-and-figures/",
            "fact": "Masa de la estación: 419.725 kg."
          },
          {
            "title": "NASA · International Space Station",
            "url": "https://www.nasa.gov/reference/international-space-station/",
            "fact": "Es el mayor objeto fabricado por el ser humano que ha orbitado la Tierra. Sus cifras varían porque las naves de carga llegan y se van con frecuencia."
          }
        ],
        "reasoning": {
          "heading": "Compara masas en la misma unidad",
          "steps": [
            "La ficha de la NASA publica 419.725 kg, unas 420 toneladas. Esa masa puede variar al acoplarse o separarse naves y carga.",
            "En una tonelada caben algo más de 140 jamones de 7 kg. Otra forma de hacerlo de cabeza: 420.000 ÷ 7 = 60.000.",
            "Usando la masa de la ficha salen cerca de 59.961 jamones equivalentes. Si fueran piezas de 8 kg, necesitarías unos 52.500; elegir el tamaño del jamón importa más que afinar la tonelada."
          ]
        },
        "referenceExpression": "419725 ÷ 7",
        "calc": {
          "intro": "La NASA publica la masa de la estación; el peso del jamón lo suponemos.",
          "rows": [
            {
              "label": "Masa de referencia de la estación",
              "value": "419.725 kg",
              "source": 1
            },
            {
              "label": "Masa de cada jamón",
              "value": "÷ 7 kg",
              "assumed": true
            }
          ],
          "result": "Jamones"
        }
      },
      {
        "id": "piloto-v3-2026-11-09-3",
        "revision": 1,
        "verifiedAt": "2026-11-10",
        "category": "cultura",
        "tag": "Pósits renacentistas",
        "title": "¿Cuántas notas adhesivas harían falta para cubrir La Última Cena de Leonardo da Vinci?",
        "detail": "Tapa el mural entero con notas adhesivas clásicas de 3 × 3 pulgadas (7,62 cm de lado), sin huecos ni solapes. Solo en tu imaginación: los vigilantes del refectorio no lo aprobarían.",
        "unit": "notas",
        "answer": 6971.569498694553,
        "math": "El mural mide 460 × 880 cm: 404.800 cm². Cada nota de 7,62 × 7,62 cm ocupa 58,06 cm². 404.800 ÷ 58,06 ≈ 6.972 notas.",
        "referenceExpression": "460 × 880 ÷ (7,62 × 7,62)",
        "assumptions": "Tratamos el mural como un rectángulo completo, sin contar la puerta que se abrió en su parte baja. Nota de 3 × 3 pulgadas, el tamaño típico.",
        "confidence": "Dato documentado + cálculo",
        "sources": [
          {
            "title": "Wikipedia · The Last Supper (Leonardo)",
            "url": "https://en.wikipedia.org/wiki/The_Last_Supper_(Leonardo)",
            "fact": "El mural mide 460 × 880 cm."
          },
          {
            "title": "Wikipedia · Post-it Note",
            "url": "https://en.wikipedia.org/wiki/Post-it_Note",
            "fact": "La nota Post-it típica mide 3 × 3 pulgadas, aunque hoy se venden muchos tamaños."
          }
        ],
        "image": {
          "src": "assets/piloto-2026-11-09-3.jpg",
          "alt": "La Última Cena de Leonardo en la pared del refectorio de Santa Maria delle Grazie, en Milán, con una puerta debajo que da idea de su tamaño",
          "credit": "Dimitris Kamaras from Athens, Greece",
          "url": "https://commons.wikimedia.org/wiki/File:Cenacolo_Vinciano,_Santuario_di_Santa_Maria_delle_Grazie,_Milano_(30824242905).jpg",
          "license": "CC BY 2.0",
          "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
        },
        "reasoning": {
          "heading": "Mural grande, nota pequeña",
          "steps": [
            "El mural ocupa la pared del fondo de un comedor de convento: unos 4 o 5 m de alto y casi 9 de ancho. Digamos 4,5 × 9 = 40 m².",
            "Una nota adhesiva tiene unos 7,5 cm de lado, algo menos de 60 cm². En un metro cuadrado caben unas 170: 40 × 170 ≈ 6.800 notas.",
            "Con los 460 × 880 cm medidos y notas de 7,62 cm salen 6.972 notas: unos 70 blocs de 100."
          ]
        },
        "calc": {
          "intro": "El mural es enorme; una nota adhesiva, un cuadradito de 7,6 cm.",
          "rows": [
            {
              "label": "Alto del mural",
              "value": "460 cm"
            },
            {
              "label": "Ancho del mural",
              "value": "× 880 cm"
            },
            {
              "label": "Superficie",
              "value": "= 404.800 cm²"
            },
            {
              "label": "Una nota de 7,62 × 7,62 cm",
              "value": "÷ 58,06 cm²"
            }
          ],
          "result": "Notas"
        }
      }
    ]
  },
  {
    "id": "2026-11-10",
    "name": "Martes",
    "theme": "Embarque, Teide y Bernabéu",
    "questions": [
      {
        "id": "piloto-v3-2026-11-10-1",
        "revision": 2,
        "verifiedAt": "2026-12-27",
        "category": "transporte",
        "tag": "Despegues por minuto",
        "title": "Mientras tardas un minuto en encontrar tu tarjeta de embarque, ¿cuántos pasajeros despegan en todo el mundo?",
        "detail": "Reparte por igual entre todos los minutos de 2026 los pasajeros que la IATA prevé para ese año. Cada vuelo que toma una persona cuenta como un pasajero, y nadie pierde el avión.",
        "unit": "pasajeros/min",
        "answer": 9516.742770167428,
        "math": "La IATA calcula 5.002 millones de pasajeros en 2026. Un año de 365 días tiene 525.600 minutos. 5.002.000.000 ÷ 525.600 ≈ 9.517 pasajeros por minuto.",
        "referenceExpression": "5002000000 ÷ (365 × 24 × 60)",
        "assumptions": "Es la estimación de la IATA publicada en diciembre de 2026; la cifra definitiva del año saldrá en 2027. Repartimos igual de día que de noche, aunque de madrugada despegan muchos menos.",
        "confidence": "Previsión oficial + cálculo",
        "sources": [
          {
            "title": "IATA · Industry Statistics (diciembre de 2026)",
            "url": "https://www.iata.org/en/iata-repository/pressroom/fact-sheets/industry-statistics/",
            "fact": "La IATA estima 5.002 millones de pasajeros en 2026, contando uno por cada tramo de vuelo."
          }
        ],
        "reasoning": {
          "heading": "Del año al minuto",
          "steps": [
            "En el mundo vuelan miles de millones de pasajeros al año; digamos 5.000 millones.",
            "Un año tiene unos 500.000 minutos (365 × 1.440). 5.000 millones ÷ 500.000 = 10.000 pasajeros por minuto.",
            "Con la estimación de la IATA, 5.002 millones, y 525.600 minutos salen 9.517 pasajeros por minuto: unos 159 cada segundo mientras rebuscas en el bolso."
          ]
        },
        "calc": {
          "intro": "Miles de millones de pasajeros al año, repartidos en los minutos que tiene un año.",
          "rows": [
            {
              "label": "Pasajeros al año",
              "value": "5.002.000.000",
              "source": 1
            },
            {
              "label": "Minutos en un año",
              "value": "÷ 525.600"
            }
          ],
          "result": "Pasajeros cada minuto"
        }
      },
      {
        "id": "piloto-v2-5",
        "revision": 2,
        "verifiedAt": "2026-11-09",
        "category": "naturaleza",
        "tag": "Alta cocina canaria",
        "title": "¿Cuántas tortillas apiladas necesitarías para alcanzar la altitud del Teide?",
        "detail": "Desde el nivel del mar, no desde el aparcamiento. Cada tortilla tiene 4 cm de grosor y ninguna se aplasta. La cebolla es irrelevante para este cálculo.",
        "unit": "tortillas",
        "answer": 92875,
        "math": "El IGN da una altitud de 3.715 m. A 0,04 m por tortilla: 3.715 ÷ 0,04 = 92.875 tortillas.",
        "assumptions": "Columna vertical ideal desde el nivel del mar. Los 4 cm son una condición del juego.",
        "confidence": "Dato documentado + modelo",
        "sources": [
          {
            "title": "CNIG / IGN · Parque Nacional del Teide",
            "url": "https://parquesnacionales.cnig.es/teide",
            "fact": "Altitud del pico: 3.715 metros."
          }
        ],
        "reasoning": {
          "heading": "La discusión sobre la cebolla no cambia la altura",
          "steps": [
            "Recuerda que el Teide llega a casi 4 km sobre el mar. Una tortilla alta puede medir unos pocos centímetros; hay que convertir ambos tamaños a la misma unidad.",
            "Con 4.000 m y tortillas de 4 cm, cada metro necesita 25 tortillas. Por tanto, 4.000 × 25 nos lleva a 100.000. Esa es la escala antes de afinar.",
            "El IGN sitúa la cumbre a 3.715 m. Dividir entre 0,04 da 92.875. Este es un apilamiento ideal desde el nivel del mar: desde la base visible de la montaña sería otra pregunta."
          ]
        },
        "referenceExpression": "3715 ÷ 0,04",
        "calc": {
          "intro": "Una tortilla gorda mide 4 cm; el Teide, casi cuatro kilómetros.",
          "rows": [
            {
              "label": "Altitud del Teide",
              "value": "3.715 m"
            },
            {
              "label": "Grosor de una tortilla",
              "value": "÷ 0,04 m"
            }
          ],
          "result": "Tortillas"
        }
      },
      {
        "id": "piloto-v2-6",
        "revision": 2,
        "verifiedAt": "2026-11-09",
        "category": "deportes",
        "tag": "El césped, con extra de queso",
        "title": "¿Cuántas pizzas medianas sumarían la misma superficie que el césped del Bernabéu?",
        "detail": "Pizzas de 32 cm de diámetro. Compara áreas, como si pudieras redistribuir la masa sin desperdicio. No hace falta resolver cómo encajar círculos.",
        "unit": "pizzas",
        "answer": 88778.61669344787,
        "math": "El terreno mide 105 × 68 m: 7.140 m². Una pizza ocupa π × 0,16² ≈ 0,0804 m². Harían falta unas 88.779 pizzas.",
        "assumptions": "Solo el terreno de juego. Superficie equivalente, sin considerar huecos entre círculos.",
        "confidence": "Dato documentado + modelo",
        "sources": [
          {
            "title": "LALIGA · historia del Santiago Bernabéu",
            "url": "https://www.laliga.com/es-US/noticias/historia-santiago-bernabeu-estadio-real-madrid",
            "fact": "Dimensiones del campo: 105 × 68 metros."
          }
        ],
        "reasoning": {
          "heading": "Una pizza no ocupa tanto como parece en la caja",
          "steps": [
            "Un campo grande de fútbol ronda 100 × 70 m: unos 7.000 m². Una pizza mediana tiene aproximadamente un tercio de metro de diámetro.",
            "Su radio ronda 0,16 m; al elevarlo al cuadrado y multiplicar por π salen unos 0,08 m². Harían falta alrededor de doce pizzas y media por metro cuadrado.",
            "El campo documentado mide 105 × 68 m. Con pizzas de 32 cm de diámetro: 7.140 ÷ (π × 0,16²) = 88.778,62. Son unas 89.000 pizzas de área equivalente. No estamos haciendo un empaquetado de círculos sin huecos."
          ]
        },
        "referenceExpression": "105 × 68 ÷ (π × 0,16²)",
        "calc": {
          "intro": "Un campo de fútbol frente a una pizza de 32 cm de diámetro.",
          "rows": [
            {
              "label": "Largo del césped",
              "value": "105 m"
            },
            {
              "label": "Ancho del césped",
              "value": "× 68 m"
            },
            {
              "label": "Superficie",
              "value": "= 7.140 m²"
            },
            {
              "label": "Una pizza (π × 0,16²)",
              "value": "÷ 0,0804 m²"
            }
          ],
          "result": "Pizzas"
        }
      }
    ]
  },
  {
    "id": "2026-11-11",
    "name": "Miércoles",
    "theme": "Versalles, Eiffel y Sagrada Família",
    "questions": [
      {
        "id": "piloto-v3-2026-11-11-1",
        "revision": 1,
        "verifiedAt": "2026-11-10",
        "category": "historia",
        "tag": "Hotel real",
        "title": "Durmiendo cada noche en una habitación distinta del Palacio de Versalles, ¿cuántos años tardarías en repetir?",
        "detail": "Cada noche duermes en una estancia distinta del palacio, del Salón de los Espejos al último cuarto de servicio, sin repetir ninguna. Desayuno en los jardines, si te dejan.",
        "unit": "años",
        "answer": 6.301369863013699,
        "math": "El palacio tiene unas 2.300 estancias. Una por noche: 2.300 ÷ 365 ≈ 6,3 años.",
        "referenceExpression": "2300 ÷ 365",
        "assumptions": "Contamos todas las estancias, no solo dormitorios, y la cifra es aproximada. Años de 365 días.",
        "confidence": "Dato aproximado + cálculo",
        "sources": [
          {
            "title": "Wikipedia · Palace of Versailles",
            "url": "https://en.wikipedia.org/wiki/Palace_of_Versailles",
            "fact": "El palacio tiene unas 2.300 estancias, de las que unas 1.000 pertenecen al Museo Nacional de Historia de Francia."
          }
        ],
        "reasoning": {
          "heading": "Estancias entre noches del año",
          "steps": [
            "Versalles es gigantesco: no tiene cientos de estancias, sino miles. Digamos 2.000.",
            "2.000 ÷ 365 ≈ 5,5 años.",
            "Con las 2.300 estancias que se le atribuyen salen 6,3 años. Si solo durmieras en las unas 1.000 del museo, acabarías en menos de tres años."
          ]
        },
        "calc": {
          "intro": "Una habitación por noche, 365 noches al año.",
          "rows": [
            {
              "label": "Estancias del palacio",
              "value": "2.300"
            },
            {
              "label": "Noches en un año",
              "value": "÷ 365"
            }
          ],
          "result": "Años"
        }
      },
      {
        "id": "piloto-v2-8",
        "revision": 2,
        "verifiedAt": "2026-11-17",
        "category": "arquitectura",
        "tag": "París en material de oficina",
        "title": "¿Cuántos clips pesarían lo mismo que la estructura metálica de la torre Eiffel?",
        "detail": "Todo el hierro de la torre, expresado en clips de 1 gramo. La papelería te pregunta si quieres bolsa.",
        "unit": "clips",
        "answer": 7300000000,
        "math": "La estructura metálica pesa unas 7.300 toneladas. Una tonelada son un millón de gramos: 7.300 millones de clips de 1 g.",
        "assumptions": "Solo la estructura metálica; no el peso total con instalaciones. Clip ideal de 1 g.",
        "confidence": "Dato documentado + modelo",
        "sources": [
          {
            "title": "Tour Eiffel · La torre en cifras",
            "url": "https://www.toureiffel.paris/en/the-monument/key-figures",
            "fact": "La estructura metálica pesa 7.300 toneladas; la torre en conjunto pesa 10.100 toneladas."
          }
        ],
        "reasoning": {
          "heading": "La estructura parece ligera, pero suma miles de toneladas",
          "steps": [
            "La torre es una celosía, así que estimarla como un bloque lleno de hierro daría un disparate. Aun con tantos huecos, esperar miles de toneladas tiene sentido.",
            "Si pruebas con 7.000 toneladas, cada tonelada equivale a un millón de clips de un gramo. Basta añadir seis ceros: ya estamos en miles de millones.",
            "La fuente oficial da 7.300 toneladas para la estructura metálica. Eso equivale a 7.300.000.000 clips de 1 g. Ascensores, tiendas y otras instalaciones pertenecen al peso total de la torre, que aquí no contamos."
          ]
        },
        "referenceExpression": "7300 × 1000000",
        "calc": {
          "intro": "Un clip pesa un gramo; la torre, miles de toneladas.",
          "rows": [
            {
              "label": "Hierro de la torre",
              "value": "7.300 t",
              "source": 1
            },
            {
              "label": "Gramos en una tonelada",
              "value": "× 1.000.000"
            },
            {
              "label": "Un clip",
              "value": "÷ 1 g"
            }
          ],
          "result": "Clips"
        }
      },
      {
        "id": "piloto-v2-9",
        "revision": 2,
        "verifiedAt": "2026-11-17",
        "category": "lugares",
        "tag": "Arquitectura de emergencia",
        "title": "¿Cuántos rollos de papel higiénico apilados alcanzarían la punta de la Sagrada Família?",
        "detail": "De pie, uno sobre otro, con 10 cm de altura por rollo. Es la compra de pánico más arquitectónica de Barcelona.",
        "unit": "rollos",
        "answer": 1725,
        "math": "La torre de Jesucristo alcanza 172,5 m. A 0,10 m por rollo, hacen falta 1.725 rollos.",
        "assumptions": "Altura de proyecto de la torre principal, incluida la cruz. Rollos ideales de 10 cm de ancho, sin aplastamiento.",
        "confidence": "Dimensión documentada + modelo",
        "sources": [
          {
            "title": "Sagrada Família · Construcción de la torre de Jesús",
            "url": "https://blog.sagradafamilia.org/en/phases-construction-jesus-tower/",
            "fact": "Al instalar el brazo superior de la cruz, la torre alcanzó su altura de 172,5 metros."
          }
        ],
        "image": {
          "src": "assets/question-9.jpg",
          "alt": "Fotografía de referencia: Sagrada Família",
          "credit": "Canaan",
          "url": "https://commons.wikimedia.org/wiki/File:SF_maig_2_cropped.jpg",
          "license": "CC BY-SA 4.0",
          "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
        },
        "reasoning": {
          "heading": "Piensa en cuántos rollos forman un metro",
          "steps": [
            "La torre principal de la basílica está en la escala de un edificio de muchas decenas de plantas: más de cien metros, pero no un kilómetro.",
            "Un rollo de pie tiene aproximadamente el ancho de una mano. Si tomas 10 cm de altura, necesitas diez rollos por metro. Una primera apuesta de 170 m daría 1.700 rollos.",
            "La altura de proyecto, incluida la cruz, es 172,5 m. A 0,10 m por rollo, el modelo da 1.725. Los rollos reales varían de ancho y además se aplastarían: ambas cosas quedan fuera del apilamiento ideal."
          ]
        },
        "referenceExpression": "172,5 ÷ 0,1",
        "calc": {
          "intro": "Un rollo mide unos 10 cm de alto; la torre más alta, 172,5 m.",
          "rows": [
            {
              "label": "Torre de Jesucristo",
              "value": "172,5 m",
              "source": 1
            },
            {
              "label": "Alto de un rollo",
              "value": "÷ 0,1 m"
            }
          ],
          "result": "Rollos"
        }
      }
    ]
  },
  {
    "id": "2026-11-12",
    "name": "Jueves",
    "theme": "Croquetas, A380 y LEGO",
    "questions": [
      {
        "id": "piloto-v2-10",
        "revision": 2,
        "verifiedAt": "2026-11-09",
        "category": "espacio",
        "tag": "La tapa más larga",
        "title": "¿Cuántas croquetas en fila unirían el centro de la Tierra con el centro de la Luna?",
        "detail": "Croquetas de 12 cm, punta con punta. Usa la distancia media entre los centros. Ni una para probar la bechamel.",
        "unit": "croquetas",
        "answer": 3203333333.3333335,
        "math": "La distancia media es 384.400 km = 384.400.000 m. Dividida entre 0,12 m: aproximadamente 3.203 millones de croquetas.",
        "assumptions": "Distancia entre centros, no entre superficies. Longitud de 12 cm por croqueta fijada para el juego.",
        "confidence": "Dato astronómico + modelo",
        "sources": [
          {
            "title": "NASA JPL · definición de distancia lunar",
            "url": "https://ssd.jpl.nasa.gov/glossary/LD.html",
            "fact": "Una distancia lunar de referencia equivale a 384.400 km."
          }
        ],
        "reasoning": {
          "heading": "Aquí los kilómetros engañan si no los pasas a metros",
          "steps": [
            "La Luna está a varios cientos de miles de kilómetros. Una croqueta cabe en una mano: del orden de una décima de metro. Hay muchísimas croquetas en un solo kilómetro.",
            "Con una distancia redonda de 400.000 km y croquetas de 10 cm, salen 10.000 croquetas por kilómetro. La multiplicación lleva a unos 4.000 millones.",
            "Afinando a 384.400 km entre centros y 12 cm por croqueta, obtenemos 3.203.333.333,33 croquetas equivalentes. Que la distancia sea entre centros importa: una fila solo entre las superficies sería algo más corta."
          ]
        },
        "referenceExpression": "384400 × 1000 ÷ 0,12",
        "calc": {
          "intro": "Una croqueta mide 12 cm; la Luna está a 384.400 km.",
          "rows": [
            {
              "label": "Distancia a la Luna",
              "value": "384.400 km"
            },
            {
              "label": "Metros en un kilómetro",
              "value": "× 1.000"
            },
            {
              "label": "Una croqueta",
              "value": "÷ 0,12 m"
            }
          ],
          "result": "Croquetas"
        }
      },
      {
        "id": "piloto-v2-11",
        "revision": 2,
        "verifiedAt": "2026-11-17",
        "category": "transporte",
        "tag": "Un baño antes de despegar",
        "title": "¿Cuántas bañeras podrías llenar con el combustible que cabe en un Airbus A380?",
        "detail": "Bañeras de 150 litros, llenas hasta arriba. Compara volúmenes: nadie va a bañarse en queroseno.",
        "unit": "bañeras",
        "answer": 2133.3333333333335,
        "math": "Redondeamos la capacidad utilizable de la ficha EASA a 320.000 litros. Una bañera del juego tiene 150 L: 320.000 ÷ 150 ≈ 2.133.",
        "assumptions": "Redondeamos a 320.000 L y suponemos que cada bañera se llena con 150 L. Una bañera real y la cantidad de combustible que lleva un avión pueden variar.",
        "confidence": "Dato del fabricante + modelo",
        "sources": [
          {
            "title": "EASA · Certificado de tipo del Airbus A380, § 3.3",
            "url": "https://www.easa.europa.eu/en/downloads/7309/en",
            "fact": "El certificado de 2026 lista 324.339 litros de combustible utilizable, incluidos 793 litros en los sistemas. Redondeamos a 320.000 L para esta estimación."
          }
        ],
        "reasoning": {
          "heading": "La capacidad del tanque no es lo que siempre lleva",
          "steps": [
            "El certificado de EASA da 324.339 L utilizables con los sistemas incluidos. Para estimar redondeamos a 320.000 L. Si usaras el dato sin redondear, saldrían unas 2.162 bañeras, en vez de 2.133.",
            "Cada 1.000 litros equivalen a 1 m³. El tanque equivale a 320 m³ y una bañera de 150 litros a 0,15 m³. El cociente equivale a unas 2.133 bañeras.",
            "Comprueba con números fáciles: 2.000 bañeras de 150 L necesitarían 300.000 L. Los 20.000 L restantes darían para unas 133 más."
          ]
        },
        "referenceExpression": "320000 ÷ 150",
        "calc": {
          "intro": "Redondeamos la capacidad de combustible utilizable y la comparamos con una bañera de 150 litros.",
          "rows": [
            {
              "label": "Combustible utilizable redondeado",
              "value": "≈ 320.000 L",
              "source": 1
            },
            {
              "label": "Agua que cabe en una bañera del juego",
              "value": "÷ 150 L",
              "assumed": true
            }
          ],
          "result": "Bañeras"
        }
      },
      {
        "id": "piloto-v2-12",
        "revision": 2,
        "verifiedAt": "2026-11-17",
        "category": "cultura",
        "tag": "Seis piezas, una vida",
        "title": "Si probaras una construcción distinta con seis piezas LEGO cada segundo, ¿cuántos años necesitarías para verlas todas?",
        "detail": "Seis ladrillos 2 × 4 del mismo color, unidos de las formas habituales que cuenta LEGO House. Sin repetir y sin dormir. Años de 365 días.",
        "unit": "años",
        "answer": 29.01775003170979,
        "math": "LEGO publica 915.103.765 combinaciones con seis ladrillos de 2 × 4. A una por segundo son 915.103.765 segundos; al dividir entre 31.536.000 segundos al año resultan unos 29 años.",
        "assumptions": "Es el recuento estándar de construcciones conectadas con seis ladrillos iguales, no una enumeración con ángulos arbitrarios.",
        "confidence": "Recuento documentado + modelo",
        "sources": [
          {
            "title": "LEGO · The stud and tube principle",
            "url": "https://www.lego.com/en-us/history/articles/d-the-stud-and-tube-principle",
            "fact": "LEGO cuenta 915.103.765 formas de combinar seis ladrillos de tamaño 2 × 4."
          }
        ],
        "reasoning": {
          "heading": "El problema es recorrer todas las combinaciones",
          "steps": [
            "LEGO da el número para seis ladrillos de 2 × 4. Cambiar su posición relativa, el giro o los puntos de encaje abre configuraciones distintas; no estamos contando solo torres.",
            "Un año de 365 días tiene 31.536.000 segundos. A una configuración por segundo podrías probar unos 31,5 millones cada año.",
            "Treinta años a ese ritmo darían para unos 946 millones, algo más que el total de LEGO. Si cada configuración llevara dos segundos, el tiempo subiría a unos 58 años."
          ]
        },
        "referenceExpression": "915103765 ÷ (365 × 24 × 3600)",
        "calc": {
          "intro": "Convertimos las combinaciones publicadas por LEGO en años a una prueba por segundo.",
          "rows": [
            {
              "label": "Combinaciones de seis ladrillos 2 × 4",
              "value": "915.103.765",
              "source": 1
            },
            {
              "label": "Combinaciones probadas por segundo",
              "value": "÷ 1/s",
              "assumed": true
            },
            {
              "label": "Segundos en un año de 365 días",
              "value": "÷ (365 × 24 × 3.600)"
            }
          ],
          "result": "Años"
        }
      }
    ]
  },
  {
    "id": "2026-11-13",
    "name": "Viernes",
    "theme": "Rubik, Tomatina y cerveza",
    "questions": [
      {
        "id": "piloto-v2-13",
        "revision": 2,
        "verifiedAt": "2026-11-09",
        "category": "tecnologia",
        "tag": "La paciencia tampoco basta",
        "title": "Un ordenador revisa mil millones de posiciones del cubo de Rubik por segundo. ¿Cuántos años tardaría en verlas todas?",
        "detail": "Cubo clásico 3 × 3, solo posiciones alcanzables girando sus caras, sin repeticiones. Quizá sea mejor aprender un algoritmo. Años de 365 días.",
        "unit": "años",
        "answer": 1371.512026715178,
        "math": "Hay 43.252.003.274.489.856.000 posiciones legales. A 1.000 millones por segundo: unos 1.371,5 años.",
        "assumptions": "Enumeración exhaustiva ideal, sin coste adicional de cálculo. No es el tiempo necesario para resolver un cubo.",
        "confidence": "Recuento matemático + modelo",
        "sources": [
          {
            "title": "Imperial College London · proyecto sobre el cubo de Rubik",
            "url": "https://www.doc.ic.ac.uk/teaching/distinguished-projects/2015/l.hoang.pdf",
            "fact": "El espacio de estados tiene 43.252.003.274.489.856.000 posiciones."
          }
        ],
        "reasoning": {
          "heading": "Mil millones por segundo sigue siendo poco para esta escala",
          "steps": [
            "Un cubo parece pequeño, pero puedes permutar y orientar muchas piezas. No basta con multiplicar seis caras: cada giro reorganiza posiciones que interactúan entre sí.",
            "El número de estados legales ronda 4,3 × 10¹⁹. Incluso a 10⁹ por segundo quedan unos 4,3 × 10¹⁰ segundos. Como un año tiene unos 3,15 × 10⁷, esperamos algo más de mil años.",
            "El recuento exacto de estados es 43.252.003.274.489.856.000. El modelo da 1.371,512 años. Esa es una búsqueda exhaustiva imaginaria; resolver un cubo concreto no requiere visitar todas las posiciones."
          ]
        },
        "referenceExpression": "43252003274489856000 ÷ 1000000000 ÷ (365 × 24 × 3600)",
        "calc": {
          "intro": "El cubo tiene trillones de posiciones; el ordenador revisa mil millones por segundo.",
          "rows": [
            {
              "label": "Posiciones del cubo",
              "value": "4,3 × 10¹⁹"
            },
            {
              "label": "Posiciones por segundo",
              "value": "÷ 1.000.000.000"
            },
            {
              "label": "Segundos en un año",
              "value": "÷ 31.536.000"
            }
          ],
          "result": "Años"
        }
      },
      {
        "id": "piloto-v2-15",
        "revision": 2,
        "verifiedAt": "2026-12-27",
        "category": "cultura",
        "tag": "Gazpacho para todo el barrio",
        "title": "¿Cuántos litros de gazpacho permitirían preparar los tomates de la Tomatina de 2024?",
        "detail": "Modelo de receta: medio kilo de tomates por litro de gazpacho final. Imagina tomates aptos para cocinar y cero desperdicio; los de la fiesta no se destinan al consumo.",
        "unit": "litros",
        "answer": 240000,
        "math": "La noticia de ese día cifra los tomates en 120.000 kg. A 0,5 kg por litro final: 240.000 litros de gazpacho.",
        "assumptions": "Receta ideal elegida para el cálculo. No describe un aprovechamiento real de los tomates usados en la batalla.",
        "confidence": "Cifra de edición + modelo",
        "sources": [
          {
            "title": "Europa Press, en Valencia Plaza · La Tomatina vuelve a teñir de rojo Buñol en su 77 edición",
            "url": "https://valenciaplaza.com/tomatina-vuelve-tenir-rojo-bunol-77-edicion",
            "fact": "En la edición del 28 de agosto de 2024 se lanzaron más de 120.000 kg de tomate, que pagó la Diputación de Valencia."
          }
        ],
        "reasoning": {
          "heading": "Un camión de tomates ya sugiere toneladas",
          "steps": [
            "En la Tomatina no hablamos de unas cajas de mercado: hay varios camiones. Apostar por decenas o cientos de toneladas es una forma sensata de arrancar.",
            "Si imaginas 100 toneladas y medio kilo de tomates por litro final de gazpacho, cada kilo daría dos litros. Por tanto, unos 100.000 kg llevarían a 200.000 litros.",
            "La información de la edición de 2024 cifra los tomates en 120.000 kg. Bajo nuestra receta ideal de 0,5 kg por litro, salen 240.000 L. Es una comparación: los tomates usados en la fiesta no se reutilizan para cocinar."
          ]
        },
        "referenceExpression": "120000 ÷ 0,5",
        "calc": {
          "intro": "Con medio kilo de tomate sale un litro de gazpacho.",
          "rows": [
            {
              "label": "Tomates lanzados",
              "value": "120.000 kg",
              "source": 1
            },
            {
              "label": "Tomate por litro",
              "value": "÷ 0,5 kg",
              "assumed": true
            }
          ],
          "result": "Litros de gazpacho"
        }
      },
      {
        "id": "piloto-v3-2026-11-13-3",
        "revision": 1,
        "verifiedAt": "2026-12-27",
        "category": "comida",
        "tag": "Ronda mundial",
        "title": "¿Cuántas piscinas olímpicas llenaría la cerveza que se bebe en el mundo en un solo día?",
        "detail": "Toma toda la cerveza que se bebió en el planeta en 2024 y repártela por igual entre sus 366 días (fue bisiesto). Piscina olímpica de 50 × 25 × 2 m. La espuma no rebosa.",
        "unit": "piscinas",
        "answer": 212.15300546448088,
        "math": "Kirin estima 194,12 millones de kilolitros de cerveza en 2024: 194.120 millones de litros. Entre 366 días salen unos 530 millones de litros diarios. Una piscina olímpica tiene 2,5 millones de litros. 530,4 ÷ 2,5 ≈ 212 piscinas.",
        "referenceExpression": "194120000 × 1000 ÷ 366 ÷ 2500000",
        "assumptions": "Consumo repartido igual cada día, aunque en verano y en fin de semana se bebe más. Piscina con 2 m de fondo, la medida habitual para comparar volúmenes.",
        "confidence": "Dato documentado + cálculo",
        "sources": [
          {
            "title": "Kirin Holdings · Global Beer Consumption by Country in 2024",
            "url": "https://www.kirinholdings.com/en/newsroom/release/2025/1222_01.html",
            "fact": "El consumo mundial de cerveza alcanzó unos 194,12 millones de kilolitros en 2024, un 0,5 % más que el año anterior."
          },
          {
            "title": "Wikipedia · Olympic-size swimming pool",
            "url": "https://en.wikipedia.org/wiki/Olympic-size_swimming_pool",
            "fact": "Con 50 × 25 m y 2 m de fondo, una piscina olímpica contiene 2.500.000 litros."
          }
        ],
        "reasoning": {
          "heading": "Del año al día, del día a la piscina",
          "steps": [
            "En el mundo se beben cientos de miles de millones de litros de cerveza al año; digamos 200.000 millones.",
            "Entre 365 días son unos 550 millones de litros diarios. Una piscina olímpica tiene 2,5 millones de litros: unas 220 piscinas.",
            "Con los 194,12 millones de kilolitros de Kirin para 2024 salen 212 piscinas olímpicas cada día: una nueva cada siete minutos."
          ]
        },
        "calc": {
          "intro": "Primero la cerveza de un día; luego, cuántas piscinas llena.",
          "rows": [
            {
              "label": "Cerveza al año",
              "value": "194.120.000.000 L"
            },
            {
              "label": "Días de 2024",
              "value": "÷ 366"
            },
            {
              "label": "Cerveza al día",
              "value": "= 530.000.000 L"
            },
            {
              "label": "Una piscina olímpica",
              "value": "÷ 2.500.000 L"
            }
          ],
          "result": "Piscinas"
        }
      }
    ]
  },
  {
    "id": "2026-11-14",
    "name": "Sábado",
    "theme": "Alejandría, caracol y Nintendo DS",
    "questions": [
      {
        "id": "piloto-v3-2026-11-14-1",
        "revision": 1,
        "verifiedAt": "2026-12-27",
        "category": "historia",
        "tag": "Biblioteca infinita",
        "title": "Leyendo un rollo por semana, ¿cuántos años tardarías en leer la Biblioteca de Alejandría que soñaba Ptolomeo II?",
        "detail": "Toma la cifra de rollos que, según la tradición, Ptolomeo II se propuso reunir. Un rollo por semana, 52 al año, sin vacaciones ni rollos repetidos.",
        "unit": "años",
        "answer": 9615.384615384615,
        "math": "Según la tradición, Ptolomeo II se fijó como objetivo reunir 500.000 rollos. A un rollo por semana, 52 al año: 500.000 ÷ 52 ≈ 9.615 años.",
        "referenceExpression": "500000 ÷ 52",
        "assumptions": "Nadie sabe cuántos rollos tuvo de verdad: las estimaciones van de 40.000 a 700.000. Con 40.000 tardarías unos 769 años.",
        "confidence": "Cifra tradicional + cálculo",
        "sources": [
          {
            "title": "Wikipedia · Library of Alexandria",
            "url": "https://en.wikipedia.org/wiki/Library_of_Alexandria",
            "fact": "Se dice que Ptolomeo II Filadelfo fijó como objetivo reunir 500.000 rollos; las estimaciones de lo que llegó a guardar van de 40.000 a 700.000."
          }
        ],
        "reasoning": {
          "heading": "Rollos entre semanas",
          "steps": [
            "Nadie sabe cuántos rollos tuvo la biblioteca más famosa de la Antigüedad, pero la tradición habla de cientos de miles. Para un rey que soñaba a lo grande, digamos medio millón.",
            "Al año lees unos 50: 500.000 ÷ 50 = 10.000 años.",
            "Con 500.000 rollos y 52 semanas exactas salen 9.615 años. Si hubieras empezado cuando se fundó la biblioteca, hace unos 2.300 años, aún no habrías leído ni la cuarta parte."
          ]
        },
        "calc": {
          "intro": "Un rollo por semana son 52 al año.",
          "rows": [
            {
              "label": "Rollos que quería reunir",
              "value": "500.000",
              "source": 1
            },
            {
              "label": "Rollos al año",
              "value": "÷ 52"
            }
          ],
          "result": "Años"
        }
      },
      {
        "id": "piloto-v2-17",
        "revision": 2,
        "verifiedAt": "2026-11-09",
        "category": "naturaleza",
        "tag": "Atasco a otra velocidad",
        "title": "¿Cuántos años tardaría un caracol en recorrer el canal de Suez de punta a punta?",
        "detail": "Nuestro caracol avanza sin parar a 4 metros por hora por un camino de la misma longitud que el canal. Tiene prioridad sobre los portacontenedores. Años de 365 días.",
        "unit": "años",
        "answer": 5.516552511415525,
        "math": "La Autoridad del Canal publica 193,30 km de longitud. 193.300 m ÷ 4 m/h = 48.325 horas, unos 5,52 años.",
        "assumptions": "Los 4 m/h son una condición ideal del reto, no una velocidad universal de los caracoles.",
        "confidence": "Longitud oficial + modelo",
        "sources": [
          {
            "title": "Suez Canal Authority · características del canal",
            "url": "https://www.suezcanal.gov.eg/English/About/SuezCanal/Pages/CanalCharacteristics.aspx",
            "fact": "Longitud total: 193,30 km."
          }
        ],
        "reasoning": {
          "heading": "Primero transforma el canal en una carretera muy larga",
          "steps": [
            "El canal cruza un istmo entero. Pensar en unos doscientos kilómetros es bastante más razonable que imaginar un canal urbano corto.",
            "Para un caracol a 4 m por hora, recorrer un kilómetro exige 250 horas: más de diez días sin parar. Multiplicar eso por unos 200 km lleva a varios años.",
            "La longitud oficial es 193,30 km. Son 193.300 ÷ 4 = 48.325 horas; dividido entre 8.760 horas al año da 5,5166 años. La velocidad del caracol es una condición ideal del modelo, no una constante biológica."
          ]
        },
        "referenceExpression": "193300 ÷ 4 ÷ (365 × 24)",
        "calc": {
          "intro": "Un caracol avanza unos 4 metros por hora, sin parar.",
          "rows": [
            {
              "label": "Largo del canal",
              "value": "193.300 m"
            },
            {
              "label": "Velocidad del caracol",
              "value": "÷ 4 m/h"
            },
            {
              "label": "Horas en marcha",
              "value": "= 48.325 h"
            },
            {
              "label": "Horas en un año",
              "value": "÷ 8.760"
            }
          ],
          "result": "Años"
        }
      },
      {
        "id": "piloto-v2-18",
        "revision": 2,
        "verifiedAt": "2026-11-09",
        "category": "tecnologia",
        "tag": "Una partida bastante concurrida",
        "title": "Si encendieras todas las Nintendo DS vendidas, ¿cuántas personas podrían jugar a la vez?",
        "detail": "Una persona por consola. Incluye toda la familia Nintendo DS y supone que todas siguen funcionando. La Nintendo 3DS pertenece a otra familia.",
        "unit": "personas",
        "answer": 154020000,
        "math": "Nintendo registra 154,02 millones de consolas de la familia DS vendidas. Una por persona: 154.020.000 jugadores.",
        "assumptions": "No son usuarios activos ni consolas todavía en uso; es una situación hipotética con ventas históricas acumuladas.",
        "confidence": "Ventas históricas del fabricante",
        "sources": [
          {
            "title": "Nintendo · unidades de hardware vendidas",
            "url": "https://www.nintendo.co.jp/ir/en/finance/hard_soft/index.html",
            "fact": "Ventas acumuladas de Nintendo DS: 154,02 millones de unidades."
          }
        ],
        "reasoning": {
          "heading": "La pista útil es cuántas generaciones llegaron a tener una",
          "steps": [
            "La DS fue una consola de masas y estuvo muchos años a la venta. Si comparas mentalmente grandes mercados y años de ventas, decenas o cientos de millones es una apuesta plausible.",
            "Una primera cuenta podría ser unos 15 millones de unidades anuales durante una década: alrededor de 150 millones. No hace falta recordar la cifra exacta para acertar la escala.",
            "Nintendo informa de 154,02 millones de consolas de la familia DS vendidas. A una persona por consola, son 154.020.000 jugadores hipotéticos. No contamos 3DS ni afirmamos que todas esas consolas sigan funcionando."
          ]
        },
        "referenceExpression": "154020000 × 1",
        "calc": {
          "intro": "Una consola por persona.",
          "rows": [
            {
              "label": "Consolas DS vendidas",
              "value": "154.020.000"
            },
            {
              "label": "Jugadores por consola",
              "value": "× 1"
            }
          ],
          "result": "Personas"
        }
      }
    ]
  },
  {
    "id": "2026-11-15",
    "name": "Domingo",
    "theme": "Océanos, Bad Bunny y espressos",
    "questions": [
      {
        "id": "piloto-v2-20",
        "revision": 2,
        "verifiedAt": "2026-12-27",
        "category": "naturaleza",
        "tag": "El grifo que nadie cerró",
        "title": "¿Cuántos años tardaría un grifo en llenar todos los océanos de la Tierra?",
        "detail": "Un grifo de 10 litros por minuto, sin parar y sin evaporación. Si sales a hacer un recado, te da tiempo. Años de 365 días.",
        "unit": "años",
        "answer": 253995433789954.34,
        "math": "NOAA estima unos 1.335 millones de km³ de agua oceánica. Cada km³ equivale a un billón de litros. A 10 L/min, serían unos 254 billones de años.",
        "assumptions": "Modelo de volumen fijo. El caudal de 10 L/min es una condición del reto; no describe cómo se formaron los océanos.",
        "confidence": "Estimación científica + modelo",
        "sources": [
          {
            "title": "NOAA · How much water is in the ocean?",
            "url": "https://oceanservice.noaa.gov/facts/oceanwater.html",
            "fact": "Estima que en los océanos hay 1.335.000.000 km³ de agua."
          }
        ],
        "reasoning": {
          "heading": "Un océano se estima por superficie y profundidad",
          "steps": [
            "La superficie marina se mide en cientos de millones de km² y su profundidad media en unos pocos kilómetros. Multiplicar ambas escalas lleva a alrededor de mil millones de km³.",
            "Cada km³ contiene un billón de litros. Un grifo de 10 L/min aporta unos cinco millones de litros al año. El cociente ya apunta a cientos de billones de años.",
            "NOAA estima 1.335 millones de km³ de agua oceánica. Pasados a litros y divididos entre el caudal anual, resultan unos 253,995 billones de años. Esto solo compara volúmenes; no explica el origen de los océanos."
          ]
        },
        "referenceExpression": "1335000000 × 10^12 ÷ (10 × 60 × 24 × 365)",
        "calc": {
          "intro": "Los océanos tienen más de mil millones de km³; un grifo echa 10 litros por minuto.",
          "rows": [
            {
              "label": "Agua de los océanos",
              "value": "1.335.000.000 km³",
              "source": 1
            },
            {
              "label": "Litros en un km³",
              "value": "× 1.000.000.000.000"
            },
            {
              "label": "Litros por minuto del grifo",
              "value": "÷ 10",
              "assumed": true
            },
            {
              "label": "Minutos en un año",
              "value": "÷ 525.600"
            }
          ],
          "result": "Años"
        }
      },
      {
        "id": "piloto-v3-2026-11-15-2",
        "revision": 1,
        "verifiedAt": "2026-11-10",
        "category": "dinero",
        "tag": "Minuto de oro",
        "title": "¿Cuántos dólares recaudaba Bad Bunny por cada minuto de concierto en su gira World's Hottest Tour?",
        "detail": "Reparte la taquilla de toda la gira de 2022 entre sus 43 conciertos, y cada concierto entre dos horas y media de show. Los minutos de perreo no cotizan aparte.",
        "unit": "dólares/min",
        "answer": 48682.17054263566,
        "math": "La gira recaudó más de 314 millones de dólares en 43 conciertos: unos 7,3 millones por noche. Cada show duraba unas dos horas y media, 150 minutos. 314.000.000 ÷ 43 ÷ 150 ≈ 48.682 dólares por minuto.",
        "referenceExpression": "314000000 ÷ 43 ÷ 150",
        "assumptions": "Usamos la cifra de Billboard de 2022 y la duración de un concierto concreto (Phoenix); otros pudieron durar algo más o menos. Solo taquilla, sin mercancía ni patrocinios.",
        "confidence": "Dato documentado + modelo",
        "sources": [
          {
            "title": "Wikipedia · World's Hottest Tour",
            "url": "https://en.wikipedia.org/wiki/World%27s_Hottest_Tour",
            "fact": "Según Billboard, fue la tercera gira más taquillera de 2022, con más de 314 millones de dólares en 43 conciertos y unos 1,9 millones de entradas."
          },
          {
            "title": "The Arizona Republic (vía Yahoo News) · Bad Bunny en Phoenix",
            "url": "https://www.yahoo.com/news/why-bad-bunny-popular-downtown-150323765.html",
            "fact": "El concierto del World's Hottest Tour en el Chase Field de Phoenix (septiembre de 2022) fue un set de dos horas y media."
          }
        ],
        "reasoning": {
          "heading": "Taquilla entre conciertos entre minutos",
          "steps": [
            "Las giras de estadio recaudan cientos de millones; digamos 300 millones en unos 40 conciertos: 7,5 millones por noche.",
            "Un concierto de estadio dura unas dos horas y media, 150 minutos: 7,5 millones ÷ 150 = 50.000 dólares por minuto.",
            "Con los 314 millones de Billboard y 43 conciertos salen 48.682 dólares por minuto: unos 800 dólares por segundo de canción."
          ]
        },
        "calc": {
          "intro": "La recaudación de la gira, repartida por concierto y por minuto.",
          "rows": [
            {
              "label": "Recaudación de la gira",
              "value": "314.000.000 $"
            },
            {
              "label": "Conciertos",
              "value": "÷ 43"
            },
            {
              "label": "Por concierto",
              "value": "= 7.300.000 $"
            },
            {
              "label": "Minutos por concierto",
              "value": "÷ 150"
            }
          ],
          "result": "Dólares por minuto"
        }
      },
      {
        "id": "piloto-v3-2026-11-15-3",
        "revision": 1,
        "verifiedAt": "2026-12-27",
        "category": "comida",
        "tag": "Piscina con cafeína",
        "title": "¿Cuántos espressos harían falta para llenar una piscina olímpica?",
        "detail": "Piscina olímpica de 50 × 25 m y 2 m de fondo, llena solo de espressos italianos de 25 ml, crema incluida. No se recomienda nadar en ella antes de dormir.",
        "unit": "espressos",
        "answer": 100000000,
        "math": "Una piscina olímpica de 50 × 25 × 2 m contiene 2.500 m³, 2.500.000 litros. Un espresso italiano certificado tiene 25 ml (0,025 L). 2.500.000 ÷ 0,025 = 100 millones de espressos.",
        "referenceExpression": "50 × 25 × 2 × 1000 ÷ 0,025",
        "assumptions": "Piscina con 2 m de fondo, la medida habitual para comparar volúmenes. Con los 2,5 m que hoy se exigen en unos Juegos Olímpicos harían falta 125 millones. El volumen del espresso admite ± 2,5 ml.",
        "confidence": "Dato documentado + cálculo",
        "sources": [
          {
            "title": "Wikipedia · Olympic-size swimming pool",
            "url": "https://en.wikipedia.org/wiki/Olympic-size_swimming_pool",
            "fact": "Con 50 × 25 m y 2 m de fondo, una piscina olímpica contiene 2.500.000 litros."
          },
          {
            "title": "Wikipedia · Espresso",
            "url": "https://en.wikipedia.org/wiki/Espresso",
            "fact": "El Istituto Nazionale Espresso Italiano fija un volumen en taza de 25 ± 2,5 ml, crema incluida."
          },
          {
            "title": "World Aquatics · Event Certification Swimming",
            "url": "https://resources.fina.org/fina/document/2025/11/04/519bd3d7-d991-45ba-9efb-b624d2d5dc36/WA-Event-Certification-Swimming.pdf",
            "fact": "Las piscinas de 50 m de los Juegos Olímpicos y los Mundiales deben tener al menos 2,5 m de fondo."
          }
        ],
        "reasoning": {
          "heading": "Litros de piscina entre sorbos",
          "steps": [
            "Una piscina olímpica mide 50 × 25 m y unos 2 m de fondo: 2.500 m³, es decir, 2,5 millones de litros.",
            "Un espresso es un sorbo de unos 25 ml: caben 40 en un litro. 2,5 millones × 40 = 100 millones.",
            "Con las medidas del Istituto Nazionale Espresso Italiano salen 100 millones de espressos: tomando uno al día tardarías unos 274.000 años en vaciarla."
          ]
        },
        "calc": {
          "intro": "Una piscina olímpica tiene 2,5 millones de litros; un espresso, 25 ml.",
          "rows": [
            {
              "label": "Piscina de 50 × 25 × 2 m",
              "value": "2.500 m³"
            },
            {
              "label": "Litros en un m³",
              "value": "× 1.000"
            },
            {
              "label": "Un espresso",
              "value": "÷ 0,025 L"
            }
          ],
          "result": "Espressos"
        }
      }
    ]
  }
];
