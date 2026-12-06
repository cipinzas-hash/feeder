// Sonda de viabilidad del análisis de rotación (4-dic-2026). SOLO LEE: no escribe inventario ni datos de la app.
//
// Pregunta: ¿se puede medir, sobre TODO el catálogo de Pokémon de cada bloque (no el inventario de Cris), cómo se mueven
// los precios antes y después de cada rotación, con el filtro "sin comunes + sobre US$1 al ancla"?
//
// Mide:
//  1. Cruce catálogo completo: carta de pokemontcg.io (marca de regulación) <-> producto de tcgcsv (precio), por set + número + nombre.
//  2. Bloques: cartas por marca, sets mixtos (más de una marca) y sets sin cruce.
//  3. Por rotación (2024 orientativa, 2025, 2026) y grupo (rotan / control / nuevos): cartas por nivel de rareza, cuántas pasan
//     el corte de US$1 al ancla y cuántas son elegibles con la regla completa.
//  4. Movimiento por nivel de rareza (ancla -> previo -> +30/+90/+180/+365 -> hoy) para confirmar o corregir la hipótesis
//     "los comunes quedan planos".
//  5. Tamaño: cartas elegibles (unión de años), estimación del extracto y descarga real del archivo diario.
//  6. Disponibilidad del archivo diario (huecos) en las ventanas de rotación.
//
// Salida: docs/sonda-rotacion-precios.md (solo agregados; el repo es público) y el detalle por set en SONDA_DETALLE_PATH.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { normNum, normName } from "../../pokecripto/lib/pricing.mjs";
import { nombreSetCompatible } from "../../pokecripto/lib/variantes.mjs";
import {
  ROTACIONES, TIERS, tierRareza, esElegible, precioProducto, fechasMuestra, sumaDias, diasEntre,
  grupoDeCarta, pct, fmtPct, mediana, setCompatiblePorFecha, isoFecha,
} from "../../pokecripto/lib/rotacion.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(AQUI, "..", "..", "..");
const TCGCSV = process.env.TCGCSV_BASE || "https://tcgcsv.com/tcgplayer";
const ARCHIVO = process.env.ARCHIVO_BASE || "https://tcgcsv.com/archive/tcgplayer";
const PTCG = process.env.PTCG_BASE || "https://api.pokemontcg.io/v2";
const UA = { "User-Agent": "angst-feed-bot (github.com/cipinzas-hash/feeder)" };
const PTCG_HEADERS = process.env.POKEMONTCG_API_KEY ? { ...UA, "X-Api-Key": process.env.POKEMONTCG_API_KEY } : UA;
const SALIDA_MD = process.env.SONDA_MD_PATH || path.join(RAIZ, "docs", "sonda-rotacion-precios.md");
const DETALLE = process.env.SONDA_DETALLE_PATH || path.join(os.tmpdir(), "sonda-rotacion-precios-detalle.json");
const hoy = process.env.SONDA_HOY || new Date().toISOString().slice(0, 10);
const CORTE_USD = Number(process.env.CORTE_USD || 1);
const MIN_MOV = Number(process.env.MIN_MOV_USD || 0.25);        // piso para medir % de cambio (evita cuantización de centavos)
const PRIMER_ARCHIVO = "2024-02-08";
const CONC = 4, TIMEOUT_MS = 40000;
const avisos = [];
const dormir = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function getJson(url, { headers = UA, intentos = 4, timeout = TIMEOUT_MS } = {}) {
  let ult = null;
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(timeout) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { ult = e; await dormir(1200 * (i + 1)); }
  }
  throw new Error(`${url}: ${ult && ult.message}`);
}
async function enLote(items, fn, conc = CONC) {
  let i = 0, fallos = 0;
  await Promise.all(Array.from({ length: conc }, async () => {
    while (i < items.length) {
      const k = i++;
      try { await fn(items[k], k); } catch (e) { fallos++; if (fallos <= 8) avisos.push(String(e.message).slice(0, 160)); }
    }
  }));
  return fallos;
}
const ext = (p, nombre) => {
  const e = (Array.isArray(p.extendedData) ? p.extendedData : []).find(x => String(x.name || x.displayName || "").toLowerCase() === nombre.toLowerCase());
  return e && e.value != null ? String(e.value) : "";
};
const quitaParentesis = s => String(s || "").replace(/\s*\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
const esSello = s => ((String(s || "").match(/\(([^)]*)\)/g) || []).map(x => x.slice(1, -1).trim()).some(x => x && !/^\d+([/-]\d+)?$/.test(x)));

