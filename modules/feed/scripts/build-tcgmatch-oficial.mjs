#!/usr/bin/env node
// Precios locales de TCGmatch para TODO el Price Watch nuevo (distribución oficial, 22-dic-2026).
// Universo: los productos de data/pokemon-variantes/miscelaneos.json. Lee solo páginas públicas de producto (permitidas por su robots.txt), nunca /api/.
// Los ids de un set son consecutivos: se parte de un ancla (el set trae 24 cartas embebidas) y se camina hacia ambos lados.
// Cada corrida lee como máximo TCGMATCH_MAX_PAGINAS páginas y recuerda dónde quedó; con el set ya mapeado, refresca las más viejas.
// Salida (data/tcgmatch/): oficial.json (precios por pid) y oficial-ids.json (caché pid → id, y progreso por set).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DATA = path.join(RAIZ, "modules", "feed", "data");
const DIR = process.env.TCGMATCH_OUT_DIR || path.join(DATA, "tcgmatch");
const MAX_PAGINAS = Number(process.env.TCGMATCH_MAX_PAGINAS || 1000), PAUSA = Number(process.env.TCGMATCH_PAUSA_MS || 2300);
const UA = { "User-Agent": "angst-feeder-bot/1.0 (precios de referencia de cartas promo; uso personal; pausas de 2 s)", "Accept-Language": "es-CL,es;q=0.9" };
const NEXT = new RegExp('<script id="__NEXT_DATA__"[^>]*>([\\s\\S]*?)</script>');
const pausa = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s).toLowerCase().replace(/&/g, " and ").replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ALIAS_SLUG = {};   // nombre de grupo TCGplayer → slug de TCGmatch, para los sets que se llaman distinto allá (se completa a mano)
const hoy = new Date().toISOString().slice(0, 10);

let paginas = 0;
const agotado = () => paginas >= MAX_PAGINAS;
async function pagina(url) {
  paginas++; await pausa(PAUSA);
  const r = await fetch(url, { headers: UA });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
  const m = NEXT.exec(await r.text()); return m ? JSON.parse(m[1]).props?.pageProps : null;
}
const leerCat = async id => (await pagina(`https://tcgmatch.cl/producto/catalogo/${id}`))?.catalog || null;

// 1) Universo
const grupos = JSON.parse(fs.readFileSync(path.join(DATA, "pokemon-variantes", "miscelaneos.json"), "utf8")).grupos;
const universo = new Map();   // pid → grupo
for (const g of grupos) for (const c of g.cartas) if (!universo.has(String(c[0]))) universo.set(String(c[0]), g);
try {   // los staples y meta (sets principales) también necesitan su precio local
  const st = JSON.parse(fs.readFileSync(path.join(DATA, "staples.json"), "utf8")), porGrupo = new Map();
  for (const c of st.cartas) { const g = porGrupo.get(c.grupo) || porGrupo.set(c.grupo, { id: c.grupo, nombre: c.set, cartas: [] }).get(c.grupo); g.cartas.push([c.pid]); }
  for (const g of porGrupo.values()) { grupos.push(g); for (const c of g.cartas) if (!universo.has(String(c[0]))) universo.set(String(c[0]), g); }
} catch {}
console.log(`Universo: ${universo.size} productos en ${grupos.length} ediciones`);

// 2) Caché y resultados previos
fs.mkdirSync(DIR, { recursive: true });
const ARCH_IDS = path.join(DIR, "oficial-ids.json"), ARCH = path.join(DIR, "oficial.json");
const cache = fs.existsSync(ARCH_IDS) ? JSON.parse(fs.readFileSync(ARCH_IDS, "utf8")) : { pid: {}, crawl: {}, agotado: {} };
cache.crawl ||= {}; cache.agotado ||= {};
if (!Object.keys(cache.pid).length) {   // primera vez: se aprovechan los ids que ya encontró el bot de Price Watch
  try { const viejo = JSON.parse(fs.readFileSync(path.join(DIR, "ids.json"), "utf8")); for (const [p, id] of Object.entries(viejo.pid || {})) if (universo.has(p)) cache.pid[p] = id; } catch {}
}
const items = fs.existsSync(ARCH) ? (JSON.parse(fs.readFileSync(ARCH, "utf8")).items || {}) : {};

function item(cat) {
  const t = cat.markets?.tcgmatch, tp = cat.markets?.tcgplayer || {};
  if (!t) return { id: cat._id, sp: 1, t: hoy };
  const prim = (tp.printings || []).find(p => p.subTypeName === tp.printing);
  return { id: cat._id, m: t.prices?.market ?? null, lo: t.prices?.low ?? null, md: t.prices?.mid ?? null, hi: t.prices?.high ?? null, v: t.countSellers ?? 0,
    pr: tp.printing || null, usd: prim?.prices?.market ?? tp.prices?.market ?? null, ...(t.sales ? { s: [t.sales.count ?? 0, t.sales.median ?? null] } : {}), t: hoy };
}
function registrar(cat) {
  const pid = String(cat?.markets?.tcgplayer?.id || ""); if (!pid) return;
  cache.pid[pid] = cat._id;
  if (universo.has(pid)) items[pid] = item(cat);
}

