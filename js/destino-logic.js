// Lógica pura del botón del destino: sin DOM ni imports.
export const PROB = 1 / 100;

// rng por defecto: uniforme en [0,1) con 32 bits (crypto, no Math.random).
export function cryptoRng() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
}

// Exacto 1/100: muestreo por rechazo (descarta v >= floor(2^32/100)*100 para evitar sesgo de módulo).
const LIM = Math.floor(4294967296 / 100) * 100;
export function cryptoRoll() {
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= LIM);
  return a[0] % 100 === 0;
}

// true = cierra la web. Con rng inyectado ([0,1)) compara con PROB; sin él usa cryptoRoll.
export function roll(rng) {
  return rng ? rng() < PROB : cryptoRoll();
}
