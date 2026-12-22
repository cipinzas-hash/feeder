// Issue #39 (9-nov-2026): Mega/Tera solo Double Rare, colecciones individuales (una carta por colección) y ACE SPEC.
import assert from "node:assert/strict";
import { esDoubleRare, esAceSpec, carpetaDeInv, carpetaDeCat, invEnCarpeta, invDeCarta, rarezaConocida, sobraPorRareza, entradasFaltantes,
  resumenAvance, sumarAvances, registrarSnapshotMes, serieColeccion, variacionMensual, mesDe, TOTAL_COLECCIONES,
  NOMBRES_COLECCIONES, avancesDeInventario, agrupaPorNombre, agruparImpresiones, avanceVariantes, COLECCIONES_POR_NOMBRE } from "../modules/pokecripto/lib/colecciones.mjs";

// rareza: solo "Double Rare" es normal; ACE SPEC por rareza o por subtipo (desde que existen)
assert.equal(esDoubleRare({ rarity: "Double Rare" }), true);
assert.equal(esDoubleRare({ rarity: " double rare " }), true);
for (const r of ["Ultra Rare", "Illustration Rare", "Special Illustration Rare", "Mega Hyper Rare", "Hyper Rare", "Rare Holo EX", "", undefined]) assert.equal(esDoubleRare({ rarity: r }), false, String(r));
assert.equal(esAceSpec({ rarity: "ACE SPEC Rare" }), true);
assert.equal(esAceSpec({ rarity: "ACE SPEC" }), true);
assert.equal(esAceSpec({ rarity: "Rare Holo", subtypes: ["Item", "ACE SPEC"] }), true, "subtipo de los sets más viejos");
assert.equal(esAceSpec({ rarity: "Rare Holo", subtypes: ["Item"] }), false);
assert.equal(esAceSpec({}), false);

// Mega y Tera: con rareza desconocida no se da de baja nada
assert.equal(sobraPorRareza("Mega", "Ultra Rare"), true);
assert.equal(sobraPorRareza("Mega", "Special Illustration Rare"), true);
assert.equal(sobraPorRareza("Tera", "Illustration Rare"), true);
assert.equal(sobraPorRareza("Mega", "Double Rare"), false);
assert.equal(sobraPorRareza("Tera", "Double Rare"), false);
assert.equal(sobraPorRareza("Mega", ""), false, "rareza desconocida: no se adivina");
assert.equal(sobraPorRareza("Dark Collection", "Ultra Rare"), false, "solo Mega y Tera");
assert.equal(sobraPorRareza("ACE SPEC", "ACE SPEC Rare"), false);

// carpeta: Dark no guarda carpeta en el catálogo; en el inventario, las isDark antiguas sin carpeta
assert.equal(carpetaDeCat({ cardId: "a" }), "Dark Collection");
assert.equal(carpetaDeCat({ cardId: "a", carpeta: "Mega" }), "Mega");
assert.equal(carpetaDeInv({ isDark: true }), "Dark Collection");
assert.equal(carpetaDeInv({ carpeta: "Mega", isDark: false }), "Mega");
assert.equal(carpetaDeInv({}), "");

// cada colección es individual: lo que tengas en otra no cuenta aquí
const dark = { id: "1", cardId: "me1-3", carpeta: "Dark Collection", estado: "sin_publicar", tcgMarket: 1.5, tcgLow: 1, tcgHigh: 2, tcgUpdated: "2026-11-08", tcgId: "t-9",
  rarity: "Double Rare", artist: "Ilus", image: "s.png", imageHd: "l.png", priceHistory: [{ date: "2026-11-01", market: 1.4 }], notas: "mía", costoUSD: 2, set: "Mega Evolution", setCode: "me1", number: "3" };
const watch = { id: "2", cardId: "me1-3", carpeta: "Price Watch", estado: "hunting" };
const inv = [dark, watch];
assert.equal(invEnCarpeta(inv, "me1-3", "Mega"), null, "una Mega conseguida en Dark no cuenta en Mega");
assert.equal(invEnCarpeta(inv, "me1-3", "Dark Collection"), dark);
assert.equal(invEnCarpeta(inv, "me1-3", "Price Watch"), watch);
assert.equal(invDeCarta(inv, "me1-3", "Mega"), null, "con colección abierta, sin respaldo en otra");
assert.equal(invDeCarta(inv, "me1-3", null), dark, "sin colección: la primera que no sea Price Watch");
assert.equal(invDeCarta([watch], "me1-3", null), null);

// rareza: la del catálogo o la de cualquier carta con el mismo cardId
assert.equal(rarezaConocida({ cardId: "me1-3" }, inv), "Double Rare");
assert.equal(rarezaConocida({ cardId: "me1-3", rarity: "Ultra Rare" }, inv), "Ultra Rare");
assert.equal(rarezaConocida({ cardId: "zzz" }, inv), "");