// ── 1. pokemontcg.io: sets y TODAS las cartas con su marca de regulación ───────────────────────────────────────
log("pokemontcg.io: sets…");
const setsPtcg = [];
for (let page = 1; ; page++) {
  const j = await getJson(`${PTCG}/sets?page=${page}&pageSize=250&select=id,name,series,releaseDate,ptcgoCode`, { headers: PTCG_HEADERS, timeout: 90000 });
  const d = j.data || []; setsPtcg.push(...d);
  if (d.length < 250) break;
}
const setPorId = new Map(setsPtcg.map(s => [s.id, s]));
log(`pokemontcg.io: ${setsPtcg.length} sets; cartas set por set (la paginación profunda de la API falla con 500/502)…`);
const cartas = [];
const setsFallidos = [];
await enLote(setsPtcg, async s => {
  const delSet = [];
  for (let page = 1; ; page++) {
    const j = await getJson(`${PTCG}/cards?q=${encodeURIComponent("set.id:" + s.id)}&page=${page}&pageSize=250&select=id,name,number,rarity,regulationMark`, { headers: PTCG_HEADERS, timeout: 120000, intentos: 6 });
    const d = j.data || []; delSet.push(...d);
    if (d.length < 250) break;
  }
  for (const c of delSet) cartas.push({ id: c.id, name: c.name, number: c.number, rarity: c.rarity || "", marca: c.regulationMark || "", setId: s.id, setName: s.name, lanzamiento: s.releaseDate || "" });
}, 3).then(() => 0);
{ // reintento de los sets que no llegaron
  const llegaron = new Set(cartas.map(c => c.setId));
  for (const s of setsPtcg) if (!llegaron.has(s.id)) setsFallidos.push(s.id);
  if (setsFallidos.length) { avisos.push(`pokemontcg.io: sin cartas de ${setsFallidos.length} sets: ${setsFallidos.slice(0, 12).join(", ")}`); }
}
log(`pokemontcg.io: ${cartas.length} cartas (${setsFallidos.length} sets sin cartas)`);

// ── 2. tcgcsv: categoría Pokémon, sets, productos (número y rareza) y precios de hoy ────────────────────────────
log("tcgcsv: catálogo…");
const cats = (await getJson(`${TCGCSV}/categories`)).results || [];
const cat = cats.find(c => /^pok[eé]mon$/i.test(String(c.name || "").trim())) || cats.find(c => /pok[eé]mon/i.test(String(c.name || "")) && !/japan/i.test(c.name));
if (!cat) throw new Error("no encontré la categoría Pokémon en tcgcsv");
const CAT = cat.categoryId;
const grupos = (await getJson(`${TCGCSV}/${CAT}/groups`)).results || [];
const gruposIds = new Set(grupos.map(g => String(g.groupId)));
const productos = new Map();       // pid -> {pid, name, groupId, number, rarity}
const porGrupoNum = new Map();     // `${groupId}|${numNorm}` -> [pid]
const preciosHoy = new Map();      // pid -> precio (acabado más caro)
const rarezasCsv = new Map();      // texto de rareza -> n
await enLote(grupos, async g => {
  const [prods, prs] = await Promise.all([getJson(`${TCGCSV}/${CAT}/${g.groupId}/products`), getJson(`${TCGCSV}/${CAT}/${g.groupId}/prices`)]);
  for (const p of prods.results || []) {
    const number = ext(p, "Number"), rarity = ext(p, "Rarity");
    if (!number && !rarity) continue;                                  // sellado u otro producto que no es carta
    productos.set(p.productId, { pid: p.productId, name: p.name, groupId: g.groupId, number, rarity });
    rarezasCsv.set(rarity || "(vacía)", (rarezasCsv.get(rarity || "(vacía)") || 0) + 1);
    const k = `${g.groupId}|${normNum(number)}`; if (!porGrupoNum.has(k)) porGrupoNum.set(k, []); porGrupoNum.get(k).push(p.productId);
  }
  const filas = new Map();
  for (const r of prs.results || []) { if (!filas.has(r.productId)) filas.set(r.productId, []); filas.get(r.productId).push(r); }
  for (const [pid, fs_] of filas) { const pr = precioProducto(fs_); if (pr != null) preciosHoy.set(pid, pr); }
}, 6);
log(`tcgcsv: ${grupos.length} sets, ${productos.size} cartas`);

