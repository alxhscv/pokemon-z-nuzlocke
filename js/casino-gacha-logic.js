// Gacha: rareza SOLO cosmética (sin DOM ni imports, se prueba en Node: scripts/test-gacha.mjs).
export const TIERS = [
  { name: "Común", color: "#9aa5b1", charge: 900 },
  { name: "Raro", color: "#3b9cff", charge: 1300 },
  { name: "Épico", color: "#b05cff", charge: 1800,   // pseudolegendarios + iniciales finales + algunos icónicos
    ids: [149, 248, 373, 376, 445, 635, 706, 784, 887, 998, 3, 6, 9, 154, 157, 160, 254, 257, 260, 392, 395, 389, 497, 500, 503, 652, 655, 658, 724, 727, 730, 812, 815, 818, 908, 911, 914, 130, 143, 131, 448, 468, 197, 196,
      984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995, 1005, 1006, 1009, 1010, 1020, 1021, 1022, 1023] },   // + Paradox y similares (extras del Álbum, n 1019..1043)
  { name: "Legendario", color: "#ffb400", charge: 2400, // legendarios reales
    ids: [144, 145, 146, 150, 243, 244, 245, 249, 250, 377, 378, 379, 380, 381, 382, 383, 384, 480, 481, 482, 483, 484, 485, 486, 487, 488, 638, 639, 640, 641, 642, 643, 644, 645, 646, 716, 717, 718, 785, 786, 787, 788, 789, 790, 791, 792, 888, 889, 890, 898] },
  { name: "Mítico", color: "#ff4fd8", charge: 3000,     // singulares y míticos
    ids: [151, 251, 385, 386, 489, 490, 491, 492, 493, 494, 647, 648, 649, 719, 720, 721, 801, 802, 807, 808, 809, 893, 1025] },
];
// id nacional -> índice de tier: lista especial, si no Raro (id%4===0) o Común
export const tierOf = (id) => { const i = TIERS.findIndex((t) => t.ids?.includes(id)); return i >= 0 ? i : id % 4 === 0 ? 1 : 0; };
