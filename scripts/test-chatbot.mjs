import assert from "node:assert/strict";
import { reply, tema, esGrave, estadoInicial, FRASES } from "../js/chatbot-logic.js";

// temas
const casos = {
  muerte: ["Mi Charizard murió", "se me ha muerto el Pokémon", "Perdí a mi starter", "cayó mi Pikachu"],
  jefe: ["Me ganó el líder del gimnasio", "perdí contra el jefe", "Derrota contra la campeona"],
  capturas: ["mala racha de capturas", "no consigo capturar nada", "se escapó otra vez"],
  frustracion: ["Quiero abandonar", "estoy harto de esto", "me rindo"],
  alegria: ["¡Lo conseguí! Genial", "gané al jefe", "estoy muy feliz"],
  cansancio: ["Estoy muy cansado", "tengo sueño"],
  saludo: ["Hola", "Buenas"],
  charla: ["blablabla", "pizza"],
};
for (const [k, ts] of Object.entries(casos)) for (const t of ts) assert.equal(tema(t), k, `${t} -> ${tema(t)} (esperado ${k})`);

// mínimo de frases
for (const [k, v] of Object.entries(FRASES)) assert.ok(v.length >= (k === "grave" ? 4 : 8), k);

// caso serio y prioridad
for (const t of ["quiero quitarme la vida", "No quiero seguir viviendo", "pienso en hacerme daño", "QUIERO MORIRME", "voy a matarme", "me quiero morir", "no aguanto más", "perdí a mi Pokémon y quiero quitarme la vida", "ya no quiero vivir"]) {
  const r = reply(t, estadoInicial(), () => 0.3);
  assert.equal(r.tema, "grave", t);
  assert.match(r.text, /024/); assert.match(r.text, /112/);
}
// falsos positivos del juego
for (const t of ["me muero de risa", "me mató al Pokémon", "mató a mi Pokémon", "me muero de vergüenza", "no aguanto más esta ruta", "no quiero seguir jugando"]) assert.ok(!esGrave(t), t);
// ampliación GRAVE (con y sin acentos)
for (const t of ["me quiero matar", "quiero acabar con esto", "quiero terminar con todo", "no tiene sentido vivir", "no tiene sentido seguir", "quiero dejar de existir", "no quiero seguir", "No quiero seguir.", "ya no quiero seguir", "quiero cortarme", "voy a hacerme algo", "quiero hacerme algo malo", "pienso en el suicidio", "no tiene sentido vivir sin ti"]) assert.equal(tema(t), "grave", t);
// falsos positivos nuevos
for (const t of ["voy a acabar con todo el equipo del líder", "voy a hacerme algo de cenar", "quiero cortarme el pelo", "ataque suicida", "mi estrategia suicida funcionó", "no quiero seguir con esta run"]) assert.ok(!esGrave(t), t);
// JUEGO con límite de palabra: "rutina"/"football" no lo excusan; "ruta" sí
assert.ok(esGrave("no aguanto más la rutina")); assert.ok(esGrave("no puedo más, football")); assert.ok(!esGrave("no aguanto más esta ruta"));
assert.ok(esGrave("no puedo más, mi equipo")); assert.ok(esGrave("no puedo más, nivel 5"));
// seguimiento cálido tras caso serio
const s = estadoInicial(); reply("quiero morirme", s, Math.random);
assert.equal(reply("hola", s, Math.random).tema, "grave");

// no repetir seguidas (todos los valores de rng)
for (const k of Object.keys(casos)) {
  const st = estadoInicial(); let prev;
  for (let i = 0; i < 200; i++) { const r = reply(casos[k][0], st, () => (i % 7) / 7 * 0.99); assert.notEqual(r.text, prev, k); prev = r.text; }
}
const st2 = estadoInicial(); let p2;
for (let i = 0; i < 100; i++) { const r = reply("murió", st2, () => 0); assert.notEqual(r.text, p2); p2 = r.text; }

// vacío / raro
for (const t of ["", "   ", null, undefined, 42, {}, [], "😀😀", "\u0000", "a".repeat(100000)]) {
  const r = reply(t, undefined, () => NaN); assert.ok(typeof r.text === "string" && r.text.length > 5);
}
assert.ok(reply("hola", null, () => 5).text);
// IA (sin red)
import { buildMessages, parseAIResponse, canCall, COOLDOWN_MS } from "../js/chatbot-ai.js";
const hh = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "m" + i }));
const bm = buildMessages([...hh, { role: "system", content: "x" }, null]);
assert.equal(bm[0].role, "system"); assert.equal(bm.length, 7); assert.equal(bm.at(-1).content, "m19");
assert.equal(buildMessages(undefined).length, 1);
const ok = (c) => parseAIResponse({ choices: [{ message: { content: c } }] });
assert.equal(ok("  Hola\n entrenador. "), "Hola entrenador.");
for (const bad of ["", "   ", "mira https://x.com", "entra en www.malo.es", "ve a pagina.com ya", null, 5]) assert.equal(ok(bad), null, String(bad));
assert.equal(parseAIResponse(null), null); assert.equal(parseAIResponse({}), null);
assert.ok(ok("Frase corta. ".repeat(100)).length <= 500);
assert.ok(canCall(1e6, 0)); assert.ok(!canCall(1000 + COOLDOWN_MS - 1, 1000)); assert.ok(canCall(1000 + COOLDOWN_MS, 1000));
console.log("chatbot OK");
