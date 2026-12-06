// tests/melee-canal.mjs — emparejamiento de videos de sets contra el listado de subidas del canal + reintentos por tiempo. Sin red.
// Títulos con el formato real del canal de Saving Mr. Lombardi 2 ("Torneo - Jugador (Personaje) VS Jugador (Personaje) - SSBM - Ronda").
// Correr: node tests/melee-canal.mjs
process.env.YOUTUBE_API_KEY = "test-key";
import assert from "node:assert/strict";
import { rondaCanonica, variantesDeNombre, elegirDelListado, canalDeVideos, listarSubidas } from "../modules/feed/scripts/lib/melee-canal.mjs";
const M = await import("../modules/feed/scripts/build-melee.mjs");
const L = await import("../modules/feed/scripts/build-melee-legacy.mjs");

let ok = 0;
const t = (nombre, fn) => Promise.resolve().then(fn).then(() => { ok++; console.log("  ✓", nombre); }, e => { console.error("  ✗", nombre, "\n   ", e.message); process.exitCode = 1; });
const TORNEO = "Saving Mr. Lombardi 2";
const vid = (videoId, title, publishedAt = "2021-10-12T18:00:00Z") => ({ videoId, title, publishedAt });
const ventana = { after: "2021-10-08T00:00:00Z", before: "2022-10-09T00:00:00Z" };
const nombraTorneo = (titulo, torneo) => { const n = x => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); return n(torneo).split(" ").every(w => ` ${n(titulo)} `.includes(` ${w} `)); };
const base = { torneo: TORNEO, ventana, exigirTorneo: true, tituloNombraElTorneo: nombraTorneo, penalizar: /highlight|recap|full (bracket|stream|vod)/i };

console.log("Rondas");
await t("variantes de escritura de la misma ronda", () => {
  assert.equal(rondaCanonica("Winners Quarter-Final"), "WQF");
  assert.equal(rondaCanonica("SSBM - Winners Quarters"), "WQF");
  assert.equal(rondaCanonica("WINNERS SEMI FINALS"), "WSF");
  assert.equal(rondaCanonica("Losers Semis"), "LSF");
  assert.equal(rondaCanonica("Losers Round 3"), "LR3");
  assert.equal(rondaCanonica("Grand Final"), "GF");
  assert.equal(rondaCanonica("Grand Final Reset"), "GFR");
  assert.equal(rondaCanonica("Pools"), null);
});

console.log("Nombres");
await t("sponsor, alias y acentos", () => {
  assert.deepEqual(variantesDeNombre("Mango's Friend | Lucky"), ["lucky", "mango s friend lucky"]);
  assert.ok(variantesDeNombre("Captain Faceroll").includes("faceroll"));
  assert.ok(variantesDeNombre("Mang0").includes("mango"));
  assert.ok(variantesDeNombre("Kürv").includes("kurv"));
});

