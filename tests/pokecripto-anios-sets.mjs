// Issue #52: año de lanzamiento de los sets, cruzado por nombre de set. Correr: node tests/pokecripto-anios-sets.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anioDeFecha, conAnio, anioPokemon, anioDeTabla, tablaAnios, fechasMarcador, ANIO_GRUPO } from "../modules/pokecripto/lib/anios-sets.mjs";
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
t("fecha de importación de TCGplayer (reciente y compartida por muchos sets) no cuenta como lanzamiento", () => {
  const sets = [...Array.from({ length: 10 }, (_, i) => `Viejo ${i}`), "Nuevo", "Clásico"], fechas = [...Array(10).fill("2026-12-15"), "2026-11-06", "2004-12-01"];
  assert.deepEqual([...fechasMarcador(fechas, "2026-12-16")], ["2026-12-15"]);
  assert.deepEqual(tablaAnios(sets, fechas, "2026-12-16"), { Nuevo: "2026", "Clásico": "2004" });
  const ok = tablaAnios(["A", "B"], ["2026-12-15", "2026-12-15"], "2026-12-16"); assert.deepEqual(ok, { A: "2026", B: "2026" }, "dos sets el mismo día sí es un lanzamiento real");
  const viejos = Array(10).fill("2004-12-01"); assert.equal(fechasMarcador(viejos, "2026-12-16").size, 0, "una fecha antigua repetida es real");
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
t("sets con fecha de importación: año verificado por grupo; si TCGplayer trae fecha real, gana esa", () => {
  const indice = { grupos: [{ id: 1422, nombre: "POP Series 1", fecha: "" }, { id: 2289, nombre: "Blister Exclusives", fecha: "" }, { id: 1447, nombre: "POP Series 2", fecha: "2005-08-01" }] };
  assert.equal(anioPokemon(indice, "POP Series 1"), "2004");
  assert.equal(conAnio("Blister Exclusives", anioPokemon(indice, "Blister Exclusives")), "Blister Exclusives (varios años)");
  assert.equal(anioPokemon(indice, "POP Series 2"), "2005");
});
t("los kits de entrenador se llaman distinto en la app y en TCGplayer: igual encuentran su año", () => {
  const idx = JSON.parse(readFileSync(new URL("../modules/feed/data/pokemon-variantes/index.json", import.meta.url)));
  assert.equal(anioPokemon(idx, "EX Trainer Kit Latios"), "2004"); assert.equal(anioPokemon(idx, "EX Trainer Kit Latias"), "2004");
  assert.equal(anioPokemon(idx, "EX Trainer Kit 2 Minun"), "2006");
});
t("ningún set de Pokémon del catálogo queda sin año ni con una fecha de importación", () => {
  const idx = JSON.parse(readFileSync(new URL("../modules/feed/data/pokemon-variantes/index.json", import.meta.url)));
  const sin = idx.grupos.filter(g => !anioDeFecha(g.fecha) && !ANIO_GRUPO[g.id]).map(g => g.nombre);
  assert.deepEqual(sin, [], "sets sin año: " + sin.join(", "));
  for (const g of idx.grupos) if (anioDeFecha(g.fecha)) assert.ok(!(g.id in ANIO_GRUPO), `${g.nombre}: tiene fecha real y corrección`);
});
t("las tablas generadas cubren los sets del catálogo", () => {
  for (const j of ["yugioh", "digimon"]) {
    const d = JSON.parse(readFileSync(new URL(`../modules/feed/data/tcgcrypto-${j}.json`, import.meta.url)));
    const tabla = JSON.parse(readFileSync(new URL(`../modules/feed/data/set-anios-${j}.json`, import.meta.url)));
    const con = d.sets.filter((s, i) => anioDeFecha(d.setFechas[i])).length;
    assert.ok(Object.keys(tabla).length >= con * 0.9 && Object.keys(tabla).length <= con, `${j}: tabla ${Object.keys(tabla).length} vs sets con fecha ${con}`);
    assert.ok(Object.values(tabla).every(a => /^\d{4}$/.test(a)));
    assert.ok(JSON.stringify(tabla).length < 30000, "la tabla es chica");
  }
});
console.log(`${n} pruebas`);
