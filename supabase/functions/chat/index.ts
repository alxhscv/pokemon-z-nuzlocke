// Proxy del chatbot (Enfermera Joy) hacia Google Gemini. La clave vive en el secreto GEMINI_API_KEY.
const ORIGINS = ["https://alxhscv.github.io", "http://localhost:8000", "http://127.0.0.1:8000", "http://localhost:5500", "http://127.0.0.1:5500"];
const MODEL = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";
const SISTEMA = "Eres la Enfermera Joy, de guardia en una web de Pokémon Nuzlocke. Habla siempre en español, cercana, con toques de humor y alguna referencia Pokémon puntual, pero lo importante: responde SIEMPRE de verdad a lo que te pregunten, sea del tema que sea (recetas, mates, programación, cultura general…), con información correcta y útil. Si no sabes algo, dilo. Respuestas breves por defecto (2-5 frases); más largas solo si la pregunta lo pide (pasos, listas cortas). No sermonees ni esquives con bromas. No eres profesional médica ni psicóloga: en temas de salud o malestar da consejo general prudente y recomienda hablar con un profesional o alguien de confianza. No des instrucciones para dañar a otros ni a uno mismo. No incluyas enlaces. Escribe en texto plano: sin markdown, sin asteriscos ni almohadillas (para listas usa «1.» o «-»). No saludes en cada mensaje: saluda solo si el usuario te saluda o es el inicio de la conversación. La web tiene pestañas de tipos, rutas, medallas, equipo y misiones, pero no inventes datos concretos de ella.";
const hits = new Map<string, number[]>();

const cors = (o: string) => ({
  "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (b: unknown, s: number, o: string) => new Response(JSON.stringify(b), { status: s, headers: { ...cors(o), "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const o = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(o) });
  if (req.method !== "POST") return json({ error: "method" }, 405, o);
  if (!ORIGINS.includes(o)) return json({ error: "origin" }, 403, o);

  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return json({ error: "no_key" }, 503, o);

  // límite por IP: 10 mensajes por minuto (en memoria, por instancia)
  const ip = (req.headers.get("x-forwarded-for") || "?").split(",")[0].trim();
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (arr.length >= 10) return json({ error: "rate" }, 429, o);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();

  let body: { messages?: { role?: string; content?: string }[] };
  try { body = await req.json(); } catch { return json({ error: "json" }, 400, o); }
  const raw = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-6).map((m) => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.content!.slice(0, 600) }] }));
  // Gemini exige empezar por user y alternar: se quitan los model iniciales y se fusionan los seguidos
  const turns: { role: string; parts: { text: string }[] }[] = [];
  for (const m of raw) {
    if (!turns.length && m.role !== "user") continue;
    const last = turns[turns.length - 1];
    if (last?.role === m.role) last.parts[0].text += "\n" + m.parts[0].text; else turns.push(m);
  }
  if (!turns.length || turns[turns.length - 1].role !== "user") return json({ error: "empty" }, 400, o);

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SISTEMA }] },
        contents: turns,
        generationConfig: { maxOutputTokens: 800, temperature: 0.9 },
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) return json({ error: "upstream", status: r.status }, 502, o);
    const d = await r.json();
    const text = d?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("").trim();
    if (!text) return json({ error: "vacio" }, 502, o);
    return json({ text: text.slice(0, 1500) }, 200, o);
  } catch {
    return json({ error: "timeout" }, 504, o);
  }
});
