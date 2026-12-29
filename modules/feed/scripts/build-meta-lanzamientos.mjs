#!/usr/bin/env node
// Efecto de cada lanzamiento en el meta (Price Watch, 28-dic-2026), a partir de los torneos ya guardados por build-meta-historico.mjs.
// Un set pasa a ser legal el día del primer torneo grande en cuyas listas aparece (no su fecha de venta); su ventana dura hasta que empieza la del siguiente set.
// Una ventana se puede medir cuando corrieron al menos MIN_TORNEOS torneos grandes dentro de ella; hasta entonces queda «en curso».
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DIR = path.join(RAIZ, "modules", "feed", "data", "meta");
const MIN_TORNEOS = Number(process.env.META_MIN_TORNEOS || 2), DESDE = process.env.META_LANZ_DESDE || "2023-03-01";
const marcas = JSON.parse(fs.readFileSync(path.join(DIR, "marcas.json"), "utf8"));   // código de set → { marca, set, lanzamiento }
const torneos = fs.readdirSync(path.join(DIR, "torneos")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, "torneos", f), "utf8"))).filter(t => t.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha));
const ESPECIALES = new Set(["SVE", "SVP", "MEE", "MEP", "SVE", "30C", "PRE0"]);   // energías y promos: no son lanzamientos

// 1) Día en que cada set aparece de verdad en torneos (≥ 2 cartas distintas y ≥ 0,5% de las listas)
const legal = {};
for (const t of torneos) {
  const porSet = {};
  for (const [k, c] of Object.entries(t.cartas)) { const s = k.split("|")[0]; (porSet[s] ||= []).push(c[0]); }
  for (const [s, v] of Object.entries(porSet)) if (!legal[s] && !ESPECIALES.has(s) && v.length >= 2 && Math.max(...v) / t.listas >= 0.005 && t.fecha >= String(marcas[s]?.lanzamiento || "0000").replace(/\//g, "-")) legal[s] = t.fecha;   // nunca antes de la venta: Limitless junta las reimpresiones bajo el set más nuevo
}
const sets = Object.entries(legal).filter(([s, d]) => marcas[s] && marcas[s].lanzamiento >= DESDE.replace(/-/g, "/") || (marcas[s] && String(marcas[s].lanzamiento).replace(/\//g, "-") >= DESDE)).map(([s, d]) => ({ set: s, nombre: marcas[s].set, lanzamiento: String(marcas[s].lanzamiento).replace(/\//g, "-"), legal: d })).sort((a, b) => a.legal.localeCompare(b.legal));
const base = torneos[0].fecha;   // los sets ya legales cuando empezaron los datos no tienen ventana propia
const lanzamientos = sets.filter(s => s.legal > base);

// 2) Ventanas y medición
const cuotas = ts => { const tot = {}; let l = 0; for (const t of ts) { l += t.listas; for (const [a, [n]] of Object.entries(t.arquetipos || {})) tot[a] = (tot[a] || 0) + n; } return { l, tot }; };
const out = []; let previa = null;
for (let i = 0; i < lanzamientos.length; i++) {
  const s = lanzamientos[i], fin = lanzamientos[i + 1]?.legal || "9999-12-31";
  const ts = torneos.filter(t => t.fecha >= s.legal && t.fecha < fin), q = cuotas(ts);
  const cerrada = !!lanzamientos[i + 1], medible = ts.length >= MIN_TORNEOS;
  const nuevas = {}; let conNueva = 0;
  for (const t of ts) for (const [k, c] of Object.entries(t.cartas)) if (k.startsWith(s.set + "|")) { const o = nuevas[k] ||= { n: 0, t8: 0, nombre: c[2] }; o.n += c[0]; o.t8 += c[4] || 0; }
  const cartasNuevas = Object.entries(nuevas).map(([k, o]) => ({ carta: `${k.split("|")[1]} ${o.nombre}`, uso: Math.round(o.n / Math.max(q.l, 1) * 1000) / 1000, top8: o.t8 })).sort((a, b) => b.uso - a.uso).slice(0, 12);
  const arqs = Object.entries(q.tot).map(([a, n]) => ({ arquetipo: a, cuota: n / Math.max(q.l, 1) })).sort((a, b) => b.cuota - a.cuota);
  const cambios = previa ? arqs.map(x => ({ ...x, antes: (previa.tot[x.arquetipo] || 0) / Math.max(previa.l, 1) })).map(x => ({ arquetipo: x.arquetipo, cuota: Math.round(x.cuota * 1000) / 1000, antes: Math.round(x.antes * 1000) / 1000, delta: Math.round((x.cuota - x.antes) * 1000) / 1000 })).filter(x => x.cuota >= 0.02 || x.antes >= 0.02).sort((a, b) => b.delta - a.delta) : [];
  out.push({ ...s, fin: cerrada ? fin : null, torneos: ts.length, listas: q.l, estado: cerrada ? (medible ? "cerrada" : "cerrada con pocos torneos") : medible ? "medible" : "en curso", cartasNuevas, suben: cambios.filter(x => x.delta > 0.01).slice(0, 5), bajan: cambios.filter(x => x.delta < -0.01).slice(-5).reverse(), nuevosArquetipos: previa ? arqs.filter(x => x.cuota >= 0.02 && !(previa.tot[x.arquetipo] > 0)).map(x => x.arquetipo) : [] });
  previa = q;
}
fs.writeFileSync(path.join(DIR, "lanzamientos.json"), JSON.stringify({ generado: new Date().toISOString(), minTorneos: MIN_TORNEOS, ventanas: out }));
console.log(`Lanzamientos medidos: ${out.length}. ` + out.map(w => `${w.set} legal ${w.legal} · ${w.torneos} torneos · ${w.estado}`).join(" | "));
