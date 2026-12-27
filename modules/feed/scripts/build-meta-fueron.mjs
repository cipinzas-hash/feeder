#!/usr/bin/env node
// «Fueron meta» (Price Watch, 25-dic-2026): cartas que superaron el umbral de uso en alguna temporada, con su estado de rotación y sus impresiones de rareza alta.
// Rotación POR NOMBRE: Limitless muestra cada carta con una sola versión, pero una reimpresión puede ser legal; una carta rotó solo si NINGUNA de sus impresiones tiene una letra vigente.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normNum } from "../../pokecripto/lib/pricing.mjs";
import { minHistorico } from "../../pokecripto/lib/min-historico.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DIR = path.join(RAIZ, "modules", "feed", "data", "meta");
const UMBRAL = Number(process.env.META_UMBRAL || 0.10), LEGALES = (process.env.META_LEGALES || "H,I,J").split(","), DESDE = process.env.STAPLES_DESDE || "2020-02-01";
const UA = { "User-Agent": "angst-feeder-bot/1.0 (memoria del meta para uso personal)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s).toLowerCase().replace(/&/g, " and ").replace(/[’'.:]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
async function json(url, reint = 1) { for (let i = 0; i < reint; i++) { await pausa(i ? 3000 : 600); try { const r = await fetch(url, { headers: UA }); if (r.ok) return r.json(); } catch {} } return null; }

// 1) Uso, top 8 y amplitud por temporada y por carta. «Meta» = la juega mucha gente (uso ≥ umbral) O aparece en listas que llegaron al top 8 aunque la usen pocos.
const torneos = fs.readdirSync(path.join(DIR, "torneos")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, "torneos", f), "utf8")));
const TOP8 = Number(process.env.META_TOP8 || 2);
const total = {}, arqTotal = {}, arqTop8 = {}, cartas = new Map();   // nombre normalizado → { nombre, prints: { "SET|num": { temporada: {n, t8, arqs} } } }
for (const t of torneos) {
  total[t.temporada] = (total[t.temporada] || 0) + t.listas;
  for (const [a, [n, t8]] of Object.entries(t.arquetipos || {})) { const o = arqTotal[t.temporada] ||= {}; o[a] = (o[a] || 0) + n; const q = arqTop8[t.temporada] ||= {}; q[a] = (q[a] || 0) + t8; }
  for (const [k, c] of Object.entries(t.cartas)) {
    const [n, , nom, , t8 = 0, , arqs = {}] = c, id = norm(nom), x = cartas.get(id) || cartas.set(id, { nombre: nom, prints: {} }).get(id);
    const p = ((x.prints[k] ||= {})[t.temporada] ||= { n: 0, t8: 0, arqs: {} }); p.n += n; p.t8 += t8; for (const [a, v] of Object.entries(arqs)) p.arqs[a] = (p.arqs[a] || 0) + v;
  }
}
const temporadas = Object.keys(total).sort();
const maxPor = (c, f) => Object.fromEntries(temporadas.map(t => [t, Math.max(0, ...Object.values(c.prints).map(p => f(p[t] || null, t)))]));
const metricas = c => ({
  uso: maxPor(c, (p, t) => p ? p.n / total[t] : 0),
  top8: maxPor(c, p => p ? p.t8 : 0),
  amplitud: maxPor(c, (p, t) => p ? Object.entries(p.arqs).filter(([a, v]) => (arqTotal[t]?.[a] || 0) >= 20 && v / arqTotal[t][a] >= 0.5).length : 0),
  // por resultados: la carta es núcleo (en ≥ 50% de las listas) de un arquetipo que hizo top 8 al menos TOP8 veces en la temporada
  resultados: maxPor(c, (p, t) => p ? Math.max(0, ...Object.entries(p.arqs).filter(([a, v]) => (arqTotal[t]?.[a] || 0) >= 4 && v / arqTotal[t][a] >= 0.5).map(([a]) => arqTop8[t]?.[a] || 0)) : 0),
});
const energia = n => /^(basic .* energy|.* energy)$/i.test(n);
const elegidas = [...cartas.values()].map(c => ({ ...c, ...metricas(c) })).filter(c => !energia(c.nombre) && (Math.max(...Object.values(c.uso)) >= UMBRAL || Math.max(...Object.values(c.resultados)) >= TOP8));
console.log(`Temporadas ${temporadas.join(", ")} (${temporadas.map(t => total[t]).join(" / ")} listas). Cartas meta: ${elegidas.length} (${elegidas.filter(c => Math.max(...Object.values(c.uso)) < UMBRAL).length} solo por resultados: núcleo de un mazo con ≥ ${TOP8} top 8 y uso < ${UMBRAL * 100}%)`);

