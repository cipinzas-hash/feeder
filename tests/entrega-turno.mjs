// Entrega de turno (issues #54 y #56): modelo puro + fuentes de Salud. Se corre con: node tests/entrega-turno.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  diaEntrega, enVentana, debePedir, marcarHoyNo, entregaHecha, conRespuesta, cerrarEntrega, alternar, cicloConsumo, alternarLista,
  conMarcaAlternada, estadoVacio, configDe, agregarItemConfig, quitarItemConfig, yoDe, pendientesDe, abiertos, agregarPendiente,
  cerrarPendiente, reabrirPendiente, quitarPendiente, primerNoOlvidar, hizoEjercicio, migrarEntregaV1, resumenConsulta, diasConEntrega,
  EFECTOS_DEFAULT, FRANJAS, PASOS,
  avanzarSesion, posponerSesion, sesionVacia, sesionCfg, rachaMugre, diasSinProfundo, alertasAseo, alertaAseoCfg, ajustarConfig, silenciarSesionHoy,
  ASEO_MUGRE, ASEO_PROFUNDO,
} from "../modules/espiritu/entregaModel.js";
import { medicamentosActivos, tomaDeDia, marcarToma, addSymptomEntry, eventLine, eventMatches } from "../modules/salud/saludModel.js";

const T = s => new Date(s);

// ── Ventana de la noche: 21:30 → 04:00; antes de las 04:00 sigue siendo el día que terminó ──
assert.equal(enVentana(T("2026-12-19T21:29:00")), false);
assert.equal(enVentana(T("2026-12-19T21:30:00")), true);
assert.equal(enVentana(T("2026-12-20T03:59:00")), true);
assert.equal(enVentana(T("2026-12-20T04:00:00")), false);
assert.equal(diaEntrega(T("2026-12-20T00:30:00")), "2026-12-19");
assert.equal(diaEntrega(T("2027-01-01T01:00:00")), "2026-12-31");
const noche = T("2026-12-19T22:00:00");
assert.equal(debePedir({ now: noche }), true);
assert.equal(debePedir({ now: noche, dayData: { "2026-12-19": { entrega: { hecha: "x" } } } }), false);
assert.equal(debePedir({ now: noche, estado: marcarHoyNo({}, "2026-12-19") }), false);
assert.equal(debePedir({ now: noche, estado: marcarHoyNo({}, "2026-12-18") }), true);
assert.equal(debePedir({ now: noche, despuesTs: noche.getTime() - 5 * 60000 }), false);
assert.equal(debePedir({ now: noche, despuesTs: noche.getTime() - 16 * 60000 }), true);

// ── Pasos y respuestas: avanzar sin marcar queda; saltar no ──
assert.deepEqual(PASOS, ["cuerpo", "comida", "toma", "salud", "hoy", "bitacora"]);
let e = conRespuesta({}, "toma"); e = conRespuesta(e, "cuerpo");
assert.deepEqual(e.respondidas, ["cuerpo", "toma"]);
assert.equal(entregaHecha({ entrega: cerrarEntrega(e) }), true);
assert.equal(entregaHecha({ entrega: e }), false);
assert.deepEqual(alternar({}, "a"), { a: true }); assert.deepEqual(alternar({ a: true }, "a"), {});
let c = cicloConsumo({}, "x"); c = cicloConsumo(c, "x"); assert.deepEqual(c, { x: 2 }); assert.deepEqual(cicloConsumo(c, "x"), {});
assert.deepEqual(alternarLista(["a"], "b"), ["a", "b"]);

// ── Marcas del calendario (misma fuente que el planner) ──
assert.deepEqual(conMarcaAlternada({}, "2026-12-19", "social"), { "2026-12-19": ["social"] });
assert.deepEqual(conMarcaAlternada({ "2026-12-19": "work" }, "2026-12-19", "gym"), { "2026-12-19": ["work", "gym"] }, "acepta marca suelta (formato antiguo)");
assert.deepEqual(conMarcaAlternada({ "2026-12-19": ["gym"] }, "2026-12-19", "gym"), {}, "sacar la última marca borra el día");
assert.equal(hizoEjercicio("2026-12-19", { "2026-12-19": ["gym"] }, {}), true);
assert.equal(hizoEjercicio("2026-12-19", {}, { "2026-12-19": { s1: true } }), true);
assert.equal(hizoEjercicio("2026-12-19", {}, {}), false);