// ── 3. Cruce carta <-> producto ────────────────────────────────────────────────────────────────────────────────
const gruposDeSet = new Map();   // setId -> [groupId]
const setsSinGrupo = [];
for (const s of setsPtcg) {
  const gs = grupos.filter(g => nombreSetCompatible(s.name, g.name) || setCompatiblePorFecha(s.name, s.releaseDate, g.name, g.publishedOn)).map(g => g.groupId);
  gruposDeSet.set(s.id, gs);
  if (!gs.length) setsSinGrupo.push(s.name);
}
const motivos = { ok: 0, ok_por_numero: 0, ok_con_parentesis: 0, set_sin_grupo: 0, sin_numero: 0, solo_sello: 0, ambiguo: 0 };
const ejemplos = { sin_numero: [], solo_sello: [], ambiguo: [], ok_con_parentesis: [] };
const porMarcaCruce = new Map();   // marca -> {n, ok}
let sinGrupoConMarca = 0;
for (const c of cartas) {
  const gs = gruposDeSet.get(c.setId) || [];
  let motivo, pid = null, cands = [];
  if (!gs.length) motivo = "set_sin_grupo";
  else {
    cands = gs.flatMap(g => porGrupoNum.get(`${g}|${normNum(c.number)}`) || []).map(id => productos.get(id)).filter(Boolean);
    const igualNombre = lista => lista.filter(p => normName(quitaParentesis(p.name)) === normName(c.name));
    if (!cands.length) motivo = "sin_numero";
    else {
      const limpios = cands.filter(p => !esSello(p.name));
      const mismoNombre = igualNombre(limpios);
      if (mismoNombre.length === 1) { motivo = "ok"; pid = mismoNombre[0].pid; }
      else if (mismoNombre.length > 1) motivo = "ambiguo";
      else if (limpios.length === 1) { motivo = "ok_por_numero"; pid = limpios[0].pid; }
      else if (limpios.length > 1) motivo = "ambiguo";
      else {                                        // todos los candidatos llevan paréntesis ("(Full Art)", "(TG05)"…)
        const m = igualNombre(cands);
        if (m.length === 1) { motivo = "ok_con_parentesis"; pid = m[0].pid; } else motivo = "solo_sello";
      }
    }
  }
  motivos[motivo]++;
  if (ejemplos[motivo] && ejemplos[motivo].length < 12) ejemplos[motivo].push({ set: c.setName, numero: c.number, carta: c.name, candidatos: cands.slice(0, 3).map(p => p.name) });
  if (motivo === "set_sin_grupo" && c.marca) sinGrupoConMarca++;
  c.pid = pid; c.motivo = motivo;
  c.tier = tierRareza(pid ? productos.get(pid).rarity : c.rarity);
  c.tierPtcg = tierRareza(c.rarity);
  const mk = c.marca || "(sin marca)"; const m = porMarcaCruce.get(mk) || { n: 0, ok: 0 }; m.n++; if (pid) m.ok++; porMarcaCruce.set(mk, m);
}
const cruzadas = cartas.filter(c => c.pid != null);
const coincideTier = cruzadas.filter(c => c.tier === c.tierPtcg).length;
// productos tcgcsv sin carta en pokemontcg.io, por set
const pidsUsados = new Set(cruzadas.map(c => c.pid));
const sinCartaPorGrupo = new Map();
for (const p of productos.values()) if (!pidsUsados.has(p.pid)) sinCartaPorGrupo.set(p.groupId, (sinCartaPorGrupo.get(p.groupId) || 0) + 1);
const nombreGrupo = new Map(grupos.map(g => [g.groupId, g.name]));

