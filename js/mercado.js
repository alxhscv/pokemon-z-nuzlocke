import { $, S, albumMon, albumNo, formTag, sprite, esc, toast } from "./core.js";
import { ask } from "./dex.js";
import { marketList, marketCancel, marketBuy, MARKET_MAX_PRICE, MARKET_MAX_LISTINGS, marketQuicksell } from "./api.js";
import { QUICKSELL } from "./config.js";
import { tierOf } from "./casino-gacha-logic.js";
import { renderAlbum } from "./album.js";
import { mountOro } from "./oro.js?v=2";

const SB = "https://assets.fakedex.es/fakedex/z/sprites/Battlers/";
const f = { sub: "buy", q: "", shiny: false, sort: "new" };
let busy = false;
const pk = (n) => albumMon(n);
export const own = (v) => (typeof v === "number" ? { c: v, s: 0 } : v || { c: 0, s: 0 });
const nf = (x) => Number(x).toLocaleString("es");
const COIN = `<img class="mk-coin" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/nugget.png" alt="" width="20" height="20" onerror="this.style.visibility='hidden'">`;
const uid = () => S.user?.id;
const sellerName = (id) => S.players?.find((x) => x.user_id === id)?.profiles?.display_name || "Jugador";

// sprite de cromo: shiny = tira de Fakedex (primer frame); si falla, el normal con filtro dorado
export function cardImg(p, shiny, px = 72) {
  const l = esc(sprite(p.id));
  if (shiny && p.extra) return `<img class="shfb" src="${l}" alt="" width="${px}" height="${px}" loading="lazy">`;   // extras: no están en Fakedex
  return shiny ? `<img class="strip" src="${SB}${String(p.n).padStart(3, "0")}s.png" data-l="${l}" alt="" width="${px}" height="${px}" loading="lazy" onerror="this.onerror=null;this.src=this.dataset.l;this.classList.remove('strip');this.classList.add('shfb')">`
    : `<img src="${l}" alt="" width="${px}" height="${px}" loading="lazy">`;
}

// precio por copia en venta rápida (Legendario+ = tier 3 o 4, derivado de TIERS/tierOf; el servidor aplica la misma tabla)
export const quickPrice = (n, shiny) => { const L = tierOf(pk(n)?.id ?? n) >= 3, Q = QUICKSELL; return shiny ? (L ? Q.shinyLegend : Q.shiny) : (L ? Q.legend : Q.normal); };
const myListings = () => (S.market || []).filter((m) => m.seller_id === uid());
const rep = () => [...(S.album || new Map())].map(([n, v]) => [n, own(v)]).filter(([, v]) => v.c >= 2 || v.s >= 2).sort((a, b) => a[0] - b[0]);

export function renderMercado() {
  const root = $("mercadoRoot");
  if (!root) return;
  if (!$("panel-mercado").classList.contains("active")) return;
  const mine = myListings(), coins = S.wallets?.[uid()] ?? 0;
  root.innerHTML = `<div class="mk-head"><div class="mk-purse"><span class="mk-lantern" aria-hidden="true">市</span><div><small>Tus fichas</small><b>${COIN}${nf(coins)}</b></div></div>
    <div class="mk-tabs" role="group" aria-label="Secciones del Mercado">${[["buy", "Comprar"], ["sell", "Vender"], ["mine", `Mis anuncios (${mine.length})`]].map(([k, l]) => `<button type="button" data-sub="${k}" aria-pressed="${f.sub === k}">${l}</button>`).join("")}</div></div>
    ${S.isAdmin ? `<p class="mk-note">Modo exhibición: el admin ve el mercado pero no puede comprar ni vender.</p>` : ""}
    <section id="oroCard" aria-label="Precio del oro"></section>
    <div id="mkBody"></div><p class="visually-hidden" id="mkLive" aria-live="polite"></p>`;
  try { mountOro($("oroCard")); } catch (e) {}   // el oro nunca debe romper el Mercado
  root.onclick = (e) => {
    const qa = e.target.closest("[data-qsall]"), qs = e.target.closest("[data-qs]");
    if (qa) return quickSellAll();
    if (qs) return quickSell(+qs.dataset.qs, qs.dataset.sh === "1");
    const s = e.target.closest("[data-sub]"), b = e.target.closest("[data-buy]"), c = e.target.closest("[data-cancel]"), v = e.target.closest("[data-sell]");
    if (s) { f.sub = s.dataset.sub; renderMercado(); }
    else if (b) buy(+b.dataset.buy);
    else if (c) cancel(+c.dataset.cancel);
    else if (v) openSell(+v.dataset.sell, v.dataset.sh === "1");
  };
  body();
}