// ── Listas propias (consumo y efectos); el tratamiento NO vive acá: viene de Salud ──
let st = estadoVacio();
assert.deepEqual(configDe(st).consumo, []); assert.deepEqual(configDe(st).efectos, EFECTOS_DEFAULT);
assert.equal("toma" in configDe(st), false, "la lista de toma ya no existe en la entrega");
st = agregarItemConfig(st, "consumo", "  Ítem Uno "); st = agregarItemConfig(st, "consumo", "ítem uno"); st = agregarItemConfig(st, "consumo", "Ítem Dos");
assert.deepEqual(configDe(st).consumo.map(i => i.label), ["Ítem Uno", "Ítem Dos"]);
st = quitarItemConfig(st, "consumo", configDe(st).consumo[0].id);
assert.deepEqual(configDe(st).consumo.map(i => i.label), ["Ítem Dos"]);
const src = ["../modules/espiritu/entregaModel.js", "../modules/espiritu/EntregaFlujo.jsx"].map(f => fs.readFileSync(new URL(f, import.meta.url), "utf8")).join("\n").toLowerCase();
for (const palabra of ["metilfenidato", "escitalopram", "citalopram", "thc", "tabaco", "alcohol", "antialérgico"]) assert.equal(src.includes(palabra), false, "no se hardcodea: " + palabra);

// ── Quién es "yo" en la lista de Salud ──
const fam = [{ id: "p1", name: "Yo" }, { id: "p2", name: "Hijo" }];
assert.equal(yoDe({}, fam), "p1"); assert.equal(yoDe({ yoId: "p2" }, fam), "p2"); assert.equal(yoDe({ yoId: "zz" }, fam), "p1"); assert.equal(yoDe({}, []), null);

// ── Pendientes persistentes ──
let p = estadoVacio();
p = agregarPendiente(p, "noOlvidar", "llamar al colegio", "2026-12-19", "a1"); p = agregarPendiente(p, "noOlvidar", "pagar cuota", "2026-12-19", "a2");
p = agregarPendiente(p, "enCurso", "ordenar el cuarto", "2026-12-19", "b1"); p = agregarPendiente(p, "noOlvidar", "  ", "2026-12-19", "x");
assert.equal(pendientesDe(p).noOlvidar.length, 2);
p = cerrarPendiente(p, "noOlvidar", "a1", "2026-12-20");
assert.equal(primerNoOlvidar(p).t, "pagar cuota"); assert.equal(pendientesDe(p).noOlvidar[0].cerrado, "2026-12-20");
p = reabrirPendiente(p, "noOlvidar", "a1"); assert.equal(abiertos(pendientesDe(p).noOlvidar).length, 2);
p = quitarPendiente(p, "noOlvidar", "a2"); assert.deepEqual(pendientesDe(p).noOlvidar.map(x => x.id), ["a1"]);

// ── Salud: la toma de cada día vive en el medicamento (una sola fuente) ──
let kh = { family: fam, events: [
  { id: "m1", type: "medicamento", personId: "p1", title: "Med A", start: "2026-12-01", end: null },
  { id: "m2", type: "medicamento", personId: "p1", title: "Med B", start: "2026-12-01", end: "2026-12-10" },
  { id: "m3", type: "medicamento", personId: "p2", title: "Med de otro", start: "2026-12-01" },
] };
assert.deepEqual(medicamentosActivos(kh.events, "p1", "2026-12-19").map(m => m.id), ["m1"], "solo los activos de esa persona");
assert.equal(tomaDeDia(kh.events[0], "2026-12-19"), null);
kh = marcarToma(kh, "m1", "2026-12-19", true);   assert.equal(tomaDeDia(kh.events[0], "2026-12-19"), true);
kh = marcarToma(kh, "m1", "2026-12-19", "noche"); assert.equal(tomaDeDia(kh.events[0], "2026-12-19"), "noche");
kh = marcarToma(kh, "m1", "2026-12-19", null);   assert.equal(tomaDeDia(kh.events[0], "2026-12-19"), null);
assert.equal(kh.events[1].tomas, undefined, "no toca otros medicamentos");
assert.deepEqual(FRANJAS.map(f => f.id), ["manana", "mediodia", "tarde", "noche"], "incluye noche");

