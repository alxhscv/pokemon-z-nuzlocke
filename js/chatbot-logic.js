// Bot de apoyo moral: reglas por palabras clave, puro (sin DOM, sin red, sin imports). Es un bot de frases, no un profesional.
export const norm = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const AYUDA = "Si estás en peligro ahora mismo, llama al 112. Si piensas en hacerte daño o en quitarte la vida, llama al 024 (línea de atención a la conducta suicida, gratuita, 24 h, en España).";

// Expresiones de juego/coloquiales que NO son malestar serio (se eliminan antes de buscar).
const SEGURAS = /\bme (muero|mori|estoy muriendo|quiero morir|quiero morirme|mato) de (risa|verguenza|hambre|sueno|ganas|miedo|envidia|pena|calor|frio|aburrimiento|vergüenza)\b|\bmato a (mi|el|la|mis)\b|\bme mato a (farmear|entrenar|jugar)\b|\b(ataque|estrategia|tactica|jugada|plan|carga|mision|movimiento|maniobra)s? suicidas?\b|\bsuicidas? (ataque|estrategia|tactica|jugada|plan|carga|mision|movimiento|maniobra)/g;

const GRAVE = [
  /suicid/, /\bme quiero matar\b/, /(quiero|quisiera|voy a|ganas de|me gustaria|decidido a|pienso en) (acabar|terminar) con (esto|todo|mi vida)\b(?! (el|la|los|las|lo|mi equipo|tu|su)\b)/, /no (tiene|tendria) (sentido|caso) (vivir|seguir)|no le veo sentido a (vivir|la vida|seguir)/, /dejar de existir|no quiero existir/, /no quiero seguir\b(?! (jugando|con (el|la|los|las|mi|esta|este|un|una)|farmeando|entrenando|adelante|en (el|la|esta|este)|la run|el run)\b)/, /quitarme la vida/, /quitarme de en medio/, /quitarse la vida/, /acabar con mi vida/,
  /no quiero (seguir )?(vivir|viviendo|estar vivo|estar aqui)/, /no merece la pena (vivir|seguir viviendo)/, /no vale la pena vivir/,
  /(quiero|quisiera|ojala|voy a|me gustaria) (morir|morirme|matarme|desaparecer|no despertar|no existir)/, /\bmatarme\b|\bme voy a matar\b/,
  /hacerme dano|hacerme mal|hacerme algo(?! de\b)/, /autolesi|cortarme\b(?! (el|la|las|los|un|una) (pelo|barba|unas|flequillo|cabello|melena|uñas))|hacerme cortes|lastimarme|herirme/,
  /mejor sin mi\b|sobro (en|aqui)|todos estarian mejor sin/, /ya no puedo mas con (mi vida|todo|la vida)/, /(me|se) quiero (morir|ir de este mundo)/,
  /pensando en morir|pienso en morir|ganas de morir|ganas de morirme|no quiero despertar/,
];
const AMBIGUO = /\bno (aguanto|puedo) mas\b|\bno puedo seguir\b/;
const JUEGO = /\b(pokemon|ruta|jefe|nuzlocke|captur\w*|combate|juego|run|gimnasio|lider|campeon|musgo|ball)s?\b/;

// «hazme una imagen de X» / «dibújame X» → X; si no pide imagen, null
const PIDE = /(?:\b(?:haz(?:me)?|hacer(?:me)?|haces|cr[eé]a(?:me)?|crear(?:me)?|genera(?:r)?(?:me)?)\s+(?:una?\s+)?(?:imagen|dibujo|foto|ilustraci[oó]n)(?:\s+de)?|\b(?:dib[uú]ja(?:me)?|dibujar(?:me)?|p[ií]ntame))\s+(.+)/i;
export const pideImagen = (t) => PIDE.exec(String(t ?? ""))?.[1].replace(/[\s?!.]*(?:por favor|porfa)?[\s?!.]*$/i, "") || null;
export const esGrave = (t) => {
  const n = norm(t).replace(SEGURAS, " ");
  return GRAVE.some((r) => r.test(n)) || (AMBIGUO.test(n) && !JUEGO.test(n));
};

