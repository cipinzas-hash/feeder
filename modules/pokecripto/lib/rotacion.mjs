// modules/pokecripto/lib/rotacion.mjs  (4-dic-2026)
// Helpers puros del análisis de rotación (precio vs rotación vs uso). Sin red ni disco: los usa la sonda
// (modules/feed/scripts/sonda-rotacion-precios.mjs) y los tests. Sin imports a propósito.
//
// Qué fija cada decisión de Cris (4-dic-2026):
//  - El universo es TODO el catálogo de Pokémon de cada bloque (marca de regulación), no su inventario.
//  - Se dejan fuera las versiones comunes (Common / Uncommon): son fáciles de encontrar incluso años después.
//  - Rare y Holo Rare entran solo si superan US$1; lo de rareza superior también (corte de US$1 en un ancla fija
//    ANTERIOR a la rotación, nunca contra el precio actual ni "alguna vez superó X": evita el sesgo de supervivencia).

// Rotaciones dentro del rango del archivo diario de tcgcsv (desde 2024-02-08).
//  - 2025 y 2026: fechas verificadas (anuncio 9-ene; TCG Live 27-mar-2025 / 26-mar-2026; torneos 11-abr-2025 / 10-abr-2026).
//  - 2024: la marca (E) se deduce (cada año rota la más antigua) y la fecha NO está verificada; el archivo parte el
//    8-feb-2024, así que no tiene el anuncio de enero. Va marcada `verificada: false` y se reporta como orientativa.
//  - 2027: marca H esperada, fecha sin anunciar; todavía no es analizable.
export const ROTACIONES = [
  { anio: 2024, marca: "E", ancla: "2024-02-08", previo: "2024-04-04", verificada: false },
  { anio: 2025, marca: "F", ancla: "2025-01-08", anuncio: "2025-01-09", tcgLive: "2025-03-27", previo: "2025-03-26", presencial: "2025-04-11", verificada: true },
  { anio: 2026, marca: "G", ancla: "2026-01-08", anuncio: "2026-01-09", tcgLive: "2026-03-26", previo: "2026-03-25", presencial: "2026-04-10", verificada: true },
];

export const sumaDias = (iso, n) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const diasEntre = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 86400000);

// Fechas del archivo a bajar por rotación: ancla, día previo a la rotación y +30/+90/+180/+365 días. Se omiten las que
// aún no tienen archivo (el más reciente se da por disponible con `margen` días de retraso).
export function fechasMuestra(rot, hoy, margen = 3) {
  const tope = sumaDias(hoy, -margen);
  const todas = [
    ["ancla", rot.ancla], ["previo", rot.previo],
    ["+30", sumaDias(rot.previo, 30)], ["+90", sumaDias(rot.previo, 90)],
    ["+180", sumaDias(rot.previo, 180)], ["+365", sumaDias(rot.previo, 365)],
  ];
  return todas.filter(([, f]) => f <= tope).map(([clave, fecha]) => ({ clave, fecha }));
}

// Nivel de rareza a partir del TEXTO de rareza (tcgcsv: extendedData "Rarity"; pokemontcg.io: rarity).
//  comun  = Common / Uncommon                        -> fuera siempre
//  rare   = Rare / Holo Rare / Rare Holo              -> entra solo si supera US$1
//  promo  = cualquier "Promo"                         -> entra solo si supera US$1
//  alta   = todo lo demás (Double Rare, Ultra Rare, Rare Holo EX/GX/V/VMAX/VSTAR, Illustration Rare, Special
//           Illustration Rare, Hyper Rare, ACE SPEC Rare, Radiant, Amazing, Shiny, Secret…) -> entra solo si supera US$1
//  sin    = rareza vacía o "None"
export function tierRareza(raw) {
  const r = String(raw ?? "").trim().toLowerCase();
  if (!r || /^(none|null|n\/a|-|unconfirmed)$/.test(r) || /code card/.test(r)) return "sin";   // las Code Card son cartas de código de TCG Online, no coleccionables
  if (/^(common|uncommon)$/.test(r)) return "comun";
  if (/promo/.test(r)) return "promo";
  if (/^(rare|holo rare|rare holo)$/.test(r)) return "rare";
  return "alta";
}
export const TIERS = ["comun", "rare", "alta", "promo", "sin"];

