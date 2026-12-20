#!/usr/bin/env node
// Bot de Prize Pack (19-dic-2026): detecta series nuevas en tcgcollector, lee su lista de cartas y las suma a data/prize-pack-series.json.
// El catálogo de variantes (update-pokemon-variantes) cruza esa tabla para rotular cada carta con su serie.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const ARCHIVO = path.join(RAIZ, "modules", "feed", "data", "prize-pack-series.json");
const INDICE = path.join(RAIZ, "modules", "feed", "data", "pokemon-variantes", "index.json");
const BASE = "https://www.tcgcollector.com";
const PALABRAS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen"];
const UA = { "User-Agent": "angst-feeder-bot/1.0 (listas de Prize Pack para uso personal)", "Accept-Language": "en" };
const decodificar = s => s.replace(/&#0*39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#x27;/gi, "'").replace(/&eacute;/g, "é");

async function bajar(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
  return r.text();
}

// 1) ¿Qué series existen? (la lista de expansiones de tcgcollector trae un enlace por serie)
const html = await bajar(`${BASE}/expansions/`);
const series = new Map();
for (const m of html.matchAll(/href="([^"?]*\/sets\/(\d+)\/play-pokemon-prize-pack-series-([a-z]+))[^"]*"/g)) {   // los enlaces traen ?setCardCountMode=…
  const n = PALABRAS.indexOf(m[3]) + 1;
  if (n > 0) series.set(n, m[1].startsWith("http") ? m[1] : BASE + m[1]);
}
if (!series.size) {
  const enlaces = [...html.matchAll(/href="([^"]*\/sets\/[^"]*)"/g)].map(m => m[1]);
  console.log(`DIAGNÓSTICO: ${html.length} caracteres; <title>: ${(/<title>([^<]*)/.exec(html) || [])[1]}; enlaces a /sets/: ${enlaces.length}; ejemplos: ${enlaces.slice(0, 4).join(" , ")}; menciones de "prize": ${(html.match(/prize/gi) || []).length}; inicio: ${html.slice(0, 160).replace(/\s+/g, " ")}`);
  throw new Error("No encontré ninguna serie de Prize Pack en la lista de expansiones: el sitio cambió o bloqueó al bot.");
}
console.log(`Series vistas en tcgcollector: ${[...series.keys()].sort((a, b) => a - b).join(", ")}`);

// 2) Tabla actual
const tabla = JSON.parse(fs.readFileSync(ARCHIVO, "utf8"));
const conocidas = Object.keys(tabla).filter(k => !k.startsWith("_")).map(Number);
const ultimas = new Set([...new Set([...conocidas, ...series.keys()])].sort((a, b) => b - a).slice(0, 2));   // las 2 más nuevas se releen siempre (se completan tarde)

// 3) Leer cada serie que falte (o sea reciente)
async function leerSerie(n, url) {
  const out = []; let saltadas = 0, paginas = 0;
  for (let pag = 1; pag <= 8; pag++) {
    const h = await bajar(pag === 1 ? url : `${url}${url.includes("?") ? "&" : "?"}page=${pag}`);
    paginas++;
    let nuevas = 0;
    for (const a of h.matchAll(/<a\b[^>]*>/g)) {
      const tag = a[0];
      if (!/href="[^"]*\/cards\/\d+\//.test(tag)) continue;
      const t = /title="([^"]+)"/.exec(tag); if (!t) continue;
      const titulo = decodificar(t[1]), i = titulo.lastIndexOf(" ("); if (i < 0) continue;
      const nombre = titulo.slice(0, i), dentro = titulo.slice(i + 2).replace(/\)$/, ""), numero = dentro.split(" ").pop();
      const d = /^(\d+)/.exec(numero);
      if (!d) { saltadas++; continue; }                                   // numeración con letras (TG01, SWSH001…): no se cruza
      if (/^Basic .* Energy$/i.test(nombre)) continue;                    // las energías básicas se repiten entre series
      const linea = `${d[1].padStart(3, "0")} ${nombre}`;
      if (!out.includes(linea)) { out.push(linea); nuevas++; }
    }
    if (!nuevas || !new RegExp(`[?&]page=${pag + 1}\\b`).test(h)) break;
  }
  return { out, saltadas, paginas };
}

let cambios = 0;
for (const [n, url] of [...series].sort((a, b) => a[0] - b[0])) {
  if (conocidas.includes(n) && !ultimas.has(n)) continue;
  const { out, saltadas, paginas } = await leerSerie(n, url);
  if (out.length < 20) throw new Error(`Serie ${n}: solo ${out.length} cartas leídas (${paginas} páginas). El formato de tcgcollector pudo cambiar; revisa ${url}`);
  const antes = new Set(tabla[n] || []), union = [...(tabla[n] || []), ...out.filter(x => !antes.has(x))];
  console.log(`Serie ${n}: ${out.length} cartas leídas, ${union.length - antes.size} nuevas para la tabla (${saltadas} con numeración alfanumérica saltadas)`);
  if (union.length !== antes.size) { tabla[n] = union; cambios++; }
}

if (cambios) {
  const ordenada = { _nota: tabla._nota };
  for (const k of Object.keys(tabla).filter(k => !k.startsWith("_")).sort((a, b) => Number(a) - Number(b))) ordenada[k] = tabla[k];
  fs.writeFileSync(ARCHIVO, JSON.stringify(ordenada, null, 1) + "\n");
}
console.log(cambios ? `Tabla actualizada (${cambios} series).` : "Sin cambios: la tabla ya está al día.");

// 4) Resumen de huecos: variantes de Prize Pack que siguen sin serie en el catálogo actual
try {
  const idx = JSON.parse(fs.readFileSync(INDICE, "utf8")).grupos.find(g => /prize pack series/i.test(g.nombre));
  const sh = JSON.parse(fs.readFileSync(path.join(path.dirname(INDICE), `${idx.id}.json`), "utf8"));
  let total = 0, con = 0;
  for (const vs of Object.values(sh.cartas || {})) for (const v of vs) { total++; if (/series \d/i.test(v[2] || "")) con++; }
  const linea = `Prize Pack en el catálogo: ${con} de ${total} variantes con serie (${total - con} sin serie; incluye energías básicas). Catálogo del último regenerado, no refleja esta corrida.`;
  console.log(linea);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Prize Pack\n${linea}\n`);
} catch (e) { console.log("(no se pudo calcular el resumen de huecos:", e.message, ")"); }
