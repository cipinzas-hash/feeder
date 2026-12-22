import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = []; const log = s => { console.log(s); out.push(s); };
async function pedir(u) { await pausa(2200); const r = await fetch(u, { headers: UA }); const t = await r.text(); log(`\n## ${u} → ${r.status}, ${t.length} car.`); return t; }
const limpio = h => h.replace(/\s+/g, " ").slice(0, 700);
try {
  const m = await pedir("https://limitlesstcg.com/decks/284");
  const k = m.search(/decklist|card-list|data-table/i); log("mazo 284 (inicio de la lista): " + limpio(m.slice(Math.max(0, k - 150), k + 900)));
  log("secciones: " + [...m.matchAll(/<h[1-4][^>]*>([^<]{2,60})</g)].map(x => x[1]).slice(0, 25).join(" | "));
  const filas = [...m.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(x => x[1].replace(/\s+/g, " ")).filter(x => /\/cards\//.test(x)); log(`filas con carta: ${filas.length}; ejemplos: ` + filas.slice(0, 3).map(x => x.slice(0, 380)).join(" ## "));
  const c = await pedir("https://limitlesstcg.com/cards/DLR/10"); log("carta DLR/10: " + limpio(c.slice(c.indexOf("<body"), c.indexOf("<body") + 200)) + " … usos: " + [...c.matchAll(/(\d+(?:\.\d+)?%[^<]{0,60}|decks?[^<]{0,60})/gi)].slice(0, 8).map(x => x[0]).join(" | "));
  const q = await pedir("https://limitlesstcg.com/cards/DLR/10"); 
} catch (e) { log("ERROR " + e.message); }
fs.mkdirSync("docs", { recursive: true }); fs.writeFileSync("docs/prueba-fuentes.md", out.join("\n") + "\n");
