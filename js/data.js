import { $, S, db, esc, playerIcon, toast } from "./core.js";
import { renderRoutes } from "./rutas.js";
import { renderGraveyard, renderMyColumns } from "./mons.js";
import { refreshPayo, renderMedalsEdit, renderPayos } from "./payos.js";
import { renderConectados } from "./presence.js";
import { renderBannerGrid, renderPwNote, renderWipe } from "./perfil.js";
import { renderRanking } from "./ranking.js";
import { renderAlbum } from "./album.js";
import { refreshGacha } from "./casino-gacha.js";
import { renderMercado } from "./mercado.js";
import { loadDrops } from "./tickets.js";
import { repaintTickets } from "./ruleta-locke.js";
import { renderProdigio } from "./prodigio.js";

let channel = null, rsChannel = null, pfChannel = null, pwChannel = null, dtChannel = null, wpChannel = null, pdChannel = null, rtTimer = null;

// ===================== datos + render =====================
export async function reload() {
  if (!S.user || !S.run) return;
  const [plr, { data: en, error: enErr }, { data: rs, error: rsErr }, bt, wl, alb, pt, mk, be, pw, pd] = await Promise.all([
    db.from("players").select("id, user_id, badges, profiles(display_name, color, avatar, banner, motto)").eq("run_id", S.run.id).order("created_at"),
    db.from("entries").select().eq("run_id", S.run.id).order("created_at"),
    db.from("route_status").select("user_id,route,status"),
    db.from("battles").select().order("created_at", { ascending: false }).limit(100),
    db.from("wallets").select("user_id,coins"),
    S.isAdmin ? { data: [] } : db.from("album").select("n,cnt,shiny_cnt").eq("user_id", S.user.id),
    S.isAdmin ? { data: [] } : db.from("gacha_pity").select("pity").eq("user_id", S.user.id).maybeSingle(),
    db.from("market").select().eq("status", "active").order("created_at", { ascending: false }).limit(500),
    db.from("bet_events").select().order("created_at", { ascending: false }).limit(60),
    db.from("password_requests").select("user_id,created_at,forgot,username").order("created_at"),
    db.from("prodigy_trades").select(),
    loadDrops().catch((e) => console.warn(e)),
  ]);
  let bo, bb;
  if (!be.error && !S.betting) {   // opciones y apuestas solo de los eventos cargados
    const ids = (be.data || []).map((e) => e.id);
    [bo, bb] = ids.length ? await Promise.all([db.from("bet_options").select().in("event_id", ids).order("sort"), db.from("bets").select().in("event_id", ids).order("created_at")]) : [{ data: [] }, { data: [] }];
  }
  // juicios: no cerrados + últimos 10 cerrados; roles/pruebas solo del abierto
  const [tOpen, tClosed] = await Promise.all([db.from("trials").select().neq("status", "closed").order("created_at", { ascending: false }), db.from("trials").select().eq("status", "closed").order("closed_at", { ascending: false }).limit(10)]);
  let tv, tr, te;
  if (!tOpen.error && !tClosed.error) {
    S.trials = [...tOpen.data, ...tClosed.data];
    const ids = S.trials.map((t) => t.id), op = S.trials.find((t) => t.status === "open");
    [tv, tr, te] = await Promise.all([ids.length ? db.from("trial_votes").select().in("trial_id", ids) : { data: [] }, op ? db.from("trial_roles").select().eq("trial_id", op.id) : { data: [] }, op ? db.from("trial_evidence").select().eq("trial_id", op.id).order("id") : { data: [] }]);
  }
  if (!S.user || !S.run) return;   // se cerró sesión mientras cargaba
  if (tv && !tv.error && !tr.error && !te.error) { S.trialVotes = tv.data; S.trialRoles = tr.data; S.trialEvidence = te.data; }
  if (bo && !bo.error && !bb.error && !S.betting) { S.betEvents = be.data || []; S.betOptions = bo.data || []; S.bets = bb.data || []; }   // si falla (p. ej. SQL sin aplicar) se conserva lo anterior
  if (!pw.error) S.pwRequests = pw.data || [];
  if (!pd.error) S.prodigy = pd.data || [];
  const pl = plr.data;
  if (!plr.error) S.players = pl || [];   // si una consulta falla se conserva lo anterior en vez de vaciar la pantalla
  if (!enErr) S.entries = en || [];
  if (!rsErr) S.routeStatus = rs || [];
  if (!bt.error) S.battles = bt.data || [];
  if (!mk.error) S.market = mk.data || [];
  if (!alb.error && !S.pulling) S.album = new Map((alb.data || []).map((r) => [r.n, { c: r.cnt, s: r.shiny_cnt }]));   // si falla la consulta (o hay tirada en curso) se conserva el álbum anterior
  if (!pt.error && !S.pulling) S.pity = pt.data?.pity || 0;
  if (!S.pulling && !S.betting) S.wallets = Object.fromEntries((wl.data || []).map((w) => [w.user_id, w.coins]));
  S.myPlayer = S.players.find((p) => p.user_id === S.user.id) || S.myPlayer;
  const mp = S.players.find((p) => p.user_id === S.user.id);
  if (mp?.profiles) S.profile = mp.profiles;
  render();
}