function body() {
  const el = $("mkBody"), me = uid(), admin = !!S.isAdmin;
  if (f.sub === "buy") {
    const q = f.q.trim().toLowerCase(), coins = S.wallets?.[me] ?? 0;
    const out = (S.market || []).filter((m) => m.seller_id !== me && (!f.shiny || m.shiny)).filter((m) => {
      const p = pk(m.n); return p && (!q || String(m.n).includes(q) || p.es.toLowerCase().includes(q) || (p.en || "").toLowerCase().includes(q));
    }).sort((a, b) => f.sort === "asc" ? a.price - b.price : f.sort === "desc" ? b.price - a.price : String(b.created_at).localeCompare(String(a.created_at)));
    el.innerHTML = `<div class="mk-filters"><input type="search" id="mkQ" placeholder="Nombre o número…" autocomplete="off" aria-label="Buscar anuncios" value="${esc(f.q)}">
      <label class="mk-chk"><input type="checkbox" id="mkSh"${f.shiny ? " checked" : ""}><span>Solo shiny ★</span></label>
      <select id="mkSort" aria-label="Ordenar"><option value="new">Más recientes</option><option value="asc">Precio: menor a mayor</option><option value="desc">Precio: mayor a menor</option></select></div>
      <div class="mk-grid">${out.map((m) => card(m, `<small class="mk-by">de ${esc(sellerName(m.seller_id))}</small>`,
        `<button type="button" class="btn primary" data-buy="${m.id}"${admin || coins < m.price ? " disabled" : ""}>${coins < m.price && !admin ? "Sin fichas" : "Comprar"}</button>`)).join("")}</div>
      ${out.length ? "" : `<p class="mk-empty">No hay anuncios que coincidan. Vuelve más tarde o pon tú los tuyos a la venta.</p>`}`;
    $("mkSort").value = f.sort;
    $("mkQ").oninput = (e) => { f.q = e.target.value; body(); const i = $("mkQ"); i.focus(); i.setSelectionRange(f.q.length, f.q.length); };
    $("mkSh").onchange = (e) => { f.shiny = e.target.checked; body(); };
    $("mkSort").onchange = (e) => { f.sort = e.target.value; body(); };
  } else if (f.sub === "sell") {
    const r = rep(), n = myListings().length, bulk = r.reduce((a, [, v]) => a + (v.c - 1 >= 1 ? 1 : 0), 0);
    el.innerHTML = `${bulk ? `<p><button type="button" class="btn ghost" data-qsall="1"${admin ? " disabled" : ""}>Vender todos los repetidos normales</button> <small class="muted">Los shiny nunca entran aquí.</small></p>` : ""}<p class="muted">Solo se venden repetidos: siempre te quedas con una copia. Anuncios activos: <b>${n} / ${MARKET_MAX_LISTINGS}</b>.</p><div class="mk-grid">${r.map(([k, v]) => {
      const p = pk(k); if (!p) return "";
      return [[0, v.c], [1, v.s]].filter(([, q]) => q >= 2).map(([sh, q]) => `<div class="mk-card${sh ? " sh" : ""}">${sh ? `<i class="mk-star" aria-label="Shiny">★</i>` : ""}<span class="mk-no">Nº ${albumNo(p)}</span>${formTag(p)}${cardImg(p, sh)}<span class="mk-name">${esc(p.es)}</span><small class="mk-by">${sh ? "★ " : ""}×${q} copias</small>
        <button type="button" class="btn primary" data-sell="${k}" data-sh="${sh}"${admin ? " disabled" : ""}>Vender</button>
        <button type="button" class="btn ghost" data-qs="${k}" data-sh="${sh}"${admin ? " disabled" : ""}>Venta rápida (${nf((q - 1) * quickPrice(k, sh))})</button></div>`).join("");
    }).join("")}</div>${r.length ? "" : `<p class="mk-empty">No tienes cromos repetidos. Gira el Gacha para conseguir copias de sobra.</p>`}`;
  } else {
    const mine = myListings();
    el.innerHTML = `<div class="mk-grid">${mine.map((m) => card(m, `<small class="mk-by">Tu anuncio</small>`, `<button type="button" class="btn ghost" data-cancel="${m.id}">Cancelar</button>`)).join("")}</div>${mine.length ? "" : `<p class="mk-empty">No tienes anuncios activos.</p>`}`;
  }
}

