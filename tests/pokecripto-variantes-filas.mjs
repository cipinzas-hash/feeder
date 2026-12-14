// Pruebas de lib/variantes-filas.mjs (Pokémon: variante como ejemplar propio, unificación 22-nov-2026) y del repreciado diario desde tcgcsv.
// Correr: node tests/pokecripto-variantes-filas.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { nuevaConVariante, esFilaTcgcsv, gruposTcgcsv, actualizarPreciosPorGrupo, aplicarVariantePoke, filaDeVariante, accionCasilla, hermanasDe, baseSinVariante, esFilaVariante, parcheVariante, precioDeResultados, actualizarPreciosPokeVariantes, gruposDeVariantes } from "../modules/pokecripto/lib/variantes-filas.mjs";
import { variantesDeShard } from "../modules/pokecripto/lib/variantes-pokemon.mjs";
import { fusionarPending, colaSinPrecio } from "../modules/pokecripto/lib/review.mjs";
import { filaTiene } from "../modules/pokecripto/lib/juegos.mjs";

const dir = new URL("../modules/feed/data/pokemon-variantes/", import.meta.url);
const indice = JSON.parse(readFileSync(new URL("index.json", dir), "utf-8"));
// una carta real con ≥3 variantes y precios
let shard, clave, vs;
for (const fch of readdirSync(dir)) {
  if (fch === "index.json") continue;
  const sh = JSON.parse(readFileSync(new URL(fch, dir), "utf-8"));
  for (const k of Object.keys(sh.cartas)) {
    const [num, nom] = k.split("|");
    const v = variantesDeShard(sh, indice, num, nom);
    if (v.length >= 3 && v.filter(x => x.market != null).length >= 3) { shard = sh; clave = k; vs = v; break; }
  }
  if (vs) break;
}
assert.ok(vs, "hay una carta de prueba con variantes");
const hoy = "2026-11-22", ayer = "2026-11-21";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
const base = (estado = "hunting") => ({ id: "1700000000001", cardId: "sv3-125", name: "Carta", set: "Set", number: "125", carpeta: "MLP", estado, cantidad: 1, costoUSD: 0, priceHistory: [{ date: ayer, market: 1, low: 0.5, high: 2, src: "api" }], tcgMarket: 1, tcgId: "abc", condicion: "NM" });
const [v1, v2, v3] = vs;

