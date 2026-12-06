// Helpers puros del análisis de rotación (4-dic-2026): niveles de rareza, regla de elegibilidad, grupos por marca,
// fechas de muestra y precio por acabado.
import assert from "node:assert/strict";
import { ROTACIONES, tierRareza, esElegible, grupoDeCarta, fechasMuestra, precioProducto, precioFila, sumaDias, diasEntre,
  mediana, percentil, pct, isoFecha, setCompatiblePorFecha } from "../modules/pokecripto/lib/rotacion.mjs";

// ── niveles de rareza ────────────────────────────────────────────────────────────────────────────────────────
for (const r of ["Common", "Uncommon", " common ", "UNCOMMON"]) assert.equal(tierRareza(r), "comun", r);
for (const r of ["Rare", "Holo Rare", "Rare Holo", "rare"]) assert.equal(tierRareza(r), "rare", r);
for (const r of ["Double Rare", "Ultra Rare", "Illustration Rare", "Special Illustration Rare", "Hyper Rare", "ACE SPEC Rare", "Rare Holo EX", "Rare Holo GX",
  "Rare Holo V", "Rare Holo VMAX", "Rare Holo VSTAR", "Radiant Rare", "Amazing Rare", "Shiny Rare", "Rare Secret", "Rare Rainbow", "Mega Hyper Rare"]) assert.equal(tierRareza(r), "alta", r);
for (const r of ["Promo", "Black Star Promo"]) assert.equal(tierRareza(r), "promo", r);
for (const r of ["", null, undefined, "None", "none", "N/A", "-", "Code Card", "Unconfirmed"]) assert.equal(tierRareza(r), "sin", String(r));

// ── elegibilidad: sin comunes; el resto solo con precio al ancla ≥ corte ────────────────────────────────────
assert.equal(esElegible("comun", 50), false, "un común nunca entra, aunque valga más de US$1");
assert.equal(esElegible("sin", 50), false);
assert.equal(esElegible("rare", 0.99), false);
assert.equal(esElegible("rare", 1), true, "el corte es “supera o iguala” US$1");
assert.equal(esElegible("alta", 1.5), true);
assert.equal(esElegible("alta", 0.5), false);
assert.equal(esElegible("promo", 3), true);
assert.equal(esElegible("alta", undefined), false, "sin precio al ancla no entra");
assert.equal(esElegible("alta", null), false);
assert.equal(esElegible("rare", 0.6, 0.5), true, "el corte es parámetro");

// ── precio por producto = el acabado más caro; market > mid > low ───────────────────────────────────────────────
assert.equal(precioFila({ marketPrice: 2, midPrice: 3 }), 2);
assert.equal(precioFila({ marketPrice: null, midPrice: 3, lowPrice: 1 }), 3);
assert.equal(precioFila({ marketPrice: 0, midPrice: 0, lowPrice: 0.4 }), 0.4);
assert.equal(precioFila({}), null);
assert.equal(precioFila(null), null);
assert.equal(precioProducto([{ marketPrice: 0.2 }, { marketPrice: 1.4 }, { marketPrice: 0.7 }]), 1.4, "holo cara, normal barata: entra por el holo");
assert.equal(precioProducto([]), null);
assert.equal(precioProducto([{ marketPrice: null }]), null);

// ── grupo de una carta respecto de una rotación ─────────────────────────────────────────────────────────────────
const r25 = ROTACIONES.find(r => r.anio === 2025), r26 = ROTACIONES.find(r => r.anio === 2026);
assert.equal(r25.marca, "F"); assert.equal(r26.marca, "G");
assert.equal(grupoDeCarta({ marca: "F", lanzamiento: "2022/02/25" }, r25), "rotan");
assert.equal(grupoDeCarta({ marca: "g", lanzamiento: "2023/03/31" }, r25), "control", "G sigue legal en 2025; se ignora mayúscula");
assert.equal(grupoDeCarta({ marca: "H", lanzamiento: "2024/11/08" }, r25), "control");
assert.equal(grupoDeCarta({ marca: "E", lanzamiento: "2021/01/01" }, r25), "ya_rotadas");
assert.equal(grupoDeCarta({ marca: "", lanzamiento: "2015/01/01" }, r25), "sin_marca");
assert.equal(grupoDeCarta({ marca: "I", lanzamiento: "2025/03/28" }, r25), "nuevos", "set lanzado entre el ancla y +30 días de la rotación");
assert.equal(grupoDeCarta({ marca: "I", lanzamiento: "2025/05/30" }, r25), "posterior");
assert.equal(grupoDeCarta({ marca: "G", lanzamiento: "" }, r25), "sin_fecha");
assert.equal(grupoDeCarta({ marca: "G", lanzamiento: "2023/03/31" }, r26), "rotan");
assert.equal(grupoDeCarta({ marca: "F", lanzamiento: "2022/02/25" }, r26), "ya_rotadas", "F ya rotó en 2025");
assert.equal(grupoDeCarta({ marca: "H", lanzamiento: "2024/03/22" }, r26), "control");

