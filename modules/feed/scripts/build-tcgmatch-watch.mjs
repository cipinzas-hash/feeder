#!/usr/bin/env node
// Precios locales de TCGmatch SOLO para las cartas de Price Watch (20-dic-2026).
// Lee las páginas públicas de producto (permitidas por su robots.txt), nunca su /api/. Pausas largas y un User-Agent que se identifica.
// Entrada: inventario (Angst-data). Salida: data/tcgmatch/watch.json (precios por pid) y data/tcgmatch/ids.json (caché pid → id de TCGmatch).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolverProducto } from "../../pokecripto/lib/fuente.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const INV = process.env.POKECRIPTO_INVENTARIO_PATH;
const DIR = process.env.TCGMATCH_OUT_DIR || path.join(RAIZ, "modules", "feed", "data", "tcgmatch");
const INDICE = path.join(RAIZ, "modules", "feed", "data", "pokemon-variantes", "index.json");
const MAX_PAGINAS = Number(process.env.TCGMATCH_MAX_PAGINAS || 700), PAUSA = Number(process.env.TCGMATCH_PAUSA_MS || 2300);
const UA = { "User-Agent": "angst-feeder-bot/1.0 (precios de mis cartas en seguimiento; uso personal; pausas de 2 s)", "Accept-Language": "es-CL,es;q=0.9" };
const NEXT = new RegExp('<script id="__NEXT_DATA__"[^>]*>([\\s\\S]*?)</script>');
const pausa = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s).toLowerCase().replace(/&/g, " and ").replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ALIAS_SLUG = {};   // nombre de grupo TCGplayer → slug de TCGmatch, para los sets que se llaman distinto allá

let paginas = 0;
async function pagina(url) {
  if (paginas >= MAX_PAGINAS) throw new Error("límite de páginas por corrida");
  paginas++; await pausa(PAUSA);
  const r = await fetch(url, { headers: UA });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
  const m = NEXT.exec(await r.text()); return m ? JSON.parse(m[1]).props?.pageProps : null;
}
const catalogo = async id => (await pagina(`https://tcgmatch.cl/producto/catalogo/${id}`))?.catalog || null;

// 1) Qué cartas están en Price Watch
if (!INV || !fs.existsSync(INV)) throw new Error("falta POKECRIPTO_INVENTARIO_PATH");
const inv = JSON.parse(fs.readFileSync(INV, "utf8"));
const cargar = async r => { try { return JSON.parse(fs.readFileSync(path.join(RAIZ, "modules", "feed", "data", r), "utf8")); } catch { return null; } };
const vigiladas = new Map();   // pid → { grupo }
for (const c of Array.isArray(inv) ? inv : inv.inventario || []) {
  if (c.carpeta !== "Price Watch" || c.estado === "vendida" || (c.juego && c.juego !== "pokemon")) continue;
  let pid = "", grupo = String(c.tcgcsvGrupo || "");
  const k = c.tcgcsvKey || c.precioProd || "", m = /^(\d+)\|/.exec(k);
  if (m) pid = m[1];
  if (!pid || !grupo) { const r = await resolverProducto(c, cargar).catch(() => null); if (r) { pid = String(r.pid); grupo = String(r.grupoId); } }   // filas sin producto: se resuelven por set y número
  if (/^\d+$/.test(pid)) vigiladas.set(pid, { grupo });
}
console.log(`Cartas de Price Watch con producto de TCGplayer: ${vigiladas.size}`);

// 2) Caché de ids
fs.mkdirSync(DIR, { recursive: true });
const ARCH_IDS = path.join(DIR, "ids.json"), ARCH_WATCH = path.join(DIR, "watch.json");
const cache = fs.existsSync(ARCH_IDS) ? JSON.parse(fs.readFileSync(ARCH_IDS, "utf8")) : { pid: {}, sinSet: [] };
const hoy = new Date().toISOString().slice(0, 10), vistas = new Map();   // páginas leídas en esta corrida (id → catalog)
async function leer(id) { if (!vistas.has(id)) vistas.set(id, await catalogo(id)); return vistas.get(id); }
const registrar = cat => { const pid = cat?.markets?.tcgplayer?.id; if (pid) cache.pid[String(pid)] = cat._id; };