// sets mixtos (más de una marca entre sus cartas)
const marcasPorSet = new Map();
for (const c of cartas) { if (!c.setId) continue; const m = marcasPorSet.get(c.setId) || new Map(); const k = c.marca || "(sin marca)"; m.set(k, (m.get(k) || 0) + 1); marcasPorSet.set(c.setId, m); }
const setsMixtos = [...marcasPorSet].filter(([, m]) => m.size > 1).map(([id, m]) => ({ set: (setPorId.get(id) || {}).name || id, marcas: Object.fromEntries(m) }));

// ── 4. Archivo diario: descarga, extracción y precios por fecha ───────────────────────────────────────────────
const pidsInteres = new Set(cruzadas.map(c => c.pid));
const cacheFechas = new Map();   // fecha pedida -> {usada, mb, precios}
const tamaños = [];
async function bajarArchivo(fecha) {
  const url = `${ARCHIVO}/prices-${fecha}.ppmd.7z`;
  let buf = null, ult = "";
  for (let i = 1; i <= 4 && !buf; i++) {
    try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(180000) }); if (r.status === 404) return { falta: true }; if (!r.ok) throw new Error("HTTP " + r.status); buf = Buffer.from(await r.arrayBuffer()); }
    catch (e) { ult = String(e.message).slice(0, 80); await dormir(2500 * i); }
  }
  if (!buf) { avisos.push(`archivo ${fecha}: ${ult}`); return { falta: true }; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rot-" + fecha + "-"));
  try {
    const f7 = path.join(dir, "a.7z"); fs.writeFileSync(f7, buf);
    const x = spawnSync("7z", ["x", "-y", `-o${dir}/x`, f7], { encoding: "utf-8" });
    if (x.status !== 0) { avisos.push(`7z ${fecha}: ${String(x.stderr || x.stdout).slice(0, 100)}`); return { falta: true }; }
    const filasPorPid = new Map();
    const estrictos = [], laxos = [];
    const caminar = d => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) { caminar(p); continue; }
        if (!/^prices(\.json)?$/.test(e.name)) continue;
        const partes = p.split(path.sep);
        if (partes.at(-3) === String(CAT) && gruposIds.has(partes.at(-2))) estrictos.push(p);   // …/<categoría>/<set>/prices
        else if (partes.includes(String(CAT))) laxos.push(p);
      }
    };
    caminar(path.join(dir, "x"));
    // Si el archivo no tiene la forma <categoría>/<set>/prices (no verificada), se cae al criterio “contiene la categoría”
    if (!estrictos.length && laxos.length) avisos.push(`archivo ${fecha}: estructura distinta a <categoría>/<set>/prices; uso criterio laxo (${laxos.length} archivos)`);
    for (const p of estrictos.length ? estrictos : laxos) {
      for (const r of JSON.parse(fs.readFileSync(p, "utf-8")).results || []) {
        if (!pidsInteres.has(r.productId)) continue;
        if (!filasPorPid.has(r.productId)) filasPorPid.set(r.productId, []);
        filasPorPid.get(r.productId).push(r);
      }
    }
    const precios = new Map();
    for (const [pid, filas] of filasPorPid) { const pr = precioProducto(filas); if (pr != null) precios.set(pid, pr); }
    return { precios, mb: buf.length / 1048576 };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