// ── Salud: "me lo reportó" queda en el síntoma y se encuentra en la búsqueda ──
const r = addSymptomEntry({ family: fam, events: [] }, { personId: "p2", date: "2026-12-19", time: "17:30", sintomas: [], temps: [], note: "le duele la garganta", reportadoPor: "p2", reportadoNombre: "me lo dijo Hijo" }, { illness: "ep_1", entry: "sx_1" });
const sx = r.kh.events.find(x => x.type === "sintoma");
assert.equal(sx.reportadoPor, "p2"); assert.equal(sx.reportadoNombre, "me lo dijo Hijo");
assert.equal(eventMatches(sx, "me lo dijo hijo"), true); assert.equal(eventMatches(sx, "garganta"), true);
assert.match(eventLine(sx), /me lo dijo Hijo/);

// ── Migración v1 → una sola fuente: idempotente y sin perder nada ──
const v1 = {
  dayData: {
    "2026-12-18": { carga: 4, entrega: { hecha: "x", hoy: { amigos: true, ejercicio: true, cartas: true, citas: ["c"], citaOtra: true, impulsivo: 1 }, bitacora: "dia largo", toma: { a: true, b: true }, tomaHora: "tarde", raro: ["ansiedad"], raroTexto: "algo", raroAbierto: true, comida: "bien" }, summary: "ya había algo" },
    "2026-12-19": { entrega: { hecha: "x", toma: { a: true }, bitacora: "otro dia" } },
  },
  calMarks: { "2026-12-18": ["work"] },
  kidsHealth: { family: fam, events: [{ id: "m1", type: "medicamento", personId: "p1", title: "ítem uno", start: "2026-11-01", end: null }] },
  entregaEstado: { config: { toma: [{ id: "a", label: "Ítem Uno" }, { id: "b", label: "Ítem Dos" }], consumo: [{ id: "k", label: "K" }] }, gate: {} },
};
const m1 = migrarEntregaV1(v1, "2026-12-20");
assert.equal(m1.changed, true);
const d18 = m1.dayData["2026-12-18"], d19 = m1.dayData["2026-12-19"];
assert.deepEqual(m1.calMarks["2026-12-18"].sort(), ["gym", "social", "work"], "amigos/ejercicio → marcas, sin perder las que había");
assert.equal(d18.workLevel, "duro"); assert.equal("carga" in d18, false, "carga → workLevel");
assert.equal(d18.summary, "ya había algo\n\ndia largo", "bitácora se suma al resumen existente");
assert.equal(d19.summary, "otro dia");
assert.deepEqual(d18.entrega.efectos, ["ansiedad"]); assert.equal(d18.entrega.efectosTexto, "algo"); assert.equal("raro" in d18.entrega, false);
assert.equal(d18.entrega.hoy.cartas, true, "lo propio se conserva"); assert.equal(d18.entrega.hoy.impulsivo, 1);
assert.equal("amigos" in d18.entrega.hoy, false); assert.equal("citas" in d18.entrega.hoy, false);
assert.equal(d18.entrega.v1.bitacora, "dia largo", "respaldo de lo movido"); assert.equal(d18.entrega.v1.carga, 4);
const medUno = m1.kidsHealth.events.find(x => x.title === "ítem uno");
assert.equal(medUno.tomas["2026-12-18"], "tarde", "usa el medicamento que ya existía en Salud (sin duplicar)");
assert.equal(medUno.tomas["2026-12-19"], true);
const medDos = m1.kidsHealth.events.find(x => x.title === "Ítem Dos");
assert.ok(medDos && medDos.personId === "p1" && medDos.tomas["2026-12-18"] === "tarde", "crea el que faltaba, de la persona correcta");
assert.equal(m1.kidsHealth.events.filter(x => x.type === "medicamento").length, 2);
assert.equal("toma" in m1.entregaEstado.config, false); assert.equal(m1.entregaEstado.migradoV1, true); assert.equal(m1.entregaEstado.yoId, "p1");
assert.deepEqual(m1.entregaEstado.config.consumo, [{ id: "k", label: "K" }], "no toca el consumo");
const m2 = migrarEntregaV1(m1, "2026-12-20");
assert.equal(m2.changed, false, "idempotente");
assert.equal(m2.dayData["2026-12-18"].summary, "ya había algo\n\ndia largo", "no duplica la bitácora");
// sin familia en Salud: la toma espera y lo demás sí migra
const sinFam = migrarEntregaV1({ ...v1, kidsHealth: null }, "2026-12-20");
assert.equal(sinFam.dayData["2026-12-18"].entrega.toma.a, true, "la toma queda a la espera");
assert.equal(sinFam.entregaEstado.migradoV1, undefined, "no se marca migrado hasta poder mover la toma");
assert.equal(sinFam.dayData["2026-12-18"].summary.includes("dia largo"), true);
// nada que migrar: no toca nada
assert.equal(migrarEntregaV1({ dayData: { "2026-12-19": { tasks: [] } }, calMarks: {}, kidsHealth: null, entregaEstado: {} }, "2026-12-20").changed, false);

