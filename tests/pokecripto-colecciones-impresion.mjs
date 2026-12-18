// Issue #53: Champion Pack, Tournament Pack, Turbo Pack y Battle Pack. Corte: hasta el formato Edison (abr-2010), Battle Pack como excepción.
// Usa los nombres de sets reales del catálogo. Correr: node tests/pokecripto-colecciones-impresion.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { POR_IMPRESION } from "../modules/pokecripto/lib/colecciones-impresion.mjs";
import { cartasDeColeccion } from "../modules/tcgcrypto/logica.js";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
const ygo = JSON.parse(readFileSync(new URL("../modules/feed/data/tcgcrypto-yugioh.json", import.meta.url)));
const de = id => ygo.sets.filter(s => POR_IMPRESION[id](s.trim()));

t("Champion Pack: 1 a 8 y nada de World Championship ni Prize Cards", () => {
  assert.deepEqual(de("championpack").sort(), Array.from({ length: 8 }, (_, i) => `Champion Pack ${i + 1}`));
});
t("Tournament Pack: solo los clásicos 1 a 8, sin OTS, Speed Duel ni Ultimate", () => {
  assert.deepEqual(de("tournamentpack").sort(), Array.from({ length: 8 }, (_, i) => `Tournament Pack ${i + 1}`));
  for (const mal of ["OTS Tournament Pack 1", "Speed Duel: Tournament Pack 1", "Ultimate Tournament Pack 1", "Battle Pack Tournament Prize Cards"]) assert.equal(POR_IMPRESION.tournamentpack(mal), false, mal);
});
t("Turbo Pack: solo Booster One y Two (hasta Edison)", () => {
  assert.deepEqual(de("turbopack").sort(), ["Turbo Pack Booster One Pack", "Turbo Pack: Booster Two"]);
  for (const mal of ["Turbo Pack: Booster Three", "Turbo Pack: Booster Eight"]) assert.equal(POR_IMPRESION.turbopack(mal), false, mal);
});
t("Battle Pack: los 4 sets, sin los Prize Cards de torneo", () => {
  assert.deepEqual(de("battlepack").sort(), ["Battle Pack 2: War of the Giants", "Battle Pack 2: War of the Giants Round 2", "Battle Pack 3: Monster League", "Battle Pack: Epic Dawn"]);
  assert.equal(POR_IMPRESION.battlepack("Battle Pack Tournament Prize Cards"), false);
});
t("ningún set pertenece a dos colecciones por impresión", () => {
  for (const s of ygo.sets) assert.ok(Object.values(POR_IMPRESION).filter(f => f(s.trim())).length <= 1, s);
});
t("Hobby League sigue igual", () => assert.equal(de("hobbyleague").length, 7));

// Datos reales: solo si el bot ya generó las colecciones
const nuevas = ["championpack", "tournamentpack", "turbopack", "battlepack"];
if (nuevas.every(id => (ygo.colecciones || []).some(c => c.id === id))) {
  t("datos reales: cada colección declara sus sets y cada carta queda solo con impresiones de ellos (salvo las que ya eran de Zombie/Eldlich)", () => {
    for (const id of nuevas) {
      const col = ygo.colecciones.find(c => c.id === id);
      assert.deepEqual(col.sets.map(i => ygo.sets[i]).sort(), de(id).sort(), id);
      const cs = cartasDeColeccion(ygo, id);
      assert.ok(cs.length > 0 && cs.every(c => c.v.length && c.v.every(v => col.sets.includes(v[2]))), id);
    }
  });
  t("datos reales: cantidades esperadas (159 / 163 / 42 / 620) y 905 únicas entre las cuatro", () => {
    const cuenta = id => cartasDeColeccion(ygo, id).length;
    assert.deepEqual(nuevas.map(cuenta), [159, 163, 42, 620]);
    assert.equal(new Set(ygo.cartas.filter(c => c.c.some(x => nuevas.includes(x))).map(c => c.k)).size, 905);
  });
  t("datos reales: la carta que solo está por impresión no arrastra versiones de otros sets", () => {
    const solo = ygo.cartas.filter(c => c.c.every(x => x === "hobbyleague" || nuevas.includes(x)));
    const sets = new Set(ygo.colecciones.filter(c => c.sets).flatMap(c => c.sets));
    assert.ok(solo.length > 500 && solo.every(c => c.v.every(v => sets.has(v[2]))));
  });
} else console.log("· (datos reales sin las colecciones nuevas todavía: las genera el bot)");
console.log(`${n} pruebas`);
