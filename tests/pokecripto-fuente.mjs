// Issue #48: fuente única de precios (TCGplayer). Usa el catálogo real de modules/feed/data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolverProducto, aplicarFuente } from "../modules/pokecripto/lib/fuente.mjs";
import { mergePreciosBot } from "../modules/pokecripto/lib/review.mjs";
import { aplicarVariantePoke } from "../modules/pokecripto/lib/variantes-filas.mjs";
const cargar = async r => { try { return JSON.parse(readFileSync(new URL(`../modules/feed/data/${r}`, import.meta.url))); } catch { return null; } };
const hoy = "2026-12-14";
const viejo = { date: "2026-12-02", market: 4.42, src: "tpl", tid: "uuid" };
const flareon = { id: "f", cardId: "sv8pt5-14", name: "Flareon ex", set: "Prismatic Evolutions", number: "14", estado: "a_la_venta", carpeta: "Cambio", tcgMarket: 6.67, priceHistory: [viejo] };

const base = await resolverProducto(flareon, cargar);
assert.equal(base.pid, 610369); assert.equal(base.codigo, "PRE-014");
const filaPP = { ...flareon, tcgcsvKey: "648637|Holofoil", tcgcsvGrupo: 22880, tcgcsvPid: 648637, tcgcsvSub: "Holofoil" };
const pp = await resolverProducto(filaPP, cargar);
assert.match(pp.codigo, /^PRE-014-PP(S\d[\d,]*)?$/);   // con el número de serie de Prize Pack (PPS7) desde el bot de series
const precios = [{ productId: 648637, subTypeName: "Holofoil", marketPrice: 18, lowPrice: 12, highPrice: 400 }];
const r = await aplicarFuente(filaPP, pp, precios, cargar, hoy);
assert.equal(r.tcgMarket, 18);
assert.deepEqual(r.priceHistory.map(h => h.market), [18], "sin restos de otro producto");
assert.ok(r.histMes);
// grupo ilegible: no se toca nada
assert.equal(await aplicarFuente(filaPP, pp, null, cargar, hoy), filaPP);
// sin producto cierto: sin número
const nada = { ...flareon, name: "Carta inexistente", number: "999" };
assert.equal(await resolverProducto(nada, cargar), null);
const s = await aplicarFuente(nada, null, null, cargar, hoy);
assert.equal(s.tcgMarket, null); assert.equal(s.precioSinRef, true); assert.deepEqual(s.priceHistory, []);
// el teléfono no resucita su historial viejo
const [m] = mergePreciosBot([filaPP], [r]);
assert.equal(m.priceHistory.length, 1); assert.equal(m.tcgMarket, 18);
const [n] = mergePreciosBot([{ ...nada, id: "f" }], [{ ...s, id: "f" }]);
assert.equal(n.tcgMarket, null); assert.deepEqual(n.priceHistory, []);
// variante recién cambiada en el teléfono, bot aún sin correr: no se pisa
const [q] = mergePreciosBot([flareon], [r]);
assert.equal(q.tcgMarket, 6.67);
// reparación puntual: la variante baja al teléfono
const [rep] = mergePreciosBot([flareon], [{ ...r, varianteReparada: true }]);
assert.equal(rep.tcgcsvKey, "648637|Holofoil"); assert.equal(rep.tcgMarket, 18);
// poner variante no conserva precios de la anterior
const inv = aplicarVariantePoke([flareon], { fila: flareon, accion: "asignar", hoy, v: { key: "648637|Holofoil", pid: 648637, sub: "Holofoil", grupoId: 22880, market: 18 } });
assert.deepEqual(inv[0].priceHistory.map(h => h.market), [18]);
// ediciones antiguas: Unlimited antes que 1st Edition; código sin guion colgando
const az = await resolverProducto({ name: "Light Azumarill", set: "Neo Destiny", number: "13" }, cargar);
assert.ok(!/1st/.test(az.sub), az.sub); assert.ok(!az.codigo.endsWith("-"), az.codigo);
const d = await resolverProducto({ name: "Croconaw δ", set: "EX Dragon Frontiers", number: "27" }, cargar) || await resolverProducto({ name: "Croconaw δ", set: "Dragon Frontiers", number: "27" }, cargar);
assert.equal(d.sub, "Normal");
assert.ok(await resolverProducto({ name: "Gastly", set: "151", number: "92" }, cargar));
const { empaquetar, desempaquetar, rellenarDias } = await import("../modules/pokecripto/lib/diario.mjs");
const lleno = rellenarDias(r, { "2026-11-01": 20, "2026-11-03": 21, [hoy]: 999 });
const c = empaquetar(lleno);
assert.deepEqual(c.priceHistory, []); assert.equal(c.dh.d, "2026-11-01"); assert.equal(c.dh.p[1], null); assert.equal(c.dh.p.at(-1), 18);
assert.deepEqual(desempaquetar(c).priceHistory.map(h => [h.date, h.market]), [["2026-11-01", 20], ["2026-11-03", 21], [hoy, 18]]);
assert.equal(mergePreciosBot([filaPP], [c])[0].priceHistory.length, 3, "el teléfono expande el diario compacto");
console.log("✓ fuente única de precios");
const { compactarHistorial } = await import("../modules/pokecripto/lib/pricing.mjs");
const h45 = Array.from({ length: 44 }, (_, i) => ({ date: new Date(Date.parse("2026-11-01T12:00:00Z") + i * 864e5).toISOString().slice(0, 10), market: 20, src: "csv" }));
assert.equal(compactarHistorial(h45, hoy).length, 44, "noviembre completo sigue diario");
console.log("✓ diario desde el 1 de noviembre");