// cartas que faltan: una por colección, hunting, heredan lo de la carta y no lo de la colección
const cat = [{ cardId: "me1-3", name: "Mega X ex", setName: "Mega Evolution", setId: "me1", number: "3" },                       // Dark (sin carpeta)
  { cardId: "me1-3", name: "Mega X ex", setName: "Mega Evolution", setId: "me1", number: "3", carpeta: "Mega" },
  { cardId: "me1-3", name: "Mega X ex", carpeta: "Mega" },                                                                          // repetida en el catálogo: una sola carta
  { cardId: "man", manual: true, carpeta: "Mega" },
  { cardId: "me1-9", name: "Otra", setName: "Mega Evolution", setId: "me1", number: "9", carpeta: "Tera", rarity: "Double Rare" }];
let n = 0;
const f = entradasFaltantes(cat, inv, d => "id" + (++n) + "_" + d.cardId);
assert.deepEqual(f.map(c => [c.carpeta, c.cardId]), [["Mega", "me1-3"], ["Tera", "me1-9"]]);
const m = f[0];
assert.equal(m.estado, "hunting"); assert.equal(m.costoUSD, 0); assert.equal(m.notas, ""); assert.deepEqual(m.priceHistory, []);
assert.equal(m.fechaCompra, null); assert.equal(m.isDark, false); assert.equal(m.cantidad, 1);
assert.equal(m.rarity, "Double Rare"); assert.equal(m.artist, "Ilus"); assert.equal(m.imageHd, "l.png");
assert.equal(m.tcgMarket, 1.5); assert.equal(m.tcgId, "t-9"); assert.equal(m.tcgUpdated, "2026-11-08");
assert.equal(f[1].tcgMarket, null, "sin hermana: sin precio hasta que lo traiga el bot");
assert.equal(f[1].rarity, "Double Rare", "toma la rareza del catálogo");
assert.equal(dark.estado, "sin_publicar", "no toca la carta de Dark"); assert.equal(inv.length, 2, "no muta");
// idempotente: con las cartas creadas ya no falta ninguna
assert.deepEqual(entradasFaltantes(cat, [...inv, ...f], () => "z"), []);
assert.equal(entradasFaltantes(undefined, undefined, () => "z").length, 0);

// una Dark antigua (isDark sin carpeta) cuenta como Dark: no se duplica
assert.deepEqual(entradasFaltantes([{ cardId: "d1" }], [{ id: "x", cardId: "d1", isDark: true }], () => "z"), []);

// ── Issue #40: avance + valor, y snapshots mensuales ──
const tiene = d => d.estado !== "hunting";
const cartas = [
  { estado: "sin_publicar", tcgMarket: 2.5 }, { estado: "hunting", tcgMarket: 10 }, { estado: "hunting", tcgMarket: null }, { estado: "vendida", tcgMarket: 1.25 },
];
const av = resumenAvance(cartas, tiene);
assert.deepEqual([av.total, av.conseguidas, av.pct], [4, 2, 50]);
assert.equal(av.valorTotal, 13.75); assert.equal(av.valorConseguido, 3.75); assert.equal(av.conPrecio, 3);
assert.equal(av.pctValor, 27, "3.75/13.75");
const vacio = resumenAvance([], tiene);
assert.deepEqual([vacio.total, vacio.pct, vacio.pctValor], [0, 0, 0], "sin cartas no divide por cero");
const sinPrecios = resumenAvance([{ estado: "hunting" }, { estado: "sin_publicar" }], tiene);
assert.deepEqual([sinPrecios.pct, sinPrecios.pctValor, sinPrecios.conPrecio], [50, 0, 0]);
const suma = sumarAvances([av, resumenAvance([{ estado: "sin_publicar", tcgMarket: 6.25 }], tiene)]);
assert.deepEqual([suma.total, suma.conseguidas, suma.pct, suma.valorTotal, suma.valorConseguido], [5, 3, 60, 20, 10]);
assert.equal(sumarAvances([]).pct, 0);