// 2) Impresiones de cada carta con su letra (pokemontcg.io), guardadas para no repetir
const ARCH_M = path.join(DIR, "marcas-por-nombre.json"); let marcas = fs.existsSync(ARCH_M) ? JSON.parse(fs.readFileSync(ARCH_M, "utf8")) : {};
if (!marcas.version || marcas.version < 3) marcas = { version: 3, nombres: {} };
const SET_ID = { SVI: "sv1", PAL: "sv2", OBF: "sv3", MEW: "sv3pt5", PAR: "sv4", PAF: "sv4pt5", TEF: "sv5", TWM: "sv6", SFA: "sv6pt5", SCR: "sv7", SSP: "sv8", PRE: "sv8pt5", JTG: "sv9", DRI: "sv10", MEG: "me1", PFL: "me2", ASC: "me2pt5" };   // códigos que pokemontcg.io no trae en los sets base
let consultas = 0, fallidas = 0;
for (const c of elegidas) {
  const id = norm(c.nombre); if (marcas.nombres[id]) continue;
  const r = await json(`https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(`name:"${c.nombre.replace(/"/g, "")}"`)}&pageSize=100&select=id,name,number,supertype,regulationMark,set`, 6);
  consultas++; if (!r) { fallidas++; continue; }
  marcas.nombres[id] = r.data.filter(x => norm(x.name) === id).map(x => [x.set?.ptcgoCode || "", x.number, x.supertype, x.regulationMark || "", x.set?.id || ""]);
}
fs.writeFileSync(ARCH_M, JSON.stringify(marcas));
console.log(`Impresiones por nombre: ${consultas} consultas, ${fallidas} fallidas, ${Object.keys(marcas.nombres).length} guardadas`);
// Entrenadores y energías: una carta rota solo si ninguna de sus impresiones es legal (las reimpresiones valen). Pokémon: se juzga la impresión exacta que juegan los mazos (otra carta con el mismo nombre no cuenta).
function estado(c) {
  const lista = marcas.nombres[norm(c.nombre)]; if (!lista || !lista.length) return { marcas: null, rotada: null };
  const todas = [...new Set(lista.map(x => x[3]).filter(Boolean))].sort(), esPokemon = lista.every(x => x[2] === "Pokémon");
  if (!esPokemon) return { marcas: todas, rotada: !todas.some(m => LEGALES.includes(m)) };
  const dominante = Object.entries(c.prints).sort((x, y) => Math.max(...Object.values(y[1])) - Math.max(...Object.values(x[1])))[0][0].split("|");
  const propia = lista.find(x => (x[0] === dominante[0] || (SET_ID[dominante[0]] && x[4] === SET_ID[dominante[0]])) && normNum(x[1]) === normNum(dominante[1]));
  if (!propia || !propia[3]) return { marcas: todas, rotada: null };
  return { marcas: [propia[3]], rotada: !LEGALES.includes(propia[3]) };
}

