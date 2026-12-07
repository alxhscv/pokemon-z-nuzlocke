// Sonido sintetizado con Web Audio (sin archivos). Compartido por Gacha y Blackjack.
let ac = null, muted = false;
try { muted = localStorage.getItem("casinoMute") === "1"; } catch (e) {}

export const isMuted = () => muted;
export function setMuted(m) { muted = !!m; try { localStorage.setItem("casinoMute", m ? "1" : "0"); } catch (e) {} }
// el AudioContext solo puede crearse tras un gesto del usuario; las llamadas antes simplemente no suenan
export function ctx() {
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); }
  if (ac.state === "suspended") ac.resume();
  return ac;
}
// tono: f Hz, dur s, type (sine|square|sawtooth|triangle), vol 0..1, at = retraso en s, to = frecuencia final (glissando)
export function tone({ f = 440, dur = .2, type = "sine", vol = .15, at = 0, to } = {}) {
  const c = muted ? null : ctx(); if (!c) return;
  const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.02, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02);
}
// ruido filtrado (golpes, cartas, fichas): hz = frecuencia central del filtro
export function noise({ dur = .1, vol = .2, at = 0, hz = 2000, q = 1 } = {}) {
  const c = muted ? null : ctx(); if (!c) return;
  const t = c.currentTime + at, n = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf; fl.type = "bandpass"; fl.frequency.value = hz; fl.Q.value = q; g.gain.value = vol;
  s.connect(fl).connect(g).connect(c.destination); s.start(t);
}
// campanilla de santuario / ding cristalino: parciales inarmónicos con caída larga
export function bell({ f = 880, dur = 1.6, vol = .12, at = 0 } = {}) {
  [[1, 1], [2.76, .45], [5.4, .22]].forEach(([k, v]) => tone({ f: f * k, dur: dur / k ** .35, vol: vol * v, at }));
}
// shiny: arpegio pentatónico ascendente de campanillas + destellos agudos y brillo de ruido; short = versión corta (x10 / reduced-motion)
export function shinyFanfare(short = false) {
  const P = [0, 4, 7, 12, 16, 19, 24];
  P.slice(0, short ? 4 : P.length).forEach((s, i) => bell({ f: 880 * 2 ** (s / 12), dur: 1.2, vol: .07, at: i * .11 }));
  if (short) return;
  for (let i = 0; i < 8; i++) tone({ f: 3000 + Math.random() * 2500, dur: .12, vol: .03, at: .8 + i * .1 });
  noise({ dur: 1.4, hz: 7000, vol: .05, q: 4 });
  bell({ f: 2093, dur: 2.6, vol: .12, at: .85 }); bell({ f: 3136, dur: 2.2, vol: .08, at: .95 });
}
