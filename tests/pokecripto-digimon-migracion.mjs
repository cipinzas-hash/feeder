// Digimon: los artes alternativos son variantes de la carta principal y lo que ya registraste migra sin perderse. Correr: node tests/pokecripto-digimon-migracion.mjs
import assert from "node:assert/strict";
import { migrarCardIds, aplicarMarca, variantesDeImpresion, idFila } from "../modules/pokecripto/lib/juegos.mjs";
import { agruparImpresiones } from "../modules/pokecripto/lib/digimon-grupos.mjs";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
const prod = (k, name, setIdx, numero, filas) => ({ k: String(k), name, setIdx, numero, m: { t: "Digimon" }, x: "", v: filas.map(([sub, mk]) => [k, sub, setIdx, numero, "Rare", mk, null, null]) });
const { cartas, remap } = agruparImpresiones([prod(301, "Numemon", 0, "BT1-084 U", [["Normal", 0.2]]), prod(302, "Numemon (Alternative Art)", 0, "BT1-084 U", [["Foil", 3.1]]), prod(300, "Agumon", 0, "BT1-010 C", [["Normal", 0.3]])]);
const datos = { sets: ["Release Special Booster"], setIds: [20], setFechas: ["2021-01-01"], imgTpl: "https://x/{id}_200w.jpg", cartas, remap };
const col = { id: "carpeta:Para cambio", nombre: "Para cambio" };
const hoy = "2026-12-08";

t("el arte alternativo sale como variante de la carta, con su propia etiqueta", () => {
  const c = cartas.find(x => x.k === "301");
  const vs = variantesDeImpresion(datos, c, 0, "BT1-084 U", "digimon");
  assert.equal(vs.length, 2);
  assert.ok(vs.some(v => /Alternative Art/.test(v.etiqueta) && v.tipo === "patron"), JSON.stringify(vs.map(v => v.etiqueta)));
  assert.ok(vs.every(v => v.etiqueta !== "Foil" || !/Alternative/.test(v.etiqueta)));
});
t("marcar el arte alternativo crea la fila bajo la carta principal (k 301) con la variante del producto 302", () => {
  const inv = aplicarMarca([], { juego: "digimon", datos, col, k: "301", vkey: "302|Foil", parche: { c: 1 }, hoy });
  assert.equal(inv.length, 1); assert.equal(inv[0].cardId, "301"); assert.equal(inv[0].tcgcsvPid, 302);
  assert.ok(/Alternative Art/.test(inv[0].varianteEtiqueta));
});
t("una fila vieja (k 302) migra a la principal con el id recalculado y su variante intacta", () => {
  const vieja = { id: idFila("digimon", col.id, "302", "302|Foil"), juego: "digimon", cardId: "302", coleccion: col.id, carpeta: "Para cambio", tcgcsvKey: "302|Foil", estado: "en_mano", cantidad: 2, costoUSD: 5, priceHistory: [{ date: "2026-12-01", market: 3 }] };
  const otra = { id: "pokemon:x", juego: "pokemon", cardId: "302" };                       // de otro juego: no se toca aunque el k coincida
  const inv = [vieja, otra];
  const nuevo = migrarCardIds(inv, "digimon", remap);
  assert.notEqual(nuevo, inv);
  assert.equal(nuevo[0].cardId, "301"); assert.equal(nuevo[0].id, idFila("digimon", col.id, "301", "302|Foil"));
  assert.equal(nuevo[0].cantidad, 2); assert.equal(nuevo[0].costoUSD, 5); assert.equal(nuevo[0].priceHistory.length, 1);
  assert.equal(nuevo[1], otra);
  // y la franja la reconoce como suya: marcar de nuevo esa variante la ENCUENTRA (no crea un duplicado)
  const de = aplicarMarca(nuevo, { juego: "digimon", datos, col, k: "301", vkey: "302|Foil", parche: { c: 1, q: 3 }, hoy });
  assert.equal(de.filter(f => f.juego === "digimon").length, 1); assert.equal(de.find(f => f.juego === "digimon").cantidad, 3);
});
t("es idempotente y devuelve el mismo arreglo si no hay nada que migrar", () => {
  const inv = [{ id: idFila("digimon", col.id, "301", "301|Normal"), juego: "digimon", cardId: "301", coleccion: col.id, tcgcsvKey: "301|Normal" }];
  assert.equal(migrarCardIds(inv, "digimon", remap), inv);
  assert.equal(migrarCardIds(inv, "digimon", {}), inv);
  assert.equal(migrarCardIds(inv, "digimon", undefined), inv);
  const una = migrarCardIds([{ ...inv[0], cardId: "302", id: "x", tcgcsvKey: "302|Foil" }], "digimon", remap);
  assert.equal(migrarCardIds(una, "digimon", remap), una);
});
console.log(`\n${n} pruebas en verde`);
