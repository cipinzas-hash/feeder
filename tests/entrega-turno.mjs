// Entrega de turno (issue #54): modelo puro. Se corre con: node tests/entrega-turno.mjs
import assert from "node:assert/strict";
import {
  diaEntrega, enVentana, debePedir, marcarHoyNo, entregaHecha, conRespuesta, cerrarEntrega, alternar, cicloConsumo, alternarLista,
  estadoVacio, configDe, agregarItemConfig, quitarItemConfig, pendientesDe, abiertos, agregarPendiente, cerrarPendiente,
  reabrirPendiente, quitarPendiente, primerNoOlvidar, hizoEjercicio, resumenConsulta, diasConEntrega, EFECTOS_DEFAULT,
} from "../modules/espiritu/entregaModel.js";

const T = (s) => new Date(s);   // hora local del runner

// ── Ventana de la noche: 21:30 → 04:00, y antes de las 04:00 sigue siendo el día que terminó ──
assert.equal(enVentana(T("2026-12-19T21:29:00")), false);
assert.equal(enVentana(T("2026-12-19T21:30:00")), true);
assert.equal(enVentana(T("2026-12-20T00:30:00")), true);
assert.equal(enVentana(T("2026-12-20T03:59:00")), true);
assert.equal(enVentana(T("2026-12-20T04:00:00")), false);
assert.equal(diaEntrega(T("2026-12-19T22:00:00")), "2026-12-19");
assert.equal(diaEntrega(T("2026-12-20T00:30:00")), "2026-12-19");   // madrugada = el día anterior
assert.equal(diaEntrega(T("2026-12-20T09:00:00")), "2026-12-20");
assert.equal(diaEntrega(T("2027-01-01T01:00:00")), "2026-12-31");   // cruce de año

// ── Aviso: hasta que se haga o se descarte; "Después" vuelve a los 15 min ──
const noche = T("2026-12-19T22:00:00");
assert.equal(debePedir({ now: noche, dayData: {}, estado: {} }), true);
assert.equal(debePedir({ now: T("2026-12-19T20:00:00"), dayData: {}, estado: {} }), false);
assert.equal(debePedir({ now: noche, dayData: { "2026-12-19": { entrega: { hecha: "x" } } }, estado: {} }), false);
assert.equal(debePedir({ now: noche, dayData: {}, estado: marcarHoyNo({}, "2026-12-19") }), false);
assert.equal(debePedir({ now: noche, dayData: {}, estado: marcarHoyNo({}, "2026-12-18") }), true, "hoy no es solo de esa noche");
assert.equal(debePedir({ now: noche, dayData: {}, estado: {}, despuesTs: noche.getTime() - 5 * 60000 }), false);
assert.equal(debePedir({ now: noche, dayData: {}, estado: {}, despuesTs: noche.getTime() - 16 * 60000 }), true);
// de madrugada se pide la entrega del día anterior
assert.equal(debePedir({ now: T("2026-12-20T00:30:00"), dayData: { "2026-12-19": { entrega: { hecha: "x" } } }, estado: {} }), false);
assert.equal(debePedir({ now: T("2026-12-20T00:30:00"), dayData: { "2026-12-20": { entrega: { hecha: "x" } } }, estado: {} }), true, "la de hoy no cuenta para la del 19");

// ── Saltar vs nada: avanzar sin marcar queda en respondidas; saltar no ──
let e = conRespuesta({}, "toma");
assert.deepEqual(e.respondidas, ["toma"]);
e = conRespuesta(e, "cuerpo", { comida: "bien" });
assert.deepEqual(e.respondidas, ["cuerpo", "toma"], "orden estable de pasos");
assert.equal(e.comida, "bien");
assert.equal(entregaHecha({ entrega: cerrarEntrega(e, T("2026-12-19T22:10:00")) }), true);
assert.equal(entregaHecha({ entrega: e }), false);

// ── Marcas: alternar, consumo con dos niveles (1 → más de 1 → nada), listas ──
assert.deepEqual(alternar({}, "a"), { a: true });
assert.deepEqual(alternar({ a: true }, "a"), {});
let c = cicloConsumo({}, "x"); assert.deepEqual(c, { x: 1 });
c = cicloConsumo(c, "x"); assert.deepEqual(c, { x: 2 });
c = cicloConsumo(c, "x"); assert.deepEqual(c, {});
assert.deepEqual(alternarLista(["a"], "b"), ["a", "b"]);
assert.deepEqual(alternarLista(["a", "b"], "a"), ["b"]);

// ── Listas configurables: el repo es público, no se hardcodean tratamiento ni consumo ──
let st = estadoVacio();
assert.deepEqual(configDe(st).toma, []);
assert.deepEqual(configDe(st).consumo, []);
assert.deepEqual(configDe(st).efectos, EFECTOS_DEFAULT);
st = agregarItemConfig(st, "toma", "  Ítem Uno ");
st = agregarItemConfig(st, "toma", "ítem uno");                 // duplicado (sin importar mayúsculas)
st = agregarItemConfig(st, "toma", "Ítem Dos");
assert.deepEqual(configDe(st).toma.map(i => i.label), ["Ítem Uno", "Ítem Dos"]);
assert.equal(new Set(configDe(st).toma.map(i => i.id)).size, 2);
st = quitarItemConfig(st, "toma", configDe(st).toma[0].id);
assert.deepEqual(configDe(st).toma.map(i => i.label), ["Ítem Dos"]);
assert.equal(agregarItemConfig(st, "toma", "   "), st, "vacío no agrega");
const src = (await import("node:fs")).readFileSync(new URL("../modules/espiritu/entregaModel.js", import.meta.url), "utf8")
  + (await import("node:fs")).readFileSync(new URL("../modules/espiritu/EntregaFlujo.jsx", import.meta.url), "utf8");