const T = {
  grave: [
    `Gracias por contármelo, de verdad. Lo que sientes importa más que cualquier partida. No tienes que cargar con esto a solas. ${AYUDA} Y si puedes, habla hoy mismo con alguien de confianza: un amigo, tu familia o alguien cercano.`,
    `Siento mucho que estés pasando por esto. Aquí no hay prisa ni juicio. Por favor, no te quedes solo con ello. ${AYUDA} Cuéntaselo a una persona de confianza; no hace falta que sea perfecto, basta con decir «lo estoy pasando mal».`,
    `Me alegra que lo hayas dicho en voz alta, eso ya cuesta. Mereces apoyo de verdad, de personas. ${AYUDA} Si hay alguien cerca, ve a su lado o llámale ahora.`,
    `Te leo y me importa cómo estás. Yo solo soy un bot de frases y no puedo ayudarte como una persona. ${AYUDA} Busca a alguien de confianza hoy; mereces que te cuiden.`,
  ],
  muerte: [
    "Uf, un minuto de silencio por ese Pokémon. F en el chat. Fue un buen compañero y su recuerdo se queda en la caja del cementerio.",
    "Perder a un Pokémon en Nuzlocke duele, y que duela significa que te importaba. Eso te hace buen entrenador, no mal jugador.",
    "Hasta Ash ha perdido combates, y eso que él tiene plot armor. Tú no, por eso cada Pokémon cuenta. Respira, honra su memoria y sigue.",
    "Ese Pokémon ya es leyenda de la tumba. Pónle un mote épico en el epitafio y que su sacrificio no sea en vano.",
    "Ay... eso escuece. Date un momento, sin prisa. La Enfermera Joy no puede revivirlo (reglas Nuzlocke), pero sí curarte el ánimo.",
    "Un caído más en la historia de tu run. Los mejores relatos Nuzlocke tienen bajas y la tuya tendrá una anécdota que contar durante años.",
    "No fue culpa tuya al cien por cien: el crítico y la mala suerte también juegan. Aprende la lección y sigue adelante.",
    "Descansa, pequeño guerrero. Y tú, entrenador, bebe agua, estira las piernas y vuelve cuando estés listo.",
    "Eso no se lo desearía ni al Team Flare. Lo bueno: sabes qué hacer distinto la próxima vez y tu equipo te necesita entero.",
  ],
  jefe: [
    "Los jefes de Kalos no regalan nada. Perder una vez es solo reconocimiento del terreno: ya conoces sus ataques.",
    "Derrota táctica, no derrota moral. Revisa tipos, objetos y orden de salida, y vuelve con un plan mejor.",
    "Hasta los líderes tienen su día de suerte, y hoy le tocó a él. Mañana te toca a ti. Anota qué falló y a por la revancha.",
    "Un jefe es un examen con ataques críticos. Repasa los apuntes: la pestaña de tipos y la calculadora de la web te pueden ayudar.",
    "Eso pasa hasta a los campeones. Respira, cura al equipo y piensa: ¿qué Pokémon le haría la vida imposible?",
    "Si fuera fácil no tendría gracia. Cuando le ganes, sabrá el doble de bien.",
    "No era tu equipo, era la mala racha con la precisión. Y a veces el jefe esquiva con 90%... tranquilo, pasa.",
    "Un combate perdido no borra lo bien que has llegado hasta aquí. Hidrátate y planifica la contraofensiva.",
    "Entrena un poco más, equipa mejor las bayas y vuelve. El jefe no se va a ir a ningún sitio, que está en su gimnasio.",
  ],
  capturas: [
    "Mala racha de capturas... La Poké Ball a veces parece de cartón. La siguiente ruta puede ser la buena.",
    "Capturar es cuestión de paciencia, estado alterado y un poco de suerte. Prueba con dormir o paralizar antes de lanzar.",
    "Se te escapó, sí, pero entre tantas rutas es normal. Hasta Ash tardó años en atrapar algo decente.",
    "Menos ruta, más calma: reduce la vida del salvaje, aplica estado y usa una Ball adecuada. La estadística no te odia, solo se está tomando su tiempo.",
    "Si lo de hoy no sale, descansa un rato. Con la mente fresca se capturan mejor las cosas.",
    "Una mala racha no cambia la probabilidad de la siguiente ball. Matemáticamente, sigues igual de bien.",
    "Que no te lo cuente el Magikarp... que seguro que a ti no te cuesta tanto como a él evolucionar. Todo llega.",
    "Quizá no es mala suerte, sino que Kalos te reserva algo mejor en la próxima ruta. ¡Ánimo, entrenador!",
  ],
  frustracion: [
    "Te entiendo, el Nuzlocke frustra a cualquiera. Haz una pausa, que el run te espera y no se va a borrar.",
    "Respira hondo. Abandonar es una opción, pero primero descansa un día y mira cómo ves el run mañana.",
    "No eres el único al que le pasa. Este modo está hecho para sufrir con cariño. Pausa, agua y a seguir con calma.",
    "A veces el mejor movimiento es Descanso. Cierra el juego un rato; tu equipo no se queja.",
    "Es válido estar harto. Pero recuerda lo lejos que has llegado: eso ya lo hiciste tú.",
    "Si te agobia, baja el listón: cambia de objetivo, disfruta el viaje, y recuerda que esto es para pasarlo bien.",
    "Los entrenadores buenos también quieren tirar la consola a veces. Tírala... al sofá, con cariño, y vuelve luego.",
    "Cuéntame qué es lo que más te enfada, y si quieres habla con tus compis del Nuzlocke: seguro que tienen una historia peor.",
    "Una run que cuesta es una run que se recuerda. Pero tú decides el ritmo, nadie más.",
  ],
  alegria: [
    "¡Eso es! Sonido de fanfarria de victoria. Te lo has ganado, entrenador.",
    "¡Qué grande! Celébralo con un baile al estilo Pikachu. Y cuéntame, ¿cómo fue?",
    "¡Bien jugado! Se nota que has entrenado. Apunta ese momento en el diario de la run.",
    "¡Chispazo de alegría! Eso hay que compartirlo con el grupo, que se enteren todos.",
    "Wow, ¡hasta Arceus aplaude! Disfruta del momento, que se lo ha ganado todo tu equipo.",
    "¡Subes de nivel como persona! Estos momentos son los que hacen que merezca la pena el Nuzlocke.",
    "¡Qué alegría leerte así! Dale un premio a tu equipo: una baya y una foto de grupo.",
    "¡Medalla para ti! Celébralo con calma y guarda ese recuerdo.",
    "Eso suena a final de episodio con música épica. ¡Enhorabuena!",
  ],
  cansancio: [
    "Suena a que necesitas un Centro Pokémon... pero para ti. Descansa un rato, que el run no se mueve.",
    "Cansarse es normal. Guarda la partida, bebe agua y duerme. Tu mejor estrategia es descansar.",
    "Hasta Snorlax duerme y es el mejor de su clase. Hazle caso a tu cuerpo.",
    "Las mejores decisiones no se toman con sueño. Cierra la consola y retoma mañana.",
    "Mereces una pausa: estira, come algo y despeja la cabeza. Luego, con ganas, a por todas.",
    "Ya has dado mucho por hoy. Guarda y descansa: la ruta seguirá ahí.",
    "Modo ahorro de energía activado. Una pequeña siesta vale por un Revivir.",
    "Si la cabeza no da más, el equipo tampoco rinde. Pausa y vuelve renovado.",
  ],
  saludo: [
    "¡Hola, entrenador! Soy Joy, aquí para animarte con frases. ¿Cómo va el Nuzlocke?",
    "¡Buenas! Pasa, siéntate en el Centro Pokémon. ¿Qué tal estás hoy?",
    "¡Hey! Qué alegría verte por aquí. Cuéntame cómo va la aventura.",
    "¡Hola! Estoy lista para escucharte: un caído, un jefe duro o una buena noticia, lo que traigas.",
    "¡Buenas, compañero de aventuras! ¿Una mala racha o un buen día?",
    "Hola, hola. Soy Joy, tu enfermera de cabecera. ¿Cómo te encuentras?",
    "¡Ey! Dime lo que quieras: muertes, derrotas, capturas fallidas o logros.",
    "¡Bienvenido de nuevo! La camilla está libre y las bayas, a punto.",
    "¡Gracias por pasarte! Aquí siempre hay un ratito para ti. ¿Qué te cuentas?",
  ],
  charla: [
    "Te leo. Cuéntame un poco más: ¿es algo del juego o de cómo te sientes tú?",
    "Mmm, no estoy segura de haberte entendido, soy un bot de frases. Prueba a contarme si ha muerto un Pokémon, un jefe te ha ganado o te sientes cansado.",
    "Aquí estoy para escucharte. ¿Qué tal va la run?",
    "Interesante... Dame más pistas: ¿qué ha pasado en tu aventura?",
    "Sigo aquí. Dime si fue una mala racha, una victoria o un mal día en general.",
    "No tengo respuesta perfecta, pero sí una Poción de ánimo. ¿Qué necesitas hoy?",
    "Soy un bot sencillo, pero te escucho. ¿Quieres contarme cómo va el Nuzlocke?",
    "Cuéntame con otras palabras, que mi Pokédex de frases a veces se queda corta.",
    "Sea lo que sea, no estás solo en esto. ¿Qué ha pasado?",
  ],
};