// 3) Descubrir el id de TCGmatch de cada carta nueva: los ids son consecutivos dentro de un set
const faltan = [...vigiladas].filter(([pid]) => !cache.pid[pid]);
if (faltan.length) {
  const grupos = new Map(JSON.parse(fs.readFileSync(INDICE, "utf8")).grupos.map(g => [String(g.id), g.nombre]));
  try {   // nombres de TODOS los sets de TCGplayer (el índice de variantes no trae los antiguos)
    const gs = (await (await fetch("https://tcgcsv.com/tcgplayer/3/groups", { headers: UA })).json()).results || [];
    for (const g of gs) if (!grupos.has(String(g.groupId))) grupos.set(String(g.groupId), g.name);
  } catch (e) { console.log(`(no pude leer los nombres de sets de tcgcsv: ${e.message})`); }
  const mapa = await (await fetch("https://tcgmatch.cl/sitemap-sets.xml", { headers: UA })).text();
  const slugs = new Set([...mapa.matchAll(/<loc>https:\/\/tcgmatch\.cl\/cartas\/pokemon\/([^<]+)<\/loc>/g)].map(m => m[1]));
  const porSet = new Map();
  for (const [pid, { grupo }] of faltan) { const nombre = grupos.get(grupo) || ""; const sinEra = nombre.replace(/^[A-Za-z]{1,5}[\d.]*\s*[:-]\s*/, "");
    const variantes = n => [...new Set([norm(n), norm(n.replace(/\./g, "-")), norm(n).replace(/-and-/g, "-"), norm(n.replace(/\./g, "-")).replace(/-and-/g, "-")])];
    const claves = [...variantes(nombre), ...variantes(sinEra)];
    const slug = ALIAS_SLUG[nombre] || [...slugs].find(x => claves.includes(x) || claves.includes(x.replace(/-and-/g, "-"))) || [...slugs].find(x => claves.some(c => x.endsWith(`-${c}`))) || null;
    if (!slug) {
      const toks = norm(sinEra).split("-").filter(t => t.length > 2), cand = [...slugs].map(x => [toks.filter(t => x.includes(t)).length, x]).sort((p, q) => q[0] - p[0]).slice(0, 4).map(x => x[1]);
      console.log(`Sin set equivalente en TCGmatch: «${nombre || "grupo " + grupo}» (pid ${pid}); candidatos: ${cand.join(", ")}`); continue;
    } (porSet.get(slug) || porSet.set(slug, new Set()).get(slug)).add(pid); }
  for (const [slug, pids] of porSet) {
    try {
      const sp = await pagina(`https://tcgmatch.cl/cartas/pokemon/${slug}`);
      const ancla = sp?.singles?.items?.[0]?.id, total = sp?.singles?.total || 300;
      if (!ancla) { console.log(`Set ${slug}: sin ancla`); continue; }
      const queda = () => [...pids].filter(p => !cache.pid[p]).length;
      const dirs = { arriba: { i: 0, fuera: 0, vivo: true }, abajo: { i: 0, fuera: 0, vivo: true } };
      for (let k = 0; k <= total + 80 && queda() && (dirs.arriba.vivo || dirs.abajo.vivo); k++) {
        for (const [d, st] of Object.entries(dirs)) {
          if (!st.vivo || !queda()) continue;
          const id = d === "arriba" ? ancla + k : ancla - k; if (id < 1) { st.vivo = false; continue; }
          const cat = await leer(id);
          if (!cat) { st.fuera++; } else { registrar(cat); st.fuera = cat.set?.slug === slug ? 0 : st.fuera + 1; }
          if (st.fuera >= 8) st.vivo = false;
        }
      }
      console.log(`Set ${slug}: ${pids.size} cartas buscadas, ${pids.size - queda()} halladas`);
    } catch (e) { console.log(`Set ${slug}: ${e.message}`); }
  }
}

// 4) Precios de hoy de cada carta vigilada
const prev = fs.existsSync(ARCH_WATCH) ? JSON.parse(fs.readFileSync(ARCH_WATCH, "utf8")) : { items: {} };
const items = {};
for (const [pid] of vigiladas) {
  const id = cache.pid[pid];
  if (!id) { items[pid] = prev.items?.[pid] ? { ...prev.items[pid], viejo: true } : { sinPagina: true }; continue; }
  try {
    const cat = await leer(id);
    const t = cat?.markets?.tcgmatch;
    if (!t) { items[pid] = { id, sinPagina: true }; continue; }
    items[pid] = { id, clpMercado: t.prices?.market ?? null, clpMin: t.prices?.low ?? null, clpMedio: t.prices?.mid ?? null, clpMax: t.prices?.high ?? null, vendedores: t.countSellers ?? 0,
      usdMercado: cat.markets?.tcgplayer?.prices?.market ?? null, set: cat.set?.slug, actualizado: hoy };
  } catch (e) { console.log(`pid ${pid}: ${e.message}`); items[pid] = prev.items?.[pid] ? { ...prev.items[pid], viejo: true } : { sinPagina: true }; }
}
fs.writeFileSync(ARCH_IDS, JSON.stringify(cache));
fs.writeFileSync(ARCH_WATCH, JSON.stringify({ generado: new Date().toISOString(), items }));
const con = Object.values(items).filter(x => x.clpMercado != null).length;
console.log(`Listo: ${con} de ${vigiladas.size} cartas con precio de TCGmatch (${paginas} páginas leídas).`);
