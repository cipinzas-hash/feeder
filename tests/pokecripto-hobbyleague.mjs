// Colección por IMPRESIÓN (Hobby League, 10-dic-2026): cartasDeColeccion restringe las versiones a los sets de la colección y resumenFilas
// solo cuenta la impresión de esos sets. Correr: node tests/pokecripto-hobbyleague.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cartasDeColeccion, claveVersion } from "../modules/tcgcrypto/logica.js";
import { resumenFilas, variantesDeImpresion, aplicarMarca, filaTiene } from "../modules/pokecripto/lib/juegos.mjs";

let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };

// Catálogo sintético: Heavy Storm existe en un set normal (idx 0) y en Hobby League 2 (idx 1); Lord of the Lamp solo en Hobby League 1 (idx 2); Zombie Gravedigger no es HL.
const datos = {
  tcg: "yugioh", sets: ["Legend of Blue Eyes White Dragon", "Hobby League 2", "Hobby League 1"], setFechas: ["2002-03-08", "2006-01-01", "2004-10-01"], setIds: [1, 2, 3],
  colecciones: [
    { id: "zombie", nombre: "Zombie", emoji: "🧟" },
    { id: "hobbyleague", nombre: "Hobby League", emoji: "🎟️", sets: [1, 2] },
  ],
  cartas: [
    { k: "heavy storm", n: "Heavy Storm", c: ["hobbyleague"], m: {}, v: [[10, "Unlimited", 0, "LOB-099", "Ultra Rare", 5, 4, 6], [20, "Unlimited", 1, "HL2-EN004", "Ultra Rare", 19.68, 18, 20]] },
    { k: "lord of the lamp", n: "Lord of the Lamp", c: ["hobbyleague"], m: {}, v: [[30, "Unlimited", 2, "HL1-EN001", "Common", 0.73, 0.5, 1]] },
    { k: "zombie gravedigger", n: "Zombie Gravedigger", c: ["zombie"], m: {}, v: [[40, "Unlimited", 0, "LOB-050", "Common", 0.1, 0.05, 0.2]] },
  ],
};
const hl = datos.colecciones[1], zombie = datos.colecciones[0];

t("cartasDeColeccion: Hobby League devuelve solo las versiones de sus sets, marcadas como colección por impresión", () => {
  const cs = cartasDeColeccion(datos, "hobbyleague");
  assert.deepEqual(cs.map(c => c.k), ["heavy storm", "lord of the lamp"]);
  const hs = cs.find(c => c.k === "heavy storm");
  assert.deepEqual(hs.v.map(v => v[0]), [20]); assert.ok(hs.soloImpresiones);
  assert.equal(datos.cartas[0].v.length, 2, "el catálogo original no se toca");
});
t("cartasDeColeccion: misma identidad entre llamadas (memoizado) y las colecciones sin `sets` no cambian", () => {
  assert.equal(cartasDeColeccion(datos, "hobbyleague"), cartasDeColeccion(datos, "hobbyleague"));
  const z = cartasDeColeccion(datos, "zombie"); assert.equal(z.length, 1); assert.equal(z[0], datos.cartas[2]); assert.ok(!z[0].soloImpresiones);
  assert.deepEqual(cartasDeColeccion(null, "hobbyleague"), []);
});
t("el valor para completar usa la versión HL más barata, no la de otros sets", () => {
  const r = resumenFilas(cartasDeColeccion(datos, "hobbyleague"), []);
  assert.equal(r.total, 2); assert.equal(r.conseguidas, 0); assert.equal(r.valorTotal, 20.41);   // 19,68 + 0,73 (no 5 + 0,73)
});
t("variantesDeImpresion sobre la carta filtrada solo muestra variantes HL", () => {
  const hs = cartasDeColeccion(datos, "hobbyleague").find(c => c.k === "heavy storm");
  assert.deepEqual(variantesDeImpresion(datos, hs, 0, "LOB-099").map(v => v.pid), []);
  assert.deepEqual(variantesDeImpresion(datos, hs, 1, "HL2-EN004").map(v => v.pid), [20]);
});
t("marcar la impresión HL cuenta; una fila de la misma carta en OTRO set, en la carpeta Hobby League, no cuenta", () => {
  const cs = cartasDeColeccion(datos, "hobbyleague");
  let inv = aplicarMarca([], { juego: "yugioh", datos, col: hl, k: "heavy storm", vkey: claveVersion(datos.cartas[0].v[1]), parche: { c: 1 }, hoy: "2026-12-10" });
  assert.equal(inv.length, 1); assert.equal(inv[0].tcgMarket, 19.68); assert.ok(filaTiene(inv[0]));
  let r = resumenFilas(cs, inv); assert.equal(r.conseguidas, 1); assert.equal(r.valorConseguido, 19.68);
  const ajena = aplicarMarca([], { juego: "yugioh", datos, col: hl, k: "heavy storm", vkey: claveVersion(datos.cartas[0].v[0]), parche: { c: 1 }, hoy: "2026-12-10" });
  r = resumenFilas(cs, ajena); assert.equal(r.conseguidas, 0, "la impresión LOB no es de Hobby League"); assert.equal(r.valorConseguido, 0);
  r = resumenFilas(cs, [...inv, ...ajena]); assert.equal(r.conseguidas, 1); assert.equal(r.valorConseguido, 19.68);
});
t("resumenFilas de una colección normal sigue contando por carta (sin cambios)", () => {
  const inv = aplicarMarca([], { juego: "yugioh", datos, col: zombie, k: "zombie gravedigger", vkey: claveVersion(datos.cartas[2].v[0]), parche: { c: 1 }, hoy: "2026-12-10" });
  const r = resumenFilas(cartasDeColeccion(datos, "zombie"), inv); assert.equal(r.conseguidas, 1);
});

// Datos reales (solo si el bot ya generó la colección): 7 sets Hobby League, cada carta solo con impresiones HL
const ygo = JSON.parse(readFileSync(new URL("../modules/feed/data/tcgcrypto-yugioh.json", import.meta.url), "utf-8"));
const colReal = ygo.colecciones.find(c => c.id === "hobbyleague");
if (colReal) {
  t("datos reales: la colección declara los 7 sets HL y cada carta queda solo con impresiones HL", () => {
    assert.equal(colReal.sets.length, 7);
    assert.ok(colReal.sets.every(i => /^Hobby League \d+$/.test(ygo.sets[i])));
    const cs = cartasDeColeccion(ygo, "hobbyleague");
    assert.ok(cs.length >= 40 && cs.length <= 60, "cartas HL: " + cs.length);
    for (const c of cs) assert.ok(c.v.length >= 1 && c.v.every(v => colReal.sets.includes(v[2])));
    const impresiones = new Set(cs.flatMap(c => c.v.map(v => `${v[2]}|${v[3]}`)));
    console.log(`  · ${cs.length} cartas, ${impresiones.size} impresiones en ${new Set(cs.flatMap(c => c.v.map(v => v[2]))).size} sets`);
  });
} else console.log("· (datos reales sin colección hobbyleague todavía: lo genera el bot)");
console.log(`\n${n} pruebas OK`);