assert.equal(mesDe("2026-11-10"), "2026-11");
let h = registrarSnapshotMes([], "2026-10-31", { Mega: av, [TOTAL_COLECCIONES]: suma, Vacia: vacio, SinPrecios: sinPrecios });
assert.equal(h.length, 1);
assert.deepEqual(Object.keys(h[0].colecciones).sort(), [TOTAL_COLECCIONES, "Mega"].sort(), "sin cartas o sin ningún precio no se registra");
assert.deepEqual(h[0].colecciones.Mega, { v: 13.75, vc: 3.75, n: 4, c: 2, p: 3 });
assert.equal(registrarSnapshotMes(h, "2026-10-31", { Mega: av }), h, "mismo valor en el mismo mes: mismo array (cero escrituras)");
// el mes en curso se actualiza (queda el último valor) y no pisa otras colecciones del mismo mes
const av2 = resumenAvance([{ estado: "sin_publicar", tcgMarket: 3 }, { estado: "hunting", tcgMarket: 11 }, { estado: "hunting", tcgMarket: 1 }, { estado: "sin_publicar", tcgMarket: 1.25 }], tiene);
const h2 = registrarSnapshotMes(h, "2026-10-31", { Mega: av2 });
assert.equal(h2.length, 1); assert.equal(h2[0].colecciones.Mega.v, 16.25); assert.ok(h2[0].colecciones[TOTAL_COLECCIONES], "conserva lo ya registrado");
// mes nuevo: entrada nueva, ordenada
const h3 = registrarSnapshotMes(h2, "2026-11-10", { Mega: resumenAvance([{ estado: "sin_publicar", tcgMarket: 5 }, { estado: "hunting", tcgMarket: 11 }, { estado: "hunting", tcgMarket: 1 }, { estado: "sin_publicar", tcgMarket: 1.25 }], tiene) });
assert.deepEqual(h3.map(x => x.mes), ["2026-10", "2026-11"]);
assert.deepEqual(serieColeccion(h3, "Mega").map(s => s.mes), ["2026-10", "2026-11"]);
assert.deepEqual(serieColeccion(h3, "Nada"), []);
const vm = variacionMensual(h3, "Mega", "2026-11");
assert.equal(vm.desde, "2026-10"); assert.equal(vm.delta, 2); assert.equal(vm.pct, 12.3); assert.equal(vm.cambioCartas, false);
assert.equal(variacionMensual(h3, "Mega", "2026-10"), null, "sin mes anterior no hay variación");
assert.equal(variacionMensual(h3, "Nada", "2026-11"), null);
// salta meses sin snapshot y avisa cuando cambió la cantidad de cartas (set nuevo)
const h4 = registrarSnapshotMes(h3, "2027-01-05", { Mega: resumenAvance([...Array(6)].map(() => ({ estado: "hunting", tcgMarket: 2 })), tiene) });
const vm4 = variacionMensual(h4, "Mega", "2027-01");
assert.equal(vm4.desde, "2026-11"); assert.equal(vm4.cambioCartas, true); assert.deepEqual([vm4.nAntes, vm4.nAhora], [4, 6]);
assert.deepEqual(registrarSnapshotMes(undefined, "mal", { Mega: av }), [], "fecha inválida o historial ausente no rompe");

// ── Issue #41: avance desde el inventario (bot) ──
const av41 = avancesDeInventario([
  { carpeta: "Mega", estado: "sin_publicar", tcgMarket: 4 }, { carpeta: "Mega", estado: "hunting", tcgMarket: 6 },
  { carpeta: "Tera", estado: "hunting", tcgMarket: null }, { isDark: true, estado: "en_mano", tcgMarket: 1.5 },
  { carpeta: "Price Watch", estado: "hunting", tcgMarket: 99 }, { carpeta: "Cambio", estado: "hunting", tcgMarket: 99 }, { estado: "hunting", tcgMarket: 99 },
]);
assert.deepEqual(Object.keys(av41.porColeccion), NOMBRES_COLECCIONES);
assert.deepEqual([av41.porColeccion.Mega.total, av41.porColeccion.Mega.conseguidas, av41.porColeccion.Mega.valorTotal, av41.porColeccion.Mega.valorConseguido], [2, 1, 10, 4]);
assert.deepEqual([av41.porColeccion["Dark Collection"].total, av41.porColeccion["Dark Collection"].conseguidas], [1, 1], "una Dark antigua (isDark sin carpeta) cuenta como Dark");
assert.equal(av41.porColeccion.Tera.conPrecio, 0);
assert.equal(av41.total.total, 4, "Price Watch, Cambio y las filas sin carpeta no son colecciones");
assert.equal(avancesDeInventario(null).total.total, 0);
// ── Una sola entrada por carta (15-dic-2026) ──
assert.deepEqual(COLECCIONES_POR_NOMBRE, ["Dark Collection", "Mega", "Tera", "ACE SPEC", "Cuarteto"]);
assert.equal(agrupaPorNombre("Dark Collection"), true); assert.equal(agrupaPorNombre("Yuka Morii"), false); assert.equal(agrupaPorNombre("Pikachu 30"), false);
const imp = (cardId, name, estado) => ({ cardId, name, estado, setId: cardId.split("-")[0] });
const tengo = d => d.estado !== "hunting";
const gDark = agruparImpresiones([imp("me5-48", "Mega Darkrai ex", "hunting"), imp("me5-101", "Mega Darkrai ex", "hunting"), imp("me5-116", "Mega Darkrai ex", "hunting"),
  imp("me5-120", "Mega Darkrai ex", "hunting"), imp("me4-93", "Crobat", "en_mano"), imp("me3-49", "Haunter", "hunting"), imp("me2-55", "Haunter", "en_mano")], tengo);