function card(m, by, act) {
  const p = pk(m.n); if (!p) return "";
  return `<div class="mk-card${m.shiny ? " sh" : ""}">${m.shiny ? `<i class="mk-star" aria-label="Shiny">★</i>` : ""}<span class="mk-no">Nº ${albumNo(p)}</span>${formTag(p)}${cardImg(p, m.shiny)}<span class="mk-name">${esc(p.es)}</span>${by}<b class="mk-price">${COIN}${nf(m.price)}</b>${act}</div>`;
}

const say = (t) => { const l = $("mkLive"); if (l) l.textContent = t; };
const done = () => { renderMercado(); renderAlbum(); };

async function buy(id) {
  const m = (S.market || []).find((x) => x.id === id), p = m && pk(m.n);
  if (!m || !p || busy || S.isAdmin) return;
  if (!(await ask(`¿Comprar ${p.es}${m.shiny ? " ★ shiny" : ""} por ${nf(m.price)} fichas?`, "Comprar"))) return;
  busy = true;
  try {
    const r = await marketBuy(id);
    S.wallets[uid()] = r.coins;
    const al = (S.album ||= new Map()), v = own(al.get(r.n)); al.set(r.n, r.shiny ? { c: v.c, s: v.s + 1 } : { c: v.c + 1, s: v.s });
    S.market = S.market.filter((x) => x.id !== id);
    toast(`${p.es}${r.shiny ? " ★" : ""} añadido a tu álbum${r.isNew ? " (¡nuevo!)" : ""}`, false, true);
    done(); say(`Compra hecha: ${p.es}`);
  } catch (e) { toast(e.message || "No se pudo comprar", true); }
  busy = false;
}

// venta rápida: vende las copias sobrantes (deja 1) al sistema; el servidor admite 1..99 por llamada
async function runQuick(items) {
  busy = true; S.pulling = true; let gained = 0, sold = 0;
  try {
    for (const [n, sh] of items) {
      let left = (sh ? own(S.album?.get(n)).s : own(S.album?.get(n)).c) - 1;
      while (left > 0) {
        const r = await marketQuicksell(n, sh, Math.min(left, 99)), al = (S.album ||= new Map()), v = own(al.get(n));
        (S.wallets ||= {})[uid()] = r.coins; gained += r.gained; sold += r.sold; left -= r.sold;
        al.set(n, sh ? { c: v.c, s: v.s - r.sold } : { c: v.c - r.sold, s: v.s });
      }
    }
  } catch (e) { toast(e.message || "No se pudo vender", true); }
  busy = false; S.pulling = false; document.dispatchEvent(new Event("gacha-done"));   // data.js recarga álbum y fichas
  if (sold) { toast(`Vendidas ${sold} ${sold === 1 ? "copia" : "copias"}: +${nf(gained)} fichas`, false, true); say(`Venta rápida: ${sold} copias, ${gained} fichas`); }
  done();
}
export async function quickSell(n, shiny = false) {
  const p = pk(n), q = (shiny ? own(S.album?.get(n)).s : own(S.album?.get(n)).c) - 1;
  if (S.isAdmin || busy || !p || q < 1) return;
  if (!(await ask(`¿Vender ${q} ${q === 1 ? "copia" : "copias"} de ${p.es}${shiny ? " ★ shiny" : ""} por ${nf(q * quickPrice(n, shiny))} fichas? Te quedas con 1.`, "Vender"))) return;
  if (!busy) await runQuick([[n, shiny]]);
}
async function quickSellAll() {
  if (S.isAdmin || busy) return;
  const l = rep().filter(([, v]) => v.c >= 2), copies = l.reduce((a, [, v]) => a + v.c - 1, 0), total = l.reduce((a, [k, v]) => a + (v.c - 1) * quickPrice(k, false), 0);
  if (!copies) return;
  if (!(await ask(`¿Vender ${copies} copias repetidas normales de ${l.length} cromos por ${nf(total)} fichas? Te quedas con 1 de cada y los shiny no se tocan.`, "Vender todo"))) return;
  if (!busy) await runQuick(l.map(([k]) => [k, false]));
}