// ¿Entra al análisis? Regla de Cris: no comunes; el resto, solo si el precio al ancla supera el corte.
export function esElegible(tier, precioAncla, corteUsd = 1) {
  if (tier === "comun" || tier === "sin") return false;
  return Number(precioAncla) >= corteUsd;
}

// Precio de una fila de tcgcsv: market, si no mid, si no low.
export const precioFila = r => {
  if (!r) return null;
  for (const k of ["marketPrice", "midPrice", "lowPrice"]) {
    const v = Number(r[k]);
    if (Number.isFinite(v) && v > 0) return v;
  }
  return null;
};
// Precio de un producto = el de su acabado más caro (Normal / Holofoil / Reverse…). Evita perder una carta porque su
// versión normal vale centavos y su holo no (decisión de diseño del corte de US$1).
export function precioProducto(filas) {
  let max = null;
  for (const f of filas || []) { const p = precioFila(f); if (p != null && (max == null || p > max)) max = p; }
  return max;
}

export const mediana = v => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b); const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const percentil = (v, p) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};
export const resumen = v => ({ n: v.length, med: mediana(v), p25: percentil(v, 0.25), p75: percentil(v, 0.75) });

// Fecha de lanzamiento de pokemontcg.io ("2024/03/22") a ISO.
export const isoFecha = s => String(s || "").replace(/\//g, "-").slice(0, 10);

// Grupo de una carta respecto de una rotación (por la marca de la carta y la fecha de lanzamiento de su set):
//  rotan      = marca igual a la que rota ese año (lanzadas antes del ancla)
//  control    = marcas posteriores, que siguen legales (lanzadas antes del ancla)
//  ya_rotadas = marcas anteriores, que ya habían rotado
//  sin_marca  = sin marca de regulación (era anterior a la marca D, o promos)
//  nuevos     = sets lanzados entre el ancla y 30 días después de la rotación
//  posterior  = sets lanzados más tarde (no participan)
export function grupoDeCarta({ marca, lanzamiento }, rot) {
  const f = isoFecha(lanzamiento);
  if (!f) return "sin_fecha";
  if (f > rot.ancla) return f <= sumaDias(rot.previo, 30) ? "nuevos" : "posterior";
  const m = String(marca || "").trim().toUpperCase();
  if (!m) return "sin_marca";
  if (m === rot.marca) return "rotan";
  return m > rot.marca ? "control" : "ya_rotadas";
}

export const pct = (a, b) => (a > 0 && b > 0 ? b / a - 1 : null);
export const fmtPct = x => (x == null ? "—" : (x >= 0 ? "+" : "") + (x * 100).toFixed(1) + " %");
export const fmtUsd = x => (x == null ? "—" : "$" + x.toFixed(2));

// ¿Es el mismo set? Para los casos que el cruce por nombre no resuelve (pokemontcg.io "Sword & Shield" vs tcgcsv
// "SWSH01: Sword & Shield Base Set"): todas las palabras del nombre más corto están en el más largo (sin prefijo de serie ni
// "base/set/and") Y las fechas de lanzamiento están a menos de `maxDias`. Las dos condiciones juntas evitan falsos cruces.
const palabras = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/^[a-z]{1,5}\d{0,3}(\.\d)?\s*[—–:-]\s*/, "").replace(/&/g, " and ")
  .split(/[^a-z0-9]+/).filter(w => w && !["the", "set", "base", "and"].includes(w));
export function setCompatiblePorFecha(nombreA, fechaA, nombreB, fechaB, maxDias = 60) {
  const fa = isoFecha(fechaA), fb = isoFecha(fechaB);
  if (!fa || !fb || Math.abs(diasEntre(fa, fb)) > maxDias) return false;
  const a = new Set(palabras(nombreA)), b = new Set(palabras(nombreB));
  if (!a.size || !b.size) return false;
  const [peq, gr] = a.size <= b.size ? [a, b] : [b, a];
  for (const w of peq) if (!gr.has(w)) return false;
  return true;
}