for (const palabra of ["metilfenidato", "escitalopram", "citalopram", "THC", "tabaco", "alcohol", "antialérgico"]) {
  assert.equal(src.toLowerCase().includes(palabra.toLowerCase()), false, "no se hardcodea: " + palabra);
}

// ── Pendientes persistentes ──
let p = estadoVacio();
p = agregarPendiente(p, "noOlvidar", "llamar al colegio", "2026-12-19", "a1");
p = agregarPendiente(p, "noOlvidar", "pagar cuota", "2026-12-19", "a2");
p = agregarPendiente(p, "enCurso", "ordenar el cuarto", "2026-12-19", "b1");
p = agregarPendiente(p, "noOlvidar", "   ", "2026-12-19", "x");   // vacío no agrega
p = agregarPendiente(p, "otro", "x", "2026-12-19", "y");          // tipo inválido no agrega
assert.equal(pendientesDe(p).noOlvidar.length, 2);
assert.equal(primerNoOlvidar(p).t, "llamar al colegio");
p = cerrarPendiente(p, "noOlvidar", "a1", "2026-12-20");
assert.equal(primerNoOlvidar(p).t, "pagar cuota");
assert.equal(pendientesDe(p).noOlvidar.length, 2, "cerrar conserva el ítem");
assert.equal(pendientesDe(p).noOlvidar[0].cerrado, "2026-12-20", "con su fecha de cierre");
assert.equal(abiertos(pendientesDe(p).noOlvidar).length, 1);
p = reabrirPendiente(p, "noOlvidar", "a1");
assert.equal(abiertos(pendientesDe(p).noOlvidar).length, 2);
assert.equal("cerrado" in pendientesDe(p).noOlvidar[0], false);
p = quitarPendiente(p, "noOlvidar", "a2");
assert.deepEqual(pendientesDe(p).noOlvidar.map(x => x.id), ["a1"]);
assert.equal(primerNoOlvidar(estadoVacio()), null);
assert.deepEqual(pendientesDe(undefined), { enCurso: [], noOlvidar: [] }, "estado ausente no rompe");

// ── Ejercicio prellenado ──
assert.equal(hizoEjercicio("2026-12-19", { "2026-12-19": ["gym"] }, {}), true);
assert.equal(hizoEjercicio("2026-12-19", {}, { "2026-12-19": { s1: true } }), true);
assert.equal(hizoEjercicio("2026-12-19", {}, {}), false);
assert.equal(hizoEjercicio("2026-12-19", { "2026-12-19": "work" }, {}), false);

// ── Resumen para la consulta: con/sin ítem, y las rachas no existen ──
const cfg = { toma: [{ id: "t1", label: "Tratamiento A" }], consumo: [{ id: "k1", label: "Consumo X" }] };
const dd = {
  "2026-12-17": { energy: 4, concentration: 4, animo: 4, carga: 2, sleep: 7, entrega: { hecha: "x", toma: { t1: true }, consumo: { k1: 1 }, raro: ["ansiedad"], hoy: { amigos: true } } },
  "2026-12-18": { energy: 2, concentration: 2, animo: 2, carga: 4, sleep: 5, entrega: { hecha: "x", toma: {}, hoy: { impulsivo: 1 } } },
  "2026-12-19": { energy: 3, entrega: { hecha: "x", toma: { t1: true } } },
};
const r = resumenConsulta(dd, "2026-12-19", 7, cfg);
assert.equal(r.conEntrega, 3);
assert.match(r.texto, /Entregas hechas: 3 de 7/);
assert.match(r.texto, /Tratamiento \(días con toma\): Tratamiento A 2 d/);
assert.match(r.texto, /Consumo \(días\): Consumo X 1 d/);
assert.match(r.texto, /Algo raro \(días\): ansiedad 1 d/);
assert.match(r.texto, /Días con algo impulsivo: 1 · días con amigos: 1/);
assert.match(r.texto, /Con Tratamiento A \(2 d\) vs sin \(1 d\)/);
const cr = r.cruce[0];
assert.equal(cr.con.energia, 3.5); assert.equal(cr.sin.energia, 2);
assert.equal(cr.con.suenoSig, 5, "sueño de la noche = día siguiente (18-dic: 5 h; 20-dic sin dato)");
assert.equal(diasConEntrega(dd, ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19"]), 3, "un hueco no reinicia nada");
assert.equal(/racha/i.test(r.texto), false);

console.log("OK entrega-turno: ventana 21:30–04:00, aviso (después/hoy no), saltar vs nada, listas sin hardcodear, pendientes persistentes, resumen para la consulta");