// 3) Impresiones de rareza alta de cada carta (tcgcsv, en sets desde Sword & Shield)
const ESPECIAL = /(ultra rare|illustration rare|special illustration|hyper rare|secret rare|shiny|rainbow|alternate art|amazing rare|radiant|ace spec)/i;
const baseNombre = n => norm(String(n).replace(/\s*[([].*$/, "").replace(/\s+-\s+[\w/]+$/, ""));
const grupos = (await json("https://tcgcsv.com/tcgplayer/3/groups", 3)).results;
const ext = (p, n) => (p.extendedData || []).find(e => e.name === n)?.value || "";
const r2 = x => x == null ? null : Math.round(x * 100) / 100;
const porNombre = new Map(elegidas.map(c => [norm(c.nombre), c])), hallazgos = [];
for (const g of grupos) {
  if (/world championship/i.test(g.name) || String(g.publishedOn || "").slice(0, 10) < DESDE) continue;
  const pr = (await json(`https://tcgcsv.com/tcgplayer/3/${g.groupId}/products`, 3))?.results || [];
  for (const p of pr) { const c = porNombre.get(baseNombre(p.name)); if (c && ESPECIAL.test(ext(p, "Rarity"))) hallazgos.push([g, p, c]); }
}
const precios = new Map();
for (const g of new Set(hallazgos.map(h => h[0]))) { const pc = (await json(`https://tcgcsv.com/tcgplayer/3/${g.groupId}/prices`, 3))?.results || []; for (const x of pc) (precios.get(x.productId) || precios.set(x.productId, []).get(x.productId)).push(x); }

// 4) Salida
const salida = [], histCache = new Map(), shardHist = g => { if (!histCache.has(g)) { const f = path.join(RAIZ, "modules", "feed", "data", "tcgcrypto-hist", "3", `${g}.json`); histCache.set(g, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null); } return histCache.get(g); };
for (const c of elegidas.sort((a, b) => Math.max(...Object.values(b.uso)) - Math.max(...Object.values(a.uso)) || Math.max(...Object.values(b.resultados)) - Math.max(...Object.values(a.resultados)))) {
  const { marcas: ms, rotada } = estado(c), pico = Math.max(...Object.values(c.uso)), actual = c.uso[temporadas[temporadas.length - 1]], fuera = rotada === false && actual < Math.max(pico, 0.05) * 0.25 && !(c.resultados[temporadas[temporadas.length - 1]] >= TOP8);
  const imps = hallazgos.filter(h => h[2] === c).flatMap(([g, p]) => (precios.get(p.productId) || [{ subTypeName: "" }]).map(x => { const mk = r2(x.marketPrice), mh = minHistorico(shardHist(g.groupId), `${p.productId}|${x.subTypeName || ""}`); return { pid: p.productId, sub: x.subTypeName || "", numero: ext(p, "Number"), rareza: ext(p, "Rarity"), set: g.name, grupo: g.groupId, market: mk, low: r2(x.lowPrice), high: r2(x.highPrice), ...(mh ? { min: mh.min, minMes: mh.mes, sobreMin: mk != null && mh.min > 0 ? Math.round((mk / mh.min - 1) * 1000) / 1000 : null } : {}) }; }));
  salida.push({ nombre: c.nombre, uso: Object.fromEntries(Object.entries(c.uso).map(([t, v]) => [t, Math.round(v * 1000) / 1000])), top8: c.resultados, amplitud: c.amplitud, porResultados: pico < UMBRAL, marcas: ms, rotada, fueraDelMeta: fuera, impresiones: imps });
}
fs.writeFileSync(path.join(DIR, "fueron-meta.json"), JSON.stringify({ generado: new Date().toISOString(), umbral: UMBRAL, legales: LEGALES, temporadas, listas: total, cartas: salida }));
const rot = salida.filter(c => c.rotada === true), vig = salida.filter(c => c.rotada === false), fuera = salida.filter(c => c.fueraDelMeta), ign = salida.filter(c => c.rotada === null);
console.log(`Fueron meta: ${salida.length} cartas · rotadas ${rot.length} · vigentes ${vig.length} (de ellas ${fuera.length} ya fuera del meta) · sin letra ${ign.length} · con impresión de rareza alta ${salida.filter(c => c.impresiones.length).length} (${salida.reduce((n, c) => n + c.impresiones.length, 0)} variantes)`);