// 3) Slugs de TCGmatch para cada edición
const mapa = await (await fetch("https://tcgmatch.cl/sitemap-sets.xml", { headers: UA })).text();
const slugs = new Set([...mapa.matchAll(/<loc>https:\/\/tcgmatch\.cl\/cartas\/pokemon\/([^<]+)<\/loc>/g)].map(m => m[1]));
const variantes = n => [...new Set([norm(n), norm(n.replace(/\./g, "-")), norm(n).replace(/-and-/g, "-"), norm(n.replace(/\./g, "-")).replace(/-and-/g, "-")])];
const slugDe = nombre => {
  const sinEra = nombre.replace(/^[A-Za-z]{1,5}[\d.]*\s*[:-]\s*/, ""), claves = [...variantes(nombre), ...variantes(sinEra)];
  return ALIAS_SLUG[nombre] || [...slugs].find(x => claves.includes(x) || claves.includes(x.replace(/-and-/g, "-"))) || [...slugs].find(x => claves.some(c => x.endsWith(`-${c}`))) || null;
};
const porSlug = new Map(), sinSet = [];
for (const g of grupos) { const s = slugDe(g.nombre); if (!s) { sinSet.push(g.nombre); continue; } (porSlug.get(s) || porSlug.set(s, { g, pids: [] }).get(s)).pids.push(...g.cartas.map(c => String(c[0]))); }
for (const v of porSlug.values()) v.pids = [...new Set(v.pids)];
console.log(`Ediciones con set equivalente: ${porSlug.size} de ${grupos.length}. Sin equivalente: ${sinSet.join(" | ") || "ninguna"}`);

// 4) Mapear: sets con cartas sin id, primero los más chicos (así se completan más ediciones por corrida)
const faltantes = v => v.pids.filter(p => !cache.pid[p]);
const dias = d => (Date.now() - new Date(d).getTime()) / 864e5;
const colaSets = [...porSlug].filter(([s, v]) => faltantes(v).length && !(cache.agotado[s] && dias(cache.agotado[s]) < 30)).sort((a, b) => faltantes(a[1]).length - faltantes(b[1]).length);
for (const [slug, v] of colaSets) {
  if (agotado()) break;
  try {
    let st = cache.crawl[slug];
    if (!st) {
      const sp = await pagina(`https://tcgmatch.cl/cartas/pokemon/${slug}`);
      const ancla = sp?.singles?.items?.[0]?.id, total = sp?.singles?.total || 300;
      if (!ancla) { console.log(`Set ${slug}: sin ancla`); continue; }
      st = cache.crawl[slug] = { ancla, total, arriba: { n: 0, fuera: 0, vivo: true }, abajo: { n: 0, fuera: 0, vivo: true } };
      const c0 = await leerCat(ancla); if (c0) registrar(c0);
    }
    while (!agotado() && faltantes(v).length && (st.arriba.vivo || st.abajo.vivo) && st.arriba.n + st.abajo.n <= st.total + 160) {
      for (const [d, s] of [["arriba", st.arriba], ["abajo", st.abajo]]) {
        if (!s.vivo || agotado() || !faltantes(v).length) continue;
        const id = d === "arriba" ? st.ancla + s.n + 1 : st.ancla - s.n - 1; s.n++;
        if (id < 1) { s.vivo = false; continue; }
        const cat = await leerCat(id);
        if (!cat) s.fuera++; else { registrar(cat); s.fuera = cat.set?.slug === slug ? 0 : s.fuera + 1; }
        if (s.fuera >= 8) s.vivo = false;
      }
    }
    const quedan = faltantes(v).length, terminado = !quedan || !(st.arriba.vivo || st.abajo.vivo) || st.arriba.n + st.abajo.n > st.total + 160;
    if (terminado) { cache.agotado[slug] = hoy; delete cache.crawl[slug]; for (const p of faltantes(v)) items[p] = { sinPagina: 1, t: hoy }; }
    console.log(`Set ${slug}: ${v.pids.length - quedan}/${v.pids.length} con página${terminado ? (quedan ? ` (${quedan} sin página en TCGmatch)` : "") : " (continúa la próxima corrida)"}`);
  } catch (e) { console.log(`Set ${slug}: ${e.message}`); }
}

// 5) Refrescar lo ya mapeado, lo más viejo primero, con las páginas que sobren
const mapeados = [...universo.keys()].filter(p => cache.pid[p]).sort((a, b) => String(items[a]?.t || "").localeCompare(String(items[b]?.t || "")));
for (const p of mapeados) {
  if (agotado()) break;
  if (items[p]?.t === hoy) continue;
  try { const cat = await leerCat(cache.pid[p]); if (cat) registrar(cat); else items[p] = { id: cache.pid[p], sp: 1, t: hoy }; } catch (e) { console.log(`pid ${p}: ${e.message}`); break; }
}

// 6) Guardar
const con = Object.values(items).filter(x => x.m != null).length, sinP = Object.values(items).filter(x => x.sinPagina).length;
fs.writeFileSync(ARCH_IDS, JSON.stringify(cache));
fs.writeFileSync(ARCH, JSON.stringify({ generado: new Date().toISOString(), universo: universo.size, items }));
const mapeadosN = [...universo.keys()].filter(p => cache.pid[p]).length;
console.log(`Listo: ${mapeadosN} de ${universo.size} productos con página mapeada; ${con} con precio de TCGmatch; ${sinP} sin página en TCGmatch; ${paginas} páginas leídas hoy; ${sinSet.length} ediciones sin equivalente.`);
