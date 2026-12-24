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
const DESDE = process.env.STAPLES_DESDE || "2020-02-01";   // desde Sword & Shield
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

// 4) Staples en sus versiones más especiales: se identifica cada carta por su nombre y se buscan TODAS sus impresiones de rareza alta en cualquier set
const ESPECIAL = /(ultra rare|illustration rare|special illustration|hyper rare|secret rare|shiny|rainbow|alternate art|amazing rare|radiant|ace spec)/i;   // sin Common, Uncommon, Rare, Holo Rare ni Double Rare
const baseNombre = n => norm(String(n).replace(/\s*[([].*$/, "").replace(/\s+-\s+[\w/]+$/, ""));
const cacheGrupo = new Map();
async function productosGrupo(g) { if (!cacheGrupo.has(g.groupId)) cacheGrupo.set(g.groupId, { pr: (await bajar(`https://tcgcsv.com/tcgplayer/3/${g.groupId}/products`, true)).results, precios: null }); return cacheGrupo.get(g.groupId); }
async function preciosGrupo(g) { const c = await productosGrupo(g); if (!c.precios) { c.precios = new Map(); for (const x of (await bajar(`https://tcgcsv.com/tcgplayer/3/${g.groupId}/prices`, true)).results) (c.precios.get(x.productId) || c.precios.set(x.productId, []).get(x.productId)).push(x); } return c; }
const ext = (p, n) => (p.extendedData || []).find(e => e.name === n)?.value || "";
const r2 = x => x == null ? null : Math.round(x * 100) / 100;
const staples = new Map(), sinGrupo = new Set(), sinProducto = [];   // nombre base → mejor uso
for (const o of elegidas) {
  const g = grupoDe(o.set); if (!g) { sinGrupo.add(o.set); continue; }
  const { pr } = await productosGrupo(g), p = pr.find(x => ext(x, "Number") && normNum(String(ext(x, "Number")).split("/")[0]) === normNum(o.num));
  if (!p) { sinProducto.push(`${o.set} ${o.num}`); continue; }
  const k = baseNombre(p.name), previo = staples.get(k);
  if (!previo || o.uso > previo.uso) staples.set(k, { ...o, nombre: k, uso: Math.max(o.uso, previo?.uso || 0), copias: Math.max(...o.mazos.map(m => m.copias), previo?.copias || 0) });
}
console.log(`Staples distintos por nombre: ${staples.size}. Buscando sus impresiones de rareza alta en ${grupos.length} sets…`);
const hallazgos = [];   // [grupo, producto, staple]
for (const g of grupos) {
  if (/world championship/i.test(g.name) || String(g.publishedOn || "").slice(0, 10) < DESDE) continue;   // las cartas homónimas de eras viejas suelen ser otra carta
  let pr; try { pr = (await productosGrupo(g)).pr; } catch { continue; }
  for (const p of pr) { const st = staples.get(baseNombre(p.name)); if (st && ESPECIAL.test(ext(p, "Rarity"))) hallazgos.push([g, p, st]); }
  if (!hallazgos.some(h => h[0] === g)) cacheGrupo.delete(g.groupId);   // no se necesitan más; libera memoria
}
const cartas = [];
for (const [g, p, st] of hallazgos) {
  const { precios } = await preciosGrupo(g);
  for (const x of (precios.get(p.productId) || [{ subTypeName: "" }]))
    cartas.push({ pid: p.productId, sub: x.subTypeName || "", nombre: String(p.name).replace(/\s*[([].*$/, "").replace(/\s+-\s+[\w/]+$/, ""), numero: ext(p, "Number"), rareza: ext(p, "Rarity"), set: g.name, grupo: g.groupId,
      market: r2(x.marketPrice), low: r2(x.lowPrice), high: r2(x.highPrice), uso: Math.round(st.uso * 1000) / 1000, copias: st.copias, mazos: [...st.mazos].sort((a, b) => b.pct - a.pct).slice(0, 3) });
}
const conImpresion = new Set(hallazgos.map(h => h[2].nombre)).size;
console.log(`Variantes de rareza alta: ${cartas.length} (${hallazgos.length} productos) de ${conImpresion} staples. Staples sin impresión de rareza alta: ${staples.size - conImpresion}. Códigos de set sin grupo en TCGplayer: ${[...sinGrupo].join(", ") || "ninguno"}. Cartas sin producto: ${sinProducto.length}`);
if (cartas.length < 20) throw new Error("Muy pocas cartas emparejadas: no se sobrescribe el archivo.");
fs.writeFileSync(SALIDA, JSON.stringify({ generado: new Date().toISOString(), fuente: "Limitless TCG (decks) + TCGplayer (tcgcsv)", arquetipos: arqs.map(a => ({ id: a.id, nombre: a.nombre, cuota: a.cuota })), umbral: UMBRAL, cartas }));
console.log(`Escrito ${path.relative(RAIZ, SALIDA)}`);

// 5) Lista completa de cartas core con su uso (sin umbral): sirve para ver dónde termina el meta y empieza lo de nicho
const completo = [];
for (const o of [...uso.values()].sort((x, y) => y.uso - x.uso)) {
  const g = grupoDe(o.set); let nombre = "", set = o.set, numero = o.num;
  if (g) { try { const { pr } = await productosGrupo(g), p = pr.find(x => ext(x, "Number") && normNum(String(ext(x, "Number")).split("/")[0]) === normNum(o.num)); if (p) { nombre = p.name.replace(/\s*[([].*$/, "").replace(/\s+-\s+[\w/]+$/, ""); numero = ext(p, "Number"); set = g.name; } } catch {} }
  completo.push({ nombre, set, numero, uso: Math.round(o.uso * 10000) / 10000, arquetipos: o.mazos.length, copias: Math.max(...o.mazos.map(m => m.copias)), mazos: o.mazos.sort((x, y) => y.pct - x.pct).map(m => `${m.nombre} ${Math.round(m.pct)}%`) });
}
fs.writeFileSync(path.join(path.dirname(SALIDA), "staples-uso-completo.json"), JSON.stringify({ generado: new Date().toISOString(), arquetipos: arqs.length, total: completo.length, cartas: completo }));
console.log(`Escrito staples-uso-completo.json (${completo.length} cartas core)`);
