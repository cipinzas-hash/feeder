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
const dias = d => (Date.now() - new Date(d).getTime()) / 864e5;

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
const propios = new Set();   // productos del inventario: se leen antes que nada
const stapleSet = new Set();   // pids que se siguen de cerca (staples y todo lo del inventario)
// Todo Pokécripto: las cartas de tu inventario (colecciones, staples y demás). Su producto sale de `precioProd` («pid|variante») y su set, del grupo donde está el pid en el historial.
try {
  const INV = process.env.ANGST_INVENTARIO;
  if (INV && fs.existsSync(INV)) {
    const nombres = new Map(JSON.parse(fs.readFileSync(path.join(DATA, "pokemon-variantes", "index.json"), "utf8")).grupos.map(g => [String(g.id), g.nombre]));
    const grupoDe = new Map(), HD = path.join(DATA, "tcgcrypto-hist", "3");
    for (const f of fs.readdirSync(HD)) { const gid = f.replace(".json", ""); for (const k of Object.keys(JSON.parse(fs.readFileSync(path.join(HD, f), "utf8")).t || {})) grupoDe.set(k.split("|")[0], gid); }
    const porGrupo = new Map(); let filas = 0, sinProducto = 0;
    for (const r of JSON.parse(fs.readFileSync(INV, "utf8"))) {
      const clave = r.precioProd || r.tcgcsvKey; if (!clave) { sinProducto++; continue; }
      const [pid, sub] = String(clave).split("|"), gid = grupoDe.get(pid); if (!gid || !nombres.has(gid)) { sinProducto++; continue; }
      const g = porGrupo.get(gid) || porGrupo.set(gid, { id: Number(gid), nombre: nombres.get(gid), cartas: [] }).get(gid);
      g.cartas.push([pid, sub, r.name, r.number]); filas++; propios.add(pid);
    }
    // y las otras variantes de esas mismas cartas, para que la ficha cambie de precio al elegirlas.
    // Cada una va a SU edición y con SU número (las reimpresiones viven en otro set).
    const vistos = new Set([...porGrupo.values()].flatMap(g => g.cartas.map(c => String(c[0])))), extra = [];
    for (const [gid, g] of porGrupo) {
      let shard; try { shard = JSON.parse(fs.readFileSync(path.join(DATA, "pokemon-variantes", `${gid}.json`), "utf8")); } catch { continue; }
      const mios = new Set(g.cartas.map(c => String(c[0])));
      for (const [k, lista] of Object.entries(shard.cartas || {})) if (lista.some(v => mios.has(String(v[0]))))
        for (const v of lista) { const p = String(v[0]), dest = String(v[6] || gid); if (vistos.has(p) || !nombres.has(dest)) continue; vistos.add(p); extra.push([dest, [p, v[1], k.split("|")[1], v[8] || k.split("|")[0]]]); }
    }
    for (const [dest, c] of extra) (porGrupo.get(dest) || porGrupo.set(dest, { id: Number(dest), nombre: nombres.get(dest), cartas: [] }).get(dest)).cartas.push(c);
    for (const g of porGrupo.values()) { grupos.push(g); for (const c of g.cartas) { if (!universo.has(String(c[0]))) universo.set(String(c[0]), g); stapleSet.add(String(c[0])); } }
    console.log(`Inventario de Pokécripto: ${filas} filas con producto en ${porGrupo.size} sets; ${sinProducto} filas sin producto de TCGplayer.`);
  }
} catch (e) { console.log(`Inventario no leído: ${e.message}`); }
try {   // los staples y meta (sets principales) también necesitan su precio local
  const st = JSON.parse(fs.readFileSync(path.join(DATA, "staples.json"), "utf8")), porGrupo = new Map();
  for (const c of st.cartas) { const g = porGrupo.get(c.grupo) || porGrupo.set(c.grupo, { id: c.grupo, nombre: c.set, cartas: [] }).get(c.grupo); g.cartas.push([c.pid, c.sub, c.nombre, c.numero]); stapleSet.add(String(c.pid)); }
  for (const g of porGrupo.values()) { grupos.push(g); for (const c of g.cartas) if (!universo.has(String(c[0]))) universo.set(String(c[0]), g); }
} catch {}
try {   // las impresiones de rareza alta de las cartas que fueron meta (memoria del meta)
  const fm = JSON.parse(fs.readFileSync(path.join(DATA, "meta", "fueron-meta.json"), "utf8")), porGrupo = new Map();
  for (const c of fm.cartas) for (const i of c.impresiones || []) { const g = porGrupo.get(i.grupo) || porGrupo.set(i.grupo, { id: i.grupo, nombre: i.set, cartas: [] }).get(i.grupo); g.cartas.push([i.pid, i.sub, c.nombre, i.numero]); stapleSet.add(String(i.pid)); }
  for (const g of porGrupo.values()) { grupos.push(g); for (const c of g.cartas) if (!universo.has(String(c[0]))) universo.set(String(c[0]), g); }
} catch {}
console.log(`Universo: ${universo.size} productos en ${grupos.length} ediciones`);

