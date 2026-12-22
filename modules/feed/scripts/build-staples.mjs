#!/usr/bin/env node
// Staples y meta (Price Watch, lote B, 22-dic-2026): cartas que más usan los mazos competitivos según Limitless TCG.
// Uso de una carta = Σ (cuota del arquetipo × % de listas de ese arquetipo que la incluyen) = probabilidad de que un mazo del meta la juegue.
// Cada carta (set + número) se empareja con sus productos de TCGplayer (tcgcsv.com) para tener precio por variante.
// Salida: data/staples.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normNum } from "../../pokecripto/lib/pricing.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SALIDA = process.env.STAPLES_OUT || path.join(RAIZ, "modules", "feed", "data", "staples.json");
const UMBRAL = Number(process.env.STAPLES_UMBRAL || 0.02), MAX_ARQUETIPOS = 30, COBERTURA = 0.92;
const UA = { "User-Agent": "angst-feeder-bot/1.0 (staples para uso personal; pausas de 2 s)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const decodificar = s => s.replace(/&#0*39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&eacute;/g, "é");
const norm = s => decodificar(String(s)).toLowerCase().replace(/&/g, " and ").replace(/[’'.:]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
async function bajar(url, json = false) { await pausa(json ? 300 : 2200); const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(`${url} → ${r.status}`); return json ? r.json() : r.text(); }

// 1) Arquetipos del meta
const html = await bajar("https://limitlesstcg.com/decks");
const filas = [...html.matchAll(/<tr>\s*<td>\d+<\/td>[\s\S]*?href="\/decks\/(\d+)">([^<]*)(?:<span[^>]*>([^<]*)<\/span>)?[\s\S]*?<td>(\d+)<\/td>\s*<td>([\d.]+)%<\/td>/g)]
  .map(m => ({ id: m[1], nombre: `${decodificar(m[2]).trim()} ${(m[3] || "").trim()}`.trim(), cuota: Number(m[5]) / 100 }));
if (filas.length < 5) throw new Error(`Solo ${filas.length} arquetipos en /decks: Limitless cambió su formato.`);
let acum = 0; const arqs = [];
for (const a of filas) { if (arqs.length >= MAX_ARQUETIPOS || acum >= COBERTURA) break; arqs.push(a); acum += a.cuota; }
console.log(`Arquetipos: ${arqs.length} de ${filas.length} (cubren ${(acum * 100).toFixed(1)}% del meta)`);

// 2) Cartas core de cada arquetipo
const uso = new Map();   // "SET|num" → { uso, mazos:[] }
for (const a of arqs) {
  const h = await bajar(`https://limitlesstcg.com/decks/${a.id}`);
  let n = 0;
  for (const m of h.matchAll(/<div class="core-card">[\s\S]*?href="\/cards\/([A-Z0-9]+)\/(\d+)[^"]*"[\s\S]*?data-tooltip="([\d.]+)% of decklist include (\d+) of this card"/g)) {
    const k = `${m[1]}|${m[2]}`, pct = Number(m[3]) / 100, o = uso.get(k) || { set: m[1], num: m[2], uso: 0, mazos: [] };
    o.uso += a.cuota * pct; o.mazos.push({ id: a.id, nombre: a.nombre, pct: Math.round(pct * 1000) / 10, copias: Number(m[4]) }); uso.set(k, o); n++;
  }
  console.log(`  ${a.nombre} (${(a.cuota * 100).toFixed(1)}%): ${n} cartas core`);
  if (!n) throw new Error(`El arquetipo ${a.nombre} no trae cartas core: Limitless cambió su formato.`);
}
const elegidas = [...uso.values()].filter(o => o.uso >= UMBRAL).sort((a, b) => b.uso - a.uso);
console.log(`Cartas distintas en el meta: ${uso.size}; con uso ≥ ${UMBRAL * 100}%: ${elegidas.length}`);

// 3) Código de set de Limitless → grupo de TCGplayer (por nombre del set)
const sets = await bajar("https://limitlesstcg.com/cards");
const nombreDeCodigo = new Map([...sets.matchAll(/<a href="\/cards\/([A-Z0-9]+)"><img[^>]*>\s*([^<]+?)\s*<span class="code annotation">/g)].map(m => [m[1], decodificar(m[2]).trim()]));
const grupos = (await bajar("https://tcgcsv.com/tcgplayer/3/groups", true)).results;
const grupoDe = codigo => {
  const nom = nombreDeCodigo.get(codigo); if (!nom) return null; const n = norm(nom);
  const sinEra = g => norm(g.name.replace(/^[A-Za-z0-9]{1,6}\s*[:\-]\s*/, ""));
  return grupos.find(g => sinEra(g) === n) || grupos.find(g => norm(g.name) === n) || grupos.find(g => sinEra(g).startsWith(n + " ") || n.startsWith(sinEra(g) + " ")) || null;
};

// 4) Productos y precios de TCGplayer de cada carta
const cacheGrupo = new Map();
async function datosGrupo(g) {
  if (!cacheGrupo.has(g.groupId)) {
    const pr = (await bajar(`https://tcgcsv.com/tcgplayer/3/${g.groupId}/products`, true)).results, pc = (await bajar(`https://tcgcsv.com/tcgplayer/3/${g.groupId}/prices`, true)).results;
    const precios = new Map(); for (const x of pc) { const l = precios.get(x.productId) || []; l.push(x); precios.set(x.productId, l); }
    cacheGrupo.set(g.groupId, { pr, precios });
  }
  return cacheGrupo.get(g.groupId);
}
const ext = (p, n) => (p.extendedData || []).find(e => e.name === n)?.value || "";
const r2 = x => x == null ? null : Math.round(x * 100) / 100;
const cartas = [], sinGrupo = new Set(), sinProducto = [];
for (const o of elegidas) {
  const g = grupoDe(o.set); if (!g) { sinGrupo.add(o.set); continue; }
  const { pr, precios } = await datosGrupo(g);
  const prods = pr.filter(p => normNum(String(ext(p, "Number")).split("/")[0]) === normNum(o.num) && ext(p, "Number"));
  if (!prods.length) { sinProducto.push(`${o.set} ${o.num}`); continue; }
  for (const p of prods) for (const x of (precios.get(p.productId) || [{ subTypeName: "" }])) {
    cartas.push({ pid: p.productId, sub: x.subTypeName || "", nombre: p.name.replace(/\s*[([].*$/, "").replace(/\s+-\s+[\w/]+$/, ""), numero: ext(p, "Number"), rareza: ext(p, "Rarity"), set: g.name, grupo: g.groupId,
      market: r2(x.marketPrice), low: r2(x.lowPrice), high: r2(x.highPrice), uso: Math.round(o.uso * 1000) / 1000, copias: Math.max(...o.mazos.map(m => m.copias)), mazos: o.mazos.sort((a, b) => b.pct - a.pct).slice(0, 3) });
  }
}
console.log(`Variantes emparejadas: ${cartas.length}. Códigos de set sin grupo en TCGplayer: ${[...sinGrupo].join(", ") || "ninguno"}. Cartas sin producto: ${sinProducto.length} ${sinProducto.slice(0, 12).join(", ")}`);
if (cartas.length < 20) throw new Error("Muy pocas cartas emparejadas: no se sobrescribe el archivo.");
fs.writeFileSync(SALIDA, JSON.stringify({ generado: new Date().toISOString(), fuente: "Limitless TCG (decks) + TCGplayer (tcgcsv)", arquetipos: arqs.map(a => ({ id: a.id, nombre: a.nombre, cuota: a.cuota })), umbral: UMBRAL, cartas }));
console.log(`Escrito ${path.relative(RAIZ, SALIDA)}`);