t("variantes del catálogo traen sub y grupo de tcgcsv (el del producto: los sellos viven en otro grupo)", () => {
  for (const v of vs) { assert.ok(v.key.includes("|")); assert.equal(typeof v.sub, "string"); assert.ok(v.grupoId, "grupoId"); }
});
t("agregar sobre una fila hunting la PROMUEVE: misma fila, pasa a en_mano con la variante y su precio (sin fila de más)", () => {
  const b = base(); const inv = aplicarVariantePoke([b], { fila: b, v: v1, accion: "agregar", hoy });
  assert.equal(inv.length, 1); const f = inv[0];
  assert.equal(f.id, b.id); assert.equal(f.cardId, "sv3-125"); assert.equal(f.estado, "en_mano"); assert.equal(f.tcgcsvKey, v1.key); assert.equal(f.variantePromovida, true);
  assert.equal(f.tcgMarket, v1.market); assert.equal(f.tcgcsvGrupo, v1.grupoId); assert.equal(f.varianteEtiqueta, v1.etiqueta);
  assert.equal(f.priceHistory.at(-1).src, "csv"); assert.equal(f.priceHistory.at(-1).tid, String(v1.pid));
  assert.ok(esFilaVariante(f));
});
t("agregar sobre una fila que YA tengo crea un ejemplar extra con id/cardId propios y baseCardId; la original no cambia", () => {
  const b = base("en_mano"); const inv = aplicarVariantePoke([b], { fila: b, v: v2, accion: "agregar", hoy });
  assert.equal(inv.length, 2); assert.equal(inv[0], b);
  const x = inv[1]; assert.equal(x.baseCardId, "sv3-125"); assert.equal(x.cardId, `sv3-125~${v2.pid}`); assert.notEqual(x.id, b.id);
  assert.equal(x.carpeta, "MLP"); assert.equal(x.estado, "en_mano"); assert.equal(x.costoUSD, 0); assert.equal(x.tcgId, undefined); assert.equal(x.tcgMarket, v2.market);
  assert.equal(x.priceHistory.length, 1); assert.equal(x.name, "Carta");
});
t("agregar es idempotente y no duplica: dos veces la misma variante = el mismo inventario", () => {
  const b = base("en_mano"); const a = aplicarVariantePoke([b], { fila: b, v: v2, accion: "agregar", hoy });
  assert.equal(aplicarVariantePoke(a, { fila: b, v: v2, accion: "agregar", hoy }), a);
});
t("varias variantes: cada una su fila; hermanasDe las reúne desde cualquiera de ellas", () => {
  const b = base("en_mano"); let inv = aplicarVariantePoke([b], { fila: b, v: v2, accion: "agregar", hoy });
  inv = aplicarVariantePoke(inv, { fila: b, v: v3, accion: "agregar", hoy });
  assert.equal(inv.length, 3); assert.equal(hermanasDe(inv, inv[1]).length, 3); assert.equal(hermanasDe(inv, inv[2]).length, 3);
  assert.equal(baseSinVariante(hermanasDe(inv, b)), b);
});
t("asignar: la fila que ya tengo ES esa variante (no crea filas; el historial de otro producto no se conserva)", () => {
  const b = base("en_mano"); const inv = aplicarVariantePoke([b], { fila: b, v: v1, accion: "asignar", hoy });
  assert.equal(inv.length, 1); assert.equal(inv[0].tcgcsvKey, v1.key); assert.equal(inv[0].variantePromovida, undefined); assert.equal(inv[0].estado, "en_mano");
  assert.equal(inv[0].priceHistory.length, 1);
  // sobre una fila que no tengo no hace nada
  const h = base("hunting"); assert.equal(aplicarVariantePoke([h], { fila: h, v: v1, accion: "asignar", hoy })[0], h);
});
t("quitar: ejemplar extra se borra; promovida vuelve a hunting; la de siempre solo pierde la variante y sigue en mano", () => {
  const b = base("en_mano"); const extra = aplicarVariantePoke([b], { fila: b, v: v2, accion: "agregar", hoy });
  assert.deepEqual(aplicarVariantePoke(extra, { fila: b, v: v2, accion: "quitar", hoy }), [b]);
  const h = base(); const prom = aplicarVariantePoke([h], { fila: h, v: v1, accion: "agregar", hoy });
  const q1 = aplicarVariantePoke(prom, { fila: prom[0], v: v1, accion: "quitar", hoy })[0];
  assert.equal(q1.estado, "hunting"); assert.equal(q1.tcgcsvKey, undefined); assert.equal(q1.variantePromovida, undefined); assert.ok(!filaTiene(q1));
  const asig = aplicarVariantePoke([b], { fila: b, v: v1, accion: "asignar", hoy });
  const q2 = aplicarVariantePoke(asig, { fila: asig[0], v: v1, accion: "quitar", hoy })[0];
  assert.equal(q2.estado, "en_mano"); assert.equal(q2.tcgcsvKey, undefined);
});
t("las filas de Pokémon de siempre no cambian: sin tcgcsvKey no son variantes y la cola de «sin precio» sigue igual", () => {
  const b = base(); assert.ok(!esFilaVariante(b));
  const sinPrecio = { ...b, id: "2", tcgMarket: null }; assert.equal(colaSinPrecio([sinPrecio]).length, 1);
  assert.equal(colaSinPrecio([{ ...sinPrecio, tcgcsvKey: "1|Normal" }]).length, 0);
});
t("pendiente del bot: una fila existente a la que se asigna variante viaja como parche; la nueva entera; la baja como _baja", () => {
  const b = base("en_mano"); const asig = aplicarVariantePoke([b], { fila: b, v: v1, accion: "asignar", hoy });
  const p = parcheVariante([b], asig); assert.equal(p.length, 1); assert.equal(p[0].id, b.id); assert.equal(p[0]._patch.tcgcsvKey, v1.key);
  const r = fusionarPending([b], p); assert.equal(r.parcheadas, 1); assert.equal(r.inventario[0].tcgcsvKey, v1.key); assert.equal(r.inventario[0].tcgcsvGrupo, v1.grupoId);
  const desasig = aplicarVariantePoke(asig, { fila: asig[0], v: v1, accion: "quitar", hoy });
  const r2 = fusionarPending(r.inventario, parcheVariante(asig, desasig)); assert.equal(r2.inventario[0].tcgcsvKey, null);
});
t("precio diario desde tcgcsv: por producto y subtipo; la fila se repreciea una vez por día y conserva su historial", () => {
  const b = base(); const [f0] = aplicarVariantePoke([b], { fila: b, v: v1, accion: "agregar", hoy: ayer });
  assert.deepEqual(gruposDeVariantes([f0]), [v1.grupoId]);
  const res = [{ productId: v1.pid, subTypeName: v1.sub, marketPrice: 12.34, lowPrice: 10, highPrice: 20 }, { productId: v1.pid, subTypeName: "OtroSub", marketPrice: 99 }];
  assert.deepEqual(precioDeResultados(res, v1.pid, v1.sub), { market: 12.34, low: 10, high: 20, tid: String(v1.pid), variant: v1.sub });
  const r = actualizarPreciosPokeVariantes([f0, base("en_mano")], { [v1.grupoId]: res }, hoy);
  assert.equal(r.cambiadas, 1); assert.equal(r.filas[0].tcgMarket, 12.34); assert.equal(r.filas[0].tcgUpdated, hoy); assert.ok(r.filas[0].priceHistory.length >= 2);
  assert.equal(r.filas[1].tcgMarket, 1);                                          // la de siempre no se toca
  assert.equal(actualizarPreciosPokeVariantes(r.filas, { [v1.grupoId]: res }, hoy).cambiadas, 0);   // idempotente
  assert.equal(actualizarPreciosPokeVariantes([f0], {}, hoy).cambiadas, 0);       // sin datos ese día: conserva
});
t("precio diario por grupo: una carta de Yu-Gi-Oh! del pool (fuera de las colecciones) y una variante de Pokémon se repreciean cada una desde SU producto", () => {
  const ygo = { id: "y1", juego: "yugioh", name: "Ash Blossom", estado: "hunting", tcgcsvKey: "100|1st Edition", tcgcsvPid: 100, tcgcsvSub: "1st Edition", tcgcsvGrupo: 10, priceHistory: [], tcgMarket: 140 };
  const b = base(); const [pk] = aplicarVariantePoke([b], { fila: b, v: v1, accion: "agregar", hoy: ayer });
  assert.ok(esFilaTcgcsv(ygo) && esFilaTcgcsv(pk) && !esFilaTcgcsv({ ...ygo, tcgcsvGrupo: null }) && !esFilaTcgcsv({ ...ygo, estado: "vendida" }));
  assert.deepEqual(gruposTcgcsv([ygo, pk, base()]).sort(), ["2/10", `3/${v1.grupoId}`].sort());
  const por = { "2/10": [{ productId: 100, subTypeName: "1st Edition", marketPrice: 150, lowPrice: 110, highPrice: 200 }, { productId: 100, subTypeName: "Unlimited", marketPrice: 90 }], [`3/${v1.grupoId}`]: [{ productId: v1.pid, subTypeName: v1.sub, marketPrice: 7.5, lowPrice: 6, highPrice: 9 }] };
  const r = actualizarPreciosPorGrupo([ygo, pk], por, hoy); assert.equal(r.cambiadas, 2);
  assert.equal(r.filas[0].tcgMarket, 150); assert.equal(r.filas[0].priceHistory.length, 1); assert.equal(r.filas[1].tcgMarket, 7.5);
  assert.equal(actualizarPreciosPorGrupo(r.filas, por, hoy).cambiadas, 0);       // idempotente
  assert.equal(actualizarPreciosPorGrupo([ygo], {}, hoy).cambiadas, 0);          // sin datos ese día conserva el precio
});
t("agregar una carta eligiendo la versión: la fila nace con SU producto, precio e historial (sin mezclar con el de la API de la carta base)", () => {
  const nueva = { id: "n1", cardId: "sv3-125", name: "Carta", set: "Set", number: "125", estado: "hunting", carpeta: "MLP", cantidad: 1, tcgMarket: 1, tcgLow: 0.5, tcgHigh: 2, precioVentaUSD: 1, priceHistory: [{ date: hoy, market: 1, src: "ptcg" }] };
  const f = nuevaConVariante(nueva, v2, hoy, false);
  assert.equal(f.estado, "hunting"); assert.equal(f.tcgcsvKey, v2.key); assert.equal(f.tcgcsvGrupo, v2.grupoId); assert.equal(f.varianteEtiqueta, v2.etiqueta);
  assert.equal(f.tcgMarket, v2.market); assert.equal(f.priceHistory.length, 1); assert.equal(f.priceHistory[0].src, "csv"); assert.equal(f.priceHistory[0].tid, String(v2.pid));
  assert.equal(f.precioVentaUSD, v2.market);                                                    // sin precio puesto por el usuario: el de la variante
  assert.equal(nuevaConVariante(nueva, v2, hoy, true).precioVentaUSD, 1);                        // si el usuario puso un precio se respeta
  assert.equal(nuevaConVariante(nueva, null, hoy), nueva);
  assert.ok(esFilaTcgcsv({ ...f, juego: undefined }) || f.tcgcsvGrupo);                           // el bot la repreciea desde su grupo
});
// ── Variantes del MISMO producto (10-dic-2026): Normal y Reverse suelen ser un solo `pid` con dos subtipos; antes sus ejemplares extra chocaban de id ──
// Carta real: Risky Ruins (ME01 127): Normal y Reverse Holofoil = pid 654466 (más el Prize Pack Normal, otro pid)
{
  const gMe01 = indice.grupos.find(g => g.nombre === "ME01: Mega Evolution");
  const shMe01 = gMe01 && JSON.parse(readFileSync(new URL(`${gMe01.id}.json`, dir), "utf-8"));
  const vsRisky = shMe01 ? variantesDeShard(shMe01, indice, "127", "Risky Ruins") : [];
  const normal = vsRisky.find(v => v.sub === "Normal" && !v.grupoSello), rev = vsRisky.find(v => v.sub === "Reverse Holofoil" && !v.grupoSello);
  if (normal && rev && normal.pid === rev.pid) {
    const marcar = (inv, v, respuesta = "asignar") => {
      const fila = inv[0], hs = hermanasDe(inv, fila);
      let acc = accionCasilla(hs, v.key); if (acc === "preguntar") acc = respuesta;
      return aplicarVariantePoke(inv, { fila, v, accion: acc, hoy });
    };
    const ids = inv => new Set(inv.map(r => r.id)).size;
    t("Normal + Reverse del mismo producto: las dos se pueden marcar (fila hunting), en cualquier orden, cada una con su fila e id", () => {
      for (const orden of [[normal, rev], [rev, normal]]) {
        let inv = [{ ...base(), cardId: "me1-127" }];
        for (const v of orden) inv = marcar(inv, v);
        assert.equal(inv.length, 2); assert.equal(ids(inv), 2);
        const hs = hermanasDe(inv, inv[0]);
        assert.ok(filaTiene(filaDeVariante(hs, normal.key)) && filaTiene(filaDeVariante(hs, rev.key)));
      }
    });
    t("Normal + Reverse + otro acabado del mismo producto, y con 'otro ejemplar': ninguna fila comparte id ni cardId dentro de la carpeta", () => {
      let inv = [{ ...base("en_mano"), cardId: "me1-127" }];            // ya la tengo sin variante: se responde «otro ejemplar» a las dos
      inv = marcar(inv, normal, "agregar"); inv = marcar(inv, rev, "agregar");
      assert.equal(inv.length, 3); assert.equal(ids(inv), 3); assert.equal(new Set(inv.map(r => r.cardId)).size, 3);
      const holo = { ...rev, key: `${rev.pid}|Holofoil`, sub: "Holofoil" };
      inv = marcar(inv, holo, "agregar"); assert.equal(inv.length, 4); assert.equal(ids(inv), 4);
    });
    t("quitar una variante quita SOLO esa fila (no arrastra a la otra del mismo producto)", () => {
      let inv = [{ ...base("en_mano"), cardId: "me1-127" }];
      inv = marcar(inv, normal, "agregar"); inv = marcar(inv, rev, "agregar");
      const out = aplicarVariantePoke(inv, { fila: inv[0], v: normal, accion: "quitar", hoy });
      assert.equal(out.length, 2); assert.ok(out.some(r => r.tcgcsvKey === rev.key)); assert.ok(!out.some(r => r.tcgcsvKey === normal.key));
    });
    t("inventarios ya guardados con el fallo (dos ejemplares con el MISMO id): marcar y quitar siguen actuando sobre la fila correcta", () => {
      const a = { ...base("en_mano"), cardId: "me1-127" };
      const dupA = { ...a, id: "v:me1-127:654466:MLP", cardId: "me1-127~654466", baseCardId: "me1-127", tcgcsvKey: normal.key, tcgcsvPid: normal.pid, tcgcsvSub: "Normal" };
      const dupB = { ...dupA, tcgcsvKey: rev.key, tcgcsvSub: "Reverse Holofoil" };
      const out = aplicarVariantePoke([a, dupA, dupB], { fila: a, v: normal, accion: "quitar", hoy });
      assert.equal(out.length, 2); assert.ok(out.includes(dupB) && !out.includes(dupA));
    });
  } else console.log("· (Risky Ruins ME01 con Normal+Reverse del mismo producto no está en el catálogo: pruebas omitidas)");
}
console.log(`${n} pruebas en verde`);