const numDe = new Map();   // pid → número de carta (sin el total), para buscar por interpolación
for (const g of grupos) for (const c of g.cartas) { const n = parseInt(String(c[3] ?? "").split("/")[0]); if (n) numDe.set(String(c[0]), n); }
const codigo = cat => parseInt(String(cat?.cardCode ?? cat?.number ?? "").split("/")[0]) || null;

// 2) Caché y resultados previos
fs.mkdirSync(DIR, { recursive: true });
const ARCH_IDS = path.join(DIR, "oficial-ids.json"), ARCH = path.join(DIR, "oficial.json");
const cache = fs.existsSync(ARCH_IDS) ? JSON.parse(fs.readFileSync(ARCH_IDS, "utf8")) : { pid: {}, crawl: {}, agotado: {} };
cache.crawl ||= {}; cache.agotado ||= {};
if (!Object.keys(cache.pid).length) {   // primera vez: se aprovechan los ids que ya encontró el bot de Price Watch
  try { const viejo = JSON.parse(fs.readFileSync(path.join(DIR, "ids.json"), "utf8")); for (const [p, id] of Object.entries(viejo.pid || {})) if (universo.has(p)) cache.pid[p] = id; } catch {}
}
const ARCH_HIST = path.join(DIR, "oficial-hist.json");
const hist = fs.existsSync(ARCH_HIST) ? JSON.parse(fs.readFileSync(ARCH_HIST, "utf8")) : {};   // pid → [[fecha, market CLP, vendedores, mínimo CLP]] para estudiar el mercado local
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
  if (universo.has(pid)) {
    const it = items[pid] = item(cat);
    if (it.m != null && (stapleSet.has(pid) || (it.usd || 0) >= 3)) {   // historial semanal de lo que vale la pena estudiar
      const h = hist[pid] ||= [], u = h[h.length - 1];
      if (!u || (u[0] !== hoy && (dias(u[0]) >= 6 || u[1] !== it.m || u[2] !== it.v))) { h.push([hoy, it.m, it.v, it.lo]); if (h.length > 150) h.shift(); }
    }
  }
}

// 3) Slugs de TCGmatch para cada edición
const mapa = await (await fetch("https://tcgmatch.cl/sitemap-sets.xml", { headers: UA })).text();
const slugs = new Set([...mapa.matchAll(/<loc>https:\/\/tcgmatch\.cl\/cartas\/pokemon\/([^<]+)<\/loc>/g)].map(m => m[1]));
const variantes = n => [...new Set([norm(n), norm(n.replace(/\./g, "-")), norm(n).replace(/-and-/g, "-"), norm(n.replace(/\./g, "-")).replace(/-and-/g, "-")])];
const slugDe = nombre => {
  const sinEra = nombre.replace(/^[A-Za-z]{1,5}[\d.]*\s*[:-]\s*/, "").replace(/^EX\s+/, ""), claves = [...variantes(nombre), ...variantes(sinEra)];
  return ALIAS_SLUG[nombre] || [...slugs].find(x => claves.includes(x) || claves.includes(x.replace(/-and-/g, "-"))) || [...slugs].find(x => claves.some(c => x.endsWith(`-${c}`))) || null;
};
// Respaldo por parecido de palabras (p. ej. «EX FireRed & LeafGreen» ↔ «ex-fire-red-leaf-green»): se usa solo si el parecido es alto y claro
const fichas = n => new Set(norm(n).split("-").filter(t => t && t !== "and"));
const juntas = n => norm(n).replace(/-/g, "");
function parecido(nombre) {
  const sinEra = nombre.replace(/^[A-Za-z]{1,5}[\d.]*\s*[:-]\s*/, "").replace(/^EX\s+/, ""), a = fichas(sinEra), aj = juntas(sinEra);
  let mejor = null, punt = 0;
  for (const x of slugs) { const b = fichas(x), inter = [...a].filter(t => b.has(t)).length, j = inter / (a.size + b.size - inter), mismas = juntas(x) === aj || juntas(x).replace(/^[a-z0-9]{1,6}/, "") === aj; const sc = mismas ? 1 : j; if (sc > punt) { punt = sc; mejor = x; } }
  return punt >= 0.7 ? mejor : null;
}
const porSlug = new Map(), sinSet = [];
for (const g of grupos) { const s = slugDe(g.nombre) || parecido(g.nombre); if (!s) { sinSet.push(g.nombre); continue; } (porSlug.get(s) || porSlug.set(s, { g, pids: [] }).get(s)).pids.push(...g.cartas.map(c => String(c[0]))); }
for (const v of porSlug.values()) v.pids = [...new Set(v.pids)];
console.log(`Ediciones con set equivalente: ${porSlug.size} de ${grupos.length}. Sin equivalente: ${sinSet.join(" | ") || "ninguna"}`);