document.addEventListener("gacha-done", () => reload());   // resincroniza tras una tirada (evita ciclo de import con casino-gacha)

export function subscribe() {
  channel?.unsubscribe();
  channel = db.channel(`run-${S.run.id}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "entries", filter: `run_id=eq.${S.run.id}` }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "players", filter: `run_id=eq.${S.run.id}` }, onRealtime)
    .subscribe();
  rsChannel?.unsubscribe();
  pfChannel?.unsubscribe();
  pfChannel = db.channel("profiles-ch").on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles" }, onRealtime).subscribe();
  rsChannel = db.channel("route-status").on("postgres_changes", { event: "*", schema: "public", table: "route_status" }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "battles" }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "wallets" }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "album" }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "market" }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "gacha_pity" }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "bet_events" }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "bet_options" }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "bets" }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "trials" }, onRealtime)
    .on("postgres_changes", { event: "*", schema: "public", table: "trial_votes" }, onRealtime)
    .subscribe();
  pwChannel?.unsubscribe();   // canal aparte: si falta el SQL no arrastra a los demás
  pwChannel = db.channel("pw-requests").on("postgres_changes", { event: "*", schema: "public", table: "password_requests" }, (p) => {
    if (S.isAdmin && p.eventType !== "DELETE") toast("Nueva petición de cambio de contraseña (pestaña Payos).");
    onRealtime();
  }).subscribe();
  dtChannel?.unsubscribe();
  dtChannel = db.channel("drop-tickets").on("postgres_changes", { event: "*", schema: "public", table: "drop_tickets" }, onRealtime).subscribe();
  pdChannel?.unsubscribe();   // canal aparte por si falta el SQL
  pdChannel = db.channel("prodigy").on("postgres_changes", { event: "*", schema: "public", table: "prodigy_trades" }, onRealtime).subscribe();
  // los borrados de `entries` no llegan con filtro por run: avisa la fila de `wipes` (canal aparte por si falta el SQL)
  wpChannel?.unsubscribe();
  wpChannel = db.channel("wipes").on("postgres_changes", { event: "INSERT", schema: "public", table: "wipes" }, onRealtime).subscribe();
}

// cambio en vivo: destello del punto rojo + recarga
export function onRealtime() {
  const dot = $("liveDot");
  if (dot) { dot.classList.remove("on"); void dot.offsetWidth; dot.classList.add("on"); }
  clearTimeout(rtTimer);
  rtTimer = setTimeout(reload, 300);   // varios eventos seguidos → una sola recarga
}

export function render() {
  $("userChip").innerHTML = `${playerIcon(S.profile)}<span class="uname">${esc(S.profile.display_name)}</span>`;
  $("menuProfile").classList.toggle("hidden", S.isAdmin);
  $("menuIntro").classList.toggle("hidden", !S.isAdmin);
  $("menuMode").classList.toggle("hidden", !S.canToggleAdmin); $("menuModeName").textContent = S.isAdmin ? "Admin" : "Normal";
  $("meChip").innerHTML = `${playerIcon(S.profile)}${esc(S.profile.display_name)}`;
  renderRoutes();
  renderProdigio();
  renderMyColumns();
  renderPayos();
  renderConectados();
  renderGraveyard();
  renderMedalsEdit();
  renderBannerGrid();
  refreshPayo();
  renderRanking();
  renderAlbum();
  refreshGacha();
  renderMercado();
  renderPwNote();
  renderWipe();
  repaintTickets();
}

export function unsubscribeAll() { clearTimeout(rtTimer); channel?.unsubscribe(); rsChannel?.unsubscribe(); pfChannel?.unsubscribe(); pwChannel?.unsubscribe(); dtChannel?.unsubscribe(); wpChannel?.unsubscribe(); pdChannel?.unsubscribe(); }
