import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = []; const log = s => { console.log(s); out.push(s); };
async function pedir(u) { await pausa(2200); const r = await fetch(u, { headers: UA }); const t = await r.text(); log(`\n## ${u} → ${r.status}, ${t.length} car.`); return t; }
const limpio = (h, n = 900) => h.replace(/\s+/g, " ").slice(0, n);
try {
  const t = await pedir("https://limitlesstcg.com/tournaments?time=2425&type=regional&format=standard");
  log("selects: " + [...t.matchAll(/<select[^>]*name="([^"]+)"/g)].map(m => m[1]).join(","));
  const filas = [...t.matchAll(/<tr[^>]*data-date="([^"]*)"[^>]*data-name="([^"]*)"[\s\S]*?<\/tr>/g)].length;
  const enl = [...new Set([...t.matchAll(/href="(\/tournaments\/\d+)"/g)].map(m => m[1]))]; log(`torneos enlazados: ${enl.length}: ${enl.slice(0, 8).join(" ")}`);
  log("tabla: " + limpio((/<table[\s\S]{0,1500}/.exec(t) || [""])[0], 900));
  const x = await pedir("https://limitlesstcg.com/tournaments/570"); log("torneo 570: " + (/<title>([^<]*)/.exec(x) || [])[1]);
  const dl = [...new Set([...x.matchAll(/href="(\/tournaments\/570\/[^"]*decklist[^"]*|\/decks\/list\/[^"]*|[^"]*decklist[^"]*)"/g)].map(m => m[1]))]; log(`enlaces a listas: ${dl.length}: ${dl.slice(0, 4).join(" ")}`);
  log("fragmento de resultados: " + limpio((/<table[\s\S]{0,1800}/.exec(x) || [""])[0], 1000));
  if (dl[0]) { const l = await pedir("https://limitlesstcg.com" + dl[0]); log("lista: " + limpio(l.slice(l.indexOf("<body")), 1200)); }
} catch (e) { log("ERROR " + e.message); }
fs.mkdirSync("docs", { recursive: true }); fs.writeFileSync("docs/prueba-fuentes.md", out.join("\n") + "\n");
