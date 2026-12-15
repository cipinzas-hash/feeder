// build-pokecripto.mjs — bot diario de precios (update-pokecripto.yml). Lee y escribe en Angst-data.
// UNA SOLA FUENTE (issue #48): TCGplayer vía tcgcsv.com, sin API key ni cupo. Reemplaza las fases de tcgpricelookup.com.
// pokecripto-pending.json = altas, bajas y parches que encola el cliente (el workflow lo reconcilia después).
import { readFileSync, writeFileSync } from "node:fs";
import { compactarHistorial } from "../../pokecripto/lib/pricing.mjs";
import { plegarMeses } from "../../pokecripto/lib/historial.mjs";
import { juegoDe, OTROS_JUEGOS, actualizarPreciosFilas } from "../../pokecripto/lib/juegos.mjs";
import { esFilaTcgcsv, claveGrupoTcgcsv, actualizarPreciosPorGrupo } from "../../pokecripto/lib/variantes-filas.mjs";
import { completarHistorial } from "../../pokecripto/lib/historial-pool.mjs";
import { resolverProducto, aplicarFuente } from "../../pokecripto/lib/fuente.mjs";
import { desempaquetar, empaquetar, rellenarDias } from "../../pokecripto/lib/diario.mjs";
import { diasDelArchivo } from "./pokecripto-relleno.mjs";
import { aplicarOverrides, normalizarOverridesRemotos, fusionarPending } from "../../pokecripto/lib/review.mjs";

const INVENTARIO_PATH = process.env.POKECRIPTO_INVENTARIO_PATH;
const PENDING_PATH = process.env.POKECRIPTO_PENDING_PATH;
const OVERRIDES_PATH = process.env.POKECRIPTO_OVERRIDES_PATH || null;
const ESTADO_PATH = process.env.POKECRIPTO_ESTADO_PATH || null;
const MERGED_PATH = process.env.POKECRIPTO_MERGED_PATH || null;
const BASE = process.env.TCGCSV_BASE || "https://tcgcsv.com/tcgplayer";
const PAUSA = Number(process.env.POKECRIPTO_PAUSA_MS ?? 250);
const UA = { "User-Agent": "angst-feed-bot (github.com/cipinzas-hash/feeder)" };
if (!INVENTARIO_PATH || !PENDING_PATH) { console.error("✗ Faltan POKECRIPTO_INVENTARIO_PATH / POKECRIPTO_PENDING_PATH"); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const leer = (ruta, def) => { try { return JSON.parse(readFileSync(ruta, "utf-8")); } catch (e) { console.log(`⚠ ${ruta}: ${e.message}`); return def; } };
const cache = new Map();
const cargar = async r => {
  if (!cache.has(r)) { let j = null; try { j = JSON.parse(readFileSync(new URL(`../data/${r}`, import.meta.url), "utf-8")); } catch (e) { /* no existe */ } cache.set(r, j); }
  return cache.get(r);
};

async function preciosDeGrupo(gk) {
  let error = "";
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`${BASE}/${gk}/prices`, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (r.ok) { const j = await r.json(); if (Array.isArray(j.results)) return { results: j.results }; error = "respuesta sin results"; }
      else error = `HTTP ${r.status}`;
    } catch (e) { error = e.message; }
    await sleep(PAUSA * 8);
  }
  return { error };
}