async function preciosEn(fecha) {
  if (cacheFechas.has(fecha)) return cacheFechas.get(fecha);
  const p = (async () => {
    for (const off of [0, 1, -1, 2, -2, 3]) {
      const f = sumaDias(fecha, off);
      if (f < PRIMER_ARCHIVO) continue;
      const r = await bajarArchivo(f);
      if (!r.falta) { tamaños.push(r.mb); return { pedida: fecha, usada: f, mb: r.mb, precios: r.precios }; }
    }
    avisos.push(`sin archivo cerca de ${fecha}`);
    return { pedida: fecha, usada: null, mb: 0, precios: new Map() };
  })();
  cacheFechas.set(fecha, p);
  return p;
}

const plan = ROTACIONES.map(r => ({ rot: r, muestras: fechasMuestra(r, hoy) }));
const fechasUnicas = [...new Set(plan.flatMap(p => p.muestras.map(m => m.fecha)))];
log(`archivo diario: ${fechasUnicas.length} fechas a bajar`);
let ix = 0;
await Promise.all(Array.from({ length: 3 }, async () => { while (ix < fechasUnicas.length) { const f = fechasUnicas[ix++]; try { await preciosEn(f); } catch (e) { avisos.push(`fecha ${f}: ${String(e.message).slice(0, 100)}`); } } }));

// ── 5. Disponibilidad: huecos en las ventanas de rotación y en una muestra del rango ───────────────────────────
async function existe(fecha) {
  const url = `${ARCHIVO}/prices-${fecha}.ppmd.7z`;
  try {
    let r = await fetch(url, { method: "HEAD", headers: UA, signal: AbortSignal.timeout(30000) });
    if (r.status === 403 || r.status === 405 || r.status === 501) { r = await fetch(url, { headers: { ...UA, Range: "bytes=0-0" }, signal: AbortSignal.timeout(30000) }); try { await r.body?.cancel(); } catch { /* nada */ } }
    return r.ok || r.status === 206;
  } catch { return null; }
}
const fechasRevisar = [];
const rango = (a, b) => { for (let f = a; f <= b; f = sumaDias(f, 1)) fechasRevisar.push(f); };
for (const r of ROTACIONES) if (r.anio >= 2025) rango(sumaDias(r.previo, -6), sumaDias(r.previo, 20));
const totalDias = diasEntre(PRIMER_ARCHIVO, sumaDias(hoy, -3));
for (let k = 0; k < 12; k++) fechasRevisar.push(sumaDias(PRIMER_ARCHIVO, Math.round((totalDias * k) / 11)));
const aRevisar = [...new Set(fechasRevisar)].filter(f => f >= PRIMER_ARCHIVO && f <= sumaDias(hoy, -3));
const huecos = [], inciertas = [];
{ let k = 0; await Promise.all(Array.from({ length: 3 }, async () => { while (k < aRevisar.length) { const f = aRevisar[k++]; const ok = await existe(f); if (ok === false) huecos.push(f); else if (ok === null) inciertas.push(f); } })); }
huecos.sort(); inciertas.sort();