// ── fechas de muestra: solo las que ya tienen archivo ─────────────────────────────────────────────────────────────
const m26 = fechasMuestra(r26, "2026-12-04");
assert.deepEqual(m26.map(m => m.clave), ["ancla", "previo", "+30", "+90", "+180"], "+365 de 2026 cae en 2027: aún no existe");
assert.equal(m26.find(m => m.clave === "previo").fecha, "2026-03-25");
assert.equal(m26.find(m => m.clave === "+90").fecha, sumaDias("2026-03-25", 90));
const m25 = fechasMuestra(r25, "2026-12-04");
assert.equal(m25.length, 6);
assert.equal(m25.at(-1).fecha, "2026-03-26");
assert.deepEqual(fechasMuestra(r26, "2026-03-29").map(m => m.clave), ["ancla", "previo"], "con margen de 3 días el archivo del 25-mar ya existe y +30 aún no");
assert.deepEqual(fechasMuestra(r26, "2026-03-27").map(m => m.clave), ["ancla"], "el día previo (25-mar) aún no está disponible con margen de 3 días");

// ── 2024: orientativa, sin verificar ──────────────────────────────────────────────────────────────────────────────
const r24 = ROTACIONES.find(r => r.anio === 2024);
assert.equal(r24.verificada, false);
assert.equal(r24.ancla, "2024-02-08", "el archivo diario parte el 8-feb-2024: no tiene el anuncio de enero");
assert.ok(r25.verificada && r26.verificada);

// ── utilidades ─────────────────────────────────────────────────────────────────────────────────────────────────
assert.equal(sumaDias("2026-12-04", -3), "2026-12-01");
assert.equal(sumaDias("2024-02-28", 2), "2024-03-01", "2024 es bisiesto");
assert.equal(diasEntre("2025-01-08", "2025-03-26"), 77);
assert.equal(mediana([3, 1, 2]), 2); assert.equal(mediana([1, 2, 3, 4]), 2.5); assert.equal(mediana([]), null);
assert.equal(percentil([1, 2, 3, 4], 0.5), 3);
assert.ok(Math.abs(pct(10, 7) + 0.3) < 1e-9);
assert.equal(pct(0, 5), null); assert.equal(pct(5, null), null);
assert.equal(isoFecha("2024/03/22"), "2024-03-22");

// ── set por nombre contenido + fecha cercana ───────────────────────────────────────────────────────────────────────
assert.equal(setCompatiblePorFecha("Sword & Shield", "2020/02/07", "SWSH01: Sword & Shield Base Set", "2020-02-07T00:00:00"), true);
assert.equal(setCompatiblePorFecha("Scarlet & Violet", "2023/03/31", "SV01: Scarlet & Violet Base Set", "2023-03-31T00:00:00"), true);
assert.equal(setCompatiblePorFecha("Sword & Shield", "2020/02/07", "SWSH01: Sword & Shield Base Set", "2023-03-31T00:00:00"), false, "mismo nombre pero 3 años de diferencia: no es el mismo set");
assert.equal(setCompatiblePorFecha("Brilliant Stars", "2022/02/25", "SWSH09: Brilliant Stars Trainer Gallery", "2022-02-25"), true, "las palabras del corto están en el largo");
assert.equal(setCompatiblePorFecha("Evolving Skies", "2021/08/27", "SWSH07: Fusion Strike", "2021-11-12"), false, "otro set aunque cercano en fecha");
assert.equal(setCompatiblePorFecha("Base", "1999/01/09", "Base Set", "1999-01-09"), false, "sin palabras útiles no se arriesga");
assert.equal(setCompatiblePorFecha("X", "", "X", "2020-01-01"), false, "sin fecha no se cruza");

console.log("✓ pokecripto-rotacion");
