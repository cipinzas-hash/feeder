// Pruebas de lib/fechas-sets.mjs (fecha y orden de lanzamiento de los sets). Correr: node tests/pokecripto-fechas-sets.mjs
import assert from "node:assert/strict";
import { fechaSetISO, fmtFechaSet, compararSetsPorFecha } from "../modules/pokecripto/lib/fechas-sets.mjs";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };

t("fechaSetISO: barras, guiones y hora llegan al mismo formato", () => {
  assert.equal(fechaSetISO("2025/09/26"), "2025-09-26");
  assert.equal(fechaSetISO("2025-09-26"), "2025-09-26");
  assert.equal(fechaSetISO("2025-9-6"), "2025-09-06");
  assert.equal(fechaSetISO("2025-09-26T00:00:00Z"), "2025-09-26");
});
t("fechaSetISO: vacío, basura o fecha imposible → vacío", () => {
  for (const x of [undefined, null, "", "pronto", "2025", "2025-13-01", "2025-00-10", "2025-05-40"]) assert.equal(fechaSetISO(x), "");
});
t("fmtFechaSet: legible en español y «sin fecha» si falta", () => {
  assert.equal(fmtFechaSet("2025/09/26"), "26 sep 2025");
  assert.equal(fmtFechaSet("2024-02-02"), "2 feb 2024");
  assert.equal(fmtFechaSet(""), "sin fecha");
});
t("orden: más reciente primero aunque se mezclen barras y guiones del mismo año", () => {
  const sets = [{ n: "a", f: "2025/09/26" }, { n: "b", f: "2025-10-17" }, { n: "c", f: "2025/01/17" }, { n: "d", f: "2025-09-26" }, { n: "e", f: "2025-12-01" }];
  const orden = [...sets].sort(compararSetsPorFecha(s => s.f, (a, b) => a.n.localeCompare(b.n))).map(s => s.n);
  assert.deepEqual(orden, ["e", "b", "a", "d", "c"]);   // a y d tienen la misma fecha: desempata por nombre
});
t("orden: los sets sin fecha quedan al final", () => {
  const sets = [{ n: "x", f: "" }, { n: "y", f: "2024/05/01" }, { n: "z", f: undefined }, { n: "w", f: "2026-01-01" }];
  const orden = [...sets].sort(compararSetsPorFecha(s => s.f, (a, b) => a.n.localeCompare(b.n))).map(s => s.n);
  assert.deepEqual(orden, ["w", "y", "x", "z"]);
});
console.log(`\n${n} pruebas en verde`);