async function main() {
  const fus = fusionarPending(leer(INVENTARIO_PATH, []), leer(PENDING_PATH, []));
  if (!fus.inventario.length) throw new Error("inventario vacío o ilegible: no se escribe nada");
  if (MERGED_PATH) writeFileSync(MERGED_PATH, JSON.stringify(fus.fusionados));
  const overrides = OVERRIDES_PATH ? normalizarOverridesRemotos(leer(OVERRIDES_PATH, {})) : {};
  let inv = aplicarOverrides(fus.inventario.map(desempaquetar), overrides);
  const hoy = new Date().toISOString().slice(0, 10);
  const esPoke = c => juegoDe(c) === "pokemon" && c.estado !== "vendida";

  const prods = new Map();
  for (const c of inv) if (esPoke(c)) prods.set(c, await resolverProducto(c, cargar));
  const grupos = new Set([...prods.values()].filter(Boolean).map(p => `3/${p.grupoId}`));
  for (const c of inv) if (juegoDe(c) !== "pokemon" && esFilaTcgcsv(c)) grupos.add(claveGrupoTcgcsv(c));
  const precios = {}, fallidos = {};
  for (const gk of grupos) {
    const r = await preciosDeGrupo(gk);
    if (r.results) precios[gk] = r.results; else fallidos[gk] = r.error;
    await sleep(PAUSA);
  }
  console.log(`Grupos de tcgcsv: ${Object.keys(precios).length} leídos, ${Object.keys(fallidos).length} fallidos`);
  if (grupos.size && !Object.keys(precios).length) throw new Error(`tcgcsv no respondió: ${Object.values(fallidos)[0]}`);

  // Otros juegos: igual que antes (catálogo y grupo de su producto)
  const catalogos = {};
  for (const j of OTROS_JUEGOS) { const c = await cargar(`tcgcrypto-${j}.json`); if (c) catalogos[j] = c; }
  const otras = inv.filter(c => juegoDe(c) !== "pokemon");
  const tras = actualizarPreciosPorGrupo(actualizarPreciosFilas(otras, catalogos, hoy).filas, precios, hoy).filas;
  const nuevas = new Map(otras.map((c, i) => [c, tras[i]]));
  for (const [c, p] of prods) nuevas.set(c, await aplicarFuente(c, p, p ? precios[`3/${p.grupoId}`] : null, cargar, hoy));
  inv = inv.map(c => nuevas.get(c) || c);
  inv = await completarHistorial(inv, cargar, hoy, juegoDe).then(h => h.map((c, i) => (juegoDe(c) === "pokemon" ? inv[i] : c)));
  // Relleno de días pasados (solo cuando se pide): mismo producto, mismo origen
  const desde = process.env.POKECRIPTO_RELLENO_DESDE;
  if (desde) {
    const CAT = { pokemon: 3, yugioh: 2, digimon: 63 };
    const claveDe = c => {
      if (c.estado === "vendida" || c.precioSinRef) return null;
      const p = prods.get(c);
      if (p) return `3/${p.grupoId}/${p.pid}|${p.sub}`;
      return esFilaTcgcsv(c) ? `${claveGrupoTcgcsv(c)}/${c.tcgcsvKey}` : null;
    };
    const claveFila = new Map();
    for (const [i, c] of [...nuevas.keys()].entries()) { const k = claveDe(c); if (k) claveFila.set(nuevas.get(c), k); }
    const { porClave, fallidos: sinDia } = await diasDelArchivo(desde, hoy, new Set(claveFila.values()));
    console.log(`Relleno desde ${desde}: ${porClave.size} productos con datos; días fallidos: ${sinDia.length ? sinDia.join(", ") : "ninguno"}`);
    if (!porClave.size) throw new Error("el relleno no trajo nada: no se escribe");
    inv = inv.map(c => (claveFila.has(c) && CAT[juegoDe(c)] ? rellenarDias(c, porClave.get(claveFila.get(c)) || {}) : c));
  }
  inv = inv.map(c => {
    const h = c.priceHistory;
    return empaquetar(plegarMeses(Array.isArray(h) && h.length > 1 ? { ...c, priceHistory: compactarHistorial(h, hoy) } : c, hoy));
  });
  writeFileSync(INVENTARIO_PATH, JSON.stringify(inv));

  if (ESTADO_PATH) {
    const act = inv.filter(esPoke);
    const estado = leer(ESTADO_PATH, {});
    estado.ultimaCorrida = {
      fecha: hoy, fuente: "tcgcsv", filasPokemon: act.length,
      conPrecioHoy: act.filter(c => c.tcgMarket != null && c.tcgUpdated === hoy).length,
      sinReferencia: act.filter(c => c.precioSinRef).length,
      gruposLeidos: Object.keys(precios).length, gruposFallidos: fallidos,
    };
    writeFileSync(ESTADO_PATH, JSON.stringify(estado, null, 2));
    console.log(JSON.stringify(estado.ultimaCorrida));
  }
}
main().catch(e => { console.error("✗ Error fatal:", e.message); process.exit(1); });