async function cancel(id) {
  if (busy) return;
  busy = true;
  try {
    await marketCancel(id);
    const m = S.market.find((x) => x.id === id);
    if (m) { const al = (S.album ||= new Map()), v = own(al.get(m.n)); al.set(m.n, m.shiny ? { c: v.c, s: v.s + 1 } : { c: v.c + 1, s: v.s }); }
    S.market = S.market.filter((x) => x.id !== id);
    toast("Anuncio cancelado", false, true); done(); say("Anuncio cancelado");
  } catch (e) { toast(e.message || "No se pudo cancelar", true); }
  busy = false;
}

// diálogo de venta; lo usa también el Álbum
export function openSell(n, shiny = false) {
  if (S.isAdmin) return toast("El admin no puede vender.", true);
  const p = pk(n), v = own(S.album?.get(n)), d = $("mercadoDialog");
  if (!p || !d) return;
  const opts = [[0, v.c], [1, v.s]].filter(([, q]) => q >= 2);
  if (!opts.length) return toast("Necesitas al menos 2 copias para vender (te quedas una).", true);
  if (myListings().length >= MARKET_MAX_LISTINGS) return toast(`Ya tienes ${MARKET_MAX_LISTINGS} anuncios activos.`, true);
  const sel = opts.some(([s]) => !!s === shiny) ? (shiny ? 1 : 0) : opts[0][0];
  $("mkSellBody").innerHTML = `<div class="mk-sellhead">${cardImg(p, sel)}<div><b>${esc(p.es)}</b><br><small>Nº ${albumNo(p)}</small></div></div>
    ${opts.length > 1 ? `<fieldset class="mk-var"><legend>Variante</legend>${opts.map(([s, q]) => `<label><input type="radio" name="mkVar" value="${s}"${s === sel ? " checked" : ""}> ${s ? "★ Shiny" : "Normal"} (×${q})</label>`).join("")}</fieldset>` : `<p class="muted">${sel ? "★ Shiny" : "Normal"} · ×${opts[0][1]} copias</p>`}
    <label>Precio en fichas (1 a ${nf(MARKET_MAX_PRICE)})<input id="mkPrice" type="number" inputmode="numeric" min="1" max="${MARKET_MAX_PRICE}" step="1" required></label><p class="mk-err" id="mkErr" role="alert"></p>`;
  const go = async () => {
    const price = Number($("mkPrice").value), sh = (document.querySelector('input[name="mkVar"]:checked')?.value ?? sel) == 1, err = $("mkErr");
    if (!Number.isInteger(price) || price < 1 || price > MARKET_MAX_PRICE) { err.textContent = `Escribe un precio entero entre 1 y ${nf(MARKET_MAX_PRICE)}.`; $("mkPrice").focus(); return; }
    if (busy) return;
    busy = true; $("mkSellOk").disabled = true;
    try {
      const r = await marketList(n, sh, price);
      const al = (S.album ||= new Map()), cur = own(al.get(n)); al.set(n, sh ? { c: cur.c, s: Math.max(0, cur.s - 1) } : { c: Math.max(0, cur.c - 1), s: cur.s });
      (S.market ||= []).push({ id: r.id, seller_id: uid(), n, shiny: sh, price, created_at: new Date().toISOString() });
      d.close(); toast(`${p.es} puesto a la venta por ${nf(price)} fichas`, false, true); done(); say("Anuncio publicado");
    } catch (e) { err.textContent = e.message || "No se pudo publicar"; }
    busy = false; $("mkSellOk").disabled = false;
  };
  $("mkSellForm").onsubmit = (e) => { e.preventDefault(); go(); };
  $("mkSellNo").onclick = () => d.close();
  d.showModal(); $("mkPrice").focus();
}