// ── 6. Estadísticos por rotación ──────────────────────────────────────────────────────────────────────────────
const MUESTRAS_COL = ["previo", "+30", "+90", "+180", "+365"];
const resultados = [];
const elegiblesUnion = new Set();
for (const { rot, muestras } of plan) {
  const datos = {};
  for (const m of muestras) datos[m.clave] = await preciosEn(m.fecha);
  const ancla = datos.ancla ? datos.ancla.precios : new Map();
  const bloque = { anio: rot.anio, marca: rot.marca, verificada: rot.verificada, ancla: datos.ancla && datos.ancla.usada, muestras: muestras.map(m => ({ clave: m.clave, pedida: m.fecha, usada: datos[m.clave].usada })), grupos: {} };
  for (const c of cruzadas) {
    const g = grupoDeCarta({ marca: c.marca, lanzamiento: c.lanzamiento }, rot);
    if (!["rotan", "control", "nuevos"].includes(g)) continue;
    const gr = bloque.grupos[g] || (bloque.grupos[g] = Object.fromEntries(TIERS.map(t => [t, { cartas: 0, conPrecioAncla: 0, sobreCorte: 0, elegibles: 0, mov: Object.fromEntries([...MUESTRAS_COL, "hoy"].map(k => [k, []])), sinPrecio: Object.fromEntries([...MUESTRAS_COL, "hoy"].map(k => [k, 0])) }])));
    const t = gr[c.tier];
    t.cartas++;
    // “nuevos” no existían en el ancla: su referencia es el primer precio disponible en el día previo
    const p0 = g === "nuevos" ? (datos.previo ? datos.previo.precios.get(c.pid) : undefined) : ancla.get(c.pid);
    if (p0 != null) t.conPrecioAncla++;
    if (p0 != null && p0 >= CORTE_USD) t.sobreCorte++;
    if (esElegible(c.tier, p0, CORTE_USD)) { t.elegibles++; elegiblesUnion.add(c.pid); }
    if (p0 != null && p0 >= MIN_MOV && g !== "nuevos") {
      for (const k of MUESTRAS_COL) {
        if (!datos[k] || datos[k].usada == null) continue;
        const pk = datos[k].precios.get(c.pid);
        if (pk == null) { t.sinPrecio[k]++; continue; }
        t.mov[k].push(pct(p0, pk));
      }
      const ph = preciosHoy.get(c.pid);
      if (ph == null) t.sinPrecio.hoy++; else t.mov.hoy.push(pct(p0, ph));
    }
  }
  resultados.push(bloque);
}

// ── 7. Tamaño y descarga ──────────────────────────────────────────────────────────────────────────────────────
const diasVentana = ROTACIONES.map(r => (r.anio === 2024 ? diasEntre(PRIMER_ARCHIVO, `${r.anio}-06-30`) + 1 : diasEntre(`${r.anio}-01-01`, `${r.anio}-06-30`) + 1));
const diasDiarios = diasVentana.reduce((a, b) => a + b, 0);
const archivosSemanales = Math.max(0, Math.round((totalDias + 1 - diasDiarios) / 7));
const archivosTotal = diasDiarios + archivosSemanales;
const mbMedio = tamaños.length ? tamaños.reduce((a, b) => a + b, 0) / tamaños.length : null;
const mbExtracto = (elegiblesUnion.size * archivosTotal * 7) / 1048576;

// ── 8. Informe ────────────────────────────────────────────────────────────────────────────────────────────────
const L = [];
const tabla = (cab, filas) => { L.push("| " + cab.join(" | ") + " |", "|" + cab.map(() => "---").join("|") + "|"); for (const f of filas) L.push("| " + f.join(" | ") + " |"); L.push(""); };
const pc = (a, b) => (b ? Math.round((100 * a) / b) + " %" : "—");
L.push("# Sonda de rotación: precios por bloque (catálogo completo)", "",
  `Generada ${new Date().toISOString().slice(0, 16)}Z · hoy=${hoy} · corte de precio US$${CORTE_USD} al ancla · piso para medir cambios US$${MIN_MOV}.`,
  "Solo lectura: universo = todo el catálogo de Pokémon (pokemontcg.io ↔ tcgcsv), no el inventario de Cris.", "");
