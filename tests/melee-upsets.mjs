// tests/melee-upsets.mjs — detección de upsets: ranking por año + el ranking no contradice al seed
// (caso real: Fiction seed 1 marcado como upset sobre seed 6 y 8 en Saving Mr. Lombardi 2). Sin red. Correr: node tests/melee-upsets.mjs
process.env.YOUTUBE_API_KEY = "test-key";
import assert from "node:assert/strict";
const M = await import("../modules/feed/scripts/build-melee.mjs");

let ok = 0;
const t = (nombre, fn) => Promise.resolve().then(fn).then(() => { ok++; console.log("  ✓", nombre); }, e => { console.error("  ✗", nombre, "\n   ", e.message); process.exitCode = 1; });

const unix = iso => Math.floor(new Date(iso).getTime() / 1000);
const jug = (id, name, seed) => ({ id, name, ...(seed != null ? { initialSeedNum: seed } : {}) });
const set = (ganador, perdedor, ronda = "Winners Quarter-Final") => ({ id: ganador.id * 100 + perdedor.id, fullRoundText: ronda, winnerId: ganador.id, slots: [{ entrant: ganador }, { entrant: perdedor }], games: [] });
await M.loadSSBMRank();

console.log("Edición de ranking según el año del torneo");
const años = [2019, 2022, 2023, 2024, 2025];
await t("mismo año si existe edición (2023 → 2023)", () => assert.equal(M.edicionSSBMRankPara(unix("2023-06-01"), años), 2023));
await t("2020 y 2021 no tuvieron ranking → última edición anterior (MPGR 2019)", () => {
  assert.equal(M.edicionSSBMRankPara(unix("2020-01-24"), años), 2019);
  assert.equal(M.edicionSSBMRankPara(unix("2021-10-10"), años), 2019);
});
await t("año posterior al último ranking (2026) → 2025", () => assert.equal(M.edicionSSBMRankPara(unix("2026-11-01"), años), 2025));
await t("sin edición anterior (2018) → null: queda solo por seed", () => assert.equal(M.edicionSSBMRankPara(unix("2018-05-01"), años), null));
await t("sin fecha → la edición más reciente", () => assert.equal(M.edicionSSBMRankPara(null, años), 2025));
await t("usarSSBMRankPara fija la edición activa que ve ssbmrankOf (Fiction: #14 en 2022, #12 en MPGR 2019, sin rank en 2025)", () => {
  const upset = () => M.detectUpsets([set(jug(1, "Hungrybox", 40), jug(2, "Fiction", 3))])[0]; // seed upset: deja ver el rank que se adjunta
  assert.equal(M.usarSSBMRankPara(unix("2022-06-01")), 2022);
  assert.equal(upset().perdedor.ssbmrank, 14);
  assert.equal(M.usarSSBMRankPara(unix("2021-03-01")), 2019);
  assert.equal(upset().perdedor.ssbmrank, 12);
  assert.equal(M.usarSSBMRankPara(unix("2025-06-01")), 2025);
  assert.equal(upset().perdedor.ssbmrank, null);
});

console.log("El ranking no contradice al seed");
M.usarSSBMRankPara(unix("2025-06-01")); // en 2025 Fiction no está rankeado, que es lo que disparaba el falso positivo
const fiction = jug(1, "Fiction", 1);
await t("Fiction (seed 1) vence a un seed 8 rankeado → NO es upset", () => {
  assert.deepEqual(M.detectUpsets([set(fiction, jug(2, "Spark", 8))]), []);
});
await t("Fiction (seed 1) vence a un seed 6 rankeado → NO es upset", () => {
  assert.deepEqual(M.detectUpsets([set(fiction, jug(3, "Ginger", 6))]), []);
});
await t("seeds iguales tampoco son upset por ranking", () => {
  assert.deepEqual(M.detectUpsets([set(jug(1, "Fiction", 6), jug(3, "Ginger", 6))]), []);
});
await t("el ganador con PEOR seed contra un rankeado top 50 sí es upset", () => {
  const out = M.detectUpsets([set(jug(1, "Fiction", 20), jug(3, "Ginger", 4))]);
  assert.equal(out.length, 1);
  assert.equal(out[0].ganador.nombre, "Fiction");
  assert.equal(out[0].esUpset, true);
});
await t("sin seeds (regional sin seeding) el ranking sigue funcionando: no rankeado vence a un rankeado top 50", () => {
  const out = M.detectUpsets([set(jug(1, "Fiction"), jug(3, "Ginger"))]);
  assert.equal(out.length, 1);
  assert.equal(out[0].viaSSBMRank, true);
  assert.equal(out[0].seedDiff, null);
});

console.log("Con la edición de 2022, Fiction ya no es un 'no rankeado'");
M.usarSSBMRankPara(unix("2022-06-01"));
await t("sin seeds, Fiction (#14) vence a Ginger (#21): diferencia chica, no es upset", () => {
  assert.deepEqual(M.detectUpsets([set(jug(1, "Fiction"), jug(3, "Ginger"))]), []);
});

console.log(`\n${ok} ok`);