// Busca una carta por su número: los ids de un set van en orden de número, así que se predice el id y se corrige con 3 a 6 lecturas.
async function buscarPorNumero(slug, v, anclas) {
  for (const pid of faltantes(v)) {
    if (agotado()) return;
    const n = numDe.get(pid); if (!n || !anclas.length) continue;
    const a = [...anclas].sort((x, y) => Math.abs(x.n - n) - Math.abs(y.n - n))[0]; let pred = a.id + (n - a.n); const vistos = new Set();
    for (let paso = 0; paso < 7 && !agotado() && !cache.pid[pid]; paso++) {
      if (vistos.has(pred)) break; vistos.add(pred);
      const cat = await leerCat(pred); if (!cat) break;
      registrar(cat); if (cat.set?.slug !== slug) break;
      const m = codigo(cat); if (m == null) break;
      anclas.push({ id: pred, n: m }); if (cache.pid[pid]) break;
      if (m === n) { for (const d of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) { if (agotado() || cache.pid[pid]) break; const c2 = await leerCat(pred + d); if (c2) { registrar(c2); if (c2.set?.slug === slug) anclas.push({ id: pred + d, n: codigo(c2) ?? n }); } } break; }
      pred += (n - m) || 1;
    }
  }
}

// Primero: lo tuyo que ya tiene página y nunca se ha leído
for (const p of propios) {
  if (agotado()) break;
  if (!cache.pid[p] || items[p]) continue;
  try { const cat = await leerCat(cache.pid[p]); if (cat) registrar(cat); else items[p] = { id: cache.pid[p], sp: 1, t: hoy }; } catch (e) { console.log(`pid ${p}: ${e.message}`); break; }
}

// 4) Mapear: sets con cartas sin id, primero los más chicos (así se completan más ediciones por corrida)
const faltantes = v => v.pids.filter(p => !cache.pid[p]);
const colaSets = [...porSlug].filter(([s, v]) => faltantes(v).length && !(cache.agotado[s] && dias(cache.agotado[s]) < 30)).sort((a, b) => faltantes(a[1]).length - faltantes(b[1]).length);
for (const [slug, v] of colaSets) {
  if (agotado()) break;
  try {
    if (!cache.crawl[slug] && faltantes(v).length <= 15) {   // pocas cartas por mapear: búsqueda por número, sin recorrer el set entero
      const sp = await pagina(`https://tcgmatch.cl/cartas/pokemon/${slug}`), emb = sp?.singles?.items || [];
      for (const x of emb) { const m = /product\/(\d+)_/.exec(x.image || ""); if (m && universo.has(m[1]) && !cache.pid[m[1]]) cache.pid[m[1]] = x.id; }
      await buscarPorNumero(slug, v, emb.map(x => ({ id: x.id, n: parseInt(String(x.cardCode || "").split("/")[0]) })).filter(x => x.n));
      const quedan = faltantes(v).length;
      if (!quedan) cache.agotado[slug] = hoy;
      else if (emb[0]) cache.crawl[slug] = { ancla: emb[0].id, total: sp?.singles?.total || 300, arriba: { n: 0, fuera: 0, vivo: true }, abajo: { n: 0, fuera: 0, vivo: true } };   // la interpolación no bastó: la próxima corrida recorre el set
      console.log(`Set ${slug}: ${v.pids.length - quedan}/${v.pids.length} con página (por número${quedan ? `; ${quedan} pendientes, se recorrerá el set` : ""}; anclas ${emb.length})`);
      continue;
    }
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
  const it = items[p], limite = stapleSet.has(p) || (it?.usd || 0) >= 10 ? 7 : 21;   // lo que sigues, cada semana; el resto, cada 3
  if (it?.t && dias(it.t) < limite) continue;
  try { const cat = await leerCat(cache.pid[p]); if (cat) registrar(cat); else items[p] = { id: cache.pid[p], sp: 1, t: hoy }; } catch (e) { console.log(`pid ${p}: ${e.message}`); break; }
}

// 6) Guardar
const con = Object.values(items).filter(x => x.m != null).length, sinP = Object.values(items).filter(x => x.sinPagina).length;
fs.writeFileSync(ARCH_IDS, JSON.stringify(cache));
fs.writeFileSync(ARCH_HIST, JSON.stringify(hist));
fs.writeFileSync(ARCH, JSON.stringify({ generado: new Date().toISOString(), universo: universo.size, items }));
const mapeadosN = [...universo.keys()].filter(p => cache.pid[p]).length;
console.log(`Listo: ${mapeadosN} de ${universo.size} productos con página mapeada; ${con} con precio de TCGmatch; ${sinP} sin página en TCGmatch; ${paginas} páginas leídas hoy; ${sinSet.length} ediciones sin equivalente.`);