L.push("## 1. Cruce del catálogo completo", "");
tabla(["Dato", "Valor"], [
  ["Cartas en pokemontcg.io", String(cartas.length) + (setsFallidos.length ? ` (⚠ ${setsFallidos.length} sets sin cartas)` : "")],
  ["Cartas en tcgcsv (con número o rareza)", String(productos.size)],
  ["Cruzadas (con producto y precio posible)", `${cruzadas.length} (${pc(cruzadas.length, cartas.length)})`],
  ["…por set+número+nombre / solo por número / producto con paréntesis", `${motivos.ok} / ${motivos.ok_por_numero} / ${motivos.ok_con_parentesis}`],
  ["Sin cruce: set sin grupo / sin número / solo sello / ambiguo", `${motivos.set_sin_grupo} / ${motivos.sin_numero} / ${motivos.solo_sello} / ${motivos.ambiguo}`],
  ["…de las «set sin grupo», cuántas tienen marca de regulación (D o posterior)", String(sinGrupoConMarca)],
  ["Nivel de rareza coincide entre ambas fuentes", pc(coincideTier, cruzadas.length)],
]);
L.push("Cruce por marca de regulación:", "");
tabla(["Marca", "Cartas", "Cruzadas", "%"], [...porMarcaCruce].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => [k, String(v.n), String(v.ok), pc(v.ok, v.n)]));
if (setsSinGrupo.length) L.push(`Sets de pokemontcg.io sin grupo en tcgcsv (${setsSinGrupo.length}): ${setsSinGrupo.slice(0, 25).join(", ")}${setsSinGrupo.length > 25 ? "…" : ""}`, "");
const topSin = [...sinCartaPorGrupo].sort((a, b) => b[1] - a[1]).slice(0, 8);
if (topSin.length) L.push("Sets de tcgcsv con más productos sin carta en pokemontcg.io: " + topSin.map(([g, n]) => `${nombreGrupo.get(g)} (${n})`).join("; "), "");
L.push("Ejemplos de cartas que no cruzan o cruzan con paréntesis (para ajustar el cruce):", "");
for (const [k, lista] of Object.entries(ejemplos)) { if (!lista.length) continue; L.push(`**${k}**`, "", ...lista.map(e => `- ${e.set} #${e.numero} «${e.carta}» ← ${e.candidatos.length ? e.candidatos.join(" | ") : "(sin candidatos)"}`), ""); }
L.push("## 2. Bloques y sets mixtos", "");
L.push(setsMixtos.length ? "Sets con más de una marca (la marca debe ir por carta, no por set):" : "Sin sets mixtos.", "");
if (setsMixtos.length) tabla(["Set", "Cartas por marca"], setsMixtos.slice(0, 15).map(s => [s.set, Object.entries(s.marcas).map(([k, n]) => `${k}: ${n}`).join(", ")]));
L.push("Niveles de rareza en tcgcsv (texto → nivel asignado; revisar que ninguno quede mal clasificado):", "");
tabla(["Rareza (tcgcsv)", "Cartas", "Nivel"], [...rarezasCsv].sort((a, b) => b[1] - a[1]).slice(0, 45).map(([k, n]) => [k, String(n), tierRareza(k === "(vacía)" ? "" : k)]));