// ── Resumen para la consulta: toma desde Salud, franjas, marcas, sin rachas ──
const khR = { family: fam, events: [
  { id: "m1", type: "medicamento", personId: "p1", title: "Med A", start: "2026-12-01", tomas: { "2026-12-17": "manana", "2026-12-19": "tarde" } },
  { id: "s1", type: "sintoma", personId: "p1", start: "2026-12-18", sintomas: [], note: "x" },
] };
const dd = {
  "2026-12-17": { energy: 4, concentration: 4, animo: 4, sleep: 7, workLevel: "duro", entrega: { hecha: "x", consumo: { k1: 1 }, efectos: ["ansiedad"], impulsivo: 1 } },
  "2026-12-18": { energy: 2, concentration: 2, animo: 2, sleep: 5, entrega: { hecha: "x" } },
  "2026-12-19": { energy: 3, entrega: { hecha: "x" } },
};
const res = resumenConsulta({ dayData: dd, calMarks: { "2026-12-17": ["social"], "2026-12-18": ["gym"] }, kh: khR, yoId: "p1", config: { consumo: [{ id: "k1", label: "Consumo X" }] } }, "2026-12-19", 7);
assert.match(res.texto, /Entregas hechas: 3 de 7/); assert.match(res.texto, /Tratamiento \(días con toma\): Med A 2 d/);
assert.match(res.texto, /Consumo \(días\): Consumo X 1 d/); assert.match(res.texto, /Efectos \(días\): ansiedad 1 d/);
assert.match(res.texto, /Síntomas registrados en Salud: 1 · días con algo impulsivo: 1 · días con amigos: 1 · días de ejercicio: 1/);
assert.match(res.texto, /días de trabajo duro 1/); assert.match(res.texto, /Con Med A \(2 d\) vs sin \(1 d\)/);
assert.match(res.texto, /Med A por franja: mañana 1 d \(sueño 5 h\) · tarde 1 d \(sueño —/);
assert.equal(res.cruce[0].con.energia, 3.5); assert.equal(res.cruce[0].sin.energia, 2);
assert.equal(diasConEntrega(dd, ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19"]), 3);
assert.equal(/racha/i.test(res.texto), false);

// ── Aviso de uso seguido (#59): 60 min CORRIDOS con la app visible; hueco ≥ 10 min = descanso ──
const MIN = 60000, t0 = T("2026-12-19T18:00:00").getTime();
const paso = (s, min, visible = true) => avanzarSesion(s, { visible, ahora: t0 + min * MIN, umbralMin: 60 });
let ses = sesionVacia(), r0;
for (let m = 0; m <= 59; m += 1) { r0 = paso(ses, m); ses = r0.s; assert.equal(r0.avisar, false, "antes de la hora no avisa (min " + m + ")"); }
r0 = paso(ses, 60); assert.equal(r0.avisar, true, "a los 60 min corridos avisa"); ses = r0.s;
ses = posponerSesion(ses, t0 + 60 * MIN, 10);
assert.equal(paso(ses, 65).avisar, false, "pospuesto 10 min"); ses = paso(ses, 65).s;
assert.equal(paso(ses, 70).avisar, true, "vuelve a avisar al terminar el aplazo");
// ver videos = sin toques: el contador no mira interacción, solo visibilidad
let sv = sesionVacia(); for (let m = 0; m <= 61; m += 2) sv = paso(sv, m).s; assert.equal(paso(sv, 62).avisar, true);
// descanso real: oculta 10+ min reinicia la sesión; oculta menos no
let sd = sesionVacia(); for (let m = 0; m <= 40; m += 5) sd = paso(sd, m).s;
sd = paso(sd, 41, false).s; sd = paso(sd, 45, false).s;
assert.equal(paso(sd, 48).avisar, false); sd = paso(sd, 48).s; assert.equal(sd.inicio, t0, "ocultar 7 min no reinicia");
let sd2 = sesionVacia(); for (let m = 0; m <= 40; m += 5) sd2 = paso(sd2, m).s;
sd2 = paso(sd2, 41, false).s; sd2 = paso(sd2, 52, false).s;
assert.equal(paso(sd2, 53).s.inicio, t0 + 53 * MIN, "ocultar 11 min reinicia la sesión");
// hueco sin ticks (tablet dormida): también es descanso
let sg = sesionVacia(); for (let m = 0; m <= 20; m += 5) sg = paso(sg, m).s;
assert.equal(paso(sg, 90).avisar, false, "tras un hueco de 70 min no avisa"); 
assert.equal(avanzarSesion(sesionVacia(), { visible: true, ahora: t0, umbralMin: 0 }).avisar, false, "0 apaga el aviso");
assert.equal(sesionCfg({}), 60); assert.equal(sesionCfg({ config: { sesionMin: 0 } }), 0); assert.equal(sesionCfg({ config: { sesionMin: 45 } }), 45);
assert.equal(silenciarSesionHoy({}, "2026-12-19").sesionSilencio, "2026-12-19");

// ── Alertas de aseo (#59): 7 días en mugre (sin registro = mugre) y 30 días sin aseo profundo ──
const cfgA = alertaAseoCfg({});
assert.deepEqual([cfgA.mugreDias, cfgA.profundoDias, cfgA.mugreOpt, cfgA.profundoOpt], [7, 30, ASEO_MUGRE, ASEO_PROFUNDO]);
const dia = (n) => { const d = new Date("2026-12-19T12:00:00"); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const base = {}; for (let i = 0; i <= 40; i++) base[dia(i)] = { tasks: [] };
const nocheT = T("2026-12-19T22:00:00"), tardeT = T("2026-12-19T15:00:00");
assert.equal(rachaMugre(base, nocheT, cfgA), 41, "sin registros: todos los días cuentan (hasta el primer día con datos)");
assert.equal(rachaMugre(base, tardeT, cfgA), 40, "hoy sin registro antes de las 21:30 no cuenta ni corta");
const conAseo = JSON.parse(JSON.stringify(base)); conAseo[dia(3)].aseoMode = "aseo básico 🧹";
assert.equal(rachaMugre(conAseo, nocheT, cfgA), 3, "otro estado de aseo corta la cuenta (hoy, ayer y antes de ayer)");
conAseo[dia(0)].aseoMode = ASEO_MUGRE; assert.equal(rachaMugre(conAseo, tardeT, cfgA), 3, "hoy marcado como mugre cuenta de día");
conAseo[dia(0)].aseoMode = "mantenimiento 🧼"; assert.equal(rachaMugre(conAseo, nocheT, cfgA), 0, "hoy con otro estado: racha 0");
assert.equal(rachaMugre({}, nocheT, cfgA), 0);
// umbrales
const mk = (extra) => { const o = JSON.parse(JSON.stringify(base)); Object.assign(o, extra); return o; };
const a7 = alertasAseo({ dayData: mk({ [dia(7)]: { aseoMode: "aseo básico 🧹" } }), estado: {}, now: nocheT });  // racha = 7 (hoy..hace 6)
assert.equal(a7.find(a => a.id === "mugre").n, 7, "7 días dispara");
const a6 = alertasAseo({ dayData: mk({ [dia(6)]: { aseoMode: "aseo básico 🧹" } }), estado: {}, now: nocheT });
assert.equal(a6.find(a => a.id === "mugre"), undefined, "6 días no dispara");
assert.match(alertasAseo({ dayData: base, estado: {}, now: nocheT }).find(a => a.id === "mugre").texto, /\+30 días seguidos en la mugre/, "tope de visualización");
// aseo profundo: 30 días
const pr = (n) => mk({ [dia(n)]: { aseoMode: ASEO_PROFUNDO } });
const d29 = diasSinProfundo(pr(29), nocheT, cfgA); assert.equal(d29.dias, 29);
assert.equal(alertasAseo({ dayData: pr(29), estado: {}, now: nocheT }).some(a => a.id === "profundo"), false, "29 días no dispara");
const a30 = alertasAseo({ dayData: pr(30), estado: {}, now: nocheT }).find(a => a.id === "profundo");
assert.equal(a30.n, 30); assert.match(a30.texto, /30 días sin aseo profundo/); assert.match(a30.accion, /Aseo profundo/);
assert.match(alertasAseo({ dayData: base, estado: {}, now: nocheT }).find(a => a.id === "profundo").texto, /sin aseo profundo registrado/, "nunca registrado, con 30+ días de datos");
assert.equal(alertasAseo({ dayData: { [dia(0)]: {}, [dia(3)]: {} }, estado: {}, now: nocheT }).some(a => a.id === "profundo"), false, "pocos datos: no alerta de profundo");
// editables y apagables
const est2 = ajustarConfig(ajustarConfig({}, "mugreDias", 3), "profundoDias", 0);
assert.equal(alertaAseoCfg(est2).mugreDias, 3); assert.equal(alertaAseoCfg(est2).profundoDias, 0);
assert.equal(alertasAseo({ dayData: pr(40), estado: est2, now: nocheT }).some(a => a.id === "profundo"), false, "0 apaga la alerta");
assert.equal(ajustarConfig({}, "cualquiera", 5).config, undefined, "clave desconocida no cambia nada");
assert.equal(ajustarConfig({}, "sesionMin", "45.9").config.sesionMin, 45);
// resumen para la consulta: cocina y aseo
const dd2 = { "2026-12-18": { cookingMode: "sobras ♻️", aseoMode: ASEO_MUGRE, entrega: { hecha: "x" } }, "2026-12-19": { cookingMode: "sobras ♻️", aseoMode: "aseo básico 🧹", entrega: { hecha: "x" } } };
const r2 = resumenConsulta({ dayData: dd2, calMarks: {}, kh: null, yoId: null }, "2026-12-19", 7);
assert.match(r2.texto, /Cocina \(días\): sobras ♻️ 2 d/); assert.match(r2.texto, /Aseo \(días\): .*vivir en la mugre 💀 1 d/);

console.log("OK entrega-turno: aviso de uso seguido, alertas de aseo, ventana, aviso, una sola fuente (Salud/marcas/resumen), me lo reportó, migración v1 idempotente, resumen para la consulta");