const REGLAS = [
  ["muerte", /murio|murieron|muerto|muerta|fallecio|cayo\b|cayeron|palmo|\bperdi a\b|he perdido a|perdi al\b|perdimos a|se me (ha )?(muerto|murio)|\brip\b|tumba|\bf en el chat/],
  ["capturas", /no (consigo|logro|puedo|capturo|atrapo)\b.*(captur|atrap)|mala racha|se escapo|se me escapa|huyo|ninguna captura|sin capturas|fallo la captura|fallo (la|el) (ball|captura)|no me sale ninguna/],
  ["jefe", /\bjefe|\blider\b|campeon|gimnasio|alto mando|me gano\b|me ganaron|derrota|derrotaron|perdi (contra|ante|el combate|la batalla)|barrio el equipo|wipe/],
  ["frustracion", /abandon|dejarlo|dejar el juego|rendirme|me rindo|harto|harta|odio|\brabia|frustr|borrar la partida|\brage|no puedo mas|no aguanto mas|me agobia|agobiado|agobiada|estres/],
  ["cansancio", /cansad|cansanci|agotad|sueno|dormir|sin energia|reventad|agotamiento|\btarde\b/],
  ["saludo", /^(hola|buenas|hey|ey|holi|buenos dias|buenas tardes|buenas noches|que tal|saludos|gracias)\b|\bhola\b|\bbuenas\b/],
];
const ALEGRIA = /genial|feliz|contento|contenta|lo logre|lo consegui|consegui|\bgane\b|ganamos|victoria|por fin|increible|alegr|\bsi!|enhorabuena|captur(e|amos)\b|shiny|evoluciono/;
const NEGACION = /\bno\b|\bni\b|nunca|perdi|murio|\bmal\b|derrota/;

