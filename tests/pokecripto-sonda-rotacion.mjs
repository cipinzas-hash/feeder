// Integración de la sonda de rotación (4-dic-2026) contra un servidor falso: catálogo de pokemontcg.io, catálogo y precios
// de tcgcsv y archivos diarios .7z reales (se arman con 7z). Sin red. Requiere el binario 7z (en Actions: p7zip-full).
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(AQUI, "..", "modules", "feed", "scripts", "sonda-rotacion-precios.mjs");
if (spawnSync("7z", ["--help"]).error) { console.log("⚠ pokecripto-sonda-rotacion omitido: no hay binario 7z"); process.exit(0); }

// ── Fixture ─────────────────────────────────────────────────────────────────────────────────────────────────
const RAREZAS = ["Common", "Uncommon", "Rare", "Double Rare", "Illustration Rare", "Special Illustration Rare"];
const BASE = { Common: 0.10, Uncommon: 0.15, Rare: 1.5, "Double Rare": 2, "Illustration Rare": 6, "Special Illustration Rare": 40 };
const SETS = [
  { id: "swsh1", name: "Sword & Shield", rel: "2020/02/07", marca: () => "D", gid: 1000, gname: "SWSH01: Sword & Shield Base Set" },   // el nombre no coincide: se cruza por palabras + fecha
  { id: "swsh9", name: "Brilliant Stars", rel: "2022/02/25", marca: () => "F", gid: 1001, gname: "SWSH09: Brilliant Stars" },
  { id: "sv1", name: "Scarlet & Violet", rel: "2023/03/31", marca: () => "G", gid: 1002, gname: "SV01: Scarlet & Violet" },
  { id: "sv3", name: "Obsidian Flames", rel: "2023/08/11", marca: () => "G", gid: null },                       // sin grupo en tcgcsv
  { id: "sv4pt5", name: "Paldean Fates", rel: "2024/01/26", marca: n => (n <= 6 ? "G" : "H"), gid: 1003, gname: "SV04.5: Paldean Fates" }, // mixto
  { id: "sv5", name: "Temporal Forces", rel: "2024/03/22", marca: () => "H", gid: 1004, gname: "SV05: Temporal Forces" },
  { id: "sv8", name: "Surging Sparks", rel: "2024/11/08", marca: () => "H", gid: 1005, gname: "SV08: Surging Sparks" },
  { id: "sv9", name: "Journey Together", rel: "2025/03/28", marca: () => "I", gid: 1006, gname: "SV09: Journey Together" },
];
const num3 = n => String(n).padStart(3, "0");
const cartas = [], productos = [];
for (const s of SETS) {
  for (let n = 1; n <= 12; n++) {
    const rarity = RAREZAS[(n - 1) % 6], name = `Pokemon ${s.id.toUpperCase()} ${n}`;
    cartas.push({ id: `${s.id}-${n}`, name, number: String(n), rarity, regulationMark: s.marca(n), set: { id: s.id, name: s.name, releaseDate: s.rel } });
    if (s.gid) productos.push({ pid: s.gid * 100 + n, gid: s.gid, name: `${s.id === "sv8" && n === 5 ? name + " (Full Art)" : name} - ${num3(n)}/012`, number: `${num3(n)}/012`, rarity, marca: s.marca(n), rel: s.rel.replace(/\//g, "-") });
  }
}
// carta solo en pokemontcg.io (sin número en tcgcsv), producto solo en tcgcsv, y un sello hermano con el mismo número
cartas.push({ id: "sv8-SV99", name: "Ghost", number: "SV99", rarity: "Rare", regulationMark: "H", set: { id: "sv8", name: "Surging Sparks", releaseDate: "2024/11/08" } });
productos.push({ pid: 100500 + 13, gid: 1005, name: "Orphan - 013/012", number: "013/012", rarity: "Common", marca: "H", rel: "2024-11-08" });
productos.push({ pid: 9999001, gid: 1004, name: "Pokemon SV5 4 (Prerelease) - 004/012", number: "004/012", rarity: "Rare", marca: "H", rel: "2024-03-22" });

// Precio de un producto en una fecha: nada antes del lanzamiento; la F cae 30 % tras 2025-03-26 y la G 20 % tras 2026-03-25 (salvo comunes).
function precioEn(p, fecha) {
  if (fecha < p.rel) return null;
  let v = BASE[p.rarity] ?? 1;
  if (p.rarity !== "Common" && p.rarity !== "Uncommon") {
    if (p.marca === "F" && fecha > "2025-03-26") v *= 0.7;
    if (p.marca === "G" && fecha > "2026-03-25") v *= 0.8;
  }
  return Math.round(v * 1000) / 1000;
}
const FALTAN = new Set(["2026-03-25", "2025-03-30"]);
const existeArchivo = f => f >= "2024-02-08" && f <= "2026-12-01" && !FALTAN.has(f);

// ── Archivos .7z (uno por fecha, cacheado) ──────────────────────────────────────────────────────────────────
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sonda-rot-test-"));
const cache = new Map();
function archivo(fecha) {
  if (cache.has(fecha)) return cache.get(fecha);
  const raiz = path.join(tmp, "src-" + fecha); fs.mkdirSync(path.join(raiz, fecha), { recursive: true });
  const porGrupo = new Map();
  for (const p of productos) { const v = precioEn(p, fecha); if (v == null) continue; if (!porGrupo.has(p.gid)) porGrupo.set(p.gid, []); porGrupo.get(p.gid).push({ productId: p.pid, marketPrice: v, midPrice: v, subTypeName: "Normal" }, { productId: p.pid, marketPrice: v / 2, subTypeName: "Holofoil" }); }
  for (const [gid, filas] of porGrupo) {
    const d1 = path.join(raiz, fecha, "3", String(gid)); fs.mkdirSync(d1, { recursive: true }); fs.writeFileSync(path.join(d1, "prices"), JSON.stringify({ success: true, results: filas }));
    // señuelo: otra categoría con el mismo id de set y precios absurdos (no debe leerse)
    const d2 = path.join(raiz, fecha, "2", String(gid)); fs.mkdirSync(d2, { recursive: true }); fs.writeFileSync(path.join(d2, "prices"), JSON.stringify({ success: true, results: filas.map(f => ({ ...f, marketPrice: 99999 })) }));
  }
  const out = path.join(tmp, `prices-${fecha}.ppmd.7z`);
  const r = spawnSync("7z", ["a", "-y", "-m0=PPMd", out, fecha], { cwd: raiz, encoding: "utf-8" });
  assert.equal(r.status, 0, "7z a falló: " + r.stdout + r.stderr);
  const buf = fs.readFileSync(out); cache.set(fecha, buf); return buf;
}

// ── Servidor falso ──────────────────────────────────────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const json = o => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  const m = u.pathname.match(/^\/archive\/tcgplayer\/prices-(\d{4}-\d{2}-\d{2})\.ppmd\.7z$/);
  if (m) {
    if (!existeArchivo(m[1])) { res.writeHead(404); return res.end(); }
    if (req.method === "HEAD") { res.writeHead(200); return res.end(); }
    const b = archivo(m[1]); res.writeHead(200, { "content-length": b.length }); return res.end(b);
  }
  if (u.pathname === "/tcgplayer/categories") return json({ results: [{ categoryId: 3, name: "Pokémon" }, { categoryId: 85, name: "Pokemon Japan" }] });
  if (u.pathname === "/tcgplayer/3/groups") return json({ results: SETS.filter(s => s.gid).map(s => ({ groupId: s.gid, name: s.gname, publishedOn: s.rel.replace(/\//g, "-") + "T00:00:00" })) });
  const g = u.pathname.match(/^\/tcgplayer\/3\/(\d+)\/(products|prices)$/);
  if (g) {
    const gid = Number(g[1]), ps = productos.filter(p => p.gid === gid);
    if (g[2] === "products") return json({ results: ps.map(p => ({ productId: p.pid, name: p.name, extendedData: [{ name: "Number", value: p.number }, { name: "Rarity", value: p.rarity }] })) });
    return json({ results: ps.flatMap(p => { const v = precioEn(p, "2026-12-04"); return v == null ? [] : [{ productId: p.pid, marketPrice: v, subTypeName: "Normal" }]; }) });
  }
  if (u.pathname === "/v2/sets") { const page = Number(u.searchParams.get("page") || 1); return json({ data: page === 1 ? SETS.map(s => ({ id: s.id, name: s.name, releaseDate: s.rel, series: "x" })) : [] }); }
  if (u.pathname === "/v2/cards") {
    const page = Number(u.searchParams.get("page") || 1), size = Number(u.searchParams.get("pageSize") || 250);
    const q = (u.searchParams.get("q") || "").match(/^set\.id:(\S+)$/);
    if (!q) { res.writeHead(500); return res.end(); }                       // la sonda NO debe paginar el catálogo entero (en la API real falla con 500/502)
    return json({ data: cartas.filter(c => c.set.id === q[1]).slice((page - 1) * size, page * size).map(({ set, ...c }) => c) });
  }
  res.writeHead(404); res.end();
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

// ── Correr la sonda ─────────────────────────────────────────────────────────────────────────────────────────────
const md = path.join(tmp, "informe.md"), detalle = path.join(tmp, "detalle.json");
const salida = await new Promise(resolve => {
  const env = { ...process.env, TCGCSV_BASE: `http://127.0.0.1:${port}/tcgplayer`, ARCHIVO_BASE: `http://127.0.0.1:${port}/archive/tcgplayer`, PTCG_BASE: `http://127.0.0.1:${port}/v2`,
    SONDA_HOY: "2026-12-04", SONDA_MD_PATH: md, SONDA_DETALLE_PATH: detalle };
  const hijo = spawn("node", [SCRIPT], { env }); let out = "";
  hijo.stdout.on("data", d => (out += d)); hijo.stderr.on("data", d => (out += d));
  hijo.on("close", code => resolve({ code, out }));
});
server.close();
assert.equal(salida.code, 0, "la sonda terminó con error:\n" + salida.out);

const informe = fs.readFileSync(md, "utf-8"), det = JSON.parse(fs.readFileSync(detalle, "utf-8"));
const fila = (texto, etiqueta) => { const l = texto.split("\n").find(x => x.startsWith(etiqueta)); assert.ok(l, "no encuentro la fila «" + etiqueta + "»"); return l.split("|").slice(1, -1).map(c => c.trim()); };
const seccion = (a, b) => { const i = informe.indexOf(a); assert.ok(i >= 0, "falta la sección " + a); const j = b ? informe.indexOf(b, i + 1) : informe.length; return informe.slice(i, j < 0 ? informe.length : j); };

// 1. Cruce del catálogo
assert.equal(det.motivos.ok, 83, "12 cartas × 7 sets con grupo, menos la del producto con paréntesis");
assert.equal(det.motivos.ok_con_parentesis, 1, "sv8 #5 solo existe como «(Full Art)»");
assert.equal(det.motivos.set_sin_grupo, 12, "Obsidian Flames no tiene grupo");
assert.equal(det.motivos.sin_numero, 1, "la carta fantasma");
assert.equal(det.motivos.ambiguo, 0, "el sello hermano no debe volver ambiguo el cruce");
assert.equal(det.motivos.solo_sello, 0);
assert.match(fila(informe, "| Cruzadas")[1], /^84 \(/);
assert.match(informe, /Sets de pokemontcg\.io sin grupo en tcgcsv \(1\): Obsidian Flames/);
assert.match(informe, /Paldean Fates/, "set mixto G/H listado");
assert.ok(!/Sets de pokemontcg\.io sin grupo[^\n]*Sword & Shield/.test(informe), "Sword & Shield debe cruzarse por palabras + fecha");
assert.match(informe, /\*\*ok_con_parentesis\*\*/, "ejemplos de cruces con paréntesis en el informe");
assert.match(informe, /Orphan|Surging Sparks \(1\)/, "producto de tcgcsv sin carta en pokemontcg.io");

// 2. Rotación 2025: rotan (F)
const s25 = seccion("## 3.2 Rotación 2025", "## 3.3");
const rotan25 = s25.slice(s25.indexOf("### Grupo «rotan»"), s25.indexOf("### Grupo «control»"));
const alta25 = fila(rotan25, "| alta |");
assert.deepEqual(alta25.slice(1, 5), ["6", "6", "6", "6"], "6 cartas altas, todas con precio, sobre el corte y elegibles");
assert.equal(alta25[5], "+0.0 % (n=6)", "el día previo aún no cae");
assert.equal(alta25[6], "-30.0 % (n=6)", "a +30 días la F cayó 30 %");
assert.equal(alta25[10], "-30.0 % (n=6)", "hoy sigue 30 % abajo");
const comun25 = fila(rotan25, "| comun |");
assert.deepEqual(comun25.slice(1, 5), ["4", "4", "0", "0"], "los comunes: con precio pero bajo el corte y nunca elegibles");
assert.equal(comun25[6], "—", "bajo el piso de US$0.25 no se mide el cambio");
assert.deepEqual(fila(rotan25, "| rare |").slice(1, 5), ["2", "2", "2", "2"]);

// control 2025: G y H lanzadas antes del ancla (sv1, sv4pt5, sv5, sv8)
const control25 = s25.slice(s25.indexOf("### Grupo «control»"), s25.indexOf("### Grupo «nuevos»"));
assert.deepEqual(fila(control25, "| alta |").slice(1, 5), ["24", "24", "24", "24"]);
assert.equal(fila(control25, "| alta |")[6], "+0.0 % (n=24)", "el control no se movió a +30 días");
// nuevos 2025: Journey Together salió el 28-mar, después del día previo: sin precio de referencia
const nuevos25 = s25.slice(s25.indexOf("### Grupo «nuevos»"));
assert.deepEqual(fila(nuevos25, "| alta |").slice(1, 5), ["6", "0", "0", "0"]);

// 3. Rotación 2026: G; el archivo del 25-mar falta, se usa el del 26 y se avisa
const s26 = seccion("## 3.3 Rotación 2026", "## 4.");
assert.match(s26, /previo=2026-03-26 \(pedida 2026-03-25\)/);
const alta26 = fila(s26.slice(s26.indexOf("### Grupo «rotan»"), s26.indexOf("### Grupo «control»")), "| alta |");
assert.deepEqual(alta26.slice(1, 5), ["9", "9", "9", "9"], "sv1 (6) + las 3 altas G de Paldean Fates");
assert.equal(alta26[6], "-20.0 % (n=9)");
assert.equal(alta26[10], "-20.0 % (n=9)");

// 4. Rotación 2024: orientativa
assert.match(informe, /Rotación 2024 \(marca E\) — ⚠ fechas orientativas/);

// 5. Tamaño y disponibilidad
assert.equal(fila(informe, "| Cartas elegibles")[1], "48", "unión de años sin repetir: 6 sets × 8");
assert.match(informe, /Huecos: 2025-03-30, 2026-03-25\./, "huecos detectados en las ventanas");

// 6. El señuelo (otra categoría con precios de 99999) jamás debe aparecer
assert.ok(!/99999|9999900|\+\d{4,}\.\d %/.test(informe), "se leyó la categoría equivocada del archivo");

if (process.env.KEEP_INFORME) fs.copyFileSync(md, process.env.KEEP_INFORME);   // para revisar el informe a ojo
console.log("✓ pokecripto-sonda-rotacion");
fs.rmSync(tmp, { recursive: true, force: true });
