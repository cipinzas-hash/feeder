#!/usr/bin/env node
// «Fueron meta» (Price Watch, 25-dic-2026): cartas que superaron el umbral de uso en alguna temporada, con su estado de rotación y sus impresiones de rareza alta.
// Rotación POR NOMBRE: Limitless muestra cada carta con una sola versión, pero una reimpresión puede ser legal; una carta rotó solo si NINGUNA de sus impresiones tiene una letra vigente.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normNum } from "../../pokecripto/lib/pricing.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DIR = path.join(RAIZ, "modules", "feed", "data", "meta");
const UMBRAL = Number(process.env.META_UMBRAL || 0.10), LEGALES = (process.env.META_LEGALES || "H,I,J").split(","), DESDE = process.env.STAPLES_DESDE || "2020-02-01";
const UA = { "User-Agent": "angst-feeder-bot/1.0 (memoria del meta para uso personal)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s).toLowerCase().replace(/&/g, " and ").replace(/[’'.:]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
async function json(url, reint = 1) { for (let i = 0; i < reint; i++) { await pausa(i ? 3000 : 600); try { const r = await fetch(url, { headers: UA }); if (r.ok) return r.json(); } catch {} } return null; }

// 1) Uso por temporada y por carta
const torneos = fs.readdirSync(path.join(DIR, "torneos")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, "torneos", f), "utf8")));
const total = {}, cartas = new Map();   // nombre normalizado → { nombre, temporadas: {t: listas}, prints: Set }
for (const t of torneos) {
  total[t.temporada] = (total[t.temporada] || 0) + t.listas;
  for (const [k, [n, , nom]] of Object.entries(t.cartas)) { const id = norm(nom), c = cartas.get(id) || cartas.set(id, { nombre: nom, prints: {} }).get(id); (c.prints[k] ||= {})[t.temporada] = (c.prints[k][t.temporada] || 0) + n; }
}
const temporadas = Object.keys(total).sort();
const usoDe = c => { const u = {}; for (const t of temporadas) u[t] = Math.max(0, ...Object.values(c.prints).map(p => (p[t] || 0) / total[t])); return u; };
const elegidas = [...cartas.values()].map(c => ({ ...c, uso: usoDe(c) })).filter(c => Math.max(...Object.values(c.uso)) >= UMBRAL && !/^(basic .* energy|.* energy)$/i.test(c.nombre));
console.log(`Temporadas ${temporadas.join(", ")} (${temporadas.map(t => total[t]).join(" / ")} listas). Cartas con uso ≥ ${UMBRAL * 100}% en alguna temporada: ${elegidas.length}`);

// 2) Letras de regulación por nombre (pokemontcg.io); se guarda para no repetir
const ARCH_M = path.join(DIR, "marcas-por-nombre.json"), marcas = fs.existsSync(ARCH_M) ? JSON.parse(fs.readFileSync(ARCH_M, "utf8")) : {};
let consultas = 0, fallidas = 0;
for (const c of elegidas) {
  const id = norm(c.nombre); if (marcas[id]) continue;
  const r = await json(`https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(`name:"${c.nombre.replace(/"/g, "")}"`)}&pageSize=100&select=id,regulationMark,set`, 6);
  consultas++; if (!r) { fallidas++; continue; }
  marcas[id] = [...new Set(r.data.map(x => x.regulationMark).filter(Boolean))].sort();
}
fs.writeFileSync(ARCH_M, JSON.stringify(marcas));
console.log(`Letras por nombre: ${consultas} consultas, ${fallidas} fallidas, ${Object.keys(marcas).length} guardadas`);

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
const salida = [];
for (const c of elegidas.sort((a, b) => Math.max(...Object.values(b.uso)) - Math.max(...Object.values(a.uso)))) {
  const ms = marcas[norm(c.nombre)] || null, rotada = ms ? !ms.some(m => LEGALES.includes(m)) : null;
  const imps = hallazgos.filter(h => h[2] === c).flatMap(([g, p]) => (precios.get(p.productId) || [{ subTypeName: "" }]).map(x => ({ pid: p.productId, sub: x.subTypeName || "", numero: ext(p, "Number"), rareza: ext(p, "Rarity"), set: g.name, grupo: g.groupId, market: r2(x.marketPrice), low: r2(x.lowPrice), high: r2(x.highPrice) })));
  salida.push({ nombre: c.nombre, uso: Object.fromEntries(Object.entries(c.uso).map(([t, v]) => [t, Math.round(v * 1000) / 1000])), marcas: ms, rotada, impresiones: imps });
}
fs.writeFileSync(path.join(DIR, "fueron-meta.json"), JSON.stringify({ generado: new Date().toISOString(), umbral: UMBRAL, legales: LEGALES, temporadas, listas: total, cartas: salida }));
const rot = salida.filter(c => c.rotada === true), vig = salida.filter(c => c.rotada === false), ign = salida.filter(c => c.rotada === null);
console.log(`Fueron meta: ${salida.length} cartas · rotadas ${rot.length} · vigentes ${vig.length} · sin letra ${ign.length} · con impresión de rareza alta ${salida.filter(c => c.impresiones.length).length} (${salida.reduce((n, c) => n + c.impresiones.length, 0)} variantes)`);
