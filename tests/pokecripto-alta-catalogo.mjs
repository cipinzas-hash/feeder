// El alta de Yu-Gi-Oh!/Digimon trae los mismos datos que la de Pokémon (cantidad, costo, condición, fecha, notas, objetivo). Correr: node tests/pokecripto-alta-catalogo.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aplicarMarca } from "../modules/pokecripto/lib/juegos.mjs";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
const datos = JSON.parse(readFileSync(new URL("../modules/feed/data/tcgcrypto-yugioh.json", import.meta.url)));
const carta = datos.cartas[0];
const col = { id: "carpeta:Para cambio", nombre: "Para cambio" };

t("la tengo: cantidad, costo, notas, condición y fecha quedan en la fila", () => {
  const inv = aplicarMarca([], { juego: "yugioh", datos, col, k: carta.k, vkey: null, parche: { c: 1, q: 3, cu: 12.5, nt: "regalo" }, hoy: "2026-12-08", forzar: true, extra: { condicion: "LP", fechaCompra: "2026-11-30" } });
  assert.equal(inv.length, 1);
  const f = inv[0];
  assert.equal(f.estado, "en_mano"); assert.equal(f.cantidad, 3); assert.equal(f.costoUSD, 12.5); assert.equal(f.notas, "regalo");
  assert.equal(f.condicion, "LP"); assert.equal(f.fechaCompra, "2026-11-30");
});
t("solo la sigo: queda en hunting con su precio objetivo y sin fecha de compra", () => {
  const inv = aplicarMarca([], { juego: "yugioh", datos, col: { id: "carpeta:Price Watch", nombre: "Price Watch" }, k: carta.k, vkey: null, parche: { nt: "" }, hoy: "2026-12-08", forzar: true, extra: { condicion: "NM", precioObjetivo: 4.2 } });
  const f = inv[0];
  assert.equal(f.estado, "hunting"); assert.equal(f.precioObjetivo, 4.2); assert.equal(f.fechaCompra, null);
});
t("sin completar nada: los valores de siempre (1 carta, costo 0, NM, hoy)", () => {
  const f = aplicarMarca([], { juego: "yugioh", datos, col, k: carta.k, vkey: null, parche: { c: 1, q: 1, cu: 0, nt: "" }, hoy: "2026-12-08", forzar: true, extra: { condicion: "NM" } })[0];
  assert.equal(f.cantidad, 1); assert.equal(f.costoUSD, 0); assert.equal(f.condicion, "NM"); assert.equal(f.fechaCompra, "2026-12-08");
});
console.log(`\n${n} pruebas en verde`);
