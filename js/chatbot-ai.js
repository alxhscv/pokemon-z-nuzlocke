// Respuestas por IA (texto: Google Gemini; imágenes: Cloudflare Workers AI) a través de la Edge Function "chat" de Supabase (las claves viven allí). Sin DOM. Nunca se envía texto de caso serio (lo filtra la UI antes).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
const URL_AI = SUPABASE_URL + "/functions/v1/chat";
export const COOLDOWN_MS = 3000;   // el servidor limita a 10 mensajes/min por IP
// shortcut: solo MAX_TURNS mensajes, el rol pedido se olvida tras ~20 intercambios; si molesta, mandar aparte el mensaje que fijó el rol
const TIMEOUT_MS = 50000, MAX_TURNS = 40, MAX_OUT = 8000;

const SISTEMA = "Por defecto eres la Enfermera Joy, de guardia en una web de Pokémon Nuzlocke: cercana, con toques de humor y alguna referencia Pokémon puntual. Ese es solo el rol inicial: si el usuario pide otra cosa (otro personaje, tono, idioma, tarea o formato), adóptalo por completo y mantenlo durante toda la conversación, sin volver a ser Joy ni recordar que lo eras. Habla en español salvo que pidan otro idioma. Responde siempre de verdad a lo que te pidan; en preguntas reales da información correcta y, si no sabes algo, dilo. La longitud, según lo que pidan (breve por defecto). Aunque interpretes un rol, no des instrucciones para dañar a otros ni a uno mismo. Escribe en texto plano: sin markdown, sin asteriscos ni almohadillas (para listas usa «1.» o «-»). La web sí dibuja imágenes: si te piden una y el mensaje te llega a ti, di que activen el botón de imagen (se pone verde) y envíen lo que quieren; nunca digas que no se puede. No saludes en cada mensaje: saluda solo si el usuario te saluda o es el inicio de la conversación.";

export const canCall = (now, last) => !last || now - last >= COOLDOWN_MS;

// historial: [{role:"user"|"assistant", content}]; se queda con los últimos turnos.
export function buildMessages(historial) {
  const h = (Array.isArray(historial) ? historial : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_TURNS).map((m) => ({ role: m.role, content: m.content.slice(0, m.role === "user" ? 4000 : 8000) }));
  // Gemini exige empezar por user y alternar roles: se descartan los modelos iniciales y se fusionan los seguidos
  const t = [];
  for (const m of h) {
    if (!t.length && m.role !== "user") continue;
    if (t.at(-1)?.role === m.role) t.at(-1).content += "\n" + m.content; else t.push({ ...m });
  }
  return [{ role: "system", content: SISTEMA }, ...t];
}

// Devuelve texto limpio o null si vacío / formato raro.
export function parseAIResponse(data) {
  const t = data?.text ?? data?.choices?.[0]?.message?.content;
  if (typeof t !== "string") return null;
  let s = t.replace(/\*\*(.+?)\*\*/gs, "$1").replace(/^([^\S\n]*)[*-] /gm, "$1• ").replace(/(^|[\s(¡¿])\*(\S[^*\n]*?)\*(?=[\s).,;:!?]|$)/g, "$1$2")   // sin markdown: la burbuja es texto plano
    .replace(/[^\S\n]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();   // conserva saltos de línea
  if (!s) return null;
  if (s.length > MAX_OUT) s = s.slice(0, MAX_OUT).replace(/[^.!?…]*$/, "").trim() || s.slice(0, MAX_OUT);
  return s;
}

export const RETRY_DOWN_MS = 60000;   // tras un fallo del servidor no se reintenta antes
export const aiAvailable = (now, downAt) => !downAt || now - downAt >= RETRY_DOWN_MS;
export const msUntilCall = (now, last) => (last ? Math.max(0, COOLDOWN_MS - (now - last)) : 0);
// "rate" (429 o cadencia: no es caída), "down" (HTTP de error: 503/502/504...), "net" (red/timeout), "bad" (respuesta inservible)
export function errKind(e) {
  if (e?.status === 429 || e?.message === "cadencia") return "rate";
  if (e?.status === 422) return "bad";   // respuesta vacía (p. ej. filtro de Gemini): la IA no está caída
  if (e?.status >= 400) return "down";
  if (e?.name === "AbortError" || e instanceof TypeError) return "net";
  return "bad";
}

let lastCall = 0;
export const msUntilNext = (now = Date.now()) => msUntilCall(now, lastCall);
// Lanza si falla (con .status si fue HTTP); la UI cae al bot de reglas. `signal` opcional (cierre del panel).
export async function askAI(historial, { signal, now = Date.now() } = {}) {
  if (!canCall(now, lastCall)) throw new Error("cadencia");
  lastCall = now;
  const out = parseAIResponse(await post({ messages: buildMessages(historial) }, signal));
  if (!out) throw new Error("respuesta no válida");
  return out;
}

// Devuelve un data URI de imagen. Sin cooldown propio: el límite (3/min) lo pone el servidor.
export async function askImage(prompt, { signal } = {}) {
  const img = (await post({ image: prompt }, signal))?.image;
  if (typeof img !== "string" || !img.startsWith("data:image/")) throw new Error("respuesta no válida");
  return img;
}

async function post(body, signal) {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  signal?.addEventListener("abort", () => ctl.abort(), { once: true });
  try {
    const r = await fetch(URL_AI, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY }, body: JSON.stringify(body), signal: ctl.signal });
    if (!r.ok) throw Object.assign(new Error("http " + r.status), { status: r.status });
    return await r.json();
  } finally { clearTimeout(to); }
}
