// Línea de datos de la carta en la ficha (EfectoCarta.lineaMeta). Corre sin React: se extrae la función del archivo.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../modules/pokecripto/EfectoCarta.jsx", import.meta.url), "utf8");
const m = /const hay = [^\n]+\nexport const lineaMeta = ([^\n]+)/.exec(src);
assert.ok(m, "no encontré lineaMeta");
const lineaMeta = new Function("hay", `return ${m[1]}`)(x => x != null && x !== "");
let n = 0; const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
t("Yu-Gi-Oh!: tipo · atributo · nivel · ATK / DEF (igual que antes)", () => {
  assert.equal(lineaMeta({ ct: "Monstruo de Efecto", a: "DARK", lv: "4", atk: "1800", def: "1200" }), "Monstruo de Efecto · DARK · nivel 4 · ATK 1800 / DEF 1200");
  assert.equal(lineaMeta({ t: "Spell", atk: "", def: "" }), "Spell");
});
t("Digimon: ahora también color, forma y DP", () => {
  assert.equal(lineaMeta({ t: "Digimon", col: "Black", lv: "4", dp: "3000", f: "Champion", a: "Virus", r: "Mollusk/DM/Ver.1" }), "Digimon · Black · Virus · Champion · nivel 4 · DP 3000");
});
t("sin datos: vacío", () => { assert.equal(lineaMeta(null), ""); assert.equal(lineaMeta({}), ""); });
console.log(`\n${n} pruebas en verde`);
