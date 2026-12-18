// Datos de tcgcrypto (nov-2026, issue #42): catálogo + precios de Yu-Gi-Oh! y Digimon.
//
// Fuentes (ninguna necesita API key ni tiene cuota práctica):
//  · tcgcsv.com — espejo diario de TCGplayer: sets (groups), productos (cada arte/rareza es un producto) y precios por
//    subtipo (1st Edition / Unlimited / Normal / Foil…). Es la fuente de PRECIOS de los dos juegos y el catálogo de Digimon.
//  · db.ygoprodeck.com — SOLO para clasificar las cartas de Yu-Gi-Oh! (atributo, tipo, arquetipo, texto). Una sola llamada
//    con toda la base; no se hotlinkean sus imágenes (se usan las de cada producto de TCGplayer, una por arte).
//
// Salida (modules/feed/data/): tcgcrypto-yugioh.json, tcgcrypto-digimon.json y tcgcrypto-diag.json (diagnóstico de la
// última corrida: el sandbox de desarrollo no puede leer logs de Actions, así que el script deja el diagnóstico en un archivo).
// Un archivo de juego NO se pisa si la corrida de ese juego queda vacía (mejor datos de ayer que un módulo vacío).

import { POR_IMPRESION } from "../../pokecripto/lib/colecciones-impresion.mjs";
import { tablaAnios } from "../../pokecripto/lib/anios-sets.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { agruparImpresiones } from "../../pokecripto/lib/digimon-grupos.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_DIR || path.join(AQUI, "..", "data");
const TCGCSV = process.env.TCGCSV_BASE || "https://tcgcsv.com/tcgplayer";                       // (las variables de entorno solo las usan las pruebas)
const YGOPRO = process.env.YGOPRO_URL || "https://db.ygoprodeck.com/api/v7/cardinfo.php";
// Catálogo COMPLETO («pool»): índice de nombres + un archivo por letra con versiones, precios y texto del efecto. Pesa varios MB y cambia con cada
// precio, así que se emite solo los domingos (o con POOL=1); el resto de los días se reescriben únicamente las colecciones.
const EMITIR_POOL = process.env.POOL === "1" || new Date().getUTCDay() === 0;
const UA = { "User-Agent": "angst-feed-bot (github.com/cipinzas-hash/feeder)" };

const CONCURRENCIA = 6;
const TIMEOUT_MS = 30000;
const diag = { generatedAt: new Date().toISOString(), juegos: {}, avisos: [] };

const dormir = ms => new Promise(r => setTimeout(r, ms));

async function getJson(url, intentos = 3) {
  let ultimo = null;
  for (let i = 0; i < intentos; i++) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(url, { headers: UA, signal: ac.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) {
      ultimo = e;
      await dormir(800 * (i + 1));
    } finally { clearTimeout(t); }
  }
  throw new Error(`${url}: ${ultimo && ultimo.message}`);
}

// Ejecuta `fn` sobre `items` con concurrencia acotada; los fallos individuales no cortan la corrida.
async function enLote(items, fn) {
  const salida = new Array(items.length);
  let i = 0, fallos = 0;
  async function obrero() {
    while (i < items.length) {
      const k = i++;
      try { salida[k] = await fn(items[k], k); } catch (e) { fallos++; salida[k] = null; if (fallos <= 5) diag.avisos.push(String(e.message).slice(0, 200)); }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCIA }, obrero));
  return { salida, fallos };
}