for (const b of resultados) {
  L.push(`## 3.${b.anio - 2023} Rotación ${b.anio} (marca ${b.marca})${b.verificada ? "" : " — ⚠ fechas orientativas, sin verificar; el archivo parte el 8-feb y no tiene el anuncio de enero"}`, "");
  L.push("Fechas de archivo usadas: " + b.muestras.map(m => `${m.clave}=${m.usada || "SIN ARCHIVO"}${m.usada && m.usada !== m.pedida ? ` (pedida ${m.pedida})` : ""}`).join(" · "), "");
  for (const g of ["rotan", "control", "nuevos"]) {
    const gr = b.grupos[g]; if (!gr) continue;
    L.push(`### Grupo «${g}»${g === "nuevos" ? " (referencia: precio del día previo)" : ""}`, "");
    const filas = TIERS.map(t => {
      const x = gr[t];
      const med = k => { const v = x.mov[k]; return v.length >= 5 ? fmtPct(mediana(v)) + ` (n=${v.length})` : (v.length ? `n=${v.length}` : "—"); };
      return [t, String(x.cartas), String(x.conPrecioAncla), String(x.sobreCorte), String(x.elegibles), ...(g === "nuevos" ? [] : MUESTRAS_COL.map(med)), g === "nuevos" ? "" : med("hoy")];
    });
    const cab = ["Nivel", "Cartas", "Con precio", `≥US$${CORTE_USD}`, "Elegibles", ...(g === "nuevos" ? [] : MUESTRAS_COL.map(k => "Δ " + k)), ...(g === "nuevos" ? [] : ["Δ hoy"])];
    tabla(cab.filter((_, i) => g !== "nuevos" || i < 5), g === "nuevos" ? filas.map(f => f.slice(0, 5)) : filas);
  }
}
L.push("Δ = mediana del % de cambio contra el precio al ancla, solo de cartas con precio ≥ US$" + MIN_MOV + " al ancla (n entre paréntesis; con menos de 5 se muestra solo n). «Elegibles» = no común y precio al ancla ≥ corte.", "", "⚠ Elegir cartas por su precio al ancla favorece la regresión a la media: las baratas que estaban momentáneamente altas tienden a bajar y las que estaban momentáneamente bajas, a subir. Sin el grupo de control no se puede atribuir ningún cambio a la rotación.", "");
L.push("## 4. Tamaño y descarga", "");
tabla(["Dato", "Valor"], [
  ["Cartas elegibles (unión de años, sin repetir)", String(elegiblesUnion.size)],
  ["Puntos por carta (diario en ventanas ene–jun + semanal fuera)", String(archivosTotal)],
  ["Extracto estimado sin comprimir (7 bytes por punto)", mbExtracto.toFixed(1) + " MB"],
  ["Tamaño medio de un archivo diario (muestra de " + tamaños.length + ")", mbMedio == null ? "—" : mbMedio.toFixed(1) + " MB"],
  ["Archivos a bajar (diarios en ventana + semanales)", `${diasDiarios} + ${archivosSemanales} = ${archivosTotal}`],
  ["Descarga única estimada", mbMedio == null ? "—" : (archivosTotal * mbMedio / 1024).toFixed(2) + " GB"],
]);
L.push("## 5. Disponibilidad del archivo diario", "");
L.push(`Revisadas ${aRevisar.length} fechas (ventanas de rotación 2025 y 2026 + 12 repartidas en todo el rango). Huecos: ${huecos.length ? huecos.join(", ") : "ninguno"}.${inciertas.length ? ` Sin respuesta concluyente: ${inciertas.join(", ")}.` : ""}`, "");
if (avisos.length) L.push("## Avisos", "", ...avisos.slice(0, 30).map(a => "- " + a), "");
fs.mkdirSync(path.dirname(SALIDA_MD), { recursive: true });
fs.writeFileSync(SALIDA_MD, L.join("\n"));

// detalle por set (artefacto, no se commitea)
const detalleSets = {};
for (const c of cartas) { const k = c.setName || c.setId; const d = detalleSets[k] || (detalleSets[k] = { lanzamiento: c.lanzamiento, cartas: 0, cruzadas: 0, marcas: {} }); d.cartas++; if (c.pid) d.cruzadas++; d.marcas[c.marca || "(sin marca)"] = (d.marcas[c.marca || "(sin marca)"] || 0) + 1; }
fs.writeFileSync(DETALLE, JSON.stringify({ hoy, motivos, ejemplos, setsFallidos, setsSinGrupo, detalleSets, huecos, inciertas, avisos }, null, 1));
log(`✓ informe escrito en ${SALIDA_MD}; cruzadas ${cruzadas.length}/${cartas.length}; elegibles ${elegiblesUnion.size}; avisos ${avisos.length}`);