assert.equal(gDark.length, 3, "7 impresiones → 3 cartas");
const darkrai = gDark.find(g => g.name === "Mega Darkrai ex");
assert.deepEqual([darkrai.nImpresiones, darkrai.nTengo, darkrai.completa], [4, 0, false]);
assert.equal(darkrai.cardId, "me5-48", "muestra la primera que falta");
const haunter = gDark.find(g => g.name === "Haunter");
assert.equal(haunter.cardId, "me3-49", "no muestra la que ya tengo: muestra una que falta"); assert.equal(haunter.completa, false); assert.equal(tengo(haunter), false, "borde rojo hasta la última");
assert.equal(gDark.find(g => g.name === "Crobat").completa, true);
const medio = agruparImpresiones([imp("me5-48", "Mega Darkrai ex", "en_mano"), imp("me5-101", "Mega Darkrai ex", "hunting"), imp("me5-116", "Mega Darkrai ex", "en_mano")], tengo)[0];
assert.deepEqual([medio.cardId, medio.nTengo, medio.completa], ["me5-101", 2, false], "con 2 de 3 muestra la que falta");
const todas = agruparImpresiones([imp("me5-48", "Mega Darkrai ex", "en_mano"), imp("me5-101", "Mega Darkrai ex", "en_mano")], tengo)[0];
assert.deepEqual([todas.cardId, todas.nTengo, todas.completa, tengo(todas)], ["me5-101", 2, true, true], "completa: muestra la última y cuenta como conseguida");
assert.equal(agruparImpresiones([imp("a-1", "Prime Catcher", "hunting"), imp("b-2", "Prime  catcher", "hunting")], tengo).length, 1, "ignora mayúsculas y espacios");
assert.deepEqual(agruparImpresiones(null, tengo), []);
// Dark: cada variante cuenta; una carta tuya sin variante asignada no completa
const v3 = [{ key: "1|Normal" }, { key: "1|Holofoil" }, { key: "1|Reverse Holofoil" }], tn = f => f.estado !== "hunting";
assert.deepEqual(avanceVariantes(v3, [{ estado: "en_mano", tcgcsvKey: "1|Normal" }, { estado: "sin_publicar", tcgcsvKey: "1|Holofoil" }], tn), { total: 3, tengo: 2, sinAsignar: 0, completa: false }, "Chi-Yu: falta una variante → no es verde");
assert.equal(avanceVariantes(v3, [{ estado: "en_mano", tcgcsvKey: "1|Normal" }, { estado: "en_mano", tcgcsvKey: "1|Holofoil" }, { estado: "en_mano", tcgcsvKey: "1|Reverse Holofoil" }], tn).completa, true);
assert.deepEqual(avanceVariantes(v3, [{ estado: "en_mano" }], tn), { total: 3, tengo: 0, sinAsignar: 1, completa: false }, "conseguida sin variante: no se sabe cuál copia → no es verde");
assert.equal(avanceVariantes(v3, [{ estado: "en_mano", tcgcsvKey: "1|Normal" }, { estado: "en_mano", tcgcsvKey: "1|Holofoil" }, { estado: "en_mano" }], tn).completa, false, "con una sin asignar tampoco completa");
assert.equal(avanceVariantes([], [{ estado: "en_mano" }], tn).completa, true, "sin variantes conocidas cuenta como antes");
assert.equal(avanceVariantes(undefined, [{ estado: "hunting" }], tn).completa, false);
const gv = agruparImpresiones([imp("me5-59", "Chi-Yu", "en_mano")], tengo, () => ({ total: 3, tengo: 2, sinAsignar: 0, completa: false }))[0];
assert.deepEqual([gv.nTengo, gv.nTotal, gv.completa, gv.estado], [2, 3, false, "hunting"], "la entrada no hereda el estado verde de la fila base");
// el menú de la app y el bot comparten la misma lista de colecciones
import { readFileSync } from "node:fs";
const pagina = readFileSync(new URL("../modules/pokecripto/PokecriptoPage.jsx", import.meta.url), "utf8");
const bloque = pagina.slice(pagina.indexOf("const COLECCIONES_ILUSTRADOR"), pagina.indexOf("];", pagina.indexOf("const COLECCIONES_ILUSTRADOR")));
const enPagina = ["Dark Collection", ...[...bloque.matchAll(/\{carpeta:\s*"([^"]+)"/g)].map(m => m[1])];
assert.deepEqual(enPagina, NOMBRES_COLECCIONES, "COLECCIONES_ILUSTRADOR (página) y NOMBRES_COLECCIONES (bot) deben coincidir");

console.log("pokecripto-colecciones: OK");
