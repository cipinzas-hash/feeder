// Issue #52: año de lanzamiento de los sets, cruzado por nombre de set. Correr: node tests/pokecripto-anios-sets.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anioDeFecha, conAnio, anioPokemon, anioDeTabla, tablaAnios } from "../modules/pokecripto/lib/anios-sets.mjs";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };

t("fechas con barras o guiones dan el año; basura, vacío", () => {
  assert.equal(anioDeFecha("2025/01/17"), "2025"); assert.equal(anioDeFecha("2025-9-6"), "2025");
  assert.equal(anioDeFecha(""), ""); assert.equal(anioDeFecha("pronto"), ""); assert.equal(anioDeFecha(null), "");
});
t("conAnio: «Set (año)»; sin año queda el nombre; sin nombre queda vacío", () => {
  assert.equal(conAnio("Prismatic Evolutions", "2025"), "Prismatic Evolutions (2025)");
  assert.equal(conAnio("Prismatic Evolutions", ""), "Prismatic Evolutions"); assert.equal(conAnio("", "2025"), "");
});
t("tablaAnios: del catálogo, sin pisar el primero ni guardar sets sin fecha", () => {
  assert.deepEqual(tablaAnios(["A", "B", "A", "C"], ["2020-01-02", "", "2021-05-05", "2019-12-31"]), { A: "2020", C: "2019" });
});
t("tabla de Yu-Gi-Oh!/Digimon: año por nombre exacto", () => {
  assert.equal(anioDeTabla({ "Maze of Machines": "2026" }, "Maze of Machines"), "2026");
  assert.equal(anioDeTabla({ "Maze of Machines": "2026" }, "Otro"), ""); assert.equal(anioDeTabla(null, "X"), "");
});
t("Pokémon: usa la equivalencia de nombres de la cotización (alias, exacto, compatible)", () => {
  const indice = { grupos: [{ id: 23821, nombre: "SV: Prismatic Evolutions", fecha: "2025-01-17" }, { id: 23237, nombre: "SV: Scarlet & Violet 151", fecha: "2023-09-22" }, { id: 24831, nombre: "ME06: Delta Reign", fecha: "" }] };
  assert.equal(anioPokemon(indice, "Prismatic Evolutions"), "2025");
  assert.equal(anioPokemon(indice, "151"), "2023", "alias de set");
  assert.equal(anioPokemon(indice, "Delta Reign"), "", "sin fecha: sin año");
  assert.equal(anioPokemon(indice, "Set inventado"), ""); assert.equal(anioPokemon(null, "Prismatic Evolutions"), "");
});
t("las tablas generadas cubren los sets del catálogo", () => {
  for (const j of ["yugioh", "digimon"]) {
    const d = JSON.parse(readFileSync(new URL(`../modules/feed/data/tcgcrypto-${j}.json`, import.meta.url)));
    const tabla = JSON.parse(readFileSync(new URL(`../modules/feed/data/set-anios-${j}.json`, import.meta.url)));
    const con = d.sets.filter((s, i) => anioDeFecha(d.setFechas[i])).length;
    assert.ok(Object.keys(tabla).length >= con * 0.95, `${j}: tabla ${Object.keys(tabla).length} vs sets con fecha ${con}`);
    assert.ok(Object.values(tabla).every(a => /^\d{4}$/.test(a)));
    assert.ok(JSON.stringify(tabla).length < 30000, "la tabla es chica");
  }
});
console.log(`${n} pruebas`);