export const estadoInicial = () => ({ last: {}, serious: false });

export function tema(texto) {
  const n = norm(texto).replace(SEGURAS, " ");
  if (esGrave(texto)) return "grave";
  if (ALEGRIA.test(n) && !NEGACION.test(n)) return "alegria";
  for (const [k, r] of REGLAS) if (r.test(n)) return k;
  return "charla";
}

// reply(texto, estado, rng) -> { tema, text, grave }. Muta `estado` (para no repetir frases seguidas).
export function reply(texto, estado, rng = Math.random) {
  const st = estado && typeof estado === "object" ? estado : estadoInicial();
  st.last = st.last || {};
  let k = tema(typeof texto === "string" ? texto : "");
  if (k === "grave") st.serious = true;
  else if (st.serious && (k === "charla" || k === "saludo")) k = "grave"; // seguimiento cálido tras un caso serio
  const pool = T[k];
  const r = Number(rng());
  const rr = Number.isFinite(r) ? Math.min(Math.max(r, 0), 0.999999) : 0;
  let i = Math.floor(rr * (pool.length - 1));
  if (st.last[k] !== undefined && i >= st.last[k]) i++;
  st.last[k] = i;
  return { tema: k, text: pool[i], grave: k === "grave" };
}

export const FRASES = T;
