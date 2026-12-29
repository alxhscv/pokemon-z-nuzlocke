// Proxy del chatbot (Enfermera Joy): texto con Google Gemini (secreto GEMINI_API_KEY) e imágenes con Cloudflare Workers AI (CF_ACCOUNT_ID y CF_API_TOKEN).
const ORIGINS = ["https://alxhscv.github.io", "http://localhost:8000", "http://127.0.0.1:8000", "http://localhost:5500", "http://127.0.0.1:5500"];
const MODEL = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";
const SISTEMA = "Por defecto eres la Enfermera Joy, de guardia en una web de Pokémon Nuzlocke: cercana, con toques de humor y alguna referencia Pokémon puntual. Ese es solo el rol inicial: si el usuario pide otra cosa (otro personaje, tono, idioma, tarea o formato), adóptalo por completo y mantenlo durante toda la conversación, sin volver a ser Joy ni recordar que lo eras. Habla en español salvo que pidan otro idioma. Responde siempre de verdad a lo que te pidan; en preguntas reales da información correcta y, si no sabes algo, dilo. La longitud, según lo que pidan (breve por defecto). Aunque interpretes un rol, no des instrucciones para dañar a otros ni a uno mismo. Escribe en texto plano: sin markdown, sin asteriscos ni almohadillas (para listas usa «1.» o «-»). La web sí dibuja imágenes: si te piden una y el mensaje te llega a ti, di que activen el botón de imagen (se pone verde) y envíen lo que quieren; nunca digas que no se puede. No saludes en cada mensaje: saluda solo si el usuario te saluda o es el inicio de la conversación.";
const hits = new Map<string, number[]>();

// flux no conoce a casi ningún Pokémon ni entiende bien el español: Gemini lo convierte en una descripción visual en inglés
async function describir(pedido: string): Promise<string> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return pedido;
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "Turn the request into one English prompt for an image generator, at most 80 words, plain text only. The generator does not know character names: for a Pokémon or other fictional character, describe its species shape, colours, markings and art style (official anime style unless another is asked). Fix misspelled names." }] },
        contents: [{ role: "user", parts: [{ text: pedido }] }],
        generationConfig: { maxOutputTokens: 1000, temperature: 0.4 },
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return pedido;
    const d = await r.json();
    return d?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("").trim().slice(0, 2048) || pedido;
  } catch {
    return pedido;
  }
}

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

  // límite por IP: 10 peticiones por minuto (en memoria, por instancia)
  const ip = (req.headers.get("x-forwarded-for") || "?").split(",")[0].trim();
  const now = Date.now();
  const limited = (k: string, max: number) => {
    const arr = (hits.get(k) || []).filter((t) => now - t < 60000);
    if (arr.length >= max) return true;
    arr.push(now); hits.set(k, arr);
    if (hits.size > 5000) hits.clear();
    return false;
  };
  if (limited(ip, 10)) return json({ error: "rate" }, 429, o);

  let body: { messages?: { role?: string; content?: string }[]; image?: unknown };
  try { body = await req.json(); } catch { return json({ error: "json" }, 400, o); }

  if (body?.image !== undefined) {
    const account = Deno.env.get("CF_ACCOUNT_ID")?.trim(), token = Deno.env.get("CF_API_TOKEN")?.trim();
    if (!account || !token) return json({ error: "no_key" }, 503, o);
    if (!/^[0-9a-f]{32}$/i.test(account)) return json({ error: "bad_account_id" }, 503, o);   // el Account ID son 32 hex
    const prompt = typeof body.image === "string" ? body.image.trim() : "";
    if (!prompt || prompt.length > 2048) return json({ error: "empty" }, 400, o);
    if (limited("img:" + ip, 3)) return json({ error: "rate" }, 429, o);
    try {
      const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ prompt: await describir(prompt), steps: 4 }),
        signal: AbortSignal.timeout(30000),   // + 10 s de describir: por debajo de los 50 s del cliente
      });
      if (!r.ok) return json({ error: "upstream", status: r.status, code: (await r.json().catch(() => null))?.errors?.[0]?.code }, 502, o);
      const img = (await r.json())?.result?.image;
      if (!img) return json({ error: "vacio" }, 422, o);
      return json({ image: "data:image/jpeg;base64," + img }, 200, o);
    } catch {
      return json({ error: "timeout" }, 504, o);
    }
  }

  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return json({ error: "no_key" }, 503, o);
  const raw = (Array.isArray(body?.messages) ? body.messages : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    // shortcut: solo 40 mensajes, el rol pedido se olvida tras ~20 intercambios; si molesta, mandar aparte el mensaje que fijó el rol
    .slice(-40).map((m) => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.content!.slice(0, m.role === "user" ? 4000 : 8000) }] }));
  // tope total de entrada (endpoint público): se quitan los turnos más antiguos
  while (raw.length > 1 && raw.reduce((n, m) => n + m.parts[0].text.length, 0) > 40000) raw.shift();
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
        generationConfig: { maxOutputTokens: 4000, temperature: 0.9 },
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (!r.ok) return json({ error: "upstream", status: r.status }, 502, o);
    const d = await r.json();
    const text = d?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("").trim();
    if (!text) return json({ error: "vacio" }, 422, o);
    return json({ text: text.slice(0, 8000) }, 200, o);
  } catch {
    return json({ error: "timeout" }, 504, o);
  }
});