// ── Normalización ───────────────────────────────────────────────────────────────────────────────────────────────────
const quitaParentesis = s => { let t = String(s || "").trim(), p; do { p = t; t = t.replace(/\s*[([][^)\]]*[)\]]\s*$/, "").trim(); } while (t !== p); return t; };
const norm = s => quitaParentesis(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[“”"'’`´]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const ext = (p, ...nombres) => {
  const lista = Array.isArray(p.extendedData) ? p.extendedData : [];
  for (const n of nombres) {
    const e = lista.find(x => String(x.name || x.displayName || "").toLowerCase() === n.toLowerCase());
    if (e && e.value != null && e.value !== "") return String(e.value);
  }
  return "";
};
const esCartaSuelta = p => !!(ext(p, "Number") || ext(p, "Rarity"));
const precioDe = r => r ? (r.marketPrice ?? r.midPrice ?? r.lowPrice ?? null) : null;
const r2 = n => (n == null ? null : Math.round(n * 100) / 100);

// ── Lectura de un juego en tcgcsv: sets → productos + precios ───────────────────────────────────────────────────────
async function leerCategoria(categoryId, etiqueta) {
  const t0 = Date.now();
  const g = await getJson(`${TCGCSV}/${categoryId}/groups`);
  const groups = (g.results || []).filter(x => x && x.groupId);
  const { salida, fallos } = await enLote(groups, async grp => {
    const [pr, pc] = await Promise.all([
      getJson(`${TCGCSV}/${categoryId}/${grp.groupId}/products`),
      getJson(`${TCGCSV}/${categoryId}/${grp.groupId}/prices`),
    ]);
    return { grp, productos: pr.results || [], precios: pc.results || [] };
  });
  const sets = salida.filter(Boolean);
  const d = diag.juegos[etiqueta] = { categoryId, sets: groups.length, setsLeidos: sets.length, setsFallidos: fallos, segundosLectura: Math.round((Date.now() - t0) / 1000) };
  d.productos = sets.reduce((a, s) => a + s.productos.length, 0);
  const muestra = sets.flatMap(s => s.productos).find(esCartaSuelta);
  if (muestra) { d.muestraImagen = muestra.imageUrl || null; d.muestraExtendedData = (muestra.extendedData || []).map(e => e.name).slice(0, 25); d.muestraNombre = muestra.name; }
  return sets;
}

// Plantilla de URL de imagen: se deduce de una imagen real de tcgcsv, reemplazando el productId por {id}.
function plantillaImagen(sets) {
  for (const s of sets) for (const p of s.productos) {
    if (p.imageUrl && String(p.imageUrl).includes(String(p.productId))) return String(p.imageUrl).replace(String(p.productId), "{id}");
  }
  return "https://tcgplayer-cdn.tcgplayer.com/product/{id}_200w.jpg";
}

// ── Yu-Gi-Oh!: clasificación con YGOPRODeck (respaldo: datos propios del producto en tcgcsv) ────────────────────────
async function mapaYgopro() {
  const d = await getJson(YGOPRO, 2);
  const porNombre = new Map(), porCodigo = new Map(), lista = [];
  for (const c of d.data || []) {
    const ficha = { nombre: c.name, atributo: c.attribute || "", tipo: c.race || "", arquetipo: c.archetype || "", texto: c.desc || "", cardType: c.type || "", nivel: c.level ?? null, atk: c.atk ?? null, def: c.def ?? null };
    ficha.impresiones = (c.card_sets || []).length;
    ficha.codigos = [...new Set([c.id, ...(c.card_images || []).map(i => i.id)].filter(x => x != null))];   // pasaportes: el .ydk de un mazo trae estos números
    lista.push(ficha);
    porNombre.set(norm(c.name), ficha);
    for (const s of c.card_sets || []) if (s.set_code) porCodigo.set(String(s.set_code).toUpperCase(), ficha);
  }
  return { porNombre, porCodigo, lista, total: (d.data || []).length };
}

// Datos de carta para los filtros del módulo (biblioteca para armar mazos). Claves cortas; el archivo declara `filtros`.
const familiaYgo = ct => (/spell/i.test(ct) ? "Mágica" : /trap/i.test(ct) ? "Trampa" : /skill/i.test(ct) ? "Skill" : ct ? "Monstruo" : "");
const numONull = v => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
function metaYgo(f) {
  const m = { t: familiaYgo(f.cardType), ct: f.cardType || "", a: f.atributo || "", r: f.tipo || "", lv: numONull(f.nivel), atk: numONull(f.atk), def: numONull(f.def), ar: f.arquetipo || "" };
  for (const k of Object.keys(m)) if (m[k] === "" || m[k] === null) delete m[k];
  return m;
}
const FILTROS_YGO = [{ id: "t", nombre: "Tipo de carta" }, { id: "ct", nombre: "Categoría" }, { id: "a", nombre: "Atributo" }, { id: "r", nombre: "Tipo / subtipo" }, { id: "lv", nombre: "Nivel / rango" }];
const FILTROS_DIGIMON = [{ id: "t", nombre: "Tipo de carta" }, { id: "col", nombre: "Color" }, { id: "lv", nombre: "Nivel" }, { id: "f", nombre: "Forma" }];

const COLECCIONES_YGO = [
  { id: "zombie", nombre: "Zombie", emoji: "🧟", criterio: "Monstruos de tipo Zombie y cartas que mencionan Zombie en su texto (soporte)" },
  { id: "eldlich", nombre: "Eldlich", emoji: "💀", criterio: "Arquetipo Eldlich y su soporte (Golden Land), por arquetipo, nombre o texto" },
  // Colecciones POR IMPRESIÓN (no por atributos de la carta): solo cuentan las impresiones de sus sets (ver POR_IMPRESION).
  // Al armar el archivo se le agrega `sets` (índices de esos sets en `sets`); la pantalla restringe las versiones de cada carta a ellos.
  { id: "hobbyleague", nombre: "Hobby League", emoji: "🎟️", criterio: "Cartas promocionales de Hobby League 1 a 7 (2004-2008): solo cuenta la impresión de esos sets" },
  { id: "championpack", nombre: "Champion Pack", emoji: "🏆", criterio: "Champion Pack 1 a 8 (2006-2009): solo cuenta la impresión de esos sets" },
  { id: "tournamentpack", nombre: "Tournament Pack", emoji: "🎯", criterio: "Tournament Pack 1 a 8, los clásicos (2002-2006): solo cuenta la impresión de esos sets. Sin OTS, Speed Duel ni Ultimate" },
  { id: "turbopack", nombre: "Turbo Pack", emoji: "🚀", criterio: "Turbo Pack: Booster One y Two (2009-2010), hasta el formato Edison: solo cuenta la impresión de esos sets" },
  { id: "battlepack", nombre: "Battle Pack", emoji: "⚔️", criterio: "Battle Pack: Epic Dawn, War of the Giants (y Round 2) y Monster League (2012-2014): trae muchas cartas antiguas reimpresas. Sin los Prize Cards de torneo" },
];
const esSetHobbyLeague = nombre => /^Hobby League \d+$/i.test(String(nombre || "").trim());
function coleccionesYgo(f) {
  const out = [];
  if (f.tipo === "Zombie" || /\bzombie\b/i.test(f.texto)) out.push("zombie");
  if (f.arquetipo === "Eldlich" || /eldlich|golden land/i.test(f.nombre) || /eldlich/i.test(f.texto)) out.push("eldlich");
  return out;
}

async function construirYugioh() {
  const sets = await leerCategoria(2, "yugioh");
  const d = diag.juegos.yugioh;
  let ygo = null;
  try { ygo = await mapaYgopro(); d.ygoproCartas = ygo.total; } catch (e) { diag.avisos.push("YGOPRODeck no respondió; se clasifica solo con datos de tcgcsv: " + e.message); }
  const nombresSets = [], setFechas = [], setIds = [], cartas = new Map(), pool = new Map();
  const setsPor = Object.fromEntries(Object.keys(POR_IMPRESION).map(id => [id, []])), clavesPor = Object.fromEntries(Object.keys(POR_IMPRESION).map(id => [id, new Set()]));   // sets y cartas de cada colección por impresión
  let sinClasificar = 0, porCodigo = 0, porNombre = 0, porExt = 0;
  const muestraSin = [], vistos = new Set();
  for (const s of sets) {
    const setIdx = nombresSets.push(s.grp.name) - 1;
    setFechas.push(String(s.grp.publishedOn || "").slice(0, 10)); setIds.push(s.grp.groupId);
    const colsDelSet = Object.keys(POR_IMPRESION).filter(id => POR_IMPRESION[id](String(s.grp.name || "").trim()));
    for (const id of colsDelSet) setsPor[id].push(setIdx);
    const precios = new Map();
    for (const r of s.precios) { if (!precios.has(r.productId)) precios.set(r.productId, []); precios.get(r.productId).push(r); }
    for (const p of s.productos) {
      if (!esCartaSuelta(p)) continue;
      const numero = ext(p, "Number"), rareza = ext(p, "Rarity");
      let f = null;
      if (ygo && numero) { f = ygo.porCodigo.get(numero.toUpperCase()) || null; if (f) porCodigo++; }
      if (!f && ygo) { f = ygo.porNombre.get(norm(p.name)) || null; if (f) porNombre++; }
      if (!f) {
        const atributo = ext(p, "Attribute"), tipo = ext(p, "MonsterType", "Monster Type", "Race", "Type"), texto = ext(p, "Description", "Card Text", "Text");
        if (atributo || tipo || texto) { f = { nombre: quitaParentesis(p.name), atributo: atributo.toUpperCase(), tipo, arquetipo: "", texto, cardType: ext(p, "Card Type", "CardType"), atk: ext(p, "Attack"), def: ext(p, "Defense") }; porExt++; }
      }
      if (!f) { sinClasificar++; if (muestraSin.length < 15) muestraSin.push(p.name + " [" + numero + "]"); continue; }
      if (/token|non-game/i.test(f.cardType || "")) continue;   // fichas y cartas fuera de juego: no son coleccionables
      vistos.add(norm(f.nombre || p.name));
      const colecs = coleccionesYgo(f);
      const k = norm(f.nombre || p.name);
      for (const id of colsDelSet) clavesPor[id].add(k);
      let pc = pool.get(k);
      if (!pc) { pc = { k, n: f.nombre || quitaParentesis(p.name), m: metaYgo(f), x: f.texto || "", i: f.codigos || [], v: [] }; pool.set(k, pc); }
      const filas = precios.get(p.productId) || [null];
      for (const r of filas) {
        pc.v.push([p.productId, r ? r.subTypeName || "" : "", setIdx, numero, rareza, r2(precioDe(r)), r2(r && r.lowPrice), r2(r && r.highPrice)]);
      }
      if (colecs.length && !cartas.has(k)) cartas.set(k, { k, n: pc.n, c: colecs, m: pc.m, v: pc.v });   // comparte las versiones con el pool
    }
  }
  // Colecciones por impresión: la pertenencia es por impresión, así que una carta puede haberse creado antes (o no) por otra colección: se le suma la marca aquí.
  // Una carta que SOLO está por impresión se guarda con las versiones de esos sets (la pantalla igual filtra por `sets`); si ya estaba por atributos
  // (Zombie, Eldlich) conserva todas sus versiones. Así el archivo no arrastra cientos de impresiones que ninguna colección muestra.
  const soloImpresion = new Set();
  for (const id of Object.keys(POR_IMPRESION)) {
    const enSets = new Set(setsPor[id]);
    for (const k of clavesPor[id]) {
      const pc = pool.get(k); if (!pc) continue;
      let e = cartas.get(k);
      if (!e) { e = { k, n: pc.n, c: [], m: pc.m, v: [] }; cartas.set(k, e); soloImpresion.add(k); }
      if (!e.c.includes(id)) e.c.push(id);
      if (soloImpresion.has(k)) for (const v of pc.v) if (enSets.has(v[2]) && !e.v.includes(v)) e.v.push(v);
    }
  }
  Object.assign(d, { cartas: cartas.size, versiones: [...cartas.values()].reduce((a, c) => a + c.v.length, 0), clasificadasPorCodigo: porCodigo, clasificadasPorNombre: porNombre, clasificadasPorTcgcsv: porExt, sinClasificar, muestraSinClasificar: muestraSin });
  d.porColeccion = Object.fromEntries(COLECCIONES_YGO.map(x => [x.id, [...cartas.values()].filter(c => c.c.includes(x.id)).length]));
  d.setsConFecha = setFechas.filter(Boolean).length;
  d.cartasDistintasEnTcgcsv = vistos.size;
  if (ygo) {
    // Cobertura frente a YGOPRODeck: ¿cuántas cartas de cada criterio existen allá, tienen impresiones y llegaron acá?
    const mide = (nombre, pred) => {
      const todas = ygo.lista.filter(pred);
      const conSets = todas.filter(f => f.impresiones > 0);
      const llegaron = conSets.filter(f => cartas.has(norm(f.nombre)));
      const vistasTcg = conSets.filter(f => vistos.has(norm(f.nombre)));
      d["cobertura_" + nombre] = { enYgopro: todas.length, conImpresiones: conSets.length, vistasEnTcgcsv: vistasTcg.length, enNuestroArchivo: llegaron.length, muestraNoVistas: conSets.filter(f => !vistos.has(norm(f.nombre))).slice(0, 20).map(f => f.nombre), muestraVistasPeroFuera: vistasTcg.filter(f => !cartas.has(norm(f.nombre))).slice(0, 10).map(f => f.nombre) };
    };
    mide("zombieTipo", f => f.tipo === "Zombie" && /monster/i.test(f.cardType));
    mide("zombieTexto", f => /\bzombie\b/i.test(f.texto));
  }
  d.muestraMeta = [...cartas.values()].slice(0, 3).map(c => c.m);
  d.poolCartas = pool.size;
  return { pool: [...pool.values()], tcg: "yugioh", nombre: "Yu-Gi-Oh!", emoji: "🃏", agrupar: "nombre", imgTpl: plantillaImagen(sets), colecciones: COLECCIONES_YGO.map(x => (setsPor[x.id] ? { ...x, sets: setsPor[x.id] } : x)), filtros: FILTROS_YGO, sets: nombresSets, setFechas, setIds, cartas: [...cartas.values()].sort((a, b) => a.n.localeCompare(b.n)) };
}

// ── Digimon: el catálogo sale de tcgcsv (cada arte es un producto distinto) ─────────────────────────────────────────
const COLECCIONES_DIGIMON = [
  { id: "numemon", nombre: "Numemon", emoji: "💩", criterio: "Solo cartas de Numemon, en todas sus artes (cada producto es un arte distinto)" },
];
async function construirDigimon() {
  const sets = await leerCategoria(63, "digimon");
  const d = diag.juegos.digimon;
  const nombresSets = [], setFechas = [], setIds = [], items = [];
  for (const s of sets) {
    const setIdx = nombresSets.push(s.grp.name) - 1;
    setFechas.push(String(s.grp.publishedOn || "").slice(0, 10)); setIds.push(s.grp.groupId);
    const esHL = esSetHobbyLeague(s.grp.name); if (esHL) setsHL.push(setIdx);
    const precios = new Map();
    for (const r of s.precios) { if (!precios.has(r.productId)) precios.set(r.productId, []); precios.get(r.productId).push(r); }
    for (const p of s.productos) {
      if (!esCartaSuelta(p)) continue;
      const numero = ext(p, "Number"), rareza = ext(p, "Rarity");
      const k = String(p.productId);
      const m = { t: ext(p, "CardType"), col: ext(p, "Color"), lv: ext(p, "LevelLv"), dp: ext(p, "DigimonPowerDP"), f: ext(p, "DigimonForm"), a: ext(p, "DigimonAttribute"), r: ext(p, "DigimonType") };
      for (const kk of Object.keys(m)) if (!m[kk]) delete m[kk];
      const v = [];
      for (const r of precios.get(p.productId) || [null]) v.push([p.productId, r ? r.subTypeName || "" : "", setIdx, numero, rareza, r2(precioDe(r)), r2(r && r.lowPrice), r2(r && r.highPrice)]);
      items.push({ k, name: p.name, setIdx, numero, m, x: ext(p, "Description", "Card Text", "Text", "Effect"), v });
    }
  }
  // Una carta = una impresión (set + número): los artes alternativos pasan a ser variantes de la misma carta (lib/digimon-grupos.mjs).
  // `remapK` ({ k viejo: k nuevo }) le dice a la app a qué carta pasó cada producto absorbido, para no perder lo que ya registraste.
  const { cartas: unidas, remap: remapK } = agruparImpresiones(items);
  const pool = unidas.map(c => ({ k: c.k, n: c.n, m: c.m, x: c.x, i: [], v: c.v }));
  const cartas = new Map(unidas.filter(c => c.nombres.some(nm => /\bnumemon\b/i.test(nm || ""))).map(c => [c.k, { k: c.k, n: c.n, c: ["numemon"], m: c.m, v: c.v }]));
  d.productos = items.length; d.absorbidos = Object.keys(remapK).length;
  d.cartas = cartas.size;
  d.setsConFecha = setFechas.filter(Boolean).length;
  d.muestraMeta = [...cartas.values()].slice(0, 3).map(c => c.m);
  d.versiones = [...cartas.values()].reduce((a, c) => a + c.v.length, 0);
  d.muestraNombres = [...cartas.values()].slice(0, 12).map(c => c.n);
  d.poolCartas = pool.length;
  return { pool, tcg: "digimon", nombre: "Digimon", emoji: "🐉", agrupar: "producto", remapK, imgTpl: plantillaImagen(sets), colecciones: COLECCIONES_DIGIMON, filtros: FILTROS_DIGIMON, sets: nombresSets, setFechas, setIds, cartas: [...cartas.values()].sort((a, b) => a.n.localeCompare(b.n)) };
}

// ── Escritura ───────────────────────────────────────────────────────────────────────────────────────────────────────
function escribir(nombreArchivo, obj) {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, nombreArchivo), JSON.stringify(obj));
  // tabla set → año (la app la cruza al mostrar el set; issue #52). Archivo aparte y chico: el inventario no lleva el año.
  const m = /^tcgcrypto-(\w+)\.json$/.exec(nombreArchivo);
  if (m && Array.isArray(obj.sets) && Array.isArray(obj.setFechas)) fs.writeFileSync(path.join(DATA, `set-anios-${m[1]}.json`), JSON.stringify(tablaAnios(obj.sets, obj.setFechas, new Date().toISOString().slice(0, 10))));
  return fs.statSync(path.join(DATA, nombreArchivo)).size;
}

