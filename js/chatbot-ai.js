// Respuestas por IA (Google Gemini) a través de la Edge Function "chat" de Supabase (la clave vive allí). Sin DOM. Nunca se envía texto de caso serio (lo filtra la UI antes).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
const URL_AI = SUPABASE_URL + "/functions/v1/chat";
export const COOLDOWN_MS = 3000;   // el servidor limita a 10 mensajes/min por IP
const TIMEOUT_MS = 15000, MAX_TURNS = 6, MAX_OUT = 500;

const SISTEMA = "Eres la Enfermera Joy, de guardia en una web de Pokémon Nuzlocke. Responde siempre en español, cercana y con humor, con referencias a Pokémon y al Nuzlocke. Máximo 2-3 frases cortas. No des consejos médicos ni psicológicos y no finjas ser una profesional: eres un bot de apoyo moral. No incluyas enlaces.";

export const canCall = (now, last) => !last || now - last >= COOLDOWN_MS;

// historial: [{role:"user"|"assistant", content}]; se queda con los últimos turnos.
export function buildMessages(historial) {
  const h = (Array.isArray(historial) ? historial : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_TURNS).map((m) => ({ role: m.role, content: m.content.slice(0, 300) }));
  return [{ role: "system", content: SISTEMA }, ...h];
}

// Devuelve texto limpio o null si vacío / con URLs / formato raro.
export function parseAIResponse(data) {
  const t = data?.text ?? data?.choices?.[0]?.message?.content;
  if (typeof t !== "string") return null;
  let s = t.replace(/\s+/g, " ").trim();
  if (!s || /https?:|www\.|\w\.(com|org|net|es|io|ai)\b/i.test(s)) return null;
  if (s.length > MAX_OUT) s = s.slice(0, MAX_OUT).replace(/[^.!?…]*$/, "").trim() || s.slice(0, MAX_OUT);
  return s;
}

let lastCall = 0;
// Lanza si falla; la UI cae al bot de reglas. `signal` opcional (cierre del panel).
export async function askAI(historial, { signal, now = Date.now() } = {}) {
  if (!canCall(now, lastCall)) throw new Error("cadencia");
  lastCall = now;
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  signal?.addEventListener("abort", () => ctl.abort(), { once: true });
  try {
    const r = await fetch(URL_AI, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY }, body: JSON.stringify({ messages: buildMessages(historial) }), signal: ctl.signal });
    if (!r.ok) throw new Error("http " + r.status);
    const out = parseAIResponse(await r.json());
    if (!out) throw new Error("respuesta no válida");
    return out;
  } finally { clearTimeout(to); }
}
