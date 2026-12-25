# PayoLocke Z · Nuzlocke Tracker de Pokémon Z

Web para seguir **un Nuzlocke compartido** del fan game **Pokémon Z**
de [LostieFan Games](https://lostiefangames.blogspot.com/p/pokemon-z.html): todo el grupo juega **la
misma partida**, cada uno inicia sesión con su cuenta y registra sus capturas. El apartado central es
una **tabla de rutas × jugadores** que muestra **qué capturó cada uno en cada ruta**, en tiempo real.

> El juego: Pokémon Z es un fan game ambientado en la Kalos de hace siglos. 12 gimnasios + postgame,
> todos los Pokémon de las 9 generaciones obtenibles, y modos Nuzlocke / Random / Monotype.

---

## Cómo funciona

1. **Creas tu cuenta** (usuario + contraseña, sin verificación de email) o inicias sesión.
2. Entras directo a la **partida compartida** (no hay que crear ni unirse: es una sola para todos).
3. **Registras Pokémon** (Pokémon, mote, nivel y notas). El Pokémon entra en la **Caja** por defecto;
   luego lo mueves entre ⚔️ Equipo / 📦 Caja / ⚰️ Cementerio con los botones de su tarjeta (está en un
   único estado). La **zona de captura** no se escribe: se pone sola al registrar desde una celda de
   ruta. Llevas tus **medallas** (12, marcadas una a una). En tu **perfil** eliges nombre y un **avatar**.
4. La app está en **17 pestañas** (rutas, seguimiento, don prodigio, payos, conectados, misiones, cementerio, ranking, casino, álbum, mercado, juicios, ruleta, dex, arena, calculadora, perfil). En la cabecera, a la izquierda de «Fichar», el botón **«?»** abre solo la **tabla básica de tipos 18×18** con leyenda (`js/tipochart.js`, usa `js/tipos.js`; sin modos Defensor/Atacante) y un enlace a la pestaña **Tipos**:
   - **🧬 Calculadora** (antes «Tipos»; enlaza a la [calculadora original](https://pkmn.help/)) — (`js/tipostab.js`, inspirada en [pkmn.help](https://www.pkmn.help/defense/solo/)) menú **Ataque** (Individual, Doble) y **Defensa** (Solo, Equipo), en dos columnas (elige tipos / resultado): **Defensa · Solo** (1 o 2 tipos defensores, con **habilidad** y **teratipo** opcionales; el teratipo sustituye a los tipos; agrupa el daño recibido en ×4, ×2, ×1, ×½, ×¼, ×0 con `multEx()` y `HABILIDADES` de `js/tipos.js`), **Ataque · Individual** (un tipo atacante contra los 18: ×2, ×1, ×½, ×0), **Ataque · Doble** (1-2 tipos atacantes: mejor multiplicador de los dos) y **Defensa · Equipo** (hasta 6 miembros de 1-2 tipos: tabla `cover()` de débiles/resisten/inmunes por tipo atacante y `blind()` con los tipos que el equipo no golpea súper eficaz). Se monta al primer uso (`mountTipos`).
   - **🗺️ Rutas** — matriz rutas × jugadores agrupada por zonas (plegables), con estado por casilla (**pendiente / sin encuentro / fallido / capturado**, clic en tu casilla para cambiarlo), progreso por jugador y del grupo, marca de tu siguiente ruta y filtros (pendientes, fallidas, solo mías).
   - **🎒 Seguimiento** — tus Pokémon en Equipo / Caja / Cementerio, con botones para moverlos.
   - **Don Prodigio** — los intercambios de una sola vez (regla 17): sitios del juego en tarjetas; registrar uno cambia tu captura por la especie recibida, con «Deshacer» (ver «Estado»).
   - **👥 Payos** — todas las cuentas (avatar, medallas visuales, equipo); clic en una abre su perfil.
   - **Pokédex** — los 1018 Pokémon de Z con buscador (nombre/nº) y filtro por tipo. Cada ficha trae stats base con barras, habilidades (y oculta), evolución clicable, datos (altura, peso, captura, EXP, género…) y movimientos por nivel, MT/MO, huevo y tutor. El botón **«Puede aprender»** busca un movimiento y dice SÍ (y por qué vía), QUIZÁ (solo lo aprende una preevolución) o NO. Datos de Fakedex en `data/dex.json`. El sprite de la ficha **se anima solo al abrirla** (salvo con «reducir movimiento»; pulsarlo lo para o lo reanuda) (Fakedex sirve una tira de frames y se desplaza con CSS `steps`) y el botón **Shiny** de la cabecera pone shiny la cuadrícula (se recuerda en `localStorage`) y el de dentro de la ficha solo cambia el sprite grande de la ficha, y se mantiene al navegar por evoluciones o con ‹ › hasta cerrarla. Animación y shiny se cargan en directo de `assets.fakedex.es`; si fallan, se queda el sprite local. La evolución usa columnas de ancho fijo para que los sprites queden alineados. El botón **Calculadora de daño** (`js/calc.js`) calcula el rango de daño de un movimiento que aprende el atacante contra un defensor (naturaleza neutra, 31 IV, EVs 0 o 252; sin objetos, habilidades ni clima).
   - **⚔️ Arena** (icono: Cinta Elección) — [Pokémon Z Showdown](https://pokemonz-showdown.pages.dev/) incrustado en una ventana (iframe, carga al abrir la pestaña) para combatir; enlace para abrirlo aparte.
   - **📋 Misiones** — las crea el admin; el jugador **pide** la recompensa y queda «Pendiente de revisión»; se acepta si la aprueba el **admin** (al instante) o **2 jugadores distintos del solicitante** (RPC `vote_mission`, tabla `mission_votes`); el botón **«Pendientes (N)»**, visible para todos, abre el panel con las peticiones de cada jugador y su recuento (n/2). Las misiones con **Medalla** (Regentes) se aceptan igual; la medalla la da el servidor (`supabase/medallas_voto.sql`). Los jugadores también pueden **rechazar** (2 rechazos de otros jugadores deniegan la petición; el admin rechaza al instante), cada uno tiene un solo voto por petición y puede **deshacerlo** (botón «Deshacer») mientras siga pendiente; el solicitante puede **cancelar su propia petición** pendiente (botón «Cancelar petición», en la tarjeta de la misión y en Pendientes; se borra y puede volver a pedirla). Cada misión aceptada desde ahora da **1 ticket** (`mission_completions.ticket`; las anteriores no) para la ruleta Randomlocke. Al aceptar se ingresan las **fichas** que el admin definió para esa misión en su cartera (`wallets.coins`) y se revela el premio (guardado en otra tabla con RLS: el servidor no lo entrega antes). Si la rechaza, el jugador puede volver a pedirla.
   - **🟢 Conectados** — **fichaje manual** (botón Fichar entrada/salida, también en la barra superior): solo cuentas horas y sales online si has fichado. Arriba **tu fichaje** (en otro color, con «entrada a las HH:MM» y cronómetro en vivo; el botón pasa a «Fichar salida»); debajo los **conectados ahora** con su tiempo y las **últimas conexiones** de los demás (hace cuánto y cuánto duró). En Payos cada cuenta lleva un punto verde/gris.
   - **⚰️ Cementerio** — muro global con **todos** los caídos (de todos): apodo, de quién era, nivel de
     muerte y su «último suspiro» (nota). Los tuyos se editan desde su lápida.
   - **🏆 Ranking** — todos los usuarios con victorias, derrotas y % de victorias, y el registro de las **últimas batallas** (entre nosotros). **Solo el admin** registra o borra batallas: el ganador recibe +50 fichas y el perdedor +20. Vista **«Batallas | Horas»**: «Horas» ordena a todos los jugadores por el tiempo total fichado (`presence`, `total_seconds`), con podio y tabla.
   - **🎰 Casino** — subpestañas, en este orden: **Gacha** (la primera y la que se abre por defecto; ver más abajo; Fichas reales), **Blackjack**, **Apuestas deportivas** (ver abajo), **Tragaperras**, **Ruleta**, **Dados**, **Minas** y **Plinko** (Blackjack, Tragaperras, Ruleta, Dados y Minas con monedas ficticias del Casino, que además se sincronizan a Supabase, tabla `casino_coins`). Maquetación común (bloque `/* === ajuste v17 === */` de `css/casino.css`): columna central de 1100 px, cabecera de saldo pegajosa en escritorio, subpestañas en una fila (rejilla 3×2 por debajo de 900 px) y anuncios compactos bajo ellas. Demo completa sin login: `preview/casino-full.html?juego=gacha|bj|bets|slots|roul|dice|mines|plinko[&theme=light][&ads=0]` (datos falsos de apuestas). Juegos nuevos (azar con `crypto.getRandomValues`, sonido de `casino-audio.js` que respeta «Sonido: no», `prefers-reduced-motion`, móvil, `aria-live`; al salir del Casino o cambiar de juego se cierran: se cobra lo pendiente y se limpian timers): **Tragaperras «Poké Tumble»** 6×5 con 7 bayas distintas (Zidra, Meloc, Safre, Frambu, Aranja, Pomaro, Latano; no Pokémon) y leyenda mini siempre visible dentro de la pestaña, pago por scatter (8+ símbolos iguales en cualquier posición), cascadas, caramelos/orbes multiplicador, scatter **Poké Ball** (4+ = 10/12/15 giros gratis, retrigger +5 con 3+), multiplicador global acumulado durante el bono, **3 bonos comprables** (`BUYS`): **Bonus ×100** (multiplicador inicial ×1), **Super ×300** (mult inicial ×5) y **Mega ×1000** (mult inicial ×15, tope 20000×; Bonus y Super topan a 5000× la apuesta); RTP por compra ≈ 94-96 % (medido 94,4 / 95,1 / 95,7 %, con `scripts/slots-sim.mjs`; una sola semilla, ±1 punto). El bono pendiente se guarda en `sessionStorage` (sobrevive a recargar la pestaña, no a cerrarla). Apuesta mínima 20 (también en Dados, Minas y Plinko). UI nueva NO probada en navegador (solo `node --check` y tests de reglas); **Ruleta europea** 0-36 con pleno, caballo, docenas, columnas y simples, rueda con bola, historial y «Repetir»; **Dados sobre/bajo** con dos dados 3D CSS, umbral deslizante y multiplicador/probabilidad en vivo (ventaja 3 %); **Minas 5×5** con 1-24 Voltorb, multiplicador creciente y «Retirar» (ventaja 3 %); **Plinko** (`js/casino-plinko.js`, reglas en `js/casino-plinko-rules.js`): 8/12/16 filas, riesgo bajo/medio/alto, RTP exacto 96,2-96,8 %, pago máximo ×500, sin límite de bolas a la vez (solo lo limita el saldo), modo Auto, apuesta mínima 20; NO probado en navegador (solo `node --check` y `node scripts/plinko-test.mjs`). Demo sin login: `preview/casino-demo.html?juego=slots|roul|dice|mines`; pruebas de reglas: `node scripts/test-casino.mjs`. Mientras estás en el Casino salen **banners de casas de apuestas de parodia** (marcas inventadas, marquesina, rotación, pop-up descartable y laterales en pantallas anchas; `js/casino-banners.js`, `css/casino-banners.css`; desaparecen al salir y respetan `prefers-reduced-motion`; el botón **«Ocultar/Mostrar anuncios»** los desactiva todos y se recuerda en `localStorage`, clave `pz_casino_ads_off`). El Blackjack: con **monedas ficticias** (1000 iniciales, en `localStorage` y **sincronizadas a Supabase** con la RPC `casino_set_coins`, tabla `casino_coins`; el saldo lo envía el cliente, así que es manipulable: aceptado entre amigos; botón Reiniciar y Recarga gratis ilimitada: +500 cada pulsación): 6 barajas, 3:2, plantar en 17, doblar, dividir hasta 3 manos, seguro; atajos H/S/D/P. El Gacha clásico (monedas reales de Supabase) **ya no existe**.
   - **🎁 Gacha** (subpestaña del **Casino**, la primera y la abierta por defecto; ya no es pestaña principal: `selectTab("gacha")` abre Casino → Gacha; se monta al abrirla, sin anuncios ni saldo ficticio, ancho 1200 px) — máquina de gachapon con diseño japonés (hero laca roja, seigaiha, sakura, torii, máquina SVG con manivela, sellos hanko; `js/casino-gacha.js`, `css/gacha-jp.css`). Hay **«Tirar x1»** (**10 «Fichas»**, `ALBUM_COST` en `js/config.js`, un cromo, RPC `album_pull()`) y **«Tirar x10»** (**100 Fichas**, `ALBUM_COST10`, diez cromos, RPC atómica `album_pull10()`). El x10 lleva una **SUPER MEGA ANIMACIÓN**: 10 cápsulas en cascada, apertura en secuencia, el mejor cromo se guarda para un final espectacular y rejilla final 5x2; se puede **Saltar** (botón o Esc) y respeta `prefers-reduced-motion`. Los **colores indican la rareza del drop directamente**: la cápsula, el aura y los destellos toman el color de su rareza antes de abrirse (Común, Raro, Épico, Legendario, Mítico; `TIERS` y `tierOf` en `js/casino-gacha-logic.js`). Animación mejorada en x1 y x10, con **secuencia especial de shiny (色違い)** y **sello 保証発動** cuando salta la garantía. **Shiny:** cada tirada tiene 1/64 de salir shiny (`SHINY_ODDS` en `js/config.js`, igual que `supabase/album.sql`). **Probabilidad por rareza** (`TIER_ODDS`): Común 60 %, Raro 25 %, Épico 10 %, Legendario 4 %, Mítico 1 % (se sortea la rareza y luego un cromo de ese grupo); la garantía da Legendario 80 % / Mítico 20 % (`PITY_SPLIT`). Los arrays por rareza de `_do_pull` se generan con `node scripts/gen-tiers-sql.mjs`. **Garantía (保証):** contador por jugador (tabla `gacha_pity`); si pasan **30 tiradas** (`PITY`) sin Legendario/Mítico, la siguiente es Legendario+ asegurado. El pool Legendario+ está **copiado** en `supabase/album.sql` (derivado de `TIERS`): si se cambia `TIERS`, hay que regenerarlo allí. Los **duplicados** salen con ×N y sirven para vender en el Mercado. Las **Fichas** son una moneda distinta de las del Casino: es `wallets.coins` del servidor; se ganan con las misiones (el admin las define por misión y se ingresan al aceptarla) y con los combates del Ranking (+50 ganador, +20 perdedor). El admin puede dar fichas desde esta pestaña.
   - **📖 Álbum** — los 1018 Pokémon de Z como cromos con «?» hasta que salen en el Gacha; progreso N/1274, filtros por estado y rareza y buscador (`js/album.js`, `css/album.css`). El cromo con algún shiny lleva una **estrella ★ dorada** y sprite shiny, y hay filtro **«Shiny ★»**. Datos en la tabla `album` (`user_id`, `n` = número de Z 1..1018, `cnt` = copias normales, `shiny_cnt` = copias shiny), creada por `supabase/album.sql`; en el cliente `S.album` es un `Map` `n → {c, s}` (normales, shiny).
   - **⚖️ Juicios** — (`js/juicios.js`, `js/juicios-art.js`, `js/juicios-fx.js`, `css/juicios.css`, `data/juicios-personajes.json`, `supabase/juicios.sql`) juicios con chat en vivo estilo **Phoenix Wright / Ace Attorney**. Cualquier jugador **propone** un juicio (título, caso, acusado, cargo); necesita **2 aprobaciones** de jugadores distintos al creador (2 rechazos lo descartan; el admin puede votar la propuesta como un jugador más o forzar el estado) y solo puede haber **UN juicio abierto a la vez**. En la sala cada persona toma un **rol** (juez, fiscal, defensa — uno de cada —, testigo o público) y un **personaje único** de 20 (cada uno es un **humanoide pixel art original** dibujado en código —SVG de `<rect>` en rejilla 32x48 generado en `js/juicios-art.js` a partir del campo `sp` de `data/juicios-personajes.json`: piel, pelo, peinado, traje/toga/vestido y accesorios—, con poses por capas CSS: boca que alterna al hablar, golpe de mesa, sudor y sorpresa; los SVG propios son el respaldo y no hay sprites oficiales ni de Pokémon en el repo; **escena frontal 4:3** con el juez arriba al centro tras un gran estrado y el sello/balanza en la pared, fiscalía y defensa en sus mesas en primer plano, testigo en su banquillo, galería, y **caja de diálogo inferior** con placa de nombre y texto de máquina de escribir; al abrir la pestaña, puertas que se abren con «TRIBUNAL EN SESIÓN», omitido con `prefers-reduced-motion`). Mecánica: ¡PROTESTO! (fiscal/defensa, máx. 3 por persona), el **juez** la acepta o rechaza; rechazada = +1 penalización y baja la **credibilidad del juez** (5→0; a 0 el juicio queda nulo); a 5 penalizaciones el jugador queda silenciado. ¡PROTESTO!, ¡ESPERA!, ¡TOMA ESTO! (con prueba), **pruebas** (hasta 30) y veredicto del juez (culpable / no culpable / nulo) con secuencia final. HUD con barra verde "PENALIZACIÓN" y corazones, panel "ACTAS DE LA CORTE" con iconos SVG, escudo de balanza, placas de nombre por rol . Splash dramático con sonido sintetizado (silenciable, respeta `prefers-reduced-motion`). Si no hay juez, el creador puede cerrarlo; a las 6 h cualquiera con rol lo cierra como nulo. Chat por Supabase Realtime (`subscribeTrial`). **Sprites externos opcionales (locales, fuera del repo):** si pones WebP/GIF/PNG propios (se prueba en ese orden) en `img/juicios/<clave>/<pose>.<ext>` (poses `idle`, `talk`, `slam`, `sweat`, `shock`; solo `idle` es obligatoria) y fondos `img/juicios/bg/court.png` / `gate.png`, la sala los usa en lugar de los SVG (se detectan cargando `<img>`; fallback automático a los SVG propios; caja 4:3 `object-fit: cover`). Ver `img/juicios/LEEME.md`; esa carpeta está en `.gitignore` (salvo el LEEME) para no subir assets con derechos de terceros. **⚖ LA CORTE** (botón arriba a la derecha de la cabecera): simulación a pantalla completa de la sala con datos locales falsos (sin Supabase, RPC ni realtime; modal accesible con Esc, foco atrapado y scroll bloqueado; guion: puertas, apertura del juez, acusación, ¡PROTESTO!, sustentación, testigo sudando, ¡TOMA ESTO! con prueba y veredicto «No culpable»; controles Siguiente/Espacio, Auto, Reiniciar y Cerrar; reutiliza `renderScene`, los sprites vigentes, la caja con máquina de escribir y los sonidos de `juicios-fx.js`). Tematización extra (v9): marcos dobles, esquinas en escalón con `clip-path`, cinta «CASE FILE»/sello «ARCHIVADO», cursor ▼ parpadeante y patrón de fondo sutil. Formulario **«+ Nuevo caso»** como asistente de expediente (v15): cabecera «NUEVO CASO», pasos 1 Caso / 2 Acusado / 3 Cargo con marca ✓, secciones numeradas, **vista previa en vivo** del expediente (título, retrato placeholder del acusado, cargo, sello PENDIENTE) y botón **PRESENTAR CASO** con sello «PRESENTADO» y golpe de mazo (sonido con el botón Sonido; sin animación con `prefers-reduced-motion`); sustituye a la lista mientras está abierto. Validación en línea (campos obligatorios, contador, mensajes bajo cada campo, `aria-invalid`). Las propuestas pendientes son expedientes con sellos de aprobación/rechazo (2 necesarias), tu voto destacado y un vacío temático. RPC `trial_*`, tablas `trials`, `trial_votes`, `trial_roles`, `trial_evidence`, `trial_messages`.
   - **🎡 Ruleta Locke** — sub-pestaña **💀 Wipeo**: se gira **sin ticket**, con una confirmación; al girar se borran todos tus Pokémon (el botón **WIPEADA** de Perfil lleva aquí) y cada giro suma 1 a «Te han wipeado X veces»; sin Pokémon no gira; 7 resultados con pesos 25/20/15/15/15/10/10 (Intenta de nuevo, Wiped, Último aliento, Por los caídos, Doble o nada, Hard wiped, Chronobreak), inapelables, sorteados y guardados en el servidor antes de animar: **Wiped** (Vuelta a checkpoint) · **Hard wiped** (Vuelta al checkpoint con 3 Pokémon random muertos) · **Por los caídos** (Se te mueren 3 Pokémon del equipo aleatorios y vuelves al centro) · **Intenta de nuevo** (Se te muere el equipo entero y vuelves al centro) · **Doble o nada** (Tienes que volver a intentar back to back con 6 Pokémon del PC; si wipeas, checkpoint; si pasas, reviven los de ambos intentos) · **Chronobreak** (Vuelves a intentar sin pérdidas) · **Último aliento** (Vuelves al centro, eliges un Pokémon del equipo y lo revives, los otros 5 liberados). Los Pokémon al azar los elige el servidor y quedan en la nota. En «Último aliento» eliges tú al que revive. Drops nuevos de la ruleta normal: **Venganza** (Legendario, amarillo: repite contra un rival el ticket amarillo que usó sobre ti) y **Apocalipsis** (Mítico, rojo: cada jugador pierde 1 Pokémon del PC al azar). La app solo lo anota: no modifica los Pokémon. Sub-pestaña **📜 Historial de tickets** (drops y usos de todos, lo más nuevo primero: quién, qué drop, color, cuándo, estado activo/usado/descartado/caducado/aplicado, objetivo y la nota de uso). Al pulsar «Usar» o «Cumplido» un diálogo pide lo que toque según el drop (campo `pide`: ruta, jugador, Pokémon, movimiento, objeto, tipo, drop o texto, más notas opcionales) y compone la nota, p. ej. «Baneo → Marc: Lucario «Luke»»; lo que es al azar se sortea solo al confirmar y se muestra; en los amarillos el jugador elegido queda como objetivo. Cancelar no gasta ni sortea nada y no se modifica ningún Pokémon, solo se apunta. El perfil de cada jugador en Payos muestra sus tickets activos y sus 5 últimos drops. Los tickets viven en Supabase (`drop_tickets`, `js/tickets.js`); si no se pueden guardar quedan en el navegador y se reintenta. (`js/ruleta-locke.js`, `css/ruleta-locke.css`, `data/ruleta-locke.json`, `img/ruleta/`) **una sola ruleta Randomlocke, grande, con un trozo por cada uno de los 28 drops**. Todos los trozos miden **lo mismo** (así se lee el nombre de cada drop) y están mezclados (sin dos de la misma rareza pegados cuando se puede); el tamaño no es la probabilidad: el drop que sale se sortea por peso (Común 45,2 % · Raro 26,9 % · Épico 18,3 % · Legendario 7,7 % · Mítico 1,9 %, repartido a partes iguales dentro de cada rareza: 7,53 % cada Común … 0,38 % cada Mítico). El color del trozo indica la rareza, sin textos de rareza. Cada drop lleva un **icono pixel-art de objeto Pokémon** (sprites de PokeAPI guardados en `img/ruleta/`, campo `img` del JSON; si falta, el emoji `i`). Marco dorado con bombillas cuadradas que corren al girar, aguja dorada y el trozo ganador se ilumina. **El botón de girar es el logo de la web en el centro de la rueda** (marco dorado, halo que late y etiqueta parpadeante «¡PULSA!»; se apaga en gris si no hay sesión o tickets y al pulsarlo avisa del motivo). Interfaz sin redondeos exagerados (usa `--r`, `--r-lg` del tema; solo la rueda y su marco son circulares). Debajo, el catálogo de **todos los drops posibles** con su probabilidad (el que sale se resalta). Cada resultado se guarda solo como **ticket** en **🎫 Mis tickets** (aparte de los tickets de giro): **azul** (ventaja tuya), **amarillo** (contra un rival) o **rojo** (castigo tuyo). **Caducidad (norma 22):** depende del jefe que dio el ticket (Canola → caduca en F3; Hisopo, Merlot → Zafra; F3, Lanto 1 → Loto; Zafra → Belladona; Loto, Genos → Hibis; Belladona, Áster → Anturia; Hibis, Crisanto → Rupico; Anturia, AZ → Cendera; Rupico → Siempreviva; Cendera, Primula y Tornasola → Arrayan; Siempreviva en adelante y revanchas, nunca; el resto de jefes cuentan como el regente más alto que tuvieras). El azul caduca cuando vences a ese regente; el amarillo, cuando lo vence su objetivo (se elige en el propio ticket; sin objetivo no caduca, y quien ya lo pasó no se puede elegir salvo en los `pk`). Los que afectan a Pokémon del rival (`pk` en el JSON) siguen valiendo caducados solo para los obtenidos antes de ese regente. Qué jefe dio cada ticket se deduce gastando las tiradas de la más antigua a la más nueva; rojo, se aplica al recibirlo (solo «Quitar», no cuenta como pendiente). Lógica en `js/ruleta-locke-rules.js`, prueba `scripts/ruleta-tickets-test.mjs`; la caducidad la aplica solo el cliente. **Mis tickets** y **Últimas tiradas** (20) van en un cajón flotante que se abre con dos botones pequeños de la barra: no mueve la ruleta. Azar con `crypto.getRandomValues`, giro con inercia y aguja con tic-tic, sonido con `casino-audio.js` (respeta silenciar), confeti según rareza. El cajón de últimas tiradas es local (`rlHist`); los tickets están en Supabase (`rlTickets:<id de usuario>` solo guarda los pendientes de subir; lo anterior a la limpieza del 2026-12-23 se ignora). **Cada giro cuesta 1 ticket** (requiere sesión; RPC `rl_spend`, saldo con `rl_tickets`, tabla `roulette_spins`; `supabase/tickets.sql`); **tiradas por jefe** (`supabase/boss_spins.sql`; en «Detalles» de cada misión se ve cuántas da, `spinsOf` en `js/ruleta-locke-rules.js`, mantener igual que `rl_spins`): 1 por regente (revanchas incluidas), Merlot, los 2 de Lanto, Genos, Áster Zephir, Crisanto Capitán, AZ, Primula y Tornasola, Mirra Heraldo, Malvo Rey Sombrío Nv. 95 (combate 2), Alca final, Espino y Rey de los Acertijos; 2 por Loto Papa (combate 1); 3 por el combate mirror; el resto 0. La tirada de Alca final (la última que quede) no da rojos. Límite conocido: el resultado se sortea en el navegador (el servidor solo cobra el ticket), aceptable para el grupo, como el saldo del Casino. Demo de maquetación sin login: `preview/ruleta-demo.html` (no gira, pide ticket; enseña tickets de ejemplo, uno caducado; `?cerrado=1` no abre el cajón).
   - **🎲 Apuestas deportivas** (Casino; `js/apuestas.js`, `css/apuestas.css`, `supabase/apuestas.sql`) — apuestas **parimutuel con Fichas reales**: cualquier jugador crea un evento (2–6 opciones, cierre de 1 min a 30 días, máx. 5 abiertos por creador; el admin está exento) y los demás apuestan 1–1000 Fichas (`BET_MAX`); la cuota sale del bote y se actualiza en vivo. El creador no puede apostar en el suyo y resuelve cuando pasa el cierre; el admin puede resolver o cancelar cualquiera (pero no apostar). Gana quien acierta, en proporción a su apuesta (`floor(apuesta × bote / bote ganador)`); si nadie acierta o se cancela, se reembolsa todo; a los 7 días de cierre sin resolver, un apostante puede reclamar el reembolso (`bet_refund_stale`). RPC `bet_create/place/resolve/cancel/refund_stale`, tablas `bet_events`, `bet_options`, `bets`. Ojo: borrar un usuario borra sus eventos y apuestas (cascada); cancela antes sus eventos abiertos.
   - **🏪 Mercado** — (`js/mercado.js`, `css/mercado.css`) los jugadores venden sus copias **repetidas** (hace falta tener ≥2 de esa variante, normal o shiny) por Fichas. Subpestañas **Comprar / Vender / Mis anuncios**. Máx. **20 anuncios activos** por jugador (`MARKET_MAX_LISTINGS`), precio **1–100000** (`MARKET_MAX_PRICE`); al anunciar la copia se **deposita** (sale de tu álbum) y **cancelar** la devuelve. Tabla `market` y RPC `market_list` / `market_cancel` / `market_buy` en `supabase/album.sql`. **Venta rápida:** botón por tarjeta y «Vender todos los repetidos normales» (los shiny nunca entran en la masiva) venden los sobrantes al sistema a precio fijo (`QUICKSELL` en `js/config.js`: normal 2, Legendario+ 5, shiny 30, shiny Legendario+ 60; RPC `market_quicksell`, debe coincidir con `album.sql`); también en el Álbum. El admin lo ve en **solo lectura**.
   - **🧑 Perfil** — el botón **💀 WIPEADA** está en su tarjeta Wipeo: lleva a la ruleta de Wipeo (sin ticket); al pulsarla y confirmar se borran solo tus Pokémon (el perfil muestra el contador «Te han wipeado X veces», visible también en Payos; `supabase/wipeada.sql` guarda una copia de lo borrado para que el admin lo restaure por SQL); eliges tu **banner** (46 temas: tipos, Kalos, Mega, Zygarde, shiny…; el admin puede cambiar el de cualquiera), escribes tu propia **frase** (máx. 40; se ve sobre tu banner en Payos), editas tu nombre y avatar, pides cambiar tu **contraseña** (la aprueba el admin) y marcas tus **medallas** (fichas con la imagen oficial; se activa cada una por separado, sin arrastrar las anteriores), todo en una **sola columna centrada**. El **color es fijo (rojo)** para todos. El **avatar** puede ser un Pokémon o una **URL de imagen** (Google, etc.).

   Todo se actualiza solo (Supabase Realtime). **Solo editas lo tuyo**.

La sesión se recuerda en el dispositivo (si caducó, se cierra sola y vuelve al login). En la tabla de
rutas, al pulsar una de **tus** celdas se abre el registro con esa ruta ya puesta. Lo registrado con el
botón «Registrar Pokémon» (sin ruta) aparece en una fila final **«Sin zona»**.

**Pantalla de carga (intro):** al abrir la web, en silencio, se ve un **telón** cerrado con un botón rojo señalado por flechas y dedos. Al pulsarlo (ese clic es lo que permite que suene el audio) el telón se abre y aparece `Inicio/splash.jpeg` botando a 90 bpm con `Inicio/splash.wav`, con rayos, anillos, destellos y estrellas. Dura 10 s o se salta con la tecla **K**; al acabar, la música baja con fundido y la intro se desvanece sobre la web. El **admin** la activa o desactiva para todos desde el menú de usuario (**Intro: Activada/Desactivada**); el ajuste vive en la tabla `app_settings` (`supabase/intro.sql`) y cada navegador lo recuerda en `localStorage`. El código está inline en `index.html`.

**Estilo:** «Pokédex + PC de Bill + menú de juego» (detalle en la sección [Estilo](#estilo)).

La interfaz usa **tema oscuro por defecto** (y tema claro con el botón, que recuerda tu elección; hay un
botón en la barra superior para alternar, y la preferencia se guarda en el dispositivo). En móvil las
pestañas pasan a una **barra inferior fija** y los modales a **hoja inferior** a pantalla completa.

> **Avatar por URL:** el campo `profiles.avatar` pasó de número a texto (admite id de Pokémon o una URL
> de imagen). En una base de datos ya creada, ejecuta una vez en Supabase → SQL Editor:
> `alter table public.profiles alter column avatar type text using avatar::text;`

---

## Estado y próximos pasos (para retomar)
- **Ruta 7 y WIPEADA (2026-12-25, subido):** la Ruta 7 está partida en **Ruta 7 Norte** y **Ruta 7 Sur** (`ROUTE_ZONES`); las 4 capturas antiguas se repartieron en Supabase (una en cada una por jugador, al azar). El botón WIPEADA pasó de debajo de las pestañas a la tarjeta «Wipeo» de Perfil. La Ruta 8 está partida igual en **Ruta 8 Oeste** y **Ruta 8 Este** (sin cambios en la base de datos: las capturas guardadas como «Ruta 8» quedan sin repartir). Sin ver en navegador con sesión.
- **Hecho y subido:** Gacha con Fichas y Álbum de 1274 cromos, Mercado con venta rápida, Casino con Blackjack y Apuestas deportivas, Juicios estilo Ace Attorney; Pokédex de Z (1018, sprites en `img/pokemon/`), selector Pokédex, pestaña Arena (Showdown incrustado), misiones con aprobación del admin, 83 misiones de jefes (80 por combate y 3 opcionales) con «Detalles» y movimientos coloreados con ficha.
- **Aplicado en Supabase y subido (a 2026-12-24):** `tickets.sql`, `boss_spins.sql`, `medallas_voto.sql`, `drop_tickets.sql`, `wipeada.sql` y `prodigio.sql` (tiradas solo por jefes de la norma 22, Regentes con 2 aceptaciones, historial de tickets, botón WIPEADA y ruleta de Wipeo sin ticket). Tickets de todos puestos a 0. Al re-ejecutar `tickets.sql`, repetir después `boss_spins.sql`, `medallas_voto.sql` y `wipeada.sql`.
- **Sin probar con sesión real:** girar y usar tickets (objetivos por drop), historial y perfil, botón WIPEADA y ruleta de Wipeo (el flujo actual sin ticket no se ha visto en navegador; el SQL sí se probó con rollback), aceptar un Regente con 2 cuentas, ranking de Horas, registrar y deshacer un intercambio de Don Prodigio (el SQL sí se probó con rollback).
- **Don Prodigio (regla 17):** pestaña «Don Prodigio» con los 11 sitios (14 intercambios: Dandelio da 4) de la Guía Oficial («Le Prodige»), en tarjetas con progreso y filtros. Registrar un intercambio (Pokémon propio vivo → especie recibida + mote) **cambia la captura**: la nueva especie ocupa su sitio (mismo nivel, ruta y equipo/caja; sin habilidad, naturaleza, objeto ni shiny), una vez por sitio y jugador (RPC `prodigy_trade`). «Deshacer» (RPC `prodigy_undo`) recupera el anterior; si ya evolucionó o no existe, solo el admin puede borrar el registro. No se borra con un wipe. No probado con sesión real. La guía puede diferir de la versión del juego.
- **Falta:** ruleta de recompensas del campeón (sin premios definidos). Los premios de las ruletas solo se anotan: la web no mata ni cambia Pokémon (salvo la ruleta de Wipeo, que borra las capturas propias y guarda copia en `wipes`). Ideas de drops nuevos en `RULETA/Drops-nuevos.txt` (local, sin subir).
- **Supabase:** MCP conectado a Claude Code. Base de datos al día: las tablas del núcleo con RLS (más `album`, `gacha_pity`, `market`, `bet_*` y `trial_*` de Gacha, Mercado, Apuestas y Juicios), 83 misiones con sus recompensas (`missions_bosses.sql` ya aplicado) y `is_member` solo para usuarios con sesión. Las funciones `admin_*` comprueban `is_admin()`.
- **Seguridad (revisión 2026-12-22):** `fichas_refill()` ya no es ilimitado (solo con menos de 100 fichas, cada 6 h, rellena hasta 100), `gacha_pull(n)` clásico ya no tiene permiso de ejecución, `is_admin()` vuelve a ser `SECURITY INVOKER` (sin exponerse a `anon`), `_trial_characters` tiene `search_path` fijo, y `reload()` conserva el estado anterior si una consulta falla. `missions.sql` lleva un aviso: no re-ejecutarlo en una base ya migrada. Pendiente (límite conocido): un jugador puede editar su propio `badges` (medallas) con la API; activar «Leaked password protection» en el panel de Supabase (Auth → Passwords).
- **Pendiente (a mano):** activar la protección contra contraseñas filtradas en Supabase → Authentication → Passwords (la API no deja). Opcional: unificar políticas RLS duplicadas en `mission_completions`, `mission_rewards`, `missions` y `route_status` (solo rendimiento).
- **Sin probar en navegador** (solo `node --check`): los chips de objeto/habilidad/naturaleza con su ventana de información, las barras de misiones, «Detalles», la ficha de movimiento, el selector Pokédex y la pestaña Pokédex (solo probada su lógica con un DOM falso en node). Probar en local (`python -m http.server 8000`, Ctrl+F5 por la caché de `data/jefes.json`) y avisar de lo que falle.
- **Seguimiento:** sobre las columnas, una tarjeta de **cobertura del equipo** (tipos a los que el equipo es débil en conjunto y tipos que no golpea súper eficaz; solo por tipos, `js/tipos.js`). Al registrar o editar un Pokémon hay casilla **Shiny** (✨ en su tarjeta; columna `entries.shiny`) y campos opcionales de **objeto** (lista de `data/info.json`), **habilidad** (sugiere las de la especie) y **naturaleza** (25), que salen como chips en la tarjeta (el objeto con su **icono** de Fakedex) (`entries.item/ability/nature`). **Pulsando** un objeto, habilidad o naturaleza (en tu tarjeta o en el detalle de un jefe) se abre una ventana con su descripción (`js/info.js`; datos en `data/info.json`, generado por `scripts/build_objetos.py`; las naturalezas dicen qué estadística suben y bajan). En el detalle de cada jefe, cada Pokémon rival muestra objeto, habilidad y naturaleza (si el juego no fija la habilidad: se muestra la única que tiene la especie, o «Al azar · ver», que al pulsarlo lista las posibles con su descripción; objeto sin fijar: «Ninguno»; naturaleza sin fijar: «Al azar») y **¿Cómo voy?** con los 2 mejores de tu equipo por tipos.
- **Ideas aparcadas:** marcar en la Pokédex los ya capturados; imágenes del PDF de la guía (solo se importó el texto); la guía y Fakedex difieren en nombres de Regentes (versiones distintas del juego).

## Jefes: Detalles e iconos
Hay **una misión por combate**, en el **orden del PDF «Orden combates importantes Pokemon Z Lockepasa»** (57 combates, incluido el combate doble **Primula y Tornasola · Antiguas Reinas**, que faltaba; las 3 fases del combate final de Alca son **una sola misión** con 3 fases en «Detalles»): la lista vive en `ORDEN` de `build_jefes.py`. Los combates que no salen en el PDF (revanchas de Regentes, Olivier, Ginia, Volus, Cornelio, Urano, Eric…) van detrás, en su orden de siempre. La web ordena las misiones por `created_at`, y el SQL generado lo reescribe también en las ya existentes. De cada encuentro solo se guarda **una versión** (las versiones 2 y 3 cambian según tu inicial) y se descartan los combates en los que el rival es aliado. Las misiones «Derrota a…» son barras con el icono del jefe, botón **Detalles** y botón **Aceptar**. «Detalles» (`js/jefes.js`, datos en `data/jefes.json`) abre el equipo de ese combate: sprite, tipos, **nivel, objeto, habilidad, naturaleza y movimientos**, más las curas que usa. Cada movimiento sale **coloreado por su tipo** y al pulsarlo abre su ficha (tipo, categoría, potencia, precisión, PP, prioridad, probabilidad de efecto, contacto y descripción) con los datos de `data/movimientos.json` (los 730 de Z). Iconos de jefe en `img/jefes/` (sprites de entrenador de Fakedex). Si el juego no fija movimientos a un Pokémon (los primeros combates), el script pone los **4 últimos que aprende por nivel** hasta su nivel, como hace el juego; el **objeto** se muestra si lo lleva.
Todo sale de `python scripts/build_jefes.py`: Fakedex incrusta el juego entero (entrenadores, especies, movimientos, habilidades, objetos) en el HTML de `https://www.fakedex.es/z/trainers`; el script lo extrae sin recorrer 476 fichas. Notas: la habilidad es `abilityIndex` 0-based sobre [normales…, oculta]; la lista de combates y el SQL de misiones salen del mismo script.
Aviso: la guía (PDF) y Fakedex difieren en nombres de Regentes (guía: Clavelina, Rúpico…; Fakedex: Loto, Rupico…): son versiones distintas del juego. La web sigue a Fakedex (v2.18). El PDF no sirve para los equipos porque el nombre de la especie es una imagen.

## Normas de trabajo

Para desarrollar este proyecto, lo suyo es usar siempre los agentes (pz-logica, pz-interfaz, pz-contenido, pz-revisor), repartiendo los ficheros entre ellos y revisando al final con pz-revisor.

## Stack

- **Front:** HTML + CSS + JavaScript vanilla (ES modules). Sin framework ni build.
- **Cuentas + datos:** [Supabase](https://supabase.com) (Auth + Postgres + Realtime + RLS), plan gratuito.
- **Hosting:** GitHub Pages (estático).
- **Datos de Pokémon:** `data/pokemon.json` (los 1018 de Pokémon Z, tal como los lista [Fakedex](https://www.fakedex.es/z): nombres, **número de Z** (`n`) y **tipos de Z** — Z cambia muchos, p. ej. Pikachu es Eléctrico/Veneno). Los 18 **fan-made** (Marolier, Auretosk…) no existen en PokéAPI: llevan `id` 5000+n y sin `s`. En los oficiales `id` = id nacional de PokéAPI (así no cambian las partidas guardadas); **la Pokédex de la web se ordena por `n`**. Los **sprites de los 1018** están en `img/pokemon/<n>.png` (sacados de Fakedex con `scripts/build_sprites.py`); medallas e iconos de objeto se cargan en vivo desde `raw.githubusercontent.com` (PokeAPI/sprites) y `supabase-js` desde jsDelivr (sin SRI). 

## Estructura de archivos

```
Inicio/               # splash.jpeg + splash.wav de la intro
img/logo.png          # logo original de PayoLocke Z (398×399, 189 KB; no se carga en la web)
img/logo-128.png      # copia de 128×128 para la barra superior y la pantalla de acceso
img/favicon-64.png    # copia de 64×64 para el favicon (generadas con Pillow; no es dependencia del proyecto)
index.html            # una página (incluye la intro/telón inline) (login · app con 16 pestañas: rutas/seguimiento/payos/conectados/misiones/cementerio/ranking/casino/album/mercado/juicios/ruleta/dex/arena/tipos/perfil)
css/styles.css        # estilos (tokens CSS, tema oscuro por defecto + claro, estética Pokédex)
css/casino*.css       # estilos del Casino (armazón + piezas comunes `.cg-*` en casino.css, blackjack, slots, ruleta, dados, minas)
css/gacha-jp.css      # estilos de la pestaña Gacha (diseño japonés)
css/album.css         # estilos de la pestaña Álbum
css/mercado.css       # estilos de la pestaña Mercado
css/oro.css           # tarjeta «Oro (XAU/EUR)» del Mercado
css/chatbot.css       # estilos del chat flotante de la Enfermera Joy (icono local img/joy.png, botón «i» y aviso de privacidad plegado, indicador de IA, burbujas en texto plano)
css/destino.css       # estilos del botón del destino
css/tipos.css         # estilos de la tabla de tipos del «?» y de la pestaña Calculadora
js/chatbot.js         # UI del chat flotante «Enfermera Joy, de guardia» (UI del chat: Joy mantiene el personaje pero responde a todo; IA Gemini con caída a bot de frases; botón «i» que despliega el aviso de privacidad; respuestas en texto plano sin markdown; timeout de 25 s en el cliente (20 s en la función); indicador de estado «IA conectada» / «Modo frases», cooldown de 3 s con «escribiendo…», 429 sin marcar caída, reintento a los 60 s tras cualquier HTTP ≥400 salvo 429 y tras fallo de red, botón «Nueva» conversación, reintentar en fallo de red, contador de 300 caracteres; el historial incluye también las respuestas locales; los casos graves nunca van a la red ni al historial)
js/chatbot-logic.js   # lógica pura del bot (reglas por palabras clave, aviso 024/112); test: node scripts/test-chatbot.mjs
js/destino.js         # botón del destino (probabilidad 1/100, mensajes y animación)
js/destino-logic.js   # lógica pura del destino (`roll`, rng con crypto); test: node scripts/test-destino.mjs
js/oro.js             # precio spot del oro en euros (gold-api.com `/price/XAU/EUR`: €/onza, €/g, €/kg, selector de rangos 1D/5D/1M/6M/1A/En vivo como Google Finance: variación y color (verde/rojo) sobre el rango, línea de apertura punteada, crosshair con fecha y hora, SVG a mano; histórico en EUR de PAX Gold (CoinGecko `market_chart`, 1:1 con el oro) cacheado 5 min por rango en localStorage `pz-oro-hist-<rango>`, con aviso y reintento ante 429; precio actual spot con refresco 30 s solo con el Mercado visible; buffer en vivo en `pz-oro-eur`; no es el fixing LBMA)
js/oro-logic.js       # lógica pura del oro (buffer, variación, rangos, downsample, validación); test: node scripts/test-oro.mjs
css/apuestas.css      # estilos de las Apuestas deportivas
css/juicios.css       # estilos de la pestaña Juicios (sala Ace Attorney)
css/ruleta-locke.css  # estilos de la pestaña Ruleta Locke
css/casino-banners.css # estilos de los banners de parodia del Casino
css/themes.css        # 9 skins además del Clásico (`[data-skin][data-theme]`: solo colores y carcasa; 8 oscuros y Galar claro)
js/config.js          # URL + anon key + ROUTE_ZONES/ROUTES (zonas y filas de Rutas) + MEDALS + BANNERS (temas de banner)
js/api.js             # llamadas RPC/consultas a Supabase (pullAlbum, pullAlbum10, mercado, apuestas, juicios…)
js/ranking-calc.js    # cálculo puro del ranking (victorias, derrotas, %), probado por test-ranking.mjs
js/app.js             # arranque: carga datos y conecta eventos
js/core.js            # estado compartido (S), cliente Supabase, helpers (esc, toast, avatares, banners, medallas)
js/shell.js           # pestañas, tema claro/oscuro, menú, skeletons
js/auth.js            # login/registro, entrada a la run
js/data.js            # reload(), realtime (recarga única con antirrebote de 300 ms) y render()
js/casino.js · casino-wallet.js · casino-audio.js · casino-bj.js · casino-bj-rules.js   # Casino: armazón/subpestañas, saldo local, sonido, blackjack y sus reglas puras (`selfTest()`)
js/casino-ui.js · casino-slots.js · casino-slots-rules.js · casino-ruleta.js · casino-dados.js · casino-minas.js · casino-plinko.js · casino-plinko-rules.js   # juegos nuevos del Casino (casino-ui.js: `randInt` con crypto, `betBox`, sonidos comunes)
js/casino-gacha.js    # pestaña Gacha: gachapon japonés, tirada x1 (10 fichas) y x10 (100 fichas) con animación
js/album.js           # pestaña Álbum: 1274 cromos (1018 de Z + 25 especies nacionales extra de `data/album-extra.json` + 231 formas de `data/album-formas.json`), progreso, filtros (incl. Shiny ★) y buscador
js/juicios.js          # pestaña Juicios (lobby, sala de tribunal, chat en vivo)
js/ruleta-locke.js    # pestaña Ruleta Locke (rueda en canvas, giro con tickets, catálogo de drops, tarjeta de drop, historial, tickets de drops)
js/juicios-art.js      # personajes humanoides pixel art (SVG en código), siluetas e iconos de los juicios
js/juicios-fx.js       # efectos y sonidos de los juicios (¡PROTESTO!, martillo…)
preview/juicios-demo.html  # demo estática de Juicios con datos simulados (?vista=lobby|nuevo|error|lleno|sello|galeria|sim|sala|foco|protesto|veredicto|culpable|evidencia, más `&ancho=390&alto=...` para simular móvil); abrir con servidor local o Chrome --allow-file-access-from-files
js/apuestas.js         # pestaña Apuestas deportivas del Casino (eventos, cupón, cuotas en vivo)
js/casino-banners.js   # banners de parodia de casas de apuestas, solo dentro del Casino
js/mercado.js         # pestaña Mercado: comprar / vender repetidos / mis anuncios (RPC market_*)
js/tipochart.js       # tabla básica de tipos 18×18 con leyenda (botón «?» de la cabecera; usa tipos.js; enlaza a la pestaña Calculadora)
js/tickets.js         # tickets de ruleta en Supabase: carga, subida de pendientes, historial y bloque del perfil
js/tipostab.js        # pestaña «Calculadora»: menú Ataque (Individual, Doble) y Defensa (Solo, Equipo)
js/info.js         # ventana de información (objeto con icono, habilidad, naturaleza) al pulsar un chip; lee data/info.json
js/jefes.js        # ventana «Detalles» de un jefe: combates con equipo completo (sprite, tipos, nivel, objeto, habilidad, naturaleza, movimientos); lee data/jefes.json
js/tipos.js      # tabla de tipos, `HABILIDADES`/`multEx` (habilidad y teratipo), cobertura de equipo y fórmula de daño (autotest: node js/tipos.js)
js/calc.js       # calculadora de daño (diálogo de la Pokédex)
js/casino-gacha-logic.js # `TIERS` y `tierOf` (rarezas cosméticas de las animaciones del Gacha), sin DOM; la prueba es `node scripts/test-gacha.mjs`
js/pokedex.js    # pestaña «Pokédex»: carga data/dex.json y movimientos (lazy), cuadrícula con filtros, ficha (stats, evolución, movimientos) y «Puede aprender»
js/dex.js         # selector «Pokédex» (cuadrícula 1→1018 con sprites, buscador por nombre/número) y `ask()`, la confirmación con estética propia (sustituye a confirm())
js/prodigio.js · rutas.js · mons.js · payos.js · perfil.js · misiones.js · presence.js · dialog.js · ranking.js   # una pestaña/diálogo cada uno
data/info.json        # objetos {nombre: [id de icono, descripción]} y habilidades {nombre: descripción} (generado por build_objetos.py)
data/pokemon.json     # 1018 Pokémon de Z {id, es, en, t}
data/album-extra.json # 25 especies nacionales extra del Álbum (n 1019..1043)
data/album-formas.json # 231 formas del Álbum (n 1044..1274; generado por build_album_formas.py)
data/dex.json         # datos de la Pokédex (stats, habilidades, evoluciones, movimientos; build_dex.py)
data/movimientos.json # los 730 movimientos de Z (tipo, categoría, potencia, PP…)
data/jefes.json       # combates de jefes con equipo completo (build_jefes.py)
data/juicios-personajes.json # los 20 personajes de los Juicios
data/ruleta-locke.json # drops de la Ruleta Locke (editable)
preview/ruleta-demo.html # demo estática de la Ruleta Locke (sin login)
.claude/agents/       # subagentes: pz-interfaz, pz-logica, pz-contenido (escriben) y pz-revisor (solo lectura, informe corto)
supabase/schema.sql   # tablas + RLS + realtime + run única (seguro de re-ejecutar: no borra datos; incluye checks e índices)
supabase/gacha_ranking.sql # frase de perfil, `wallets` (fichas), batallas, `admin_give_coins` y ranking (seguro de re-ejecutar); el Gacha clásico (`gacha_pulls`, `gacha_pull`) ya no se usa
supabase/album.sql    # v2: tablas `album` (user_id, n, cnt, shiny_cnt), `gacha_pity` y `market`; RPCs `album_pull()` (10 fichas), `album_pull10()` (atómica, 100 fichas) con shiny 1/64 y garantía a las 30, y `market_list/market_cancel/market_buy/market_quicksell`; ejecutar tras gacha_ranking.sql y missions_approval.sql
supabase/tickets.sql  # votos de misiones (`mission_votes`, RPC `vote_mission(mid, uid, ok)`: admin o 2 jugadores aceptan, 2 rechazan; `unvote_mission` y `cancel_mission`), tickets (`mission_completions.ticket`, `rl_tickets`, `roulette_spins`) y RPC `rl_spend`; ejecutar tras missions_approval.sql y casino_coins.sql (re-ejecutable)
supabase/casino_coins.sql # tabla `casino_coins` (saldo del Casino por jugador, lectura para autenticados) y RPC `casino_set_coins(n)`; sin vista en la app (re-ejecutable)
supabase/fichas_refill.sql # `fichas_refill()` limitada: solo con <100 fichas, cada 6 h, rellena hasta 100 (botón de refill del Gacha; temporal)
supabase/apuestas.sql    # Apuestas deportivas: bet_events, bet_options, bets y RPC bet_* (ya aplicado en el Supabase del proyecto; re-ejecutable)
supabase/juicios.sql      # Juicios: trials, trial_votes, trial_roles, trial_evidence, trial_messages y RPC trial_* (ya aplicado; re-ejecutable)
supabase/intro.sql    # tabla app_settings: interruptor de la intro (lectura pública, escribe el admin)
supabase/banners.sql  # columna profiles.banner (temas de banner de perfil; seguro de re-ejecutar)
supabase/shiny.sql    # columna entries.shiny (Pokémon shiny propios; seguro de re-ejecutar)
supabase/equipo_extra.sql  # columnas entries.item/ability/nature (objeto, habilidad y naturaleza propios)
supabase/routes.sql   # estados de ruta (sin encuentro / fallido) por jugador (seguro de re-ejecutar)
supabase/missions_bosses.sql # GENERADO por build_jefes.py: 80 misiones «Derrota a…», una por combate y en el orden del PDF; 10 monedas cada una; reordena sin borrar
supabase/medallas_voto.sql # `_approve_mission` que además da la medalla de Regente; tras tickets.sql (repetir si se re-ejecuta tickets.sql)
supabase/drop_tickets.sql # tickets conseguidos y sus usos (`drop_tickets`, RPC `drop_save`, `drop_use`, `drop_discard`, `drop_target`); tras boss_spins.sql (re-ejecutable)
supabase/wipeada.sql  # ruleta de Wipeo (`wipe_spin` sin tickets, tabla `wipes`) y `rl_tickets` como en boss_spins.sql; tras drop_tickets.sql (re-ejecutable)
supabase/prodigio.sql # tabla `prodigy_trades` y RPC `prodigy_trade`/`prodigy_undo`; tras admin.sql, re-ejecutable
supabase/boss_spins.sql # tiradas de ruleta por jefe (`rl_spins`, `rl_tickets`) y 3 misiones de jefes opcionales; tras tickets.sql
supabase/missions_approval.sql # aprobación del admin: estado pending/approved/rejected, `reward_coins`, RPC `admin_decide_mission` (ingresa las fichas)
supabase/missions.sql # misiones: 3 tablas + RLS (la recompensa solo es legible al completar; seguro de re-ejecutar)
supabase/presence.sql # fichaje: tabla `sessions` + funciones clock_ping/clock_out/presence_summary (seguro de re-ejecutar)
supabase/admin.sql    # permisos de la cuenta admin + función para borrar usuarios (seguro de re-ejecutar)
scripts/test-ranking.mjs · test-bj-rules.mjs · test-gacha.mjs · test-chatbot.mjs · test-destino.mjs · test-oro.mjs · test-tipos.mjs  # tests sin dependencias: `node scripts/<archivo>.mjs` (imprimen `ok`); test-gacha prueba `tierOf`, los demás el bot, el destino, el oro y la tabla de tipos (incluye habilidades y teratipo)
scripts/build_album_formas.py # genera data/album-formas.json (231 formas) desde PokeAPI
scripts/gen-tiers-sql.mjs     # genera los arrays por rareza de `_do_pull` (album.sql) y `FORM_IDS` desde `TIERS`
scripts/build_objetos.py      # genera data/info.json (objetos con icono y descripción, habilidades con descripción) desde Fakedex
scripts/build_jefes.py        # genera data/jefes.json, data/movimientos.json e img/jefes/ desde Fakedex (un solo HTML con todo el juego incrustado; usa curl y Pillow)
scripts/build_dex.py          # genera data/dex.json (stats, habilidades, evoluciones, movimientos por nivel/MT/huevo/tutor de las 1018 especies) desde fakedex.es/z/pokemon/bulbasaur, que incrusta todo el juego y `tmMoves`. Necesita curl y data/movimientos.json
scripts/build_sprites.py       # baja los 1018 sprites de Z de assets.fakedex.es a img/pokemon/ (primer frame, recortado; necesita Pillow)
scripts/build_pokemon_z.py     # regenera data/pokemon.json desde fakedex.es (nombres, nº y tipos de Z; marca los fan-made). Usa curl y scripts/species_names.csv
scripts/build_pokemon_json.py  # regenera data/pokemon.json (nombres + tipos `t`) desde los CSV de PokéAPI
```

---

## Tabla de tipos interactiva
Hay dos sitios. El botón **«?»** de la cabecera abre un diálogo con solo la **tabla 18×18** (`js/tipochart.js`: filas atacante, columnas defensor, celdas ×2 / ½ / 0, vacío = normal; leyenda debajo y enlace a la pestaña Tipos; en móvil las cabeceras se abrevian a 3 letras). La pestaña **Tipos** (`js/tipostab.js`) tiene un menú **Ataque** (Individual, Doble) y **Defensa** (Solo, Equipo), con dos columnas (elige tipos / resultado): **Ataque · Doble** muestra el mejor multiplicador de dos tipos atacantes; **Defensa · Solo** admite 1-2 tipos, habilidad y teratipo (`multEx()`/`HABILIDADES`); **Defensa · Equipo** da la cobertura del equipo (`cover()`/`blind()`). Inspirada en pkmn.help; «Copiar link» no está hecho. Todo sale de `mult()` de `js/tipos.js` (datos verificados contra la tabla oficial de 18 tipos). Estilos en `css/tipos.css`; test: `node scripts/test-tipos.mjs` (cubre habilidades y teratipo).

## Estilo

Dirección: **Pokédex + PC de Bill + menú de juego**. Todo sale de tokens en `:root` de `css/styles.css`.

- **Colores:** carcasa roja (`--shell`), lente azul (`--lens`), LED (`--led-r/y/g`), crema (`--case`) y los **18 tipos oficiales** como `--t-fuego`, `--t-agua`… (chips de tipo y bordes). Las rarezas del gacha son `--rar-*`. Un solo acento por pantalla.
- **Formas:** bordes de 2–3 px (`--bw`), esquinas de 2/4/6 px y **sombras duras sin blur**; nada de glassmorphism.
- **Tipografía:** Silkscreen en títulos (`h1`, `h2`, marca), Pixelify Sans en números (Nº, Nv., posiciones) y Nunito en el cuerpo y los textos pequeños (las fuentes pixel confundían la «C» con la «O» a tamaño pequeño).
- **Cabecera:** carcasa de Pokédex con lente y tres LED; el LED amarillo (`#liveDot`) parpadea con cada evento en vivo. Pestañas de menú de juego con cursor ▶ en la activa; en móvil, barra inferior roja.
- **Cuadros de texto de juego** (`.dlgbox`): login, toasts y estados vacíos, con borde doble, efecto máquina de escribir corto y ▼ parpadeante. Se desactivan con `prefers-reduced-motion`. Las confirmaciones siguen siendo el `confirm()` del navegador (no se puede estilar) pero con texto de juego.
- **Pokémon:** ficha de entrada de Pokédex (sprite en recuadro, Nº, chips de tipo desde `data/pokemon.json → t`, barra de PS decorativa que refleja el nivel), Caja como cuadrícula de PC y Equipo con 6 huecos de Pokéball.
- **Rutas:** zonas como carteles, casillas con Pokéball (vacía / tachada / rota / llena) y progreso con barras de PS. **Medallas:** estuche de 12 huecos grabados con destello. **Payos:** carnet de Entrenador. **Ranking:** podio y tabla tipo Torre de combate.
- **Iconos:** sprites de objeto de PokéAPI para objetos y secciones, y SVG propios para controles (cerrar, más, tema). No hay emojis en la interfaz salvo el telón de la intro.
- **Textos:** frases cortas con tono de juego («¡Has capturado a X!», «¿Seguro que quieres…?»).

## Base de datos — tablas y columnas

Autenticación gestionada por Supabase Auth (`auth.users`). Esquema propio en `public`:

### `profiles` — identidad de cada cuenta
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid **PK** | = `auth.users.id` (cascade) |
| `display_name` | text | nombre visible |
| `color` | text | en desuso: todos usan el rojo de la marca |
| `avatar` | text | id del Pokémon-avatar **o** URL de imagen (opcional) |
| `created_at` | timestamptz | |

### `runs` — la partida (única y compartida)
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid **PK** | |
| `code` | text **unique** | `MAIN` |
| `name` | text | nombre de la partida |
| `mode` | text | `nuzlocke` · `random` · `monotype` |
| `owner_id` | uuid null | sin dueño; los usuarios no crean/borran runs |
| `created_at` | timestamptz | **Hay una sola fila**, sembrada por el `schema.sql` |

### `players` — pertenencia (qué usuario está en la partida)
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid **PK** | |
| `run_id` | uuid **FK→runs** | cascade |
| `user_id` | uuid **FK→profiles** | cascade |
| `badges` | int | **máscara de bits** de medallas (bit *i*-1 = medalla *i*; 0–4095). Antes era un contador: valores antiguos se verán como otras medallas, se corrigen marcándolas de nuevo |
| `created_at` | timestamptz | **unique(`run_id`,`user_id`)** |

### `entries` — Pokémon registrados
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid **PK** | |
| `run_id` | uuid **FK→runs** | cascade |
| `player_id` | uuid **FK→players** | cascade |
| `user_id` | uuid **FK→profiles** | dueño (permisos) |
| `pokemon_id` | int | id nacional (`data/pokemon.json`) |
| `nickname` | text | mote (opcional) |
| `location` | text | **zona de captura** (agrupa la tabla de rutas; se pone desde la celda de ruta, no hay campo) |
| `level` | int | nivel |
| `status` | text | `team` · `box` · `dead` |
| `notes` | text | notas (opcional) |
| `shiny` | bool | Pokémon shiny (`supabase/shiny.sql`) |
| `item` / `ability` / `nature` | text | objeto, habilidad y naturaleza (opcionales; `supabase/equipo_extra.sql`) |
| `created_at` / `updated_at` | timestamptz | |

**Relaciones:** `profiles 1—N players N—1 runs`; cada `entry` pertenece a la run, a un `player` y a un
`user`. Borrar una cuenta arrastra en cascada sus `players` y `entries` (la run permanece).

**Perfil**: `profiles.banner` (id del tema, `null` = clásico; la lista de temas vive en `config.js → BANNERS`).

**Rutas**: `route_status(user_id, route, status none|failed)`; «capturado» se deduce de `entries` y «pendiente» es no tener nada.

**Misiones**: `missions`, `mission_rewards` (recompensa, solo legible al completar o siendo admin) y `mission_completions` (una fila por jugador y misión; `status` y `ticket`), `mission_votes` (aceptaciones de otros jugadores a una petición pendiente) y `roulette_spins` (tickets gastados en Randomlocke).

**Don Prodigio** (`supabase/prodigio.sql`): `prodigy_trades(user_id, spot, given_id, received_id, entry_id, prev, created_at)`, una fila por jugador y sitio; `prev` guarda el Pokémon anterior para deshacer. Solo lectura; se escribe únicamente con `prodigy_trade` y `prodigy_undo`.

**Fichaje** (`supabase/presence.sql`): tabla `sessions(user_id, started_at, last_seen, ended_at)`, una sesión abierta por usuario. Solo se escribe con `clock_in()` (fichar entrada), `clock_ping()` (latido cada 30 s mientras estás fichado) y `clock_out()` (salida); `presence_summary()` devuelve horas totales, si está conectado y desde cuándo. Lectura para autenticados, sin escritura directa.

### Seguridad (RLS)
Solo usuarios **autenticados**; el rol `anon` no tiene acceso.
- **Lees** perfiles y la run; **lees** `players`/`entries` solo de la run de la que eres miembro
  (función `is_member()`).
- **Escribes** solo lo tuyo: tu perfil (incluido el banner), tu fila de `players`, tus `entries`, tus casillas de `route_status` y tus `mission_completions`. La run es fija (solo lectura).
- **Misiones:** solo el admin las crea. El jugador solo puede insertar peticiones en estado `pending` (RLS); pasan a `approved`/`rejected` con el admin (`admin_decide_mission`) o con 2 jugadores (`vote_mission`); al aprobar se suman `reward_coins` a `wallets` y, en los Regentes, la medalla. La recompensa (`mission_rewards`) solo se lee con la petición aprobada.
- **Tickets y votos:** `mission_votes` y `roulette_spins` son solo lectura (la propia, en el caso de los giros); se escriben únicamente con `vote_mission` (no el solicitante, jugador o admin; 2 aceptaciones aprueban, 2 rechazos deniegan), `unvote_mission` (quita mi voto) y `cancel_mission` (el solicitante borra su petición pendiente) y `rl_spend` (cobra 1 ticket con bloqueo por usuario). `ticket` solo lo pone `_approve_mission` (privada); el jugador no puede insertarlo y solo puede cambiar `status`. Las misiones con medalla solo se bloquean para jugadores en el cliente (límite conocido).
- **Fichaje:** `sessions` es de solo lectura para usuarios; se escribe únicamente con las funciones `clock_*`.

---

## Puesta en marcha

1. **Auth:** Supabase → *Authentication → Providers → Email*: activa *Email* y **desactiva "Confirm email"**.
2. **Base de datos:** Supabase → *SQL Editor* → pega cada archivo y **Run**, en este orden (todos son seguros de re-ejecutar):
   1. [`supabase/schema.sql`](supabase/schema.sql) — tablas, RLS, realtime y la run única.
   2. [`supabase/admin.sql`](supabase/admin.sql) — permisos del admin (tras crear la cuenta `admin`).
   3. [`supabase/routes.sql`](supabase/routes.sql) — estados de ruta.
   4. [`supabase/banners.sql`](supabase/banners.sql) — banners de perfil.
   5. [`supabase/gacha_ranking.sql`](supabase/gacha_ranking.sql) — frase, fichas (`wallets`), Ranking y batallas (el Gacha clásico ya no se usa).
   6. [`supabase/presence.sql`](supabase/presence.sql) — fichaje.
   7. [`supabase/missions.sql`](supabase/missions.sql) — misiones.
   (después de `missions.sql`) [`supabase/missions_approval.sql`](supabase/missions_approval.sql) — peticiones que aprueba el admin y fichas por misión.
   (después de `gacha_ranking.sql` y `missions_approval.sql`) [`supabase/album.sql`](supabase/album.sql) — v2: tablas `album`, `gacha_pity` y `market`, RPCs `album_pull()`, `album_pull10()` y `market_list/cancel/buy` del Gacha, Álbum y Mercado. **Sin él, el Gacha y el Mercado dan error.** La v2 ya está aplicada en el Supabase del proyecto; si montas otro proyecto, ejecuta el fichero entero.
   (opcional, tras el anterior) [`supabase/missions_bosses.sql`](supabase/missions_bosses.sql) — crea 80 misiones de jefes de Z, **una por combate y en el orden del PDF de combates importantes** (Crisanto aparece 6 veces → 6 misiones; cada Regente tiene la suya y la de su revancha). Borra antes las «Derrota a…» que nadie ha completado y no duplica al re-ejecutar. Se regenera con `python scripts/build_jefes.py`.
   (opcional) [`supabase/shiny.sql`](supabase/shiny.sql) y [`supabase/equipo_extra.sql`](supabase/equipo_extra.sql) — columnas `shiny` y `item/ability/nature` de `entries` (sin ellas no se puede guardar un Pokémon).
   (tras `schema.sql`) [`supabase/casino_coins.sql`](supabase/casino_coins.sql) — tabla `casino_coins` y RPC `casino_set_coins` para guardar el saldo del Casino. **Ya aplicado** en el Supabase del proyecto (queda como referencia, re-ejecutable); en otro proyecto, ejecutarlo o la sincronización del saldo falla.
   (tras `missions_approval.sql` y `casino_coins.sql`) [`supabase/tickets.sql`](supabase/tickets.sql) — aceptación por 2 jugadores (`mission_votes`, `vote_mission`) y tickets de la ruleta Randomlocke (`rl_tickets`, `rl_spend`, `roulette_spins`). **Sin él, «Pendientes» y girar Randomlocke dan error.** Re-ejecutable.
   (tras `tickets.sql`) [`supabase/boss_spins.sql`](supabase/boss_spins.sql) — tiradas de ruleta por jefe. [`supabase/medallas_voto.sql`](supabase/medallas_voto.sql) — la medalla de Regente la da el servidor al aceptarse la misión (**pendiente de aplicar**). Si se re-ejecuta `tickets.sql`, repetir los dos.
   (tras `boss_spins.sql`) [`supabase/drop_tickets.sql`](supabase/drop_tickets.sql) — historial de tickets y perfil de Payos (ya aplicado; sin él los tickets nuevos solo se quedan en el navegador). Los tickets guardados en cada navegador se suben solos al entrar, uno por tirada pagada. Re-ejecutarlo tras el cambio de caducidad (quita de `drop_target` la regla antigua de 2 regentes) y por las notas de hasta 500 caracteres (**pendiente**; sin ello se cortan a 140).
   (tras `drop_tickets.sql`) [`supabase/wipeada.sql`](supabase/wipeada.sql) — botón WIPEADA y ruleta de Wipeo (ya aplicado; hasta entonces la ruleta de Wipeo no gira; aplicarlo junto con re-ejecutar `drop_tickets.sql`).
   Y [`supabase/prodigio.sql`](supabase/prodigio.sql) — pestaña Don Prodigio (ya aplicado; sitios en `PRODIGY_SPOTS`, `js/config.js`).
   8. [`supabase/intro.sql`](supabase/intro.sql) — interruptor de la intro (tabla `app_settings`).
   9. [`supabase/fichas_refill.sql`](supabase/fichas_refill.sql) — **TEMPORAL:** crea `fichas_refill()`, que rellena hasta 100 fichas (solo si tienes menos de 100 y cada 6 h) al pulsar «Refill de fichas (hasta 100)» en la pestaña Gacha, porque de momento no hay otra forma de conseguirlas. Para quitarlo: `drop function public.fichas_refill();`, borrar el botón marcado `// TEMPORAL` en `js/casino-gacha.js` y `refillFichas` en `js/api.js`.

   La web **asume que todos están aplicados**: ya no avisa si falta alguno (fallaría con el error de Supabase).
3. **Credenciales:** en [`js/config.js`](js/config.js) (Project URL + anon key, públicas).
4. **Publicar:** repo → *Settings → Pages → Branch `main` / root*. URL: `https://<usuario>.github.io/<repo>/`.

### Verlo en local
La web usa módulos ES, así que **no funciona abriendo `index.html` con doble clic**: hace falta un servidor. Desde la carpeta del proyecto:

```powershell
cd D:\PokemonZ_WEB
python -m http.server 8000
```

Abre **http://localhost:8000** y recarga con **Ctrl+F5** tras cada cambio (si no, el navegador usa los archivos en caché). Para parar, `Ctrl+C`. Usa el mismo Supabase que la web publicada (credenciales de `js/config.js`).

### Automatizar cambios en la base de datos (opcional)
Hoy los `.sql` se pegan a mano en Supabase → SQL Editor. Para que Claude Code los ejecute solo, lo más cómodo es el **MCP oficial de Supabase** (OAuth en el navegador, sin pegar claves):
`claude mcp add --transport http supabase "https://mcp.supabase.com/mcp?project_ref=<ref-del-proyecto>"` y luego `/mcp` → *supabase* → autenticar. (Comprueba la sintaxis actual en la documentación de Supabase.) Alternativa: Supabase CLI (`npx supabase login`, `npx supabase link --project-ref <ref>`) o `psql` con la cadena de conexión.
Reglas: **nunca** subir al repo la `service_role` key ni la contraseña de la base (`SECRETS.md` y `.env*` están en `.gitignore`); limitar el MCP a este proyecto; revisar cada SQL antes de aceptar la ejecución (puede borrar datos, p. ej. `missions_bosses.sql`).

### Cuenta admin
Usuario `admin` (email `admin@users.pokez`). **No aparece en ninguna lista** (no tiene fila en `players` ni
perfil) y tiene su propia vista: sin Seguimiento ni Perfil, y sin fichar. Puede:
- editar/mover/borrar **cualquier** Pokémon (desde la tabla de rutas, el cementerio o la ficha de un payo)
  y registrar Pokémon en la celda de cualquier jugador;
- en la ficha de un payo: marcar sus **medallas**, **renombrarlo**, cambiarle el **banner** y **eliminar su cuenta** (con todos sus Pokémon);
- crear, editar y borrar **misiones** (ve siempre las recompensas) y marcar casillas de Rutas por cualquiera.

Los permisos reales están en la base de datos: ejecuta **una vez** [`supabase/admin.sql`](supabase/admin.sql)
en Supabase → SQL Editor (después de crear la cuenta `admin`). Sin ese SQL, el admin entra pero no puede
editar lo de otros. La contraseña **no** está en el repo: se cambia desde Supabase → Authentication → Users.
Los jugadores piden su cambio de clave desde Perfil (o desde el login con «¿Olvidaste tu contraseña?») y el admin lo aprueba o rechaza en modo admin → pestaña Payos.
Quien registre la cuenta `admin` primero es el admin, por eso hay que crearla antes de abrir la web al grupo.

### Editar las rutas
Las zonas y rutas están en `js/config.js → ROUTE_ZONES` (lista ordenada y editable; `ROUTES` se deriva de ella). Es la **lista real de Pokémon Z** (107 filas, en orden de partida), agrupada en tramos por gimnasio: «Hasta el Gym 1…12», «Final del primer/segundo arco», «Hasta la Liga Pokémon» y «Postgame y extras». Salen tal cual de la lista del usuario, más cinco zonas que añadí desde la Guía oficial: Pueblo Mosaico, Ruta 26, Torre Prisma, Manantial Profundo y Pesadilla del Circo. La lista traía «Ruta 22» dos veces; la primera (tras Ciudad Batik) se llama «Ruta 22 (tras Ciudad Batik) hasta confirmar cuál es. Si alguien
registra una zona que no esté en la lista, aparece igualmente al final de la tabla.

### Editar los banners
`js/config.js → BANNERS`: id, nombre, título, dos colores del degradado y el Pokémon (`pk`, con `shiny`) u objeto (`item`) de decoración. El primero es el de por defecto.

### Editar la Ruleta Locke
`data/ruleta-locke.json` → `cats[0]` (única ruleta): `drops[]` con `i` (emoji), `n` (nombre), `d` (descripción), `img` (sprite en `img/ruleta/<img>.png`), `w` (peso: solo decide la probabilidad, todos los trozos miden lo mismo; la rareza suma los pesos de sus drops) y `r` (rareza 0 Común, 1 Raro, 2 Épico, 3 Legendario, 4 Mítico), `t` (color del ticket: `azul`, `amarillo`, `rojo`) y `pk: true` si afecta a Pokémon de un rival, y `pide` (obligatorio): campos del diálogo al usarlo, validados por `specError` y la prueba. Un drop nuevo aparece en la rueda y en el catálogo al recargar (Ctrl+F5 por la caché).

### Editar las medallas
`js/config.js → MEDALS`: nombre e `img` (nº de [PokeAPI/sprites/badges](https://github.com/PokeAPI/sprites/tree/master/sprites/badges)).
Las 8 primeras son las reales de Kalos (43–50); las 4 últimas son imágenes oficiales de relleno hasta poner las de los gimnasios de Z.

### Regenerar la lista de Pokémon (opcional)
**Para la lista de Z basta con `species_names.csv` y `python scripts/build_pokemon_z.py`** (ya no depende del JSON anterior). Lo de abajo regenera la lista nacional completa de PokéAPI; después hay que volver a ejecutar el script de Z.

```bash
curl -s -o scripts/species_names.csv https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv
curl -s -o scripts/species.csv       https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species.csv
curl -s -o scripts/pokemon_types.csv   https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_types.csv
python scripts/build_pokemon_json.py scripts/species_names.csv scripts/species.csv data/pokemon.json scripts/pokemon_types.csv
```

---

## Botón del destino (Perfil)

Tarjeta al pie de Perfil: 1 % de cerrar la web (`window.close()`; si el navegador no deja, pantalla «Game Over» con «Volver a empezar» que recarga). Lógica pura en `js/destino-logic.js` (`roll(rng)`, por defecto exacto 1/100 con `crypto.getRandomValues` y muestreo por rechazo; `roll(rng)` acepta rng inyectado [0,1)), UI en `js/destino.js`, estilos en `css/destino.css`, test `node scripts/test-destino.mjs`. Contador local en `localStorage` (`pz_destino`). Para probar desde consola (solo en localhost/127.0.0.1 o con `?debug` en la URL): `window.__destinoRng = () => 0.0099` (cierra) o `() => 0.5`.

## Decisiones y límites (contexto para el futuro)

- **Una sola run compartida:** no hay crear/unirse; al loguearte te añades como miembro de la run única
  (sembrada en `schema.sql`). Para empezar de cero, se vacían `players`/`entries` desde Supabase.
- **Usuario/contraseña sin verificación:** el "usuario" se mapea a un email sintético
  `usuario@users.pokez` y, con la confirmación desactivada, el registro es inmediato. El cambio de clave se pide en Perfil y lo aprueba el admin. No hay recuperación
  por email (no hay email real): quien la olvida la pide desde el login y la aprueba el admin (las cuentas `admin` y vinculadas se resetean desde el panel de Supabase).
- **Rutas = borrador editable** (`config.js → ROUTES`): el fan game no publica tablas de encuentros
  fiables. Las zonas nuevas se añaden solas, así que no bloquea.
- **Pokédex:** 9 generaciones completas (National Dex), no filtrada a los Pokémon concretos del juego.
- **Fichaje manual:** `clock_in` abre sesión y hay latido cada 30 s solo mientras estás fichado. 90 s sin latido = desconectado, así que la precisión es de ±30 s y cerrar la pestaña tarda hasta 90 s en notarse (cerrar sesión ficha la salida al instante). Las horas no cuentan con la pestaña cerrada. El admin no ficha. El tiempo en vivo usa el reloj del navegador.
- **Sin histórico/undo:** editar o borrar es inmediato y definitivo.

---

## Registro de arreglos

- **Tickets y aceptación por jugadores (2026-12-21):** una misión se acepta con el admin (al instante) o con 2 jugadores distintos del solicitante (`vote_mission`, `mission_votes`); Medalla solo admin (desde 2026-12-23 también 2 jugadores, `medallas_voto.sql`); rechazar solo admin y borra votos. Botón «Pendientes (N)» en Misiones. Cada misión aceptada da 1 ticket; girar Randomlocke gasta 1 (`rl_spend`) y «Todas» ya no la incluye. Nuevo `supabase/tickets.sql` (hay que ejecutarlo a mano). Límite: el resultado se sortea en el navegador. Sin probar en navegador.

- **Chatbot (2026-12-20):** Joy mantiene el personaje pero responde a todo; icono local `img/joy.png`; aviso de privacidad plegado tras el botón «i»; texto plano sin markdown; timeouts 25 s cliente / 20 s función; función `chat` v8. UI sin probar en navegador.
- **Pestaña Tipos rediseñada:** `js/tipostab.js` ahora tiene menú **Ataque** (Individual, Doble) y **Defensa** (Solo, Equipo) y dos columnas (elige tipos / resultado). Ataque · Doble da el mejor multiplicador de dos tipos atacantes; Defensa · Solo permite 2 tipos, habilidad y teratipo; Equipo muestra la cobertura. «Copiar link» no está hecho. Sin probar en navegador.
- **Pestaña Tipos y «?» simplificado:** nueva pestaña **Tipos** (16 pestañas; `js/tipostab.js`, inspirada en pkmn.help) con Defensa · Solo (1-2 tipos, habilidad y teratipo vía `HABILIDADES`/`multEx` de `js/tipos.js`), Ataque y Equipo (`cover`/`blind`). El botón «?» de la cabecera pasa a abrir solo la tabla básica 18×18 con leyenda (se quitan los modos Defensor/Atacante) y enlaza a la nueva pestaña. `scripts/test-tipos.mjs` cubre habilidades y teratipo. Sin probar en navegador.
- **Juicios: sprites locales y documentación:** los sprites de `img/juicios/` se prueban en orden webp, gif, png, en caja 4:3 `object-fit: cover`; poses `BAD` ignoradas (usan `idle`; incluye `phoenix/slam`); el recuadro y el centro del cuerpo de cada pose salen de `scripts/build_juicios_sprite_box.py` -> `data/juicios-sprite-box.json` (centra por el torso, no por un brazo extendido); `LEEME.md` y la demo documentadas (`img/juicios/descargar-consola.js` baja los sprites en local).
- **Juicios, Apuestas deportivas y banners (diciembre 2026):** pestaña **⚖️ Juicios** estilo Ace Attorney con chat en vivo (propuesta con 2 aprobaciones, un juicio abierto a la vez, roles, objeciones, pruebas, veredicto; rediseño con sala pixel-art, bustos SVG y splash ¡PROTESTO!; demo estática en `preview/juicios-demo.html`, necesita servidor local por los módulos ES), subpestaña **Apuestas deportivas** del Casino (parimutuel con Fichas reales) y **banners de casas de apuestas de parodia** solo dentro del Casino (botón superior "Ocultar/Mostrar anuncios" que los desactiva todos; se guarda en localStorage, clave `pz_casino_ads_off`). Juicios: lobby y formulario tematizados como menús Ace Attorney (paneles marino/dorado con borde pixel, cabecera «Actas del tribunal · Court Records», expedientes de bordes duros, botones con bisel), tipografía pixel (Silkscreen/Pixelify Sans, ya cargadas por la web) solo dentro de `.jz`, e icono de pestaña en pixel art SVG (balanza) en lugar del emoji. Juicios retematizado Ace Attorney (splashes ¡PROTESTO! / ¡ESPERA! / ¡TOMA ESTO!, veredicto "No culpable"). `supabase/apuestas.sql` y `supabase/juicios.sql` ya aplicados en el Supabase del proyecto (re-ejecutables; en otro proyecto, ejecutarlos). La interfaz se revisó con capturas de Chrome headless sobre la demo, pero no contra Supabase real: si algo falla, empezar por `js/juicios.js` y `js/apuestas.js`.
- **Shiny, garantía, duplicados y Mercado:** cada tirada tiene 1/64 de shiny (`SHINY_ODDS`); el Álbum marca con ★ dorada, sprite shiny y filtro «Shiny ★» (`album.shiny_cnt`). Garantía 保証: tras 30 tiradas (`PITY`) sin Legendario/Mítico, la siguiente es Legendario+ (`gacha_pity`; pool copiado en `album.sql`, regenerar si cambia `TIERS`). Nueva pestaña **Mercado** (15 pestañas con Juicios; `market`, `market_list/cancel/buy`, `js/mercado.js`, `css/mercado.css`) para vender repetidos por Fichas. Animación del Gacha mejorada con secuencia shiny 色違い y sello 保証発動. `supabase/album.sql` v2 ya aplicado en el Supabase del proyecto; en otro proyecto, ejecutarlo entero.
- **Álbum con formas (1274 cromos):** se suman 231 formas solo del Álbum, Gacha y Mercado (n 1044..1274, `data/album-formas.json`, generado con `scripts/build_album_formas.py` desde PokeAPI): 97 Mega, 2 Primal, 34 Gigamax, 57 regionales (Alola, Galar, Hisui, Paldea) y 41 formas alternativas notables. Rarezas: Mega/Primal/Gigamax Épico, regionales Raro, alternativas heredan la rareza de su especie base (`FORM_IDS` generado en `js/casino-gacha-logic.js` por `scripts/gen-tiers-sql.mjs`); el pool Legendario+ pasa a 91. Insignia MEGA/GIGAMAX/… y filtro Z / Resto Nacional / Formas en el Álbum. `supabase/album.sql` con checks de `n` a 1274 (ya aplicado; re-ejecutable).
- **Álbum con 1043 cromos:** además de los 1018 de Z (n 1..1018), el Álbum incluye las 25 especies del Pokédex Nacional que Z no tiene (n 1019..1043, `data/album-extra.json`; Paradox de Paldea, Wiglett, Toedscool…). Solo existen en el Álbum, Gacha y Mercado: la Pokédex sigue con 1018. Los Paradox son Épico. `supabase/album.sql` amplía los checks de `n` a 1043 (**re-ejecutar**; no toca filas). Se muestran como Nº del Pokédex Nacional (#id).
- **Ratios por rareza y fix del rectángulo:** pesos reales (Común 60, Raro 25, Épico 10, Legendario 4, Mítico 1 %), shiny 1/64, `_do_pull` regenerado con `scripts/gen-tiers-sql.mjs` (ya aplicado en Supabase). El «?» muestra la tabla nueva. Corregidas las capas que dejaban un bloque rectangular abajo (shake/glitch, aura, rayos y bandas).
- **Gacha: shiny épico, «?» de probabilidades y venta rápida:** arreglos de parpadeo en la animación (sacudida, repetición de la carta al terminar, kanji, reset al saltar); revelado shiny con cielo arcoíris, ondas, lluvia de ★, barrido holográfico y fanfarria propia (mini-secuencia por shiny en el x10). Botón «?» sobre la máquina con todas las probabilidades (1/1018 por cromo, shiny 1/64, garantía 30, cuota por rareza, costes y precios de venta rápida). `market_quicksell` en `supabase/album.sql`: **hay que re-ejecutarlo** en Supabase.
- **Gacha x10 y colores de rareza:** nuevo «Tirar x10» (100 Fichas, `ALBUM_COST10`) con super animación (cascada de 10 cápsulas, Saltar/Esc, `prefers-reduced-motion`) y rejilla final 5x2; cápsula, aura y destellos muestran ya la rareza real antes de abrir. `supabase/album.sql` crea también `album_pull10()` (hay que re-ejecutarlo en otro proyecto); `js/api.js` exporta `pullAlbum10` y `ALBUM_COST10`.
- **Refill de fichas TEMPORAL:** botón «Refill de fichas (hasta 100)» (limitado: solo con menos de 100 fichas y cada 6 h) en la pestaña Gacha (`supabase/fichas_refill.sql`, hay que ejecutarlo a mano), porque de momento no hay otra forma de conseguir fichas. Se quitará.
- **Gacha y Álbum nuevos, Casino solo Blackjack, tabla de tipos:** se elimina el Gacha clásico (`js/gacha.js`; `gacha_pulls`/`gacha_pull` sin uso). Nueva pestaña **Gacha** (gachapon japonés, 10 Fichas por cromo) y pestaña **Álbum** (1018 cromos; `supabase/album.sql`, hay que ejecutarlo a mano). Las «Fichas» (`wallets.coins`) se ganan con misiones y combates del Ranking. Botón «?» de la cabecera con la tabla de tipos 18×18. 13 pestañas (14 desde el Mercado, 15 con Juicios).
- **Ancho de página fluido:** `.wrap` llega a 1760 px y las pestañas ya no se quedan en una columna central estrecha. Misiones va **una por línea a todo el ancho**; en pantallas anchas cada fila se reparte en título y nivel · premio, medalla y jugadores · botones, y en móvil se apila. Perfil usa toda la fila, y Ranking (1100 px), Casino (1200 px) y Conectados se alinean a la izquierda como el resto. Los diálogos siguen centrados con su ancho propio.
- **Temas de la web:** en «Tu perfil», el botón **Tema de la web** abre un menú con una **maqueta de cada tema** (barra, pestañas, tarjeta, botón y barras, pintadas con el CSS del propio tema) para ver cómo queda antes de elegir; al pulsar una tarjeta se aplica al momento y se puede seguir probando. Hay 10 diseños, pensados como una carcasa de Pokédex: un neutro de fondo, un color de marca y un acento, con color vivo solo en botones, bordes y acentos. **Clásico Pokéball** (por defecto, alterna claro/oscuro con el botón) y, con modo fijo, **8 oscuros**: **Kanto** (gris carcasa + rojo Pokéball), **Johto** (marrón + oro viejo), **Hoenn** (azul océano), **Sinnoh** (pizarra + azul hielo), **Teselia** (grafito + naranja apagado), **Kalos** (azul tinta + rosa suave), **Alola** (verde azulado + coral) y **Paldea** (berenjena + morado y naranja); y uno **claro**, **Galar** (blanco + azul acero). Todos cumplen contraste AA (texto ≥ 4,5:1 sobre `--bg` y `--surface`; botón primario con texto blanco ≥ 4,5:1; las cabeceras de columna también). Se guarda en este navegador (`localStorage`). La lista vive en `js/config.js → SKINS` (id, nombre y modo), los colores en `css/themes.css` (selectores `[data-skin][data-theme]`, así sirven también para las maquetas; Clásico en los tokens de `css/styles.css`) y el script de arranque de `index.html` solo recuerda los ids que aparecen en su expresión regular: **al añadir un tema nuevo hay que sumarlo en los tres sitios**. Cada tema fija además `--lens`, `--lens-d`, `--blue` y `--grave` (cabeceras de Caja y Cementerio). Un id guardado que ya no exista vuelve al Clásico.
- **Perfil compacto** (tarjeta estrecha; medallas y banners a la derecha), **frase personalizable** en lugar del título fijo del banner, **Ranking** de batallas y **Gacha** con monedas (`supabase/gacha_ranking.sql`, hay que aplicarlo a mano en Supabase). Las escrituras de monedas/batallas/tiradas solo van por RPC (no hay inserts directos).- **Perfil centrado:** formulario, medallas y banner apilados en una sola columna centrada (680 px máx.).
- **Banners de perfil** con 46 temas y título visible en Payos (`supabase/banners.sql`; sin él la web funciona con el banner clásico).
- **Subagentes del proyecto** (`.claude/agents/`) y primera revisión de seguridad. Pendiente de arreglar: `with check` en `players_update`/`entries_update`, restringir `profiles.avatar` a `https` y límites de longitud en SQL; `reload()` ignora errores de `entries`/`players` y puede pisarse con eventos realtime seguidos; solo `app.js` lleva `?v=` (los demás módulos se cachean sin versión).
- **Código en módulos:** `js/app.js` (960 líneas) se parte en módulos ES (`core`, `shell`, `auth`, `data`, `rutas`, `mons`, `payos`, `perfil`, `misiones`, `presence`, `dialog`); el estado compartido vive en `S` (`core.js`). Sin cambios de comportamiento.
- **Fase 1 de rediseño:** cabecera móvil en una fila con menú de usuario (Salir dentro), tema con estado e icono, contenido centrado, errores de promesas con aviso amable y Rutas con estados/zonas/progreso/filtros (`supabase/routes.sql`).
- **Fichaje manual y Misiones** (`supabase/missions.sql` y `supabase/presence.sql`).
- **BD endurecida:** `schema.sql` ya no borra tablas; checks de `status`/`level`/`badges`, índices de claves foráneas y políticas con `(select auth.uid())`. 
- **Iconos Pokémon** en las pestañas (sprites de objetos de PokéAPI; se probaron iconos SVG propios y se descartaron) y **cambio de tema** con una sola transición de página (View Transitions; instantáneo si no hay soporte o `prefers-reduced-motion`).
- **Rediseño visual** (menos plantilla, más menú de juego): ver «Estilo». Nombre de ruta alineado a la izquierda y sin numeración de adorno; «Cayó a Nv.» ya no usa la fuente pixel (no tiene acentos).
- **Cuenta admin** (oculta, edita todo y borra usuarios): ver «Cuenta admin».
- El modal de un payo ahora se actualiza en vivo si cambian sus datos.
- **Medallas rediseñadas:** imágenes oficiales, editor en tarjeta a la derecha del perfil y selección independiente (máscara de bits en `players.badges`, sin cambios de esquema).
- **Botón «Cerrar» suelto** en todas las pestañas: el modal de payo (`#payoDialog`) tenía
  `display:flex` fijo, que anula el `display:none` de un `<dialog>` cerrado. Ahora solo aplica con `[open]`.
- **Avatar por URL sin escapar** al pintarlo en `src="…"` (podía inyectar HTML a los demás): ahora se escapa.
- El **color** de cada cuenta ya no depende de lo guardado en BD (siempre el rojo de la marca).
- Pokémon registrados **sin ruta** ya no desaparecen de la tabla (fila «Sin zona»).
- Modal de payo en móvil: ocupa todo el ancho como el resto de hojas inferiores.
- Aviso (toast) en móvil ya no queda tapado por la barra de pestañas.
- **Autoajuste en navegadores antiguos:** toda altura con `svh`/`dvh` lleva antes una versión con `vh` (si el navegador no entiende `svh`, antes se perdía la altura máxima de modales y tablas y se salían de la pantalla); `body{overflow-x:clip}` y `text-size-adjust` estándar.
- **Pantallas 2K/4K:** `html{font-size:clamp(16px,.78vw,24px)}` (1920 px → 16, 2560 px → 20, 3840 px → 24) y `body` y `.wrap` en `rem`: antes la web salía pequeña en monitores grandes; ahora todo lo que va en `rem` escala.
- `Enter` en el campo usuario envía el login; el chip de usuario de Seguimiento lleva al Perfil.
- Cuadrícula de la Caja (nunca se veía) simplificada a fondo liso.

- **Recarga en vivo:** los eventos de Supabase se agrupan (300 ms) en un solo `reload()`; las acciones ya no recargan a mano salvo borrar Pokémon o usuario (los DELETE con filtro no llegan en vivo). «Mi colección» del Gacha clásico trae todas tus tiradas; «Últimas tiradas» solo 15. `pendiente.sql` eliminado y avisos de «falta aplicar SQL» quitados. Tests nuevos: `scripts/test-bj-rules.mjs` (el gacha del Casino ya se prueba en node con `scripts/test-gacha.mjs`: su lógica está en `js/casino-gacha-logic.js`, sin `core.js`).

- **Rediseño Pokédex (5 fases):** tokens, tipografía, cabecera y pestañas; login de arranque y cuadros de texto; fichas de Pokémon, Caja, Rutas y Medallas; Payos, Ranking, Casino y Perfil; y por último skins (de 17 a 6), textos y pulido. `data/pokemon.json` ahora trae los tipos (`t`).

- **Pulido de temas y banners:** los cuadros de texto (estados vacíos, toasts, login) siguen ahora el tema (en oscuro ya no son blancos) con tokens `--box-*`; las tres columnas de Seguimiento (Equipo, Caja, Cementerio) comparten formato; cada skin define su carcasa (`--shell`) y su resalte (`--hl`); y los banners usan el **arte oficial** de PokéAPI (si falta, el sprite) con patrón de rayas y borde duro, y las bolas clásica y Master Ball son SVG propios.

- **Banners con fondo propio:** 46 banners (20 nuevos: Eevee, Gyarados, Arcanine, Lucario, Mimikyu, Greninja, Garchomp, Mew, Rayquaza, Dialga, Palkia, Giratina, Lugia, Ho-Oh, Magikarp, Psyduck, Ditto, Lapras, Snorlax y Charizard X). Cada uno lleva su patrón (`pat` en `config.js → BANNERS`, estilos `.bg-*`), y el ángulo del degradado y el desfase salen del id. Los iconos vuelven a ser sprites pixel art. En Payos, equipo y medallas ocupan una sola fila de 6.

---

## Pendiente (última sesión)

- **Chatbot con IA — Edge Function `chat` desplegada (v8).** Lee solo el secreto `GEMINI_API_KEY` de Supabase (sin clave incrustada). Rotar la clave = cambiar el secreto en Dashboard → Edge Functions → Secrets, sin redesplegar. Modelo por defecto `gemini-3.5-flash-lite`; sin `thinkingConfig` (el modelo nuevo da 400 con `thinkingBudget`). La llamada se probó con curl contra la función desplegada (200, multi-turno, 403 con origen ajeno).
- **Sin probar en navegador:** la UI del chat (indicador de IA, botón «Nueva», «i», cooldown, «Reintentar», icono), tarjeta del oro (rangos 1D–1A, euros, PAX Gold vía CoinGecko), tabla de tipos sin scroll, checkboxes unificados y botón del destino. **La pestaña Tipos (`js/tipostab.js`) y el nuevo botón «?» (solo tabla básica) se han probado solo con Chrome headless** (capturas de Defensa·Solo, Ataque·Doble y Equipo a 1366×768 y Solo a 375 px, sin login); falta Ataque·Individual, «Limpiar», teclado y la barra móvil con 16 pestañas.

## Combates importantes de Pokémon Z

Fuente: [Fakedex · Entrenadores](https://www.fakedex.es/z/trainers) (el orden sigue el del sitio, que va más o menos por avance de la historia). Los **12 Regentes** son los líderes de gimnasio (las 12 medallas). Cada Regente tiene combate de revancha (`r`) con equipo mayor.
La misión «Derrota a X · Regente N» (la primera, no la revancha) va **bordeada de dorado**, muestra su medalla y, al aceptarse (admin o 2 jugadores), **da la Medalla N** al jugador (`_approve_mission` en `supabase/medallas_voto.sql`, bit N-1 de `players.badges`). `medalOf()` en `js/jefes.js` saca N del título. Aviso: la guía da los nombres reales de las medallas 1-10 (Liza, Espectro, Bobina, Pastel, Tifón, Espina, Pineal, Hoguera, Joya, Iceberg) y no coinciden con `MEDALS` de `config.js`; por eso la misión solo dice «Medalla N» con su icono.

| Tipo | Combates |
|---|---|
| Rival | Crisanto (×5 + capitán) y Melia (×5 + final); sus iniciales: Froakie, Chespin y Fennekin |
| Regentes (medallas 1–12) | Canola · Hisopo · F3 · Zafra · Loto · Belladona · Hibis · Anturia · Rupico · Cendera · Siempreviva · Arrayan |
| Villanos | Lysson (Jefe Flare) · Volus · Ástor Zephir y Ángeline (Reyes) · Alquimistas Azoth: Núbila, Wolfram, Genos · Malvo (Rey Sombrío / Eterno) · Mirra (Clériga → Heraldo del Oro) |
| Final | Alca (3 fases, hasta *el Arma Definitiva*: Xerneas, Yveltal, Zygarde) · Malvo del linaje Rojo |
| Alto Mando | Tileo · Drácena · Narciso · Malva · Cintia (entrenadora prodigiosa, tras el Alto Mando) |
| Alto Mando eterno (postgame) | Tornasola · Aure · Primula · Malvo |
| Extras | Merlot (Capitán) · Lanto · Olivier (Profesora) · Cornelio (Maestro Monje) · AZ · Ginia · Rosmarino · Urano · EricLostie (el autor) |

Niveles y ubicaciones no salen en el listado: están en la ficha de cada entrenador (`/z/trainers/<slug>`).

- **Casino: arreglo de maquetación al cambiar de juego (v17):** causa real: hojas de estilo ajenas pisaban clases del Casino. `css/casino-gacha.css` definía `.cg-stage`/`.cg-pop`/`@keyframes cgPop` sin ámbito (rompían el escenario de Tragaperras, Ruleta, Dados y Minas) y `css/ruleta-locke.css` definía `.rl-wheel`/`.rl-wheelbox`/`.rl-side` (rompían la ruleta del Casino). Ahora van acotados (`.cg-ov …`, `#ruletaRoot …`, keyframe `cgPopG`). Además el banner de anuncios mantiene altura fija al rotar. Pruebas con `preview/casino-full.html` y secuencias de clics por CDP.
- **Casino compacto (v18):** se quita la cabecera de texto del panel Casino (título y subtítulo); el botón «Ocultar/Mostrar anuncios» (`pz_casino_ads_off`) pasa al final de la barra de saldo (junto a Sonido/Reiniciar), así solo aparece en los juegos de apuestas (en Gacha la barra está oculta). El Casino ocupa hasta 1400 px (con banners laterales en >=1500 px se reserva su sitio) y los juegos se ven mayores (carretes, ruleta, dados, minas, cartas, botones; bloque `/* === compacto v18 === */` al final de `css/casino.css`). En el Gacha se quitan los bloques informativos «Shiny, garantía y repetidos» y «Rareza» (la info sigue en el botón «?» de probabilidades y en el contador de garantía) y la máquina crece (hasta 440 px). `preview/casino-full.html` lleva `<base href="/">` para cargar `data/` desde el servidor estático.

- **Saldo del Casino sincronizado:** (la vista «Dinero» del Ranking se sustituyó por «Horas»). El saldo del Casino se envía a Supabase (`casino_coins`, RPC `casino_set_coins`; `supabase/casino_coins.sql` ya aplicado; el cliente manda el saldo, manipulable, aceptado; cada jugador aparece tras abrir el Casino una vez). Recarga gratis cuando el saldo es < 20 (deja 500) y apuesta mínima de slots 20. Tragaperras con 3 bonos comprables: Bonus ×100, Super ×300 (mult ×5) y Mega ×1000 (mult ×15, tope 20000×), RTP por compra 94,4 / 95,1 / 95,7 %. Casino más compacto. No probado en navegador ni contra Supabase real.
- **Tragaperras rehecha (Poké Tumble):** reglas puras en `js/casino-slots-rules.js` (cabecera con la API) y UI en `js/casino-slots.js`. `scripts/test-casino.mjs` ya no calcula el RTP exacto; usar `scripts/slots-sim.mjs` (simulación, RTP total ≈ 94,7 %) y `scripts/slots-test.mjs` (tests de reglas). La UI no se ha probado en navegador.
- **Plinko, bayas en la tragaperras y mínimos (casino):** nuevo juego **Plinko** (8/12/16 filas, riesgo bajo/medio/alto, RTP exacto 96,2-96,8 %, máx ×500, sin límite de bolas a la vez, Auto; `js/casino-plinko.js`, `js/casino-plinko-rules.js`, prueba `node scripts/plinko-test.mjs`). La tragaperras usa 7 bayas distintas (Zidra, Meloc, Safre, Frambu, Aranja, Pomaro, Latano) en vez de Pokémon, con leyenda mini siempre visible. Apuesta mínima 20 en Dados, Minas y Plinko; recarga gratis +500 ilimitada. `casino_coins` ya aplicada en Supabase. No hay subpestaña «Premios». Plinko y slots NO probados en navegador (solo `node --check` y tests de reglas). Plinko ampliado: tablero hasta 720 px con números grandes (13-20 px), leyenda bajo el tablero con valor y probabilidad de cada casilla, historial con chips grandes y sin texto inicial visible (solo para lectores de pantalla).

## Chatbot de la Enfermera Joy
Botón flotante abajo a la derecha (icono local `img/joy.png`); el aviso de privacidad (bot, IA externa de Google, no escribir datos personales) va plegado tras el botón «i» de la cabecera. Usa la IA primero y cae a frases por reglas de palabras clave (`js/chatbot-logic.js`, puro; UI en `js/chatbot.js`; estilos `css/chatbot.css`). Es un bot, no un profesional; no guarda nada (historial solo en memoria). Joy mantiene el personaje (enfermera de guardia, cercana y con humor) pero responde a cualquier tema, sin sermonear ni esquivar; en salud recomienda hablar con un profesional. Las respuestas las genera Google Gemini a través de la Edge Function `chat` (`supabase/functions/chat/index.ts`; cliente `js/chatbot-ai.js`; modelo `gemini-3.5-flash-lite`; la clave es el secreto `GEMINI_API_KEY` en Supabase, nunca en el repo; ver «Pendiente»): **tu mensaje se envía a su servidor**. Límites: entrada 300 caracteres; respuesta hasta 800 tokens (recorte a 1500 caracteres, con saltos de línea conservados); historial reenviado 600 caracteres por turno; 10 mensajes/min por IP; si falla o no hay clave configurada, responde el bot de reglas (tras un fallo no vuelve a intentar la IA durante 60 s). Los mensajes de malestar serio nunca se envían (siempre bot local). Timeouts: la función espera 20 s a Gemini y el cliente 25 s. La respuesta se muestra como texto plano: el cliente quita el markdown (**negrita**, *cursiva*, viñetas «* » pasan a «•») y la instrucción pide no usar markdown ni saludar en cada mensaje. El filtro anti-enlaces solo rechaza `http(s)://` y `www.` (ya no rechaza dominios sueltos como node.js). Función `chat` desplegada: v8. La IA está siempre activa (sin interruptor). Si detecta malestar serio, abandona el humor y muestra el 024 (conducta suicida) y el 112. Test: `node scripts/test-chatbot.mjs`.
- **Misiones: rechazo por 2, deshacer voto y cancelar petición (2026-12-22):** `mission_votes.approve`; `vote_mission` ahora devuelve `{a, r, st}`; nuevas RPC `unvote_mission` y `cancel_mission` (ya aplicadas en Supabase, también añadidas a `supabase/tickets.sql`). Sin probar con 2 cuentas reales.
- **Misiones: desaceptar (2026-12-22):** el admin ve en «Pendientes» la lista «Aceptadas recientemente» (últimas 12) con **Desaceptar**: RPC `admin_unapprove_mission` (en `supabase/tickets.sql`, ya aplicada) devuelve la misión a pendiente y retira el ticket y las fichas (el saldo no baja de 0; si el ticket ya se gastó en la ruleta, los tickets quedan en 0); si era un Regente se quita también la medalla. Sin probar en navegador.
- **Contraseñas (2026-12-23):** el jugador **pide cambiar su clave** en Perfil → «Pedir cambio de contraseña» (actual, nueva y repetirla; RPC `request_password_change`, guarda solo el hash en `password_requests`). El admin la **aprueba o rechaza** en la pestaña Payos (`admin_resolve_password`); reenviar desde Perfil sustituye la anterior. Quien **no recuerda su clave** la pide desde el login con «¿Olvidaste tu contraseña?» (RPC `request_password_reset`, sin sesión; no sobrescribe una petición pendiente y no vale para `admin` ni cuentas vinculadas). Cualquiera puede enviarla con un nombre ajeno: antes de aprobar, el admin debe confirmar que es esa persona. El admin sigue pudiendo poner una clave nueva desde la ficha de Payo («Cambiar clave», `admin_set_password`, que borra la petición pendiente). Las claves son hashes bcrypt: no se pueden leer. SQL en `supabase/admin.sql`, ya aplicado. Límite: la API de Supabase Auth (`updateUser`) sigue permitiendo que un usuario con sesión cambie su clave sin aprobación. Sin probar en navegador.
- **Admin edita perfiles (2026-12-22):** en la ficha de cada payo el admin puede cambiar **nombre, frase y avatar** (botón «Guardar perfil»), banner, medallas, Pokémon, **clave** y **eliminar** el usuario. Causa de que antes no guardara nada: en la base de datos real faltaban las políticas `profiles_admin`, `players_admin` y `entries_admin` de `supabase/admin.sql` (el UPDATE no daba error pero no cambiaba filas); ya aplicadas, y la web avisa si vuelve a pasar. Sin probar en navegador.
- **Alex vinculado al admin (2026-12-22):** la cuenta `alex` puede alternar entre **modo admin** y **modo normal** con el botón **«Admin»** de la cabecera (solo lo ve una cuenta vinculada; verde = encendido; recarga la página). En modo admin (también con la cuenta `admin`) toda la interfaz cambia (paleta verde, fondo y cabecera rayados, rótulo «MODO ADMIN»; atributo `data-admin` en `<html>`, estilos al final de `css/styles.css`). Las **peticiones de cambio de contraseña** se miran en modo admin → pestaña **Payos**. El modo se guarda en el servidor: tablas `admin_links` (cuentas vinculadas, ahora `alex@users.pokez`) y `admin_mode` (modo activado), RPC `admin_mode_get` / `admin_mode_set` y `is_admin()` ampliada (cuenta admin, o vinculada con el modo activado), todo en `supabase/admin.sql` y ya aplicado. En modo normal Alex es un jugador más y no tiene ningún permiso de admin. Para vincular otra cuenta: `insert into admin_links values ('<usuario>@users.pokez')`. Probado `is_admin()` por SQL; la interfaz sin probar en navegador.
- **Endurecimiento (2026-12-22):** refill de fichas limitado, `gacha_pull(n)` revocado, `is_admin()` invoker (+ políticas de lectura propia en `admin_links`/`admin_mode`), `search_path` fijo en `_trial_characters`, `reload()` ya no vacía listas si falla una consulta, aviso en `missions.sql`. Aplicado en Supabase y en los `.sql` del repo.

## Pendiente (actualizado 2026-12-25)
- [ ] **Mejora gráfica (propuesta, sin decidir):** agrupar las 17 pestañas en ~5 grupos (barra inferior en móvil); un solo estilo de iconos (Ranking y Arena repiten icono); mismo molde de títulos, tarjetas y botones en todas las pestañas. Antes de tocar, enseñar boceto.
- [ ] **Probar en el navegador** (nada de esto se ha visto con sesión real): giro de la Ruleta Locke con ticket; Misiones (rechazo por 2, deshacer voto, cancelar petición, desaceptar); Perfil → Pedir cambio de contraseña, «¿Olvidaste tu contraseña?» en el login y aprobar/rechazar como admin en Payos; ficha de payo como admin (guardar perfil, cambiar clave, eliminar); botón «Admin» de Alex y aspecto del modo admin (claro, oscuro, temas y móvil); refill de fichas limitado.
- [ ] **Don Prodigio:** registrar y deshacer un intercambio con una cuenta real; contrastar los sitios con el juego (salen de la guía).
- [ ] **Probar con 2 cuentas de jugador** el flujo de votos de misiones (aceptar/rechazar con 2 distintos).
- [ ] **Activar «Leaked password protection»** en el panel de Supabase (Auth → Passwords); no se puede por SQL.
- [ ] **Medallas editables por el propio jugador** (`players.badges` por la API): arreglar con permisos por columna sin romper la edición del admin.
- [ ] **Ruleta Locke:** el resultado se sortea en el navegador (el servidor solo cobra el ticket); mover el sorteo a una función del servidor si se quiere a prueba de trampas.
- [ ] Limpiar usuarios de prueba (`clitest…`, `asd`, `123`, `TEST`) y el de nombre ofensivo desde el panel de admin.
- [ ] Decidir si se quita el refill de fichas temporal (`supabase/fichas_refill.sql`, botón del Gacha) cuando haya otra forma de ganar fichas.
- [ ] Si algo no se ve tras un despliegue: Ctrl+F5 (`shell.js` importa `ruleta-locke.js` sin número de versión).
- [ ] Sprites de Ace Attorney (Juicios): solo en local, no se suben (`img/juicios/` en `.gitignore`).
- Claves de `admin` y `alex`: en `SECRETS.md` (fuera de git).

