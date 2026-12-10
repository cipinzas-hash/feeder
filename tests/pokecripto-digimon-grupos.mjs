// Pruebas de lib/digimon-grupos.mjs (artes alternativos de Digimon como variantes). Correr: node tests/pokecripto-digimon-grupos.mjs
import assert from "node:assert/strict";
import { agruparImpresiones, numeroBase, sufijoDe, sinSufijo } from "../modules/pokecripto/lib/digimon-grupos.mjs";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
const prod = (k, name, setIdx, numero, filas) => ({ k: String(k), name, setIdx, numero, m: { t: "Digimon" }, x: "", v: filas.map(([sub, mk]) => [k, sub, setIdx, numero, "Rare", mk, null, null]) });

t("número y paréntesis", () => {
  assert.equal(numeroBase("BT14-058 R"), "BT14-058"); assert.equal(numeroBase(""), "");
  assert.equal(sufijoDe("Numemon (Alternative Art)"), "Alternative Art"); assert.equal(sufijoDe("Numemon"), "");
  assert.equal(sinSufijo("Numemon (Alternative Art)"), "Numemon");
});
t("mismo set, número y nombre: una sola carta con todos los artes como variantes", () => {
  const { cartas, remap } = agruparImpresiones([prod(527577, "Numemon (Alternative Art)", 3, "BT14-058 R", [["Foil", 3.83]]), prod(525100, "Numemon", 3, "BT14-058 R", [["Foil", 0.24], ["Normal", 0.1]])]);
  assert.equal(cartas.length, 1);
  const c = cartas[0];
  assert.equal(c.k, "525100"); assert.equal(c.n, "Numemon");                    // la principal es la del nombre sin paréntesis
  assert.equal(c.v.length, 3);
  assert.deepEqual(c.v.map(x => x[8]), ["", "", "Alternative Art"]);            // el arte alternativo queda identificado
  assert.deepEqual(remap, { 527577: "525100" });
});
t("lo que no se junta queda EXACTAMENTE como estaba (sin 9.º elemento ni cambio de nombre)", () => {
  const a = prod(1, "Agumon (X Antibody)", 3, "EX9-010 U", [["Normal", 1]]), b = prod(2, "Agumon", 3, "BT1-010 U", [["Normal", 1]]);
  const { cartas, remap } = agruparImpresiones([a, b]);
  assert.equal(cartas.length, 2); assert.deepEqual(remap, {});
  assert.deepEqual(cartas.find(c => c.k === "1").v, a.v); assert.equal(cartas.find(c => c.k === "1").n, "Agumon (X Antibody)");
});
t("distinto set o distinto nombre con el mismo número NO se juntan", () => {
  assert.equal(agruparImpresiones([prod(1, "A", 1, "P-001", [["Foil", 1]]), prod(2, "A (Parallel)", 2, "P-001", [["Foil", 1]])]).cartas.length, 2);
  assert.equal(agruparImpresiones([prod(1, "A", 1, "P-001", [["Foil", 1]]), prod(2, "B (Parallel)", 1, "P-001", [["Foil", 1]])]).cartas.length, 2);
});
t("sin número no se agrupa; sin ninguna carta sin paréntesis manda el menor id", () => {
  assert.equal(agruparImpresiones([prod(1, "A", 1, "", [["Foil", 1]]), prod(2, "A (Parallel)", 1, "", [["Foil", 1]])]).cartas.length, 2);
  const { cartas, remap } = agruparImpresiones([prod(9, "A (Alt)", 1, "X-1 R", [["Foil", 2]]), prod(4, "A (Parallel)", 1, "X-1 R", [["Foil", 3]])]);
  assert.equal(cartas[0].k, "4"); assert.deepEqual(remap, { 9: "4" });
});
console.log(`\n${n} pruebas en verde`);