// Pool: <clave>-index.json (nombres + sets + plantilla de imagen), <clave>-<letra>.json (versiones, precios y texto de las cartas que empiezan con
// esa letra) y, en Yu-Gi-Oh!, <clave>-codigos.json (pasaporte → carta, para importar mazos .ydk). La app baja el índice al buscar y el archivo
// de la letra al elegir la carta: nunca se carga todo junto.
const letraDe = n => { const c = norm(n).charAt(0); return /[a-z]/.test(c) ? c : "0"; };
function emitirPool(clave, out) {
  const dir = path.join(DATA, "tcgcrypto-pool");
  fs.mkdirSync(dir, { recursive: true });
  const w = (nombre, obj) => { fs.writeFileSync(path.join(dir, nombre), JSON.stringify(obj)); return fs.statSync(path.join(dir, nombre)).size; };
  const porLetra = new Map();
  for (const c of out.pool) { const l = letraDe(c.n); if (!porLetra.has(l)) porLetra.set(l, []); porLetra.get(l).push(c); }
  let bytes = 0;
  const idx = { generatedAt: new Date().toISOString(), tcg: clave, imgTpl: out.imgTpl, sets: out.sets, setFechas: out.setFechas, setIds: out.setIds, ...(out.remapK ? { remapK: out.remapK } : {}), n: out.pool.map(c => [c.k, c.n, letraDe(c.n)]).sort((a, b) => a[1].localeCompare(b[1])) };
  bytes += w(`${clave}-index.json`, idx);
  for (const [l, cs] of porLetra) bytes += w(`${clave}-${l}.json`, { cartas: cs });
  if (clave === "yugioh") { const cod = {}; for (const c of out.pool) for (const id of c.i) cod[id] = c.k; bytes += w("yugioh-codigos.json", cod); diag.juegos[clave].codigos = Object.keys(cod).length; }
  Object.assign(diag.juegos[clave], { poolBytes: bytes, poolArchivos: porLetra.size + 1, poolMayorArchivoKB: Math.round(Math.max(...[...porLetra.values()].map(cs => JSON.stringify({ cartas: cs }).length)) / 1024) });
}

async function juego(clave, construir) {
  try {
    const { pool, ...out } = await construir();
    if (!out.cartas.length) { diag.avisos.push(`${clave}: 0 cartas; se conserva el archivo anterior`); return; }
    const bytes = escribir(`tcgcrypto-${clave}.json`, { generatedAt: new Date().toISOString(), ...out });
    diag.juegos[clave].bytesArchivo = bytes;
    if (EMITIR_POOL && pool && pool.length) emitirPool(clave, { ...out, pool }); else diag.juegos[clave].poolOmitido = EMITIR_POOL ? "sin cartas" : "solo domingos o POOL=1";
  } catch (e) {
    diag.avisos.push(`${clave} falló: ${e.message}`);
    diag.juegos[clave] = { ...(diag.juegos[clave] || {}), error: String(e.message).slice(0, 300) };
  }
}

await juego("yugioh", construirYugioh);
await juego("digimon", construirDigimon);
escribir("tcgcrypto-diag.json", diag);
console.log(JSON.stringify(diag, null, 1));
