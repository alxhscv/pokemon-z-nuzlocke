import assert from "node:assert/strict";
import { reply, tema, esGrave, estadoInicial, FRASES, pideImagen } from "../js/chatbot-logic.js";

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
import { buildMessages, parseAIResponse, canCall, COOLDOWN_MS, aiAvailable, RETRY_DOWN_MS, msUntilCall, errKind, askImage } from "../js/chatbot-ai.js";
const hh = Array.from({ length: 50 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "m" + i }));
const bm = buildMessages([...hh, { role: "system", content: "x" }, null]);
assert.equal(bm[0].role, "system"); assert.equal(bm.length, 41); assert.equal(bm.at(-1).content, "m49");
assert.equal(buildMessages([{ role: "user", content: "a".repeat(5000) }])[1].content.length, 4000);
assert.equal(buildMessages(undefined).length, 1);
const ok = (c) => parseAIResponse({ choices: [{ message: { content: c } }] });
assert.equal(ok("  Hola  \n  entrenador. "), "Hola\n  entrenador.");   // conserva la sangría
for (const bad of ["", "   ", null, 5]) assert.equal(ok(bad), null, String(bad));
assert.equal(ok("mira https://x.com y www.a.es"), "mira https://x.com y www.a.es");   // los enlaces pasan: se pintan con textContent
assert.equal(ok("Esto es **negrita** y *cursiva*."), "Esto es negrita y cursiva.");
assert.equal(ok("Pasos:\n* uno\n* dos"), "Pasos:\n• uno\n• dos");
assert.equal(parseAIResponse(null), null); assert.equal(parseAIResponse({}), null);
assert.ok(ok("Frase corta. ".repeat(200)).length > 1500);
assert.ok(ok("Frase corta. ".repeat(1000)).length <= 8000);
import { readFileSync } from "node:fs";
const prompt = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").match(/const SISTEMA = .*;/)[0];
assert.equal(prompt("js/chatbot-ai.js"), prompt("supabase/functions/chat/index.ts"));
assert.ok(canCall(1e6, 0)); assert.ok(!canCall(1000 + COOLDOWN_MS - 1, 1000)); assert.ok(canCall(1000 + COOLDOWN_MS, 1000));
// estado de la IA y errores
assert.ok(aiAvailable(5, 0)); assert.ok(!aiAvailable(1000 + RETRY_DOWN_MS - 1, 1000)); assert.ok(aiAvailable(1000 + RETRY_DOWN_MS, 1000));
assert.equal(msUntilCall(5, 0), 0); assert.equal(msUntilCall(1000, 500), COOLDOWN_MS - 500); assert.equal(msUntilCall(1e6, 500), 0);
for (const s of [502, 503, 504, 401]) assert.equal(errKind({ status: s }), "down", String(s));
assert.equal(errKind({ status: 429 }), "rate"); assert.equal(errKind({ status: 422 }), "bad");
assert.equal(errKind(new TypeError("fetch")), "net"); assert.equal(errKind({ name: "AbortError" }), "net");
assert.equal(errKind(new Error("respuesta no válida")), "bad");
console.log("chatbot OK");
// buildMessages: empieza por user y alterna
const al = (a) => buildMessages(a).slice(1).map((m) => m.role[0] + m.content).join("|");
assert.equal(al([{ role: "assistant", content: "a" }, { role: "user", content: "b" }]), "ub");
assert.equal(al([{ role: "user", content: "a" }, { role: "user", content: "b" }, { role: "assistant", content: "c" }, { role: "user", content: "d" }]), "ua\nb|ac|ud");
assert.equal(errKind(new Error("cadencia")), "rate");
console.log("ok buildMessages");
// askImage (fetch simulado)
const reply200 = (d) => async () => ({ ok: true, json: async () => d });
let sent;
globalThis.fetch = async (u, o) => { sent = JSON.parse(o.body); return reply200({ image: "data:image/jpeg;base64,AA==" })(); };
assert.equal(await askImage("un pikachu"), "data:image/jpeg;base64,AA==");
assert.deepEqual(sent, { image: "un pikachu" });
for (const d of [{}, null, { image: 5 }, { image: "https://x.com/a.jpg" }]) { globalThis.fetch = reply200(d); await assert.rejects(askImage("x"), /no válida/); }
globalThis.fetch = async () => ({ ok: false, status: 429 });
await assert.rejects(askImage("x"), (e) => errKind(e) === "rate");
console.log("ok askImage");
for (const [t, x] of [["Puedes hacerme una imagen de un teppig?", "un teppig"], ["dibújame un gato, por favor", "un gato,"], ["genera una foto de Pikachu.", "Pikachu"]]) assert.equal(pideImagen(t)?.replace(/,$/, ""), x.replace(/,$/, ""));
for (const t of ["he visto una imagen de un teppig", "puedes hacerme un resumen?", "dibujante de cómics", "hola", ""]) assert.equal(pideImagen(t), null);
console.log("ok pideImagen");
