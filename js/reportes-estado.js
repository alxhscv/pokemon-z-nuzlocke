// sin DOM ni imports, para poder probarlo con node (scripts/test-reportes.mjs)
const LABEL = { abierto: "Abierto", arreglado: "Arreglado, por aceptar", solucionado: "Solucionado", descartado: "Descartado" };

// quien no es staff no ve «arreglado» hasta que se acepta
export function estadoVisible(status, staff) {
  const st = status === "arreglado" && !staff ? "abierto" : status;
  return { st, label: LABEL[st] || st };
}