console.log("Elegir del listado (los 4 sets que la búsqueda no encontraba)");
const subidas = [
  vid("a1", "Saving Mr. Lombardi 2 - Professor Pro (Fox) VS S2J (Captain Falcon) - SSBM - Winners Quarter-Final"),
  vid("a2", "Saving Mr. Lombardi 2 - S2J (Captain Falcon) VS Mango's Friend | Lucky (Fox) - SSBM - Losers Round 3"),
  vid("a3", "Saving Mr. Lombardi 2 - S2J (Captain Falcon) VS Ginger (Falco) - SSBM - Losers Quarter-Final"),
  vid("a4", "Saving Mr. Lombardi 2 - Professor Pro (Fox) VS S2J (Captain Falcon) - SSBM - Losers Semi-Final"),
  vid("b1", "Saving Mr. Lombardi 2 - Fiction (Fox) VS iBDW (Fox) - SSBM - Winners Final"),
  vid("b2", "Saving Mr. Lombardi 2 - Fiction (Fox) VS iBDW (Fox) - SSBM - Grand Final"),
  vid("c1", "Fiction (Fox) VS iBDW (Fox) - SSBM - Grand Final - Otro Torneo 5"),
  vid("d1", "Saving Mr. Lombardi 2 - Highlights Day 2"),
];
await t("encuentra cada set por jugadores + ronda aunque los mismos rivales aparezcan en otra ronda", () => {
  assert.equal(elegirDelListado(subidas, { ...base, ganador: "Professor Pro", perdedor: "S2J", ronda: "Winners Quarter-Final" }).item.videoId, "a1");
  assert.equal(elegirDelListado(subidas, { ...base, ganador: "Professor Pro", perdedor: "S2J", ronda: "Losers Semi-Final" }).item.videoId, "a4");
  assert.equal(elegirDelListado(subidas, { ...base, ganador: "S2J", perdedor: "CLG | Ginger", ronda: "Losers Quarter-Final" }).item.videoId, "a3");
  assert.equal(elegirDelListado(subidas, { ...base, ganador: "S2J", perdedor: "Mango's Friend | Lucky", ronda: "Losers Round 3" }).item.videoId, "a2");
  assert.equal(elegirDelListado(subidas, { ...base, ganador: "Fiction", perdedor: "iBDW", ronda: "Winners Final" }).item.videoId, "b1");
  assert.equal(elegirDelListado(subidas, { ...base, ganador: "Fiction", perdedor: "iBDW", ronda: "Grand Final" }).item.videoId, "b2");
});
await t("no cuela un video de OTRO torneo ni de otra ronda, y dice por qué", () => {
  const r = elegirDelListado(subidas, { ...base, ganador: "Fiction", perdedor: "iBDW", ronda: "Losers Final" });
  assert.equal(r.item, null);
  assert.match(r.resumen, /otraRonda=2/);
  assert.match(r.resumen, /sinTorneo=1/);
});
await t("si falta el set, el motivo lista los títulos que nombran a uno solo de los dos jugadores", () => {
  const r = elegirDelListado(subidas, { ...base, ganador: "S2J", perdedor: "Zain", ronda: "Winners Final" });
  assert.equal(r.item, null);
  assert.match(r.resumen, /títulos con solo uno de los dos: "Saving Mr\. Lombardi 2 - Professor Pro \(Fox\) VS S2J/);
  assert.doesNotMatch(r.resumen, /Otro Torneo 5/);   // los de otro torneo no cuentan
});
await t("un video ya asignado a otro set no se reutiliza", () => {
  const r = elegirDelListado(subidas, { ...base, ganador: "Fiction", perdedor: "iBDW", ronda: "Grand Final", excluir: new Set(["b2"]) });
  assert.equal(r.item, null);
});
await t("fuera de la ventana de publicación se descarta", () => {
  const r = elegirDelListado([vid("z", "Saving Mr. Lombardi 2 - Fiction (Fox) VS Ginger (Falco)", "2024-01-01T00:00:00Z")], { ...base, ganador: "Fiction", perdedor: "Ginger", ronda: "Winners Semi-Final" });
  assert.equal(r.item, null); assert.match(r.resumen, /fueraDeVentana=1/);
});
await t("el personaje entre paréntesis no cuenta como nombre del jugador (\"Ice\" vs Ice Climbers)", () => {
  const r = elegirDelListado([vid("i", "Saving Mr. Lombardi 2 - Fiction (Ice Climbers) VS Ginger (Falco) - Winners Semi-Final")], { ...base, ganador: "Fiction", perdedor: "Ice", ronda: "Winners Semi-Final" });
  assert.equal(r.item, null);
});

console.log("Listado de subidas (YouTube simulado)");
const pagina = (items, next) => ({ items: items.map(([id, title, pub]) => ({ snippet: { title, publishedAt: pub, resourceId: { videoId: id } } })), ...(next ? { nextPageToken: next } : {}) });
await t("pagina hasta pasar el inicio de la ventana y marca el listado completo", async () => {
  const paginas = { "": pagina([["n1", "nuevo", "2026-01-01T00:00:00Z"], ["n2", "2022", "2022-05-01T00:00:00Z"]], "P2"), P2: pagina([["a1", "Lombardi", "2021-10-12T00:00:00Z"]], "P3"), P3: pagina([["v1", "viejo", "2020-01-01T00:00:00Z"]], "P4") };
  const pedidas = [];
  const getJson = async url => { const tok = (url.match(/pageToken=([^&]+)/) || [, ""])[1]; pedidas.push(tok); return paginas[tok]; };
  const r = await listarSubidas("UCabc", { desde: ventana.after, hasta: ventana.before }, getJson, "k");
  assert.deepEqual(r.items.map(i => i.videoId), ["n2", "a1"]);
  assert.equal(r.completo, true);
  assert.deepEqual(pedidas, ["", "P2", "P3"]);   // no pide P4: la página P3 entera es anterior a la ventana
});
await t("si se corta por el tope de páginas queda INCOMPLETO (no concluyente)", async () => {
  const getJson = async () => pagina([["x", "t", "2025-01-01T00:00:00Z"]], "SIGUE");
  const r = await listarSubidas("UCabc", { desde: ventana.after, maxPaginas: 3 }, getJson, "k");
  assert.equal(r.completo, false); assert.equal(r.paginas, 3);
});
await t("usa la lista uploads del canal (UC -> UU) y propaga los errores de cuota", async () => {
  let url0 = "";
  await listarSubidas("UCabc123", {}, async u => { url0 = u; return pagina([]); }, "k");
  assert.match(url0, /playlistId=UUabc123/);
  await assert.rejects(() => listarSubidas("UCabc", {}, async () => ({ error: { message: "quota exceeded" } }), "k"), /quota/);
});
await t("deduce el canal por mayoría de votos de los videos ya conocidos", async () => {
  const getJson = async () => ({ items: [{ snippet: { channelId: "UCuno" } }, { snippet: { channelId: "UCuno" } }, { snippet: { channelId: "UCotro" } }] });
  assert.deepEqual(await canalDeVideos(["a", "b", "c"], getJson, "k"), [{ channelId: "UCuno", votos: 2 }, { channelId: "UCotro", votos: 1 }]);
});

console.log("findMatchClip con el listado activado (fetch simulado)");
await t("encuentra el set vía listado sin gastar búsquedas del tope y sin usar search.list", async () => {
  const urls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async url => {
    urls.push(String(url));
    const u = String(url);
    const json = u.includes("/videos?") ? { items: [{ snippet: { channelId: "UCcanal1" } }, { snippet: { channelId: "UCcanal1" } }] }
      : u.includes("/playlistItems?") ? pagina(subidas.map(s => [s.videoId, s.title, s.publishedAt]))
      : { items: [] };
    return { json: async () => json };
  };
  try {
    M.setListadoCanal(true); M.setBusquedaAbierta(true); M.setLimiteBusquedas(0);   // tope en 0: cualquier search.list fallaría con "tope de búsquedas"
    M.registrarVideosConocidos(TORNEO, ["known1", "known2"]);
    const inicio = Date.UTC(2021, 9, 9) / 1000;
    const clip = await M.findMatchClip(TORNEO, "S2J", "CLG | Ginger", undefined, new Set(), inicio, null, 75, "Losers Quarter-Final");
    assert.deepEqual(clip, { videoId: "a3", startSeconds: 0 });
    assert.ok(!urls.some(u => u.includes("/search?")), "no debe usar search.list");
    assert.equal(M.listadoCanalDebug.at(-1).completo, true);
    const ausente = await M.findMatchClip(TORNEO, "S2J", "Zain", undefined, new Set(), inicio, null, 75, "Winners Final");
    assert.equal(ausente, null);
  } finally { globalThis.fetch = original; M.setListadoCanal(false); M.setBusquedaAbierta(false); M.setLimiteBusquedas(null); }
});

console.log("Reintentos por tiempo y cierre");
const ahora = new Date("2026-12-10T10:00:00Z");
await t("incompleto dentro de la ventana: sigue pendiente y conserva el 'desde' original", () => {
  const d = L.decidirPendiente({ previo: { intentos: 3, ultimo: "2026-12-09T10:00:00Z", desde: "2026-12-01T00:00:00Z" }, incompleto: true, intentos: 4, ahora, dias: 30 });
  assert.equal(d.cerrado, false);
  assert.deepEqual(d.pendiente, { intentos: 4, ultimo: ahora.toISOString(), desde: "2026-12-01T00:00:00Z" });
});
await t("el número de intentos ya no corta: con 50 intentos sigue pendiente mientras haya ventana", () => {
  const d = L.decidirPendiente({ previo: { intentos: 49, ultimo: "2026-12-09T10:00:00Z", desde: "2026-12-05T00:00:00Z" }, incompleto: true, intentos: 50, ahora, dias: 30 });
  assert.ok(d.pendiente);
});
await t("vencida la ventana se CIERRA (no queda en el limbo)", () => {
  const d = L.decidirPendiente({ previo: { intentos: 9, ultimo: "2027-01-01T00:00:00Z", desde: "2026-11-01T00:00:00Z" }, incompleto: true, intentos: 10, ahora, dias: 30 });
  assert.deepEqual([d.pendiente, d.cerrado], [null, true]);
});
await t("completo: se quita de pendientes y no queda cerrado", () => {
  const d = L.decidirPendiente({ previo: { intentos: 2, ultimo: "x", desde: "2026-12-01T00:00:00Z" }, incompleto: false, intentos: 3, ahora });
  assert.deepEqual([d.pendiente, d.cerrado], [null, false]);
});
await t("una entrada pendiente antigua sin 'desde' empieza su ventana hoy", () => {
  const d = L.decidirPendiente({ previo: { intentos: 2, ultimo: "2026-12-04T00:00:00Z" }, incompleto: true, intentos: 3, ahora, dias: 30 });
  assert.equal(d.pendiente.desde, ahora.toISOString());
});
await t("resumenTop8 lista cada set faltante con su motivo", () => {
  const r = L.resumenTop8([{ top8Candidatos: 14, top8ClipsEncontrados: 13 }, { slug: "x", top8SinVideo: [{ ronda: "Losers Semi-Final", g: "S2J", p: "Professor Pro", motivo: "no está en el canal" }] }]);
  assert.deepEqual(r, { encontrados: 13, candidatos: 14, faltan: [{ ronda: "Losers Semi-Final", ganador: "S2J", perdedor: "Professor Pro", motivo: "no está en el canal" }] });
});

console.log(`\n${ok} ok`);
