import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = []; const log = s => { console.log(s); out.push(s); };
async function pedir(u) { await pausa(2200); const r = await fetch(u, { headers: UA }); const t = await r.text(); log(`\n## ${u} → ${r.status}, ${t.length} car.`); return t; }
const limpio = (h, n = 900) => h.replace(/\s+/g, " ").slice(0, n);
try {
  const d = await pedir("https://limitlesstcg.com/decks");
  const forms = [...d.matchAll(/<select[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)];
  for (const f of forms) log(`select ${f[1]}: ` + [...f[2].matchAll(/<option[^>]*value="([^"]*)"[^>]*>([^<]*)</g)].map(o => `${o[1]}=${o[2].trim()}`).slice(0, 40).join(" | "));
  const inputs = [...d.matchAll(/<input[^>]*name="([^"]+)"[^>]*>/g)].map(m => m[1]); log("inputs: " + [...new Set(inputs)].join(","));
  const links = [...new Set([...d.matchAll(/href="(\/decks\?[^"]+)"/g)].map(m => m[1]))].slice(0, 25); log("enlaces con filtros: " + links.join(" , "));
  const nav = [...d.matchAll(/href="(\/[a-z]+[^"]*)"/g)].map(m => m[1]); log("menú: " + [...new Set(nav)].filter(x => !/cards|decks\//.test(x)).slice(0, 30).join(" "));
  for (const q of ["/decks?format=standard&set=TEF", "/decks?time=2024-01-01"]) { const h = await pedir("https://limitlesstcg.com" + q); log("tabla: " + limpio((/<table[\s\S]{0,1400}/.exec(h) || [""])[0], 700)); }
} catch (e) { log("ERROR " + e.message); }
fs.mkdirSync("docs", { recursive: true }); fs.writeFileSync("docs/prueba-fuentes.md", out.join("\n") + "\n");
